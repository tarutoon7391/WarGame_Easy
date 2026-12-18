// ルーム（ロビー＋ゲーム）。だれが参加していて、どの国を動かすかを持つ。
// ソケットには触らない（index.ts がつなぐ）ので、テストでそのまま動かせる。
import crypto from 'node:crypto';
import { MATCH_SETTINGS } from '../../shared/constants';
import type { ChatChannel, ChatMessage, CountryId, MatchPhase, MatchView, PlayerInfo } from '../../shared/types';
import { isPlayableId, sameFaction } from './game/helpers';
import type { Room } from './room';

export type Player = {
  id: string;
  token: string; // 再接続用の合言葉（本人にだけ渡す）
  name: string;
  countryId: CountryId | null;
  connected: boolean;
  lastSeen: number;
};

/** 失敗したときの理由（そのまま画面に出す） */
export type MatchError = string;

export function normalizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[\s　]+/g, ' ').trim() : '';
  return [...s].slice(0, MATCH_SETTINGS.NAME_MAX).join('') || '名無し';
}

export function normalizeCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.toUpperCase().replace(/[^0-9A-Z]/g, '') : '';
}

export function newCode(exists: (code: string) => boolean): string {
  const chars = MATCH_SETTINGS.CODE_CHARS;
  for (;;) {
    let code = '';
    const bytes = crypto.randomBytes(MATCH_SETTINGS.CODE_LENGTH);
    for (const b of bytes) code += chars[b % chars.length];
    if (!exists(code)) return code;
  }
}

export class Match {
  readonly code: string;
  phase: MatchPhase = 'lobby';
  players: Player[] = [];
  hostId: string | null = null;
  room: Room | null = null;
  /** IF世界線を使うか（ホストがロビーで決める。最初はON） */
  ifRoutes = true;
  /** 同盟あり（ホストがロビーで決める。最初はあり） */
  alliances = true;
  /** サドンデス（ホストがロビーで決める。最初はなし） */
  suddenDeath = false;
  /** 1人用の「自分で決める」で指定された道（国 → 道のID か 'historical'） */
  fixedRoutes: Record<CountryId, string> = {};
  readonly createdAt = Date.now();
  /** チャットの記録。to は読める人（プレイヤーID）。null なら全員 */
  private chatLog: { msg: ChatMessage; to: string[] | null }[] = [];
  private chatSeq = 0;
  private chatLast = new Map<string, number>();

  constructor(code: string) {
    this.code = code;
  }

  // ---- 参加・退出 ----

  addPlayer(rawName: string): Player | MatchError {
    if (this.phase !== 'lobby') return 'このルームはもうゲームが始まっています';
    if (this.players.length >= MATCH_SETTINGS.MAX_PLAYERS) return `満員です（${MATCH_SETTINGS.MAX_PLAYERS}人まで）`;
    const player: Player = {
      id: crypto.randomBytes(6).toString('hex'),
      token: crypto.randomBytes(16).toString('hex'),
      name: this.uniqueName(normalizeName(rawName)),
      countryId: null,
      connected: true,
      lastSeen: Date.now(),
    };
    this.players.push(player);
    if (!this.hostId) this.hostId = player.id;
    return player;
  }

  /** 名前がかぶったら「名前2」のように番号を付ける */
  private uniqueName(name: string): string {
    const used = new Set(this.players.map((p) => p.name));
    if (!used.has(name)) return name;
    for (let i = 2; ; i++) {
      const suffix = String(i);
      const base = [...name].slice(0, MATCH_SETTINGS.NAME_MAX - suffix.length).join('');
      if (!used.has(base + suffix)) return base + suffix;
    }
  }

  byToken(token: unknown): Player | undefined {
    return typeof token === 'string' ? this.players.find((p) => p.token === token) : undefined;
  }

  byId(id: string | undefined): Player | undefined {
    return id ? this.players.find((p) => p.id === id) : undefined;
  }

  /**
   * プレイヤーが抜ける。ゲーム中なら国を AI に任せる。
   * ホストが抜けたら次の人（つながっている人を優先）がホストになる。
   */
  removePlayer(id: string): Player | undefined {
    const player = this.byId(id);
    if (!player) return undefined;
    this.players = this.players.filter((p) => p.id !== id);
    if (this.phase === 'playing' && player.countryId && this.room) {
      this.room.handOverToAi(player.countryId, player.name);
    }
    if (this.hostId === id) this.pickNewHost();
    return player;
  }

  private pickNewHost(): void {
    const next = this.players.find((p) => p.connected) ?? this.players[0];
    this.hostId = next?.id ?? null;
  }

  setConnected(id: string, connected: boolean): void {
    const p = this.byId(id);
    if (!p) return;
    p.connected = connected;
    p.lastSeen = Date.now();
  }

  get empty(): boolean {
    return this.players.length === 0;
  }

  get connectedCount(): number {
    return this.players.filter((p) => p.connected).length;
  }

  // ---- 国選び・開始 ----

  pick(playerId: string, countryId: CountryId | null): MatchError | null {
    const p = this.byId(playerId);
    if (!p) return 'ルームにいません';
    if (this.phase !== 'lobby') return 'ゲームが始まったあとは国を変えられません';
    if (countryId === null) {
      p.countryId = null;
      return null;
    }
    if (!isPlayableId(countryId)) return 'その国はありません';
    const owner = this.players.find((x) => x.countryId === countryId);
    if (owner && owner.id !== playerId) return `${owner.name}さんが選んでいます`;
    p.countryId = countryId;
    return null;
  }

  /** ロビーでルームの設定を変える（ホストだけ） */
  setOption(playerId: string, opts: { ifRoutes?: unknown; alliances?: unknown; suddenDeath?: unknown }): MatchError | null {
    if (this.phase !== 'lobby') return 'ゲームが始まったあとは変えられません';
    if (playerId !== this.hostId) return '設定を変えられるのはホストだけです';
    if (typeof opts.ifRoutes === 'boolean') this.ifRoutes = opts.ifRoutes;
    if (typeof opts.alliances === 'boolean') this.alliances = opts.alliances;
    if (typeof opts.suddenDeath === 'boolean') this.suddenDeath = opts.suddenDeath;
    return null;
  }

  /** 開始できるか。できないときは理由 */
  startError(playerId: string): MatchError | null {
    if (this.phase !== 'lobby') return 'ゲームはもう始まっています';
    if (playerId !== this.hostId) return 'ゲームを始められるのはホストだけです';
    const waiting = this.players.filter((p) => p.connected && !p.countryId);
    if (waiting.length) return `${waiting.map((p) => p.name).join('・')}さんが国を選んでいません`;
    if (!this.players.some((p) => p.countryId)) return 'だれも国を選んでいません';
    return null;
  }

  /**
   * ゲームを始める。国を選ばないまま切断している人はここで外す。
   * makeRoom には人間が動かす国を渡す（ほかの国は AI）。
   */
  start(playerId: string, makeRoom: (humanCountries: CountryId[]) => Room): MatchError | null {
    const err = this.startError(playerId);
    if (err) return err;
    this.players = this.players.filter((p) => p.countryId);
    if (!this.byId(this.hostId ?? undefined)) this.pickNewHost();
    this.room = makeRoom(this.players.map((p) => p.countryId!));
    this.phase = 'playing';
    return null;
  }

  // ---- 速度・一時停止 ----

  /** 速度と一時停止を変えられるか：ホスト。ホストが切断中なら誰でも */
  canControl(playerId: string): boolean {
    if (playerId === this.hostId) return true;
    const host = this.byId(this.hostId ?? undefined);
    return !host || !host.connected;
  }

  // ---- チャット ----

  /**
   * チャットを送る。ally は送った時点で同じ同盟の人（と自分）にだけ届く。
   * 返す to は届ける相手（null なら全員）
   */
  postChat(playerId: string, channel: unknown, rawText: unknown): { msg: ChatMessage; to: string[] | null } | MatchError {
    const p = this.byId(playerId);
    if (!p) return 'ルームにいません';
    if (channel !== 'all' && channel !== 'ally') return 'チャンネルが正しくありません';
    const text = typeof rawText === 'string' ? [...rawText.replace(/[\r\n\t]+/g, ' ').trim()].slice(0, MATCH_SETTINGS.CHAT_MAX).join('') : '';
    if (!text) return 'メッセージが空です';
    const now = Date.now();
    if (now - (this.chatLast.get(playerId) ?? 0) < MATCH_SETTINGS.CHAT_INTERVAL_MS) return '少し待ってから送ってください';
    let to: string[] | null = null;
    if (channel === 'ally') {
      const state = this.room?.state;
      const mine = p.countryId;
      if (!state || !mine || !state.countries[mine].faction) return '同盟を結んでいないので、同盟チャットは使えません';
      to = this.players.filter((x) => x.countryId && sameFaction(state, mine, x.countryId)).map((x) => x.id);
    }
    this.chatLast.set(playerId, now);
    const msg: ChatMessage = {
      id: ++this.chatSeq,
      channel: channel as ChatChannel,
      from: p.id,
      name: p.name,
      countryId: p.countryId,
      text,
      at: now,
      day: this.room ? this.room.state.day : null,
    };
    this.chatLog.push({ msg, to });
    if (this.chatLog.length > MATCH_SETTINGS.CHAT_KEEP) this.chatLog.splice(0, this.chatLog.length - MATCH_SETTINGS.CHAT_KEEP);
    return { msg, to };
  }

  /**
   * LLM CPU国の発言を載せる（プレイヤーではないので、送り主は cpu:国id）
   * ally は、その国と同じ同盟の人にだけ届く
   */
  postCpuChat(countryId: CountryId, channel: ChatChannel, text: string): { msg: ChatMessage; to: string[] | null } | null {
    const state = this.room?.state;
    if (!state) return null;
    let to: string[] | null = null;
    if (channel === 'ally') {
      if (!state.countries[countryId].faction) return null;
      to = this.players.filter((x) => x.countryId && sameFaction(state, countryId, x.countryId)).map((x) => x.id);
    }
    const msg: ChatMessage = {
      id: ++this.chatSeq,
      channel,
      from: `cpu:${countryId}`,
      name: state.countries[countryId].name,
      countryId,
      text: [...text].slice(0, MATCH_SETTINGS.CHAT_MAX).join(''),
      at: Date.now(),
      day: state.day,
    };
    this.chatLog.push({ msg, to });
    if (this.chatLog.length > MATCH_SETTINGS.CHAT_KEEP) this.chatLog.splice(0, this.chatLog.length - MATCH_SETTINGS.CHAT_KEEP);
    return { msg, to };
  }

  /** チャットの記録をすべて（LLM CPU国が読む。同盟チャットの絞り込みは読む側でする） */
  allChat(): ChatMessage[] {
    return this.chatLog.map((x) => x.msg);
  }

  /** その人が読めるこれまでのチャット */
  chatHistory(playerId: string): ChatMessage[] {
    return this.chatLog.filter((x) => !x.to || x.to.includes(playerId)).map((x) => x.msg);
  }

  // ---- 画面に送る形 ----

  view(forPlayerId: string): MatchView {
    return {
      code: this.code,
      phase: this.phase,
      you: forPlayerId,
      players: this.players.map(
        (p): PlayerInfo => ({
          id: p.id,
          name: p.name,
          countryId: p.countryId,
          connected: p.connected,
          host: p.id === this.hostId,
        }),
      ),
      maxPlayers: MATCH_SETTINGS.MAX_PLAYERS,
      ifRoutes: this.ifRoutes,
      alliances: this.alliances,
      suddenDeath: this.suddenDeath,
    };
  }
}
