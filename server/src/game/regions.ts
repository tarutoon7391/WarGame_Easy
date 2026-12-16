// 地域の恵み：ヨーロッパ以外の地域を押さえた国に、工場・人的資源・攻撃などの上乗せと勝利点を与える。
// 決まりと数値は shared/regions.ts。毎日、占領と降伏のあとに段階を数え直す
import {
  ASIA_TITLE,
  REGION_HALF,
  REGION_BY_ID,
  type RegionId,
  type RegionTier,
  type RegionTiers,
  describeBonus,
  hasAsiaBonus,
  regionBonusAt,
  regionBonusTotal,
  regionOfCore,
  regionShares,
  tierFor,
} from '../../../shared/regions';
import type { Country, CountryId, GameState } from '../../../shared/types';
import { addNews } from './helpers';

/** 割合の恵みを modifiers に足す（sign = -1 で取り除く） */
function applyPct(country: Country, tiers: RegionTiers | undefined, sign: 1 | -1): void {
  const b = regionBonusTotal(tiers);
  country.modifiers.manpower += sign * b.manpower;
  country.modifiers.attack += sign * b.attack;
  country.modifiers.defense += sign * b.defense;
  country.modifiers.seaAttack += sign * b.seaAttack;
}

/** 国の地域の段階を入れ替える（modifiers も入れ替える） */
export function setRegionTiers(state: GameState, c: CountryId, next: RegionTiers): void {
  const country = state.countries[c];
  applyPct(country, country.regions, -1);
  country.regions = Object.keys(next).length ? next : undefined;
  applyPct(country, country.regions, 1);
}

/** 毎日：国ごとの地域の段階を数え直す。変わったらニュースで知らせる */
export function updateRegions(state: GameState): void {
  // よその国のもともとの領土（地域のあるもの）を持っている国と、すでに段階がある国だけ調べる
  const candidates = new Set<CountryId>();
  for (const s of Object.values(state.states)) {
    if (s.owner !== s.core && regionOfCore(s.core)) candidates.add(s.owner);
  }
  for (const c of Object.values(state.countries)) if (c.regions) candidates.add(c.id);

  const states = Object.values(state.states);
  for (const c of candidates) {
    const country = state.countries[c];
    if (!country) continue;
    const prev = country.regions ?? {};
    const shares = country.capitulated ? {} : regionShares(states, c);
    const next: RegionTiers = {};
    for (const [id, e] of Object.entries(shares) as [RegionId, { share: number }][]) {
      const t = tierFor(e.share, (prev[id] ?? 0) as RegionTier);
      if (t > 0) next[id] = t as 1 | 2;
    }
    const ids = new Set<RegionId>([...(Object.keys(prev) as RegionId[]), ...(Object.keys(next) as RegionId[])]);
    let changed = false;
    for (const id of ids) {
      const a = prev[id] ?? 0;
      const b = next[id] ?? 0;
      if (a === b) continue;
      changed = true;
      if (!country.capitulated) announce(state, c, id, a, b);
    }
    if (!changed) continue;
    const hadAsia = hasAsiaBonus(country.regions);
    setRegionTiers(state, c, next);
    const hasAsia = hasAsiaBonus(country.regions);
    if (!country.capitulated && hasAsia !== hadAsia) {
      addNews(
        state,
        'region',
        hasAsia ? `${country.name}は東・東南・南アジアをすべて制覇し、「${ASIA_TITLE}」となった（攻撃+5%・防御+5%・勝利点+40）。` : `${country.name}は「${ASIA_TITLE}」の座を失った。`,
        [c],
      );
    }
  }
}

function announce(state: GameState, c: CountryId, id: RegionId, from: number, to: number): void {
  const name = state.countries[c].name;
  const r = REGION_BY_ID[id];
  if (to > from) {
    const what = describeBonus(regionBonusAt(id, to as 1 | 2));
    const text = to === 2 ? `${name}が${r.name}を制覇した。「${r.title}」（${what}）` : `${name}が${r.name}の${Math.round(REGION_HALF * 100)}%を押さえた。「${r.title}」の半分（${what}）`;
    addNews(state, 'region', text, [c]);
  } else if (to === 1) {
    addNews(state, 'region', `${name}は${r.name}の制覇を失った（恵みは半分に戻る）。`, [c]);
  } else {
    addNews(state, 'region', `${name}は${r.name}の恵みを失った。`, [c]);
  }
}
