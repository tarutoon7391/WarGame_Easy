// 国の性格（LLMに渡す説明文と、モックLLM・現場層が使う傾向）
import type { CountryId } from '../../../shared/types';

export type WarPlan = {
  target: CountryId;
  earliest: string; // この日以降に考える
  minRatio: number; // 自陣営/相手陣営の戦力比がこれ以上なら
  /** 自分の国だけ/相手の国だけの戦力比がこれ以上なら（同盟国を当てにして、ずっと大きな国へ無理に攻め込まないため） */
  minOwn?: number;
  requiresFocus?: string; // この国家方針を終えていたら
  whenTargetAtWarWith?: CountryId; // 相手がこの国と戦争中なら（火事場泥棒）
  /** 勢力均衡：相手の勝利点が開始時のこの倍を超えたら（大きくなりすぎた国を叩く） */
  whenTargetGrown?: number;
};

export type Personality = {
  /** 1936年の立場（LLMに渡す） */
  text: string;
  focusOrder: string[];
  /** 北進・南進のように、どちらかをランダムに選ぶ分岐 */
  focusChoice?: string[];
  warPlans: WarPlan[];
  preferredAllies: { country: CountryId; from: string }[];
  /** 提案されたら受ける相手（共通の敵がいれば誰でも受ける） */
  friendly: CountryId[];
  tankShare: number;
  /** 攻勢をかける積極性（0〜1） */
  aggression: number;
  peaceLines: string[];
};

/** 主要国の性格（小国には作戦部がない） */
export const PERSONALITIES: Record<CountryId, Personality> = {
  GER: {
    text:
      '1936年のドイツ。ヴェルサイユ体制の打破と再軍備を急ぐ全体主義国家。まずオーストリア・チェコ・ポーランドを手に入れ、' +
      '西のフランス・イギリスを警戒しつつ、将来は東方（ソ連）での「生存圏」獲得を狙う。日本・イタリアとは接近している。準備が整う前の二正面戦争は避けたい。',
    focusOrder: ['ger_rearm', 'ger_four_year', 'ger_blitz', 'ger_rhineland', 'ger_autobahn', 'ger_west', 'ger_total_war', 'ger_east'],
    warPlans: [
      { target: 'AUS', earliest: '1937-06-01', minRatio: 1 },
      { target: 'CZE', earliest: '1938-03-01', minRatio: 1 },
      { target: 'POL', earliest: '1938-10-01', minRatio: 1 },
      { target: 'FRA', earliest: '1939-03-01', minRatio: 1.05 },
      { target: 'SOV', earliest: '1939-06-01', minRatio: 1.2 },
    ],
    preferredAllies: [{ country: 'JAP', from: '1936-11-25' }],
    friendly: ['JAP', 'ITA'],
    tankShare: 0.25,
    aggression: 0.8,
    peaceLines: ['ドイツは再び強国の座を取り戻す。', '再軍備を急げ。我々の時代が来る。', '東西の国境に目を光らせよ。'],
  },
  SOV: {
    text:
      '1936年のソビエト連邦。五カ年計画で重工業化を進める共産主義国家。西のドイツと東の日本の両方を脅威と見ている。' +
      '自分から大戦争を始めるより国力を蓄えることを優先するが、好機があれば勢力拡大をためらわない。',
    focusOrder: ['sov_fyp', 'sov_army', 'sov_heavy', 'sov_defend', 'sov_siberia', 'sov_deep', 'sov_west'],
    warPlans: [
      { target: 'JAP', earliest: '1938-08-01', minRatio: 1.5 },
      // 今の国境ではウクライナ・ベラルーシは独立国。まわりの国を取り戻しにいく
      { target: 'BLR', earliest: '1938-09-01', minRatio: 1.3 },
      { target: 'UKR', earliest: '1939-03-01', minRatio: 1.3 },
      { target: 'POL', earliest: '1939-01-01', minRatio: 1, whenTargetAtWarWith: 'GER' },
      { target: 'EST', earliest: '1939-10-01', minRatio: 1.5 },
      { target: 'LAT', earliest: '1939-10-01', minRatio: 1.5 },
      { target: 'LIT', earliest: '1939-10-01', minRatio: 1.5 },
      { target: 'FIN', earliest: '1939-11-01', minRatio: 1.5 },
    ],
    preferredAllies: [],
    friendly: ['FRA'],
    tankShare: 0.15,
    aggression: 0.45,
    peaceLines: ['五カ年計画を推し進め、社会主義の祖国を守る。', '西にも東にも敵がいる。備えを怠るな。', '赤軍は決して負けない。'],
  },
  ENG: {
    text:
      '1936年のイギリス。海に守られた島国で、工業と海軍の国。宥和政策をとりつつ再軍備を始めたばかり。' +
      'ヨーロッパの勢力均衡を重視し、フランスとは協調関係。インド・マレー・香港の防衛も気にかけている。自分から侵略戦争は始めない。',
    focusOrder: ['eng_rearm', 'eng_empire', 'eng_shadow', 'eng_air', 'eng_far_east', 'eng_entente', 'eng_armor'],
    // 小国を守る約束はない。ドイツが大きくなりすぎたら（勢力均衡）、または史実の開戦の時期に、自分の判断で戦う
    warPlans: [
      { target: 'GER', earliest: '1937-06-01', minRatio: 0.6, whenTargetGrown: 2 },
      { target: 'GER', earliest: '1939-06-01', minRatio: 0.7 },
    ],
    preferredAllies: [{ country: 'FRA', from: '1936-03-01' }],
    friendly: ['FRA', 'USA'],
    tankShare: 0.1,
    aggression: 0.3,
    peaceLines: ['平和を望むが、備えは怠らない。', '大英帝国の海の道を守り抜く。', '大陸の均衡が崩れることは許さない。'],
  },
  FRA: {
    text:
      '1936年のフランス。第一次大戦の被害から防衛志向が強く、マジノ線に頼る共和国。ドイツの再軍備を最も恐れており、' +
      'イギリスとの同盟を望む。ソ連とも相互援助条約を結んだばかり。自分から攻めることは少ない。',
    focusOrder: ['fra_maginot', 'fra_nationalize', 'fra_alliance', 'fra_colonial', 'fra_armor', 'fra_mobilize'],
    warPlans: [
      { target: 'GER', earliest: '1937-06-01', minRatio: 0.6, whenTargetGrown: 2 },
      { target: 'GER', earliest: '1939-06-01', minRatio: 0.7 },
    ],
    preferredAllies: [{ country: 'ENG', from: '1936-01-15' }],
    friendly: ['ENG', 'SOV', 'USA'],
    tankShare: 0.1,
    aggression: 0.3,
    peaceLines: ['国境の守りは万全である。', 'ドイツの動きから目を離すな。', '共和国は二度と侵略を許さない。'],
  },
  JAP: {
    text:
      '1936年の日本。資源を求めて、海の向こうの朝鮮・台湾から大陸と南方への進出を狙う軍国主義国家。' +
      '陸軍は北のソ連（北進論）、海軍は南の島々（南進論）を重視して対立している。ドイツとは反共産主義で接近している。',
    focusOrder: ['jap_army', 'jap_manchuria', 'CHOICE', 'jap_landing', 'jap_mobilize', 'jap_tairiku', 'jap_new_order'],
    focusChoice: ['jap_north', 'jap_south'],
    warPlans: [
      // 今の国境では日本は島国。まず海を渡って朝鮮・台湾を取り、南へ広げる。
      // 中国やソ連はずっと大きいので、自分の力が相手を上回ったときだけ攻める（同盟国を当てにして攻め込むと負ける）
      { target: 'KOR', earliest: '1936-06-01', minRatio: 0.5 },
      { target: 'TAW', earliest: '1936-10-01', minRatio: 0.5 },
      { target: 'PRK', earliest: '1937-01-01', minRatio: 0.5 },
      { target: 'PHI', earliest: '1937-07-01', minRatio: 0.5 },
      { target: 'VIE', earliest: '1938-01-01', minRatio: 0.5 },
      { target: 'SOV', earliest: '1938-06-01', minRatio: 0.9, minOwn: 0.8, requiresFocus: 'jap_north' },
      { target: 'CAB', earliest: '1938-06-01', minRatio: 0.5 },
      { target: 'LAO', earliest: '1938-09-01', minRatio: 0.5 },
      { target: 'SIA', earliest: '1938-12-01', minRatio: 0.5 },
      { target: 'MAL', earliest: '1939-04-01', minRatio: 0.5, requiresFocus: 'jap_south' },
      { target: 'SIN', earliest: '1939-07-01', minRatio: 0.5, requiresFocus: 'jap_south' },
      { target: 'CHI', earliest: '1938-06-01', minRatio: 0.6, minOwn: 1.3 },
    ],
    preferredAllies: [{ country: 'GER', from: '1936-11-25' }],
    friendly: ['GER', 'ITA'],
    tankShare: 0.05,
    aggression: 0.7,
    peaceLines: ['東亜の安定は帝国の使命である。', '資源なくして帝国の未来なし。', '大陸の守りを固めよ。'],
  },
  ITA: {
    text:
      '1936年のイタリア。ムッソリーニのファシズム国家で、ローマ帝国の再興を夢見る。' +
      '地中海を「我らの海」にしたい。アルバニアやバルカン半島、対岸のリビアなど北アフリカでの拡大を狙う。英仏とは地中海で張り合い、ドイツに接近しつつある。',
    focusOrder: ['ita_army', 'ita_autarky', 'ita_mare', 'ita_balkans', 'ita_industry', 'ita_axis', 'ita_total'],
    warPlans: [
      { target: 'LBY', earliest: '1936-06-01', minRatio: 0.5 },
      { target: 'ALB', earliest: '1939-04-01', minRatio: 1 },
      { target: 'GRE', earliest: '1939-10-01', minRatio: 1.3, requiresFocus: 'ita_balkans' },
    ],
    preferredAllies: [{ country: 'GER', from: '1939-05-22' }],
    friendly: ['GER', 'JAP'],
    tankShare: 0.1,
    aggression: 0.6,
    peaceLines: ['地中海は我らの海である。', 'ローマの栄光を再び。', '帝国の版図をアフリカに広げよ。'],
  },
  USA: {
    text:
      '1936年のアメリカ合衆国。世界一の工業力を持つが、孤立主義で軍は小さい。ヨーロッパやアジアの戦争に自分からは関わらない。' +
      'ただし南北アメリカに手を出す国や、自国を攻める国は許さない。太平洋では日本の拡大を警戒している。',
    focusOrder: ['usa_newdeal', 'usa_neutrality', 'usa_arsenal', 'usa_draft', 'usa_industry', 'usa_navy', 'usa_pacific'],
    warPlans: [],
    preferredAllies: [],
    friendly: ['ENG', 'FRA'],
    tankShare: 0.15,
    aggression: 0.4,
    peaceLines: ['アメリカは戦争に加わらない。', '景気の回復が最優先だ。', '西半球に手を出す者は許さない。'],
  },
  CHI: {
    text:
      '1936年の中華民国。蒋介石の国民政府が南京を首都に治めるが、国内には共産党や地方の軍閥も残る。' +
      '工業は弱いが人口は世界一で、広い国土を盾に日本の侵攻に耐える。ソ連・アメリカ・イギリスの支援を期待している。',
    focusOrder: [
      'chi_national_army',
      'chi_german_advisors',
      'chi_fortify',
      'chi_conscription',
      'chi_industry',
      'chi_burma_road',
      'chi_scorched',
      'chi_chongqing',
      'chi_arsenal',
      'chi_guerrilla',
      'chi_soviet_aid',
      'chi_us_aid',
      'chi_rail',
      'chi_reform',
      'chi_counter',
      'chi_total',
    ],
    // 自分からは攻めない。日本を押し返せるほど強くなったら反攻する
    warPlans: [{ target: 'JAP', earliest: '1938-06-01', minRatio: 1.3 }],
    preferredAllies: [],
    friendly: ['SOV', 'USA', 'ENG'],
    tankShare: 0.03,
    aggression: 0.4,
    peaceLines: ['抗戦必勝、建国必成。', '国土は広い。時は我らの味方である。', '一寸の山河も譲らない。'],
  },
};
