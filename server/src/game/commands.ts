// 命令の検証と実行。人間もAIも同じ関数を通る（送り主は区別しない）
import { BALANCE, DIVISION_STATS, FACTORY_COST, canBuildDivision } from '../../../shared/constants';
import type { Command, CountryId, Division, GameState } from '../../../shared/types';
import { getFocus } from '../data';
import { revealIfRouteDriven } from '../ai/routes';
import { answerJoinRequest, beginDeclaration, canAlly, cancelLeaveAlliance, cancelPact, exitOf, formAlliance, noticeLeaveAlliance, proposeAlliance, proposeWarPact, respondPact } from './diplomacy';
import { lend, recallLoan } from './loans';
import { proposePeace, respondPeace, truceLeft } from './peace';
import type { TickContext } from './events';
import { advanceGoal, goalPath, haltAction, startReturn, stopDivision } from './orders';
import { canFrontAgainst } from './fronts';
import { openingAllianceBlock, openingWarBlock } from './opening';

export { stopDivision };
import { addNews, atWar, countryName, isCountryId, isFriendly, newId, sameFaction } from './helpers';

/** 命令キューをまとめて処理する（tick の最初に呼ぶ） */
export function processCommands(state: GameState, ctx: TickContext, queue: Command[]): void {
  for (const cmd of queue) {
    let reason: string | null;
    try {
      reason = applyCommand(state, ctx, cmd);
    } catch (err) {
      reason = '命令の処理中にエラーが起きました';
      console.error('[command]', err);
    }
    if (reason) ctx.rejected.push({ command: cmd, reason });
  }
}

/** 命令を検証して実行する。不正なら理由を返して何もしない */
export function applyCommand(state: GameState, ctx: TickContext, cmd: Command): string | null {
  if (!cmd || typeof cmd !== 'object' || !isCountryId(state, (cmd as Command).countryId)) return '命令の形が正しくありません';
  const country = state.countries[cmd.countryId];
  if (country.capitulated) return '降伏した国は命令できません';
  if (state.gameOver) return 'ゲームは終了しています';

  switch (cmd.type) {
    case 'move':
      // 手で動かすと、集結の戻り先と守備の割り当てが外れる
      for (const d of ownDivisions(state, cmd.countryId, cmd.divisionIds)) {
        d.rallyFrom = null;
        d.garrison = null;
      }
      return applyMove(state, cmd);
    case 'assignFront': {
      // 守備の師団は国境の割り当てでは動かさない（先に守備を解く）
      const free = ownDivisions(state, cmd.countryId, cmd.divisionIds).filter((d) => !d.garrison);
      if (Array.isArray(cmd.divisionIds) && cmd.divisionIds.length > 0 && free.length === 0) return '守備の師団は国境へ割り当てられません（先に守備を解いてください）';
      for (const d of free) d.rallyFrom = null;
      return applyAssignFront(state, { ...cmd, divisionIds: free.map((d) => d.id) });
    }
    case 'assignGarrison':
      return applyGarrison(state, cmd.countryId, cmd.divisionIds, cmd.stateId);
    case 'setOffensive': {
      if (!isCountryId(state, cmd.targetCountryId) || cmd.targetCountryId === cmd.countryId) return '相手国が正しくありません';
      if (cmd.on && country.controller === 'human' && !canFrontAgainst(state, cmd.countryId, cmd.targetCountryId)) return '自国か同盟国が接していない国には攻勢をかけられません';
      const set = new Set(country.offensives);
      if (cmd.on) set.add(cmd.targetCountryId);
      else set.delete(cmd.targetCountryId);
      country.offensives = [...set];
      if (Array.isArray(cmd.attackerIds)) {
        // 選ばれた師団だけが攻め込み、ほかはその国境の守りに残る
        const attackers = new Set(cmd.attackerIds);
        for (const d of Object.values(state.divisions)) {
          if (d.owner !== cmd.countryId || d.front !== cmd.targetCountryId) continue;
          d.hold = !attackers.has(d.id);
        }
      }
      return null;
    }
    case 'build':
      return applyBuild(state, cmd);
    case 'cancelBuild': {
      const before = country.productionQueue.length + country.constructionQueue.length;
      country.productionQueue = country.productionQueue.filter((q) => q.id !== cmd.queueItemId);
      country.constructionQueue = country.constructionQueue.filter((q) => q.id !== cmd.queueItemId);
      return before === country.productionQueue.length + country.constructionQueue.length ? 'その項目はありません' : null;
    }
    case 'startFocus': {
      const reason = canStartFocus(state, cmd.countryId, cmd.focusId);
      if (reason) return reason;
      country.currentFocus = { id: cmd.focusId, daysLeft: BALANCE.FOCUS_DAYS };
      return null;
    }
    case 'declareWar': {
      const t = cmd.targetCountryId;
      if (!isCountryId(state, t) || t === cmd.countryId) return '相手国が正しくありません';
      if (state.countries[t].capitulated) return '相手はすでに降伏しています';
      if (atWar(state, cmd.countryId, t)) return 'すでに戦争中です';
      if (sameFaction(state, cmd.countryId, t) && !exitOf(state, cmd.countryId) && !exitOf(state, t)) return '同盟国には宣戦できません（先に同盟の解除を通告）';
      if (state.declarations.some((d) => d.from === cmd.countryId && d.to === t)) return 'すでに宣戦布告を通告しています';
      const truce = truceLeft(state, cmd.countryId, t);
      if (truce > 0) return `停戦中です（あと${truce}日は宣戦できません）`;
      // 試合開始から1か月は、人もAIも宣戦できない
      const opening = openingWarBlock(state);
      if (opening) return opening;
      revealIfRouteDriven(state, cmd.countryId, 'war', t);
      beginDeclaration(state, ctx, cmd.countryId, t);
      return null;
    }
    case 'proposeAlliance': {
      const t = cmd.targetCountryId;
      if (!isCountryId(state, t)) return '相手国が正しくありません';
      // 小国が入る同盟は、人間が動かす小国から申し込むときだけ（AIの小国は申し込まない。主要国から小国へも申し込めない）
      if (!country.major && country.controller !== 'human') return 'AIの小国は同盟を申し込みません';
      // 主要国から小国へは、人間が動かす主要国だけ（AIの主要国は今までどおり小国へは申し込まない）
      if (country.major && !state.countries[t].major && country.controller !== 'human') return 'AIの主要国は小国へ同盟を申し込みません';
      const reason = canAlly(state, cmd.countryId, t) ?? openingAllianceBlock(state, cmd.countryId, t);
      if (reason) return reason;
      if (state.proposals.some((p) => (p.from === cmd.countryId && p.to === t) || (p.from === t && p.to === cmd.countryId))) {
        return 'すでに同盟の提案が出ています';
      }
      revealIfRouteDriven(state, cmd.countryId, 'alliance', t);
      proposeAlliance(state, ctx, cmd.countryId, t);
      return null;
    }
    case 'respondAlliance': {
      const from = cmd.fromCountryId;
      const idx = state.proposals.findIndex((p) => p.from === from && p.to === cmd.countryId);
      if (idx < 0) return 'その同盟提案はありません';
      state.proposals.splice(idx, 1);
      if (!cmd.accept) {
        addNews(state, 'alliance', `${country.name}は${countryName(state, from)}の同盟提案を断った。`, [from, cmd.countryId]);
        return null;
      }
      const reason = canAlly(state, from, cmd.countryId) ?? openingAllianceBlock(state, from, cmd.countryId);
      if (reason) return reason;
      formAlliance(state, ctx, from, cmd.countryId);
      return null;
    }
    case 'leaveAlliance':
      return noticeLeaveAlliance(state, ctx, cmd.countryId);
    case 'cancelLeaveAlliance':
      return cancelLeaveAlliance(state, cmd.countryId);
    case 'rallyCapital':
      return applyRally(state, cmd.countryId, cmd.divisionIds, cmd.toStateId);
    case 'cancelRally':
      return applyCancelRally(state, cmd.countryId);
    case 'setAutoBuild': {
      const cur = country.autoBuild ?? { factories: false, divisions: false };
      country.autoBuild = {
        factories: typeof cmd.factories === 'boolean' ? cmd.factories : cur.factories,
        divisions: typeof cmd.divisions === 'boolean' ? cmd.divisions : cur.divisions,
      };
      return null;
    }
    case 'respondJoinWar':
      return answerJoinRequest(state, ctx, cmd.countryId, cmd.requestId, !!cmd.join);
    case 'proposeWar': {
      if (!isCountryId(state, cmd.targetCountryId) || !isCountryId(state, cmd.toCountryId)) return '相手国が正しくありません';
      return proposeWarPact(state, cmd.countryId, cmd.toCountryId, cmd.targetCountryId);
    }
    case 'respondWarPact':
      return respondPact(state, cmd.pactId, cmd.countryId, !!cmd.accept);
    case 'cancelWarPact':
      return cancelPact(state, cmd.pactId, cmd.countryId);
    case 'lend':
      return lend(state, cmd.countryId, cmd.toCountryId, cmd.civ, cmd.mil, cmd.manpower);
    case 'recallLoan':
      return recallLoan(state, cmd.countryId, cmd.loanId);
    case 'proposePeace':
      if (!isCountryId(state, cmd.targetCountryId)) return '相手国が正しくありません';
      return proposePeace(state, cmd.countryId, cmd.targetCountryId);
    case 'respondPeace':
      return respondPeace(state, cmd.countryId, cmd.offerId, !!cmd.accept);
    default:
      return '知らない命令です';
  }
}

function ownDivisions(state: GameState, countryId: CountryId, ids: unknown): Division[] {
  if (!Array.isArray(ids)) return [];
  const out: Division[] = [];
  for (const id of ids) {
    const d = typeof id === 'string' ? state.divisions[id] : undefined;
    if (d && d.owner === countryId) out.push(d);
  }
  return out;
}

/**
 * 移動の命令。行き先（隣でなくてもよい）を覚えさせ、着くまで進ませる。
 * 味方の州は通り、戦争中の敵の州は攻めながら進む。道がなければ断る。
 */
function applyMove(state: GameState, cmd: Extract<Command, { type: 'move' }>): string | null {
  const target = state.states[cmd.toStateId];
  if (!target) return '移動先の州がありません';
  const divs = ownDivisions(state, cmd.countryId, cmd.divisionIds);
  if (divs.length === 0) return '自国の師団が指定されていません';
  const owner = target.owner;
  const friendly = isFriendly(state, cmd.countryId, owner);
  if (!friendly && !atWar(state, cmd.countryId, owner)) return '戦争中でない国の州には入れません';

  let moved = 0;
  for (const d of divs) {
    if (d.afloat) {
      // 沖にいる師団：目の前の州を指せばもう一度上陸、ほかを指せば出発地へ帰ってから向かう
      const off = d.attacking ?? d.haltedAt;
      d.front = null;
      d.frontStateId = null;
      if (cmd.toStateId === off) {
        d.goal = cmd.toStateId;
        d.returnLeft = 0;
        d.returnTotal = 0;
      } else {
        if (d.returnLeft <= 0) startReturn(state, d);
        d.goal = cmd.toStateId === d.stateId ? null : cmd.toStateId;
      }
      moved++;
      continue;
    }
    if (d.stateId === cmd.toStateId) {
      // その場にとどまる（移動・攻撃の取り消し）
      d.front = null;
      d.frontStateId = null;
      stopDivision(d);
      moved++;
      continue;
    }
    if (!goalPath(state, d, cmd.toStateId)) continue; // 道がない師団は動かさない
    // 手動の移動は国境の割り当てを外す
    d.front = null;
    d.frontStateId = null;
    haltAction(d);
    d.haltedAt = null;
    d.goal = cmd.toStateId;
    advanceGoal(state, d); // 今日から動き出す
    moved++;
  }
  return moved > 0 ? null : 'その州へ行ける道がありません';
}

/**
 * 集結：自国の師団を首都（toStateId があればその自国か同盟国の州）へ向かわせる。前にいた場所（国境の割り当て・州）を覚えておく。
 * もうその州にいる師団は動かさない
 */
function applyRally(state: GameState, countryId: CountryId, divisionIds?: string[], toStateId?: string): string | null {
  let to: string;
  if (toStateId !== undefined) {
    if (typeof toStateId !== 'string' || !state.states[toStateId]) return '州が正しくありません';
    if (!isFriendly(state, countryId, state.states[toStateId].owner)) return '自国か同盟国の州にしか集結できません';
    to = toStateId;
  } else {
    const capital = state.countries[countryId].capital;
    if (!capital || state.states[capital]?.owner !== countryId) return '首都がありません';
    to = capital;
  }
  // 守備の師団は集結では動かさない
  const divs = (divisionIds ? ownDivisions(state, countryId, divisionIds) : Object.values(state.divisions).filter((d) => d.owner === countryId)).filter(
    (d) => !d.garrison && (toStateId === undefined || d.stateId !== to || d.afloat),
  );
  if (divs.length === 0) return '師団がいません';
  const before = new Map(divs.map((d) => [d.id, d.rallyFrom ?? { front: d.front, stateId: d.stateId }]));
  const reason = applyMove(state, { type: 'move', countryId, divisionIds: divs.map((d) => d.id), toStateId: to });
  for (const d of divs) if (state.divisions[d.id]) d.rallyFrom = before.get(d.id)!;
  return reason;
}

/**
 * 守備：師団をその自国か同盟国の州の守備にする。州にいなければそこへ向かわせる（国境の割り当て・集結の戻り先は外す）。
 * stateId が null なら守備を解く（その場にとどまる）
 */
function applyGarrison(state: GameState, countryId: CountryId, divisionIds: unknown, stateId: unknown): string | null {
  const divs = ownDivisions(state, countryId, divisionIds);
  if (divs.length === 0) return '自国の師団が指定されていません';
  if (stateId === null) {
    for (const d of divs) d.garrison = null;
    return null;
  }
  if (typeof stateId !== 'string' || !state.states[stateId]) return '州が正しくありません';
  if (!isFriendly(state, countryId, state.states[stateId].owner)) return '自国か同盟国の州にしか守備を置けません';
  for (const d of divs) {
    d.front = null;
    d.frontStateId = null;
    d.hold = false;
    d.frontLine = undefined;
    d.rallyFrom = null;
    d.garrison = stateId;
  }
  // 州にいない（沖にいる）師団はそこへ向かわせ、州にいる師団はその場で止める（道がない師団は、道ができたら戻る）
  applyMove(state, { type: 'move', countryId, divisionIds: divs.map((d) => d.id), toStateId: stateId });
  return null;
}

/** 集結を解除：集結した師団を、集結の前の国境・州へ戻す */
function applyCancelRally(state: GameState, countryId: CountryId): string | null {
  const divs = Object.values(state.divisions).filter((d) => d.owner === countryId && d.rallyFrom);
  if (divs.length === 0) return '集結中の師団がいません';
  const byState = new Map<string, string[]>();
  for (const d of divs) {
    const from = d.rallyFrom!;
    d.rallyFrom = null;
    const t = from.front;
    if (t && !state.countries[t].capitulated && !sameFaction(state, countryId, t)) {
      // 国境に割り当てられていた師団は、その国境へ戻す（配置は戦線の自動移動にまかせる）
      if (!d.afloat) {
        d.goal = null;
        d.haltedAt = null;
      }
      d.front = t;
      d.frontStateId = null;
      continue;
    }
    if (!state.states[from.stateId] || !isFriendly(state, countryId, state.states[from.stateId].owner)) {
      // 元の州が敵に取られた：止まるだけ
      if (!d.afloat) {
        d.goal = null;
        d.haltedAt = null;
      }
      continue;
    }
    const list = byState.get(from.stateId) ?? [];
    list.push(d.id);
    byState.set(from.stateId, list);
  }
  for (const [to, ids] of byState) applyMove(state, { type: 'move', countryId, divisionIds: ids, toStateId: to });
  return null;
}

function applyAssignFront(state: GameState, cmd: Extract<Command, { type: 'assignFront' }>): string | null {
  const divs = ownDivisions(state, cmd.countryId, cmd.divisionIds);
  if (divs.length === 0) return '自国の師団が指定されていません';
  const t = cmd.targetCountryId;
  if (!isCountryId(state, t)) return '相手国が正しくありません';
  if (t === cmd.countryId) {
    for (const d of divs) {
      d.front = null;
      d.frontStateId = null;
      d.hold = false;
      d.frontLine = undefined;
    }
    return null;
  }
  if (state.countries[t].capitulated) return '相手はすでに降伏しています';
  if (sameFaction(state, cmd.countryId, t)) return '同盟国との国境には割り当てられません';
  // 人間の国は、自国が接している国（陸か海上ルート。戦争前でも小国でもよい）と、同盟国の領土に接している敵だけ。AIは今までどおり同盟国の国境も使う
  if (state.countries[cmd.countryId].controller === 'human' && !canFrontAgainst(state, cmd.countryId, t)) return '自国か同盟国が接していない国には割り当てられません';
  let line: string[] | undefined;
  if (Array.isArray(cmd.line) && cmd.line.length) {
    line = [...new Set(cmd.line.filter((x): x is string => typeof x === 'string' && Object.hasOwn(state.states, x)))].slice(0, 300).sort();
    if (!line.length) line = undefined;
  }
  const key = (l: string[] | undefined) => (l ?? []).join(',');
  for (const d of divs) {
    if (d.front !== t || key(d.frontLine) !== key(line)) {
      d.front = t;
      d.frontStateId = null;
      d.hold = false;
      d.frontLine = line;
    }
  }
  return null;
}

/** 州に建てられる残りの枠（キューに入っている分も引く） */
export function freeSlots(state: GameState, countryId: CountryId, stateId: string): number {
  const s = state.states[stateId];
  if (!s || s.owner !== countryId) return 0;
  const queued = state.countries[countryId].constructionQueue.filter((q) => q.stateId === stateId).length;
  return s.factorySlots - s.civFactories - s.milFactories - queued;
}

/** 工場を建てる州を自動で選ぶ（中核州で空きが多い順） */
export function pickFactoryState(state: GameState, countryId: CountryId): string | null {
  let best: string | null = null;
  let bestScore = -Infinity;
  for (const s of Object.values(state.states)) {
    if (s.owner !== countryId) continue;
    const free = freeSlots(state, countryId, s.id);
    if (free <= 0) continue;
    const score = free + (s.core === countryId ? 100 : 0) + (s.isCapital ? 5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = s.id;
    }
  }
  return best;
}

function applyBuild(state: GameState, cmd: Extract<Command, { type: 'build' }>): string | null {
  const country = state.countries[cmd.countryId];
  if (cmd.item !== 'civFactory' && cmd.item !== 'milFactory') {
    if (!Object.hasOwn(DIVISION_STATS, cmd.item)) return 'その師団はありません';
    if (!canBuildDivision(country, cmd.item)) return 'その師団はこの国では作れません';
    if (country.productionQueue.length >= BALANCE.MAX_QUEUE) return '生産キューがいっぱいです';
    country.productionQueue.push({
      id: newId(state, 'p'),
      item: cmd.item,
      progress: 0,
      cost: DIVISION_STATS[cmd.item].cost,
    });
    return null;
  }
  if (cmd.item === 'civFactory' || cmd.item === 'milFactory') {
    if (country.constructionQueue.length >= BALANCE.MAX_QUEUE) return '建設キューがいっぱいです';
    const stateId = cmd.stateId ?? pickFactoryState(state, cmd.countryId);
    if (!stateId) return '工場を建てる空き枠がありません';
    const s = state.states[stateId];
    if (!s) return '州がありません';
    if (s.owner !== cmd.countryId) return '自国の州ではありません';
    if (freeSlots(state, cmd.countryId, stateId) <= 0) return 'この州には空き枠がありません';
    country.constructionQueue.push({
      id: newId(state, 'c'),
      item: cmd.item,
      stateId,
      progress: 0,
      cost: FACTORY_COST,
    });
    return null;
  }
  return '作れないものです';
}

export function canStartFocus(state: GameState, countryId: CountryId, focusId: string): string | null {
  const country = state.countries[countryId];
  const f = getFocus(focusId);
  if (!f || f.country !== countryId) return 'その国家方針はありません';
  if (country.currentFocus) return '別の国家方針を進めています';
  if (country.focusDone.includes(focusId)) return 'すでに完了しています';
  if (!f.requires.every((r) => country.focusDone.includes(r))) return '前提の国家方針が終わっていません';
  if (f.requiresAny && f.requiresAny.length && !f.requiresAny.some((r) => country.focusDone.includes(r))) {
    return '前提の国家方針が終わっていません';
  }
  if (f.exclusive && f.exclusive.some((x) => country.focusDone.includes(x))) return '両立しない国家方針を選んでいます';
  return null;
}
