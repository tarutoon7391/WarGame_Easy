import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COUNTRY_IDS } from '../shared/constants';
import { loadGameData } from '../server/src/data';
import { quietState } from './helpers';

const TARGET_FACTORIES = {
  GER: { civ: 30, mil: 20 },
  SOV: { civ: 35, mil: 20 },
  ENG: { civ: 25, mil: 10 },
  FRA: { civ: 20, mil: 10 },
  JAP: { civ: 15, mil: 10 },
} as const;

test('州は40〜60個で、IDの重複がない', () => {
  const { states } = loadGameData();
  assert.ok(states.length >= 40 && states.length <= 60, `州の数 ${states.length}`);
  assert.equal(new Set(states.map((s) => s.id)).size, states.length);
});

test('隣接線は実在する州どうしをつなぎ、全体が1つにつながっている', () => {
  const { states, edges } = loadGameData();
  const ids = new Set(states.map((s) => s.id));
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    assert.ok(ids.has(e.a) && ids.has(e.b), `${e.a}-${e.b}`);
    assert.notEqual(e.a, e.b);
    adj.set(e.a, [...(adj.get(e.a) ?? []), e.b]);
    adj.set(e.b, [...(adj.get(e.b) ?? []), e.a]);
  }
  const seen = new Set([states[0].id]);
  const stack = [states[0].id];
  while (stack.length) for (const n of adj.get(stack.pop()!) ?? []) if (!seen.has(n)) (seen.add(n), stack.push(n));
  assert.equal(seen.size, states.length, 'つながっていない州がある');
});

test('ヨーロッパと東アジアはシベリア経由の陸路でもつながる', () => {
  const { edges } = loadGameData();
  const land = new Map<string, string[]>();
  for (const e of edges.filter((x) => !x.sea)) {
    land.set(e.a, [...(land.get(e.a) ?? []), e.b]);
    land.set(e.b, [...(land.get(e.b) ?? []), e.a]);
  }
  const seen = new Set(['ber']);
  const stack = ['ber'];
  while (stack.length) for (const n of land.get(stack.pop()!) ?? []) if (!seen.has(n)) (seen.add(n), stack.push(n));
  assert.ok(seen.has('vla'), 'ベルリンからウラジオストクへ陸路で行けない');
  assert.ok(seen.has('muk'), 'ベルリンから奉天へ陸路で行けない');
});

test('各国に首都が1つずつあり、工場の数が指示どおり', () => {
  const state = quietState();
  for (const id of COUNTRY_IDS) {
    const capitals = Object.values(state.states).filter((s) => s.owner === id && s.isCapital);
    assert.equal(capitals.length, 1, `${id} の首都`);
    let civ = 0;
    let mil = 0;
    for (const s of Object.values(state.states)) {
      if (s.owner !== id) continue;
      civ += s.civFactories;
      mil += s.milFactories;
      assert.ok(s.civFactories + s.milFactories <= s.factorySlots, `${s.id} の工場が枠を超えている`);
    }
    assert.deepEqual({ civ, mil }, TARGET_FACTORIES[id], `${id} の工場`);
  }
});

test('開始時は同盟も戦争もない', () => {
  const state = quietState();
  assert.equal(state.wars.length, 0);
  assert.equal(state.factions.length, 0);
  assert.equal(state.day, 0);
});
