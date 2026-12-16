// ヨーロッパ以外の地域を押さえたときの「地域の恵み」。
// 州の多くは小国ばかりで工場も勝利点も少ないので、地域ごとまとめて取ると上乗せがもらえるようにする。
// 支配率は、その地域の州（自分のもともとの領土を除く）を「勝利点＋1」の重みで数えた割合。
// 半分（REGION_HALF 以上）で恵みの半分、制覇（REGION_FULL 以上）で全部と勝利点の上乗せ。
// サーバー（server/src/game/regions.ts）と画面の両方から使う
import type { CountryId } from './types';

export type RegionId = 'eastAsia' | 'seAsia' | 'southAsia' | 'centralAsia' | 'middleEast' | 'northAfrica' | 'subSahara' | 'northAmerica' | 'southAmerica' | 'oceania';

/** 地域の恵み（制覇したときの量。半分のときは工場が半分（切り捨て）・割合も半分・勝利点はなし） */
export type RegionBonus = {
  /** 民需工場・軍需工場（地域の資源。州には建たず、持っている間だけ数に加わる） */
  civ: number;
  mil: number;
  /** 割合の上乗せ（+0.2 = +20%） */
  manpower?: number;
  attack?: number;
  defense?: number;
  /** 海を越えた攻撃（+0.15 なら海越しの攻撃が 0.5 → 0.575 倍） */
  seaAttack?: number;
  /** 制覇したときの勝利点の上乗せ */
  vp: number;
};

export type RegionDef = {
  id: RegionId;
  name: string;
  /** 恵みの名前（何が手に入るか） */
  title: string;
  countries: CountryId[];
  bonus: RegionBonus;
};

/** 半分：恵みの半分 */
export const REGION_HALF = 0.4;
/** 制覇：恵みの全部と勝利点 */
export const REGION_FULL = 0.75;
/** いったん手に入れた段階は、支配率がこれだけ下がるまで失わない（行ったり来たりでニュースが続かないように） */
export const REGION_KEEP_MARGIN = 0.1;

export const REGIONS: RegionDef[] = [
  {
    id: 'eastAsia',
    name: '東アジア',
    title: '大陸の人と工業',
    countries: ['CHI', 'JAP', 'KOR', 'PRK', 'TAW', 'MGL'],
    bonus: { civ: 8, mil: 6, manpower: 0.2, vp: 40 },
  },
  {
    id: 'seAsia',
    name: '東南アジア',
    title: '南方の資源（ゴム・石油・錫）',
    countries: ['SIA', 'BUR', 'MAL', 'SIN', 'VIE', 'LAO', 'CAB', 'INS', 'PHI'],
    bonus: { civ: 2, mil: 6, attack: 0.05, vp: 30 },
  },
  {
    id: 'southAsia',
    name: '南アジア',
    title: 'インドの人と綿',
    countries: ['IND', 'PAK', 'BAN', 'SRI', 'NEP', 'BHU'],
    bonus: { civ: 4, mil: 2, manpower: 0.25, vp: 25 },
  },
  {
    id: 'centralAsia',
    name: '中央アジア',
    title: '草原の道',
    countries: ['KAZ', 'UZB', 'TKM', 'KGZ', 'TJK', 'AFG'],
    bonus: { civ: 2, mil: 2, manpower: 0.1, defense: 0.05, vp: 15 },
  },
  {
    id: 'middleEast',
    name: '中東',
    title: '中東の石油',
    countries: ['TUR', 'IRQ', 'PER', 'SAU', 'YEM', 'OMA', 'ISR', 'PAL', 'JOR', 'LEB', 'SYR', 'KUW', 'UAE', 'QAT', 'CYP', 'AZE', 'GEO', 'ARM'],
    bonus: { civ: 3, mil: 5, attack: 0.05, vp: 30 },
  },
  {
    id: 'northAfrica',
    name: '北アフリカ',
    title: '地中海の南岸',
    countries: ['EGY', 'LBY', 'TUN', 'ALG', 'MOR', 'SUD'],
    bonus: { civ: 2, mil: 3, seaAttack: 0.1, vp: 20 },
  },
  {
    id: 'subSahara',
    name: 'サハラ以南のアフリカ',
    title: 'アフリカの資源',
    countries: [
      'ETH', 'LIB', 'SAF', 'ZIM', 'ZAM', 'TAN', 'KEN', 'UGA', 'SOM', 'ERI', 'NIG', 'GHA', 'SIE', 'SEN', 'MLI', 'GUI', 'IVO', 'NGR', 'CHA', 'CAM',
      'CAF', 'GAB', 'CGO', 'MAD', 'CON', 'ANG', 'MOZ', 'NAM', 'BOT', 'MLW', 'DJI', 'SSD', 'MRT', 'BFA',
    ],
    bonus: { civ: 5, mil: 2, manpower: 0.15, vp: 30 },
  },
  {
    id: 'northAmerica',
    name: '北米・中米',
    title: '新大陸の工業',
    countries: ['USA', 'CAN', 'MEX', 'GUA', 'HON', 'ELS', 'NIC', 'COS', 'PAN', 'CUB', 'HAI', 'DOM', 'JAM', 'GRL'],
    bonus: { civ: 4, mil: 4, vp: 25 },
  },
  {
    id: 'southAmerica',
    name: '南米',
    title: '食料と鉱物',
    countries: ['COL', 'VEN', 'ECU', 'PRU', 'BOL', 'PAR', 'BRA', 'URU', 'ARG', 'CHL', 'GYN'],
    bonus: { civ: 5, mil: 3, manpower: 0.1, vp: 25 },
  },
  {
    id: 'oceania',
    name: 'オセアニア',
    title: '南太平洋',
    countries: ['AST', 'NZL', 'PNG'],
    bonus: { civ: 2, mil: 2, seaAttack: 0.15, defense: 0.05, vp: 15 },
  },
];

/** アジアの3地域（東・東南・南）をすべて制覇したときの、さらに上乗せ */
export const ASIA_REGIONS: RegionId[] = ['eastAsia', 'seAsia', 'southAsia'];
export const ASIA_BONUS: RegionBonus = { civ: 0, mil: 0, attack: 0.05, defense: 0.05, vp: 40 };
export const ASIA_TITLE = 'アジアの盟主';

/** 地域に入っていない国（ヨーロッパ・ソ連）。地域の恵みはない（もともと工場と勝利点が多いため） */
export const NO_REGION: CountryId[] = [
  'GER', 'SOV', 'ENG', 'FRA', 'ITA', 'POL', 'CZE', 'AUS', 'HUN', 'ROM', 'BUL', 'GRE', 'ALB', 'LIT', 'LAT', 'EST', 'FIN', 'SWE', 'NOR', 'DEN',
  'HOL', 'BEL', 'LUX', 'SWI', 'SPR', 'POR', 'IRE', 'ICE', 'UKR', 'BLR', 'MOL', 'SVK', 'SER', 'CRO', 'SLO', 'BOS', 'MNT', 'MKD', 'KOS',
];

const REGION_OF = new Map<CountryId, RegionId>();
for (const r of REGIONS) for (const c of r.countries) REGION_OF.set(c, r.id);

export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, RegionDef>;

/** 州の「もともとの国」から地域を引く（ヨーロッパ・ソ連は null） */
export function regionOfCore(core: CountryId): RegionId | null {
  return REGION_OF.get(core) ?? null;
}

/** 0 = なし、1 = 半分、2 = 制覇 */
export type RegionTier = 0 | 1 | 2;

type StateLike = { owner: CountryId; core: CountryId; victoryPoints: number };

/** 州の重み（勝利点のない州も少しは数える） */
const weight = (s: StateLike) => s.victoryPoints + 1;

/** 国 c の、地域ごとの支配率（自分のもともとの領土は数えない）。持っている州が1つもない地域は入れない */
export function regionShares(states: Iterable<StateLike>, c: CountryId): Partial<Record<RegionId, { held: number; total: number; share: number }>> {
  const out: Partial<Record<RegionId, { held: number; total: number; share: number }>> = {};
  for (const s of states) {
    if (s.core === c) continue;
    const r = REGION_OF.get(s.core);
    if (!r) continue;
    const e = (out[r] ??= { held: 0, total: 0, share: 0 });
    e.total += weight(s);
    if (s.owner === c) e.held += weight(s);
  }
  for (const [r, e] of Object.entries(out) as [RegionId, { held: number; total: number; share: number }][]) {
    e.share = e.total > 0 ? e.held / e.total : 0;
    if (e.held === 0) delete out[r];
  }
  return out;
}

/** 支配率から段階を決める（今の段階は、少し下がるまで保つ） */
export function tierFor(share: number, prev: RegionTier): RegionTier {
  const m = REGION_KEEP_MARGIN;
  if (share >= REGION_FULL || (prev === 2 && share >= REGION_FULL - m)) return 2;
  if (share >= REGION_HALF || (prev >= 1 && share >= REGION_HALF - m)) return 1;
  return 0;
}

export type RegionTiers = Partial<Record<RegionId, 1 | 2>>;

export type BonusTotal = Required<RegionBonus>;

const zero = (): BonusTotal => ({ civ: 0, mil: 0, manpower: 0, attack: 0, defense: 0, seaAttack: 0, vp: 0 });

function addScaled(t: BonusTotal, b: RegionBonus, full: boolean): void {
  const k = full ? 1 : 0.5;
  t.civ += full ? b.civ : Math.floor(b.civ / 2);
  t.mil += full ? b.mil : Math.floor(b.mil / 2);
  t.manpower += (b.manpower ?? 0) * k;
  t.attack += (b.attack ?? 0) * k;
  t.defense += (b.defense ?? 0) * k;
  t.seaAttack += (b.seaAttack ?? 0) * k;
  if (full) t.vp += b.vp;
}

/** アジアの盟主か（東・東南・南アジアをすべて制覇） */
export function hasAsiaBonus(tiers: RegionTiers | undefined): boolean {
  return !!tiers && ASIA_REGIONS.every((r) => tiers[r] === 2);
}

/** 1つの地域の、その段階での恵み */
export function regionBonusAt(id: RegionId, tier: 1 | 2): BonusTotal {
  const t = zero();
  addScaled(t, REGION_BY_ID[id].bonus, tier === 2);
  return t;
}

/** 持っている段階をすべて足した恵み */
export function regionBonusTotal(tiers: RegionTiers | undefined): BonusTotal {
  const t = zero();
  if (!tiers) return t;
  for (const [id, tier] of Object.entries(tiers) as [RegionId, 1 | 2][]) {
    if (!REGION_BY_ID[id] || !tier) continue;
    addScaled(t, REGION_BY_ID[id].bonus, tier === 2);
  }
  if (hasAsiaBonus(tiers)) addScaled(t, ASIA_BONUS, true);
  return t;
}

/** 恵みを短い文にする（例：「民需+6・軍需+4・人的資源+20%・勝利点+40」） */
export function describeBonus(b: Partial<BonusTotal>): string {
  const pct = (x: number) => `+${Number((x * 100).toFixed(1))}%`;
  const parts: string[] = [];
  if (b.civ) parts.push(`民需+${b.civ}`);
  if (b.mil) parts.push(`軍需+${b.mil}`);
  if (b.manpower) parts.push(`人的資源${pct(b.manpower)}`);
  if (b.attack) parts.push(`攻撃${pct(b.attack)}`);
  if (b.defense) parts.push(`防御${pct(b.defense)}`);
  if (b.seaAttack) parts.push(`海越しの攻撃${pct(b.seaAttack)}`);
  if (b.vp) parts.push(`勝利点+${b.vp}`);
  return parts.join('・');
}
