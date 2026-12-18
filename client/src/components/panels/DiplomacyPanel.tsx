import { useMemo, useState } from 'react';
import { BALANCE } from '../../../../shared/constants';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { IntelPips } from '../IntelGauge';
import { allianceFull, atWar, isHidden, buildAdjacency, warGroups, declared, divisionsOf, exitDays, factoryTotals, majors, minors, neighborCountries, sameFaction, truceLeft, victoryPoints } from '../../lib/game';
import { PlayerTag } from '../PlayerTag';
import { Icon } from '../Icon';
import { Chip, Section } from '../ui';
import { FactionRow, WarRow } from '../WarList';
import { JoinRequestRow, LendForm, LoanRow, PactPicker, PactRow, PeaceButton, PeaceRow, dipInbox, peaceHint } from '../DipExtras';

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
  // 開いている「戦争を提案」（相手国）と「貸し出し」（同盟国）
  const [pactFor, setPactFor] = useState<CountryId | null>(null);
  const [lendTo, setLendTo] = useState<CountryId | null>(null);
  // 「停戦を申し込む」をもう一度確かめている相手
  const [askPeace, setAskPeace] = useState<CountryId | null>(null);
  const inbox = dipInbox(view, me);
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
    const truce = truceLeft(view, me, c);
    if (truce > 0) return { text: `停戦中（あと${truce}日）`, cls: 'ok' };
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
      <button
        className="btn sm danger-outline"
        disabled={disabled || truceLeft(view, me, c) > 0}
        title={truceLeft(view, me, c) > 0 ? `停戦中です（あと${truceLeft(view, me, c)}日は宣戦できません）` : undefined}
        onClick={() => setConfirmWar(c)}
      >
        宣戦布告
      </button>
    );

  // 戦争の提案・貸し出しのボタンと、開いたときの欄
  const extraButtons = (c: CountryId, ally: boolean, war: boolean) => (
    <>
      {!ally && !war && (
        <button className="btn sm" onClick={() => setPactFor(pactFor === c ? null : c)}>
          戦争を提案…
        </button>
      )}
      {ally && (
        <button className="btn sm" onClick={() => setLendTo(lendTo === c ? null : c)}>
          貸し出し…
        </button>
      )}
    </>
  );
  // 戦争中の相手：停戦の申し込み
  const peaceButtons = (c: CountryId) => (
    <PeaceButton view={view} me={me} onCommand={onCommand} target={c} asking={askPeace === c} setAsking={(on) => setAskPeace(on ? c : null)} />
  );
  const extraPanels = (c: CountryId) => (
    <>
      {askPeace === c && atWar(view, me, c) && <div className="hint">{peaceHint(view, c)}</div>}
      {pactFor === c && <PactPicker view={view} me={me} onCommand={onCommand} target={c} onClose={() => setPactFor(null)} />}
      {lendTo === c && <LendForm key={c} view={view} me={me} onCommand={onCommand} ally={c} onClose={() => setLendTo(null)} />}
    </>
  );

  return (
    <div className="panel">
      {inbox.count > 0 && !myCapitulated && (
        <Section title="あなたの答えを待っています">
          {inbox.joins.map((r) => (
            <JoinRequestRow key={r.id} view={view} me={me} onCommand={onCommand} req={r} />
          ))}
          {inbox.pactsIn.map((p) => (
            <PactRow key={p.id} view={view} me={me} onCommand={onCommand} pact={p} />
          ))}
          {inbox.peaceIn.map((o) => (
            <PeaceRow key={o.id} view={view} me={me} onCommand={onCommand} offer={o} />
          ))}
        </Section>
      )}
      {incoming.length > 0 && (
        <Section title="届いている同盟提案">
          {incoming.map((p) => (
            <div key={p.from} className="proposal-row">
              <Chip view={view} id={p.from} />
              <PlayerTag countryId={p.from} />
              <span className="muted small">{dayToJapanese(p.day)}</span>
              <button className="btn sm primary" disabled={!!allianceFull(view, p.from, me)} title={allianceFull(view, p.from, me) ?? undefined} onClick={() => onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: p.from, accept: true })}>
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
                  {isHidden(view, c) ? (
                    <>
                      <Icon name="vp" /> {victoryPoints(view, c)}　<Icon name="division" /> <IntelPips view={view} c={c} kind="divisions" />　<Icon name="civ" />{' '}
                      <IntelPips view={view} c={c} kind="civ" />　<Icon name="mil" /> <IntelPips view={view} c={c} kind="mil" />
                    </>
                  ) : (
                    <>
                      <Icon name="vp" /> {victoryPoints(view, c)}　<Icon name="division" /> {divisionsOf(view, c).length}　<Icon name="civ" /> {f.civ}　<Icon name="mil" /> {f.mil}
                    </>
                  )}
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
                      <>
                        <button className="btn sm danger-outline" onClick={() => setConfirmLeave(c)}>
                          同盟を解除
                        </button>
                        {extraButtons(c, true, war)}
                      </>
                    )}
                  </div>
                )}
                {canAct && ally && confirmLeave === c && (
                  <div className="hint">
                    通告から{BALANCE.ALLIANCE_EXIT_DAYS}日で同盟が切れます。それまでは互いの領土を通れます。
                    {alliesCount > 1 && 'ほかの同盟国とも同盟でなくなります。'}
                  </div>
                )}
                {canAct && !ally && war && <div className="row-buttons">{peaceButtons(c)}</div>}
                {canAct && !ally && !war && (
                  <div className="row-buttons">
                    {warButton(c, war || ally || isDeclared)}
                    {view.alliances && (
                      <button
                        className="btn sm"
                        disabled={war || ally || proposed || isDeclared || !!allianceFull(view, me, c)}
                        title={allianceFull(view, me, c) ?? undefined}
                        onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                      >
                        同盟を提案
                      </button>
                    )}
                    {extraButtons(c, false, war)}
                  </div>
                )}
                {canAct && extraPanels(c)}
              </div>
            );
          })}
        </div>
        <div className="hint">
          {view.alliances
            ? `宣戦布告は準備日数（基本20日・国家方針で短縮）のあとに開戦。AIの同盟国は自動で参戦し、人が動かす同盟国には「参戦しますか？」と届きます。「戦争を提案」で賛成した国は、あなたの開戦と同時に参戦します。戦争中の相手には「停戦」を申し込めます（${BALANCE.PEACE_RETURN_OCCUPIED ? '占領地は返し' : '今の前線のまま止まり'}${BALANCE.TRUCE_DAYS > 0 ? `、${BALANCE.TRUCE_DAYS}日間は互いに宣戦できません` : 'ます'}）。同盟は自国を含めて${BALANCE.ALLIANCE_MAX_MEMBERS}か国までです。同盟は「同盟を解除」で通告すると、${BALANCE.ALLIANCE_EXIT_DAYS}日後に抜けます（それまでは互いの領土を通れます）。抜けたあとは元の同盟国とも戦えます。`
            : `宣戦布告は準備日数（基本20日・国家方針で短縮）のあとに開戦。このゲームは「同盟なし」なので、どの国も1国だけで戦います。戦争中の相手には「停戦」を申し込めます（${BALANCE.PEACE_RETURN_OCCUPIED ? '占領地は返し' : '今の前線のまま止まり'}${BALANCE.TRUCE_DAYS > 0 ? `、${BALANCE.TRUCE_DAYS}日間は互いに宣戦できません` : 'ます'}）。`}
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
            return (
              <div key={c} className={`dip-row minor ${c === picked ? 'picked' : ''}`}>
                <div className="dip-top">
                  <Chip view={view} id={c} />
                  <PlayerTag countryId={c} humanOnly />
                  <span className="muted small dip-stats">
                    {isHidden(view, c) ? (
                      <>
                        点{victoryPoints(view, c)} 師<IntelPips view={view} c={c} kind="divisions" /> 工<IntelPips view={view} c={c} kind="factories" />
                      </>
                    ) : (
                      <>
                        点{victoryPoints(view, c)} 師{divisionsOf(view, c).length} 工{f.civ + f.mil}
                      </>
                    )}
                  </span>
                  <span className={`tag ${rel.cls}`}>{rel.text}</span>
                </div>
                {!cc.capitulated && !myCapitulated && war && <div className="row-buttons">{peaceButtons(c)}</div>}
                {!cc.capitulated && !myCapitulated && !war && !ally && (
                  <div className="row-buttons">
                    {warButton(c, isDeclared)}
                    {view.alliances && (
                      <button
                        className="btn sm"
                        disabled={proposed || isDeclared || !!allianceFull(view, me, c)}
                        title={allianceFull(view, me, c) ?? undefined}
                        onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                      >
                        同盟を提案
                      </button>
                    )}
                    {extraButtons(c, false, war)}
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
                    {extraButtons(c, true, war)}
                  </div>
                )}
                {!cc.capitulated && !myCapitulated && extraPanels(c)}
              </div>
            );
          })}
        </div>
        <button className="btn sm link-btn" onClick={() => setAllMinors(!allMinors)}>
          {allMinors ? '関わりのある小国だけ表示' : 'すべての小国を表示'}
        </button>
        <div className="hint">
          {view.countries[me].major
            ? '小国にも同盟を申し込めます。AIの小国は、平和なら受けやすく、攻められているときは守ってもらおうと受けます（あなただけが戦争中なら断ります）。'
            : '小国どうし・小国から主要国へ同盟を申し込めます。主要国はふつう断りますが、同じ敵と戦っていれば受けることがあります。'}
          小国への宣戦の準備は{BALANCE.WAR_PREP_DAYS_MINOR}日。首都を取ると降伏し、すべての州・工場があなたのものに（人的資源は半分）。攻めるときは、同盟国は加わりません。
        </div>
      </Section>

      {(inbox.pacts.length > 0 || inbox.loans.length > 0) && (
        <Section title="約束と貸し借り">
          {inbox.pacts.map((p) => (
            <PactRow key={p.id} view={view} me={me} onCommand={onCommand} pact={p} />
          ))}
          {inbox.loans.map((l) => (
            <LoanRow key={l.id} view={view} me={me} onCommand={onCommand} loan={l} />
          ))}
        </Section>
      )}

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
