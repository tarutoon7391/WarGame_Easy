// はみ出した1行の文を、横へ自動で流す。
// 収まっているときは何もしない。はみ出すときだけ：少し止まる → 最後まで流れる → 少し止まる → 先頭へ戻る、をくり返す。
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** 流れる速さ（1秒あたりのpx） */
const SPEED = 34;
/** 1周のうち流れている時間の割合（残りは先頭と末尾で止まっている。styles.css の mq-run と合わせる） */
const MOVING = 0.68;

export function Marquee({ className, children }: { className?: string; children: ReactNode }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [over, setOver] = useState(0);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const d = Math.ceil(i.offsetWidth - o.clientWidth);
      setOver(d > 2 ? d : 0);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  const style = over
    ? ({ '--mq-shift': `-${over}px`, '--mq-time': `${Math.max(4.5, over / SPEED / MOVING).toFixed(1)}s` } as CSSProperties)
    : undefined;
  return (
    <span ref={outer} className={`mq ${over ? 'run' : ''} ${className ?? ''}`}>
      <span ref={inner} className="mq-in" style={style}>
        {children}
      </span>
    </span>
  );
}
