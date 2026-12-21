export type IconName =
  | 'civ'
  | 'mil'
  | 'manpower'
  | 'division'
  | 'vp'
  | 'infantry'
  | 'tank'
  | 'special'
  | 'state'
  | 'military'
  | 'production'
  | 'focus'
  | 'diplomacy'
  | 'chat';

const LABEL: Record<IconName, string> = {
  civ: '民需工場',
  mil: '軍需工場',
  manpower: '人的資源',
  division: '師団',
  vp: '勝利点',
  infantry: '歩兵',
  tank: '戦車',
  special: '独自の師団',
  state: '州',
  military: '軍',
  production: '生産',
  focus: '方針',
  diplomacy: '外交',
  chat: 'チャット',
};

const GOLD = '#d9a441';
const FACTORY = 'M5,34 V19 L15,25 V19 L25,25 V12 H32 V34 Z';

/** どれも 40×40 の枠に描く。白い部分は currentColor（まわりの文字色に合わせる） */
const ART: Record<IconName, React.ReactNode> = {
  civ: (
    <>
      <path d={FACTORY} fill="#e09550" />
      <rect x="9" y="28" width="4" height="4" fill="#1a2028" />
      <rect x="17" y="28" width="4" height="4" fill="#1a2028" />
      <circle cx="30" cy="6" r="2.5" fill="#9aa4b1" />
    </>
  ),
  mil: (
    <>
      <path d={FACTORY} fill="#5fae6a" />
      <polygon
        points="14,25 15.06,28.04 18.28,28.11 15.71,30.06 16.65,33.14 14,31.3 11.35,33.14 12.29,30.06 9.72,28.11 12.94,28.04"
        fill="#ffffff"
      />
      <circle cx="30" cy="6" r="2.5" fill="#9aa4b1" />
    </>
  ),
  manpower: (
    <>
      <circle cx="20" cy="13" r="6" fill="currentColor" />
      <path d="M8,35 A12 12 0 0 1 32,35 Z" fill="currentColor" />
    </>
  ),
  division: (
    <>
      <line x1="10" y1="5" x2="10" y2="36" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <polygon points="11,6 33,12.5 11,19" fill="#d0473a" />
    </>
  ),
  vp: (
    <polygon
      points="20,6 23.37,16.36 34.27,16.36 25.45,22.77 28.82,33.14 20,26.73 11.18,33.14 14.55,22.77 5.73,16.36 16.63,16.36"
      fill={GOLD}
    />
  ),
  // 軍事地図の記号：四角に× ＝ 歩兵、四角に楕円 ＝ 戦車
  infantry: (
    <>
      <rect x="4" y="9" width="32" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M4,9 L36,31 M36,9 L4,31" stroke="currentColor" strokeWidth="2.5" fill="none" />
    </>
  ),
  tank: (
    <>
      <rect x="4" y="9" width="32" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <ellipse cx="20" cy="20" rx="10" ry="5.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </>
  ),
  // 独自の師団：地図の印と同じ三角
  special: <polygon points="20,6 35,32 5,32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />,
  state: (
    <>
      <polygon points="8,10 22,5 34,13 31,29 17,35 6,25" fill="#2f4f7a" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="20" cy="20" r="3" fill={GOLD} />
    </>
  ),
  military: (
    <>
      <path d="M8,32 L30,6 M32,32 L10,6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M8.2,23.8 L15.8,30.2 M31.8,23.8 L24.2,30.2" stroke={GOLD} strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  ),
  production: (
    <g transform="translate(20 20)">
      {[0, 45, 90, 135].map((a) => (
        <rect key={a} x="-2.5" y="-15" width="5" height="30" fill="currentColor" transform={`rotate(${a})`} />
      ))}
      <circle r="7.5" fill="none" stroke="currentColor" strokeWidth="6" />
    </g>
  ),
  focus: (
    <>
      <circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <polygon points="20,8 24,20 16,20" fill={GOLD} />
      <polygon points="16,20 24,20 20,32" fill="currentColor" />
    </>
  ),
  diplomacy: (
    <>
      <rect x="9" y="5" width="22" height="30" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M13,12 H27 M13,17 H27 M13,22 H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="25" cy="29" r="4" fill={GOLD} />
    </>
  ),
  chat: (
    <>
      <path d="M7,9 H33 V27 H18 L11,33 V27 H7 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="14" cy="18" r="2" fill={GOLD} />
      <circle cx="20" cy="18" r="2" fill={GOLD} />
      <circle cx="26" cy="18" r="2" fill={GOLD} />
    </>
  ),
};

type Props = {
  name: IconName;
  /** 横に同じ意味の文字があるときは true（読み上げで二重にならないよう飾り扱いにする） */
  decorative?: boolean;
  className?: string;
};

/** 資源・兵科・タブの小さなアイコン。大きさは文字に合わせる（.icon） */
export function Icon({ name, decorative, className }: Props) {
  return (
    <svg
      className={`icon ${className ?? ''}`}
      viewBox="0 0 40 40"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : LABEL[name]}
    >
      {!decorative && <title>{LABEL[name]}</title>}
      {ART[name]}
    </svg>
  );
}
