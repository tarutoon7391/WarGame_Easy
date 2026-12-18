// 生産・建設・人的資源・師団の回復
import { BALANCE, DIVISION_STATS } from '../../../shared/constants';
import { captureFactories, captureManpower, majorCaptureBase, majorCaptureFactories } from '../../../shared/captureBonus';
import type { CountryId, GameState } from '../../../shared/types';
import { activeCountries, factoryTotals, isFriendly, maxOrg } from './helpers';
import { spawnDivision } from './state';
import { isStarving, noteSupplyLoss } from './supply';

export function dailyConstructionPoints(state: GameState, c: CountryId): number {
  return factoryTotals(state, c).civ * (1 + state.countries[c].modifiers.construction);
}

export function dailyProductionPoints(state: GameState, c: CountryId): number {
  return factoryTotals(state, c).mil * (1 + state.countries[c].modifiers.production);
}

/**
 * 州の人的資源のうち、持ち主が使える割合。
 * 中核州は全部、降伏した国から得た州（併合地・植民地）は半分、戦争中の占領地は3割
 */
export function manpowerFactor(state: GameState, core: CountryId, owner: CountryId): number {
  if (core === owner) return 1;
  return state.countries[core]?.capitulated ? BALANCE.ANNEXED_MANPOWER_FACTOR : BALANCE.OCCUPIED_MANPOWER_FACTOR;
}

export function dailyManpower(state: GameState, c: CountryId): number {
  let sum = 0;
  for (const s of Object.values(state.states)) {
    if (s.owner !== c) continue;
    sum += s.manpower * manpowerFactor(state, s.core, c) + captureManpower(s);
  }
  return sum * (1 + state.countries[c].modifiers.manpower);
}

/** 国ごとの工場数と人的資源（1日1回、州をまとめて1回だけ数える） */
function countryTotals(state: GameState): Map<CountryId, { civ: number; mil: number; manpower: number }> {
  const out = new Map<CountryId, { civ: number; mil: number; manpower: number }>();
  const bases = new Map<CountryId, { civ: number; mil: number }>();
  for (const s of Object.values(state.states)) {
    let t = out.get(s.owner);
    if (!t) out.set(s.owner, (t = { civ: 0, mil: 0, manpower: 0 }));
    const cap = captureFactories(s); // ヨーロッパ以外の国を取ったときの見えない上乗せ
    t.civ += s.civFactories + cap.civ;
    t.mil += s.milFactories + cap.mil;
    t.manpower += s.manpower * manpowerFactor(state, s.core, s.owner) + captureManpower(s);
    const b = majorCaptureBase(s); // 大国がほかの国を取ったときの上乗せの元
    if (b.civ + b.mil > 0) {
      let tb = bases.get(s.owner);
      if (!tb) bases.set(s.owner, (tb = { civ: 0, mil: 0 }));
      tb.civ += b.civ;
      tb.mil += b.mil;
    }
  }
  for (const [c, b] of bases) {
    const m = majorCaptureFactories(b);
    const t = out.get(c)!;
    t.civ += m.civ;
    t.mil += m.mil;
  }
  // 同盟国への貸し出し：工場は借りた国の分として数える
  const involved = new Set<CountryId>();
  for (const l of state.loans ?? []) involved.add(l.from).add(l.to);
  for (const c of involved) {
    let t = out.get(c);
    if (!t) out.set(c, (t = { civ: 0, mil: 0, manpower: 0 }));
    const f = factoryTotals(state, c);
    t.civ = f.civ;
    t.mil = f.mil;
  }
  return out;
}

export function processEconomy(state: GameState, inCombat: Set<string>): void {
  const totals = countryTotals(state);
  const total = (c: CountryId) => totals.get(c) ?? { civ: 0, mil: 0, manpower: 0 };
  // 人的資源はまず既存の師団の補充に使い、残りで新しい師団を作る
  for (const country of activeCountries(state)) {
    country.manpowerPool += total(country.id).manpower * (1 + country.modifiers.manpower) + (country.manpowerDaily ?? 0);
  }
  reinforce(state, inCombat);

  for (const country of activeCountries(state)) {
    // ---- 建設（民需工場の建設力） ----
    let cp = total(country.id).civ * (1 + country.modifiers.construction);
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
    let pp = total(country.id).mil * (1 + country.modifiers.production);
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
    if (d.unsupplied > 0) {
      // 補給切れ：回復も補充もできない。猶予を過ぎると組織力が減り、長引くと消耗して消える（戦闘中でも同じ）
      if (isStarving(d)) d.org = Math.max(0, d.org - BALANCE.UNSUPPLIED_ORG_LOSS);
      if (d.unsupplied > BALANCE.SUPPLY_STARVE_DAYS) {
        d.strength -= BALANCE.UNSUPPLIED_ATTRITION;
        if (d.strength <= 0) {
          noteSupplyLoss(state, d.owner);
          delete state.divisions[d.id];
        }
      }
      continue;
    }
    if (inCombat.has(d.id)) continue;
    if (d.afloat) {
      // 沖で待機中：立て直しは遅く、少しずつ消耗する（帰還中は消耗しない）
      d.org = Math.min(maxOrg(d), d.org + BALANCE.ORG_RECOVERY * BALANCE.AFLOAT_ORG_FACTOR);
      // 海兵隊（独自の師団）は沖で待っても弱らない
      if (d.returnLeft <= 0 && !DIVISION_STATS[d.type].noAfloatAttrition) {
        d.strength -= BALANCE.AFLOAT_ATTRITION;
        if (d.strength <= 0) delete state.divisions[d.id];
      }
      continue;
    }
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
