// ヨーロッパ以外の国を取ったときの見えない上乗せ（画面には出さない）
//
// ヨーロッパは州の勝利点あたりの工場がもともと多い（勝利点1あたり約0.4）ので、取ったもん勝ちになりやすい。
// ヨーロッパ以外の国の州には「取ったとき」だけ効く工場と人的資源の上乗せを入れて、取ったときのうまみを近づける。
// もともとの国（core）が持っている間は何も起きない。ほかの国が持っているときだけ、その国の工場・人的資源に足す。
import type { CountryId, State } from './types';

/** 上乗せがない国（ヨーロッパとソ連）。ここにない国はすべて上乗せがある */
export const NO_CAPTURE_BONUS: ReadonlySet<CountryId> = new Set<CountryId>([
  'GER', 'SOV', 'ENG', 'FRA', 'ITA', 'POL', 'CZE', 'AUS', 'HUN', 'ROM', 'BUL', 'GRE', 'ALB', 'LIT', 'LAT', 'EST', 'FIN', 'SWE', 'NOR', 'DEN',
  'HOL', 'BEL', 'LUX', 'SWI', 'SPR', 'POR', 'IRE', 'ICE', 'UKR', 'BLR', 'MOL', 'SVK', 'SER', 'CRO', 'SLO', 'BOS', 'MNT', 'MKD', 'KOS',
  'MLT', 'MCO', 'SMR', 'VAT', 'LIE', 'AND',
]);

export const CAPTURE_BONUS = {
  /** ヨーロッパの勝利点1あたりの工場（1936年の地図から） */
  EUROPE_FACTORIES_PER_VP: 0.4,
  /** ヨーロッパ並みとの差のうち、上乗せで埋める割合 */
  GAP_SHARE: 0.5,
  /** 上乗せの最低ライン：その国のもともとの工場の割合 */
  MIN_SHARE: 0.25,
  /** 取ったとき、州の人的資源にさらに足す割合（占領地は3割→6割、併合地は5割→8割になる） */
  MANPOWER: 0.3,
};

/**
 * 国ごとの工場の上乗せの数。
 * max(もともとの工場の25%, ヨーロッパ並みとの差の半分) を四捨五入、最低1つ
 */
export function captureFactoryBonus(factories: number, victoryPoints: number): number {
  const gap = CAPTURE_BONUS.EUROPE_FACTORIES_PER_VP * victoryPoints - factories;
  return Math.max(1, Math.round(Math.max(CAPTURE_BONUS.MIN_SHARE * factories, CAPTURE_BONUS.GAP_SHARE * gap)));
}

/**
 * 1936年の地図の州に上乗せを割り振る（読み込みのとき一度だけ）。
 * 国の上乗せの数を、勝利点の多い州（首都など）から1つずつ、民需→軍需の順で交互に置く
 */
export function assignCaptureBonus(states: State[]): void {
  const byCore = new Map<CountryId, State[]>();
  for (const s of states) {
    if (NO_CAPTURE_BONUS.has(s.core)) continue;
    let list = byCore.get(s.core);
    if (!list) byCore.set(s.core, (list = []));
    list.push(s);
  }
  for (const list of byCore.values()) {
    const factories = list.reduce((a, s) => a + s.civFactories + s.milFactories, 0);
    const vp = list.reduce((a, s) => a + s.victoryPoints, 0);
    const n = captureFactoryBonus(factories, vp);
    list.sort((a, b) => b.victoryPoints - a.victoryPoints || b.manpower - a.manpower || a.id.localeCompare(b.id));
    for (const s of list) {
      s.captureCiv = 0;
      s.captureMil = 0;
    }
    for (let i = 0; i < n; i++) {
      const s = list[i % list.length];
      if (i % 2 === 0) s.captureCiv = (s.captureCiv ?? 0) + 1;
      else s.captureMil = (s.captureMil ?? 0) + 1;
    }
  }
}

/** その州を持っている国にいま効いている工場の上乗せ（もともとの国が持っていれば0） */
export function captureFactories(s: State): { civ: number; mil: number } {
  if (s.owner === s.core) return { civ: 0, mil: 0 };
  return { civ: s.captureCiv ?? 0, mil: s.captureMil ?? 0 };
}

/** その州を持っている国にいま効いている人的資源の上乗せ（毎日の量） */
export function captureManpower(s: State): number {
  if (s.owner === s.core || NO_CAPTURE_BONUS.has(s.core)) return 0;
  return s.manpower * CAPTURE_BONUS.MANPOWER;
}
