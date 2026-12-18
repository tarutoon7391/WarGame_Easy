import { useEffect, useState } from 'react';
import { DIVISION_STATS, DIVISION_TYPES } from '../../../shared/constants';
import type { Division, DivisionType } from '../../../shared/types';
import { orgRatio } from '../lib/game';

type Props = {
  /** その州にいる自国の師団 */
  mine: Division[];
  /** 今選んでいる師団のID */
  selected: string[];
  onChange: (ids: string[]) => void;
  /** 先に選ぶ順（小さいほど先）。軍の割り当てでは、首都にいない師団を先に選んで首都を空にしない */
  rank?: (d: Division) => number;
};

/** 兵科ごとに数を決める（独自の師団は別に数える） */
const TYPES: DivisionType[] = DIVISION_TYPES;

/** 元気な師団（組織力→戦力の順）から先に選ぶ。rank があればそれを最優先 */
function bestBy(divs: Division[], n: number, rank?: (d: Division) => number): string[] {
  return [...divs]
    .sort((a, b) => (rank ? rank(a) - rank(b) : 0) || orgRatio(b) - orgRatio(a) || b.strength - a.strength || (a.id < b.id ? -1 : 1))
    .slice(0, Math.max(0, n))
    .map((d) => d.id);
}

/**
 * 数を打ち込む欄。打っている途中（空・入れかけ）はそのまま見せ、Enter・欄から離れた時・正しい数になった時に決める。
 * 0〜max に収める
 */
function NumInput({ value, max, label, onCommit }: { value: number; max: number; label: string; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);
  const commit = (text: string) => {
    const n = Number.parseInt(text, 10);
    if (Number.isFinite(n)) onCommit(Math.max(0, Math.min(max, n)));
    setEditing(false);
  };
  return (
    <input
      className="dc-input"
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={label}
      value={draft}
      onFocus={(e) => {
        setEditing(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
        setDraft(t);
        if (t !== '') onCommit(Math.max(0, Math.min(max, Number.parseInt(t, 10))));
      }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        e.stopPropagation(); // 数字キーで速度が変わらないように
      }}
    />
  );
}

/** 送る師団の数を決める：兵科ごとの −／数を打ち込む／＋、合計、「全部」「半分」 */
export function DivCount({ mine, selected, onChange, rank }: Props) {
  const best = (divs: Division[], n: number) => bestBy(divs, n, rank);
  const sel = new Set(selected);
  const byType = (t: DivisionType) => mine.filter((d) => d.type === t);
  const count = (t: DivisionType) => byType(t).filter((d) => sel.has(d.id)).length;
  const setCount = (t: DivisionType, n: number) => {
    const others = mine.filter((d) => d.type !== t && sel.has(d.id)).map((d) => d.id);
    onChange([...others, ...best(byType(t), n)]);
  };
  const preset = (ratio: number) => onChange(TYPES.flatMap((t) => best(byType(t), Math.ceil(byType(t).length * ratio))));
  const half = TYPES.every((t) => count(t) === Math.ceil(byType(t).length / 2));
  const types = TYPES.filter((t) => byType(t).length > 0);
  /** 合計の数で決める：兵科の割合をなるべく保って、元気な師団から選ぶ */
  const setTotal = (n: number) => {
    const total = mine.length;
    let left = n;
    const out: string[] = [];
    types.forEach((t, i) => {
      const k = i === types.length - 1 ? left : Math.min(left, Math.round((byType(t).length / total) * n));
      out.push(...best(byType(t), k));
      left -= Math.min(k, byType(t).length);
    });
    onChange(out);
  };
  return (
    <span className="dc">
      {TYPES.filter((t) => byType(t).length > 0).map((t) => {
        const total = byType(t).length;
        const n = count(t);
        const name = DIVISION_STATS[t].short ?? DIVISION_STATS[t].name;
        return (
          <span key={t} className="dc-type">
            <span className="dc-name">{name}</span>
            <button className="dc-step" disabled={n <= 0} onClick={() => setCount(t, n - 1)} aria-label={`${name}を1つ減らす`}>
              −
            </button>
            <span className="dc-num">
              <NumInput value={n} max={total} label={`送る${name}の数`} onCommit={(v) => setCount(t, v)} />
              <span className="dc-total">/{total}</span>
            </span>
            <button className="dc-step" disabled={n >= total} onClick={() => setCount(t, n + 1)} aria-label={`${name}を1つ増やす`}>
              ＋
            </button>
          </span>
        );
      })}
      {types.length > 1 && (
        <span className="dc-type dc-sum">
          <span className="dc-name">合計</span>
          <span className="dc-num">
            <NumInput value={selected.length} max={mine.length} label="送る師団の合計" onCommit={setTotal} />
            <span className="dc-total">/{mine.length}</span>
          </span>
        </span>
      )}
      <button className={`dc-preset ${selected.length === mine.length ? 'on' : ''}`} onClick={() => preset(1)}>
        全部
      </button>
      <button className={`dc-preset ${half && selected.length !== mine.length ? 'on' : ''}`} onClick={() => preset(0.5)}>
        半分
      </button>
    </span>
  );
}
