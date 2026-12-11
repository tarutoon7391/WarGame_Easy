import type { Command, CountryId } from '../../../shared/types';

/** tick の中で起きた「大きい出来事」。LLM作戦部を呼ぶきっかけに使う */
export type GameEvent =
  | { kind: 'declarationReceived'; country: CountryId; from: CountryId }
  | { kind: 'warStarted'; country: CountryId; enemy: CountryId }
  | { kind: 'capitalNeighborLost'; country: CountryId; stateId: string }
  | { kind: 'allianceProposal'; country: CountryId; from: CountryId }
  | { kind: 'allianceExitNotice'; country: CountryId; from: CountryId }
  | { kind: 'capitulated'; country: CountryId };

export type RejectedCommand = { command: Command; reason: string };

export type TickContext = {
  events: GameEvent[];
  rejected: RejectedCommand[];
};

export function newContext(): TickContext {
  return { events: [], rejected: [] };
}
