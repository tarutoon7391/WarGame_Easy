// クライアント側で状態を読むための小さな関数群（計算の正しさはサーバーが持つ）
import { BALANCE, DIVISION_STATS, MAJOR_IDS } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';

export function atWar(v: GameView, a: CountryId, b: CountryId): boolean {
  return a !== b && v.wars.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

/** 同盟の解除を通告中なら、残りの日数 */
export function exitDays(v: GameView, c: CountryId): number | null {
  return (v.allianceExits ?? []).find((e) => e.country === c)?.daysLeft ?? null;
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
  const out: CountryId[] = [];
  for (const w of v.wars) {
    if (w.a === c) out.push(w.b);
    else if (w.b === c) out.push(w.a);
  }
  return out;
}

/** 主要国（プレイできる国） */
export function majors(v: GameView): CountryId[] {
  return MAJOR_IDS.filter((id) => v.countries[id]);
}

/** 小国（名前順） */
export function minors(v: GameView): CountryId[] {
  return Object.values(v.countries)
    .filter((c) => !c.major)
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'))
    .map((c) => c.id);
}

/** me の州（同盟国の州も含む）と接している国 */
export function neighborCountries(v: GameView, adjacency: Adjacency, me: CountryId): Set<CountryId> {
  const out = new Set<CountryId>();
  for (const s of Object.values(v.states)) {
    if (!isFriendly(v, me, s.owner)) continue;
    for (const n of adjacency.get(s.id) ?? []) {
      const o = v.states[n.id].owner;
      if (!isFriendly(v, me, o)) out.add(o);
    }
  }
  return out;
}

/** 宣戦通告が出ている（どちら向きでも） */
export function declared(v: GameView, a: CountryId, b: CountryId): boolean {
  return v.declarations.some((d) => (d.from === a && d.to === b) || (d.from === b && d.to === a));
}

/**
 * 戦線の候補：主要国すべて＋戦争中・開戦前・師団を割り当て済みの小国。
 * 小国は数が多いので、関わりのある国だけ出す（宣戦すれば開戦までに割り当てられる）
 */
export function frontTargets(v: GameView, me: CountryId): CountryId[] {
  const mine = v.countries[me];
  const assigned = new Set(divisionsOf(v, me).map((d) => d.front));
  const ids = Object.values(v.countries)
    .filter((c) => c.id !== me && !c.capitulated && !sameFaction(v, me, c.id))
    .filter((c) => c.major || atWar(v, me, c.id) || declared(v, me, c.id) || assigned.has(c.id) || mine.offensives.includes(c.id))
    .map((c) => c.id);
  const rank = (c: CountryId) => (atWar(v, me, c) ? 0 : declared(v, me, c) ? 1 : v.countries[c].major ? 2 : 3);
  return ids.sort((a, b) => rank(a) - rank(b) || MAJOR_IDS.indexOf(a) - MAJOR_IDS.indexOf(b) || v.countries[a].name.localeCompare(v.countries[b].name, 'ja'));
}

/** 州の人的資源のうち持ち主が使える割合（中核州は全部・併合地は半分・占領地は3割） */
export function manpowerFactor(v: GameView, core: CountryId, owner: CountryId): number {
  if (core === owner) return 1;
  return v.countries[core]?.capitulated ? BALANCE.ANNEXED_MANPOWER_FACTOR : BALANCE.OCCUPIED_MANPOWER_FACTOR;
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

/** その州にいる師団（沖にいる師団は含めない） */
export function divisionsIn(v: GameView, stateId: string): Division[] {
  return Object.values(v.divisions).filter((d) => d.stateId === stateId && !d.afloat);
}

/** 沖にいる師団が向かっている（待機している）相手の州。沖にいなければ null */
export function offshoreTarget(d: Division): string | null {
  return d.afloat ? (d.attacking ?? d.haltedAt) : null;
}

/** from を出て、to の沖にいる c の師団 */
export function offshoreDivisions(v: GameView, c: CountryId, from: string, to: string): Division[] {
  return Object.values(v.divisions).filter((d) => d.owner === c && d.stateId === from && offshoreTarget(d) === to);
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
    sum += s.manpower * manpowerFactor(v, s.core, c);
  }
  return sum * (1 + v.countries[c].modifiers.manpower);
}

export function divisionStatus(v: GameView, d: Division): string {
  const s = divisionAction(v, d);
  return d.unsupplied > 0 ? `補給切れ${d.unsupplied}日目・${s}` : s;
}

function divisionAction(v: GameView, d: Division): string {
  const name = (id: string) => v.states[id]?.name ?? id;
  if (d.returnLeft > 0) return `帰還中（あと${Math.ceil(d.returnLeft)}日）`;
  if (d.attacking) return `${d.afloat ? '上陸戦' : '攻撃中'} → ${name(d.attacking)}`;
  if (d.afloat) return `沖で待機 → ${name(d.haltedAt ?? '')}`;
  if (d.moveTo) {
    const target = v.states[d.moveTo];
    const hostile = target && !isFriendly(v, d.owner, target.owner);
    const beyond = d.goal && d.goal !== d.moveTo ? `／行き先 ${name(d.goal)}` : '';
    return `${hostile ? '進撃' : '移動'} → ${name(d.moveTo)}（あと${Math.max(1, Math.ceil(d.moveDaysLeft))}日）${beyond}`;
  }
  if (d.haltedAt) return `立て直し中 → ${name(d.haltedAt)}`;
  if (d.goal) return `進軍 → ${name(d.goal)}`;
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

/** 海上ルートから攻めるときの攻撃力（陸からを100として）。基本は半分で、国家方針などの上乗せで上がる（最大100） */
export function seaAttackPct(bonus: number): number {
  return Math.round(Math.min(1, BALANCE.SEA_ATTACK_FACTOR * (1 + bonus)) * 100);
}
