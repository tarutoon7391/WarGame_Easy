import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CountryId, GameState } from '../shared/types';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { borderStates, sharesOwnBorder } from '../server/src/game/fronts';
import { advance, clearDivisions, quietState, spawn } from './helpers';

function ally(state: GameState, a: CountryId, b: CountryId): void {
  state.factions.push({ id: 'f-test', name: 'テスト同盟', members: [a, b] });
  state.countries[a].faction = 'f-test';
  state.countries[b].faction = 'f-test';
}

/** 同盟国 b にだけ接していて、a には接していない国 */
function touchesOnlyAlly(state: GameState, a: CountryId, b: CountryId): CountryId {
  const c = Object.keys(state.countries).find(
    (c) => c !== a && c !== b && !state.countries[c].capitulated && !sharesOwnBorder(state, a, c) && sharesOwnBorder(state, b, c),
  );
  assert.ok(c, 'テスト用の国が見つかる');
  return c!;
}

test('同盟国の州にも守備・集結ができる。同盟でなくなったら守備は外れる', () => {
  const state = quietState();
  clearDivisions(state);
  ally(state, 'GER', 'FRA');
  const [a, b] = spawn(state, 'GER', 'infantry', state.countries.GER.capital, 2);
  const par = state.countries.FRA.capital;
  assert.equal(applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [a], stateId: par }), null);
  assert.equal(state.divisions[a].garrison, par);
  assert.equal(applyCommand(state, newContext(), { type: 'rallyCapital', countryId: 'GER', divisionIds: [b], toStateId: par }), null);
  advance(state, 60);
  assert.equal(state.divisions[a].stateId, par, '同盟国の州へ守りに行く');
  assert.equal(state.divisions[a].garrison, par);
  assert.equal(state.divisions[b].stateId, par, '同盟国の州へ集結する');

  state.factions = [];
  state.countries.GER.faction = null;
  state.countries.FRA.faction = null;
  advance(state, 1);
  assert.equal(state.divisions[a].garrison, null, '同盟でなくなったら守備は外れる');

  const other = Object.values(state.states).find((x) => x.owner === 'ITA')!.id;
  assert.ok(applyCommand(state, newContext(), { type: 'assignGarrison', countryId: 'GER', divisionIds: [b], stateId: other }), '同盟でない国の州は断る');
});

test('同盟国の領土に接している敵には、戦争中か宣戦中なら割り当て・攻勢ができる', () => {
  const state = quietState();
  clearDivisions(state);
  ally(state, 'GER', 'ITA');
  const enemy = touchesOnlyAlly(state, 'GER', 'ITA');
  const [a] = spawn(state, 'GER', 'infantry', state.countries.GER.capital);
  assert.ok(borderStates(state, 'GER', enemy).length > 0);

  // 戦争の前は断る（自国が接していないので）
  assert.ok(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a], targetCountryId: enemy }));
  assert.ok(applyCommand(state, newContext(), { type: 'setOffensive', countryId: 'GER', targetCountryId: enemy, on: true }));

  // 宣戦の通告中ならできる
  state.declarations.push({ from: 'GER', to: enemy, daysLeft: 10 } as GameState['declarations'][number]);
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a], targetCountryId: enemy }), null);
  assert.equal(state.divisions[a].front, enemy);
  state.declarations = [];
  state.divisions[a].front = null;

  // 戦争中ならできる
  state.wars.push({ a: enemy, b: 'ITA', since: state.day } as GameState['wars'][number]);
  state.wars.push({ a: enemy, b: 'GER', since: state.day } as GameState['wars'][number]);
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: [a], targetCountryId: enemy }), null);
  assert.equal(state.divisions[a].front, enemy);
  assert.equal(applyCommand(state, newContext(), { type: 'setOffensive', countryId: 'GER', targetCountryId: enemy, on: true }), null);
  assert.ok(state.countries.GER.offensives.includes(enemy));
});
