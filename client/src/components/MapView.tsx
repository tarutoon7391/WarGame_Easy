import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DIVISION_STATS, TERRAIN_NAME, unitShapeOf, type UnitShape } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameView, PlayerInfo } from '../../../shared/types';
import geoJson from '../generated/geo.json';
import { atWar, isFriendly, isHidden } from '../lib/game';
import { useLineDraw } from '../lib/lineDraw';
import { usePlayers } from '../lib/players';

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
/** 最初に開いたとき・「自国へ」を押したときの横幅（州の名前が全部読める近さ） */
const HOME_VIEW_W = 660;
const MIN_VIEW_W = 200;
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
  /** 範囲選択で囲んだ四角（地図の座標。x は 0〜幅をはみ出すことがある＝東西のつなぎ目をまたいだとき） */
  onBoxSelect?: (box: { x0: number; y0: number; x1: number; y1: number }) => void;
  /** 右クリックした州（PC） */
  onStateContext?: (id: string) => void;
  /** まとめて選んだ師団のいる州（範囲選択・遠くへの移動の行き先待ち）。枠で示す */
  groupStates?: string[];
  /** 地図の上に出す「行き先の州を押してください」の帯 */
  orderHint?: OrderHint;
  /** 外のボタンから範囲選択を始める合図（数が増えるたびに範囲選択に切り替える） */
  boxRequest?: number;
  /** 州 from から州 to へ送ったときの道と日数（引っぱっている最中に地図に出す） */
  routePreview?: (from: string, to: string) => RoutePreview | null;
  /** まとめて選んだ師団が1つの州にいるとき、その州。マウスを乗せた州までの道を出す（PC） */
  hoverRouteFrom?: string | null;
  /** 自国の、行き先を命令されて動いている師団（道すじの矢印と、押せる印を出す） */
  moves?: MapMove[];
  /** 移動中の師団の印を押した */
  onPickMove?: (key: string) => void;
  /** 選んでいる移動中の師団のまとまり */
  pickedMove?: string | null;
  /** 州を押して出した移動の確認 */
  moveConfirm?: MoveConfirm;
};

export type OrderHint = { text: string; onCancel: () => void; actions?: { label: string; on: () => void; danger?: boolean; title?: string }[] };
export type RoutePreview = { path: string[]; label: string; hostile: boolean };
export type MapMove = { key: string; route: string[]; count: number; progress: number; title: string };
/** 州を押して出す移動の確認（日数と師団数を見せて、送るかどうか決めてもらう） */
export type MoveConfirm = {
  title: string;
  route: string;
  mix: string;
  n: number;
  max: number;
  path: string[];
  to: string;
  hostile: boolean;
  ok: boolean;
  onN: (n: number) => void;
  onGo: () => void;
  onCancel: () => void;
  onSelect?: () => void;
};

/** 右ボタンをこの時間押し続ける（または押したまま動かす）と、範囲選択になる。短く押して離せば今までどおり行き先へ送る */
const RIGHT_HOLD_MS = 300;

type ViewBox = { x: number; y: number; w: number };

/** 印の大きさ：近くで見ているときは画面上で同じ大きさ、引くほど少しずつ小さくする（州が多いので重ならないように） */
function markScaleFor(w: number): number {
  const ui = w / BASE_VIEW_W;
  return Math.max(0.4, Math.min(2.2, ui <= 0.8 ? ui : 0.8 * Math.pow(ui / 0.8, 0.6)));
}
/** 引くほど、小さな町の名前や印を省く（0＝全部出す … 3＝世界全体） */
function lodFor(w: number): number {
  const ui = w / BASE_VIEW_W;
  return ui <= 0.62 ? 0 : ui <= 1.15 ? 1 : ui <= 2 ? 2 : 3;
}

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
type CountryLabel = { key: string; owner: CountryId; x: number; y: number; size: number; home: boolean };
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
    out.push({ key: root, owner, x: sx / area, y: sy / area, size, home });
  }
  return out;
}

/**
 * 州の形ぜんぶを囲む四角（押した位置から州を調べるとき用）。GEO の bb は一番大きな島だけを囲むので、
 * ハワイ島のような離れた島を押しても州が見つからなかった
 */
const HIT_BB: Record<string, [number, number, number, number]> = (() => {
  const out: Record<string, [number, number, number, number]> = {};
  for (const [id, g] of Object.entries(GEO.states)) {
    const bb: [number, number, number, number] = [g.bb[0], g.bb[1], g.bb[2], g.bb[3]];
    const nums = g.d.match(/-?\d+(?:\.\d+)?/g) ?? [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = +nums[i];
      const y = +nums[i + 1];
      if (x < bb[0]) bb[0] = x;
      if (x > bb[2]) bb[2] = x;
      if (y < bb[1]) bb[1] = y;
      if (y > bb[3]) bb[3] = y;
    }
    out[id] = bb;
  }
  return out;
})();

/** 一番引いたときの横幅（地図全体が縦にも横にも収まる幅） */
const maxViewW = (asp: number) => Math.max(W, H / asp) * 1.02;

/** 東西はつながっている（地球儀のように一周する）：横の位置は 0〜地図の幅に折り返す */
const wrapX = (x: number) => ((x % W) + W) % W;

function clampVb(v: ViewBox, asp: number): ViewBox {
  const w = Math.min(maxViewW(asp), Math.max(MIN_VIEW_W, v.w));
  const h = w * asp;
  // 地図より広く引いたときは、その向きは真ん中に置く（端に寄って切れないように）。
  // 横は東西がつながっているので止めずに折り返す（右へ行き続けると日本の先にアメリカが出る）
  const x = w >= W ? (W - w) / 2 : wrapX(v.x);
  const y = h >= H ? (H - h) / 2 : Math.min(H - h * 0.25, Math.max(-h * 0.75, v.y));
  return { x, y, w };
}

/** 画面の右端が地図の東の端を越えているか（越えていれば、地図の西側をもう1枚右につないで見せる） */
const needsCopy = (v: ViewBox) => v.w < W && v.x + v.w > W;
const WORLD_ID = 'wg-world';
const BASE_ID = 'wg-world-base';

/** viewBox を画面の枠に「slice」で合わせたときの、1単位あたりの画素と余白 */
function fitOf(v: ViewBox, aspect: number, rw: number, rh: number) {
  const vh = v.w * aspect;
  const s = Math.max(rw / v.w, rh / vh);
  return { s, ox: (rw - v.w * s) / 2, oy: (rh - vh * s) / 2 };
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

type Countries = GameView['countries'];
type States = GameView['states'];

/** 地図の塗り：国ごとの色と、同盟モードで同盟に入っていない国か（薄く塗る） */
type Paint = Record<CountryId, { fill: string; solo: boolean }>;

/** 州の領土。持ち主が変わったとき・塗り方が変わったときだけ描き直す（州が多いので毎日は描き直さない） */
const TerritoryLayer = memo(function TerritoryLayer({ states, countries, paint }: { states: States; countries: Countries; paint: Paint }) {
  return (
    <>
      {Object.values(states).map((s) => {
        const g = GEO.states[s.id];
        const p = paint[s.owner];
        return (
          <g key={s.id} data-state={s.id}>
            <path d={g.d} fill={p.fill} className={`territory ${p.solo ? 'solo' : ''}`} />
            {s.owner !== s.core && !countries[s.core].capitulated && <path d={g.d} fill={`url(#occ-${s.core})`} className="occupied" />}
          </g>
        );
      })}
    </>
  );
});

/** 地図の色分け：国ごと（ふだん）か、同盟ごと（同じ同盟の国を同じ色に） */
type ColorMode = 'nation' | 'alliance';
const COLOR_MODE_KEY = 'wg-map-color-mode';
function loadColorMode(): ColorMode {
  try {
    return localStorage.getItem(COLOR_MODE_KEY) === 'alliance' ? 'alliance' : 'nation';
  } catch {
    return 'nation';
  }
}

/** 同盟の色：盟主（最初に入った主要国、いなければ最初の国）の色 */
function factionColor(view: GameView, members: CountryId[]): string {
  const lead = members.find((m) => view.countries[m]?.major) ?? members[0];
  return view.countries[lead].color;
}

/** 州どうしの境界（同じ国＝細線、別の国＝国境、戦争中＝前線） */
const BorderLayer = memo(function BorderLayer({ states, wars }: { states: States; wars: Set<string> }) {
  return (
    <g className="borders">
      {GEO.borders.map((b) => {
        const oa = states[b.a].owner;
        const ob = states[b.b].owner;
        const cls = oa === ob ? 'b-inner' : wars.has(`${oa}|${ob}`) ? 'b-front' : 'b-nation';
        return <path key={`${b.a}|${b.b}`} d={b.d} className={`border ${cls}`} />;
      })}
    </g>
  );
});

/** 海上ルートと、直接は接していない州をつなぐ陸路（自動でつないだ近くの海上ルートは、州を選んだときだけ出す） */
const LinkLayer = memo(function LinkLayer({ edges, states, wars }: { edges: Edge[]; states: States; wars: Set<string> }) {
  return (
    <>
      {edges.map((e) => {
        const key = `${e.a}|${e.b}`;
        const war = wars.has(`${states[e.a].owner}|${states[e.b].owner}`);
        if (e.sea) {
          if (e.auto) return null;
          const pts = lineOf(e.a, e.b);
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
    </>
  );
});

type CapitalRel = 'mine' | 'ally' | 'enemy' | 'other';

type CityProps = {
  id: string;
  name: string;
  capital: boolean;
  /** 首都の星の色分け：自国＝青、同盟国＝黄、戦争中の相手＝赤、それ以外＝緑（州の持ち主で決める） */
  capitalRel: CapitalRel;
  color: string;
  /** どこまで引いても印を出すか（1＝近いときだけ … 3＝いつも）。CSS の .lod-N と組で使う */
  dotLevel: number;
  /** どこまで引いても名前を出すか（0＝近いときだけ … 2＝世界全体の手前まで） */
  labelLevel: number;
  battle: boolean;
  selected: boolean;
  /** 補給が切れている自軍・同盟軍がいる */
  cut: boolean;
  /** 補給の拠点 */
  base: boolean;
  /** 師団数の札： 色|文字色|数|自国か を ; でつないだもの */
  badges: string;
  /** 攻め込んでいる側の札（badges と同じ形）。あれば守る側と左右に分け、間に戦いの印を出す */
  fight: string;
  /** 左に出すのが攻める側か（自国・味方の側を左にする） */
  fightAtkLeft: boolean;
  /** 自国の守備の師団がいる（盾の印を出す） */
  guard: boolean;
  tip: string;
};

/** 師団の印の大きさ（横幅の半分）：歩兵は丸、戦車はひし形、独自の師団は三角 */
function unitHalf(kind: UnitShape, n: string): number {
  if (kind === 'inf') return Math.max(8, 3.5 + n.length * 3.6);
  if (kind === 'tank') return Math.max(10, 5.5 + n.length * 3.6);
  // 三角は下のほうが広いので、数字が下に収まるよう大きめにする
  return Math.max(11, 7 + n.length * 3.6);
}

/** 三角（上向き）の形。数字は下の広いところに入れる */
function trianglePath(half: number): string {
  const top = -half * 1.05;
  const bottom = half * 0.8;
  return `M0,${top}L${half},${bottom}L${-half},${bottom}Z`;
}

/** 師団の印ひとつ（中心が原点）。州の印と、移動中の師団の印で同じ形を使う */
function UnitMark({ kind, n, color, textColor, mine }: { kind: UnitShape; n: string; color: string; textColor: string; mine: boolean }) {
  const half = unitHalf(kind, n);
  return (
    <>
      {kind === 'inf' ? (
        <circle r={half} fill={color} className={`badge-rect ${mine ? 'mine' : ''}`} />
      ) : kind === 'tank' ? (
        <path d={`M0,${-half}L${half},0L0,${half}L${-half},0Z`} fill={color} className={`badge-rect ${mine ? 'mine' : ''}`} />
      ) : (
        <path d={trianglePath(half)} fill={color} className={`badge-rect ${mine ? 'mine' : ''}`} />
      )}
      <text y={kind === 'sp' ? 6 : 4} className="badge-text" fill={textColor}>
        {n}
      </text>
    </>
  );
}

/** 移動中の印の向きの矢印：進む向きの、印の前の端に三角をひとつ */
function heads(heading: number, ext: number, color: string, mine: boolean) {
  return <path transform={`rotate(${heading})`} d={`M${ext + 1},-6 l9,6 l-9,6z`} fill={color} className={`moving-tip ${mine ? 'mine' : ''}`} />;
}

/** 札の文字列（色|文字色|歩兵|戦車|独自|自国|遠い を ; でつないだもの）を、印の並びにする */
function parseBadges(badges: string) {
  const out: { kind: UnitShape; n: string; color: string; textColor: string; mine: boolean; far: boolean }[] = [];
  if (!badges) return out;
  for (const b of badges.split(';')) {
    const [color, textColor, infS, tankS, spS, mine, far] = b.split('|');
    if (infS !== '0') out.push({ kind: 'inf', n: infS, color, textColor, mine: !!mine, far: !!far });
    if (tankS !== '0') out.push({ kind: 'tank', n: tankS, color, textColor, mine: !!mine, far: !!far });
    if (spS !== '0') out.push({ kind: 'sp', n: spS, color, textColor, mine: !!mine, far: !!far });
  }
  return out;
}

/** 師団の並びを、歩兵・戦車・独自の数にする */
function shapeCounts(ds: Division[]): { inf: number; tank: number; sp: number } {
  const c = { inf: 0, tank: 0, sp: 0 };
  for (const d of ds) c[unitShapeOf(d.type)]++;
  return c;
}

/** 州の札ひとつ分の文字列 */
function badgeOf(color: string, textColor: string, ds: Division[], mine: boolean, far: boolean): string {
  const n = shapeCounts(ds);
  return `${color}|${textColor}|${n.inf}|${n.tank}|${n.sp}|${mine ? 'm' : ''}|${far ? 'f' : ''}`;
}

/** 戦いの印の幅の半分 */
const FIGHT_HALF = 11;

/** 戦っている両軍の間に出す印：交差した剣（中心が原点・幅22くらい） */
function FightIcon() {
  return (
    <g className="fight-icon">
      <g stroke="#0c0f13" strokeWidth={4.6} strokeLinecap="round">
        <path d="M-8,-9 L8,9 M8,-9 L-8,9" />
      </g>
      <g stroke="#e8edf3" strokeWidth={2.4} strokeLinecap="round">
        <path d="M-8,-9 L8,9 M8,-9 L-8,9" />
      </g>
      <g stroke="#d9a441" strokeWidth={2.4} strokeLinecap="round">
        <path d="M-9,4 L-4,9 M9,4 L4,9" />
        <path d="M-8,9 L-10,11 M8,9 L10,11" />
      </g>
    </g>
  );
}

/** 州の印（都市）・名前・師団数。中身が変わった州だけ描き直す */
const CityMark = memo(function CityMark(p: CityProps) {
  const g = GEO.states[p.id];
  const r = p.capital ? 7.5 : 5.5;
  let bx = r + 2;
  return (
    <g className={`city dl${p.dotLevel} ${p.selected ? 'selected' : ''}`} data-state={p.id} transform={`translate(${g.x},${g.y})`}>
      {p.tip && <title>{p.tip}</title>}
      <g className="ms">
      {p.battle && <circle r={r + 9} className="battle-ring" />}
      <circle r={r} fill={p.color} className="city-dot" />
      {p.base && !p.capital && <rect x={-2.2} y={-2.2} width={4.4} height={4.4} className="base-mark" />}
      {p.capital && (
        <text className={`capital-mark ${p.capitalRel}`} y={-r - 3}>
          ★
        </text>
      )}
      <text className={`state-label ll${p.labelLevel}`} y={r + 14}>
        {p.name}
      </text>
      {p.fight ? (
        (() => {
          // 戦っている州：守る側と攻める側を左右に分け、間に戦いの印を出す（自国・味方の側を左）
          const atk = parseBadges(p.fight);
          const def = parseBadges(p.badges);
          const left = p.fightAtkLeft ? atk : def;
          const right = p.fightAtkLeft ? def : atk;
          const top = Math.max(10, ...atk.concat(def).map((m) => unitHalf(m.kind, m.n)));
          // 首都は★の上に出す
          const cy = -r - 4 - top - (p.capital ? 13 : 0);
          const out: React.ReactNode[] = [];
          let lx = -FIGHT_HALF - 2;
          left.forEach((m, i) => {
            const half = unitHalf(m.kind, m.n);
            out.push(
              <g key={`l${i}`} transform={`translate(${lx - half},${cy})`} className={`unit-mark ${m.kind} ${m.far ? 'far-hide' : ''}`}>
                <UnitMark kind={m.kind} n={m.n} color={m.color} textColor={m.textColor} mine={m.mine} />
              </g>,
            );
            lx -= half * 2 + 1.5;
          });
          let rx = FIGHT_HALF + 2;
          right.forEach((m, i) => {
            const half = unitHalf(m.kind, m.n);
            out.push(
              <g key={`r${i}`} transform={`translate(${rx + half},${cy})`} className={`unit-mark ${m.kind} ${m.far ? 'far-hide' : ''}`}>
                <UnitMark kind={m.kind} n={m.n} color={m.color} textColor={m.textColor} mine={m.mine} />
              </g>,
            );
            rx += half * 2 + 1.5;
          });
          return (
            <g className="fight-group">
              {out}
              <g transform={`translate(0,${cy})`}>
                <FightIcon />
              </g>
            </g>
          );
        })()
      ) : p.badges &&
        p.badges.split(';').map((b, i) => {
          // 師団の印：歩兵は丸、戦車はひし形、独自の師団は三角（中に数）。同じ国に何種類かいれば並べる
          const [color, textColor, infS, tankS, spS, mine, far] = b.split('|');
          const marks: { kind: UnitShape; n: string }[] = [];
          if (infS !== '0') marks.push({ kind: 'inf', n: infS });
          if (tankS !== '0') marks.push({ kind: 'tank', n: tankS });
          if (spS !== '0') marks.push({ kind: 'sp', n: spS });
          return (
            <g key={i} className={far ? 'far-hide' : undefined}>
              {marks.map((m) => {
                const half = unitHalf(m.kind, m.n);
                const cx = bx + half;
                bx += half * 2 + 1.5;
                const cy = -r - 2 - half;
                return (
                  <g key={m.kind} transform={`translate(${cx},${cy})`} className={`unit-mark ${m.kind}`}>
                    <UnitMark kind={m.kind} n={m.n} color={color} textColor={textColor} mine={!!mine} />
                  </g>
                );
              })}
            </g>
          );
        })}
      {p.guard && (
        <g transform={`translate(${-r - 7},${p.cut ? 6 : 0})`} className="guard-mark">
          <title>守備の師団がいます</title>
          <path d="M0,-6.5 L5.5,-4.2 L5.5,0.8 C5.5,4 2.6,6.2 0,7.2 C-2.6,6.2 -5.5,4 -5.5,0.8 L-5.5,-4.2 Z" />
          <path className="guard-in" d="M0,-3.6 L0,4.4 M-3,-0.4 L3,-0.4" />
        </g>
      )}
      {p.cut && (
        <g transform={`translate(${-r - 9},${-r - 6})`} className="cut-mark">
          <circle r={7} />
          <text y={3.6}>!</text>
        </g>
      )}
      </g>
    </g>
  );
});

/**
 * 州の並び（道すじ）を折れ線の点にする。海上ルートは実際の航路の形をつなぐ。
 * 東西のつなぎ目をまたぐ区間は、前の点に近いほうの1枚へずらしてつなげる（nearX があれば最初の州もそちらへ寄せる）
 */
function routePoints(route: string[], nearX?: number): number[][] {
  const out: number[][] = [];
  if (route.length === 0) return out;
  const x0 = GEO.states[route[0]].x;
  const off = nearX !== undefined && Math.abs(nearX - x0) > W / 2 ? (nearX > x0 ? W : -W) : 0;
  out.push([x0 + off, GEO.states[route[0]].y]);
  for (let i = 0; i + 1 < route.length; i++) {
    const seg = lineOf(route[i], route[i + 1]);
    const ref = out[out.length - 1][0];
    const dx = Math.round((ref - seg[0][0]) / W) * W;
    for (let j = 1; j < seg.length; j++) out.push([seg[j][0] + dx, seg[j][1]]);
  }
  return out;
}

function lineOf(a: string, b: string): number[][] {
  return (
    routeFor(a, b) ?? [
      [GEO.states[a].x, GEO.states[a].y],
      [GEO.states[b].x, GEO.states[b].y],
    ]
  );
}

/** 国名（持ち主が変わると置き直す）。画面上で小さすぎる文字は出さず、大きすぎる文字は薄くする。
 *  対人戦で人が動かしている国（主要国も小国も）は、首都のあるかたまりの国名を「アメリカ（名前）」にする */
const CountryLabelLayer = memo(function CountryLabelLayer({ labels, countries, ui }: { labels: CountryLabel[]; countries: Countries; ui: number }) {
  const players = usePlayers();
  const humans = new Map<CountryId, PlayerInfo>();
  if (players.length > 1) for (const p of players) if (p.countryId) humans.set(p.countryId, p);
  return (
    <g className="country-labels">
      {labels.map((l) => {
        const human = l.home ? humans.get(l.owner) : undefined;
        const name = countries[l.owner].name;
        const text = human ? `${name}（${human.name}）` : name;
        // 名前を足した分だけ字を小さくして、国の形からはみ出しにくくする
        const base = human ? (l.size * [...name].length) / [...text].length : l.size;
        const px = base / ui;
        if (px < 3.5 && !human) return null;
        // 小さな国も読めるように、画面上で8px より小さくはしない（人が動かしている国は11px）
        const size = Math.max(base, (human ? 11 : 8) * ui);
        return (
          <text
            key={l.key}
            x={l.x}
            y={l.y}
            className={`country-label ${human ? `human ${human.connected ? '' : 'off'}` : ''}`}
            style={{ fontSize: size, strokeWidth: Math.max(1, size * (human ? 0.18 : 0.08)), opacity: px > 70 ? 0.35 : undefined }}
          >
            {text}
          </text>
        );
      })}
    </g>
  );
});

export function MapView({
  view,
  edges,
  me,
  selectedState,
  moveTargets,
  onStateClick,
  onPickOffshore,
  onBackgroundClick,
  canDragFrom,
  onDragOrder,
  onBoxSelect,
  onStateContext,
  groupStates,
  orderHint,
  boxRequest,
  routePreview,
  hoverRouteFrom,
  moves,
  onPickMove,
  pickedMove,
  moveConfirm,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // 動かない地図（州の塗り・国境・国名・道）は別の <svg> に分けて、毎日の更新で描き直さないようにする
  const baseRef = useRef<SVGSVGElement>(null);
  const baseCopyRef = useRef<SVGUseElement>(null);
  // 2枚の <svg> をまとめて、動かしている間だけ絵としてずらす
  const stageRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0.52);
  const [vb, setVb] = useState<ViewBox>(() => {
    const cap = GEO.states[view.countries[me].capital];
    return clampVb({ x: cap.x - HOME_VIEW_W / 2, y: cap.y - (HOME_VIEW_W * 0.52) / 2, w: HOME_VIEW_W }, 0.52);
  });
  // マウスが乗っている州（説明の吹き出しと、うすい強調に使う）
  const [hover, setHover] = useState<string | null>(null);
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
  // 東西のつなぎ目の右に出す、地図のもう1枚（<use>）。要るときだけ中身をつなぐ
  const copyRef = useRef<SVGUseElement>(null);
  // 範囲選択：ボタンで切り替える（PC は Shift を押しながら引っぱっても）
  const [boxMode, setBoxMode] = useState(false);
  useEffect(() => {
    if (boxRequest) setBoxMode(true);
  }, [boxRequest]);
  const box = useRef<{ x: number; y: number } | null>(null);
  const boxRef = useRef<SVGRectElement>(null);
  // 割り当てのライン：なぞっている最中の点と州
  const lineDraw = useLineDraw();
  const lineMode = !!lineDraw.active;
  const lineRec = useRef<{ pts: number[]; states: string[] } | null>(null);
  const lineRef = useRef<SVGPolylineElement>(null);
  const stateAt = (el: Element | null) => el?.closest('[data-state]')?.getAttribute('data-state') ?? null;
  /** 地図の座標 (x, y) にある州。つなぎ目の右の1枚（<use>）の上では、押した要素から州が分からないので形で調べる */
  const stateAtPoint = (px: number, py: number): string | null => {
    const svg = baseRef.current;
    if (!svg) return null;
    const x = wrapX(px);
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = py;
    for (const id of Object.keys(GEO.states)) {
      const bb = HIT_BB[id];
      if (x < bb[0] || x > bb[2] || py < bb[1] || py > bb[3]) continue;
      const el = svg.querySelector(`g[data-state="${id}"] > path.territory`) as SVGPathElement | null;
      if (el?.isPointInFill(pt)) return id;
    }
    return null;
  };
  /**
   * つなぎ目の右の1枚（<use>）では、都市の印・名前・師団数を押しても州が分からない（形の塗りしか調べられない）。
   * ホノルルのような小さな島の州は塗りがほとんどないので、印・名前・師団数のあたりを押したら その州にする
   */
  const markAtPoint = (px: number, py: number): string | null => {
    const x = wrapX(px);
    const ms = markScaleFor((live.current ?? vbRef.current).w);
    let best: string | null = null;
    let bestD = Infinity;
    for (const [id, g] of Object.entries(GEO.states)) {
      const dx = x - g.x;
      const dy = py - g.y;
      if (Math.abs(dx) > 120 * ms || Math.abs(dy) > 40 * ms) continue;
      const half = Math.max(12, (view.states[id]?.name.length ?? 0) * 6.5) * ms;
      const onMark = dx >= -13 * ms && dx <= 13 * ms && dy >= -32 * ms && dy <= 10 * ms; // 印と、その上の★
      const onBadge = dx > 0 && dx <= 60 * ms && dy >= -26 * ms && dy <= 6 * ms; // 右の師団数
      const onLabel = Math.abs(dx) <= half && dy >= 0 && dy <= 26 * ms; // 下の名前
      if (!onMark && !onBadge && !onLabel) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  };
  /** つなぎ目の右の1枚の上の州：印・名前・師団数が上に描かれているので、そちらを先に見る */
  const copyStateAt = (px: number, py: number) => markAtPoint(px, py) ?? stateAtPoint(px, py);
  const isCopy = (el: Element | null) => !!el && el === copyRef.current;
  /** 州の形は下の <svg> にあるので、上の地図の地肌・つなぎ目の1枚を指したときは位置から州を調べる */
  const isGround = (el: Element | null) => !!el && (isCopy(el) || el === svgRef.current || el.classList.contains('map-hit'));
  /** 押した・指した要素とその画面の位置から、州を決める */
  const stateFrom = (el: Element | null, clientX: number, clientY: number) => {
    if (isGround(el)) {
      const p = toSvg(clientX, clientY);
      return isCopy(el) ? copyStateAt(p.x, p.y) : stateAtPoint(p.x, p.y);
    }
    return stateAt(el);
  };
  /** 画面のその位置にある州。上に重なっているパネルや表示は無視する（引っぱっている最中用） */
  const stateUnder = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = stateFrom(el, x, y);
      if (id) return id;
    }
    return null;
  };
  /** つなぎ目の右の1枚を、要るときだけつなぐ（つないでいる間だけ描く手間が増える） */
  const syncCopy = (v: ViewBox) => {
    const el = copyRef.current;
    if (!el) return;
    const on = needsCopy(v);
    if (on === el.hasAttribute('href')) return;
    const base = baseCopyRef.current;
    if (on) {
      el.setAttribute('href', `#${WORLD_ID}`);
      base?.setAttribute('href', `#${BASE_ID}`);
    } else {
      el.removeAttribute('href');
      base?.removeAttribute('href');
    }
  };
  const endBox = () => {
    box.current = null;
    boxRef.current?.setAttribute('display', 'none');
  };
  const endLine = () => {
    lineRec.current = null;
    lineRef.current?.setAttribute('display', 'none');
  };
  const addLinePoint = (x: number, y: number) => {
    const l = lineRec.current;
    if (!l) return;
    l.pts.push(x, y);
    const id = stateAtPoint(x, y);
    if (id && l.states[l.states.length - 1] !== id && !l.states.includes(id)) l.states.push(id);
    const el = lineRef.current;
    if (el) {
      const pairs: string[] = [];
      for (let i = 0; i < l.pts.length; i += 2) pairs.push(`${l.pts[i]},${l.pts[i + 1]}`);
      el.setAttribute('points', pairs.join(' '));
      el.removeAttribute('display');
    }
  };
  // 道すじと日数の表示（引っぱっている最中・まとめて選んだ師団の行き先を選んでいる最中）
  const routeRef = useRef<SVGPolylineElement>(null);
  const routeTipRef = useRef<HTMLDivElement>(null);
  const routeKey = useRef('');
  const routeShown = useRef(false);
  const hideRoute = () => {
    routeKey.current = '';
    routeShown.current = false;
    routeRef.current?.setAttribute('display', 'none');
    if (routeTipRef.current) routeTipRef.current.style.display = 'none';
  };
  /** from から to までの道を地図に引き、日数を指の近くに出す（行き先が変わったときだけ道を探し直す） */
  const showRoute = (from: string, to: string | null, clientX: number, clientY: number, nearX?: number) => {
    const el = routeRef.current;
    const tip = routeTipRef.current;
    if (!el || !tip) return;
    const key = to ? `${from}>${to}` : '';
    if (key !== routeKey.current) {
      routeKey.current = key;
      const plan = to && routePreview ? routePreview(from, to) : null;
      routeShown.current = !!plan && plan.path.length > 0;
      if (plan && routeShown.current) {
        el.setAttribute('points', polyPoints(routePoints([from, ...plan.path], nearX)));
        el.classList.toggle('hostile', plan.hostile);
        el.removeAttribute('display');
        tip.textContent = plan.label;
        tip.classList.toggle('hostile', plan.hostile);
        tip.style.display = 'block';
      } else {
        el.setAttribute('display', 'none');
        tip.style.display = to ? 'block' : 'none';
        tip.textContent = to ? '道がありません' : '';
        tip.classList.add('hostile');
        routeShown.current = !!to;
      }
    }
    if (routeShown.current) {
      const r = wrapRef.current?.getBoundingClientRect();
      if (r) {
        // 指で隠れないように、少し上（マウスなら右下）にずらす。地図の外にははみ出さない
        const tw = tip.offsetWidth || 150;
        const px = clientX - r.left + (lastPointerTouch.current ? -tw / 2 : 16);
        const x = Math.max(4, Math.min(r.width - tw - 4, px));
        const y = Math.max(4, clientY - r.top + (lastPointerTouch.current ? -54 : 16));
        tip.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
  };
  const lastPointerTouch = useRef(false);
  useEffect(() => {
    if (!hoverRouteFrom && !order.current) hideRoute();
  }, [hoverRouteFrom]);
  const endOrder = () => {
    order.current = null;
    document.documentElement.classList.remove('order-drag');
    arrowRef.current?.setAttribute('display', 'none');
    overRef.current?.setAttribute('display', 'none');
    hideRoute();
  };
  // 右ボタンの長押し（または押したまま動かす）で範囲選択。短く押して離したら、行き先へ送る（onStateContext）
  const rdown = useRef<{ x: number; y: number; state: string | null; box: boolean; timer: number } | null>(null);
  const rightAt = useRef(-1e9);
  // 指やマウスで動かしている間の表示範囲。動かすたびに地図（9,000個ほどの部品）を描き直すと
  // スマホでは1回0.2秒ほどかかって止まって見えるので、動かしている間は描いた地図を絵として
  // ずらす・拡大するだけにして（CSS の transform）、指を離したときに一度だけ描き直す
  const live = useRef<ViewBox | null>(null);
  const frame = useRef(0);
  const vbRef = useRef<ViewBox>(vb);
  vbRef.current = vb;
  const showLive = (next: ViewBox) => {
    live.current = next;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const v = live.current;
      const stage = stageRef.current;
      const wrap = wrapRef.current;
      if (!v || !stage || !wrap) return;
      const rw = wrap.clientWidth;
      const rh = wrap.clientHeight;
      const base = vbRef.current;
      const f0 = fitOf(base, aspect, rw, rh);
      const f1 = fitOf(v, aspect, rw, rh);
      const k = f1.s / f0.s;
      const tx = f1.ox + (base.x - v.x) * f1.s - k * f0.ox;
      const ty = f1.oy + (base.y - v.y) * f1.s - k * f0.oy;
      if (!wrap.classList.contains('panning')) wrap.classList.add('panning');
      stage.style.transform = `translate(${tx}px,${ty}px) scale(${k})`;
      syncCopy(v);
    });
  };
  const clearLive = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    live.current = null;
    if (stageRef.current) stageRef.current.style.transform = '';
    wrapRef.current?.classList.remove('panning');
  };
  const commitLive = () => {
    const v = live.current;
    if (!v) return;
    const cur = vbRef.current;
    // 描き直しが済んでから絵のずれを外す（下の useLayoutEffect）。同じ位置なら描き直さないのでここで外す
    if (v.x === cur.x && v.y === cur.y && v.w === cur.w) clearLive();
    else setVb(v);
  };
  useLayoutEffect(() => {
    if (live.current) clearLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vb]);
  const wheelTimer = useRef(0);
  const vbH = vb.w * aspect;
  const shown = vb;

  // 動かし終わった・拡大縮小したあとも、つなぎ目の右の1枚を合わせる
  useLayoutEffect(() => {
    syncCopy(live.current ?? vb);
  });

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

  /** 画面の位置 → 地図の座標。動かしている最中（絵をずらしている間）も、今見えている範囲で計算する */
  const toSvg = (clientX: number, clientY: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return { x: 0, y: 0 };
    const r = wrap.getBoundingClientRect();
    const v = live.current ?? vbRef.current;
    const f = fitOf(v, aspect, r.width, r.height);
    return { x: v.x + (clientX - r.left - f.ox) / f.s, y: v.y + (clientY - r.top - f.oy) / f.s };
  };

  const zoomAt = (factor: number, cx: number, cy: number) => {
    setVb((v) => {
      const w = Math.min(maxViewW(aspect), Math.max(MIN_VIEW_W, v.w * factor));
      const k = w / v.w;
      return clampVb({ x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w }, aspect);
    });
  };
  const centerOn = (x: number, y: number, w: number) => setVb(clampVb({ x: x - w / 2, y: y - (w * aspect) / 2, w }, aspect));
  // ラインを引き始めたら、相手国との国境が見えるように寄せる
  const lineKey = lineDraw.active ? `${lineDraw.active.target}:${lineDraw.active.focus.length}` : '';
  useEffect(() => {
    const f = lineDraw.active?.focus;
    if (!f?.length) return;
    // つなぎ目をまたぐ国境（アメリカと日本など）は、近いほうの1枚にそろえる
    const ref = GEO.states[f[0]].x;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const id of f) {
      const g = GEO.states[id];
      const sx = Math.abs(g.x - ref) > W / 2 ? (g.x > ref ? -W : W) : 0;
      x0 = Math.min(x0, g.bb[0] + sx);
      y0 = Math.min(y0, g.bb[1]);
      x1 = Math.max(x1, g.bb[2] + sx);
      y1 = Math.max(y1, g.bb[3]);
    }
    const w = Math.max(x1 - x0, (y1 - y0) / aspect) * 1.25 + 80;
    centerOn((x0 + x1) / 2, (y0 + y1) / 2, Math.min(maxViewW(aspect), Math.max(MIN_VIEW_W, w)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey]);

  // ホイールも、回している間は絵の拡大だけにして、止まってから描き直す
  const onWheel = (e: React.WheelEvent) => {
    const p = toSvg(e.clientX, e.clientY);
    const v = live.current ?? vb;
    const w = Math.min(maxViewW(aspect), Math.max(MIN_VIEW_W, v.w * (e.deltaY > 0 ? 1.18 : 1 / 1.18)));
    const k = w / v.w;
    showLive(clampVb({ x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w }, aspect));
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => {
      if (!drag.current && pinch.current === null) commitLive();
    }, 180);
  };
  const pinchDist = () => {
    const [p, q] = [...pointers.current.values()];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  // 「地図から出た」（pointerleave）ではドラッグを終わらせない。iOS の Safari は、指を動かし始めて
  // 地図全体で指を受け取るように切り替えた瞬間にこの合図を出すので、ドラッグがすぐ止まってしまう。
  // 指を離した・取り消された（pointerup / pointercancel）ときだけ終わらせる
  /** 右ボタンの押し始めから範囲選択に切り替える（押したところが四角の角になる） */
  const startRightBox = () => {
    const r = rdown.current;
    if (!r || r.box) return;
    r.box = true;
    window.clearTimeout(r.timer);
    const p = toSvg(r.x, r.y);
    box.current = { x: p.x, y: p.y };
    drag.current = { x: r.x, y: r.y, vb: live.current ?? vb, moved: false };
    wrapRef.current?.classList.add('rbox');
    const el = boxRef.current;
    if (el) {
      el.setAttribute('x', String(p.x));
      el.setAttribute('y', String(p.y));
      el.setAttribute('width', '0');
      el.setAttribute('height', '0');
      el.removeAttribute('display');
    }
  };
  const onPointerDown = (e: React.PointerEvent) => {
    lastPointerTouch.current = e.pointerType !== 'mouse';
    if (e.pointerType === 'mouse' && e.button === 2) {
      rightAt.current = performance.now();
      if (drag.current || lineMode) return;
      const st = stateFrom(e.target as Element, e.clientX, e.clientY);
      if (rdown.current) window.clearTimeout(rdown.current.timer);
      rdown.current = { x: e.clientX, y: e.clientY, state: st, box: false, timer: 0 };
      if (onBoxSelect) rdown.current.timer = window.setTimeout(startRightBox, RIGHT_HOLD_MS);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // 最初の指なら前の記録を消す（離した合図を取りこぼしても、指1本をピンチと間違えないように）
    if (e.isPrimary) pointers.current.clear();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // 2本目の指が触れたらピンチ開始（ドラッグはやめる）
      pinch.current = pinchDist();
      drag.current = null;
      endOrder();
      endBox();
      endLine();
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
    down.current = { state: stateFrom(e.target as Element, e.clientX, e.clientY), t: performance.now() };
    drag.current = { x: e.clientX, y: e.clientY, vb: live.current ?? vb, moved: false };
    // 割り当てのライン：地図を動かす代わりに線を引く
    if (lineMode) {
      const p = toSvg(e.clientX, e.clientY);
      lineRec.current = { pts: [], states: [] };
      addLinePoint(p.x, p.y);
      return;
    }
    // 範囲選択：地図を動かす代わりに四角を描く
    if (onBoxSelect && (boxMode || !!lineDraw.area || (e.pointerType === 'mouse' && e.shiftKey))) {
      const p = toSvg(e.clientX, e.clientY);
      box.current = { x: p.x, y: p.y };
    }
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
      }
      pinch.current = dist;
      return;
    }
    const r = rdown.current;
    if (r && !r.box && onBoxSelect && Math.hypot(e.clientX - r.x, e.clientY - r.y) >= 5) startRightBox();
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'mouse') {
        const id = stateFrom(e.target as Element, e.clientX, e.clientY);
        if (id !== hover) setHover(id);
        if (hoverRouteFrom) showRoute(hoverRouteFrom, id && id !== hoverRouteFrom ? id : null, e.clientX, e.clientY, toSvg(e.clientX, e.clientY).x);
        else if (routeKey.current) hideRoute();
      }
      return;
    }
    // マウス：地図の外でボタンを離して戻ってきたときは、ドラッグを終わらせる
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      onPointerUp(e);
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (lineRec.current) {
      if (!d.moved) {
        d.moved = true;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      }
      const p = toSvg(e.clientX, e.clientY);
      addLinePoint(p.x, p.y);
      return;
    }
    if (box.current) {
      if (!d.moved) {
        d.moved = true;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      }
      const p = toSvg(e.clientX, e.clientY);
      const b = box.current;
      const r = boxRef.current;
      if (r) {
        r.setAttribute('x', String(Math.min(b.x, p.x)));
        r.setAttribute('y', String(Math.min(b.y, p.y)));
        r.setAttribute('width', String(Math.abs(p.x - b.x)));
        r.setAttribute('height', String(Math.abs(p.y - b.y)));
        r.removeAttribute('display');
      }
      return;
    }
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
      showRoute(o.from, o.over, e.clientX, e.clientY, p.x);
      // つなぎ目をまたいで引っぱったときは、出発の州も近いほうの1枚から引く
      const fx = Math.abs(p.x - from.x) > W / 2 ? from.x + (p.x > from.x ? W : -W) : from.x;
      const arrow = arrowRef.current;
      if (arrow) {
        arrow.setAttribute('x1', String(fx));
        arrow.setAttribute('y1', String(from.y));
        arrow.setAttribute('x2', String(p.x));
        arrow.setAttribute('y2', String(p.y));
        arrow.removeAttribute('display');
      }
      const hi = overRef.current;
      if (hi) {
        if (o.over) {
          hi.setAttribute('d', GEO.states[o.over].d);
          // つなぎ目の右の1枚の上を指しているときは、強調もそちらへずらす
          const ox = GEO.states[o.over].x;
          const sx = Math.abs(p.x - ox) > W / 2 ? (p.x > ox ? W : -W) : 0;
          if (sx) hi.setAttribute('transform', `translate(${sx},0)`);
          else hi.removeAttribute('transform');
          hi.removeAttribute('display');
        } else hi.setAttribute('display', 'none');
      }
      return;
    }
    const wrap = wrapRef.current;
    const scale = wrap ? fitOf(d.vb, aspect, wrap.clientWidth, wrap.clientHeight).s : 1;
    showLive(clampVb({ ...d.vb, x: d.vb.x - dx / scale, y: d.vb.y - dy / scale }, aspect));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const r = rdown.current;
    if (r) {
      rdown.current = null;
      window.clearTimeout(r.timer);
      wrapRef.current?.classList.remove('rbox');
      if (!r.box) {
        // 右ボタンを短く押して離した：今までどおり、その州へ送る
        if (e.type === 'pointerup' && r.state) onStateContext?.(r.state);
        return;
      }
      // 長押しの範囲選択は、下の「範囲選択の終わり」でまとめて片づける
    }
    pointers.current.delete(e.pointerId);
    if (pinch.current !== null) {
      // ピンチの終わり：残った指でそのままドラッグや州の選択にならないようにする
      if (pointers.current.size < 2) pinch.current = null;
      suppressClick.current = true;
      drag.current = null;
      commitLive();
      return;
    }
    const ln = lineRec.current;
    if (ln) {
      // ラインを引き終わった：なぞった州を渡す（押しただけなら、その州だけ）
      const moved = !!drag.current?.moved;
      endLine();
      drag.current = null;
      suppressClick.current = true;
      if (e.type === 'pointerup' && ln.states.length) lineDraw.finish(ln.states);
      else if (!moved) suppressClick.current = false;
      return;
    }
    const b = box.current;
    if (b) {
      // 範囲選択の終わり：少しでも引っぱっていれば、その四角の中の師団を選ぶ
      const moved = !!drag.current?.moved;
      const p = toSvg(e.clientX, e.clientY);
      endBox();
      drag.current = null;
      if (moved && e.type === 'pointerup') {
        suppressClick.current = true;
        setBoxMode(false);
        onBoxSelect?.({ x0: Math.min(b.x, p.x), y0: Math.min(b.y, p.y), x1: Math.max(b.x, p.x), y1: Math.max(b.y, p.y) });
      } else suppressClick.current = moved;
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
  /** つなぎ目の右の1枚を押した：形から州を調べる */
  const onCopyClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressClick.current) return;
    const p = toSvg(e.clientX, e.clientY);
    const id = copyStateAt(p.x, p.y);
    if (id) onStateClick(id);
    else onBackgroundClick();
  };
  const onContextMenu = (e: React.MouseEvent) => {
    if (!onStateContext && !onBoxSelect) return;
    e.preventDefault();
    // 右ボタンの押し離しは onPointerUp で受けている（Mac・Linux は押した瞬間、Windows は離したときにこの合図が来る）
    if (performance.now() - rightAt.current < 2000) return;
    if (!onStateContext) return;
    const id = stateFrom(e.target as Element, e.clientX, e.clientY);
    if (id) onStateContext(id);
  };

  const states = view.states;
  // 下の地図（塗り・国境・道・国名）は、州の持ち主が変わったときだけ描き直す。
  // 工場の数など毎日のように変わる値で、9,000個近い部品を毎回比べ直さないように
  const ownKey = Object.values(states)
    .map((s) => s.owner + s.core)
    .join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mapStates = useMemo(() => states, [ownKey]);
  const ui = vb.w / BASE_VIEW_W; // 拡大率（1 = 基準）
  // 国の色・名前・降伏は、降伏が起きたときだけ変わる（毎日変わる数字は地図では使わない）
  const polKey = Object.values(view.countries)
    .map((c) => (c.capitulated ? '1' : '0'))
    .join('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const countries = useMemo(() => view.countries, [polKey]);
  const wars = useMemo(() => {
    const set = new Set<string>();
    for (const w of view.wars) {
      set.add(`${w.a}|${w.b}`);
      set.add(`${w.b}|${w.a}`);
    }
    return set;
  }, [view.wars]);
  // 赤い前線にする戦争：自国か同盟国が関わっている戦争だけ（ほかの国どうしの戦争は、ふつうの国境で出す）
  const sideKey = view.countries[me]?.faction ?? '';
  const frontWars = useMemo(() => {
    const set = new Set<string>();
    for (const w of view.wars) {
      if (!isFriendly(view, me, w.a) && !isFriendly(view, me, w.b)) continue;
      set.add(`${w.a}|${w.b}`);
      set.add(`${w.b}|${w.a}`);
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.wars, me, sideKey, view.factions]);
  const [colorMode, setColorMode] = useState<ColorMode>(loadColorMode);
  const allianceMode = colorMode === 'alliance' && view.alliances;
  const toggleColorMode = () => {
    const next: ColorMode = colorMode === 'alliance' ? 'nation' : 'alliance';
    setColorMode(next);
    try {
      localStorage.setItem(COLOR_MODE_KEY, next);
    } catch {
      // 保存できなくても切り替えはできる
    }
  };
  // 同盟の顔ぶれ（変わったときだけ塗り直す）
  const factionKey = view.factions.map((f) => `${f.id}:${f.members.join(',')}`).join('|');
  const paint = useMemo(() => {
    const out: Paint = {};
    for (const [id, c] of Object.entries(countries)) out[id] = { fill: c.color, solo: false };
    if (!allianceMode) return out;
    for (const id of Object.keys(out)) out[id].solo = true;
    for (const f of view.factions) {
      if (f.members.length === 0) continue;
      const fill = factionColor(view, f.members);
      for (const m of f.members) if (out[m]) out[m] = { fill, solo: false };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries, allianceMode, factionKey]);
  // 持ち主が変わったときだけ国名の位置を計算し直す
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const labels = useMemo(() => countryLabels(view), [mapStates, countries]);
  // 占領地（持ち主が戦争中に取った州）の斜線。降伏した国の州（併合地）には付けない
  const occupiedCores = useMemo(() => {
    const set = new Set<CountryId>();
    for (const s of Object.values(mapStates)) if (s.owner !== s.core && !countries[s.core].capitulated) set.add(s.core);
    return [...set].sort();
  }, [mapStates, countries]);
  const markScale = markScaleFor(shown.w);
  const lod = lodFor(shown.w);

  // 州ごとの師団（国別）
  const stacks = useMemo(() => {
    const m = new Map<string, Map<CountryId, Division[]>>();
    for (const d of Object.values(view.divisions)) {
      if (d.afloat) continue; // 沖にいる師団は、相手の州の沖に別の印で出す
      if (d.moveTo && !d.attacking) continue; // 移動中の師団は、矢印の上に同じ形の印で出す
      if (d.attacking) continue; // 攻撃中の師団は、攻め込んでいる州の上に相手と並べて出す
      if (!m.has(d.stateId)) m.set(d.stateId, new Map());
      const byOwner = m.get(d.stateId)!;
      if (!byOwner.has(d.owner)) byOwner.set(d.owner, []);
      byOwner.get(d.owner)!.push(d);
    }
    return m;
  }, [view.divisions]);

  // 自国の守備の師団がいる州
  const guarded = useMemo(() => {
    const m = new Set<string>();
    for (const d of Object.values(view.divisions)) if (d.owner === me && d.garrison && d.stateId === d.garrison && !d.afloat) m.add(d.stateId);
    return m;
  }, [view.divisions, me]);

  // 攻撃中の師団（陸から攻め込んでいるもの）：攻め込んでいる州 → 国 → 師団
  const attackers = useMemo(() => {
    const m = new Map<string, Map<CountryId, Division[]>>();
    for (const d of Object.values(view.divisions)) {
      if (d.afloat || !d.attacking) continue;
      if (!m.has(d.attacking)) m.set(d.attacking, new Map());
      const byOwner = m.get(d.attacking)!;
      if (!byOwner.has(d.owner)) byOwner.set(d.owner, []);
      byOwner.get(d.owner)!.push(d);
    }
    return m;
  }, [view.divisions]);

  // 移動中の矢印（出発州→行き先州、国ごと）
  const arrows = useMemo(() => {
    const m = new Map<string, { from: string; to: string; owner: CountryId; count: number; inf: number; sp: number; progress: number; hostile: boolean }>();
    for (const d of Object.values(view.divisions)) {
      if (!d.moveTo || d.attacking) continue;
      const key = `${d.stateId}>${d.moveTo}>${d.owner}`;
      const hostile = !isFriendly(view, d.owner, states[d.moveTo].owner);
      const prog = d.moveDaysTotal > 0 ? Math.max(0, Math.min(1, 1 - d.moveDaysLeft / d.moveDaysTotal)) : 0;
      const shape = unitShapeOf(d.type);
      const inf = shape === 'inf' ? 1 : 0;
      const sp = shape === 'sp' ? 1 : 0;
      const a = m.get(key);
      if (a) {
        a.count++;
        a.inf += inf;
        a.sp += sp;
        a.progress = Math.max(a.progress, prog);
      } else m.set(key, { from: d.stateId, to: d.moveTo, owner: d.owner, count: 1, inf, sp, progress: prog, hostile });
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
  // 補給が切れている師団のいる州（自国・同盟国のぶんだけ印を出す）
  const cutStates = useMemo(() => {
    const set = new Set<string>();
    for (const d of Object.values(view.divisions)) {
      if (d.unsupplied > 0 && !d.afloat && isFriendly(view, me, d.owner)) set.add(d.stateId);
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.divisions, me]);
  const baseSet = useMemo(() => new Set(Object.values(view.supplyBases).flat()), [view.supplyBases]);
  // 選んだ州から出る海上ルート・中立国をまたぐ道を強調（接している隣の州は移動先の枠で分かる）
  const selectedLinks = selectedState
    ? edges.filter((e) => (e.a === selectedState || e.b === selectedState) && (e.sea || PASS_SET.has(`${e.a}|${e.b}`)))
    : [];
  const line = lineOf;

  const stateTip = (id: string) => {
    const s = states[id];
    const owner = view.countries[s.owner];
    const core = view.countries[s.core];
    const stack = stacks.get(id);
    const note = s.owner === s.core ? '' : core.capitulated ? `領・元は${core.name}` : `が占領・元は${core.name}`;
    return (
      `${s.name}（${owner.name}${note}）\n` +
      `地形 ${TERRAIN_NAME[s.terrain]}　勝利点 ${s.victoryPoints}\n` +
      (isHidden(view, s.owner) ? `工場 ？（枠${s.factorySlots}）` : `工場 民${s.civFactories}/軍${s.milFactories}（枠${s.factorySlots}）`) +
      (baseSet.has(id) ? '\n補給の拠点' : '') +
      (stack ? '\n' + [...stack.entries()].map(([c, ds]) => `${view.countries[c].name} ${divSummary(ds)}`).join('\n') : '') +
      (attackers.has(id)
        ? '\n攻め込んでいる：' + [...attackers.get(id)!.entries()].map(([c, ds]) => `${view.countries[c].name} ${divSummary(ds)}`).join('、')
        : '') +
      (cutStates.has(id) ? '\n補給が切れている師団がいます' : '')
    );
  };
  const hoverTip = hover && states[hover] ? stateTip(hover) : '';
  /** 州（領土・印）を押した。部品ごとに押したときの処理を持たせず、ここでまとめて受ける */
  const onStateLayerClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressClick.current) return;
    const id = stateAt(e.target as Element);
    if (id) onStateClick(id);
  };
  /** 自分に関係のある国（自国・同盟国・戦争相手）。世界全体まで引いたときは、関係のある国の師団だけ出す */
  const related = (c: CountryId) => isFriendly(view, me, c) || wars.has(`${me}|${c}`);

  return (
    <div className={`map-wrap ${boxMode || lineMode || lineDraw.area ? 'box-mode' : ''} ${lineMode ? 'line-mode' : ''} ${orderHint ? 'picking' : ''}`} ref={wrapRef}>
      <div className="map-clip">
      <div className="map-stage" ref={stageRef} style={{ '--ms': markScale } as React.CSSProperties}>
      {/* 動かない地図：州の塗り・国境・海と国の名前・道。持ち主や戦争が変わったときだけ描き直す */}
      <svg
        ref={baseRef}
        className={`map map-base lod-${lod}`}
        viewBox={`${shown.x} ${shown.y} ${shown.w} ${shown.w * aspect}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          {occupiedCores.map((c) => (
            <pattern key={c} id={`occ-${c}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="3.6" height="9" fill={paint[c].fill} />
            </pattern>
          ))}
        </defs>
        <rect x={-W} y={-H} width={W * 4} height={H * 3} className="sea" />
        <g id={BASE_ID}>
          <NeutralLayer />
          <g className="territories">
            <TerritoryLayer states={mapStates} countries={countries} paint={paint} />
          </g>
          <BorderLayer states={mapStates} wars={frontWars} />
          <SeaLabelLayer />
          <CountryLabelLayer labels={labels} countries={countries} ui={ui} />
          <g className="links">
            <LinkLayer edges={edges} states={mapStates} wars={frontWars} />
          </g>
        </g>
        <use ref={baseCopyRef} x={W} className="world-copy" />
      </svg>
      <svg
        ref={svgRef}
        className={`map map-front lod-${lod}`}
        onContextMenu={onContextMenu}
        viewBox={`${shown.x} ${shown.y} ${shown.w} ${shown.w * aspect}`}
        preserveAspectRatio="xMidYMid slice"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (hover) setHover(null);
          if (!order.current && routeKey.current) hideRoute();
        }}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
        </defs>
        {/* 地肌：押した位置から州を調べる（州の形は下の地図にある） */}
        <rect x={-W} y={-H} width={W * 4} height={H * 3} className="map-hit" onClick={onCopyClick} />
        {/* 地図の1枚分（東西のつなぎ目の右に、同じものを <use> でもう1枚つなぐ） */}
        <g id={WORLD_ID}>
        {/* マウスが乗っている州：うすく明るくして、説明を出す */}
        {hover && states[hover] && (
          <g className="hover-layer" onClick={onStateLayerClick}>
            <path d={GEO.states[hover].d} className="hover-shape" data-state={hover}>
              <title>{hoverTip}</title>
            </path>
          </g>
        )}

        {/* 選択中・移動先 */}
        {selectedState && <path d={GEO.states[selectedState].d} className="sel-outline" />}
        {groupStates?.map((id) => <path key={`g-${id}`} d={GEO.states[id].d} className="group-outline" />)}
        {lineDraw.active?.focus.map((id) => <path key={`lf-${id}`} d={GEO.states[id].d} className="line-focus" />)}
        {lineDraw.shown?.map((id) => <path key={`l-${id}`} d={GEO.states[id].d} className="line-pick" />)}
        {[...moveTargets].map((id) => (
          <path key={`t-${id}`} d={GEO.states[id].d} className={`target-outline ${atWar(view, me, states[id].owner) ? 'hostile' : ''}`} />
        ))}

        <g className="links">
          {selectedLinks.map((e) => {
            const pts = line(e.a, e.b);
            return wrapShifts(pts).map((dx) => (
              <polyline key={`sel-${e.a}-${e.b}@${dx}`} points={polyPoints(pts)} transform={shift(dx)} className="sel-link" />
            ));
          })}
        </g>

        {/* 確認中の移動の道すじ */}
        {moveConfirm &&
          moveConfirm.path.length > 1 &&
          wrapShifts(routePoints(moveConfirm.path)).map((dx) => (
            <polyline
              key={`mc@${dx}`}
              points={polyPoints(routePoints(moveConfirm.path))}
              transform={shift(dx)}
              className={`route-preview confirm ${moveConfirm.hostile ? 'hostile' : ''}`}
              markerEnd="url(#arrow)"
            />
          ))}
        {/* 自国の師団が向かっている行き先（遠くまで命令したとき）：通る道すじの矢印と、押すと止めたり行き先を変えたりできる印 */}
        {moves && (
          <g className="my-moves">
            {moves.map((mv) => {
              const pts = routePoints(mv.route);
              if (pts.length < 2) return null;
              const end = pts[pts.length - 1];
              const picked = pickedMove === mv.key || (!!pickedMove && pickedMove === `leg:${mv.route[0]}>${mv.route[1]}`);
              return wrapShifts(pts).map((dx) => (
                <g key={`mv-${mv.key}@${dx}`} transform={shift(dx)} className={`my-move ${picked ? 'picked' : ''}`}>
                  <polyline points={polyPoints(pts)} className="my-move-line" markerEnd="url(#arrow)" />
                  {/* 道すじそのものも押せる（まだ出発していない師団は、ここを押して行き先を変える） */}
                  <polyline
                    points={polyPoints(pts)}
                    className="my-move-hitline"
                    onClick={onPickMove ? clickGuard(() => onPickMove(mv.key)) : undefined}
                  >
                    <title>{mv.title}</title>
                  </polyline>
                  <circle cx={end[0]} cy={end[1]} r={6 * markScale} className="my-move-goal" />
                </g>
              ));
            })}
          </g>
        )}
        <g>
          {!moves && goalLines.map((gl) => {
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

        {/* 移動の矢印（世界全体まで引いたときは、関係のある国のぶんだけ） */}
        <g>
          {arrows.map((a) => {
            const color = countries[a.owner].color;
            const pts = line(a.from, a.to);
            const end = pointAlong(pts, 0.94);
            const drawn = [...pts.slice(0, -1), end];
            return wrapShifts(pts).map((dx) => (
              <g
                key={`${a.from}>${a.to}>${a.owner}@${dx}`}
                transform={shift(dx)}
                className={`arrow ${a.hostile ? 'hostile' : ''} ${a.owner === me ? 'mine' : ''} ${related(a.owner) ? '' : 'far-hide'}`}
              >
                <polyline points={polyPoints(drawn)} stroke={color} fill="none" markerEnd="url(#arrow)" />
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
            const c = countries[h.owner];
            return wrapShifts(pts).map((dx) => (
              <g key={`halt-${h.from}>${h.to}>${h.owner}@${dx}`} transform={`${dx ? `translate(${dx},0) ` : ''}translate(${x},${y})`} className={`halt-mark ${related(h.owner) ? '' : 'far-hide'}`}>
                <title>{`${c.name} ${h.count}師団：${states[h.to].name}への攻撃に失敗し、手前で立て直し中`}</title>
                <g className="ms">
                  <circle r={8} fill={c.color} />
                  <rect x={-3.4} y={-3.6} width={2.4} height={7.2} fill={c.textColor} />
                  <rect x={1} y={-3.6} width={2.4} height={7.2} fill={c.textColor} />
                </g>
              </g>
            ));
          })}
        </g>

        {/* 沖にいる師団（上陸戦の最中・沖で待機・帰還中） */}
        <g>
          {offshoreGroups.map((o) => {
            const pts = line(o.from, o.to);
            const [x, y] = pointAlong(pts, 0.86 * (1 - o.back));
            const c = countries[o.owner];
            const label = String(o.count);
            const w = 11 + label.length * 7.5;
            const mine = o.owner === me;
            const tip = `${c.name} ${o.count}師団：${states[o.to].name}の沖${o.back > 0 ? `から${states[o.from].name}へ帰還中` : o.fighting ? 'で上陸戦' : 'で待機（上陸に失敗）'}`;
            return wrapShifts(pts).map((dx) => (
              <g
                key={`off-${o.from}>${o.to}>${o.owner}@${dx}`}
                transform={`${dx ? `translate(${dx},0) ` : ''}translate(${x},${y})`}
                className={`offshore-mark ${mine ? 'mine' : ''} ${selectedState === o.from && mine ? 'near' : ''}`}
                onClick={mine && onPickOffshore ? clickGuard(() => onPickOffshore(o.from, o.to)) : undefined}
              >
                <title>{tip}</title>
                <g className="ms">
                  <rect x={-w / 2} y={-9} width={w} height={17} rx={8.5} fill={c.color} className="offshore-rect" />
                  <text y={4} className="badge-text" fill={c.textColor}>
                    {label}
                  </text>
                  <path d={`M${-w / 2 + 2},13 q3,-4 6,0 t6,0 t6,0`} className="offshore-wave" />
                </g>
              </g>
            ));
          })}
        </g>

        {/* 州の印（都市）・名前・師団数 */}
        <g onClick={onStateLayerClick}>
          {Object.values(states).map((s) => {
            const stack = stacks.get(s.id);
            let badges = '';
            let relatedHere = false;
            if (stack) {
              const list = [...stack.entries()].sort((a, b) => (a[0] === me ? -1 : b[0] === me ? 1 : b[1].length - a[1].length)).slice(0, 2);
              badges = list
                .map(([c, ds]) => {
                  const rel = related(c);
                  if (rel) relatedHere = true;
                  return badgeOf(countries[c].color, countries[c].textColor, ds, c === me, !rel);
                })
                .join(';');
            }
            // 攻め込んでいる側（多い国から2つまで）。自国・味方が攻めていれば左に出す
            const atk = attackers.get(s.id);
            let fight = '';
            let fightAtkLeft = false;
            if (atk) {
              const list = [...atk.entries()].sort((a, b) => (a[0] === me ? -1 : b[0] === me ? 1 : b[1].length - a[1].length)).slice(0, 2);
              fight = list
                .map(([c, ds]) => {
                  const rel = related(c);
                  if (rel) relatedHere = true;
                  return badgeOf(countries[c].color, countries[c].textColor, ds, c === me, !rel);
                })
                .join(';');
              fightAtkLeft = isFriendly(view, me, list[0][0]);
            }
            const selected = selectedState === s.id;
            const battle = battleStates.has(s.id) || !!atk;
            const important = s.isCapital || selected;
            const vp = s.victoryPoints;
            return (
              <CityMark
                key={s.id}
                id={s.id}
                name={s.name}
                capital={s.isCapital}
                capitalRel={s.owner === me ? 'mine' : isFriendly(view, me, s.owner) ? 'ally' : wars.has(`${me}|${s.owner}`) ? 'enemy' : 'other'}
                color={countries[s.owner].color}
                dotLevel={important || battle || relatedHere || vp >= 8 ? 3 : vp >= 2 || badges ? 2 : 1}
                labelLevel={important || vp >= 8 ? 2 : vp >= 3 ? 1 : 0}
                battle={battle}
                selected={selected}
                cut={cutStates.has(s.id)}
                base={baseSet.has(s.id)}
                badges={badges}
                fight={fight}
                fightAtkLeft={fightAtkLeft}
                guard={guarded.has(s.id)}
                tip={hover === s.id ? hoverTip : ''}
              />
            );
          })}
        </g>

        {/* 移動中の師団：州にいる師団と同じ丸（歩兵）・ひし形（戦車）・三角（独自の師団）の印を、矢印の上の今いるあたりに出す。
            自国の印は押すと、行き先を変える・戻す */}
        <g className="moving-marks">
          {arrows.map((a) => {
            const c = countries[a.owner];
            const pts = line(a.from, a.to);
            const mine = a.owner === me;
            const marks: { kind: UnitShape; n: string }[] = [];
            const tank = a.count - a.inf - a.sp;
            if (a.inf > 0) marks.push({ kind: 'inf', n: String(a.inf) });
            if (tank > 0) marks.push({ kind: 'tank', n: String(tank) });
            if (a.sp > 0) marks.push({ kind: 'sp', n: String(a.sp) });
            const halves = marks.map((m) => unitHalf(m.kind, m.n));
            const total = halves.reduce((t, h) => t + h * 2, 0) + (marks.length - 1) * 1.5;
            // 出発・行き先の州の点に重ならない範囲で、進んだぶんだけ前へ（短い区間ではまんなか）
            let len = 0;
            for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            const gap = len > 0 ? ((total / 2 + 10) * markScale) / len : 0.5;
            const at = gap >= 0.5 ? 0.5 : Math.min(1 - gap, Math.max(gap, a.progress));
            const [px, py] = pointAlong(pts, at);
            const [qx, qy] = pointAlong(pts, Math.min(1, at + 0.05));
            const heading = (Math.atan2(qy - py, qx - px) * 180) / Math.PI;
            // 向きの方向に見た印の端までの長さ（横に2つ並ぶときは横に長い）
            const rad = (heading * Math.PI) / 180;
            const ext = Math.abs(Math.cos(rad)) * (total / 2) + Math.abs(Math.sin(rad)) * Math.max(...halves);
            const legKey = `leg:${a.from}>${a.to}`;
            const picked = mine && !!pickedMove && (pickedMove === legKey || pickedMove.startsWith(`${a.from}>${a.to}>`));
            let bx = -total / 2;
            const tip = `${c.name} ${a.count}師団：${states[a.from].name}から${states[a.to].name}へ${a.hostile ? '進軍' : '移動'}中${mine && onPickMove ? '（押すと行き先を変える・戻す）' : ''}`;
            const click = mine && onPickMove ? clickGuard(() => onPickMove(legKey)) : undefined;
            return wrapShifts(pts).map((dx) => (
              <g
                key={`mvm-${a.from}>${a.to}>${a.owner}@${dx}`}
                transform={`${dx ? `translate(${dx},0) ` : ''}translate(${px},${py})`}
                className={`moving-mark ${mine ? 'mine' : ''} ${picked ? 'picked' : ''} ${related(a.owner) ? '' : 'far-hide'}`}
                onClick={click}
                role={click ? 'button' : undefined}
                aria-label={click ? tip : undefined}
              >
                <title>{tip}</title>
                <g className="ms">
                  {click && <circle r={total / 2 + 3} className="moving-hit" />}
                  {marks.map((m, i) => {
                    const cx = bx + halves[i];
                    bx += halves[i] * 2 + 1.5;
                    return (
                      <g key={m.kind} transform={`translate(${cx},0)`} className={`unit-mark ${m.kind}`}>
                        <UnitMark kind={m.kind} n={m.n} color={c.color} textColor={c.textColor} mine={mine} />
                      </g>
                    );
                  })}
                  {heads(heading, ext, c.color, mine)}
                </g>
              </g>
            ));
          })}
        </g>
        </g>
        <use ref={copyRef} x={W} className="world-copy" onClick={onCopyClick} />
        {/* 引っぱって移動命令を出している最中の矢印と行き先（動かすたびに直接書き換える） */}
        <rect ref={boxRef} className="box-select" display="none" />
        <polyline ref={lineRef} className="line-draw" display="none" />
        <path ref={overRef} className="drag-over" display="none" />
        <polyline ref={routeRef} className="route-preview" display="none" />
        <line ref={arrowRef} className="drag-arrow" markerEnd="url(#arrow)" display="none" />
      </svg>
      </div>
      </div>
      <div ref={routeTipRef} className="route-tip" role="status" aria-live="polite" style={{ display: 'none' }} />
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
            centerOn(cap.x, cap.y, HOME_VIEW_W);
          }}
          title="自国へ"
        >
          ⌂
        </button>
        <button className="btn icon" onClick={() => centerOn(W / 2, H / 2, maxViewW(aspect))} title="世界全体">
          ⤢
        </button>
        {onBoxSelect && (
          <button
            className={`btn icon map-mode ${boxMode ? 'on' : ''}`}
            onClick={() => setBoxMode(!boxMode)}
            aria-pressed={boxMode}
            title="範囲選択：地図を引っぱって四角で囲むと、中の自国の師団をまとめて選びます（PCは Shift を押しながら引っぱっても）"
          >
            範囲
          </button>
        )}
        {view.alliances && (
          <button
            className={`btn icon map-mode ${allianceMode ? 'on' : ''}`}
            onClick={toggleColorMode}
            aria-pressed={allianceMode}
            title={allianceMode ? '国ごとの色に戻す' : '同盟モード：同じ同盟の国を同じ色で塗る'}
          >
            同盟
          </button>
        )}
      </div>
      {moveConfirm && !lineMode && (
        <div className={`map-move-confirm ${moveConfirm.hostile ? 'hostile' : ''}`} role="dialog" aria-label="移動の確認">
          <div className="mmc-title">{moveConfirm.title}</div>
          <div className="mmc-route">{moveConfirm.route}</div>
          <div className="mmc-count">
            <button className="btn sm" onClick={() => moveConfirm.onN(moveConfirm.n - 1)} disabled={moveConfirm.n <= 1} aria-label="1師団へらす">
              −
            </button>
            <b>{moveConfirm.n}</b>
            <span className="mmc-of">/{moveConfirm.max}師団</span>
            <button className="btn sm" onClick={() => moveConfirm.onN(moveConfirm.n + 1)} disabled={moveConfirm.n >= moveConfirm.max} aria-label="1師団ふやす">
              ＋
            </button>
            {moveConfirm.mix && <span className="mmc-mix">{moveConfirm.mix}</span>}
          </div>
          <div className="mmc-actions">
            <button className="btn primary mmc-go" onClick={moveConfirm.onGo} disabled={!moveConfirm.ok}>
              {moveConfirm.hostile ? '進軍する' : '移動する'}
            </button>
            {moveConfirm.onSelect && (
              <button className="btn sm" onClick={moveConfirm.onSelect} title="送らずに、押した州を選び直す">
                この州を選ぶ
              </button>
            )}
            <button className="btn sm" onClick={moveConfirm.onCancel}>
              やめる
            </button>
          </div>
        </div>
      )}
      {orderHint && !lineMode && !moveConfirm && (
        <div className="map-order-hint" role="status">
          <span>{orderHint.text}</span>
          {orderHint.actions?.map((a) => (
            <button key={a.label} className={`btn sm ${a.danger ? 'danger' : ''}`} onClick={a.on} title={a.title}>
              {a.label}
            </button>
          ))}
          <button className="btn sm" onClick={orderHint.onCancel}>
            やめる
          </button>
        </div>
      )}
      {lineMode && (
        <div className="map-order-hint line-hint" role="status">
          <span>国境をなぞってラインを引いてください（指2本で拡大縮小）</span>
          <button className="btn sm" onClick={() => lineDraw.finish(null)}>
            やめる
          </button>
        </div>
      )}
      {lineDraw.area && !lineMode && (
        <div className="map-order-hint" role="status">
          <span>
            {countries[lineDraw.area.target]?.name}
            {lineDraw.area.kind === 'offensive' ? 'への攻勢に使う' : 'の国境へ割り当てる'}師団を、地図を引っぱって四角で囲んでください（中の自国の師団を全部）
          </span>
          <button className="btn sm" onClick={lineDraw.endArea}>
            やめる
          </button>
        </div>
      )}
      {boxMode && !orderHint && !lineMode && !lineDraw.area && (
        <div className="map-order-hint" role="status">
          <span>地図を引っぱって、師団を四角で囲んでください</span>
          <button className="btn sm" onClick={() => setBoxMode(false)}>
            やめる
          </button>
        </div>
      )}
      {allianceMode && (
        <div className="map-factions">
          {view.factions.filter((f) => f.members.length > 0).length === 0 ? (
            <span>同盟はまだありません</span>
          ) : (
            view.factions
              .filter((f) => f.members.length > 0)
              .map((f) => (
                <span key={f.id}>
                  <i className="lg" style={{ background: factionColor(view, f.members) }} />
                  {f.name}（{f.members.length}か国）
                </span>
              ))
          )}
        </div>
      )}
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
        <span>
          首都 <b className="cap-lg mine">★</b>自国 <b className="cap-lg ally">★</b>同盟 <b className="cap-lg enemy">★</b>敵 <b className="cap-lg other">★</b>ほか
        </span>
        <span>
          <i className="lg unit-inf" />
          歩兵
        </span>
        <span>
          <i className="lg unit-tank" />
          戦車
        </span>
        <span>
          <i className="lg unit-sp" />
          独自の師団
        </span>
        <span>
          <i className="lg cut" />
          補給切れ
        </span>
      </div>
    </div>
  );
}

function divSummary(ds: Division[]): string {
  const n = shapeCounts(ds);
  return `${DIVISION_STATS.infantry.name}${n.inf}${n.tank ? `・${DIVISION_STATS.tank.name}${n.tank}` : ''}${n.sp ? `・独自${n.sp}` : ''}`;
}
