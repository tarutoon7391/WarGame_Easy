import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { advance, clearDivisions, quietState, spawn } from './helpers';

/** 首都とつながった、首都でないドイツの州（陸路で行ける） */
function farGermanState(state: ReturnType<typeof quietState>): string {
  const cap = state.countries.GER.capital;
  const s = Object.values(state.states).find((x) => x.owner === 'GER' && x.id !== cap && x.id === 'mun')
    ?? Object.values(state.states).find((x) => x.owner === 'GER' && x.id !== cap)!;
  return s.id;
}

test('首都に集結：師団が首都へ向かい、解除すると元の州と国境の割り当てに戻る', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', home);
  const [b] = spawn(state, 'GER', 'infantry', home);
  state.divisions[b].front = 'FRA';

  assert.equal(applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER' }), null);
  assert.equal(state.divisions[a].front, null);
  assert.equal(state.divisions[b].front, null);
  assert.deepEqual(state.divisions[b].rallyFrom, { front: 'FRA', stateId: home });
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, cap, '首都に着く');
  assert.equal(state.divisions[b].stateId, cap);

  // 2回押しても、最初の場所を覚えたまま
  applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER' });
  assert.equal(state.divisions[a].rallyFrom!.stateId, home);

  assert.equal(applyCommand(state, newContext(), { type: 'cancelRally', countryId: 'GER' }), null);
  assert.equal(state.divisions[b].front, 'FRA', '国境の割り当てが戻る');
  assert.equal(state.divisions[a].rallyFrom, null);
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, home, '元の州へ戻る');
  assert.ok(applyCommand(state, newContext(), { type: 'cancelRally', countryId: 'GER' }), '集結中の師団がいなければ断る');
});

test('集結中に手動で動かした師団は、解除しても戻らない', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', home);
  applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER' });
  advance(state, 60);
  applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [a], toStateId: cap });
  assert.equal(state.divisions[a].rallyFrom, null);
  assert.ok(applyCommand(state, newContext(), { type: 'cancelRally', countryId: 'GER' }));
});

test('自国の州に集結：選んだ師団がその州へ向かい、もういる師団は動かさない。他国の州には集結できない', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', cap);
  const [b] = spawn(state, 'GER', 'infantry', home);
  state.divisions[a].front = 'FRA';

  assert.equal(applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER', divisionIds: [a, b], toStateId: home }), null);
  assert.deepEqual(state.divisions[a].rallyFrom, { front: 'FRA', stateId: cap });
  assert.equal(state.divisions[b].rallyFrom, null, 'もうその州にいる師団は集結の対象にしない');
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, home, 'その州に着く');

  assert.equal(applyCommand(state, newContext(), { type: 'cancelRally', countryId: 'GER' }), null);
  assert.equal(state.divisions[a].front, 'FRA', '解除すると元の国境の割り当てに戻る');

  const fra = Object.values(state.states).find((x) => x.owner === 'FRA')!.id;
  assert.ok(applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER', divisionIds: [a], toStateId: fra }), '他国の州は断る');
  assert.ok(applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER', toStateId: 'nowhere' }), '無い州は断る');
});
