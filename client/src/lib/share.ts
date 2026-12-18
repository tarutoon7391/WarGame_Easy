// サーバーから毎日とどく状態は、中身が同じでも毎回まるごと新しい入れ物になる。
// 変わっていない部分は前の入れ物を使い回すことで、画面の「変わったところだけ描き直す」が効くようにする
import type { GameView } from '../../../shared/types';

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
}

/** 中身が同じ項目は前のものを使う。全部同じなら入れ物ごと前のものを返す */
function shareRecord<T>(prev: Record<string, T>, next: Record<string, T>): Record<string, T> {
  let changed = false;
  const out: Record<string, T> = {};
  const keys = Object.keys(next);
  for (const k of keys) {
    const p = prev[k];
    if (p !== undefined && same(p, next[k])) out[k] = p;
    else {
      out[k] = next[k];
      changed = true;
    }
  }
  if (!changed && keys.length === Object.keys(prev).length) return prev;
  return out;
}

function shareValue<T>(prev: T, next: T): T {
  return same(prev, next) ? prev : next;
}

export function shareView(prev: GameView | null, next: GameView): GameView {
  if (!prev || prev.roomId !== next.roomId) return next;
  const lastPrev = prev.news[prev.news.length - 1]?.id;
  const lastNext = next.news[next.news.length - 1]?.id;
  return {
    ...next,
    states: shareRecord(prev.states, next.states),
    countries: shareRecord(prev.countries, next.countries),
    divisions: shareRecord(prev.divisions, next.divisions),
    wars: shareValue(prev.wars, next.wars),
    declarations: shareValue(prev.declarations, next.declarations),
    proposals: shareValue(prev.proposals, next.proposals),
    allianceExits: shareValue(prev.allianceExits, next.allianceExits),
    joinRequests: shareValue(prev.joinRequests, next.joinRequests),
    warPacts: shareValue(prev.warPacts, next.warPacts),
    loans: shareValue(prev.loans, next.loans),
    peaceOffers: shareValue(prev.peaceOffers, next.peaceOffers),
    truces: shareValue(prev.truces, next.truces),
    peaceAsks: shareValue(prev.peaceAsks, next.peaceAsks),
    factions: shareValue(prev.factions, next.factions),
    battles: shareValue(prev.battles, next.battles),
    supplyBases: shareValue(prev.supplyBases, next.supplyBases),
    intel: shareValue(prev.intel, next.intel),
    worldline: shareValue(prev.worldline, next.worldline),
    chronicle: prev.chronicle.length === next.chronicle.length ? prev.chronicle : next.chronicle,
    history: prev.history.length === next.history.length ? prev.history : next.history,
    news: lastPrev === lastNext && prev.news.length === next.news.length ? prev.news : next.news,
  };
}
