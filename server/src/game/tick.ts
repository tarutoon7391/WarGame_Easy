// 1日の処理の流れ（順番が大事）
import { BALANCE, END_DAY, MAJOR_IDS, rankedIds } from '../../../shared/constants';
import { dayToJapanese, isoToDay } from '../../../shared/dates';
import type { Command, CountryId, GameState } from '../../../shared/types';
import { revealRoutes } from '../ai/routes';
import { processCombat } from './combat';
import { processCommands } from './commands';
import { advanceAllianceExits, advanceDeclarations, advanceJoinRequests, advanceWarPacts, checkCapitulations, expireProposals, relocateStranded } from './diplomacy';
import { settleLoans } from './loans';
import { processEconomy, processFocus } from './economy';
import type { TickContext } from './events';
import { applyFocusEffects } from './focus';
import { keepGarrisons, planFronts, runOffensives } from './fronts';
import { advanceGoals, clearStaleHalts, updateAfloat } from './orders';
import { activeContenders, addNews, victoryPointsOf } from './helpers';
import { processMovement } from './movement';
import { updateRegions } from './regions';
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
  advanceAllianceExits(state); // 同盟の解除通告：期限が来たら抜ける（同じ日の開戦より先に）
  settleLoans(state); // 同盟でなくなった国への貸し出しは返ってくる
  advanceDeclarations(state, ctx);
  advanceJoinRequests(state); // 参戦の確認：答えがないまま期限が来たら参加しない
  advanceWarPacts(state);
  expireProposals(state);
  keepGarrisons(state);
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
  updateRegions(state); // 地域の恵み：占領と併合のあとで、地域の支配を数え直す
  checkVictory(state);
  // 勝利点の移り変わりを記録（30日ごとと、終わった日）
  if (state.gameOver || state.day % BALANCE.HISTORY_INTERVAL_DAYS === 0) {
    if (state.history[state.history.length - 1]?.day !== state.day) state.history.push({ day: state.day, vp: scores(state) });
  }
  if (!state.gameOver) state.day += 1;
}

export function scores(state: GameState): Record<CountryId, number> {
  const out = {} as Record<CountryId, number>;
  for (const id of rankedIds(state)) out[id] = victoryPointsOf(state, id);
  return out;
}

export function checkVictory(state: GameState): void {
  if (state.gameOver) return;
  // 勝敗は主要国と、人が動かしている小国で決める（AIの小国は数えない）
  const active = activeContenders(state);
  const others = rankedIds(state).length > MAJOR_IDS.length ? 'ほかの主要国とプレイヤーの国' : 'ほかの主要国';
  if (active.length === 1) {
    const winner = active[0].id;
    state.gameOver = { winner, reason: 'conquest', scores: scores(state), day: state.day };
    addNews(state, 'game', `${others}がすべて降伏した。${active[0].name}の勝利！`, [winner]);
    state.paused = true;
    return;
  }
  if (state.suddenDeath) {
    // サドンデス：残った国（主要国と人の小国）がすべて同じ陣営になったら終わり（同盟なしなら最後の1国）
    const sideOf = (c: (typeof active)[number]) => c.faction ?? c.id;
    if (active.length > 0 && active.every((c) => sideOf(c) === sideOf(active[0]))) {
      const sc = scores(state);
      const winner = [...active].sort((a, b) => sc[b.id] - sc[a.id] || (a.id < b.id ? -1 : 1))[0].id;
      state.gameOver = { winner, reason: 'suddenDeath', scores: sc, day: state.day };
      const names = active.map((c) => c.name).join('・');
      addNews(state, 'game', `サドンデス決着。最後まで残った${names}の勝利！`, active.map((c) => c.id));
      state.paused = true;
      return;
    }
    if (state.day < isoToDay(BALANCE.SUDDEN_DEATH_LIMIT)) return;
    // 打ち切り：勝利点で決める
  } else if (state.day < END_DAY) return;
  {
    const sc = scores(state);
    const winner = rankedIds(state).sort((a, b) => sc[b] - sc[a] || (a < b ? -1 : 1))[0];
    state.gameOver = { winner, reason: 'victoryPoints', scores: sc, day: state.day };
    const when = state.suddenDeath ? `${dayToJapanese(state.day)}、決着がつかないまま打ち切り` : '1939年12月31日、終戦';
    addNews(state, 'game', `${when}。勝利点${sc[winner]}で${state.countries[winner].name}の勝利！`, [winner]);
    state.paused = true;
  }
}

