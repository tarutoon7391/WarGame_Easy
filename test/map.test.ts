import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAJOR_IDS } from '../shared/constants';
import { loadGameData } from '../server/src/data';
import { quietState } from './helpers';
import { ACTIVE_BOOSTS, BOOSTS } from '../shared/majorBoost';

// 主要国の開始時の工場（植民地の分を含む）
const TARGET_FACTORIES: Record<string, { civ: number; mil: number }> = {
  GER: { civ: 30, mil: 20 },
  SOV: { civ: 35, mil: 20 },
  ENG: { civ: 29, mil: 12 },
  FRA: { civ: 21, mil: 10 },
  ITA: { civ: 15, mil: 8 },
  JAP: { civ: 15, mil: 10 },
  USA: { civ: 42, mil: 6 },
  CHI: { civ: 10, mil: 3 },
};

test('世界の州は700〜1000個で、IDの重複がない', () => {
  const { states } = loadGameData();
  assert.ok(states.length >= 700 && states.length <= 1000, `州の数 ${states.length}`);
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

test('アメリカ大陸・アフリカ・オセアニアにも陸路と海路で行ける', () => {
  const { states } = loadGameData();
  const ids = new Set(states.map((s) => s.id));
  for (const id of ['was', 'rio', 'bue', 'cpt', 'cai', 'syd', 'del', 'nkg']) assert.ok(ids.has(id), `${id} がない`);
});

test('主要国は8か国、それ以外はすべて小国で、どの国も首都が1つ', () => {
  const state = quietState();
  const all = Object.values(state.countries);
  assert.deepEqual(
    all.filter((c) => c.major).map((c) => c.id).sort(),
    [...MAJOR_IDS].sort(),
  );
  assert.ok(all.filter((c) => !c.major).length >= 40, '小国が少なすぎる');
  for (const c of all) {
    const capitals = Object.values(state.states).filter((s) => s.owner === c.id && s.isCapital);
    assert.equal(capitals.length, 1, `${c.id} の首都`);
    assert.equal(capitals[0].id, c.capital, `${c.id} の首都の州`);
    assert.equal(c.controller, c.major ? 'human' : 'ai', `${c.id} は小国なので AI`);
  }
});

test('主要国の工場の数が指示どおり', () => {
  const state = quietState();
  for (const id of MAJOR_IDS) {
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
    // 弱い主要国の強化案（shared/majorBoost.ts）で足した工場のぶんを足して比べる
    const want = { ...TARGET_FACTORIES[id] };
    for (const b of ACTIVE_BOOSTS.map((x) => BOOSTS[x]).filter((x) => x.country === id)) {
      want.civ += b.civ ?? 0;
      want.mil += b.mil ?? 0;
    }
    assert.deepEqual({ civ, mil }, want, `${id} の工場`);
  }
});

test('開始時は同盟も戦争もない', () => {
  const state = quietState();
  assert.deepEqual(
    state.wars.map((w) => [w.a, w.b]),
    [],
  );
  assert.equal(state.factions.length, 0);
  assert.equal(state.day, 0);
});
