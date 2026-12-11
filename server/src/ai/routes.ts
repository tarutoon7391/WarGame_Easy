// IF世界線。ゲームごとに、AIの主要国が「史実と違う道」を選ぶことがある。
// 道は国の性格（personalities.ts）を上書きするだけで、動かし方は史実のときと同じ（方針→現場層→命令）。
// どの道になったかは、その国が動き出すころ（revealAt）にニュースで明かす
import { MAJOR_IDS } from '../../../shared/constants';
import { isoToDay } from '../../../shared/dates';
import type { CountryId, GameState } from '../../../shared/types';
import { addNews, enemiesOf, random } from '../game/helpers';
import { PERSONALITIES, type Personality, type WarPlan } from './personalities';

/** 性格の上書き。書いた項目だけが変わる */
export type Patch = {
  focusOrder?: string[];
  focusChoice?: string[];
  /** 戦争計画をまるごと入れ替える */
  warPlans?: WarPlan[];
  /** 今の戦争計画に足す（同じ相手の計画があれば入れ替える） */
  addWarPlans?: WarPlan[];
  /** この相手への戦争計画をやめる */
  dropWarTargets?: CountryId[];
  preferredAllies?: { country: CountryId; from: string }[];
  friendly?: CountryId[];
  addFriendly?: CountryId[];
  dropFriendly?: CountryId[];
  tankShare?: number;
  aggression?: number;
  peaceLines?: string[];
};

export type Route = {
  id: string;
  country: CountryId;
  /** 短い名前（年表・結果画面に出す） */
  name: string;
  /** 明かすときのニュース */
  headline: string;
  /** LLM作戦部に渡す一文（モックのときは使わない） */
  directive: string;
  /** 選ばれやすさ */
  weight: number;
  /** この日にニュースで明かす */
  revealAt: string;
  patch: Patch;
  /** ほかの国の性格も少し変える（相手が受けてくれないと成り立たない道のため） */
  also?: Partial<Record<CountryId, Patch>>;
};

/** 史実どおりに進む確率の重み（国ごと）。残りを下の道で分け合う */
export const HISTORICAL_WEIGHT: Record<CountryId, number> = {
  GER: 50,
  SOV: 55,
  ENG: 55,
  FRA: 55,
  ITA: 50,
  JAP: 40,
  USA: 60,
  CHI: 55,
};

export const ROUTES: Route[] = [
  // ---- ドイツ ----
  {
    id: 'ger_west_first',
    country: 'GER',
    name: '西方先攻',
    headline: 'ドイツ参謀本部は「東より先に西を叩く」方針を固めた。',
    directive: 'ポーランドより先にフランスを倒す。西方攻勢を最優先にする。',
    weight: 18,
    revealAt: '1937-09-01',
    patch: {
      focusOrder: ['ger_rearm', 'ger_blitz', 'ger_rhineland', 'ger_west', 'ger_four_year', 'ger_autobahn', 'ger_total_war', 'ger_east'],
      warPlans: [
        { target: 'AUS', earliest: '1937-06-01', minRatio: 1 },
        { target: 'CZE', earliest: '1938-03-01', minRatio: 1 },
        { target: 'FRA', earliest: '1938-08-01', minRatio: 0.95 },
        { target: 'POL', earliest: '1939-04-01', minRatio: 1 },
        { target: 'SOV', earliest: '1939-08-01', minRatio: 1.2 },
      ],
    },
  },
  {
    id: 'ger_soviet_pact',
    country: 'GER',
    name: '独ソ提携',
    headline: 'ドイツとソ連が急接近している。東欧を分け合う密約のうわさが流れた。',
    directive: 'ソ連と同盟し、東欧を分け合う。ソ連とは戦わず、西の英仏に集中する。日本とは距離を置く。',
    weight: 16,
    revealAt: '1938-06-01',
    patch: {
      preferredAllies: [{ country: 'SOV', from: '1938-08-01' }],
      friendly: ['SOV', 'ITA'],
      warPlans: [
        { target: 'AUS', earliest: '1937-06-01', minRatio: 1 },
        { target: 'CZE', earliest: '1938-03-01', minRatio: 1 },
        { target: 'POL', earliest: '1938-10-01', minRatio: 1 },
        { target: 'FRA', earliest: '1939-02-01', minRatio: 1 },
      ],
    },
    also: {
      SOV: {
        addFriendly: ['GER'],
        dropWarTargets: ['GER'],
        addWarPlans: [{ target: 'POL', earliest: '1938-10-01', minRatio: 0.8, whenTargetAtWarWith: 'GER' }],
      },
    },
  },
  {
    id: 'ger_east_first',
    country: 'GER',
    name: '東方生存圏',
    headline: 'ドイツは「生存圏は東にある」として、対ソ戦の準備を急いでいる。',
    directive: 'ポーランドを取ったら、フランスより先にソ連を攻める。',
    weight: 16,
    revealAt: '1938-01-15',
    patch: {
      focusOrder: ['ger_rearm', 'ger_blitz', 'ger_east', 'ger_four_year', 'ger_total_war', 'ger_autobahn', 'ger_rhineland', 'ger_west'],
      aggression: 0.9,
      warPlans: [
        { target: 'AUS', earliest: '1937-06-01', minRatio: 1 },
        { target: 'CZE', earliest: '1938-03-01', minRatio: 1 },
        { target: 'POL', earliest: '1938-08-01', minRatio: 1 },
        { target: 'SOV', earliest: '1939-01-01', minRatio: 1 },
        { target: 'FRA', earliest: '1939-09-01', minRatio: 1.1 },
      ],
    },
  },

  // ---- ソ連 ----
  {
    id: 'sov_world_rev',
    country: 'SOV',
    name: '世界革命',
    headline: 'ソ連は「革命の輸出」を掲げ、国境の外へ動き始めた。',
    directive: '周りの国へ積極的に勢力を広げる。ベラルーシ・ウクライナ・バルト三国・フィンランド・ポーランドを順に狙い、最後はドイツと対決する。',
    weight: 20,
    revealAt: '1937-05-01',
    patch: {
      focusOrder: ['sov_army', 'sov_deep', 'sov_fyp', 'sov_heavy', 'sov_west', 'sov_siberia', 'sov_defend'],
      aggression: 0.8,
      warPlans: [
        { target: 'BLR', earliest: '1937-06-01', minRatio: 1.1 },
        { target: 'UKR', earliest: '1937-10-01', minRatio: 1.1 },
        { target: 'EST', earliest: '1937-09-01', minRatio: 1.2 },
        { target: 'LAT', earliest: '1937-11-01', minRatio: 1.2 },
        { target: 'LIT', earliest: '1938-01-01', minRatio: 1.2 },
        { target: 'FIN', earliest: '1938-04-01', minRatio: 1.3 },
        { target: 'POL', earliest: '1938-08-01', minRatio: 1.1 },
        { target: 'MOL', earliest: '1939-02-01', minRatio: 1.2 },
        { target: 'GER', earliest: '1939-06-01', minRatio: 1.2 },
        { target: 'JAP', earliest: '1938-08-01', minRatio: 1.5 },
      ],
      peaceLines: ['革命に国境はない。', '万国の労働者よ、団結せよ。', '赤軍は解放のために進む。'],
    },
  },
  {
    id: 'sov_far_east',
    country: 'SOV',
    name: '極東での決着',
    headline: 'ソ連は極東軍を大幅に増やした。日本との決着をつける構えだ。',
    directive: 'まず極東で日本を叩く。西では守りに徹する。',
    weight: 15,
    revealAt: '1937-08-01',
    patch: {
      focusOrder: ['sov_army', 'sov_siberia', 'sov_deep', 'sov_fyp', 'sov_heavy', 'sov_west', 'sov_defend'],
      aggression: 0.6,
      addWarPlans: [{ target: 'JAP', earliest: '1937-10-01', minRatio: 1 }],
    },
  },
  {
    id: 'sov_fortress',
    country: 'SOV',
    name: '一国社会主義',
    headline: 'ソ連は「外へは出ない」と表明した。国内の建設と国境の守りに集中する。',
    directive: '自分からは戦争を始めない。工業化と防御だけを進める。',
    weight: 10,
    revealAt: '1937-03-01',
    patch: {
      focusOrder: ['sov_fyp', 'sov_heavy', 'sov_army', 'sov_defend', 'sov_siberia', 'sov_deep', 'sov_west'],
      aggression: 0.25,
      warPlans: [],
    },
  },

  // ---- イギリス ----
  {
    id: 'eng_appease',
    country: 'ENG',
    name: '宥和の徹底',
    headline: 'イギリスは「我々の時代の平和」を掲げ、大陸の争いには関わらないと決めた。',
    directive: '大陸の戦争には関わらない。攻められない限り戦わず、工業と帝国の守りを固める。',
    weight: 17,
    revealAt: '1938-02-01',
    patch: {
      aggression: 0.2,
      preferredAllies: [],
      focusOrder: ['eng_empire', 'eng_shadow', 'eng_rearm', 'eng_air', 'eng_far_east', 'eng_armor', 'eng_entente'],
    },
  },
  {
    id: 'eng_hardline',
    country: 'ENG',
    name: '対独強硬',
    headline: 'イギリスは「ドイツの拡大をこれ以上許さない」と決め、開戦の準備を始めた。',
    directive: 'ドイツが強くなりすぎる前に、こちらから戦争を仕掛ける。',
    weight: 16,
    revealAt: '1938-06-01',
    patch: {
      aggression: 0.55,
      focusOrder: ['eng_rearm', 'eng_shadow', 'eng_air', 'eng_entente', 'eng_armor', 'eng_empire', 'eng_far_east'],
      warPlans: [{ target: 'GER', earliest: '1938-09-01', minRatio: 1 }],
    },
  },
  {
    id: 'eng_far_east',
    country: 'ENG',
    name: '極東重視',
    headline: 'イギリスは極東艦隊を増やし、日本との対決に備え始めた。',
    directive: 'アジアでの日本の拡大を止める。準備が整ったら日本と戦う。',
    weight: 12,
    revealAt: '1938-03-01',
    patch: {
      focusOrder: ['eng_empire', 'eng_far_east', 'eng_rearm', 'eng_shadow', 'eng_air', 'eng_entente', 'eng_armor'],
      warPlans: [{ target: 'JAP', earliest: '1938-08-01', minRatio: 1.1 }],
    },
  },

  // ---- フランス ----
  {
    id: 'fra_preventive',
    country: 'FRA',
    name: '予防戦争',
    headline: 'フランスは「ドイツが強くなる前に叩く」と決めた。',
    directive: 'ドイツの再軍備が進む前に、こちらから攻める。',
    weight: 15,
    revealAt: '1936-09-01',
    patch: {
      focusOrder: ['fra_nationalize', 'fra_armor', 'fra_alliance', 'fra_mobilize', 'fra_colonial', 'fra_maginot'],
      warPlans: [{ target: 'GER', earliest: '1937-05-01', minRatio: 1.1 }],
      aggression: 0.65,
      tankShare: 0.15,
      peaceLines: ['今ならまだ間に合う。', 'ライン川の向こうを二度と強くさせない。'],
    },
  },
  {
    id: 'fra_med',
    country: 'FRA',
    name: '地中海の覇権',
    headline: 'フランスは地中海の覇権をめぐり、イタリアとの対決を決めた。',
    directive: 'ドイツより先に、イタリアを叩いて地中海を押さえる。',
    weight: 15,
    revealAt: '1937-10-01',
    patch: {
      aggression: 0.55,
      warPlans: [{ target: 'ITA', earliest: '1938-01-01', minRatio: 1.1 }],
    },
  },
  {
    id: 'fra_inward',
    country: 'FRA',
    name: '内向きのフランス',
    headline: 'フランスは国内の混乱が続き、戦争どころではない。国境を固めて守りに徹する。',
    directive: '自分からは戦わない。国境の守りを固める。',
    weight: 15,
    revealAt: '1938-01-01',
    patch: { aggression: 0.15, focusOrder: ['fra_maginot', 'fra_nationalize', 'fra_colonial', 'fra_mobilize', 'fra_alliance', 'fra_armor'] },
  },

  // ---- イタリア ----
  {
    id: 'ita_stresa',
    country: 'ITA',
    name: '英仏側に立つ',
    headline: 'イタリアはドイツと手を切り、英仏の側に立つと宣言した。',
    directive: 'フランス・イギリスと同盟する。ドイツとは組まない。',
    weight: 17,
    revealAt: '1936-11-01',
    patch: {
      preferredAllies: [{ country: 'FRA', from: '1937-01-01' }],
      friendly: ['FRA', 'ENG'],
      warPlans: [
        { target: 'LBY', earliest: '1936-06-01', minRatio: 0.5 },
        { target: 'ALB', earliest: '1939-04-01', minRatio: 1 },
      ],
    },
    also: {
      FRA: { addFriendly: ['ITA'] },
      ENG: { addFriendly: ['ITA'] },
      GER: { dropFriendly: ['ITA'] },
    },
  },
  {
    id: 'ita_balkan',
    country: 'ITA',
    name: 'バルカン制覇',
    headline: 'イタリアは「バルカン半島はローマのもの」と宣言した。',
    directive: 'アルバニア・スロベニア・クロアチア・ギリシャを順に攻め取る。',
    weight: 17,
    revealAt: '1937-03-01',
    patch: {
      focusOrder: ['ita_army', 'ita_balkans', 'ita_autarky', 'ita_industry', 'ita_mare', 'ita_total', 'ita_axis'],
      aggression: 0.8,
      warPlans: [
        { target: 'LBY', earliest: '1936-06-01', minRatio: 0.5 },
        { target: 'ALB', earliest: '1937-05-01', minRatio: 1 },
        { target: 'SLO', earliest: '1938-01-01', minRatio: 1 },
        { target: 'CRO', earliest: '1938-04-01', minRatio: 1 },
        { target: 'GRE', earliest: '1938-10-01', minRatio: 1.2 },
      ],
    },
  },
  {
    id: 'ita_early_axis',
    country: 'ITA',
    name: '枢軸の前倒し',
    headline: 'ローマとベルリンが軍事同盟へ動いた。「枢軸」という言葉が生まれた。',
    directive: '早くからドイツと同盟し、ドイツがフランスと戦い始めたら背後から攻める。',
    weight: 16,
    revealAt: '1936-10-25',
    patch: {
      focusOrder: ['ita_army', 'ita_balkans', 'ita_axis', 'ita_autarky', 'ita_industry', 'ita_mare', 'ita_total'],
      preferredAllies: [{ country: 'GER', from: '1936-11-01' }],
      warPlans: [
        { target: 'LBY', earliest: '1936-06-01', minRatio: 0.5 },
        { target: 'ALB', earliest: '1938-04-01', minRatio: 1 },
        { target: 'FRA', earliest: '1938-06-01', minRatio: 0.8, whenTargetAtWarWith: 'GER' },
      ],
    },
  },

  // ---- 日本 ----
  {
    id: 'jap_north',
    country: 'JAP',
    name: '北進論',
    headline: '日本陸軍の「北進論」が国策になった。矛先はソ連だ。',
    directive: '北進論をとる。朝鮮半島を足場にして、力がついたらソ連を攻める。',
    weight: 20,
    revealAt: '1937-01-15',
    patch: {
      focusChoice: ['jap_north'],
      warPlans: [
        { target: 'KOR', earliest: '1936-06-01', minRatio: 0.5 },
        { target: 'PRK', earliest: '1936-11-01', minRatio: 0.5 },
        { target: 'TAW', earliest: '1937-03-01', minRatio: 0.5 },
        { target: 'SOV', earliest: '1938-03-01', minRatio: 0.8, minOwn: 0.7, requiresFocus: 'jap_north' },
        { target: 'CHI', earliest: '1938-03-01', minRatio: 0.6, minOwn: 1.3 },
      ],
    },
  },
  {
    id: 'jap_south',
    country: 'JAP',
    name: '南進・対米開戦',
    headline: '日本海軍の「南進論」が国策になった。南方の資源と太平洋の覇権を狙う。',
    directive: '南進論をとる。台湾・フィリピン・ベトナムから南の島々へ進み、準備ができたらアメリカとも戦う。',
    weight: 22,
    revealAt: '1937-01-15',
    patch: {
      focusChoice: ['jap_south'],
      focusOrder: ['jap_army', 'CHOICE', 'jap_landing', 'jap_manchuria', 'jap_mobilize', 'jap_tairiku', 'jap_new_order'],
      aggression: 0.8,
      warPlans: [
        { target: 'TAW', earliest: '1936-06-01', minRatio: 0.5 },
        { target: 'KOR', earliest: '1936-10-01', minRatio: 0.5 },
        { target: 'PHI', earliest: '1937-03-01', minRatio: 0.5 },
        { target: 'VIE', earliest: '1937-08-01', minRatio: 0.5 },
        { target: 'CAB', earliest: '1938-01-01', minRatio: 0.5 },
        { target: 'SIA', earliest: '1938-04-01', minRatio: 0.5 },
        { target: 'MAL', earliest: '1938-08-01', minRatio: 0.5 },
        { target: 'SIN', earliest: '1938-11-01', minRatio: 0.5 },
        { target: 'INS', earliest: '1939-02-01', minRatio: 0.5 },
        { target: 'USA', earliest: '1939-03-01', minRatio: 0.4, minOwn: 0.5, requiresFocus: 'jap_landing' },
      ],
      peaceLines: ['南方の資源なくして帝国の未来なし。', '太平洋は帝国の海である。'],
    },
  },
  {
    id: 'jap_china_first',
    country: 'JAP',
    name: '大陸一本槍',
    headline: '日本は「最後は中華民国を屈服させる」と決め、大陸へ渡る足場を集め始めた。',
    directive: 'ほかの大国とは戦わず、まわりの国を足場にして力をつけ、中華民国の征服をめざす。',
    weight: 18,
    revealAt: '1936-10-01',
    patch: {
      focusOrder: ['jap_army', 'jap_tairiku', 'jap_manchuria', 'jap_mobilize', 'jap_new_order', 'jap_landing', 'CHOICE'],
      warPlans: [
        { target: 'KOR', earliest: '1936-04-01', minRatio: 0.5 },
        { target: 'PRK', earliest: '1936-08-01', minRatio: 0.5 },
        { target: 'TAW', earliest: '1936-12-01', minRatio: 0.5 },
        { target: 'PHI', earliest: '1937-04-01', minRatio: 0.5 },
        { target: 'VIE', earliest: '1937-09-01', minRatio: 0.5 },
        { target: 'CHI', earliest: '1938-03-01', minRatio: 0.5, minOwn: 1.1 },
      ],
    },
  },

  // ---- アメリカ ----
  {
    id: 'usa_intervene',
    country: 'USA',
    name: '介入主義',
    headline: 'アメリカ大統領が「侵略国を隔離せよ」と演説した。孤立主義が終わろうとしている。',
    directive: '孤立主義をやめる。イギリスと同盟し、ドイツや日本と戦う。',
    weight: 20,
    revealAt: '1937-06-15',
    patch: {
      focusOrder: ['usa_newdeal', 'usa_arsenal', 'usa_neutrality', 'usa_draft', 'usa_industry', 'usa_navy', 'usa_pacific'],
      preferredAllies: [{ country: 'ENG', from: '1938-06-01' }],
      aggression: 0.6,
      peaceLines: ['民主主義の兵器廠となる。', '侵略を見過ごす時代は終わった。'],
    },
  },
  {
    id: 'usa_pacific',
    country: 'USA',
    name: '太平洋第一',
    headline: 'アメリカは太平洋艦隊をハワイへ進め、日本との対決に備えている。',
    directive: '太平洋での日本の拡大を止める。準備が整ったら日本と戦う。',
    weight: 20,
    revealAt: '1938-01-01',
    patch: {
      focusOrder: ['usa_neutrality', 'usa_navy', 'usa_pacific', 'usa_newdeal', 'usa_draft', 'usa_arsenal', 'usa_industry'],
      warPlans: [{ target: 'JAP', earliest: '1938-09-01', minRatio: 0.9 }],
      aggression: 0.55,
    },
  },
  // ---- 中華民国 ----
  {
    id: 'chi_united_front',
    country: 'CHI',
    name: '国共合作',
    headline: '国民党と共産党が手を結んだ。中国は一つになって日本と戦う構えだ。',
    directive: '内戦をやめて国をまとめる。ソ連と同盟し、守りを固めてから日本に反攻する。',
    weight: 25,
    revealAt: '1937-01-01',
    patch: {
      preferredAllies: [{ country: 'SOV', from: '1937-08-01' }],
      friendly: ['SOV', 'USA', 'ENG'],
      aggression: 0.55,
      warPlans: [{ target: 'JAP', earliest: '1938-01-01', minRatio: 1.1 }],
    },
    also: { SOV: { addFriendly: ['CHI'] } },
  },
  {
    id: 'chi_preemptive',
    country: 'CHI',
    name: '先制の北伐',
    headline: '中国は日本の上陸に先んじて、海を渡る兵を集め始めた。',
    directive: '日本が準備を終える前に、先に攻め込む。',
    weight: 20,
    revealAt: '1936-10-01',
    patch: {
      focusOrder: ['chi_national_army', 'chi_german_advisors', 'chi_conscription', 'chi_industry', 'chi_arsenal', 'chi_guerrilla'],
      aggression: 0.75,
      warPlans: [{ target: 'JAP', earliest: '1937-01-01', minRatio: 0.9 }],
    },
  },
];

const BY_ID = new Map(ROUTES.map((r) => [r.id, r]));

export const HISTORICAL = 'historical';

export function routeById(id: string): Route | undefined {
  return BY_ID.get(id);
}

/** 開始前の画面に見せる道の一覧 */
export function routeList(): { id: string; country: CountryId; name: string; summary: string }[] {
  return ROUTES.map((r) => ({ id: r.id, country: r.country, name: r.name, summary: r.directive }));
}

/** 「自分で決める」で送られてきた指定のうち、正しいものだけを残す（'historical' かその国の道） */
export function sanitizeFixedRoutes(raw: unknown): Record<CountryId, string> {
  const out: Record<CountryId, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of MAJOR_IDS) {
    const v = (raw as Record<string, unknown>)[id];
    if (v === HISTORICAL || (typeof v === 'string' && BY_ID.get(v)?.country === id)) out[id] = v;
  }
  return out;
}

/**
 * ゲーム開始時：主要国ごとに道をくじで決める（ゲームの乱数を使うので、同じ種なら同じ世界線）。
 * fixed で指定された国は、くじを引かずにその道にする
 */
export function rollRoutes(state: GameState, fixed: Record<CountryId, string> = {}): void {
  for (const id of MAJOR_IDS) {
    state.routes[id] = HISTORICAL;
    if (!state.ifRoutes) continue;
    if (fixed[id]) {
      state.routes[id] = fixed[id];
      continue;
    }
    const options = ROUTES.filter((r) => r.country === id);
    const total = HISTORICAL_WEIGHT[id] + options.reduce((s, r) => s + r.weight, 0);
    let roll = random(state) * total - HISTORICAL_WEIGHT[id];
    if (roll < 0) continue;
    for (const r of options) {
      roll -= r.weight;
      if (roll < 0) {
        state.routes[id] = r.id;
        break;
      }
    }
  }
}

/** その国が今たどっている道（人間が動かしている国・降伏した国は道なし） */
export function activeRoute(state: GameState, id: CountryId): Route | undefined {
  const c = state.countries[id];
  if (!c || c.controller !== 'ai' || c.capitulated) return undefined;
  return BY_ID.get(state.routes[id] ?? HISTORICAL);
}

function applyPatch(p: Personality, patch: Patch): Personality {
  const out: Personality = { ...p };
  if (patch.focusOrder) out.focusOrder = patch.focusOrder;
  if (patch.focusChoice) out.focusChoice = patch.focusChoice;
  if (patch.warPlans) out.warPlans = patch.warPlans;
  if (patch.dropWarTargets) out.warPlans = out.warPlans.filter((w) => !patch.dropWarTargets!.includes(w.target));
  if (patch.addWarPlans) {
    const targets = patch.addWarPlans.map((w) => w.target);
    out.warPlans = [...patch.addWarPlans, ...out.warPlans.filter((w) => !targets.includes(w.target))];
  }
  if (patch.preferredAllies) out.preferredAllies = patch.preferredAllies;
  if (patch.friendly) out.friendly = patch.friendly;
  if (patch.addFriendly) out.friendly = [...new Set([...out.friendly, ...patch.addFriendly])];
  if (patch.dropFriendly) out.friendly = out.friendly.filter((c) => !patch.dropFriendly!.includes(c));
  if (patch.tankShare !== undefined) out.tankShare = patch.tankShare;
  if (patch.aggression !== undefined) out.aggression = patch.aggression;
  if (patch.peaceLines) out.peaceLines = patch.peaceLines;
  return out;
}

/** その国の今の性格（史実の性格に、自分の道とほかの国の道からの上書きを重ねたもの） */
export function personalityOf(state: GameState, id: CountryId): Personality {
  let p = PERSONALITIES[id];
  const own = activeRoute(state, id);
  if (own) {
    p = applyPatch(p, own.patch);
    p = { ...p, text: `${p.text} 【今回の国の方針】${own.directive}` };
  }
  for (const other of MAJOR_IDS) {
    if (other === id) continue;
    const patch = activeRoute(state, other)?.also?.[id];
    if (patch) p = applyPatch(p, patch);
  }
  return p;
}

function reveal(state: GameState, route: Route): void {
  if (state.worldline.some((w) => w.country === route.country)) return;
  state.worldline.push({ country: route.country, routeId: route.id, name: route.name, text: route.headline, day: state.day });
  addNews(state, 'worldline', `【世界線】${route.headline}`, [route.country]);
}

/** その日になったら、道をニュースで明かす（AIが動かしている国だけ） */
export function revealRoutes(state: GameState): void {
  if (!state.ifRoutes) return;
  for (const id of MAJOR_IDS) {
    const route = activeRoute(state, id);
    if (route && state.day >= isoToDay(route.revealAt)) reveal(state, route);
  }
}

/**
 * 明かす日より前に、道のせいで史実と違う動き（宣戦・同盟の提案）をしたら、その場で明かす。
 * 史実でもやること（史実の戦争計画の相手・史実の同盟相手・共通の敵がいる国）なら明かさない
 */
export function revealIfRouteDriven(state: GameState, id: CountryId, action: 'war' | 'alliance', target: CountryId): void {
  if (!state.ifRoutes) return;
  const route = activeRoute(state, id);
  if (!route || state.worldline.some((w) => w.country === id)) return;
  const base = PERSONALITIES[id];
  if (!base) return;
  if (action === 'war') {
    if (base.warPlans.some((w) => w.target === target)) return;
  } else {
    if (base.preferredAllies.some((a) => a.country === target)) return;
    const mine = enemiesOf(state, id);
    if (enemiesOf(state, target).some((e) => mine.includes(e))) return;
  }
  reveal(state, route);
}
