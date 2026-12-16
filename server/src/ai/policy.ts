// 方針の検証。LLM の返事はそのまま信じず、ここを通してから使う
import { LLM_SETTINGS } from '../../../shared/constants';
import type { CountryId, GameState, Policy } from '../../../shared/types';
import { availableFocuses } from '../game/focus';
import { isCountryId, sameFaction } from '../game/helpers';
import { truceLeft } from '../game/peace';

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

export function sanitizePolicy(state: GameState, self: CountryId, raw: unknown, previous: Policy): Policy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const others = Object.keys(state.countries).filter((id) => id !== self && !state.countries[id].capitulated);

  // 国家方針：選べるものだけ
  const available = availableFocuses(state, self);
  let nextFocusId: string | null = null;
  if (typeof r.nextFocusId === 'string' && available.includes(r.nextFocusId)) nextFocusId = r.nextFocusId;

  // 生産比率：合計1.0に正規化
  const pr = (r.productionRatio ?? {}) as Record<string, unknown>;
  let inf = num(pr.infantry);
  let tank = num(pr.tank);
  let fac = num(pr.factories);
  const total = inf + tank + fac;
  if (total <= 0) {
    ({ infantry: inf, tank, factories: fac } = previous.productionRatio);
  } else {
    inf /= total;
    tank /= total;
    fac /= total;
  }

  const countryList = (v: unknown): CountryId[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is CountryId => isCountryId(state, x) && others.includes(x)))] : [];

  const warTargets = countryList(r.warTargets).filter((t) => !sameFaction(state, self, t) && truceLeft(state, self, t) === 0);
  // 同盟は主要国どうしだけ
  const allianceProposals = countryList(r.allianceProposals).filter((t) => state.countries[t].major && !sameFaction(state, self, t));
  const pending = state.proposals.filter((p) => p.to === self).map((p) => p.from);
  const allianceResponses: Policy['allianceResponses'] = [];
  if (Array.isArray(r.allianceResponses)) {
    for (const x of r.allianceResponses) {
      if (!x || typeof x !== 'object') continue;
      const { from, accept } = x as Record<string, unknown>;
      if (isCountryId(state, from) && pending.includes(from) && typeof accept === 'boolean') {
        if (!allianceResponses.some((a) => a.from === from)) allianceResponses.push({ from, accept });
      }
    }
  }

  let statement = typeof r.statement === 'string' ? r.statement.replace(/\s+/g, ' ').trim() : '';
  if ([...statement].length > LLM_SETTINGS.STATEMENT_MAX) {
    statement = [...statement].slice(0, LLM_SETTINGS.STATEMENT_MAX - 1).join('') + '…';
  }

  return {
    nextFocusId,
    productionRatio: { infantry: round(inf), tank: round(tank), factories: round(fac) },
    warTargets,
    allianceProposals,
    allianceResponses,
    statement,
  };
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
