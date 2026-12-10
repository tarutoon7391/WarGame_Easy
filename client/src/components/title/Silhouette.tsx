import geoJson from '../../generated/geo.json';
import type { CountryId } from '../../../../shared/types';

const STATES = (geoJson as unknown as { states: Record<string, { d: string }> }).states;

/** 国の形に使う州（本土だけ。植民地・海外領は入れない） */
const HOME: Record<string, string[]> = {
  GER: ['ber', 'ham', 'han', 'ruh', 'rhl', 'frk', 'mun', 'dre', 'bre', 'kon'],
  SOV: ['mos', 'len', 'min', 'kie', 'ode', 'kha', 'sta', 'gor', 'kaz', 'sve', 'oms', 'nov', 'irk', 'chi', 'kab', 'vla'],
  ENG: ['lon', 'sen', 'mid', 'nen', 'sco'],
  FRA: ['par', 'nor', 'lor', 'als', 'lyo', 'mar', 'bor', 'bri'],
  JAP: ['tok', 'osa', 'fuk', 'sap'],
  ITA: ['rom', 'mil', 'tur', 'ven', 'nap', 'pal'],
  USA: ['was', 'nyc', 'bos', 'chg', 'det', 'atl', 'hou', 'den', 'mpl', 'lax', 'sfo', 'sat', 'mia'],
};
/** これより西にある輪郭は捨てる（シアトル州に入っているアラスカ南東部の島々） */
const MIN_X: Record<string, number> = { USA: 800 };

type Shape = { d: string; viewBox: string };
const cache = new Map<string, Shape | null>();

function build(id: string): Shape | null {
  const ids = HOME[id];
  if (!ids) return null;
  const minX = MIN_X[id] ?? -Infinity;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let d = '';
  for (const sid of ids) {
    const state = STATES[sid];
    if (!state) continue;
    // 州の輪郭は「M x,y x,y …」の並び。輪郭ごとに分けて、外枠を測りながらつなぐ
    for (const ring of state.d.split(/[Mm]/)) {
      const nums = ring.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      if (nums.length < 6) continue;
      let rx1 = -Infinity;
      for (let i = 0; i < nums.length; i += 2) rx1 = Math.max(rx1, nums[i]);
      if (rx1 < minX) continue;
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

/** 主要国の形（1936年の本土）。地図のデータからそのまま作る */
export function Silhouette({ id, name }: { id: CountryId; name: string }) {
  if (!cache.has(id)) cache.set(id, build(id));
  const shape = cache.get(id);
  if (!shape) return null;
  return (
    <svg className="silhouette" viewBox={shape.viewBox} role="img" aria-label={`${name}の形`}>
      <path d={shape.d} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
