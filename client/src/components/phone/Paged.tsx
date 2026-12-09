import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** 入れ物の高さ（px）を測る。スマホは機種で高さが違うので、入る行数をその場で決める */
function useHeight(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setH(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, h];
}

const PAGER_H = 44;

type PagedProps<T> = {
  items: T[];
  rowH: number;
  gap?: number;
  keyOf: (item: T) => string;
  render: (item: T) => ReactNode;
  empty?: ReactNode;
};

/** スクロールの代わりにページ送りで見せるリスト。入る行数は高さから決める */
export function Paged<T>({ items, rowH, gap = 6, keyOf, render, empty }: PagedProps<T>) {
  const [ref, h] = useHeight();
  const [page, setPage] = useState(0);
  const fit = (space: number) => Math.max(1, Math.floor((space + gap) / (rowH + gap)));
  const all = fit(h);
  const per = items.length > all ? fit(h - PAGER_H) : all;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const cur = Math.min(page, pages - 1);
  const shown = h > 0 ? items.slice(cur * per, cur * per + per) : [];
  return (
    <div className="ph-paged" ref={ref}>
      <div className="ph-rows" style={{ gap }}>
        {items.length === 0 && empty}
        {shown.map((it) => (
          <div key={keyOf(it)} className="ph-row" style={{ height: rowH }}>
            {render(it)}
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="ph-pager">
          <button className="ph-btn" disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="前のページ">
            ‹
          </button>
          <span className="ph-pager-num">
            {cur + 1} / {pages}
          </span>
          <button className="ph-btn" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="次のページ">
            ›
          </button>
        </div>
      )}
    </div>
  );
}

type FitProps<T> = {
  items: T[];
  rowH: number;
  keyOf: (item: T) => string;
  /** more：1行しか入らないとき、この行のほかに何件あるか（0なら全部見えている） */
  render: (item: T, more: number) => ReactNode;
  empty: string;
};

/** 入るぶんだけ見せて、残りは「ほか N 件」と書くリスト（キュー用） */
export function FitList<T>({ items, rowH, keyOf, render, empty }: FitProps<T>) {
  const [ref, h] = useHeight();
  const fit = Math.max(1, Math.floor(h / rowH));
  const over = items.length > fit;
  // 2行以上入るなら最後の行を「ほか N 件」にする。1行しか入らないなら先頭だけ見せて件数を添える
  const rows = over ? Math.max(1, fit - 1) : items.length;
  const shown = h > 0 ? items.slice(0, rows) : [];
  const moreRow = over && fit >= 2;
  return (
    <div className="ph-fit" ref={ref}>
      {items.length === 0 && <div className="ph-empty">{empty}</div>}
      {shown.map((it) => (
        <div key={keyOf(it)} className="ph-qrow" style={{ height: rowH }}>
          {render(it, over && !moreRow ? items.length - rows : 0)}
        </div>
      ))}
      {moreRow && (
        <div className="ph-qrow ph-more" style={{ height: rowH }}>
          ほか {items.length - rows} 件
        </div>
      )}
    </div>
  );
}
