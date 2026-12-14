import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { advance, clearDivisions, quietState, spawn } from './helpers';

function farGermanState(state: ReturnType<typeof quietState>): string {
  const cap = state.countries.GER.capital;
  return (Object.values(state.states).find((x) => x.owner === 'GER' && x.id === 'mun') ?? Object.values(state.states).find((x) => x.owner === 'GER' && x.id !== cap)!).id;
}

test('守備：州の守備にした師団はそこへ向かい、国境の割り当て・集結では動かない', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', cap);
  const [b] = spawn(state, 'GER', 'infantry', cap);
  state.divisions[a].front = 'FRA';

  assert.equal(applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: home }), null);
  assert.equal(state.divisions[a].garrison, home);
  assert.equal(state.divisions[a].front, null, '国境の割り当ては外れる');
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, home, '守る州に着く');

  // ほかの割り当てでは動かない
  assert.ok(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a], targetCountryId: 'FRA' }), '守備だけなら断る');
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a, b], targetCountryId: 'FRA' }), null);
  assert.equal(state.divisions[a].front, null);
  assert.equal(state.divisions[b].front, 'FRA', '守備でない師団は割り当てられる');
  applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER' });
  assert.equal(state.divisions[a].rallyFrom, null, '集結でも動かない');
  advance(state, 30);
  assert.equal(state.divisions[a].stateId, home);
  assert.equal(state.divisions[a].garrison, home);
});

test('守備：離れたら戻る。手で動かすと外れ、守備を解くとほかの割り当てで動かせる。他国の州は断る', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', home);
  applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: home });
  // 押し戻されたなどで離れた
  state.divisions[a].stateId = cap;
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, home, '守る州へ戻る');

  assert.equal(applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [a], toStateId: cap }), null);
  assert.equal(state.divisions[a].garrison, null, '手で動かすと守備から外れる');

  applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: home });
  assert.equal(applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: null }), null);
  assert.equal(state.divisions[a].garrison, null);
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a], targetCountryId: 'FRA' }), null);
  assert.equal(state.divisions[a].front, 'FRA');

  const fra = Object.values(state.states).find((x) => x.owner === 'FRA')!.id;
  assert.ok(applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: fra }), '他国の州は断る');
});

test('守備：守る州が取られたら守備が外れる', () => {
  const state = quietState();
  clearDivisions(state);
  const home = farGermanState(state);
  const [a] = spawn(state, 'GER', 'infantry', home);
  applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: home });
  state.states[home].owner = 'FRA';
  state.divisions[a].stateId = state.countries.GER.capital;
  advance(state, 1);
  assert.equal(state.divisions[a].garrison, null);
});
