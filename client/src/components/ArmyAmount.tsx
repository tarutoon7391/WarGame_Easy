// 軍の命令（国境への割り当て・攻勢・首都に集結）で使う師団の数を決める欄。
// 全部・半分・何個師団かを、州から引っぱる移動と同じ −／＋・打ち込み・「全部」「半分」で選ぶ
import { useState } from 'react';
import type { Command, CountryId, Division, GameView } from '../../../shared/types';
import { divisionsOf } from '../lib/game';
import { DivCount } from './DivCount';
import { Chip } from './ui';

export type AmountMode = { kind: 'assign'; target: CountryId } | { kind: 'offensive'; target: CountryId } | { kind: 'rally' };

type Props = {
  view: GameView;
  me: CountryId;
  mode: AmountMode;
  onCommand: (cmd: Command) => void;
  onClose: () => void;
  /** スマホの引き出し（大きいボタン・縦に並べる） */
  phone?: boolean;
};

type Pool = 'unassigned' | 'all';

/** 攻勢に今使っている師団（守りに残すと決めた師団を除く） */
export function offensiveAttackers(view: GameView, me: CountryId, target: CountryId): Division[] {
  return divisionsOf(view, me).filter((d) => d.front === target && !d.hold);
}

export function ArmyAmount({ view, me, mode, onCommand, onClose, phone }: Props) {
  const divs = divisionsOf(view, me);
  const unassigned = divs.filter((d) => !d.front);
  const [pool, setPool] = useState<Pool>(unassigned.length > 0 ? 'unassigned' : 'all');

  let candidates: Division[];
  if (mode.kind === 'assign') candidates = pool === 'unassigned' ? unassigned : divs.filter((d) => d.front !== mode.target);
  else if (mode.kind === 'offensive') candidates = divs.filter((d) => d.front === mode.target);
  else candidates = divs;

  const initial = () => {
    if (mode.kind === 'offensive') {
      const on = view.countries[me].offensives.includes(mode.target);
      const cur = offensiveAttackers(view, me, mode.target);
      return (on && cur.length > 0 ? cur : candidates).map((d) => d.id);
    }
    return candidates.map((d) => d.id);
  };
  const [selected, setSelected] = useState<string[]>(initial);
  // 候補にいない師団（減った・別の国境へ行った）は数えない
  const live = selected.filter((id) => candidates.some((d) => d.id === id));

  const changePool = (p: Pool) => {
    setPool(p);
    const next = p === 'unassigned' ? unassigned : divs.filter((d) => mode.kind === 'assign' && d.front !== mode.target);
    setSelected(next.map((d) => d.id));
  };

  const capitalName = view.states[view.countries[me].capital]?.name ?? '';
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
    ) : (
      <span>首都{capitalName}に集結させる</span>
    );

  const confirm = () => {
    if (mode.kind === 'assign') onCommand({ type: 'assignFront', countryId: me, divisionIds: live, targetCountryId: mode.target });
    else if (mode.kind === 'offensive') onCommand({ type: 'setOffensive', countryId: me, targetCountryId: mode.target, on: true, attackerIds: live });
    else onCommand({ type: 'rallyCapital', countryId: me, divisionIds: live });
    onClose();
  };

  const hint =
    mode.kind === 'offensive'
      ? '選ばなかった師団は国境の守りに残ります。'
      : mode.kind === 'rally'
        ? '元気な師団から選びます。集結を解除すると元の国境・州へ戻ります。'
        : '元気な師団から選びます。';

  return (
    <div className={`army-amount ${phone ? 'phone' : ''}`}>
      <div className="aa-title">{title}</div>
      {mode.kind === 'assign' && (
        <div className="aa-pool" role="group" aria-label="どこから選ぶか">
          <button className={`aa-pool-btn ${pool === 'unassigned' ? 'on' : ''}`} disabled={unassigned.length === 0} onClick={() => changePool('unassigned')}>
            未割り当てから（{unassigned.length}）
          </button>
          <button className={`aa-pool-btn ${pool === 'all' ? 'on' : ''}`} onClick={() => changePool('all')}>
            ほかの国境からも（{divs.filter((d) => d.front !== mode.target).length}）
          </button>
        </div>
      )}
      {candidates.length === 0 ? (
        <div className="muted small">{mode.kind === 'offensive' ? 'この国境に割り当てた師団がいません。' : '選べる師団がいません。'}</div>
      ) : (
        <div className="aa-count">
          <DivCount mine={candidates} selected={live} onChange={setSelected} />
        </div>
      )}
      <div className="muted small aa-hint">{hint}</div>
      <div className="aa-actions">
        <button className={phone ? 'ph-btn wide primary' : 'btn sm primary'} disabled={live.length === 0} onClick={confirm}>
          {mode.kind === 'offensive' ? `${live.length}師団で攻勢` : mode.kind === 'rally' ? `${live.length}師団を集結` : `${live.length}師団を割り当て`}
        </button>
        <button className={phone ? 'ph-btn wide' : 'btn sm'} onClick={onClose}>
          やめる
        </button>
      </div>
    </div>
  );
}
