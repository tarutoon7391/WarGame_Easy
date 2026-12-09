// 移動：到着したら、味方の州なら入る／敵がいれば戦闘開始／敵がいなければ占領
import type { GameState } from '../../../shared/types';
import { captureState } from './diplomacy';
import type { TickContext } from './events';
import { startLeg } from './fronts';
import { findEdge } from './graph';
import { atWar, isFriendly } from './helpers';

export function processMovement(state: GameState, ctx: TickContext): void {
  const moving = Object.values(state.divisions)
    .filter((d) => d.moveTo && !d.attacking)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of moving) {
    if (!state.divisions[d.id]) continue;
    d.moveDaysLeft -= 1;
    if (d.moveDaysLeft > 0) continue;
    const destId = d.moveTo!;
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
        // 途中で敵地になった州へは自動で入らない
        if (isFriendly(state, d.owner, state.states[next].owner)) startLeg(state, d, next);
        else d.path = [];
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
