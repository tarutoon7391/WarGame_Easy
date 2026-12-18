// LLM CPU国の司令塔（1部屋に1つ）。参謀とチャット係を動かし、呼び出し回数の上限を守る
// どんな失敗でもゲームは止めない。LLM が使えないときは、その国はテンプレの方針のまま動く
import { MAJOR_IDS } from '../../../shared/constants';
import type { ChatChannel, ChatMessage, CountryId, GameState } from '../../../shared/types';
import type { GameEvent } from '../game/events';
import { addNews, sameFaction } from '../game/helpers';
import { RoomCallBudget } from './budget';
import { CHAT_SYSTEM, cleanChat, eventPrompt, isAddressed, replyPrompt } from './chatAgent';
import type { LlmCpuConfig } from './config';
import { askLlm, unavailableReason } from './llmClient';
import { mergeStrategy, parseStrategy, STRATEGY_SYSTEM, STRATEGY_TOOL, strategyPrompt, type Strategy } from './strategist';
import { neighborsOf, visibleSummary } from './visibleSummary';

/** 参謀を呼ぶ間隔（ゲーム内の日数） */
export const STRATEGY_INTERVAL_DAYS = 30;

export type LlmCpuHooks = {
  getState: () => GameState;
  /** CPU国の発言をチャットに載せる */
  postChat: (countryId: CountryId, channel: ChatChannel, text: string) => void;
  /** これまでのチャット（全部） */
  chatLog: () => ChatMessage[];
  /** その国の方針をすぐテンプレに戻す */
  revertToTemplate: (countryId: CountryId) => void;
  /** 方針を変えたので画面に送り直す */
  onChanged?: () => void;
  /** テスト用：今の時刻（ミリ秒） */
  now?: () => number;
};

export class LlmCpuController {
  readonly budget: RoomCallBudget;
  private readonly selected: Set<CountryId> | 'all';
  private strategies = new Map<CountryId, Strategy>();
  /** 最後に参謀の方針を重ねたときの policyDay（テンプレに上書きされたら重ね直す） */
  private mergedAt = new Map<CountryId, number>();
  private lastStrategyDay = new Map<CountryId, number>();
  /** 前回参謀を呼んだときの「見えている状況」の印。変わっていなければ呼ばない */
  private lastSignature = new Map<CountryId, string>();
  private lastNewsSeen = new Map<CountryId, number>();
  private lastChatAt = new Map<CountryId, number>();
  private strategyInFlight = new Set<CountryId>();
  private chatInFlight = new Set<CountryId>();
  private alive = true;
  private stopped = false;

  constructor(
    private readonly config: LlmCpuConfig,
    private readonly hooks: LlmCpuHooks,
  ) {
    this.budget = new RoomCallBudget(config.roomCallLimit);
    const state = hooks.getState();
    if (config.allMajors) this.selected = 'all';
    else if (config.countries.length) this.selected = new Set(config.countries);
    else this.selected = new Set(MAJOR_IDS.filter((id) => state.countries[id].controller === 'ai').slice(0, config.count));
  }

  /** 今 LLM CPU として動かしている国 */
  countries(): CountryId[] {
    if (this.stopped) return [];
    const state = this.hooks.getState();
    return MAJOR_IDS.filter((id) => {
      const c = state.countries[id];
      if (c.controller !== 'ai' || c.capitulated) return false;
      return this.selected === 'all' || this.selected.has(id);
    });
  }

  dispose(): void {
    this.alive = false;
  }

  private now(): number {
    return (this.hooks.now ?? Date.now)();
  }

  /** 1回分の呼び出しを使う。上限に達したら、この部屋の LLM CPU を止めてテンプレに戻す */
  private takeBudget(): boolean {
    if (this.stopped) return false;
    if (this.budget.take()) return true;
    if (this.budget.shouldAnnounceExhausted()) {
      const ids = this.countries();
      this.stopped = true;
      console.warn(`[LLM CPU] ルーム ${this.hooks.getState().roomId}: 呼び出しが上限（${this.budget.limit}回）に達したので、テンプレの動きに戻します`);
      this.strategies.clear();
      for (const id of ids) this.hooks.revertToTemplate(id);
      this.hooks.onChanged?.();
    }
    return false;
  }

  /**
   * 毎日、作戦部（テンプレ）のあと・現場層の前に呼ぶ
   * - テンプレの方針で上書きされていたら、参謀の方針を重ね直す
   * - 月に1回、状況が変わっていれば参謀を呼ぶ
   * - 大事件があればチャット係が一言
   */
  afterStaff(events: GameEvent[]): void {
    if (!this.alive || this.stopped) return;
    const state = this.hooks.getState();
    const ids = this.countries();
    ids.forEach((id, i) => {
      this.reapply(id);
      const last = this.lastStrategyDay.get(id);
      // 国ごとに少しずらして呼ぶ（同じ日に何か国も呼ばない）
      const due = last === undefined ? true : state.day - last >= STRATEGY_INTERVAL_DAYS && (state.day + i * 7) % 5 === 0;
      if (due) this.maybeAskStrategist(id);
    });
    for (const e of events) this.onEvent(e, ids);
  }

  private reapply(id: CountryId): void {
    const state = this.hooks.getState();
    const c = state.countries[id];
    const s = this.strategies.get(id);
    if (!s || this.mergedAt.get(id) === c.policyDay) return;
    const merged = mergeStrategy(state, id, c.policy, s);
    if (!merged) return;
    c.policy = merged;
    c.policySource = 'llm';
    this.mergedAt.set(id, c.policyDay);
  }

  /** 「その国から見えている状況」の印。前回と同じで、大きなニュースも無ければ参謀は呼ばない */
  private signature(id: CountryId): string {
    const state = this.hooks.getState();
    const near = neighborsOf(state, id);
    const watch = new Set<CountryId>([id, ...near]);
    const wars = state.wars.filter((w) => watch.has(w.a) || watch.has(w.b)).map((w) => `${w.a}-${w.b}`).sort();
    const decl = state.declarations.filter((d) => watch.has(d.from) || watch.has(d.to)).map((d) => `${d.from}>${d.to}`).sort();
    const factions = [...watch].map((x) => `${x}:${state.countries[x].faction ?? '-'}`).sort();
    const props = state.proposals.filter((p) => p.to === id).map((p) => p.from).sort();
    return JSON.stringify({ near, wars, decl, factions, props });
  }

  private hasBigNews(id: CountryId): boolean {
    const state = this.hooks.getState();
    const seen = this.lastNewsSeen.get(id) ?? -1;
    const watch = new Set<CountryId>([id, ...neighborsOf(state, id)]);
    return state.news.some(
      (n) => n.id > seen && ['war', 'declaration', 'capitulation', 'alliance', 'peace', 'capture'].includes(n.kind) && n.countries.some((x) => watch.has(x)),
    );
  }

  private maybeAskStrategist(id: CountryId): void {
    const state = this.hooks.getState();
    this.lastStrategyDay.set(id, state.day);
    const sig = this.signature(id);
    const first = !this.strategies.has(id) && !this.lastSignature.has(id);
    // 何も起きていない月は呼ばずに、前月の方針を続ける
    if (!first && sig === this.lastSignature.get(id) && !this.hasBigNews(id)) return;
    // API が止まっている（キー無効・休止中）ときは、部屋の回数を使わずにテンプレのまま
    if (this.strategyInFlight.has(id) || unavailableReason() || !this.takeBudget()) return;
    this.lastSignature.set(id, sig);
    this.lastNewsSeen.set(id, state.nextId);
    this.strategyInFlight.add(id);
    const summary = visibleSummary(state, id);
    const prompt = strategyPrompt(state, id, summary, this.strategies.get(id) ?? null);
    askLlm({ system: STRATEGY_SYSTEM, user: prompt, maxTokens: 2000, tool: STRATEGY_TOOL })
      .then((r) => {
        if (!this.alive || this.stopped) return;
        if (!r.ok) {
          if (!r.skipped) console.warn(`[LLM CPU] ${id} 参謀: ${r.reason}（前の方針のまま）`);
          return;
        }
        const st = this.hooks.getState();
        const c = st.countries[id];
        if (c.controller !== 'ai' || c.capitulated) return;
        const s = parseStrategy(st, id, r.value);
        if (!s) return;
        const prevStatement = c.policy.statement;
        this.strategies.set(id, s);
        this.mergedAt.delete(id);
        this.reapply(id);
        if (s.statement && s.statement !== prevStatement) addNews(st, 'statement', `${c.name}「${s.statement}」`, [id]);
        this.hooks.onChanged?.();
      })
      .catch((err) => console.warn(`[LLM CPU] ${id} 参謀:`, err instanceof Error ? err.message : err))
      .finally(() => this.strategyInFlight.delete(id));
  }

  // ---- チャット係 ----

  private canChat(id: CountryId): boolean {
    if (this.chatInFlight.has(id)) return false;
    const last = this.lastChatAt.get(id);
    return last === undefined || this.now() - last >= this.config.chatIntervalMs;
  }

  private speak(id: CountryId, channel: ChatChannel, prompt: string): void {
    if (!this.canChat(id) || unavailableReason() || !this.takeBudget()) return;
    this.lastChatAt.set(id, this.now());
    this.chatInFlight.add(id);
    askLlm({ system: CHAT_SYSTEM, user: prompt, maxTokens: 1000 })
      .then((r) => {
        if (!this.alive || this.stopped) return;
        if (!r.ok) {
          if (!r.skipped) console.warn(`[LLM CPU] ${id} チャット: ${r.reason}（発言しない）`);
          return;
        }
        const c = this.hooks.getState().countries[id];
        if (c.controller !== 'ai' || c.capitulated) return;
        const text = cleanChat(r.value);
        if (text) this.hooks.postChat(id, channel, text);
      })
      .catch((err) => console.warn(`[LLM CPU] ${id} チャット:`, err instanceof Error ? err.message : err))
      .finally(() => this.chatInFlight.delete(id));
  }

  /**
   * 人間の書き込みを受け取る（CPU国の発言はここに渡さない＝CPU同士の会話は連鎖しない）
   * 名前で話しかけられた CPU 国が、同じチャンネルで返事をする
   */
  onHumanChat(msg: ChatMessage): void {
    if (!this.alive || this.stopped) return;
    const state = this.hooks.getState();
    const log = this.hooks.chatLog();
    for (const id of this.countries()) {
      if (!isAddressed(state, id, msg.text)) continue;
      // 同盟チャットは、同じ同盟の CPU 国にだけ見える
      if (msg.channel === 'ally' && !(msg.countryId && sameFaction(state, id, msg.countryId))) continue;
      const visible = log.filter((m) => m.channel === 'all' || (m.countryId && sameFaction(state, id, m.countryId)));
      this.speak(id, msg.channel, replyPrompt(state, id, visibleSummary(state, id), msg, visible));
    }
  }

  private onEvent(e: GameEvent, ids: CountryId[]): void {
    const state = this.hooks.getState();
    const name = (x: CountryId) => state.countries[x].name;
    const talk = (id: CountryId, text: string) => {
      if (ids.includes(id)) this.speak(id, 'all', eventPrompt(state, id, visibleSummary(state, id), text));
    };
    if (e.kind === 'declarationReceived') {
      talk(e.country, `${name(e.from)}があなたの国に宣戦を通告した`);
      talk(e.from, `あなたの国が${name(e.country)}に宣戦を通告した`);
    } else if (e.kind === 'warStarted') {
      talk(e.country, `${name(e.enemy)}との戦争が始まった`);
    } else if (e.kind === 'allianceExitNotice') {
      talk(e.country, `${name(e.from)}が同盟を抜けると通告してきた`);
    }
  }
}
