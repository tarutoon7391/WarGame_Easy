// テスト用の小道具：AIを動かさない（全員 human）まっさらな状態を作る
import { COUNTRY_IDS, DIVISION_STATS } from '../shared/constants';
import type { Command, CountryId, DivisionType, GameState } from '../shared/types';
import { newContext, type TickContext } from '../server/src/game/events';
import { neighbors } from '../server/src/game/graph';
import { createInitialState, spawnDivision } from '../server/src/game/state';
import { runDay } from '../server/src/game/tick';

export function quietState(seed = 1): GameState {
  return createInitialState({ roomId: 'test', humanCountries: [...COUNTRY_IDS], seed });
}

export function clearDivisions(state: GameState): void {
  state.divisions = {};
}

export function spawn(state: GameState, owner: CountryId, type: DivisionType, stateId: string, n = 1): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = spawnDivision(state, owner, type, stateId, 1);
    d.org = DIVISION_STATS[type].maxOrg;
    ids.push(d.id);
  }
  return ids;
}

/** n日進める。各日の最初に queue の命令を入れる（初日だけ） */
export function advance(state: GameState, days: number, first: Command[] = []): TickContext[] {
  const out: TickContext[] = [];
  for (let i = 0; i < days && !state.gameOver; i++) {
    const ctx = newContext();
    runDay(state, ctx, i === 0 ? first : []);
    out.push(ctx);
  }
  return out;
}

/** a国とb国の間の陸の国境（首都以外）を1つ探す */
export function landBorder(state: GameState, a: CountryId, b: CountryId): { from: string; to: string } {
  for (const s of Object.values(state.states)) {
    if (s.owner !== a || s.isCapital) continue;
    for (const n of neighbors(state, s.id)) {
      const t = state.states[n.id];
      if (t.owner === b && !t.isCapital && !n.edge.sea) return { from: s.id, to: t.id };
    }
  }
  throw new Error(`${a}-${b} の陸の国境がありません`);
}
