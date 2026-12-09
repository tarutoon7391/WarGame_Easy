type Props = {
  connected: boolean;
  llmMode: 'llm' | 'mock';
  onSolo: () => void;
  onOnline: () => void;
  onHelp: () => void;
};

/** 最初の画面：題名とメニューだけ */
export function TitleScreen({ connected, llmMode, onSolo, onOnline, onHelp }: Props) {
  return (
    <div className="start-inner narrow">
      <div className="start-title">
        <div className="start-year">1936 — 1939</div>
        <h1>WarGame Easy</h1>
        <p className="start-sub">主要7か国と世界の小国。1日3秒、約73分の戦い。</p>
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
  );
}
