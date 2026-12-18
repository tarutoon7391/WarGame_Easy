// 小国ごとの操作画面の見た目。minorSpecs.ts で1か国ずつ作り込んだ国は、その指定（紋章・地の色・ボタン・模様・枠・書体）で作る。
// まだ作り込んでいない国は、地域ごとの型（nations.css の .nat-r-XX）に国旗の色を流し込む
import { useId, type CSSProperties } from 'react';
import type { CountryId } from '../../../../shared/types';
import { MINOR_FLAGS } from '../flagsMinor';
import { motif, starPts } from './motifs';
import { SPECS, type EmShape, type Pat, type Spec } from './minorSpecs';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/noto-serif/700.css';
import '@fontsource/josefin-sans/600.css';
import '@fontsource/josefin-sans/700.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/rye/400.css';
import '@fontsource/zen-kaku-gothic-new/900.css';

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
  GYN: ['am', 'ガイアナ', "GUYANA", ['#009e49', '#ce1126', '#fcd116', '#ffffff']],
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
  JAM: ['am', 'ジャマイカ', "JAMAICA", ['#009b3a', '#000000', '#fed100']],  // 2026年12月に足した国
  BEN: ['af', 'ベナン', "BENIN", ['#fcd116', '#e8112d', '#008751']],
  TOG: ['af', 'トーゴ', "TOGO", ['#006a4e', '#ffce00', '#d21034', '#ffffff']],
  GAM: ['af', 'ガンビア', "GAMBIA", ['#ce1126', '#3a7728', '#0c1c8c', '#ffffff']],
  GNB: ['af', 'ギニアビサウ', "GUINEA-BISSAU", ['#fcd116', '#009e49', '#ce1126', '#000000']],
  EQG: ['af', '赤道ギニア', "EQUATORIAL GUINEA", ['#3e9a00', '#ffffff', '#e32118', '#0073ce']],
  RWA: ['af', 'ルワンダ', "RWANDA", ['#00a1de', '#fad201', '#20603d']],
  BDI: ['af', 'ブルンジ', "BURUNDI", ['#ce1126', '#1eb53a', '#ffffff']],
  LES: ['af', 'レソト', "LESOTHO", ['#ffffff', '#00209f', '#009543', '#000000']],
  SWZ: ['af', 'エスワティニ', "ESWATINI", ['#b10c0c', '#3e5eb9', '#ffd900', '#ffffff']],
  COM: ['af', 'コモロ', "COMOROS", ['#3d8e33', '#ffc61e', '#ffffff', '#ce1126', '#3a75c4']],
  CPV: ['af', 'カーボベルデ', "CABO VERDE", ['#003893', '#ffffff', '#cf2027', '#f7d116']],
  STP: ['af', 'サントメ・プリンシペ', "SAO TOME AND PRINCIPE", ['#12ad2b', '#ffce00', '#d21034', '#000000']],
  MUS: ['af', 'モーリシャス', "MAURITIUS", ['#ea2839', '#1a206d', '#ffd500', '#00a551']],
  SEY: ['af', 'セーシェル', "SEYCHELLES", ['#007a3d', '#d62828', '#fcd856', '#003f87', '#ffffff']],
  SUR: ['am', 'スリナム', "SURINAME", ['#b40a2d', '#377e3f', '#ffffff', '#ecc81d']],
  BLZ: ['am', 'ベリーズ', "BELIZE", ['#003f87', '#ffffff', '#ce1126']],
  BAH: ['am', 'バハマ', "BAHAMAS", ['#00778b', '#ffc72c', '#000000']],
  TRI: ['am', 'トリニダード・トバゴ', "TRINIDAD AND TOBAGO", ['#ce1126', '#000000', '#ffffff']],
  BRB: ['am', 'バルバドス', "BARBADOS", ['#00267f', '#ffc726', '#000000']],
  GRN: ['am', 'グレナダ', "GRENADA", ['#007a5e', '#ce1126', '#fcd116']],
  VCT: ['am', 'セントビンセント・グレナディーン', "SAINT VINCENT", ['#fcd022', '#002674', '#009e60']],
  LCA: ['am', 'セントルシア', "SAINT LUCIA", ['#65cfff', '#000000', '#ffffff', '#fcd116']],
  KNA: ['am', 'セントクリストファー・ネイビス', "SAINT KITTS AND NEVIS", ['#009e49', '#ce1126', '#000000', '#fcd116']],
  ATG: ['am', 'アンティグア・バーブーダ', "ANTIGUA AND BARBUDA", ['#ce1126', '#000000', '#0072c6', '#fcd116']],
  DMA: ['am', 'ドミニカ国', "DOMINICA", ['#006b3f', '#fcd116', '#d41c30', '#000000']],
  BRU: ['as', 'ブルネイ', "BRUNEI", ['#f7e017', '#000000', '#ffffff', '#cf1126']],
  TLS: ['as', '東ティモール', "TIMOR-LESTE", ['#dc241f', '#ffc726', '#000000']],
  FIJ: ['as', 'フィジー', "FIJI", ['#68bfe5', '#012169', '#ffffff', '#ce1126']],
  SOL: ['as', 'ソロモン諸島', "SOLOMON ISLANDS", ['#215b33', '#0051ba', '#fcd116', '#ffffff']],
  VAN: ['as', 'バヌアツ', "VANUATU", ['#d21034', '#009543', '#000000', '#fdce12']],
  SAM: ['as', 'サモア', "SAMOA", ['#ce1126', '#002b7f', '#ffffff']],
  TON: ['as', 'トンガ', "TONGA", ['#c10000', '#ffffff']],
  KIR: ['as', 'キリバス', "KIRIBATI", ['#ce1126', '#003f87', '#fcd116', '#ffffff']],
  PLW: ['as', 'パラオ', "PALAU", ['#4aadd6', '#ffde00']],
  FSM: ['as', 'ミクロネシア連邦', "MICRONESIA", ['#75b2dd', '#ffffff']],
  MHL: ['as', 'マーシャル諸島', "MARSHALL ISLANDS", ['#003893', '#dd7500', '#ffffff']],
  NRU: ['as', 'ナウル', "NAURU", ['#002b7f', '#ffc61e', '#ffffff']],
  TUV: ['as', 'ツバル', "TUVALU", ['#5b97b1', '#012169', '#ffd100']],
  MDV: ['as', 'モルディブ', "MALDIVES", ['#d21034', '#007e3a', '#ffffff']],
  BHR: ['me', 'バーレーン', "BAHRAIN", ['#ce1126', '#ffffff']],
  MLT: ['eu', 'マルタ', "MALTA", ['#ffffff', '#cf142b']],
  MCO: ['eu', 'モナコ', "MONACO", ['#ce1126', '#ffffff']],
  SMR: ['eu', 'サンマリノ', "SAN MARINO", ['#ffffff', '#5eb6e4', '#f1bf31']],
  VAT: ['eu', 'バチカン', "VATICAN", ['#ffe000', '#ffffff', '#b8a35a']],
  LIE: ['eu', 'リヒテンシュタイン', "LIECHTENSTEIN", ['#002b7f', '#ce1126', '#ffd83d']],
  AND: ['eu', 'アンドラ', "ANDORRA", ['#fedd00', '#10069f', '#d50032']],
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

type Paint = {
  /** 明るい紙の地か */
  light: boolean;
  /** 地の色合いのもとにする色 */
  tint: string;
  /** 強調の色 */
  acc: string;
  /** 国旗の三本の帯 */
  stripes: string[];
  /** 金具の色 */
  metal: string;
  /** 暗い地の下地 / 明るい地の紙 */
  base: string;
};

/** 地の色・強調の色・金具の色から、hq.css の変数を全部作る */
function paintVars({ light, tint, acc, stripes, metal, base }: Paint): Record<string, string> {
  const [s1, s2, s3] = stripes;
  const v: Record<string, string> = {
    '--m1': acc,
    '--m-s1': s1,
    '--m-s2': s2,
    '--m-s3': s3,
    '--m-metal': metal,
    '--m-stripe': `linear-gradient(90deg, ${s1} 0 33.4%, ${s2} 33.4% 66.7%, ${s3} 66.7%)`,
  };
  if (light) {
    // 明るい紙の地。強調の色は暗く沈めて文字や線に使う
    const P = base;
    const ink = mix(P, '#000000', 0.28);
    const dk = (d: number) => mix(ink, P, d);
    const ac = sink(acc);
    Object.assign(v, {
      '--bg': mix(tint, dk(0.04), 0.1),
      '--panel': mix(tint, mix('#ffffff', P, 0.5), 0.05),
      '--panel2': mix(tint, dk(0.05), 0.08),
      '--panel3': mix(tint, dk(0.12), 0.11),
      '--line': mix(tint, dk(0.28), 0.15),
      '--text': mix(P, '#000000', 0.12),
      '--muted': mix(tint, dk(0.62), 0.12),
      '--accent': ac,
      '--accent-dim': mix(tint, dk(0.4), 0.25),
      '--hq-glass': rgba(mix(tint, mix('#ffffff', P, 0.4), 0.05), 0.95),
      '--hq-shadow': `0 6px 18px ${rgba(ink, 0.3)}`,
      '--hq-brass': `linear-gradient(90deg, ${sink(metal, 0.12)}, ${sink(metal, 0.05)} 50%, ${sink(metal, 0.12)})`,
      '--hq-gold-btn': `linear-gradient(${mix(acc, ac, 0.55)}, ${ac})`,
      '--hq-on-line': ac,
      '--hq-on-text': '#fbfaf6',
      '--hq-frame-bg': `linear-gradient(160deg, ${rgba(mix(tint, mix('#ffffff', P, 0.5), 0.04), 0.97)}, ${rgba(mix(tint, dk(0.08), 0.09), 0.97)})`,
      '--hq-topbar': `linear-gradient(${mix(tint, mix('#ffffff', P, 0.4), 0.05)}, ${mix(tint, dk(0.12), 0.1)})`,
      '--hq-topbar-edge': `0 2px 0 ${sink(metal, 0.1)}, 0 4px 0 ${s1}, 0 6px 0 ${s2}, 0 8px 0 ${s3}`,
      '--hq-btn': `linear-gradient(${mix(tint, mix('#ffffff', P, 0.6), 0.03)}, ${mix(tint, dk(0.08), 0.07)})`,
      '--hq-btn-line': mix(tint, dk(0.35), 0.2),
      '--hq-edge': mix(metal, dk(0.45), 0.5),
      '--hq-edge-out': rgba(ink, 0.25),
      '--hq-hair': rgba(mix(metal, ink, 0.5), 0.35),
      '--hq-hair2': rgba(mix(metal, ink, 0.5), 0.15),
      '--hq-war-edge': '#9a2a1c',
      '--hq-attack-bg': `linear-gradient(160deg, rgba(142, 29, 29, 0.2), ${rgba(mix(tint, P, 0.06), 0.97)})`,
      '--hq-vignette': `inset 0 0 90px ${rgba(ink, 0.45)}`,
      '--hq-sea': mix(tint, '#1e3038', 0.14),
    });
    return v;
  }
  const shade = (t: number, w: number) => mix(tint, mix('#ffffff', base, w), t * 0.82);
  const hi = lift(acc);
  const onDark = lum(acc) < 0.3;
  Object.assign(v, {
    '--bg': shade(0.14, 0),
    '--panel': shade(0.15, 0.03),
    '--panel2': shade(0.17, 0.06),
    '--panel3': shade(0.2, 0.1),
    '--line': shade(0.28, 0.2),
    '--text': '#f0ece2',
    '--muted': mix(tint, '#a9a79e', 0.15),
    '--accent': mix(hi, metal, 0.35),
    '--accent-dim': mix(metal, base, 0.4),
    '--hq-glass': rgba(shade(0.15, 0.03), 0.94),
    '--hq-brass': `linear-gradient(90deg, ${mix(metal, base, 0.7)}, ${mix(metal, '#ffffff', 0.55)} 45%, ${mix(metal, base, 0.75)})`,
    '--hq-gold-btn': `linear-gradient(${mix(acc, '#ffffff', 0.72)}, ${acc})`,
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
    '--hq-attack-bg': `linear-gradient(160deg, ${rgba(acc, 0.42)}, ${rgba(shade(0.14, 0), 0.97)})`,
    '--hq-sea': shade(0.07, 0.01),
  });
  return v;
}

function vars(region: Region, cols: string[]): Record<string, string> {
  const { a1, a2, stripes } = pickColors(cols);
  const v = paintVars({ light: region === 'am', tint: a1, acc: a1, stripes, metal: METAL[region], base: BASE[region] });
  v['--m2'] = a2;
  return v;
}

// ---------- 上の帯と命令欄の模様（国ごとの色で SVG を作る） ----------
const PATS: Record<Exclude<Pat, 'none'>, [number, number, (c: string) => string]> = {
  dots: [14, 14, (c) => `<circle cx='7' cy='7' r='1.3' fill='${c}'/>`],
  stars: [26, 26, (c) => `<polygon points='${starPts(13, 13.6, 4.2)}' fill='${c}'/>`],
  star8: [28, 28, (c) => `<polygon points='${starPts(14, 14, 6, 8, 0.5)}' fill='none' stroke='${c}'/>`],
  crosses: [20, 20, (c) => `<path d='M9 6h2v3h3v2h-3v3H9v-3H6V9h3z' fill='${c}'/>`],
  checks: [16, 16, (c) => `<path d='M0 0h8v8H0zM8 8h8v8H8z' fill='${c}'/>`],
  diamonds: [20, 20, (c) => `<path d='M10 3l7 7-7 7-7-7z' fill='none' stroke='${c}'/><circle cx='10' cy='10' r='1' fill='${c}'/>`],
  chevron: [24, 12, (c) => `<path d='M0 10 6 3l6 7 6-7 6 7' fill='none' stroke='${c}' stroke-width='1.4'/>`],
  waves: [28, 10, (c) => `<path d='M0 5q3.5-4 7 0t7 0 7 0 7 0' fill='none' stroke='${c}' stroke-width='1.2'/>`],
  lattice: [18, 18, (c) => `<path d='M0 0l18 18M18 0 0 18' stroke='${c}'/>`],
  meander: [20, 20, (c) => `<path d='M0 17h17V3H5v10h8V7H9' fill='none' stroke='${c}' stroke-width='1.6'/>`],
  stripes: [12, 12, (c) => `<path d='M-3 3l6-6M0 12 12 0M9 15l6-6' stroke='${c}' stroke-width='2'/>`],
  delft: [28, 28, (c) => `<rect x='.5' y='.5' width='27' height='27' fill='none' stroke='${c}'/><circle cx='14' cy='9' r='4' fill='none' stroke='${c}'/><circle cx='14' cy='19' r='4' fill='none' stroke='${c}'/><circle cx='9' cy='14' r='4' fill='none' stroke='${c}'/><circle cx='19' cy='14' r='4' fill='none' stroke='${c}'/>`],
  snow: [24, 24, (c) => `<path d='M12 6v12M6.8 9l10.4 6M6.8 15l10.4-6' stroke='${c}' stroke-linecap='round'/>`],
  clover: [24, 24, (c) => `<circle cx='12' cy='9.6' r='2.4' fill='${c}'/><circle cx='9.6' cy='13.4' r='2.4' fill='${c}'/><circle cx='14.4' cy='13.4' r='2.4' fill='${c}'/>`],
  xstitch: [24, 24, (c) => [[12, 4], [8, 8], [16, 8], [4, 12], [12, 12], [20, 12], [8, 16], [16, 16], [12, 20]].map(([x, y]) => `<path d='M${x - 1.6} ${y - 1.6}l3.2 3.2m0-3.2-3.2 3.2' stroke='${c}' stroke-width='1.1'/>`).join('')],
  bars: [12, 8, (c) => `<path d='M0 2h12' stroke='${c}' stroke-width='2'/>`],
  arabesque: [28, 28, (c) => `<path d='M14 4l2.9 4 5-.9-.9 5 4 2.9-4 2.9.9 5-5-.9L14 26l-2.9-4-5 .9.9-5-4-2.9 4-2.9-.9-5 5 .9z' fill='none' stroke='${c}'/><circle cx='14' cy='15' r='3' fill='none' stroke='${c}'/>`],
  zig: [16, 12, (c) => `<path d='M0 12 8 4l8 8z' fill='${c}'/>`],
  kente: [24, 24, (c) => `<path d='M0 0h12v4H0zM12 12h12v4H12zM4 4h4v8H4zM16 16h4v8h-4z' fill='${c}'/>`],
  mud: [22, 22, (c) => `<path d='M3 3h6M13 3h6M3 13h6M13 13h6' stroke='${c}' stroke-width='1.4'/><circle cx='6' cy='8' r='1.2' fill='${c}'/><circle cx='16' cy='18' r='1.2' fill='${c}'/>`],
  scales: [20, 10, (c) => `<path d='M0 10a5 5 0 0 1 10 0a5 5 0 0 1 10 0M-5 5a5 5 0 0 1 10 0a5 5 0 0 1 10 0a5 5 0 0 1 10 0' fill='none' stroke='${c}'/>`],
  cloud: [32, 20, (c) => `<path d='M4 14a4 4 0 0 1 4-4 5 5 0 0 1 9 0 4 4 0 0 1 4 4M8 14a2.5 2.5 0 0 1 4 0' fill='none' stroke='${c}' stroke-width='1.2' stroke-linecap='round'/>`],
  sunrays: [30, 30, (c) => Array.from({ length: 8 }, (_, i) => `<path d='M15 15l0-11' stroke='${c}' transform='rotate(${i * 45} 15 15)'/>`).join('') + `<circle cx='15' cy='15' r='2.4' fill='${c}'/>`],
  tiles: [24, 24, (c) => `<rect x='.5' y='.5' width='23' height='23' fill='none' stroke='${c}'/><path d='M12 4l8 8-8 8-8-8z' fill='none' stroke='${c}'/><circle cx='12' cy='12' r='2.4' fill='${c}'/>`],
  leaf: [22, 22, (c) => `<path d='M5 17C5 9 10 5 17 5c0 7-4 12-12 12zM5 17 13 9' fill='none' stroke='${c}'/>`],
  horn: [28, 16, (c) => `<path d='M2 14c0-6 4-9 7-9 2.4 0 3.6 1.6 3.6 3.2S11.4 11 10 11 8 10 8 9M26 14c0-6-4-9-7-9-2.4 0-3.6 1.6-3.6 3.2S16.6 11 18 11s2-1 2-2' fill='none' stroke='${c}' stroke-width='1.2' stroke-linecap='round'/>`],
  aztec: [24, 24, (c) => `<path d='M2 22V14h4v-4h4V6h4v4h4v4h4v8' fill='none' stroke='${c}' stroke-width='1.4'/>`],
};

function patVars(p: Pat, color: string, op: number): Record<string, string> {
  if (p === 'none') return {};
  const [w, h, draw] = PATS[p];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'><g opacity='${op}'>${draw(color)}</g></svg>`;
  return { '--pt': `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, '--pt-s': `${w}px ${h}px` };
}

/** 作り込んだ国の色・模様 */
function specVars(region: Region, cols: string[], s: Spec): Record<string, string> {
  const { a1, stripes } = pickColors(cols);
  const light = !!s.light;
  const metal = s.metal ?? METAL[region];
  const base = light ? (s.paper ?? '#f1eadb') : region === 'am' ? '#10141b' : BASE[region];
  const v = paintVars({ light, tint: s.tint ?? a1, acc: s.acc ?? a1, stripes, metal, base });
  const pc = light ? sink(s.tint ?? metal, 0.1) : metal;
  Object.assign(v, patVars(s.pt, pc, light ? 0.12 : 0.2));
  return v;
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
  const s = SPECS[me];
  const look: MinorLook = s
    ? {
        cls: `nat nat-min nat-spec bt-${s.bt} dec-${s.dec} ft-${s.ft}${s.light ? ' nat-light' : ''}`,
        style: specVars(region, cols, s) as CSSProperties,
        name: s.n,
        short: s.sh ?? s.n,
        sub: s.sub,
      }
    : {
        cls: `nat nat-min nat-r-${region}${region === 'am' ? ' nat-light' : ''}`,
        style: vars(region, cols) as CSSProperties,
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

/** 作り込んだ国の紋章の外形と、図柄の大きさ・中心 */
const EM_SHAPES: Record<Exclude<EmShape, 'none'>, [string, number, number]> = {
  shield: [SHAPES.eu, 0.66, 11.2],
  round: ['M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21z', 0.7, 12],
  square: ['M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 0.76, 12],
  oval: [SHAPES.af, 0.62, 12],
  diamond: ['M12 1 23 12 12 23 1 12z', 0.54, 12],
  star8: [SHAPES.me, 0.56, 12],
};

/** 小国の紋章。作り込んだ国は図柄入り、ほかは地域ごとの形に国旗を入れたもの */
export function MinorEmblem({ id }: { id: CountryId }) {
  const uid = useId().replace(/:/g, '');
  const d = MINORS[id];
  if (!d) return null;
  const region = d[0];
  const s = SPECS[id];
  if (s) {
    const metal = s.metal ?? METAL[region];
    const ed = s.ed ?? s.ef;
    if ((s.es ?? 'shield') === 'none') {
      return (
        <svg className="hq-emblem" viewBox="0 0 24 24" aria-hidden>
          {motif(s.em, s.ec, ed)}
        </svg>
      );
    }
    const [shape, k, cy] = EM_SHAPES[(s.es ?? 'shield') as Exclude<EmShape, 'none'>];
    return (
      <svg className="hq-emblem" viewBox="0 0 24 24" aria-hidden>
        <clipPath id={`me${uid}`}>
          <path d={shape} />
        </clipPath>
        <path d={shape} fill={s.ef} />
        <g clipPath={`url(#me${uid})`}>
          <g transform={`translate(12 ${cy}) scale(${k}) translate(-12 -12)`}>{motif(s.em, s.ec, ed)}</g>
        </g>
        <path d={shape} fill="none" stroke={metal} strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    );
  }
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
