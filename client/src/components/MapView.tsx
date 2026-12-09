import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COUNTRY_IDS, DIVISION_STATS, TERRAIN_NAME } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';
import geoJson from '../generated/geo.json';
import { atWar, isFriendly } from '../lib/game';

type Geo = {
  width: number;
  height: number;
  neutral: { name: string; d: string }[];
  neutralLabels: { text: string; x: number; y: number; size: number }[];
  seaLabels: { text: string; x: number; y: number }[];
  states: Record<string, { d: string; x: number; y: number }>;
  borders: { a: string; b: string; d: string }[];
  routes: Record<string, number[][]>;
  passes: string[];
};
const GEO = geoJson as Geo;
const W = GEO.width;
const H = GEO.height;
/** この横幅で表示しているとき、印や文字が基準の大きさになる */
const BASE_VIEW_W = 1250;
const MIN_VIEW_W = 280;

type Props = {
  view: GameView;
  edges: Edge[];
  me: CountryId;
  selectedState: string | null;
  moveTargets: Set<string>;
  onStateClick: (id: string) => void;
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

/** 一番引いたときの横幅（地図全体が縦にも横にも収まる幅） */
const maxViewW = (asp: number) => Math.max(W, H / asp) * 1.02;

function clampVb(v: ViewBox, asp: number): ViewBox {
  const w = Math.min(maxViewW(asp), Math.max(MIN_VIEW_W, v.w));
  const h = w * asp;
  const x = Math.min(W - w * 0.25, Math.max(-w * 0.75, v.x));
  const y = Math.min(H - h * 0.25, Math.max(-h * 0.75, v.y));
  return { x, y, w };
}

/** 中立国（変わらない層） */
const NeutralLayer = memo(function NeutralLayer() {
  return (
    <g className="neutral-layer">
      {GEO.neutral.map((n, i) => (
        <path key={i} d={n.d} className="neutral">
          <title>{`${n.name}（中立国・このゲームには登場しない）`}</title>
        </path>
      ))}
    </g>
  );
});

const LabelLayer = memo(function LabelLayer() {
  return (
    <g className="label-layer">
      {GEO.seaLabels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} className="sea-label">
          {l.text}
        </text>
      ))}
      {GEO.neutralLabels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} className="neutral-label" style={{ fontSize: l.size }}>
          {l.text}
        </text>
      ))}
    </g>
  );
});

export function MapView({ view, edges, me, selectedState, moveTargets, onStateClick, onBackgroundClick }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(0.52);
  const [vb, setVb] = useState<ViewBox>(() => {
    const cap = GEO.states[view.countries[me].capital];
    return clampVb({ x: cap.x - BASE_VIEW_W / 2, y: cap.y - (BASE_VIEW_W * 0.52) / 2, w: BASE_VIEW_W }, 0.52);
  });
  const drag = useRef<{ x: number; y: number; vb: ViewBox; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const vbH = vb.w * aspect;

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
    const prevent = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', prevent, { passive: false });
    return () => el.removeEventListener('wheel', prevent);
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
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, vb, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    const ctm = svgRef.current?.getScreenCTM();
    const scale = ctm ? ctm.a : 1;
    setVb(clampVb({ ...d.vb, x: d.vb.x - dx / scale, y: d.vb.y - dy / scale }, aspect));
  };
  const onPointerUp = () => {
    suppressClick.current = !!drag.current?.moved;
    drag.current = null;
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
  const markScale = Math.max(0.4, Math.min(2.6, ui));
  const showLabels = ui < 1.75;

  // 州ごとの師団（国別）
  const stacks = useMemo(() => {
    const m = new Map<string, Map<CountryId, Division[]>>();
    for (const d of Object.values(view.divisions)) {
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
    return (
      `${s.name}（${owner.name}${s.owner !== s.core ? `が占領・元は${core.name}` : ''}）\n` +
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
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vbH}`}
        preserveAspectRatio="xMidYMid slice"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
          {COUNTRY_IDS.map((c) => (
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
              <g key={s.id} onClick={clickGuard(() => onStateClick(s.id))}>
                <path d={g.d} fill={view.countries[s.owner].color} className="territory">
                  <title>{stateTip(s.id)}</title>
                </path>
                {s.owner !== s.core && <path d={g.d} fill={`url(#occ-${s.core})`} className="occupied" />}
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

        <LabelLayer />

        {/* 海上ルートと、直接は接していない州をつなぐ陸路 */}
        <g className="links">
          {edges.map((e) => {
            const key = `${e.a}|${e.b}`;
            const war = atWar(view, states[e.a].owner, states[e.b].owner);
            if (e.sea) {
              return (
                <polyline key={key} points={polyPoints(line(e.a, e.b))} className={`route ${war ? 'front' : ''}`}>
                  <title>{`海上ルート${e.name ? `「${e.name}」` : ''}：${states[e.a].name} ⇔ ${states[e.b].name}（移動に時間がかかり、攻撃力が半分）`}</title>
                </polyline>
              );
            }
            if (!PASS_SET.has(key)) return null;
            const a = GEO.states[e.a];
            const b = GEO.states[e.b];
            return (
              <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`pass ${war ? 'front' : ''}`}>
                <title>{`陸路：${states[e.a].name} ⇔ ${states[e.b].name}（中立国などをはさんでつながる道）`}</title>
              </line>
            );
          })}
          {selectedLinks.map((e) => (
            <polyline key={`sel-${e.a}-${e.b}`} points={polyPoints(line(e.a, e.b))} className="sel-link" />
          ))}
        </g>

        {/* 移動の矢印 */}
        <g>
          {arrows.map((a) => {
            const color = view.countries[a.owner].color;
            const pts = line(a.from, a.to);
            const end = pointAlong(pts, 0.94);
            const drawn = [...pts.slice(0, -1), end];
            const [px, py] = pointAlong(pts, a.progress * 0.94);
            return (
              <g key={`${a.from}>${a.to}>${a.owner}`} className={`arrow ${a.hostile ? 'hostile' : ''} ${a.owner === me ? 'mine' : ''}`}>
                <polyline points={polyPoints(drawn)} stroke={color} fill="none" markerEnd="url(#arrow)" />
                <circle cx={px} cy={py} r={4 * markScale} fill={color} className="arrow-dot" />
              </g>
            );
          })}
        </g>

        {/* 戦闘 */}
        <g>
          {view.battles.map((b) => (
            <g key={`battle-${b.stateId}`}>
              {b.fromStateIds.map((f) => (
                <polyline key={f} points={polyPoints(line(f, b.stateId))} className="battle-line" />
              ))}
            </g>
          ))}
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
          中立国などを通る道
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
