// 戦争中のメイン画面（スマホ横）：地図を全面に敷き、上の細いバー・右端の縦タブ・下の戦線バーとコマンドバーだけを重ねる
import { useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import { useChat } from '../../lib/chat';
import { useLineDraw } from '../../lib/lineDraw';
import { ChatBody, useUnread } from '../ChatPanel';
import { dipInbox } from '../DipExtras';
import { Icon, type IconName } from '../Icon';
import { MapView } from '../MapView';
import { PhoneDiplomacy, PhoneFocus, PhoneMilitary, PhoneProduction } from '../phone/PhonePanels';
import { Brand, CmdBar, CountryName, FrontBar, type HqProps, MenuButton, type Pop, PopPanel, Stats } from './parts';
import './fonts';
import './hq.css';
import './nations.css';
import { natClass, natStyle } from './nations';

type PhoneTab = 'mil' | 'prod' | 'focus' | 'dip' | 'chat';
const TABS: { id: PhoneTab; label: string; icon: IconName }[] = [
  { id: 'mil', label: '軍', icon: 'military' },
  { id: 'prod', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'dip', label: '外交', icon: 'diplomacy' },
];
const CHAT_TAB = { id: 'chat' as const, label: '会話', icon: 'chat' as IconName };

export function HqPhone(p: HqProps) {
  const { view, me, staticData, onCommand } = p;
  const [tab, setTab] = useState<PhoneTab | null>(null);
  const [pop, setPopRaw] = useState<Pop | null>(null);
  const [boxReq, setBoxReq] = useState(0);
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

  return (
    <div className={`hq hq-ph ${natClass(me)} ${tab ? 'drawer-open' : ''} ${pop ? 'pop-open' : ''}`} style={natStyle(me)}>
      <div className="hq-ptop">
        <Brand phone me={me} />
        <CountryName view={view} me={me} />
        <span className="hq-date">{dayToJapanese(view.day).replace(/^(\d+)年/, '$1/').replace('月', '/').replace('日', '')}</span>
        {view.paused && !view.gameOver && <span className="hq-paused">停止中</span>}
        {p.pending > 0 && !view.paused && <span className="hq-pending">命令{p.pending}</span>}
        <button className={`hq-ctl ${view.paused ? 'on' : ''}`} onClick={() => p.onPause(!view.paused)} aria-label={view.paused ? '再開' : '一時停止'}>
          {view.paused ? '▶' : '❚❚'}
        </button>
        <button className="hq-ctl wide" onClick={() => p.onSpeed(nextSpeed)} aria-label={`速度を切り替える（今は1日${view.speed}秒）`}>
          1日{view.speed}秒
        </button>
        <Stats view={view} me={me} short />
        <MenuButton onMenu={p.onMenu} />
      </div>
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
          {pop && <PopPanel p={p} pop={pop} setPop={setPop} phone />}
          {tab && (
            <div className={`hq-drawer ${lineDraw.active || lineDraw.area ? 'drawing' : ''}`} key={tab}>
              {tab === 'mil' && <PhoneMilitary view={view} me={me} onCommand={onCommand} staticData={staticData} />}
              {tab === 'prod' && <PhoneProduction view={view} me={me} onCommand={onCommand} />}
              {tab === 'focus' && <PhoneFocus view={view} me={me} onCommand={onCommand} staticData={staticData} />}
              {tab === 'dip' && <PhoneDiplomacy view={view} me={me} onCommand={onCommand} staticData={staticData} selectedState={p.selectedState} />}
              {tab === 'chat' && chat.enabled && <ChatBody phone view={view} me={me} />}
            </div>
          )}
          <div className={`hq-pbottom ${lineDraw.active || lineDraw.area ? 'drawing' : ''}`}>
            {!tab && !pop && <FrontBar p={p} phone max={4} onOpen={(t) => setPop({ kind: 'front', target: t })} onTransfer={(from, to) => setPop({ kind: 'transfer', from, to })} onMore={() => openTab('mil')} />}
            <CmdBar p={p} phone narrow={!!tab} pop={pop} setPop={setPop} onBox={() => setBoxReq((n) => n + 1)} />
          </div>
        </div>
        <div className="hq-ptabs">
          {tabs.map((t) => (
            <button key={t.id} className={`hq-ptab ${tab === t.id ? 'on' : ''}`} aria-pressed={tab === t.id} onClick={() => openTab(tab === t.id ? null : t.id)}>
              <Icon name={t.icon} decorative />
              <span>{t.label}</span>
              {dot(t.id) && tab !== t.id && <span className="dot" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
