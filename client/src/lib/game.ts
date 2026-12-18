// クライアント側で状態を読むための小さな関数群（計算の正しさはサーバーが持つ）
import { BALANCE, DIVISION_STATS, MAJOR_IDS } from '../../../shared/constants';
import { captureFactories, captureManpower, majorCaptureBase, majorCaptureFactories } from '../../../shared/captureBonus';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';

/** 数字を隠している国（同盟国以外）か。隠している国の州の工場・生産・人的資源は 0 で届くので、数を出さずに目安を出す */
export function isHidden(v: GameView, c: CountryId): boolean {
  return !!v.intel?.[c];
}

/**
 * その州にいる相手の師団が見えているか（サーバーの visibleStates と同じ決まり）。
 * 自国・同盟国の州か、それと陸で接している州か、自国・同盟国の師団が攻め込んでいる州なら見える
 */
export function stateSeen(v: GameView, adjacency: Adjacency, me: CountryId, stateId: string): boolean {
  const s = v.states[stateId];
  if (!s || !isHidden(v, s.owner)) return true;
  if ((adjacency.get(stateId) ?? []).some((n) => !n.edge.sea && !isHidden(v, v.states[n.id].owner))) return true;
  if (Object.values(v.divisions).some((d) => d.attacking === stateId && !isHidden(v, d.owner))) return true;
  return v.battles.some((b) => b.stateId === stateId && !b.hidden);
}

/** 州の工場の文字（同盟国以外の州は「？」） */
export function stateFactoryText(v: GameView, stateId: string, sep = '/'): string {
  const s = v.states[stateId];
  if (isHidden(v, s.owner)) return '？';
  return `民${s.civFactories}${sep}軍${s.milFactories}`;
}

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

/** 停戦中なら、互いに宣戦できない残りの日数（していなければ 0） */
export function truceLeft(v: GameView, a: CountryId, b: CountryId): number {
  const t = (v.truces ?? []).find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return t ? Math.max(0, t.until - v.day) : 0;
}

/** from が to へ、もう一度停戦を申し込めるまでの日数（0 なら申し込める） */
export function peaceWait(v: GameView, from: CountryId, to: CountryId): number {
  const last = v.peaceAsks?.[`${from}>${to}`];
  return last === undefined ? 0 : Math.max(0, last + BALANCE.PEACE_RETRY_DAYS - v.day);
}

/** 停戦を申し込めるか（申し込めないなら理由）。サーバーの canProposePeace と同じ */
export function peaceBlock(v: GameView, from: CountryId, to: CountryId): string | null {
  if (!atWar(v, from, to)) return 'その国とは戦争していません';
  if ((v.peaceOffers ?? []).some((o) => o.from === from && o.to === to)) return '停戦を申込中';
  const wait = peaceWait(v, from, to);
  if (wait > 0) return `あと${wait}日は申し込めません`;
  return null;
}

/** 同盟の国数（自国を含む。同盟していなければ1） */
export function allianceSize(v: GameView, c: CountryId): number {
  const f = v.countries[c]?.faction;
  if (!f) return 1;
  return Object.values(v.countries).filter((x) => x.faction === f).length;
}

/** 2国が同盟を組むと上限を超えるなら、その理由 */
export function allianceFull(v: GameView, a: CountryId, b: CountryId): string | null {
  if (sameFaction(v, a, b)) return null;
  if (allianceSize(v, a) + allianceSize(v, b) <= BALANCE.ALLIANCE_MAX_MEMBERS) return null;
  return `同盟は${BALANCE.ALLIANCE_MAX_MEMBERS}か国までです`;
}

/** 宣戦通告が出ている（どちら向きでも） */
export function declared(v: GameView, a: CountryId, b: CountryId): boolean {
  return v.declarations.some((d) => (d.from === a && d.to === b) || (d.from === b && d.to === a));
}

/**
 * 戦線の候補：主要国すべて＋戦争中・開戦前・師団を割り当て済みの小国。
 * 小国は数が多いので、関わりのある国だけ出す（宣戦すれば開戦までに割り当てられる）
 */
export function frontTargets(v: GameView, me: CountryId, adjacency: Adjacency): CountryId[] {
  const mine = v.countries[me];
  const assigned = new Set(divisionsOf(v, me).map((d) => d.front));
  const border = ownBorderCountries(v, adjacency, me);
  // 自国が接している国（戦争前でも、小国でも）。接していなくても、割り当て済み・攻勢中なら解除できるように出す
  const ids = Object.values(v.countries)
    .filter((c) => c.id !== me && !c.capitulated && !sameFaction(v, me, c.id))
    .filter((c) => border.has(c.id) || assigned.has(c.id) || mine.offensives.includes(c.id))
    .map((c) => c.id);
  const rank = (c: CountryId) => (atWar(v, me, c) ? 0 : declared(v, me, c) ? 1 : v.countries[c].major ? 2 : 3);
  return ids.sort((a, b) => rank(a) - rank(b) || MAJOR_IDS.indexOf(a) - MAJOR_IDS.indexOf(b) || v.countries[a].name.localeCompare(v.countries[b].name, 'ja'));
}

/**
 * 割り当て・攻勢をかけられる国：自国の州が陸か海上ルートで接している国（戦争前・小国でもよい）と、
 * 同盟国の州に接している敵（戦争中か宣戦の通告中）。サーバーの canFrontAgainst と同じ決まり
 */
export function ownBorderCountries(v: GameView, adjacency: Adjacency, me: CountryId): Set<CountryId> {
  const out = new Set<CountryId>();
  for (const s of Object.values(v.states)) {
    if (s.owner === me) {
      for (const n of adjacency.get(s.id) ?? []) {
        const o = v.states[n.id].owner;
        if (o !== me) out.add(o);
      }
    } else if (isFriendly(v, me, s.owner)) {
      for (const n of adjacency.get(s.id) ?? []) {
        const o = v.states[n.id].owner;
        if (!isFriendly(v, me, o) && (atWar(v, me, o) || declared(v, me, o))) out.add(o);
      }
    }
  }
  return out;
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

/** 自国の州にある工場（貸し借りを入れない） */
export function ownFactoryTotals(v: GameView, c: CountryId) {
  let civ = 0;
  let mil = 0;
  const base = { civ: 0, mil: 0 };
  for (const s of Object.values(v.states)) {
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

/** 貸し出している工場の合計 */
export function lentFactories(v: GameView, c: CountryId) {
  let civ = 0;
  let mil = 0;
  for (const l of v.loans ?? []) {
    if (l.from !== c) continue;
    civ += l.civ;
    mil += l.mil;
  }
  return { civ, mil };
}

/** 使える工場の数（同盟国への貸し借りを入れる。サーバーの factoryTotals と同じ数え方） */
export function factoryTotals(v: GameView, c: CountryId) {
  const own = ownFactoryTotals(v, c);
  const loans = v.loans ?? [];
  if (!loans.some((l) => l.from === c || l.to === c)) return own;
  const out = lentFactories(v, c);
  let civ = own.civ - Math.min(own.civ, out.civ);
  let mil = own.mil - Math.min(own.mil, out.mil);
  for (const l of loans) {
    if (l.to !== c) continue;
    const o = ownFactoryTotals(v, l.from);
    const lent = lentFactories(v, l.from);
    civ += Math.floor(l.civ * (lent.civ > o.civ ? o.civ / lent.civ : 1));
    mil += Math.floor(l.mil * (lent.mil > o.mil ? o.mil / lent.mil : 1));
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
    sum += s.manpower * manpowerFactor(v, s.core, c) + captureManpower(s);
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
  if (d.garrison) return `守備：${name(d.garrison)}`;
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

/** 戦争の一方の側：同盟ならその名前、同盟でなければ null（国の名前だけ出す） */
export type WarSide = { faction: string | null; members: CountryId[] };
/** 「どの陣営とどの陣営が戦っているか」の1行。同じ同盟どうしの戦争はまとめる */
export type WarGroup = { key: string; a: WarSide; b: WarSide; since: number };

/** 戦争中一覧：国どうしの戦争を、同盟（同盟でない国はその国だけ）の組ごとにまとめる。me の入った組を先に */
export function warGroups(v: GameView, me?: CountryId): WarGroup[] {
  const sideOf = (c: CountryId) => v.countries[c]?.faction ?? `c:${c}`;
  const factionName = (key: string) => (key.startsWith('c:') ? null : (v.factions.find((f) => f.id === key)?.name ?? null));
  const groups = new Map<string, { a: string; b: string; am: Set<CountryId>; bm: Set<CountryId>; since: number }>();
  for (const w of v.wars) {
    if (!v.countries[w.a] || !v.countries[w.b]) continue;
    let [x, y] = [w.a, w.b];
    let [sx, sy] = [sideOf(x), sideOf(y)];
    if (sx > sy) {
      [x, y] = [y, x];
      [sx, sy] = [sy, sx];
    }
    const key = `${sx}|${sy}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { a: sx, b: sy, am: new Set(), bm: new Set(), since: w.since }));
    g.am.add(x);
    g.bm.add(y);
    g.since = Math.min(g.since, w.since);
  }
  const major = (c: CountryId) => (v.countries[c].major ? 0 : 1);
  const order = (s: Set<CountryId>) => [...s].sort((p, q) => major(p) - major(q));
  const out: WarGroup[] = [...groups.entries()].map(([key, g]) => {
    let a: WarSide = { faction: factionName(g.a), members: order(g.am) };
    let b: WarSide = { faction: factionName(g.b), members: order(g.bm) };
    // 自分の側を左に
    if (me && b.members.includes(me)) [a, b] = [b, a];
    return { key, a, b, since: g.since };
  });
  const mine = (g: WarGroup) => (me && (g.a.members.includes(me) || g.b.members.includes(me)) ? 0 : 1);
  const size = (g: WarGroup) => g.a.members.length + g.b.members.length;
  const majorCount = (g: WarGroup) => [...g.a.members, ...g.b.members].filter((c) => v.countries[c].major).length;
  return out.sort((p, q) => mine(p) - mine(q) || majorCount(q) - majorCount(p) || size(q) - size(p) || p.since - q.since);
}
