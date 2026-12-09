// 状態を読むための小さな関数群（関係・乱数・ニュース・ID）
import { BALANCE, COUNTRY_IDS, DIVISION_STATS } from '../../../shared/constants';
import type { Country, CountryId, Division, GameState, NewsKind } from '../../../shared/types';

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
}

// ---- 国どうしの関係 ----
export function isCountryId(v: unknown): v is CountryId {
  return typeof v === 'string' && (COUNTRY_IDS as string[]).includes(v);
}

export function activeCountries(state: GameState): Country[] {
  return COUNTRY_IDS.map((id) => state.countries[id]).filter((c) => !c.capitulated);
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

export function divisionsIn(state: GameState, stateId: string): Division[] {
  return Object.values(state.divisions).filter((d) => d.stateId === stateId);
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

export function factoryTotals(state: GameState, c: CountryId): { civ: number; mil: number } {
  let civ = 0;
  let mil = 0;
  for (const s of Object.values(state.states)) {
    if (s.owner !== c) continue;
    civ += s.civFactories;
    mil += s.milFactories;
  }
  return { civ, mil };
}
