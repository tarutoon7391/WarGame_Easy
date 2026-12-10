import { dayToJapanese } from '../../../shared/dates';
import type { CountryId, GameView } from '../../../shared/types';
import { LlmBadge } from './LlmBadge';
import { PlayersBadge } from './PlayersBadge';
import { divisionsOf, factoryTotals, formatManpower, victoryPoints } from '../lib/game';
import { Flag } from './Flag';
import { Icon, type IconName } from './Icon';

type Props = {
  view: GameView;
  me: CountryId;
  speeds: number[];
  llmMode: 'llm' | 'mock';
  pending: number;
  canControl: boolean;
  hostName: string;
  onSpeed: (s: number) => void;
  onPause: (p: boolean) => void;
  onMenu: () => void;
};

export function TopBar({ view, me, speeds, llmMode, pending, canControl, hostName, onSpeed, onPause, onMenu }: Props) {
  const c = view.countries[me];
  const f = factoryTotals(view, me);
  const divs = divisionsOf(view, me);
  return (
    <div className="topbar">
      <div className="tb-country">
        <Flag id={me} color={c.color} name={c.name} />
        <span className="tb-name">{c.name}</span>
      </div>
      <div className="tb-date">
        <span className="tb-date-text">{dayToJapanese(view.day)}</span>
        {view.paused && !view.gameOver && <span className="tb-paused">一時停止中</span>}
        {pending > 0 && !view.paused && (
          <span className="tb-pending" title="命令は次の日の始めに実行されます">
            命令{pending}件 → 次の日に実行
          </span>
        )}
      </div>
      <div className={`tb-controls ${canControl ? '' : 'locked'}`} title={canControl ? undefined : `速度と一時停止はホスト（${hostName}さん）が操作します`}>
        <button className={`btn icon ${view.paused ? 'primary' : ''}`} onClick={() => onPause(!view.paused)} title="一時停止 (Space)">
          {view.paused ? '▶' : '❚❚'}
        </button>
        {speeds.map((s, i) => (
          <button
            key={s}
            className={`btn speed ${view.speed === s ? 'active' : ''}`}
            onClick={() => onSpeed(s)}
            title={`1日${s}秒 (${i + 1})`}
          >
            {s}秒
          </button>
        ))}
      </div>
      <div className="tb-stats">
        <Stat icon="civ" label="民需工場" value={f.civ} />
        <Stat icon="mil" label="軍需工場" value={f.mil} />
        <Stat icon="manpower" label="人的資源" value={formatManpower(c.manpowerPool)} />
        <Stat icon="division" label="師団" value={divs.length} />
        <Stat icon="vp" label="勝利点" value={victoryPoints(view, me)} />
      </div>
      <div className="tb-right">
        <PlayersBadge view={view} />
        <LlmBadge fallback={llmMode} />
        <button className="btn" onClick={onMenu}>
          メニュー
        </button>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: IconName; label: string; value: string | number }) {
  return (
    <div className="stat" title={label} aria-label={`${label} ${value}`}>
      <Icon name={icon} decorative />
      <span className="stat-value">{value}</span>
    </div>
  );
}
