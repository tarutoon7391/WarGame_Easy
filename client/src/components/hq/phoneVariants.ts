// スマホ画面の形：?pv=N（1〜18、101・104・118・218）で切り替える。無指定なら 118（作戦卓）、0 なら前の画面
// 選んでもらったら、その1つだけを残して、この切り替えの仕組みは消す

/** 上のバー：full＝今のまま / slim＝看板なしで細く / chips＝バーをなくして地図の角に小さく / merge＝下のバーにまとめる / rail＝アイコン中心で極細 */
export type TopMode = 'full' | 'slim' | 'chips' | 'merge' | 'rail';
/** 軍・生産などのタブ：right＝右端の縦 / left＝左端の縦 / bottom＝下の横バー / float＝地図に浮かぶ丸ボタン / panel＝右の操作パネルの上 / icon＝右端の細いアイコンだけ */
export type TabMode = 'right' | 'left' | 'bottom' | 'float' | 'panel' | 'icon';
/** 戦線カード：all＝全部 / war＝戦争中だけ / toggle＝ボタンで開く / side＝左に縦並び / top＝上に細く / panel＝右パネルの中 */
export type FrontMode = 'all' | 'war' | 'toggle' | 'side' | 'top' | 'panel';
/** 州を選んだときの命令：row＝1行（今） / wrap＝2段 / stack＝右端に縦 / panel＝右パネルの中 */
export type CmdMode = 'row' | 'wrap' | 'stack' | 'panel';

export type PhoneVariant = {
  n: number;
  name: string;
  aim: string;
  top: TopMode;
  tabs: TabMode;
  fronts: FrontMode;
  cmd: CmdMode;
  /** 地図の小さな町の名前・海の名前を隠す */
  calm?: boolean;
  /** 地図の左の4つのボタン（自国へ・世界・範囲・同盟）を「…」1つにしまう */
  toolsMore?: boolean;
  big?: boolean;
  glass?: boolean;
  /** 軍・生産などを開いたときのパネル：compact＝細くする / mini＝細く短くして地図の上に浮かせる / sheet＝画面の下に横長で出す */
  drawer?: 'compact' | 'mini' | 'sheet';
  /** 一から考え直した案（HqPhoneAlt で、まったく別の画面として出す） */
  alt?: 'ring' | 'dock' | 'desk' | 'desk2';
};

export const PHONE_VARIANTS: PhoneVariant[] = [
  { n: 0, name: '今の画面', aim: '本番と同じ', top: 'full', tabs: 'right', fronts: 'all', cmd: 'row' },
  { n: 1, name: '今の形を整理', aim: '配置はそのまま。看板・平時の国・左のボタン列を減らし、命令は2段にして切れないように', top: 'slim', tabs: 'right', fronts: 'war', cmd: 'wrap', toolsMore: true },
  { n: 2, name: '地図の文字を減らす', aim: '画面の配置は今のまま。地図の小さな町の名前と海の名前を消して、地図そのものを読みやすく', top: 'full', tabs: 'right', fronts: 'all', cmd: 'row', calm: true },
  { n: 3, name: '下にタブバー', aim: 'スマホのアプリでよくある形。右端の縦タブをやめて、地図を横いっぱいに', top: 'slim', tabs: 'bottom', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 4, name: '左にタブ', aim: '左手でタブ、右手で地図。右端に何も置かず地図を広く', top: 'slim', tabs: 'left', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 5, name: '上のバーなし', aim: '上のバーをやめて、日付・停止・数字は地図の角に小さく。縦に40px広がる', top: 'chips', tabs: 'right', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 6, name: '戦線を左に縦並び', aim: '戦線カードを左の細い列にまとめて、下は命令だけにする', top: 'slim', tabs: 'right', fronts: 'side', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 7, name: '右に操作パネル固定', aim: '地図の上には何も重ねない。右のパネルに戦線・命令・タブを全部入れる', top: 'slim', tabs: 'panel', fronts: 'panel', cmd: 'panel', toolsMore: true, calm: true },
  { n: 8, name: '戦線はボタンで開く', aim: 'ふだんは戦線カードを閉じて、左下の「戦線」ボタンで開く', top: 'slim', tabs: 'right', fronts: 'toggle', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 9, name: '地図最大', aim: 'バーも列もなくして、全部を地図に浮かぶ小さなボタンにする', top: 'chips', tabs: 'float', fronts: 'toggle', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 10, name: '大きい文字とボタン', aim: '数を減らして、文字とボタンを大きく。押し間違いを減らす', top: 'slim', tabs: 'bottom', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true, big: true },
  { n: 11, name: '半透明', aim: 'バーやカードを透かして、下の地図が見えるようにする', top: 'slim', tabs: 'right', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true, glass: true },
  { n: 12, name: '下の1本にまとめる', aim: '日付・停止・タブを下の1本のバーにまとめ、上は全部地図', top: 'merge', tabs: 'bottom', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 13, name: '右手の親指に集める', aim: '命令のボタンを右端に縦に並べ、右手の親指だけで届くように', top: 'slim', tabs: 'float', fronts: 'toggle', cmd: 'stack', toolsMore: true, calm: true },
  { n: 14, name: '上に戦線・下に命令', aim: '見るもの（戦線）は上、押すもの（命令）は下に分ける', top: 'slim', tabs: 'right', fronts: 'top', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 15, name: '細いレール', aim: 'バーとタブを細くしてアイコン中心に。文字を減らして地図を広く', top: 'rail', tabs: 'icon', fronts: 'war', cmd: 'wrap', toolsMore: true, calm: true },
  { n: 16, name: '09＋細いパネル', aim: '09の形のまま、軍・生産などのパネルを細くしてボタンも小さく。地図が隠れる幅を減らす', top: 'chips', tabs: 'float', fronts: 'toggle', cmd: 'wrap', toolsMore: true, calm: true, drawer: 'compact' },
  { n: 17, name: '09＋浮かぶ小パネル', aim: '09の形のまま、パネルを細く短くして右上に浮かせる。右下の地図と命令は隠さない', top: 'chips', tabs: 'float', fronts: 'toggle', cmd: 'wrap', toolsMore: true, calm: true, drawer: 'mini' },
  { n: 18, name: '09＋パネルを下に', aim: '09の形のまま、軍・生産などのパネルを画面の下に横長で出す。上半分の地図と右の丸ボタンは隠さない', top: 'chips', tabs: 'float', fronts: 'toggle', cmd: 'wrap', toolsMore: true, calm: true, drawer: 'sheet' },
  // 一から考え直した20案のうち、実際に触って比べる3つ（番号は「100＋案の番号」）
  { n: 101, name: '指のまわりに丸メニュー', aim: '地図だけを出しておき、州を押すと指のまわりに命令が丸く並ぶ', top: 'chips', tabs: 'float', fronts: 'toggle', cmd: 'wrap', alt: 'ring' },
  { n: 104, name: '下に浮かぶドック', aim: '下に浮かぶドックで画面を切り替え、命令はその上の1本の帯に出す', top: 'chips', tabs: 'bottom', fronts: 'toggle', cmd: 'row', alt: 'dock' },
  { n: 118, name: '作戦卓', aim: '紙の地図に付箋とハンコで命令する、作戦会議の見た目', top: 'chips', tabs: 'float', fronts: 'panel', cmd: 'panel', alt: 'desk' },
  // 作戦卓の操作を見直した形：上は細い帯、命令と戦線の操作は下の1本の帯、押す所は44px以上
  { n: 218, name: '作戦卓・すっきり', aim: '作戦卓の見た目のまま、上を細い帯に、命令と戦線の操作を下の帯1本にまとめる', top: 'chips', tabs: 'float', fronts: 'panel', cmd: 'panel', alt: 'desk2' },
];

/** 何も選んでいない端末で出す形（18 作戦卓） */
export const DEFAULT_PV = 118;

function pvNumber(raw: string | null): number {
  if (raw === null || raw === '') return DEFAULT_PV;
  const n = Number(raw);
  return Number.isFinite(n) ? n : DEFAULT_PV;
}

export function readPhoneVariant(): PhoneVariant {
  let n = DEFAULT_PV;
  try {
    const q = new URLSearchParams(location.search).get('pv');
    n = pvNumber(q ?? localStorage.getItem('pv'));
    if (q !== null) localStorage.setItem('pv', String(n));
  } catch {
    // 読めないときは今の画面
  }
  return PHONE_VARIANTS.find((v) => v.n === n) ?? PHONE_VARIANTS[0];
}

// ゲーム内のメニューから画面の形を切り替える（ホーム画面に追加したアプリでも、その端末にだけ残る）
export const PHONE_PICKS: { n: number; label: string }[] = [
  { n: 118, label: '作戦卓（標準）' },
  { n: 218, label: 'すっきり（新）' },
  { n: 0, label: '前の画面' },
  { n: 101, label: '丸メニュー' },
  { n: 104, label: 'ドック' },
];

export function storedPhoneVariant(): PhoneVariant {
  let n = DEFAULT_PV;
  try {
    n = pvNumber(localStorage.getItem('pv'));
  } catch {
    // 読めないときは今の画面
  }
  return PHONE_VARIANTS.find((v) => v.n === n) ?? PHONE_VARIANTS[0];
}

export function savePhoneVariant(n: number) {
  try {
    localStorage.setItem('pv', String(n));
  } catch {
    // 保存できなくても、この場では切り替える
  }
  try {
    // アドレスに ?pv= が残っていると次に開いたときそちらが勝つので消す
    const u = new URL(location.href);
    if (u.searchParams.has('pv')) {
      u.searchParams.delete('pv');
      history.replaceState(history.state, '', u.toString());
    }
  } catch {
    // 消せなくても切り替えは効く
  }
  window.dispatchEvent(new CustomEvent('pv-change', { detail: n }));
}
