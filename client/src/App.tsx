import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatChannel, ChatMessage, Command, CountryId, CountryMeta, GameView, MatchView, RouteInfo, StaticData } from '../../shared/types';
import { MATCH_SETTINGS } from '../../shared/constants';
import { GameScreen } from './components/GameScreen';
import { HelpDialog } from './components/HelpDialog';
import { LobbyScreen } from './components/LobbyScreen';
import { OnlineScreen } from './components/title/OnlineScreen';
import { SoloScreen } from './components/title/SoloScreen';
import { TitleScreen } from './components/title/TitleScreen';
import { ChatContext, type ChatState } from './lib/chat';
import { PlayersContext } from './lib/players';
import { shareView } from './lib/share';
import { socket } from './socket';

const SAVE_KEY = 'wargame-easy:session';
const NAME_KEY = 'wargame-easy:name';

type Game = { roomId: string; countryId: CountryId; static: StaticData };
type Menu = 'title' | 'solo' | 'online';
export type Toast = { id: number; text: string; kind: 'error' | 'info' };

/** 招待リンク（/?code=XXXXX）から来たときのコード */
function codeFromUrl(): string {
  const code = new URLSearchParams(location.search).get('code') ?? '';
  if (code) history.replaceState(null, '', location.pathname);
  return code.toUpperCase();
}

export function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [countries, setCountries] = useState<CountryMeta[]>([]);
  const [llmMode, setLlmMode] = useState<'llm' | 'mock'>('mock');
  const [routeList, setRouteList] = useState<RouteInfo[]>([]);
  const [initialCode] = useState(codeFromUrl);
  const [menu, setMenu] = useState<Menu>(initialCode ? 'online' : 'title');
  const [help, setHelp] = useState(false);
  const [name, setNameState] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [match, setMatch] = useState<MatchView | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [view, setView] = useState<GameView | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(0);
  const toastId = useRef(0);
  const [chat, setChat] = useState<ChatMessage[]>([]);

  const pushToast = useCallback((text: string, kind: 'error' | 'info' = 'error') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'info' ? 2500 : 3500);
  }, []);

  const setName = (v: string) => {
    setNameState(v);
    localStorage.setItem(NAME_KEY, v);
  };

  const resetToTitle = useCallback(() => {
    setChat([]);
    setMatch(null);
    setGame(null);
    setView(null);
    setBusy(false);
  }, []);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      // 前のゲーム（ロビー）が残っていれば続きから
      const saved = localStorage.getItem(SAVE_KEY);
      if (!saved) return;
      try {
        const { code, token } = JSON.parse(saved);
        if (typeof code !== 'string' || typeof token !== 'string') throw new Error('old format');
        setBusy(true);
        socket.emit('resumeGame', { code, token });
      } catch {
        localStorage.removeItem(SAVE_KEY);
      }
    };
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('welcome', (data) => {
      setCountries(data.countries);
      setLlmMode(data.llmMode);
      setRouteList(data.routes ?? []);
    });
    socket.on('session', (data) => {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ code: data.code, token: data.token }));
    });
    socket.on('match', (m) => {
      setBusy(false);
      setMatch(m);
    });
    socket.on('joined', (data) => {
      setBusy(false);
      setGame(data);
    });
    socket.on('state', (v) => {
      setView((prev) => shareView(prev, v));
      // 状態が届いた時点で、それまでに送った命令は処理済み
      setPending(0);
    });
    socket.on('commandRejected', (data) => pushToast(data.reason));
    socket.on('chat', (msg) => setChat((list) => [...list.filter((m) => m.id !== msg.id), msg].slice(-MATCH_SETTINGS.CHAT_KEEP)));
    socket.on('chatHistory', (msgs) => setChat(msgs.slice(-MATCH_SETTINGS.CHAT_KEEP)));
    socket.on('notice', (data) => {
      setBusy(false);
      pushToast(data.text, data.kind);
    });
    socket.on('errorMessage', (data) => {
      if (!data.keepSave) localStorage.removeItem(SAVE_KEY);
      resetToTitle();
      if (data.message) pushToast(data.message);
    });
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      for (const ev of ['welcome', 'session', 'match', 'joined', 'state', 'commandRejected', 'notice', 'errorMessage', 'chat', 'chatHistory'] as const) socket.off(ev);
    };
  }, [pushToast, resetToTitle]);

  const startSolo = (countryId: CountryId, ifRoutes: boolean, routes: Record<CountryId, string> | undefined, alliances: boolean, suddenDeath: boolean) => {
    setBusy(true);
    setView(null);
    socket.emit('startGame', { countryId, name, ifRoutes, routes, alliances, suddenDeath });
  };

  const leave = (back: Menu = 'title') => {
    socket.emit('leaveGame');
    localStorage.removeItem(SAVE_KEY);
    resetToTitle();
    setMenu(back);
  };

  const sendCommand = useCallback((cmd: Command) => {
    setPending((n) => n + 1);
    socket.emit('command', cmd);
  }, []);

  const players = match?.players ?? [];
  const chatState: ChatState = {
    enabled: players.length > 1,
    messages: chat,
    me: match?.you ?? null,
    send: (channel: ChatChannel, text: string) => socket.emit('chat', { channel, text }),
  };

  // 参戦の確認・戦争の提案が届いたら知らせる（外交の画面で答える）
  const seenAsks = useRef(new Set<string>());
  useEffect(() => {
    if (!view || !game) return;
    const me = game.countryId;
    const name = (c: CountryId) => view.countries[c]?.name ?? c;
    for (const r of view.joinRequests ?? []) {
      if (r.country !== me || seenAsks.current.has(r.id)) continue;
      seenAsks.current.add(r.id);
      pushToast(`${name(r.ally)}が${name(r.enemy)}と開戦しました。参戦するか、外交で選んでください`, 'info');
    }
    for (const p of view.warPacts ?? []) {
      if (p.to !== me || p.agreed || seenAsks.current.has(p.id)) continue;
      seenAsks.current.add(p.id);
      pushToast(`${name(p.from)}が${name(p.target)}を一緒に攻めようと提案しています（外交）`, 'info');
    }
  }, [view, game, pushToast]);
  const inGame = game && view && view.roomId === game.roomId;
  const inLobby = !inGame && match?.phase === 'lobby';
  const screenKey = inGame ? 'game' : inLobby ? 'lobby' : menu;

  // 速度・一時停止：ホスト。ホストが切断中なら誰でも（サーバーと同じ決まり）
  const host = players.find((p) => p.host);
  const canControl = !host || host.id === match?.you || !host.connected;

  let screen: React.ReactNode;
  if (inGame) {
    screen = (
      <GameScreen
        staticData={game.static}
        view={view}
        me={game.countryId}
        llmMode={llmMode}
        pending={pending}
        canControl={canControl}
        hostName={host?.name ?? ''}
        others={players.length - 1}
        onCommand={sendCommand}
        onSpeed={(seconds) => socket.emit('setSpeed', { seconds })}
        onPause={(paused) => socket.emit('setPaused', { paused })}
        onLeave={() => leave('title')}
        pushToast={pushToast}
      />
    );
  } else if (inLobby && match) {
    screen = (
      <div className="start">
        <LobbyScreen
          match={match}
          countries={countries}
          connected={connected}
          onPick={(countryId) => socket.emit('pickCountry', { countryId })}
          onStart={() => socket.emit('startMatch')}
          onOption={(opts) => socket.emit('setMatchOption', opts)}
          onLeave={() => leave('online')}
          pushToast={pushToast}
        />
      </div>
    );
  } else {
    screen = (
      <div className="start">
        {menu === 'title' && (
          <TitleScreen
            connected={connected}
            llmMode={llmMode}
            onSolo={() => setMenu('solo')}
            onOnline={() => setMenu('online')}
            onHelp={() => setHelp(true)}
          />
        )}
        {menu === 'solo' && (
          <SoloScreen countries={countries} routes={routeList} connected={connected} busy={busy} onStart={startSolo} onBack={() => setMenu('title')} />
        )}
        {menu === 'online' && (
          <OnlineScreen
            connected={connected}
            busy={busy}
            name={name}
            setName={setName}
            initialCode={initialCode}
            onCreate={() => {
              setBusy(true);
              socket.emit('createMatch', { name });
            }}
            onJoin={(code) => {
              setBusy(true);
              socket.emit('joinMatch', { code, name });
            }}
            onBack={() => setMenu('title')}
          />
        )}
      </div>
    );
  }

  return (
    <PlayersContext.Provider value={players}>
      <ChatContext.Provider value={chatState}>
      <div className="app">
        <div className="screen fade-in" key={screenKey}>
          {screen}
        </div>
        {busy && !inGame && <div className="busy-note">サーバーとやりとりしています…</div>}
        {help && <HelpDialog onClose={() => setHelp(false)} />}
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`}>
              {t.text}
            </div>
          ))}
        </div>
        {!connected && <div className="offline">サーバーに接続しています…</div>}
      </div>
      </ChatContext.Provider>
    </PlayersContext.Provider>
  );
}
