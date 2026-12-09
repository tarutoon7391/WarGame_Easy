import type { GameView } from '../../../shared/types';
import { usePlayers } from '../lib/players';
import { Flag } from './Flag';

/** 上のバー：いっしょに遊んでいる人（1人で遊んでいるときは出さない） */
export function PlayersBadge({ view }: { view: GameView }) {
  const players = usePlayers();
  if (players.length <= 1) return null;
  const off = players.filter((p) => !p.connected).length;
  return (
    <div className="players-badge" tabIndex={0}>
      <span className={`pb-dot ${off ? 'warn' : ''}`} />
      プレイヤー {players.length}人
      <div className="players-pop">
        {players.map((p) => {
          const c = p.countryId ? view.countries[p.countryId] : null;
          return (
            <div key={p.id} className={`pp-row ${p.connected ? '' : 'off'}`}>
              <Flag id={p.countryId} color={c?.color} name={c?.name} size="sm" />
              <span className="pp-name">{p.name}</span>
              <span className="muted small">{c?.name}</span>
              {p.host && <span className="tag">ホスト</span>}
              {!p.connected && <span className="tag warn">切断中</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
