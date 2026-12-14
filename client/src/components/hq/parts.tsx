// 戦争中のメイン画面（参謀本部）：PC とスマホで共通に使う部品
import { useEffect, useMemo, useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { atWar, buildAdjacency, divisionsIn, divisionsOf, factoryTotals, formatManpower, frontTargets, isFriendly, offshoreDivisions, ownBorderCountries, victoryPoints, type Adjacency } from '../../lib/game';
import { useLineDraw } from '../../lib/lineDraw';
import { type AmountMode, ArmyAmount } from '../ArmyAmount';
import { DivCount } from '../DivCount';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';
import { NewsFeed } from '../NewsFeed';
import { FrontRow } from '../panels/MilitaryPanel';
import { PlayerTag } from '../PlayerTag';

export type HqProps = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  llmMode: 'llm' | 'mock';
  /** 次の日に実行される命令の数 */
  pending: number;
  /** 速度・一時停止を変えられるか（ホストだけ） */
  canControl: boolean;
  hostName: string;
  selectedState: string | null;
  selectedDivs: string[];
  setSelectedDivs: (ids: string[]) => void;
  offshore: string | null;
  moveTargets: Set<string>;
  onStateClick: (id: string) => void;
  onBackgroundClick: () => void;
  onPickOffshore: (from: string, to: string) => void;
  canDragFrom: (id: string) => boolean;
  onDragOrder: (from: string, to: string) => void;
  onBoxSelect: (box: { x0: number; y0: number; x1: number; y1: number }) => void;
  onStateContext?: (id: string) => void;
  groupStates: string[];
  orderHint?: { text: string; onCancel: () => void };
  /** 選んでいる師団の行き先を、次に押した州にする（遠くても道を探す） */
  onFarMove: () => void;
  onCommand: (cmd: Command) => void;
  onSpeed: (s: number) => void;
  onPause: (p: boolean) => void;
  onMenu: () => void;
  pushToast: (text: string, kind?: 'error' | 'info') => void;
};

/** 地図の上に開く小さな欄の中身 */
export type Pop =
  | { kind: 'front'; target: CountryId }
  | { kind: 'amount'; mode: AmountMode }
  | { kind: 'pick'; action: 'assign' | 'line' | 'offensive'; targets: CountryId[]; ids: string[] }
  | { kind: 'news' };

// ---------- 看板・数字・時計 ----------

export function Brand({ phone }: { phone?: boolean }) {
  return (
    <span className={`hq-brand ${phone ? 'ph' : ''}`}>
      <b>参謀本部</b>
      <i>GENERAL STAFF</i>
    </span>
  );
}

export function Stats({ view, me, short }: { view: GameView; me: CountryId; short?: boolean }) {
  const c = view.countries[me];
  const f = factoryTotals(view, me);
  const items: [IconName, string, string | number][] = [
    ['civ', '民需工場', f.civ],
    ['mil', '軍需工場', f.mil],
    ['manpower', '人的資源', formatManpower(c.manpowerPool)],
    ['division', '師団', divisionsOf(view, me).length],
    ['vp', '勝利点', victoryPoints(view, me)],
  ];
  return (
    <div className="hq-stats">
      {(short ? items.slice(2) : items).map(([icon, label, value]) => (
        <span key={label} className="hq-stat" title={label} aria-label={`${label} ${value}`}>
          <Icon name={icon} decorative />
          <b>{value}</b>
        </span>
      ))}
    </div>
  );
}

export function CountryName({ view, me }: { view: GameView; me: CountryId }) {
  const c = view.countries[me];
  return (
    <div className="hq-country">
      <Flag id={me} color={c.color} name={c.name} />
      <b>{c.name}</b>
    </div>
  );
}

export function MenuButton({ onMenu }: { onMenu: () => void }) {
  return (
    <button className="hq-ctl hq-menu" onClick={onMenu} aria-label="メニュー" title="メニュー">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M3 5h14M3 10h14M3 15h14" />
      </svg>
    </button>
  );
}

// ---------- ニュース ----------

export function myNews(view: GameView, me: CountryId) {
  return [...view.news].reverse().filter((n) => n.kind !== 'focus' || n.countries.includes(me));
}

const shortDay = (day: number) => dayToJapanese(day).replace(/^\d+年/, '');

/** 最新のニュース1行。押すとニュースの一覧を開く */
export function NewsLine({ view, me, open, onToggle }: { view: GameView; me: CountryId; open: boolean; onToggle: () => void }) {
  const n = myNews(view, me)[0];
  return (
    <button className="hq-newsline" onClick={onToggle} aria-expanded={open} title="ニュースの一覧を開く">
      <span className="hq-tag">速報</span>
      {n ? (
        <>
          <span className="hq-newsdate">{shortDay(n.day)}</span>
          <span className="hq-newstext">{n.text}</span>
        </>
      ) : (
        <span className="hq-newstext muted">まだニュースはありません</span>
      )}
    </button>
  );
}

/** スマホのニュース一覧（新しい順に数件。スクロールしない） */
function PhoneNews({ view, me }: { view: GameView; me: CountryId }) {
  const news = myNews(view, me).slice(0, 6);
  if (news.length === 0) return <div className="muted">まだニュースはありません。</div>;
  return (
    <div className="hq-news-list">
      {news.map((n) => (
        <div key={n.id} className="hq-news-row">
          <span className="hq-newsdate">{shortDay(n.day)}</span>
          <span className="hq-news-text">{n.text}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- 戦線 ----------

export function useFronts(view: GameView, me: CountryId, staticData: StaticData) {
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const targets = frontTargets(view, me, adjacency);
  const touching = ownBorderCountries(view, adjacency, me);
  return { adjacency, targets, touching };
}

/** 選んだ州の師団を割り当てられる戦線（相手の国）。戦争中の国を先に */
export function frontsForState(view: GameView, me: CountryId, adjacency: Adjacency, targets: CountryId[], touching: Set<CountryId>, stateId: string): CountryId[] {
  const ok = new Set(targets.filter((t) => touching.has(t)));
  const s = view.states[stateId];
  if (!s) return [];
  if (ok.has(s.owner)) return [s.owner];
  if (!isFriendly(view, me, s.owner)) return [];
  const out = new Set<CountryId>();
  for (const n of adjacency.get(stateId) ?? []) {
    const o = view.states[n.id].owner;
    if (ok.has(o)) out.add(o);
  }
  return targets.filter((t) => out.has(t));
}

/** 戦線バー：国境ごとのカード（相手・割り当て数・攻勢）。押すとその戦線の欄を開く */
export function FrontBar({ p, phone, max, onOpen, onMore }: { p: HqProps; phone?: boolean; max: number; onOpen: (t: CountryId) => void; onMore: () => void }) {
  const { view, me, staticData } = p;
  const { targets } = useFronts(view, me, staticData);
  const divs = divisionsOf(view, me);
  const me_ = view.countries[me];
  const rows = targets.map((t) => ({ t, n: divs.filter((d) => d.front === t).length, war: atWar(view, me, t), attack: me_.offensives.includes(t) }));
  rows.sort((a, b) => Number(b.war) - Number(a.war) || b.n - a.n);
  const shown = rows.slice(0, max);
  const unassigned = divs.filter((d) => !d.front).length;
  return (
    <div className={`hq-frontbar ${phone ? 'ph' : ''}`}>
      {!phone && <div className="hq-fb-title">戦線</div>}
      {shown.length === 0 && <span className="hq-front empty muted">接している国がありません</span>}
      {shown.map((r) => {
        const c = view.countries[r.t];
        return (
          <button key={r.t} className={`hq-front ${r.war ? 'war' : ''} ${r.attack ? 'attack' : ''}`} onClick={() => onOpen(r.t)} title={`${c.name}の戦線：割り当て・攻勢`}>
            <Flag id={r.t} color={c.color} name={c.name} size="sm" />
            <span className="hq-front-name">{c.name}</span>
            <b className="hq-front-n">{r.n}</b>
            <span className={`hq-front-st ${r.attack ? 'atk' : r.war ? 'def' : ''}`}>{r.attack ? '攻勢' : r.war ? '守り' : '平時'}</span>
          </button>
        );
      })}
      {rows.length > max && (
        <button className="hq-front more" onClick={onMore} title="すべての戦線（軍の欄）">
          +{rows.length - max}
        </button>
      )}
      <button className="hq-front free" onClick={onMore} title="割り当てていない師団（軍の欄）">
        未割当 <b>{unassigned}</b>
      </button>
    </div>
  );
}

// ---------- 命令 ----------

/** コマンドバーの命令（割り当て・ライン・攻勢・集結）を実行する */
export function useOrders(p: HqProps, setPop: (pop: Pop | null) => void) {
  const { view, me, staticData, onCommand, pushToast } = p;
  const { adjacency, targets, touching } = useFronts(view, me, staticData);
  const lineDraw = useLineDraw();
  const name = (t: CountryId) => view.countries[t].name;

  const assign = (t: CountryId, ids: string[], line?: string[]) => {
    onCommand({ type: 'assignFront', countryId: me, divisionIds: ids, targetCountryId: t, line });
    pushToast(`${ids.length}師団を${name(t)}の国境${line ? `（ライン${line.length}州）` : ''}へ割り当て`, 'info');
  };
  const doAction = (action: 'assign' | 'line' | 'offensive', t: CountryId, ids: string[]) => {
    setPop(null);
    if (action === 'assign') assign(t, ids);
    else if (action === 'line') {
      lineDraw.start(t, (line) => {
        if (line && line.length) assign(t, ids, line);
      });
    } else setPop({ kind: 'amount', mode: { kind: 'offensive', target: t } });
  };
  /** 選んでいる州から戦線を決めて命令する（候補が2つ以上なら選んでもらう） */
  const run = (action: 'assign' | 'line' | 'offensive') => {
    const sel = p.selectedState;
    const ids = p.selectedDivs;
    if (!sel) return;
    const cand = frontsForState(view, me, adjacency, targets, touching, sel);
    if (cand.length === 0) {
      pushToast(action === 'offensive' ? 'この州は攻勢をかけられる国境に接していません（戦線バーから選べます）' : 'この州は割り当てられる国境に接していません（戦線バーから選べます）');
      return;
    }
    if (cand.length === 1) doAction(action, cand[0], ids);
    else setPop({ kind: 'pick', action, targets: cand, ids });
  };
  const rally = () => {
    if (p.selectedDivs.length === 0) return;
    onCommand({ type: 'rallyCapital', countryId: me, divisionIds: p.selectedDivs });
    pushToast(`${p.selectedDivs.length}師団を首都${view.states[view.countries[me].capital]?.name ?? ''}へ集結`, 'info');
  };
  return { run, doAction, rally, adjacency, touching };
}

type CmdProps = {
  p: HqProps;
  phone?: boolean;
  /** 引き出しが開いていて幅が狭いとき（スマホ） */
  narrow?: boolean;
  pop: Pop | null;
  setPop: (pop: Pop | null) => void;
  onBox: () => void;
};

/** コマンドバー：選んだ州・師団に合わせて命令を出す */
export function CmdBar({ p, phone, narrow, pop, setPop, onBox }: CmdProps) {
  const { view, me, selectedState, selectedDivs, offshore } = p;
  const orders = useOrders(p, setPop);
  const s = selectedState ? view.states[selectedState] : null;
  const newsOpen = pop?.kind === 'news';
  const toggleNews = () => setPop(newsOpen ? null : { kind: 'news' });
  if (!s) {
    return (
      <div className={`hq-cmdbar idle ${phone ? 'ph' : ''}`}>
        {phone ? (
          <NewsLine view={view} me={me} open={newsOpen} onToggle={toggleNews} />
        ) : (
          <span className="muted hq-cmd-hint">州を押すと、ここに命令が出ます。引っぱると移動、右クリックで行き先へ送れます。</span>
        )}
        {!narrow && (
          <div className="hq-cmd-acts">
            <button className="hq-act" onClick={onBox} title="地図を引っぱって四角で囲むと、中の自国の師団をまとめて選びます">
              範囲
            </button>
            {!phone && (
              <button className={`hq-act ${pop?.kind === 'amount' && pop.mode.kind === 'rally' ? 'on' : ''}`} onClick={() => setPop({ kind: 'amount', mode: { kind: 'rally' } })} title="自国の師団を首都へ向かわせる（数を選べる）">
                首都に集結…
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  const owner = view.countries[s.owner];
  const here = divisionsIn(view, s.id);
  const mine = offshore ? offshoreDivisions(view, me, s.id, offshore) : here.filter((d) => d.owner === me);
  const has = selectedDivs.length > 0 && !offshore;
  const acts: { key: string; label: string; title: string; on: () => void; disabled?: boolean; primary?: boolean }[] = [
    { key: 'move', label: '移動', title: '選んだ師団の行き先を、次に押した州にする（遠くても道を探します）', on: p.onFarMove, disabled: !has, primary: true },
    { key: 'box', label: '範囲', title: '地図を引っぱって四角で囲むと、中の自国の師団をまとめて選びます', on: onBox },
    { key: 'line', label: 'ライン', title: '国境をなぞって、その近くだけに選んだ師団を割り当てる', on: () => orders.run('line'), disabled: !has },
    { key: 'assign', label: '割当', title: '選んだ師団を、この州が接している国境に割り当てる', on: () => orders.run('assign'), disabled: !has },
    { key: 'attack', label: '攻勢', title: 'この州が接している国境に攻勢をかける（使う師団の数を選ぶ）', on: () => orders.run('offensive') },
    { key: 'rally', label: '集結', title: '選んだ師団を首都へ向かわせる', on: orders.rally, disabled: !has },
  ];
  const shown = narrow ? acts.slice(0, 1) : phone ? acts.filter((a) => a.key !== 'attack' && a.key !== 'rally') : acts;
  return (
    <div className={`hq-cmdbar ${phone ? 'ph' : ''}`}>
      <div className="hq-cmd-sel">
        <Flag id={s.owner} color={owner.color} name={owner.name} size="sm" />
        <b>
          {s.isCapital && '★'}
          {s.name}
        </b>
        <PlayerTag countryId={s.owner} humanOnly />
        {offshore && mine.length > 0 && <span className="hq-accent">{view.states[offshore]?.name}の沖</span>}
        {!phone && mine.length === 0 && (
          <span className="muted">
            {owner.name}・勝利点{s.victoryPoints}・工場{s.civFactories + s.milFactories}
            {here.length > 0 && `・${here.length}師団`}
          </span>
        )}
        {phone && mine.length === 0 && !narrow && (
          <span className="muted">
            {owner.name}・工場{s.civFactories + s.milFactories}・勝利点{s.victoryPoints}
          </span>
        )}
      </div>
      {mine.length > 0 && <DivCount mine={mine} selected={selectedDivs} onChange={p.setSelectedDivs} />}
      {offshore && mine.length > 0 ? (
        <span className="muted hq-cmd-hint">{view.states[offshore]?.name}を押すともう一度上陸、{s.name}を押すと帰還</span>
      ) : (
        <div className="hq-cmd-acts">
          {shown.map((a) => (
            <button key={a.key} className={`hq-act ${a.primary ? 'primary' : ''}`} onClick={a.on} disabled={a.disabled} title={a.title}>
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- 地図の上に開く欄 ----------

/** 戦線1つの欄（割り当て・解除・攻勢） */
function FrontPop({ p, target }: { p: HqProps; target: CountryId }) {
  const { adjacency, touching } = useFronts(p.view, p.me, p.staticData);
  const [amount, setAmount] = useState<AmountMode | null>(null);
  const same = (a: AmountMode | null, b: AmountMode) => !!a && a.kind === b.kind && ('target' in a ? a.target : '') === ('target' in b ? b.target : '');
  return (
    <div className="front-list">
      <FrontRow
        view={p.view}
        me={p.me}
        target={target}
        adjacency={adjacency}
        touching={touching}
        amount={amount}
        toggleAmount={(m) => setAmount(same(amount, m) ? null : m)}
        setAmount={setAmount}
        onCommand={p.onCommand}
      />
    </div>
  );
}

const ACTION_LABEL = { assign: '割り当てる国境', line: 'ラインを引く国境', offensive: '攻勢をかける国境' } as const;

export function PopPanel({ p, pop, setPop, phone }: { p: HqProps; pop: Pop; setPop: (pop: Pop | null) => void; phone?: boolean }) {
  const lineDraw = useLineDraw();
  const orders = useOrders(p, setPop);
  // 閉じるキー
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lineDraw.active) setPop(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const title =
    pop.kind === 'news' ? 'ニュース' : pop.kind === 'pick' ? ACTION_LABEL[pop.action] : pop.kind === 'front' ? '戦線' : pop.mode.kind === 'rally' ? '首都に集結' : pop.mode.kind === 'offensive' ? '攻勢' : '割り当て';
  return (
    // ラインをなぞっている間は隠す（中身は残して、なぞった結果を受け取る）
    <section className={`hq-pop k-${pop.kind} ${phone ? 'ph' : ''} ${lineDraw.active ? 'drawing' : ''}`} aria-label={title}>
      <header className="hq-pop-head">
        <b>{title}</b>
        <button className="hq-x" onClick={() => setPop(null)} aria-label="閉じる">
          ×
        </button>
      </header>
      <div className="hq-pop-body">
        {pop.kind === 'news' && (phone ? <PhoneNews view={p.view} me={p.me} /> : <NewsFeed view={p.view} me={p.me} />)}
        {pop.kind === 'front' && <FrontPop key={pop.target} p={p} target={pop.target} />}
        {pop.kind === 'amount' && <ArmyAmount key={JSON.stringify(pop.mode)} view={p.view} me={p.me} mode={pop.mode} onCommand={p.onCommand} onClose={() => setPop(null)} phone={phone} />}
        {pop.kind === 'pick' && (
          <div className="hq-pick">
            {pop.targets.map((t) => {
              const c = p.view.countries[t];
              return (
                <button key={t} className="hq-act" onClick={() => orders.doAction(pop.action, t, pop.ids)}>
                  <Flag id={t} color={c.color} name={c.name} size="sm" />
                  {c.name}
                  {atWar(p.view, p.me, t) && <span className="hq-accent">戦争中</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
