// 戦争中のメイン画面（PC）：地図を広く取り、右端の縦タブで欄を重ねて開く。下に戦線バーとコマンドバー
import { useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import { ChatDock } from '../ChatPanel';
import { dipInbox } from '../DipExtras';
import { Icon } from '../Icon';
import { LlmBadge } from '../LlmBadge';
import { MapView } from '../MapView';
import { DiplomacyPanel } from '../panels/DiplomacyPanel';
import { FocusPanel } from '../panels/FocusPanel';
import { MilitaryPanel } from '../panels/MilitaryPanel';
import { ProductionPanel } from '../panels/ProductionPanel';
import { StatePanel } from '../panels/StatePanel';
import { PlayersBadge } from '../PlayersBadge';
import { Brand, CmdBar, CountryName, FrontBar, type HqProps, MenuButton, NewsLine, type Pop, PopPanel, Stats } from './parts';
import './fonts';
import './hq.css';
import './nations.css';
import { natClass, natStyle } from './nations';

type TabId = 'state' | 'military' | 'production' | 'focus' | 'diplomacy';

const TABS: { id: TabId; label: string; icon: 'state' | 'military' | 'production' | 'focus' | 'diplomacy' }[] = [
  { id: 'state', label: '州', icon: 'state' },
  { id: 'military', label: '軍', icon: 'military' },
  { id: 'production', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'diplomacy', label: '外交', icon: 'diplomacy' },
];

function Clock({ p }: { p: HqProps }) {
  const { view, pending, canControl, hostName } = p;
  return (
    <div className="hq-clock">
      <span className="hq-date">{dayToJapanese(view.day)}</span>
      {view.paused && !view.gameOver && <span className="hq-paused">停止中</span>}
      {pending > 0 && !view.paused && (
        <span className="hq-pending" title="命令は次の日の始めに実行されます">
          命令{pending}件
        </span>
      )}
      <div className={`hq-speed ${canControl ? '' : 'locked'}`} title={canControl ? undefined : `速度と一時停止はホスト（${hostName}さん）が操作します`}>
        <button className={`hq-ctl ${view.paused ? 'on' : ''}`} onClick={() => p.onPause(!view.paused)} aria-label={view.paused ? '再開' : '一時停止'} title="一時停止 (Space)">
          {view.paused ? '▶' : '❚❚'}
        </button>
        {p.staticData.speedOptions.map((s, i) => (
          <button key={s} className={`hq-ctl wide ${view.speed === s ? 'on' : ''}`} onClick={() => p.onSpeed(s)} title={`1日${s}秒 (${i + 1})`}>
            {s}秒
          </button>
        ))}
      </div>
    </div>
  );
}

export function HqPC(p: HqProps) {
  const { view, me } = p;
  const [tab, setTab] = useState<TabId | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const [boxReq, setBoxReq] = useState(0);
  const incoming = view.proposals.filter((x) => x.to === me).length + dipInbox(view, me).count;
  const focusIdle = !view.countries[me].currentFocus && !view.countries[me].capitulated;
  const dot = (id: TabId) => (id === 'diplomacy' && incoming > 0) || (id === 'focus' && focusIdle);
  const panelProps = {
    view,
    staticData: p.staticData,
    me,
    selectedState: p.selectedState,
    selectedDivs: p.selectedDivs,
    setSelectedDivs: p.setSelectedDivs,
    offshore: p.offshore,
    onCommand: p.onCommand,
    onFarMove: p.onFarMove,
  };
  const newsOpen = pop?.kind === 'news';

  return (
    <div className={`hq hq-pc ${natClass(me)} ${tab ? 'panel-open' : ''}`} style={natStyle(me)}>
      <div className="hq-top">
        <Brand me={me} />
        <CountryName view={view} me={me} />
        <Clock p={p} />
        <Stats view={view} me={me} />
        <div className="hq-top-right">
          <PlayersBadge view={view} />
          <LlmBadge fallback={p.llmMode} />
          <MenuButton onMenu={p.onMenu} />
        </div>
      </div>
      <div className="hq-body">
        <main className="hq-main">
          <div className="hq-mapbox">
            <MapView
              view={view}
              edges={p.staticData.edges}
              me={me}
              selectedState={p.selectedState}
              moveTargets={p.moveTargets}
              onStateClick={p.onStateClick}
              onPickOffshore={p.onPickOffshore}
              canDragFrom={p.canDragFrom}
              onDragOrder={p.onDragOrder}
              onBackgroundClick={p.onBackgroundClick}
              onBoxSelect={p.onBoxSelect}
              onStateContext={p.onStateContext}
              groupStates={p.groupStates}
              orderHint={p.orderHint}
              boxRequest={boxReq}
              {...p.map}
            />
            <div className="hq-frame" aria-hidden="true" />
            <div className="hq-topline">
              <NewsLine view={view} me={me} open={newsOpen} onToggle={() => setPop(newsOpen ? null : { kind: 'news' })} />
            </div>
            <ChatDock view={view} me={me} />
            {tab && (
              <div className="hq-overlay-panel">
                <div className="hq-panel-title">
                  {TABS.find((t) => t.id === tab)?.label}
                  <button className="hq-x" onClick={() => setTab(null)} aria-label="閉じる">
                    ×
                  </button>
                </div>
                <div className="side-body" key={tab}>
                  {tab === 'state' && <StatePanel {...panelProps} />}
                  {tab === 'military' && <MilitaryPanel {...panelProps} />}
                  {tab === 'production' && <ProductionPanel {...panelProps} />}
                  {tab === 'focus' && <FocusPanel {...panelProps} />}
                  {tab === 'diplomacy' && <DiplomacyPanel {...panelProps} />}
                </div>
              </div>
            )}
            {pop && <PopPanel p={p} pop={pop} setPop={setPop} />}
          </div>
          <FrontBar p={p} max={6} onOpen={(t) => setPop({ kind: 'front', target: t })} onTransfer={(from, to) => setPop({ kind: 'transfer', from, to })} onMore={() => setTab('military')} />
          <CmdBar p={p} pop={pop} setPop={setPop} onBox={() => setBoxReq((n) => n + 1)} />
        </main>
        <div className="hq-tabs" role="tablist" aria-label="欄">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`hq-tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(tab === t.id ? null : t.id)} title={t.label}>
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
