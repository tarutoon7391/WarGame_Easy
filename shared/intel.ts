// 同盟国以外の国の数字は、そのままは見せず「5段階のおおよその目安」で見せる。
// 区切りはサーバー（段階を決める）とクライアント（範囲の表示）の両方で使う。

export type IntelLevel = 1 | 2 | 3 | 4 | 5;
/** factories＝民需と軍需の合計（狭い所で1つにまとめて出すとき） */
export type IntelKind = 'divisions' | 'civ' | 'mil' | 'factories' | 'manpower';

/** 同盟国以外の国について、画面に送る目安（実際の数は送らない） */
export type Intel = Record<IntelKind, IntelLevel>;

/**
 * 段階の区切り（この数以下ならその段階）。4つの区切りで5段階。
 * 小国は1〜2段階、始まったときの主要国は3段階あたり、育った主要国が4〜5段階になるようにしてある
 */
export const INTEL_STEPS: Record<IntelKind, [number, number, number, number]> = {
  divisions: [3, 10, 30, 80],
  civ: [2, 8, 25, 60],
  mil: [2, 6, 15, 35],
  factories: [4, 14, 40, 95],
  manpower: [5000, 20000, 60000, 150000],
};

export const INTEL_KIND_NAME: Record<IntelKind, string> = {
  divisions: '師団',
  civ: '民需工場',
  mil: '軍需工場',
  factories: '工場',
  manpower: '人的資源',
};

export const INTEL_LEVEL_NAME: Record<IntelLevel, string> = {
  1: 'とても少ない',
  2: '少ない',
  3: 'ふつう',
  4: '多い',
  5: 'とても多い',
};

/** 数 → 段階 */
export function intelLevel(kind: IntelKind, n: number): IntelLevel {
  const steps = INTEL_STEPS[kind];
  for (let i = 0; i < steps.length; i++) if (n <= steps[i]) return (i + 1) as IntelLevel;
  return 5;
}

/** 段階 → その段階に入る数の範囲（下限・上限。5段階目は上限なし） */
export function intelRange(kind: IntelKind, level: IntelLevel): { min: number; max: number | null } {
  const steps = INTEL_STEPS[kind];
  const min = level === 1 ? 0 : steps[level - 2] + 1;
  const max = level === 5 ? null : steps[level - 1];
  return { min, max };
}
