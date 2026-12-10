import { DIVISION_STATS } from '../../../shared/constants';
import type { Division, DivisionType } from '../../../shared/types';
import { orgRatio } from '../lib/game';

type Props = {
  /** その州にいる自国の師団 */
  mine: Division[];
  /** 今選んでいる師団のID */
  selected: string[];
  onChange: (ids: string[]) => void;
};

const TYPES: DivisionType[] = ['infantry', 'tank'];

/** 元気な師団（組織力→戦力の順）から先に選ぶ */
function best(divs: Division[], n: number): string[] {
  return [...divs]
    .sort((a, b) => orgRatio(b) - orgRatio(a) || b.strength - a.strength || (a.id < b.id ? -1 : 1))
    .slice(0, Math.max(0, n))
    .map((d) => d.id);
}

/** 送る師団の数を決める：兵科ごとの −／＋ と、「全部」「半分」 */
export function DivCount({ mine, selected, onChange }: Props) {
  const sel = new Set(selected);
  const byType = (t: DivisionType) => mine.filter((d) => d.type === t);
  const count = (t: DivisionType) => byType(t).filter((d) => sel.has(d.id)).length;
  const setCount = (t: DivisionType, n: number) => {
    const others = mine.filter((d) => d.type !== t && sel.has(d.id)).map((d) => d.id);
    onChange([...others, ...best(byType(t), n)]);
  };
  const preset = (ratio: number) => onChange(TYPES.flatMap((t) => best(byType(t), Math.ceil(byType(t).length * ratio))));
  const half = TYPES.every((t) => count(t) === Math.ceil(byType(t).length / 2));
  return (
    <span className="dc">
      {TYPES.filter((t) => byType(t).length > 0).map((t) => {
        const total = byType(t).length;
        const n = count(t);
        const name = DIVISION_STATS[t].name;
        return (
          <span key={t} className="dc-type">
            <span className="dc-name">{name}</span>
            <button className="dc-step" disabled={n <= 0} onClick={() => setCount(t, n - 1)} aria-label={`${name}を1つ減らす`}>
              −
            </button>
            <b className="dc-num">
              {n}/{total}
            </b>
            <button className="dc-step" disabled={n >= total} onClick={() => setCount(t, n + 1)} aria-label={`${name}を1つ増やす`}>
              ＋
            </button>
          </span>
        );
      })}
      <button className={`dc-preset ${selected.length === mine.length ? 'on' : ''}`} onClick={() => preset(1)}>
        全部
      </button>
      <button className={`dc-preset ${half && selected.length !== mine.length ? 'on' : ''}`} onClick={() => preset(0.5)}>
        半分
      </button>
    </span>
  );
}
