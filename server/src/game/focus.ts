// 国家方針の効果
import type { CountryId, GameState } from '../../../shared/types';
import { getFocus } from '../data';
import { canStartFocus } from './commands';
import { addNews } from './helpers';
import { focusesOf } from '../data';

/** 今選べる国家方針 */
export function availableFocuses(state: GameState, c: CountryId): string[] {
  const country = state.countries[c];
  if (country.capitulated) return [];
  const saved = country.currentFocus;
  country.currentFocus = null; // 進行中かどうかは別に扱う
  const out = focusesOf(c)
    .filter((f) => f.id !== saved?.id && canStartFocus(state, c, f.id) === null)
    .map((f) => f.id);
  country.currentFocus = saved;
  return out;
}

export function applyFocusEffects(state: GameState, c: CountryId, focusId: string): void {
  const f = getFocus(focusId);
  if (!f) return;
  const country = state.countries[c];
  const e = f.effects;
  const m = country.modifiers;
  if (e.attackPct) m.attack += e.attackPct;
  if (e.defensePct) m.defense += e.defensePct;
  if (e.manpowerPct) m.manpower += e.manpowerPct;
  if (e.productionPct) m.production += e.productionPct;
  if (e.constructionPct) m.construction += e.constructionPct;
  if (e.seaAttackPct) m.seaAttack += e.seaAttackPct;
  if (e.manpowerFlat) country.manpowerPool += e.manpowerFlat;
  for (const w of e.warPrep ?? []) {
    if (w.target === 'all') m.warPrepAll += w.days;
    else m.warPrep[w.target] = (m.warPrep[w.target] ?? 0) + w.days;
  }
  if (e.factorySlots) addSlots(state, c, e.factorySlots);
  if (e.civFactories) addFactories(state, c, 'civ', e.civFactories);
  if (e.milFactories) addFactories(state, c, 'mil', e.milFactories);
  addNews(state, 'focus', `${country.name}が国家方針「${f.name}」を完了した。`, [c]);
}

function ownCoreStates(state: GameState, c: CountryId) {
  const capital = state.countries[c].capital;
  return Object.values(state.states)
    .filter((s) => s.owner === c && s.core === c)
    .sort((a, b) => (a.id === capital ? -1 : b.id === capital ? 1 : b.factorySlots - a.factorySlots || (a.id < b.id ? -1 : 1)));
}

function addSlots(state: GameState, c: CountryId, n: number): void {
  const list = ownCoreStates(state, c);
  if (list.length === 0) return;
  for (let i = 0; i < n; i++) list[i % list.length].factorySlots += 1;
}

/** 空き枠のある州に工場を足す。空きがなければ首都の枠を増やす */
function addFactories(state: GameState, c: CountryId, kind: 'civ' | 'mil', n: number): void {
  const list = ownCoreStates(state, c);
  if (list.length === 0) return;
  const queued = (sid: string) => state.countries[c].constructionQueue.filter((q) => q.stateId === sid).length;
  for (let i = 0; i < n; i++) {
    let target = list.find((s) => s.civFactories + s.milFactories + queued(s.id) < s.factorySlots);
    if (!target) {
      target = list[0];
      target.factorySlots += 1;
    }
    if (kind === 'civ') target.civFactories += 1;
    else target.milFactories += 1;
  }
}
