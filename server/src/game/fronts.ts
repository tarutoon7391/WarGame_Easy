// 戦線（国境への割り当て）と攻勢。HOI4らしさの中心
import { BALANCE, DIVISION_STATS, TERRAIN_FACTOR } from '../../../shared/constants';
import type { CountryId, Division, Edge, GameState } from '../../../shared/types';
import { distancesFrom, findPath, legDays, neighbors } from './graph';
import { atWar, isFriendly, maxOrg } from './helpers';
import { startLeg } from './orders';

export { startLeg };

/** country から見た target との国境の州（自国か同盟国の州で、target の州に隣接） */
export function borderStates(state: GameState, country: CountryId, target: CountryId): string[] {
  const out: string[] = [];
  for (const s of Object.values(state.states)) {
    if (!isFriendly(state, country, s.owner)) continue;
    if (neighbors(state, s.id).some((n) => state.states[n.id].owner === target)) out.push(s.id);
  }
  return out.sort();
}

/** country 自身の州（同盟国の州は含めない）が target の州に接しているか */
export function sharesOwnBorder(state: GameState, country: CountryId, target: CountryId): boolean {
  for (const s of Object.values(state.states)) {
    if (s.owner !== country) continue;
    if (neighbors(state, s.id).some((n) => state.states[n.id].owner === target)) return true;
  }
  return false;
}

/**
 * 人間の国が target に割り当て・攻勢をかけられるか：自国の州が接している国（戦争前・小国でもよい）か、
 * 同盟国の州が接している敵（戦争中か宣戦の通告中）
 */
export function canFrontAgainst(state: GameState, country: CountryId, target: CountryId): boolean {
  if (sharesOwnBorder(state, country, target)) return true;
  const hostile = atWar(state, country, target) || state.declarations.some((d) => (d.from === country && d.to === target) || (d.from === target && d.to === country));
  return hostile && borderStates(state, country, target).length > 0;
}

/** country から見た、すべての国との国境の州（相手国 → 州）。borderStates をまとめて1回で求める */
export function borderMap(state: GameState, country: CountryId): Map<CountryId, string[]> {
  const out = new Map<CountryId, string[]>();
  for (const s of Object.values(state.states)) {
    if (!isFriendly(state, country, s.owner)) continue;
    const seen = new Set<CountryId>();
    for (const n of neighbors(state, s.id)) {
      const o = state.states[n.id].owner;
      if (seen.has(o)) continue;
      seen.add(o);
      const list = out.get(o);
      if (list) list.push(s.id);
      else out.set(o, [s.id]);
    }
  }
  for (const list of out.values()) list.sort();
  return out;
}

/** 州ごと・国ごとの師団数（`州ID|国ID` → 数） */
function divisionCounts(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of Object.values(state.divisions)) {
    if (d.afloat) continue;
    const k = `${d.stateId}|${d.owner}`;
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

function isIdle(d: Division): boolean {
  return !d.moveTo && !d.attacking && d.path.length === 0 && !d.afloat && !d.goal;
}

/**
 * 守備の師団：守る州が取られたら守備を外す。州から離れていて手が空いたら（押し戻された・逃げたなど）、その州へ戻す
 */
export function keepGarrisons(state: GameState): void {
  for (const d of Object.values(state.divisions)) {
    if (!d.garrison) continue;
    const s = state.states[d.garrison];
    if (!s || !isFriendly(state, d.owner, s.owner)) {
      d.garrison = null;
      continue;
    }
    if (d.front) d.front = null;
    if (d.stateId !== d.garrison) routeTo(state, d, d.garrison);
  }
}

/** 前線の割り当てに従って師団を国境の州へ振り分け、移動させる */
export function planFronts(state: GameState): void {
  const groups = new Map<string, Division[]>();
  for (const d of Object.values(state.divisions)) {
    if (!d.front) continue;
    const target = state.countries[d.front];
    if (target.capitulated || isFriendly(state, d.owner, d.front)) {
      d.front = null;
      d.frontStateId = null;
      d.hold = false;
      d.frontLine = undefined;
      continue;
    }
    const key = `${d.owner}>${d.front}>${(d.frontLine ?? []).join(',')}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(d);
  }

  const borders = new Map<CountryId, Map<CountryId, string[]>>();
  const counts = divisionCounts(state);
  for (const [key, divs] of groups) {
    const [owner, target] = key.split('>') as [CountryId, CountryId];
    if (!borders.has(owner)) borders.set(owner, borderMap(state, owner));
    const border = lineBorder(state, borders.get(owner)!.get(target) ?? [], divs[0].frontLine);
    if (border.length === 0) {
      for (const d of divs) d.frontStateId = null;
      continue;
    }
    distribute(state, owner, target, border, divs, counts);
    for (const d of divs) routeTo(state, d, d.frontStateId);
  }
}

/**
 * ラインを引いた割り当て：国境の州のうち、なぞった州か、その隣の州だけ（前線が進んでもラインの近くを追う）。
 * 1つもなければ国境全体
 */
export function lineBorder(state: GameState, border: string[], line: string[] | undefined): string[] {
  if (!line?.length || border.length === 0) return border;
  const near = new Set(line);
  for (const id of line) for (const n of neighbors(state, id)) if (!n.edge.sea) near.add(n.id);
  const picked = border.filter((sid) => near.has(sid));
  return picked.length ? picked : border;
}

function distribute(
  state: GameState,
  owner: CountryId,
  target: CountryId,
  border: string[],
  divs: Division[],
  counts: Map<string, number>,
): void {
  // 重み：敵師団が近い州・自国の州ほど多く置く
  const weights = border.map((sid) => {
    let enemyNear = 0;
    for (const n of neighbors(state, sid)) {
      if (state.states[n.id].owner !== target) continue;
      enemyNear += counts.get(`${n.id}|${target}`) ?? 0;
    }
    return 1 + enemyNear * 0.25 + (state.states[sid].owner === owner ? 0.5 : 0);
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  const n = divs.length;
  // 最大剰余法で各州の人数を決める
  const raw = weights.map((w) => (w / totalW) * n);
  const desired = raw.map(Math.floor);
  let rest = n - desired.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < rest; k++) desired[order[k % order.length].i]++;
  rest = 0;

  const want = new Map(border.map((sid, i) => [sid, desired[i]]));
  const unassigned: Division[] = [];
  const sorted = [...divs].sort((a, b) => (a.id < b.id ? -1 : 1));
  // 今の配置を保てるものは保つ（ぶれを防ぐ）
  for (const d of sorted) {
    const sid = d.frontStateId;
    if (sid && want.has(sid) && want.get(sid)! > 0) {
      want.set(sid, want.get(sid)! - 1);
    } else {
      d.frontStateId = null;
      unassigned.push(d);
    }
  }
  if (unassigned.length === 0) return;
  const passable = (sid: string) => isFriendly(state, owner, state.states[sid].owner);
  for (const d of unassigned) {
    const dist = distancesFrom(state, d.stateId, d.type, passable);
    let best: string | null = null;
    let bestD = Infinity;
    for (const [sid, left] of want) {
      if (left <= 0) continue;
      const dd = dist.get(sid) ?? Infinity;
      if (dd < bestD) {
        bestD = dd;
        best = sid;
      }
    }
    if (!best) {
      // 届く州がない場合でも一番空きがある州を記録しておく
      best = [...want.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
    d.frontStateId = best;
    want.set(best, want.get(best)! - 1);
  }
}

/** 味方の州だけを通って目的の州へ向かわせる */
export function routeTo(state: GameState, d: Division, to: string | null): void {
  if (!to || d.attacking || d.afloat || d.goal) return;
  // 敵の州へ攻め込む途中なら邪魔しない
  if (d.moveTo && !isFriendly(state, d.owner, state.states[d.moveTo].owner)) return;
  if (d.stateId === to) {
    if (d.moveTo) {
      // 別の味方の州へ向かっていたなら止める
      d.moveTo = null;
      d.moveDaysLeft = 0;
      d.path = [];
    }
    return;
  }
  const finalDest = d.path.length ? d.path[d.path.length - 1] : d.moveTo;
  if (finalDest === to) return; // すでに向かっている
  if (d.moveTo) {
    // 移動中の区間は最後まで行ってから向きを変える
    const p = findPath(state, d.moveTo, to, d.type, (sid) => isFriendly(state, d.owner, state.states[sid].owner));
    d.path = p ?? [];
    return;
  }
  const p = findPath(state, d.stateId, to, d.type, (sid) => isFriendly(state, d.owner, state.states[sid].owner));
  if (!p || p.length === 0) return;
  startLeg(state, d, p[0]);
  d.path = p.slice(1);
}

/** 防御力の見積もり（AIと攻勢の目標選びに使う） */
export function defenseEstimate(state: GameState, stateId: string, attacker: CountryId): number {
  let sum = 0;
  for (const d of Object.values(state.divisions)) {
    if (d.stateId !== stateId || d.afloat || !atWar(state, attacker, d.owner)) continue;
    sum += DIVISION_STATS[d.type].defense * (d.strength / 100) * (0.3 + (0.7 * d.org) / maxOrg(d));
  }
  return sum;
}

/**
 * 攻勢ONの国境で、準備のできた師団を隣の敵州へ自動で攻め込ませる。
 * 複数の州から同じ敵州に攻められる場合はまとめ、勝てる見込みの高い州から順に攻める。
 */
export function runOffensives(state: GameState): void {
  const groups = new Map<string, Division[]>();
  for (const d of Object.values(state.divisions)) {
    if (!d.front || !isIdle(d)) continue;
    const country = state.countries[d.owner];
    if (!country.offensives.includes(d.front)) continue;
    if (d.hold) continue; // 攻勢に使う数から外した師団は守りに残る
    if (!atWar(state, d.owner, d.front)) continue;
    if (d.stateId !== d.frontStateId) continue;
    if (d.org < maxOrg(d) * BALANCE.OFFENSIVE_MIN_ORG_RATIO) continue;
    const key = `${d.owner}>${d.front}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(d);
  }
  for (const [key, ready] of groups) {
    const [owner, target] = key.split('>') as [CountryId, CountryId];
    const seaMod = Math.min(1, BALANCE.SEA_ATTACK_FACTOR * (1 + state.countries[owner].modifiers.seaAttack));
    // 攻められる敵州と、そこに届く師団
    const options = new Map<string, { div: Division; edge: Edge }[]>();
    // AIの小国は海を越えて攻めない（反撃は陸続きの州だけ）。人間が動かす小国は海も越えられる
    const minor = !state.countries[owner].major && state.countries[owner].controller === 'ai';
    for (const d of ready) {
      for (const n of neighbors(state, d.stateId)) {
        if (state.states[n.id].owner !== target) continue;
        if (minor && n.edge.sea) continue;
        if (!options.has(n.id)) options.set(n.id, []);
        options.get(n.id)!.push({ div: d, edge: n.edge });
      }
    }
    const evaluated = [...options.entries()].map(([sid, list]) => {
      const def = defenseEstimate(state, sid, owner);
      const terrain = TERRAIN_FACTOR[state.states[sid].terrain];
      const power = list.reduce((s, x) => s + attackEstimate(state, x.div) * (x.edge.sea ? seaMod : 1), 0);
      return { sid, list, def, terrain, odds: (power * terrain + 0.01) / (def + 0.01) };
    });
    // 空の州 → 勝ち目の大きい州 → 勝利点の多い州 の順
    evaluated.sort((a, b) => b.odds - a.odds || state.states[b.sid].victoryPoints - state.states[a.sid].victoryPoints || (a.sid < b.sid ? -1 : 1));
    const used = new Set<string>();
    for (const opt of evaluated) {
      const avail = opt.list.filter((x) => !used.has(x.div.id));
      if (avail.length === 0) continue;
      if (opt.def > 0) {
        const power = avail.reduce((s, x) => s + attackEstimate(state, x.div) * (x.edge.sea ? seaMod : 1), 0);
        const already = Object.values(state.divisions)
          .filter((x) => x.attacking === opt.sid && isFriendly(state, owner, x.owner))
          .reduce((s, d) => s + attackEstimate(state, d), 0);
        // 勝ち目のない攻撃はしない
        if ((power + already) * opt.terrain < opt.def * BALANCE.OFFENSIVE_MIN_POWER_RATIO) continue;
      }
      for (const x of avail) {
        used.add(x.div.id);
        x.div.moveTo = opt.sid;
        x.div.moveDaysTotal = legDays(x.div.type, x.edge);
        x.div.moveDaysLeft = x.div.moveDaysTotal;
        x.div.path = [];
        x.div.haltedAt = null;
      }
    }
  }
}

function attackEstimate(state: GameState, d: Division): number {
  return DIVISION_STATS[d.type].attack * (d.strength / 100) * (1 + state.countries[d.owner].modifiers.attack);
}
