// 開戦前の静かな1か月：試合開始からしばらくは宣戦できず、AIどうしの同盟も組めない
import { BALANCE } from '../../../shared/constants';
import { dayToJapanese } from '../../../shared/dates';
import type { CountryId, GameState } from '../../../shared/types';

/** 宣戦とAIどうしの同盟が解禁されるまでの日数（0 なら解禁済み）。ゲーム内の日付で数える */
export function openingPeaceLeft(state: GameState): number {
  return Math.max(0, BALANCE.OPENING_PEACE_DAYS - state.day);
}

/** 宣戦が解禁される日（「1936年2月1日」） */
export function openingPeaceEndText(): string {
  return dayToJapanese(BALANCE.OPENING_PEACE_DAYS);
}

/** 今は宣戦できないなら、その理由（人に見せる文）。できるなら null */
export function openingWarBlock(state: GameState): string | null {
  const left = openingPeaceLeft(state);
  if (left <= 0) return null;
  return `試合開始から1か月は宣戦できません（${openingPeaceEndText()}から。あと${left}日）`;
}

/** a と b がどちらもAIの国で、まだAIどうしの同盟が組めない時期なら、その理由。組めるなら null */
export function openingAllianceBlock(state: GameState, a: CountryId, b: CountryId): string | null {
  const left = openingPeaceLeft(state);
  if (left <= 0) return null;
  if (state.countries[a]?.controller !== 'ai' || state.countries[b]?.controller !== 'ai') return null;
  return `試合開始から1か月はAIの国どうしで同盟を組めません（${openingPeaceEndText()}から。あと${left}日）`;
}
