// 宣戦布告された・同盟を申し込まれたときに、画面の真ん中に大きな知らせを出す（背景を暗くする）
// 手元（localhost）だけ ?alertdemo=war|ally で試しに出せる
import { useEffect, useRef, useState } from 'react';
import type { Command, CountryId, GameView } from '../../../shared/types';
import { BALANCE } from '../../../shared/constants';
import { Flag } from './Flag';

// declared：宣戦布告の通告から来たもの（false なら、通告なしでいきなり戦争になった）
type Alert = { kind: 'war' | 'ally'; from: CountryId; key: string; declared?: boolean; demo?: boolean };

function demoParam(): string | null {
  if (typeof window === 'undefined' || window.location.hostname !== 'localhost') return null;
  return new URLSearchParams(window.location.search).get('alertdemo');
}

export function DipAlert({ view, me, onCommand }: { view: GameView; me: CountryId; onCommand: (c: Command) => void }) {
  // 一度出した知らせ（いま続いているもの）。終わったら消して、同じ国からまた来たときにもう一度出す
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<Alert[]>([]);
  const shownAt = useRef(0);
  useEffect(() => {
    const now: Alert[] = [
      ...view.declarations.filter((d) => d.to === me).map((d) => ({ kind: 'war' as const, from: d.from, key: `war:${d.from}`, declared: true })),
      // 通告なしで攻めてきた戦争（準備0日の宣戦、約束どおり一緒に攻めてきた国など）。
      // 戦争は攻めた側が a に入る。自分が a の戦争（自分で始めた・自分から加わった）は出さない
      ...view.wars.filter((w) => w.b === me).map((w) => ({ kind: 'war' as const, from: w.a, key: `war:${w.a}`, declared: false })),
      ...view.proposals.filter((p) => p.to === me).map((p) => ({ kind: 'ally' as const, from: p.from, key: `ally:${p.from}` })),
    ];
    const keys = new Set(now.map((a) => a.key));
    if (!seen.current) {
      // 開いた時点ですでに始まっている戦争は出さない。まだ来ていない宣戦と同盟の申し込みは、開き直したときにも出す
      seen.current = new Set(view.wars.filter((w) => w.b === me).map((w) => `war:${w.a}`));
      const demo = demoParam();
      if (demo === 'war' || demo === 'ally') {
        const from = (demo === 'war' ? ['SOV', 'FRA', 'ENG'] : ['ITA', 'JAP', 'USA']).find((c) => c !== me && view.countries[c]) as CountryId;
        if (from) setQueue([{ kind: demo, from, key: `demo:${demo}:${from}`, declared: true, demo: true }]);
      }
    }
    const done = seen.current;
    for (const k of [...done]) if (!keys.has(k)) done.delete(k);
    const fresh: Alert[] = [];
    for (const a of now) {
      if (done.has(a.key)) continue;
      done.add(a.key);
      fresh.push(a);
    }
    // 答えが出た・期限が切れた同盟の申し込みは消す。宣戦の知らせは閉じるまで残す（開戦すると「始まりました」に変わる）
    setQueue((q) => [...q.filter((a) => a.demo || a.kind === 'war' || keys.has(a.key)), ...fresh]);
  }, [view.declarations, view.proposals, view.wars, me, view.countries]);

  // 出た瞬間に地図を触っていた指で、読む前に閉じてしまわないように少し待つ
  const head = queue[0]?.key;
  useEffect(() => {
    shownAt.current = Date.now();
  }, [head]);

  const cur = queue[0];
  if (!cur) return null;
  const drop = () => setQueue((q) => q.slice(1));
  const them = view.countries[cur.from];
  const mine = view.countries[me];
  const decl = view.declarations.find((d) => d.from === cur.from && d.to === me);
  const days = cur.demo ? 10 : decl?.daysLeft ?? 0;
  const prop = view.proposals.find((p) => p.from === cur.from && p.to === me);
  const leftDays = cur.demo ? BALANCE.ALLIANCE_PROPOSAL_EXPIRE_DAYS : prop ? Math.max(0, BALANCE.ALLIANCE_PROPOSAL_EXPIRE_DAYS - (view.day - prop.day)) : 0;
  const war = cur.kind === 'war';
  const declared = cur.declared !== false;
  const kicker = war ? (declared ? '宣戦布告' : '開戦') : '同盟の申し込み';
  const title = war ? (declared ? `${them.name}が宣戦を布告` : `${them.name}が攻めてきた`) : `${them.name}から同盟の申し込み`;
  const text = war
    ? !declared
      ? `${them.name}が${mine.name}に攻めてきました。戦争が始まっています。`
      : days > 0
      ? `${them.name}が${mine.name}に宣戦を布告しました。開戦まであと${days}日です。`
      : `${them.name}との戦争が始まりました。`
    : `${them.name}が${mine.name}に同盟を申し込んできました。受けると同盟国になり、同盟国の戦争には自動で参戦します。`;
  const sub = war ? (days > 0 || !declared ? '国境の守りを固めましょう' : '') : `あと${leftDays}日で答えないと流れます`;
  const flags = (
    <span className="da-flags">
      <span className="da-flag">
        <Flag id={cur.from} color={them.color} name={them.name} />
      </span>
      <span className="da-vs">{war ? '⚔' : '＋'}</span>
      <span className="da-flag">
        <Flag id={me} color={mine.color} name={mine.name} />
      </span>
    </span>
  );
  const acts = war ? (
    <div className="da-acts">
      <button className="da-btn primary" onClick={drop}>
        わかった
      </button>
    </div>
  ) : (
    <div className="da-acts">
      <button
        className="da-btn primary"
        onClick={() => {
          if (!cur.demo) onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: cur.from, accept: true });
          drop();
        }}
      >
        受ける
      </button>
      <button
        className="da-btn"
        onClick={() => {
          if (!cur.demo) onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: cur.from, accept: false });
          drop();
        }}
      >
        断る
      </button>
      <button className="da-btn ghost" onClick={drop}>
        あとで（外交の欄）
      </button>
    </div>
  );
  const more = queue.length > 1 ? <span className="da-more">ほかに{queue.length - 1}件</span> : null;
  return (
    <div className={`da k-${cur.kind}`} key={cur.key} role="alertdialog" aria-label={title}>
      <div className="da-dim" onClick={war ? () => Date.now() - shownAt.current > 800 && drop() : undefined} />
      <div className="da-box">
        <div className="da-main">
          {flags}
          <div className="da-words">
            <div className="da-kicker">{kicker}</div>
            <div className="da-title">{title}</div>
            <div className="da-text">{text}</div>
            {sub && <div className="da-sub">{sub}</div>}
          </div>
        </div>
        {acts}
        {more}
      </div>
    </div>
  );
}
