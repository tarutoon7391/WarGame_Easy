import { useState } from 'react';
import type { CountryId, CountryMeta } from '../../../../shared/types';
import { CountryCard } from './CountryCard';

type Props = {
  countries: CountryMeta[];
  connected: boolean;
  busy: boolean;
  onStart: (id: CountryId, ifRoutes: boolean) => void;
  onBack: () => void;
};

const IF_KEY = 'wargame-easy:if-routes';

/** IF世界線を使うかどうかの切り替え（1人用の画面とロビーで使う） */
export function WorldlineToggle({ value, onChange, disabled }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={`wl-toggle ${disabled ? 'readonly' : ''}`}>
      <div className="wl-toggle-btns" role="group" aria-label="世界線">
        <button className={`btn ${value ? 'toggle on' : ''}`} disabled={disabled && !value} onClick={() => onChange?.(true)}>
          IF世界線
        </button>
        <button className={`btn ${!value ? 'toggle on' : ''}`} disabled={disabled && value} onClick={() => onChange?.(false)}>
          史実モード
        </button>
      </div>
      <span className="muted small">
        {value
          ? 'AIの国が、ゲームごとに史実と違う道を選ぶことがあります（独ソ提携・日本の南進など）。何が起きるかはお楽しみ。'
          : 'AIの国は史実どおりに動きます。'}
      </span>
    </div>
  );
}

/** 1人で遊ぶ：国を選んですぐ開始（残りの主要国と小国は AI） */
export function SoloScreen({ countries, connected, busy, onStart, onBack }: Props) {
  const [selected, setSelected] = useState<CountryId | null>(null);
  // IF世界線：最初はON。選んだ設定は次に開いたときも覚えておく
  const [ifRoutes, setIfRoutesState] = useState(() => localStorage.getItem(IF_KEY) !== '0');
  const setIfRoutes = (v: boolean) => {
    setIfRoutesState(v);
    localStorage.setItem(IF_KEY, v ? '1' : '0');
  };
  const chosen = countries.find((c) => c.id === selected);
  return (
    <div className="start-inner">
      <div className="screen-head">
        <h2>1人で遊ぶ</h2>
        <p className="start-sub">動かす国を選んでください。残りの6か国と世界の小国はAIが動かします。</p>
      </div>
      <div className="country-cards">
        {countries.map((c) => (
          <CountryCard
            key={c.id}
            country={c}
            selected={selected === c.id}
            onClick={() => setSelected(c.id)}
            onDoubleClick={() => connected && !busy && onStart(c.id, ifRoutes)}
          />
        ))}
      </div>
      <div className="start-bottom">
        <WorldlineToggle value={ifRoutes} onChange={setIfRoutes} />
        <div className="start-actions">
        <button className="btn big" onClick={onBack}>
          戻る
        </button>
        <button className="btn primary big" disabled={!chosen || !connected || busy} onClick={() => chosen && onStart(chosen.id, ifRoutes)}>
          {busy ? '準備しています…' : chosen ? `${chosen.name}で開始` : '国を選んでください'}
        </button>
        </div>
      </div>
    </div>
  );
}
