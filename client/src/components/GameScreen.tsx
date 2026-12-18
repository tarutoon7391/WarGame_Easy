import { useEffect, useMemo, useRef, useState } from 'react';
import { MAP_WIDTH, divisionKind } from '../../../shared/constants';
import type { Command, CountryId, GameView, StaticData } from '../../../shared/types';
import { atWar, buildAdjacency, isFriendly, offshoreDivisions, offshoreTarget } from '../lib/game';
import { usePhone } from '../lib/usePhone';
import { LineDrawContext, type LineDraw } from '../lib/lineDraw';
import { daysLabel, movingGroups, planFor, planRetreat } from '../lib/route';
import type { MapMove, MoveConfirm, RoutePreview } from './MapView';
import { offensiveAttackers } from './ArmyAmount';
import { Breaking } from './Breaking';
import { DipAlert } from './DipAlert';
import { ChronicleDialog } from './Chronicle';
import { HelpDialog } from './HelpDialog';
import { EndOverlay } from './EndOverlay';
import { HqPC } from './hq/HqPC';
import { HqPhone } from './hq/HqPhone';
import { PHONE_PICKS, savePhoneVariant, storedPhoneVariant } from './hq/phoneVariants';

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
  /** まとめて選んだ師団（範囲選択・「遠くへ移動」）。次に押した州へ送る */
  // kind：box＝範囲選択、far＝「移動」ボタン、move＝地図の「移動中の師団」の印から選んだ（key はそのまとまり）
  /** 州を押して出す移動の確認（送る師団・行き先・送る数） */
  const [confirm, setConfirm] = useState<{ ids: string[]; to: string; n: number; then?: () => void } | null>(null);
  const [group, setGroup] = useState<{ ids: string[]; label: string; kind?: 'box' | 'far' | 'move'; key?: string } | null>(null);
  // 割り当てのライン（地図をなぞって国境の一部を選ぶ）
  const [lineActive, setLineActive] = useState<LineDraw['active']>(null);
  const [lineShown, setLineShown] = useState<string[] | null>(null);
  /** 直前に押した州と時刻（ダブルクリックを見分ける） */
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const lineDone = useRef<((line: string[] | null) => void) | null>(null);
  // 範囲で割り当てる・攻勢に使う（次に地図を四角で囲んだ師団に命令する）
  const [areaPick, setAreaPick] = useState<LineDraw['area']>(null);
  const lineDraw: LineDraw = {
    active: lineActive,
    shown: lineShown,
    start: (target, done) => {
      // 寄せて見せる州：相手国の州と、それに接する自国・同盟国の州
      const focus = new Set<string>();
      for (const st of Object.values(view.states)) {
        if (st.owner !== target) continue;
        for (const n of adjacency.get(st.id) ?? []) {
          if (n.edge.sea) continue;
          if (isFriendly(view, me, view.states[n.id].owner)) {
            focus.add(st.id);
            focus.add(n.id);
          }
        }
      }
      // 陸で接していなければ海で接している州
      if (focus.size === 0) {
        for (const st of Object.values(view.states)) {
          if (st.owner !== target) continue;
          for (const n of adjacency.get(st.id) ?? []) if (isFriendly(view, me, view.states[n.id].owner)) focus.add(n.id).add(st.id);
        }
      }
      lineDone.current = done;
      setLineActive({ target, focus: [...focus] });
    },
    finish: (line) => {
      const done = lineDone.current;
      lineDone.current = null;
      setLineActive(null);
      done?.(line);
    },
    show: setLineShown,
    area: areaPick,
    startArea: (kind, target) => {
      setConfirm(null);
      setGroup(null);
      setAreaPick({ kind, target });
    },
    endArea: () => setAreaPick(null),
  };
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
        setAreaPick(null);
        setConfirm(null);
        setGroup(null);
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

  /**
   * 命令を送る。師団や州を選んで動かした・割り当てた・攻勢や宣戦をした・州に建てたあとは、選んでいた州と師団の選択を外す
   * （続けて別の州を押したときに、さっきの師団がまた動かないように）
   */
  const command = (cmd: Command) => {
    onCommand(cmd);
    const acted =
      cmd.type === 'move' ||
      cmd.type === 'assignFront' ||
      cmd.type === 'setOffensive' ||
      cmd.type === 'rallyCapital' ||
      cmd.type === 'assignGarrison' ||
      cmd.type === 'declareWar' ||
      (cmd.type === 'build' && !!cmd.stateId);
    if (!acted) return;
    setConfirm(null);
    setGroup(null);
    setSelectedState(null);
    setSelectedDivs([]);
    setOffshore(null);
  };
  /** 師団 ids を州 to へ送る（離れた州でも道は自動で探す）。送れたら true */
  const orderTo = (ids: string[], to: string): boolean => {
    if (ids.length === 0) {
      pushToast('送る師団が選ばれていません');
      return false;
    }
    const owner = view.states[to].owner;
    const hostile = atWar(view, me, owner);
    if (!hostile && !isFriendly(view, me, owner)) {
      pushToast('戦争中でない国の州には入れません');
      return false;
    }
    command({ type: 'move', countryId: me, divisionIds: ids, toStateId: to });
    pushToast(`${ids.length}師団に「${view.states[to].name}」への${hostile ? '進軍' : '移動'}を命令`, 'info');
    return true;
  };
  /** まとめて選んだ師団のうち、まだいる自国の師団 */
  const groupIds = group ? group.ids.filter((id) => view.divisions[id]?.owner === me) : [];
  const groupStates = useMemo(
    () => [...new Set(groupIds.map((id) => view.divisions[id].stateId))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [group, view.divisions],
  );
  // まとめて選んだ師団がいなくなったら終わる
  useEffect(() => {
    if (group && groupIds.length === 0) setGroup(null);
  });
  /** 範囲選択：四角の中に中心がある州の、自国の師団（沖にいる師団・守備の師団を除く）をまとめて選ぶ */
  const onBoxSelect = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    const W = MAP_WIDTH;
    const inBox = (x: number, y: number) => y >= b.y0 && y <= b.y1 && [x, x + W, x - W].some((v) => v >= b.x0 && v <= b.x1);
    const boxed = Object.values(view.divisions).filter((d) => d.owner === me && !d.afloat && view.states[d.stateId] && inBox(view.states[d.stateId].x, view.states[d.stateId].y));
    const ids = boxed.filter((d) => !d.garrison).map((d) => d.id);
    const guards = boxed.length - ids.length;
    const area = areaPick;
    if (area) setAreaPick(null);
    if (ids.length === 0) {
      pushToast(guards > 0 ? '囲んだところには守備の師団しかいません（守備の師団は州を押して選べます）' : '囲んだところに自国の師団がいません');
      return;
    }
    const kept = guards > 0 ? `（守備の${guards}師団はそのまま）` : '';
    if (area) {
      // 範囲で選んだ：囲んだ自国の師団を全部その国境へ割り当てる。攻勢なら、それまで攻めていた師団に加えて攻め込ませる
      const t = area.target;
      const tn = view.countries[t].name;
      command({ type: 'assignFront', countryId: me, divisionIds: ids, targetCountryId: t });
      if (area.kind === 'offensive') {
        const before = view.countries[me].offensives.includes(t) ? offensiveAttackers(view, me, t).map((d) => d.id) : [];
        command({ type: 'setOffensive', countryId: me, targetCountryId: t, on: true, attackerIds: [...new Set([...before, ...ids])] });
        pushToast(`囲んだ${ids.length}師団を${tn}の国境へ割り当てて、攻勢に使います${kept}`, 'info');
      } else pushToast(`囲んだ${ids.length}師団を${tn}の国境へ割り当て${kept}`, 'info');
      return;
    }
    const n = new Set(ids.map((id) => view.divisions[id].stateId)).size;
    setGroup({ ids, label: `${ids.length}師団（${n}州）${kept}`, kind: 'box' });
    setSelectedState(null);
    setSelectedDivs([]);
    setOffshore(null);
  };
  /** 選んでいる州の師団を、離れた州へ送る準備（次に押した州へ送る） */
  const startFarMove = () => {
    if (!selectedState || selectedDivs.length === 0) return;
    setGroup({ ids: selectedDivs, label: `${view.states[selectedState].name}の${selectedDivs.length}師団`, kind: 'far' });
  };
  /** PC の右クリック：選んでいる師団（まとめて選んでいればそちら）をその州へ送る */
  const onStateContext = (id: string) => {
    if (group) {
      if (orderTo(groupIds, id)) setGroup(null);
      return;
    }
    if (selectedState && id !== selectedState && selectedDivs.length > 0) orderTo(selectedDivs, id);
  };

  /** 州を押して移動：すぐには動かさず、日数と師団数の確認を出す。入れない州なら false */
  const askMove = (ids: string[], to: string, then?: () => void): boolean => {
    if (ids.length === 0) return false;
    const owner = view.states[to].owner;
    if (!isFriendly(view, me, owner) && !atWar(view, me, owner)) {
      pushToast('戦争中でない国の州には入れません');
      return false;
    }
    setConfirm({ ids, to, n: ids.length, then });
    return true;
  };

  const onStateClick = (id: string) => {
    // 同じ州をすばやく2回押した（ダブルクリック・ダブルタップ）：移動の確認は出さず、その州を選ぶだけにする
    const now = performance.now();
    const dbl = lastTap.current !== null && lastTap.current.id === id && now - lastTap.current.t < 400;
    lastTap.current = dbl ? null : { id, t: now };
    if (dbl) {
      setConfirm(null);
      setGroup(null);
      setSelectedState(id);
      setOffshore(null);
      setSelectedDivs(myDivsIn(id).map((d) => d.id));
      return;
    }
    if (confirm) {
      // 確認を出している間に別の州を押した：行き先をその州に変える
      if (id !== confirm.to) askMove(confirm.ids, id, confirm.then);
      return;
    }
    if (group) {
      // まとめて選んだ師団の行き先（確認してから送る）
      askMove(groupIds, id, () => setGroup(null));
      return;
    }
    if (!offshore && selectedState && id !== selectedState && selectedDivs.length > 0) {
      const owner = view.states[id].owner;
      if (isFriendly(view, me, owner) || atWar(view, me, owner)) {
        askMove(selectedDivs, id);
        return;
      }
    }
    if (selectedState && id !== selectedState && selectedDivs.length > 0 && moveTargets.has(id)) {
      command({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: id });
      const hostile = atWar(view, me, view.states[id].owner);
      const what = offshore && id === offshore ? 'もう一度上陸' : hostile ? '攻撃' : '移動';
      pushToast(`${selectedDivs.length}師団に「${view.states[id].name}」への${what}を命令`, 'info');
      return;
    }
    if (offshore && id === selectedState && selectedDivs.length > 0) {
      // 沖の師団を選んで出発地を押した → 帰還
      command({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: id });
      pushToast(`${selectedDivs.length}師団に「${view.states[id].name}」への帰還を命令`, 'info');
      return;
    }
    if (selectedState && id !== selectedState && selectedDivs.length > 0 && (adjacency.get(selectedState) ?? []).some((n) => n.id === id)) {
      pushToast('戦争中でない国の州には入れません');
    }
    setSelectedState(id);
    setOffshore(null);
    setSelectedDivs(myDivsIn(id).map((d) => d.id));
  };

  /** 地図の「沖の師団」の印を押した：その師団だけを選ぶ（目標を押せばもう一度上陸、出発地を押せば帰還） */
  const onPickOffshore = (from: string, to: string) => {
    const ids = offshoreDivisions(view, me, from, to).map((d) => d.id);
    if (ids.length === 0) return;
    setSelectedState(from);
    setOffshore(to);
    setSelectedDivs(ids);
    pushToast(`沖の${ids.length}師団を選択。「${view.states[to].name}」を押すともう一度上陸、「${view.states[from].name}」を押すと帰還`, 'info');
  };

  // 州を押したまま行き先まで引っぱったとき：選んでいる州なら選択中の師団、そうでなければその州の全師団を送る
  // その州にいる自国の師団（沖に出ている師団は別に選ぶ）
  const myDivsIn = (id: string) => Object.values(view.divisions).filter((d) => d.stateId === id && d.owner === me && !d.afloat);
  const canDragFrom = (id: string) => myDivsIn(id).length > 0;
  const onDragOrder = (from: string, to: string) => {
    setGroup(null);
    orderTo(from === selectedState && !offshore ? selectedDivs : myDivsIn(from).map((d) => d.id), to);
  };
  /** 引っぱっている最中の道と日数：送る師団（選んでいる州なら選んだ師団、ほかはその州の全師団）のうち、いちばん遅い師団に合わせる */
  const routePreview = (from: string, to: string): RoutePreview | null => {
    const ids = group && groupStates.length === 1 && groupStates[0] === from ? groupIds : from === selectedState && !offshore ? selectedDivs : myDivsIn(from).map((d) => d.id);
    const divs = ids.map((id) => view.divisions[id]).filter((d) => d && d.stateId === from);
    const owner = view.states[to].owner;
    if (!isFriendly(view, me, owner) && !atWar(view, me, owner)) return { path: [], label: '戦争中でない国には入れません', hostile: true };
    const plan = planFor(view, adjacency, me, from, to, divs);
    if (!plan) return null;
    const what = `${view.states[to].name}まで ${plan.path.length}州・約${daysLabel(plan.days)}`;
    return { path: plan.path, hostile: plan.hostile > 0, label: plan.hostile > 0 ? `${what}（敵の州${plan.hostile}・戦闘の日数は別）` : what };
  };
  // 自国の、行き先を命令されて動いている師団（地図に道すじの矢印を出す）
  const moveGroups = useMemo(() => movingGroups(view, adjacency, me), [view, adjacency, me]);
  const mapMoves: MapMove[] = moveGroups.map((g) => ({
    key: g.key,
    route: g.route,
    count: g.ids.length,
    progress: g.progress,
    title: `${g.ids.length}師団：${view.states[g.from].name}から${view.states[g.goal].name}へ移動中（押すと行き先を変える・戻す）`,
  }));
  const onPickMove = (key: string) => {
    let ids: string[];
    let where: string;
    if (key.startsWith('leg:')) {
      // 矢印の上の印：その区間を動いている自国の師団（行き先が違っても、いま同じ区間にいればまとめて）
      const [from, to] = key.slice(4).split('>');
      const divs = Object.values(view.divisions).filter((d) => d.owner === me && d.stateId === from && d.moveTo === to && !d.attacking);
      if (divs.length === 0) return;
      ids = divs.map((d) => d.id);
      const goals = new Set(divs.map((d) => d.goal ?? to));
      where = goals.size === 1 ? view.states[[...goals][0]].name : view.states[to].name;
    } else {
      const g = moveGroups.find((x) => x.key === key);
      if (!g) return;
      ids = g.ids;
      where = view.states[g.goal].name;
    }
    setSelectedState(null);
    setSelectedDivs([]);
    setOffshore(null);
    setGroup({ ids, label: `${where}へ移動中の${ids.length}師団`, kind: 'move', key });
  };
  /** 移動の確認に出す中身：送る数・歩兵と戦車の内訳・通る道・かかる日数（いちばん遅い師団に合わせる） */
  const moveConfirm: MoveConfirm | undefined = (() => {
    if (!confirm) return undefined;
    const all = confirm.ids.map((id) => view.divisions[id]).filter((d) => d && d.owner === me);
    if (all.length === 0) return undefined;
    const n = Math.max(1, Math.min(confirm.n, all.length));
    const divs = all.slice(0, n);
    const byFrom = new Map<string, typeof divs>();
    for (const d of divs) byFrom.set(d.stateId, [...(byFrom.get(d.stateId) ?? []), d]);
    let days = 0;
    let path: string[] = [];
    let hostile = 0;
    let reachable = 0;
    for (const [from, ds] of byFrom) {
      if (from === confirm.to) continue;
      const plan = planFor(view, adjacency, me, from, confirm.to, ds);
      if (!plan) continue;
      reachable += ds.length;
      if (plan.days >= days) {
        days = plan.days;
        path = [from, ...plan.path];
        hostile = plan.hostile;
      }
    }
    const inf = divs.filter((d) => divisionKind(d.type) === 'infantry').length;
    const froms = [...byFrom.keys()];
    const fromName = froms.length === 1 ? view.states[froms[0]].name : `${froms.length}州`;
    const toName = view.states[confirm.to].name;
    const kind = atWar(view, me, view.states[confirm.to].owner) ? '進軍' : '移動';
    const go = () => {
      const send = divs.filter((d) => d.stateId !== confirm.to).map((d) => d.id);
      if (send.length > 0) {
        command({ type: 'move', countryId: me, divisionIds: send, toStateId: confirm.to });
        pushToast(`${send.length}師団に「${toName}」への${kind}を命令`, 'info');
      }
      confirm.then?.();
      setConfirm(null);
    };
    return {
      title: `${fromName}から${toName}へ${kind}`,
      route: reachable > 0 ? `${Math.max(0, path.length - 1)}州・約${daysLabel(days)}${hostile > 0 ? `（敵の州${hostile}・戦闘の日数は別）` : ''}` : '道がありません',
      mix: [inf > 0 ? `歩兵${inf}` : '', n - inf > 0 ? `戦車${n - inf}` : ''].filter(Boolean).join('・'),
      n,
      max: all.length,
      path,
      to: confirm.to,
      hostile: hostile > 0 || kind === '進軍',
      ok: reachable > 0,
      onN: (v: number) => setConfirm({ ...confirm, n: Math.max(1, Math.min(all.length, v)) }),
      onGo: go,
      onCancel: () => setConfirm(null),
      onSelect:
        !group && confirm.to !== selectedState
          ? () => {
              const to = confirm.to;
              setConfirm(null);
              setSelectedState(to);
              setOffshore(null);
              setSelectedDivs(myDivsIn(to).map((d) => d.id));
            }
          : undefined,
    };
  })();
  /** 撤退：師団を、いまいる州の隣のいちばん安全な味方の州へ下げる（州ごとに下げ先を選ぶ） */
  const retreat = (ids: string[]): boolean => {
    const { moves, skipped } = planRetreat(view, adjacency, me, ids);
    if (moves.length === 0) {
      pushToast('下げられる味方の州が隣にありません');
      return false;
    }
    for (const m of moves) command({ type: 'move', countryId: me, divisionIds: m.ids, toStateId: m.to });
    const n = moves.reduce((a, m) => a + m.ids.length, 0);
    const where = moves.length === 1 ? `${view.states[moves[0].from].name}から${view.states[moves[0].to].name}へ` : `${moves.length}州から隣の州へ`;
    pushToast(`${n}師団を${where}撤退${skipped.length ? `（${skipped.length}州は下げ先がありません）` : ''}`, 'info');
    return true;
  };
  const stopGroup = () => {
    if (!group) return;
    const byState = new Map<string, string[]>();
    for (const id of groupIds) {
      const sid = view.divisions[id].stateId;
      byState.set(sid, [...(byState.get(sid) ?? []), id]);
    }
    for (const [sid, ids] of byState) command({ type: 'move', countryId: me, divisionIds: ids, toStateId: sid });
    pushToast(`${groupIds.length}師団を${[...byState.keys()].map((sid) => view.states[sid].name).join('・')}へ戻しました`, 'info');
    setGroup(null);
  };
  /** 移動中のまとまりを戻す先（出発した州）。1州ならその名前 */
  const backTo = group?.kind === 'move' && groupStates.length === 1 ? view.states[groupStates[0]].name : null;
  const orderHint = group
    ? {
        text:
          group.kind === 'move'
            ? `${group.label}：行き先の州を押すと変えられます`
            : `${group.label}を選択中：行き先の州を押してください（遠くても道を探します）`,
        onCancel: () => setGroup(null),
        actions:
          group.kind === 'move'
            ? [{ label: backTo ? `${backTo}へ戻す` : '出発した州へ戻す', on: stopGroup, danger: true, title: '移動をやめて、出発した州にとどまる' }]
            : [{ label: '撤退', on: () => retreat(groupIds) && setGroup(null), danger: true, title: 'それぞれの州の隣の、いちばん安全な味方の州へ下げる' }],
      }
    : undefined;
  const clearAll = () => {
    setAreaPick(null);
    setConfirm(null);
    setGroup(null);
    setSelectedState(null);
    setSelectedDivs([]);
    setOffshore(null);
  };

  /** 地図で点線で囲む州：確認中の行き先、または選んだ移動中の師団の行き先（隣の州の点線はもう出さない） */
  const outlined = useMemo(() => {
    const set = new Set<string>();
    if (confirm) set.add(confirm.to);
    else if (group?.kind === 'move')
      for (const id of groupIds) {
        const d = view.divisions[id];
        const to = d?.goal ?? d?.moveTo;
        if (to) set.add(to);
      }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirm, group, view.divisions]);

  const myCountry = view.countries[me];
  const endKind = view.gameOver ? 'over' : myCountry.capitulated ? 'capitulated' : null;
  const showEnd = endKind !== null && dismissedEnd !== endKind;

  const hq = {
    view,
    staticData,
    me,
    llmMode,
    pending,
    canControl,
    hostName,
    selectedState,
    selectedDivs,
    setSelectedDivs,
    offshore,
    moveTargets: outlined,
    onStateClick,
    onBackgroundClick: clearAll,
    onPickOffshore,
    canDragFrom,
    onDragOrder,
    onBoxSelect,
    onStateContext,
    // 動いている師団を選んだときは、いまいる州ではなく行き先の州だけを囲む
    groupStates: group?.kind === 'move' ? [] : groupStates,
    orderHint,
    onFarMove: startFarMove,
    onRetreat: retreat,
    map: {
      routePreview,
      hoverRouteFrom: confirm
        ? null
        : group && group.kind !== 'move' && groupStates.length === 1
          ? groupStates[0]
          : !group && !offshore && selectedState && selectedDivs.length > 0
            ? selectedState
            : null,
      moveConfirm,
      moves: mapMoves,
      onPickMove,
      pickedMove: group?.kind === 'move' ? (group.key ?? null) : null,
    },
    onCommand: command,
    onSpeed,
    onPause,
    onMenu: () => setMenu(true),
    pushToast,
  };

  return (
    <LineDrawContext.Provider value={lineDraw}>
    <div className={`game hq-on ${phone ? 'phone' : ''}`}>
      {phone ? <HqPhone {...hq} /> : <HqPC {...hq} />}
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
              {phone && <PhonePick onPicked={() => setMenu(false)} />}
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
      {!view.gameOver && <DipAlert view={view} me={me} onCommand={onCommand} />}
      {endKind && !showEnd && (
        <button className="btn primary result-btn" onClick={() => setDismissedEnd(null)}>
          {view.gameOver ? '結果を見る' : '降伏 — 結果を見る'}
        </button>
      )}
      {showEnd && <EndOverlay view={view} me={me} onClose={() => setDismissedEnd(endKind)} onLeave={onLeave} />}
    </div>
    </LineDrawContext.Provider>
  );
}

/** スマホ画面の形を選ぶ（試作。選んだ形はこの端末にだけ残る） */
function PhonePick({ onPicked }: { onPicked: () => void }) {
  const cur = storedPhoneVariant().n;
  return (
    <div className="menu-pv">
      <div className="menu-pv-title">画面の形（試作）</div>
      <div className="menu-pv-row">
        {PHONE_PICKS.map((o) => (
          <button
            key={o.n}
            className={`btn menu-pv-btn ${cur === o.n ? 'on' : ''}`}
            onClick={() => {
              savePhoneVariant(o.n);
              onPicked();
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
