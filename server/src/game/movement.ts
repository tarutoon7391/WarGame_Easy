// 移動：到着したら、味方の州なら入る／敵がいれば戦闘開始／敵がいなければ占領
// 同じ道を向かい合って進む敵どうしは、道の途中で出会ったところで激突する（すれ違わない）
import { DIVISION_STATS } from '../../../shared/constants';
import type { Division, GameState } from '../../../shared/types';
import { captureState } from './diplomacy';
import type { TickContext } from './events';
import { startLeg } from './fronts';
import { findEdge } from './graph';
import { atWar, isFriendly, random } from './helpers';

export function processMovement(state: GameState, ctx: TickContext): void {
  const moving = Object.values(state.divisions)
    .filter((d) => d.moveTo && !d.attacking)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of moving) d.moveDaysLeft -= 1;

  // 到着より先に、道の途中での正面衝突を決める
  resolveHeadOnClashes(state);

  for (const d of moving) {
    if (!state.divisions[d.id] || !d.moveTo || d.attacking) continue;
    if (d.moveDaysLeft > 0) continue;
    const destId = d.moveTo;
    const dest = state.states[destId];
    const edge = findEdge(state, d.stateId, destId);
    if (!edge) {
      d.moveTo = null;
      d.path = [];
      continue;
    }
    if (isFriendly(state, d.owner, dest.owner)) {
      d.stateId = destId;
      d.moveTo = null;
      d.moveDaysLeft = 0;
      if (d.path.length) {
        const next = d.path.shift()!;
        const nextOwner = state.states[next].owner;
        // 途中で敵地になった州へは自動で入らない。手動の移動で、道の最後が戦争中の敵の州のときだけ攻め込む
        const attackEnd = !!d.pathAttack && d.path.length === 0 && atWar(state, d.owner, nextOwner);
        if (isFriendly(state, d.owner, nextOwner) || attackEnd) startLeg(state, d, next);
        else d.path = [];
        if (d.path.length === 0) d.pathAttack = false;
      }
      continue;
    }
    if (!atWar(state, d.owner, dest.owner)) {
      // 戦争が終わった・相手が変わった
      d.moveTo = null;
      d.path = [];
      continue;
    }
    const defenders = Object.values(state.divisions).some((x) => x.stateId === destId && atWar(state, d.owner, x.owner));
    d.moveTo = null;
    d.moveDaysLeft = 0;
    d.path = [];
    if (defenders) {
      d.attacking = destId;
      d.attackBySea = edge.sea;
    } else {
      captureState(state, ctx, destId, d.owner);
      d.stateId = destId;
    }
  }
}

/** 敵の州へ向かっている（攻撃中を含む）師団の、行き先と道の進み具合（0〜1。攻撃中は1） */
function advance(state: GameState, d: Division): { to: string; progress: number } | null {
  if (d.attacking) return { to: d.attacking, progress: 1 };
  if (!d.moveTo || !atWar(state, d.owner, state.states[d.moveTo].owner)) return null;
  const progress = d.moveDaysTotal > 0 ? 1 - Math.max(0, d.moveDaysLeft) / d.moveDaysTotal : 1;
  return { to: d.moveTo, progress };
}

/**
 * 同じ道（X—Y）を、敵どうしが逆向きに進んでいたら、出会ったところで激突させる。
 * 出会う＝両方の進み具合の合計が1以上（道のまん中より先で出会う側が深く押し込んでいる）。
 * 深く進んでいた側（同じなら攻撃力の大きい側、それも同じならくじ）がそのまま相手の州を攻撃し、
 * 相手側は進軍をやめて自分の州で守りに回る。これで1本の道に戦闘が2つ立つことはない。
 */
export function resolveHeadOnClashes(state: GameState): void {
  type Mover = { d: Division; progress: number };
  const byEdge = new Map<string, { a: string; b: string; ab: Mover[]; ba: Mover[] }>();
  const divisions = Object.values(state.divisions).sort((x, y) => (x.id < y.id ? -1 : 1));
  for (const d of divisions) {
    const adv = advance(state, d);
    if (!adv) continue;
    const [a, b] = d.stateId < adv.to ? [d.stateId, adv.to] : [adv.to, d.stateId];
    const key = `${a}|${b}`;
    if (!byEdge.has(key)) byEdge.set(key, { a, b, ab: [], ba: [] });
    const e = byEdge.get(key)!;
    (d.stateId === a ? e.ab : e.ba).push({ d, progress: adv.progress });
  }

  for (const e of [...byEdge.values()].sort((x, y) => (x.a + x.b < y.a + y.b ? -1 : 1))) {
    // 逆向きの相手と戦争中の師団だけが激突する
    const ab = e.ab.filter((m) => e.ba.some((n) => atWar(state, m.d.owner, n.d.owner)));
    const ba = e.ba.filter((m) => e.ab.some((n) => atWar(state, m.d.owner, n.d.owner)));
    if (ab.length === 0 || ba.length === 0) continue;
    const pAB = Math.max(...ab.map((m) => m.progress));
    const pBA = Math.max(...ba.map((m) => m.progress));
    if (pAB + pBA < 1 - 1e-9) continue; // まだ出会っていない

    const power = (ms: Mover[]) =>
      ms.reduce((s, m) => s + DIVISION_STATS[m.d.type].attack * (m.d.strength / 100) * (1 + state.countries[m.d.owner].modifiers.attack), 0);
    // 深く進んでいた側 → 攻撃力の大きい側 → まったく同じならくじ（ゲームごとの乱数）
    const dp = pAB - pBA;
    const dpow = power(ab) - power(ba);
    const abWins = Math.abs(dp) > 1e-9 ? dp > 0 : Math.abs(dpow) > 1e-9 ? dpow > 0 : random(state) < 0.5;
    const [pushers, target, from] = abWins ? [ab, e.b, e.a] : [ba, e.a, e.b];
    const halted = abWins ? ba : ab;

    const edge = findEdge(state, from, target);
    for (const { d } of pushers) {
      if (d.attacking) continue;
      d.moveTo = null;
      d.moveDaysLeft = 0;
      d.moveDaysTotal = 0;
      d.path = [];
      d.attacking = target;
      d.attackBySea = !!edge?.sea;
    }
    for (const { d } of halted) {
      // 出発した州へ押し戻され、そこで守る（州の割り当て・戦線はそのまま）
      d.moveTo = null;
      d.moveDaysLeft = 0;
      d.moveDaysTotal = 0;
      d.path = [];
      d.attacking = null;
      d.attackBySea = false;
    }
  }
}
