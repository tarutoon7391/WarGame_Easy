// クライアント側で状態を読むための小さな関数群（計算の正しさはサーバーが持つ）
import { COUNTRY_IDS, DIVISION_STATS } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';

export function atWar(v: GameView, a: CountryId, b: CountryId): boolean {
  return a !== b && v.wars.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

export function sameFaction(v: GameView, a: CountryId, b: CountryId): boolean {
  if (a === b) return true;
  const f = v.countries[a].faction;
  return f !== null && f === v.countries[b].faction;
}

export function isFriendly(v: GameView, a: CountryId, b: CountryId): boolean {
  return a === b || sameFaction(v, a, b);
}

export function enemiesOf(v: GameView, c: CountryId): CountryId[] {
  return COUNTRY_IDS.filter((x) => atWar(v, c, x));
}

export type Adjacency = Map<string, { id: string; edge: Edge }[]>;

export function buildAdjacency(edges: Edge[]): Adjacency {
  const adj: Adjacency = new Map();
  for (const e of edges) {
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a)!.push({ id: e.b, edge: e });
    adj.get(e.b)!.push({ id: e.a, edge: e });
  }
  return adj;
}

export function divisionsIn(v: GameView, stateId: string): Division[] {
  return Object.values(v.divisions).filter((d) => d.stateId === stateId);
}

export function divisionsOf(v: GameView, c: CountryId): Division[] {
  return Object.values(v.divisions).filter((d) => d.owner === c);
}

export function factoryTotals(v: GameView, c: CountryId) {
  let civ = 0;
  let mil = 0;
  for (const s of Object.values(v.states)) {
    if (s.owner !== c) continue;
    civ += s.civFactories;
    mil += s.milFactories;
  }
  return { civ, mil };
}

export function victoryPoints(v: GameView, c: CountryId): number {
  let sum = 0;
  for (const s of Object.values(v.states)) if (s.owner === c) sum += s.victoryPoints;
  return sum;
}

export function dailyManpower(v: GameView, c: CountryId): number {
  let sum = 0;
  for (const s of Object.values(v.states)) {
    if (s.owner !== c) continue;
    sum += s.core === c ? s.manpower : s.manpower * 0.3;
  }
  return sum * (1 + v.countries[c].modifiers.manpower);
}

export function divisionStatus(v: GameView, d: Division): string {
  const name = (id: string) => v.states[id]?.name ?? id;
  if (d.attacking) return `攻撃中 → ${name(d.attacking)}`;
  if (d.moveTo) {
    const target = v.states[d.moveTo];
    const hostile = target && !isFriendly(v, d.owner, target.owner);
    return `${hostile ? '進撃' : '移動'} → ${name(d.moveTo)}（あと${d.moveDaysLeft}日）`;
  }
  if (d.front) return `国境：${v.countries[d.front].name}`;
  return '待機';
}

export function orgRatio(d: Division): number {
  return d.org / DIVISION_STATS[d.type].maxOrg;
}

export function formatManpower(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}万`;
  return `${Math.round(n)}`;
}
