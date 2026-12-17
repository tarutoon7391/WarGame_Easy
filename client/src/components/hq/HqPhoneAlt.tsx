// スマホ画面の新しい案（試作）。?pv=101 指のまわりに丸メニュー / ?pv=104 下に浮かぶドック / ?pv=118 作戦卓
// 命令の中身（何が押せるか）はコマンドバーと同じ useCmdModel を使い、見せ方だけを変える
import '@fontsource/yuji-syuku/400.css';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import type { CountryId } from '../../../../shared/types';
import { useChat } from '../../lib/chat';
import { divisionsOf } from '../../lib/game';
import { useLineDraw } from '../../lib/lineDraw';
import { ChatBody, useUnread } from '../ChatPanel';
import { dipInbox } from '../DipExtras';
import { DivCount } from '../DivCount';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';
import { MapView } from '../MapView';
import { PhoneDiplomacy, PhoneFocus, PhoneMilitary, PhoneProduction } from '../phone/PhonePanels';
import { CmdBar, type CmdAct, FrontBar, type HqProps, MenuButton, NewsLine, type Pop, PopPanel, Stats, useCmdModel } from './parts';
import './fonts';
import './hq.css';
import './nations.css';
import './phoneVariants.css';
import './phoneAlt.css';
import { natClass, natStyle } from './nations';

export type AltKind = 'ring' | 'dock' | 'desk';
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

export function HqPhoneAlt({ kind, ...p }: HqProps & { kind: AltKind }) {
  const { view, me, staticData, onCommand } = p;
  const [tab, setTab] = useState<PhoneTab | null>(null);
  const [pop, setPopRaw] = useState<Pop | null>(null);
  const [boxReq, setBoxReq] = useState(0);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [frontsOpen, setFrontsOpen] = useState(false);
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
    `pk-${kind}`,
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

  // ================= 18 作戦卓（紙の地図と付箋） =================
  const [yy, rest] = dayToJapanese(view.day).split('年');
  const showa = Number(yy) - 1925;
  const era = showa >= 1 ? `昭和${showa}年` : `${yy}年`;
  return (
    <div className={rootCls} style={natStyle(me)}>
      <div className="hq-pbody">
        <div className="hq-mapbox">
          {map}
          <div className="pk-paper" aria-hidden="true" />
          <div className="pk-note yellow tl">
            <i className="pk-pin" />
            <div className="pk-note-h">
              {era} {rest}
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
          {!tab && !busy && (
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
          )}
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

