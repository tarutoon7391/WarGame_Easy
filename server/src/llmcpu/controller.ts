// LLM CPU国の司令塔（1部屋に1つ）。参謀とチャット係を動かし、呼び出し回数の上限を守る
// どんな失敗でもゲームは止めない。LLM が使えないときは、その国はテンプレの方針のまま動く
import { MAJOR_IDS } from '../../../shared/constants';
import type { ChatChannel, ChatMessage, CountryId, GameState } from '../../../shared/types';
import type { GameEvent } from '../game/events';
import { addNews, alliesOf, sameFaction } from '../game/helpers';
import { RoomCallBudget } from './budget';
import { allyGreetingPrompt, cleanChat, eventPrompt, isAddressed, isPass, addressedToOther, replyPrompt, systemFor, warNoticePrompt, warNoticeText } from './chatAgent';
import type { LlmCpuConfig } from './config';
import { askLlm, unavailableReason } from './llmClient';
import { mergeStrategy, parseStrategy, STRATEGY_SYSTEM, STRATEGY_TOOL, strategyPrompt, type Strategy } from './strategist';
import { humanCountries, neighborsOf, visibleSummary } from './visibleSummary';

/** 参謀を呼ぶ間隔（ゲーム内の日数） */
export const STRATEGY_INTERVAL_DAYS = 30;
/** CPU国が自分から話しかける（返事ではない）発言の、部屋全体での最短の間隔（ミリ秒） */
export const PROACTIVE_INTERVAL_MS = 60_000;
/** 名前を呼ばない全体チャットの書き込みに CPU 国が返す、部屋全体での最短の間隔（ミリ秒） */
export const UNNAMED_REPLY_INTERVAL_MS = 30_000;
/** この時間内に全体チャットで話した CPU 国がいれば、名前を呼ばない書き込みはその国あての続きとみなす（ミリ秒） */
export const CONVERSATION_WINDOW_MS = 3 * 60_000;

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
  /** 名前で話しかけられて返事をした時刻（自分から話す間隔とは別に数える） */
  private lastReplyAt = new Map<CountryId, number>();
  /** すぐ返せなかった話しかけ（国ごとに最新の1件）。間隔が空いたら返す */
  private pendingReplies = new Map<CountryId, { msg: ChatMessage; unnamed: boolean }>();
  private strategyInFlight = new Set<CountryId>();
  private chatInFlight = new Set<CountryId>();
  /** 部屋全体で、最後に CPU 国が自分から話しかけた時刻 */
  private lastProactiveAt: number | null = null;
  /** 部屋全体で、最後に名前を呼ばない書き込みへ返事をした時刻 */
  private lastUnnamedAt: number | null = null;
  /** CPU 国ごとに、最後に見た同盟国（人間が新しく加わったら挨拶する） */
  private knownAllies = new Map<CountryId, Set<CountryId>>();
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
      this.greetNewAllies(id);
      const last = this.lastStrategyDay.get(id);
      // 国ごとに少しずらして呼ぶ（同じ日に何か国も呼ばない）
      const due = last === undefined ? true : state.day - last >= STRATEGY_INTERVAL_DAYS && (state.day + i * 7) % 5 === 0;
      if (due) this.maybeAskStrategist(id);
    });
    for (const e of events) this.onEvent(e, ids);
    this.flushPendingReplies(ids);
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
        if (s.chat) this.postProactive(id, s.chat.channel, s.chat.text);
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

  /** 話しかけへの返事を出せるか。自分から話した直後でも、返事の間隔（短め）が空いていれば返す */
  private canReply(id: CountryId): boolean {
    if (this.chatInFlight.has(id)) return false;
    const last = this.lastReplyAt.get(id);
    return last === undefined || this.now() - last >= this.config.replyIntervalMs;
  }

  /**
   * LLM に一言書かせてチャットに載せる。fallback があれば、LLM が使えないときや失敗したときにそれを載せる
   * reply が true なら話しかけへの返事として、返事の間隔で判断する
   * 話したら true（呼び出しを始めた・代わりの文を載せた）
   */
  private speak(id: CountryId, channel: ChatChannel, prompt: string, fallback?: string, reply = false): boolean {
    const post = (text: string) => {
      const c = this.hooks.getState().countries[id];
      if (c.controller !== 'ai' || c.capitulated) return;
      this.hooks.postChat(id, channel, text);
      if (reply) console.log(`[LLM CPU] ルーム ${this.hooks.getState().roomId}: ${id} が${channel === 'ally' ? '同盟' : '全体'}チャットで返事`);
    };
    const ready = reply ? this.canReply(id) : this.canChat(id);
    if (!ready || unavailableReason() || !this.takeBudget()) {
      if (!fallback || this.chatInFlight.has(id)) return false;
      this.lastChatAt.set(id, this.now());
      post(fallback);
      return true;
    }
    this.lastChatAt.set(id, this.now());
    if (reply) this.lastReplyAt.set(id, this.now());
    this.chatInFlight.add(id);
    askLlm({ system: systemFor(channel), user: prompt, maxTokens: 1000 })
      .then((r) => {
        if (!this.alive || this.stopped) return;
        if (!r.ok) {
          if (!r.skipped) console.warn(`[LLM CPU] ${id} チャット: ${r.reason}（${fallback ? '決まった文を出す' : '発言しない'}）`);
          if (fallback) post(fallback);
          return;
        }
        const text = cleanChat(r.value) ?? fallback;
        if (text && isPass(text)) console.log(`[LLM CPU] ルーム ${this.hooks.getState().roomId}: ${id} は口をはさまないことにした`);
        else if (text) post(text);
        else console.warn(`[LLM CPU] ${id} チャット: 返事が空だった（発言しない）`);
      })
      .catch((err) => console.warn(`[LLM CPU] ${id} チャット:`, err instanceof Error ? err.message : err))
      .finally(() => this.chatInFlight.delete(id));
    return true;
  }

  /** 部屋全体の「自分から話しかける」間隔が空いているか */
  private proactiveReady(): boolean {
    return this.lastProactiveAt === null || this.now() - this.lastProactiveAt >= PROACTIVE_INTERVAL_MS;
  }

  /** 同盟に人間のプレイヤーがいるか */
  private hasHumanAlly(id: CountryId): boolean {
    const state = this.hooks.getState();
    return alliesOf(state, id).some((x) => state.countries[x].controller === 'human');
  }

  /** 参謀が決めた「人間への一言」を載せる（追加の呼び出しはしない） */
  private postProactive(id: CountryId, channel: ChatChannel, text: string): void {
    const state = this.hooks.getState();
    if (humanCountries(state, id).length === 0) return;
    if (channel === 'ally' && !this.hasHumanAlly(id)) return;
    if (!this.proactiveReady() || !this.canChat(id)) return;
    const clean = cleanChat(text);
    if (!clean) return;
    this.lastProactiveAt = this.now();
    this.lastChatAt.set(id, this.now());
    this.hooks.postChat(id, channel, clean);
  }

  /** 人間のプレイヤーが同盟に加わったら、同盟チャットで挨拶する */
  private greetNewAllies(id: CountryId): void {
    const state = this.hooks.getState();
    const now = new Set(alliesOf(state, id));
    const before = this.knownAllies.get(id);
    this.knownAllies.set(id, now);
    if (!before) return; // 最初の日は覚えるだけ（最初から同盟の相手には挨拶しない）
    const added = [...now].filter((x) => !before.has(x) && state.countries[x].controller === 'human');
    if (added.length === 0 || !this.proactiveReady()) return;
    if (this.speak(id, 'ally', allyGreetingPrompt(state, id, visibleSummary(state, id), added))) this.lastProactiveAt = this.now();
  }

  /**
   * 人間の書き込みを受け取る（CPU国の発言はここに渡さない＝CPU同士の会話は連鎖しない）
   * 名前で話しかけられた CPU 国が、同じチャンネルで返事をする
   */
  onHumanChat(msg: ChatMessage): void {
    if (!this.alive || this.stopped) return;
    const state = this.hooks.getState();
    const ids = this.countries();
    // 同盟チャットは、書いた人と同じ同盟の CPU 国にだけ見える
    const hears = (id: CountryId) => msg.channel === 'all' || !!(msg.countryId && sameFaction(state, id, msg.countryId));
    const named = ids.filter((id) => hears(id) && isAddressed(state, id, msg.text));
    if (named.length > 0) {
      for (const id of named) this.replyTo(id, msg, false);
      return;
    }
    const where = msg.channel === 'ally' ? '同盟' : '全体';
    if (msg.channel === 'ally') {
      // 同盟チャットは同盟国あての書き込みなので、名前が無くても同盟の CPU 国のうち1か国が返す
      const who = ids.find((id) => hears(id) && this.canReply(id)) ?? ids.find((id) => hears(id));
      if (who) this.replyTo(who, msg, true);
      else console.log(`[LLM CPU] ルーム ${state.roomId}: 同盟チャットの書き込みに、返事をする国なし（同盟に CPU 国がいない）`);
      return;
    }
    // 全体チャットで名前を呼ばない書き込み：人間どうしの話でなければ、いちばん関係のありそうな CPU 国が1か国返す
    if (addressedToOther(state, msg, this.hooks.chatLog(), ids)) {
      console.log(`[LLM CPU] ルーム ${state.roomId}: ${where}チャットの書き込みはほかの相手あてなので、返事しない`);
      return;
    }
    // 少し前に全体チャットで話した CPU 国がいれば、その国あての続きとみなす（話したばかりなら少し待って返す）
    const partner = this.conversationPartner(msg, ids);
    if (partner) {
      this.replyTo(partner, msg, true);
      return;
    }
    if (this.lastUnnamedAt !== null && this.now() - this.lastUnnamedAt < UNNAMED_REPLY_INTERVAL_MS) {
      console.log(`[LLM CPU] ルーム ${state.roomId}: 名前の無い書き込みへの返事は${UNNAMED_REPLY_INTERVAL_MS / 1000}秒に1回までなので、今回は返事しない`);
      return;
    }
    const who = this.pickListener(msg, ids);
    if (!who) {
      console.log(`[LLM CPU] ルーム ${state.roomId}: ${where}チャットの書き込みに、すぐ返事できる国なし`);
      return;
    }
    if (this.replyTo(who, msg, true)) this.lastUnnamedAt = this.now();
  }

  /** 少し前に全体チャットで話した CPU 国（いちばん新しい発言の国）。いなければ null */
  private conversationPartner(msg: ChatMessage, ids: CountryId[]): CountryId | null {
    const last = this.hooks
      .chatLog()
      .filter((m) => m.channel === 'all' && m.from.startsWith('cpu:') && m.countryId && m.at >= msg.at - CONVERSATION_WINDOW_MS)
      .at(-1);
    const id = last?.countryId as CountryId | undefined;
    return id && ids.includes(id) ? id : null;
  }

  /**
   * 名前を呼ばない全体チャットの書き込みに返す国を選ぶ（すぐ返事できる国の中から）
   * 1. 書いた人の同盟国 2. 書いた人の隣の国 3. そのほか
   */
  private pickListener(msg: ChatMessage, ids: CountryId[]): CountryId | null {
    const state = this.hooks.getState();
    const free = ids.filter((id) => this.canReply(id));
    if (free.length === 0) return null;
    const sender = msg.countryId;
    const allies = sender ? alliesOf(state, sender) : [];
    const near = sender ? neighborsOf(state, sender) : [];
    for (const group of [allies, near]) {
      const hit = group.find((id) => free.includes(id));
      if (hit) return hit;
    }
    return free[0];
  }

  /**
   * 話しかけに返事をする。すぐ返せないときは覚えておき、間隔が空いたら返す
   * unnamed は名前を呼ばれていない書き込み（口をはさむと不自然なら返事しない）
   */
  private replyTo(id: CountryId, msg: ChatMessage, unnamed: boolean): boolean {
    const state = this.hooks.getState();
    const why = unavailableReason();
    if (why) {
      console.log(`[LLM CPU] ルーム ${state.roomId}: ${id} は話しかけに返事できない（${why}）`);
      return false;
    }
    if (!this.canReply(id)) {
      this.pendingReplies.set(id, { msg, unnamed });
      console.log(`[LLM CPU] ルーム ${state.roomId}: ${id} は話したばかりなので、少し待って返事する`);
      return false;
    }
    this.pendingReplies.delete(id);
    const log = this.hooks.chatLog();
    const visible = log.filter((m) => m.channel === 'all' || (m.countryId && sameFaction(state, id, m.countryId)));
    const spoke = this.speak(id, msg.channel, replyPrompt(state, id, visibleSummary(state, id), msg, visible, unnamed), undefined, true);
    if (!spoke) console.log(`[LLM CPU] ルーム ${state.roomId}: ${id} は話しかけに返事できない（呼び出しの上限）`);
    return spoke;
  }

  /** 待たせていた返事を、間隔が空いた国から返す（毎日1回見る） */
  private flushPendingReplies(ids: CountryId[]): void {
    for (const [id, p] of [...this.pendingReplies]) {
      if (!ids.includes(id)) {
        this.pendingReplies.delete(id);
        continue;
      }
      if (this.canReply(id)) this.replyTo(id, p.msg, p.unnamed);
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
      const d = state.declarations.find((x) => x.from === e.from && x.to === e.country);
      if (ids.includes(e.from) && d && this.hasHumanAlly(e.from)) {
        // 人間の同盟国には、同盟チャットで開戦日と相手を知らせる（LLM が使えなくても決まった文で知らせる）
        const start = state.day + d.daysLeft;
        this.speak(e.from, 'ally', warNoticePrompt(state, e.from, visibleSummary(state, e.from), e.country, start), warNoticeText(state, e.from, e.country, start));
      } else {
        talk(e.from, `あなたの国が${name(e.country)}に宣戦を通告した`);
      }
    } else if (e.kind === 'warStarted') {
      talk(e.country, `${name(e.enemy)}との戦争が始まった`);
    } else if (e.kind === 'allianceExitNotice') {
      talk(e.country, `${name(e.from)}が同盟を抜けると通告してきた`);
    }
  }
}
