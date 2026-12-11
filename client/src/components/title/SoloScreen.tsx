import { useState } from 'react';
import type { CountryId, CountryMeta, RouteInfo } from '../../../../shared/types';
import { CountryCard } from './CountryCard';
import { MinorPicker } from './MinorPicker';

type Props = {
  countries: CountryMeta[];
  /** IF世界線の道の一覧（「自分で決める」で使う） */
  routes: RouteInfo[];
  connected: boolean;
  busy: boolean;
  /** routes は「自分で決める」のときだけ（国 → 道のID か 'historical'。書いていない国はくじ） */
  onStart: (id: CountryId, ifRoutes: boolean, routes: Record<CountryId, string> | undefined, alliances: boolean, suddenDeath: boolean) => void;
  onBack: () => void;
};

const IF_KEY = 'wargame-easy:if-routes';
const ALLY_KEY = 'wargame-easy:alliances';
const SD_KEY = 'wargame-easy:sudden-death';

/** 通常（1939年末で勝利点）／サドンデスの切り替え（1人用の画面とロビーで使う） */
export function SuddenDeathToggle({ value, onChange, disabled }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={`wl-toggle ${disabled ? 'readonly' : ''}`}>
      <div className="wl-toggle-btns" role="group" aria-label="終わり方">
        <button className={`btn ${!value ? 'toggle on' : ''}`} disabled={disabled && value} onClick={() => onChange?.(false)}>
          1939年まで
        </button>
        <button className={`btn ${value ? 'toggle on' : ''}`} disabled={disabled && !value} onClick={() => onChange?.(true)}>
          サドンデス
        </button>
      </div>
      <span className="muted small">
        {value
          ? '1939年が終わっても続き、主要国が1つの陣営だけになるまで戦います。1940年からは全員が敵です。'
          : '1939年12月31日に、勝利点がいちばん多い国の勝ち。'}
      </span>
    </div>
  );
}

/** 同盟あり／なしの切り替え（1人用の画面とロビーで使う） */
export function AllianceToggle({ value, onChange, disabled }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={`wl-toggle ${disabled ? 'readonly' : ''}`}>
      <div className="wl-toggle-btns" role="group" aria-label="同盟">
        <button className={`btn ${value ? 'toggle on' : ''}`} disabled={disabled && !value} onClick={() => onChange?.(true)}>
          同盟あり
        </button>
        <button className={`btn ${!value ? 'toggle on' : ''}`} disabled={disabled && value} onClick={() => onChange?.(false)}>
          同盟なし
        </button>
      </div>
      <span className="muted small">
        {value ? '同盟を結べます（英仏・独日など、AIも史実どおりに組みます）。' : 'どの国も同盟を結べません。すべての国が1国だけで戦います。'}
      </span>
    </div>
  );
}
const CUSTOM_KEY = 'wargame-easy:custom-routes';

export type WorldMode = 'if' | 'history' | 'custom';

const MODE_TEXT: Record<WorldMode, string> = {
  if: 'AIの国が、ゲームごとに史実と違う道を選ぶことがあります（独ソ提携・日本の南進など）。何が起きるかはお楽しみ。',
  history: 'AIの国は史実どおりに動きます。',
  custom: 'AIの国がたどる道を、国ごとに自分で決めます（下で選ぶ。「おまかせ」はくじ）。',
};

/** IF世界線／史実モード（／自分で決める）の切り替え。1人用の画面とロビーで使う */
export function WorldlineToggle({
  mode,
  onChange,
  disabled,
  allowCustom,
}: {
  mode: WorldMode;
  onChange?: (m: WorldMode) => void;
  disabled?: boolean;
  allowCustom?: boolean;
}) {
  const modes: { id: WorldMode; label: string }[] = [
    { id: 'if', label: 'IF世界線' },
    { id: 'history', label: '史実モード' },
  ];
  if (allowCustom) modes.push({ id: 'custom', label: '自分で決める' });
  return (
    <div className={`wl-toggle ${disabled ? 'readonly' : ''}`}>
      <div className="wl-toggle-btns" role="group" aria-label="世界線">
        {modes.map((m) => (
          <button key={m.id} className={`btn ${mode === m.id ? 'toggle on' : ''}`} disabled={disabled && mode !== m.id} onClick={() => onChange?.(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <span className="muted small">{MODE_TEXT[mode]}</span>
    </div>
  );
}

function loadCustom(): Record<CountryId, string> {
  try {
    const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** 1人で遊ぶ：国を選んですぐ開始（残りの主要国と小国は AI） */
export function SoloScreen({ countries, routes, connected, busy, onStart, onBack }: Props) {
  const [selected, setSelected] = useState<CountryId | null>(null);
  // 世界線の決め方：最初はIF世界線。選んだ設定は次に開いたときも覚えておく
  const [mode, setModeState] = useState<WorldMode>(() => {
    const v = localStorage.getItem(IF_KEY);
    return v === '0' ? 'history' : v === 'custom' ? 'custom' : 'if';
  });
  const setMode = (m: WorldMode) => {
    setModeState(m);
    localStorage.setItem(IF_KEY, m === 'history' ? '0' : m === 'custom' ? 'custom' : '1');
  };
  const [custom, setCustomState] = useState<Record<CountryId, string>>(loadCustom);
  const setCustom = (c: CountryId, v: string) => {
    const next = { ...custom, [c]: v };
    setCustomState(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
  };
  const [alliances, setAlliancesState] = useState(() => localStorage.getItem(ALLY_KEY) !== '0');
  const setAlliances = (v: boolean) => {
    setAlliancesState(v);
    localStorage.setItem(ALLY_KEY, v ? '1' : '0');
  };
  const [sudden, setSuddenState] = useState(() => localStorage.getItem(SD_KEY) === '1');
  const setSudden = (v: boolean) => {
    setSuddenState(v);
    localStorage.setItem(SD_KEY, v ? '1' : '0');
  };
  const chosen = countries.find((c) => c.id === selected);
  const majors = countries.filter((c) => !c.minor);
  const start = (id: CountryId) => {
    if (mode !== 'custom') return onStart(id, mode === 'if', undefined, alliances, sudden);
    // 「おまかせ」と自分の国は送らない（サーバーがくじで決める／人間の国には道がない）
    const fixed: Record<CountryId, string> = {};
    for (const c of majors) if (c.id !== id && custom[c.id] && custom[c.id] !== 'random') fixed[c.id] = custom[c.id];
    onStart(id, true, fixed, alliances, sudden);
  };
  return (
    <div className="start-inner">
      <div className="screen-head">
        <h2>1人で遊ぶ</h2>
        <p className="start-sub">動かす国を選んでください。主要国でも小国でも選べます。残りの国はAIが動かします。</p>
      </div>
      <div className="country-cards">
        {majors.map((c) => (
          <CountryCard key={c.id} country={c} selected={selected === c.id} onClick={() => setSelected(c.id)} onDoubleClick={() => connected && !busy && start(c.id)} />
        ))}
      </div>
      <MinorPicker countries={countries} selected={selected} onPick={(id) => setSelected(id)} />
      {mode === 'custom' && (
        <div className="route-picks">
          {majors.map((c) => {
            const mine = c.id === selected;
            const list = routes.filter((r) => r.country === c.id);
            const value = mine ? 'self' : (custom[c.id] ?? 'random');
            const picked = list.find((r) => r.id === value);
            return (
              <label key={c.id} className={`route-pick ${mine ? 'mine' : ''}`} title={picked ? picked.summary : undefined}>
                <span className="route-pick-name">{c.name}</span>
                <select value={value} disabled={mine} onChange={(e) => setCustom(c.id, e.target.value)}>
                  {mine && <option value="self">あなた</option>}
                  <option value="random">おまかせ</option>
                  <option value="historical">史実どおり</option>
                  {list.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      )}
      <div className="start-bottom">
        <div className="start-options">
          <WorldlineToggle mode={mode} onChange={setMode} allowCustom />
          <AllianceToggle value={alliances} onChange={setAlliances} />
          <SuddenDeathToggle value={sudden} onChange={setSudden} />
        </div>
        <div className="start-actions">
          <button className="btn big" onClick={onBack}>
            戻る
          </button>
          <button className="btn primary big" disabled={!chosen || !connected || busy} onClick={() => chosen && start(chosen.id)}>
            {busy ? '準備しています…' : chosen ? `${chosen.name}で開始` : '国を選んでください'}
          </button>
        </div>
      </div>
    </div>
  );
}
