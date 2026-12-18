// 兵の移動を助ける計算（画面用）：行き先までの道と日数・撤退先・戦線から戦線への引き抜き。
// 正しい動きはサーバーが決める。ここではサーバーと同じ考え方で「だいたいこうなる」を先に見せる
import { BALANCE, DIVISION_STATS, legDaysOf } from '../../../shared/constants';
import type { CountryId, Division, DivisionType, Edge, GameView } from '../../../shared/types';
import { type Adjacency, atWar, isFriendly } from './game';

/** 1区間の移動日数（サーバーの legDays と同じ） */
export function legDays(type: DivisionType, edge: Edge): number {
  return legDaysOf(type, edge);
}

export type RoutePlan = {
  /** 通る州（出発の州は含まない。最後が行き先） */
  path: string[];
  /** 着くまでの日数（戦闘で止まる分は数えない） */
  days: number;
  /** 途中と行き先のうち、戦争中の敵の州の数 */
  hostile: number;
};

/** 師団の種類のうち、いちばん遅いもの（独自の師団もあるので速さで比べる） */
export function slowestType(types: Iterable<DivisionType>): DivisionType {
  let slow: DivisionType = 'tank';
  // 陸の速さで比べ、同じなら海の日数が長いほうを遅いとする（海上機動旅団・空を飛ぶ師団は海が速い）
  const seaDays = (t: DivisionType) => legDaysOf(t, { sea: true });
  for (const t of types) {
    const a = DIVISION_STATS[t].speed;
    const b = DIVISION_STATS[slow].speed;
    if (a < b || (a === b && seaDays(t) > seaDays(slow))) slow = t;
  }
  return slow;
}

/**
 * 命令された行き先への道（サーバーの goalPath と同じ選び方）。
 * 味方の州と戦争中の敵の州を通れる。途中の敵の州は日数を割り増しして、なるべく避ける。
 */
export function planRoute(view: GameView, adjacency: Adjacency, owner: CountryId, from: string, to: string, type: DivisionType): RoutePlan | null {
  if (!view.states[from] || !view.states[to]) return null;
  if (from === to) return { path: [], days: 0, hostile: 0 };
  const kind = new Map<string, number>(); // 0=通れない 1=味方 2=敵
  const kindOf = (sid: string) => {
    let k = kind.get(sid);
    if (k === undefined) {
      const o = view.states[sid].owner;
      k = isFriendly(view, owner, o) ? 1 : atWar(view, owner, o) ? 2 : 0;
      kind.set(sid, k);
    }
    return k;
  };
  if (kindOf(to) === 0) return null;
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  // 州は数百なので、単純な取り出しでも十分速い（ドラッグ中は行き先が変わったときだけ呼ぶ）
  const open = new Map<string, number>([[from, 0]]);
  while (open.size) {
    let cur = '';
    let curD = Infinity;
    for (const [id, d] of open) {
      if (d < curD) {
        cur = id;
        curD = d;
      }
    }
    open.delete(cur);
    if (done.has(cur)) continue;
    done.add(cur);
    if (cur === to) break;
    for (const n of adjacency.get(cur) ?? []) {
      if (done.has(n.id) || kindOf(n.id) === 0) continue;
      const mult = n.id !== to && kindOf(n.id) === 2 ? BALANCE.HOSTILE_PATH_COST : 1;
      const d = curD + legDays(type, n.edge) * mult;
      if (d < (dist.get(n.id) ?? Infinity)) {
        dist.set(n.id, d);
        prev.set(n.id, cur);
        open.set(n.id, d);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  for (let cur = to; cur !== from; cur = prev.get(cur)!) path.unshift(cur);
  let days = 0;
  let hostile = 0;
  let at = from;
  for (const s of path) {
    const edge = (adjacency.get(at) ?? []).find((n) => n.id === s)!.edge;
    days += legDays(type, edge);
    if (kindOf(s) === 2) hostile++;
    at = s;
  }
  return { path, days, hostile };
}

/** 師団たちを from から to へ送ったときの道と日数（いちばん遅い師団に合わせる） */
export function planFor(view: GameView, adjacency: Adjacency, owner: CountryId, from: string, to: string, divs: Division[]): RoutePlan | null {
  if (divs.length === 0) return null;
  return planRoute(view, adjacency, owner, from, to, slowestType(divs.map((d) => d.type)));
}

/** 日数の見せ方：1日未満は「1日以内」、それ以外は切り上げ */
export function daysLabel(days: number): string {
  return days < 1 ? '1日以内' : `${Math.ceil(days - 1e-9)}日`;
}

// ---------- 撤退 ----------

/** その州と陸でつながる、戦争中の敵の州の数（脅威の目安） */
function enemyNeighbors(view: GameView, adjacency: Adjacency, me: CountryId, stateId: string): number {
  let n = 0;
  for (const x of adjacency.get(stateId) ?? []) if (atWar(view, me, view.states[x.id].owner)) n++;
  return n;
}

/** その州にいる、戦争中の敵の師団の数（隣の州から攻めてきている分も含む） */
function enemyPressure(view: GameView, adjacency: Adjacency, me: CountryId, stateId: string): number {
  const near = new Set([stateId, ...(adjacency.get(stateId) ?? []).map((x) => x.id)]);
  let n = 0;
  for (const d of Object.values(view.divisions)) {
    if (!atWar(view, me, d.owner)) continue;
    if (d.attacking === stateId || (!d.afloat && near.has(d.stateId))) n++;
  }
  return n;
}

/**
 * 撤退先：その州の隣の、自国か同盟国の州のうち、いちばん安全な州。
 * 敵の州に接していない州を最優先し、次に敵が少ない州。戦闘中の州は選ばない。自国の州を同盟国の州より先に。
 */
export function retreatTarget(view: GameView, adjacency: Adjacency, me: CountryId, stateId: string): string | null {
  const battles = new Set(view.battles.map((b) => b.stateId));
  let best: string | null = null;
  let bestScore = Infinity;
  for (const n of adjacency.get(stateId) ?? []) {
    const s = view.states[n.id];
    if (!isFriendly(view, me, s.owner) || battles.has(n.id)) continue;
    const front = enemyNeighbors(view, adjacency, me, n.id);
    const score = (front > 0 ? 1000 : 0) + front * 50 + enemyPressure(view, adjacency, me, n.id) * 5 + (s.owner === me ? 0 : 3) + (n.edge.sea ? 20 : 0) + legDays('infantry', n.edge) * 0.1;
    if (score < bestScore || (score === bestScore && best !== null && n.id < best)) {
      bestScore = score;
      best = n.id;
    }
  }
  return best;
}

/** その州が「負けそう」か：自分が守っている戦闘があり、守りの組織力が攻め手より低い */
export function losingAt(view: GameView, me: CountryId, stateId: string): boolean {
  const b = view.battles.find((x) => x.stateId === stateId);
  return !!b && b.defenders.includes(me) && b.defenderOrg < b.attackerOrg;
}

/** 撤退の命令：州ごとに、撤退先と下げる師団。下げ先がない州は skipped に入る */
export function planRetreat(view: GameView, adjacency: Adjacency, me: CountryId, ids: string[]): { moves: { from: string; to: string; ids: string[] }[]; skipped: string[] } {
  const byState = new Map<string, string[]>();
  for (const id of ids) {
    const d = view.divisions[id];
    if (!d || d.owner !== me || d.afloat) continue;
    const list = byState.get(d.stateId) ?? [];
    list.push(id);
    byState.set(d.stateId, list);
  }
  const moves: { from: string; to: string; ids: string[] }[] = [];
  const skipped: string[] = [];
  for (const [from, list] of [...byState].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const to = retreatTarget(view, adjacency, me, from);
    if (to) moves.push({ from, to, ids: list });
    else skipped.push(from);
  }
  return { moves, skipped };
}

// ---------- 戦線から戦線への引き抜き ----------

/**
 * 戦線 from（相手国。null なら未割り当て）から n 個を選ぶ。
 * 戦闘中・移動中でない師団を先に、その中では行き先の戦線（相手国 to）に近い師団から。
 */
export function pickTransfer(view: GameView, me: CountryId, from: CountryId | null, to: CountryId | null, n: number): string[] {
  const pool = Object.values(view.divisions).filter((d) => d.owner === me && (d.front ?? null) === from && (from !== null || !d.garrison));
  const targets = to ? Object.values(view.states).filter((s) => s.owner === to) : [];
  const near = (d: Division) => {
    const at = view.states[d.stateId];
    if (!at || targets.length === 0) return 0;
    let best = Infinity;
    for (const s of targets) best = Math.min(best, Math.hypot(s.x - at.x, s.y - at.y));
    return best;
  };
  const busy = (d: Division) => (d.attacking || d.afloat ? 2 : d.moveTo ? 1 : 0);
  const keyed = pool.map((d) => ({ d, busy: busy(d), near: near(d) }));
  keyed.sort((a, b) => a.busy - b.busy || a.near - b.near || (a.d.id < b.d.id ? -1 : 1));
  return keyed.slice(0, Math.max(0, n)).map((k) => k.d.id);
}

// ---------- 移動中の師団 ----------

export type MovingGroup = {
  key: string;
  /** 今いる州（移動中は出発元） */
  from: string;
  /** 命令された行き先 */
  goal: string;
  /** 出発元から行き先まで通る州（出発元を含む） */
  route: string[];
  ids: string[];
  /** 今の区間の進み具合（0〜1） */
  progress: number;
};

/** 自国の、行き先を命令されて動いている師団を、出発元・次の州・行き先ごとにまとめる */
export function movingGroups(view: GameView, adjacency: Adjacency, me: CountryId): MovingGroup[] {
  const m = new Map<string, MovingGroup & { types: DivisionType[] }>();
  for (const d of Object.values(view.divisions)) {
    if (d.owner !== me || !d.goal || d.afloat || d.attacking || d.goal === d.stateId) continue;
    const key = `${d.stateId}>${d.moveTo ?? ''}>${d.goal}`;
    const prog = d.moveTo && d.moveDaysTotal > 0 ? Math.max(0, Math.min(1, 1 - d.moveDaysLeft / d.moveDaysTotal)) : 0;
    const g = m.get(key);
    if (g) {
      g.ids.push(d.id);
      g.types.push(d.type);
      g.progress = Math.max(g.progress, prog);
    } else m.set(key, { key, from: d.stateId, goal: d.goal, route: [], ids: [d.id], types: [d.type], progress: prog });
  }
  const out: MovingGroup[] = [];
  for (const g of m.values()) {
    const next = g.key.split('>')[1];
    const start = next || g.from;
    const rest = planRoute(view, adjacency, me, start, g.goal, slowestType(g.types));
    const route = [g.from, ...(next ? [next] : []), ...(rest?.path ?? (start === g.goal ? [] : [g.goal]))];
    out.push({ key: g.key, from: g.from, goal: g.goal, route, ids: g.ids, progress: g.progress });
  }
  return out.sort((a, b) => (a.key < b.key ? -1 : 1));
}
