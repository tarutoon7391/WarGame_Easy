import type { CountryId } from '../../../shared/types';
import { playerOf, usePlayers } from '../lib/players';

/**
 * その国を動かしている人の名前（人間なら）。AI の国・1人で遊んでいるときは出さない。
 * humanOnly のときは AI の国に何も出さない（小国の一覧などで「AI」が並ばないように）
 */
export function PlayerTag({ countryId, humanOnly = false }: { countryId: CountryId; humanOnly?: boolean }) {
  const players = usePlayers();
  if (players.length <= 1) return null;
  const p = playerOf(players, countryId);
  if (!p) return humanOnly ? null : <span className="ptag ai">AI</span>;
  return (
    <span className={`ptag human ${p.connected ? '' : 'off'}`} title={p.connected ? `${p.name}さんが動かしています` : '切断中'}>
      <span className="ptag-mark" aria-hidden="true">
        ●
      </span>
      {p.name}
      {!p.connected && '（切断中）'}
    </span>
  );
}
