// 調整用の数値はすべてここにまとめる（バランス調整はこのファイルを触る）
import type { CountryId, DivisionType, Terrain } from './types';

/** 主要国（プレイできる国）。それ以外の国は小国 */
/** ランキング（勝利点の表・グラフ）に出す国：主要国と、人間が選んだ小国 */
export function rankedIds(s: { playerCountries?: CountryId[]; countries: Record<CountryId, { major: boolean }> }): CountryId[] {
  const minors = (s.playerCountries ?? []).filter((c) => s.countries[c] && !s.countries[c].major);
  return [...MAJOR_IDS, ...minors];
}

export const MAJOR_IDS: CountryId[] = ['GER', 'SOV', 'ENG', 'FRA', 'ITA', 'JAP', 'USA', 'CHI'];

export const START_DATE = '1936-01-01';
/** 1939-12-31 の日番号（0 = 1936-01-01） */
export const END_DAY = 1460;

export const SPEED_OPTIONS = [1, 2, 3, 5]; // 1日あたりの秒数
export const DEFAULT_SPEED = 3;

export type DivisionStats = {
  name: string;
  attack: number;
  defense: number;
  maxOrg: number;
  /** 陸の速さ（地図の単位／日）。州の中心どうしの距離をこれで割ると移動日数になる */
  speed: number;
  moveDays: number; // 海上ルートの基準日数（× SEA_MOVE_MULT × ルートの長さ）
  cost: number; // 生産コスト
  manpower: number; // 必要な人的資源
};

export const DIVISION_STATS: Record<DivisionType, DivisionStats> = {
  infantry: { name: '歩兵', attack: 10, defense: 15, maxOrg: 40, speed: 16, moveDays: 5, cost: 100, manpower: 10000 },
  tank: { name: '戦車', attack: 25, defense: 10, maxOrg: 30, speed: 27, moveDays: 3, cost: 300, manpower: 5000 },
};

/** 地図の横幅（地図の単位。scripts/geo/places.ts の MAP_WIDTH と同じ）。東西の端はつながっている */
export const MAP_WIDTH = 6800;

export const FACTORY_COST = 500; // 民需工場・軍需工場の建設コスト

export const TERRAIN_FACTOR: Record<Terrain, number> = { plain: 1.0, river: 0.8, mountain: 0.6 };
export const TERRAIN_NAME: Record<Terrain, string> = { plain: '平地', river: '川', mountain: '山' };

export const BALANCE = {
  /** 組織力ダメージの係数 */
  ORG_DAMAGE_FACTOR: 0.4,
  /** 組織力ダメージに対する strength ダメージの割合 */
  STRENGTH_DAMAGE_FACTOR: 0.35,
  RANDOM_MIN: 0.8,
  RANDOM_MAX: 1.2,
  /** 海上ルート経由の攻撃力倍率 */
  SEA_ATTACK_FACTOR: 0.5,
  /** 海上ルートの移動日数倍率 */
  SEA_MOVE_MULT: 2,
  /** 陸の1区間の最短日数（とても近い州どうしでもこれだけはかかる） */
  MIN_LEG_DAYS: 0.5,
  /** 道を探すとき、戦争中の敵の州はこの倍の日数がかかるものとして数える（なるべく味方の州を通る） */
  HOSTILE_PATH_COST: 3,
  /** 沖で待機している師団が1日に失う strength（いつまでも居座れない） */
  AFLOAT_ATTRITION: 1.5,
  /** 沖で待機している間の組織力回復の倍率 */
  AFLOAT_ORG_FACTOR: 0.5,
  /** 沖の師団は strength がこれを下回ると自動で帰還する */
  AFLOAT_RETURN_STRENGTH: 35,
  /** 補給が切れてから、影響が出るまでの日数（この間は回復しないだけ） */
  SUPPLY_GRACE_DAYS: 3,
  /** 補給切れの師団の攻撃力・防御力の倍率 */
  UNSUPPLIED_POWER: 0.6,
  /** 補給切れの師団が1日に失う組織力 */
  UNSUPPLIED_ORG_LOSS: 2,
  /** この日数を過ぎると、補給切れの師団は strength も失い始める */
  SUPPLY_STARVE_DAYS: 10,
  /** 補給切れの師団が1日に失う strength（SUPPLY_STARVE_DAYS を過ぎてから） */
  UNSUPPLIED_ATTRITION: 2.5,
  /** 主要国の師団がこの数以上まとめて切り離されたら、ニュースで知らせる */
  POCKET_NEWS_MIN: 3,
  /** 同じ国の包囲のニュースは、この日数あける */
  POCKET_NEWS_GAP_DAYS: 10,
  /** 組織力0の防御側の防御力倍率 */
  ORGLESS_DEFENSE_FACTOR: 0.5,
  /** 戦闘していない日の組織力回復 */
  ORG_RECOVERY: 2,
  /** 戦闘していない日の strength 回復（人的資源を消費） */
  REINFORCE_PER_DAY: 2,
  /** 新しく完成した師団の組織力（上限に対する割合） */
  NEW_DIVISION_ORG_RATIO: 0.5,
  /** 攻勢で自動攻撃を始める組織力（上限に対する割合） */
  OFFENSIVE_MIN_ORG_RATIO: 0.7,
  /** 攻勢で自動攻撃するのは、攻撃力×地形補正が相手の防御見積もりのこの倍以上のとき */
  OFFENSIVE_MIN_POWER_RATIO: 0.9,
  /**
   * 試合開始からこの日数（ゲーム内の日付）がたつまでは、どの国も宣戦できず、AIどうしの同盟も組めない。
   * 31日 = 1936年1月1日〜1月31日。2月1日から解禁
   */
  OPENING_PEACE_DAYS: 31,
  /** 宣戦布告から開戦までの日数（国家方針で短縮できる） */
  WAR_PREP_DAYS: 20,
  /** 小国への宣戦布告から開戦までの日数 */
  WAR_PREP_DAYS_MINOR: 10,
  /** 国家方針1つにかかる日数 */
  FOCUS_DAYS: 35,
  /** 同盟提案の有効日数 */
  ALLIANCE_PROPOSAL_EXPIRE_DAYS: 30,
  /** 同盟の解除を通告してから、実際に抜けるまでの日数（その間は同盟国の領土を通れる） */
  ALLIANCE_EXIT_DAYS: 20,
  /** 1つの同盟（陣営）に入れる国の数の上限（自国も含む） */
  ALLIANCE_MAX_MEMBERS: 3,
  /** 同盟国の開戦に「参加しますか？」と聞いて待つ日数（答えがなければ参加しない） */
  JOIN_WAR_DAYS: 15,
  /** 戦争の提案に答えを待つ日数（賛成された約束は、使うか取り消すまで続く） */
  WAR_PACT_EXPIRE_DAYS: 30,
  /** 停戦：人が動かす国が申し込みに答えるまでの日数 */
  PEACE_OFFER_DAYS: 15,
  /** 停戦：同じ相手にもう一度申し込めるまでの日数 */
  PEACE_RETRY_DAYS: 30,
  /** 停戦のあと、互いに宣戦できない日数（0 ならすぐまた宣戦できる） */
  TRUCE_DAYS: 0,
  /** 停戦：AIの国は、開戦からこの日数がたつまでは受けない */
  PEACE_MIN_WAR_DAYS: 30,
  /** 停戦：取ったり取られたりがない戦争がこの日数続くと、AIの国は受ける（自分のほうが強くても） */
  PEACE_STALEMATE_DAYS: 180,
  /** 停戦：AIの国から人が動かす国へ申し込むのは、開戦からこの日数がたって、負けているとき */
  PEACE_AI_ASK_DAYS: 60,
  /** 停戦：今の前線のまま止める（true にすると、占領地を元の国へ返す） */
  PEACE_RETURN_OCCUPIED: false,
  /** 人間が選んだ小国の人的資源の上乗せ（弱さの倍率 1〜6 をかける）：はじめに一度・毎日 */
  MINOR_PLAYER_MANPOWER_START: 10000,
  MINOR_PLAYER_MANPOWER_DAILY: 25,
  /** 占領地（中核でない州）からの人的資源の割合 */
  OCCUPIED_MANPOWER_FACTOR: 0.3,
  /** 降伏した国から得た州（併合地・植民地）からの人的資源の割合 */
  ANNEXED_MANPOWER_FACTOR: 0.5,
  /** 小国が持てる師団の上限 = 2 + 州の数 × これ（最大 MINOR_MAX_DIVISIONS） */
  MINOR_DIVISIONS_PER_STATE: 2,
  MINOR_MAX_DIVISIONS: 20,
  /** 戦争中の小国は、師団の上限が 4 + 州の数 × これ（最大 MINOR_WAR_MAX_DIVISIONS）になる */
  MINOR_WAR_DIVISIONS_PER_STATE: 3,
  MINOR_WAR_MAX_DIVISIONS: 40,
  /**
   * 小国が主要国に初めて攻められたときの総動員：（1日の人的資源 ÷ MINOR_MOBILIZE_PER）＋（中核州の数 ÷ MINOR_MOBILIZE_PER_STATES）
   * の師団をすぐ作る（最大 MINOR_MOBILIZE_MAX）
   */
  MINOR_MOBILIZE_PER: 45,
  MINOR_MOBILIZE_PER_STATES: 3,
  MINOR_MOBILIZE_MAX: 25,
  /** 首都を取られた小国は、元の領土の勝利点のこの割合以上、州の数のこの割合以上を持っていれば、首都を移して戦い続ける */
  MINOR_RELOCATE_VP_RATIO: 0.5,
  MINOR_RELOCATE_STATE_RATIO: 0.4,
  /** サドンデス：1939年が終わっても続け、最後の陣営が残るまで戦う。終わらない場合の打ち切り日 */
  SUDDEN_DEATH_LIMIT: '1949-12-31',
  /** サドンデスで、AIが残りの主要国すべてに戦争を仕掛け始める日 */
  SUDDEN_DEATH_TOTAL_WAR: '1940-01-01',
  /** 最初から持っている「海を越えた攻撃」の上乗せ（海洋国家。+0.2 なら海越しの攻撃が 0.5 → 0.6 倍） */
  START_SEA_ATTACK: { JAP: 0.2 } as Record<string, number>,
  /** 主要国のなかの粘り強い国（中華民国）の祖国防衛と総動員の上限（小国より控えめ。工場を建て、上限なく師団を作れるため） */
  RESILIENT_MAJOR_DEFENSE_BONUS: 0.15,
  RESILIENT_MAJOR_MOBILIZE_MAX: 10,
  /** 小国の師団の防御力の上乗せ（祖国防衛。+0.2 = +20%） */
  MINOR_DEFENSE_BONUS: 0.4,
  /**
   * 小国が攻勢をかける条件：国境の自軍の攻撃力が、相手の防御力のこの倍以上（主要国より低い）。
   * 自分の元の領土を取られているときは、これより下でも取り返しに出る。攻めるのは勝てそうな州だけ
   */
  MINOR_OFFENSIVE_ON: 0.7,
  MINOR_OFFENSIVE_OFF: 0.45,
  /** キューの最大長 */
  MAX_QUEUE: 20,
  /** 保持するニュースの数 */
  NEWS_KEEP: 150,
  /** 年表に残す出来事の数 */
  CHRONICLE_KEEP: 120,
  /** 勝利点の移り変わりを記録する間隔（日） */
  HISTORY_INTERVAL_DAYS: 30,
};

export const LLM_SETTINGS = {
  /** 作戦部を定期的に呼ぶ間隔（日） */
  INTERVAL_DAYS: 30,
  /** 出来事で呼ぶときの最短間隔（日） */
  MIN_GAP_DAYS: 5,
  /** タイムアウト（ミリ秒） */
  TIMEOUT_MS: 25000,
  /** statement の最大文字数 */
  STATEMENT_MAX: 80,
};

/** 複数人ルーム */
export const MATCH_SETTINGS = {
  /** 1ルームの最大人数（1国1人。小国も選べるので主要国の数より多くてよい） */
  MAX_PLAYERS: 12,
  /** 招待コードの長さ・使う文字（0/O・1/I など見間違えやすい文字は使わない） */
  CODE_LENGTH: 5,
  CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  /** プレイヤー名の最大文字数 */
  NAME_MAX: 12,
  /** チャット：1回の最大文字数・取っておく件数・続けて送れる間隔（ミリ秒） */
  CHAT_MAX: 200,
  CHAT_KEEP: 100,
  CHAT_INTERVAL_MS: 400,
};
