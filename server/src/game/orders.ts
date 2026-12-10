// 師団の動き方の基本：1区間の移動・命令された行き先（goal）へ進む・沖での待機と帰還
import { BALANCE } from '../../../shared/constants';
import type { CountryId, Division, GameState } from '../../../shared/types';
import { findEdge, findPath, legDays } from './graph';
import { atWar, isFriendly, maxOrg } from './helpers';

/** 今の移動・攻撃をやめる（命令された行き先 goal は残す） */
export function haltAction(d: Division): void {
  d.path = [];
  d.moveTo = null;
  d.moveDaysLeft = 0;
  d.moveDaysTotal = 0;
  d.attacking = null;
  d.attackBySea = false;
}

/** 命令を取り消して、その場にとどまる（沖にいる師団は沖のまま） */
export function stopDivision(d: Division): void {
  haltAction(d);
  d.goal = null;
  if (!d.afloat) d.haltedAt = null;
}

/** 隣の州へ向かわせる（1区間） */
export function startLeg(state: GameState, d: Division, next: string): void {
  const edge = findEdge(state, d.stateId, next);
  if (!edge) {
    d.moveTo = null;
    d.path = [];
    return;
  }
  d.moveTo = next;
  d.moveDaysTotal = legDays(d.type, edge);
  d.moveDaysLeft = d.moveDaysTotal;
}

/** その州を守っている敵の師団がいるか（沖にいる師団は数えない） */
export function isDefended(state: GameState, stateId: string, attacker: CountryId): boolean {
  for (const x of Object.values(state.divisions)) {
    if (x.stateId === stateId && !x.afloat && atWar(state, attacker, x.owner)) return true;
  }
  return false;
}

/** 命令された行き先への道：味方の州と、戦争中の敵の州を通れる（敵の州は遠回りしてでも避けたい） */
export function goalPath(state: GameState, d: Division, to: string): string[] | null {
  const owner = d.owner;
  const kind = new Map<string, number>(); // 0=通れない 1=味方 2=敵
  const kindOf = (sid: string): number => {
    let k = kind.get(sid);
    if (k === undefined) {
      const o = state.states[sid].owner;
      k = isFriendly(state, owner, o) ? 1 : atWar(state, owner, o) ? 2 : 0;
      kind.set(sid, k);
    }
    return k;
  };
  return findPath(
    state,
    d.stateId,
    to,
    d.type,
    (sid) => kindOf(sid) > 0,
    // 行き先そのものは割り増ししない（途中で敵の州を通る道だけを避ける）
    (sid) => (sid !== to && kindOf(sid) === 2 ? BALANCE.HOSTILE_PATH_COST : 1),
  );
}

/**
 * 命令された行き先（goal）へ1歩進める。止まっている師団だけが対象。
 * 次が味方の州ならそのまま進み、戦争中の敵の州なら、組織力が戻っていれば攻め込む（戻るまでは手前で待つ）。
 */
export function advanceGoal(state: GameState, d: Division): void {
  if (!d.goal || d.moveTo || d.attacking || d.afloat || d.returnLeft > 0) return;
  if (d.stateId === d.goal) {
    d.goal = null;
    d.haltedAt = null;
    return;
  }
  const path = goalPath(state, d, d.goal);
  if (!path || path.length === 0) {
    // 道がなくなった（戦争が終わった・切り離された）
    d.goal = null;
    d.haltedAt = null;
    return;
  }
  const next = path[0];
  if (isFriendly(state, d.owner, state.states[next].owner)) {
    d.haltedAt = null;
    startLeg(state, d, next);
    return;
  }
  const ready = d.org >= maxOrg(d) * BALANCE.OFFENSIVE_MIN_ORG_RATIO;
  if (!ready && isDefended(state, next, d.owner)) {
    d.haltedAt = next; // 手前で立て直す
    return;
  }
  d.haltedAt = null;
  startLeg(state, d, next);
}

/** 止まっている師団を、命令された行き先へ動かす（毎日） */
export function advanceGoals(state: GameState): void {
  const list = Object.values(state.divisions)
    .filter((d) => d.goal)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of list) advanceGoal(state, d);
}

/** 沖から出発地へ帰り始める（帰りも海上ルートの日数がかかる） */
export function startReturn(state: GameState, d: Division): void {
  const target = d.attacking ?? d.haltedAt;
  const edge = target ? findEdge(state, d.stateId, target) : undefined;
  haltAction(d);
  d.afloat = true;
  d.haltedAt = target;
  d.returnTotal = edge ? legDays(d.type, edge) : 1;
  d.returnLeft = d.returnTotal;
}

/**
 * 沖で待機している師団の毎日の判断。
 * 目標が味方のものになっていれば上陸、戦う相手でなくなれば帰還、
 * 攻める意思（命令された行き先がある／攻勢ONの国境）があって組織力が戻っていれば、もう一度上陸する。
 */
export function updateAfloat(state: GameState): void {
  const list = Object.values(state.divisions)
    .filter((d) => d.afloat && !d.attacking && !d.moveTo && d.returnLeft <= 0)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of list) {
    const target = d.haltedAt;
    if (!target) {
      d.afloat = false;
      continue;
    }
    const owner = state.states[target].owner;
    if (isFriendly(state, d.owner, owner)) {
      // 味方が取った → そのまま上がる
      d.stateId = target;
      d.afloat = false;
      d.haltedAt = null;
      d.frontStateId = null;
      continue;
    }
    const country = state.countries[d.owner];
    const wants = !!d.goal || (d.front === owner && country.offensives.includes(owner));
    if (!atWar(state, d.owner, owner) || !wants || d.strength < BALANCE.AFLOAT_RETURN_STRENGTH) {
      startReturn(state, d);
      continue;
    }
    const ready = d.org >= maxOrg(d) * BALANCE.OFFENSIVE_MIN_ORG_RATIO;
    if (ready || !isDefended(state, target, d.owner)) {
      d.attacking = target;
      d.attackBySea = true;
      d.haltedAt = null;
    }
  }
}

/** 沖からの帰還を1日進める。着いたら出発地で元どおり動ける */
export function processReturns(state: GameState): void {
  for (const d of Object.values(state.divisions)) {
    if (d.returnLeft <= 0) continue;
    d.returnLeft -= 1;
    if (d.returnLeft <= 1e-9) {
      d.returnLeft = 0;
      d.returnTotal = 0;
      d.afloat = false;
      d.haltedAt = null;
    }
  }
}

/** 陸で止まっている印（haltedAt）を、もう意味がなくなったら消す */
export function clearStaleHalts(state: GameState): void {
  for (const d of Object.values(state.divisions)) {
    if (!d.haltedAt || d.afloat) continue;
    const owner = state.states[d.haltedAt].owner;
    const stillEnemy = atWar(state, d.owner, owner);
    const recovered = d.org >= maxOrg(d) * BALANCE.OFFENSIVE_MIN_ORG_RATIO;
    if (!stillEnemy || d.moveTo || d.attacking || (recovered && !d.goal)) d.haltedAt = null;
  }
}
