import geoJson from '../../generated/geo.json';
import type { CountryId } from '../../../../shared/types';

type GeoState = { d: string; core?: string; x: number; y: number };
const GEO = geoJson as unknown as { states: Record<string, GeoState>; touching: string[]; passes: string[] };

/** 国の形の起点（首都）。ここから陸でつながった、その国の本土の州をすべて集める */
const CAPITAL: Record<string, string> = { GER: 'ber', SOV: 'mos', ENG: 'lon', FRA: 'par', JAP: 'tok', ITA: 'rom', USA: 'was', CHI: 'nkg' };
/** 本土とつながっているが、国の形には入れない州（いまは無い） */
const EXCLUDE = new Set<string>();
/** これより西にある輪郭は捨てる（アメリカ本土の州に入っているアラスカ南東部の島々） */
const MIN_X: Record<string, number> = { USA: 800 };
/** 首都からこれより遠い輪郭は捨てる（フランス本土の州に入っている、世界じゅうの海外県の島々） */
const MAX_FROM_CAPITAL: Record<string, number> = { FRA: 220 };

/** 陸で接している州・海峡などを渡る陸路でつながる州（"a|b"） */
let links: Map<string, string[]> | null = null;
function neighbors(id: string): string[] {
  if (!links) {
    links = new Map();
    for (const pair of [...GEO.touching, ...GEO.passes]) {
      const [a, b] = pair.split('|');
      if (!links.has(a)) links.set(a, []);
      if (!links.has(b)) links.set(b, []);
      links.get(a)!.push(b);
      links.get(b)!.push(a);
    }
  }
  return links.get(id) ?? [];
}

/** 首都から、同じ国の州だけをたどって陸でつながった州（本土） */
function homeStates(id: string): string[] {
  const start = CAPITAL[id];
  if (!start || !GEO.states[start]) return [];
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const n of neighbors(cur)) {
      if (seen.has(n) || EXCLUDE.has(n) || GEO.states[n]?.core !== id) continue;
      seen.add(n);
      stack.push(n);
    }
  }
  return [...seen];
}

type Shape = { d: string; viewBox: string };
const cache = new Map<string, Shape | null>();

function build(id: string): Shape | null {
  const ids = homeStates(id);
  if (ids.length === 0) return null;
  const minX = MIN_X[id] ?? -Infinity;
  const far = MAX_FROM_CAPITAL[id] ?? Infinity;
  const cap = GEO.states[CAPITAL[id]];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let d = '';
  for (const sid of ids) {
    // 州の輪郭は「M x,y x,y …」の並び。輪郭ごとに分けて、外枠を測りながらつなぐ
    for (const ring of GEO.states[sid].d.split(/[Mm]/)) {
      const nums = ring.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      if (nums.length < 6) continue;
      let rx1 = -Infinity;
      for (let i = 0; i < nums.length; i += 2) rx1 = Math.max(rx1, nums[i]);
      if (rx1 < minX) continue;
      if (Math.abs(nums[0] - cap.x) > far || Math.abs(nums[1] - cap.y) > far) continue;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        x0 = Math.min(x0, nums[i]);
        x1 = Math.max(x1, nums[i]);
        y0 = Math.min(y0, nums[i + 1]);
        y1 = Math.max(y1, nums[i + 1]);
      }
      d += `M${ring.trim().replace(/[Zz]\s*$/, '')}Z`;
    }
  }
  if (!d) return null;
  const pad = Math.max(x1 - x0, y1 - y0) * 0.01;
  return { d, viewBox: `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}` };
}

/** 輪郭ひとつ（外枠つき） */
type Ring = { text: string; x0: number; y0: number; x1: number; y1: number };

/**
 * 小国の形。首都から陸でつながった州を集め、首都の輪郭の近くにある輪郭だけを残す
 * （遠い島・飛び地を入れると本土が豆粒になるので外す）
 */
function buildTrimmed(id: string, capital: string): Shape | null {
  if (!GEO.states[capital]) return null;
  const seen = new Set([capital]);
  const stack = [capital];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const n of neighbors(cur)) {
      if (seen.has(n) || GEO.states[n]?.core !== id) continue;
      seen.add(n);
      stack.push(n);
    }
  }
  const rings: Ring[] = [];
  let start: Ring | null = null;
  let startArea = -1;
  for (const sid of seen) {
    for (const ring of GEO.states[sid].d.split(/[Mm]/)) {
      const nums = ring.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      if (nums.length < 6) continue;
      const r: Ring = { text: `M${ring.trim().replace(/[Zz]\s*$/, '')}Z`, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (let i = 0; i + 1 < nums.length; i += 2) {
        r.x0 = Math.min(r.x0, nums[i]);
        r.x1 = Math.max(r.x1, nums[i]);
        r.y0 = Math.min(r.y0, nums[i + 1]);
        r.y1 = Math.max(r.y1, nums[i + 1]);
      }
      rings.push(r);
      // 起点は首都の州のいちばん大きい輪郭
      const area = (r.x1 - r.x0) * (r.y1 - r.y0);
      if (sid === capital && area > startArea) {
        start = r;
        startArea = area;
      }
    }
  }
  if (!start) return null;
  const keep = new Set<Ring>([start]);
  let box = { x0: start.x0, y0: start.y0, x1: start.x1, y1: start.y1 };
  for (let round = 0; round < 40; round++) {
    // 国が大きいほど、少し離れた島も入れる（上限つき）
    const reach = Math.min(30, Math.max(12, Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.22));
    let grew = false;
    for (const r of rings) {
      if (keep.has(r)) continue;
      let near = false;
      for (const k of keep) {
        const dx = Math.max(k.x0 - r.x1, r.x0 - k.x1, 0);
        const dy = Math.max(k.y0 - r.y1, r.y0 - k.y1, 0);
        if (Math.hypot(dx, dy) < reach) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      keep.add(r);
      box = { x0: Math.min(box.x0, r.x0), y0: Math.min(box.y0, r.y0), x1: Math.max(box.x1, r.x1), y1: Math.max(box.y1, r.y1) };
      grew = true;
    }
    if (!grew) break;
  }
  const pad = Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.02;
  return {
    d: [...keep].map((r) => r.text).join(''),
    viewBox: `${box.x0 - pad} ${box.y0 - pad} ${box.x1 - box.x0 + pad * 2} ${box.y1 - box.y0 + pad * 2}`,
  };
}

/**
 * 国の形（1936年の本土）。地図のデータからそのまま作る（州が増えても自動で追いつく）。
 * 主要国は決まった首都から、小国は渡された首都（capital）から作る
 */
export function Silhouette({ id, name, capital }: { id: CountryId; name: string; capital?: string }) {
  if (!cache.has(id)) cache.set(id, CAPITAL[id] ? build(id) : capital ? buildTrimmed(id, capital) : null);
  const shape = cache.get(id);
  if (!shape) return null;
  return (
    <svg className="silhouette" viewBox={shape.viewBox} role="img" aria-label={`${name}の形`}>
      <path d={shape.d} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
