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

test('世界地図: 向かい合った港どうしは、自動の海上ルートで渡れる', () => {
  const has = (a: string, b: string) => map.edges.some((e) => e.sea && ((e.a === a && e.b === b) || (e.a === b && e.b === a)));
  // 台北–福州、コロンボ–マドラス、ダブリン–リヴァプール、カリアリ–チュニス、ナポリ–パレルモ、ハバナ–メリダ
  for (const [a, b] of [['tai', 'cfoo'], ['col', 'imad'], ['dub', 'eliv'], ['icag', 'tun'], ['nap', 'pal'], ['hav', 'mer']] as const) {
    assert.ok(has(a, b), `${a}–${b} を船で渡れない`);
  }
  const autoCount = map.edges.filter((e) => e.auto).length;
  assert.ok(autoCount > 150, '自動の海上ルートが少なすぎる');
  assert.ok(autoCount < 400, '自動の海上ルートが多すぎる（港が多すぎて地図がごちゃごちゃになる）');
  for (const e of map.edges.filter((x) => x.auto)) assert.ok(e.sea, `${e.a}|${e.b} は海上ルートのはず`);
});

test('世界地図: 自動の海上ルートは都市のすぐそばの港から出る（陸の上を長く横切らない）', () => {
  for (const e of map.edges.filter((x) => x.auto)) {
    const pts = geo.routes[`${e.a}|${e.b}`];
    assert.ok(pts && pts.length >= 3, `${e.a}|${e.b} の通り道がない`);
    const leg = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    assert.ok(leg(pts[0], pts[1]) <= 25, `${e.a}|${e.b} の出発の港が都市から遠い`);
    assert.ok(leg(pts[pts.length - 2], pts[pts.length - 1]) <= 25, `${e.a}|${e.b} の到着の港が都市から遠い`);
  }
});

test('世界地図: 内陸の国には海上ルートがない', () => {
  // ラオス・エチオピア・スイス・チェコ・ハンガリー・オーストリア・ボリビア・パラグアイ・アフガニスタン・モンゴル
  for (const id of ['fvte', 'add', 'gon', 'hrr', 'bern', 'prg', 'bud', 'vie', 'lpb', 'asu', 'kbl', 'mon']) {
    assert.ok(!map.edges.some((e) => e.sea && (e.a === id || e.b === id)), `${id} に海上ルートがある`);
  }
});
