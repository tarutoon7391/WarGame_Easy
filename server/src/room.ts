// ルーム = 1つのゲーム（時計・命令キュー・AI）。誰がどの国を動かすかは match.ts が決める
import { SPEED_OPTIONS } from '../../shared/constants';
import type { Command, CountryId, GameState } from '../../shared/types';
import { buildAiIndex, newFieldMemory, runAutoBuild, runFieldAI, type FieldMemory } from './ai/field';
import type { LlmConfig } from './ai/llm';
import { GeneralStaff } from './ai/staff';
import { processCommands } from './game/commands';
import { newContext, type GameEvent, type RejectedCommand, type TickContext } from './game/events';
import { addNews } from './game/helpers';
import { applyDevScenario } from './devScenario';
import { createInitialState } from './game/state';
import { runDay } from './game/tick';

export type RoomOptions = {
  id: string;
  humanCountries: CountryId[];
  seed?: number;
  /** IF世界線を使う */
  ifRoutes?: boolean;
  /** 道をくじで決めずに指定する国 */
  fixedRoutes?: Record<CountryId, string>;
  /** 同盟あり（省略時はあり） */
  alliances?: boolean;
  /** サドンデス */
  suddenDeath?: boolean;
  llm: LlmConfig | null;
  /** 作戦部（テンプレ）のあと・現場層の前に毎回呼ぶ（LLM CPU国が方針を重ねる口） */
  afterStaff?: (room: Room, events: GameEvent[]) => void;
  /** テスト用：1日のミリ秒を固定する */
  msPerDayOverride?: number;
  onUpdate?: (room: Room) => void;
  onRejected?: (room: Room, rejected: RejectedCommand[]) => void;
};

export class Room {
  readonly id: string;
  readonly state: GameState;
  readonly staff: GeneralStaff;
  readonly createdAt = Date.now();
  lastSeen = Date.now();
  private queue: Command[] = [];
  private timer: NodeJS.Timeout | null = null;
  private pausedFlush: NodeJS.Timeout | null = null;
  private fieldMemory = new Map<CountryId, FieldMemory>();
  private disposed = false;

  constructor(private readonly opts: RoomOptions) {
    this.id = opts.id;
    this.state = createInitialState({ roomId: opts.id, humanCountries: opts.humanCountries, seed: opts.seed, ifRoutes: opts.ifRoutes, fixedRoutes: opts.fixedRoutes, alliances: opts.alliances, suddenDeath: opts.suddenDeath });
    if (process.env.WG_SCENARIO) applyDevScenario(this.state, process.env.WG_SCENARIO);
    this.staff = new GeneralStaff(() => this.state, opts.llm);
  }

  /** ゲーム開始（AIの初期方針を入れ、時計を動かす） */
  start(autoRun = true): void {
    this.staff.start();
    this.opts.afterStaff?.(this, []);
    this.collectAiCommands();
    if (autoRun) this.schedule();
  }

  dispose(): void {
    this.disposed = true;
    this.staff.dispose();
    if (this.timer) clearTimeout(this.timer);
    if (this.pausedFlush) clearTimeout(this.pausedFlush);
    this.timer = null;
  }

  /** 人間もAIも、ここに命令を入れるだけ */
  enqueue(cmd: Command): void {
    this.queue.push(cmd);
    // 一時停止中は命令だけすぐ処理する（時間は進めない）
    if (this.state.paused && !this.pausedFlush) {
      this.pausedFlush = setTimeout(() => {
        this.pausedFlush = null;
        this.flushWhilePaused();
      }, 30);
    }
  }

  /** 人間が抜けた国を AI に任せる（降伏済み・終了後は何もしない） */
  handOverToAi(countryId: CountryId, playerName: string): void {
    const c = this.state.countries[countryId];
    if (c.controller === 'ai') return;
    c.controller = 'ai';
    if (c.capitulated || this.state.gameOver) return;
    this.staff.adopt(countryId);
    addNews(this.state, 'info', `${playerName}が退出した。${c.name}はAIが引き継ぐ。`, [countryId]);
    this.opts.onUpdate?.(this);
  }

  setSpeed(seconds: number): void {
    if (!SPEED_OPTIONS.includes(seconds)) return;
    this.state.speed = seconds;
    this.schedule();
    this.opts.onUpdate?.(this);
  }

  setPaused(paused: boolean): void {
    if (this.state.gameOver) paused = true;
    this.state.paused = paused;
    if (paused) this.flushWhilePaused();
    this.schedule();
    this.opts.onUpdate?.(this);
  }

  private msPerDay(): number {
    return this.opts.msPerDayOverride ?? this.state.speed * 1000;
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.disposed || this.state.paused || this.state.gameOver) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.step();
      this.schedule();
    }, this.msPerDay());
  }

  /** 1日進める */
  step(): TickContext {
    const ctx = newContext();
    const queue = this.queue;
    this.queue = [];
    runDay(this.state, ctx, queue);
    this.staff.onDay(ctx.events);
    this.opts.afterStaff?.(this, ctx.events);
    this.collectAiCommands();
    if (ctx.rejected.length) this.opts.onRejected?.(this, ctx.rejected);
    this.opts.onUpdate?.(this);
    return ctx;
  }

  /** テスト・シミュレーション用：時計を使わずに n 日進める */
  runDays(n: number): void {
    for (let i = 0; i < n && !this.state.gameOver; i++) this.step();
  }

  private flushWhilePaused(): void {
    if (this.disposed || this.queue.length === 0) return;
    const ctx = newContext();
    const queue = this.queue;
    this.queue = [];
    processCommands(this.state, ctx, queue);
    this.staff.onDay(ctx.events);
    this.opts.afterStaff?.(this, ctx.events);
    if (ctx.rejected.length) this.opts.onRejected?.(this, ctx.rejected);
    this.opts.onUpdate?.(this);
  }

  /** AI現場層が翌日の命令を作ってキューに入れる */
  private collectAiCommands(): void {
    const index = buildAiIndex(this.state);
    for (const c of Object.values(this.state.countries)) {
      // 人間の国：自動生産をオンにしていれば、工場・師団だけAIと同じ決め方で足す
      if (c.controller === 'human' && c.autoBuild) {
        for (const cmd of runAutoBuild(this.state, c.id, index)) this.queue.push(cmd);
        continue;
      }
      if (c.controller !== 'ai' || c.capitulated) continue;
      let memory = this.fieldMemory.get(c.id);
      if (!memory) this.fieldMemory.set(c.id, (memory = newFieldMemory()));
      for (const cmd of runFieldAI(this.state, c.id, memory, index)) this.queue.push(cmd);
    }
  }
}
