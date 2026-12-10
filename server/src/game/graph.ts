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

/** 1区間の移動日数。陸は距離÷速さ、海上ルートは基準日数×倍率×長さ */
export function legDays(type: DivisionType, edge: Edge): number {
  const stats = DIVISION_STATS[type];
  if (edge.sea) return stats.moveDays * BALANCE.SEA_MOVE_MULT * (edge.length ?? 1);
  return Math.max(BALANCE.MIN_LEG_DAYS, (edge.dist ?? DEFAULT_LAND_DIST) / stats.speed);
}
/** dist が入っていない陸路（テストで手作りした地図など）の長さ */
const DEFAULT_LAND_DIST = 80;

/** 小さい順に取り出す入れ物（二分ヒープ）。州が数百あっても道探しが遅くならないようにする */
class MinHeap {
  private ids: string[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: string, key: number): void {
    let i = this.ids.length;
    this.ids.push(id);
    this.keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.ids[i] = this.ids[p];
      this.keys[i] = this.keys[p];
      i = p;
    }
    this.ids[i] = id;
    this.keys[i] = key;
  }
  pop(): [string, number] {
    const topId = this.ids[0];
    const topKey = this.keys[0];
    const lastId = this.ids.pop()!;
    const lastKey = this.keys.pop()!;
    const n = this.ids.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && this.keys[c + 1] < this.keys[c]) c++;
        if (this.keys[c] >= lastKey) break;
        this.ids[i] = this.ids[c];
        this.keys[i] = this.keys[c];
        i = c;
      }
      this.ids[i] = lastId;
      this.keys[i] = lastKey;
    }
    return [topId, topKey];
  }
}

/**
 * from から to までの最短経路（日数）。passable が false の州は通れない（to は通れる必要あり）。
 * costMult を渡すと、その州へ入る区間の日数に倍率をかけて数える（敵の州を避けたいときなど）。
 * 戻り値は from を含まない州の列。到達できなければ null。
 */
export function findPath(
  state: GameState,
  from: string,
  to: string,
  type: DivisionType,
  passable: (stateId: string) => boolean,
  costMult?: (stateId: string) => number,
): string[] | null {
  if (from === to) return [];
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  const heap = new MinHeap();
  heap.push(from, 0);
  while (heap.size) {
    const [cur, curD] = heap.pop();
    if (done.has(cur)) continue;
    done.add(cur);
    if (cur === to) break;
    for (const n of neighbors(state, cur)) {
      if (done.has(n.id)) continue;
      if (!passable(n.id)) continue;
      const d = curD + legDays(type, n.edge) * (costMult ? costMult(n.id) : 1);
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        prev.set(n.id, cur);
        heap.push(n.id, d);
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
  const heap = new MinHeap();
  heap.push(from, 0);
  while (heap.size) {
    const [cur, curD] = heap.pop();
    if (done.has(cur)) continue;
    done.add(cur);
    for (const n of neighbors(state, cur)) {
      if (done.has(n.id) || !passable(n.id)) continue;
      const d = curD + legDays(type, n.edge);
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        heap.push(n.id, d);
      }
    }
  }
  return dist;
}
