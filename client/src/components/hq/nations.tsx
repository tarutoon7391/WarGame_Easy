// 主要国ごとの操作画面の見た目（看板の文字・紋章・書体・色）。小国はいつもの「参謀本部」のまま
// 色や枠の中身は nations.css の .nat-XXX にまとめている
import type { CountryId } from '../../../../shared/types';
import '@fontsource/cinzel/700.css';
import '@fontsource/stardos-stencil/700.css';
import '@fontsource/dela-gothic-one/400.css';
import '@fontsource/unifrakturmaguntia/400.css';
import '@fontsource/poiret-one/400.css';
import '@fontsource/yuji-syuku/400.css';

type Nation = {
  /** 看板の日本語（PC） */
  name: string;
  /** スマホの看板（短め） */
  short: string;
  /** 看板の下の小さな横文字 */
  sub: string;
};

export const NATIONS: Partial<Record<CountryId, Nation>> = {
  GER: { name: '国防軍最高司令部', short: '最高司令部', sub: 'Oberkommando der Wehrmacht' },
  SOV: { name: '赤軍最高司令部', short: '最高司令部', sub: 'СТАВКА ВЕРХОВНОГО ГЛАВНОКОМАНДОВАНИЯ' },
  ENG: { name: '帝国参謀本部', short: '帝国参謀本部', sub: 'IMPERIAL GENERAL STAFF' },
  FRA: { name: '最高司令部', short: '最高司令部', sub: 'GRAND QUARTIER GÉNÉRAL' },
  ITA: { name: '最高司令部', short: '最高司令部', sub: 'COMANDO SUPREMO' },
  JAP: { name: '大本営', short: '大本営', sub: '陸海軍統帥部' },
  USA: { name: '統合参謀本部', short: '統合参謀本部', sub: 'JOINT CHIEFS OF STAFF' },
  CHI: { name: '軍事委員会', short: '軍事委員会', sub: 'NATIONAL MILITARY COUNCIL' },
};

/** 一番上の外枠に付けるクラス（主要国だけ） */
export function natClass(me: CountryId): string {
  return NATIONS[me] ? `nat nat-${me}` : '';
}

/** 看板の左に置く小さな紋章（国旗とは別の、軍の印） */
export function Emblem({ id }: { id: CountryId }) {
  const common = { className: 'hq-emblem', viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  switch (id) {
    case 'GER': // 鉄十字の形（十字の腕が外へ広がる）
      return (
        <svg {...common}>
          <path d="M9 2h6l-1 7 7-1v6l-7-1 1 7H9l1-7-7 1V8l7 1z" fill="#111" stroke="#e8e8e8" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'SOV': // 赤い星
      return (
        <svg {...common}>
          <path d="M12 1.8l2.9 6.9 7.4.6-5.6 4.9 1.7 7.3L12 17.6l-6.4 3.9 1.7-7.3-5.6-4.9 7.4-.6z" fill="#d8322a" stroke="#f3d27a" strokeWidth="0.9" />
        </svg>
      );
    case 'ENG': // 三重の輪（円章）
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10.5" fill="#1f3c7a" stroke="#d9c58a" strokeWidth="0.8" />
          <circle cx="12" cy="12" r="7" fill="#f1ede0" />
          <circle cx="12" cy="12" r="3.6" fill="#b8282e" />
        </svg>
      );
    case 'FRA': // 三色の円章（外が赤）
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10.5" fill="#c8303a" stroke="#e8d49a" strokeWidth="0.8" />
          <circle cx="12" cy="12" r="7" fill="#f3f0e6" />
          <circle cx="12" cy="12" r="3.6" fill="#22408a" />
        </svg>
      );
    case 'ITA': // 月桂樹の輪と星
      return (
        <svg {...common}>
          <path d="M6 19C2.5 15 2.6 8.4 7 4.6M18 19c3.5-4 3.4-10.6-1-14.4" fill="none" stroke="#2f5a3a" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2.2 1.3" />
          <path d="M12 6.2l1.6 3.6 3.9.4-2.9 2.6.8 3.9L12 14.7l-3.4 2 .8-3.9-2.9-2.6 3.9-.4z" fill="#b8282e" />
        </svg>
      );
    case 'JAP': // 朱の角印「統帥」
      return (
        <svg {...common}>
          <rect x="2" y="2" width="20" height="20" rx="2.5" fill="#c23a2b" />
          <rect x="4" y="4" width="16" height="16" rx="1" fill="none" stroke="#f6efe0" strokeWidth="1" />
          <text x="12" y="16.2" textAnchor="middle" fontSize="11" fill="#f6efe0" style={{ fontFamily: "'Yuji Syuku', serif" }}>
            帥
          </text>
        </svg>
      );
    case 'USA': // 丸に白い星
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10.5" fill="#1f2f56" stroke="#d6c79a" strokeWidth="0.8" />
          <path d="M12 3.6l2.3 5.5 5.9.4-4.5 3.9 1.4 5.8L12 16.1l-5.1 3.1 1.4-5.8-4.5-3.9 5.9-.4z" fill="#f4f1e8" />
        </svg>
      );
    case 'CHI': // 梅の花
      return (
        <svg {...common}>
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx="12" cy="6.4" r="4.2" fill="#d9a441" transform={`rotate(${a} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="3.2" fill="#7a1d16" />
        </svg>
      );
    default:
      return null;
  }
}
