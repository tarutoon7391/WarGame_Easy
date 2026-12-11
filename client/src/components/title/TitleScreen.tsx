import type { CountryId } from '../../../../shared/types';
import { Flag } from '../Flag';
import { Silhouette } from './Silhouette';

type Props = {
  connected: boolean;
  llmMode: 'llm' | 'mock';
  onSolo: () => void;
  onOnline: () => void;
  onHelp: () => void;
};

/** 背景に並べる主要8か国。色は題名の画面だけのもの（地図の色とは別） */
const BANDS: { id: CountryId; name: string; color: string }[] = [
  { id: 'GER', name: 'ドイツ', color: '#4a525e' },
  { id: 'SOV', name: 'ソ連', color: '#b3261e' },
  { id: 'ENG', name: 'イギリス', color: '#8a4b2a' },
  { id: 'FRA', name: 'フランス', color: '#2752b8' },
  { id: 'JAP', name: '日本', color: '#8f8672' },
  { id: 'ITA', name: 'イタリア', color: '#2f7d42' },
  { id: 'USA', name: 'アメリカ', color: '#17756c' },
  { id: 'CHI', name: '中華民国', color: '#a8862e' },
];

/** 最初の画面：8か国の色の帯（国旗と国の形）の上に、題名とメニュー */
export function TitleScreen({ connected, llmMode, onSolo, onOnline, onHelp }: Props) {
  return (
    <>
      <div className="title-bands">
        {BANDS.map((b) => (
          <div key={b.id} className="title-band" style={{ background: b.color }}>
            <Flag id={b.id} name={b.name} size="lg" />
            <Silhouette id={b.id} name={b.name} />
          </div>
        ))}
      </div>
      <div className="start-inner narrow title-panel">
        <div className="start-title">
          <div className="start-year">1936 — 1939</div>
          <h1>WarGame Easy</h1>
          <p className="start-sub">主要8か国と世界の小国。1日3秒、約73分の戦い。</p>
        </div>
        <div className="title-menu">
          <button className="btn big primary" disabled={!connected} onClick={onSolo}>
            1人で遊ぶ
          </button>
          <button className="btn big" disabled={!connected} onClick={onOnline}>
            みんなで遊ぶ
          </button>
          <button className="btn big" onClick={onHelp}>
            遊び方
          </button>
        </div>
        <div className="start-foot">AIの作戦部：{llmMode === 'llm' ? 'LLM' : 'モック'}</div>
      </div>
    </>
  );
}
