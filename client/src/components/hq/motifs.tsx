// 小国の紋章の図柄。どれも 24×24 の枠の真ん中に描く。色は呼ぶ側から渡す
import type { ReactNode } from 'react';
import { EAGLE_HALF } from '../flagsMinor';

/** n 本の光の星 */
export function starPts(cx: number, cy: number, r: number, n = 5, inner = 0.42, rot = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : r * inner;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** 左半分の点を左右に写した閉じた形 */
function mirror(half: [number, number][]): string {
  const right = [...half].reverse().map(([x, y]) => [24 - x, y] as [number, number]);
  return 'M' + [...half, ...right].map(([x, y]) => `${x},${y}`).join(' L') + 'Z';
}

const EAGLE = mirror([
  [12, 3.2],
  [10.9, 3.9],
  [10.3, 5.2],
  [11.1, 6.6],
  [9.2, 6.1],
  [6.6, 4.4],
  [3.2, 4.6],
  [5.4, 6.4],
  [2.4, 7],
  [5, 8.6],
  [2.8, 9.8],
  [6.2, 10.4],
  [4.8, 12.1],
  [8.2, 11.6],
  [9.6, 13],
  [8.8, 15.4],
  [6.6, 18.2],
  [9, 17.4],
  [10.1, 20.2],
  [11.1, 17.8],
  [12, 19],
]);

const LION = 'M5.2 5.6 6.4 3.6 7.6 2.6l.8.8 2.2-.2 1 1.8.8 2.4 2.2 2.2 1.6 2.8.8.8 2.4-2.6-.2-2.8 1.4-1.2.4 1.8-.8.6.4 2.4-3 3.2-.2 3 1.4 2.2 1.6.8-3.2.4-1.8-2.6-1.2-1.8-1.6 1.8.8 2.2-2.4.2.6-1.6-.8-3.2-.8-2.6-2 1.2-2.4.4-1.2.8.2-1.6 2-1 2-1.4 1-1.4-2-.2-2.6.6-1.4.4.2-1.6 1.8-.6 2.6-.8-.6-.8-1.6-.2-1.4.4.6-1z';

export type MotifName =
  | 'harp'
  | 'cross'
  | 'pattee'
  | 'nordic'
  | 'dblcross'
  | 'star'
  | 'star6'
  | 'star8'
  | 'crescent'
  | 'sun'
  | 'crown'
  | 'crown3'
  | 'eagle'
  | 'eagle2'
  | 'lion'
  | 'mountain'
  | 'checker'
  | 'lily'
  | 'starsArc'
  | 'tryzub'
  | 'ornament'
  | 'sphere'
  | 'castle'
  | 'cedar'
  | 'maple'
  | 'fern'
  | 'southern'
  | 'wheel'
  | 'taegeuk'
  | 'lotus'
  | 'spears'
  | 'palm'
  | 'swords'
  | 'anchor'
  | 'wreath'
  | 'sunface'
  | 'pyramid'
  | 'condor'
  | 'flame'
  | 'mosque'
  | 'soyombo'
  | 'elephant'
  | 'dragon'
  | 'bow'
  | 'shieldStar'
  | 'kris'
  | 'temple'
  | 'tree'
  | 'star7'
  | 'lionsun'
  | 'gul'
  | 'tunduk'
  | 'zimbird'
  | 'adinkra'
  | 'drum'
  | 'baobab'
  | 'mask'
  | 'oliphant'
  | 'balance'
  | 'crane'
  | 'zebu'
  | 'drop'
  | 'quetzal'
  | 'eaglecactus'
  | 'volcanoes'
  | 'cap'
  | 'ship'
  | 'vicuna'
  | 'cornucopia'
  | 'pineapple'
  | 'globeBand'
  // 2026年12月に足した46か国の分
  | 'keys'
  | 'maltese'
  | 'trident'
  | 'frigate'
  | 'tusk'
  | 'parrot'
  | 'basotho'
  | 'umbrella'
  | 'dodo'
  | 'towers';

/** 図柄を描く。c が主の色、d が二番目の色 */
export function motif(name: MotifName, c: string, d: string): ReactNode {
  switch (name) {
    case 'harp':
      return (
        <>
          <path d="M7 4c3.4 0 8.2 3 10.2 8.6L16 20H8.6z" fill="none" stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M9.6 6.6v12.6M11.8 7.8v11.4M14 9.8v9.4M16 13v6.2" stroke={c} strokeWidth="0.7" />
        </>
      );
    case 'cross':
      return <path d="M10 3.5h4v6.5h6.5v4H14v6.5h-4V14H3.5v-4H10z" fill={c} />;
    case 'pattee':
      return <path d="M9.4 3h5.2l-1 6.4 6.4-1v5.2l-6.4-1 1 6.4H9.4l1-6.4-6.4 1V8.4l6.4 1z" fill={c} />;
    case 'nordic':
      return (
        <>
          <rect x="7.4" y="2" width="3.6" height="20" fill={c} />
          <rect x="2" y="10.2" width="20" height="3.6" fill={c} />
          <rect x="8.4" y="2" width="1.6" height="20" fill={d} />
          <rect x="2" y="11.2" width="20" height="1.6" fill={d} />
        </>
      );
    case 'dblcross':
      return <path d="M11 3h2v18h-2zM8 6.8h8v2H8zM6 11.2h12v2.2H6z" fill={c} />;
    case 'star':
      return <polygon points={starPts(12, 12.6, 8.6)} fill={c} />;
    case 'star6':
      return (
        <>
          <polygon points="12,3.5 19.4,16.3 4.6,16.3" fill="none" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <polygon points="12,20.5 4.6,7.7 19.4,7.7" fill="none" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
        </>
      );
    case 'star8':
      return <polygon points={starPts(12, 12, 9, 8, 0.5, -90)} fill={c} />;
    case 'crescent':
      return (
        <>
          <path d="M13.6 4.4A7.8 7.8 0 1 0 13.6 19.6 6.2 6.2 0 1 1 13.6 4.4z" fill={c} />
          <polygon points={starPts(16.6, 12, 2.8)} fill={c} />
        </>
      );
    case 'sun':
      return (
        <>
          {Array.from({ length: 12 }, (_, i) => (
            <polygon key={i} points="12,1.8 13.2,6.6 10.8,6.6" fill={c} transform={`rotate(${i * 30} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="4.6" fill={c} />
        </>
      );
    case 'sunface':
      return (
        <>
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} d={i % 2 ? 'M12 2.4l.9 4h-1.8z' : 'M12 1.6c.8 1.4.2 2.8.6 4.4h-1.2c.4-1.6-.2-3 .6-4.4z'} fill={c} transform={`rotate(${i * 22.5} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="5" fill={c} />
          <circle cx="10.4" cy="11.2" r="0.6" fill={d} />
          <circle cx="13.6" cy="11.2" r="0.6" fill={d} />
          <path d="M10.4 13.8q1.6 1 3.2 0" stroke={d} strokeWidth="0.6" fill="none" />
        </>
      );
    case 'crown':
      return (
        <>
          <path d="M4.2 16.6 3 7.8l4.6 3.6L12 4.8l4.4 6.6L21 7.8l-1.2 8.8z" fill={c} />
          <rect x="4" y="17.2" width="16" height="2.8" rx="0.6" fill={c} />
          <circle cx="12" cy="13.4" r="1.2" fill={d} />
          <circle cx="7.6" cy="14.4" r="0.9" fill={d} />
          <circle cx="16.4" cy="14.4" r="0.9" fill={d} />
        </>
      );
    case 'crown3':
      return (
        <>
          {[
            [12, 4.6],
            [6.6, 13.4],
            [17.4, 13.4],
          ].map(([x, y]) => (
            <g key={`${x}`} transform={`translate(${x - 5.2} ${y - 2}) scale(0.43)`}>
              <path d="M4.2 16.6 3 7.8l4.6 3.6L12 4.8l4.4 6.6L21 7.8l-1.2 8.8z" fill={c} />
              <rect x="4" y="17.2" width="16" height="2.8" rx="0.6" fill={c} />
            </g>
          ))}
        </>
      );
    case 'eagle':
      return <path d={EAGLE} fill={c} />;
    case 'eagle2':
      return (
        <g transform="translate(-6 -0.8) scale(1.2)">
          <path d={EAGLE_HALF} fill={c} />
          <path d={EAGLE_HALF} fill={c} transform="translate(30 0) scale(-1 1)" />
        </g>
      );
    case 'lion':
      return (
        <>
          <path d={LION} fill={c} />
          <circle cx="7.4" cy="4.8" r="0.55" fill={d} />
        </>
      );
    case 'mountain':
      return (
        <>
          <path d="M3 16.4 7.4 10.6l2 2.4L12 6.4l2.6 6.6 2-2.4 4.4 5.8z" fill={c} />
          <path d="M4 18.6q2-1.4 4 0t4 0 4 0 4 0M4 21q2-1.4 4 0t4 0 4 0 4 0" stroke={d} strokeWidth="0.9" fill="none" />
        </>
      );
    case 'checker':
      return (
        <>
          {Array.from({ length: 25 }, (_, i) => (
            <rect key={i} x={4.5 + (i % 5) * 3} y={4.5 + Math.floor(i / 5) * 3} width="3" height="3" fill={i % 2 ? d : c} />
          ))}
        </>
      );
    case 'lily':
      return (
        <>
          <path d="M12 3c2.2 2.6 2.4 5.8 0 9.4-2.4-3.6-2.2-6.8 0-9.4z" fill={c} />
          <path d="M11.2 12.8c-1.2-3.4-5.4-4.2-6.8-1.6 2.2-.2 3.8.8 4.4 3.2zM12.8 12.8c1.2-3.4 5.4-4.2 6.8-1.6-2.2-.2-3.8.8-4.4 3.2z" fill={c} />
          <rect x="7.6" y="12.8" width="8.8" height="1.8" rx="0.4" fill={c} />
          <path d="M12 14.6v4.4M9.6 20.4c1-.2 1.8-.8 2.4-1.6.6.8 1.4 1.4 2.4 1.6" stroke={c} strokeWidth="1.3" fill="none" />
        </>
      );
    case 'starsArc':
      return (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = ((200 + i * 28) * Math.PI) / 180;
            return <polygon key={i} points={starPts(12 + 8 * Math.cos(a), 15 + 8 * Math.sin(a), 2.2)} fill={c} />;
          })}
          <path d="M8 17.6h8l-1.2 2.6H9.2z" fill={d} />
        </>
      );
    case 'tryzub':
      return (
        <g fill="none" stroke={c} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.4 4.4v8.4c0 3.2 2.4 5.4 5.6 5.4s5.6-2.2 5.6-5.4V4.4" strokeWidth="1.9" />
          <path d="M12 2.6v18.4M9.4 21h5.2" strokeWidth="1.9" />
          <path d="M9.2 9v3.6c0 1.4 1.2 2.6 2.8 2.6s2.8-1.2 2.8-2.6V9" strokeWidth="1.3" />
        </g>
      );
    case 'ornament':
      return (
        <>
          <rect x="7" y="7" width="10" height="10" transform="rotate(45 12 12)" fill="none" stroke={c} strokeWidth="1.6" />
          <rect x="10" y="10" width="4" height="4" transform="rotate(45 12 12)" fill={c} />
          {[
            [12, 3],
            [21, 12],
            [12, 21],
            [3, 12],
          ].map(([x, y]) => (
            <rect key={`${x}${y}`} x={x - 1.4} y={y - 1.4} width="2.8" height="2.8" transform={`rotate(45 ${x} ${y})`} fill={d} />
          ))}
        </>
      );
    case 'sphere':
      return (
        <>
          <circle cx="12" cy="12" r="7.6" fill="none" stroke={c} strokeWidth="1.3" />
          <ellipse cx="12" cy="12" rx="7.6" ry="2.4" fill="none" stroke={c} strokeWidth="1" transform="rotate(-28 12 12)" />
          <ellipse cx="12" cy="12" rx="7.6" ry="2.4" fill="none" stroke={c} strokeWidth="1" transform="rotate(28 12 12)" />
          <path d="M12 3v18" stroke={c} strokeWidth="1" />
          <circle cx="12" cy="12" r="1.4" fill={d} />
        </>
      );
    case 'castle':
      return (
        <>
          <path d="M5 20v-9h2V9h2v2h2V6.4h2V11h2V9h2v2h2v9z" fill={c} />
          <path d="M10.6 20v-3a1.4 1.4 0 0 1 2.8 0v3z" fill={d} />
        </>
      );
    case 'cedar':
      return (
        <>
          <path d="M12 2.6 15 7h-1.6l3.4 4.4h-2l4 5H4.2l4-5h-2L9.6 7H8z" fill={c} />
          <rect x="11" y="16.4" width="2" height="4.4" fill={d} />
        </>
      );
    case 'maple':
      return (
        <path
          d="M12 2.2l1.6 3.2 1.8-.6-.6 4.4 2.8-2.6.6 1.6 2.6-.4-1 3 1.2.8-4.6 3.6.6 1.6-4.4-.6v4.4h-1.2v-4.4l-4.4.6.6-1.6L3.2 11.6l1.2-.8-1-3 2.6.4.6-1.6 2.8 2.6-.6-4.4 1.8.6z"
          fill={c}
        />
      );
    case 'fern':
      return (
        <>
          <path d="M6 21C10 15 14 8 18.6 3.4" stroke={c} strokeWidth="1.3" fill="none" strokeLinecap="round" />
          {Array.from({ length: 7 }, (_, i) => {
            const t = 0.15 + i * 0.12;
            const x = 6 + (18.6 - 6) * t;
            const y = 21 - (21 - 3.4) * t;
            const l = 4.6 - i * 0.5;
            return <path key={i} d={`M${x} ${y}l${-l} ${-l * 0.3}M${x} ${y}l${l * 0.3} ${l}`} stroke={c} strokeWidth="1" strokeLinecap="round" />;
          })}
        </>
      );
    case 'southern':
      return (
        <>
          {[
            [12, 4.4, 2.6],
            [6.6, 10.6, 2.4],
            [17, 9.6, 2.2],
            [12.6, 19, 2.8],
            [14.4, 13.2, 1.3],
          ].map(([x, y, r]) => (
            <polygon key={`${x}${y}`} points={starPts(x, y, r, 7, 0.45)} fill={c} />
          ))}
        </>
      );
    case 'wheel':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke={c} strokeWidth="1.4" />
          <circle cx="12" cy="12" r="1.6" fill={c} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M12 12V4" stroke={c} strokeWidth="0.8" transform={`rotate(${i * 30} 12 12)`} />
          ))}
        </>
      );
    case 'taegeuk':
      return (
        <>
          <circle cx="12" cy="12" r="6" fill={d} />
          <path d="M6 12a6 6 0 0 1 12 0 3 3 0 0 1-6 0 3 3 0 0 0-6 0z" fill={c} />
          {[45, 135, 225, 315].map((a) => (
            <g key={a} transform={`rotate(${a} 12 12)`}>
              <rect x="10.2" y="1.6" width="3.6" height="0.8" fill="#1a1a1a" />
              <rect x="10.2" y="2.8" width="3.6" height="0.8" fill="#1a1a1a" />
            </g>
          ))}
        </>
      );
    case 'lotus':
      return (
        <>
          <path d="M12 5c2.2 2.6 2.4 6.4 0 10-2.4-3.6-2.2-7.4 0-10z" fill={c} />
          <path d="M11.4 15c-2-1-4-4.4-3.6-7.6 2.4 1 3.6 4 3.6 7.6zM12.6 15c2-1 4-4.4 3.6-7.6-2.4 1-3.6 4-3.6 7.6z" fill={c} />
          <path d="M10.8 15.2c-2.8.4-5.8-1.4-7-4 2.8-.2 5.4 1.4 7 4zM13.2 15.2c2.8.4 5.8-1.4 7-4-2.8-.2-5.4 1.4-7 4z" fill={c} />
          <path d="M5 18.2h14" stroke={d} strokeWidth="1.2" />
        </>
      );
    case 'spears':
      return (
        <>
          <path d="M5 21 19 3M19 21 5 3" stroke={d} strokeWidth="1.1" />
          <path d="M19 3l-2.6.6 2 2zM5 3l2.6.6-2 2z" fill={d} />
          <ellipse cx="12" cy="12" rx="4.6" ry="7.6" fill={c} />
          <path d="M12 4.6v14.8" stroke={d} strokeWidth="1" />
          <ellipse cx="12" cy="12" rx="1.6" ry="2.6" fill={d} />
        </>
      );
    case 'palm':
      return (
        <>
          <path d="M12 21c.2-4 .2-8-.4-12" stroke={c} strokeWidth="1.5" fill="none" />
          <path d="M11.6 9c-2-3-5.4-3.4-7.6-1.4 2.6-.2 4.6.4 7.6 1.4zM11.6 9c2-3.2 5.6-3.4 8.2-1.2-2.8-.2-5 .2-8.2 1.2zM11.6 9C9 8 5.6 9.6 4.6 12.6c2-1.6 4.4-2.6 7-3.6zM11.6 9c2.8-.6 6 1.4 6.8 4.4-1.8-1.8-4.2-3-6.8-4.4zM11.6 9c-.6-2.4.2-4.6 2.2-6-.4 2-.8 3.8-2.2 6z" fill={c} />
          <path d="M5 21h14" stroke={d} strokeWidth="1.2" />
        </>
      );
    case 'swords':
      return (
        <>
          <path d="M5.6 20.4 19.4 6.6M18.4 20.4 4.6 6.6" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M6.4 16.6l2.6 2.6M17.6 16.6 15 19.2" stroke={d} strokeWidth="1.6" strokeLinecap="round" />
          <polygon points={starPts(12, 6, 3.2)} fill={d} />
        </>
      );
    case 'anchor':
      return (
        <>
          <circle cx="12" cy="5" r="1.8" fill="none" stroke={c} strokeWidth="1.3" />
          <path d="M12 6.8V20M8 10h8M4.6 13.4c.6 4 3.4 6.6 7.4 6.6s6.8-2.6 7.4-6.6" stroke={c} strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M3.6 14.6l1-2.4 1.6 2zM20.4 14.6l-1-2.4-1.6 2z" fill={c} />
        </>
      );
    case 'wreath':
      return (
        <>
          <path d="M7 19.4C3.6 16 3.6 9 7.6 5M17 19.4c3.4-3.4 3.4-10.4-.6-14.4" fill="none" stroke={d} strokeWidth="2.1" strokeLinecap="round" strokeDasharray="2 1.2" />
          <polygon points={starPts(12, 12.4, 5.4)} fill={c} />
        </>
      );
    case 'pyramid':
      return (
        <>
          <path d="M12 4 20.6 18H3.4z" fill={c} />
          <path d="M12 4l2.4 14" stroke={d} strokeWidth="0.8" />
          <path d="M3 20h18" stroke={d} strokeWidth="1.2" />
          <path d="M14.6 4.4a3 3 0 1 1 3.4 3.4 2.4 2.4 0 1 0-3.4-3.4z" fill={d} />
        </>
      );
    case 'condor':
      return (
        <>
          <path d="M12 6.6c-1.2 0-2 .9-2 2l-7.4-2 4 3.4L2 10.6l5.4 1.6-3 1.8 5.6-.6 2 2.8 2-2.8 5.6.6-3-1.8 5.4-1.6-4.6-.6 4-3.4-7.4 2c0-1.1-.8-2-2-2z" fill={c} />
          <path d="M12 4.6c.9 0 1.6.7 1.6 1.6v.6h-3.2v-.6c0-.9.7-1.6 1.6-1.6z" fill={c} />
          <path d="M8 19.6h8M9.4 17.4h5.2" stroke={d} strokeWidth="1.2" />
        </>
      );
    case 'flame':
      return (
        <>
          <path d="M12 2.6c1 3.4 5.4 5.4 5.4 10.2A5.4 5.4 0 0 1 6.6 12.8c0-2.4 1.2-3.8 2.4-5 .2 1.8.8 2.8 1.8 3.4-.6-3.2.2-6 1.2-8.6z" fill={c} />
          <path d="M12 11.6c.6 1.6 2.4 2.4 2.4 4.4a2.4 2.4 0 0 1-4.8 0c0-1.6 1.6-2.4 2.4-4.4z" fill={d} />
          <path d="M8 21h8" stroke={c} strokeWidth="1.4" />
        </>
      );
    case 'mosque':
      return (
        <>
          <path d="M6.6 20v-6.6c0-3 2.4-5.2 5.4-6.4 3 1.2 5.4 3.4 5.4 6.4V20z" fill={c} />
          <path d="M12 7V4.4" stroke={c} strokeWidth="0.9" />
          <path d="M12.6 2.4a1.4 1.4 0 1 0 0 2.4 1.1 1.1 0 1 1 0-2.4z" fill={c} />
          <rect x="3" y="9" width="2" height="11" fill={c} />
          <rect x="19" y="9" width="2" height="11" fill={c} />
          <path d="M10.4 20v-3a1.6 1.6 0 0 1 3.2 0v3z" fill={d} />
        </>
      );
    case 'soyombo':
      return (
        <>
          <path d="M12 2.4c.9 1.2 1.6 2 1.6 3a1.6 1.6 0 0 1-3.2 0c0-1 .7-1.8 1.6-3z" fill={c} />
          <circle cx="12" cy="8.2" r="1.7" fill={c} />
          <path d="M9.4 10.4h5.2M9.4 20.6h5.2" stroke={c} strokeWidth="1.2" />
          <rect x="6.4" y="10.4" width="1.6" height="10.2" fill={c} />
          <rect x="16" y="10.4" width="1.6" height="10.2" fill={c} />
          <circle cx="12" cy="15.5" r="2.8" fill={c} />
          <path d="M12 12.7a1.4 1.4 0 0 1 0 2.8 1.4 1.4 0 0 0 0 2.8" stroke={d} strokeWidth="0.8" fill="none" />
        </>
      );
    case 'elephant':
      return (
        <path
          d="M5 9.4C5 6.6 7.6 5 10.6 5c2.6 0 4.2.6 5.6 1.8 1.2-1 3.2-.8 3.8.8.6 1.6-.2 3-1.4 3.4.6 2 .4 4.2-.2 5.8L19 20h-2.2l-.8-2.6h-2.2V20h-2.2l-.4-3.2H8.6L7.8 20H5.6l.4-4c-1-1.2-1-2.8-1-4.2-.8.6-1 1.6-.8 3-1 .2-1.8-.8-1.6-2.2.2-1.4 1.2-2.4 2.4-3.2z"
          fill={c}
        />
      );
    case 'dragon':
      return (
        <>
          <path d="M4 16c2-5 7-6 9-3s5 2 7-2c0 5-4 7-7 6s-5-3-7 1z" fill={c} />
          <path d="M18 10.6c1-1 2.4-1 3-.2-.6.2-1 .8-1 1.4M5 15.6l-1.6 2.6M8 13.2 7 10.8M11 12.4l-.4-2.6M14 13.4l.6-2.4" stroke={c} strokeWidth="1" fill="none" strokeLinecap="round" />
          <circle cx="18.6" cy="10.4" r="0.5" fill={d} />
        </>
      );
    case 'bow':
      return (
        <>
          <path d="M7 3.4c5.6 3.6 5.6 13.6 0 17.2" stroke={c} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M7 3.4v17.2M4 12h16" stroke={d} strokeWidth="0.9" />
          <path d="M20 12l-2.6-1.4v2.8z" fill={d} />
        </>
      );
    case 'shieldStar':
      return (
        <>
          <path d="M5 4h14v7.6c0 4.6-3.2 7.6-7 9-3.8-1.4-7-4.4-7-9z" fill={c} />
          <polygon points={starPts(12, 11.4, 4.4)} fill={d} />
        </>
      );
    case 'kris':
      return (
        <>
          <path d="M12 2.4c1 1.6-.8 2.6.2 4.2s-.8 2.6.2 4.2-.8 2.6 0 4L11 15c-.6-1.6.8-2.4 0-4s.8-2.6 0-4.2.8-2.6 1-4.4z" fill={c} />
          <path d="M8.6 15.4h6.8M12 15.4V20" stroke={d} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="21" r="1.2" fill={d} />
        </>
      );
    case 'temple':
      return (
        <>
          <path d="M12 2.4l1.2 3.2h-2.4zM9.4 6.4h5.2l2 3.4H7.4zM6.4 10.6h11.2l2.4 3.4H4z" fill={c} />
          <rect x="6.6" y="14.6" width="10.8" height="5.4" fill={c} />
          <path d="M10.6 20v-3.2a1.4 1.4 0 0 1 2.8 0V20z" fill={d} />
          <path d="M3.6 21h16.8" stroke={c} strokeWidth="1.2" />
        </>
      );
    case 'star7':
      return <polygon points={starPts(12, 12.4, 9, 7, 0.45)} fill={c} />;
    case 'lionsun':
      return (
        <>
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M16.6 7.4V2.6" stroke={d} strokeWidth="0.9" transform={`rotate(${i * 30} 16.6 7.4)`} />
          ))}
          <circle cx="16.6" cy="7.4" r="3" fill={d} />
          <g transform="translate(1.4 3.4) scale(0.86)">
            <path d={LION} fill={c} />
          </g>
          <path d="M3 21.6h18" stroke={c} strokeWidth="1.1" />
        </>
      );
    case 'gul':
      return (
        <>
          <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill={c} />
          <polygon points="9,6 15,6 18,9 18,15 15,18 9,18 6,15 6,9" fill="none" stroke={d} strokeWidth="1.1" />
          <path d="M12 6v12M6 12h12" stroke={d} strokeWidth="1.1" />
          <rect x="10.4" y="10.4" width="3.2" height="3.2" transform="rotate(45 12 12)" fill={d} />
        </>
      );
    case 'tunduk':
      return (
        <>
          {Array.from({ length: 20 }, (_, i) => (
            <path key={i} d="M12 1.6v4" stroke={c} strokeWidth="1.1" transform={`rotate(${i * 18} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="6" fill={c} />
          <circle cx="12" cy="12" r="4.4" fill="none" stroke={d} strokeWidth="0.8" />
          <path d="M8.2 10.6q3.8-1.6 7.6 0M8.2 13.4q3.8 1.6 7.6 0M10.6 8.2q-1.6 3.8 0 7.6M13.4 8.2q1.6 3.8 0 7.6" stroke={d} strokeWidth="0.8" fill="none" />
        </>
      );
    case 'tree':
      return (
        <>
          <circle cx="12" cy="9" r="6.4" fill={c} />
          <path d="M12 15v6M9.4 21h5.2M12 17.4l-2.4-2M12 16.6l2.6-2" stroke={d} strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'zimbird':
      return (
        <g transform="translate(12 12) scale(1.18) translate(-12 -12.4)">
          <path d="M11 3.2c1.4-.4 2.6.4 2.8 1.6l2 .4-1.8.8c.2 1.2-.2 2.4-1 3.4 1.6 1.6 2 4 1.4 6.4L13.4 16.6h-2.8l-.8-2.4c-.8-1.6-.6-3.8.4-5.4-.8-1.2-.8-3.2.8-5.6z" fill={c} />
          <path d="M9.6 16.6h4.8l.8 4.4H8.8z" fill={d} />
          <path d="M9.4 18.8l1.2-1 1.4 1 1.4-1 1.2 1" stroke={c} strokeWidth=".7" fill="none" />
        </g>
      );
    case 'adinkra':
      return (
        <>
          <circle cx="12" cy="12" r="8.4" stroke={c} strokeWidth="1.8" fill="none" />
          <circle cx="12" cy="12" r="5.2" stroke={c} strokeWidth="1.6" fill="none" />
          <circle cx="12" cy="12" r="2.2" fill={d} />
        </>
      );
    case 'drum':
      return (
        <>
          <path d="M5.6 4.4h12.8l-3 7.8 1.8 8.6H6.8l1.8-8.6z" fill={c} />
          <ellipse cx="12" cy="4.4" rx="6.4" ry="1.4" fill={d} />
          <path d="M6.8 6l1.8 4.6 1.8-4.6 1.6 4.6 1.6-4.6 1.8 4.6 1.8-4.6" stroke={d} strokeWidth=".8" fill="none" />
          <path d="M7.2 18.2h9.6" stroke={d} strokeWidth="1" />
        </>
      );
    case 'baobab':
      return (
        <>
          <path d="M9.4 21c.9-3.2.9-7 .3-9.8L5.6 7.6l.8-.8 3.8 2.6.6-4.4h1.4l.4 4.2 3.6-3.2.8.8-3.4 3.8c-.6 3-.4 6.8.4 10.4z" fill={c} />
          <circle cx="5.6" cy="6.6" r="2.3" fill={c} />
          <circle cx="11.4" cy="4" r="2.4" fill={c} />
          <circle cx="17.2" cy="4.8" r="2.3" fill={c} />
          <path d="M4 21h16" stroke={d} strokeWidth="1.2" />
        </>
      );
    case 'mask':
      return (
        <>
          <path d="M12 2.6c3.4 0 5 3.6 5 8.4 0 5.4-2.2 9.6-5 10.4-2.8-.8-5-5-5-10.4 0-4.8 1.6-8.4 5-8.4z" fill={c} />
          <path d="M8.8 10.2h2.4M12.8 10.2h2.4M12 11.4v4.4M10.6 18h2.8M9.6 6.4h4.8M10.4 4.6h3.2" stroke={d} strokeWidth="1.1" strokeLinecap="round" />
        </>
      );
    case 'oliphant':
      return (
        <>
          <path d="M3.2 17.6C8.6 17.4 15 13.6 18 4.2l3 1C18.6 16 11.4 21.4 3.8 21.4z" fill={c} />
          <path d="M3 17.4v4.2" stroke={d} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8 17.2l.8 3.4M12.6 15.2l1.6 3M16.6 10.8l2.4 1.8" stroke={d} strokeWidth="1.3" />
        </>
      );
    case 'balance':
      return (
        <>
          <path d="M12 4.6v14.6M7.4 20.6h9.2M4.4 7.2h15.2" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M5 7.4 2.8 13.4M5 7.4l2.2 6M19 7.4l-2.2 6M19 7.4l2.2 6" stroke={c} strokeWidth=".8" />
          <path d="M2.4 13.4a2.6 1.6 0 0 0 5.2 0zM16.4 13.4a2.6 1.6 0 0 0 5.2 0z" fill={d} />
          <circle cx="12" cy="4" r="1.5" fill={d} />
        </>
      );
    case 'crane':
      return (
        <>
          <ellipse cx="13.6" cy="13.4" rx="5.6" ry="3.4" transform="rotate(-18 13.6 13.4)" fill={c} />
          <path d="M10 12.6C9 10 8.4 7.6 8.6 5.2" stroke={c} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle cx="8.6" cy="4.8" r="1.4" fill={c} />
          <path d="M7.4 5 5.2 6" stroke={c} strokeWidth="1" strokeLinecap="round" />
          <path d="M8.4 3.4 7.4 1.4M8.8 3.3 9 1.2M9.2 3.5l1.6-1.6" stroke={d} strokeWidth=".9" strokeLinecap="round" />
          <path d="M12.6 16.4 12 21.6M15 16.2l.4 5.4M18.8 11.6l2.6 1.8" stroke={c} strokeWidth="1" strokeLinecap="round" />
        </>
      );
    case 'zebu':
      return (
        <>
          <path d="M4 3.6c0 4 2.6 6.2 5.4 6.2M20 3.6c0 4-2.6 6.2-5.4 6.2" stroke={c} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M8.4 9.2h7.2l-1 7.4c-.4 2-1.6 3.6-2.6 3.6s-2.2-1.6-2.6-3.6z" fill={c} />
          <path d="M8.6 10 5.2 11.6l3.6.9zM15.4 10l3.4 1.6-3.6.9z" fill={c} />
          <ellipse cx="12" cy="18.2" rx="1.8" ry="1.1" fill={d} />
          <circle cx="10.2" cy="12.4" r=".7" fill={d} />
          <circle cx="13.8" cy="12.4" r=".7" fill={d} />
        </>
      );
    case 'drop':
      return (
        <>
          <path d="M12 2.8c3.4 5 6.2 8.6 6.2 11.6a6.2 6.2 0 0 1-12.4 0c0-3 2.8-6.6 6.2-11.6z" fill={c} />
          <path d="M9.2 14.6c0 1.8 1.1 3.1 2.7 3.5" stroke={d} strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </>
      );
    case 'quetzal':
      return (
        <>
          <path d="M12.6 6.6c1.6-1.4 3.8-1 4.6.6l1.8.4-1.6.9c0 2.8-1.4 4.8-3.8 5.8l-3 1.2z" fill={c} />
          <path d="M13.6 5.6l.6-2 .8 1.8" stroke={c} strokeWidth=".9" fill="none" />
          <path d="M15.8 9.4c.6 1.8-.2 3.4-1.8 4.2l-1-1.8z" fill={d} />
          <path d="M11.6 13.8C8.4 16.4 5.6 19.6 3 21.6c3.6-1 7-3.2 9.8-6.4M10.8 14.6c-1.2 2.8-3 5.2-5 7" stroke={c} strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path d="M9 16.4h12" stroke={c} strokeWidth="1" />
        </>
      );
    case 'eaglecactus':
      return (
        <>
          <ellipse cx="12" cy="18.4" rx="2" ry="2.8" fill={d} />
          <ellipse cx="8.4" cy="16.2" rx="1.9" ry="1.3" transform="rotate(-30 8.4 16.2)" fill={d} />
          <ellipse cx="15.6" cy="16.2" rx="1.9" ry="1.3" transform="rotate(30 15.6 16.2)" fill={d} />
          <path d="M12 14.2c-1.2 0-2-.8-2-2.2L4.6 6.4l1-.6 4.4 2.6.4-3.2L12 3.8l1.6 1.4.4 3.2 4.4-2.6 1 .6L14 12c0 1.4-.8 2.2-2 2.2z" fill={c} />
          <circle cx="12" cy="3.6" r="1.4" fill={c} />
        </>
      );
    case 'volcanoes':
      return (
        <>
          <path d="M2 17.4 6.8 9.4l2.6 3.2L12 6l2.6 6.6 2.6-3.2 4.8 8z" fill={c} />
          <path d="M11 4.6c.6-1 1.6-1.4 2.6-1" stroke={c} strokeWidth=".8" fill="none" />
          <path d="M2 19.8q2.5-1.6 5 0t5 0 5 0 5 0" stroke={d} strokeWidth="1.3" fill="none" />
        </>
      );
    case 'cap':
      return (
        <>
          <path d="M4.8 11.0L2.0 11.0 M5.8 7.4L3.3 6.0 M8.4 4.8L7.0 2.3 M12.0 3.8L12.0 1.0 M15.6 4.8L17.0 2.3 M18.2 7.4L20.7 6.0 M19.2 11.0L22.0 11.0" stroke={d} strokeWidth="1" strokeLinecap="round" />
          <path d="M12 15v7" stroke={d} strokeWidth="1.4" />
          <path d="M8.2 15.4c-.4-4 1-7.8 4.6-8.8 2.6-.6 4.4.8 3.8 2.6-1.2-.6-2.4-.4-2.8.6 1 2 1.2 4 .8 5.6z" fill={c} />
        </>
      );
    case 'ship':
      return (
        <>
          <path d="M4 15.6h16l-2.4 3.6H6.4z" fill={c} />
          <path d="M12 3.4v12.2" stroke={c} strokeWidth="1.1" />
          <path d="M12.6 4.4l5 9.6h-5zM11.4 5.8l-4.8 8.2h4.8z" fill={d} />
          <path d="M2 21.4q2.5-1.4 5 0t5 0 5 0 5 0" stroke={c} strokeWidth="1" fill="none" />
        </>
      );
    case 'vicuna':
      return (
        <>
          <path d="M14.8 3.6l.8-1.2.6 1.4 1.8.8-.4 1.4-1.6-.2-.4 6.6c-.2 1.6-1.2 2.4-2.4 2.4H8c-1.2 0-1.8.8-2 1.8L5.8 21H4.4l-.2-6c0-2.4 1.2-3.8 3.6-4l5.2-.2.2-5.4c0-1 .6-1.8 1.6-1.8z" fill={c} />
          <path d="M7.6 15.6 7.2 21M13.6 15.4l.4 5.6M11.6 15.6l-.2 5.4" stroke={c} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M3 21.6h18" stroke={d} strokeWidth="1" />
        </>
      );
    case 'cornucopia':
      return (
        <>
          <path d="M3 5.4c1.8 6.6 7 10.8 14.4 10.8l2.6-2.6-1.4-4.2C13.8 11 9 9.2 4.6 4.2z" fill={c} />
          <path d="M5.2 7.6l1.4-.8M8.2 10.4l1.2-1.2M11.8 12.4l.8-1.4" stroke={d} strokeWidth="1" />
          <circle cx="19.4" cy="10.8" r="1.7" fill={d} />
          <circle cx="20.6" cy="15" r="1.6" fill={d} />
          <circle cx="17.6" cy="18.2" r="1.6" fill={d} />
        </>
      );
    case 'pineapple':
      return (
        <>
          <path d="M12 9.2 8.4 2.4l2.4 1.8.4-2.8L12 4l.8-2.6.4 2.8 2.4-1.8z" fill={d} />
          <ellipse cx="12" cy="15" rx="4.8" ry="6.2" fill={c} />
          <path d="M8.2 11.6l7.6 7.6M7.4 15.2l5 5M10 9.4l6.6 6.6M15.8 11.6l-7.6 7.6M16.6 15.2l-5 5M14 9.4 7.4 16" stroke={d} strokeWidth=".8" />
        </>
      );
    case 'globeBand':
      return (
        <>
          <circle cx="12" cy="12" r="7.6" fill={c} />
          <path d="M4.6 10.4c5.2-1.8 10.6-.8 14.8 2.8" stroke={d} strokeWidth="1.8" fill="none" />
          <circle cx="9" cy="15" r=".7" fill={d} />
          <circle cx="12" cy="16.6" r=".7" fill={d} />
          <circle cx="15" cy="15.2" r=".7" fill={d} />
          <circle cx="11.2" cy="13.6" r=".6" fill={d} />
          <circle cx="14.6" cy="8" r=".7" fill={d} />
          <circle cx="8.4" cy="7.8" r=".6" fill={d} />
        </>
      );
    // ---------- 2026年12月に足した46か国の分 ----------
    case 'keys': {
      // 交差した二本の鍵（バチカン）。c が右上、d が左上へ向く
      const key = (col: string) => (
        <>
          <circle cx="5" cy="12" r="2.6" fill="none" stroke={col} strokeWidth="1.5" />
          <path d="M7.6 12h13" stroke={col} strokeWidth="1.5" />
          <path d="M17 12.6h3.6v3.6h-1.2v-1.6h-1.2v1.6H17z" fill={col} />
        </>
      );
      return (
        <>
          <g transform="rotate(-45 12 12)">{key(c)}</g>
          <g transform="translate(24 0) scale(-1 1) rotate(-45 12 12)">{key(d)}</g>
        </>
      );
    }
    case 'maltese':
      // 八つの先のマルタ十字
      return (
        <>
          {[0, 90, 180, 270].map((r) => (
            <polygon key={r} points="12,11 8.2,2.6 12,5.4 15.8,2.6" fill={c} transform={`rotate(${r} 12 12)`} />
          ))}
        </>
      );
    case 'trident':
      // 柄の折れた三叉の矛（バルバドス）
      return (
        <>
          <path d="M6.4 4.6c0 4.4 2.2 6.6 5.6 6.6s5.6-2.2 5.6-6.6M12 3.6v12.4M12 17.8v3.4" stroke={c} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M12 1.4l-1.7 2.8h3.4zM6.4 2.4 4.9 5h3zM17.6 2.4 16.1 5h3z" fill={c} />
          <path d="M10.2 16.4l3.6 1.2" stroke={d} strokeWidth="1" />
        </>
      );
    case 'frigate':
      // 波から昇る太陽と、その上を飛ぶグンカンドリ（キリバス）
      return (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d="M12 18V9.4" stroke={d} strokeWidth="1" transform={`rotate(${-75 + i * 25} 12 18)`} />
          ))}
          <path d="M6.6 18a5.4 5.4 0 0 1 10.8 0z" fill={d} />
          <path d="M2 21q2.5-1.4 5 0t5 0 5 0 5 0" stroke={d} strokeWidth="1.1" fill="none" />
          <path d="M1.6 8.6C5 6.4 8.4 6.6 11 9l1-1.2 1 1.2c2.6-2.4 6-2.6 9.4-.4-3.4.2-6.4 1.4-8.4 3.4l-.8 2.6-.8-1.4-1.4.4.6-1.8C8 10.2 5 8.8 1.6 8.6z" fill={c} />
        </>
      );
    case 'tusk':
      // 丸く巻いたイノシシの牙と、交差したナメレの葉（バヌアツ）
      return (
        <>
          <path d="M15.6 4.8A7.8 7.8 0 1 0 19.6 12" stroke={c} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M8.6 16.4 15.4 7.6M15.4 16.4 8.6 7.6" stroke={d} strokeWidth="1.1" />
          <path d="M10 14.6l-1.6-.6M11.2 13l-1.8-.4M12.6 11.2l-1.8-.6M14 9.4l-1.8-.4M14 14.6l1.6-.6M12.8 13l1.8-.4M11.4 11.2l1.8-.6M10 9.4l1.8-.4" stroke={d} strokeWidth=".8" strokeLinecap="round" />
        </>
      );
    case 'parrot':
      // 枝にとまるオウム（ドミニカ国のシセロウ）
      return (
        <>
          <path d="M10.4 5.2c2.6-1.4 5.4 0 5.8 2.6.4 2.4-.4 4.4-1.6 6.2l-1.8 3.4 1 4.4-2-1.8-1.6 2-.2-4.6c-1.2-2.6-1.8-5.6-.8-8.6z" fill={c} />
          <path d="M15.8 6.4c1.9-.3 3 1 2.6 2.8-.5-.9-1.1-1.1-1.9-.9z" fill={d} />
          <circle cx="13.8" cy="6.8" r=".75" fill={d} />
          <path d="M11 9.2c-.6 2.6 0 5 1.6 7" stroke={d} strokeWidth="1" fill="none" />
          <path d="M5.4 17.6h12.6" stroke={d} strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case 'basotho':
      // バソトの麦わら帽子（レソト）
      return (
        <>
          <path d="M12 4.2 3.6 16.6c2.4 1.7 5.4 2.4 8.4 2.4s6-.7 8.4-2.4z" fill={c} />
          <circle cx="12" cy="3.6" r="1.5" fill={c} />
          <path d="M6.4 13c3.6 1.5 7.6 1.5 11.2 0M8.8 9c2.1.8 4.3.8 6.4 0" stroke={d} strokeWidth="1.1" fill="none" />
        </>
      );
    case 'umbrella':
      // 王の日傘と三日月（ブルネイ）
      return (
        <>
          <path d="M4.4 9.4C5 5.2 8.2 2.8 12 2.8s7 2.4 7.6 6.6z" fill={c} />
          <path d="M4.4 9.4l1.3 1.4 1.3-1.4 1.3 1.4 1.3-1.4 1.3 1.4 1.3-1.4 1.3 1.4 1.3-1.4 1.3 1.4 1.3-1.4 1.3 1.4 1.2-1.4" stroke={c} strokeWidth=".8" fill="none" />
          <path d="M12 9.4v9.4M12 .8v2" stroke={c} strokeWidth="1.3" />
          <path d="M5.8 15.4A6.2 6.2 0 0 0 18.2 15.4A6.2 2.6 0 0 1 5.8 15.4z" fill={d} />
        </>
      );
    case 'dodo':
      // ドードー（モーリシャス）
      return (
        <>
          <path d="M5.6 13.6c0-3.4 2.6-5.4 5.4-5.4 1-2.4 2.6-4 4.6-4 1.8 0 3 1.2 3 2.8 0 1.4-1 2.2-1.6 3.2 1 1.2 1.6 2.8 1.6 4.4 0 3.2-2.6 5.4-6.4 5.4-3.6 0-6.6-2-6.6-6.4z" fill={c} />
          <path d="M18.4 5.4c1.9-.3 3.6.5 3.8 2.2.1.9-.5 1.7-1.3 1.7-.4-1-1.2-1.7-2.5-1.9z" fill={d} />
          <circle cx="16.4" cy="6" r=".75" fill={d} />
          <path d="M5.8 12.6 3 10.6l1 2.4-1.6.6 2.8.8" stroke={c} strokeWidth="1" fill="none" />
          <path d="M9.4 12.8c1.6 1.6 3.4 2 5 1.4" stroke={d} strokeWidth="1" fill="none" />
          <path d="M10.4 19.8v2M13.8 19.8v2M9.2 21.8h2.4M12.6 21.8h2.4" stroke={c} strokeWidth="1.1" strokeLinecap="round" />
        </>
      );
    case 'towers':
      // 三つの峰に立つ三つの塔と羽根（サンマリノ）
      return (
        <>
          <path d="M1.6 21.6 6 15.4l2.6 2.2 3.4-5.4 3.4 5.4 2.6-2.2 4.4 6.2z" fill={d} />
          <path d="M10.25 13.6V6.2h.7v-1h.7v1h.7v-1h.7v1h.7V13.6zM4.8 17V10h.6V9h.6v1h.6V9h.6v1h.6v7zM16.2 17V10h.6V9h.6v1h.6V9h.6v1h.6v7z" fill={c} />
          <path d="M12 5.2V2.4M6.3 9V6.6M17.7 9V6.6" stroke={c} strokeWidth=".8" />
          <path d="M12 2.4c.9.3 1.3 1 1.1 1.8M6.3 6.6c.8.3 1.1 1 .9 1.6M17.7 6.6c.8.3 1.1 1 .9 1.6" stroke={c} strokeWidth=".7" fill="none" />
        </>
      );
  }
}
