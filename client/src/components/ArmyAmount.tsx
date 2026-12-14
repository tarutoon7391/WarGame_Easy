// 軍の命令（国境への割り当て・攻勢・首都に集結）で使う師団の数を決める欄。
// 全部・半分・何個師団かを、州から引っぱる移動と同じ −／＋・打ち込み・「全部」「半分」で選ぶ
import { useEffect, useRef, useState } from 'react';
import type { Command, CountryId, Division, GameView } from '../../../shared/types';
import { divisionsOf } from '../lib/game';
import { useLineDraw } from '../lib/lineDraw';
import { DivCount } from './DivCount';
import { Chip } from './ui';

export type AmountMode = { kind: 'assign'; target: CountryId } | { kind: 'offensive'; target: CountryId } | { kind: 'rally'; to?: string } | { kind: 'guard'; to: string };

type Props = {
  view: GameView;
  me: CountryId;
  mode: AmountMode;
  onCommand: (cmd: Command) => void;
  onClose: () => void;
  /** スマホの引き出し（大きいボタン・縦に並べる） */
  phone?: boolean;
};

/** 攻勢に今使っている師団（守りに残すと決めた師団を除く） */
export function offensiveAttackers(view: GameView, me: CountryId, target: CountryId): Division[] {
  return divisionsOf(view, me).filter((d) => d.front === target && !d.hold);
}

export function ArmyAmount({ view, me, mode, onCommand, onClose, phone }: Props) {
  const divs = divisionsOf(view, me);
  const capital = view.countries[me].capital;
  // 割り当てるときは、どこにも割り当てていない師団だけから選ぶ（割当中の師団は持ってこない。「半分」もこの中の半分）
  // 守備の師団は、国境の割り当て・集結・ほかの州の守備では選ばない
  let candidates: Division[];
  if (mode.kind === 'assign') candidates = divs.filter((d) => !d.front && !d.garrison);
  else if (mode.kind === 'offensive') candidates = divs.filter((d) => d.front === mode.target);
  else if (mode.kind === 'guard') candidates = divs.filter((d) => !d.garrison);
  else if (mode.to) candidates = divs.filter((d) => !d.garrison && (d.stateId !== mode.to || d.afloat));
  else candidates = divs.filter((d) => !d.garrison && (d.stateId !== capital || d.front));
  const guardTo = mode.kind === 'guard' ? mode.to : null;
  const guarding = guardTo ? divs.filter((d) => d.garrison === guardTo) : [];
  // 守備は、その州にいる師団 → 割り当てていない近い師団 → 国境の近い師団の順に選ぶ
  const guardRank = (d: Division) => {
    if (!guardTo) return 0;
    if (d.stateId === guardTo && !d.afloat) return d.front ? 1 : 0;
    const a = view.states[d.stateId];
    const b = view.states[guardTo];
    const dist = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 99999;
    return (d.front ? 3 : 2) * 100000 + dist;
  };
  // 首都にいない師団を先に選ぶ（首都が空にならないように）
  const rank = mode.kind === 'assign' ? (d: Division) => (d.stateId === capital ? 1 : 0) : mode.kind === 'guard' ? guardRank : undefined;

  const initial = () => {
    if (mode.kind === 'offensive') {
      const on = view.countries[me].offensives.includes(mode.target);
      const cur = offensiveAttackers(view, me, mode.target);
      return (on && cur.length > 0 ? cur : candidates).map((d) => d.id);
    }
    // 守備は、その州にいる師団を最初に選んでおく（いなければ一番近い1師団）
    if (mode.kind === 'guard') {
      const here = candidates.filter((d) => d.stateId === mode.to && !d.afloat);
      if (here.length > 0) return here.map((d) => d.id);
      const near = [...candidates].sort((a, b) => guardRank(a) - guardRank(b))[0];
      return near ? [near.id] : [];
    }
    // 割り当ては、首都にいない師団だけを最初に選んでおく（いなければ全部）
    if (mode.kind === 'assign') {
      const away = candidates.filter((d) => d.stateId !== capital);
      return (away.length > 0 ? away : candidates).map((d) => d.id);
    }
    return candidates.map((d) => d.id);
  };
  const [selected, setSelected] = useState<string[]>(initial);
  // 割り当てのライン（なぞった州）。null なら国境全体
  const lineDraw = useLineDraw();
  const [line, setLine] = useState<string[] | null>(null);
  const drawing = mode.kind === 'assign' && lineDraw.active?.target === mode.target;
  // 閉じたら、地図の強調となぞっている最中の線を消す
  const lineRef = useRef(lineDraw);
  lineRef.current = lineDraw;
  useEffect(
    () => () => {
      const ld = lineRef.current;
      ld.show(null);
      if (ld.active) ld.finish(null);
    },
    [],
  );
  const startLine = () => {
    if (mode.kind !== 'assign') return;
    lineDraw.start(mode.target, (l) => {
      if (!l) return;
      setLine(l);
      lineDraw.show(l);
    });
  };
  const clearLine = () => {
    setLine(null);
    lineDraw.show(null);
  };
  // 候補にいない師団（減った・別の国境へ行った）は数えない
  const live = selected.filter((id) => candidates.some((d) => d.id === id));

  const capitalName = view.states[view.countries[me].capital]?.name ?? '';
  const rallyTo = mode.kind === 'rally' && mode.to ? mode.to : null;
  const title =
    mode.kind === 'assign' ? (
      <>
        <Chip view={view} id={mode.target} />
        <span>の国境へ割り当てる</span>
      </>
    ) : mode.kind === 'offensive' ? (
      <>
        <Chip view={view} id={mode.target} />
        <span>への攻勢に使う</span>
      </>
    ) : guardTo ? (
      <span>{`${view.states[guardTo]?.name ?? ''}の守備に割り当てる`}</span>
    ) : (
      <span>{rallyTo ? `${view.states[rallyTo]?.name ?? ''}に集結させる` : `首都${capitalName}に集結させる`}</span>
    );

  const confirm = () => {
    if (mode.kind === 'assign') onCommand({ type: 'assignFront', countryId: me, divisionIds: live, targetCountryId: mode.target, line: line ?? undefined });
    else if (mode.kind === 'offensive') onCommand({ type: 'setOffensive', countryId: me, targetCountryId: mode.target, on: true, attackerIds: live });
    else if (mode.kind === 'guard') onCommand({ type: 'assignGarrison', countryId: me, divisionIds: live, stateId: mode.to });
    else onCommand({ type: 'rallyCapital', countryId: me, divisionIds: live, toStateId: rallyTo ?? undefined });
    onClose();
  };

  const hint =
    mode.kind === 'guard'
      ? 'その州にいる師団から先に選び、足りなければ近い師団を呼びます。守備の師団は、国境の割り当て・範囲で選ぶ・集結では動きません（手で移動させると守備から外れます）。'
      : mode.kind === 'offensive'
      ? '選ばなかった師団は国境の守りに残ります。'
      : mode.kind === 'rally'
        ? `${rallyTo ? 'この州にいない師団の中から、' : ''}元気な師団から選びます。集結を解除すると元の国境・州へ戻ります。`
        : '割り当てていない師団から、首都にいない元気な師団を先に選びます。ラインを引くと、国境のうちその近くだけに置きます（引かなければ国境全体）。';

  return (
    <div className={`army-amount ${phone ? 'phone' : ''}`}>
      <div className="aa-title">{title}</div>
      {guardTo && guarding.length > 0 && (
        <div className="aa-line">
          <span className="ph-accent">守備中 {guarding.length}師団</span>
          <button
            className={phone ? 'ph-btn' : 'btn sm'}
            onClick={() => {
              onCommand({ type: 'assignGarrison', countryId: me, divisionIds: guarding.map((d) => d.id), stateId: null });
              onClose();
            }}
            title="この州の守備を解く（師団はその場にとどまり、ほかの割り当てで動かせるようになります）"
          >
            守備を解く
          </button>
        </div>
      )}
      {candidates.length === 0 ? (
        <div className="muted small">{mode.kind === 'offensive' ? 'この国境に割り当てた師団がいません。' : mode.kind === 'assign' ? '割り当てていない師団がいません。' : '選べる師団がいません。'}</div>
      ) : (
        <div className="aa-count">
          <DivCount mine={candidates} selected={live} onChange={setSelected} rank={rank} />
        </div>
      )}
      {mode.kind === 'assign' && candidates.length > 0 && (
        <div className="aa-line">
          <span className={line ? 'ph-accent' : 'muted'}>{drawing ? '地図をなぞっています…' : line ? `ラインの近く（${line.length}州）` : '国境全体'}</span>
          {!drawing && (
            <button className={phone ? 'ph-btn' : 'btn sm'} onClick={startLine}>
              {line ? '引き直す' : 'ラインを引く'}
            </button>
          )}
          {line && !drawing && (
            <button className={phone ? 'ph-btn' : 'btn sm'} onClick={clearLine}>
              全体に戻す
            </button>
          )}
        </div>
      )}
      <div className="muted small aa-hint">{hint}</div>
      <div className="aa-actions">
        {mode.kind !== 'rally' && mode.kind !== 'guard' && (
          <button
            className={phone ? 'ph-btn wide' : 'btn sm'}
            onClick={() => {
              lineDraw.startArea(mode.kind as 'assign' | 'offensive', (mode as { target: CountryId }).target);
              onClose();
            }}
            title={mode.kind === 'offensive' ? '地図を四角で囲んで、中の自国の師団を全部この国境へ割り当てて攻め込ませる' : '地図を四角で囲んで、中の自国の師団を全部この国境へ割り当てる'}
          >
            範囲で選ぶ
          </button>
        )}
        <button className={phone ? 'ph-btn wide primary' : 'btn sm primary'} disabled={live.length === 0} onClick={confirm}>
          {mode.kind === 'offensive' ? `${live.length}師団で攻勢` : mode.kind === 'rally' ? `${live.length}師団を集結` : mode.kind === 'guard' ? `${live.length}師団で守る` : `${live.length}師団を割り当て`}
        </button>
        <button className={phone ? 'ph-btn wide' : 'btn sm'} onClick={onClose}>
          やめる
        </button>
      </div>
    </div>
  );
}
