// 小国ごとの操作画面の見た目。地域ごとの型（欧州・中東・アジア太平洋・アフリカ・南北アメリカ）に、
// その国の国旗の色を流し込んで、国ごとに違う画面にする。形や模様は nations.css の .nat-r-XX にまとめている
import { useId, type CSSProperties } from 'react';
import type { CountryId } from '../../../../shared/types';
import { MINOR_FLAGS } from '../flagsMinor';

type Region = 'eu' | 'me' | 'as' | 'af' | 'am';

/** 地域・日本語名・英語名・国旗の色（面積の大きい順）。国旗の色は flagsMinor の絵から数えたもの */
const MINORS: Record<string, [Region, string, string, string[]]> = {
  POL: ['eu', 'ポーランド', "POLAND", ['#ffffff', '#dc143c']],
  CZE: ['eu', 'チェコ', "CZECHOSLOVAKIA", ['#d7141a', '#ffffff', '#11457e']],
  AUS: ['eu', 'オーストリア', "AUSTRIA", ['#ed2939', '#ffffff']],
  HUN: ['eu', 'ハンガリー', "HUNGARY", ['#ce2939', '#ffffff', '#477050']],
  ROM: ['eu', 'ルーマニア', "ROMANIA", ['#002b7f', '#fcd116', '#ce1126']],
  BUL: ['eu', 'ブルガリア', "BULGARIA", ['#ffffff', '#00966e', '#d62612']],
  GRE: ['eu', 'ギリシャ', "GREECE", ['#0d5eaf', '#ffffff']],
  ALB: ['eu', 'アルバニア', "ALBANIA", ['#e41e20', '#111111']],
  TUR: ['me', 'トルコ', "TURKEY", ['#e30a17', '#ffffff']],
  LIT: ['eu', 'リトアニア', "LITHUANIA", ['#fdb913', '#006a44', '#c1272d']],
  LAT: ['eu', 'ラトビア', "LATVIA", ['#9e3039', '#ffffff']],
  EST: ['eu', 'エストニア', "ESTONIA", ['#0072ce', '#000000', '#ffffff']],
  FIN: ['eu', 'フィンランド', "FINLAND", ['#ffffff', '#003580']],
  SWE: ['eu', 'スウェーデン', "SWEDEN", ['#006aa7', '#fecc00']],
  NOR: ['eu', 'ノルウェー', "NORWAY", ['#ba0c2f', '#00205b', '#ffffff']],
  DEN: ['eu', 'デンマーク', "DENMARK", ['#c8102e', '#ffffff']],
  HOL: ['eu', 'オランダ', "NETHERLANDS", ['#ae1c28', '#ffffff', '#21468b']],
  BEL: ['eu', 'ベルギー', "BELGIUM", ['#000000', '#fdda24', '#ef3340']],
  LUX: ['eu', 'ルクセンブルク', "LUXEMBOURG", ['#ed2939', '#ffffff', '#00a1de']],
  SWI: ['eu', 'スイス', "SWITZERLAND", ['#da291c', '#ffffff']],
  SPR: ['eu', 'スペイン', "SPAIN", ['#c60b1e', '#ffc400', '#630b57']],
  POR: ['eu', 'ポルトガル', "PORTUGAL", ['#ff0000', '#006600', '#ffcc00']],
  IRE: ['eu', 'アイルランド', "IRELAND", ['#169b62', '#ffffff', '#ff883e']],
  EGY: ['af', 'エジプト', "EGYPT", ['#0a7c3e', '#ffffff']],
  IRQ: ['me', 'イラク', "IRAQ", ['#007a3d', '#000000', '#ffffff', '#ce1126']],
  PER: ['me', 'イラン', "IRAN", ['#239f40', '#da0000', '#ffffff', '#c98a12']],
  SAU: ['me', 'サウジアラビア', "SAUDI ARABIA", ['#006c35', '#ffffff']],
  YEM: ['me', 'イエメン', "YEMEN", ['#ce1126', '#ffffff']],
  OMA: ['me', 'オマーン', "OMAN", ['#db161b']],
  AFG: ['me', 'アフガニスタン', "AFGHANISTAN", ['#000000', '#007a36', '#d32011', '#ffffff']],
  ETH: ['af', 'エチオピア', "ETHIOPIA", ['#078930', '#fcdd09', '#da121a']],
  LIB: ['af', 'リベリア', "LIBERIA", ['#bf0a30', '#ffffff', '#002868', '#edbbc6']],
  SIA: ['as', 'タイ', "SIAM", ['#a51931', '#2d2a4a', '#ffffff', '#e4bac1']],
  NEP: ['as', 'ネパール', "NEPAL", ['#ffffff', '#dc143c', '#003893']],
  BHU: ['as', 'ブータン', "BHUTAN", ['#ffd520', '#ff4e12', '#ffffff']],
  MEX: ['am', 'メキシコ', "MEXICO", ['#006847', '#ce1126', '#ffffff', '#8b5a2b']],
  GUA: ['am', 'グアテマラ', "GUATEMALA", ['#4997d0', '#ffffff', '#4c9a2a']],
  HON: ['am', 'ホンジュラス', "HONDURAS", ['#0d3b99', '#ffffff']],
  ELS: ['am', 'エルサルバドル', "EL SALVADOR", ['#0f47af', '#ffffff', '#2e8b3a']],
  NIC: ['am', 'ニカラグア', "NICARAGUA", ['#0067c6', '#ffffff']],
  COS: ['am', 'コスタリカ', "COSTA RICA", ['#002b7f', '#ce1126', '#ffffff']],
  PAN: ['am', 'パナマ', "PANAMA", ['#ffffff', '#d21034', '#005293']],
  CUB: ['am', 'キューバ', "CUBA", ['#002a8f', '#ffffff', '#cf142b']],
  HAI: ['am', 'ハイチ', "HAITI", ['#00209f', '#d21034', '#ffffff']],
  DOM: ['am', 'ドミニカ共和国', "DOMINICAN REPUBLIC", ['#002d62', '#ce1126', '#ffffff']],
  COL: ['am', 'コロンビア', "COLOMBIA", ['#fcd116', '#003893', '#ce1126']],
  VEN: ['am', 'ベネズエラ', "VENEZUELA", ['#ffcc00', '#cf142b', '#00247d']],
  ECU: ['am', 'エクアドル', "ECUADOR", ['#ffdd00', '#ed1c24', '#034ea2', '#7fc7e8']],
  PRU: ['am', 'ペルー', "PERU", ['#d91023', '#ffffff']],
  BOL: ['am', 'ボリビア', "BOLIVIA", ['#d52b1e', '#f9e300', '#007934']],
  PAR: ['am', 'パラグアイ', "PARAGUAY", ['#d52b1e', '#0038a8', '#ffffff']],
  BRA: ['am', 'ブラジル', "BRAZIL", ['#009b3a', '#fedf00', '#002776']],
  URU: ['am', 'ウルグアイ', "URUGUAY", ['#ffffff', '#0038a8', '#fcd116', '#aabce2']],
  ARG: ['am', 'アルゼンチン', "ARGENTINA", ['#74acdf', '#ffffff', '#f6b40e']],
  CHL: ['am', 'チリ', "CHILE", ['#d52b1e', '#ffffff', '#0039a6']],
  SAF: ['af', '南アフリカ', "SOUTH AFRICA", ['#001489', '#e03c31', '#ffffff', '#007749']],
  ZIM: ['af', 'ジンバブエ', "ZIMBABWE", ['#319208', '#ffd200', '#de2010', '#ffffff']],
  ZAM: ['af', 'ザンビア', "ZAMBIA", ['#198a00', '#ef7d00', '#de2010', '#000000']],
  TAN: ['af', 'タンザニア', "TANZANIA", ['#1eb53a', '#000000', '#fcd116']],
  KEN: ['af', 'ケニア', "KENYA", ['#000000', '#bb0000', '#006600', '#ffffff']],
  UGA: ['af', 'ウガンダ', "UGANDA", ['#fcdc04', '#d90000', '#000000', '#ffffff']],
  SUD: ['af', 'スーダン', "SUDAN", ['#000000', '#d21034', '#ffffff', '#007229']],
  SOM: ['af', 'ソマリア', "SOMALIA", ['#4189dd', '#ffffff']],
  ERI: ['af', 'エリトリア', "ERITREA", ['#ea0437', '#4189dd', '#12ad2b', '#ffc726']],
  NIG: ['af', 'ナイジェリア', "NIGERIA", ['#008751', '#ffffff']],
  GHA: ['af', 'ガーナ', "GHANA", ['#ce1126', '#006b3f', '#fcd116', '#000000']],
  SIE: ['af', 'シエラレオネ', "SIERRA LEONE", ['#1eb53a', '#ffffff', '#0072c6']],
  MOR: ['af', 'モロッコ', "MOROCCO", ['#c1272d', '#006233']],
  ALG: ['af', 'アルジェリア', "ALGERIA", ['#ffffff', '#006233', '#d21034']],
  TUN: ['af', 'チュニジア', "TUNISIA", ['#e70013', '#ffffff']],
  LBY: ['af', 'リビア', "LIBYA", ['#000000', '#e70013', '#239e46', '#ffffff']],
  SEN: ['af', 'セネガル', "SENEGAL", ['#00853f', '#e31b23', '#fdef42']],
  MLI: ['af', 'マリ', "MALI", ['#14b53a', '#fcd116', '#ce1126']],
  GUI: ['af', 'ギニア', "GUINEA", ['#ce1126', '#fcd116', '#009460']],
  IVO: ['af', 'コートジボワール', "CÔTE D'IVOIRE", ['#f77f00', '#ffffff', '#009e60']],
  NGR: ['af', 'ニジェール', "NIGER", ['#e05206', '#0db02b', '#ffffff']],
  CHA: ['af', 'チャド', "CHAD", ['#002664', '#fecb00', '#c60c30']],
  CAM: ['af', 'カメルーン', "CAMEROON", ['#fcd116', '#007a5e', '#ce1126']],
  CAF: ['af', '中央アフリカ', "CENTRAL AFRICA", ['#ffce00', '#ffffff', '#289728', '#003082']],
  GAB: ['af', 'ガボン', "GABON", ['#009e60', '#fcd116', '#3a75c4']],
  CGO: ['af', '中部コンゴ', "MIDDLE CONGO", ['#dc241f', '#fbde4a', '#009543']],
  MAD: ['af', 'マダガスカル', "MADAGASCAR", ['#ffffff', '#fc3d32', '#007e3a']],
  CON: ['af', 'コンゴ', "CONGO", ['#007fff', '#ce1021', '#f7d618']],
  ANG: ['af', 'アンゴラ', "ANGOLA", ['#cc092f', '#000000', '#ffcb00']],
  MOZ: ['af', 'モザンビーク', "MOZAMBIQUE", ['#ffd100', '#009a44', '#000000', '#d21034']],
  GYN: ['am', 'ギアナ', "GUIANA", ['#009e49', '#ce1126', '#fcd116', '#ffffff']],
  CAN: ['am', 'カナダ', "CANADA", ['#d80621', '#ffffff']],
  AST: ['as', 'オーストラリア', "AUSTRALIA", ['#012169', '#ffffff', '#c8102e']],
  NZL: ['as', 'ニュージーランド', "NEW ZEALAND", ['#012169', '#c8102e', '#ffffff']],
  PNG: ['as', 'パプアニューギニア', "PAPUA NEW GUINEA", ['#000000', '#ce1126', '#fcd116']],
  IND: ['as', 'インド', "INDIA", ['#ff9933', '#138808', '#ffffff', '#000080']],
  PAK: ['as', 'パキスタン', "PAKISTAN", ['#01411c', '#ffffff']],
  BAN: ['as', 'バングラデシュ', "BANGLADESH", ['#006a4e', '#f42a41']],
  SRI: ['as', 'スリランカ', "SRI LANKA", ['#8d153a', '#ffbe29', '#00534e', '#eb7400']],
  BUR: ['as', 'ミャンマー', "MYANMAR", ['#fecb00', '#ea2839', '#34b233', '#ffffff']],
  MAL: ['as', 'マレーシア', "MALAYSIA", ['#cc0001', '#ffffff', '#010066', '#ffcc00']],
  SIN: ['as', 'シンガポール', "SINGAPORE", ['#ffffff', '#ed2939']],
  VIE: ['as', 'ベトナム', "VIETNAM", ['#da251d', '#ffff00']],
  LAO: ['as', 'ラオス', "LAOS", ['#ce1126', '#002868', '#ffffff']],
  CAB: ['as', 'カンボジア', "CAMBODIA", ['#032ea1', '#e00025', '#ffffff']],
  INS: ['as', 'インドネシア', "INDONESIA", ['#ce1126', '#ffffff']],
  PHI: ['as', 'フィリピン', "PHILIPPINES", ['#ce1126', '#0038a8', '#ffffff', '#fcd116']],
  PRK: ['as', '北朝鮮', "NORTH KOREA", ['#ed1c27', '#024fa2', '#ffffff']],
  KOR: ['as', '韓国', "KOREA", ['#ffffff', '#000000', '#cd2e3a', '#0047a0']],
  TAW: ['as', '台湾', "TAIWAN", ['#fe0000', '#000095', '#ffffff']],
  MGL: ['as', 'モンゴル', "MONGOLIA", ['#da2032', '#0066b3', '#ffd900']],
  ICE: ['eu', 'アイスランド', "ICELAND", ['#02529c', '#dc1e35', '#ffffff']],
  GRL: ['eu', 'グリーンランド', "GREENLAND", ['#d00c33', '#ffffff']],
  ISR: ['me', 'イスラエル', "ISRAEL", ['#ffffff', '#0038b8']],
  PAL: ['me', 'パレスチナ', "PALESTINE", ['#009639', '#000000', '#ffffff', '#ed2e38']],
  JOR: ['me', 'ヨルダン', "JORDAN", ['#007a3d', '#000000', '#ce1126', '#ffffff']],
  LEB: ['me', 'レバノン', "LEBANON", ['#ed1c24', '#ffffff', '#00a651']],
  SYR: ['me', 'シリア', "SYRIA", ['#007a3d', '#000000', '#ffffff']],
  KUW: ['me', 'クウェート', "KUWAIT", ['#ce1126', '#007a3d', '#ffffff', '#000000']],
  UAE: ['me', 'アラブ首長国連邦', "UNITED ARAB EMIRATES", ['#00732f', '#ffffff', '#000000', '#ff0000']],
  QAT: ['me', 'カタール', "QATAR", ['#8a1538', '#ffffff']],
  CYP: ['me', 'キプロス', "CYPRUS", ['#ffffff', '#d57800']],
  AZE: ['me', 'アゼルバイジャン', "AZERBAIJAN", ['#00b5e2', '#509e2f', '#ef3340', '#ffffff']],
  GEO: ['me', 'ジョージア', "GEORGIA", ['#ffffff', '#ff0000']],
  ARM: ['me', 'アルメニア', "ARMENIA", ['#d90012', '#0033a0', '#f2a800']],
  KAZ: ['me', 'カザフスタン', "KAZAKHSTAN", ['#00afca', '#fec50c']],
  UZB: ['me', 'ウズベキスタン', "UZBEKISTAN", ['#ffffff', '#1eb53a', '#0099b5', '#ce1126']],
  TKM: ['me', 'トルクメニスタン', "TURKMENISTAN", ['#00843d', '#d22630', '#ffc72c']],
  KGZ: ['me', 'キルギス', "KYRGYZSTAN", ['#e8112d', '#ffef00']],
  TJK: ['me', 'タジキスタン', "TAJIKISTAN", ['#ffffff', '#006600', '#cc0000']],
  UKR: ['eu', 'ウクライナ', "UKRAINE", ['#0057b7', '#ffd700']],
  BLR: ['eu', 'ベラルーシ', "BELARUS", ['#ce1720', '#007c30', '#ffffff']],
  MOL: ['eu', 'モルドバ', "MOLDOVA", ['#cc092f', '#0046ae', '#ffd200', '#b07e5b']],
  SVK: ['eu', 'スロバキア', "SLOVAKIA", ['#ee1c25', '#ffffff', '#0b4ea2']],
  SER: ['eu', 'セルビア', "SERBIA", ['#c6363c', '#ffffff', '#0c4076', '#edb92e']],
  CRO: ['eu', 'クロアチア', "CROATIA", ['#ff0000', '#171796', '#ffffff']],
  SLO: ['eu', 'スロベニア', "SLOVENIA", ['#ff0000', '#0000ff', '#ffffff']],
  BOS: ['eu', 'ボスニア', "BOSNIA", ['#002395', '#fecb00']],
  MNT: ['eu', 'モンテネグロ', "MONTENEGRO", ['#c40308', '#d4af3a']],
  MKD: ['eu', '北マケドニア', "NORTH MACEDONIA", ['#d20000', '#ffe600']],
  KOS: ['eu', 'コソボ', "KOSOVO", ['#244aa5', '#d0a650']],
  NAM: ['af', 'ナミビア', "NAMIBIA", ['#c8102e', '#009a44', '#001489', '#ffffff']],
  BOT: ['af', 'ボツワナ', "BOTSWANA", ['#6da9d2', '#000000', '#ffffff']],
  MLW: ['af', 'マラウイ', "MALAWI", ['#ce1126', '#339e35', '#000000']],
  DJI: ['af', 'ジブチ', "DJIBOUTI", ['#12ad2b', '#6ab2e7', '#ffffff']],
  SSD: ['af', '南スーダン', "SOUTH SUDAN", ['#078930', '#000000', '#da121a', '#0f47af']],
  MRT: ['af', 'モーリタニア', "MAURITANIA", ['#00a95c', '#d01c1f', '#ffd700']],
  BFA: ['af', 'ブルキナファソ', "BURKINA FASO", ['#ef2b2d', '#009e49', '#fcd116']],
  JAM: ['am', 'ジャマイカ', "JAMAICA", ['#009b3a', '#000000', '#fed100']],
};

// ---------- 色の計算 ----------
type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** a を t の割合で b に混ぜる */
const mix = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return hex([0, 1, 2].map((i) => x[i] * t + y[i] * (1 - t)) as RGB);
};
const rgba = (a: string, al: number) => `rgba(${rgb(a).join(', ')}, ${al})`;
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const sat = (h: string) => {
  const c = rgb(h).map((v) => v / 255);
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  return mx === 0 ? 0 : (mx - mn) / mx;
};
const dist = (a: string, b: string) => {
  const x = rgb(a);
  const y = rgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/** 暗い地の上で読める明るさまで白を混ぜる */
const lift = (h: string, target = 0.42) => {
  let t = 1;
  let c = h;
  while (lum(c) < target && t > 0.2) {
    t -= 0.05;
    c = mix(h, '#ffffff', t);
  }
  return c;
};
/** 明るい地の上で読める暗さまで黒を混ぜる */
const sink = (h: string, target = 0.16) => {
  let t = 1;
  let c = h;
  while (lum(c) > target && t > 0.2) {
    t -= 0.05;
    c = mix(h, '#111111', t);
  }
  return c;
};

/** 国旗の色から、主役の色と脇役の色を選ぶ */
function pickColors(cols: string[]) {
  const vivid = cols.filter((c) => sat(c) > 0.3 && lum(c) > 0.012 && lum(c) < 0.8);
  const a1 = vivid[0] ?? (cols.find((c) => lum(c) < 0.5) ? '#4a5568' : '#8a8f96');
  const a2 = vivid.find((c) => dist(c, a1) > 90) ?? cols.find((c) => dist(c, a1) > 90) ?? '#e8e2d0';
  const stripes = cols.slice(0, 3);
  while (stripes.length < 3) stripes.push(stripes.length === 1 ? '#f2efe6' : stripes[0]);
  return { a1, a2, stripes };
}

const BASE: Record<Region, string> = { eu: '#11151d', me: '#18130c', as: '#0e1519', af: '#1a120b', am: '#f1eadb' };
const METAL: Record<Region, string> = { eu: '#cfc6a8', me: '#ddb45a', as: '#d3c08a', af: '#d49a4a', am: '#7a6436' };

function vars(region: Region, cols: string[]): CSSProperties {
  const { a1, a2, stripes } = pickColors(cols);
  const [s1, s2, s3] = stripes;
  const metal = METAL[region];
  const v: Record<string, string> = {
    '--m1': a1,
    '--m2': a2,
    '--m-s1': s1,
    '--m-s2': s2,
    '--m-s3': s3,
    '--m-metal': metal,
    '--m-stripe': `linear-gradient(90deg, ${s1} 0 33.4%, ${s2} 33.4% 66.7%, ${s3} 66.7%)`,
  };
  if (region === 'am') {
    // 明るい紙の地。主役の色は暗く沈めて文字や線に使う
    const base = BASE.am;
    const dk = sink(a1);
    Object.assign(v, {
      '--bg': mix(a1, base, 0.1),
      '--panel': mix(a1, '#f7f2e7', 0.06),
      '--panel2': mix(a1, '#ece4d1', 0.09),
      '--panel3': mix(a1, '#ded2b8', 0.12),
      '--line': mix(a1, '#c4b391', 0.16),
      '--text': '#221d14',
      '--muted': '#6a604e',
      '--accent': dk,
      '--accent-dim': mix(a1, '#b39b6a', 0.25),
      '--hq-glass': rgba(mix(a1, '#f4eee0', 0.06), 0.95),
      '--hq-shadow': '0 6px 18px rgba(40, 30, 10, 0.25)',
      '--hq-brass': `linear-gradient(90deg, ${dk}, ${mix(a1, '#111111', 0.8)} 50%, ${dk})`,
      '--hq-gold-btn': `linear-gradient(${mix(a1, dk, 0.55)}, ${dk})`,
      '--hq-on-line': dk,
      '--hq-on-text': '#faf6ec',
      '--hq-frame-bg': `linear-gradient(160deg, ${rgba(mix(a1, '#f8f3e8', 0.05), 0.97)}, ${rgba(mix(a1, '#e8dfca', 0.1), 0.97)})`,
      '--hq-topbar': `linear-gradient(${mix(a1, '#f6f0e2', 0.06)}, ${mix(a1, '#e0d4b9', 0.1)})`,
      '--hq-topbar-edge': `0 2px 0 ${dk}, 0 4px 0 ${s1}, 0 6px 0 ${s2}, 0 8px 0 ${s3}`,
      '--hq-btn': `linear-gradient(${mix(a1, '#fbf7ee', 0.04)}, ${mix(a1, '#e4d9c0', 0.08)})`,
      '--hq-btn-line': mix(a1, '#b5a27a', 0.2),
      '--hq-edge': mix(a1, '#a88f5c', 0.3),
      '--hq-edge-out': 'rgba(120, 100, 60, 0.25)',
      '--hq-hair': 'rgba(120, 100, 60, 0.35)',
      '--hq-hair2': 'rgba(120, 100, 60, 0.15)',
      '--hq-war-edge': '#9a2a1c',
      '--hq-attack-bg': `linear-gradient(160deg, rgba(142, 29, 29, 0.2), ${rgba(mix(a1, '#f0e8d6', 0.06), 0.97)})`,
      '--hq-vignette': 'inset 0 0 90px rgba(40, 28, 10, 0.5)',
      '--hq-sea': mix(a1, '#1e3038', 0.12),
    });
    return v as CSSProperties;
  }
  const base = BASE[region];
  const shade = (t: number, w: number) => mix(a1, mix('#ffffff', base, w), t * 0.82);
  const hi = lift(a1);
  const onDark = lum(a1) < 0.3;
  Object.assign(v, {
    '--bg': shade(0.14, 0),
    '--panel': shade(0.15, 0.03),
    '--panel2': shade(0.17, 0.06),
    '--panel3': shade(0.2, 0.1),
    '--line': shade(0.28, 0.2),
    '--text': '#f0ece2',
    '--muted': mix(a1, '#a9a79e', 0.15),
    '--accent': mix(hi, metal, 0.35),
    '--accent-dim': mix(metal, base, 0.4),
    '--hq-glass': rgba(shade(0.15, 0.03), 0.94),
    '--hq-brass': `linear-gradient(90deg, ${mix(metal, base, 0.7)}, ${mix(metal, '#ffffff', 0.55)} 45%, ${mix(metal, base, 0.75)})`,
    '--hq-gold-btn': `linear-gradient(${mix(a1, '#ffffff', 0.72)}, ${a1})`,
    '--hq-on-line': hi,
    '--hq-on-text': onDark ? '#ffffff' : '#141414',
    '--hq-frame-bg': `linear-gradient(160deg, ${rgba(shade(0.2, 0.07), 0.97)}, ${rgba(shade(0.14, 0), 0.97)})`,
    '--hq-topbar': `linear-gradient(${shade(0.22, 0.08)}, ${shade(0.15, 0.01)})`,
    '--hq-topbar-edge': `0 1px 0 ${mix(metal, base, 0.6)}, 0 3px 0 ${s1}, 0 5px 0 ${s2}, 0 7px 0 ${s3}`,
    '--hq-btn': `linear-gradient(${shade(0.24, 0.11)}, ${shade(0.18, 0.05)})`,
    '--hq-btn-line': shade(0.35, 0.27),
    '--hq-edge': mix(metal, base, 0.55),
    '--hq-edge-out': mix('#000000', base, 0.4),
    '--hq-hair': rgba(metal, 0.28),
    '--hq-hair2': rgba(metal, 0.13),
    '--hq-war-edge': '#c9533c',
    '--hq-attack-bg': `linear-gradient(160deg, ${rgba(a1, 0.42)}, ${rgba(shade(0.14, 0), 0.97)})`,
    '--hq-sea': shade(0.07, 0.01),
  });
  return v as CSSProperties;
}

export type MinorLook = { cls: string; style: CSSProperties; name: string; short: string; sub: string };

/** 小国の見た目（主要国や知らない国は null） */
const looks = new Map<string, MinorLook>();
export function minorLook(me: CountryId): MinorLook | null {
  const d = MINORS[me];
  if (!d) return null;
  const hit = looks.get(me);
  if (hit) return hit;
  const [region, jp, en, cols] = d;
  const light = region === 'am';
  const look: MinorLook = {
    cls: `nat nat-min nat-r-${region}${light ? ' nat-light' : ''}`,
    style: vars(region, cols),
    name: `${jp}軍参謀本部`,
    short: '参謀本部',
    sub: `GENERAL STAFF · ${en}`,
  };
  looks.set(me, look);
  return look;
}

const SHAPES: Record<Region, string> = {
  // 欧州：紋章の盾
  eu: 'M3 2.5h18v8.5c0 5.2-3.8 8.7-9 10.6-5.2-1.9-9-5.4-9-10.6z',
  // 中東：八つの角の星
  me: 'M12 1l3.2 4.3 5.3-.8-.8 5.3L24 12l-4.3 3.2.8 5.3-5.3-.8L12 24l-3.2-4.3-5.3.8.8-5.3L0 12l4.3-3.2-.8-5.3 5.3.8z',
  // アジア太平洋：角の丸い札
  as: 'M6 2h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z',
  // アフリカ：縦長の楕円の盾
  af: 'M12 1c5 0 8 5 8 11s-3 11-8 11-8-5-8-11 3-11 8-11z',
  // 南北アメリカ：丸い印章
  am: 'M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21z',
};

/** 小国の紋章：地域ごとの形に、その国の国旗を入れたもの */
export function MinorEmblem({ id }: { id: CountryId }) {
  const uid = useId().replace(/:/g, '');
  const d = MINORS[id];
  if (!d) return null;
  const region = d[0];
  const shape = SHAPES[region];
  const metal = METAL[region];
  return (
    <svg className="hq-emblem" viewBox="0 0 24 24" aria-hidden>
      <clipPath id={`me${uid}`}>
        <path d={shape} />
      </clipPath>
      <g clipPath={`url(#me${uid})`}>
        <svg x="-4" y="0" width="32" height="24" viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">
          {MINOR_FLAGS[id]}
        </svg>
      </g>
      <path d={shape} fill="none" stroke={metal} strokeWidth="1.3" strokeLinejoin="round" />
      {region === 'am' && <circle cx="12" cy="12" r="8.4" fill="none" stroke={metal} strokeWidth="0.6" strokeDasharray="0.8 1.2" />}
    </svg>
  );
}
