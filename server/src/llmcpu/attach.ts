// LLM CPU国を部屋（Match と Room）につなぐ。index.ts からはこれを呼ぶだけ
import type { ChatChannel, ChatMessage, CountryId } from '../../../shared/types';
import type { Match } from '../match';
import type { Room } from '../room';
import type { LlmCpuConfig } from './config';
import { LlmCpuController } from './controller';

export function attachLlmCpu(
  config: LlmCpuConfig,
  match: Match,
  room: Room,
  /** チャットを部屋の人に届ける（to が null なら全員） */
  deliver: (r: { msg: ChatMessage; to: string[] | null }) => void,
): LlmCpuController | null {
  if (!config.enabled) return null;
  const controller = new LlmCpuController(config, {
    getState: () => room.state,
    postChat: (countryId: CountryId, channel: ChatChannel, text: string) => {
      const r = match.postCpuChat(countryId, channel, text);
      if (r) deliver(r);
    },
    chatLog: () => match.allChat(),
    revertToTemplate: (countryId) => room.staff.adopt(countryId),
  });
  // テンプレの一言は出さない（参謀の一言だけを出す）
  room.staff.muteStatements = (id) => controller.countries().includes(id);
  const ids = controller.countries();
  console.log(`[LLM CPU] ルーム ${match.code}: ${ids.length ? ids.join(',') : 'なし'}`);
  return controller;
}
