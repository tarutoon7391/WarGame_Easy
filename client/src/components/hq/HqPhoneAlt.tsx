// スマホ画面の新しい案（試作）。?pv=101 指のまわりに丸メニュー / ?pv=104 下に浮かぶドック / ?pv=118 作戦卓 / ?pv=218 作戦卓・すっきり
// 命令の中身（何が押せるか）はコマンドバーと同じ useCmdModel を使い、見せ方だけを変える
import '@fontsource/yuji-syuku/400.css';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import type { CountryId } from '../../../../shared/types';
import { useChat } from '../../lib/chat';
import { atWar, divisionsOf, orgRatio } from '../../lib/game';
import { useLineDraw } from '../../lib/lineDraw';
import { ChatBody, useUnread } from '../ChatPanel';
import { dipInbox } from '../DipExtras';
import { DivCount } from '../DivCount';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';
import { MapView } from '../MapView';
import { PhoneDiplomacy, PhoneFocus, PhoneMilitary, PhoneProduction } from '../phone/PhonePanels';
import { CmdBar, type CmdAct, FrontBar, type HqProps, MenuButton, NewsLine, type Pop, PopPanel, Stats, useCmdModel, useOrders } from './parts';
import './fonts';
import './hq.css';
import './nations.css';
import './phoneVariants.css';
import './phoneAlt.css';
import { natClass, natStyle } from './nations';

export type AltKind = 'ring' | 'dock' | 'desk' | 'desk2';
type PhoneTab = 'mil' | 'prod' | 'focus' | 'dip' | 'chat';
const TABS: { id: PhoneTab; label: string; icon: IconName }[] = [
  { id: 'mil', label: '軍', icon: 'military' },
  { id: 'prod', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'dip', label: '外交', icon: 'diplomacy' },
];
const CHAT_TAB = { id: 'chat' as const, label: '会話', icon: 'chat' as IconName };
/** 丸メニューで、押したあとも開いたままにする命令（もう一度押して確かめるもの） */
const RING_KEEP = new Set(['war', 'peace']);

/** すっきり版で、命令の帯に先に並べる順（押せるものを前に。残りは「ほか」にしまう） */
const STRIP_ORDER = ['move', 'assign', 'guard', 'gather', 'line', 'box', 'retreat'];

/**
 * すっきり版：押した戦線の操作を、左下の付せんのすぐ横の帯に出す。
 * 割り当てていない師団から数を決めて割り当て、攻勢を入れ切りする。閉じるのは、同じ戦線をもう一度押すか、地図を押す。細かい操作（ライン・解除・ほかの戦線へ移す・攻勢の数）は「ほか」で開く
 */
export function FrontStrip({ p, target, setPop }: { p: HqProps; target: CountryId; setPop: (pop: Pop | null) => void }) {
  const { view, me, onCommand, pushToast } = p;
  const orders = useOrders(p, setPop);
  const oc = view.countries[target];
  const mine = view.countries[me];
  const divs = divisionsOf(view, me);
  const free = divs.filter((d) => !d.front && !d.garrison);
  const assigned = divs.filter((d) => d.front === target);
  const war = atWar(view, me, target);
  const decl = view.declarations.find((d) => (d.from === me && d.to === target) || (d.from === target && d.to === me));
  const on = mine.offensives.includes(target);
  const touch = orders.touching.has(target);
  // 最初は、首都にいない師団の数（首都を空にしない。いなければ全部）
  const [n, setN] = useState(() => {
    const away = free.filter((d) => d.stateId !== mine.capital).length;
    return away > 0 ? away : free.length;
  });
  const count = Math.min(n, free.length);
  /** 首都にいない元気な師団から先に選ぶ */
  const pick = () =>
    [...free]
      .sort((a, b) => Number(a.stateId === mine.capital) - Number(b.stateId === mine.capital) || orgRatio(b) - orgRatio(a) || b.strength - a.strength || (a.id < b.id ? -1 : 1))
      .slice(0, count)
      .map((d) => d.id);
  const toggleAttack = () => {
    if (on) {
      onCommand({ type: 'setOffensive', countryId: me, targetCountryId: target, on: false });
      pushToast(`${oc.name}への攻勢をやめました`, 'info');
    } else {
      onCommand({ type: 'setOffensive', countryId: me, targetCountryId: target, on: true, attackerIds: assigned.map((d) => d.id) });
      pushToast(`${assigned.length}師団で${oc.name}へ攻勢`, 'info');
    }
  };
  return (
    <div className="pk-strip blue">
      <span className="pk-strip-name">
        <Flag id={target} color={oc.color} name={oc.name} size="sm" />
        <span className="pk-strip-two">
          <b>{oc.name}</b>
          <span className={war ? 'pk-red' : 'muted'}>
            {war ? '戦争中' : decl ? `開戦まで${decl.daysLeft}日` : '平時'}・{assigned.length}師団
          </span>
        </span>
      </span>
      <span className="pk-num">
        <button className="pk-step" disabled={count <= 0} onClick={() => setN(count - 1)} aria-label="割り当てる数を1つ減らす">
          −
        </button>
        <b aria-live="polite">{count}</b>
        <span className="muted">/{free.length}</span>
        <button className="pk-step" disabled={count >= free.length} onClick={() => setN(count + 1)} aria-label="割り当てる数を1つ増やす">
          ＋
        </button>
        <button className="pk-step wide" disabled={free.length === 0} onClick={() => setN(free.length)}>
          全部
        </button>
      </span>
      <button
        className="pk-stamp red"
        disabled={!touch || count === 0}
        onClick={() => orders.doAction('assign', target, pick())}
        title={touch ? `割り当てていない師団から${count}師団を、${oc.name}の国境へ割り当てる` : `${oc.name}とは自国も同盟国も接していないので割り当てられません`}
      >
        割当
      </button>
      <button
        className={`pk-stamp ${on ? 'alert' : ''}`}
        aria-pressed={on}
        disabled={!on && (!touch || assigned.length === 0)}
        onClick={toggleAttack}
        title={on ? '攻勢をやめる' : assigned.length === 0 ? '先に師団を割り当ててください' : '割り当てた師団で、自動で攻め込ませる（数は「ほか」で変えられます）'}
      >
        {on ? '攻勢中' : '攻勢'}
      </button>
      <button className="pk-stamp" onClick={() => setPop({ kind: 'front', target })} title="ラインを引く・解除・ほかの戦線へ移す・攻勢に使う数">
        ほか
      </button>
    </div>
  );
}

export function HqPhoneAlt({ kind, ...p }: HqProps & { kind: AltKind }) {
  const { view, me, staticData, onCommand } = p;
  const [tab, setTab] = useState<PhoneTab | null>(null);
  const [pop, setPopRaw] = useState<Pop | null>(null);
  const [boxReq, setBoxReq] = useState(0);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [frontsOpen, setFrontsOpen] = useState(false);
  // すっきり版：帯に出している戦線と、帯の上に開いている段（ほかの命令・数を変える）
  const [frontSel, setFrontSel] = useState<CountryId | null>(null);
  const [up, setUp] = useState<'more' | 'count' | null>(null);
  const c = view.countries[me];
  const speeds = staticData.speedOptions;
  const nextSpeed = speeds[(speeds.indexOf(view.speed) + 1) % speeds.length];
  const chat = useChat();
  const unread = useUnread(tab === 'chat');
  const lineDraw = useLineDraw();
  const incoming = view.proposals.some((x) => x.to === me) || dipInbox(view, me).count > 0;
  const focusIdle = !c.currentFocus && !c.capitulated;
  const tabs = chat.enabled ? [...TABS, CHAT_TAB] : TABS;
  const dot = (id: PhoneTab) => (id === 'dip' && incoming) || (id === 'focus' && focusIdle) || (id === 'chat' && unread.total > 0);
  const setPop = (next: Pop | null) => {
    setPopRaw(next);
    if (next) setTab(null);
  };
  const openTab = (t: PhoneTab | null) => {
    setTab(t);
    if (t) {
      setPopRaw(null);
      setFrontsOpen(false);
    }
  };
  const onBox = () => setBoxReq((n) => n + 1);
  const cmdProps = { p, phone: true, pop, setPop, onBox };
  const m = useCmdModel(cmdProps);
  const drawing = lineDraw.active || lineDraw.area;
  const busy = !!p.map.moveConfirm || !!p.orderHint || drawing;

  // 州を選んだら戦線の一覧は閉じる（同じ場所に出るので）
  useEffect(() => {
    if (p.selectedState) setFrontsOpen(false);
    // すっきり版：州を選び直したら、帯は州の命令に戻す
    if (p.selectedState) setFrontSel(null);
    setUp(null);
  }, [p.selectedState]);

  // ---------- 丸メニュー：最後に触った場所に出す ----------
  const boxRef = useRef<HTMLDivElement>(null);
  const lastPt = useRef<{ x: number; y: number } | null>(null);
  const [ring, setRing] = useState<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (r) lastPt.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const openRing = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    setRing(lastPt.current ?? { x: r.width / 2, y: r.height / 2 });
  };
  useEffect(() => {
    if (kind !== 'ring') return;
    if (p.selectedState) openRing();
    else setRing(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.selectedState]);
  const onStateClick = (id: string) => {
    const was = p.selectedState;
    p.onStateClick(id);
    // 選んでいる州をもう一度押したら、閉じた丸メニューをまた出す
    if (kind === 'ring' && id === was) openRing();
  };

  const date = dayToJapanese(view.day).replace(/^(\d+)年/, '$1/').replace('月', '/').replace('日', '');
  const flag = <Flag id={me} color={c.color} name={c.name} size="sm" />;
  const pauseBtn = (
    <button className={`hq-ctl ${view.paused ? 'on' : ''}`} onClick={() => p.onPause(!view.paused)} aria-label={view.paused ? '再開' : '一時停止'}>
      {view.paused ? '▶' : '❚❚'}
    </button>
  );
  const speedBtn = (
    <button className="hq-ctl wide" onClick={() => p.onSpeed(nextSpeed)} aria-label={`速度を切り替える（今は1日${view.speed}秒）`}>
      {`1日${view.speed}秒`}
    </button>
  );
  const pausedTag = view.paused && !view.gameOver && <span className="hq-paused">停止中</span>;

  const drawer = tab && (
    <>
      {tab === 'mil' && <PhoneMilitary view={view} me={me} onCommand={onCommand} staticData={staticData} />}
      {tab === 'prod' && <PhoneProduction view={view} me={me} onCommand={onCommand} />}
      {tab === 'focus' && <PhoneFocus view={view} me={me} onCommand={onCommand} staticData={staticData} />}
      {tab === 'dip' && <PhoneDiplomacy view={view} me={me} onCommand={onCommand} staticData={staticData} selectedState={p.selectedState} />}
      {tab === 'chat' && chat.enabled && <ChatBody phone view={view} me={me} />}
    </>
  );
  const fronts = (
    <FrontBar
      p={p}
      phone
      max={4}
      warOnly
      onOpen={(t) => setPop({ kind: 'front', target: t })}
      onTransfer={(from, to) => setPop({ kind: 'transfer', from, to })}
      onMore={() => openTab('mil')}
    />
  );
  const divs = divisionsOf(view, me);
  const unassigned = divs.filter((d) => !d.front && !d.garrison).length;
  const warWith: CountryId[] = [...new Set(view.wars.flatMap((w) => (w.a === me ? [w.b] : w.b === me ? [w.a] : [])))];
  const frontsBtn = (
    <button className={`pk-fronts-btn ${frontsOpen ? 'on' : ''}`} onClick={() => setFrontsOpen(!frontsOpen)} aria-expanded={frontsOpen}>
      <span>戦線</span>
      <b>{warWith.length}</b>
      <span className="muted">未割当 {unassigned}</span>
      <span>{frontsOpen ? '▾' : '▴'}</span>
    </button>
  );
  const toolsBtn = (
    <button className={`pv-more ${toolsOpen ? 'on' : ''}`} onClick={() => setToolsOpen(!toolsOpen)} aria-label="地図のボタン（自国へ・世界全体・範囲・同盟）" aria-expanded={toolsOpen}>
      {toolsOpen ? '×' : '⋯'}
    </button>
  );
  /** 選んだ州の名前と、国のようす（戦争中など） */
  const selName = m && (
    <span className="pk-selname">
      <Flag id={m.s.owner} color={m.owner.color} name={m.owner.name} size="sm" />
      <b>
        {m.s.isCapital && '★'}
        {m.s.name}
      </b>
      {m.cTag && <span className={`tag ${m.cTag.cls}`}>{m.cTag.text}</span>}
    </span>
  );
  const divCount = m && m.mine.length > 0 && <DivCount mine={m.mine} selected={p.selectedDivs} onChange={p.setSelectedDivs} />;
  const offshoreHint = m && p.offshore && m.mine.length > 0 && (
    <span className="muted">
      {view.states[p.offshore]?.name}を押すともう一度上陸、{m.s.name}を押すと帰還
    </span>
  );

  const rootCls = [
    'hq',
    'hq-ph',
    'pv',
    'pk',
    kind === 'desk2' ? 'pk-desk pk-desk2' : `pk-${kind}`,
    'pv-calm',
    'pv-tools-more',
    toolsOpen ? 'tools-open' : '',
    kind === 'dock' ? 'pv-drawer-sheet' : 'pv-drawer-mini',
    p.selectedState ? 'pv-sel' : '',
    natClass(me),
    tab ? 'drawer-open' : '',
    pop ? 'pop-open' : '',
  ].join(' ');

  const map = (
    <MapView
      view={view}
      edges={staticData.edges}
      me={me}
      selectedState={p.selectedState}
      moveTargets={p.moveTargets}
      onStateClick={onStateClick}
      onPickOffshore={p.onPickOffshore}
      canDragFrom={p.canDragFrom}
      onDragOrder={p.onDragOrder}
      onBackgroundClick={() => {
        if (pop?.kind === 'news') setPopRaw(null);
        setFrontsOpen(false);
        setFrontSel(null);
        p.onBackgroundClick();
      }}
      onBoxSelect={p.onBoxSelect}
      groupStates={p.groupStates}
      orderHint={p.orderHint}
      boxRequest={boxReq}
      {...p.map}
    />
  );
  const drawerEl = tab && (
    <div className={`hq-drawer ${drawing ? 'drawing' : ''}`} key={tab}>
      {drawer}
    </div>
  );
  const popEl = pop && <PopPanel p={p} pop={pop} setPop={setPop} phone />;

  // ================= 01 指のまわりに丸メニュー =================
  if (kind === 'ring') {
    const acts = m && !(p.offshore && m.mine.length > 0) ? m.shown : [];
    const showRing = !!ring && acts.length > 0 && !tab && !pop && !busy;
    const n = acts.length;
    const R = n <= 4 ? 72 : n <= 6 ? 84 : 94;
    const box = boxRef.current?.getBoundingClientRect();
    const W = box?.width ?? 844;
    const H = box?.height ?? 390;
    const cx = ring ? Math.min(Math.max(ring.x, R + 36), W - R - 36) : 0;
    const cy = ring ? Math.min(Math.max(ring.y, R + 30), H - R - 62) : 0;
    const press = (a: CmdAct) => {
      a.on();
      if (!RING_KEEP.has(a.key)) setRing(null);
    };
    return (
      <div className={rootCls} style={natStyle(me)}>
        <div className="hq-pbody">
          <div className="hq-mapbox" ref={boxRef} onPointerDownCapture={onDown}>
            {map}
            <div className="hq-frame" aria-hidden="true" />
            {showRing && <div className="pk-ring-dim" style={{ background: `radial-gradient(circle at ${cx}px ${cy}px, transparent ${R + 30}px, rgba(0,0,0,0.45) ${R + 80}px)` }} />}
            <div className="pk-chip tl">
              {flag}
              <span className="hq-date">{date}</span>
              {pausedTag}
              {pauseBtn}
              {speedBtn}
            </div>
            <div className="pk-chip tr">
              <Stats view={view} me={me} short />
              {tabs.map((t) => (
                <button key={t.id} className={`pk-tabicon ${tab === t.id ? 'on' : ''}`} onClick={() => openTab(tab === t.id ? null : t.id)} aria-label={t.label} aria-pressed={tab === t.id}>
                  <Icon name={t.icon} decorative />
                  {dot(t.id) && tab !== t.id && <span className="dot" />}
                </button>
              ))}
              <MenuButton onMenu={p.onMenu} />
            </div>
            {toolsBtn}
            {showRing && (
              <div className="pk-ring" style={{ left: cx, top: cy }}>
                <div className="pk-ring-hub" />
                {acts.map((a, i) => {
                  const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
                  return (
                    <button
                      key={a.key}
                      className={`pk-rb ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''} ${a.alert ? 'alert' : ''} ${a.toggled ? 'on' : ''}`}
                      style={{ left: Math.cos(ang) * R, top: Math.sin(ang) * R * 0.88 }}
                      onClick={() => press(a)}
                      disabled={a.disabled}
                      title={a.title}
                    >
                      {a.label}
                    </button>
                  );
                })}
              </div>
            )}
            {popEl}
            {drawerEl}
            {!tab && !busy && (
              <div className={`pk-bottom ${drawing ? 'drawing' : ''}`}>
                {frontsOpen && !m && <div className="pk-fronts-open">{fronts}</div>}
                <div className="pk-bottom-row">
                  {frontsBtn}
                  {m ? (
                    <div className="pk-pill pk-selpill">
                      {selName}
                      {offshoreHint || divCount}
                      {!showRing && !offshoreHint && (
                        <button className="hq-act" onClick={openRing}>
                          命令
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="pk-pill pk-news">
                      <NewsLine view={view} me={me} open={pop?.kind === 'news'} onToggle={() => setPop(pop?.kind === 'news' ? null : { kind: 'news' })} />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ================= 04 下に浮かぶドック =================
  if (kind === 'dock') {
    return (
      <div className={rootCls} style={natStyle(me)}>
        <div className="hq-pbody">
          <div className="hq-mapbox">
            {map}
            <div className="hq-frame" aria-hidden="true" />
            <div className="pk-chip tc">
              {flag}
              <span className="hq-date">{date}</span>
              {pausedTag}
              {p.pending > 0 && !view.paused && <span className="hq-pending">命令{p.pending}</span>}
              {pauseBtn}
              {speedBtn}
            </div>
            <div className="pk-chip tr">
              <Stats view={view} me={me} short />
            </div>
            {toolsBtn}
            {popEl}
            {drawerEl}
            {!tab && (
              <div className={`pk-above ${drawing ? 'drawing' : ''}`}>
                {frontsOpen && !p.selectedState ? <div className="pk-fronts-open">{fronts}</div> : <CmdBar {...cmdProps} />}
              </div>
            )}
            <div className={`pk-dock ${drawing ? 'drawing' : ''}`}>
              <button className={`pk-dk ${!tab ? 'on' : ''}`} onClick={() => openTab(null)}>
                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                  <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14" />
                </svg>
                <span>地図</span>
              </button>
              {tabs.map((t) => (
                <button key={t.id} className={`pk-dk ${tab === t.id ? 'on' : ''}`} onClick={() => openTab(tab === t.id ? null : t.id)} aria-pressed={tab === t.id}>
                  <Icon name={t.icon} decorative />
                  <span>{t.label}</span>
                  {dot(t.id) && tab !== t.id && <span className="dot" />}
                </button>
              ))}
              <button className={`pk-dk ${frontsOpen ? 'on' : ''}`} onClick={() => (tab ? (openTab(null), setFrontsOpen(true)) : setFrontsOpen(!frontsOpen))} aria-expanded={frontsOpen}>
                <b className="pk-dk-n">{warWith.length}</b>
                <span>戦線</span>
              </button>
              <button className="pk-dk" onClick={p.onMenu}>
                <b className="pk-dk-n">≡</b>
                <span>メニュー</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const [yy, rest2] = dayToJapanese(view.day).split('年');
  const showa = Number(yy) - 1925;
  const era = showa >= 1 ? `昭和${showa}年` : `${yy}年`;

  // ================= 18b 作戦卓・すっきり（上は細い帯、命令と戦線の操作は下の帯1本） =================
  if (kind === 'desk2') {
    // 左下の付せん：戦争中・攻勢中・割り当てのある戦線だけ（戦争中を先に）
    const frontIds: CountryId[] = [...new Set([...warWith, ...c.offensives, ...divs.flatMap((d) => (d.front ? [d.front] : []))])].filter((t) => !!view.countries[t]);
    const frontRows = frontIds.length > 4 ? frontIds.slice(0, 3) : frontIds;
    const stamp = (a: CmdAct, after?: () => void) => (
      <button
        key={a.key}
        className={`pk-stamp ${a.primary || a.danger ? 'red' : ''} ${a.alert ? 'alert' : ''} ${a.toggled ? 'on' : ''}`}
        onClick={() => {
          a.on();
          after?.();
        }}
        disabled={a.disabled}
        title={a.title}
      >
        {a.label}
      </button>
    );
    // 州の命令：ほかの国の州はそのまま全部（多くて4つ）。自国・味方の州は押せるものから3つ、残りは「ほか」
    const foreign = !!m && m.shown.some((a) => a.key.startsWith('c-') || a.key.startsWith('war') || a.key.startsWith('peace'));
    const acts: CmdAct[] = !m
      ? []
      : foreign
        ? // 割当は、押した国の戦線の帯に切り替える（数をその場で決める）
          m.shown.map((a) => (a.key === 'c-assign' ? { ...a, on: () => setFrontSel(m.s.owner) } : a))
        : [...m.shown].sort((a, b) => Number(!!b.alert) - Number(!!a.alert) || Number(!!a.disabled) - Number(!!b.disabled) || STRIP_ORDER.indexOf(a.key) - STRIP_ORDER.indexOf(b.key));
    const main = foreign ? acts : acts.slice(0, 3);
    const rest = foreign ? [] : acts.slice(3);
    const showFront = frontSel && view.countries[frontSel] ? frontSel : null;
    const pickFront = (t: CountryId) => {
      setPopRaw(null);
      setUp(null);
      setTab(null);
      setFrontSel(frontSel === t ? null : t);
    };
    return (
      <div className={rootCls} style={natStyle(me)}>
        <div className="hq-pbody">
          <div className="hq-mapbox">
            {map}
            <div className="pk-paper" aria-hidden="true" />
            <div className="pk-topbar">
              <div className="pk-tape tl">
                {flag}
                <span className="pk-tape-date">
                  {era} {rest2}
                </span>
                {pausedTag}
                <button className={`pk-stamp ${view.paused ? 'red' : ''}`} onClick={() => p.onPause(!view.paused)}>
                  {view.paused ? '進める' : '止める'}
                </button>
                <button className="pk-stamp" onClick={() => p.onSpeed(nextSpeed)} aria-label={`速度を切り替える（今は1日${view.speed}秒）`}>
                  1日{view.speed}秒
                </button>
                <Stats view={view} me={me} short />
              </div>
              <div className="pk-tape tr">
                {tabs
                  .filter((t) => t.id !== 'mil')
                  .map((t) => (
                    <button key={t.id} className={`pk-word ${tab === t.id ? 'on' : ''}`} onClick={() => openTab(tab === t.id ? null : t.id)} aria-pressed={tab === t.id}>
                      {t.label}
                      {dot(t.id) && tab !== t.id && <span className="pk-reddot" />}
                    </button>
                  ))}
                <button className="pk-word" onClick={p.onMenu}>
                  目次
                </button>
              </div>
            </div>
            {toolsBtn}
            {/* 左下の戦線の付せんは、いつも出したままにする。押すと、すぐ横の帯にその戦線の操作が出る */}
            <div className="pk-note blue bl">
              <i className="pk-pin" />
              <div className="pk-note-h">戦線</div>
              {frontIds.length === 0 && <div className="muted">戦争はしていません</div>}
              {frontRows.map((t) => {
                const oc = view.countries[t];
                const n = divs.filter((d) => d.front === t).length;
                return (
                  <button key={t} className={`pk-line ${showFront === t ? 'on' : ''}`} onClick={() => pickFront(t)} aria-pressed={showFront === t}>
                    <Flag id={t} color={oc.color} name={oc.name} size="sm" />
                    <span className="pk-line-name">{oc.name}</span>
                    <b>{n}</b>
                  </button>
                );
              })}
              {frontIds.length > frontRows.length && (
                <button className="pk-line" onClick={() => openTab('mil')}>
                  <span className="pk-line-name">ほかの戦線</span>
                  <b>{frontIds.length - frontRows.length}</b>
                  <span className="muted">›</span>
                </button>
              )}
              <button className={`pk-line ${tab === 'mil' ? 'on' : ''}`} onClick={() => openTab(tab === 'mil' ? null : 'mil')} aria-pressed={tab === 'mil'}>
                <span className="pk-line-name">未割当</span>
                <b>{unassigned}</b>
                <span className="muted">›</span>
              </button>
            </div>
            {!tab && !busy && !pop && (
              <div className="pk-bar">
                {showFront ? (
                  <FrontStrip key={showFront} p={p} target={showFront} setPop={setPop} />
                ) : m ? (
                  <>
                    {up === 'count' && divCount && <div className="pk-strip pink up">{divCount}</div>}
                    {up === 'more' && rest.length > 0 && <div className="pk-strip pink up">{rest.map((a) => stamp(a, () => setUp(null)))}</div>}
                    <div className="pk-strip pink">
                      {selName}
                      {m.mine.length > 0 && (
                        <button className={`pk-count ${up === 'count' ? 'on' : ''}`} onClick={() => setUp(up === 'count' ? null : 'count')} aria-expanded={up === 'count'}>
                          <b>
                            {p.selectedDivs.length}/{m.mine.length}師団
                          </b>
                          <span>数を変える</span>
                        </button>
                      )}
                      {offshoreHint || (
                        <>
                          {main.map((a) => stamp(a))}
                          {rest.length > 0 && (
                            <button className={`pk-stamp ${up === 'more' ? 'on' : ''}`} onClick={() => setUp(up === 'more' ? null : 'more')} aria-expanded={up === 'more'}>
                              ほか
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="pk-strip pink idle">
                    <NewsLine view={view} me={me} open={false} onToggle={() => setPop({ kind: 'news' })} />
                  </div>
                )}
              </div>
            )}
            {popEl}
            {drawerEl}
          </div>
        </div>
      </div>
    );
  }

  // ================= 18 作戦卓（紙の地図と付箋） =================
  return (
    <div className={rootCls} style={natStyle(me)}>
      <div className="hq-pbody">
        <div className="hq-mapbox">
          {map}
          <div className="pk-paper" aria-hidden="true" />
          <div className="pk-note yellow tl">
            <i className="pk-pin" />
            <div className="pk-note-h">
              {era} {rest2}
            </div>
            <div>
              {flag} {c.name}
              {pausedTag}
            </div>
            <Stats view={view} me={me} short />
            <div className="pk-stamps">
              <button className={`pk-stamp ${view.paused ? 'red' : ''}`} onClick={() => p.onPause(!view.paused)}>
                {view.paused ? '進める' : '止める'}
              </button>
              <button className="pk-stamp" onClick={() => p.onSpeed(nextSpeed)}>
                1日{view.speed}秒
              </button>
            </div>
          </div>
          <div className="pk-note yellow tr">
            <i className="pk-pin" />
            {tabs.map((t) => (
              <button key={t.id} className={`pk-word ${tab === t.id ? 'on' : ''}`} onClick={() => openTab(tab === t.id ? null : t.id)} aria-pressed={tab === t.id}>
                {t.label}
                {dot(t.id) && tab !== t.id && <span className="pk-reddot" />}
              </button>
            ))}
            <button className="pk-word" onClick={p.onMenu}>
              目次
            </button>
          </div>
          {toolsBtn}
          {/* 左下の戦線の付せんは、軍を開いたときや命令の途中でも出したままにする */}
          <div className="pk-note blue bl">
            <i className="pk-pin" />
            <div className="pk-note-h">戦線</div>
            {warWith.length === 0 && <div className="muted">戦争はしていません</div>}
            {warWith.map((t) => {
              const oc = view.countries[t];
              const n = divs.filter((d) => d.front === t).length;
              return (
                <button key={t} className="pk-line" onClick={() => setPop({ kind: 'front', target: t })}>
                  <Flag id={t} color={oc.color} name={oc.name} size="sm" />
                  <span>{oc.name}</span>
                  <b>{n}</b>
                  <span className="muted">師団</span>
                </button>
              );
            })}
            <button className="pk-line" onClick={() => openTab('mil')}>
              <span>未割当</span>
              <b>{unassigned}</b>
              <span className="muted">師団 ›</span>
            </button>
          </div>
          {!tab && !busy && (
            <div className={`pk-note pink br ${m ? 'sel' : ''}`}>
              <i className="pk-pin" />
              {m ? (
                <>
                  <div className="pk-note-h">{selName}</div>
                  {divCount}
                  {offshoreHint || (
                    <div className="pk-stamps">
                      {m.shown.map((a) => (
                        <button key={a.key} className={`pk-stamp ${a.primary || a.danger ? 'red' : ''} ${a.alert ? 'alert' : ''} ${a.toggled ? 'on' : ''}`} onClick={a.on} disabled={a.disabled} title={a.title}>
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="pk-note-h">速報</div>
                  <NewsLine view={view} me={me} open={pop?.kind === 'news'} onToggle={() => setPop(pop?.kind === 'news' ? null : { kind: 'news' })} />
                  <div className="muted pk-small">州を押すと、ここに命令のハンコが出ます</div>
                </>
              )}
            </div>
          )}
          {popEl}
          {drawerEl}
        </div>
      </div>
    </div>
  );
}

