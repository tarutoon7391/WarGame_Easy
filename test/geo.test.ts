import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { loadGameData } from '../server/src/data';

type Geo = {
  width: number;
  height: number;
  states: Record<string, { d: string; x: number; y: number; lx: number; ly: number; area: number; bb: number[] }>;
  borders: { a: string; b: string; d: string }[];
  touching: string[];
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

test('世界地図: 海の道にはルート、陸路は接しているか「海峡などを渡る道」', () => {
  const touching = new Set(geo.touching);
  const passes = new Set(geo.passes);
  for (const e of map.edges) {
    const key = `${e.a}|${e.b}`;
    if (e.sea) assert.ok(geo.routes[key]?.length >= 2, `海上ルートがない: ${key}`);
    else assert.ok(touching.has([e.a, e.b].sort().join('|')) || passes.has(key), `陸路の表示がない: ${key}`);
  }
});

test('世界地図: 接している州どうしは、すべて陸路でつながっている', () => {
  const land = new Set(map.edges.filter((e) => !e.sea).map((e) => [e.a, e.b].sort().join('|')));
  for (const k of geo.touching) assert.ok(land.has(k), `接しているのに陸路がない: ${k}`);
});

test('世界地図: 国名を置くための重心と外枠が州の中にある', () => {
  for (const [id, g] of Object.entries(geo.states)) {
    assert.ok(g.area > 0, `${id} の面積`);
    const [x0, y0, x1, y1] = g.bb;
    assert.ok(x0 <= g.lx && g.lx <= x1 && y0 <= g.ly && g.ly <= y1, `${id} の重心が外枠の外`);
  }
});

test('世界地図: 太平洋をまたぐ航路は地図の端からはみ出して描ける', () => {
  const seam = Object.values(geo.routes).filter((p) => p.some((q) => q[0] < 0 || q[0] > geo.width));
  assert.ok(seam.length > 0, 'つなぎ目をまたぐ航路がない');
  for (const p of seam) for (const q of p) assert.ok(q[0] > -geo.width / 2 && q[0] < geo.width * 1.5);
});
