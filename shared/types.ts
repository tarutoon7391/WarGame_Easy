// サーバーとクライアントで共有する型。
// ゲーム状態の「正しい値」はサーバーだけが持ち、クライアントは buildView() で作った見え方を受け取る。
import type { Intel } from './intel';

/** 国のID。主要国（プレイ可能）は MAJOR_IDS、それ以外は小国（server/data/countries.json） */
export type CountryId = string;
export type Terrain = 'plain' | 'mountain' | 'river';
/** 基本の兵科（地図の形・数え方はこの2つにまとめる） */
export type DivisionKind = 'infantry' | 'tank';
/** 主要国だけが作れる独自の師団（最初から作れる。中身は shared/constants.ts の DIVISION_STATS） */
export type SpecialDivisionType =
  | 'paratrooper'
  | 'heavyTank'
  | 'bomber'
  | 'legion'
  | 'alpini'
  | 'navalBrigade'
  | 'marine'
  | 'guerrilla';
export type DivisionType = DivisionKind | SpecialDivisionType;
export type BuildItem = DivisionType | 'civFactory' | 'milFactory';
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
  /** ヨーロッパ以外の国の州：ほかの国が持っているときだけ足される工場（画面には出さない。shared/captureBonus.ts） */
  captureCiv?: number;
  captureMil?: number;
};

/**
 * 隣接（線）。sea=true は海上ルート。length は海上ルートの長さ倍率（省略時1）。
 * dist は陸路の長さ（州の中心どうしの距離・地図の単位）。読み込むときに計算して入れる。
 * auto=true は、海に面した州どうしを近さで自動でつないだ海上ルート（地図には州を選んだときだけ線を出す）
 */
export type Edge = { a: string; b: string; sea: boolean; length?: number; name?: string; dist?: number; auto?: boolean };

/**
 * 人間もAIも、この形の命令をサーバーのキューに入れるだけ。
 * サーバーは送り主を区別せず、tick の最初にまとめて検証・実行する。
 */
export type Command =
  | { type: 'move'; countryId: CountryId; divisionIds: string[]; toStateId: string }
  // 自国IDを指定すると割り当て解除。line：地図に引いたライン（なぞった州）。あればその近くの国境だけに置く。なければ国境全体
  | { type: 'assignFront'; countryId: CountryId; divisionIds: string[]; targetCountryId: CountryId; line?: string[] }
  // attackerIds：攻勢に使う師団（その国境に割り当てた師団のうち、ほかは守りに残る）。省くと今の選び方のまま
  | { type: 'setOffensive'; countryId: CountryId; targetCountryId: CountryId; on: boolean; attackerIds?: string[] }
  | { type: 'build'; countryId: CountryId; item: BuildItem; stateId?: string }
  | { type: 'cancelBuild'; countryId: CountryId; queueItemId: string }
  | { type: 'startFocus'; countryId: CountryId; focusId: string }
  | { type: 'declareWar'; countryId: CountryId; targetCountryId: CountryId }
  | { type: 'proposeAlliance'; countryId: CountryId; targetCountryId: CountryId }
  | { type: 'respondAlliance'; countryId: CountryId; fromCountryId: CountryId; accept: boolean }
  /** 自分が同盟（陣営）から抜ける。抜けたあとは元の同盟国にも宣戦できる */
  | { type: 'leaveAlliance'; countryId: CountryId }
  | { type: 'cancelLeaveAlliance'; countryId: CountryId }
  // divisionIds：集結させる師団。省くと全師団。toStateId：集結させる自国の州。省くと首都
  | { type: 'rallyCapital'; countryId: CountryId; divisionIds?: string[]; toStateId?: string }
  /** 州の守備に割り当てる（stateId が null なら守備を解く） */
  | { type: 'assignGarrison'; countryId: CountryId; divisionIds: string[]; stateId: string | null }
  | { type: 'cancelRally'; countryId: CountryId }
  | { type: 'setAutoBuild'; countryId: CountryId; factories?: boolean; divisions?: boolean }
  /** 同盟国が始めた戦争に加わるか（人間の同盟国だけに届く「参加しますか？」への答え） */
  | { type: 'respondJoinWar'; countryId: CountryId; requestId: string; join: boolean }
  /** 戦争の提案：targetCountryId を一緒に攻めようと toCountryId を誘う。賛成されると、自分が宣戦して開戦したときに相手も自動で参戦する */
  | { type: 'proposeWar'; countryId: CountryId; targetCountryId: CountryId; toCountryId: CountryId }
  | { type: 'respondWarPact'; countryId: CountryId; pactId: string; accept: boolean }
  /** 戦争の約束をやめる（誘った側・誘われた側のどちらからでも） */
  | { type: 'cancelWarPact'; countryId: CountryId; pactId: string }
  /** 同盟国へ工場・人的資源を貸す。同盟でなくなる（解除・降伏）か、recallLoan で返ってくる */
  | { type: 'lend'; countryId: CountryId; toCountryId: CountryId; civ: number; mil: number; manpower: number }
  | { type: 'recallLoan'; countryId: CountryId; loanId: string }
  /** 停戦を申し込む（戦争中の相手へ）。AIの国はその場で答える。人が動かす国には「受けますか？」と届く */
  | { type: 'proposePeace'; countryId: CountryId; targetCountryId: CountryId }
  | { type: 'respondPeace'; countryId: CountryId; offerId: string; accept: boolean };

export type Division = {
  id: string;
  owner: CountryId;
  type: DivisionType;
  stateId: string; // 今いる州（移動中・攻撃中・沖で待機中は出発元）
  strength: number; // 0〜100
  org: number; // 組織力
  path: string[]; // この先に通る州（次の行き先は moveTo）。戦線の自動移動が使う
  /** 手動で命令された行き先。着くまで、味方の州は通り、戦争中の敵の州は攻めながら進む（止められるか着くまで続く） */
  goal: string | null;
  /** 攻撃に失敗するなどして、手前で止まっている相手の州。海からなら沖で待機している */
  haltedAt: string | null;
  /** 海の上にいる（上陸戦の最中・沖で待機・帰還中）。出発した州の守りには加わらない */
  afloat: boolean;
  /** 沖から出発地へ帰るまでの残り日数（0 なら帰還中ではない） */
  returnLeft: number;
  returnTotal: number;
  /** 補給が切れて何日目か（0 なら補給が届いている）。味方の州づたいに補給の拠点とつながっていないと増える */
  unsupplied: number;
  moveTo: string | null; // 今向かっている隣の州
  moveDaysLeft: number;
  moveDaysTotal: number;
  attacking: string | null; // 攻撃中の州
  attackBySea: boolean;
  front: CountryId | null; // 割り当てられた国境（相手国）
  frontStateId: string | null; // 国境のどの州に配置されているか
  /** 「首都に集結」の前にいた場所。「集結を解除」でここへ戻す（手動で動かすと消える） */
  rallyFrom: { front: CountryId | null; stateId: string } | null;
  /** 攻勢に加わらず、国境の守りに残る（攻勢で使う数を決めたときに、選ばれなかった師団）。国境が変わると外れる */
  hold?: boolean;
  /** 守備に割り当てた自国の州。国境の割り当て・範囲選択・集結では動かさず、離れたらこの州へ戻る。手で移動させると外れる */
  garrison?: string | null;
  /** 地図に引いたライン（なぞった州）。国境のうち、この州とその隣の州だけに置く。なければ国境全体 */
  frontLine?: string[];
};

export type ProductionItem = { id: string; item: DivisionType; progress: number; cost: number };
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
  /** 国境の守りを厚くする相手（LLM CPU国の参謀だけが入れる。無いときは今まで通り） */
  guardTargets?: CountryId[];
};

export type PolicySource = 'default' | 'mock' | 'llm';

export type Country = {
  id: CountryId;
  name: string;
  /** true = 主要国（プレイできる・勝敗に数える）。false = 小国（守るだけ・降伏すると併合される） */
  major: boolean;
  /** 総動員・首都移転・祖国防衛（防御上乗せ）がある国。小国はすべて、主要国では中華民国 */
  resilient: boolean;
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
  /** 総動員を済ませたか（小国。主要国に宣戦を通告された・攻められた時に1度だけ） */
  mobilized: boolean;
  /** 毎日の人的資源の上乗せ（人間が選んだ小国だけ。弱い国ほど多い。画面には出さない） */
  manpowerDaily: number;
  policy: Policy;
  policySource: PolicySource;
  policyDay: number;
  /** 自動生産（人間の国）。factories＝工場を自動で建てる、divisions＝師団を自動で作る。キューが少ないときだけ足す */
  autoBuild?: { factories: boolean; divisions: boolean };
};

export type War = { a: CountryId; b: CountryId; since: number };
export type WarDeclaration = { from: CountryId; to: CountryId; daysLeft: number; total: number };
export type AllianceProposal = { from: CountryId; to: CountryId; day: number };
/** 同盟の解除通告。daysLeft 日たつと、その国は同盟から抜ける（それまでは同盟国のまま） */
export type AllianceExit = { country: CountryId; daysLeft: number; total: number };
export type Faction = { id: string; name: string; members: CountryId[] };
/**
 * 参戦の確認。同盟国（ally）が enemy と開戦したとき、人間が動かす同盟国（country）に届く。
 * 参加する → enemy の側と戦争になる。参加しない・期限切れ → 戦争にならない
 */
export type JoinRequest = { id: string; country: CountryId; ally: CountryId; enemy: CountryId; day: number; daysLeft: number };
/**
 * 戦争の約束。from が to を「target を一緒に攻めよう」と誘う。
 * agreed になったあと、from が target に宣戦して開戦すると、to も自動で参戦する
 */
export type WarPact = { id: string; from: CountryId; to: CountryId; target: CountryId; day: number; agreed: boolean };
/**
 * 同盟国への貸し出し。工場は貸している間、借りた国の工場として数える（貸した国からは減る）。
 * 人的資源は渡しておき、同盟でなくなると返ってくる（借りた国に残っている分だけ）
 */
export type Loan = { id: string; from: CountryId; to: CountryId; civ: number; mil: number; manpower: number; day: number };

/** 停戦の申し込み（人が動かす国への。答えを待つ）。daysLeft 日で流れる */
export type PeaceOffer = { id: string; from: CountryId; to: CountryId; day: number; daysLeft: number };
/** 停戦。until の日まで a と b は互いに宣戦できない（同盟国の戦争にも、この相手とは加わらない） */
export type Truce = { a: CountryId; b: CountryId; since: number; until: number };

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
  /** 画面用：自国・同盟国が関わらず、見えない場所の戦闘。師団数と組織力は送らない（0 になっている） */
  hidden?: boolean;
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
  | 'peace'
  | 'game'
  /** IF世界線：AIの国が史実と違う道を選んだ */
  | 'worldline';

export type NewsItem = {
  id: number;
  day: number;
  kind: NewsKind;
  text: string;
  countries: CountryId[];
};

/** 明かされた世界線（AIの国が選んだ、史実と違う道） */
export type WorldlineEntry = { country: CountryId; routeId: string; name: string; text: string; day: number };
/** 年表に残す大きな出来事（ニュースは古いものから消えるので、別に取っておく） */
export type ChronicleEntry = { day: number; kind: NewsKind; text: string; countries: CountryId[] };
/** 勝利点の移り変わり（30日ごと。主要国だけ） */
export type HistoryPoint = { day: number; vp: Record<CountryId, number> };

export type GameOver = {
  winner: CountryId;
  /** suddenDeath：サドンデスで最後まで残った陣営 */
  reason: 'victoryPoints' | 'conquest' | 'suddenDeath';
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
  allianceExits: AllianceExit[];
  /** 参戦の確認（人間の同盟国への「参加しますか？」） */
  joinRequests: JoinRequest[];
  /** 戦争の提案・約束 */
  warPacts: WarPact[];
  /** 同盟国への貸し出し */
  loans: Loan[];
  /** 停戦の申し込み（人が動かす国の答え待ち） */
  peaceOffers: PeaceOffer[];
  /** 停戦（期間中は互いに宣戦できない） */
  truces: Truce[];
  /** 停戦を最後に申し込んだ日（"申し込んだ国>相手" → 日）。断られたあと、しばらく申し込み直せない */
  peaceAsks: Record<string, number>;
  /** 人間が選んで始めた国（途中で抜けてAIになっても残る）。小国でもランキングに出す */
  playerCountries: CountryId[];
  factions: Faction[];
  battles: Battle[];
  news: NewsItem[];
  nextId: number;
  rngState: number;
  gameOver: GameOver | null;
  /** 補給の拠点（国 → 州）。首都と、本国から離れた土地ごとの中心の州。ゲーム開始時に決まる */
  supplyBases: Record<CountryId, string[]>;
  /** 補給切れのニュース用の記録（国 → 失った師団数・最後に知らせた日）。サーバーだけが使う */
  supplyLog: Record<CountryId, { lost: number; newsDay: number }>;
  /** IF世界線：AIの主要国が、史実と違う道を選ぶことがある（false なら全員が史実どおり） */
  ifRoutes: boolean;
  /** 同盟あり（false なら同盟は結べない。どの国も1国だけで戦う） */
  alliances: boolean;
  /** サドンデス：1939年末で終わらず、主要国と人が選んだ小国が1つの陣営だけになるまで続ける */
  suddenDeath: boolean;
  /** 国 → 選ばれた道のID。明かされるまで画面には送らない（サーバーだけが持つ） */
  routes: Record<CountryId, string>;
  /** 明かされた世界線 */
  worldline: WorldlineEntry[];
  /** 年表（大きな出来事） */
  chronicle: ChronicleEntry[];
  /** 勝利点の移り変わり */
  history: HistoryPoint[];
};

/**
 * クライアントに送る「その国から見た」状態。
 * 同盟国以外の国の師団数・工場数・人的資源などは送らず、intel の5段階の目安だけ送る（server/src/game/view.ts）
 */
export type GameView = Omit<GameState, 'rngState' | 'nextId' | 'edges' | 'supplyLog' | 'routes'> & {
  viewer: CountryId | null;
  /**
   * 数字を隠している国（同盟国以外）→ 5段階の目安。ここに載っている国の州の工場・生産・人的資源は 0 で届く。
   * 観戦中（自国が降伏した）・ゲーム終了後・viewer なしのときは空（全部見える）
   */
  intel: Record<CountryId, Intel>;
};

/** 接続時に一度だけ送る変化しないデータ */
export type StaticData = {
  edges: Edge[];
  focuses: Focus[];
  startDate: string;
  endDay: number;
  speedOptions: number[];
};

/** IF世界線の道（名前の一覧。開始前に「自分で決める」ときに使う） */
export type RouteInfo = { id: string; country: CountryId; name: string; summary: string };

export type CountryMeta = {
  id: CountryId;
  name: string;
  color: string;
  textColor: string;
  summary: string;
  civFactories: number;
  milFactories: number;
  divisions: number;
  /** 小国（主要国のカードとは別に、一覧から選ぶ） */
  minor: boolean;
  /** 首都の州のID（国の形を地図から作るときの起点）と名前、州の数 */
  capitalId: string;
  capital: string;
  states: number;
  /** ここから下は小国だけ：地域、得意分野（「守りの国」と短い「守り」）、方針の効果の倍率、おもな方針の名前 */
  region?: string;
  kind?: string;
  kindShort?: string;
  focusScale?: number;
  focusNames?: string[];
};

// ---- ルーム（ロビー） ----
export type MatchPhase = 'lobby' | 'playing';

export type PlayerInfo = {
  id: string;
  name: string;
  countryId: CountryId | null;
  connected: boolean;
  host: boolean;
};

/** ルームの参加者の見え方（token は含まない） */
export type MatchView = {
  code: string;
  phase: MatchPhase;
  you: string; // 自分のプレイヤーID
  players: PlayerInfo[];
  maxPlayers: number;
  /** IF世界線を使うか（ホストがロビーで決める） */
  ifRoutes: boolean;
  /** 同盟ありか（ホストがロビーで決める） */
  alliances: boolean;
  /** サドンデスか（ホストがロビーで決める） */
  suddenDeath: boolean;
};

// ---- チャット ----
/** all＝世界（全員）、ally＝同盟（送った時点で同じ同盟の人だけ） */
export type ChatChannel = 'all' | 'ally';
export type ChatMessage = {
  id: number;
  channel: ChatChannel;
  /** 送った人（プレイヤーID）と名前・国 */
  from: string;
  name: string;
  countryId: CountryId | null;
  text: string;
  /** 送った時刻（ミリ秒）とゲーム内の日 */
  at: number;
  day: number | null;
};

// ---- Socket.io イベント ----
export type ServerToClient = {
  welcome: (data: { countries: CountryMeta[]; llmMode: 'llm' | 'mock'; routes: RouteInfo[] }) => void;
  /** ルームに入った（作った・参加した・戻った）。token は再接続用にブラウザへ保存する */
  session: (data: { code: string; token: string; playerId: string }) => void;
  /** ルームの参加者・国の割り当て・接続状態が変わった */
  match: (view: MatchView) => void;
  /** ゲームが始まった（または途中から戻った） */
  joined: (data: { roomId: string; countryId: CountryId; static: StaticData }) => void;
  state: (view: GameView) => void;
  commandRejected: (data: { command: Command; reason: string }) => void;
  /** チャット（1件ずつ届く）。chatHistory はゲームに入ったときにまとめて届く、自分が読めるこれまでの分 */
  chat: (msg: ChatMessage) => void;
  chatHistory: (msgs: ChatMessage[]) => void;
  /** ちょっとしたお知らせ（断られた操作・誰かの切断など）。画面はそのまま */
  notice: (data: { text: string; kind: 'error' | 'info' }) => void;
  /** ルームから外れた → タイトルへ。keepSave=true なら保存した再接続情報は消さない（別タブで開いたときなど） */
  errorMessage: (data: { message: string; keepSave?: boolean }) => void;
};

export type ClientToServer = {
  /** 1人で遊ぶ：自分だけのルームを作ってすぐ始める */
  startGame: (data: {
    countryId: CountryId;
    name?: string;
    ifRoutes?: boolean;
    routes?: Record<CountryId, string>;
    alliances?: boolean;
    suddenDeath?: boolean;
  }) => void;
  createMatch: (data: { name: string }) => void;
  joinMatch: (data: { code: string; name: string }) => void;
  /** null で選択を外す */
  pickCountry: (data: { countryId: CountryId | null }) => void;
  startMatch: () => void;
  /** ロビーでルームの設定を変える（ホストだけ） */
  setMatchOption: (data: { ifRoutes?: boolean; alliances?: boolean; suddenDeath?: boolean }) => void;
  resumeGame: (data: { code: string; token: string }) => void;
  /** ロビーなら抜ける。ゲーム中なら自分の国を AI に任せて抜ける（最後の1人ならゲーム終了） */
  leaveGame: () => void;
  command: (command: Command) => void;
  setSpeed: (data: { seconds: number }) => void;
  setPaused: (data: { paused: boolean }) => void;
  /** チャットを送る。ally は同じ同盟の人だけに届く */
  chat: (data: { channel: ChatChannel; text: string }) => void;
};
