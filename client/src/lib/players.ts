// ルームの参加者（だれがどの国を動かしているか）を画面のどこからでも読めるようにする
import { createContext, useContext } from 'react';
import type { CountryId, PlayerInfo } from '../../../shared/types';

export const PlayersContext = createContext<PlayerInfo[]>([]);

export function usePlayers(): PlayerInfo[] {
  return useContext(PlayersContext);
}

export function playerOf(players: PlayerInfo[], countryId: CountryId): PlayerInfo | undefined {
  return players.find((p) => p.countryId === countryId);
}
