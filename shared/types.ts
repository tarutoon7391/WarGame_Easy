// サーバーとクライアントで共有する型。
// ゲーム状態の「正しい値」はサーバーだけが持ち、クライアントは buildView() で作った見え方を受け取る。

export type CountryId = 'GER' | 'SOV' | 'ENG' | 'FRA' | 'JAP';
export type Terrain = 'plain' | 'mountain' | 'river';
export type DivisionType = 'infantry' | 'tank';
export type BuildItem = 'infantry' | 'tank' | 'civFactory' | 'milFactory';
export type Controller = 'human' | 'ai';

/** 州（マップ上の点） */
export type State = {
  id: string;
  name: string;
  x: number;
  y: number;
  owner: CountryId; // 現在の支配国
  core: CountryId; // 元々の国
  terrain: Terrain;
  civFactories: number;
  milFactories: number;
  factorySlots: number;
  manpower: number; // 毎日この州から国の人的資源に加算される量
  victoryPoints: number;
  isCapital: boolean;
};

/** 隣接（線）。sea=true は海上ルート。length は海上ルートの長さ倍率（省略時1） */
export type Edge = { a: string; b: string; sea: boolean; length?: number; name?: string };

/**
 * 人間もAIも、この形の命令をサーバーのキューに入れるだけ。
 * サーバーは送り主を区別せず、tick の最初にまとめて検証・実行する。
 */
export type Command =
  | { type: 'move'; countryId: CountryId; divisionIds: string[]; toStateId: string }
  | { type: 'assignFront'; countryId: CountryId; divisionIds: string[]; targetCountryId: CountryId } // 自国IDを指定すると割り当て解除
  | { type: 'setOffensive'; countryId: CountryId; targetCountryId: CountryId; on: boolean }
  | { type: 'build'; countryId: CountryId; item: BuildItem; stateId?: string }
  | { type: 'cancelBuild'; countryId: CountryId; queueItemId: string }
  | { type: 'startFocus'; countryId: CountryId; focusId: string }
  | { type: 'declareWar'; countryId: CountryId; targetCountryId: CountryId }
  | { type: 'proposeAlliance'; countryId: CountryId; targetCountryId: CountryId }
  | { type: 'respondAlliance'; countryId: CountryId; fromCountryId: CountryId; accept: boolean };

export type Division = {
  id: string;
  owner: CountryId;
  type: DivisionType;
  stateId: string; // 今いる州（移動中・攻撃中は出発元）
  strength: number; // 0〜100
  org: number; // 組織力
  path: string[]; // この先に通る州（次の行き先は moveTo）
  moveTo: string | null; // 今向かっている隣の州
  moveDaysLeft: number;
  moveDaysTotal: number;
  attacking: string | null; // 攻撃中の州
  attackBySea: boolean;
  front: CountryId | null; // 割り当てられた国境（相手国）
  frontStateId: string | null; // 国境のどの州に配置されているか
};

export type ProductionItem = { id: string; item: 'infantry' | 'tank'; progress: number; cost: number };
export type ConstructionItem = {
  id: string;
  item: 'civFactory' | 'milFactory';
  stateId: string;
  progress: number;
  cost: number;
};

export type WarPrepEffect = { target: CountryId | 'all'; days: number };

export type FocusEffect = {
  civFactories?: number;
  milFactories?: number;
  factorySlots?: number;
  manpowerPct?: number; // 人的資源の増加率 (+0.2 = +20%)
  manpowerFlat?: number; // 一度だけ人的資源を加算
  attackPct?: number;
  defensePct?: number;
  productionPct?: number;
  constructionPct?: number;
  seaAttackPct?: number; // 海上ルート経由の攻撃ペナルティを軽くする
  warPrep?: WarPrepEffect[]; // 宣戦布告にかかる日数（負で短縮）
};

export type Focus = {
  id: string;
  country: CountryId;
  name: string;
  description: string;
  x: number; // ツリー表示用の列
  y: number; // ツリー表示用の行
  requires: string[]; // すべて完了が必要
  requiresAny?: string[]; // どれか1つ完了が必要
  exclusive?: string[]; // どれかを完了・進行中なら選べない
  effects: FocusEffect;
};

export type Modifiers = {
  attack: number;
  defense: number;
  manpower: number;
  production: number;
  construction: number;
  seaAttack: number;
  warPrep: Partial<Record<CountryId, number>>;
  warPrepAll: number;
};

/** LLM作戦部（またはモック）が返す方針。数値計算や戦闘結果は含まない */
export type Policy = {
  nextFocusId: string | null;
  productionRatio: { infantry: number; tank: number; factories: number }; // 合計1.0
  warTargets: CountryId[];
  allianceProposals: CountryId[];
  allianceResponses: { from: CountryId; accept: boolean }[];
  statement: string;
};

export type PolicySource = 'default' | 'mock' | 'llm';

export type Country = {
  id: CountryId;
  name: string;
  color: string;
  textColor: string;
  controller: Controller;
  capital: string;
  manpowerPool: number;
  productionQueue: ProductionItem[];
  constructionQueue: ConstructionItem[];
  focusDone: string[];
  currentFocus: { id: string; daysLeft: number } | null;
  modifiers: Modifiers;
  faction: string | null;
  offensives: CountryId[];
  capitulated: boolean;
  capitulatedDay: number | null;
  policy: Policy;
  policySource: PolicySource;
  policyDay: number;
};

export type War = { a: CountryId; b: CountryId; since: number };
export type WarDeclaration = { from: CountryId; to: CountryId; daysLeft: number; total: number };
export type AllianceProposal = { from: CountryId; to: CountryId; day: number };
export type Faction = { id: string; name: string; members: CountryId[] };

export type Battle = {
  stateId: string;
  attackers: CountryId[];
  defenders: CountryId[];
  attackerDivisions: number;
  defenderDivisions: number;
  attackerOrg: number; // 0〜1（平均）
  defenderOrg: number; // 0〜1（平均）
  fromStateIds: string[];
  startedDay: number;
};

export type NewsKind =
  | 'war'
  | 'declaration'
  | 'capitulation'
  | 'alliance'
  | 'statement'
  | 'focus'
  | 'capture'
  | 'info'
  | 'game';

export type NewsItem = {
  id: number;
  day: number;
  kind: NewsKind;
  text: string;
  countries: CountryId[];
};

export type GameOver = {
  winner: CountryId;
  reason: 'victoryPoints' | 'conquest';
  scores: Record<CountryId, number>;
  day: number;
};

export type GameState = {
  roomId: string;
  day: number; // 0 = 1936-01-01
  speed: number; // 1日あたり秒数
  paused: boolean;
  states: Record<string, State>;
  edges: Edge[];
  countries: Record<CountryId, Country>;
  divisions: Record<string, Division>;
  wars: War[];
  declarations: WarDeclaration[];
  proposals: AllianceProposal[];
  factions: Faction[];
  battles: Battle[];
  news: NewsItem[];
  nextId: number;
  rngState: number;
  gameOver: GameOver | null;
};

/** クライアントに送る「その国から見た」状態。Phase 1 では全情報を見せる */
export type GameView = Omit<GameState, 'rngState' | 'nextId' | 'edges'> & {
  viewer: CountryId | null;
};

/** 接続時に一度だけ送る変化しないデータ */
export type StaticData = {
  edges: Edge[];
  focuses: Focus[];
  startDate: string;
  endDay: number;
  speedOptions: number[];
};

export type CountryMeta = {
  id: CountryId;
  name: string;
  color: string;
  textColor: string;
  summary: string;
  civFactories: number;
  milFactories: number;
  divisions: number;
};

// ---- Socket.io イベント ----
export type ServerToClient = {
  welcome: (data: { countries: CountryMeta[]; llmMode: 'llm' | 'mock' }) => void;
  joined: (data: { roomId: string; token: string; countryId: CountryId; static: StaticData }) => void;
  state: (view: GameView) => void;
  commandRejected: (data: { command: Command; reason: string }) => void;
  errorMessage: (data: { message: string }) => void;
};

export type ClientToServer = {
  startGame: (data: { countryId: CountryId }) => void;
  resumeGame: (data: { roomId: string; token: string }) => void;
  leaveGame: () => void;
  command: (command: Command) => void;
  setSpeed: (data: { seconds: number }) => void;
  setPaused: (data: { paused: boolean }) => void;
};
