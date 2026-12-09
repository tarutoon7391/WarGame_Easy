// 生産・建設・人的資源・師団の回復
import { BALANCE, DIVISION_STATS } from '../../../shared/constants';
import type { CountryId, GameState } from '../../../shared/types';
import { activeCountries, factoryTotals, isFriendly, maxOrg } from './helpers';
import { spawnDivision } from './state';

export function dailyConstructionPoints(state: GameState, c: CountryId): number {
  return factoryTotals(state, c).civ * (1 + state.countries[c].modifiers.construction);
}

export function dailyProductionPoints(state: GameState, c: CountryId): number {
  return factoryTotals(state, c).mil * (1 + state.countries[c].modifiers.production);
}

export function dailyManpower(state: GameState, c: CountryId): number {
  let sum = 0;
  for (const s of Object.values(state.states)) {
    if (s.owner !== c) continue;
    sum += s.core === c ? s.manpower : s.manpower * BALANCE.OCCUPIED_MANPOWER_FACTOR;
  }
  return sum * (1 + state.countries[c].modifiers.manpower);
}

export function processEconomy(state: GameState, inCombat: Set<string>): void {
  // 人的資源はまず既存の師団の補充に使い、残りで新しい師団を作る
  for (const country of activeCountries(state)) country.manpowerPool += dailyManpower(state, country.id);
  reinforce(state, inCombat);

  for (const country of activeCountries(state)) {
    // ---- 建設（民需工場の建設力） ----
    let cp = dailyConstructionPoints(state, country.id);
    const doneC: string[] = [];
    for (const item of country.constructionQueue) {
      if (cp <= 0) break;
      const s = state.states[item.stateId];
      if (!s || s.owner !== country.id) {
        doneC.push(item.id);
        continue;
      }
      const use = Math.min(cp, item.cost - item.progress);
      item.progress += use;
      cp -= use;
      if (item.progress >= item.cost - 1e-9) {
        if (s.civFactories + s.milFactories < s.factorySlots) {
          if (item.item === 'civFactory') s.civFactories += 1;
          else s.milFactories += 1;
        }
        doneC.push(item.id);
      }
    }
    if (doneC.length) country.constructionQueue = country.constructionQueue.filter((q) => !doneC.includes(q.id));

    // ---- 生産（軍需工場の生産力） ----
    let pp = dailyProductionPoints(state, country.id);
    const doneP: string[] = [];
    for (const item of country.productionQueue) {
      if (pp > 0) {
        const use = Math.min(pp, item.cost - item.progress);
        item.progress += use;
        pp -= use;
      }
      if (item.progress >= item.cost - 1e-9) {
        const need = DIVISION_STATS[item.item].manpower;
        const capital = state.states[country.capital];
        if (country.manpowerPool >= need && capital.owner === country.id) {
          country.manpowerPool -= need;
          spawnDivision(state, country.id, item.item, country.capital);
          doneP.push(item.id);
        }
        // 人的資源が足りなければ完成したまま待つ
      } else if (pp <= 0) {
        break;
      }
    }
    if (doneP.length) country.productionQueue = country.productionQueue.filter((q) => !doneP.includes(q.id));
  }
}

/** 戦闘していない師団の回復（組織力は無料、strength は人的資源を使う） */
function reinforce(state: GameState, inCombat: Set<string>): void {
  for (const d of Object.values(state.divisions)) {
    if (inCombat.has(d.id)) continue;
    d.org = Math.min(maxOrg(d), d.org + BALANCE.ORG_RECOVERY);
    if (d.strength < 100 && isFriendly(state, d.owner, state.states[d.stateId].owner)) {
      const country = state.countries[d.owner];
      const gain = Math.min(BALANCE.REINFORCE_PER_DAY, 100 - d.strength);
      const cost = (gain / 100) * DIVISION_STATS[d.type].manpower;
      if (country.manpowerPool >= cost) {
        country.manpowerPool -= cost;
        d.strength += gain;
      }
    }
  }
}

/** 国家方針を進める */
export function processFocus(state: GameState, applyEffects: (c: CountryId, focusId: string) => void): void {
  for (const country of activeCountries(state)) {
    if (!country.currentFocus) continue;
    country.currentFocus.daysLeft -= 1;
    if (country.currentFocus.daysLeft > 0) continue;
    const id = country.currentFocus.id;
    country.currentFocus = null;
    country.focusDone.push(id);
    applyEffects(country.id, id);
  }
}
