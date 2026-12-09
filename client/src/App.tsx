import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command, CountryId, CountryMeta, GameView, StaticData } from '../../shared/types';
import { GameScreen } from './components/GameScreen';
import { StartScreen } from './components/StartScreen';
import { socket } from './socket';

const SAVE_KEY = 'wargame-easy:session';

type Session = { roomId: string; token: string; countryId: CountryId; static: StaticData };
export type Toast = { id: number; text: string; kind: 'error' | 'info' };

export function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [countries, setCountries] = useState<CountryMeta[]>([]);
  const [llmMode, setLlmMode] = useState<'llm' | 'mock'>('mock');
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState<GameView | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [resuming, setResuming] = useState(false);
  const [pending, setPending] = useState(0);
  const toastId = useRef(0);

  const pushToast = useCallback((text: string, kind: 'error' | 'info' = 'error') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'info' ? 2500 : 3500);
  }, []);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      // 前のゲームが残っていれば続きから
      const saved = localStorage.getItem(SAVE_KEY);
      if (saved) {
        try {
          const { roomId, token } = JSON.parse(saved);
          setResuming(true);
          socket.emit('resumeGame', { roomId, token });
        } catch {
          localStorage.removeItem(SAVE_KEY);
        }
      }
    };
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('welcome', (data) => {
      setCountries(data.countries);
      setLlmMode(data.llmMode);
    });
    socket.on('joined', (data) => {
      setResuming(false);
      setSession(data);
      localStorage.setItem(SAVE_KEY, JSON.stringify({ roomId: data.roomId, token: data.token }));
    });
    socket.on('state', (v) => {
      setView(v);
      // 状態が届いた時点で、それまでに送った命令は処理済み
      setPending(0);
    });
    socket.on('commandRejected', (data) => pushToast(data.reason));
    socket.on('errorMessage', (data) => {
      setResuming(false);
      localStorage.removeItem(SAVE_KEY);
      setSession(null);
      setView(null);
      if (data.message) pushToast(data.message);
    });
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('welcome');
      socket.off('joined');
      socket.off('state');
      socket.off('commandRejected');
      socket.off('errorMessage');
    };
  }, [pushToast]);

  const start = (countryId: CountryId) => {
    setView(null);
    socket.emit('startGame', { countryId });
  };

  const leave = () => {
    socket.emit('leaveGame');
    localStorage.removeItem(SAVE_KEY);
    setSession(null);
    setView(null);
  };

  const sendCommand = useCallback((cmd: Command) => {
    setPending((n) => n + 1);
    socket.emit('command', cmd);
  }, []);

  const inGame = session && view && view.roomId === session.roomId;

  return (
    <div className="app">
      {inGame ? (
        <div className="screen fade-in" key="game">
          <GameScreen
            staticData={session.static}
            view={view}
            me={session.countryId}
            llmMode={llmMode}
            pending={pending}
            onCommand={sendCommand}
            onSpeed={(seconds) => socket.emit('setSpeed', { seconds })}
            onPause={(paused) => socket.emit('setPaused', { paused })}
            onLeave={leave}
            pushToast={pushToast}
          />
        </div>
      ) : (
        <div className="screen fade-in" key="start">
          <StartScreen
            countries={countries}
            connected={connected}
            llmMode={llmMode}
            busy={resuming}
            onStart={start}
          />
        </div>
      )}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
      {!connected && <div className="offline">サーバーに接続しています…</div>}
    </div>
  );
}
