import { useEffect, useMemo, useRef, useState } from 'react';
import type { Command, CountryId, GameView, StaticData } from '../../../shared/types';
import { atWar, buildAdjacency, isFriendly, offshoreDivisions, offshoreTarget } from '../lib/game';
import { usePhone } from '../lib/usePhone';
import { Breaking } from './Breaking';
import { ChronicleDialog } from './Chronicle';
import { HelpDialog } from './HelpDialog';
import { MapView } from './MapView';
import { NewsFeed } from './NewsFeed';
import { PhoneLayout } from './phone/PhoneLayout';
import { EndOverlay } from './EndOverlay';
import { SidePanel, type TabId } from './SidePanel';
import { TopBar } from './TopBar';

type Props = {
  staticData: StaticData;
  view: GameView;
  me: CountryId;
  llmMode: 'llm' | 'mock';
  pending: number;
  /** 速度・一時停止を変えられるか（ホストだけ） */
  canControl: boolean;
  hostName: string;
  /** 自分以外の人間プレイヤーの数 */
  others: number;
  onCommand: (cmd: Command) => void;
  onSpeed: (seconds: number) => void;
  onPause: (paused: boolean) => void;
  onLeave: () => void;
  pushToast: (text: string, kind?: 'error' | 'info') => void;
};

export function GameScreen(props: Props) {
  const { staticData, view, me, llmMode, pending, canControl, hostName, others, onCommand, onLeave, pushToast } = props;
  // ホスト以外が速度・一時停止を触ったら、サーバーに送らずに知らせる
  const onSpeed = (seconds: number) => (canControl ? props.onSpeed(seconds) : pushToast(`速度はホスト（${hostName}さん）が操作します`));
  const onPause = (paused: boolean) => (canControl ? props.onPause(paused) : pushToast(`一時停止はホスト（${hostName}さん）が操作します`));
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const [selectedState, setSelectedStateRaw] = useState<string | null>(null);
  const [selectedDivs, setSelectedDivs] = useState<string[]>([]);
  /** 沖にいる師団を選んでいるとき、その相手の州（選んだ州＝出発地から、この州の沖へ出ている師団） */
  const [offshore, setOffshoreRaw] = useState<string | null>(null);
  // いま選んでいる州・沖の、いちばん新しい値。押した直後（画面が描き直される前）に、
  // 1つ前の状態をもとにした「選択の整理」が走っても、選んだばかりの師団を外さないようにする
  const latestSel = useRef<{ state: string | null; offshore: string | null }>({ state: null, offshore: null });
  const setSelectedState = (id: string | null) => {
    latestSel.current = { ...latestSel.current, state: id };
    setSelectedStateRaw(id);
  };
  const setOffshore = (to: string | null) => {
    latestSel.current = { ...latestSel.current, offshore: to };
    setOffshoreRaw(to);
  };
  const [tab, setTab] = useState<TabId>('state');
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [chronicle, setChronicle] = useState(false);
  const [dismissedEnd, setDismissedEnd] = useState<string | null>(null);
  // スマホ（指で操作する小さい画面）は横向き専用の画面にする
  const { phone, portrait } = usePhone();
  // スマホ：2本指でページそのものが拡大されないようにする（iOS の Safari・ホーム画面に追加したとき）
  useEffect(() => {
    if (!phone) return;
    const prevent = (e: Event) => e.preventDefault();
    const names = ['gesturestart', 'gesturechange', 'gestureend'];
    for (const n of names) document.addEventListener(n, prevent, { passive: false });
    return () => {
      for (const n of names) document.removeEventListener(n, prevent);
    };
  }, [phone]);

  // 消えた師団・別の州へ行った師団は選択から外す
  useEffect(() => {
    setSelectedDivs((ids) => {
      const sel = latestSel.current;
      const next = ids.filter((id) => {
        const d = view.divisions[id];
        return d && d.stateId === sel.state && (sel.offshore ? offshoreTarget(d) === sel.offshore : !d.afloat);
      });
      return next.length === ids.length ? ids : next;
    });
    // 沖の師団がいなくなったら（上陸した・帰り着いた）、ふつうの選択に戻す
    if (offshore && selectedState && offshoreDivisions(view, me, selectedState, offshore).length === 0) setOffshore(null);
  }, [view, selectedState, offshore, me]);

  // キー操作
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'SELECT' || tag === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        onPause(!view.paused);
      } else if (e.key >= '1' && e.key <= '4') {
        onSpeed(staticData.speedOptions[Number(e.key) - 1]);
      } else if (e.key === 'Escape') {
        setSelectedState(null);
        setSelectedDivs([]);
        setOffshore(null);
        setMenu(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const moveTargets = useMemo(() => {
    const set = new Set<string>();
    if (!selectedState || selectedDivs.length === 0) return set;
    for (const n of adjacency.get(selectedState) ?? []) {
      const owner = view.states[n.id].owner;
      if (isFriendly(view, me, owner) || atWar(view, me, owner)) set.add(n.id);
    }
    return set;
  }, [selectedState, selectedDivs, adjacency, view, me]);

  const onStateClick = (id: string) => {
    if (selectedState && id !== selectedState && selectedDivs.length > 0 && moveTargets.has(id)) {
      onCommand({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: id });
      const hostile = atWar(view, me, view.states[id].owner);
      const what = offshore && id === offshore ? 'もう一度上陸' : hostile ? '攻撃' : '移動';
      pushToast(`${selectedDivs.length}師団に「${view.states[id].name}」への${what}を命令`, 'info');
      return;
    }
    if (offshore && id === selectedState && selectedDivs.length > 0) {
      // 沖の師団を選んで出発地を押した → 帰還
      onCommand({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: id });
      pushToast(`${selectedDivs.length}師団に「${view.states[id].name}」への帰還を命令`, 'info');
      return;
    }
    if (selectedState && id !== selectedState && selectedDivs.length > 0 && (adjacency.get(selectedState) ?? []).some((n) => n.id === id)) {
      pushToast('戦争中でない国の州には入れません');
    }
    setSelectedState(id);
    setOffshore(null);
    setSelectedDivs(myDivsIn(id).map((d) => d.id));
    setTab('state');
  };

  /** 地図の「沖の師団」の印を押した：その師団だけを選ぶ（目標を押せばもう一度上陸、出発地を押せば帰還） */
  const onPickOffshore = (from: string, to: string) => {
    const ids = offshoreDivisions(view, me, from, to).map((d) => d.id);
    if (ids.length === 0) return;
    setSelectedState(from);
    setOffshore(to);
    setSelectedDivs(ids);
    setTab('state');
    pushToast(`沖の${ids.length}師団を選択。「${view.states[to].name}」を押すともう一度上陸、「${view.states[from].name}」を押すと帰還`, 'info');
  };

  // 州を押したまま行き先まで引っぱったとき：選んでいる州なら選択中の師団、そうでなければその州の全師団を送る
  // その州にいる自国の師団（沖に出ている師団は別に選ぶ）
  const myDivsIn = (id: string) => Object.values(view.divisions).filter((d) => d.stateId === id && d.owner === me && !d.afloat);
  const canDragFrom = (id: string) => myDivsIn(id).length > 0;
  const onDragOrder = (from: string, to: string) => {
    const ids = from === selectedState && !offshore ? selectedDivs : myDivsIn(from).map((d) => d.id);
    if (ids.length === 0) {
      pushToast('送る師団が選ばれていません');
      return;
    }
    const owner = view.states[to].owner;
    const hostile = atWar(view, me, owner);
    if (!hostile && !isFriendly(view, me, owner)) {
      pushToast('戦争中でない国の州には入れません');
      return;
    }
    onCommand({ type: 'move', countryId: me, divisionIds: ids, toStateId: to });
    pushToast(`${ids.length}師団に「${view.states[to].name}」への${hostile ? '進軍' : '移動'}を命令`, 'info');
  };

  const myCountry = view.countries[me];
  const endKind = view.gameOver ? 'over' : myCountry.capitulated ? 'capitulated' : null;
  const showEnd = endKind !== null && dismissedEnd !== endKind;

  return (
    <div className={`game ${phone ? 'phone' : ''}`}>
      {phone ? (
        <PhoneLayout
          view={view}
          staticData={staticData}
          edges={staticData.edges}
          me={me}
          pending={pending}
          selectedState={selectedState}
          selectedDivs={selectedDivs}
          moveTargets={moveTargets}
          onStateClick={onStateClick}
          onBackgroundClick={() => {
            setSelectedState(null);
            setSelectedDivs([]);
            setOffshore(null);
          }}
          setSelectedDivs={setSelectedDivs}
          offshore={offshore}
          onPickOffshore={onPickOffshore}
          canDragFrom={canDragFrom}
          onDragOrder={onDragOrder}
          onCommand={onCommand}
          onSpeed={onSpeed}
          onPause={onPause}
          onMenu={() => setMenu(true)}
        />
      ) : (
        <>
          <TopBar
            view={view}
            me={me}
            speeds={staticData.speedOptions}
            llmMode={llmMode}
            pending={pending}
            canControl={canControl}
            hostName={hostName}
            onSpeed={onSpeed}
            onPause={onPause}
            onMenu={() => setMenu(true)}
          />
          <div className="map-area">
            <MapView
              view={view}
              edges={staticData.edges}
              me={me}
              selectedState={selectedState}
              moveTargets={moveTargets}
              onStateClick={onStateClick}
              onPickOffshore={onPickOffshore}
              canDragFrom={canDragFrom}
              onDragOrder={onDragOrder}
              onBackgroundClick={() => {
                setSelectedState(null);
                setSelectedDivs([]);
                setOffshore(null);
              }}
            />
          </div>
          <SidePanel
            tab={tab}
            setTab={setTab}
            view={view}
            staticData={staticData}
            me={me}
            selectedState={selectedState}
            selectedDivs={selectedDivs}
            setSelectedDivs={setSelectedDivs}
            offshore={offshore}
            onCommand={onCommand}
          />
          <NewsFeed view={view} me={me} />
        </>
      )}
      {phone && portrait && (
        <div className="ph-rotate">
          <b>スマホを横向きにしてください</b>
          <span>このゲームは横画面で遊びます。</span>
        </div>
      )}

      {menu && (
        <div className="modal-back" onClick={() => setMenu(false)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <div className="menu-title">
              メニュー<span className="menu-build">更新 {__BUILD__}</span>
            </div>
            <div className="menu-list">
              <button className="btn" onClick={() => setMenu(false)}>
                ゲームに戻る
              </button>
              <button
                className="btn"
                onClick={() => {
                  setMenu(false);
                  setChronicle(true);
                }}
              >
                年表・世界線
              </button>
              <button
                className="btn"
                onClick={() => {
                  setMenu(false);
                  setHelp(true);
                }}
              >
                遊び方
              </button>
              <button className="btn danger" onClick={onLeave}>
                {view.gameOver
                  ? 'タイトルへ戻る'
                  : others > 0
                    ? myCountry.capitulated
                      ? '退出してタイトルへ'
                      : '退出する（あなたの国はAIが引き継ぎます）'
                    : 'タイトルへ戻る（このゲームは終了）'}
              </button>
            </div>
          </div>
        </div>
      )}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {chronicle && <ChronicleDialog view={view} me={me} onClose={() => setChronicle(false)} />}
      <Breaking view={view} me={me} />
      {endKind && !showEnd && (
        <button className="btn primary result-btn" onClick={() => setDismissedEnd(null)}>
          {view.gameOver ? '結果を見る' : '降伏 — 結果を見る'}
        </button>
      )}
      {showEnd && <EndOverlay view={view} me={me} onClose={() => setDismissedEnd(endKind)} onLeave={onLeave} />}
    </div>
  );
}
