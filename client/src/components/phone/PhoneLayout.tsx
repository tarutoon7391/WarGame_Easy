// スマホ横画面のゲーム画面：地図を全面に敷き、上の細いバー・右端の縦タブ・左下の1行表示だけを重ねる
import { useState } from 'react';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, Edge, GameView, StaticData } from '../../../../shared/types';
import { divisionsIn, divisionsOf, factoryTotals, formatManpower, offshoreDivisions, victoryPoints } from '../../lib/game';
import { DivCount } from '../DivCount';
import { PlayerTag } from '../PlayerTag';
import { MapView } from '../MapView';
import { dipInbox } from '../DipExtras';
import { ChatBody, useUnread } from '../ChatPanel';
import { useChat } from '../../lib/chat';
import { useLineDraw } from '../../lib/lineDraw';
import { PhoneDiplomacy, PhoneFocus, PhoneMilitary, PhoneProduction } from './PhonePanels';
import { Flag } from '../Flag';
import { Icon, type IconName } from '../Icon';

type PhoneTab = 'mil' | 'prod' | 'focus' | 'dip' | 'chat';
const TABS: { id: PhoneTab; label: string; icon: IconName }[] = [
  { id: 'mil', label: '軍', icon: 'military' },
  { id: 'prod', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'dip', label: '外交', icon: 'diplomacy' },
];
const CHAT_TAB: { id: PhoneTab; label: string; icon: IconName } = { id: 'chat', label: '会話', icon: 'chat' };

type Props = {
  view: GameView;
  staticData: StaticData;
  edges: Edge[];
  me: CountryId;
  pending: number;
  selectedState: string | null;
  selectedDivs: string[];
  setSelectedDivs: (ids: string[]) => void;
  /** 沖にいる師団を選んでいるとき、その相手の州 */
  offshore: string | null;
  onPickOffshore: (from: string, to: string) => void;
  canDragFrom: (id: string) => boolean;
  onDragOrder: (from: string, to: string) => void;
  moveTargets: Set<string>;
  onStateClick: (id: string) => void;
  onBackgroundClick: () => void;
  onCommand: (cmd: Command) => void;
  onSpeed: (seconds: number) => void;
  onPause: (paused: boolean) => void;
  onMenu: () => void;
  onBoxSelect: (box: { x0: number; y0: number; x1: number; y1: number }) => void;
  groupStates: string[];
  orderHint?: { text: string; onCancel: () => void };
  /** 選んでいる師団を離れた州へ送る（次に押した州へ） */
  onFarMove: () => void;
};

export function PhoneLayout(props: Props) {
  const { view, staticData, me, pending, selectedState, selectedDivs, onCommand, onSpeed, onPause, onMenu } = props;
  const [tab, setTab] = useState<PhoneTab | null>(null);
  const [newsOpen, setNewsOpen] = useState(false);
  const c = view.countries[me];
  const f = factoryTotals(view, me);
  const speeds = staticData.speedOptions;
  const nextSpeed = speeds[(speeds.indexOf(view.speed) + 1) % speeds.length];
  const incoming = view.proposals.some((p) => p.to === me) || dipInbox(view, me).count > 0;
  const focusIdle = !c.currentFocus && !c.capitulated;
  const chat = useChat();
  // ラインをなぞっている間は引き出しを隠して地図を広く使う（中身は残して結果を受け取る）
  const lineDraw = useLineDraw();
  const unread = useUnread(tab === 'chat');
  const tabs = chat.enabled ? [...TABS, CHAT_TAB] : TABS;
  const dot = (id: PhoneTab) => (id === 'dip' && incoming) || (id === 'focus' && focusIdle) || (id === 'chat' && unread.total > 0);

  // ニュース：PC の「すべて」と同じ並び（他国の国家方針は出さない）
  const news = [...view.news].reverse().filter((n) => n.kind !== 'focus' || n.countries.includes(me));

  const s = selectedState ? view.states[selectedState] : null;
  const here = s ? divisionsIn(view, s.id) : [];
  const offshore = props.offshore;
  const mine = s && offshore ? offshoreDivisions(view, me, s.id, offshore) : here.filter((d) => d.owner === me);

  return (
    <>
      <div className="map-area">
        <MapView
          view={view}
          edges={props.edges}
          me={me}
          selectedState={selectedState}
          moveTargets={props.moveTargets}
          onStateClick={props.onStateClick}
          onPickOffshore={props.onPickOffshore}
          canDragFrom={props.canDragFrom}
          onDragOrder={props.onDragOrder}
          onBoxSelect={props.onBoxSelect}
          groupStates={props.groupStates}
          orderHint={props.orderHint}
          onBackgroundClick={() => {
            setNewsOpen(false);
            props.onBackgroundClick();
          }}
        />
      </div>

      <div className="ph-top">
        <div className="ph-country">
          <Flag id={me} color={c.color} name={c.name} />
          <b>{c.name}</b>
        </div>
        <div className="ph-date">
          <span className="ph-date-text">{dayToJapanese(view.day)}</span>
          {view.paused && !view.gameOver && <span className="ph-accent">停止中</span>}
          {pending > 0 && !view.paused && <span className="ph-pending">命令{pending}</span>}
        </div>
        <button className="ph-ctl" onClick={() => onPause(!view.paused)} aria-label={view.paused ? '再開' : '一時停止'}>
          <span className={view.paused ? 'on' : ''}>{view.paused ? '▶' : '❚❚'}</span>
        </button>
        <button className="ph-ctl" onClick={() => onSpeed(nextSpeed)} aria-label={`速度を切り替える（今は1日${view.speed}秒）`}>
          <span className="speed">1日{view.speed}秒</span>
        </button>
        <div className="ph-stats">
          <Stat icon="civ" label="民需工場" value={f.civ} opt />
          <Stat icon="mil" label="軍需工場" value={f.mil} opt />
          <Stat icon="manpower" label="人的資源" value={formatManpower(c.manpowerPool)} />
          <Stat icon="division" label="師団" value={divisionsOf(view, me).length} />
          <Stat icon="vp" label="勝利点" value={victoryPoints(view, me)} accent />
        </div>
        <button className="ph-ctl" onClick={onMenu} aria-label="メニュー">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M3 5h14M3 10h14M3 15h14" />
          </svg>
        </button>
      </div>

      <div className="ph-bottom">
        {newsOpen && (
          <div className="ph-news-list">
            {news.slice(0, 5).map((n) => (
              <div key={n.id} className="ph-news-row">
                <span className="ph-news-date">{dayToJapanese(n.day).replace(/^\d+年/, '')}</span>
                <span className="ph-news-text">{n.text}</span>
              </div>
            ))}
          </div>
        )}
        {s && !newsOpen && (
          <div className={`ph-chip sel ${mine.length > 0 ? 'count' : ''}`}>
            <b>
              {s.isCapital && '★'}
              {s.name}
            </b>
            <span className="swatch sm" style={{ background: view.countries[s.owner].color }} />
            <PlayerTag countryId={s.owner} humanOnly />
            {offshore && mine.length > 0 && <span className="ph-accent">{view.states[offshore]?.name}の沖</span>}
            {mine.length > 0 ? (
              <>
                <DivCount mine={mine} selected={selectedDivs} onChange={props.setSelectedDivs} />
                {!offshore && selectedDivs.length > 0 && (
                  <button className="ph-btn far-move" onClick={props.onFarMove} title="選んだ師団を、離れた州へ送る（次に押した州へ）">
                    遠くへ
                  </button>
                )}
              </>
            ) : (
              <span className="muted">
                {view.countries[s.owner].name}・工場{s.civFactories + s.milFactories}・勝利点{s.victoryPoints}
                {here.length > 0 && `・${here.length}師団`}
              </span>
            )}
          </div>
        )}
        <button className="ph-chip ph-newsline" onClick={() => setNewsOpen(!newsOpen)} aria-expanded={newsOpen}>
          {news.length === 0 ? (
            <span className="muted">まだニュースはありません。</span>
          ) : newsOpen ? (
            <span className="muted">ニュースを閉じる</span>
          ) : (
            <>
              <span className="ph-news-date">{dayToJapanese(news[0].day).replace(/^\d+年/, '')}</span>
              <span className="ph-news-text">{news[0].text}</span>
            </>
          )}
        </button>
      </div>

      {tab && (
        <div className={`ph-drawer fade-in${lineDraw.active ? ' drawing' : ''}`} key={tab}>
          {tab === 'mil' && <PhoneMilitary view={view} me={me} onCommand={onCommand} staticData={staticData} />}
          {tab === 'prod' && <PhoneProduction view={view} me={me} onCommand={onCommand} />}
          {tab === 'focus' && <PhoneFocus view={view} me={me} onCommand={onCommand} staticData={staticData} />}
          {tab === 'dip' && <PhoneDiplomacy view={view} me={me} onCommand={onCommand} staticData={staticData} selectedState={selectedState} />}
          {tab === 'chat' && chat.enabled && <ChatBody phone view={view} me={me} />}
        </div>
      )}

      <div className="ph-rail">
        {tabs.map((t) => (
          <button key={t.id} className={`ph-tab ${tab === t.id ? 'active' : ''}`} aria-pressed={tab === t.id} onClick={() => setTab(tab === t.id ? null : t.id)}>
            <Icon name={t.icon} decorative />
            {t.label}
            {dot(t.id) && tab !== t.id && <span className="dot" />}
          </button>
        ))}
      </div>
    </>
  );
}

function Stat({ icon, label, value, opt, accent }: { icon: IconName; label: string; value: string | number; opt?: boolean; accent?: boolean }) {
  return (
    <span className={`ph-stat ${opt ? 'opt' : ''}`} title={label} aria-label={`${label} ${value}`}>
      <Icon name={icon} decorative />
      <b className={accent ? 'ph-accent' : ''}>{value}</b>
    </span>
  );
}
