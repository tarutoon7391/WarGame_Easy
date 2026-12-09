import { useState } from 'react';
import { COUNTRY_IDS } from '../../../../shared/constants';
import { dayToJapanese } from '../../../../shared/dates';
import type { Command, CountryId, GameView } from '../../../../shared/types';
import { atWar, divisionsOf, factoryTotals, sameFaction, victoryPoints } from '../../lib/game';
import { PlayerTag } from '../PlayerTag';
import { Chip, Section } from '../ui';

type Props = {
  view: GameView;
  me: CountryId;
  onCommand: (cmd: Command) => void;
};

export function DiplomacyPanel({ view, me, onCommand }: Props) {
  const [confirmWar, setConfirmWar] = useState<CountryId | null>(null);
  const incoming = view.proposals.filter((p) => p.to === me);
  const myCapitulated = view.countries[me].capitulated;

  const relation = (c: CountryId): { text: string; cls: string } => {
    const cc = view.countries[c];
    if (cc.capitulated) return { text: '降伏', cls: 'muted' };
    if (atWar(view, me, c)) return { text: '戦争中', cls: 'danger' };
    if (sameFaction(view, me, c)) return { text: '同盟', cls: 'ok' };
    const out = view.declarations.find((d) => d.from === me && d.to === c);
    if (out) return { text: `宣戦通告済（開戦まで${out.daysLeft}日）`, cls: 'warn' };
    const inn = view.declarations.find((d) => d.from === c && d.to === me);
    if (inn) return { text: `宣戦された（開戦まで${inn.daysLeft}日）`, cls: 'danger' };
    if (view.proposals.some((p) => p.from === me && p.to === c)) return { text: '同盟を提案中', cls: '' };
    return { text: '中立', cls: '' };
  };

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

      <Section title="各国">
        <div className="dip-list">
          {COUNTRY_IDS.filter((c) => c !== me).map((c) => {
            const cc = view.countries[c];
            const rel = relation(c);
            const f = factoryTotals(view, c);
            const canAct = !cc.capitulated && !myCapitulated;
            const war = atWar(view, me, c);
            const ally = sameFaction(view, me, c);
            const declared = view.declarations.some((d) => d.from === me && d.to === c);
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
                  勝利点{victoryPoints(view, c)}　師団{divisionsOf(view, c).length}　民{f.civ}/軍{f.mil}
                  {cc.policySource !== 'default' && cc.controller === 'ai' && cc.policy.statement && (
                    <div className="statement">「{cc.policy.statement}」</div>
                  )}
                </div>
                {canAct && (
                  <div className="row-buttons">
                    {confirmWar === c ? (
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
                      <button className="btn sm danger-outline" disabled={war || ally || declared} onClick={() => setConfirmWar(c)}>
                        宣戦布告
                      </button>
                    )}
                    <button
                      className="btn sm"
                      disabled={war || ally || proposed || declared}
                      onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                    >
                      同盟を提案
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="hint">宣戦布告は準備日数（基本20日・国家方針で短縮）のあとに開戦。同盟国は自動で参戦します。</div>
      </Section>

      {view.factions.length > 0 && (
        <Section title="同盟">
          {view.factions.map((f) => (
            <div key={f.id} className="faction-row">
              <b>{f.name}</b>
              <span>
                {f.members.map((m) => (
                  <Chip key={m} view={view} id={m} />
                ))}
              </span>
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}
