import type { CountryId } from '../../../shared/types';
import { playerOf, usePlayers } from '../lib/players';

/** その国を動かしている人の名前（人間なら）。AI の国・1人で遊んでいるときは出さない */
export function PlayerTag({ countryId }: { countryId: CountryId }) {
  const players = usePlayers();
  if (players.length <= 1) return null;
  const p = playerOf(players, countryId);
  if (!p) return <span className="ptag ai">AI</span>;
  return (
    <span className={`ptag ${p.connected ? '' : 'off'}`} title={p.connected ? undefined : '切断中'}>
      {p.name}
      {!p.connected && '（切断中）'}
    </span>
  );
}
