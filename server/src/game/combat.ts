// 戦闘（毎日の処理）と占領・退却
import { BALANCE, DIVISION_STATS, TERRAIN_FACTOR } from '../../../shared/constants';
import type { Battle, CountryId, Division, GameState, Terrain } from '../../../shared/types';
import { captureState } from './diplomacy';
import type { TickContext } from './events';
import { neighbors } from './graph';
import { atWar, isFriendly, maxOrg, randomRange } from './helpers';
import { haltAction, startReturn } from './orders';
import { isStarving } from './supply';

export function attackPower(state: GameState, d: Division): number {
  const c = state.countries[d.owner];
  const stats = DIVISION_STATS[d.type];
  let p = stats.attack * (d.strength / 100) * (1 + c.modifiers.attack);
  // 独自の師団（コマンドなど）は海越しの攻撃がさらに強い
  if (d.attackBySea) p *= Math.min(1, BALANCE.SEA_ATTACK_FACTOR * (1 + c.modifiers.seaAttack + (stats.seaAttack ?? 0)));
  if (isStarving(d)) p *= BALANCE.UNSUPPLIED_POWER;
  return p;
}

export function defensePower(state: GameState, d: Division): number {
  const c = state.countries[d.owner];
  const stats = DIVISION_STATS[d.type];
  // 独自の師団（遊撃隊）は自国の元の領土で守ると防御が上がる
  const core = stats.coreDefense && state.states[d.stateId]?.core === d.owner ? stats.coreDefense : 0;
  let p = stats.defense * (d.strength / 100) * (1 + c.modifiers.defense + core);
  if (d.org <= 0) p *= BALANCE.ORGLESS_DEFENSE_FACTOR;
  if (isStarving(d)) p *= BALANCE.UNSUPPLIED_POWER;
  return p;
}

/** 戦闘を1日ぶん進める。戦闘した師団のIDを返す */
/** 攻めるときの地形補正（独自の師団のアルピーニは山でも不利にならない） */
export function terrainFactor(d: Division, terrain: Terrain): number {
  const m = DIVISION_STATS[d.type].mountainAttack;
  return terrain === 'mountain' && m !== undefined ? m : TERRAIN_FACTOR[terrain];
}

export function processCombat(state: GameState, ctx: TickContext): Set<string> {
  const inCombat = new Set<string>();
  const byTarget = new Map<string, Division[]>();
  for (const d of Object.values(state.divisions)) {
    if (!d.attacking) continue;
    const target = state.states[d.attacking];
    const hostileInside = Object.values(state.divisions).some(
      (x) => x.stateId === d.attacking && !x.afloat && atWar(state, d.owner, x.owner),
    );
    if (!atWar(state, d.owner, target.owner) && !hostileInside) {
      callOff(state, d);
      continue;
    }
    if (!byTarget.has(d.attacking)) byTarget.set(d.attacking, []);
    byTarget.get(d.attacking)!.push(d);
  }

  const prevBattles = new Map(state.battles.map((b) => [b.stateId, b]));
  const battles: Battle[] = [];

  for (const [stateId, allAttackers] of [...byTarget.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const target = state.states[stateId];
    const attackers = allAttackers.filter((d) => state.divisions[d.id] && d.org > 0);
    for (const d of allAttackers) if (d.org <= 0) repulsed(d, stateId);
    if (attackers.length === 0) continue;
    const defenders = Object.values(state.divisions).filter(
      (x) => x.stateId === stateId && !x.afloat && attackers.some((a) => atWar(state, a.owner, x.owner)),
    );
    const main = mainAttacker(attackers);

    if (defenders.length === 0) {
      if (atWar(state, main, target.owner)) {
        captureState(state, ctx, stateId, main);
        for (const a of attackers) moveIn(a, stateId);
      } else {
        for (const a of attackers) callOff(state, a);
      }
      continue;
    }

    // ---- ダメージ計算 ----
    // 地形補正は師団ごとにかける（アルピーニは山でも不利にならない）
    const atkSum = attackers.reduce((s, d) => s + attackPower(state, d) * terrainFactor(d, target.terrain), 0);
    const defSum = defenders.reduce((s, d) => s + defensePower(state, d), 0);
    const dmgToDef =
      (atkSum * randomRange(state, BALANCE.RANDOM_MIN, BALANCE.RANDOM_MAX) * BALANCE.ORG_DAMAGE_FACTOR) /
      defenders.length;
    const dmgToAtk =
      (defSum * randomRange(state, BALANCE.RANDOM_MIN, BALANCE.RANDOM_MAX) * BALANCE.ORG_DAMAGE_FACTOR) /
      attackers.length;

    for (const d of defenders) {
      d.org = Math.max(0, d.org - dmgToDef);
      d.strength -= dmgToDef * BALANCE.STRENGTH_DAMAGE_FACTOR;
      inCombat.add(d.id);
    }
    for (const d of attackers) {
      d.org = Math.max(0, d.org - dmgToAtk);
      d.strength -= dmgToAtk * BALANCE.STRENGTH_DAMAGE_FACTOR;
      inCombat.add(d.id);
    }
    // strength がなくなった師団は全滅
    for (const d of [...defenders, ...attackers]) {
      if (d.strength <= 0) delete state.divisions[d.id];
    }
    const liveDef = defenders.filter((d) => state.divisions[d.id]);
    const liveAtk = attackers.filter((d) => state.divisions[d.id]);
    for (const d of liveAtk) if (d.org <= 0) repulsed(d, stateId); // 組織力が尽きた攻撃側は、手前で止まって立て直す
    const stillAttacking = liveAtk.filter((d) => d.org > 0);

    // ---- 防御側が全員組織力0（または全滅）なら退却・占領 ----
    if (liveDef.every((d) => d.org <= 0) && stillAttacking.length > 0) {
      for (const d of liveDef) retreat(state, d, byTarget);
      const newMain = mainAttacker(stillAttacking);
      if (atWar(state, newMain, state.states[stateId].owner)) captureState(state, ctx, stateId, newMain);
      for (const a of stillAttacking) moveIn(a, stateId);
      continue;
    }

    if (stillAttacking.length > 0) {
      const prev = prevBattles.get(stateId);
      battles.push({
        stateId,
        attackers: uniq(stillAttacking.map((d) => d.owner)),
        defenders: uniq(liveDef.map((d) => d.owner)),
        attackerDivisions: stillAttacking.length,
        defenderDivisions: liveDef.length,
        attackerOrg: avgOrg(stillAttacking),
        defenderOrg: avgOrg(liveDef),
        fromStateIds: uniq(stillAttacking.map((d) => d.stateId)),
        startedDay: prev ? prev.startedDay : state.day,
      });
    }
  }
  state.battles = battles;
  return inCombat;
}

function mainAttacker(attackers: Division[]): CountryId {
  const count = new Map<CountryId, number>();
  for (const d of attackers) count.set(d.owner, (count.get(d.owner) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
}

function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function avgOrg(divs: Division[]): number {
  if (divs.length === 0) return 0;
  return divs.reduce((s, d) => s + d.org / maxOrg(d), 0) / divs.length;
}

/** 攻め落とした州へ入る（命令された行き先がまだ先なら、翌日そのまま進む） */
function moveIn(d: Division, stateId: string): void {
  haltAction(d);
  d.stateId = stateId;
  d.afloat = false;
  d.haltedAt = null;
}

/** 攻撃が跳ね返された：元の場所へは戻らず、相手の州の手前（海からなら沖）で止まる */
function repulsed(d: Division, target: string): void {
  haltAction(d);
  d.haltedAt = target;
}

/** 攻める相手ではなくなった（講和・同盟など）：攻撃をやめる。沖にいれば、味方の州なら上がり、そうでなければ帰る */
function callOff(state: GameState, d: Division): void {
  const target = d.attacking;
  if (d.afloat && target) {
    if (isFriendly(state, d.owner, state.states[target].owner)) moveIn(d, target);
    else startReturn(state, d);
    return;
  }
  haltAction(d);
  d.haltedAt = null;
}

/** 隣の味方の州へ退却する。行き先がなければ全滅 */
function retreat(state: GameState, d: Division, battleTargets: Map<string, Division[]>): void {
  const options = neighbors(state, d.stateId)
    .filter((n) => isFriendly(state, d.owner, state.states[n.id].owner))
    .map((n) => ({
      id: n.id,
      score:
        (battleTargets.has(n.id) ? 10 : 0) +
        (n.edge.sea ? 5 : 0) +
        (state.states[n.id].owner === d.owner ? 0 : 1),
    }))
    .sort((a, b) => a.score - b.score || (a.id < b.id ? -1 : 1));
  if (options.length === 0) {
    delete state.divisions[d.id];
    return;
  }
  haltAction(d);
  d.goal = null;
  d.haltedAt = null;
  d.stateId = options[0].id;
  d.org = 0;
}
