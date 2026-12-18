// モックLLM：APIキーがないときに、ルールベースで方針を返す（開発・テスト用）
import { BALANCE, divisionKind, rankedIds } from '../../../shared/constants';
import { isoToDay } from '../../../shared/dates';
import type { CountryId, GameState, Policy } from '../../../shared/types';
import { availableFocuses } from '../game/focus';
import { borderStates, sharesOwnBorder } from '../game/fronts';
import { alliesOf, divisionsOf, enemiesOf, sameFaction, victoryPointsOf } from '../game/helpers';
import { truceLeft } from '../game/peace';
import { personalityOf } from './routes';

/** 陣営全体の戦力（師団数を戦車1.6倍・strengthで重みづけ） */
export function factionPower(state: GameState, c: CountryId): number {
  let sum = 0;
  for (const m of [c, ...alliesOf(state, c)]) {
    for (const d of divisionsOf(state, m)) sum += (divisionKind(d.type) === 'tank' ? 1.6 : 1) * (d.strength / 100);
  }
  return sum;
}

/** その国だけの戦力（同盟国は数えない） */
export function ownPower(state: GameState, c: CountryId): number {
  let sum = 0;
  for (const d of divisionsOf(state, c)) sum += (divisionKind(d.type) === 'tank' ? 1.6 : 1) * (d.strength / 100);
  return sum;
}

export type MockMemory = { focusChoice?: string };

/**
 * other（とその同盟国）と組むと、仲のよい国（friendly）と戦うことになるか。
 * 「敵の敵は味方」だけで、もともと仲のよい国の敵側へ回ってしまうのを防ぐ
 */
export function wouldFightFriend(state: GameState, self: CountryId, other: CountryId, friendly: CountryId[]): boolean {
  const mine = enemiesOf(state, self);
  for (const m of [other, ...alliesOf(state, other)]) {
    for (const e of enemiesOf(state, m)) {
      if (e !== self && !mine.includes(e) && friendly.includes(e) && state.countries[e].major) return true;
    }
  }
  return false;
}

export function mockPolicy(state: GameState, self: CountryId, memory: MockMemory, pick: () => number): Policy {
  const p = personalityOf(state, self);
  const me = state.countries[self];
  const enemies = enemiesOf(state, self);
  const atWar = enemies.length > 0;
  // 国境を接する相手との戦争中か（同盟で遠くの戦争に加わっただけなら手は空いている）
  const busy = enemies.some((e) => sharesOwnBorder(state, self, e));

  // ---- 国家方針 ----
  if (p.focusChoice && !memory.focusChoice) {
    memory.focusChoice = p.focusChoice[Math.floor(pick() * p.focusChoice.length)];
  }
  const order = p.focusOrder.map((f) => (f === 'CHOICE' ? memory.focusChoice! : f));
  const available = availableFocuses(state, self);
  const nextFocusId = order.find((f) => available.includes(f)) ?? available[0] ?? null;

  // ---- 生産比率 ----
  const early = state.day < isoToDay('1937-07-01');
  let factories = atWar ? 0.15 : early ? 0.55 : 0.35;
  let military = 1 - factories;
  const productionRatio = {
    infantry: military * (1 - p.tankShare),
    tank: military * p.tankShare,
    factories,
  };

  // ---- 戦争の相手 ----
  const warTargets: CountryId[] = [];
  const myPower = factionPower(state, self);
  for (const plan of p.warPlans) {
    if (state.day < isoToDay(plan.earliest)) continue;
    if (plan.requiresFocus && !me.focusDone.includes(plan.requiresFocus)) continue;
    const t = state.countries[plan.target];
    if (!t || t.capitulated || sameFaction(state, self, plan.target)) continue;
    if (truceLeft(state, self, plan.target) > 0) continue; // 停戦中の相手は攻めない
    if (plan.whenTargetAtWarWith && !enemiesOf(state, plan.target).includes(plan.whenTargetAtWarWith)) continue;
    if (plan.whenTargetGrown) {
      const start = state.history[0]?.vp[plan.target];
      if (!start || victoryPointsOf(state, plan.target) < start * plan.whenTargetGrown) continue;
    }
    if (enemies.includes(plan.target)) {
      warTargets.push(plan.target); // すでに戦争中なら続ける
      continue;
    }
    // 国境での戦争が続いているうちは新しい戦争を始めない
    if (busy) continue;
    const ratio = myPower / Math.max(1, factionPower(state, plan.target));
    if (plan.minOwn && ownPower(state, self) / Math.max(1, ownPower(state, plan.target)) < plan.minOwn) continue;
    if (ratio >= plan.minRatio && borderStates(state, self, plan.target).length > 0) {
      warTargets.push(plan.target);
      break;
    }
  }

  // 小国を守る約束（独立保証）はない。小国が攻められても、大国は小国のために参戦しない

  // サドンデス：1940年からは総力戦。同じ陣営でない主要国と人の小国に、勝ち目が少しでもあれば順に宣戦する
  if (state.suddenDeath && state.day >= isoToDay(BALANCE.SUDDEN_DEATH_TOTAL_WAR) && !busy) {
    const rivals = rankedIds(state).filter((m) => m !== self && !state.countries[m].capitulated && !sameFaction(state, self, m) && !enemies.includes(m) && truceLeft(state, self, m) === 0)
      .map((m) => ({ m, ratio: myPower / Math.max(1, factionPower(state, m)), border: borderStates(state, self, m).length > 0 }))
      .filter((r) => r.border && r.ratio >= 0.5)
      .sort((a, b) => b.ratio - a.ratio || (a.m < b.m ? -1 : 1));
    if (rivals.length && !warTargets.some((t) => !enemies.includes(t))) warTargets.push(rivals[0].m);
  }

  // ---- 同盟 ----
  const allianceProposals: CountryId[] = [];
  for (const a of p.preferredAllies) {
    if (state.day < isoToDay(a.from)) continue;
    if (state.countries[a.country].capitulated || sameFaction(state, self, a.country)) continue;
    if (enemiesOf(state, a.country).some((e) => sameFaction(state, self, e) || e === self)) continue;
    allianceProposals.push(a.country);
  }
  // 共通の敵がいる主要国にも声をかける
  for (const e of enemies) {
    for (const other of enemiesOf(state, e)) {
      if (!state.countries[other].major) continue;
      if (other !== self && !sameFaction(state, self, other) && !allianceProposals.includes(other)) {
        if (!state.countries[other].capitulated && !wouldFightFriend(state, self, other, p.friendly)) allianceProposals.push(other);
      }
    }
  }

  const allianceResponses = state.proposals
    .filter((pr) => pr.to === self)
    .map((pr) => {
      const commonEnemy = enemiesOf(state, pr.from).some((e) => enemies.includes(e));
      const likes = p.friendly.includes(pr.from);
      return { from: pr.from, accept: (commonEnemy || likes) && !wouldFightFriend(state, self, pr.from, p.friendly) };
    });

  // ---- ひとこと ----
  let statement = p.peaceLines[Math.floor(pick() * p.peaceLines.length)];
  if (atWar) {
    const enemyPower = enemies.reduce((s, e) => s + factionPower(state, e), 0) / Math.max(1, enemies.length);
    const e = state.countries[enemies[0]].name;
    statement =
      myPower >= enemyPower
        ? `${e}との戦いは我々に有利だ。攻勢を続けよ。`
        : `${e}の圧力に耐えねばならない。守りを固めよ。`;
  } else if (warTargets.length) {
    statement = `${state.countries[warTargets[0]].name}の脅威を取り除く時が来た。`;
  } else if (allianceProposals.length) {
    statement = `${state.countries[allianceProposals[0]].name}との友好を深めたい。`;
  }

  return { nextFocusId, productionRatio, warTargets, allianceProposals, allianceResponses, statement };
}
