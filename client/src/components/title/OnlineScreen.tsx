import { useState } from 'react';
import { MATCH_SETTINGS } from '../../../../shared/constants';

type Props = {
  connected: boolean;
  busy: boolean;
  name: string;
  setName: (name: string) => void;
  initialCode: string;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onBack: () => void;
};

/** みんなで遊ぶ：名前を決めて、ルームを作るかコードで参加する */
export function OnlineScreen({ connected, busy, name, setName, initialCode, onCreate, onJoin, onBack }: Props) {
  const [code, setCode] = useState(initialCode);
  const cleaned = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const canJoin = cleaned.length === MATCH_SETTINGS.CODE_LENGTH && connected && !busy;
  return (
    <div className="start-inner narrow">
      <div className="screen-head">
        <h2>みんなで遊ぶ</h2>
        <p className="start-sub">最大{MATCH_SETTINGS.MAX_PLAYERS}人。1人1か国、だれも選ばなかった国はAIが動かします。</p>
      </div>

      <div className="online-box">
        <label className="field">
          <span>名前</span>
          <input
            value={name}
            maxLength={MATCH_SETTINGS.NAME_MAX}
            placeholder="名前を入れてください"
            onChange={(e) => setName(e.target.value)}
            autoFocus={!initialCode}
          />
        </label>

        <div className="online-actions">
          <div className="online-col">
            <div className="online-label">ルームを作って友達を招待する</div>
            <button className="btn primary big wide" disabled={!connected || busy} onClick={onCreate}>
              ルームを作る
            </button>
          </div>
          <div className="online-or">または</div>
          <form
            className="online-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (canJoin) onJoin(cleaned);
            }}
          >
            <div className="online-label">招待コードで参加する</div>
            <div className="code-row">
              <input
                className="code-input"
                value={code}
                maxLength={MATCH_SETTINGS.CODE_LENGTH + 2}
                placeholder="ABCDE"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoFocus={!!initialCode}
              />
              <button className="btn big" type="submit" disabled={!canJoin}>
                参加
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="start-actions">
        <button className="btn big" onClick={onBack}>
          戻る
        </button>
      </div>
    </div>
  );
}
