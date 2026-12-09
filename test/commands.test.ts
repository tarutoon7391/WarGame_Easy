import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIVISION_STATS } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { findEdge, neighbors } from '../server/src/game/graph';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

test('他国の師団は動かせない', () => {
  const state = quietState();
  clearDivisions(state);
  const [id] = spawn(state, 'FRA', 'infantry', 'par');
  const to = neighbors(state, 'par')[0].id;
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to });
  assert.ok(reason, '拒否されるべき');
  assert.equal(state.divisions[id].moveTo, null);
});

test('隣でない州へは動けない', () => {
  const state = quietState();
  clearDivisions(state);
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  assert.equal(findEdge(state, 'ber', 'par'), undefined);
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: 'par' });
  assert.ok(reason, '拒否されるべき');
});

test('戦争していない国の州には入れない', () => {
  const state = quietState();
  clearDivisions(state);
  const { from, to } = landBorder(state, 'GER', 'FRA');
  const [id] = spawn(state, 'GER', 'infantry', from);
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to });
  assert.ok(reason, '拒否されるべき');
});

test('正しい移動は「移動日数」後に到着する', () => {
  const state = quietState();
  clearDivisions(state);
  const to = neighbors(state, 'ber').find((x) => !x.edge.sea && state.states[x.id].owner === 'GER')!.id;
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  const days = DIVISION_STATS.infantry.moveDays;
  advance(state, days - 1, [{ type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to }]);
  assert.equal(state.divisions[id].stateId, 'ber', `${days - 1}日ではまだ着かない`);
  assert.equal(state.divisions[id].moveTo, to);
  advance(state, 2);
  assert.equal(state.divisions[id].stateId, to, `${days + 1}日以内には着く`);
});

test('戦車は歩兵より速い', () => {
  const state = quietState();
  clearDivisions(state);
  const to = neighbors(state, 'ber').find((x) => !x.edge.sea && state.states[x.id].owner === 'GER')!.id;
  const [inf] = spawn(state, 'GER', 'infantry', 'ber');
  const [tank] = spawn(state, 'GER', 'tank', 'ber');
  advance(state, DIVISION_STATS.tank.moveDays + 1, [{ type: 'move', countryId: 'GER', divisionIds: [inf, tank], toStateId: to }]);
  assert.equal(state.divisions[tank].stateId, to);
  assert.equal(state.divisions[inf].stateId, 'ber');
});

test('不正な命令は捨てられ、理由が返る', () => {
  const state = quietState();
  const ctx = newContext();
  advance(state, 1, [{ type: 'startFocus', countryId: 'GER', focusId: 'no_such_focus' }]);
  const res = applyCommand(state, ctx, { type: 'startFocus', countryId: 'GER', focusId: 'no_such_focus' });
  assert.ok(res);
  assert.equal(state.countries.GER.currentFocus, null);
});

test('生産キューに入れた師団は首都に出る', () => {
  const state = quietState();
  clearDivisions(state);
  advance(state, 1, [{ type: 'build', countryId: 'GER', item: 'infantry' }]);
  assert.equal(state.countries.GER.productionQueue.length, 1);
  // 軍需20/日・歩兵100 → 5〜6日で完成
  advance(state, 10);
  const divs = Object.values(state.divisions).filter((d) => d.owner === 'GER');
  assert.ok(divs.length >= 1, '師団が生まれていない');
  assert.ok(divs.every((d) => d.stateId === state.countries.GER.capital));
});
