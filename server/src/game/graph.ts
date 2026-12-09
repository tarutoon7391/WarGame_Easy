// 州の隣接グラフと経路探索
import { BALANCE, DIVISION_STATS } from '../../../shared/constants';
import type { DivisionType, Edge, GameState } from '../../../shared/types';

export type Neighbor = { id: string; edge: Edge };

const cache = new WeakMap<Edge[], Map<string, Neighbor[]>>();

export function adjacency(edges: Edge[]): Map<string, Neighbor[]> {
  let adj = cache.get(edges);
  if (adj) return adj;
  adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a)!.push({ id: e.b, edge: e });
    adj.get(e.b)!.push({ id: e.a, edge: e });
  }
  cache.set(edges, adj);
  return adj;
}

export function neighbors(state: GameState, stateId: string): Neighbor[] {
  return adjacency(state.edges).get(stateId) ?? [];
}

export function findEdge(state: GameState, a: string, b: string): Edge | undefined {
  return neighbors(state, a).find((n) => n.id === b)?.edge;
}

/** 1区間の移動日数 */
export function legDays(type: DivisionType, edge: Edge): number {
  const base = DIVISION_STATS[type].moveDays;
  return edge.sea ? base * BALANCE.SEA_MOVE_MULT * (edge.length ?? 1) : base;
}

/**
 * from から to までの最短経路（日数）。passable が false の州は通れない（to は通れる必要あり）。
 * 戻り値は from を含まない州の列。到達できなければ null。
 */
export function findPath(
  state: GameState,
  from: string,
  to: string,
  type: DivisionType,
  passable: (stateId: string) => boolean,
): string[] | null {
  if (from === to) return [];
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  const queue: string[] = [from];
  while (queue.length) {
    // 州は60程度なので単純な線形探索で十分
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (dist.get(queue[i])! < dist.get(queue[bestIdx])!) bestIdx = i;
    }
    const cur = queue.splice(bestIdx, 1)[0];
    if (done.has(cur)) continue;
    done.add(cur);
    if (cur === to) break;
    for (const n of neighbors(state, cur)) {
      if (done.has(n.id)) continue;
      if (!passable(n.id)) continue;
      const d = dist.get(cur)! + legDays(type, n.edge);
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        prev.set(n.id, cur);
        queue.push(n.id);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  let cur = to;
  while (cur !== from) {
    path.unshift(cur);
    cur = prev.get(cur)!;
  }
  return path;
}

/** from から通れる州すべてへの日数 */
export function distancesFrom(
  state: GameState,
  from: string,
  type: DivisionType,
  passable: (stateId: string) => boolean,
): Map<string, number> {
  const dist = new Map<string, number>([[from, 0]]);
  const done = new Set<string>();
  const queue: string[] = [from];
  while (queue.length) {
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (dist.get(queue[i])! < dist.get(queue[bestIdx])!) bestIdx = i;
    }
    const cur = queue.splice(bestIdx, 1)[0];
    if (done.has(cur)) continue;
    done.add(cur);
    for (const n of neighbors(state, cur)) {
      if (done.has(n.id) || !passable(n.id)) continue;
      const d = dist.get(cur)! + legDays(type, n.edge);
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        queue.push(n.id);
      }
    }
  }
  return dist;
}
