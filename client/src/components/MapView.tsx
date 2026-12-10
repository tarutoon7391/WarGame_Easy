import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DIVISION_STATS, TERRAIN_NAME } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';
import geoJson from '../generated/geo.json';
import { atWar, isFriendly } from '../lib/game';

type Geo = {
  width: number;
  height: number;
  neutral: { name: string; d: string }[];
  seaLabels: { text: string; x: number; y: number }[];
  /** d=形、x,y=都市の位置、lx,ly=本土部分の重心、area=本土部分の面積、bb=本土部分の外枠 */
  states: Record<string, { d: string; x: number; y: number; lx: number; ly: number; area: number; bb: number[] }>;
  borders: { a: string; b: string; d: string }[];
  /** 陸で接している州の組（"a|b"） */
  touching: string[];
  /** 海上ルートの折れ線。つなぎ目（ベーリング海峡）をまたぐものは x が 0〜width の外に出る */
  routes: Record<string, number[][]>;
  passes: string[];
};
const GEO = geoJson as Geo;
const W = GEO.width;
const H = GEO.height;
/** この横幅で表示しているとき、印や文字が基準の大きさになる */
const BASE_VIEW_W = 1250;
const MIN_VIEW_W = 280;
/** 師団のいる州をこの時間押してから引っぱると、選んでいなくても移動命令になる */
const LONG_PRESS_MS = 250;

type Props = {
  view: GameView;
  edges: Edge[];
  me: CountryId;
  selectedState: string | null;
  moveTargets: Set<string>;
  onStateClick: (id: string) => void;
  /** 沖にいる自国の師団の印を押した（from＝出発地、to＝その沖にいる相手の州） */
  onPickOffshore?: (from: string, to: string) => void;
  /** その州から引っぱって移動命令を出せるか（自国の師団がいる州） */
  canDragFrom?: (id: string) => boolean;
  /** 州 from を押したまま州 to まで引っぱって離した */
  onDragOrder?: (from: string, to: string) => void;
  onBackgroundClick: () => void;
};

type ViewBox = { x: number; y: number; w: number };

const PASS_SET = new Set(GEO.passes);

function routeFor(a: string, b: string): number[][] | null {
  const r = GEO.routes[`${a}|${b}`];
  if (r) return r;
  const rev = GEO.routes[`${b}|${a}`];
  return rev ? [...rev].reverse() : null;
}

function polyPoints(pts: number[][]): string {
  return pts.map((p) => `${p[0]},${p[1]}`).join(' ');
}

/** 折れ線の上で、全体の t (0〜1) の位置 */
function pointAlong(pts: number[][], t: number): [number, number] {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l);
    total += l;
  }
  let target = total * Math.max(0, Math.min(1, t));
  for (let i = 1; i < pts.length; i++) {
    if (target <= lens[i - 1] || i === pts.length - 1) {
      const u = lens[i - 1] > 0 ? Math.min(1, target / lens[i - 1]) : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
    }
    target -= lens[i - 1];
  }
  return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
}

/** つなぎ目（ベーリング海峡）をまたぐ線は、反対側にもう1本ずらして描く */
function wrapShifts(pts: number[][]): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of pts) {
    if (p[0] < min) min = p[0];
    if (p[0] > max) max = p[0];
  }
  const out = [0];
  if (max > W) out.push(-W);
  if (min < 0) out.push(W);
  return out;
}
const shift = (dx: number) => (dx ? `translate(${dx},0)` : undefined);

/** 国名の文字：同じ国の、陸でつながった州のかたまりごとに置く */
type CountryLabel = { key: string; owner: CountryId; x: number; y: number; size: number };
/** 首都のないかたまりは、これより広いときだけ名前を出す */
const LABEL_MIN_AREA = 9000;

function countryLabels(view: GameView): CountryLabel[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const id of Object.keys(view.states)) parent.set(id, id);
  for (const pk of GEO.touching) {
    const [a, b] = pk.split('|');
    if (view.states[a].owner === view.states[b].owner) parent.set(find(a), find(b));
  }
  const groups = new Map<string, string[]>();
  for (const id of Object.keys(view.states)) {
    const r = find(id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(id);
  }
  const out: CountryLabel[] = [];
  for (const [root, ids] of groups) {
    const owner = view.states[ids[0]].owner;
    const country = view.countries[owner];
    const home = ids.includes(country.capital);
    let area = 0;
    let sx = 0;
    let sy = 0;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const id of ids) {
      const g = GEO.states[id];
      area += g.area;
      sx += g.lx * g.area;
      sy += g.ly * g.area;
      x0 = Math.min(x0, g.bb[0]);
      y0 = Math.min(y0, g.bb[1]);
      x1 = Math.max(x1, g.bb[2]);
      y1 = Math.max(y1, g.bb[3]);
    }
    if (area <= 0 || (!home && area < LABEL_MIN_AREA)) continue;
    const chars = [...country.name].length * 1.12; // 字間の分
    const size = Math.max(5, Math.min(((x1 - x0) * 0.72) / chars, (y1 - y0) * 0.5, Math.sqrt(area) * 0.32, 90));
    out.push({ key: root, owner, x: sx / area, y: sy / area, size });
  }
  return out;
}

/** 一番引いたときの横幅（地図全体が縦にも横にも収まる幅） */
const maxViewW = (asp: number) => Math.max(W, H / asp) * 1.02;

function clampVb(v: ViewBox, asp: number): ViewBox {
  const w = Math.min(maxViewW(asp), Math.max(MIN_VIEW_W, v.w));
  const h = w * asp;
  // 地図より広く引いたときは、その向きは真ん中に置く（端に寄って切れないように）
  const x = w >= W ? (W - w) / 2 : Math.min(W - w * 0.25, Math.max(-w * 0.75, v.x));
  const y = h >= H ? (H - h) / 2 : Math.min(H - h * 0.25, Math.max(-h * 0.75, v.y));
  return { x, y, w };
}

/** どの国にも属さない小さな島など（変わらない層） */
const NeutralLayer = memo(function NeutralLayer() {
  return (
    <g className="neutral-layer">
      {GEO.neutral.map((n, i) => (
        <path key={i} d={n.d} className="neutral">
          <title>{`${n.name}（どの国にも属さない土地・入れません）`}</title>
        </path>
      ))}
    </g>
  );
});

const SeaLabelLayer = memo(function SeaLabelLayer() {
  return (
    <g className="label-layer">
      {GEO.seaLabels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} className="sea-label">
          {l.text}
        </text>
      ))}
    </g>
  );
});

/** 国名（持ち主が変わると置き直す）。画面上で小さすぎる文字は出さず、大きすぎる文字は薄くする */
const CountryLabelLayer = memo(function CountryLabelLayer({ labels, view, ui }: { labels: CountryLabel[]; view: GameView; ui: number }) {
  return (
    <g className="country-labels">
      {labels.map((l) => {
        const px = l.size / ui;
        if (px < 3.5) return null;
        // 小さな国も読めるように、画面上で8px より小さくはしない
        const size = Math.max(l.size, 8 * ui);
        return (
          <text
            key={l.key}
            x={l.x}
            y={l.y}
            className="country-label"
            style={{ fontSize: size, strokeWidth: Math.max(1, size * 0.08), opacity: px > 70 ? 0.35 : undefined }}
          >
            {view.countries[l.owner].name}
          </text>
        );
      })}
    </g>
  );
});

export function MapView({ view, edges, me, selectedState, moveTargets, onStateClick, onPickOffshore, onBackgroundClick, canDragFrom, onDragOrder }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(0.52);
  const [vb, setVb] = useState<ViewBox>(() => {
    const cap = GEO.states[view.countries[me].capital];
    return clampVb({ x: cap.x - BASE_VIEW_W / 2, y: cap.y - (BASE_VIEW_W * 0.52) / 2, w: BASE_VIEW_W }, 0.52);
  });
  const drag = useRef<{ x: number; y: number; vb: ViewBox; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  // 指2本での拡大縮小（ピンチ）用：今触れている指の位置と、前回の指の間隔
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  // 引っぱって移動命令：押し始めた州と時刻、引っぱっている最中の出発州と今指している州
  const down = useRef<{ state: string | null; t: number }>({ state: null, t: 0 });
  const order = useRef<{ from: string; over: string | null } | null>(null);
  const arrowRef = useRef<SVGLineElement>(null);
  const overRef = useRef<SVGPathElement>(null);
  const stateAt = (el: Element | null) => el?.closest('[data-state]')?.getAttribute('data-state') ?? null;
  /** 画面のその位置にある州。上に重なっているパネルや表示は無視する（引っぱっている最中用） */
  const stateUnder = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = stateAt(el);
      if (id) return id;
    }
    return null;
  };
  const endOrder = () => {
    order.current = null;
    document.documentElement.classList.remove('order-drag');
    arrowRef.current?.setAttribute('display', 'none');
    overRef.current?.setAttribute('display', 'none');
  };
  // 指やマウスで動かしている間の表示範囲。動かすたびに画面全体を描き直すとスマホでは重いので、
  // 動かしている間は SVG の viewBox だけを直接書き換え、指を離したときに state に入れる
  const live = useRef<ViewBox | null>(null);
  const frame = useRef(0);
  const lastCommit = useRef(0);
  const showLive = (next: ViewBox) => {
    live.current = next;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const v = live.current;
      if (v) svgRef.current?.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.w * aspect}`);
    });
  };
  const commitLive = () => {
    if (live.current) setVb(live.current);
    live.current = null;
  };
  const vbH = vb.w * aspect;
  const shown = live.current ?? vb; // 途中で描き直しが入っても、動かしている最中の位置を保つ

  // 地図の枠の縦横比に合わせる（余白が出ないように）
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setAspect(r.height / r.width);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ホイールでページがスクロールしないように
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const prevent = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', prevent, { passive: false });
    // スマホ：ブラウザが指の動きをページのスクロールや拡大として横取りすると、地図のドラッグが途中で打ち切られる
    // （iOS の Safari は SVG の touch-action を見ないことがある）。指の動きは地図だけで使う
    el.addEventListener('touchmove', prevent, { passive: false });
    const gesture = ['gesturestart', 'gesturechange'];
    for (const g of gesture) el.addEventListener(g, prevent, { passive: false });
    return () => {
      el.removeEventListener('wheel', prevent);
      el.removeEventListener('touchmove', prevent);
      for (const g of gesture) el.removeEventListener(g, prevent);
    };
  }, []);

  const toSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };

  const zoomAt = (factor: number, cx: number, cy: number) => {
    setVb((v) => {
      const w = Math.min(maxViewW(aspect), Math.max(MIN_VIEW_W, v.w * factor));
      const k = w / v.w;
      return clampVb({ x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w }, aspect);
    });
  };
  const centerOn = (x: number, y: number, w: number) => setVb(clampVb({ x: x - w / 2, y: y - (w * aspect) / 2, w }, aspect));

  const onWheel = (e: React.WheelEvent) => {
    const p = toSvg(e.clientX, e.clientY);
    zoomAt(e.deltaY > 0 ? 1.18 : 1 / 1.18, p.x, p.y);
  };
  const pinchDist = () => {
    const [p, q] = [...pointers.current.values()];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  // 「地図から出た」（pointerleave）ではドラッグを終わらせない。iOS の Safari は、指を動かし始めて
  // 地図全体で指を受け取るように切り替えた瞬間にこの合図を出すので、ドラッグがすぐ止まってしまう。
  // 指を離した・取り消された（pointerup / pointercancel）ときだけ終わらせる
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // 最初の指なら前の記録を消す（離した合図を取りこぼしても、指1本をピンチと間違えないように）
    if (e.isPrimary) pointers.current.clear();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // 2本目の指が触れたらピンチ開始（ドラッグはやめる）
      pinch.current = pinchDist();
      drag.current = null;
      endOrder();
      for (const id of pointers.current.keys()) {
        try {
          svgRef.current?.setPointerCapture(id);
        } catch {
          // すでに離れた指は無視
        }
      }
      return;
    }
    if (pointers.current.size > 2) return;
    down.current = { state: stateAt(e.target as Element), t: performance.now() };
    drag.current = { x: e.clientX, y: e.clientY, vb: live.current ?? vb, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current !== null && pointers.current.size >= 2) {
      const dist = pinchDist();
      if (dist > 0 && pinch.current > 0) {
        const [p, q] = [...pointers.current.values()];
        const mid = toSvg((p.x + q.x) / 2, (p.y + q.y) / 2);
        const v = live.current ?? vb;
        const w = Math.min(maxViewW(aspect), Math.max(MIN_VIEW_W, v.w * (pinch.current / dist)));
        const k = w / v.w;
        showLive(clampVb({ x: mid.x - (mid.x - v.x) * k, y: mid.y - (mid.y - v.y) * k, w }, aspect));
        // 文字や印の大きさは拡大率で決まるので、ピンチ中もときどき描き直す
        const now = performance.now();
        if (now - lastCommit.current > 120) {
          lastCommit.current = now;
          setVb(live.current!);
        }
      }
      pinch.current = dist;
      return;
    }
    const d = drag.current;
    if (!d) return;
    // マウス：地図の外でボタンを離して戻ってきたときは、ドラッグを終わらせる
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      onPointerUp(e);
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      // 選んでいる州から、または師団のいる州を少し長押ししてから引っぱると、地図ではなく移動命令になる
      const st = down.current.state;
      const held = performance.now() - down.current.t >= LONG_PRESS_MS;
      if (st && onDragOrder && canDragFrom?.(st) && (st === selectedState || held)) {
        order.current = { from: st, over: null };
        // 引っぱっている間は、地図に重なっている表示を薄くする
        document.documentElement.classList.add('order-drag');
      }
    }
    const o = order.current;
    if (o) {
      const from = GEO.states[o.from];
      const p = toSvg(e.clientX, e.clientY);
      const over = stateUnder(e.clientX, e.clientY);
      o.over = over && over !== o.from ? over : null;
      const arrow = arrowRef.current;
      if (arrow) {
        arrow.setAttribute('x1', String(from.x));
        arrow.setAttribute('y1', String(from.y));
        arrow.setAttribute('x2', String(p.x));
        arrow.setAttribute('y2', String(p.y));
        arrow.removeAttribute('display');
      }
      const hi = overRef.current;
      if (hi) {
        if (o.over) {
          hi.setAttribute('d', GEO.states[o.over].d);
          hi.removeAttribute('display');
        } else hi.setAttribute('display', 'none');
      }
      return;
    }
    const ctm = svgRef.current?.getScreenCTM();
    const scale = ctm ? ctm.a : 1;
    showLive(clampVb({ ...d.vb, x: d.vb.x - dx / scale, y: d.vb.y - dy / scale }, aspect));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current !== null) {
      // ピンチの終わり：残った指でそのままドラッグや州の選択にならないようにする
      if (pointers.current.size < 2) pinch.current = null;
      suppressClick.current = true;
      drag.current = null;
      commitLive();
      return;
    }
    const o = order.current;
    if (o) {
      // 引っぱって離した：行き先の州の上なら移動命令（取り消されたときは出さない）
      const to = e.type === 'pointerup' ? o.over : null;
      endOrder();
      suppressClick.current = true;
      drag.current = null;
      if (to) onDragOrder?.(o.from, to);
      return;
    }
    suppressClick.current = !!drag.current?.moved;
    drag.current = null;
    commitLive();
  };
  const clickGuard = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressClick.current) return;
    fn();
  };
  const onBackground = () => {
    if (!suppressClick.current) onBackgroundClick();
  };

  const states = view.states;
  const ui = vb.w / BASE_VIEW_W; // 拡大率（1 = 基準）
  // 持ち主が変わったときだけ国名の位置を計算し直す
  const ownerKey = Object.values(states)
    .map((s) => s.owner)
    .join(',');
  const capKey = Object.values(view.countries)
    .map((c) => c.capital)
    .join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const labels = useMemo(() => countryLabels(view), [ownerKey, capKey]);
  // 占領地（持ち主が戦争中に取った州）の斜線。降伏した国の州（併合地）には付けない
  const occupiedCores = useMemo(() => {
    const set = new Set<CountryId>();
    for (const s of Object.values(states)) if (s.owner !== s.core && !view.countries[s.core].capitulated) set.add(s.core);
    return [...set].sort();
  }, [states, view.countries]);
  const markScale = Math.max(0.4, Math.min(2.6, ui));
  const showLabels = ui < 1.75;

  // 州ごとの師団（国別）
  const stacks = useMemo(() => {
    const m = new Map<string, Map<CountryId, Division[]>>();
    for (const d of Object.values(view.divisions)) {
      if (d.afloat) continue; // 沖にいる師団は、相手の州の沖に別の印で出す
      if (!m.has(d.stateId)) m.set(d.stateId, new Map());
      const byOwner = m.get(d.stateId)!;
      if (!byOwner.has(d.owner)) byOwner.set(d.owner, []);
      byOwner.get(d.owner)!.push(d);
    }
    return m;
  }, [view.divisions]);

  // 移動中の矢印（出発州→行き先州、国ごと）
  const arrows = useMemo(() => {
    const m = new Map<string, { from: string; to: string; owner: CountryId; count: number; progress: number; hostile: boolean }>();
    for (const d of Object.values(view.divisions)) {
      if (!d.moveTo || d.attacking) continue;
      const key = `${d.stateId}>${d.moveTo}>${d.owner}`;
      const hostile = !isFriendly(view, d.owner, states[d.moveTo].owner);
      const prog = d.moveDaysTotal > 0 ? 1 - d.moveDaysLeft / d.moveDaysTotal : 0;
      const a = m.get(key);
      if (a) {
        a.count++;
        a.progress = Math.max(a.progress, prog);
      } else m.set(key, { from: d.stateId, to: d.moveTo, owner: d.owner, count: 1, progress: prog, hostile });
    }
    return [...m.values()];
  }, [view, states]);

  // 沖にいる師団（上陸戦の最中・沖で待機・帰還中）。出発地→相手の州、国ごと
  const offshoreGroups = useMemo(() => {
    const m = new Map<string, { from: string; to: string; owner: CountryId; count: number; back: number; fighting: boolean }>();
    for (const d of Object.values(view.divisions)) {
      const to = d.afloat ? (d.attacking ?? d.haltedAt) : null;
      if (!to) continue;
      const key = `${d.stateId}>${to}>${d.owner}`;
      // back：帰還がどこまで進んだか（0＝相手の沖、1＝出発地）
      const back = d.returnTotal > 0 ? 1 - d.returnLeft / d.returnTotal : 0;
      const g = m.get(key);
      if (g) {
        g.count++;
        g.back = Math.min(g.back, back);
        g.fighting = g.fighting || !!d.attacking;
      } else m.set(key, { from: d.stateId, to, owner: d.owner, count: 1, back, fighting: !!d.attacking });
    }
    return [...m.values()];
  }, [view.divisions]);

  // 陸で攻撃に失敗して、相手の州の手前で立て直している師団（州→相手の州、国ごと）
  const haltGroups = useMemo(() => {
    const m = new Map<string, { from: string; to: string; owner: CountryId; count: number }>();
    for (const d of Object.values(view.divisions)) {
      if (d.afloat || !d.haltedAt || d.moveTo || d.attacking) continue;
      const key = `${d.stateId}>${d.haltedAt}>${d.owner}`;
      const g = m.get(key);
      if (g) g.count++;
      else m.set(key, { from: d.stateId, to: d.haltedAt, owner: d.owner, count: 1 });
    }
    return [...m.values()];
  }, [view.divisions]);

  // 自国の師団が命令されている行き先（今いる州→行き先）
  const goalLines = useMemo(() => {
    const m = new Map<string, { from: string; to: string }>();
    for (const d of Object.values(view.divisions)) {
      if (d.owner !== me || !d.goal || d.afloat) continue;
      const from = d.moveTo ?? d.stateId;
      if (from === d.goal) continue;
      m.set(`${from}>${d.goal}`, { from, to: d.goal });
    }
    return [...m.values()];
  }, [view.divisions, me]);

  const battleStates = new Set(view.battles.map((b) => b.stateId));
  // 選んだ州から出る海上ルート・中立国をまたぐ道を強調（接している隣の州は移動先の枠で分かる）
  const selectedLinks = selectedState
    ? edges.filter((e) => (e.a === selectedState || e.b === selectedState) && (e.sea || PASS_SET.has(`${e.a}|${e.b}`)))
    : [];
  const line = (a: string, b: string): number[][] =>
    routeFor(a, b) ?? [
      [GEO.states[a].x, GEO.states[a].y],
      [GEO.states[b].x, GEO.states[b].y],
    ];

  const stateTip = (id: string) => {
    const s = states[id];
    const owner = view.countries[s.owner];
    const core = view.countries[s.core];
    const stack = stacks.get(id);
    const note = s.owner === s.core ? '' : core.capitulated ? `領・元は${core.name}` : `が占領・元は${core.name}`;
    return (
      `${s.name}（${owner.name}${note}）\n` +
      `地形 ${TERRAIN_NAME[s.terrain]}　勝利点 ${s.victoryPoints}\n` +
      `工場 民${s.civFactories}/軍${s.milFactories}（枠${s.factorySlots}）` +
      (stack ? '\n' + [...stack.entries()].map(([c, ds]) => `${view.countries[c].name} ${divSummary(ds)}`).join('\n') : '')
    );
  };

  return (
    <div className="map-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="map"
        viewBox={`${shown.x} ${shown.y} ${shown.w} ${shown.w * aspect}`}
        preserveAspectRatio="xMidYMid slice"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
          {occupiedCores.map((c) => (
            <pattern key={c} id={`occ-${c}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="3.6" height="9" fill={view.countries[c].color} />
            </pattern>
          ))}
        </defs>
        <g onClick={onBackground}>
          <rect x={-W} y={-H} width={W * 3} height={H * 3} className="sea" />
          <NeutralLayer />
        </g>

        {/* 州の領土 */}
        <g className="territories">
          {Object.values(states).map((s) => {
            const g = GEO.states[s.id];
            return (
              <g key={s.id} data-state={s.id} onClick={clickGuard(() => onStateClick(s.id))}>
                <path d={g.d} fill={view.countries[s.owner].color} className="territory">
                  <title>{stateTip(s.id)}</title>
                </path>
                {s.owner !== s.core && !view.countries[s.core].capitulated && (
                  <path d={g.d} fill={`url(#occ-${s.core})`} className="occupied" />
                )}
              </g>
            );
          })}
        </g>

        {/* 州どうしの境界（同じ国＝細線、別の国＝国境、戦争中＝前線） */}
        <g className="borders">
          {GEO.borders.map((b) => {
            const oa = states[b.a].owner;
            const ob = states[b.b].owner;
            const cls = oa === ob ? 'b-inner' : atWar(view, oa, ob) ? 'b-front' : 'b-nation';
            return <path key={`${b.a}|${b.b}`} d={b.d} className={`border ${cls}`} />;
          })}
        </g>

        {/* 選択中・移動先 */}
        {selectedState && <path d={GEO.states[selectedState].d} className="sel-outline" />}
        {[...moveTargets].map((id) => (
          <path key={`t-${id}`} d={GEO.states[id].d} className={`target-outline ${atWar(view, me, states[id].owner) ? 'hostile' : ''}`} />
        ))}

        <SeaLabelLayer />
        <CountryLabelLayer labels={labels} view={view} ui={ui} />

        {/* 海上ルートと、直接は接していない州をつなぐ陸路 */}
        <g className="links">
          {edges.map((e) => {
            const key = `${e.a}|${e.b}`;
            const war = atWar(view, states[e.a].owner, states[e.b].owner);
            if (e.sea) {
              const pts = line(e.a, e.b);
              const tip = `海上ルート${e.name ? `「${e.name}」` : ''}：${states[e.a].name} ⇔ ${states[e.b].name}（移動に時間がかかり、攻撃力が半分）`;
              return wrapShifts(pts).map((dx) => (
                <polyline key={`${key}@${dx}`} points={polyPoints(pts)} transform={shift(dx)} className={`route ${war ? 'front' : ''}`}>
                  <title>{tip}</title>
                </polyline>
              ));
            }
            if (!PASS_SET.has(key)) return null;
            const a = GEO.states[e.a];
            const b = GEO.states[e.b];
            return (
              <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`pass ${war ? 'front' : ''}`}>
                <title>{`陸路${e.name ? `「${e.name}」` : ''}：${states[e.a].name} ⇔ ${states[e.b].name}（狭い海峡などを渡って陸続きと同じに進める道）`}</title>
              </line>
            );
          })}
          {selectedLinks.map((e) => {
            const pts = line(e.a, e.b);
            return wrapShifts(pts).map((dx) => (
              <polyline key={`sel-${e.a}-${e.b}@${dx}`} points={polyPoints(pts)} transform={shift(dx)} className="sel-link" />
            ));
          })}
        </g>

        {/* 自国の師団が向かっている行き先（遠くまで命令したとき） */}
        <g>
          {goalLines.map((gl) => {
            const a = GEO.states[gl.from];
            const b = GEO.states[gl.to];
            // 東西の端をまたぐほうが近いときは、そちら向きに引く
            const bx = Math.abs(b.x - a.x) > W / 2 ? b.x + (b.x < a.x ? W : -W) : b.x;
            return (
              <g key={`goal-${gl.from}>${gl.to}`} className="goal-line">
                <line x1={a.x} y1={a.y} x2={bx} y2={b.y} />
                <circle cx={bx} cy={b.y} r={6 * markScale} />
              </g>
            );
          })}
        </g>

        {/* 移動の矢印 */}
        <g>
          {arrows.map((a) => {
            const color = view.countries[a.owner].color;
            const pts = line(a.from, a.to);
            const end = pointAlong(pts, 0.94);
            const drawn = [...pts.slice(0, -1), end];
            const [px, py] = pointAlong(pts, a.progress * 0.94);
            return wrapShifts(pts).map((dx) => (
              <g
                key={`${a.from}>${a.to}>${a.owner}@${dx}`}
                transform={shift(dx)}
                className={`arrow ${a.hostile ? 'hostile' : ''} ${a.owner === me ? 'mine' : ''}`}
              >
                <polyline points={polyPoints(drawn)} stroke={color} fill="none" markerEnd="url(#arrow)" />
                <circle cx={px} cy={py} r={4 * markScale} fill={color} className="arrow-dot" />
              </g>
            ));
          })}
        </g>

        {/* 戦闘 */}
        <g>
          {view.battles.map((b) => (
            <g key={`battle-${b.stateId}`}>
              {b.fromStateIds.map((f) => {
                const pts = line(f, b.stateId);
                return wrapShifts(pts).map((dx) => (
                  <polyline key={`${f}@${dx}`} points={polyPoints(pts)} transform={shift(dx)} className="battle-line" />
                ));
              })}
            </g>
          ))}
        </g>

        {/* 攻撃に失敗して、相手の州の手前で立て直している師団 */}
        <g>
          {haltGroups.map((h) => {
            const pts = line(h.from, h.to);
            const [x, y] = pointAlong(pts, 0.42);
            const c = view.countries[h.owner];
            return wrapShifts(pts).map((dx) => (
              <g key={`halt-${h.from}>${h.to}>${h.owner}@${dx}`} transform={`${dx ? `translate(${dx},0) ` : ''}translate(${x},${y}) scale(${markScale})`} className="halt-mark">
                <title>{`${c.name} ${h.count}師団：${states[h.to].name}への攻撃に失敗し、手前で立て直し中`}</title>
                <circle r={8} fill={c.color} />
                <rect x={-3.4} y={-3.6} width={2.4} height={7.2} fill={c.textColor} />
                <rect x={1} y={-3.6} width={2.4} height={7.2} fill={c.textColor} />
              </g>
            ));
          })}
        </g>

        {/* 沖にいる師団（上陸戦の最中・沖で待機・帰還中） */}
        <g>
          {offshoreGroups.map((o) => {
            const pts = line(o.from, o.to);
            const [x, y] = pointAlong(pts, 0.86 * (1 - o.back));
            const c = view.countries[o.owner];
            const label = String(o.count);
            const w = 11 + label.length * 7.5;
            const mine = o.owner === me;
            const tip = `${c.name} ${o.count}師団：${states[o.to].name}の沖${o.back > 0 ? `から${states[o.from].name}へ帰還中` : o.fighting ? 'で上陸戦' : 'で待機（上陸に失敗）'}`;
            return wrapShifts(pts).map((dx) => (
              <g
                key={`off-${o.from}>${o.to}>${o.owner}@${dx}`}
                transform={`${dx ? `translate(${dx},0) ` : ''}translate(${x},${y}) scale(${markScale})`}
                className={`offshore-mark ${mine ? 'mine' : ''} ${selectedState === o.from && mine ? 'near' : ''}`}
                onClick={mine && onPickOffshore ? clickGuard(() => onPickOffshore(o.from, o.to)) : undefined}
              >
                <title>{tip}</title>
                <rect x={-w / 2} y={-9} width={w} height={17} rx={8.5} fill={c.color} className="offshore-rect" />
                <text y={4} className="badge-text" fill={c.textColor}>
                  {label}
                </text>
                <path d={`M${-w / 2 + 2},13 q3,-4 6,0 t6,0 t6,0`} className="offshore-wave" />
              </g>
            ));
          })}
        </g>

        {/* 州の印（都市）・名前・師団数。拡大しても画面上ではほぼ同じ大きさ */}
        <g>
          {Object.values(states).map((s) => {
            const g = GEO.states[s.id];
            const owner = view.countries[s.owner];
            const stack = stacks.get(s.id);
            const badges = stack
              ? [...stack.entries()].sort((a, b) => (a[0] === me ? -1 : b[0] === me ? 1 : b[1].length - a[1].length))
              : [];
            const r = s.isCapital ? 7.5 : 5.5;
            return (
              <g
                key={s.id}
                className={`city ${selectedState === s.id ? 'selected' : ''}`}
                data-state={s.id}
                transform={`translate(${g.x},${g.y}) scale(${markScale})`}
                onClick={clickGuard(() => onStateClick(s.id))}
              >
                <title>{stateTip(s.id)}</title>
                {battleStates.has(s.id) && <circle r={r + 9} className="battle-ring" />}
                <circle r={r} fill={owner.color} className="city-dot" />
                {s.isCapital && (
                  <text className="capital-mark" y={-r - 3}>
                    ★
                  </text>
                )}
                {showLabels && (
                  <text className="state-label" y={r + 14}>
                    {s.name}
                  </text>
                )}
                {badges.slice(0, 2).map(([c, ds], i) => {
                  const country = view.countries[c];
                  const label = String(ds.length);
                  const w = 9 + label.length * 7.5;
                  return (
                    <g key={c} transform={`translate(${r + 2 + i * (w + 2)},${-r - 8})`}>
                      <rect width={w} height={15} rx={2} fill={country.color} className={`badge-rect ${c === me ? 'mine' : ''}`} />
                      <text x={w / 2} y={11.5} className="badge-text" fill={country.textColor}>
                        {label}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
        {/* 引っぱって移動命令を出している最中の矢印と行き先（動かすたびに直接書き換える） */}
        <path ref={overRef} className="drag-over" display="none" />
        <line ref={arrowRef} className="drag-arrow" markerEnd="url(#arrow)" display="none" />
      </svg>
      <div className="map-zoom">
        <button className="btn icon" onClick={() => zoomAt(1 / 1.35, vb.x + vb.w / 2, vb.y + vbH / 2)} title="拡大">
          ＋
        </button>
        <button className="btn icon" onClick={() => zoomAt(1.35, vb.x + vb.w / 2, vb.y + vbH / 2)} title="縮小">
          －
        </button>
        <button
          className="btn icon"
          onClick={() => {
            const cap = GEO.states[view.countries[me].capital];
            centerOn(cap.x, cap.y, BASE_VIEW_W);
          }}
          title="自国へ"
        >
          ⌂
        </button>
        <button className="btn icon" onClick={() => centerOn(W / 2, H / 2, maxViewW(aspect))} title="世界全体">
          ⤢
        </button>
      </div>
      <div className="map-legend">
        <span>
          <i className="lg nation" />
          国境
        </span>
        <span>
          <i className="lg front" />
          前線
        </span>
        <span>
          <i className="lg sea" />
          海上ルート
        </span>
        <span>
          <i className="lg pass" />
          海峡などを渡る陸路
        </span>
        <span>
          <i className="lg occ" />
          占領地
        </span>
        <span>★首都</span>
      </div>
    </div>
  );
}

function divSummary(ds: Division[]): string {
  const inf = ds.filter((d) => d.type === 'infantry').length;
  const tank = ds.length - inf;
  return `${DIVISION_STATS.infantry.name}${inf}${tank ? `・${DIVISION_STATS.tank.name}${tank}` : ''}`;
}
