import { useMemo } from 'react';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { atWar, buildAdjacency, divisionsOf, frontTargets, isFriendly, orgRatio, seaAttackPct } from '../../lib/game';
import { Bar, Chip, Section, UnitCount } from '../ui';

type Props = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  onCommand: (cmd: Command) => void;
};

export function MilitaryPanel({ view, staticData, me, onCommand }: Props) {
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const divs = divisionsOf(view, me);
  const inf = divs.filter((d) => d.type === 'infantry').length;
  const tank = divs.length - inf;
  const avgStr = divs.length ? divs.reduce((a, d) => a + d.strength, 0) / divs.length : 0;
  const avgOrg = divs.length ? divs.reduce((a, d) => a + orgRatio(d), 0) / divs.length : 0;
  const unassigned = divs.filter((d) => !d.front);
  const rallying = divs.filter((d) => d.rallyFrom).length;
  const me_ = view.countries[me];

  const targets = frontTargets(view, me);

  const borderCount = (t: CountryId) => {
    let n = 0;
    for (const s of Object.values(view.states)) {
      if (!isFriendly(view, me, s.owner)) continue;
      if ((adjacency.get(s.id) ?? []).some((x) => view.states[x.id].owner === t)) n++;
    }
    return n;
  };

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
          className="btn sm"
          disabled={divs.length === 0}
          title={`自国の師団をすべて首都${view.states[me_.capital]?.name ?? ''}へ向かわせる。国境の割り当ては外れる`}
          onClick={() => onCommand({ type: 'rallyCapital', countryId: me })}
        >
          首都に集結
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

      <Section title="戦線（国境への割り当て）">
        <div className="front-list">
          {targets.map((t) => {
            const assigned = divs.filter((d) => d.front === t);
            const war = atWar(view, me, t);
            const decl = view.declarations.find((d) => (d.from === me && d.to === t) || (d.from === t && d.to === me));
            const border = borderCount(t);
            const on = me_.offensives.includes(t);
            return (
              <div key={t} className={`front-row ${war ? 'war' : ''}`}>
                <div className="front-top">
                  <Chip view={view} id={t} />
                  <span className={`tag ${war ? 'danger' : decl ? 'warn' : ''}`}>
                    {war ? '戦争中' : decl ? `開戦まで${decl.daysLeft}日` : '平時'}
                  </span>
                  <span className="muted small">{border > 0 ? `国境${border}州` : '国境なし'}</span>
                  <span className="front-count">{assigned.length}師団</span>
                </div>
                <div className="front-actions">
                  <button
                    className="btn sm"
                    disabled={unassigned.length === 0}
                    onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: unassigned.map((d) => d.id), targetCountryId: t })}
                  >
                    未割当を割り当て
                  </button>
                  <button
                    className="btn sm"
                    disabled={divs.length === 0}
                    onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: divs.map((d) => d.id), targetCountryId: t })}
                  >
                    全師団
                  </button>
                  <button
                    className="btn sm"
                    disabled={assigned.length === 0}
                    onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: assigned.map((d) => d.id), targetCountryId: me })}
                  >
                    解除
                  </button>
                  <button
                    className={`btn sm toggle ${on ? 'on' : ''}`}
                    onClick={() => onCommand({ type: 'setOffensive', countryId: me, targetCountryId: t, on: !on })}
                    title={war ? '割り当てた師団が自動で攻め込みます' : '戦争が始まると自動で攻め込みます'}
                  >
                    攻勢 {on ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="hint">攻勢ONの国境では、組織力が7割以上の師団が勝てそうな敵州へ自動で攻め込みます。小国はここに出ていなくても、宣戦布告すると現れます。</div>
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
