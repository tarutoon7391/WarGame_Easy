// 世界地図の生成：Natural Earth（world-atlas）＋ scripts/geo/places.ts → client/src/generated/geo.json
// 使い方: npm run geo
// - 投影はミラー図法（ふつうの世界地図に近い見た目）
// - 各国の1936年の領土を作り、国の中で「州の都市に一番近い場所」で分けて州の形にする（島ごとに分ける）
// - 州どうしの境界線、中立国、海上ルートも作る。州の表示位置(x,y)は server/data/map.json に書き戻す
import fs from 'node:fs';
import path from 'node:path';
import { Delaunay } from 'd3-delaunay';
import { geoProjection } from 'd3-geo';
import polygonClipping, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping';
import { feature } from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { CountryId } from '../shared/types';
import {
  AREAS,
  MAP_WIDTH,
  NEUTRAL_LABELS,
  NEUTRAL_NAMES,
  PLACES,
  SEA_LABELS,
  SEA_ROUTES,
  TERRITORY,
  VIEW,
} from './geo/places';

const root = path.resolve(import.meta.dirname, '..');
const SIMPLIFY_WEIGHT = Number(process.env.GEO_SIMPLIFY ?? 0.0015); // 経緯度²。大きいほど粗い

// ---------- 投影（ミラー図法） ----------
const rad = Math.PI / 180;
const millerY = (phi: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi));
const centerLon = (VIEW.west + VIEW.east) / 2;
const scale = MAP_WIDTH / ((VIEW.east - VIEW.west) * rad);
const height = Math.round(scale * (millerY(VIEW.north * rad) - millerY(VIEW.south * rad)));
const projection = geoProjection((lambda: number, phi: number) => [lambda, millerY(phi)])
  .rotate([-centerLon, 0])
  .scale(scale)
  .translate([MAP_WIDTH / 2, scale * millerY(VIEW.north * rad)])
  .precision(0);
const project = (p: [number, number]): Pair => {
  const xy = projection(p);
  if (!xy) throw new Error(`投影できない: ${p}`);
  return [xy[0], xy[1]];
};

// ---------- 地図データ ----------
const topo = JSON.parse(
  fs.readFileSync(path.join(root, 'node_modules/world-atlas/countries-50m.json'), 'utf8'),
) as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const simplified = simplify(presimplify(topo), SIMPLIFY_WEIGHT) as typeof topo;
const fc = feature(simplified, simplified.objects.countries);

type GeoPolygon = [number, number][][];
function polygonsOf(geom: GeoJSON.Geometry | null): GeoPolygon[] {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates as GeoPolygon];
  if (geom.type === 'MultiPolygon') return geom.coordinates as GeoPolygon[];
  return [];
}

// 表示範囲に関係する部分だけ（アメリカ大陸・南極などを落とす）。投影の切れ目をまたぐ部分も落とす
function keepPolygon(poly: GeoPolygon): boolean {
  const outer = poly[0];
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  for (const [lon, lat] of outer) {
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
    minLat = Math.min(minLat, lat);
  }
  if (minLat < -50) return false;
  return minLon >= -30 || maxLon <= -165;
}

// 180度線をまたぐ多角形（ロシア本土・チュクチなど）は、西経側を +360 して続きの経度にする
function unwrapAntimeridian(poly: GeoPolygon): GeoPolygon {
  const lons = poly[0].map((p) => p[0]);
  if (Math.max(...lons) - Math.min(...lons) <= 180) return poly;
  return poly.map((ring) => ring.map(([lon, lat]) => [lon < 0 ? lon + 360 : lon, lat] as [number, number]));
}

const VIEW_RECT: Polygon = [
  [
    [-40, -40],
    [MAP_WIDTH + 40, -40],
    [MAP_WIDTH + 40, height + 40],
    [-40, height + 40],
    [-40, -40],
  ],
];

function projectPolygons(geom: GeoJSON.Geometry | null): MultiPolygon {
  const out: MultiPolygon = [];
  for (const raw of polygonsOf(geom)) {
    const poly = unwrapAntimeridian(raw);
    if (!keepPolygon(poly)) continue;
    out.push(poly.map((ring) => ring.map((p) => project(p as [number, number]))));
  }
  if (out.length === 0) return [];
  return polygonClipping.intersection(out, VIEW_RECT);
}

const byName = new Map<string, MultiPolygon>();
for (const f of fc.features) {
  const name = f.properties?.name;
  if (!name) continue;
  const mp = projectPolygons(f.geometry);
  if (mp.length) byName.set(name, mp);
}
const area = (key: string): Polygon => [AREAS[key].map((p) => project(p))];
const country = (name: string): MultiPolygon => {
  const mp = byName.get(name);
  if (!mp) throw new Error(`地図データに国がない: ${name}`);
  return mp;
};

// ---------- 各国の領土 ----------
const COUNTRIES = Object.keys(TERRITORY) as CountryId[];
const territory = {} as Record<CountryId, MultiPolygon>;
for (const c of COUNTRIES) {
  const parts: MultiPolygon[] = [];
  for (const t of TERRITORY[c]) {
    let mp = country(t.name);
    if (t.area) mp = polygonClipping.intersection(mp, area(t.area));
    for (const m of t.minus ?? []) mp = polygonClipping.difference(mp, area(m));
    if (mp.length) parts.push(mp);
  }
  territory[c] = parts.length > 1 ? polygonClipping.union(parts[0], ...parts.slice(1)) : parts[0];
}
const playable = polygonClipping.union(territory[COUNTRIES[0]], ...COUNTRIES.slice(1).map((c) => territory[c]));

// ---------- 州の形（島ごとに、都市に一番近い場所で分ける） ----------
type MapJson = { states: { id: string; owner: CountryId; x: number; y: number; [k: string]: unknown }[]; edges: { a: string; b: string; sea?: boolean }[] };
const mapPath = path.join(root, 'server/data/map.json');
const mapJson = JSON.parse(fs.readFileSync(mapPath, 'utf8')) as MapJson;
const center: Record<string, Pair> = {};
for (const s of mapJson.states) {
  const p = PLACES[s.id];
  if (!p) throw new Error(`PLACES に位置がない州: ${s.id}`);
  center[s.id] = project(p);
}

function insideRing(p: Pair, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const insidePolygon = (p: Pair, poly: Polygon) => insideRing(p, poly[0]) && !poly.slice(1).some((h) => insideRing(p, h));

const stateShape: Record<string, MultiPolygon> = {};
const add = (id: string, mp: MultiPolygon) => {
  if (!mp.length) return;
  stateShape[id] = stateShape[id] ? polygonClipping.union(stateShape[id], mp) : mp;
};
for (const c of COUNTRIES) {
  const ids = mapJson.states.filter((s) => s.owner === c).map((s) => s.id);
  // 都市を島（領土のかたまり）に割り当てる。海岸ぎりぎりで外に出た都市は一番近い島へ
  const home = new Map<string, number>();
  for (const id of ids) {
    let idx = territory[c].findIndex((poly) => insidePolygon(center[id], poly));
    if (idx < 0) {
      let best = Infinity;
      territory[c].forEach((poly, i) => {
        for (const p of poly[0]) {
          const dd = Math.hypot(p[0] - center[id][0], p[1] - center[id][1]);
          if (dd < best) {
            best = dd;
            idx = i;
          }
        }
      });
      console.log(`  ${id} は海岸の外 → 最寄りの陸地へ（${best.toFixed(1)}）`);
    }
    home.set(id, idx);
  }
  for (const [pi, poly] of territory[c].entries()) {
    let inside = ids.filter((id) => home.get(id) === pi);
    if (inside.length === 0) {
      // 都市のない島（四国・コルシカ・セイロンなど）は一番近い都市の州へ
      const ring = poly[0];
      const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
      const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      inside = [ids.reduce((best, id) => (Math.hypot(center[id][0] - cx, center[id][1] - cy) < Math.hypot(center[best][0] - cx, center[best][1] - cy) ? id : best))];
    }
    if (inside.length === 1) {
      add(inside[0], [poly]);
      continue;
    }
    const xs = poly[0].map((p) => p[0]);
    const ys = poly[0].map((p) => p[1]);
    const bounds: [number, number, number, number] = [Math.min(...xs) - 10, Math.min(...ys) - 10, Math.max(...xs) + 10, Math.max(...ys) + 10];
    const voronoi = Delaunay.from(inside.map((id) => center[id])).voronoi(bounds);
    inside.forEach((id, i) => {
      const cell = voronoi.cellPolygon(i) as Pair[] | null;
      if (!cell) return;
      add(id, polygonClipping.intersection([poly], [cell]));
    });
  }
}
for (const s of mapJson.states) if (!stateShape[s.id]) throw new Error(`州の形が作れなかった: ${s.id}`);

// ---------- 中立国 ----------
const neutral: { name: string; d: string }[] = [];
for (const [name, mp] of byName) {
  const rest = polygonClipping.difference(mp, playable);
  if (!rest.length) continue;
  // 面積が小さすぎるかけら（切り出しのすき間）は捨てる
  const pieces = rest.filter((poly) => Math.abs(ringArea(poly[0])) > 4);
  if (!pieces.length) continue;
  neutral.push({ name: NEUTRAL_NAMES[name] ?? name, d: toPath(pieces) });
}

// ---------- 州どうしの境界線 ----------
const key = (p: Pair) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const segOwners = new Map<string, Set<string>>();
const segPts = new Map<string, [Pair, Pair]>();
for (const [id, mp] of Object.entries(stateShape)) {
  for (const poly of mp) {
    for (const ring of poly) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i];
        const b = ring[i + 1];
        const ka = key(a);
        const kb = key(b);
        if (ka === kb) continue;
        const sk = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        if (!segOwners.has(sk)) segOwners.set(sk, new Set());
        segOwners.get(sk)!.add(id);
        segPts.set(sk, [a, b]);
      }
    }
  }
}
const pairSegs = new Map<string, [Pair, Pair][]>();
for (const [sk, owners] of segOwners) {
  if (owners.size !== 2) continue;
  const [a, b] = [...owners].sort();
  const pk = `${a}|${b}`;
  if (!pairSegs.has(pk)) pairSegs.set(pk, []);
  pairSegs.get(pk)!.push(segPts.get(sk)!);
}
const borders = [...pairSegs.entries()].map(([pk, segs]) => {
  const [a, b] = pk.split('|');
  return { a, b, d: chain(segs) };
});
const touching = new Set(pairSegs.keys());

// ---------- 海上ルート・陸路のつながり ----------
const routes: Record<string, number[][]> = {};
const passes: string[] = []; // 隣り合っていない（中立国などをまたぐ）陸路
for (const e of mapJson.edges) {
  const k = `${e.a}|${e.b}`;
  if (e.sea) {
    const via = SEA_ROUTES[k] ?? [];
    routes[k] = [center[e.a], ...via.map((p) => project(p)), center[e.b]].map(round2);
  } else {
    const pk = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
    if (!touching.has(pk)) passes.push(k);
  }
}

// ---------- 書き出し ----------
const out = {
  width: MAP_WIDTH,
  height,
  neutral,
  neutralLabels: NEUTRAL_LABELS.map((l) => ({ text: l.text, x: r1(project(l.at)[0]), y: r1(project(l.at)[1]), size: l.size ?? 20 })),
  seaLabels: SEA_LABELS.map((l) => ({ text: l.text, x: r1(project(l.at)[0]), y: r1(project(l.at)[1]) })),
  states: Object.fromEntries(
    mapJson.states.map((s) => [s.id, { d: toPath(stateShape[s.id]), x: r1(center[s.id][0]), y: r1(center[s.id][1]) }]),
  ),
  borders,
  routes,
  passes,
};
const outPath = path.join(root, 'client/src/generated/geo.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out));

// 州の表示位置を map.json に書き戻す（ゲームの計算には使わない）
for (const s of mapJson.states) {
  s.x = Math.round(center[s.id][0]);
  s.y = Math.round(center[s.id][1]);
}
const mapTxt =
  '{\n  "states": [\n' +
  mapJson.states.map((x) => '    ' + JSON.stringify(x)).join(',\n') +
  '\n  ],\n  "edges": [\n' +
  mapJson.edges.map((e) => '    ' + JSON.stringify(e)).join(',\n') +
  '\n  ]\n}\n';
fs.writeFileSync(mapPath, mapTxt);

const kb = (fs.statSync(outPath).size / 1024).toFixed(0);
console.log(`geo.json: ${MAP_WIDTH}×${height}  州${Object.keys(out.states).length}  中立${neutral.length}  境界${borders.length}  ${kb}KB`);
console.log(`中立国をまたぐ陸路: ${passes.join(' ') || 'なし'}`);

// ---------- 小道具 ----------
function r1(v: number): number {
  return Math.round(v * 10) / 10;
}
function round2(p: Pair): number[] {
  return [r1(p[0]), r1(p[1])];
}
function ringArea(ring: Ring): number {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return s / 2;
}
function fmt(p: Pair): string {
  return `${r1(p[0])},${r1(p[1])}`;
}
function toPath(mp: MultiPolygon): string {
  let d = '';
  for (const poly of mp) {
    for (const ring of poly) {
      const pts = ring.slice(0, -1);
      if (pts.length < 3) continue;
      d += 'M' + pts.map(fmt).join(' ') + 'Z';
    }
  }
  return d;
}
/** 線分の集まりをつないで、なるべく長い折れ線にする */
function chain(segs: [Pair, Pair][]): string {
  const ends = new Map<string, number[]>();
  segs.forEach(([a, b], i) => {
    for (const p of [a, b]) {
      const k = key(p);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k)!.push(i);
    }
  });
  const used = new Set<number>();
  let d = '';
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const line: Pair[] = [segs[i][0], segs[i][1]];
    // 後ろへ伸ばす → 前へ伸ばす
    for (const dir of [1, -1]) {
      for (;;) {
        const tip = dir === 1 ? line[line.length - 1] : line[0];
        const next = (ends.get(key(tip)) ?? []).find((j) => !used.has(j));
        if (next === undefined) break;
        used.add(next);
        const [a, b] = segs[next];
        const other = key(a) === key(tip) ? b : a;
        if (dir === 1) line.push(other);
        else line.unshift(other);
      }
    }
    d += 'M' + line.map(fmt).join(' ');
  }
  return d;
}
