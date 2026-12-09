import { useState } from 'react';
import type { CountryId, CountryMeta } from '../../../../shared/types';
import { CountryCard } from './CountryCard';

type Props = {
  countries: CountryMeta[];
  connected: boolean;
  busy: boolean;
  onStart: (id: CountryId) => void;
  onBack: () => void;
};

/** 1人で遊ぶ：国を選んですぐ開始（残りの主要国と小国は AI） */
export function SoloScreen({ countries, connected, busy, onStart, onBack }: Props) {
  const [selected, setSelected] = useState<CountryId | null>(null);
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
            onDoubleClick={() => connected && !busy && onStart(c.id)}
          />
        ))}
      </div>
      <div className="start-actions">
        <button className="btn big" onClick={onBack}>
          戻る
        </button>
        <button className="btn primary big" disabled={!chosen || !connected || busy} onClick={() => chosen && onStart(chosen.id)}>
          {busy ? '準備しています…' : chosen ? `${chosen.name}で開始` : '国を選んでください'}
        </button>
      </div>
    </div>
  );
}
