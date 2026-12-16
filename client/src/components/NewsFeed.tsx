import { useState } from 'react';
import { dayToJapanese } from '../../../shared/dates';
import type { CountryId, GameView, NewsKind } from '../../../shared/types';
import { Flag } from './Flag';

const KIND_LABEL: Record<NewsKind, string> = {
  war: '戦争',
  declaration: '宣戦',
  capitulation: '降伏',
  alliance: '外交',
  statement: '声明',
  focus: '方針',
  capture: '占領',
  region: '地域',
  info: '情報',
  game: '終戦',
  worldline: '世界線',
};

type Filter = 'all' | 'mine';

export function NewsFeed({ view, me }: { view: GameView; me: CountryId }) {
  const [filter, setFilter] = useState<Filter>('all');
  const items = [...view.news]
    .reverse()
    .filter((n) => (filter === 'mine' ? n.countries.includes(me) : n.kind !== 'focus' || n.countries.includes(me)));
  return (
    <div className="news">
      <div className="news-head">
        <span>ニュース</span>
        <span className="head-actions">
          <button className={`link ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            すべて
          </button>
          <button className={`link ${filter === 'mine' ? 'active' : ''}`} onClick={() => setFilter('mine')}>
            自国に関係
          </button>
        </span>
      </div>
      <div className="news-list">
        {items.length === 0 && <div className="muted small">まだニュースはありません。</div>}
        {items.map((n) => (
          <div key={n.id} className={`news-item k-${n.kind}`}>
            <span className="news-date">{dayToJapanese(n.day)}</span>
            <span className={`news-kind k-${n.kind}`}>{KIND_LABEL[n.kind]}</span>
            <span className="news-chips">
              {n.countries.slice(0, 2).map((c) => (
                <Flag key={c} id={c} color={view.countries[c].color} name={view.countries[c].name} size="sm" />
              ))}
            </span>
            <span className="news-text">{n.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
