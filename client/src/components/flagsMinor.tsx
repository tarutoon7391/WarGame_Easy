// 小国の国旗（1936年ごろ・簡略）。どれも 30×20 の枠に描く。
// 紋章は細かく描かず、小さな印（輪・盾・太陽など）で表す。
import type { ReactNode } from 'react';

/** 星（n本の光）。rot は最初の光の向き（度。-90 で真上） */
function star(cx: number, cy: number, r: number, fill: string, key?: string | number, n = 5, inner = 0.4, rot = -90): ReactNode {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : r * inner;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return <polygon key={key} points={pts.join(' ')} fill={fill} />;
}

/** 横の三色（上から） */
const hbands = (a: string, b: string, c: string): ReactNode => (
  <>
    <rect width="30" height="20" fill={a} />
    <rect y="6.67" width="30" height="6.67" fill={b} />
    <rect y="13.33" width="30" height="6.67" fill={c} />
  </>
);
/** 縦の三色（左から） */
const vbands = (a: string, b: string, c: string): ReactNode => (
  <>
    <rect width="30" height="20" fill={a} />
    <rect x="10" width="10" height="20" fill={b} />
    <rect x="20" width="10" height="20" fill={c} />
  </>
);
/** 北欧の十字（地の色・十字の色・中の細い十字の色） */
const nordic = (field: string, cross: string, inner?: string): ReactNode => (
  <>
    <rect width="30" height="20" fill={field} />
    <rect x="8.2" width="5.4" height="20" fill={cross} />
    <rect y="7.3" width="30" height="5.4" fill={cross} />
    {inner && (
      <>
        <rect x="9.6" width="2.6" height="20" fill={inner} />
        <rect y="8.7" width="30" height="2.6" fill={inner} />
      </>
    )}
  </>
);

/** 双頭の鷲（アルバニア）。左半分を描いて、左右に写す */
const EAGLE_HALF =
  'M15,5.2 L14.2,4.2 12.8,3.6 11.6,4.2 12.9,4.6 13.6,5.6 13.4,7 10,5.2 8.2,5.6 10.2,6.8 7.8,7.4 10.3,8.2 8.2,9.2 10.8,9.6 9.2,10.8 12.2,10.6 13.2,11.6 11,12.8 12,13.2 11.4,14.2 13.2,13.6 13.8,12.8 14.2,14.2 13.4,16 15,17 Z';

export const MINOR_FLAGS: Record<string, ReactNode> = {
  // ---------- 欧州 ----------
  POL: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#dc143c" />
    </>
  ),
  CZE: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#d7141a" />
      <polygon points="0,0 15,10 0,20" fill="#11457e" />
    </>
  ),
  AUS: hbands('#ed2939', '#ffffff', '#ed2939'),
  HUN: hbands('#ce2939', '#ffffff', '#477050'),
  ROM: vbands('#002b7f', '#fcd116', '#ce1126'),
  YUG: hbands('#003893', '#ffffff', '#de0000'),
  BUL: hbands('#ffffff', '#00966e', '#d62612'),
  // 陸上の国旗：青地に白い十字
  GRE: (
    <>
      <rect width="30" height="20" fill="#0d5eaf" />
      <rect x="13" width="4" height="20" fill="#ffffff" />
      <rect y="8" width="30" height="4" fill="#ffffff" />
    </>
  ),
  ALB: (
    <>
      <rect width="30" height="20" fill="#e41e20" />
      <path d={EAGLE_HALF} fill="#111111" />
      <path d={EAGLE_HALF} fill="#111111" transform="translate(30 0) scale(-1 1)" />
    </>
  ),
  TUR: (
    <>
      <rect width="30" height="20" fill="#e30a17" />
      <circle cx="11" cy="10" r="5" fill="#ffffff" />
      <circle cx="12.3" cy="10" r="4" fill="#e30a17" />
      {star(16.6, 10, 2.5, '#ffffff', undefined, 5, 0.4, 180)}
    </>
  ),
  LIT: hbands('#fdb913', '#006a44', '#c1272d'),
  LAT: (
    <>
      <rect width="30" height="20" fill="#9e3039" />
      <rect y="8" width="30" height="4" fill="#ffffff" />
    </>
  ),
  EST: hbands('#0072ce', '#000000', '#ffffff'),
  FIN: nordic('#ffffff', '#003580'),
  SWE: nordic('#006aa7', '#fecc00'),
  NOR: nordic('#ba0c2f', '#ffffff', '#00205b'),
  DEN: (
    <>
      <rect width="30" height="20" fill="#c8102e" />
      <rect x="9.6" width="3.4" height="20" fill="#ffffff" />
      <rect y="8.3" width="30" height="3.4" fill="#ffffff" />
    </>
  ),
  HOL: hbands('#ae1c28', '#ffffff', '#21468b'),
  BEL: vbands('#000000', '#fdda24', '#ef3340'),
  LUX: hbands('#ed2939', '#ffffff', '#00a1de'),
  SWI: (
    <>
      <rect width="30" height="20" fill="#da291c" />
      <rect x="13" y="4.5" width="4" height="11" fill="#ffffff" />
      <rect x="9.5" y="8" width="11" height="4" fill="#ffffff" />
    </>
  ),
  // 第二共和政：赤・黄・紫
  SPR: hbands('#c60b1e', '#ffc400', '#630b57'),
  POR: (
    <>
      <rect width="30" height="20" fill="#ff0000" />
      <rect width="12" height="20" fill="#006600" />
      <circle cx="12" cy="10" r="4" fill="#ffcc00" />
      <path d="M10.3,8 h3.4 v2.4 q0,1.6 -1.7,2.2 q-1.7,-0.6 -1.7,-2.2 z" fill="#ffffff" stroke="#ff0000" strokeWidth="0.7" />
    </>
  ),
  IRE: vbands('#169b62', '#ffffff', '#ff883e'),

  // ---------- 中東・アフリカ・アジア ----------
  // 王国：緑地に白い三日月と3つの星
  EGY: (
    <>
      <rect width="30" height="20" fill="#0a7c3e" />
      <circle cx="14" cy="10" r="5.4" fill="#ffffff" />
      <circle cx="15.6" cy="10" r="4.5" fill="#0a7c3e" />
      {star(15.4, 7.9, 1.1, '#ffffff', 'a')}
      {star(17.6, 10, 1.1, '#ffffff', 'b')}
      {star(15.4, 12.1, 1.1, '#ffffff', 'c')}
    </>
  ),
  // 王国：黒・白・緑に、赤い台形と2つの七つ星
  IRQ: (
    <>
      {hbands('#000000', '#ffffff', '#007a3d')}
      <polygon points="0,0 10,6.67 10,13.33 0,20" fill="#ce1126" />
      {star(4.2, 7.3, 1.7, '#ffffff', 'a', 7, 0.45)}
      {star(4.2, 12.7, 1.7, '#ffffff', 'b', 7, 0.45)}
    </>
  ),
  // 獅子と太陽は、金色の獅子の体と日輪で表す
  PER: (
    <>
      {hbands('#239f40', '#ffffff', '#da0000')}
      <circle cx="15.8" cy="9.2" r="1.6" fill="#e0a526" />
      <path d="M12,11.9 q0.6,-2.4 3,-2 h1.8 q1.2,0.2 1.2,2 z" fill="#c98a12" />
    </>
  ),
  // 文字は線で表す（下に剣）
  SAU: (
    <>
      <rect width="30" height="20" fill="#006c35" />
      <path d="M10,5.6 h3.2 M14.6,5.6 h5.4 M8,7.9 h14 M9.2,10.2 h4.4 M15,10.2 h6" stroke="#ffffff" strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M9,13.8 q6,1.3 12,0 M19.8,12.7 v2.2" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" fill="none" />
    </>
  ),
  // 王国：赤地に白い剣と5つの星
  YEM: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <path d="M10.4,10.9 q6,-3.2 11.6,-0.4 q-5.6,-0.9 -11.6,1.5 z" fill="#ffffff" />
      <path d="M8.2,11.4 l2.6,-0.5 M10.3,9.4 v3.2" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" fill="none" />
      {star(15, 5, 1.3, '#ffffff', 'a')}
      {star(6.5, 5, 1.3, '#ffffff', 'b')}
      {star(23.5, 5, 1.3, '#ffffff', 'c')}
      {star(6.5, 15, 1.3, '#ffffff', 'd')}
      {star(23.5, 15, 1.3, '#ffffff', 'e')}
    </>
  ),
  OMA: <rect width="30" height="20" fill="#db161b" />,
  // 紋章（輪の中の礼拝堂）は白い輪と門で表す
  AFG: (
    <>
      {vbands('#000000', '#d32011', '#007a36')}
      <circle cx="15" cy="10" r="3.2" fill="none" stroke="#ffffff" strokeWidth="0.7" />
      <path d="M13.6,11.6 v-2 q1.4,-1.8 2.8,0 v2 z" fill="#ffffff" />
    </>
  ),
  ETH: hbands('#078930', '#fcdd09', '#da121a'),
  LIB: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      {[0, 2, 4, 6, 8, 10].map((i) => (
        <rect key={i} y={(i * 20) / 11} width="30" height={20 / 11} fill="#bf0a30" />
      ))}
      <rect width="9.1" height={(5 * 20) / 11} fill="#002868" />
      {star(4.55, 4.55, 2.9, '#ffffff')}
    </>
  ),
  // タイ：赤・白・青（太い）・白・赤
  SIA: (
    <>
      <rect width="30" height="20" fill="#a51931" />
      <rect y="3.33" width="30" height="13.34" fill="#ffffff" />
      <rect y="6.67" width="30" height="6.66" fill="#2d2a4a" />
    </>
  ),
  // 三角を2つ重ねた形（四角ではない）
  NEP: (
    <>
      <polygon points="7.8,0.9 22,8.6 13.6,8.6 22.4,19.1 7.8,19.1" fill="#dc143c" stroke="#003893" strokeWidth="1.3" strokeLinejoin="miter" />
      <circle cx="11.2" cy="5.9" r="1.3" fill="#ffffff" />
      <circle cx="11.2" cy="5.3" r="1.2" fill="#dc143c" />
      {star(11.6, 14.4, 2, '#ffffff', undefined, 12, 0.6)}
    </>
  ),
  // 当時は決まった国旗がないので、のちの国旗（黄と橙に竜）を簡単にしたもの
  BHU: (
    <>
      <rect width="30" height="20" fill="#ff4e12" />
      <polygon points="0,0 30,0 0,20" fill="#ffd520" />
      <path d="M8.5,14.6 q2.6,-4.6 5.4,-2.4 t4.6,-2.6 t4.4,-3.4" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle cx="23.2" cy="5.8" r="1.1" fill="#ffffff" />
    </>
  ),

  // ---------- 中南米 ----------
  // 中央の紋章（鷲）は茶色の印で表す
  MEX: (
    <>
      {vbands('#006847', '#ffffff', '#ce1126')}
      <ellipse cx="15" cy="9.5" rx="2.2" ry="1.7" fill="#8b5a2b" />
      <path d="M12.7,11.7 q2.3,1.9 4.6,0" stroke="#4a7c2a" strokeWidth="0.7" fill="none" />
    </>
  ),
  GUA: (
    <>
      {vbands('#4997d0', '#ffffff', '#4997d0')}
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#4c9a2a" strokeWidth="0.9" />
      <rect x="14" y="9.3" width="2" height="1.4" fill="#c8a96a" />
    </>
  ),
  HON: (
    <>
      {hbands('#0d3b99', '#ffffff', '#0d3b99')}
      {star(15, 10, 1.2, '#0d3b99', 'a')}
      {star(11.2, 8.5, 1.2, '#0d3b99', 'b')}
      {star(18.8, 8.5, 1.2, '#0d3b99', 'c')}
      {star(11.2, 11.6, 1.2, '#0d3b99', 'd')}
      {star(18.8, 11.6, 1.2, '#0d3b99', 'e')}
    </>
  ),
  ELS: (
    <>
      {hbands('#0f47af', '#ffffff', '#0f47af')}
      <circle cx="15" cy="10" r="2.7" fill="none" stroke="#2e8b3a" strokeWidth="0.8" />
      <polygon points="15,8.3 13.4,11.1 16.6,11.1" fill="#e8b923" />
    </>
  ),
  NIC: (
    <>
      {hbands('#0067c6', '#ffffff', '#0067c6')}
      <polygon points="15,7.6 12.6,11.9 17.4,11.9" fill="#9fd3f0" stroke="#c8a400" strokeWidth="0.6" />
    </>
  ),
  COS: (
    <>
      <rect width="30" height="20" fill="#002b7f" />
      <rect y="3.33" width="30" height="13.34" fill="#ffffff" />
      <rect y="6.67" width="30" height="6.66" fill="#ce1126" />
    </>
  ),
  PAN: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect x="15" width="15" height="10" fill="#d21034" />
      <rect y="10" width="15" height="10" fill="#005293" />
      {star(7.5, 5.2, 2.7, '#005293', 'a')}
      {star(22.5, 15.2, 2.7, '#d21034', 'b')}
    </>
  ),
  CUB: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      {[0, 2, 4].map((i) => (
        <rect key={i} y={i * 4} width="30" height="4" fill="#002a8f" />
      ))}
      <polygon points="0,0 17.3,10 0,20" fill="#cf142b" />
      {star(5.8, 10, 2.9, '#ffffff')}
    </>
  ),
  // 中央の白い四角に紋章（椰子）
  HAI: (
    <>
      <rect width="30" height="20" fill="#00209f" />
      <rect y="10" width="30" height="10" fill="#d21034" />
      <rect x="12" y="7" width="6" height="6" fill="#ffffff" />
      <circle cx="15" cy="9.6" r="1.3" fill="#016a16" />
      <rect x="14.7" y="10.2" width="0.6" height="1.9" fill="#6b4f1d" />
    </>
  ),
  DOM: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="13" height="8" fill="#002d62" />
      <rect x="17" width="13" height="8" fill="#ce1126" />
      <rect y="12" width="13" height="8" fill="#ce1126" />
      <rect x="17" y="12" width="13" height="8" fill="#002d62" />
    </>
  ),
  COL: (
    <>
      <rect width="30" height="20" fill="#fcd116" />
      <rect y="10" width="30" height="5" fill="#003893" />
      <rect y="15" width="30" height="5" fill="#ce1126" />
    </>
  ),
  // 青の帯に7つの星の弧
  VEN: (
    <>
      {hbands('#ffcc00', '#00247d', '#cf142b')}
      {[
        [9, 11.6],
        [11, 10.4],
        [13, 9.6],
        [15, 9.3],
        [17, 9.6],
        [19, 10.4],
        [21, 11.6],
      ].map(([x, y], i) => star(x, y, 0.85, '#ffffff', i))}
    </>
  ),
  ECU: (
    <>
      <rect width="30" height="20" fill="#ffdd00" />
      <rect y="10" width="30" height="5" fill="#034ea2" />
      <rect y="15" width="30" height="5" fill="#ed1c24" />
      <ellipse cx="15" cy="10" rx="2" ry="2.7" fill="#7fc7e8" stroke="#6b4f1d" strokeWidth="0.6" />
      <path d="M12.4,7 q2.6,-1.7 5.2,0" stroke="#3a2a12" strokeWidth="0.8" fill="none" />
    </>
  ),
  PRU: vbands('#d91023', '#ffffff', '#d91023'),
  BOL: hbands('#d52b1e', '#f9e300', '#007934'),
  PAR: (
    <>
      {hbands('#d52b1e', '#ffffff', '#0038a8')}
      <circle cx="15" cy="10" r="2.4" fill="none" stroke="#1a1a1a" strokeWidth="0.5" />
      {star(15, 10, 1.4, '#e8b923')}
    </>
  ),
  BRA: (
    <>
      <rect width="30" height="20" fill="#009b3a" />
      <polygon points="15,2.2 27.4,10 15,17.8 2.6,10" fill="#fedf00" />
      <circle cx="15" cy="10" r="4.6" fill="#002776" />
      <path d="M10.6,9.1 q4.8,-1.5 8.9,2.4" stroke="#ffffff" strokeWidth="0.9" fill="none" />
    </>
  ),
  URU: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      {[1, 3, 5, 7].map((i) => (
        <rect key={i} y={(i * 20) / 9} width="30" height={20 / 9} fill="#0038a8" />
      ))}
      <rect width="11.1" height="11.1" fill="#ffffff" />
      {star(5.55, 5.55, 4.3, '#fcd116', undefined, 16, 0.55)}
      <circle cx="5.55" cy="5.55" r="2.2" fill="#fcd116" stroke="#7b3f00" strokeWidth="0.3" />
    </>
  ),
  ARG: (
    <>
      {hbands('#74acdf', '#ffffff', '#74acdf')}
      {star(15, 10, 2.9, '#f6b40e', undefined, 16, 0.55)}
      <circle cx="15" cy="10" r="1.5" fill="#f6b40e" stroke="#85340a" strokeWidth="0.25" />
    </>
  ),
  CHL: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#d52b1e" />
      <rect width="10" height="10" fill="#0039a6" />
      {star(5, 5.2, 2.9, '#ffffff')}
    </>
  ),
  // ---------- アフリカ・ギアナ（植民地だった土地を独立国にしたもの。国旗はいまの国旗を簡単にした） ----------
  SAF: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6.6" fill="#e03c31" />
      <rect y="13.4" width="30" height="6.6" fill="#001489" />
      <path d="M0,0 L12.5,8 H30 V12 H12.5 L0,20 Z" fill="#ffffff" />
      <path d="M0,1.9 L12,8.8 H30 V11.2 H12 L0,18.1 Z" fill="#007749" />
      <polygon points="0,3.6 9.6,10 0,16.4" fill="#ffb81c" />
      <polygon points="0,5.4 7,10 0,14.6" fill="#000000" />
    </>
  ),
  ZIM: (
    <>
      <rect width="30" height="20" fill="#319208" />
      <rect y="2.86" width="30" height="14.28" fill="#ffd200" />
      <rect y="5.71" width="30" height="8.58" fill="#de2010" />
      <rect y="8.57" width="30" height="2.86" fill="#000000" />
      <polygon points="0,0 11,10 0,20" fill="#ffffff" stroke="#000000" strokeWidth="0.6" />
      {star(4, 10, 2.6, '#de2010')}
    </>
  ),
  ZAM: (
    <>
      <rect width="30" height="20" fill="#198a00" />
      <rect x="21" y="7" width="3" height="13" fill="#de2010" />
      <rect x="24" y="7" width="3" height="13" fill="#000000" />
      <rect x="27" y="7" width="3" height="13" fill="#ef7d00" />
      <path d="M21.5,4.4 q4,-3 8,0 q-4,-0.6 -8,0 z" fill="#ef7d00" />
    </>
  ),
  // 1961年の独立のときの旗：緑に、黄色でふちどった黒い帯
  TAN: (
    <>
      <rect width="30" height="20" fill="#1eb53a" />
      <rect y="6.4" width="30" height="7.2" fill="#fcd116" />
      <rect y="7.6" width="30" height="4.8" fill="#000000" />
    </>
  ),
  KEN: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6" fill="#000000" />
      <rect y="7" width="30" height="6" fill="#bb0000" />
      <rect y="14" width="30" height="6" fill="#006600" />
      <path d="M11,4 L19,16 M19,4 L11,16" stroke="#ffffff" strokeWidth="0.7" />
      <ellipse cx="15" cy="10" rx="2.4" ry="5" fill="#bb0000" stroke="#000000" strokeWidth="0.6" />
      <ellipse cx="15" cy="10" rx="0.7" ry="2.2" fill="#ffffff" />
    </>
  ),
  UGA: (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} y={(i * 20) / 6} width="30" height={20 / 6 + 0.05} fill={['#000000', '#fcdc04', '#d90000'][i % 3]} />
      ))}
      <circle cx="15" cy="10" r="3.2" fill="#ffffff" />
      <path d="M14.2,12 v-2.4 q0,-1.6 1.4,-1.8 l0.9,0.5 l-0.9,0.3 v3.4 z" fill="#5a5a5a" />
    </>
  ),
  SUD: (
    <>
      {hbands('#d21034', '#ffffff', '#000000')}
      <polygon points="0,0 10,10 0,20" fill="#007229" />
    </>
  ),
  SOM: (
    <>
      <rect width="30" height="20" fill="#4189dd" />
      {star(15, 10, 4.4, '#ffffff')}
    </>
  ),
  ERI: (
    <>
      <rect width="30" height="10" fill="#12ad2b" />
      <rect y="10" width="30" height="10" fill="#4189dd" />
      <polygon points="0,0 30,10 0,20" fill="#ea0437" />
      <circle cx="7" cy="10" r="2.9" fill="none" stroke="#ffc726" strokeWidth="0.9" />
      <rect x="6.7" y="8.3" width="0.6" height="3.4" fill="#ffc726" />
    </>
  ),
  NIG: vbands('#008751', '#ffffff', '#008751'),
  GHA: (
    <>
      {hbands('#ce1126', '#fcd116', '#006b3f')}
      {star(15, 10.2, 3, '#000000')}
    </>
  ),
  SIE: hbands('#1eb53a', '#ffffff', '#0072c6'),
  // 赤地に緑の五芒星（1915年から）
  MOR: (
    <>
      <rect width="30" height="20" fill="#c1272d" />
      <polygon points="15,5.2 17.82,13.88 10.43,8.52 19.57,8.52 12.18,13.88" fill="none" stroke="#006233" strokeWidth="0.9" strokeLinejoin="miter" />
    </>
  ),
  ALG: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="15" height="20" fill="#006233" />
      <path d="M18.24,6.73 A4.6,4.6 0 1 0 18.24,13.27 A3.8,3.8 0 1 1 18.24,6.73 Z" fill="#d21034" />
      {star(17.6, 10, 2.1, '#d21034', undefined, 5, 0.4, 180)}
    </>
  ),
  // 赤地に白い丸、その中に赤い三日月と星（1831年から）
  TUN: (
    <>
      <rect width="30" height="20" fill="#e70013" />
      <circle cx="15" cy="10" r="5" fill="#ffffff" />
      <circle cx="15" cy="10" r="3.6" fill="#e70013" />
      <circle cx="16" cy="10" r="2.9" fill="#ffffff" />
      {star(16.4, 10, 1.9, '#e70013', undefined, 5, 0.4, 180)}
    </>
  ),
  LBY: (
    <>
      <rect width="30" height="20" fill="#e70013" />
      <rect y="5" width="30" height="10" fill="#000000" />
      <rect y="15" width="30" height="5" fill="#239e46" />
      <circle cx="14" cy="10" r="2.9" fill="#ffffff" />
      <circle cx="14.9" cy="10" r="2.4" fill="#000000" />
      {star(16.9, 10, 1.4, '#ffffff', undefined, 5, 0.4, 180)}
    </>
  ),
  SEN: (
    <>
      {vbands('#00853f', '#fdef42', '#e31b23')}
      {star(15, 10, 2.6, '#00853f')}
    </>
  ),
  MLI: vbands('#14b53a', '#fcd116', '#ce1126'),
  GUI: vbands('#ce1126', '#fcd116', '#009460'),
  IVO: vbands('#f77f00', '#ffffff', '#009e60'),
  NGR: (
    <>
      {hbands('#e05206', '#ffffff', '#0db02b')}
      <circle cx="15" cy="10" r="2.5" fill="#e05206" />
    </>
  ),
  CHA: vbands('#002664', '#fecb00', '#c60c30'),
  CAM: (
    <>
      {vbands('#007a5e', '#ce1126', '#fcd116')}
      {star(15, 10, 2.4, '#fcd116')}
    </>
  ),
  CAF: (
    <>
      <rect width="30" height="5" fill="#003082" />
      <rect y="5" width="30" height="5" fill="#ffffff" />
      <rect y="10" width="30" height="5" fill="#289728" />
      <rect y="15" width="30" height="5" fill="#ffce00" />
      <rect x="13" width="4" height="20" fill="#d21034" />
      {star(4.5, 2.6, 2, '#ffce00')}
    </>
  ),
  GAB: hbands('#009e60', '#fcd116', '#3a75c4'),
  CGO: (
    <>
      <rect width="30" height="20" fill="#fbde4a" />
      <polygon points="0,0 20,0 0,20" fill="#009543" />
      <polygon points="30,0 30,20 10,20" fill="#dc241f" />
    </>
  ),
  MAD: (
    <>
      <rect width="30" height="10" fill="#fc3d32" />
      <rect y="10" width="30" height="10" fill="#007e3a" />
      <rect width="10" height="20" fill="#ffffff" />
    </>
  ),
  CON: (
    <>
      <rect width="30" height="20" fill="#007fff" />
      <polygon points="0,20 0,15.4 23,0 30,0 30,4.6 7,20" fill="#f7d618" />
      <polygon points="0,20 0,16.9 25,0 30,0 30,3.1 5,20" fill="#ce1021" />
      {star(5, 5, 3.2, '#f7d618')}
    </>
  ),
  ANG: (
    <>
      <rect width="30" height="10" fill="#cc092f" />
      <rect y="10" width="30" height="10" fill="#000000" />
      <path d="M11.6,11.8 a4,4 0 1 0 5.6,-4.6" fill="none" stroke="#ffcb00" strokeWidth="1" />
      {star(14.4, 8.6, 1.5, '#ffcb00')}
    </>
  ),
  MOZ: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6" fill="#009a44" />
      <rect y="7" width="30" height="6" fill="#000000" />
      <rect y="14" width="30" height="6" fill="#ffd100" />
      <polygon points="0,0 11.5,10 0,20" fill="#d21034" />
      {star(4.2, 10, 2.6, '#ffd100')}
    </>
  ),
  // ガイアナの「金の矢じり」
  GYN: (
    <>
      <rect width="30" height="20" fill="#009e49" />
      <polygon points="0,0 30,10 0,20" fill="#ffffff" />
      <polygon points="0,1.2 27,10 0,18.8" fill="#fcd116" />
      <polygon points="0,0 15,10 0,20" fill="#000000" />
      <polygon points="0,1.6 12.6,10 0,18.4" fill="#ce1126" />
    </>
  ),
};
