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
};

export const LineDrawContext = createContext<LineDraw>({
  active: null,
  shown: null,
  start: () => {},
  finish: () => {},
  show: () => {},
});

export function useLineDraw(): LineDraw {
  return useContext(LineDrawContext);
}
