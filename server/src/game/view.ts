// 国ごとに見せる情報を作る。送信は必ずここを通す。
// 同盟国以外の国の数字（師団数・工場数・人的資源・生産）は送らず、5段階の目安（intel）だけ送る。
// 地図の師団は、自国・同盟国のものと、自国・同盟国の州と陸で接している州にいる相手の師団だけ送る。
// AI はサーバーの GameState をそのまま見るので、ここで絞っても AI の判断は変わらない。
import { BALANCE, END_DAY, SPEED_OPTIONS, START_DATE } from '../../../shared/constants';
import { isoToDay } from '../../../shared/dates';
import { intelLevel, type Intel } from '../../../shared/intel';
import type { CountryId, Division, Edge, GameState, GameView, StaticData } from '../../../shared/types';
import { loadGameData } from '../data';
import { captureFactories, majorCaptureBase, majorCaptureFactories } from '../../../shared/captureBonus';
import { factoryTotals, isFriendly } from './helpers';

/** 陸でつながる隣の州（海上ルートは入れない）。edges の配列ごとに1度だけ作る */
const landCache = new WeakMap<Edge[], Map<string, string[]>>();
function landNeighbors(edges: Edge[]): Map<string, string[]> {
  let m = landCache.get(edges);
  if (m) return m;
  m = new Map();
  for (const e of edges) {
    if (e.sea) continue;
    if (!m.has(e.a)) m.set(e.a, []);
    if (!m.has(e.b)) m.set(e.b, []);
    m.get(e.a)!.push(e.b);
    m.get(e.b)!.push(e.a);
  }
  landCache.set(edges, m);
  return m;
}

/** 数字を隠さず全部見せるか（viewer なし・ゲーム終了後・自国が降伏して観戦しているとき） */
export function seesEverything(state: GameState, viewer: CountryId | null): boolean {
  return viewer === null || !state.countries[viewer] || state.gameOver !== null || state.countries[viewer].capitulated;
}

/** 同盟国以外の国の5段階の目安 */
export function intelOf(state: GameState, c: CountryId): Intel {
  return intelOfAll(state, new Set([c]))[c];
}

/**
 * いくつもの国の目安をまとめて作る。国ごとに全部の州・師団を数え直すと遅いので、1回ずつ見て数える。
 * 工場は factoryTotals と同じ数え方（貸し借りがある国だけ factoryTotals で数え直す）
 */
export function intelOfAll(state: GameState, ids: Set<CountryId>): Record<CountryId, Intel> {
  const divs = new Map<CountryId, number>();
  for (const d of Object.values(state.divisions)) if (ids.has(d.owner)) divs.set(d.owner, (divs.get(d.owner) ?? 0) + 1);
  const fac = new Map<CountryId, { civ: number; mil: number; base: { civ: number; mil: number } }>();
  for (const s of Object.values(state.states)) {
    if (!ids.has(s.owner)) continue;
    let f = fac.get(s.owner);
    if (!f) fac.set(s.owner, (f = { civ: 0, mil: 0, base: { civ: 0, mil: 0 } }));
    const cap = captureFactories(s);
    f.civ += s.civFactories + cap.civ;
    f.mil += s.milFactories + cap.mil;
    const b = majorCaptureBase(s);
    f.base.civ += b.civ;
    f.base.mil += b.mil;
  }
  const withLoans = new Set<CountryId>();
  for (const l of state.loans ?? []) {
    withLoans.add(l.from);
    withLoans.add(l.to);
  }
  const out: Record<CountryId, Intel> = {};
  for (const c of ids) {
    let civ: number;
    let mil: number;
    if (withLoans.has(c)) ({ civ, mil } = factoryTotals(state, c));
    else {
      const f = fac.get(c);
      const major = f ? majorCaptureFactories(f.base) : { civ: 0, mil: 0 };
      civ = (f?.civ ?? 0) + major.civ;
      mil = (f?.mil ?? 0) + major.mil;
    }
    out[c] = {
      divisions: intelLevel('divisions', divs.get(c) ?? 0),
      civ: intelLevel('civ', civ),
      mil: intelLevel('mil', mil),
      factories: intelLevel('factories', civ + mil),
      manpower: intelLevel('manpower', state.countries[c].manpowerPool),
    };
  }
  return out;
}

/**
 * 相手の師団が見える州：自国・同盟国の州と陸で接している州（戦線）と、
 * 自国・同盟国の師団が攻め込んでいる州（海からの上陸も、上陸して攻め込んだ時点で見える）
 */
export function visibleStates(state: GameState, viewer: CountryId): Set<string> {
  const friendly = (c: CountryId) => isFriendly(state, viewer, c);
  const land = landNeighbors(state.edges);
  const out = new Set<string>();
  for (const s of Object.values(state.states)) {
    if (!friendly(s.owner)) continue;
    for (const n of land.get(s.id) ?? []) if (!friendly(state.states[n].owner)) out.add(n);
  }
  for (const d of Object.values(state.divisions)) if (d.attacking && friendly(d.owner)) out.add(d.attacking);
  for (const b of state.battles) if ([...b.attackers, ...b.defenders].some(friendly)) out.add(b.stateId);
  return out;
}

/** その師団を viewer の画面に出すか */
export function divisionVisible(state: GameState, viewer: CountryId, d: Division, seen: Set<string>): boolean {
  if (isFriendly(state, viewer, d.owner)) return true;
  const friendlyState = (id: string | null) => !!id && !!state.states[id] && isFriendly(state, viewer, state.states[id].owner);
  if (d.afloat) {
    // 海の上：上陸される側（向かっている州が自国・同盟国）からは見える
    return friendlyState(d.attacking ?? d.haltedAt);
  }
  // 自国・同盟国の州へ向かっている（海を渡ってくる途中も含む）・攻め込んでいる
  if (friendlyState(d.moveTo) || friendlyState(d.attacking)) return true;
  return seen.has(d.stateId);
}

export function buildView(state: GameState, viewer: CountryId | null): GameView {
  const { rngState: _r, nextId: _n, edges: _e, supplyLog: _s, routes: _ro, ...rest } = state;
  const view: GameView = {
    ...structuredClone(rest),
    news: state.news.slice(-BALANCE.NEWS_KEEP),
    viewer,
    intel: {},
  };
  if (seesEverything(state, viewer)) return view;
  const me = viewer!;
  const hidden = (c: CountryId) => !isFriendly(state, me, c);

  // 国：同盟国以外は数字を目安に置き換える
  view.intel = intelOfAll(state, new Set(Object.keys(state.countries).filter(hidden)));
  for (const c of Object.values(view.countries)) {
    if (!hidden(c.id)) continue;
    c.manpowerPool = 0;
    c.manpowerDaily = 0;
    c.productionQueue = [];
    c.constructionQueue = [];
    c.autoBuild = undefined;
    // 方針は表明（ニュースにも出る一言）だけ残す。生産の配分・攻める相手などは送らない
    c.policy = {
      nextFocusId: null,
      productionRatio: { infantry: 0, tank: 0, factories: 0 },
      warTargets: [],
      allianceProposals: [],
      allianceResponses: [],
      statement: c.policy.statement,
    };
  }

  // 州：同盟国以外の州の工場は送らない（足し合わせると国の工場数が分かるため）
  for (const s of Object.values(view.states)) {
    if (!hidden(s.owner)) continue;
    s.civFactories = 0;
    s.milFactories = 0;
    delete s.captureCiv;
    delete s.captureMil;
  }

  // 師団：戦線で接している相手の師団だけ
  const seen = visibleStates(state, me);
  for (const d of Object.values(state.divisions)) {
    if (!divisionVisible(state, me, d, seen)) delete view.divisions[d.id];
  }

  // 戦闘：自国・同盟国が関わらず、見えない場所の戦闘は、起きていることだけ送る
  for (const b of view.battles) {
    const involved = [...b.attackers, ...b.defenders].some((c) => !hidden(c));
    if (involved || seen.has(b.stateId)) continue;
    b.hidden = true;
    b.attackerDivisions = 0;
    b.defenderDivisions = 0;
    b.attackerOrg = 0;
    b.defenderOrg = 0;
  }

  // 貸し出し：自国・同盟国のものだけ
  view.loans = view.loans.filter((l) => !hidden(l.from) || !hidden(l.to));
  return view;
}

export function buildStaticData(state: GameState): StaticData {
  return {
    edges: state.edges,
    focuses: loadGameData().focuses,
    startDate: START_DATE,
    endDay: state.suddenDeath ? isoToDay(BALANCE.SUDDEN_DEATH_LIMIT) : END_DAY,
    speedOptions: SPEED_OPTIONS,
  };
}
