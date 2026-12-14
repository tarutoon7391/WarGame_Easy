// チャット（世界・同盟）。App がソケットから受け取り、画面のどこからでも読めるようにする
import { createContext, useContext } from 'react';
import type { ChatChannel, ChatMessage } from '../../../shared/types';

export type ChatState = {
  /** 対人戦のときだけ true（1人のゲームではチャットを出さない） */
  enabled: boolean;
  messages: ChatMessage[];
  /** 自分のプレイヤーID */
  me: string | null;
  send: (channel: ChatChannel, text: string) => void;
};

export const ChatContext = createContext<ChatState>({ enabled: false, messages: [], me: null, send: () => {} });

export function useChat(): ChatState {
  return useContext(ChatContext);
}
