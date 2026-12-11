import type { CountryId } from '../../../shared/types';
import { MINOR_FLAGS } from './flagsMinor';

type Size = 'sm' | 'md' | 'lg';

type Props = {
  id: CountryId | null | undefined;
  /** 国旗を持っていない国はこの色の四角を出す */
  color?: string;
  name?: string;
  size?: Size;
};

const GOLD = '#ffd700';

/** 主要国の国旗（1936年ごろ・簡略）。どれも 30×20 の枠に描く */
const FLAGS: Record<string, React.ReactNode> = {
  // 当時の旗の代わりに黒・白・赤の三色
  GER: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6.7" fill="#000000" />
      <rect y="13.3" width="30" height="6.7" fill="#dd0000" />
    </>
  ),
  SOV: (
    <>
      <rect width="30" height="20" fill="#cc0000" />
      <g transform="translate(-2 -0.6) scale(0.2)">
        <polygon
          points="50,9 52.25,15.91 59.51,15.91 53.63,20.18 55.88,27.09 50,22.82 44.12,27.09 46.37,20.18 40.49,15.91 47.75,15.91"
          fill="#cc0000"
          stroke={GOLD}
          strokeWidth="1.8"
        />
        <path d="M50,33 A21 21 0 1 1 36,71.2 L39,67 A18 18 0 1 0 50,33 Z" fill={GOLD} />
        <line x1="37" y1="69.5" x2="30.5" y2="76" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
        <line x1="68" y1="76" x2="40" y2="46" stroke={GOLD} strokeWidth="4" strokeLinecap="round" />
        <line x1="32" y1="51" x2="45" y2="38" stroke={GOLD} strokeWidth="8" />
      </g>
    </>
  ),
  ENG: (
    <g transform="scale(0.5 0.6667)">
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#ffffff" strokeWidth="6" fill="none" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="2" fill="none" />
      <path d="M30,0 V30 M0,15 H60" stroke="#ffffff" strokeWidth="10" fill="none" />
      <path d="M30,0 V30 M0,15 H60" stroke="#c8102e" strokeWidth="6" fill="none" />
    </g>
  ),
  FRA: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="10" height="20" fill="#0055a4" />
      <rect x="20" width="10" height="20" fill="#ef4135" />
    </>
  ),
  // 王国時代：中央にサヴォイア家の盾
  ITA: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="10" height="20" fill="#009246" />
      <rect x="20" width="10" height="20" fill="#ce2b37" />
      <g transform="scale(0.2)">
        <path d="M65,38 h20 v14 q0,10 -10,14 q-10,-4 -10,-14 z" fill="#ce2b37" stroke="#0039a6" strokeWidth="2" />
        <rect x="73" y="40" width="4" height="23" fill="#ffffff" />
        <rect x="67" y="46" width="16" height="4" fill="#ffffff" />
      </g>
    </>
  ),
  JAP: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <circle cx="15" cy="10" r="6" fill="#bc002d" />
    </>
  ),
  // 青天白日満地紅旗：赤地に、左上の青の中に12本の光の白い太陽
  CHI: (
    <>
      <rect width="30" height="20" fill="#fe0000" />
      <rect width="15" height="10" fill="#000095" />
      <polygon points="7.50,1.40 8.04,2.97 9.30,1.88 8.98,3.52 10.62,3.20 9.53,4.46 11.10,5.00 9.53,5.54 10.62,6.80 8.98,6.48 9.30,8.12 8.04,7.03 7.50,8.60 6.96,7.03 5.70,8.12 6.02,6.48 4.38,6.80 5.47,5.54 3.90,5.00 5.47,4.46 4.38,3.20 6.02,3.52 5.70,1.88 6.96,2.97" fill="#ffffff" />
      <circle cx="7.5" cy="5" r="1.9" fill="#000095" />
      <circle cx="7.5" cy="5" r="1.6" fill="#ffffff" />
    </>
  ),
  // 星は数を減らした点で表す
  USA: (
    <>
      <rect width="30" height="20" fill="#b22234" />
      {[1, 3, 5, 7, 9, 11].map((i) => (
        <rect key={i} y={(i * 20) / 13} width="30" height={20 / 13} fill="#ffffff" />
      ))}
      <rect width="12" height={(7 * 20) / 13} fill="#3c3b6e" />
      {[0, 1, 2, 3].flatMap((r) =>
        [0, 1, 2, 3, 4].map((c) => <circle key={`${r}-${c}`} cx={1.5 + c * 2.25} cy={1.5 + r * 2.6} r="0.6" fill="#ffffff" />),
      )}
    </>
  ),
};

/** 国の名前の横に出す印。国旗（主要国はこのファイル、小国は flagsMinor.tsx）。国旗のない国は色の四角 */
export function Flag({ id, color, name, size = 'md' }: Props) {
  const art = id ? (FLAGS[id] ?? MINOR_FLAGS[id]) : undefined;
  if (!art) {
    return <span className={`swatch ${size === 'sm' ? 'sm' : ''}`} style={{ background: color }} />;
  }
  return (
    <svg className={`flag ${size}`} viewBox="0 0 30 20" preserveAspectRatio="none" role="img" aria-label={name ? `${name}の国旗` : '国旗'}>
      {art}
    </svg>
  );
}
