import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { loadGameData } from '../server/src/data';

type Geo = {
  width: number;
  height: number;
  states: Record<string, { d: string; x: number; y: number }>;
  borders: { a: string; b: string; d: string }[];
  routes: Record<string, number[][]>;
  passes: string[];
};
const geo = JSON.parse(fs.readFileSync('client/src/generated/geo.json', 'utf8')) as Geo;
const map = loadGameData();

test('世界地図: すべての州に形と位置がある（npm run geo の作り直し忘れ防止）', () => {
  for (const s of map.states) {
    const g = geo.states[s.id];
    assert.ok(g, `${s.id} の形がない`);
    assert.ok(g.d.length > 20, `${s.id} の形が小さすぎる`);
    assert.ok(g.x >= 0 && g.x <= geo.width && g.y >= 0 && g.y <= geo.height, `${s.id} が地図の外`);
  }
  assert.equal(Object.keys(geo.states).length, map.states.length);
});

test('世界地図: 海の道にはルート、陸路は接しているか「中立国をまたぐ道」', () => {
  const touching = new Set(geo.borders.map((b) => [b.a, b.b].sort().join('|')));
  const passes = new Set(geo.passes);
  for (const e of map.edges) {
    const key = `${e.a}|${e.b}`;
    if (e.sea) assert.ok(geo.routes[key]?.length >= 2, `海上ルートがない: ${key}`);
    else assert.ok(touching.has([e.a, e.b].sort().join('|')) || passes.has(key), `陸路の表示がない: ${key}`);
  }
});
