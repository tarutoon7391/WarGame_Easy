// 戦争中のメイン画面（スマホ横）：地図を全面に敷き、上の細いバー・右端の縦タブ・下の戦線バーとコマンドバーだけを重ねる
// 試作：?pv=N で画面の案を切り替える（phoneVariants.ts）
import { useEffect, useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import { useChat } from '../../lib/chat';
import { useLineDraw } from '../../lib/lineDraw';
import { ChatBody, useUnread } from '../ChatPanel';
import { dipInbox } from '../DipExtras';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';
import { MapView } from '../MapView';
import { PhoneDiplomacy, PhoneFocus, PhoneMilitary, PhoneProduction } from '../phone/PhonePanels';
import { Brand, CmdBar, CountryName, FrontBar, type HqProps, MenuButton, NewsLine, type Pop, PopPanel, Stats } from './parts';
import { readPhoneVariant, storedPhoneVariant } from './phoneVariants';
import { HqPhoneAlt } from './HqPhoneAlt';
import './fonts';
import './hq.css';
import './nations.css';
import './phoneVariants.css';
import { natClass, natStyle } from './nations';
import { divisionsOf } from '../../lib/game';

type PhoneTab = 'mil' | 'prod' | 'focus' | 'dip' | 'chat';
const TABS: { id: PhoneTab; label: string; icon: IconName }[] = [
  { id: 'mil', label: '軍', icon: 'military' },
  { id: 'prod', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'dip', label: '外交', icon: 'diplomacy' },
];
const CHAT_TAB = { id: 'chat' as const, label: '会話', icon: 'chat' as IconName };

let V = readPhoneVariant();

/** 一から考え直した案（101・104・118）はまったく別の画面にする */
export function HqPhone(p: HqProps) {
  // メニューで画面の形を切り替えたら、その場で描き直す
  const [, setPv] = useState(V.n);
  useEffect(() => {
    const on = () => {
      V = storedPhoneVariant();
      setPv(V.n);
    };
    window.addEventListener('pv-change', on);
    return () => window.removeEventListener('pv-change', on);
  }, []);
  return V.alt ? <HqPhoneAlt {...p} kind={V.alt} /> : <HqPhoneClassic {...p} />;
}

function HqPhoneClassic(p: HqProps) {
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
  // 地図の上の欄と右の引き出しは、どちらか1つだけ開く（狭い画面を詰めすぎない）
  const setPop = (next: Pop | null) => {
    setPopRaw(next);
    if (next) setTab(null);
  };
  const openTab = (t: PhoneTab | null) => {
    setTab(t);
    if (t) setPopRaw(null);
  };
  // 案18：下のパネルと命令は同じ場所に出るので、州を選んだらパネルを閉じて命令を出す
  useEffect(() => {
    if (V.drawer === 'sheet' && p.selectedState) setTab(null);
  }, [V.drawer, p.selectedState]);
  const drawing = lineDraw.active || lineDraw.area;
  const date = dayToJapanese(view.day).replace(/^(\d+)年/, '$1/').replace('月', '/').replace('日', '');
  const shortDate = dayToJapanese(view.day).replace(/^\d+年/, '').replace('月', '/').replace('日', '');

  const pauseBtn = (
    <button className={`hq-ctl ${view.paused ? 'on' : ''}`} onClick={() => p.onPause(!view.paused)} aria-label={view.paused ? '再開' : '一時停止'}>
      {view.paused ? '▶' : '❚❚'}
    </button>
  );
  const speedBtn = (
    <button className="hq-ctl wide" onClick={() => p.onSpeed(nextSpeed)} aria-label={`速度を切り替える（今は1日${view.speed}秒）`}>
      {V.top === 'rail' || V.top === 'chips' || V.top === 'merge' ? `${view.speed}秒` : `1日${view.speed}秒`}
    </button>
  );
  const flag = <Flag id={me} color={c.color} name={c.name} size="sm" />;

  const tabButtons = (cls: string) =>
    tabs.map((t) => (
      <button key={t.id} className={`${cls} ${tab === t.id ? 'on' : ''}`} aria-pressed={tab === t.id} onClick={() => openTab(tab === t.id ? null : t.id)} aria-label={t.label}>
        <Icon name={t.icon} decorative />
        <span>{t.label}</span>
        {dot(t.id) && tab !== t.id && <span className="dot" />}
      </button>
    ));

  const drawer = tab && (
    <>
      {tab === 'mil' && <PhoneMilitary view={view} me={me} onCommand={onCommand} staticData={staticData} />}
      {tab === 'prod' && <PhoneProduction view={view} me={me} onCommand={onCommand} />}
      {tab === 'focus' && <PhoneFocus view={view} me={me} onCommand={onCommand} staticData={staticData} />}
      {tab === 'dip' && <PhoneDiplomacy view={view} me={me} onCommand={onCommand} staticData={staticData} selectedState={p.selectedState} />}
      {tab === 'chat' && chat.enabled && <ChatBody phone view={view} me={me} />}
    </>
  );

  const fronts = (warOnly: boolean) => (
    <FrontBar
      p={p}
      phone
      max={4}
      warOnly={warOnly}
      onOpen={(t) => setPop({ kind: 'front', target: t })}
      onTransfer={(from, to) => setPop({ kind: 'transfer', from, to })}
      onMore={() => openTab('mil')}
    />
  );
  const cmd = <CmdBar p={p} phone narrow={!!tab && V.cmd !== 'panel' && V.drawer !== 'mini' && V.drawer !== 'sheet'} pop={pop} setPop={setPop} onBox={() => setBoxReq((n) => n + 1)} />;
  const unassigned = divisionsOf(view, me).filter((d) => !d.front && !d.garrison).length;
  const warCount = new Set(view.wars.flatMap((w) => (w.a === me ? [w.b] : w.b === me ? [w.a] : []))).size;
  const frontToggle = (
    <button className={`pv-fronts-btn ${frontsOpen ? 'on' : ''}`} onClick={() => setFrontsOpen(!frontsOpen)} aria-expanded={frontsOpen}>
      <span className="pv-fb-label">戦線</span>
      <b>{warCount}</b>
      <span className="pv-fb-sub">未割当 {unassigned}</span>
      <span className="pv-fb-arrow">{frontsOpen ? '▾' : '▴'}</span>
    </button>
  );

  const showBottomFronts = !tab && !pop && (V.fronts === 'all' || V.fronts === 'war');
  const rootCls = [
    'hq',
    'hq-ph',
    'pv',
    `pv-${V.n}`,
    `pv-top-${V.top}`,
    `pv-tabs-${V.tabs}`,
    `pv-fronts-${V.fronts}`,
    `pv-cmd-${V.cmd}`,
    V.calm ? 'pv-calm' : '',
    V.toolsMore ? 'pv-tools-more' : '',
    toolsOpen ? 'tools-open' : '',
    V.big ? 'pv-big' : '',
    V.glass ? 'pv-glass' : '',
    V.drawer ? `pv-drawer-${V.drawer}` : '',
    p.selectedState ? 'pv-sel' : '',
    natClass(me),
    tab ? 'drawer-open' : '',
    pop ? 'pop-open' : '',
  ].join(' ');

  const topBar =
    V.top === 'full' || V.top === 'slim' || V.top === 'rail' ? (
      <div className="hq-ptop">
        {V.top === 'full' && <Brand phone me={me} />}
        {V.top === 'rail' ? flag : <CountryName view={view} me={me} />}
        <span className="hq-date">{V.top === 'rail' ? shortDate : date}</span>
        {view.paused && !view.gameOver && <span className="hq-paused">停止中</span>}
        {p.pending > 0 && !view.paused && <span className="hq-pending">命令{p.pending}</span>}
        {pauseBtn}
        {speedBtn}
        <Stats view={view} me={me} short />
        <MenuButton onMenu={p.onMenu} />
      </div>
    ) : null;

  const chips = V.top === 'chips' && (
    <>
      <div className="pv-chip tl">
        {flag}
        <span className="hq-date">{date}</span>
        {view.paused && !view.gameOver && <span className="hq-paused">停止中</span>}
        {pauseBtn}
        {speedBtn}
      </div>
      <div className="pv-chip tr">
        <Stats view={view} me={me} short />
        <MenuButton onMenu={p.onMenu} />
      </div>
    </>
  );

  const sidePanel = V.tabs === 'panel' && (
    <aside className="pv-panel">
      <div className="pv-seg">
        <button className={!tab ? 'on' : ''} onClick={() => openTab(null)}>
          地図
        </button>
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => openTab(t.id)}>
            {t.label}
            {dot(t.id) && tab !== t.id && <span className="dot" />}
          </button>
        ))}
      </div>
      <div className="pv-panel-body">
        {tab ? (
          <div className="pv-panel-drawer">{drawer}</div>
        ) : p.selectedState ? (
          cmd
        ) : (
          <>
            <div className="pv-panel-h">戦線</div>
            {fronts(true)}
            <div className="pv-panel-h">速報</div>
            <NewsLine view={view} me={me} open={pop?.kind === 'news'} onToggle={() => setPop(pop?.kind === 'news' ? null : { kind: 'news' })} />
            <button className="hq-act pv-box" onClick={() => setBoxReq((n) => n + 1)}>
              範囲で選ぶ
            </button>
          </>
        )}
      </div>
    </aside>
  );

  return (
    <div className={rootCls} style={natStyle(me)}>
      {topBar}
      <div className="hq-pbody">
        <div className="hq-mapbox">
          <MapView
            view={view}
            edges={staticData.edges}
            me={me}
            selectedState={p.selectedState}
            moveTargets={p.moveTargets}
            onStateClick={p.onStateClick}
            onPickOffshore={p.onPickOffshore}
            canDragFrom={p.canDragFrom}
            onDragOrder={p.onDragOrder}
            onBackgroundClick={() => {
              if (pop?.kind === 'news') setPopRaw(null);
              p.onBackgroundClick();
            }}
            onBoxSelect={p.onBoxSelect}
            groupStates={p.groupStates}
            orderHint={p.orderHint}
            boxRequest={boxReq}
            {...p.map}
          />
          <div className="hq-frame" aria-hidden="true" />
          {chips}
          {V.toolsMore && (
            <button className={`pv-more ${toolsOpen ? 'on' : ''}`} onClick={() => setToolsOpen(!toolsOpen)} aria-label="地図のボタン（自国へ・世界全体・範囲・同盟）" aria-expanded={toolsOpen}>
              {toolsOpen ? '×' : '⋯'}
            </button>
          )}
          {V.fronts === 'side' && !tab && <div className={`pv-side-fronts ${drawing ? 'drawing' : ''}`}>{fronts(true)}</div>}
          {V.fronts === 'top' && !tab && <div className={`pv-top-fronts ${drawing ? 'drawing' : ''}`}>{fronts(true)}</div>}
          {pop && <PopPanel p={p} pop={pop} setPop={setPop} phone />}
          {tab && V.tabs !== 'panel' && (
            <div className={`hq-drawer ${drawing ? 'drawing' : ''}`} key={tab}>
              {drawer}
            </div>
          )}
          {V.tabs === 'float' && <div className="pv-float">{tabButtons('pv-fab')}</div>}
          {V.cmd === 'stack' && p.selectedState && !tab && <div className={`pv-stack ${drawing ? 'drawing' : ''}`}>{cmd}</div>}
          {V.cmd !== 'panel' && (
            <div className={`hq-pbottom ${drawing ? 'drawing' : ''}`}>
              {showBottomFronts && fronts(V.fronts === 'war')}
              {V.fronts === 'toggle' && !tab && !pop && (frontsOpen ? <div className="pv-fronts-open">{fronts(true)}</div> : null)}
              {V.cmd === 'stack' ? (
                <div className="pv-stack-row">
                  {V.fronts === 'toggle' && !tab && frontToggle}
                  {!p.selectedState && cmd}
                </div>
              ) : V.fronts === 'toggle' && !tab ? (
                <div className="pv-toggle-row">
                  {frontToggle}
                  {cmd}
                </div>
              ) : (
                cmd
              )}
            </div>
          )}
        </div>
        {(V.tabs === 'left' || V.tabs === 'right' || V.tabs === 'icon') && <div className="hq-ptabs">{tabButtons('hq-ptab')}</div>}
        {sidePanel}
        {V.tabs === 'bottom' && (
          <div className="pv-btabs">
            {V.top === 'merge' && (
              <div className="pv-btabs-clock">
                {flag}
                <span className="hq-date">{date}</span>
                {pauseBtn}
                {speedBtn}
              </div>
            )}
            {tabButtons('pv-btab')}
            {V.top === 'merge' && (
              <div className="pv-btabs-end">
                <Stats view={view} me={me} short />
                <MenuButton onMenu={p.onMenu} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
