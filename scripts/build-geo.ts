// 世界地図の生成：Natural Earth（world-atlas）＋ scripts/geo/places.ts → client/src/generated/geo.json
// 使い方: npm run geo
// - 投影はミラー図法（ふつうの世界地図に近い見た目）。全世界で、つなぎ目はベーリング海峡
// - 各国の1936年の領土を作り、国の中で「州の都市に一番近い場所」で分けて州の形にする（島ごとに分ける）
// - 州どうしが接していれば陸路、places.ts の SEA_LINKS は海上ルート（通り道は海の上を自動で探す）
// - 州の表示位置(x,y)と隣接（edges）は server/data/map.json に書き戻す
import fs from 'node:fs';
import path from 'node:path';
import { Delaunay } from 'd3-delaunay';
import polygonClipping, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping';
import { feature } from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { AREAS, CANALS, LAND_LINKS, MAP_WIDTH, NEUTRAL_NAMES, PLACES, SEA_LABELS, SEA_LINKS, TERRITORY, VIEW } from './geo/places';

const root = path.resolve(import.meta.dirname, '..');
const SIMPLIFY_WEIGHT = Number(process.env.GEO_SIMPLIFY ?? 0.002); // 経緯度²。大きいほど粗い
/** 接している長さがこれ未満（点で触れているだけなど）なら陸路にしない */
const MIN_SHARED_BORDER = 3;
/** 海上ルートの長さ：通り道がこの長さ（SVG単位）ごとに移動日数の倍率+1 */
const SEA_LENGTH_UNIT = 420;
/** 自動の海上ルート：海の上で港から港までこの長さ（SVG単位）以内なら港どうしをつなぐ */
const AUTO_SEA_MAX = Number(process.env.GEO_AUTO_SEA_MAX ?? 200);
/** 自動の海上ルート：都市から一番近い外洋の海のマスまでがこの距離（SVG単位）以内の州だけを港とみなす（内陸の都市は港にしない） */
const AUTO_PORT_REACH = Number(process.env.GEO_AUTO_PORT_REACH ?? 20);
/** 自動の海上ルート：海の上の道のりが、州の中心どうしの直線のこの倍を超える大回りならつながない */
const AUTO_SEA_DETOUR = Number(process.env.GEO_AUTO_SEA_DETOUR ?? 1.6);
/** 自動の海上ルート：陸を歩いた道のりが直線のこの倍以内なら、わざわざ海の道は作らない */
const AUTO_LAND_DETOUR = Number(process.env.GEO_AUTO_LAND_DETOUR ?? 1.8);
/** 自動の海上ルート：港から港までこの長さ以内なら、本数に関係なく必ずつなぐ */
const AUTO_SEA_NEAR = Number(process.env.GEO_AUTO_SEA_NEAR ?? 75);
/** 自動の海上ルート：1つの州から近い順にこの本数まで選ぶ */
const AUTO_SEA_PER_STATE = Number(process.env.GEO_AUTO_SEA_PER_STATE ?? 2);
/** 自動の海上ルート：相手の州から見ても近い順にこの本数に入っていなければつながない（島に集まりすぎないように） */
const AUTO_SEA_ACCEPT = Number(process.env.GEO_AUTO_SEA_ACCEPT ?? 4);
/** 自動の海上ルート：線がほかの州の陸の上をこの長さ（SVG単位）より長く通るならつながない */
const AUTO_LAND_CROSS = Number(process.env.GEO_AUTO_LAND_CROSS ?? 2);

// ---------- 投影（ミラー図法） ----------
const rad = Math.PI / 180;
const millerY = (phi: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi));
const scale = MAP_WIDTH / ((VIEW.east - VIEW.west) * rad);
const height = Math.round(scale * (millerY(VIEW.north * rad) - millerY(VIEW.south * rad)));
const topY = scale * millerY(VIEW.north * rad);
/** 経度は west〜west+360 の続きの値で渡す（それ以外も、そのまま横にずれた位置になる） */
const project = ([lon, lat]: [number, number]): Pair => [(lon - VIEW.west) * rad * scale, topY - scale * millerY(lat * rad)];
/** 経度を west〜west+360 にそろえる */
const wrapLon = (lon: number) => (lon < VIEW.west ? lon + 360 : lon >= VIEW.east ? lon - 360 : lon);
const projectPlace = (p: [number, number]): Pair => project([wrapLon(p[0]), p[1]]);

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

/** 経度をつなぎ目の内側にそろえる。つなぎ目をまたぐ多角形は null */
function normalize(poly: GeoPolygon): GeoPolygon | null {
  const out = poly.map((ring) => ring.map(([lon, lat]) => [wrapLon(lon), lat] as [number, number]));
  const lons = out[0].map((p) => p[0]);
  if (Math.max(...lons) - Math.min(...lons) > 180) return null;
  return out;
}

// 南極と、つなぎ目の向こう側に出てしまうアリューシャン列島などの小島は落とす
function keepPolygon(poly: GeoPolygon): boolean {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of poly[0]) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  if (maxLat < -58) return false;
  if (minLon > 172 && minLat > 45) return false;
  return true;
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
    const poly = normalize(raw);
    if (!poly || !keepPolygon(poly)) continue;
    out.push(poly.map((ring) => ring.map((p) => project(p))));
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
const unionAll = (list: MultiPolygon[]): MultiPolygon =>
  list.length === 0 ? [] : list.length === 1 ? list[0] : polygonClipping.union(list[0], ...list.slice(1));

// ---------- 各国の領土 ----------
const COUNTRIES = Object.keys(TERRITORY);
const territory: Record<string, MultiPolygon> = {};
const usedParts = new Map<string, MultiPolygon[]>(); // Natural Earth の国名 → 使った部分
for (const c of COUNTRIES) {
  const parts: MultiPolygon[] = [];
  for (const t of TERRITORY[c]) {
    let mp = byName.get(t.name);
    if (!mp) {
      console.log(`  （地図データにない・小さすぎる: ${t.name}）`);
      continue;
    }
    if (t.area) mp = polygonClipping.intersection(mp, area(t.area));
    for (const m of t.minus ?? []) mp = polygonClipping.difference(mp, area(m));
    if (!mp.length) continue;
    parts.push(mp);
    if (!usedParts.has(t.name)) usedParts.set(t.name, []);
    usedParts.get(t.name)!.push(mp);
  }
  territory[c] = unionAll(parts);
}

// ---------- 州の形（島ごとに、都市に一番近い場所で分ける） ----------
type MapState = { id: string; owner: string; x: number; y: number; [k: string]: unknown };
type MapEdge = { a: string; b: string; sea: boolean; length?: number; name?: string; auto?: boolean };
const mapPath = path.join(root, 'server/data/map.json');
const mapJson = JSON.parse(fs.readFileSync(mapPath, 'utf8')) as { states: MapState[]; edges: MapEdge[] };
const center: Record<string, Pair> = {};
for (const s of mapJson.states) {
  const p = PLACES[s.id];
  if (!p) throw new Error(`PLACES に位置がない州: ${s.id}`);
  center[s.id] = projectPlace(p);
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
const dist = (a: Pair, b: Pair) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 都市のある島の部分（陸路の判定に使う） */
const mainShape: Record<string, MultiPolygon> = {};
/** 都市のない島（飛び地。形には含めるが陸路にはしない） */
const extraShape: Record<string, MultiPolygon> = {};
const addTo = (target: Record<string, MultiPolygon>, id: string, mp: MultiPolygon) => {
  if (!mp.length) return;
  target[id] = target[id] ? polygonClipping.union(target[id], mp) : mp;
};
for (const c of COUNTRIES) {
  const ids = mapJson.states.filter((s) => s.owner === c).map((s) => s.id);
  if (ids.length === 0) throw new Error(`${c} に州がない`);
  const polys = territory[c];
  // 都市を島（領土のかたまり）に割り当てる。海岸ぎりぎりで外に出た都市は一番近い島へ
  const home = new Map<string, number>();
  for (const id of ids) {
    let idx = polys.findIndex((poly) => insidePolygon(center[id], poly));
    if (idx < 0 && polys.length) {
      let best = Infinity;
      polys.forEach((poly, i) => {
        for (const p of poly[0]) {
          const dd = dist(p, center[id]);
          if (dd < best) {
            best = dd;
            idx = i;
          }
        }
      });
      if (best > 25) console.log(`  ${id} は海岸から遠い → 最寄りの陸地へ（${best.toFixed(1)}）`);
    }
    home.set(id, idx);
  }
  for (const [pi, poly] of polys.entries()) {
    const inside = ids.filter((id) => home.get(id) === pi);
    if (inside.length === 0) {
      // 都市のない島（四国・コルシカ・セイロンなど）は一番近い都市の州の飛び地
      const ring = poly[0];
      const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
      const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      const near = ids.reduce((best, id) => (dist(center[id], [cx, cy]) < dist(center[best], [cx, cy]) ? id : best));
      addTo(extraShape, near, [poly]);
      continue;
    }
    if (inside.length === 1) {
      addTo(mainShape, inside[0], [poly]);
      continue;
    }
    const xs = poly[0].map((p) => p[0]);
    const ys = poly[0].map((p) => p[1]);
    const bounds: [number, number, number, number] = [Math.min(...xs) - 10, Math.min(...ys) - 10, Math.max(...xs) + 10, Math.max(...ys) + 10];
    const voronoi = Delaunay.from(inside.map((id) => center[id])).voronoi(bounds);
    inside.forEach((id, i) => {
      const cell = voronoi.cellPolygon(i) as Pair[] | null;
      if (!cell) return;
      addTo(mainShape, id, polygonClipping.intersection([poly], [cell]));
    });
  }
}
// 地図データでは消えてしまう小さな島（グアム・サイパンなど）は、都市のまわりに小さな島を描く
for (const s of mapJson.states) {
  if (mainShape[s.id]) continue;
  const [x, y] = center[s.id];
  const ring: Ring = [];
  for (let i = 0; i <= 8; i++) ring.push([x + 7 * Math.cos((i / 8) * Math.PI * 2), y + 5 * Math.sin((i / 8) * Math.PI * 2)]);
  console.log(`  ${s.id} の島が地図データにない → 小さな島を描く`);
  mainShape[s.id] = [[ring]];
}
const stateShape: Record<string, MultiPolygon> = {};
for (const s of mapJson.states) {
  stateShape[s.id] = extraShape[s.id] ? polygonClipping.union(mainShape[s.id], extraShape[s.id]) : mainShape[s.id];
}

// ---------- どの国にも属さない土地 ----------
const neutral: { name: string; d: string }[] = [];
for (const [name, mp] of byName) {
  const used = usedParts.get(name);
  const rest = used ? polygonClipping.difference(mp, ...used) : mp;
  // 面積が小さすぎるかけら（切り出しのすき間）は捨てる
  const pieces = rest.filter((poly) => Math.abs(ringArea(poly[0])) > 6);
  if (!pieces.length) continue;
  neutral.push({ name: NEUTRAL_NAMES[name] ?? name, d: toPath(pieces) });
}

// ---------- 州どうしの境界線と、接しているか ----------
type Seg = { id: string; main: boolean; a: Pair; b: Pair };
const segs: Seg[] = [];
for (const s of mapJson.states) {
  for (const [shape, main] of [[mainShape[s.id], true], [extraShape[s.id] ?? [], false]] as const) {
    for (const poly of shape) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          if (dist(ring[i], ring[i + 1]) > 1e-6) segs.push({ id: s.id, main, a: ring[i], b: ring[i + 1] });
        }
      }
    }
  }
}
const GRID = 6;
const buckets = new Map<string, number[]>();
segs.forEach((sg, i) => {
  const x0 = Math.floor(Math.min(sg.a[0], sg.b[0]) / GRID);
  const x1 = Math.floor(Math.max(sg.a[0], sg.b[0]) / GRID);
  const y0 = Math.floor(Math.min(sg.a[1], sg.b[1]) / GRID);
  const y1 = Math.floor(Math.max(sg.a[1], sg.b[1]) / GRID);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const k = `${gx},${gy}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k)!.push(i);
    }
  }
});
function segDist(p: Pair, a: Pair, b: Pair): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
/** p の近くにある、ほかの州の線分（州ID → main か） */
function statesNear(p: Pair, except: string): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const k = `${Math.floor(p[0] / GRID)},${Math.floor(p[1] / GRID)}`;
  for (const i of buckets.get(k) ?? []) {
    const sg = segs[i];
    if (sg.id === except) continue;
    if (segDist(p, sg.a, sg.b) < 0.35) out.set(sg.id, (out.get(sg.id) ?? false) || sg.main);
  }
  return out;
}
const pairSegs = new Map<string, [Pair, Pair][]>();
const sharedMain = new Map<string, number>(); // 都市のある島どうしが接している長さ
for (const sg of segs) {
  const mid: Pair = [(sg.a[0] + sg.b[0]) / 2, (sg.a[1] + sg.b[1]) / 2];
  const na = statesNear(sg.a, sg.id);
  if (na.size === 0) continue;
  const nb = statesNear(sg.b, sg.id);
  const nm = statesNear(mid, sg.id);
  for (const [other, otherMain] of na) {
    if (!nb.has(other) || !nm.has(other)) continue;
    // 同じ境界は両方の州から見つかるので、ID の小さい州の側だけ使う
    if (sg.id > other) continue;
    const pk = `${sg.id}|${other}`;
    if (!pairSegs.has(pk)) pairSegs.set(pk, []);
    pairSegs.get(pk)!.push([sg.a, sg.b]);
    if (sg.main && otherMain && nb.get(other) && nm.get(other)) sharedMain.set(pk, (sharedMain.get(pk) ?? 0) + dist(sg.a, sg.b));
  }
}
const borders = [...pairSegs.entries()].map(([pk, list]) => {
  const [a, b] = pk.split('|');
  return { a, b, d: chain(list) };
});
const touching = [...sharedMain.entries()].filter(([, len]) => len >= MIN_SHARED_BORDER).map(([pk]) => pk).sort();
const touchingSet = new Set(touching);

// ---------- 海の道（海の上をマス目で最短経路探索） ----------
const CELL = 6;
const cols = Math.ceil(MAP_WIDTH / CELL);
const rows = Math.ceil(height / CELL);
const land = new Uint8Array(cols * rows);
const cellOf = (p: Pair): [number, number] => [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)];
const wrapC = (cx: number) => ((cx % cols) + cols) % cols;
const idx = (cx: number, cy: number) => cy * cols + wrapC(cx);
for (const mp of byName.values()) {
  for (const poly of mp) {
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of poly[0]) {
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    const r0 = Math.max(0, Math.floor(y0 / CELL));
    const r1 = Math.min(rows - 1, Math.ceil(y1 / CELL));
    for (let r = r0; r <= r1; r++) {
      const y = (r + 0.5) * CELL;
      const xs: number[] = [];
      for (const ring of poly) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if (yi > y !== yj > y) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] / CELL - 0.5));
        const c1 = Math.min(cols - 1, Math.floor(xs[k + 1] / CELL - 0.5));
        for (let c = c0; c <= c1; c++) land[r * cols + c] = 1;
      }
    }
  }
}
// 運河・狭い海峡は海にする
for (const line of CANALS) {
  for (let i = 0; i + 1 < line.length; i++) {
    const a = project(line[i]);
    const b = project(line[i + 1]);
    const steps = Math.ceil(dist(a, b) / (CELL / 3)) + 1;
    for (let k = 0; k <= steps; k++) {
      const [cx, cy] = cellOf([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (cy + dy >= 0 && cy + dy < rows) land[idx(cx + dx, cy + dy)] = 0;
    }
  }
}
// 外洋につながっている海だけを通れる海にする（カスピ海・五大湖は除く）
const sea = new Uint8Array(cols * rows);
{
  const [sx, sy] = cellOf(project([-30, 0]));
  const stack = [idx(sx, sy)];
  sea[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const cx = i % cols;
    const cy = (i - cx) / cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ny = cy + dy;
      if (ny < 0 || ny >= rows) continue;
      const j = idx(cx + dx, ny);
      if (!sea[j] && !land[j]) {
        sea[j] = 1;
        stack.push(j);
      }
    }
  }
}
// 岸からの距離（岸すれすれを通らないように、岸の近くは少し遠回り扱い）
const shore = new Uint8Array(cols * rows).fill(9);
{
  let frontier: number[] = [];
  for (let i = 0; i < sea.length; i++) if (!sea[i]) (shore[i] = 0), frontier.push(i);
  for (let d = 1; d <= 3; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const cx = i % cols;
      const cy = (i - cx) / cols;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = cy + dy;
        if (ny < 0 || ny >= rows) continue;
        const j = idx(cx + dx, ny);
        if (shore[j] > d) {
          shore[j] = d;
          next.push(j);
        }
      }
    }
    frontier = next;
  }
}
const SHORE_COST = [0, 1.2, 0.5, 0.2, 0, 0, 0, 0, 0, 0];

/** 都市から一番近い、外洋につながる海のマス */
function portCell(id: string): [number, number] {
  const [sx, sy] = cellOf(center[id]);
  const seen = new Set([idx(sx, sy)]);
  let frontier: [number, number][] = [[sx, sy]];
  for (let step = 0; step < 80 && frontier.length; step++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const [cx, cy] of frontier) {
      if (sea[idx(cx, cy)]) {
        const dd = Math.hypot(cx - sx, cy - sy);
        if (dd < bestD) (bestD = dd), (best = [cx, cy]);
      }
    }
    if (best) return best;
    const next: [number, number][] = [];
    for (const [cx, cy] of frontier) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= rows) continue;
          const j = idx(cx + dx, ny);
          if (seen.has(j)) continue;
          seen.add(j);
          next.push([cx + dx, ny]);
        }
      }
    }
    frontier = next;
  }
  throw new Error(`${id} の近くに海がない`);
}

class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    this.items.push(item);
    this.keys.push(key);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.items[0];
    const lastI = this.items.pop()!;
    const lastK = this.keys.pop()!;
    if (this.items.length) {
      this.items[0] = lastI;
      this.keys[0] = lastK;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.items.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}

/** 海のマス目での最短経路。戻り値は横につながった（つなぎ目をまたいでも途切れない）マス座標の列 */
function seaPath(from: [number, number], to: [number, number]): [number, number][] {
  const n = cols * rows;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const start = idx(from[0], from[1]);
  const goal = idx(to[0], to[1]);
  const h = (i: number) => {
    const cx = i % cols;
    const cy = (i - cx) / cols;
    const dx = Math.abs(cx - wrapC(to[0]));
    return Math.hypot(Math.min(dx, cols - dx), cy - to[1]);
  };
  const heap = new Heap();
  g[start] = 0;
  heap.push(start, h(start));
  while (heap.size) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === goal) break;
    const cx = i % cols;
    const cy = (i - cx) / cols;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const ny = cy + dy;
        if (ny < 0 || ny >= rows) continue;
        const j = idx(cx + dx, ny);
        if (!sea[j] || closed[j]) continue;
        // 斜めに陸の角をすり抜けない
        if (dx && dy && (!sea[idx(cx + dx, cy)] || !sea[idx(cx, ny)])) continue;
        const cost = (dx && dy ? Math.SQRT2 : 1) * (1 + SHORE_COST[shore[j]]);
        if (g[i] + cost < g[j]) {
          g[j] = g[i] + cost;
          parent[j] = i;
          heap.push(j, g[j] + h(j));
        }
      }
    }
  }
  if (!closed[goal]) throw new Error('海の道が見つからない');
  const cells: number[] = [];
  for (let i = goal; i !== -1; i = parent[i]) cells.unshift(i);
  // 横方向をつなげる（つなぎ目をまたいだら cols ずつずらす）
  const out: [number, number][] = [];
  let offset = 0;
  let prev = -1;
  for (const i of cells) {
    const cx = i % cols;
    const cy = (i - cx) / cols;
    if (prev >= 0) {
      if (cx - prev > cols / 2) offset -= cols;
      else if (prev - cx > cols / 2) offset += cols;
    }
    prev = cx;
    out.push([cx + offset, cy]);
  }
  return out;
}

/** 線分がずっと海の上か */
function clearLine(a: [number, number], b: [number, number]): boolean {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1;
  for (let k = 0; k <= steps; k++) {
    const x = Math.floor(a[0] + 0.5 + ((b[0] - a[0]) * k) / steps);
    const y = Math.floor(a[1] + 0.5 + ((b[1] - a[1]) * k) / steps);
    if (y < 0 || y >= rows || !sea[idx(x, y)] || shore[idx(x, y)] < 1) return false;
  }
  return true;
}

/** 見通せる点まで飛ばして、折れ線を短くする */
function straighten(cells: [number, number][]): [number, number][] {
  if (cells.length <= 2) return cells;
  const out = [cells[0]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = i + 1;
    while (j + 1 < cells.length && clearLine(cells[i], cells[j + 1])) j++;
    out.push(cells[j]);
    i = j;
  }
  return out;
}

const routes: Record<string, number[][]> = {};
const seaEdges: MapEdge[] = [];
const ports = new Map<string, [number, number]>();
const lengthLog: string[] = [];
for (const [a, b, name] of SEA_LINKS) {
  for (const id of [a, b]) {
    if (!center[id]) throw new Error(`SEA_LINKS に知らない州: ${id}`);
    if (!ports.has(id)) ports.set(id, portCell(id));
  }
  const cells = straighten(seaPath(ports.get(a)!, ports.get(b)!));
  const pts: Pair[] = [center[a], ...cells.map(([cx, cy]) => [(cx + 0.5) * CELL, (cy + 0.5) * CELL] as Pair)];
  // 終点の都市を、つなぎ目をまたいだ側の位置にそろえる
  const last = pts[pts.length - 1];
  const end: Pair = [center[b][0], center[b][1]];
  while (end[0] - last[0] > MAP_WIDTH / 2) end[0] -= MAP_WIDTH;
  while (last[0] - end[0] > MAP_WIDTH / 2) end[0] += MAP_WIDTH;
  pts.push(end);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  const length = Math.max(1, Math.min(8, Math.round(len / SEA_LENGTH_UNIT)));
  routes[`${a}|${b}`] = pts.map(round2);
  seaEdges.push({ a, b, sea: true, ...(length > 1 ? { length } : {}), name });
  lengthLog.push(`${a}-${b}:${length}`);
}

// ---------- 陸路（接している州どうし＋ LAND_LINKS） ----------
const landEdges: MapEdge[] = touching.map((pk) => {
  const [a, b] = pk.split('|');
  return { a, b, sea: false };
});
const passes: string[] = []; // 接していない陸路（海峡など）
for (const [a, b, name] of LAND_LINKS) {
  if (!center[a] || !center[b]) throw new Error(`LAND_LINKS に知らない州: ${a}|${b}`);
  const pk = a < b ? `${a}|${b}` : `${b}|${a}`;
  const existing = landEdges.find((e) => `${e.a}|${e.b}` === pk);
  if (existing) {
    existing.name = name;
    continue;
  }
  landEdges.push({ a, b, sea: false, name });
  passes.push(`${a}|${b}`);
}
for (const e of seaEdges) {
  const pk = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
  if (touchingSet.has(pk)) console.log(`  注意: ${pk} は陸でも接している（海上ルートと両方ある）`);
}

// ---------- 自動の海上ルート（港どうし。よほど不自然でなければ渡れる） ----------
// 港のある州（都市が海のすぐそば）どうしを、港から港までの海の上の近さで自動でつなぐ。手で書いた SEA_LINKS に加えて足す。
// 船は手書きの航路と同じく「都市 → 一番近い海（港）→ 海 → 相手の港 → 相手の都市」と進むので、陸の上を長く横切らない。
// 歩いてもほぼ同じ道のり（同じ海岸沿いの隣どうしなど）はつながない。
const autoLog: string[] = [];
const autoPorts: string[] = [];
{
  const linked = new Set([...landEdges, ...seaEdges].map((e) => (e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`)));
  // 州ごとの外枠（ほかの州の陸を通っていないかを調べるときの下ごしらえ）
  const box = new Map<string, [number, number, number, number]>();
  for (const s of mapJson.states) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const poly of stateShape[s.id]) {
      for (const [x, y] of poly[0]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    box.set(s.id, [x0, y0, x1, y1]);
  }
  const onOtherLand = (p: Pair, self: string, self2 = self) => {
    for (const q of [p, [p[0] - MAP_WIDTH, p[1]] as Pair, [p[0] + MAP_WIDTH, p[1]] as Pair]) {
      for (const [id, [x0, y0, x1, y1]] of box) {
        if (id === self || id === self2 || q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) continue;
        if (stateShape[id].some((poly) => insidePolygon(q, poly))) return true;
      }
    }
    return false;
  };
  // 港：都市から一番近い外洋の海のマスが AUTO_PORT_REACH 以内で、そこまでの道がほかの州の陸を通らない州
  const portOf = new Map<string, number>();
  const portStates = new Map<number, string[]>();
  for (const s of mapJson.states) {
    let cell: [number, number];
    try {
      cell = portCell(s.id);
    } catch {
      continue;
    }
    const pc: Pair = [(cell[0] + 0.5) * CELL, (cell[1] + 0.5) * CELL];
    const reach = dist(center[s.id], pc);
    if (reach > AUTO_PORT_REACH) continue;
    const steps = Math.ceil(reach / 2);
    let ok = true;
    for (let k = 1; k < steps && ok; k++) {
      const q: Pair = [center[s.id][0] + ((pc[0] - center[s.id][0]) * k) / steps, center[s.id][1] + ((pc[1] - center[s.id][1]) * k) / steps];
      if (onOtherLand(q, s.id)) ok = false;
    }
    if (!ok) continue;
    const j = idx(cell[0], cell[1]);
    portOf.set(s.id, j);
    const list = portStates.get(j);
    if (list) list.push(s.id);
    else portStates.set(j, [s.id]);
    autoPorts.push(s.id);
  }
  // 陸路での道のり（州の中心どうしの距離の合計）
  const wrapDist = (a: Pair, b: Pair) => {
    const dx = Math.abs(a[0] - b[0]);
    return Math.hypot(Math.min(dx, MAP_WIDTH - dx), a[1] - b[1]);
  };
  const landAdj = new Map<string, string[]>();
  for (const e of landEdges) {
    if (!landAdj.has(e.a)) landAdj.set(e.a, []);
    if (!landAdj.has(e.b)) landAdj.set(e.b, []);
    landAdj.get(e.a)!.push(e.b);
    landAdj.get(e.b)!.push(e.a);
  }
  const landLimit = AUTO_SEA_MAX * AUTO_SEA_DETOUR * 2;
  function landDistances(from: string): Map<string, number> {
    const d = new Map<string, number>([[from, 0]]);
    const done = new Set<string>();
    const order: [string, number][] = [[from, 0]];
    while (order.length) {
      let bi = 0;
      for (let i = 1; i < order.length; i++) if (order[i][1] < order[bi][1]) bi = i;
      const [cur, cd] = order.splice(bi, 1)[0];
      if (done.has(cur)) continue;
      done.add(cur);
      if (cd > landLimit) break;
      for (const n of landAdj.get(cur) ?? []) {
        const nd = cd + wrapDist(center[cur], center[n]);
        if (nd < (d.get(n) ?? Infinity)) {
          d.set(n, nd);
          order.push([n, nd]);
        }
      }
    }
    return d;
  }
  /** 都市 → 港 → 海 → 相手の港 → 相手の都市 の折れ線（つなぎ目をまたぐときは横につなげる） */
  function routePoints(a: string, b: string, path: [number, number][]): Pair[] {
    const cells = path.map(([x, y]) => [x, y] as [number, number]);
    let offset = 0;
    for (let k = 1; k < cells.length; k++) {
      const prev = cells[k - 1][0] - offset;
      const cx = cells[k][0];
      if (cx - prev > cols / 2) offset -= cols;
      else if (prev - cx > cols / 2) offset += cols;
      cells[k] = [cx + offset, cells[k][1]];
    }
    const start: Pair = [center[a][0], center[a][1]];
    const first = cells[0];
    while ((first[0] + 0.5) * CELL - start[0] > MAP_WIDTH / 2) start[0] += MAP_WIDTH;
    while (start[0] - (first[0] + 0.5) * CELL > MAP_WIDTH / 2) start[0] -= MAP_WIDTH;
    const pts: Pair[] = [start, ...straighten(cells).map(([cx, cy]) => [(cx + 0.5) * CELL, (cy + 0.5) * CELL] as Pair)];
    const last = pts[pts.length - 1];
    const end: Pair = [center[b][0], center[b][1]];
    while (end[0] - last[0] > MAP_WIDTH / 2) end[0] -= MAP_WIDTH;
    while (last[0] - end[0] > MAP_WIDTH / 2) end[0] += MAP_WIDTH;
    pts.push(end);
    return pts;
  }
  /** 折れ線のうち、a と b 以外の州の陸の上を通る長さ */
  function overOtherLand(pts: Pair[], a: string, b: string): number {
    let total = 0;
    for (let k = 1; k < pts.length; k++) {
      const len = dist(pts[k - 1], pts[k]);
      const steps = Math.ceil(len / 2);
      for (let t = 0; t < steps; t++) {
        const q: Pair = [pts[k - 1][0] + ((pts[k][0] - pts[k - 1][0]) * (t + 0.5)) / steps, pts[k - 1][1] + ((pts[k][1] - pts[k - 1][1]) * (t + 0.5)) / steps];
        if (onOtherLand(q, a, b)) total += len / steps;
      }
    }
    return total;
  }
  const maxCells = AUTO_SEA_MAX / CELL;
  const n = cols * rows;
  const g = new Float64Array(n);
  const parent = new Int32Array(n);
  const closed = new Uint8Array(n);
  const ids = [...portOf.keys()].sort();
  const candidates: { a: string; b: string; seaLen: number; pts: Pair[] }[] = [];
  for (const a of ids) {
    g.fill(Infinity);
    parent.fill(-1);
    closed.fill(0);
    const heap = new Heap();
    const src = portOf.get(a)!;
    g[src] = 0;
    heap.push(src, 0);
    const reach = new Map<string, number>(); // 相手の州 → その港の海のマス
    while (heap.size) {
      const i = heap.pop();
      if (closed[i]) continue;
      closed[i] = 1;
      if (g[i] > maxCells) break;
      for (const b of portStates.get(i) ?? []) if (b !== a && !reach.has(b)) reach.set(b, i);
      const cx = i % cols;
      const cy = (i - cx) / cols;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const ny = cy + dy;
          if (ny < 0 || ny >= rows) continue;
          const j = idx(cx + dx, ny);
          if (!sea[j] || closed[j]) continue;
          if (dx && dy && (!sea[idx(cx + dx, cy)] || !sea[idx(cx, ny)])) continue;
          const cost = dx && dy ? Math.SQRT2 : 1;
          if (g[i] + cost < g[j]) {
            g[j] = g[i] + cost;
            parent[j] = i;
            heap.push(j, g[j]);
          }
        }
      }
    }
    let land: Map<string, number> | null = null;
    for (const [b, goal] of reach) {
      if (b < a) continue; // a < b の向きだけ（海の上の近さはどちらから数えても同じ）
      const pk = `${a}|${b}`;
      if (linked.has(pk)) continue;
      const seaLen = g[goal] * CELL;
      const straight = wrapDist(center[a], center[b]);
      // 岬をぐるっと回るような大回りの航路はつながない
      if (seaLen > straight * AUTO_SEA_DETOUR + 2 * CELL) continue;
      // 歩いても大して遠くないならつながない（同じ海岸の隣どうしなど）
      land ??= landDistances(a);
      if ((land.get(b) ?? Infinity) <= straight * AUTO_LAND_DETOUR) continue;
      // 通り道：a の港 → 海 → b の港
      const cells: [number, number][] = [];
      for (let i = goal; i !== -1; i = parent[i]) {
        const cx = i % cols;
        cells.unshift([cx, (i - cx) / cols]);
      }
      const pts = routePoints(a, b, cells);
      // ほかの州の陸の上を通る線（細い海峡を抜けるなど）は、地図で見ると陸を船が通っているようなのでつながない
      if (overOtherLand(pts, a, b) > AUTO_LAND_CROSS) continue;
      candidates.push({ a, b, seaLen, pts });
    }
  }
  // 州ごとに近い順に並べ、自分の近い AUTO_SEA_PER_STATE 本に入り、相手から見ても近い AUTO_SEA_ACCEPT 本に入るものをつなぐ。
  // 島などに航路が集まりすぎて、海の向こうの遠い国とまで「接している」扱いになるのを防ぐため。
  // どの港も、一番近い相手とは必ずつなぐ。
  const rank = new Map<string, Map<(typeof candidates)[number], number>>();
  for (const c of candidates) {
    for (const id of [c.a, c.b]) {
      if (!rank.has(id)) rank.set(id, new Map());
      rank.get(id)!.set(c, 0);
    }
  }
  for (const m of rank.values()) {
    const list = [...m.keys()].sort((x, y) => x.seaLen - y.seaLen || (x.a + x.b < y.a + y.b ? -1 : 1));
    list.forEach((c, i) => m.set(c, i));
  }
  const keep = (c: (typeof candidates)[number]) => {
    const ra = rank.get(c.a)!.get(c)!;
    const rb = rank.get(c.b)!.get(c)!;
    if (ra === 0 || rb === 0 || c.seaLen <= AUTO_SEA_NEAR) return true;
    return (ra < AUTO_SEA_PER_STATE && rb < AUTO_SEA_ACCEPT) || (rb < AUTO_SEA_PER_STATE && ra < AUTO_SEA_ACCEPT);
  };
  for (const { a, b, pts } of candidates.filter(keep)) {
    const pk = `${a}|${b}`;
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += dist(pts[k - 1], pts[k]);
    const length = Math.max(1, Math.min(8, Math.round(len / SEA_LENGTH_UNIT)));
    routes[pk] = pts.map(round2);
    seaEdges.push({ a, b, sea: true, ...(length > 1 ? { length } : {}), auto: true });
    autoLog.push(`${a}-${b}`);
  }
}

// ---------- 州ごとの、国名の文字を置くための情報（都市のある島だけ） ----------
function shapeStats(mp: MultiPolygon) {
  let a = 0;
  let sx = 0;
  let sy = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of mp) {
    poly.forEach((ring, ri) => {
      let fsum = 0;
      let cx = 0;
      let cy = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
        fsum += f;
        cx += (ring[j][0] + ring[i][0]) * f;
        cy += (ring[j][1] + ring[i][1]) * f;
      }
      const ra = fsum / 2; // 符号つき面積。重心 = (cx, cy) / (6 * ra)
      if (Math.abs(ra) > 1e-9) {
        const w = Math.abs(ra) * (ri === 0 ? 1 : -1); // 穴は引く
        sx += (cx / (6 * ra)) * w;
        sy += (cy / (6 * ra)) * w;
        a += w;
      }
      if (ri === 0) {
        for (const p of ring) {
          x0 = Math.min(x0, p[0]);
          y0 = Math.min(y0, p[1]);
          x1 = Math.max(x1, p[0]);
          y1 = Math.max(y1, p[1]);
        }
      }
    });
  }
  return { area: Math.round(a), cx: r1(sx / a), cy: r1(sy / a), bb: [r1(x0), r1(y0), r1(x1), r1(y1)] };
}

// ---------- 書き出し ----------
const out = {
  width: MAP_WIDTH,
  height,
  neutral,
  seaLabels: SEA_LABELS.map((l) => ({ text: l.text, x: r1(projectPlace(l.at)[0]), y: r1(projectPlace(l.at)[1]) })),
  states: Object.fromEntries(
    mapJson.states.map((s) => {
      const st = shapeStats(mainShape[s.id]);
      // core：1936年の持ち主（タイトル画面のシルエットなど、地図の形だけで国を描くときに使う）
      return [s.id, { d: toPath(stateShape[s.id]), x: r1(center[s.id][0]), y: r1(center[s.id][1]), lx: st.cx, ly: st.cy, area: st.area, bb: st.bb, core: s.core }];
    }),
  ),
  borders,
  touching,
  routes,
  passes,
};
const outPath = path.join(root, 'client/src/generated/geo.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out));

// 州の表示位置と隣接を map.json に書き戻す（位置はゲームの計算には使わない）
for (const s of mapJson.states) {
  s.x = Math.round(center[s.id][0]);
  s.y = Math.round(center[s.id][1]);
}
mapJson.edges = [...landEdges, ...seaEdges];
const mapTxt =
  '{\n  "states": [\n' +
  mapJson.states.map((x) => '    ' + JSON.stringify(x)).join(',\n') +
  '\n  ],\n  "edges": [\n' +
  mapJson.edges.map((e) => '    ' + JSON.stringify(e)).join(',\n') +
  '\n  ]\n}\n';
fs.writeFileSync(mapPath, mapTxt);

const kb = (fs.statSync(outPath).size / 1024).toFixed(0);
console.log(`geo.json: ${MAP_WIDTH}×${height}  州${Object.keys(out.states).length}  中立${neutral.length}  境界${borders.length}  陸路${landEdges.length}  海路${seaEdges.length}  ${kb}KB`);
console.log(`接していない陸路: ${passes.join(' ') || 'なし'}`);
console.log(`海上ルートの長さ: ${lengthLog.join(' ')}`);
console.log(`自動の海上ルートの港 ${autoPorts.length}州`);
console.log(`自動の海上ルート ${autoLog.length}本: ${autoLog.join(' ')}`);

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
function chain(list: [Pair, Pair][]): string {
  const key = (p: Pair) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const ends = new Map<string, number[]>();
  list.forEach(([a, b], i) => {
    for (const p of [a, b]) {
      const k = key(p);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k)!.push(i);
    }
  });
  const used = new Set<number>();
  let d = '';
  for (let i = 0; i < list.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const line: Pair[] = [list[i][0], list[i][1]];
    for (const dir of [1, -1]) {
      for (;;) {
        const tip = dir === 1 ? line[line.length - 1] : line[0];
        const next = (ends.get(key(tip)) ?? []).find((j) => !used.has(j));
        if (next === undefined) break;
        used.add(next);
        const [a, b] = list[next];
        const other = key(a) === key(tip) ? b : a;
        if (dir === 1) line.push(other);
        else line.unshift(other);
      }
    }
    d += 'M' + line.map(fmt).join(' ');
  }
  return d;
}
