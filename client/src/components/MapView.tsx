import { useMemo, useRef, useState } from 'react';
import { DIVISION_STATS, TERRAIN_NAME } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView } from '../../../shared/types';
import { atWar, isFriendly } from '../lib/game';

const W = 2020;
const H = 1000;

type Props = {
  view: GameView;
  edges: Edge[];
  me: CountryId;
  selectedState: string | null;
  moveTargets: Set<string>;
  onStateClick: (id: string) => void;
  onBackgroundClick: () => void;
};

type ViewBox = { x: number; y: number; w: number; h: number };

const REGIONS = [
  { text: 'ヨーロッパ', x: 420, y: 880 },
  { text: 'ソ連', x: 1060, y: 380 },
  { text: 'シベリア', x: 1500, y: 150 },
  { text: '東アジア', x: 1880, y: 680 },
  { text: 'インド', x: 1210, y: 950 },
  { text: '東南アジア', x: 1620, y: 980 },
];

function radius(vp: number, capital: boolean): number {
  return capital ? 24 : 13 + Math.min(vp, 15) * 0.55;
}

export function MapView({ view, edges, me, selectedState, moveTargets, onStateClick, onBackgroundClick }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<ViewBox>({ x: 0, y: 0, w: W, h: H });
  const drag = useRef<{ x: number; y: number; vb: ViewBox; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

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
      const w = Math.min(W * 1.2, Math.max(380, v.w * factor));
      const h = (w / W) * H;
      const k = w / v.w;
      return { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h };
    });
  };

  const onWheel = (e: React.WheelEvent) => {
    const p = toSvg(e.clientX, e.clientY);
    zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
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
    setVb({ ...d.vb, x: d.vb.x - dx / scale, y: d.vb.y - dy / scale });
  };
  const onPointerUp = () => {
    suppressClick.current = !!drag.current?.moved;
    drag.current = null;
  };

  const states = view.states;

  // 州ごとの師団数（国別）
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

  const edgeByPair = useMemo(() => {
    const m = new Map<string, Edge>();
    for (const e of edges) {
      m.set(`${e.a}|${e.b}`, e);
      m.set(`${e.b}|${e.a}`, e);
    }
    return m;
  }, [edges]);

  const edgePath = (e: Edge) => {
    const a = states[e.a];
    const b = states[e.b];
    const c = curveControl(e);
    return c ? `M${a.x},${a.y} Q${c.x},${c.y} ${b.x},${b.y}` : `M${a.x},${a.y} L${b.x},${b.y}`;
  };

  // 長い航路は南へふくらませて描く（制御点）
  function curveControl(e: Edge): { x: number; y: number } | null {
    if (!e.sea || (e.length ?? 1) < 4) return null;
    const a = states[e.a];
    const b = states[e.b];
    return { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + 170 };
  }

  return (
    <div className="map-wrap">
      <svg
        ref={svgRef}
        className="map"
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
          <radialGradient id="sea" cx="50%" cy="40%" r="75%">
            <stop offset="0%" stopColor="#18202a" />
            <stop offset="100%" stopColor="#10151b" />
          </radialGradient>
        </defs>
        <rect
          x={-2000}
          y={-2000}
          width={W + 4000}
          height={H + 4000}
          fill="url(#sea)"
          onClick={() => {
            if (suppressClick.current) return;
            onBackgroundClick();
          }}
        />
        {REGIONS.map((r) => (
          <text key={r.text} x={r.x} y={r.y} className="region-label">
            {r.text}
          </text>
        ))}

        {/* 隣接線 */}
        <g>
          {edges.map((e) => {
            const front = atWar(view, states[e.a].owner, states[e.b].owner);
            return (
              <path
                key={`${e.a}-${e.b}`}
                d={edgePath(e)}
                className={`edge ${e.sea ? 'sea' : 'land'} ${front ? 'front' : ''}`}
              >
                <title>{e.sea ? `海上ルート${e.name ? `「${e.name}」` : ''}（移動に時間がかかり、攻撃力が半分）` : '陸路'}</title>
              </path>
            );
          })}
        </g>

        {/* 移動の矢印 */}
        <g>
          {arrows.map((a) => {
            const s = states[a.from];
            const t = states[a.to];
            const r = radius(t.victoryPoints, t.isCapital) + 4;
            const color = view.countries[a.owner].color;
            const edge = edgeByPair.get(`${a.from}|${a.to}`);
            const c = edge ? curveControl(edge) : null;
            let d: string;
            let px: number;
            let py: number;
            if (c) {
              // 2次ベジェ上の位置（終点は州の円の手前で止める）
              const at = (u: number) => ({
                x: (1 - u) * (1 - u) * s.x + 2 * (1 - u) * u * c.x + u * u * t.x,
                y: (1 - u) * (1 - u) * s.y + 2 * (1 - u) * u * c.y + u * u * t.y,
              });
              const end = 0.97;
              const e1 = at(end);
              const cx = s.x + (c.x - s.x) * end;
              const cy = s.y + (c.y - s.y) * end;
              d = `M${s.x},${s.y} Q${cx},${cy} ${e1.x},${e1.y}`;
              const p = at(a.progress * end);
              px = p.x;
              py = p.y;
            } else {
              const len = Math.hypot(t.x - s.x, t.y - s.y) || 1;
              const ex = t.x - ((t.x - s.x) / len) * r;
              const ey = t.y - ((t.y - s.y) / len) * r;
              d = `M${s.x},${s.y} L${ex},${ey}`;
              px = s.x + (ex - s.x) * a.progress;
              py = s.y + (ey - s.y) * a.progress;
            }
            return (
              <g key={`${a.from}>${a.to}>${a.owner}`} className={`arrow ${a.hostile ? 'hostile' : ''} ${a.owner === me ? 'mine' : ''}`}>
                <path d={d} stroke={color} fill="none" markerEnd="url(#arrow)" />
                <circle cx={px} cy={py} r={4} fill={color} />
              </g>
            );
          })}
        </g>

        {/* 戦闘 */}
        <g>
          {view.battles.map((b) => {
            const t = states[b.stateId];
            return (
              <g key={`battle-${b.stateId}`} className="battle">
                {b.fromStateIds.map((f) => {
                  const s = states[f];
                  return <line key={f} x1={s.x} y1={s.y} x2={t.x} y2={t.y} className="battle-line" />;
                })}
              </g>
            );
          })}
        </g>

        {/* 州 */}
        <g>
          {Object.values(states).map((s) => {
            const owner = view.countries[s.owner];
            const core = view.countries[s.core];
            const r = radius(s.victoryPoints, s.isCapital);
            const stack = stacks.get(s.id);
            const selected = selectedState === s.id;
            const target = moveTargets.has(s.id);
            const hostileTarget = target && atWar(view, me, s.owner);
            const badges = stack
              ? [...stack.entries()].sort((a, b) => (a[0] === me ? -1 : b[0] === me ? 1 : b[1].length - a[1].length))
              : [];
            const tip =
              `${s.name}（${owner.name}${s.owner !== s.core ? `が占領・元は${core.name}` : ''}）\n` +
              `地形 ${TERRAIN_NAME[s.terrain]}　勝利点 ${s.victoryPoints}\n` +
              `工場 民${s.civFactories}/軍${s.milFactories}（枠${s.factorySlots}）` +
              (stack ? '\n' + [...stack.entries()].map(([c, ds]) => `${view.countries[c].name} ${divSummary(ds)}`).join('\n') : '');
            return (
              <g
                key={s.id}
                className={`state ${selected ? 'selected' : ''} ${target ? 'target' : ''}`}
                transform={`translate(${s.x},${s.y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (suppressClick.current) return;
                  onStateClick(s.id);
                }}
              >
                <title>{tip}</title>
                {battleStates.has(s.id) && <circle r={r + 10} className="battle-ring" />}
                {selected && <circle r={r + 7} className="sel-ring" />}
                {target && <circle r={r + 6} className={`target-ring ${hostileTarget ? 'hostile' : ''}`} />}
                <circle r={r} fill={owner.color} className="state-dot" />
                {s.owner !== s.core && <circle r={r - 4} fill="none" stroke={core.color} strokeWidth={3} strokeDasharray="4 3" />}
                {s.terrain !== 'plain' && (
                  <text className="terrain-mark" y={4} fill={owner.textColor}>
                    {s.terrain === 'mountain' ? '▲' : '≈'}
                  </text>
                )}
                {s.isCapital && (
                  <text className="capital-mark" y={-r - 6}>
                    ★
                  </text>
                )}
                <text className="state-label" y={r + 17}>
                  {s.name}
                </text>
                {badges.slice(0, 2).map(([c, ds], i) => {
                  const country = view.countries[c];
                  const label = String(ds.length);
                  const w = 12 + label.length * 9;
                  return (
                    <g key={c} transform={`translate(${r * 0.55 + i * (w + 3)},${-r - 8})`}>
                      <rect width={w} height={19} rx={2} fill={country.color} className={`badge-rect ${c === me ? 'mine' : ''}`} />
                      <text x={w / 2} y={14} className="badge-text" fill={country.textColor}>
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
        <button className="btn icon" onClick={() => zoomAt(1 / 1.3, vb.x + vb.w / 2, vb.y + vb.h / 2)} title="拡大">
          ＋
        </button>
        <button className="btn icon" onClick={() => zoomAt(1.3, vb.x + vb.w / 2, vb.y + vb.h / 2)} title="縮小">
          －
        </button>
        <button className="btn icon" onClick={() => setVb({ x: 0, y: 0, w: W, h: H })} title="全体">
          ⤢
        </button>
      </div>
      <div className="map-legend">
        <span>
          <i className="lg land" />
          陸路
        </span>
        <span>
          <i className="lg sea" />
          海上ルート
        </span>
        <span>
          <i className="lg front" />
          前線
        </span>
        <span>▲山 ≈川 ★首都</span>
      </div>
    </div>
  );
}

function divSummary(ds: Division[]): string {
  const inf = ds.filter((d) => d.type === 'infantry').length;
  const tank = ds.length - inf;
  return `${DIVISION_STATS.infantry.name}${inf}${tank ? `・${DIVISION_STATS.tank.name}${tank}` : ''}`;
}
