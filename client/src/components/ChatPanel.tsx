// 対人戦のチャット。世界（全員）と同盟（同じ同盟の人だけ）の2つ。PC は右下に開く小窓、スマホは右のタブの引き出し
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MATCH_SETTINGS } from '../../../shared/constants';
import type { ChatChannel, ChatMessage, CountryId, GameView } from '../../../shared/types';
import { useChat } from '../lib/chat';
import { Icon } from './Icon';

type Props = { view: GameView; me: CountryId; phone?: boolean; onClose?: () => void };

/** まだ読んでいない数（チャンネルごと）。開いている間に届いたものは読んだことにする */
export function useUnread(open: boolean): { all: number; ally: number; total: number; markRead: () => void } {
  const { messages, me } = useChat();
  const [seen, setSeen] = useState(0);
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  useEffect(() => {
    if (open) setSeen(lastId);
  }, [open, lastId]);
  const unread = messages.filter((m) => m.id > seen && m.from !== me);
  const all = unread.filter((m) => m.channel === 'all').length;
  const ally = unread.length - all;
  return { all, ally, total: unread.length, markRead: () => setSeen(lastId) };
}

function Line({ view, m, mine }: { view: GameView; m: ChatMessage; mine: boolean }) {
  const c = m.countryId ? view.countries[m.countryId] : null;
  return (
    <div className={`chat-line ${mine ? 'mine' : ''}`}>
      <span className="chat-who">
        {c && <span className="swatch sm" style={{ background: c.color }} />}
        {m.name}
        {c && <span className="muted">（{c.name}）</span>}
      </span>
      <span className="chat-text">{m.text}</span>
    </div>
  );
}

/** チャットの中身（チャンネルの切り替え・メッセージ・入力欄） */
export function ChatBody({ view, me, phone, onClose }: Props) {
  const { messages, me: myId, send } = useChat();
  const hasAlly = !!view.countries[me]?.faction;
  const [channel, setChannel] = useState<ChatChannel>('all');
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const shown = messages.filter((m) => m.channel === channel);
  const otherUnread = useOtherUnread(channel);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown.length, channel]);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    send(channel, t);
    setText('');
  };
  const tab = (ch: ChatChannel, label: string, disabled = false) => (
    <button
      className={`${phone ? 'ph-btn wide seg' : 'btn sm seg'} ${channel === ch ? 'sel' : ''}`}
      aria-pressed={channel === ch}
      disabled={disabled}
      onClick={() => setChannel(ch)}
    >
      {label}
      {otherUnread[ch] > 0 && channel !== ch && <span className="chat-dot">{otherUnread[ch]}</span>}
    </button>
  );
  return (
    <div className={`chat-body ${phone ? 'phone' : ''}`}>
      <div className={phone ? 'ph-head ph-seg' : 'chat-head'}>
        {tab('all', '世界')}
        {tab('ally', '同盟', !hasAlly)}
        {onClose && (
          <button className={phone ? 'ph-btn' : 'btn sm'} onClick={onClose} aria-label="チャットを閉じる">
            ✕
          </button>
        )}
      </div>
      <div className="chat-list" ref={listRef}>
        {shown.length === 0 ? (
          <div className="muted small">{channel === 'all' ? '全員に届きます。' : '同じ同盟の人だけに届きます。'}</div>
        ) : (
          shown.map((m) => <Line key={m.id} view={view} m={m} mine={m.from === myId} />)
        )}
      </div>
      {channel === 'ally' && !hasAlly ? (
        <div className="muted small">同盟を結ぶと使えます。</div>
      ) : (
        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            value={text}
            maxLength={MATCH_SETTINGS.CHAT_MAX}
            placeholder={channel === 'all' ? '世界へ' : '同盟へ'}
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <button type="submit" className={phone ? 'ph-btn primary' : 'btn sm primary'} disabled={!text.trim()}>
            送る
          </button>
        </form>
      )}
    </div>
  );
}

/** 見ていないほうのチャンネルの未読数（チャンネルを開いたら読んだことにする） */
function useOtherUnread(channel: ChatChannel): Record<ChatChannel, number> {
  const { messages, me } = useChat();
  const [seen, setSeen] = useState<Record<ChatChannel, number>>({ all: 0, ally: 0 });
  const last = (ch: ChatChannel) => {
    const list = messages.filter((m) => m.channel === ch);
    return list.length ? list[list.length - 1].id : 0;
  };
  const lastCur = last(channel);
  useEffect(() => {
    setSeen((s) => (s[channel] === lastCur ? s : { ...s, [channel]: lastCur }));
  }, [channel, lastCur]);
  const count = (ch: ChatChannel) => messages.filter((m) => m.channel === ch && m.id > seen[ch] && m.from !== me).length;
  return { all: count('all'), ally: count('ally') };
}

/** PC：地図の右下に出すボタンと小窓。対人戦のときだけ */
export function ChatDock({ view, me }: { view: GameView; me: CountryId }) {
  const { enabled, messages } = useChat();
  const [open, setOpen] = useState(false);
  const unread = useUnread(open);
  if (!enabled) return null;
  const last = messages[messages.length - 1];
  return (
    <div className={`chat-dock ${open ? 'open' : ''}`}>
      {open ? (
        <ChatBody view={view} me={me} onClose={() => setOpen(false)} />
      ) : (
        <button className="btn chat-open" onClick={() => setOpen(true)} title="チャット">
          <Icon name="chat" decorative />
          <span>チャット</span>
          {unread.total > 0 && <span className="chat-dot">{unread.total}</span>}
          {unread.total > 0 && last && <span className="chat-peek">{last.name}：{last.text}</span>}
        </button>
      )}
    </div>
  );
}
