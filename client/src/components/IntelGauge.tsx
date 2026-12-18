// 同盟国以外の国の数字の代わりに出す、5段階のおおよその目安
import { INTEL_KIND_NAME, INTEL_LEVEL_NAME, intelRange, type IntelKind, type IntelLevel } from '../../../shared/intel';
import type { CountryId, GameView } from '../../../shared/types';
import { formatManpower } from '../lib/game';

/** その段階に入る数の範囲の文字（例：11〜30、81〜） */
export function intelRangeText(kind: IntelKind, level: IntelLevel): string {
  const r = intelRange(kind, level);
  const f = (n: number) => (kind === 'manpower' ? formatManpower(n) : String(n));
  return r.max === null ? `${f(r.min)}〜` : `${f(r.min)}〜${f(r.max)}`;
}

/** 説明の文（マウスを乗せたとき・読み上げ用） */
export function intelTitle(kind: IntelKind, level: IntelLevel): string {
  return `${INTEL_KIND_NAME[kind]}：${INTEL_LEVEL_NAME[level]}（5段階の${level}・おおよそ${intelRangeText(kind, level)}）。同盟国以外の国は、くわしい数は分かりません`;
}

/** ●●●○○ の形の文字 */
export function intelDots(level: IntelLevel): string {
  return '●'.repeat(level) + '○'.repeat(5 - level);
}

/** 目安の印（●●●○○）。その国の目安がなければ何も出さない */
export function IntelPips({ view, c, kind }: { view: GameView; c: CountryId; kind: IntelKind }) {
  const level = view.intel?.[c]?.[kind];
  if (!level) return null;
  return (
    <span className={`intel-pips lv${level}`} title={intelTitle(kind, level)} aria-label={intelTitle(kind, level)}>
      {intelDots(level)}
    </span>
  );
}
