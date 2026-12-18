// 戦争中のメイン画面（参謀本部）：PC とスマホで共通に使う部品
import { useEffect, useMemo, useRef, useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { atWar, isHidden, peaceBlock, truceLeft, buildAdjacency, divisionsIn, divisionsOf, factoryTotals, formatManpower, frontTargets, isFriendly, offshoreDivisions, ownBorderCountries, victoryPoints, type Adjacency } from '../../lib/game';
import { useLineDraw } from '../../lib/lineDraw';
import { losingAt, pickTransfer, retreatTarget } from '../../lib/route';
import { type AmountMode, ArmyAmount } from '../ArmyAmount';
import { DivCount } from '../DivCount';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';
import { NewsFeed } from '../NewsFeed';
import { FrontRow } from '../panels/MilitaryPanel';
import { PlayerTag } from '../PlayerTag';
import type { MapMove, MoveConfirm, OrderHint, RoutePreview } from '../MapView';
import { Emblem, natBrand } from './nations';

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
  orderHint?: OrderHint;
  /** 選んでいる師団の行き先を、次に押した州にする（遠くても道を探す） */
  onFarMove: () => void;
  /** 師団を、いまいる州の隣のいちばん安全な味方の州へ下げる。下げられたら true */
  onRetreat: (ids: string[]) => boolean;
  /** 地図に渡す、移動まわりの表示（道すじと日数・移動中の師団の印） */
  map: {
    routePreview: (from: string, to: string) => RoutePreview | null;
    hoverRouteFrom: string | null;
    moves: MapMove[];
    onPickMove: (key: string) => void;
    pickedMove: string | null;
    moveConfirm?: MoveConfirm;
  };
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
  /** 戦線から戦線へ師団を移す（from・to が null なら未割り当て。to が undefined なら行き先を選んでもらう） */
  | { kind: 'transfer'; from: CountryId | null; to?: CountryId | null }
  | { kind: 'news' };

// ---------- 看板・数字・時計 ----------

export function Brand({ phone, me }: { phone?: boolean; me: CountryId }) {
  const nat = natBrand(me);
  return (
    <span className={`hq-brand ${phone ? 'ph' : ''}`}>
      {nat && <Emblem id={me} />}
      <span className="hq-brand-txt">
        <b>{nat ? (phone ? nat.short : nat.name) : '参謀本部'}</b>
        <i>{nat ? nat.sub : 'GENERAL STAFF'}</i>
      </span>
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

/** 戦線カードの印（相手国のID。未割り当ては空文字） */
const FREE = '';

/**
 * 戦線バー：国境ごとのカード（相手・割り当て数・攻勢）。押すとその戦線の欄を開く。
 * カードを別のカード（未割当を含む）まで引っぱって離すと、その戦線から師団を移す欄を開く（マウスでも指でも）
 */
export function FrontBar({
  p,
  phone,
  max,
  onOpen,
  onMore,
  onTransfer,
  warOnly,
}: {
  p: HqProps;
  phone?: boolean;
  max: number;
  /** スマホの案：戦争中・攻勢中・割り当てのある戦線だけ出す（平時の隣国は軍の欄で見る） */
  warOnly?: boolean;
  onOpen: (t: CountryId) => void;
  onMore: () => void;
  onTransfer?: (from: CountryId | null, to: CountryId | null) => void;
}) {
  const { view, me, staticData } = p;
  const { targets, touching } = useFronts(view, me, staticData);
  const divs = divisionsOf(view, me);
  const me_ = view.countries[me];
  const rows = targets
    .map((t) => ({ t, n: divs.filter((d) => d.front === t).length, war: atWar(view, me, t), attack: me_.offensives.includes(t) }))
    .filter((r) => !warOnly || r.war || r.attack || r.n > 0);
  rows.sort((a, b) => Number(b.war) - Number(a.war) || b.n - a.n);
  // スマホは全部の戦線を横にスライドして見る。PCは数を絞って「+N」
  const shown = phone ? rows : rows.slice(0, max);
  const scroller = useRef<HTMLDivElement>(null);
  const unassigned = divs.filter((d) => !d.front && !d.garrison).length;
  // 引っぱっている最中のカード（どこから・今どこの上か・指の位置）
  const drag = useRef<{ from: string; x: number; y: number; active: boolean; over: string | null } | null>(null);
  const [dragState, setDragState] = useState<{ from: string; over: string | null; x: number; y: number } | null>(null);
  // 引っぱり終えた直後に来るクリックだけを無視する（指が動いたときはクリックが来ないことがあるので、時刻で区切る）
  const suppressUntil = useRef(0);
  const count = (key: string) => (key === FREE ? unassigned : rows.find((r) => r.t === key)?.n ?? 0);
  const nameOf = (key: string) => (key === FREE ? '未割当' : view.countries[key].name);
  const canDrop = (from: string, to: string) => from !== to && (to === FREE || touching.has(to));
  /** 指の下の戦線カード（移せるところだけ） */
  const overAt = (from: string, x: number, y: number): string | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const k = (el as HTMLElement).closest?.('[data-front]')?.getAttribute('data-front');
      if (k !== null && k !== undefined) return canDrop(from, k) ? k : null;
    }
    return null;
  };
  const down = (key: string) => (e: React.PointerEvent) => {
    suppressUntil.current = 0; // 新しく触った指は、前の引っぱりと関係ない
    if (!onTransfer || (e.pointerType === 'mouse' && e.button !== 0) || count(key) === 0) return;
    drag.current = { from: key, x: e.clientX, y: e.clientY, active: false, over: null };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.active) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      // 指は押すだけでも少し動くので、マウスより大きく動いてから引っぱりとみなす（押したつもりが引っぱり扱いになって欄が開かないのを防ぐ）
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 8 : 14)) return;
      // スマホの横に流れる列：横へ滑らせたのは列を送る動き。引っぱって移すのは上へ引き出したときだけ
      if (phone && d.from !== FREE && Math.abs(dx) > Math.abs(dy)) {
        drag.current = null;
        return;
      }
      d.active = true;
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // すでに離れた指は無視
      }
    }
    d.over = overAt(d.from, e.clientX, e.clientY);
    setDragState({ from: d.from, over: d.over, x: e.clientX, y: e.clientY });
    // スマホ：引っぱったまま列の端に寄せると、隠れているカードが出てくるよう列を送る
    const sc = scroller.current;
    if (sc) {
      const r = sc.getBoundingClientRect();
      if (e.clientX < r.left + 36) sc.scrollLeft -= 14;
      else if (e.clientX > r.right - 36) sc.scrollLeft += 14;
    }
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.active) return;
    suppressUntil.current = performance.now() + 400;
    setDragState(null);
    // 離した場所で決める（最後の移動がまだ反映されていなくても取りこぼさない）
    const over = e.type === 'pointerup' ? overAt(d.from, e.clientX, e.clientY) : null;
    if (over !== null) onTransfer?.(d.from === FREE ? null : d.from, over === FREE ? null : over);
  };
  const click = (fn: () => void) => () => {
    if (performance.now() < suppressUntil.current) {
      suppressUntil.current = 0;
      return;
    }
    fn();
  };
  const cardCls = (key: string) => (dragState ? (dragState.from === key ? 'fb-from' : dragState.over === key ? 'fb-over' : canDrop(dragState.from, key) ? 'fb-can' : 'fb-no') : '');
  const handlers = (key: string) => ({ onPointerDown: down(key), onPointerMove: move, onPointerUp: up, onPointerCancel: up, 'data-front': key });
  return (
    <div className={`hq-frontbar ${phone ? 'ph' : ''} ${dragState ? 'dragging' : ''}`}>
      {!phone && <div className="hq-fb-title">戦線</div>}
      {shown.length === 0 && <span className="hq-front empty muted">{warOnly ? '戦争中の戦線はありません' : '接している国がありません'}</span>}
      {(() => {
        const cards = shown.map((r) => {
          const c = view.countries[r.t];
          return (
          <button
            key={r.t}
            className={`hq-front ${r.war ? 'war' : ''} ${r.attack ? 'attack' : ''} ${cardCls(r.t)}`}
            onClick={click(() => onOpen(r.t))}
            title={`${c.name}の戦線：割り当て・攻勢（ほかの戦線のカードへ引っぱると師団を移せます）`}
            {...handlers(r.t)}
          >
            <Flag id={r.t} color={c.color} name={c.name} size="sm" />
            <span className="hq-front-name">{c.name}</span>
            <b className="hq-front-n">{r.n}</b>
            <span className={`hq-front-st ${r.attack ? 'atk' : r.war ? 'def' : ''}`}>{r.attack ? '攻勢' : r.war ? '守り' : '平時'}</span>
          </button>
          );
        });
        // スマホ：横に指を滑らせると列が流れる（上へ引き出すとカードを別の戦線へ移せる）
        return phone ? (
          <div className="hq-fb-scroll" ref={scroller}>
            {cards}
          </div>
        ) : (
          cards
        );
      })()}
      {!phone && rows.length > max && (
        <button className="hq-front more" onClick={onMore} title="すべての戦線（軍の欄）">
          +{rows.length - max}
        </button>
      )}
      <button className={`hq-front free ${cardCls(FREE)}`} onClick={click(onMore)} title="割り当てていない師団（軍の欄）。戦線のカードへ引っぱると割り当てられます" {...handlers(FREE)}>
        未割当 <b>{unassigned}</b>
      </button>
      {dragState && (
        <div className="hq-front-ghost" style={{ transform: `translate(${dragState.x + 14}px, ${dragState.y - 40}px)` }} aria-hidden="true">
          {dragState.over !== null ? `${nameOf(dragState.from)} → ${nameOf(dragState.over)}` : `${nameOf(dragState.from)}から移す`}
        </div>
      )}
    </div>
  );
}

/** 戦線から戦線へ移す欄：行き先と数を選ぶ。戦闘中・移動中でない、行き先に近い師団から選ぶ */
function TransferPop({ p, from, to: to0, onDone }: { p: HqProps; from: CountryId | null; to?: CountryId | null; onDone: () => void }) {
  const { view, me, onCommand, pushToast } = p;
  const { targets, touching } = useFronts(view, me, p.staticData);
  const pool = divisionsOf(view, me).filter((d) => (d.front ?? null) === from && (from !== null || !d.garrison));
  const dests: (CountryId | null)[] = [...targets.filter((t) => t !== from && touching.has(t)), ...(from === null ? [] : [null])];
  const [to, setTo] = useState<CountryId | null | undefined>(to0 !== undefined ? to0 : dests.length === 1 ? dests[0] : undefined);
  const [n, setN] = useState(() => Math.max(1, Math.ceil(pool.length / 2)));
  const count = Math.min(n, pool.length);
  const name = (t: CountryId | null) => (t === null ? '未割当' : view.countries[t].name);
  const run = () => {
    if (to === undefined || count === 0) return;
    const ids = pickTransfer(view, me, from, to, count);
    onCommand({ type: 'assignFront', countryId: me, divisionIds: ids, targetCountryId: to ?? me });
    pushToast(`${ids.length}師団を${name(from)}${from ? 'の戦線' : ''}から${to ? `${name(to)}の戦線へ移しました` : '外しました（未割当）'}`, 'info');
    onDone();
  };
  if (pool.length === 0) return <div className="muted">{name(from)}の戦線には師団がいません。</div>;
  return (
    <div className="hq-transfer">
      <div className="hq-tr-row">
        <span className="hq-tr-k">から</span>
        <span className="hq-tr-from">
          {from ? <Flag id={from} color={view.countries[from].color} name={name(from)} size="sm" /> : null}
          <b>{name(from)}</b>
          <span className="muted">（{pool.length}師団）</span>
        </span>
      </div>
      <div className="hq-tr-row">
        <span className="hq-tr-k">へ</span>
        <div className="hq-tr-dests">
          {dests.length === 0 && <span className="muted">移せる戦線がありません</span>}
          {dests.map((t) => (
            <button key={t ?? 'free'} className={`hq-act sm ${to === t ? 'on' : ''}`} onClick={() => setTo(t)}>
              {t && <Flag id={t} color={view.countries[t].color} name={name(t)} size="sm" />}
              {name(t)}
              {t && atWar(view, me, t) && <span className="hq-accent">戦争中</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="hq-tr-row">
        <span className="hq-tr-k">数</span>
        <div className="hq-tr-num">
          <button className="hq-act sm" onClick={() => setN(Math.max(1, count - 1))} disabled={count <= 1} aria-label="1つ減らす">
            －
          </button>
          <b aria-live="polite">{count}</b>
          <button className="hq-act sm" onClick={() => setN(Math.min(pool.length, count + 1))} disabled={count >= pool.length} aria-label="1つ増やす">
            ＋
          </button>
          <button className="hq-act sm" onClick={() => setN(Math.max(1, Math.ceil(pool.length / 2)))}>
            半分
          </button>
          <button className="hq-act sm" onClick={() => setN(pool.length)}>
            全部
          </button>
        </div>
      </div>
      <button className="hq-act primary hq-tr-go" disabled={to === undefined || count === 0} onClick={run}>
        {to === undefined ? '行き先を選んでください' : `${count}師団を${name(to)}${to ? 'へ移す' : 'にする'}`}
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

  const assign = (t: CountryId, all: string[], line?: string[]) => {
    // 守備の師団は国境へ回さない
    const ids = all.filter((id) => !view.divisions[id]?.garrison);
    if (ids.length === 0) {
      pushToast('守備の師団は国境へ割り当てられません（先に守備を解いてください）');
      return;
    }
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
    const ids = p.selectedDivs.filter((id) => !view.divisions[id]?.garrison);
    if (ids.length === 0) {
      if (p.selectedDivs.length > 0) pushToast('守備の師団は集結では動きません（先に守備を解いてください）');
      return;
    }
    onCommand({ type: 'rallyCapital', countryId: me, divisionIds: ids });
    pushToast(`${ids.length}師団を首都${view.states[view.countries[me].capital]?.name ?? ''}へ集結`, 'info');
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
export type CmdAct = { key: string; label: string; title: string; on: () => void; disabled?: boolean; primary?: boolean; danger?: boolean; alert?: boolean; toggled?: boolean };

/** 選んだ州に出す命令の一覧（コマンドバーと、スマホの別の形の命令欄で同じものを使う）。州を選んでいなければ null */
export function useCmdModel({ p, phone, narrow, pop, setPop, onBox }: CmdProps) {
  const { view, me, selectedState, selectedDivs, offshore } = p;
  const orders = useOrders(p, setPop);
  // 宣戦布告の確かめ中の国（もう一度押すと通告する）
  const [warAsk, setWarAsk] = useState<CountryId | null>(null);
  const [peaceAsk, setPeaceAsk] = useState<CountryId | null>(null);
  const s = selectedState ? view.states[selectedState] : null;
  if (!s) return null;
  const owner = view.countries[s.owner];
  const here = divisionsIn(view, s.id);
  const mine = offshore ? offshoreDivisions(view, me, s.id, offshore) : here.filter((d) => d.owner === me);
  const has = selectedDivs.length > 0 && !offshore;
  // 撤退先（自国の師団がいる、味方の州のときだけ）と、負けそうか
  const retreatTo = has && isFriendly(view, me, s.owner) ? retreatTarget(view, orders.adjacency, me, s.id) : null;
  const losing = losingAt(view, me, s.id);
  type Act = CmdAct;
  const acts: Act[] = [
    { key: 'move', label: '移動', title: '選んだ師団の行き先を、次に押した州にする（遠くても道を探します）', on: p.onFarMove, disabled: !has, primary: true },
    { key: 'box', label: '範囲', title: '地図を引っぱって四角で囲むと、中の自国の師団をまとめて選びます', on: onBox },
    { key: 'line', label: 'ライン', title: '国境をなぞって、その近くだけに選んだ師団を割り当てる', on: () => orders.run('line'), disabled: !has },
    { key: 'assign', label: '割当', title: '選んだ師団を、この州が接している国境に割り当てる', on: () => orders.run('assign'), disabled: !has },
    { key: 'attack', label: '攻勢', title: 'この州が接している国境に攻勢をかける（使う師団の数を選ぶ）', on: () => orders.run('offensive') },
    { key: 'rally', label: '集結', title: '選んだ師団を首都へ向かわせる', on: orders.rally, disabled: !has },
  ];
  // 自国か同盟国の州を押したとき：ほかの州にいる自国の師団を、この州に集める（数を選ぶ）
  if (!offshore && isFriendly(view, me, s.owner)) {
    const gatherOn = pop?.kind === 'amount' && pop.mode.kind === 'rally' && pop.mode.to === s.id;
    acts.splice(acts.findIndex((a) => a.key === 'rally'), 0, {
      key: 'gather',
      label: phone ? 'ここに集結' : 'ここに集結…',
      title: `ほかの州にいる自国の師団を、数を選んで${s.name}に集める（集結を解除すると元の国境・州へ戻ります）`,
      on: () => setPop(gatherOn ? null : { kind: 'amount', mode: { kind: 'rally', to: s.id } }),
      toggled: gatherOn,
    });
    // この州の守備：数を選んで割り当てる（守備の師団は、ほかの割り当てでは動かない）
    const guardOn = pop?.kind === 'amount' && pop.mode.kind === 'guard' && pop.mode.to === s.id;
    const guards = divisionsOf(view, me).filter((d) => d.garrison === s.id).length;
    acts.splice(acts.findIndex((a) => a.key === 'gather'), 0, {
      key: 'guard',
      label: `${phone ? '守備' : '守備…'}${guards > 0 ? ` ${guards}` : ''}`,
      title: `${s.name}の守備に師団を割り当てる（国境の割り当て・範囲で選ぶ・集結では動かなくなります）`,
      on: () => setPop(guardOn ? null : { kind: 'amount', mode: { kind: 'guard', to: s.id } }),
      toggled: guardOn || guards > 0,
    });
  }
  acts.push(
    {
      key: 'retreat',
      label: '撤退',
      title: retreatTo ? `選んだ師団を、隣でいちばん安全な${view.states[retreatTo].name}へ下げる` : '下げられる味方の州が隣にありません',
      on: () => p.onRetreat(selectedDivs),
      disabled: !has || !retreatTo,
      danger: true,
      alert: has && !!retreatTo && losing,
    },
  );
  // ほかの国（味方でない）の州を押したとき：その国への宣戦布告・割り当て・攻勢のオンオフをここで出す
  const other = s.owner;
  const foreign = !offshore && mine.length === 0 && other !== me && !isFriendly(view, me, other);
  const cActs: Act[] = [];
  let cTag: { text: string; cls: string } | null = null;
  if (foreign) {
    const oc = view.countries[other];
    const war = atWar(view, me, other);
    const decl = view.declarations.find((d) => (d.from === me && d.to === other) || (d.from === other && d.to === me));
    // 割り当て・攻勢は戦線バーと同じく、国境（海の道を含む）が接している国と、同盟国に接している敵だけ
    const touch = orders.touching.has(other);
    const assigned = divisionsOf(view, me).filter((d) => d.front === other);
    const on = view.countries[me].offensives.includes(other);
    const dead = !!oc.capitulated || !!view.countries[me].capitulated;
    const truce = truceLeft(view, me, other);
    cTag = war ? { text: '戦争中', cls: 'danger' } : decl ? { text: `開戦まで${decl.daysLeft}日`, cls: 'warn' } : truce > 0 ? { text: `停戦中・${truce}日`, cls: 'ok' } : { text: '平時', cls: '' };
    if (war && !dead) {
      const block = peaceBlock(view, me, other);
      if (peaceAsk === other && !block) {
        cActs.push({
          key: 'peace-yes',
          label: '停戦を申し込む',
          title: `${oc.name}に停戦を申し込む（今の前線で戦いが止まります）`,
          on: () => {
            p.onCommand({ type: 'proposePeace', countryId: me, targetCountryId: other });
            setPeaceAsk(null);
            p.pushToast(`${oc.name}に停戦を申し込みました`, 'info');
          },
          primary: true,
        });
        cActs.push({ key: 'peace-no', label: 'やめる', title: '停戦の申し込みをやめる', on: () => setPeaceAsk(null) });
      } else {
        cActs.push({ key: 'peace', label: block === '停戦を申込中' ? '申込中' : '停戦…', title: block ?? `${oc.name}に停戦を申し込む（押したあと、もう一度確かめます）`, on: () => setPeaceAsk(other), disabled: !!block });
      }
    }
    if (!war && !decl && !dead && truce === 0) {
      if (warAsk === other) {
        cActs.push({
          key: 'war-yes',
          label: '本当に宣戦する',
          title: `${oc.name}に宣戦を通告する`,
          on: () => {
            p.onCommand({ type: 'declareWar', countryId: me, targetCountryId: other });
            setWarAsk(null);
            p.pushToast(`${oc.name}に宣戦を通告しました`, 'info');
          },
          danger: true,
          alert: true,
        });
        cActs.push({ key: 'war-no', label: 'やめる', title: '宣戦布告をやめる', on: () => setWarAsk(null) });
      } else {
        cActs.push({ key: 'war', label: '宣戦布告', title: `${oc.name}に宣戦布告する（押したあと、もう一度確かめます）`, on: () => setWarAsk(other), danger: true });
      }
    }
    cActs.push({
      key: 'c-assign',
      label: phone ? '割当' : '割り当て…',
      title: touch ? `数を選んで、${oc.name}の国境へ師団を割り当てる` : `${oc.name}とは自国も同盟国も接していないので割り当てられません`,
      on: () => setPop({ kind: 'amount', mode: { kind: 'assign', target: other } }),
      disabled: !touch || dead,
    });
    cActs.push({
      key: 'c-attack',
      label: `攻勢 ${on ? 'ON' : 'OFF'}`,
      title: on
        ? `${oc.name}への攻勢をやめる`
        : !touch
          ? `${oc.name}とは自国も同盟国も接していないので攻勢をかけられません`
          : assigned.length === 0
            ? `使う師団を、範囲で選んで${oc.name}の国境へ割り当てて攻め込ませる`
            : war
              ? '使う師団の数を選んで、自動で攻め込ませる'
              : '使う師団の数を選んでおくと、戦争が始まったときに自動で攻め込む',
      on: () => {
        if (on) {
          p.onCommand({ type: 'setOffensive', countryId: me, targetCountryId: other, on: false });
          p.pushToast(`${oc.name}への攻勢をやめました`, 'info');
        } else setPop({ kind: 'amount', mode: { kind: 'offensive', target: other } });
      },
      disabled: dead || (!on && !touch),
      toggled: on,
    });
  }
  const shown = foreign
    ? narrow
      ? cActs.slice(0, 1)
      : phone
        ? cActs
        : [...acts.filter((a) => a.key === 'box'), ...cActs]
    : narrow
      ? acts.slice(0, 1)
      : phone
        ? acts.filter((a) => a.key !== 'attack' && a.key !== 'rally' && (a.key !== 'box' || !has))
        : acts;
  return { s, owner, here, mine, has, shown, cTag };
}

/** コマンドバー：選んだ州・師団に合わせて命令を出す */
export function CmdBar(props: CmdProps) {
  const { p, phone, narrow, pop, setPop, onBox } = props;
  const { view, me, selectedDivs, offshore } = p;
  const m = useCmdModel(props);
  const newsOpen = pop?.kind === 'news';
  const toggleNews = () => setPop(newsOpen ? null : { kind: 'news' });
  if (!m) {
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
              <button className={`hq-act ${pop?.kind === 'amount' && pop.mode.kind === 'rally' && !pop.mode.to ? 'on' : ''}`} onClick={() => setPop({ kind: 'amount', mode: { kind: 'rally' } })} title="自国の師団を首都へ向かわせる（数を選べる）">
                首都に集結…
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  const { s, owner, here, mine, shown, cTag } = m;
  return (
    <div className={`hq-cmdbar ${phone ? 'ph' : ''}`}>
      <div className="hq-cmd-sel">
        <Flag id={s.owner} color={owner.color} name={owner.name} size="sm" />
        <b>
          {s.isCapital && '★'}
          {s.name}
        </b>
        <PlayerTag countryId={s.owner} humanOnly />
        {cTag && <span className={`tag ${cTag.cls}`}>{cTag.text}</span>}
        {offshore && mine.length > 0 && <span className="hq-accent">{view.states[offshore]?.name}の沖</span>}
        {!phone && mine.length === 0 && (
          <span className="muted">
            {owner.name}・勝利点{s.victoryPoints}・工場{isHidden(view, s.owner) ? '？' : s.civFactories + s.milFactories}
            {here.length > 0 && `・${here.length}師団`}
          </span>
        )}
        {phone && mine.length === 0 && !narrow && (
          <span className="muted">
            {owner.name}・工場{isHidden(view, s.owner) ? '？' : s.civFactories + s.milFactories}・勝利点{s.victoryPoints}
          </span>
        )}
      </div>
      {mine.length > 0 && <DivCount mine={mine} selected={selectedDivs} onChange={p.setSelectedDivs} />}
      {offshore && mine.length > 0 ? (
        <span className="muted hq-cmd-hint">{view.states[offshore]?.name}を押すともう一度上陸、{s.name}を押すと帰還</span>
      ) : (
        <div className="hq-cmd-acts">
          {shown.map((a) => (
            <button key={a.key} className={`hq-act ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''} ${a.alert ? 'alert' : ''} ${a.toggled ? 'on' : ''}`} onClick={a.on} disabled={a.disabled} title={a.title}>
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
function FrontPop({ p, target, onTransfer }: { p: HqProps; target: CountryId; onTransfer: () => void }) {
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
      <button className="hq-act hq-tr-open" onClick={onTransfer} disabled={!divisionsOf(p.view, p.me).some((d) => d.front === target)} title="この戦線の師団を、数を選んでほかの戦線へ移す">
        ほかの戦線へ移す…
      </button>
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
    pop.kind === 'news' ? 'ニュース' : pop.kind === 'pick' ? ACTION_LABEL[pop.action] : pop.kind === 'front' ? '戦線' : pop.kind === 'transfer' ? '戦線から戦線へ移す' : pop.mode.kind === 'guard' ? `${p.view.states[pop.mode.to]?.name ?? ''}の守備` : pop.mode.kind === 'rally' ? (pop.mode.to ? `${p.view.states[pop.mode.to]?.name ?? ''}に集結` : '首都に集結') : pop.mode.kind === 'offensive' ? '攻勢' : '割り当て';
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
        {pop.kind === 'front' && <FrontPop key={pop.target} p={p} target={pop.target} onTransfer={() => setPop({ kind: 'transfer', from: pop.target })} />}
        {pop.kind === 'transfer' && <TransferPop key={`${pop.from}>${pop.to}`} p={p} from={pop.from} to={pop.to} onDone={() => setPop(null)} />}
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
