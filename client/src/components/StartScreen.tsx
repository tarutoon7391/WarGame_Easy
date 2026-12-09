import { useState } from 'react';
import type { CountryId, CountryMeta } from '../../../shared/types';
import { HelpDialog } from './HelpDialog';

type Props = {
  countries: CountryMeta[];
  connected: boolean;
  llmMode: 'llm' | 'mock';
  busy: boolean;
  onStart: (id: CountryId) => void;
};

export function StartScreen({ countries, connected, llmMode, busy, onStart }: Props) {
  const [selected, setSelected] = useState<CountryId | null>(null);
  const [help, setHelp] = useState(false);
  const chosen = countries.find((c) => c.id === selected);

  return (
    <div className="start">
      <div className="start-inner">
        <div className="start-title">
          <div className="start-year">1936 — 1939</div>
          <h1>WarGame Easy</h1>
          <p className="start-sub">5か国の大戦略。1日3秒、約73分の戦い。</p>
        </div>

        <div className="country-cards">
          {countries.map((c) => (
            <button
              key={c.id}
              className={`country-card ${selected === c.id ? 'selected' : ''}`}
              onClick={() => setSelected(c.id)}
              onDoubleClick={() => connected && onStart(c.id)}
            >
              <span className="swatch" style={{ background: c.color }} />
              <span className="cc-name">{c.name}</span>
              <span className="cc-summary">{c.summary}</span>
              <span className="cc-stats">
                民需 {c.civFactories}　軍需 {c.milFactories}　師団 {c.divisions}
              </span>
            </button>
          ))}
        </div>

        <div className="start-actions">
          <button className="btn primary big" disabled={!chosen || !connected || busy} onClick={() => chosen && onStart(chosen.id)}>
            {busy ? '前のゲームを探しています…' : chosen ? `${chosen.name}で開始` : '国を選んでください'}
          </button>
          <button className="btn big" onClick={() => setHelp(true)}>
            遊び方
          </button>
        </div>
        <div className="start-foot">
          残りの4か国はAIが動かします（作戦部：{llmMode === 'llm' ? 'LLM' : 'モック'}）
        </div>
      </div>
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}
