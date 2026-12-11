import { useState } from 'react';
import type { CountryId, CountryMeta, MatchView } from '../../../shared/types';
import { CountryCard } from './title/CountryCard';
import { MinorPicker } from './title/MinorPicker';
import { AllianceToggle, SuddenDeathToggle, WorldlineToggle } from './title/SoloScreen';
import { Flag } from './Flag';

type Props = {
  match: MatchView;
  countries: CountryMeta[];
  connected: boolean;
  onPick: (id: CountryId | null) => void;
  onStart: () => void;
  /** IF世界線のON/OFF（ホストだけが変えられる） */
  onOption: (opts: { ifRoutes?: boolean; alliances?: boolean; suddenDeath?: boolean }) => void;
  onLeave: () => void;
  pushToast: (text: string, kind?: 'error' | 'info') => void;
};

/** ロビー：招待コードを見せて、国を取り合い、ホストが開始する */
export function LobbyScreen({ match, countries, connected, onPick, onStart, onOption, onLeave, pushToast }: Props) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const me = match.players.find((p) => p.id === match.you);
  const isHost = !!me?.host;
  const host = match.players.find((p) => p.host);
  const link = `${location.origin}/?code=${match.code}`;
  const waiting = match.players.filter((p) => p.connected && !p.countryId);
  const picked = match.players.filter((p) => p.countryId).length;
  const majorsList = countries.filter((c) => !c.minor);
  const pickedMajors = match.players.filter((p) => majorsList.some((c) => c.id === p.countryId)).length;
  const aiCount = majorsList.length - pickedMajors;
  // 小国：ほかの人が選んでいるもの
  const takenBy = new Map<CountryId, string>();
  for (const p of match.players) if (p.countryId && p.id !== match.you) takenBy.set(p.countryId, p.name);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`${what}をコピーしました`, 'info');
    } catch {
      pushToast('コピーできませんでした。手で選んでコピーしてください');
    }
  };

  let status: string;
  if (waiting.length) status = `${waiting.map((p) => p.name).join('・')}さんが国を選んでいます…`;
  else if (!isHost) status = `ホスト（${host?.name ?? '?'}さん）の開始を待っています`;
  else status = aiCount > 0 ? `準備OK。空いている主要国${aiCount}か国と小国はAIが動かします` : '準備OK。小国はAIが動かします';

  return (
    <div className="start-inner">
      <div className="lobby-head">
        <div>
          <div className="lobby-label">招待コード</div>
          <div className="lobby-code" title="クリックでコピー" onClick={() => copy(match.code, '招待コード')}>
            {match.code}
          </div>
        </div>
        <div className="lobby-share">
          <button className="btn" onClick={() => copy(link, '招待リンク')}>
            招待リンクをコピー
          </button>
          <span className="muted small">友達にコードかリンクを送ってください</span>
        </div>
        <div className="lobby-players">
          <div className="lobby-label">
            プレイヤー {match.players.length}/{match.maxPlayers}
          </div>
          <ul>
            {match.players.map((p) => {
              const c = countries.find((x) => x.id === p.countryId);
              return (
                <li key={p.id} className={p.connected ? '' : 'off'}>
                  {c ? (
                    <Flag id={c.id} color={c.color} name={c.name} size="sm" />
                  ) : (
                    <span className="swatch sm" style={{ background: 'transparent' }} />
                  )}
                  <span className="lp-name">
                    {p.name}
                    {p.id === match.you && <span className="muted">（あなた）</span>}
                  </span>
                  {p.host && <span className="tag">ホスト</span>}
                  {!p.connected && <span className="tag warn">切断中</span>}
                  <span className="muted small lp-country">{c ? c.name : '選択中…'}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="country-cards">
        {majorsList.map((c) => {
          const owner = match.players.find((p) => p.countryId === c.id);
          const mine = owner?.id === match.you;
          return (
            <CountryCard
              key={c.id}
              country={c}
              selected={mine}
              disabled={!!owner && !mine}
              owner={owner ? (mine ? 'あなた' : `${owner.name}さん`) : 'AI（空き）'}
              onClick={() => onPick(mine ? null : c.id)}
            />
          );
        })}
      </div>

      <MinorPicker countries={countries} selected={me?.countryId ?? null} takenBy={takenBy} onPick={onPick} />

      <div className="start-options">
        <WorldlineToggle mode={match.ifRoutes ? 'if' : 'history'} onChange={isHost ? (m) => onOption({ ifRoutes: m === 'if' }) : undefined} disabled={!isHost} />
        <AllianceToggle value={match.alliances} onChange={isHost ? (v) => onOption({ alliances: v }) : undefined} disabled={!isHost} />
        <SuddenDeathToggle value={match.suddenDeath} onChange={isHost ? (v) => onOption({ suddenDeath: v }) : undefined} disabled={!isHost} />
      </div>
      <div className="lobby-status">{status}</div>

      <div className="start-actions">
        {confirmLeave ? (
          <>
            <button className="btn big danger" onClick={onLeave}>
              本当に抜ける
            </button>
            <button className="btn big" onClick={() => setConfirmLeave(false)}>
              やめる
            </button>
          </>
        ) : (
          <button className="btn big" onClick={() => setConfirmLeave(true)}>
            ルームを抜ける
          </button>
        )}
        {isHost && (
          <button className="btn primary big" disabled={!connected || waiting.length > 0 || picked === 0} onClick={onStart}>
            ゲーム開始
          </button>
        )}
      </div>
    </div>
  );
}
