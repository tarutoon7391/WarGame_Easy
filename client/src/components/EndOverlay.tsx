import { MAJOR_IDS, rankedIds } from '../../../shared/constants';
import { dayToJapanese } from '../../../shared/dates';
import type { CountryId, GameView } from '../../../shared/types';
import { victoryPoints } from '../lib/game';
import { VpChart, WorldlineList } from './Chronicle';
import { Flag } from './Flag';

type Props = { view: GameView; me: CountryId; onClose: () => void; onLeave: () => void };

export function EndOverlay({ view, me, onClose, onLeave }: Props) {
  const over = view.gameOver;
  const ids = rankedIds(view);
  const scores: Record<CountryId, number> = Object.fromEntries(ids.map((c) => [c, over?.scores[c] ?? victoryPoints(view, c)]));
  const ranking = [...ids].sort((a, b) => scores[b] - scores[a]);
  // サドンデスは最後まで残った陣営の全員が勝ち
  const won = over?.winner === me || (over?.reason === 'suddenDeath' && !view.countries[me].capitulated);
  const survivors = MAJOR_IDS.filter((c) => !view.countries[c].capitulated).map((c) => view.countries[c].name).join('・');
  // 小国で遊んでいるとき：勝ち負けは主要国だけで決まるので、最後まで残れたかを出す
  const minorMe = !view.countries[me].major;
  const title = over ? (minorMe ? (view.countries[me].capitulated ? '敗北' : '生存') : won ? '勝利' : '敗北') : '降伏';
  const sub = over
    ? over.reason === 'suddenDeath'
      ? `${dayToJapanese(over.day)}、サドンデス決着。最後まで残ったのは${survivors}。`
      : over.reason === 'conquest'
      ? `${view.countries[over.winner].name}がほかの主要国をすべて降伏させた。`
      : `${dayToJapanese(over.day)}、勝利点で${view.countries[over.winner].name}の勝利。`
    : `${view.countries[me].name}は首都を失い降伏した。ゲームの続きは観戦できます。`;
  const minorLine =
    over && minorMe
      ? view.countries[me].capitulated
        ? `${view.countries[me].name}は戦争を生き延びられなかった。`
        : `${view.countries[me].name}は最後まで生き残った（勝利点 ${victoryPoints(view, me)}）。`
      : null;

  return (
    <div className="modal-back">
      <div className="modal end fade-in">
        <div className={`end-title ${won || (minorMe && over && !view.countries[me].capitulated) ? 'win' : 'lose'}`}>{title}</div>
        <div className="end-sub">{sub}</div>
        {minorLine && <div className="end-sub">{minorLine}</div>}
        <table className="score-table">
          <tbody>
            {ranking.map((c, i) => (
              <tr key={c} className={c === me ? 'me' : ''}>
                <td>{i + 1}</td>
                <td>
                  <Flag id={c} color={view.countries[c].color} name={view.countries[c].name} size="sm" /> {view.countries[c].name}
                  {!view.countries[c].major && <span className="muted small">（小国）</span>}
                  {view.countries[c].capitulated && <span className="muted small">（降伏）</span>}
                </td>
                <td className="num">{scores[c]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="end-extra">
          <div className="chron-h">勝利点の移り変わり</div>
          <VpChart view={view} me={me} />
          <div className="chron-h">この世界線</div>
          <WorldlineList view={view} />
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            {over ? '地図を見る' : '観戦を続ける'}
          </button>
          <button className="btn primary" onClick={onLeave}>
            タイトルへ
          </button>
        </div>
      </div>
    </div>
  );
}
