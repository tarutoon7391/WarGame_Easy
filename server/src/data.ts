// server/data/*.json を読み込む
import fs from 'node:fs';
import path from 'node:path';
import { MAP_WIDTH } from '../../shared/constants';
import type { CountryId, DivisionType, Edge, Focus, State } from '../../shared/types';
import { assignCaptureBonus } from '../../shared/captureBonus';
import { KIND_WEIGHTS, MINOR_FLAVOR } from './minorFlavor';

export type CountryData = {
  id: CountryId;
  name: string;
  color: string;
  textColor: string;
  summary: string;
  /** true = 小国（AIの小国として動く。人間も選べる） */
  minor?: boolean;
  /** 粘り強い国：主要国でも、小国と同じく総動員・首都移転・祖国防衛の防御上乗せがある（中華民国） */
  resilient?: boolean;
  manpowerPool: number;
  divisions: { type: DivisionType; stateId: string; count: number }[];
};

export type GameData = {
  states: State[];
  edges: Edge[];
  countries: CountryData[];
  focuses: Focus[];
  /** 1936年1月1日にすでに始まっている戦争 */
  wars: [CountryId, CountryId][];
};

function findDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'server/data'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../data'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'map.json'))) return dir;
  }
  throw new Error('server/data が見つかりません');
}

let cache: GameData | null = null;

export function loadGameData(): GameData {
  if (cache) return cache;
  const dir = findDataDir();
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const map = read('map.json') as { states: State[]; edges: Edge[] };
  const cj = read('countries.json') as { countries: CountryData[]; wars?: [CountryId, CountryId][] };
  const countries = cj.countries;
  const focuses = (read('focuses.json') as { focuses: Focus[] }).focuses;
  // 陸路の長さ（州の中心どうしの距離）。移動日数はこれを師団の速さで割って決める
  const pos = new Map(map.states.map((s) => [s.id, s]));
  for (const e of map.edges) {
    if (e.sea) continue;
    const a = pos.get(e.a);
    const b = pos.get(e.b);
    if (!a || !b) continue;
    const dx = Math.abs(a.x - b.x);
    e.dist = Math.round(Math.hypot(Math.min(dx, MAP_WIDTH - dx), a.y - b.y) * 10) / 10;
  }
  // 小国：民需工場・軍需工場は最低1つずつ（0だと何も作れない）。足りなければ首都に建てる
  for (const c of countries) {
    if (!c.minor) continue;
    const owned = map.states.filter((x) => x.owner === c.id);
    const cap = owned.find((x) => x.isCapital);
    if (!cap) continue;
    if (owned.reduce((a, x) => a + x.civFactories, 0) < 1) cap.civFactories += 1;
    if (owned.reduce((a, x) => a + x.milFactories, 0) < 1) cap.milFactories += 1;
    cap.factorySlots = Math.max(cap.factorySlots, cap.civFactories + cap.milFactories);
    const factories = owned.reduce((a, x) => a + x.civFactories + x.milFactories, 0);
    const divisions = c.divisions.reduce((a, d) => a + d.count, 0);
    focuses.push(...minorFocuses(c.id, c.name, minorFocusScale(factories, divisions, c.id)));
  }
  // ヨーロッパ以外の国を取ったときの見えない上乗せ（小国の工場の最低ラインを入れたあとで数える）
  assignCaptureBonus(map.states);
  cache = { states: map.states, edges: map.edges, countries, focuses, wars: cj.wars ?? [] };
  return cache;
}

const bonus = (v: number, ids: string[]): [string, number][] => ids.map((id) => [id, v]);

/**
 * 小さい国・孤立した国の上乗せ（方針の効果と、人が選んだときの人的資源に、さらにかける）。1.2〜1.8倍。
 * 1.2 を土台に、州の数（1州 +0.3、2〜3州 +0.2、4〜6州 +0.1）、
 * 孤立（陸で接する国がない島 +0.3、陸で大国と接する +0.2、海上ルートがない +0.1）を足して決めた（最大1.8）。
 * ネパール・ブータンはインドや中国に挟まれているので 1.3。
 */
export const MINOR_SCALE_BONUS: Record<string, number> = Object.fromEntries([
  ...bonus(1.8, ['NZL', 'LAO', 'TJK', 'KGZ', 'CYP', 'SLO', 'ICE', 'CUB', 'JAM', 'SRI']),
  ...bonus(1.7, ['PRK', 'TAW', 'PHI', 'SWI', 'LAT', 'MAD']),
  ...bonus(1.6, ['MGL', 'VIE', 'CAB', 'BUR', 'BAN', 'PAK', 'UAE', 'QAT', 'OMA', 'YEM', 'JOR', 'PAL']),
  ...bonus(1.6, ['LEB', 'MNT', 'KOS', 'MKD', 'EST', 'LIT', 'IRE', 'GRL', 'GUA', 'ELS', 'HON', 'NIC']),
  ...bonus(1.6, ['COS', 'PAN', 'ECU', 'URU', 'MRT', 'SSD', 'GUI', 'LIB', 'IVO', 'BFA', 'CAF', 'GAB']),
  ...bonus(1.6, ['UGA', 'MLW', 'NAM', 'BOT']),
  ...bonus(1.5, ['PNG', 'AST', 'UZB', 'TKM', 'IRQ', 'KUW', 'ISR', 'SVK', 'BOS', 'SER', 'BLR', 'HOL']),
  ...bonus(1.5, ['BEL', 'HAI', 'DOM', 'VEN', 'PAR', 'ERI', 'DJI', 'SEN', 'SIE', 'CHA', 'CAM', 'CGO']),
  ...bonus(1.5, ['KEN', 'ZAM', 'ZIM']),
  ...bonus(1.4, ['KOR', 'MAL', 'SYR', 'SAU', 'POR', 'ALB', 'NOR', 'FIN', 'BOL', 'CHL', 'TUN']),
  ...bonus(1.4, ['SUD', 'ETH', 'SOM', 'MLI', 'GHA', 'NIG', 'NGR', 'CON', 'TAN', 'ANG']),
  ...bonus(1.3, ['PER', 'MOR', 'MOZ']),
  ...bonus(1.2, ['INS', 'SWE', 'LBY', 'ALG', 'SAF']),
  ...bonus(1.3, ['NEP', 'BHU']),
  // 2026年12月に足した国（同じ決め方。ガイアナはスリナムと仏領ギアナが分かれて1州になったので 1.4 → 1.5）
  ...bonus(1.8, ['COM', 'CPV', 'STP', 'MUS', 'SEY', 'BAH', 'TRI', 'BRB', 'GRN', 'VCT', 'LCA', 'KNA', 'ATG', 'DMA', 'TLS', 'FIJ']),
  ...bonus(1.8, ['SOL', 'VAN', 'SAM', 'TON', 'KIR', 'PLW', 'FSM', 'MHL', 'NRU', 'TUV', 'MDV', 'BHR', 'MLT', 'MCO', 'SMR', 'VAT', 'AND']),
  ...bonus(1.6, ['BEN', 'TOG', 'GAM', 'GNB', 'RWA', 'BDI', 'LES', 'SWZ', 'BLZ', 'BRU', 'LIE']),
  ...bonus(1.5, ['EQG', 'SUR', 'GYN']),
]);

/** 上乗せをかけたあとの方針の強さの上限 */
const MINOR_SCALE_MAX = 8.4;

/** 小国の方針の強さの倍率：弱い小国ほど大きい（ポーランドで1倍、いちばん小さい国で6倍。上乗せのある国はさらにその分、最大8.4倍） */
export function minorFocusScale(factories: number, divisions: number, id?: string): number {
  const power = Math.max(1, factories + divisions);
  const base = Math.min(6, Math.max(1, Math.pow(32 / power, 0.65)));
  const extra = (id && MINOR_SCALE_BONUS[id]) || 1;
  return extra > 1 ? Math.min(MINOR_SCALE_MAX, base * extra) : base;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** 方針の効果の説明（数字から作る） */
function describe(e: Focus['effects']): string {
  const out: string[] = [];
  if (e.civFactories) out.push(`民需工場+${e.civFactories}`);
  if (e.milFactories) out.push(`軍需工場+${e.milFactories}`);
  if (e.factorySlots) out.push(`工場枠+${e.factorySlots}`);
  if (e.manpowerPct) out.push(`人的資源+${pct(e.manpowerPct)}`);
  if (e.manpowerFlat) out.push(`人的資源+${e.manpowerFlat}`);
  if (e.attackPct) out.push(`師団の攻撃+${pct(e.attackPct)}`);
  if (e.defensePct) out.push(`防御+${pct(e.defensePct)}`);
  if (e.productionPct) out.push(`生産力+${pct(e.productionPct)}`);
  if (e.constructionPct) out.push(`建設力+${pct(e.constructionPct)}`);
  if (e.seaAttackPct) out.push(`海上ルートからの攻撃+${pct(e.seaAttackPct)}`);
  return out.join('、');
}

/** 名前の決まっていない小国のための、ふつうの名前 */
const GENERIC_NAMES = [
  '国軍の再建:{国}の古い軍を立て直す', '国内産業の育成:{国}の産業を育てる',
  '国民皆兵:国民すべてで国を守る', '国境の要塞化:国境に陣地を築く', '外国資本の誘致:外国の資本で工場を建てる', '道路と鉄道:国の隅々まで道を通す',
  '精鋭部隊の育成:少数でも強い軍をつくる', '祖国防衛:最後の一兵まで戦う', '重工業化:製鉄所と発電所を建てる', '軍需産業の育成:自分で武器をつくる',
  '大国の軍事顧問:大国から将校を招いて攻めの戦い方を学ぶ', '武装中立:どの陣営にもつかず、守りを固める', '兵器工場の拡張:工業の力を軍に回す', '海軍の再建:海を越えて攻める力をつける',
  '国家総動員:国のすべてを戦争に向ける', '自主防衛体制:大国に頼らず戦える国になる',
];

/**
 * 小国の国家方針（どの小国も同じ形の16個）。人間が小国を選んだときに使う。AIの小国は方針を取らない。
 * 名前と説明は国ごと（minorFlavor.ts）。効果は国の強さに反比例して大きくなり（scale 倍）、国の得意分野で配分が変わる。
 */
function minorFocuses(c: CountryId, name: string, scale: number): Focus[] {
  const flavor = MINOR_FLAVOR[c];
  const names = flavor?.f.length === 16 ? flavor.f : GENERIC_NAMES;
  const w = KIND_WEIGHTS[flavor?.kind ?? 'balanced'];
  const id = (k: string) => `${c.toLowerCase()}_m_${k}`;
  const kPct = Math.min(scale, 4 * (MINOR_SCALE_BONUS[c] ?? 1)); // 攻撃・防御などの割合は上げすぎない
  const n = (v: number) => Math.max(1, Math.round(v * scale * w.factories));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const scaled = (e: Focus['effects']): Focus['effects'] => {
    const o: Focus['effects'] = {};
    if (e.civFactories) o.civFactories = n(e.civFactories);
    if (e.milFactories) o.milFactories = n(e.milFactories);
    if (e.factorySlots) o.factorySlots = n(e.factorySlots);
    if (e.manpowerFlat) o.manpowerFlat = Math.round((e.manpowerFlat * scale * w.manpower) / 1000) * 1000;
    if (e.manpowerPct) o.manpowerPct = r2(e.manpowerPct * kPct * w.manpower);
    if (e.attackPct) o.attackPct = r2(e.attackPct * kPct * w.attack);
    if (e.defensePct) o.defensePct = r2(e.defensePct * kPct * w.defense);
    if (e.productionPct) o.productionPct = r2(e.productionPct * kPct * w.economy);
    if (e.constructionPct) o.constructionPct = r2(e.constructionPct * kPct * w.economy);
    if (e.seaAttackPct) o.seaAttackPct = r2(e.seaAttackPct * kPct * w.sea);
    return o;
  };
  let i = 0;
  const f = (
    k: string,
    x: number,
    y: number,
    requires: string[],
    base: Focus['effects'],
    more: { requiresAny?: string[]; exclusive?: string[] } = {},
  ): Focus => {
    const [title, flavorText] = names[i++].split(':');
    const effects = scaled(base);
    return {
      id: id(k),
      country: c,
      name: title,
      description: `${(flavorText ?? '').replace('{国}', name)}。${describe(effects)}`,
      x,
      y,
      requires: requires.map(id),
      ...(more.requiresAny ? { requiresAny: more.requiresAny.map(id) } : {}),
      ...(more.exclusive ? { exclusive: more.exclusive.map(id) } : {}),
      effects,
    };
  };
  return [
    // 1段目
    f('army', 0, 0, [], { milFactories: 1 }),
    f('industry', 2, 0, [], { civFactories: 1, factorySlots: 2 }),
    // 2段目
    f('conscript', 0, 1, ['army'], { manpowerPct: 0.15, manpowerFlat: 10000 }),
    f('fort', 1, 1, ['army'], { defensePct: 0.08 }),
    f('capital', 2, 1, ['industry'], { civFactories: 1, constructionPct: 0.15 }),
    f('rail', 3, 1, ['industry'], { factorySlots: 2, constructionPct: 0.15 }),
    // 3段目
    f('elite', 0, 2, ['conscript'], { attackPct: 0.08 }),
    f('defense', 1, 2, ['fort'], { defensePct: 0.08, manpowerFlat: 15000 }),
    f('heavy', 2, 2, ['capital'], { civFactories: 2, factorySlots: 3 }),
    f('arms', 3, 2, ['rail'], { milFactories: 2, productionPct: 0.05 }),
    // 4段目（小国の方針は分かれ道なし。どの方針も全部取れる）
    f('advisors', 0, 3, ['elite'], { attackPct: 0.08, productionPct: 0.05 }),
    f('neutral', 1, 3, ['defense'], { defensePct: 0.1, manpowerPct: 0.1 }),
    f('works', 2, 3, ['heavy', 'arms'], { milFactories: 2, factorySlots: 2 }),
    // 海のない国は、海の方針のかわりに山岳・機動の方針
    f('navy', 3, 3, ['arms'], flavor?.land ? { attackPct: 0.05, defensePct: 0.05 } : { seaAttackPct: 0.15 }),
    // 5段目
    f('total', 1, 4, [], { productionPct: 0.1, manpowerPct: 0.15, milFactories: 1 }, { requiresAny: ['advisors', 'neutral'] }),
    f('self', 2, 4, ['works'], { milFactories: 2, civFactories: 1 }),
  ];
}

let focusIndex: Map<string, Focus> | null = null;
export function getFocus(id: string): Focus | undefined {
  if (!focusIndex) focusIndex = new Map(loadGameData().focuses.map((f) => [f.id, f]));
  return focusIndex.get(id);
}

export function focusesOf(country: CountryId): Focus[] {
  return loadGameData().focuses.filter((f) => f.country === country);
}
