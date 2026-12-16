// 年表：勝利点の移り変わり（グラフ）・この世界線（AIの国が選んだ道）・大きな出来事
import { useMemo } from 'react';
import { END_DAY, rankedIds } from '../../../shared/constants';
import { dayToJapanese, isoToDay } from '../../../shared/dates';
import type { CountryId, GameView, NewsKind } from '../../../shared/types';
import { victoryPoints } from '../lib/game';
import { Flag } from './Flag';

const CW = 560;
const CH = 210;
const PAD = { l: 34, r: 74, t: 12, b: 22 };

/** 勝利点の移り変わり。線の右端に国名を置く（降伏した国はその日で線が終わる） */
export function VpChart({ view, me }: { view: GameView; me: CountryId }) {
  const ids = rankedIds(view);
  const data = useMemo(() => {
    const points = [...view.history];
    // いまの値も足す（30日ごとの記録の途中でも、線が今日まで届くように）
    const now: Record<CountryId, number> = {};
    for (const c of ids) now[c] = victoryPoints(view, c);
    if (!points.length || points[points.length - 1].day < view.day) points.push({ day: view.day, vp: now });
    return points;
  }, [view]);
  const max = Math.max(50, ...data.flatMap((p) => ids.map((c) => p.vp[c] ?? 0)));
  const top = Math.ceil(max / 50) * 50;
  // サドンデスで1940年を過ぎたら、今日までを横幅いっぱいに使う
  const lastDay = Math.max(END_DAY, view.day);
  const x = (day: number) => PAD.l + (day / lastDay) * (CW - PAD.l - PAD.r);
  const y = (v: number) => CH - PAD.b - (v / top) * (CH - PAD.t - PAD.b);
  const years: { yr: number; day: number }[] = [];
  for (let yr = 1936; isoToDay(`${yr}-01-01`) <= lastDay; yr++) years.push({ yr, day: isoToDay(`${yr}-01-01`) });
  const step = top <= 200 ? 50 : top <= 400 ? 100 : 200;
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);

  const lines = ids.map((c) => {
    const country = view.countries[c];
    const until = country.capitulatedDay ?? Infinity;
    const pts = data.filter((p) => p.day <= until).map((p) => ({ day: p.day, v: p.vp[c] ?? 0 }));
    // 降伏した日で線を終える（降伏すると勝利点は0になるので、その直前の値で止める）
    const last = pts[pts.length - 1] ?? { day: 0, v: 0 };
    return { c, country, pts, last, dead: country.capitulated };
  });
  // 右端の国名が重ならないように、上から順に少しずつずらす
  const labels = lines
    .map((l) => ({ c: l.c, y: y(l.last.v), x: x(l.last.day) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 11) labels[i].y = labels[i - 1].y + 11;
  const labelY = new Map(labels.map((l) => [l.c, l.y]));

  return (
    <svg className="vp-chart" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label="勝利点の移り変わり">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={CW - PAD.r} y1={y(v)} y2={y(v)} className="vp-grid" />
          <text x={PAD.l - 5} y={y(v) + 3} className="vp-axis" textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {years.map(({ yr, day }) => (
        <g key={yr}>
          <line x1={x(day)} x2={x(day)} y1={PAD.t} y2={CH - PAD.b} className="vp-grid year" />
          <text x={x(day) + 3} y={CH - 7} className="vp-axis">
            {yr}
          </text>
        </g>
      ))}
      {lines.map((l) => (
        <g key={l.c} className={`vp-line ${l.c === me ? 'me' : ''} ${l.dead ? 'dead' : ''}`}>
          <title>{`${l.country.name}：勝利点 ${l.last.v}${l.dead ? `（${dayToJapanese(l.last.day)}に降伏）` : ''}`}</title>
          <polyline points={l.pts.map((p) => `${x(p.day).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} stroke={l.country.color} />
          {l.dead ? (
            <path d={`M${x(l.last.day) - 3.5},${y(l.last.v) - 3.5} l7,7 m0,-7 l-7,7`} stroke={l.country.color} className="vp-x" />
          ) : (
            <circle cx={x(l.last.day)} cy={y(l.last.v)} r={3} fill={l.country.color} />
          )}
          <text x={x(l.last.day) + 7} y={(labelY.get(l.c) ?? 0) + 3.5} className="vp-label">
            {l.country.name}
            <tspan className="vp-num"> {l.last.v}</tspan>
          </text>
        </g>
      ))}
    </svg>
  );
}

/** この世界線：明かされた「史実と違う道」 */
export function WorldlineList({ view }: { view: GameView }) {
  if (!view.ifRoutes) return <div className="muted small">このゲームは「史実モード」です（AIの国は史実どおりに動きます）。</div>;
  if (view.worldline.length === 0) {
    return <div className="muted small">まだ何も明かされていません。AIの国が史実と違う道を選ぶと、ニュースと一緒にここへ出ます。</div>;
  }
  return (
    <ul className="wl-list">
      {view.worldline.map((w) => (
        <li key={w.country}>
          <Flag id={w.country} color={view.countries[w.country].color} name={view.countries[w.country].name} size="sm" />
          <b>{w.name}</b>
          <span className="wl-text">{w.text}</span>
        </li>
      ))}
    </ul>
  );
}

const KIND_MARK: Partial<Record<NewsKind, string>> = {
  worldline: '世界線',
  war: '戦争',
  capitulation: '降伏',
  alliance: '外交',
  region: '地域',
  game: '終戦',
};

type Props = { view: GameView; me: CountryId; onClose: () => void };

export function ChronicleDialog({ view, me, onClose }: Props) {
  const events = [...view.chronicle].reverse();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal chronicle" onClick={(e) => e.stopPropagation()}>
        <div className="menu-title">年表・世界線</div>
        <div className="chron-body">
          <div className="chron-h">勝利点の移り変わり</div>
          <VpChart view={view} me={me} />
          <div className="chron-h">この世界線</div>
          <WorldlineList view={view} />
          <div className="chron-h">出来事</div>
          {events.length === 0 && <div className="muted small">まだ大きな出来事はありません。</div>}
          <div className="chron-list">
            {events.map((e, i) => (
              <div key={i} className={`chron-row k-${e.kind}`}>
                <span className="news-date">{dayToJapanese(e.day)}</span>
                <span className={`news-kind k-${e.kind}`}>{KIND_MARK[e.kind] ?? '情報'}</span>
                <span className="news-text">{e.text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
