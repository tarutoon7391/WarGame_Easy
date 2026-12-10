// 1日の処理の流れ（順番が大事）
import { BALANCE, END_DAY, MAJOR_IDS } from '../../../shared/constants';
import type { Command, CountryId, GameState } from '../../../shared/types';
import { revealRoutes } from '../ai/routes';
import { processCombat } from './combat';
import { processCommands } from './commands';
import { advanceDeclarations, checkCapitulations, expireProposals, relocateStranded } from './diplomacy';
import { processEconomy, processFocus } from './economy';
import type { TickContext } from './events';
import { applyFocusEffects } from './focus';
import { planFronts, runOffensives } from './fronts';
import { advanceGoals, clearStaleHalts, updateAfloat } from './orders';
import { activeMajors, addNews, victoryPointsOf } from './helpers';
import { processMovement } from './movement';
import { updateSupply } from './supply';

/**
 * 1日進める。
 * 命令キュー → 宣戦の準備 → 戦線の配置・攻勢 → 移動 → 戦闘 → 占領・退却 → 生産・建設
 * → 国家方針 → 人的資源 → 降伏判定 → 勝敗判定
 * （AI現場層が翌日の命令を作るのは呼び出し側 Room の役目）
 */
export function runDay(state: GameState, ctx: TickContext, queue: Command[]): void {
  if (state.gameOver) return;
  processCommands(state, ctx, queue);
  revealRoutes(state); // IF世界線：その日が来たら、AIの国が選んだ道を明かす
  advanceDeclarations(state, ctx);
  expireProposals(state);
  planFronts(state);
  runOffensives(state);
  updateAfloat(state); // 沖で待機している師団：再上陸・帰還
  advanceGoals(state); // 命令された行き先へ1歩進める
  processMovement(state, ctx);
  const inCombat = processCombat(state, ctx); // 占領・退却も含む
  relocateStranded(state);
  clearStaleHalts(state);
  updateSupply(state); // 占領のあとで、補給が届いているかを調べる
  processEconomy(state, inCombat); // 生産・建設・人的資源・回復
  processFocus(state, (c, f) => applyFocusEffects(state, c, f));
  checkCapitulations(state, ctx);
  checkVictory(state);
  // 勝利点の移り変わりを記録（30日ごとと、終わった日）
  if (state.gameOver || state.day % BALANCE.HISTORY_INTERVAL_DAYS === 0) {
    if (state.history[state.history.length - 1]?.day !== state.day) state.history.push({ day: state.day, vp: scores(state) });
  }
  if (!state.gameOver) state.day += 1;
}

export function scores(state: GameState): Record<CountryId, number> {
  const out = {} as Record<CountryId, number>;
  for (const id of MAJOR_IDS) out[id] = victoryPointsOf(state, id);
  return out;
}

export function checkVictory(state: GameState): void {
  if (state.gameOver) return;
  // 勝敗は主要国だけで決める（小国は数えない）
  const active = activeMajors(state);
  if (active.length === 1) {
    const winner = active[0].id;
    state.gameOver = { winner, reason: 'conquest', scores: scores(state), day: state.day };
    addNews(state, 'game', `ほかの主要国がすべて降伏した。${active[0].name}の勝利！`, [winner]);
    state.paused = true;
    return;
  }
  if (state.day >= END_DAY) {
    const sc = scores(state);
    const winner = [...MAJOR_IDS].sort((a, b) => sc[b] - sc[a] || (a < b ? -1 : 1))[0];
    state.gameOver = { winner, reason: 'victoryPoints', scores: sc, day: state.day };
    addNews(state, 'game', `1939年12月31日、終戦。勝利点${sc[winner]}で${state.countries[winner].name}の勝利！`, [winner]);
    state.paused = true;
  }
}
