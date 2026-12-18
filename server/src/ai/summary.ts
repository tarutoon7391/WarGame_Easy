// LLM作戦部に渡す「その国から見た状況の要約」
import { MAJOR_IDS, divisionKind } from '../../../shared/constants';
import { dayToIso } from '../../../shared/dates';
import type { CountryId, GameState } from '../../../shared/types';
import { getFocus } from '../data';
import { availableFocuses } from '../game/focus';
import { borderStates } from '../game/fronts';
import { truceLeft } from '../game/peace';
import { alliesOf, divisionsOf, enemiesOf, factoryTotals, victoryPointsOf } from '../game/helpers';

export type CountrySummary = ReturnType<typeof summarize>;

function divCounts(state: GameState, c: CountryId) {
  const divs = divisionsOf(state, c);
  return {
    infantry: divs.filter((d) => divisionKind(d.type) === 'infantry').length,
    tank: divs.filter((d) => divisionKind(d.type) === 'tank').length,
    averageStrength: divs.length ? Math.round(divs.reduce((s, d) => s + d.strength, 0) / divs.length) : 0,
  };
}

export function summarize(state: GameState, self: CountryId) {
  const me = state.countries[self];
  const f = factoryTotals(state, self);
  const capitalNeighborsLost = state.news
    .filter((n) => n.kind === 'capture' && n.countries.includes(self))
    .slice(-3)
    .map((n) => n.text);

  const others = MAJOR_IDS.filter((id) => id !== self).map((id) => {
    const c = state.countries[id];
    const of = factoryTotals(state, id);
    const border = c.capitulated ? [] : borderStates(state, self, id);
    return {
      id,
      name: c.name,
      capitulated: c.capitulated,
      civFactories: of.civ,
      milFactories: of.mil,
      divisions: divCounts(state, id),
      victoryPoints: victoryPointsOf(state, id),
      atWarWith: enemiesOf(state, id),
      allies: alliesOf(state, id),
      sharesBorderWithUs: border.length > 0,
      atWarWithUs: enemiesOf(state, self).includes(id),
      /** 停戦中なら、宣戦できない残りの日数（0 なら停戦していない） */
      truceDaysLeft: truceLeft(state, self, id),
    };
  });

  // 小国は、国境を接している・戦争中・宣戦を通告中のものだけ（全部渡すと長すぎる）
  const minors = Object.values(state.countries)
    .filter((c) => !c.major && !c.capitulated)
    .map((c) => ({ c, border: borderStates(state, self, c.id).length > 0 }))
    .filter(({ c, border }) => border || enemiesOf(state, self).includes(c.id) || state.declarations.some((d) => d.from === self && d.to === c.id))
    .map(({ c, border }) => {
      const f = factoryTotals(state, c.id);
      return {
        id: c.id,
        name: c.name,
        civFactories: f.civ,
        milFactories: f.mil,
        divisions: divisionsOf(state, c.id).length,
        victoryPoints: victoryPointsOf(state, c.id),
        sharesBorderWithUs: border,
        atWarWith: enemiesOf(state, c.id),
      };
    });

  return {
    date: dayToIso(state.day),
    endDate: '1939-12-31',
    self: {
      id: self,
      name: me.name,
      civFactories: f.civ,
      milFactories: f.mil,
      divisions: divCounts(state, self),
      manpower: Math.round(me.manpowerPool),
      victoryPoints: victoryPointsOf(state, self),
      atWarWith: enemiesOf(state, self),
      allies: alliesOf(state, self),
      currentFocus: me.currentFocus ? getFocus(me.currentFocus.id)?.name ?? null : null,
      completedFocuses: me.focusDone.map((id) => getFocus(id)?.name ?? id),
      productionQueue: me.productionQueue.length,
      constructionQueue: me.constructionQueue.length,
      offensivesOn: me.offensives,
    },
    others,
    minors,
    pendingWarDeclarations: state.declarations.map((d) => ({ from: d.from, to: d.to, daysLeft: d.daysLeft })),
    incomingAllianceProposals: state.proposals.filter((p) => p.to === self).map((p) => p.from),
    outgoingAllianceProposals: state.proposals.filter((p) => p.from === self).map((p) => p.to),
    battles: state.battles
      .filter((b) => b.attackers.includes(self) || b.defenders.includes(self))
      .map((b) => ({
        state: state.states[b.stateId].name,
        attackers: b.attackers,
        defenders: b.defenders,
        attackerOrg: Math.round(b.attackerOrg * 100) / 100,
        defenderOrg: Math.round(b.defenderOrg * 100) / 100,
      })),
    recentEvents: state.news.slice(-12).map((n) => `${dayToIso(n.day)} ${n.text}`),
    recentLosses: capitalNeighborsLost,
    availableFocuses: availableFocuses(state, self).map((id) => {
      const fo = getFocus(id)!;
      return { id, name: fo.name, description: fo.description };
    }),
    currentPolicy: me.policy,
  };
}
