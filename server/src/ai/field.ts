// AI 現場層（普通のコード、毎日動く）。今の方針に従って、人間と同じ Command を作るだけ
import { BALANCE, DIVISION_STATS, MAJOR_IDS, canBuildDivision, divisionKind, specialDivisionOf } from '../../../shared/constants';
import type { DivisionType } from '../../../shared/types';
import type { Command, CountryId, Division, GameState } from '../../../shared/types';
import { canAlly } from '../game/diplomacy';
import { pickFactoryState } from '../game/commands';
import { availableFocuses } from '../game/focus';
import { borderMap } from '../game/fronts';
import { distancesFrom } from '../game/graph';
import { atWar, enemiesOf, factoryTotals, isFriendly, maxOrg, sameFaction } from '../game/helpers';
import { neighbors } from '../game/graph';
import { aiWantsPeace, canProposePeace, truceLeft } from '../game/peace';
import { openingAllianceBlock, openingPeaceLeft } from '../game/opening';
import { wouldFightFriend } from './mockLlm';
import { personalityOf } from './routes';

export type FieldMemory = {
  proposedAt: Partial<Record<CountryId, number>>;
  declaredAt: Partial<Record<CountryId, number>>;
};

export function newFieldMemory(): FieldMemory {
  return { proposedAt: {}, declaredAt: {} };
}

/** 師団の索引（全部の国のAIで使い回す。国が多いので毎回数え直さない） */
export type AiIndex = { byOwner: Map<CountryId, Division[]>; byState: Map<string, Division[]> };

export function buildAiIndex(state: GameState): AiIndex {
  const byOwner = new Map<CountryId, Division[]>();
  const byState = new Map<string, Division[]>();
  for (const d of Object.values(state.divisions)) {
    const o = byOwner.get(d.owner);
    if (o) o.push(d);
    else byOwner.set(d.owner, [d]);
    if (d.afloat) continue; // 沖にいる師団は、出発した州にはいない
    const s = byState.get(d.stateId);
    if (s) s.push(d);
    else byState.set(d.stateId, [d]);
  }
  return { byOwner, byState };
}

const divsOf = (idx: AiIndex, c: CountryId): Division[] => idx.byOwner.get(c) ?? [];

export function runFieldAI(state: GameState, id: CountryId, memory: FieldMemory, index?: AiIndex): Command[] {
  const c = state.countries[id];
  if (c.capitulated || c.controller !== 'ai' || state.gameOver) return [];
  const cmds: Command[] = [];
  const idx = index ?? buildAiIndex(state);
  if (!c.major) {
    // 小国：工場は建てず、少しずつ歩兵を作り、攻められたら国境を守るだけ
    planMinorProduction(state, id, idx, cmds);
    planMinorAllianceResponses(state, id, cmds);
    planPeace(state, id, cmds);
    planMilitary(state, id, idx, cmds, true);
    return cmds;
  }
  planFocus(state, id, cmds);
  planConstruction(state, id, cmds);
  planProduction(state, id, idx, cmds);
  planDiplomacy(state, id, memory, idx, cmds);
  planPeace(state, id, cmds);
  planMilitary(state, id, idx, cmds);
  return cmds;
}

/**
 * 人間の国の自動生産。オンにした分だけ、AIと同じ決め方で工場の建設・師団の生産をキューに足す
 * （キューが少ないときだけ足すので、自分で積んだ分はそのまま進む）
 */
export function runAutoBuild(state: GameState, id: CountryId, index?: AiIndex): Command[] {
  const c = state.countries[id];
  if (c.capitulated || c.controller !== 'human' || state.gameOver || !c.autoBuild) return [];
  const cmds: Command[] = [];
  if (c.autoBuild.factories) planConstruction(state, id, cmds);
  if (c.autoBuild.divisions) planProduction(state, id, index ?? buildAiIndex(state), cmds);
  return cmds;
}

function planFocus(state: GameState, id: CountryId, cmds: Command[]): void {
  const c = state.countries[id];
  if (c.currentFocus) return;
  const avail = availableFocuses(state, id);
  if (avail.length === 0) return;
  const order = personalityOf(state, id).focusOrder;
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

function planProduction(state: GameState, id: CountryId, idx: AiIndex, cmds: Command[]): void {
  const c = state.countries[id];
  if (c.productionQueue.length >= 3) return;
  // 人的資源が尽きているときは積みすぎない
  if (c.productionQueue.length >= 1 && c.manpowerPool < DIVISION_STATS.tank.manpower) return;
  const r = c.policy.productionRatio;
  const tankShare = r.tank / Math.max(0.0001, r.tank + r.infantry);
  const divs = divsOf(idx, id);
  const tanks = divs.filter((d) => divisionKind(d.type) === 'tank').length + c.productionQueue.filter((q) => divisionKind(q.item) === 'tank').length;
  const total = divs.length + c.productionQueue.length;
  let kind: 'infantry' | 'tank' = tanks / Math.max(1, total) < tankShare ? 'tank' : 'infantry';
  if (kind === 'infantry' && c.manpowerPool < DIVISION_STATS.infantry.manpower && tankShare > 0) kind = 'tank';
  // 同じ兵科のうち SPECIAL_AI_SHARE ほどを独自の師団にする（人的資源が足りるとき）
  let item: DivisionType = kind;
  const sp = specialDivisionOf(id);
  if (sp && divisionKind(sp) === kind && canBuildDivision(c, sp) && c.manpowerPool >= DIVISION_STATS[sp].manpower) {
    const same = divs.filter((d) => divisionKind(d.type) === kind).length + c.productionQueue.filter((q) => divisionKind(q.item) === kind).length;
    const special = divs.filter((d) => d.type === sp).length + c.productionQueue.filter((q) => q.item === sp).length;
    if (special < (same + 1) * BALANCE.SPECIAL_AI_SHARE) item = sp;
  }
  cmds.push({ type: 'build', countryId: id, item });
}

function planMinorProduction(state: GameState, id: CountryId, idx: AiIndex, cmds: Command[]): void {
  const c = state.countries[id];
  // 戦争中（宣戦を通告された時も）は、上限を上げて2つまで並べて作る
  const atWarNow = state.wars.some((w) => w.a === id || w.b === id) || state.declarations.some((d) => d.to === id);
  if (c.productionQueue.length >= (atWarNow ? 2 : 1) || c.manpowerPool < DIVISION_STATS.infantry.manpower) return;
  let owned = 0;
  for (const s of Object.values(state.states)) if (s.owner === id) owned++;
  const cap = atWarNow
    ? Math.min(BALANCE.MINOR_WAR_MAX_DIVISIONS, 4 + owned * BALANCE.MINOR_WAR_DIVISIONS_PER_STATE)
    : Math.min(BALANCE.MINOR_MAX_DIVISIONS, 2 + owned * BALANCE.MINOR_DIVISIONS_PER_STATE);
  const divs = divsOf(idx, id);
  if (divs.length + c.productionQueue.length >= cap) return;
  // 軍需工場が6つ以上ある国は、戦争中に戦車も1割ほど作る（反撃用。戦車は高いので、まず歩兵）
  const tanks = divs.filter((d) => d.type === 'tank').length + c.productionQueue.filter((q) => q.item === 'tank').length;
  const wantTank =
    atWarNow && factoryTotals(state, id).mil >= 6 && !c.productionQueue.some((q) => q.item === 'tank') && tanks < (divs.length + c.productionQueue.length) * 0.1;
  cmds.push({ type: 'build', countryId: id, item: wantTank ? 'tank' : 'infantry' });
}

/**
 * AIの小国への同盟の申し込み（人間の小国・人間の主要国から来る）に答える。
 * 同じ敵と戦っているなら受ける。宣戦を通告された・攻められている小国は、その敵と組んでいない国の申し込みを受ける（守ってもらう）。
 * 相手だけが戦争中なら巻き込まれないよう断る。どちらも平和なら、国境を接しているか相手が主要国なら受ける
 */
function planMinorAllianceResponses(state: GameState, id: CountryId, cmds: Command[]): void {
  for (const pr of state.proposals.filter((x) => x.to === id)) {
    if (state.day - pr.day < 3) continue;
    const enemies = enemiesOf(state, id);
    const threats = [...enemies, ...state.declarations.filter((d) => d.to === id).map((d) => d.from)];
    const theirs = enemiesOf(state, pr.from);
    const threatFriends = threats.some((t) => t === pr.from || sameFaction(state, t, pr.from));
    let accept: boolean;
    if (theirs.some((e) => threats.includes(e))) accept = true;
    else if (threats.length > 0 && !threatFriends) accept = true;
    else if (theirs.length > 0 || threatFriends) accept = false;
    else {
      accept =
        state.countries[pr.from].major ||
        Object.values(state.states).some(
          (s) => s.owner === id && neighbors(state, s.id).some((n) => !n.edge.sea && state.states[n.id].owner === pr.from),
        );
    }
    cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept });
  }
}

/**
 * 停戦：人が動かす国と戦っていて、しばらくたって負けているなら停戦を申し込む（AIどうしは申し込まない）。
 * 人からの申し込みにはその場で答えるので、ここでは扱わない
 */
function planPeace(state: GameState, id: CountryId, cmds: Command[]): void {
  for (const e of enemiesOf(state, id)) {
    if (state.countries[e].controller !== 'human') continue;
    if (canProposePeace(state, id, e) || !aiWantsPeace(state, id, e)) continue;
    cmds.push({ type: 'proposePeace', countryId: id, targetCountryId: e });
  }
}

function planDiplomacy(state: GameState, id: CountryId, memory: FieldMemory, idx: AiIndex, cmds: Command[]): void {
  const c = state.countries[id];
  const p = c.policy;
  const myDivs = divsOf(idx, id).length;

  // 試合開始から1か月は宣戦も、AIどうしの同盟の申し込みもしない（命令の側でも断るが、待ち時間を無駄にしないよう先に外す）
  const opening = openingPeaceLeft(state) > 0;
  for (const t of opening ? [] : p.warTargets) {
    if (atWar(state, id, t) || sameFaction(state, id, t) || state.countries[t].capitulated) continue;
    if (state.declarations.some((d) => d.from === id && d.to === t)) continue;
    if (truceLeft(state, id, t) > 0) continue;
    if (state.day - (memory.declaredAt[t] ?? -999) < 30) continue;
    // 明らかに準備不足なら待つ
    if (myDivs < divsOf(idx, t).length * 0.5) continue;
    memory.declaredAt[t] = state.day;
    cmds.push({ type: 'declareWar', countryId: id, targetCountryId: t });
  }

  for (const t of state.alliances ? p.allianceProposals : []) {
    if (sameFaction(state, id, t)) continue;
    if (state.proposals.some((x) => (x.from === id && x.to === t) || (x.from === t && x.to === id))) continue;
    if (state.day - (memory.proposedAt[t] ?? -999) < 60) continue;
    if (canAlly(state, id, t) || openingAllianceBlock(state, id, t)) continue;
    memory.proposedAt[t] = state.day;
    cmds.push({ type: 'proposeAlliance', countryId: id, targetCountryId: t });
  }

  for (const pr of state.proposals.filter((x) => x.to === id)) {
    if (!state.countries[pr.from].major) {
      // 小国からの申し込み：基本は断る。同じ敵と戦っているときだけ受ける
      if (state.day - pr.day < 3) continue;
      const enemies = enemiesOf(state, id);
      const commonEnemy = enemiesOf(state, pr.from).some((e) => enemies.includes(e));
      const accept = commonEnemy && !wouldFightFriend(state, id, pr.from, personalityOf(state, id).friendly);
      cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept });
      continue;
    }
    const resp = p.allianceResponses.find((r) => r.from === pr.from);
    if (resp) {
      cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept: resp.accept });
    } else if (state.day - pr.day >= 7) {
      // 作戦部の返事が来ないときは、性格と共通の敵で決める
      const enemies = enemiesOf(state, id);
      const commonEnemy = enemiesOf(state, pr.from).some((e) => enemies.includes(e));
      const friendly = personalityOf(state, id).friendly;
      const accept = (commonEnemy || friendly.includes(pr.from)) && !wouldFightFriend(state, id, pr.from, friendly);
      cmds.push({ type: 'respondAlliance', countryId: id, fromCountryId: pr.from, accept });
    }
  }
}

/** 相手国の、こちらの国境に接する州にいる師団 */
function enemyNearBorder(state: GameState, id: CountryId, target: CountryId, border: string[], idx: AiIndex): Division[] {
  const near = new Set<string>();
  for (const sid of border) {
    for (const n of neighbors(state, sid)) if (state.states[n.id].owner === target) near.add(n.id);
  }
  const out: Division[] = [];
  for (const sid of near) for (const d of idx.byState.get(sid) ?? []) if (!isFriendly(state, id, d.owner)) out.push(d);
  return out;
}

function planMilitary(state: GameState, id: CountryId, idx: AiIndex, cmds: Command[], minor = false): void {
  // 2日に1回で十分（命令の出しすぎを防ぐ）
  if (state.day % 2 !== 0) return;
  const c = state.countries[id];
  // 小国は攻められているときだけ考える
  if (minor && !state.wars.some((w) => w.a === id || w.b === id) && !state.declarations.some((d) => d.to === id)) return;
  const divs = [...divsOf(idx, id)].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (divs.length === 0) return;
  const borders = borderMap(state, id);

  // ---- どの国境に何割置くか ----
  const fronts = new Map<CountryId, { weight: number; border: string[] }>();
  // guard=true は「戦っていない相手への備え」。自国の州が接している相手だけに置き、
  // 相手の兵力に合わせすぎない（お互いに国境へ兵を積み上げ続けるのを防ぐ）
  const addFront = (t: CountryId, mult: number, guard = false) => {
    if (fronts.has(t) || t === id || state.countries[t].capitulated || sameFaction(state, id, t)) return;
    const border = borders.get(t) ?? [];
    if (border.length === 0) return;
    if (guard && !border.some((sid) => state.states[sid].owner === id)) return;
    const near = enemyNearBorder(state, id, t, border, idx).length;
    fronts.set(t, { weight: (1 + (guard ? Math.sqrt(near) * 2 : near)) * mult, border });
  };
  const enemies = enemiesOf(state, id);
  for (const e of enemies) addFront(e, 2);
  if (minor) {
    // 小国は攻められたときだけ動く（平時は今の場所のまま）
    for (const d of state.declarations) if (d.to === id) addFront(d.from, 2);
    if (fronts.size === 0) return;
  } else if (fronts.size > 0) {
    // 戦争中でも、接している主要国との国境を空にはしない
    for (const m of MAJOR_IDS) addFront(m, 0.4, true);
  }
  if (fronts.size === 0) {
    for (const d of state.declarations) if (d.from === id) addFront(d.to, 1.5);
    for (const d of state.declarations) if (d.to === id) addFront(d.from, 2);
    for (const t of c.policy.warTargets) addFront(t, 1.2);
  }
  if (fronts.size === 0) {
    // 平時：隣の主要国の兵力に合わせて国境を守る（小国は自分から戦争を始めないので備えない）
    for (const other of Object.values(state.countries)) {
      if (other.id === id || other.capitulated || !other.major) continue;
      addFront(other.id, 0.5, true);
    }
  }
  // LLM CPU国の参謀が「守る相手」に挙げた国境は厚くする（テンプレの国は guardTargets が無いので何も変わらない）
  if (!minor) {
    for (const t of c.policy.guardTargets ?? []) {
      const f = fronts.get(t);
      if (f) f.weight *= 1.5;
      else addFront(t, 1, true);
    }
  }

  // ---- 首都の守備隊：首都を取られたら降伏なので、首都に近い師団から残す ----
  const tense = enemies.length > 0 || state.declarations.some((d) => d.to === id || d.from === id);
  const garrisonSize = minor
    ? Math.max(1, Math.ceil(divs.length / 3))
    : tense
      ? Math.min(6, 2 + Math.floor(divs.length / 12))
      : Math.min(3, 1 + Math.floor(divs.length / 20));
  const friendlyPass = (sid: string) => isFriendly(state, id, state.states[sid].owner);
  const capDist = distancesFrom(state, c.capital, 'infantry', friendlyPass);
  const candidates = divs
    .filter((d) => !d.attacking && !d.afloat)
    .sort(
      (a, b) =>
        (capDist.get(a.stateId) ?? Infinity) - (capDist.get(b.stateId) ?? Infinity) ||
        Number(!!a.front) - Number(!!b.front) ||
        (a.id < b.id ? -1 : 1),
    );
  const garrison = new Set(candidates.slice(0, garrisonSize).map((d) => d.id));
  const unassign: string[] = [];
  const stay: string[] = [];
  const recall: string[] = [];
  for (const d of divs) {
    if (!garrison.has(d.id)) continue;
    if (d.stateId === c.capital) {
      if (d.front) unassign.push(d.id);
      if (d.moveTo || d.goal) stay.push(d.id); // その場にとどまる
    } else if (d.goal !== c.capital && capDist.has(d.stateId)) {
      recall.push(d.id); // 首都へ向かわせる（途中の州は自動で通る）
    }
  }
  if (unassign.length) cmds.push({ type: 'assignFront', countryId: id, divisionIds: unassign, targetCountryId: id });
  if (stay.length) cmds.push({ type: 'move', countryId: id, divisionIds: stay, toStateId: c.capital });
  if (recall.length) cmds.push({ type: 'move', countryId: id, divisionIds: recall, toStateId: c.capital });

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

  // ---- 攻勢のON/OFF：優勢ならON、劣勢ならOFF（小国も、勝てそうなら押し返す） ----
  const aggression = minor ? 0 : personalityOf(state, id).aggression;
  const onAt = minor ? BALANCE.MINOR_OFFENSIVE_ON : 1.3 - aggression * 0.3;
  const offAt = minor ? BALANCE.MINOR_OFFENSIVE_OFF : onAt - 0.35;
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
    const theirs = enemyNearBorder(state, id, e, f.border, idx);
    const theirDef =
      1 +
      theirs.reduce(
        (s, d) => s + DIVISION_STATS[d.type].defense * (d.strength / 100) * (1 + state.countries[d.owner].modifiers.defense),
        0,
      );
    const avgOrg = mine.length ? mine.reduce((s, d) => s + d.org / maxOrg(d), 0) / mine.length : 0;
    const ratio = myAtk / theirDef;
    // 小国：自分の元の領土を相手に取られていて、それが国境にあるなら、取り返しに出る
    const reclaim = minor && f.border.some((sid) => neighbors(state, sid).some((n) => state.states[n.id].owner === e && state.states[n.id].core === id));
    const want = ratio >= onAt || reclaim;
    if (!isOn && want && avgOrg >= 0.5) cmds.push({ type: 'setOffensive', countryId: id, targetCountryId: e, on: true });
    else if (isOn && !reclaim && ratio < offAt) cmds.push({ type: 'setOffensive', countryId: id, targetCountryId: e, on: false });
  }
}
