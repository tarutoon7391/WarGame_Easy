import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { findEdge, legDays, neighbors } from '../server/src/game/graph';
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
  const n = neighbors(state, 'ber').find((x) => !x.edge.sea && state.states[x.id].owner === 'GER')!;
  const to = n.id;
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  // 日数は距離÷速さ（端数は切り上げた日に着く）
  const days = Math.ceil(legDays('infantry', n.edge));
  assert.ok(days >= 2, '隣の州まで2日以上かかる地図で試す');
  advance(state, days - 1, [{ type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to }]);
  assert.equal(state.divisions[id].stateId, 'ber', `${days - 1}日ではまだ着かない`);
  assert.equal(state.divisions[id].moveTo, to);
  advance(state, 1);
  assert.equal(state.divisions[id].stateId, to, `${days}日目に着く`);
});

test('戦車は歩兵より速い', () => {
  const state = quietState();
  clearDivisions(state);
  const n = neighbors(state, 'ber').find((x) => !x.edge.sea && state.states[x.id].owner === 'GER')!;
  const to = n.id;
  const [inf] = spawn(state, 'GER', 'infantry', 'ber');
  const [tank] = spawn(state, 'GER', 'tank', 'ber');
  const tankDays = Math.ceil(legDays('tank', n.edge));
  assert.ok(tankDays < Math.ceil(legDays('infantry', n.edge)));
  advance(state, tankDays, [{ type: 'move', countryId: 'GER', divisionIds: [inf, tank], toStateId: to }]);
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

test('隣でない味方の州へは、味方の州を通る道で向かう', () => {
  const state = quietState();
  clearDivisions(state);
  // ベルリンから2つ以上離れた自国の州を探す
  const far = Object.values(state.states).find((s) => s.owner === 'GER' && s.id !== 'ber' && !findEdge(state, 'ber', s.id))!;
  assert.ok(far, '離れた自国の州があるはず');
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: far.id });
  assert.equal(reason, null);
  const d = state.divisions[id];
  assert.ok(d.moveTo && d.moveTo !== far.id, '最初は途中の州へ向かう');
  assert.equal(d.goal, far.id);
  advance(state, 60);
  assert.equal(state.divisions[id].stateId, far.id);
  assert.equal(state.divisions[id].moveTo, null);
});

test('道がつながっていない州へは動けない', () => {
  const state = quietState();
  clearDivisions(state);
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  // 味方の州だけではたどり着けない、戦争していない国の向こうは拒否される
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: 'mos' });
  assert.ok(reason, '拒否されるべき');
});

test('離れた敵の州へ命令すると、味方の州を通って最後に攻め込む', () => {
  const state = quietState();
  clearDivisions(state);
  state.wars.push({ a: 'GER', b: 'FRA', since: 0 });
  const { to } = landBorder(state, 'GER', 'FRA');
  assert.equal(findEdge(state, 'ber', to), undefined, 'ベルリンの隣ではない州で試す');
  const [id] = spawn(state, 'GER', 'infantry', 'ber');
  const reason = applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to });
  assert.equal(reason, null);
  assert.equal(state.divisions[id].goal, to);
  advance(state, 80);
  // 守る師団がいないので、着いたら占領している
  assert.equal(state.states[to].owner, 'GER');
  assert.equal(state.divisions[id].stateId, to);
});
