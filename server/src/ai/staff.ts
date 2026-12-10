// 作戦部（LLM、たまに呼ぶ）。tick を止めずに非同期で動き、返事が来たら方針を差し替える
import { LLM_SETTINGS, MAJOR_IDS } from '../../../shared/constants';
import type { CountryId, GameState, Policy } from '../../../shared/types';
import type { GameEvent } from '../game/events';
import { addNews, random } from '../game/helpers';
import { askGeneralStaff, llmStats, type LlmConfig } from './llm';
import { mockPolicy, type MockMemory } from './mockLlm';
import { personalityOf } from './routes';
import { sanitizePolicy } from './policy';
import { summarize } from './summary';

export type StaffMode = 'llm' | 'mock';

export class GeneralStaff {
  private inFlight = new Set<CountryId>();
  /** 出来事があったが、前回から日が浅くてまだ呼べていない国（呼べるようになったら呼ぶ） */
  private pending = new Set<CountryId>();
  private lastCall: Partial<Record<CountryId, number>> = {};
  private mockMemory: Partial<Record<CountryId, MockMemory>> = {};
  private disabledReason: string | null = null;
  private alive = true;

  constructor(
    private readonly getState: () => GameState,
    private readonly config: LlmConfig | null,
    private readonly onPolicyApplied: () => void = () => {},
  ) {}

  get mode(): StaffMode {
    return this.config && !this.disabledReason ? 'llm' : 'mock';
  }

  dispose(): void {
    this.alive = false;
  }

  /** ゲーム開始時：まずモックで方針を入れておき、LLM があれば全AI国に問い合わせる */
  start(): void {
    const state = this.getState();
    // 作戦部があるのは主要国だけ（小国は現場層のルールだけで動く）
    for (const id of MAJOR_IDS) {
      const c = state.countries[id];
      if (c.controller !== 'ai' || c.capitulated) continue;
      this.applyMock(id, false);
      if (this.mode === 'llm') this.callLlm(id);
      else this.lastCall[id] = state.day;
    }
  }

  /** 人間が抜けた国を途中から引き継ぐ（呼ぶ前に controller を 'ai' にしておく） */
  adopt(id: CountryId): void {
    const c = this.getState().countries[id];
    if (c.controller !== 'ai' || c.capitulated || !c.major) return;
    this.applyMock(id, false);
    if (this.mode === 'llm') this.callLlm(id);
    else this.lastCall[id] = this.getState().day;
  }

  /** 毎日呼ぶ：30日ごと、または大きい出来事で作戦部を呼ぶ */
  onDay(events: GameEvent[]): void {
    const state = this.getState();
    const triggered = this.pending;
    for (const e of events) {
      if (e.kind === 'declarationReceived' || e.kind === 'warStarted' || e.kind === 'capitalNeighborLost' || e.kind === 'allianceProposal') {
        if (state.countries[e.country].major) triggered.add(e.country);
      }
      // 守ると約束した小国が攻められたら、すぐに作戦部を開く
      if (e.kind === 'warStarted' && !state.countries[e.country].major) {
        for (const id of MAJOR_IDS) if (personalityOf(state, id).protects?.includes(e.country)) triggered.add(id);
      }
    }
    MAJOR_IDS.forEach((id, i) => {
      const c = state.countries[id];
      if (c.controller !== 'ai' || c.capitulated) return;
      const last = this.lastCall[id] ?? -Infinity;
      const since = state.day - last;
      // 国ごとに少しずらして定期的に呼ぶ
      const periodic = since >= LLM_SETTINGS.INTERVAL_DAYS && (state.day + i * 6) % 3 === 0;
      const byEvent = triggered.has(id) && since >= LLM_SETTINGS.MIN_GAP_DAYS;
      if (!periodic && !byEvent) return;
      triggered.delete(id);
      if (this.mode === 'llm') this.callLlm(id);
      else {
        this.lastCall[id] = state.day;
        this.applyMock(id, true);
      }
    });
  }

  private applyMock(id: CountryId, announce: boolean): void {
    const state = this.getState();
    const memory = (this.mockMemory[id] ??= {});
    const raw = mockPolicy(state, id, memory, () => random(state));
    this.apply(id, raw, 'mock', announce);
  }

  private apply(id: CountryId, raw: unknown, source: 'mock' | 'llm', announce: boolean): void {
    const state = this.getState();
    const c = state.countries[id];
    if (c.controller !== 'ai' || c.capitulated) return;
    const policy: Policy | null = sanitizePolicy(state, id, raw, c.policy);
    if (!policy) return;
    const changed = policy.statement && policy.statement !== c.policy.statement;
    c.policy = policy;
    c.policySource = source;
    c.policyDay = state.day;
    if (announce && changed) addNews(state, 'statement', `${c.name}「${policy.statement}」`, [id]);
    this.onPolicyApplied();
  }

  private callLlm(id: CountryId): void {
    if (!this.config || this.inFlight.has(id) || llmStats.disabled) return;
    const state = this.getState();
    this.lastCall[id] = state.day;
    this.inFlight.add(id);
    const summary = summarize(state, id);
    const config = this.config;
    askGeneralStaff(config, id, summary, personalityOf(state, id).text)
      .then((result) => {
        if (!this.alive) return;
        if (result.ok) {
          this.apply(id, result.input, 'llm', true);
        } else {
          console.warn(`[作戦部] ${id}: ${result.reason}（前の方針のまま続けます）`);
          if (result.fatal && !this.disabledReason) {
            this.disabledReason = result.reason;
            console.warn(`[作戦部] LLMを止めてモックに切り替えます: ${result.reason}`);
          }
        }
      })
      .catch((err) => console.warn(`[作戦部] ${id}:`, err))
      .finally(() => this.inFlight.delete(id));
  }
}
