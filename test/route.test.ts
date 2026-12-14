// 画面用の移動の計算：道と日数がサーバーと同じになるか・撤退先・戦線から戦線への引き抜き・移動中の師団のまとめ方
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { goalPath } from '../server/src/game/orders';
import { findEdge, legDays as serverLegDays, neighbors } from '../server/src/game/graph';
import { buildView } from '../server/src/game/view';
import { buildAdjacency } from '../client/src/lib/game';
import { daysLabel, movingGroups, pickTransfer, planRetreat, planRoute, retreatTarget } from '../client/src/lib/route';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

test('道と日数は、サーバーが実際に進む道と同じ', () => {
  const state = quietState();
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const adjacency = buildAdjacency(state.edges);
  const berlin = state.countries.GER.capital;
  const paris = state.countries.FRA.capital;
  const [id] = spawn(state, 'GER', 'infantry', berlin);
  const view = buildView(state, 'GER');
  const plan = planRoute(view, adjacency, 'GER', berlin, paris, 'infantry');
  assert.ok(plan, 'ベルリンからパリへ道がある');
  const server = goalPath(state, state.divisions[id], paris);
  assert.deepEqual(plan!.path, server);
  let days = 0;
  let at = berlin;
  for (const s of server!) {
    days += serverLegDays('infantry', findEdge(state, at, s)!);
    at = s;
  }
  assert.ok(Math.abs(plan!.days - days) < 1e-9);
  assert.ok(plan!.hostile >= 1, 'フランスの州を通る');
  // 戦車のほうが早く着く
  assert.ok(planRoute(view, adjacency, 'GER', berlin, paris, 'tank')!.days < plan!.days);
});

test('戦争中でない国の州へは道がない', () => {
  const state = quietState();
  const adjacency = buildAdjacency(state.edges);
  const view = buildView(state, 'GER');
  assert.equal(planRoute(view, adjacency, 'GER', state.countries.GER.capital, state.countries.FRA.capital, 'infantry'), null);
});

test('日数の見せ方', () => {
  assert.equal(daysLabel(0.4), '1日以内');
  assert.equal(daysLabel(3), '3日');
  assert.equal(daysLabel(3.2), '4日');
});

test('撤退先は、隣の味方の州のうち敵に接していない州', () => {
  const state = quietState(2);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from } = landBorder(state, 'GER', 'FRA');
  const ids = spawn(state, 'GER', 'infantry', from, 3);
  const adjacency = buildAdjacency(state.edges);
  const view = buildView(state, 'GER');
  const to = retreatTarget(view, adjacency, 'GER', from);
  assert.ok(to, '下げ先がある');
  assert.equal(state.states[to!].owner, 'GER');
  assert.ok(
    neighbors(state, from).some((n) => n.id === to),
    '隣の州',
  );
  const touchesFrance = neighbors(state, to!).some((n) => state.states[n.id].owner === 'FRA');
  const anyQuiet = neighbors(state, from).some((n) => state.states[n.id].owner === 'GER' && !neighbors(state, n.id).some((m) => state.states[m.id].owner === 'FRA'));
  if (anyQuiet) assert.ok(!touchesFrance, '敵に接していない州があれば、そちらを選ぶ');
  const plan = planRetreat(view, adjacency, 'GER', ids);
  assert.equal(plan.moves.length, 1);
  assert.deepEqual(plan.moves[0], { from, to, ids });
  // 実際に命令すると、その州へ下がる
  advance(state, 20, [{ type: 'move', countryId: 'GER', divisionIds: ids, toStateId: to! }]);
  for (const id of ids) assert.equal(state.divisions[id].stateId, to);
});

test('引き抜きは、戦闘中でない・行き先の戦線に近い師団から選ぶ', () => {
  const state = quietState();
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  startWar(state, newContext(), 'GER', 'POL');
  const west = landBorder(state, 'GER', 'FRA').from;
  const east = landBorder(state, 'GER', 'POL').from;
  const ids = [...spawn(state, 'GER', 'infantry', west, 3), ...spawn(state, 'GER', 'infantry', east, 2)];
  for (const id of ids) state.divisions[id].front = 'FRA';
  state.divisions[ids[3]].attacking = landBorder(state, 'GER', 'POL').to; // 東の1個は戦闘中
  const view = buildView(state, 'GER');
  const picked = pickTransfer(view, 'GER', 'FRA', 'POL', 2);
  assert.equal(picked[0], ids[4], 'ポーランドに近く、戦闘していない師団が先');
  assert.ok(!picked.includes(ids[3]), '戦闘中の師団は後回し');
  assert.equal(pickTransfer(view, 'GER', 'FRA', 'POL', 99).length, 5);
  assert.equal(pickTransfer(view, 'GER', null, 'POL', 3).length, 0, '未割り当ての師団はいない');
});

test('移動中の師団は、出発元と行き先ごとにまとめ、行き先までの道すじを持つ', () => {
  const state = quietState();
  clearDivisions(state);
  const berlin = state.countries.GER.capital;
  const far = Object.values(state.states).find((s) => s.owner === 'GER' && s.id !== berlin && !neighbors(state, berlin).some((n) => n.id === s.id) && !s.isCapital)!.id;
  const ids = spawn(state, 'GER', 'infantry', berlin, 2);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: ids, toStateId: far }]);
  const view = buildView(state, 'GER');
  const groups = movingGroups(view, buildAdjacency(state.edges), 'GER');
  assert.equal(groups.length, 1);
  const g = groups[0];
  assert.deepEqual([...g.ids].sort(), [...ids].sort());
  assert.equal(g.route[0], state.divisions[ids[0]].stateId);
  assert.equal(g.route[g.route.length - 1], far);
  assert.equal(g.goal, far);
});
