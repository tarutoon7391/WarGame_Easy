// AI 現場層（普通のコード、毎日動く）。今の方針に従って、人間と同じ Command を作るだけ
import { DIVISION_STATS } from '../../../shared/constants';
import type { Command, CountryId, Division, GameState } from '../../../shared/types';
import { canAlly } from '../game/diplomacy';
import { pickFactoryState } from '../game/commands';
import { availableFocuses } from '../game/focus';
import { borderStates } from '../game/fronts';
import { distancesFrom, findPath } from '../game/graph';
import { atWar, divisionsOf, enemiesOf, factoryTotals, isFriendly, maxOrg, sameFaction } from '../game/helpers';
import { neighbors } from '../game/graph';
import { PERSONALITIES } from './personalities';

export type FieldMemory = {
  proposedAt: Partial<Record<CountryId, number>>;
  declaredAt: Partial<Record<CountryId, number>>;
};

export function newFieldMemory(): FieldMemory {
  return { proposedAt: {}, declaredAt: {} };
}

export function runFieldAI(state: GameState, id: CountryId, memory: FieldMemory): Command[] {
  const c = state.countries[id];
  if (c.capitulated || c.controller !== 'ai' || state.gameOver) return [];
  const cmds: Command[] = [];
  planFocus(state, id, cmds);
  planConstruction(state, id, cmds);
  planProduction(state, id, cmds);
  planDiplomacy(state, id, memory, cmds);
  planMilitary(state, id, cmds);
  return cmds;
}

function planFocus(state: GameState, id: CountryId, cmds: Command[]): void {
  const c = state.countries[id];
  if (c.currentFocus) return;
  const avail = availableFocuses(state, id);
  if (avail.length === 0) return;
  const order = PERSONALITIES[id].focusOrder;
  const pick =
    (c.policy.nextFocusId && avail.includes(c.policy.nextFocusId) ? c.policy.nextFocusId : null) ??
    order.find((f) => avail.includes(f)) ??
    avail[0];
  cmds.push({ type: 'startFocus', countryId: id, focusId: pick });
}

function planConstruction(state: GameState, id: CountryId, cmds: Command[]): void {
  const c = state.countries[id];
  if (c.constructionQueue.length >= 2 || !pickFactoryState(state, id)) return;
  const civShare = Math.min(0.85, Math.max(0.15, c.policy.productionRatio.factories * 1.4));
  const { civ, mil } = factoryTotals(state, id);
  const qc = c.constructionQueue.filter((q) => q.item === 'civFactory').length;
  const qm = c.constructionQueue.length - qc;
  const share = (civ + qc) / Math.max(1, civ + mil + qc + qm);
  cmds.push({ type: 'build', countryId: id, item: share < civShare ? 'civFactory' : 'milFactory' });
}

function planProduction(state: GameState, id: CountryId, cmds: Command[]): void {
  const c = state.countries[id];
  if (c.productionQueue.length >= 3) return;
  // 人的資源が尽きているときは積みすぎない
  if (c.productionQueue.length >= 1 && c.manpowerPool < DIVISION_STATS.tank.manpower) return;
  const r = c.policy.productionRatio;
  const tankShare = r.tank / Math.max(0.0001, r.tank + r.infantry);
  const divs = divisionsOf(state, id);
  const tanks = divs.filter((d) => d.type === 'tank').length + c.productionQueue.filter((q) => q.item === 'tank').length;
  const total = divs.length + c.productionQueue.length;
  let item: 'infantry' | 'tank' = tanks / Math.max(1, total) < tankShare ? 'tank' : 'infantry';
  if (item === 'infantry' && c.manpowerPool < DIVISION_STATS.infantry.manpower && tankShare > 0) item = 'tank';
  cmds.push({ type: 'build', countryId: id, item });
}

function planDiplomacy(state: GameState, id: CountryId, memory: FieldMemory, cmds: Command[]): void {
  const c = state.countries[id];
  const p = c.policy;
  const myDivs = divisionsOf(state, id).length;

  for (const t of p.warTargets) {
    if (atWar(state, id, t) || sameFaction(state, id, t) || state.countries[t].capitulated) continue;
    if (state.declarations.some((d) => d.from === id && d.to === t)) continue;
    if (state.day - (memory.declaredAt[t] ?? -999) < 30) continue;
    // 明らかに準備不足なら待つ
    if (myDivs < divisionsOf(state, t).length * 0.5) continue;
    memory.declaredAt[t] = state.day;
    cmds.push({ type: 'declareWar', countryId: id, targetCountryId: t });
  }

  for (const t of p.allianceProposals) {
    if (sameFaction(state, id, t)) continue;
    if (state.proposals.some((x) => (x.from === id && x.to === t) || (x.from === t && x.to === id))) continue;
    if (state.day - (memory.proposedAt[t] ?? -999) < 60) continue;
    if (canAlly(state, id, t)) continue;
    memory.proposedAt[t] = state.day;
    cmds.push({ type: 'proposeAlliance', countryId: id, targetCountryId: t });
  }

  for (const pr of state.proposals.filter((x) => x.to === id)) {
    const resp = p.allianceResponses.find((r) => r.from === pr.from);
    if (resp) {
      cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept: resp.accept });
    } else if (state.day - pr.day >= 7) {
      // 作戦部の返事が来ないときは、性格と共通の敵で決める
      const enemies = enemiesOf(state, id);
      const commonEnemy = enemiesOf(state, pr.from).some((e) => enemies.includes(e));
      const accept = commonEnemy || PERSONALITIES[id].friendly.includes(pr.from);
      cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept });
    }
  }
}

/** 相手国の、こちらの国境に接する州にいる師団 */
function enemyNearBorder(state: GameState, id: CountryId, target: CountryId, border: string[]): Division[] {
  const near = new Set<string>();
  for (const sid of border) {
    for (const n of neighbors(state, sid)) if (state.states[n.id].owner === target) near.add(n.id);
  }
  return Object.values(state.divisions).filter((d) => near.has(d.stateId) && !isFriendly(state, id, d.owner));
}

function planMilitary(state: GameState, id: CountryId, cmds: Command[]): void {
  // 2日に1回で十分（命令の出しすぎを防ぐ）
  if (state.day % 2 !== 0) return;
  const c = state.countries[id];
  const divs = divisionsOf(state, id).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (divs.length === 0) return;

  // ---- どの国境に何割置くか ----
  const fronts = new Map<CountryId, { weight: number; border: string[] }>();
  const addFront = (t: CountryId, mult: number) => {
    if (fronts.has(t) || t === id || state.countries[t].capitulated || sameFaction(state, id, t)) return;
    const border = borderStates(state, id, t);
    if (border.length === 0) return;
    fronts.set(t, { weight: (1 + enemyNearBorder(state, id, t, border).length) * mult, border });
  };
  const enemies = enemiesOf(state, id);
  for (const e of enemies) addFront(e, 2);
  if (fronts.size === 0) {
    for (const d of state.declarations) if (d.from === id) addFront(d.to, 1.5);
    for (const d of state.declarations) if (d.to === id) addFront(d.from, 2);
    for (const t of c.policy.warTargets) addFront(t, 1.2);
  }
  if (fronts.size === 0) {
    // 平時：隣国の兵力に合わせて国境を守る
    for (const other of Object.values(state.countries)) {
      if (other.id === id || other.capitulated) continue;
      addFront(other.id, 0.5);
    }
  }

  // ---- 首都の守備隊：首都を取られたら降伏なので、首都に近い師団から残す ----
  const tense = enemies.length > 0 || state.declarations.some((d) => d.to === id || d.from === id);
  const garrisonSize = tense
    ? Math.min(6, 2 + Math.floor(divs.length / 12))
    : Math.min(3, 1 + Math.floor(divs.length / 20));
  const friendlyPass = (sid: string) => isFriendly(state, id, state.states[sid].owner);
  const capDist = distancesFrom(state, c.capital, 'infantry', friendlyPass);
  const candidates = divs
    .filter((d) => !d.attacking)
    .sort(
      (a, b) =>
        (capDist.get(a.stateId) ?? Infinity) - (capDist.get(b.stateId) ?? Infinity) ||
        Number(!!a.front) - Number(!!b.front) ||
        (a.id < b.id ? -1 : 1),
    );
  const garrison = new Set(candidates.slice(0, garrisonSize).map((d) => d.id));
  const unassign: string[] = [];
  const hops = new Map<string, string[]>();
  for (const d of divs) {
    if (!garrison.has(d.id)) continue;
    if (d.stateId === c.capital) {
      if (d.front) unassign.push(d.id);
      if (d.moveTo) {
        if (!hops.has(c.capital)) hops.set(c.capital, []);
        hops.get(c.capital)!.push(d.id); // その場にとどまる
      }
    } else if (d.front || !d.moveTo) {
      const path = findPath(state, d.stateId, c.capital, d.type, friendlyPass);
      if (path && path.length) {
        if (!hops.has(path[0])) hops.set(path[0], []);
        hops.get(path[0])!.push(d.id);
      }
    }
  }
  if (unassign.length) cmds.push({ type: 'assignFront', countryId: id, divisionIds: unassign, targetCountryId: id });
  for (const [to, ids] of hops) cmds.push({ type: 'move', countryId: id, divisionIds: ids, toStateId: to });

  if (fronts.size === 0) return;
  const assignable = divs.filter((d) => !garrison.has(d.id));
  const entries = [...fronts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const totalW = entries.reduce((s, [, f]) => s + f.weight, 0);
  const quota = new Map<CountryId, number>();
  let used = 0;
  const fracs: { t: CountryId; frac: number }[] = [];
  for (const [t, f] of entries) {
    const raw = (f.weight / totalW) * assignable.length;
    quota.set(t, Math.floor(raw));
    used += Math.floor(raw);
    fracs.push({ t, frac: raw - Math.floor(raw) });
  }
  fracs.sort((a, b) => b.frac - a.frac);
  for (let i = 0; used < assignable.length; i++, used++) {
    const t = fracs[i % fracs.length].t;
    quota.set(t, quota.get(t)! + 1);
  }

  const changes = new Map<CountryId, string[]>();
  const pending: Division[] = [];
  for (const d of assignable) {
    if (d.front && quota.has(d.front) && quota.get(d.front)! > 0) {
      quota.set(d.front, quota.get(d.front)! - 1);
    } else {
      pending.push(d);
    }
  }
  const passable = (sid: string) => isFriendly(state, id, state.states[sid].owner);
  for (const d of pending) {
    const dist = distancesFrom(state, d.stateId, d.type, passable);
    let best: CountryId | null = null;
    let bestD = Infinity;
    for (const [t, left] of quota) {
      if (left <= 0) continue;
      const dd = Math.min(...fronts.get(t)!.border.map((sid) => dist.get(sid) ?? Infinity));
      if (dd < bestD || best === null) {
        bestD = dd;
        best = t;
      }
    }
    if (!best) break;
    quota.set(best, quota.get(best)! - 1);
    if (d.front !== best) {
      if (!changes.has(best)) changes.set(best, []);
      changes.get(best)!.push(d.id);
    }
  }
  for (const [t, ids] of changes) cmds.push({ type: 'assignFront', countryId: id, divisionIds: ids, targetCountryId: t });

  // ---- 攻勢のON/OFF：優勢ならON、劣勢ならOFF ----
  const aggression = PERSONALITIES[id].aggression;
  const onAt = 1.3 - aggression * 0.3;
  const offAt = onAt - 0.35;
  for (const e of enemies) {
    const f = fronts.get(e);
    const isOn = c.offensives.includes(e);
    if (!f) {
      if (isOn) cmds.push({ type: 'setOffensive', countryId: id, targetCountryId: e, on: false });
      continue;
    }
    const mine = assignable.filter((d) => (changes.get(e)?.includes(d.id) ?? false) || (d.front === e && !pending.includes(d)));
    const myAtk = mine.reduce(
      (s, d) => s + DIVISION_STATS[d.type].attack * (d.strength / 100) * (1 + c.modifiers.attack),
      0,
    );
    const theirs = enemyNearBorder(state, id, e, f.border);
    const theirDef =
      1 +
      theirs.reduce(
        (s, d) => s + DIVISION_STATS[d.type].defense * (d.strength / 100) * (1 + state.countries[d.owner].modifiers.defense),
        0,
      );
    const avgOrg = mine.length ? mine.reduce((s, d) => s + d.org / maxOrg(d), 0) / mine.length : 0;
    const ratio = myAtk / theirDef;
    if (!isOn && ratio >= onAt && avgOrg >= 0.5) cmds.push({ type: 'setOffensive', countryId: id, targetCountryId: e, on: true });
    else if (isOn && ratio < offAt) cmds.push({ type: 'setOffensive', countryId: id, targetCountryId: e, on: false });
  }
}
