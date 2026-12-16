// 小国ごとの作り込み。看板の文字・紋章・地の色・ボタンの形・模様・枠・書体を1か国ずつ決める
// ここに無い国は minors.tsx の地域の型（国旗の色を流し込んだもの）のまま
import type { MotifName } from './motifs';

/** ボタンの形 */
export type Btn = 'sq' | 'soft' | 'round' | 'pill' | 'chamfer' | 'arch' | 'tab' | 'notch';
/** 上の帯と命令欄の模様 */
export type Pat =
  | 'none'
  | 'dots'
  | 'stars'
  | 'star8'
  | 'crosses'
  | 'checks'
  | 'diamonds'
  | 'chevron'
  | 'waves'
  | 'lattice'
  | 'meander'
  | 'stripes'
  | 'delft'
  | 'snow'
  | 'clover'
  | 'xstitch'
  | 'bars'
  | 'arabesque'
  | 'zig'
  | 'kente'
  | 'mud'
  | 'scales'
  | 'cloud'
  | 'sunrays'
  | 'tiles'
  | 'leaf'
  | 'aztec';
/** 外枠の飾り */
export type Dec = 'dbl' | 'corner' | 'ornate' | 'tri' | 'round' | 'arch' | 'wedge' | 'band' | 'cross' | 'rays' | 'sash' | 'frieze';
/** 書体の組み合わせ */
export type Ft =
  | 'classic'
  | 'garamond'
  | 'playfair'
  | 'noto'
  | 'deco'
  | 'swiss'
  | 'stencil'
  | 'heavy'
  | 'type'
  | 'arabic'
  | 'western'
  | 'brush'
  | 'modern';
/** 紋章の外形 */
export type EmShape = 'shield' | 'round' | 'square' | 'oval' | 'diamond' | 'star8' | 'none';

export type Spec = {
  /** 看板（PC） */
  n: string;
  /** 看板（スマホ。無ければ n） */
  sh?: string;
  /** 看板の下の小さな文字（その国の言葉） */
  sub: string;
  /** 紋章の図柄・図柄の色・二番目の色・地の色・外形 */
  em: MotifName;
  ec: string;
  ed?: string;
  ef: string;
  es?: EmShape;
  /** 地の色合いのもとにする色（無ければ国旗の主な色） */
  tint?: string;
  /** 強調の色（無ければ国旗から選ぶ） */
  acc?: string;
  /** 金具の色（看板の文字・枠） */
  metal?: string;
  /** 明るい紙の地にする */
  light?: boolean;
  /** 明るい地の紙の色 */
  paper?: string;
  bt: Btn;
  pt: Pat;
  dec: Dec;
  ft: Ft;
};

const GOLD = '#d8b45a';
const SILVER = '#c9ccd1';

export const SPECS: Record<string, Spec> = {
  // ---------------- 欧州 ----------------
  IRE: {
    n: '国防軍司令部',
    sub: 'Óglaigh na hÉireann',
    em: 'harp',
    ec: '#ecc967',
    ef: '#13704a',
    tint: '#169b62',
    acc: '#ff883e',
    metal: GOLD,
    bt: 'round',
    pt: 'clover',
    dec: 'round',
    ft: 'garamond',
  },
  ICE: {
    n: '沿岸防衛司令部',
    sh: '沿岸防衛司令部',
    sub: 'Landhelgisgæslan Íslands',
    em: 'anchor',
    ec: '#ffffff',
    ef: '#02529c',
    tint: '#0b4f8f',
    acc: '#dc1e35',
    metal: SILVER,
    bt: 'soft',
    pt: 'waves',
    dec: 'cross',
    ft: 'swiss',
  },
  GRL: {
    n: '防衛司令部',
    sub: 'Grønlands Kommando',
    em: 'sun',
    ec: '#c8102e',
    ef: '#ffffff',
    es: 'round',
    light: true,
    paper: '#eef2f5',
    tint: '#4d7699',
    acc: '#c8102e',
    metal: '#53687c',
    bt: 'pill',
    pt: 'snow',
    dec: 'band',
    ft: 'deco',
  },
  POR: {
    n: '陸軍参謀本部',
    sub: 'Estado-Maior do Exército',
    em: 'sphere',
    ec: '#f2c94c',
    ed: '#d8312a',
    ef: '#0b5d2c',
    tint: '#006600',
    acc: '#ff3b30',
    metal: GOLD,
    bt: 'chamfer',
    pt: 'tiles',
    dec: 'ornate',
    ft: 'playfair',
  },
  SPR: {
    n: '中央参謀本部',
    sub: 'Estado Mayor Central',
    em: 'castle',
    ec: '#f1bf00',
    ed: '#5a1010',
    ef: '#aa151b',
    tint: '#c60b1e',
    acc: '#ffc400',
    metal: GOLD,
    bt: 'tab',
    pt: 'lattice',
    dec: 'frieze',
    ft: 'classic',
  },
  BEL: {
    n: '陸軍参謀本部',
    sub: 'État-major général · Generale Staf',
    em: 'lion',
    ec: '#fdda24',
    ef: '#151515',
    tint: '#3a3a3a',
    acc: '#fdda24',
    metal: '#d8c070',
    bt: 'sq',
    pt: 'stripes',
    dec: 'tri',
    ft: 'deco',
  },
  HOL: {
    n: '参謀本部',
    sub: 'Generale Staf',
    em: 'lion',
    ec: '#f0c040',
    ef: '#21468b',
    light: true,
    paper: '#f3f5f9',
    tint: '#21468b',
    acc: '#21468b',
    metal: '#2c4a7e',
    bt: 'soft',
    pt: 'delft',
    dec: 'dbl',
    ft: 'playfair',
  },
  LUX: {
    n: '軍司令部',
    sub: 'Corps des Gendarmes et Volontaires',
    em: 'lion',
    ec: '#d22630',
    ef: '#eef1f4',
    tint: '#00a1de',
    acc: '#00a1de',
    metal: SILVER,
    bt: 'pill',
    pt: 'bars',
    dec: 'dbl',
    ft: 'garamond',
  },
  SWI: {
    n: '陸軍司令部',
    sub: 'Armeekommando · Commandement de l’Armée',
    em: 'cross',
    ec: '#ffffff',
    ef: '#da291c',
    es: 'square',
    light: true,
    paper: '#f3f3f1',
    tint: '#80868c',
    acc: '#da291c',
    metal: '#4a4d52',
    bt: 'sq',
    pt: 'crosses',
    dec: 'corner',
    ft: 'swiss',
  },
  AUS: {
    n: '連邦軍司令部',
    sub: 'Bundesheer · Armeekommando',
    em: 'eagle',
    ec: '#161616',
    ef: '#d9b54a',
    tint: '#ed2939',
    acc: '#ed2939',
    metal: GOLD,
    bt: 'chamfer',
    pt: 'lattice',
    dec: 'dbl',
    ft: 'garamond',
  },
  DEN: {
    n: '陸軍司令部',
    sub: 'Hærens Overkommando',
    em: 'crown',
    ec: '#e6c25a',
    ed: '#c8102e',
    ef: '#c8102e',
    es: 'round',
    tint: '#c8102e',
    acc: '#f2ede2',
    metal: GOLD,
    bt: 'notch',
    pt: 'crosses',
    dec: 'cross',
    ft: 'classic',
  },
  NOR: {
    n: '国防軍最高司令部',
    sh: '最高司令部',
    sub: 'Forsvarets Overkommando',
    em: 'lion',
    ec: '#f2c94c',
    ef: '#ba0c2f',
    tint: '#00205b',
    acc: '#e03a52',
    metal: SILVER,
    bt: 'chamfer',
    pt: 'waves',
    dec: 'cross',
    ft: 'modern',
  },
  SWE: {
    n: '国防参謀本部',
    sub: 'Försvarsstaben',
    em: 'crown3',
    ec: '#fecc00',
    ef: '#006aa7',
    tint: '#006aa7',
    acc: '#fecc00',
    metal: GOLD,
    bt: 'soft',
    pt: 'diamonds',
    dec: 'ornate',
    ft: 'playfair',
  },
  FIN: {
    n: '国防軍参謀本部',
    sh: '参謀本部',
    sub: 'Puolustusvoimain Pääesikunta',
    em: 'nordic',
    ec: '#003580',
    ed: '#003580',
    ef: '#ffffff',
    es: 'square',
    light: true,
    paper: '#f1f4f8',
    tint: '#003580',
    acc: '#003580',
    metal: '#28466e',
    bt: 'soft',
    pt: 'snow',
    dec: 'cross',
    ft: 'deco',
  },
  EST: {
    n: '軍司令部',
    sub: 'Kaitseväe Staap',
    em: 'pattee',
    ec: '#ffffff',
    ef: '#0072ce',
    tint: '#0072ce',
    acc: '#4aa3ff',
    metal: SILVER,
    bt: 'sq',
    pt: 'chevron',
    dec: 'tri',
    ft: 'modern',
  },
  LAT: {
    n: '陸軍参謀本部',
    sub: 'Armijas Štābs',
    em: 'star8',
    ec: '#f2ede2',
    ef: '#9e3039',
    tint: '#9e3039',
    acc: '#d9596a',
    metal: SILVER,
    bt: 'soft',
    pt: 'star8',
    dec: 'dbl',
    ft: 'garamond',
  },
  LIT: {
    n: '軍司令部',
    sub: 'Kariuomenės Štabas',
    em: 'dblcross',
    ec: '#fdb913',
    ef: '#c1272d',
    tint: '#006a44',
    acc: '#fdb913',
    metal: GOLD,
    bt: 'tab',
    pt: 'lattice',
    dec: 'ornate',
    ft: 'classic',
  },
  POL: {
    n: '軍総監部',
    sub: 'Generalny Inspektorat Sił Zbrojnych',
    em: 'eagle',
    ec: '#f5f3ee',
    ef: '#dc143c',
    tint: '#7a1a2c',
    acc: '#e8354f',
    metal: SILVER,
    bt: 'chamfer',
    pt: 'stripes',
    dec: 'corner',
    ft: 'garamond',
  },
  CZE: {
    n: '参謀本部',
    sub: 'Hlavní štáb',
    em: 'lion',
    ec: '#f3f0e8',
    ef: '#d7141a',
    tint: '#11457e',
    acc: '#e2363c',
    metal: SILVER,
    bt: 'chamfer',
    pt: 'diamonds',
    dec: 'wedge',
    ft: 'deco',
  },
  SVK: {
    n: '軍司令部',
    sub: 'Veliteľstvo armády',
    em: 'dblcross',
    ec: '#ffffff',
    ef: '#ee1c25',
    tint: '#0b4ea2',
    acc: '#ee1c25',
    metal: SILVER,
    bt: 'arch',
    pt: 'chevron',
    dec: 'arch',
    ft: 'garamond',
  },
  HUN: {
    n: '参謀本部',
    sub: 'Honvéd Vezérkar',
    em: 'crown',
    ec: '#e2bf5a',
    ed: '#ce2939',
    ef: '#2f5a3c',
    tint: '#477050',
    acc: '#e0414e',
    metal: GOLD,
    bt: 'tab',
    pt: 'chevron',
    dec: 'ornate',
    ft: 'playfair',
  },
  SLO: {
    n: '参謀本部',
    sub: 'Generalštab',
    em: 'mountain',
    ec: '#ffffff',
    ed: '#7fb2ff',
    ef: '#0b4ea2',
    tint: '#0b4ea2',
    acc: '#ed1c24',
    metal: SILVER,
    bt: 'round',
    pt: 'waves',
    dec: 'round',
    ft: 'deco',
  },
  CRO: {
    n: '総司令部',
    sub: 'Glavni stožer',
    em: 'checker',
    ec: '#d32029',
    ed: '#ffffff',
    ef: '#ffffff',
    tint: '#171796',
    acc: '#e0333c',
    metal: SILVER,
    bt: 'sq',
    pt: 'checks',
    dec: 'corner',
    ft: 'modern',
  },
  BOS: {
    n: '参謀本部',
    sub: 'Generalštab',
    em: 'lily',
    ec: '#f2c94c',
    ef: '#002395',
    tint: '#002395',
    acc: '#fecb00',
    metal: GOLD,
    bt: 'arch',
    pt: 'stars',
    dec: 'arch',
    ft: 'classic',
  },
  SER: {
    n: '最高司令部',
    sub: 'Врховна команда',
    em: 'eagle2',
    ec: '#f3f0e8',
    ef: '#c6363c',
    tint: '#0c4076',
    acc: '#d84047',
    metal: GOLD,
    bt: 'chamfer',
    pt: 'crosses',
    dec: 'ornate',
    ft: 'garamond',
  },
  MNT: {
    n: '参謀本部',
    sub: 'Главни штаб',
    em: 'eagle2',
    ec: '#d4af37',
    ef: '#c40308',
    tint: '#c40308',
    acc: '#d4af37',
    metal: GOLD,
    bt: 'arch',
    pt: 'diamonds',
    dec: 'dbl',
    ft: 'playfair',
  },
  KOS: {
    n: '司令部',
    sub: 'Komanda e Forcës',
    em: 'starsArc',
    ec: '#ffffff',
    ed: '#d0a650',
    ef: '#244aa5',
    tint: '#244aa5',
    acc: '#d0a650',
    metal: GOLD,
    bt: 'pill',
    pt: 'stars',
    dec: 'round',
    ft: 'modern',
  },
  MKD: {
    n: '参謀本部',
    sub: 'Генералштаб',
    em: 'sun',
    ec: '#f8e92e',
    ef: '#d20000',
    es: 'round',
    tint: '#d20000',
    acc: '#f8e92e',
    metal: GOLD,
    bt: 'notch',
    pt: 'sunrays',
    dec: 'rays',
    ft: 'noto',
  },
  ALB: {
    n: '参謀本部',
    sub: 'Shtabi i Përgjithshëm',
    em: 'eagle2',
    ec: '#111111',
    ef: '#e41e20',
    tint: '#e41e20',
    acc: '#ff4a3d',
    metal: '#e6e1d6',
    bt: 'chamfer',
    pt: 'chevron',
    dec: 'corner',
    ft: 'stencil',
  },
  GRE: {
    n: '陸軍参謀本部',
    sub: 'Γενικόν Επιτελείον Στρατού',
    em: 'cross',
    ec: '#ffffff',
    ef: '#0d5eaf',
    es: 'square',
    light: true,
    paper: '#f2f5f9',
    tint: '#0d5eaf',
    acc: '#0d5eaf',
    metal: '#1d4f86',
    bt: 'sq',
    pt: 'meander',
    dec: 'frieze',
    ft: 'noto',
  },
  BUL: {
    n: '参謀本部',
    sub: 'Щаб на войската',
    em: 'lion',
    ec: '#f2c94c',
    ef: '#d62612',
    tint: '#00966e',
    acc: '#e8473a',
    metal: GOLD,
    bt: 'soft',
    pt: 'diamonds',
    dec: 'tri',
    ft: 'garamond',
  },
  ROM: {
    n: '大参謀本部',
    sub: 'Marele Stat Major',
    em: 'eagle',
    ec: '#f2c94c',
    ef: '#002b7f',
    tint: '#002b7f',
    acc: '#fcd116',
    metal: GOLD,
    bt: 'arch',
    pt: 'lattice',
    dec: 'ornate',
    ft: 'playfair',
  },
  MOL: {
    n: '参謀本部',
    sub: 'Statul Major General',
    em: 'wreath',
    ec: '#f2c94c',
    ed: '#5d8c3e',
    ef: '#cc092f',
    tint: '#003da5',
    acc: '#ffd200',
    metal: GOLD,
    bt: 'round',
    pt: 'dots',
    dec: 'tri',
    ft: 'classic',
  },
  UKR: {
    n: '参謀本部',
    sub: 'Генеральний штаб',
    em: 'tryzub',
    ec: '#ffd500',
    ef: '#005bbb',
    tint: '#005bbb',
    acc: '#ffd500',
    metal: GOLD,
    bt: 'soft',
    pt: 'dots',
    dec: 'sash',
    ft: 'garamond',
  },
  BLR: {
    n: '参謀本部',
    sub: 'Генеральны штаб',
    em: 'ornament',
    ec: '#c8313e',
    ed: '#4aa657',
    ef: '#ffffff',
    es: 'square',
    light: true,
    paper: '#f4efe6',
    tint: '#c8313e',
    acc: '#c8313e',
    metal: '#8a2a2f',
    bt: 'sq',
    pt: 'xstitch',
    dec: 'band',
    ft: 'garamond',
  },
};
