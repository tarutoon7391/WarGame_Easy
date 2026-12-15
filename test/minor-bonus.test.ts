// 小さい国・孤立した国の方針の上乗せと、北海・北大西洋の海上ルート
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MINOR_SCALE_BONUS, minorFocusScale } from '../server/src/data';
import { startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { findEdge } from '../server/src/game/graph';
import { advance, clearDivisions, quietState, spawn } from './helpers';

test('小さい国・孤立した国ほど上乗せが大きく、上乗せ後も上限を超えない', () => {
  assert.equal(MINOR_SCALE_BONUS.ICE, 1.8);
  assert.equal(MINOR_SCALE_BONUS.SRI, 1.8);
  assert.equal(MINOR_SCALE_BONUS.MGL, 1.6);
  assert.equal(MINOR_SCALE_BONUS.SWE, 1.2);
  assert.equal(MINOR_SCALE_BONUS.EGY, undefined, 'エジプトは上乗せなし');
  assert.ok(MINOR_SCALE_BONUS.KEN > 1, 'アフリカの国に上乗せがない');
  for (const v of Object.values(MINOR_SCALE_BONUS)) assert.ok(v >= 1.2 && v <= 1.8);
  // 同じ大きさなら上乗せの分だけ強い
  assert.ok(Math.abs(minorFocusScale(3, 1, 'ICE') - minorFocusScale(3, 1) * 1.8) < 1e-9);
  // 師団0のいちばん小さい国でも 8.4 倍まで
  assert.equal(minorFocusScale(2, 0, 'COS'), 8.4);
  // 上乗せのない国は今までどおり
  assert.equal(minorFocusScale(2, 0, 'LUX'), 6);
});

for (const [owner, from, enemy, to] of [
  ['HOL', 'ams', 'NOR', 'nsta'],
  ['BEL', 'bant', 'NOR', 'nkri'],
  ['IRE', 'rgwy', 'ICE', 'rey'],
] as const) {
  test(`${owner} は ${enemy} へ船で渡って州を取れる（${from}→${to}）`, () => {
    const state = quietState(2);
    clearDivisions(state);
    assert.ok(findEdge(state, from, to)?.sea, `${from}—${to} の海上ルートがない`);
    startWar(state, newContext(), owner, enemy);
    const ids = spawn(state, owner, 'infantry', from, 2);
    advance(state, 1, [{ type: 'move', countryId: owner, divisionIds: ids, toStateId: to }]);
    advance(state, 40);
    assert.equal(state.states[to].owner, owner, `${to} を取れていない`);
  });
}
