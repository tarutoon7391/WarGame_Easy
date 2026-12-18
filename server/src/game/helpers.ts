// 状態を読むための小さな関数群（関係・乱数・ニュース・ID）
import { BALANCE, DIVISION_STATS, MAJOR_IDS, rankedIds } from '../../../shared/constants';
import { captureFactories, majorCaptureBase, majorCaptureFactories } from '../../../shared/captureBonus';
import type { Country, CountryId, Division, GameState, NewsKind } from '../../../shared/types';
import { loadGameData } from '../data';

// ---- 乱数（状態に保存して再現できるようにする） ----
export function random(state: GameState): number {
  // mulberry32
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomRange(state: GameState, min: number, max: number): number {
  return min + (max - min) * random(state);
}

export function newId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
}

// ---- ニュース ----
export function addNews(state: GameState, kind: NewsKind, text: string, countries: CountryId[] = []): void {
  state.nextId += 1;
  state.news.push({ id: state.nextId, day: state.day, kind, text, countries });
  if (state.news.length > BALANCE.NEWS_KEEP) state.news.splice(0, state.news.length - BALANCE.NEWS_KEEP);
  if (isHistoric(state, kind, text, countries)) {
    state.chronicle.push({ day: state.day, kind, text, countries });
    if (state.chronicle.length > BALANCE.CHRONICLE_KEEP) state.chronicle.splice(0, state.chronicle.length - BALANCE.CHRONICLE_KEEP);
  }
}

/** 年表に残す出来事か：世界線・終戦・同盟の成立と破棄・主要国の降伏・主要国どうしの開戦・小国の併合 */
function isHistoric(state: GameState, kind: NewsKind, text: string, countries: CountryId[]): boolean {
  if (kind === 'worldline' || kind === 'game' || kind === 'capitulation') return true;
  if (kind === 'alliance') return text.includes('同盟を結んだ') || text.includes('から離脱した') || text.includes('離脱を通告');
  if (kind === 'peace') return text.includes('停戦した') && countries.some((c) => state.countries[c]?.major);
  if (kind === 'war') {
    if (text.includes('包囲された')) return true;
    return (text.includes('開戦した') || text.includes('宣戦布告した')) && countries.length >= 2;
  }
  return false;
}

// ---- 国どうしの関係 ----
/** このゲームにいる国か（主要国・小国） */
export function isCountryId(state: GameState, v: unknown): v is CountryId {
  return typeof v === 'string' && Object.hasOwn(state.countries, v);
}

/** プレイできる主要国か */
export function isMajorId(v: unknown): v is CountryId {
  return typeof v === 'string' && MAJOR_IDS.includes(v);
}

/** 人間が選べる国（主要国・小国のどれでも） */
export function isPlayableId(v: unknown): v is CountryId {
  return typeof v === 'string' && loadGameData().countries.some((c) => c.id === v);
}

/** 降伏していない国（主要国・小国） */
export function activeCountries(state: GameState): Country[] {
  return Object.values(state.countries).filter((c) => !c.capitulated);
}

/** 降伏していない主要国 */
export function activeMajors(state: GameState): Country[] {
  return MAJOR_IDS.map((id) => state.countries[id]).filter((c) => !c.capitulated);
}

/** 勝ち負けを争っている国：降伏していない主要国と、人が動かしている小国 */
export function activeContenders(state: GameState): Country[] {
  return rankedIds(state).map((id) => state.countries[id]).filter((c) => !c.capitulated);
}

export function atWar(state: GameState, a: CountryId, b: CountryId): boolean {
  if (a === b) return false;
  return state.wars.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

export function enemiesOf(state: GameState, c: CountryId): CountryId[] {
  const out: CountryId[] = [];
  for (const w of state.wars) {
    if (w.a === c) out.push(w.b);
    else if (w.b === c) out.push(w.a);
  }
  return out;
}

export function sameFaction(state: GameState, a: CountryId, b: CountryId): boolean {
  if (a === b) return true;
  const fa = state.countries[a].faction;
  return fa !== null && fa === state.countries[b].faction;
}

/** 自国または同盟国 */
export function isFriendly(state: GameState, a: CountryId, b: CountryId): boolean {
  return a === b || sameFaction(state, a, b);
}

export function alliesOf(state: GameState, c: CountryId): CountryId[] {
  const f = state.countries[c].faction;
  if (!f) return [];
  const faction = state.factions.find((x) => x.id === f);
  return faction ? faction.members.filter((m) => m !== c) : [];
}

// ---- 師団 ----
export function maxOrg(div: Division): number {
  return DIVISION_STATS[div.type].maxOrg;
}

export function divisionsOf(state: GameState, c: CountryId): Division[] {
  return Object.values(state.divisions).filter((d) => d.owner === c);
}

/** その州にいる師団（沖にいる師団は含めない） */
export function divisionsIn(state: GameState, stateId: string): Division[] {
  return Object.values(state.divisions).filter((d) => d.stateId === stateId && !d.afloat);
}

export function countryName(state: GameState, c: CountryId): string {
  return state.countries[c].name;
}

/** 国が支配している州の勝利点の合計 */
export function victoryPointsOf(state: GameState, c: CountryId): number {
  let sum = 0;
  for (const s of Object.values(state.states)) if (s.owner === c) sum += s.victoryPoints;
  return sum;
}

/** 自国の州にある工場（貸し借りを入れない） */
export function ownFactoryTotals(state: GameState, c: CountryId): { civ: number; mil: number } {
  let civ = 0;
  let mil = 0;
  const base = { civ: 0, mil: 0 };
  for (const s of Object.values(state.states)) {
    if (s.owner !== c) continue;
    const cap = captureFactories(s); // ヨーロッパ以外の国を取ったときの見えない上乗せ
    civ += s.civFactories + cap.civ;
    mil += s.milFactories + cap.mil;
    const b = majorCaptureBase(s); // 大国がほかの国を取ったときの上乗せの元
    base.civ += b.civ;
    base.mil += b.mil;
  }
  const major = majorCaptureFactories(base);
  return { civ: civ + major.civ, mil: mil + major.mil };
}

/** 貸し出している工場の合計（約束の数。持っている数より多ければ、持っている分しか貸せていない） */
export function lentFactories(state: GameState, c: CountryId): { civ: number; mil: number } {
  let civ = 0;
  let mil = 0;
  for (const l of state.loans ?? []) {
    if (l.from !== c) continue;
    civ += l.civ;
    mil += l.mil;
  }
  return { civ, mil };
}

/**
 * 使える工場の数（貸し借りを入れる）。貸した工場は借りた国のものとして数える。
 * 貸した国が州を失って工場が足りなくなったら、貸している分を同じ割合で減らす
 */
export function factoryTotals(state: GameState, c: CountryId): { civ: number; mil: number } {
  const own = ownFactoryTotals(state, c);
  const loans = state.loans ?? [];
  if (!loans.some((l) => l.from === c || l.to === c)) return own;
  const out = lentFactories(state, c);
  let civ = own.civ - Math.min(own.civ, out.civ);
  let mil = own.mil - Math.min(own.mil, out.mil);
  const scales = new Map<CountryId, { civ: number; mil: number }>();
  for (const l of loans) {
    if (l.to !== c) continue;
    let sc = scales.get(l.from);
    if (!sc) {
      const o = ownFactoryTotals(state, l.from);
      const lent = lentFactories(state, l.from);
      sc = { civ: lent.civ > o.civ ? o.civ / lent.civ : 1, mil: lent.mil > o.mil ? o.mil / lent.mil : 1 };
      scales.set(l.from, sc);
    }
    civ += Math.floor(l.civ * sc.civ);
    mil += Math.floor(l.mil * sc.mil);
  }
  return { civ, mil };
}
