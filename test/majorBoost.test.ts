// 弱い主要国の強化案（shared/majorBoost.ts）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_BOOSTS, applyBoosts } from '../shared/majorBoost';
import { createInitialState } from '../server/src/game/state';

const sum = (s: ReturnType<typeof createInitialState>, c: string, k: 'civFactories' | 'milFactories' | 'factorySlots' | 'manpower') =>
  Object.values(s.states).filter((x) => x.owner === c).reduce((a, x) => a + x[k], 0);

test('本番ではまだどの案も効いていない', () => {
  assert.deepEqual(ACTIVE_BOOSTS, []);
});

test('案を当てると本土の工場・枠・人的資源・補正が増える', () => {
  const s = createInitialState({ roomId: 't', humanCountries: [], seed: 1 });
  const before = { civ: sum(s, 'ITA', 'civFactories'), mil: sum(s, 'ITA', 'milFactories'), slots: sum(s, 'ITA', 'factorySlots'), mp: sum(s, 'ITA', 'manpower') };
  const def = s.countries.ITA.modifiers.defense;
  applyBoosts(s.states, (c) => s.countries[c]?.modifiers, ['I1', 'I3']);
  assert.equal(sum(s, 'ITA', 'civFactories'), before.civ + 3);
  assert.equal(sum(s, 'ITA', 'milFactories'), before.mil + 3);
  assert.ok(sum(s, 'ITA', 'factorySlots') >= before.slots + 12);
  assert.ok(Math.abs(sum(s, 'ITA', 'manpower') - before.mp * 1.3) < 2);
  assert.ok(Math.abs(s.countries.ITA.modifiers.defense - (def + 0.15)) < 1e-9);
  // ほかの国は変わらない
  const g = createInitialState({ roomId: 't', humanCountries: [], seed: 1 });
  assert.equal(sum(s, 'GER', 'civFactories'), sum(g, 'GER', 'civFactories'));
});
