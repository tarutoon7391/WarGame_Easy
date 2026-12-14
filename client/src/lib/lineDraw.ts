// 割り当てのライン：地図をなぞって、国境の一部にだけ師団を置く。
// 軍の画面（割り当ての欄）が start を呼び、地図（MapView）がなぞった州を finish で返す
import { createContext, useContext } from 'react';
import type { CountryId } from '../../../shared/types';

export type LineDraw = {
  /** なぞっている最中（相手国と、寄せて見せる州） */
  active: { target: CountryId; focus: string[] } | null;
  /** 地図に強調して見せるライン（なぞった州） */
  shown: string[] | null;
  start: (target: CountryId, done: (line: string[] | null) => void) => void;
  finish: (line: string[] | null) => void;
  show: (line: string[] | null) => void;
  /** 範囲で選ぶ：地図を四角で囲んで、中の自国の師団を全部その国境へ割り当てる（攻勢なら攻め込ませる） */
  area: { kind: 'assign' | 'offensive'; target: CountryId } | null;
  startArea: (kind: 'assign' | 'offensive', target: CountryId) => void;
  endArea: () => void;
};

export const LineDrawContext = createContext<LineDraw>({
  active: null,
  shown: null,
  start: () => {},
  finish: () => {},
  show: () => {},
  area: null,
  startArea: () => {},
  endArea: () => {},
});

export function useLineDraw(): LineDraw {
  return useContext(LineDrawContext);
}
