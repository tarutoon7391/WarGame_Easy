import { useMemo, useState } from 'react';
import { BALANCE } from '../../../../shared/constants';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { atWar, buildAdjacency, warGroups, declared, divisionsOf, exitDays, factoryTotals, majors, minors, neighborCountries, sameFaction, victoryPoints } from '../../lib/game';
import { PlayerTag } from '../PlayerTag';
import { Icon } from '../Icon';
import { Chip, Section } from '../ui';
import { FactionRow, WarRow } from '../WarList';

type Props = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  selectedState: string | null;
  onCommand: (cmd: Command) => void;
};

export function DiplomacyPanel({ view, staticData, me, selectedState, onCommand }: Props) {
  const [confirmWar, setConfirmWar] = useState<CountryId | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<CountryId | null>(null);
  const [allMinors, setAllMinors] = useState(false);
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const incoming = view.proposals.filter((p) => p.to === me);
  const myCapitulated = view.countries[me].capitulated;
  // 自分の同盟にいる、ほかの国の数
  const wars = useMemo(() => warGroups(view, me), [view, me]);
  const alliesCount = (view.factions.find((f) => f.id === view.countries[me].faction)?.members.length ?? 1) - 1;

  const relation = (c: CountryId): { text: string; cls: string } => {
    const cc = view.countries[c];
    if (cc.capitulated) return { text: '降伏', cls: 'muted' };
    if (atWar(view, me, c)) return { text: '戦争中', cls: 'danger' };
    if (sameFaction(view, me, c)) {
      const mine = exitDays(view, me);
      if (mine !== null) return { text: `同盟（解除まで${mine}日）`, cls: 'warn' };
      const theirs = exitDays(view, c);
      if (theirs !== null) return { text: `離脱を通告された（あと${theirs}日）`, cls: 'warn' };
      return { text: '同盟', cls: 'ok' };
    }
    const out = view.declarations.find((d) => d.from === me && d.to === c);
    if (out) return { text: `宣戦通告済（開戦まで${out.daysLeft}日）`, cls: 'warn' };
    const inn = view.declarations.find((d) => d.from === c && d.to === me);
    if (inn) return { text: `宣戦された（開戦まで${inn.daysLeft}日）`, cls: 'danger' };
    if (view.proposals.some((p) => p.from === me && p.to === c)) return { text: '同盟を提案中', cls: '' };
    return { text: '中立', cls: '' };
  };

  // 小国：ふだんは「接している・戦争中・開戦前・地図で選んだ州の国」だけ出す
  const near = neighborCountries(view, adjacency, me);
  const picked = selectedState ? view.states[selectedState].owner : null;
  const minorIds = minors(view).filter((c) => {
    if (c === me) return false;
    if (allMinors) return true;
    return near.has(c) || atWar(view, me, c) || declared(view, me, c) || c === picked;
  });
  const minorRank = (c: CountryId) => (view.countries[c].capitulated ? 3 : atWar(view, me, c) ? 0 : declared(view, me, c) ? 1 : 2);
  minorIds.sort((a, b) => minorRank(a) - minorRank(b));
  const totalMinors = minors(view).filter((c) => c !== me && !view.countries[c].capitulated).length;

  const warButton = (c: CountryId, disabled: boolean) =>
    confirmWar === c ? (
      <>
        <button
          className="btn sm danger"
          onClick={() => {
            onCommand({ type: 'declareWar', countryId: me, targetCountryId: c });
            setConfirmWar(null);
          }}
        >
          本当に宣戦する
        </button>
        <button className="btn sm" onClick={() => setConfirmWar(null)}>
          やめる
        </button>
      </>
    ) : (
      <button className="btn sm danger-outline" disabled={disabled} onClick={() => setConfirmWar(c)}>
        宣戦布告
      </button>
    );

  return (
    <div className="panel">
      {incoming.length > 0 && (
        <Section title="届いている同盟提案">
          {incoming.map((p) => (
            <div key={p.from} className="proposal-row">
              <Chip view={view} id={p.from} />
              <PlayerTag countryId={p.from} />
              <span className="muted small">{dayToJapanese(p.day)}</span>
              <button className="btn sm primary" onClick={() => onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: p.from, accept: true })}>
                受ける
              </button>
              <button className="btn sm" onClick={() => onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: p.from, accept: false })}>
                断る
              </button>
            </div>
          ))}
        </Section>
      )}

      <Section title="主要国">
        <div className="dip-list">
          {majors(view)
            .filter((c) => c !== me)
            .map((c) => {
            const cc = view.countries[c];
            const rel = relation(c);
            const f = factoryTotals(view, c);
            const canAct = !cc.capitulated && !myCapitulated;
            const war = atWar(view, me, c);
            const ally = sameFaction(view, me, c);
            const isDeclared = view.declarations.some((d) => d.from === me && d.to === c);
            const proposed = view.proposals.some((p) => (p.from === me && p.to === c) || (p.from === c && p.to === me));
            return (
              <div key={c} className="dip-row">
                <div className="dip-top">
                  <span>
                    <Chip view={view} id={c} />
                    <PlayerTag countryId={c} />
                  </span>
                  <span className={`tag ${rel.cls}`}>{rel.text}</span>
                </div>
                <div className="muted small">
                  <Icon name="vp" /> {victoryPoints(view, c)}　<Icon name="division" /> {divisionsOf(view, c).length}　<Icon name="civ" /> {f.civ}　<Icon name="mil" /> {f.mil}
                  {cc.policySource !== 'default' && cc.controller === 'ai' && cc.policy.statement && (
                    <div className="statement">「{cc.policy.statement}」</div>
                  )}
                </div>
                {canAct && ally && (exitDays(view, me) !== null || exitDays(view, c) !== null) && (
                  <div className="row-buttons">
                    {exitDays(view, me) !== null && (
                      <button className="btn sm" onClick={() => onCommand({ type: 'cancelLeaveAlliance', countryId: me })}>
                        解除通告を取り消す
                      </button>
                    )}
                    {warButton(c, isDeclared)}
                  </div>
                )}
                {canAct && ally && exitDays(view, me) === null && exitDays(view, c) === null && (
                  <div className="row-buttons">
                    {confirmLeave === c ? (
                      <>
                        <button
                          className="btn sm danger-outline"
                          onClick={() => {
                            onCommand({ type: 'leaveAlliance', countryId: me });
                            setConfirmLeave(null);
                          }}
                        >
                          解除だけ通告
                        </button>
                        <button
                          className="btn sm danger"
                          onClick={() => {
                            // 解除の通告と宣戦の通告を同じ日に出す（同盟が切れる日に開戦する）
                            onCommand({ type: 'leaveAlliance', countryId: me });
                            onCommand({ type: 'declareWar', countryId: me, targetCountryId: c });
                            setConfirmLeave(null);
                          }}
                        >
                          解除して宣戦布告
                        </button>
                        <button className="btn sm" onClick={() => setConfirmLeave(null)}>
                          やめる
                        </button>
                      </>
                    ) : (
                      <button className="btn sm danger-outline" onClick={() => setConfirmLeave(c)}>
                        同盟を解除
                      </button>
                    )}
                  </div>
                )}
                {canAct && ally && confirmLeave === c && (
                  <div className="hint">
                    通告から{BALANCE.ALLIANCE_EXIT_DAYS}日で同盟が切れます。それまでは互いの領土を通れます。
                    {alliesCount > 1 && 'ほかの同盟国とも同盟でなくなります。'}
                  </div>
                )}
                {canAct && !ally && (
                  <div className="row-buttons">
                    {warButton(c, war || ally || isDeclared)}
                    {view.alliances && (
                      <button
                        className="btn sm"
                        disabled={war || ally || proposed || isDeclared}
                        onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                      >
                        同盟を提案
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="hint">
          {view.alliances
            ? `宣戦布告は準備日数（基本20日・国家方針で短縮）のあとに開戦。同盟国は自動で参戦します。同盟は「同盟を解除」で通告すると、${BALANCE.ALLIANCE_EXIT_DAYS}日後に抜けます（それまでは互いの領土を通れます）。抜けたあとは元の同盟国とも戦えます。`
            : '宣戦布告は準備日数（基本20日・国家方針で短縮）のあとに開戦。このゲームは「同盟なし」なので、どの国も1国だけで戦います。'}
        </div>
      </Section>

      <Section title={`小国 ${allMinors ? `全${minorIds.length}` : `${minorIds.length}／${totalMinors}`}`}>
        <div className="dip-list">
          {minorIds.length === 0 && <div className="muted small">接している小国はありません。</div>}
          {minorIds.map((c) => {
            const cc = view.countries[c];
            const rel = relation(c);
            const f = factoryTotals(view, c);
            const war = atWar(view, me, c);
            const isDeclared = view.declarations.some((d) => d.from === me && d.to === c);
            const ally = sameFaction(view, me, c);
            const proposed = view.proposals.some((p) => (p.from === me && p.to === c) || (p.from === c && p.to === me));
            const meMinor = !view.countries[me].major;
            return (
              <div key={c} className={`dip-row minor ${c === picked ? 'picked' : ''}`}>
                <div className="dip-top">
                  <Chip view={view} id={c} />
                  <PlayerTag countryId={c} humanOnly />
                  <span className="muted small dip-stats">
                    点{victoryPoints(view, c)} 師{divisionsOf(view, c).length} 工{f.civ + f.mil}
                  </span>
                  <span className={`tag ${rel.cls}`}>{rel.text}</span>
                </div>
                {!cc.capitulated && !myCapitulated && !war && !ally && (
                  <div className="row-buttons">
                    {warButton(c, isDeclared)}
                    {meMinor && view.alliances && (
                      <button
                        className="btn sm"
                        disabled={proposed || isDeclared}
                        onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                      >
                        同盟を提案
                      </button>
                    )}
                  </div>
                )}
                {!cc.capitulated && !myCapitulated && ally && (
                  <div className="row-buttons">
                    {exitDays(view, me) !== null ? (
                      <button className="btn sm" onClick={() => onCommand({ type: 'cancelLeaveAlliance', countryId: me })}>
                        解除通告を取り消す
                      </button>
                    ) : (
                      <button className="btn sm danger-outline" onClick={() => onCommand({ type: 'leaveAlliance', countryId: me })}>
                        同盟を解除（{BALANCE.ALLIANCE_EXIT_DAYS}日後）
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button className="btn sm link-btn" onClick={() => setAllMinors(!allMinors)}>
          {allMinors ? '関わりのある小国だけ表示' : 'すべての小国を表示'}
        </button>
        <div className="hint">
          {view.countries[me].major
            ? '主要国から小国へは同盟を申し込めません。'
            : '小国どうし・小国から主要国へ同盟を申し込めます。主要国はふつう断りますが、同じ敵と戦っていれば受けることがあります。'}
          小国への宣戦の準備は{BALANCE.WAR_PREP_DAYS_MINOR}日。首都を取ると降伏し、すべての州・工場があなたのものに（人的資源は半分）。攻めるときは、同盟国は加わりません。
        </div>
      </Section>

      <Section title="戦争中">
        {wars.length === 0 ? (
          <p className="hint">いまはどこも戦争していません。</p>
        ) : (
          <div className="wl-list">
            {wars.map((g) => (
              <WarRow key={g.key} view={view} group={g} me={me} since={dayToJapanese(g.since)} />
            ))}
          </div>
        )}
      </Section>

      {view.factions.length > 0 && (
        <Section title="同盟">
          <div className="wl-list">
            {view.factions.map((f) => (
              <FactionRow key={f.id} view={view} faction={f} me={me} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
