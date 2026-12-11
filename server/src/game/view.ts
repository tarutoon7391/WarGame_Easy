// 国ごとに見せる情報を作る。Phase 1 は全部見せるが、送信は必ずここを通す（オンライン版で霧を入れるため）
import { BALANCE, END_DAY, SPEED_OPTIONS, START_DATE } from '../../../shared/constants';
import { isoToDay } from '../../../shared/dates';
import type { CountryId, GameState, GameView, StaticData } from '../../../shared/types';
import { loadGameData } from '../data';

export function buildView(state: GameState, viewer: CountryId | null): GameView {
  const { rngState: _r, nextId: _n, edges: _e, supplyLog: _s, routes: _ro, ...rest } = state;
  return {
    ...structuredClone(rest),
    news: state.news.slice(-BALANCE.NEWS_KEEP),
    viewer,
  };
}

export function buildStaticData(state: GameState): StaticData {
  return {
    edges: state.edges,
    focuses: loadGameData().focuses,
    startDate: START_DATE,
    endDay: state.suddenDeath ? isoToDay(BALANCE.SUDDEN_DEATH_LIMIT) : END_DAY,
    speedOptions: SPEED_OPTIONS,
  };
}
