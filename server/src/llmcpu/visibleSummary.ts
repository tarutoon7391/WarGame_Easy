// LLM CPU国に渡す状況の要約。その国から「見えていい情報」だけを短い文章にする
// 入れるもの：自国の工場・師団、国境を接する国の戦力、同盟関係（公表されている）、直近の大きな出来事（ニュース欄に出たもの）
// 入れないもの：国境を接していない国の戦力、他国の生産・国家方針・作戦、非公開の提案
import { divisionKind } from '../../../shared/constants';
import { dayToIso } from '../../../shared/dates';
import type { CountryId, GameState, NewsKind } from '../../../shared/types';
import { borderStates } from '../game/fronts';
import { alliesOf, divisionsOf, enemiesOf, factoryTotals, victoryPointsOf } from '../game/helpers';

/** 大きな出来事として渡すニュースの種類 */
const BIG_NEWS: NewsKind[] = ['war', 'declaration', 'capitulation', 'alliance', 'peace', 'capture'];
const RECENT_NEWS = 8;

function divCount(state: GameState, c: CountryId): { inf: number; tank: number } {
  const divs = divisionsOf(state, c);
  return { inf: divs.filter((d) => divisionKind(d.type) === 'infantry').length, tank: divs.filter((d) => divisionKind(d.type) === 'tank').length };
}

/** 国境を接している国（降伏済みは除く） */
export function neighborsOf(state: GameState, self: CountryId): CountryId[] {
  return Object.values(state.countries)
    .filter((c) => c.id !== self && !c.capitulated && borderStates(state, self, c.id).length > 0)
    .map((c) => c.id)
    .sort();
}

/** 人間のプレイヤーが動かしている国（自国と降伏済みは除く） */
export function humanCountries(state: GameState, self: CountryId): CountryId[] {
  return Object.values(state.countries)
    .filter((c) => c.id !== self && c.controller === 'human' && !c.capitulated)
    .map((c) => c.id)
    .sort();
}

export function visibleSummary(state: GameState, self: CountryId): string {
  const me = state.countries[self];
  const name = (id: CountryId) => `${state.countries[id].name}(${id})`;
  const list = (ids: CountryId[]) => (ids.length ? ids.map(name).join('、') : 'なし');
  const f = factoryTotals(state, self);
  const d = divCount(state, self);
  const lines: string[] = [];
  lines.push(`日付: ${dayToIso(state.day)}（終戦 1939-12-31）`);
  lines.push(`自国 ${name(self)}: 民需工場${f.civ} 軍需工場${f.mil} 歩兵${d.inf}個師団 戦車${d.tank}個師団 勝利点${victoryPointsOf(state, self)}`);
  lines.push(`自国の同盟国: ${list(alliesOf(state, self))}`);
  // どの国を人間が動かしているかはロビーで公開されている
  lines.push(`人間のプレイヤーが動かす国: ${list(humanCountries(state, self))}`);
  lines.push(`自国が戦争中の相手: ${list(enemiesOf(state, self))}`);

  const near = neighborsOf(state, self);
  lines.push('国境を接する国:');
  if (near.length === 0) lines.push('- なし');
  for (const id of near) {
    const c = state.countries[id];
    const nd = divCount(state, id);
    const allies = alliesOf(state, id);
    const wars = enemiesOf(state, id);
    lines.push(
      `- ${name(id)}${c.major ? '［主要国］' : '［小国］'}${c.controller === 'human' ? '［人間］' : ''}: 歩兵${nd.inf} 戦車${nd.tank}` +
        (allies.length ? ` 同盟:${allies.join(',')}` : '') +
        (wars.length ? ` 戦争中:${wars.join(',')}` : ''),
    );
  }

  // 宣戦の通告は公表される（ニュースに出る）ので、自国に関係するものだけ渡す
  const decl = state.declarations.filter((x) => x.from === self || x.to === self);
  if (decl.length) {
    lines.push(`宣戦の通告: ${decl.map((x) => `${x.from}→${x.to}（あと${x.daysLeft}日）`).join('、')}`);
  }
  const incoming = state.proposals.filter((p) => p.to === self).map((p) => p.from);
  if (incoming.length) lines.push(`自国に届いている同盟の申し込み: ${list(incoming)}`);

  const news = state.news.filter((n) => BIG_NEWS.includes(n.kind)).slice(-RECENT_NEWS);
  lines.push('直近の大きな出来事:');
  if (news.length === 0) lines.push('- なし');
  for (const n of news) lines.push(`- ${dayToIso(n.day)} ${n.text}`);
  if (me.capitulated) lines.push('自国は降伏している。');
  return lines.join('\n');
}
