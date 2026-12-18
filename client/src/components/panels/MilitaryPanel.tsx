import { useMemo, useState } from 'react';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { divisionKind } from '../../../../shared/constants';
import { atWar, buildAdjacency, divisionsOf, frontTargets, isFriendly, orgRatio, ownBorderCountries, seaAttackPct } from '../../lib/game';
import { type AmountMode, ArmyAmount, offensiveAttackers } from '../ArmyAmount';
import { PlayerTag } from '../PlayerTag';
import { Bar, Chip, Section, UnitCount } from '../ui';

type Props = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  onCommand: (cmd: Command) => void;
};

export function MilitaryPanel({ view, staticData, me, onCommand }: Props) {
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  // 数を決めている命令（割り当て・攻勢・集結）。同時に開くのは1つだけ
  const [amount, setAmount] = useState<AmountMode | null>(null);
  const sameMode = (a: AmountMode | null, b: AmountMode) => !!a && a.kind === b.kind && ('target' in a ? a.target : '') === ('target' in b ? b.target : '');
  const toggleAmount = (m: AmountMode) => setAmount(sameMode(amount, m) ? null : m);
  const divs = divisionsOf(view, me);
  const inf = divs.filter((d) => divisionKind(d.type) === 'infantry').length;
  const tank = divs.length - inf;
  const avgStr = divs.length ? divs.reduce((a, d) => a + d.strength, 0) / divs.length : 0;
  const avgOrg = divs.length ? divs.reduce((a, d) => a + orgRatio(d), 0) / divs.length : 0;
  const unassigned = divs.filter((d) => !d.front && !d.garrison);
  const rallying = divs.filter((d) => d.rallyFrom).length;
  const me_ = view.countries[me];

  const targets = frontTargets(view, me, adjacency);
  const touching = ownBorderCountries(view, adjacency, me);

  const myBattles = view.battles.filter((b) => b.attackers.includes(me) || b.defenders.includes(me));

  return (
    <div className="panel">
      <div className="kv-grid">
        <span>師団</span>
        <b>
          <UnitCount infantry={inf} tank={tank} />
        </b>
        <span>平均戦力</span>
        <b>{Math.round(avgStr)}％</b>
        <span>平均組織力</span>
        <b>{Math.round(avgOrg * 100)}％</b>
        <span>未割り当て</span>
        <b>{unassigned.length}師団</b>
        <span>海を越えた攻撃</span>
        <b title="海上ルートから攻めるときの攻撃力（陸から攻めるときを100％として）。国家方針などで上がる">{seaAttackPct(me_.modifiers.seaAttack)}％</b>
      </div>

      <div className="row-buttons rally-row">
        <button
          className={`btn sm ${amount?.kind === 'rally' ? 'on' : ''}`}
          disabled={divs.length === 0}
          title={`自国の師団を首都${view.states[me_.capital]?.name ?? ''}へ向かわせる（数を選べる）。国境の割り当ては外れる`}
          onClick={() => toggleAmount({ kind: 'rally' })}
        >
          首都に集結…
        </button>
        <button
          className="btn sm"
          disabled={rallying === 0}
          title="集結した師団を、集結の前の国境・州へ戻す"
          onClick={() => onCommand({ type: 'cancelRally', countryId: me })}
        >
          集結を解除{rallying > 0 ? `（${rallying}）` : ''}
        </button>
      </div>
      {amount?.kind === 'rally' && <ArmyAmount view={view} me={me} mode={amount} onCommand={onCommand} onClose={() => setAmount(null)} />}

      <Section title="戦線（国境への割り当て）">
        <div className="front-list">
          {targets.map((t) => (
            <FrontRow key={t} view={view} me={me} target={t} adjacency={adjacency} touching={touching} amount={amount} toggleAmount={toggleAmount} setAmount={setAmount} onCommand={onCommand} />
          ))}
        </div>
        <div className="hint">攻勢ONの国境では、攻勢に選んだ師団のうち組織力が7割以上の師団が、勝てそうな敵州へ自動で攻め込みます。選ばなかった師団は守りに残ります。ここに出るのは自国が接している国（海上ルートを含む・小国も）で、戦争の前から割り当てておけます。同盟国の領土に接している敵にも、戦争中か宣戦の通告中なら割り当てられます。</div>
      </Section>

      <Section title={`戦闘 ${myBattles.length}`}>
        {myBattles.length === 0 ? (
          <div className="muted small">戦闘は起きていません。</div>
        ) : (
          myBattles.map((b) => {
            const attacking = b.attackers.includes(me);
            return (
              <div key={b.stateId} className="battle-row">
                <span className={`tag ${attacking ? 'warn' : 'danger'}`}>{attacking ? '攻撃' : '防御'}</span>
                <span className="battle-name">{view.states[b.stateId].name}</span>
                <span className="battle-bars">
                  <Bar value={b.attackerOrg} color="#d0473a" title="攻撃側の組織力" />
                  <Bar value={b.defenderOrg} color="#4c8fd6" title="防御側の組織力" />
                </span>
                <span className="muted small">
                  {b.attackerDivisions}対{b.defenderDivisions}
                </span>
              </div>
            );
          })
        )}
      </Section>
    </div>
  );
}

type FrontRowProps = {
  view: GameView;
  me: CountryId;
  target: CountryId;
  adjacency: ReturnType<typeof buildAdjacency>;
  /** 割り当てられる国（自国が接している国と、同盟国に接している敵） */
  touching: Set<CountryId>;
  /** 開いている「数を決める欄」 */
  amount: AmountMode | null;
  toggleAmount: (m: AmountMode) => void;
  setAmount: (m: AmountMode | null) => void;
  onCommand: (cmd: Command) => void;
};

/** 戦線1つ（相手の国）：割り当て・解除・攻勢。軍の欄と、地図の下の戦線バーから開く欄で使う */
export function FrontRow({ view, me, target: t, adjacency, touching, amount, toggleAmount, setAmount, onCommand }: FrontRowProps) {
  const divs = divisionsOf(view, me);
  const me_ = view.countries[me];
  const assigned = divs.filter((d) => d.front === t);
  const war = atWar(view, me, t);
  const decl = view.declarations.find((d) => (d.from === me && d.to === t) || (d.from === t && d.to === me));
  let border = 0;
  for (const s of Object.values(view.states)) {
    if (!isFriendly(view, me, s.owner)) continue;
    if ((adjacency.get(s.id) ?? []).some((x) => view.states[x.id].owner === t)) border++;
  }
  const on = me_.offensives.includes(t);
  const attackers = on ? offensiveAttackers(view, me, t).length : 0;
  const open = amount && 'target' in amount && amount.target === t ? amount : null;
  const touch = touching.has(t);
  return (
    <div className={`front-row ${war ? 'war' : ''}`}>
      <div className="front-top">
        <Chip view={view} id={t} />
        <PlayerTag countryId={t} humanOnly />
        <span className={`tag ${war ? 'danger' : decl ? 'warn' : ''}`}>{war ? '戦争中' : decl ? `開戦まで${decl.daysLeft}日` : '平時'}</span>
        <span className="muted small">{touch ? `国境${border}州` : '接していない'}</span>
        <span className="front-count">
          {assigned.length}師団
          {on && attackers < assigned.length && <span className="muted small">（攻勢{attackers}）</span>}
        </span>
      </div>
      <div className="front-actions">
        <button
          className={`btn sm ${open?.kind === 'assign' ? 'on' : ''}`}
          disabled={!touch || divs.length === assigned.length}
          title={touch ? '未割り当て・ほかの国境の師団から、数を選んで割り当てる' : '自国か同盟国が接していない国には割り当てられません'}
          onClick={() => toggleAmount({ kind: 'assign', target: t })}
        >
          割り当て…
        </button>
        <button className="btn sm" disabled={assigned.length === 0} onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: assigned.map((d) => d.id), targetCountryId: me })}>
          解除
        </button>
        <button
          className={`btn sm toggle ${on ? 'on' : ''}`}
          disabled={!on && !touch}
          onClick={() => (on ? onCommand({ type: 'setOffensive', countryId: me, targetCountryId: t, on: false }) : toggleAmount({ kind: 'offensive', target: t }))}
          title={on ? '攻勢をやめる' : !touch ? '自国か同盟国が接していない国には攻勢をかけられません' : assigned.length === 0 ? '使う師団を、範囲で選んで割り当てて攻め込ませる' : war ? '使う師団の数を選んで、自動で攻め込ませる' : '使う師団の数を選んでおくと、戦争が始まったときに自動で攻め込む'}
        >
          攻勢 {on ? 'ON' : 'OFF'}
        </button>
        {on && (
          <button className={`btn sm ${open?.kind === 'offensive' ? 'on' : ''}`} onClick={() => toggleAmount({ kind: 'offensive', target: t })}>
            攻勢の数…
          </button>
        )}
      </div>
      {open && <ArmyAmount key={open.kind} view={view} me={me} mode={open} onCommand={onCommand} onClose={() => setAmount(null)} />}
    </div>
  );
}
