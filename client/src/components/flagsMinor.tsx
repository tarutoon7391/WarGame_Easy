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

/** 左上の小さなユニオンジャック（15×10） */
const unionJack = (
  <g transform="scale(0.25 0.3333)">
    <rect width="60" height="30" fill="#012169" />
    <path d="M0,0 L60,30 M60,0 L0,30" stroke="#ffffff" strokeWidth="6" fill="none" />
    <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="2" fill="none" />
    <path d="M30,0 V30 M0,15 H60" stroke="#ffffff" strokeWidth="10" fill="none" />
    <path d="M30,0 V30 M0,15 H60" stroke="#c8102e" strokeWidth="6" fill="none" />
  </g>
);
/** 三日月（外側の円から、ずらした内側の円を引いた形）。open は開いている向き（1 = 右、-1 = 左） */
function crescent(cx: number, cy: number, r: number, fill: string, open = 1): ReactNode {
  const d = r * 0.28; // 内側の円のずれ
  const ri = r * 0.82;
  const x = (r * r - ri * ri + d * d) / (2 * d);
  const y = Math.sqrt(Math.max(0, r * r - x * x));
  const px = (cx + open * x).toFixed(2);
  return (
    <path
      d={`M${px},${(cy - y).toFixed(2)} A${r},${r} 0 1 ${open > 0 ? 0 : 1} ${px},${(cy + y).toFixed(2)} A${ri.toFixed(2)},${ri.toFixed(2)} 0 1 ${open > 0 ? 1 : 0} ${px},${(cy - y).toFixed(2)} Z`}
      fill={fill}
    />
  );
}

/** 双頭の鷲（アルバニア）。左半分を描いて、左右に写す */
export const EAGLE_HALF =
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
  SER: (
    <>
      {hbands('#c6363c', '#0c4076', '#ffffff')}
      <path d="M8.2,6.2 h4.6 v4.2 q0,2.4 -2.3,3.2 q-2.3,-0.8 -2.3,-3.2 z" fill="#c6363c" stroke="#edb92e" strokeWidth="0.6" />
      <path d="M10.5,7.4 v4.6 M9,9.2 h3" stroke="#ffffff" strokeWidth="0.8" />
    </>
  ),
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
  // ---------- 今の国境で分かれた国々（国旗はいまの国旗を簡単にしたもの） ----------
  CAN: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="7.5" height="20" fill="#d80621" />
      <rect x="22.5" width="7.5" height="20" fill="#d80621" />
      <polygon points="15,3.6 16.1,6 17.6,5.4 17.2,8.6 19,7.4 19.4,8.6 21.2,8.4 20.4,10.4 21.4,11 17.8,13.6 18.2,14.8 15.4,14.4 15.4,16.6 14.6,16.6 14.6,14.4 11.8,14.8 12.2,13.6 8.6,11 9.6,10.4 8.8,8.4 10.6,8.6 11,7.4 12.8,8.6 12.4,5.4 13.9,6" fill="#d80621" />
    </>
  ),
  AST: (
    <>
      <rect width="30" height="20" fill="#012169" />
      {unionJack}
      {star(7.5, 15, 2.6, '#ffffff', 'c', 7, 0.5)}
      {star(22.5, 16.4, 1.3, '#ffffff', 'a', 7, 0.5)}
      {star(19, 9.4, 1.3, '#ffffff', 'b', 7, 0.5)}
      {star(22.5, 3.8, 1.3, '#ffffff', 'd', 7, 0.5)}
      {star(26, 7.6, 1.3, '#ffffff', 'e', 7, 0.5)}
      {star(24.2, 11.2, 0.8, '#ffffff', 'f')}
    </>
  ),
  NZL: (
    <>
      <rect width="30" height="20" fill="#012169" />
      {unionJack}
      {[
        [22.5, 4.2],
        [19.6, 9],
        [25.6, 8.2],
        [22.5, 15.4],
      ].map(([x, y], i) => (
        <g key={i}>
          {star(x, y, 1.9, '#ffffff', 'w')}
          {star(x, y, 1.2, '#c8102e', 'r')}
        </g>
      ))}
    </>
  ),
  PNG: (
    <>
      <rect width="30" height="20" fill="#000000" />
      <polygon points="0,0 30,0 30,20" fill="#ce1126" />
      <path d="M17,5 q3,-2.4 6,-0.6 q-1.6,0.6 -2,2.2 q2,0.6 4,3 q-3,-0.8 -5.4,-0.2 q-1.6,-1.6 -2.6,-4.4 z" fill="#fcd116" />
      {star(7.5, 6.6, 1.3, '#ffffff', 'a')}
      {star(4.6, 11, 1.3, '#ffffff', 'b')}
      {star(10.4, 11, 1.3, '#ffffff', 'c')}
      {star(7.5, 16, 1.3, '#ffffff', 'd')}
      {star(9.2, 13.2, 0.7, '#ffffff', 'e')}
    </>
  ),
  IND: (
    <>
      {hbands('#ff9933', '#ffffff', '#138808')}
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" strokeWidth="0.6" />
      <path d="M15,7.4 v5.2 M12.4,10 h5.2 M13.2,8.2 l3.6,3.6 M16.8,8.2 l-3.6,3.6" stroke="#000080" strokeWidth="0.35" />
    </>
  ),
  PAK: (
    <>
      <rect width="30" height="20" fill="#01411c" />
      <rect width="7.5" height="20" fill="#ffffff" />
      {crescent(18.6, 10, 5, '#ffffff', 1)}
      {star(21.4, 7.6, 1.6, '#ffffff', undefined, 5, 0.4, -50)}
    </>
  ),
  BAN: (
    <>
      <rect width="30" height="20" fill="#006a4e" />
      <circle cx="13.5" cy="10" r="6" fill="#f42a41" />
    </>
  ),
  SRI: (
    <>
      <rect width="30" height="20" fill="#ffbe29" />
      <rect x="1.6" y="1.6" width="3.6" height="16.8" fill="#00534e" />
      <rect x="5.2" y="1.6" width="3.6" height="16.8" fill="#eb7400" />
      <rect x="10.4" y="1.6" width="18" height="16.8" fill="#8d153a" />
      <path d="M14,13.6 q0.4,-5.4 5.2,-6.2 q3,-0.2 4.4,2 l-1.6,0.6 q0.6,2.2 -0.8,3.8 h-1.6 l0.6,-2.4 q-2,0 -3.4,2.2 z M18,7 l-0.6,-2.6 l1.2,0 z" fill="#ffbe29" />
    </>
  ),
  BUR: (
    <>
      {hbands('#fecb00', '#34b233', '#ea2839')}
      {star(15, 10.4, 6, '#ffffff')}
    </>
  ),
  MAL: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      {[0, 2, 4, 6, 8, 10, 12].map((i) => (
        <rect key={i} y={(i * 20) / 14} width="30" height={20 / 14} fill="#cc0001" />
      ))}
      <rect width="15" height={(8 * 20) / 14} fill="#010066" />
      {crescent(6.4, 5.7, 3.8, '#ffcc00', 1)}
      {star(9.4, 5.7, 2.4, '#ffcc00', undefined, 14, 0.5)}
    </>
  ),
  SIN: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="10" fill="#ed2939" />
      {crescent(6, 5, 3.4, '#ffffff', 1)}
      {star(8.6, 2.8, 0.8, '#ffffff', 'a')}
      {star(6.8, 4.2, 0.8, '#ffffff', 'b')}
      {star(10.4, 4.2, 0.8, '#ffffff', 'c')}
      {star(7.5, 6.4, 0.8, '#ffffff', 'd')}
      {star(9.7, 6.4, 0.8, '#ffffff', 'e')}
    </>
  ),
  VIE: (
    <>
      <rect width="30" height="20" fill="#da251d" />
      {star(15, 10.4, 5.4, '#ffff00')}
    </>
  ),
  LAO: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect y="5" width="30" height="10" fill="#002868" />
      <circle cx="15" cy="10" r="4" fill="#ffffff" />
    </>
  ),
  CAB: (
    <>
      <rect width="30" height="20" fill="#032ea1" />
      <rect y="5" width="30" height="10" fill="#e00025" />
      <path d="M9.6,13.4 h10.8 v-1.6 h-1.2 v-2.2 l-1,-1.6 l-1,1.6 v1 h-0.8 v-2.4 l-1.4,-2.2 l-1.4,2.2 v2.4 h-0.8 v-1 l-1,-1.6 l-1,1.6 v2.2 h-1.2 z" fill="#ffffff" />
    </>
  ),
  INS: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="10" fill="#ce1126" />
    </>
  ),
  PHI: (
    <>
      <rect width="30" height="10" fill="#0038a8" />
      <rect y="10" width="30" height="10" fill="#ce1126" />
      <polygon points="0,0 17.3,10 0,20" fill="#ffffff" />
      {star(5.8, 10, 2.9, '#fcd116', 's', 8, 0.55)}
      <circle cx="5.8" cy="10" r="1.6" fill="#fcd116" />
      {star(1.7, 2.6, 0.9, '#fcd116', 'a')}
      {star(1.7, 17.4, 0.9, '#fcd116', 'b')}
      {star(14, 10, 0.9, '#fcd116', 'c')}
    </>
  ),
  PRK: (
    <>
      <rect width="30" height="20" fill="#024fa2" />
      <rect y="3.4" width="30" height="13.2" fill="#ffffff" />
      <rect y="4.2" width="30" height="11.6" fill="#ed1c27" />
      <circle cx="10" cy="10" r="4" fill="#ffffff" />
      {star(10, 10.2, 3.6, '#ed1c27')}
    </>
  ),
  KOR: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <circle cx="15" cy="10" r="4.6" fill="#cd2e3a" />
      <path d="M10.4,10 a4.6,4.6 0 0 0 9.2,0 a2.3,2.3 0 0 0 -4.6,0 a2.3,2.3 0 0 1 -4.6,0 z" fill="#0047a0" />
      <g stroke="#000000" strokeWidth="0.9">
        <path d="M5.4,5.8 l2.6,-3.4 M6.5,6.6 l2.6,-3.4 M7.6,7.4 l2.6,-3.4" />
        <path d="M20,3.2 l2.6,3.4 M21.1,2.4 l2.6,3.4 M22.2,1.6 l2.6,3.4" />
        <path d="M5.4,14.2 l2.6,3.4 M6.5,13.4 l2.6,3.4 M7.6,12.6 l2.6,3.4" />
        <path d="M20,16.8 l2.6,-3.4 M21.1,17.6 l2.6,-3.4 M22.2,18.4 l2.6,-3.4" />
      </g>
    </>
  ),
  // 青天白日満地紅旗（中華民国と同じ旗）
  TAW: (
    <>
      <rect width="30" height="20" fill="#fe0000" />
      <rect width="15" height="10" fill="#000095" />
      {star(7.5, 5, 3.6, '#ffffff', undefined, 12, 0.62)}
      <circle cx="7.5" cy="5" r="1.9" fill="#000095" />
      <circle cx="7.5" cy="5" r="1.6" fill="#ffffff" />
    </>
  ),
  MGL: (
    <>
      {vbands('#da2032', '#0066b3', '#da2032')}
      <g fill="#ffd900">
        <circle cx="5" cy="5.6" r="1.1" />
        <rect x="3.4" y="7.4" width="3.2" height="0.9" />
        <circle cx="5" cy="10.6" r="1.5" />
        <rect x="3.4" y="12.8" width="3.2" height="0.9" />
        <rect x="2.4" y="7.4" width="0.7" height="7.6" />
        <rect x="6.9" y="7.4" width="0.7" height="7.6" />
        <polygon points="3.4,14.4 6.6,14.4 5,16" />
      </g>
    </>
  ),
  ICE: nordic('#02529c', '#ffffff', '#dc1e35'),
  // 白と赤の横二色に、色を入れ替えた丸（いまのグリーンランドの旗を簡略に）
  GRL: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#d00c33" />
      <path d="M5,10 a6,6 0 0 1 12,0 z" fill="#d00c33" />
      <path d="M5,10 a6,6 0 0 0 12,0 z" fill="#ffffff" />
    </>
  ),
  ISR: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="2.4" width="30" height="2.6" fill="#0038b8" />
      <rect y="15" width="30" height="2.6" fill="#0038b8" />
      <polygon points="15,6.6 17.9,11.7 12.1,11.7" fill="none" stroke="#0038b8" strokeWidth="0.7" />
      <polygon points="15,13.4 17.9,8.3 12.1,8.3" fill="none" stroke="#0038b8" strokeWidth="0.7" />
    </>
  ),
  PAL: (
    <>
      {hbands('#000000', '#ffffff', '#009639')}
      <polygon points="0,0 10,10 0,20" fill="#ed2e38" />
    </>
  ),
  JOR: (
    <>
      {hbands('#000000', '#ffffff', '#007a3d')}
      <polygon points="0,0 15,10 0,20" fill="#ce1126" />
      {star(5, 10, 1.7, '#ffffff', undefined, 7, 0.45)}
    </>
  ),
  LEB: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="5" fill="#ed1c24" />
      <rect y="15" width="30" height="5" fill="#ed1c24" />
      <path d="M15,5.8 l4.2,7 h-3.4 v1.4 h-1.6 v-1.4 h-3.4 z" fill="#00a651" />
    </>
  ),
  // 緑・白・黒に3つの赤い星
  SYR: (
    <>
      {hbands('#007a3d', '#ffffff', '#000000')}
      {star(9, 10, 1.6, '#ce1126', 'a')}
      {star(15, 10, 1.6, '#ce1126', 'b')}
      {star(21, 10, 1.6, '#ce1126', 'c')}
    </>
  ),
  KUW: (
    <>
      {hbands('#007a3d', '#ffffff', '#ce1126')}
      <polygon points="0,0 7.5,6.67 7.5,13.33 0,20" fill="#000000" />
    </>
  ),
  UAE: (
    <>
      {hbands('#00732f', '#ffffff', '#000000')}
      <rect width="7.5" height="20" fill="#ff0000" />
    </>
  ),
  QAT: (
    <>
      <rect width="30" height="20" fill="#8a1538" />
      <polygon points="0,0 8,0 10.6,1.1 8,2.2 10.6,3.3 8,4.4 10.6,5.6 8,6.7 10.6,7.8 8,8.9 10.6,10 8,11.1 10.6,12.2 8,13.3 10.6,14.4 8,15.6 10.6,16.7 8,17.8 10.6,18.9 8,20 0,20" fill="#ffffff" />
    </>
  ),
  CYP: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <path d="M8.4,9.6 q2,-2.2 5.4,-2 l6.6,-2.4 l1.8,0.4 l-4.2,2.6 q1.2,1 0.8,2.2 q-2.4,1.6 -5.4,1.2 q-3.2,0 -5,-2 z" fill="#d57800" />
      <path d="M10.6,14 q4.4,3 8.8,0" stroke="#4e5b31" strokeWidth="0.9" fill="none" />
    </>
  ),
  AZE: (
    <>
      {hbands('#00b5e2', '#ef3340', '#509e2f')}
      {crescent(14, 10, 2.6, '#ffffff', 1)}
      {star(16.4, 10, 1.3, '#ffffff', undefined, 8, 0.5)}
    </>
  ),
  GEO: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect x="13" width="4" height="20" fill="#ff0000" />
      <rect y="8" width="30" height="4" fill="#ff0000" />
      {[
        [6.5, 4],
        [23.5, 4],
        [6.5, 16],
        [23.5, 16],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x - 1.6},${y} h3.2 M${x},${y - 1.6} v3.2`} stroke="#ff0000" strokeWidth="1" />
      ))}
    </>
  ),
  ARM: hbands('#d90012', '#0033a0', '#f2a800'),
  KAZ: (
    <>
      <rect width="30" height="20" fill="#00afca" />
      <rect x="2" width="1.4" height="20" fill="#fec50c" />
      {star(16, 8.6, 4.2, '#fec50c', undefined, 16, 0.6)}
      <circle cx="16" cy="8.6" r="2.4" fill="#fec50c" />
      <path d="M10.6,13.4 q5.4,3.4 10.8,0 q-5.4,1.2 -10.8,0 z" fill="#fec50c" />
    </>
  ),
  UZB: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect width="30" height="6.2" fill="#0099b5" />
      <rect y="6.8" width="30" height="6.4" fill="#ffffff" />
      <rect y="13.8" width="30" height="6.2" fill="#1eb53a" />
      {crescent(4.6, 3.1, 2, '#ffffff', 1)}
      {[0, 1, 2].flatMap((r) => [0, 1, 2].slice(0, r + 1).map((c) => star(11.6 - c * 1.8, 1.4 + r * 1.6, 0.6, '#ffffff', `${r}-${c}`)))}
    </>
  ),
  TKM: (
    <>
      <rect width="30" height="20" fill="#00843d" />
      <rect x="3.4" width="5" height="20" fill="#d22630" />
      {[3, 7, 11, 15].map((y) => (
        <rect key={y} x="4.6" y={y} width="2.6" height="2.2" fill="#ffc72c" transform={`rotate(45 5.9 ${y + 1.1})`} />
      ))}
      {crescent(13, 5, 2.6, '#ffffff', 1)}
      {star(15.6, 3.4, 0.7, '#ffffff', 'a')}
      {star(16.6, 5, 0.7, '#ffffff', 'b')}
      {star(15.6, 6.6, 0.7, '#ffffff', 'c')}
    </>
  ),
  KGZ: (
    <>
      <rect width="30" height="20" fill="#e8112d" />
      {star(15, 10, 5.4, '#ffef00', undefined, 20, 0.62)}
      <circle cx="15" cy="10" r="3" fill="#ffef00" />
      <circle cx="15" cy="10" r="2" fill="none" stroke="#e8112d" strokeWidth="0.4" />
    </>
  ),
  TJK: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="5.7" fill="#cc0000" />
      <rect y="14.3" width="30" height="5.7" fill="#006600" />
      <path d="M13.4,12.6 q0.2,-2 1.6,-2.8 q1.4,0.8 1.6,2.8 z" fill="#f8c300" />
      {[-2, -1, 0, 1, 2].map((i) => star(15 + i * 1.5, 8.6 - (2 - Math.abs(i)) * 0.5, 0.5, '#f8c300', i))}
    </>
  ),
  UKR: (
    <>
      <rect width="30" height="20" fill="#ffd700" />
      <rect width="30" height="10" fill="#0057b7" />
    </>
  ),
  BLR: (
    <>
      <rect width="30" height="20" fill="#007c30" />
      <rect width="30" height="13.3" fill="#ce1720" />
      <rect width="3.4" height="20" fill="#ffffff" />
      {[1.4, 4.7, 8, 11.3, 14.6, 17.9].map((y) => (
        <polygon key={y} points={`1.7,${y - 1.2} 2.9,${y} 1.7,${y + 1.2} 0.5,${y}`} fill="#ce1720" />
      ))}
    </>
  ),
  MOL: (
    <>
      {vbands('#0046ae', '#ffd200', '#cc092f')}
      <path d="M15,6.4 l2.6,2 l-1,4.6 h-3.2 l-1,-4.6 z" fill="#b07e5b" />
      <rect x="14" y="9.4" width="2" height="2.6" fill="#cc092f" />
    </>
  ),
  SVK: (
    <>
      {hbands('#ffffff', '#0b4ea2', '#ee1c25')}
      <path d="M6.6,5.4 h6 v5.4 q0,3 -3,4.2 q-3,-1.2 -3,-4.2 z" fill="#ee1c25" stroke="#ffffff" strokeWidth="0.6" />
      <path d="M9.6,6.6 v6 M8.2,8.2 h2.8 M7.8,10 h3.6" stroke="#ffffff" strokeWidth="0.8" />
    </>
  ),
  CRO: (
    <>
      {hbands('#ff0000', '#ffffff', '#171796')}
      <path d="M12.2,6 h5.6 v5 q0,2.6 -2.8,3.6 q-2.8,-1 -2.8,-3.6 z" fill="#ffffff" stroke="#ff0000" strokeWidth="0.5" />
      <path d="M12.2,6 h1.4 v1.6 h-1.4 z M15,6 h1.4 v1.6 h-1.4 z M13.6,7.6 h1.4 v1.6 h-1.4 z M16.4,7.6 h1.4 v1.6 h-1.4 z M12.2,9.2 h1.4 v1.6 h-1.4 z M15,9.2 h1.4 v1.6 h-1.4 z M13.6,10.8 h1.4 v1.6 h-1.4 z" fill="#ff0000" />
    </>
  ),
  SLO: (
    <>
      {hbands('#ffffff', '#0000ff', '#ff0000')}
      <path d="M5,3.6 h5 v4.6 q0,2.4 -2.5,3.2 q-2.5,-0.8 -2.5,-3.2 z" fill="#0000ff" stroke="#ff0000" strokeWidth="0.5" />
      <path d="M5.6,8.6 l1.2,-2 l0.7,1 l0.7,-1.6 l0.7,1.6 l0.7,-1 l0.8,2 z" fill="#ffffff" />
    </>
  ),
  BOS: (
    <>
      <rect width="30" height="20" fill="#002395" />
      <polygon points="8,0 23,0 23,20" fill="#fecb00" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => star(5.8 + i * 2.5, 1.2 + i * 3.33, 1, '#ffffff', i))}
    </>
  ),
  MNT: (
    <>
      <rect width="30" height="20" fill="#d4af3a" />
      <rect x="1.2" y="1.2" width="27.6" height="17.6" fill="#c40308" />
      <path d={EAGLE_HALF} fill="#d4af3a" transform="translate(4.5 3) scale(0.7)" />
      <path d={EAGLE_HALF} fill="#d4af3a" transform="translate(25.5 3) scale(-0.7 0.7)" />
    </>
  ),
  MKD: (
    <>
      <rect width="30" height="20" fill="#d20000" />
      <path d="M0,0 L4.5,0 L15,10 Z M12.6,0 L17.4,0 L15,10 Z M25.5,0 L30,0 L15,10 Z M30,8 L30,12 L15,10 Z M30,20 L25.5,20 L15,10 Z M17.4,20 L12.6,20 L15,10 Z M4.5,20 L0,20 L15,10 Z M0,12 L0,8 L15,10 Z" fill="#ffe600" />
      <circle cx="15" cy="10" r="3.3" fill="#d20000" />
      <circle cx="15" cy="10" r="2.6" fill="#ffe600" />
    </>
  ),
  KOS: (
    <>
      <rect width="30" height="20" fill="#244aa5" />
      <path d="M12.4,8.6 l2,-1.4 l2.8,0.6 l1.4,1.6 l-0.6,2.2 l-2,0.6 l-0.8,2.4 l-2,-1.4 l-0.2,-2 l-1.4,-1.4 z" fill="#d0a650" />
      {[0, 1, 2, 3, 4, 5].map((i) => star(10.5 + i * 1.8, 5.6 - Math.sin((i / 5) * Math.PI) * 1.2, 0.7, '#ffffff', i))}
    </>
  ),
  NAM: (
    <>
      <rect width="30" height="20" fill="#009a44" />
      <polygon points="0,0 30,0 0,20" fill="#001489" />
      <polygon points="0,20 0,14.6 22,0 30,0 30,5.4 8,20" fill="#ffffff" />
      <polygon points="0,20 0,16 24,0 30,0 30,4 6,20" fill="#c8102e" />
      {star(6, 5.6, 3, '#ffcd00', undefined, 12, 0.55)}
      <circle cx="6" cy="5.6" r="1.6" fill="#ffcd00" />
    </>
  ),
  BOT: (
    <>
      <rect width="30" height="20" fill="#6da9d2" />
      <rect y="7.4" width="30" height="5.2" fill="#ffffff" />
      <rect y="8.2" width="30" height="3.6" fill="#000000" />
    </>
  ),
  MLW: (
    <>
      {hbands('#000000', '#ce1126', '#339e35')}
      <path d="M11.4,6.4 a3.6,3.6 0 0 1 7.2,0 z" fill="#ce1126" />
      <path d="M15,1 v1.4 M11.4,2 l0.8,1.2 M18.6,2 l-0.8,1.2 M9.6,4.4 l1.2,0.7 M20.4,4.4 l-1.2,0.7" stroke="#ce1126" strokeWidth="0.6" />
    </>
  ),
  DJI: (
    <>
      <rect width="30" height="10" fill="#6ab2e7" />
      <rect y="10" width="30" height="10" fill="#12ad2b" />
      <polygon points="0,0 14,10 0,20" fill="#ffffff" />
      {star(4.6, 10, 2.2, '#d7141a')}
    </>
  ),
  SSD: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6" fill="#000000" />
      <rect y="7" width="30" height="6" fill="#da121a" />
      <rect y="14" width="30" height="6" fill="#078930" />
      <polygon points="0,0 12,10 0,20" fill="#0f47af" />
      {star(4.2, 10, 2.4, '#fcdd09', undefined, 5, 0.4, 0)}
    </>
  ),
  MRT: (
    <>
      <rect width="30" height="20" fill="#00a95c" />
      <rect width="30" height="3.6" fill="#d01c1f" />
      <rect y="16.4" width="30" height="3.6" fill="#d01c1f" />
      <path d="M9.6,8.4 a5.4,5.4 0 0 0 10.8,0 a6,4.4 0 0 1 -10.8,0 z" fill="#ffd700" />
      {star(15, 7.4, 1.7, '#ffd700')}
    </>
  ),
  BFA: (
    <>
      <rect width="30" height="10" fill="#ef2b2d" />
      <rect y="10" width="30" height="10" fill="#009e49" />
      {star(15, 10.2, 3, '#fcd116')}
    </>
  ),
  JAM: (
    <>
      <rect width="30" height="20" fill="#009b3a" />
      <polygon points="0,0 15,10 0,20" fill="#000000" />
      <polygon points="30,0 15,10 30,20" fill="#000000" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#fed100" strokeWidth="3" />
    </>
  ),  // ---------- 2026年12月に足した国（国旗はいまの国旗を簡単にしたもの） ----------
  BEN: (
    <>
      <rect width="30" height="20" fill="#fcd116" />
      <rect y="10" width="30" height="10" fill="#e8112d" />
      <rect width="12" height="20" fill="#008751" />
    </>
  ),
  TOG: (
    <>
      <rect width="30" height="20" fill="#006a4e" />
      <rect y="4" width="30" height="4" fill="#ffce00" />
      <rect y="12" width="30" height="4" fill="#ffce00" />
      <rect width="12" height="12" fill="#d21034" />
      {star(6, 6, 3.6, '#ffffff')}
    </>
  ),
  GAM: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect y="6.67" width="30" height="6.67" fill="#ffffff" />
      <rect y="7.67" width="30" height="4.67" fill="#0c1c8c" />
      <rect y="13.33" width="30" height="6.67" fill="#3a7728" />
    </>
  ),
  GNB: (
    <>
      <rect width="30" height="10" fill="#fcd116" />
      <rect y="10" width="30" height="10" fill="#009e49" />
      <rect width="10" height="20" fill="#ce1126" />
      {star(5, 10, 3, '#000000')}
    </>
  ),
  EQG: (
    <>
      {hbands('#3e9a00', '#ffffff', '#e32118')}
      <polygon points="0,0 7,10 0,20" fill="#0073ce" />
      <rect x="13.5" y="7.2" width="3" height="5.6" fill="#a7a7a7" />
    </>
  ),
  RWA: (
    <>
      <rect width="30" height="20" fill="#00a1de" />
      <rect y="10" width="30" height="5" fill="#fad201" />
      <rect y="15" width="30" height="5" fill="#20603d" />
      {star(24, 5, 3, '#e5be01', 1, 24, 0.62)}
      <circle cx="24" cy="5" r="1.45" fill="#00a1de" />
      <circle cx="24" cy="5" r="1.15" fill="#e5be01" />
    </>
  ),
  BDI: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <polygon points="0,0 15,10 0,20" fill="#1eb53a" />
      <polygon points="30,0 15,10 30,20" fill="#1eb53a" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#ffffff" strokeWidth="2.4" />
      <circle cx="15" cy="10" r="5" fill="#ffffff" />
      {star(15, 8.2, 1.3, '#ce1126', 1, 6)}
      {star(13.4, 11, 1.3, '#ce1126', 2, 6)}
      {star(16.6, 11, 1.3, '#ce1126', 3, 6)}
    </>
  ),
  LES: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect y="13.3" width="30" height="6.7" fill="#009543" />
      <rect width="30" height="5.5" fill="#00209f" />
      <path d="M11.6,12.6 Q15,11.4 18.4,12.6 Q17,11.6 16.2,9.8 L15.4,8.6 L15.6,7.6 L14.4,7.6 L14.6,8.6 L13.8,9.8 Q13,11.6 11.6,12.6 Z" fill="#000000" />
    </>
  ),
  SWZ: (
    <>
      <rect width="30" height="20" fill="#3e5eb9" />
      <rect y="4" width="30" height="12" fill="#ffd900" />
      <rect y="5" width="30" height="10" fill="#b10c0c" />
      <path d="M5,10 H25" stroke="#ffd900" strokeWidth="0.6" />
      <ellipse cx="15" cy="10" rx="6" ry="3.2" fill="#ffffff" stroke="#000000" strokeWidth="0.3" />
      <path d="M15,6.8 A6,3.2 0 0 1 15,13.2 Q17.4,10 15,6.8 Z" fill="#000000" />
      <circle cx="12" cy="9.2" r="0.45" fill="#000000" />
      <circle cx="13" cy="11" r="0.45" fill="#000000" />
      <circle cx="18.2" cy="9.4" r="0.45" fill="#ffffff" />
    </>
  ),
  COM: (
    <>
      <rect width="30" height="5" fill="#ffc61e" />
      <rect y="5" width="30" height="5" fill="#ffffff" />
      <rect y="10" width="30" height="5" fill="#ce1126" />
      <rect y="15" width="30" height="5" fill="#3a75c4" />
      <polygon points="0,0 13,10 0,20" fill="#3d8e33" />
      {crescent(4.6, 10, 3.2, '#ffffff', 1)}
      {[7.4, 9.1, 10.9, 12.6].map((y, i) => star(5.8, y, 0.75, '#ffffff', i))}
    </>
  ),
  CPV: (
    <>
      <rect width="30" height="20" fill="#003893" />
      <rect y="10" width="30" height="3.3" fill="#ffffff" />
      <rect y="11.1" width="30" height="1.1" fill="#cf2027" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => star(11 + 4.2 * Math.cos((i / 10) * Math.PI * 2), 11.6 + 4.2 * Math.sin((i / 10) * Math.PI * 2), 0.9, '#f7d116', i))}
    </>
  ),
  STP: (
    <>
      <rect width="30" height="20" fill="#12ad2b" />
      <rect y="6" width="30" height="8" fill="#ffce00" />
      <polygon points="0,0 9,10 0,20" fill="#d21034" />
      {star(14, 10, 2.4, '#000000', 1)}
      {star(21, 10, 2.4, '#000000', 2)}
    </>
  ),
  MUS: (
    <>
      <rect width="30" height="5" fill="#ea2839" />
      <rect y="5" width="30" height="5" fill="#1a206d" />
      <rect y="10" width="30" height="5" fill="#ffd500" />
      <rect y="15" width="30" height="5" fill="#00a551" />
    </>
  ),
  SEY: (
    <>
      <rect width="30" height="20" fill="#007a3d" />
      <polygon points="0,20 0,0 10,0" fill="#003f87" />
      <polygon points="0,20 10,0 20,0" fill="#fcd856" />
      <polygon points="0,20 20,0 30,0 30,6.7" fill="#d62828" />
      <polygon points="0,20 30,6.7 30,13.3" fill="#ffffff" />
    </>
  ),
  SUR: (
    <>
      <rect width="30" height="20" fill="#377e3f" />
      <rect y="4" width="30" height="12" fill="#ffffff" />
      <rect y="5" width="30" height="10" fill="#b40a2d" />
      {star(15, 10.3, 3.6, '#ecc81d')}
    </>
  ),
  BLZ: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect y="1.6" width="30" height="16.8" fill="#003f87" />
      <circle cx="15" cy="10" r="5.2" fill="#ffffff" />
      <circle cx="15" cy="10" r="4.6" fill="none" stroke="#3a7728" strokeWidth="0.8" />
      <rect x="13.3" y="8.3" width="3.4" height="3.4" fill="#6b8ab8" />
    </>
  ),
  BAH: (
    <>
      <rect width="30" height="20" fill="#00778b" />
      <rect y="6.67" width="30" height="6.67" fill="#ffc72c" />
      <polygon points="0,0 12,10 0,20" fill="#000000" />
    </>
  ),
  TRI: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <path d="M2,0 L28,20" stroke="#ffffff" strokeWidth="7" />
      <path d="M2,0 L28,20" stroke="#000000" strokeWidth="5" />
    </>
  ),
  BRB: (
    <>
      {vbands('#00267f', '#ffc726', '#00267f')}
      <path d="M15,5 L15,15 M12.2,7.2 Q12.4,10 15,10.4 Q17.6,10 17.8,7.2" stroke="#000000" strokeWidth="1" fill="none" />
    </>
  ),
  GRN: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect x="2.5" y="2.5" width="25" height="15" fill="#007a5e" />
      <polygon points="2.5,2.5 27.5,2.5 15,10" fill="#fcd116" />
      <polygon points="2.5,17.5 27.5,17.5 15,10" fill="#fcd116" />
      <circle cx="15" cy="10" r="2.6" fill="#ce1126" />
      {star(15, 10, 1.6, '#fcd116')}
      {[7.5, 15, 22.5].flatMap((x) => [star(x, 1.25, 0.95, '#fcd116', `t${x}`), star(x, 18.75, 0.95, '#fcd116', `b${x}`)])}
      <ellipse cx="6.2" cy="10" rx="1" ry="1.4" fill="#ce1126" />
    </>
  ),
  VCT: (
    <>
      {vbands('#002674', '#fcd022', '#009e60')}
      <rect x="7.5" width="15" height="20" fill="#fcd022" />
      <polygon points="12,7 14,10 12,13 10,10" fill="#009e60" />
      <polygon points="18,7 20,10 18,13 16,10" fill="#009e60" />
      <polygon points="15,11 17,14 15,17 13,14" fill="#009e60" />
    </>
  ),
  LCA: (
    <>
      <rect width="30" height="20" fill="#65cfff" />
      <polygon points="15,3 21,17 9,17" fill="#ffffff" />
      <polygon points="15,4.5 20,17 10,17" fill="#000000" />
      <polygon points="15,10 20,17 10,17" fill="#fcd116" />
    </>
  ),
  KNA: (
    <>
      <rect width="30" height="20" fill="#009e49" />
      <polygon points="30,0 30,20 0,20" fill="#ce1126" />
      <path d="M0,20 L30,0" stroke="#fcd116" strokeWidth="8" />
      <path d="M0,20 L30,0" stroke="#000000" strokeWidth="5" />
      {star(10.5, 13, 1.8, '#ffffff', 1, 5, 0.4, -56)}
      {star(19.5, 7, 1.8, '#ffffff', 2, 5, 0.4, -56)}
    </>
  ),
  ATG: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <polygon points="0,0 15,20 30,0" fill="#000000" />
      <polygon points="5.2,7 15,20 24.8,7" fill="#0072c6" />
      <polygon points="9,12 15,20 21,12" fill="#ffffff" />
      {star(15, 6.4, 3.6, '#fcd116', 1, 8, 0.5)}
    </>
  ),
  DMA: (
    <>
      <rect width="30" height="20" fill="#006b3f" />
      <rect x="12.3" width="5.4" height="20" fill="#fcd116" />
      <rect y="7.3" width="30" height="5.4" fill="#fcd116" />
      <rect x="13.2" width="1.8" height="20" fill="#000000" />
      <rect x="15" width="1.8" height="20" fill="#ffffff" />
      <rect y="8.2" width="30" height="1.8" fill="#000000" />
      <rect y="10" width="30" height="1.8" fill="#ffffff" />
      <circle cx="15" cy="10" r="4" fill="#d41c30" />
      <circle cx="15" cy="10" r="1.6" fill="#006b3f" />
    </>
  ),
  BRU: (
    <>
      <rect width="30" height="20" fill="#f7e017" />
      <polygon points="0,4 30,10.5 30,15.5 0,9" fill="#ffffff" />
      <polygon points="0,9 30,15.5 30,20.5 0,14" fill="#000000" />
      <circle cx="15" cy="10.5" r="3.4" fill="#cf1126" />
      {crescent(15, 11, 2.3, '#f7e017', -1)}
    </>
  ),
  TLS: (
    <>
      <rect width="30" height="20" fill="#dc241f" />
      <polygon points="0,0 15,10 0,20" fill="#ffc726" />
      <polygon points="0,0 10,10 0,20" fill="#000000" />
      {star(3.6, 10, 2.4, '#ffffff', 1, 5, 0.4, -110)}
    </>
  ),
  FIJ: (
    <>
      <rect width="30" height="20" fill="#68bfe5" />
      {unionJack}
      <rect x="18.5" y="6" width="7" height="8" rx="1" fill="#ffffff" />
      <rect x="18.5" y="6" width="7" height="2.2" fill="#ce1126" />
      <path d="M22,8.2 V14 M18.5,11 H25.5" stroke="#ce1126" strokeWidth="0.8" />
    </>
  ),
  SOL: (
    <>
      <rect width="30" height="20" fill="#0051ba" />
      <polygon points="0,20 30,0 30,20" fill="#215b33" />
      <path d="M0,20 L30,0" stroke="#fcd116" strokeWidth="1.8" />
      {star(3.5, 3, 1.3, '#ffffff', 1)}
      {star(8.5, 3, 1.3, '#ffffff', 2)}
      {star(6, 5.5, 1.3, '#ffffff', 3)}
      {star(3.5, 8, 1.3, '#ffffff', 4)}
      {star(8.5, 8, 1.3, '#ffffff', 5)}
    </>
  ),
  VAN: (
    <>
      <rect width="30" height="10" fill="#d21034" />
      <rect y="10" width="30" height="10" fill="#009543" />
      <path d="M0,0 L14,10 L0,20 M14,10 H30" stroke="#fdce12" strokeWidth="3.6" fill="none" />
      <path d="M0,0 L14,10 L0,20 M14,10 H30" stroke="#000000" strokeWidth="2.2" fill="none" />
      <polygon points="0,1.6 11.8,10 0,18.4" fill="#000000" />
      <circle cx="4.5" cy="10" r="2.4" fill="none" stroke="#fdce12" strokeWidth="0.9" />
    </>
  ),
  SAM: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect width="15" height="10" fill="#002b7f" />
      {star(7.5, 2.6, 1.3, '#ffffff', 1)}
      {star(4.6, 5.2, 1.3, '#ffffff', 2)}
      {star(10.4, 4.6, 1.2, '#ffffff', 3)}
      {star(7.5, 8.2, 1.4, '#ffffff', 4)}
      {star(9.3, 6.3, 0.8, '#ffffff', 5)}
    </>
  ),
  TON: (
    <>
      <rect width="30" height="20" fill="#c10000" />
      <rect width="12" height="10" fill="#ffffff" />
      <rect x="5" y="2" width="2" height="6" fill="#c10000" />
      <rect x="3" y="4" width="6" height="2" fill="#c10000" />
    </>
  ),
  KIR: (
    <>
      <rect width="30" height="10" fill="#ce1126" />
      <rect y="10" width="30" height="10" fill="#003f87" />
      <path d="M0,12 Q3.75,10.8 7.5,12 T15,12 T22.5,12 T30,12 M0,15 Q3.75,13.8 7.5,15 T15,15 T22.5,15 T30,15 M0,18 Q3.75,16.8 7.5,18 T15,18 T22.5,18 T30,18" stroke="#ffffff" strokeWidth="1.2" fill="none" />
      <path d="M9.6,10 A5.4,5.4 0 0 1 20.4,10 Z" fill="#fcd116" />
      <path d="M9,2.6 Q12.2,0.6 15,2.2 Q17.8,0.4 21.4,1.8 L18.4,2.4 Q16.6,3 15.2,3.8 Q13.6,2.8 9,2.6 Z" fill="#fcd116" />
    </>
  ),
  PLW: (
    <>
      <rect width="30" height="20" fill="#4aadd6" />
      <circle cx="13" cy="10" r="5.6" fill="#ffde00" />
    </>
  ),
  FSM: (
    <>
      <rect width="30" height="20" fill="#75b2dd" />
      {star(15, 4.5, 1.7, '#ffffff', 1)}
      {star(9.5, 10, 1.7, '#ffffff', 2)}
      {star(20.5, 10, 1.7, '#ffffff', 3)}
      {star(15, 15.5, 1.7, '#ffffff', 4)}
    </>
  ),
  MHL: (
    <>
      <rect width="30" height="20" fill="#003893" />
      <polygon points="0,20 30,3 30,7.5" fill="#dd7500" />
      <polygon points="0,20 30,7.5 30,12" fill="#ffffff" />
      {star(6.5, 6, 3.6, '#ffffff', 1, 12, 0.45)}
    </>
  ),
  NRU: (
    <>
      <rect width="30" height="20" fill="#002b7f" />
      <rect y="9.2" width="30" height="1.6" fill="#ffc61e" />
      {star(8, 14.8, 2.6, '#ffffff', 1, 12, 0.5)}
    </>
  ),
  TUV: (
    <>
      <rect width="30" height="20" fill="#5b97b1" />
      {unionJack}
      {star(18, 14, 1.1, '#ffd100', 1)}
      {star(21, 11, 1.1, '#ffd100', 2)}
      {star(24, 15, 1.1, '#ffd100', 3)}
      {star(26.5, 8, 1.1, '#ffd100', 4)}
      {star(22.5, 4.5, 1.1, '#ffd100', 5)}
      {star(27, 12.5, 1.1, '#ffd100', 6)}
    </>
  ),
  MDV: (
    <>
      <rect width="30" height="20" fill="#d21034" />
      <rect x="5" y="4.5" width="20" height="11" fill="#007e3a" />
      {crescent(15.5, 10, 3.4, '#ffffff', 1)}
    </>
  ),
  BHR: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <polygon points="0,0 9,0 12,2 9,4 12,6 9,8 12,10 9,12 12,14 9,16 12,18 9,20 0,20" fill="#ffffff" />
    </>
  ),
  MLT: (
    <>
      <rect width="30" height="20" fill="#cf142b" />
      <rect width="15" height="20" fill="#ffffff" />
      <rect x="2.4" y="3" width="4" height="1.4" fill="#a7a7a7" />
      <rect x="3.7" y="1.7" width="1.4" height="4" fill="#a7a7a7" />
    </>
  ),
  MCO: (
    <>
      <rect width="30" height="10" fill="#ce1126" />
      <rect y="10" width="30" height="10" fill="#ffffff" />
    </>
  ),
  SMR: (
    <>
      <rect width="30" height="10" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#5eb6e4" />
      <path d="M12.5,12 V8.5 L13.4,7.6 L14.3,8.5 V12 M15.6,12 V8 L16.5,7 L17.4,8 V12" fill="#f1bf31" />
    </>
  ),
  VAT: (
    <>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="15" height="20" fill="#ffe000" />
      <path d="M20,13 L24,7 M24,13 L20,7" stroke="#b8a35a" strokeWidth="1.2" />
      <path d="M20.4,6 L23.6,6 L22,3.4 Z" fill="#b8a35a" />
    </>
  ),
  LIE: (
    <>
      <rect width="30" height="10" fill="#002b7f" />
      <rect y="10" width="30" height="10" fill="#ce1126" />
      <path d="M5,6.5 L5,4.2 L6.5,5.2 L8,3.2 L9.5,5.2 L11,4.2 L11,6.5 Z" fill="#ffd83d" />
    </>
  ),
  AND: (
    <>
      {vbands('#10069f', '#fedd00', '#d50032')}
      <path d="M13,7 H17 V11 Q15,13.2 13,11 Z" fill="#c7b37f" stroke="#7a5c1e" strokeWidth="0.4" />
    </>
  ),
};
