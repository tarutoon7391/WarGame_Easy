import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newContext } from '../server/src/game/events';
import { neighbors } from '../server/src/game/graph';
import { startWar } from '../server/src/game/diplomacy';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

function setupWar() {
  const state = quietState(7);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const border = landBorder(state, 'GER', 'FRA');
  return { state, ...border };
}

test('防御側の組織力が尽きると退却し、攻撃側が州を占領する', () => {
  const { state, from, to } = setupWar();
  const attackers = spawn(state, 'GER', 'tank', from, 6);
  const [defender] = spawn(state, 'FRA', 'infantry', to);
  advance(state, 40, [{ type: 'move', countryId: 'GER', divisionIds: attackers, toStateId: to }]);
  assert.equal(state.states[to].owner, 'GER', '州が占領されていない');
  const d = state.divisions[defender];
  if (d) {
    // 生き残っていれば、隣のフランスの州へ退却している
    assert.notEqual(d.stateId, to);
    assert.equal(state.states[d.stateId].owner, 'FRA');
    assert.ok(neighbors(state, to).some((n) => n.id === d.stateId), '隣の州へ退却していない');
  }
  assert.ok(Object.values(state.divisions).some((x) => x.owner === 'GER' && x.stateId === to), '攻撃側が州に入っていない');
});

test('退却先がない（包囲された）師団は全滅する', () => {
  const { state, from, to } = setupWar();
  // 周りの州をすべてドイツ領にして包囲する
  for (const n of neighbors(state, to)) state.states[n.id].owner = 'GER';
  const attackers = spawn(state, 'GER', 'tank', from, 6);
  const [defender] = spawn(state, 'FRA', 'infantry', to);
  advance(state, 40, [{ type: 'move', countryId: 'GER', divisionIds: attackers, toStateId: to }]);
  assert.equal(state.states[to].owner, 'GER');
  assert.equal(state.divisions[defender], undefined, '包囲された師団が残っている');
});

test('弱い攻撃は守りを破れず、攻撃側は組織力が尽きて止まる', () => {
  const { state, from, to } = setupWar();
  const [attacker] = spawn(state, 'GER', 'infantry', from);
  spawn(state, 'FRA', 'infantry', to, 4);
  advance(state, 30, [{ type: 'move', countryId: 'GER', divisionIds: [attacker], toStateId: to }]);
  assert.equal(state.states[to].owner, 'FRA');
  const a = state.divisions[attacker];
  if (a) {
    assert.equal(a.stateId, from);
    assert.equal(a.attacking, null);
  }
});

test('空の敵州へは入るだけで占領できる', () => {
  const { state, from, to } = setupWar();
  const [id] = spawn(state, 'GER', 'infantry', from);
  advance(state, 8, [{ type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to }]);
  assert.equal(state.states[to].owner, 'GER');
  assert.equal(state.divisions[id].stateId, to);
});

test('戦闘中は state.battles に載る', () => {
  const { state, from, to } = setupWar();
  const attackers = spawn(state, 'GER', 'infantry', from, 3);
  spawn(state, 'FRA', 'infantry', to, 3);
  advance(state, 7, [{ type: 'move', countryId: 'GER', divisionIds: attackers, toStateId: to }]);
  const b = state.battles.find((x) => x.stateId === to);
  assert.ok(b, '戦闘が記録されていない');
  assert.deepEqual(b!.attackers, ['GER']);
  assert.deepEqual(b!.defenders, ['FRA']);
});
