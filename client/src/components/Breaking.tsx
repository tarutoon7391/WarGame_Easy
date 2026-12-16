// 速報：大きな出来事（世界線・主要国の開戦と降伏・自国の包囲・終戦）を、地図の上に数秒だけ大きく出す
import { useEffect, useRef, useState } from 'react';
import type { CountryId, GameView, NewsItem } from '../../../shared/types';
import { Flag } from './Flag';

const SHOW_MS = 4800;

function isBig(view: GameView, me: CountryId, n: NewsItem): boolean {
  const major = (c: CountryId | undefined) => !!c && !!view.countries[c]?.major;
  const mine = n.countries.includes(me);
  if (n.kind === 'worldline' || n.kind === 'game') return true;
  if (n.kind === 'capitulation') return major(n.countries[0]) || mine;
  if (n.kind === 'war') {
    if (n.text.includes('包囲された') || n.text.includes('壊滅した')) return mine;
    if (n.text.includes('開戦した') || n.text.includes('宣戦布告した')) return mine || (major(n.countries[0]) && major(n.countries[1]));
    return false;
  }
  if (n.kind === 'peace') {
    if (n.text.includes('停戦した')) return mine || (major(n.countries[0]) && major(n.countries[1]));
    // 自分の申し込みが断られた・流れた
    return n.countries[0] === me && (n.text.includes('断った') || n.text.includes('答えなかった'));
  }
  if (n.kind === 'declaration') return n.countries[1] === me; // 自国が宣戦を通告された
  if (n.kind === 'alliance') return n.text.includes('同盟を結んだ') || n.text.includes('から離脱した') || (n.text.includes('離脱を通告') && n.countries.includes(me));
  return false;
}

export function Breaking({ view, me }: { view: GameView; me: CountryId }) {
  // 入った時点までのニュースは出さない（途中から戻ったときに古い速報が並ばないように）
  const seen = useRef<number>(view.news[view.news.length - 1]?.id ?? 0);
  const [queue, setQueue] = useState<NewsItem[]>([]);
  useEffect(() => {
    const fresh = view.news.filter((n) => n.id > seen.current);
    if (fresh.length === 0) return;
    seen.current = fresh[fresh.length - 1].id;
    const big = fresh.filter((n) => isBig(view, me, n));
    if (big.length) setQueue((q) => [...q, ...big].slice(-4));
  }, [view.news, view, me]);

  // 警告：戦争中（または宣戦を通告された）なのに、首都に自国の師団が1つもいない。取られるとその場で降伏なので、なった時に1度知らせる
  const mine = view.countries[me];
  const threatened = view.wars.some((w) => w.a === me || w.b === me) || view.declarations.some((d) => d.to === me);
  const capitalEmpty =
    threatened && !mine.capitulated && !view.gameOver && !Object.values(view.divisions).some((d) => d.owner === me && d.stateId === mine.capital && !d.afloat);
  const warned = useRef(false);
  useEffect(() => {
    if (!capitalEmpty) {
      warned.current = false;
      return;
    }
    if (warned.current) return;
    warned.current = true;
    const text = `首都${view.states[mine.capital].name}に守備隊がいません。取られると降伏です。`;
    setQueue((q) => [{ id: -Date.now(), day: view.day, kind: 'info', text, countries: [me] } as NewsItem, ...q].slice(0, 4));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capitalEmpty]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => clearTimeout(t);
  }, [current]);

  if (!current) return null;
  const label = current.kind === 'worldline' ? '世界線' : current.kind === 'game' ? '終戦' : current.kind === 'info' ? '警告' : current.kind === 'peace' ? '停戦' : '速報';
  return (
    <div className={`breaking k-${current.kind}`} key={current.id} onClick={() => setQueue((q) => q.slice(1))}>
      <span className="breaking-label">{label}</span>
      <span className="breaking-flags">
        {current.countries.slice(0, 2).map((c) => (
          <Flag key={c} id={c} color={view.countries[c].color} name={view.countries[c].name} size="sm" />
        ))}
      </span>
      <span className="breaking-text">{current.text.replace(/^【世界線】/, '')}</span>
      {queue.length > 1 && <span className="breaking-more">+{queue.length - 1}</span>}
    </div>
  );
}
