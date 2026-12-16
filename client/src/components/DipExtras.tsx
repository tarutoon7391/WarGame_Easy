// 外交の追加の操作：参戦の確認・戦争の提案（約束）・同盟国への貸し出し。PC とスマホの両方で使う
import { useState } from 'react';
import { BALANCE } from '../../../shared/constants';
import type { Command, CountryId, GameView, JoinRequest, Loan, PeaceOffer, WarPact } from '../../../shared/types';
import { atWar, lentFactories, majors, ownFactoryTotals, peaceBlock, sameFaction, truceLeft } from '../lib/game';
import { PlayerTag } from './PlayerTag';
import { Chip } from './ui';

type Base = { view: GameView; me: CountryId; onCommand: (cmd: Command) => void; phone?: boolean };

const btn = (phone: boolean | undefined, kind = '') => (phone ? `ph-btn ${kind}` : `btn sm ${kind}`);

/** 自分に届いている参戦の確認・戦争の提案、自分の約束・貸し借り */
export function dipInbox(view: GameView, me: CountryId) {
  const joins = (view.joinRequests ?? []).filter((r) => r.country === me);
  const pactsIn = (view.warPacts ?? []).filter((p) => p.to === me && !p.agreed);
  const pacts = (view.warPacts ?? []).filter((p) => (p.from === me || p.to === me) && (p.agreed || p.from === me));
  const loans = (view.loans ?? []).filter((l) => l.from === me || l.to === me);
  const peaceIn = (view.peaceOffers ?? []).filter((o) => o.to === me);
  const peaceOut = (view.peaceOffers ?? []).filter((o) => o.from === me);
  return { joins, pactsIn, pacts, loans, peaceIn, peaceOut, count: joins.length + pactsIn.length + peaceIn.length };
}

/** 戦争の約束ができるか（サーバーの canPactWar と同じ） */
export function canPactWar(view: GameView, from: CountryId, to: CountryId, target: CountryId): boolean {
  if (from === to || from === target || to === target) return false;
  if ([from, to, target].some((c) => view.countries[c].capitulated)) return false;
  if (atWar(view, from, target) || sameFaction(view, from, target) || sameFaction(view, to, target)) return false;
  if (truceLeft(view, from, target) > 0 || truceLeft(view, to, target) > 0) return false;
  return !atWar(view, to, target) && !atWar(view, from, to);
}

/** 停戦の申し込み：届いたもの（受ける・断る）と、自分が出して答えを待っているもの */
export function PeaceRow({ view, me, onCommand, phone, offer }: Base & { offer: PeaceOffer }) {
  const incoming = offer.to === me;
  return (
    <div className={phone ? 'ph-dip ph-ask' : 'proposal-row ask-row'}>
      <span className="ask-text">
        <Chip view={view} id={incoming ? offer.from : offer.to} />
        <span>
          {incoming ? 'から停戦の申し込み' : 'に停戦を申込中'}
          {!phone && `（あと${offer.daysLeft}日）`}
        </span>
      </span>
      {incoming ? (
        <>
          <button className={btn(phone, 'primary')} onClick={() => onCommand({ type: 'respondPeace', countryId: me, offerId: offer.id, accept: true })}>
            受ける
          </button>
          <button className={btn(phone)} onClick={() => onCommand({ type: 'respondPeace', countryId: me, offerId: offer.id, accept: false })}>
            断る
          </button>
        </>
      ) : (
        <span className="muted small">答え待ち</span>
      )}
    </div>
  );
}

/** 停戦のボタン（押すともう一度確かめる）。戦争中の相手の欄に出す */
export function PeaceButton({ view, me, onCommand, phone, target, asking, setAsking }: Base & {
  target: CountryId;
  asking: boolean;
  setAsking: (on: boolean) => void;
}) {
  const block = peaceBlock(view, me, target);
  const human = view.countries[target].controller === 'human';
  if (asking) {
    return (
      <>
        <button
          className={phone ? 'ph-btn wide primary' : 'btn sm primary'}
          onClick={() => {
            onCommand({ type: 'proposePeace', countryId: me, targetCountryId: target });
            setAsking(false);
          }}
        >
          {phone ? '申し込む' : '停戦を申し込む'}
        </button>
        <button className={phone ? 'ph-btn' : 'btn sm'} onClick={() => setAsking(false)}>
          やめる
        </button>
      </>
    );
  }
  return (
    <button
      className={phone ? 'ph-btn wide peace' : 'btn sm peace'}
      disabled={!!block}
      title={block ?? (human ? '相手が受けると戦争が終わります' : 'AIの国はその場で答えます（負けている・長引いているほど受けやすい）')}
      onClick={() => setAsking(true)}
    >
      {block === '停戦を申込中' ? '申込中' : phone ? '停戦' : '停戦…'}
    </button>
  );
}

/** 停戦の説明（確かめるときに出す） */
export function peaceHint(view: GameView, target: CountryId): string {
  const human = view.countries[target].controller === 'human';
  const land = BALANCE.PEACE_RETURN_OCCUPIED ? '占領地は元の国へ返し' : '今の前線のまま戦いを止め';
  return `${land}${BALANCE.TRUCE_DAYS > 0 ? `、${BALANCE.TRUCE_DAYS}日間は互いに宣戦できません` : 'ます'}。${human ? '相手が受けると成立します。' : 'AIの国はその場で答えます。'}`;
}

/** 「参加しますか？」 */
export function JoinRequestRow({ view, me, onCommand, phone, req }: Base & { req: JoinRequest }) {
  return (
    <div className={phone ? 'ph-dip ph-ask' : 'proposal-row ask-row'}>
      <span className="ask-text">
        <Chip view={view} id={req.ally} />
        <span>が</span>
        <Chip view={view} id={req.enemy} />
        <span>と開戦。参戦しますか？{!phone && `（あと${req.daysLeft}日）`}</span>
      </span>
      <button className={btn(phone, 'danger')} onClick={() => onCommand({ type: 'respondJoinWar', countryId: me, requestId: req.id, join: true })}>
        参加する
      </button>
      <button className={btn(phone)} onClick={() => onCommand({ type: 'respondJoinWar', countryId: me, requestId: req.id, join: false })}>
        参加しない
      </button>
    </div>
  );
}

/** 届いた戦争の提案（賛成・断る）と、自分の約束（取り消す） */
export function PactRow({ view, me, onCommand, phone, pact }: Base & { pact: WarPact }) {
  const incoming = pact.to === me && !pact.agreed;
  const other = pact.from === me ? pact.to : pact.from;
  return (
    <div className={phone ? 'ph-dip ph-ask' : 'proposal-row ask-row'}>
      <span className="ask-text">
        {incoming ? (
          <>
            <Chip view={view} id={pact.from} />
            <span>が</span>
            <Chip view={view} id={pact.target} />
            <span>を一緒に攻めようと提案</span>
          </>
        ) : (
          <>
            <Chip view={view} id={other} />
            <span>と</span>
            <Chip view={view} id={pact.target} />
            <span>{pact.agreed ? (pact.from === me ? 'を攻める約束（宣戦すると一緒に参戦）' : 'を攻める約束（相手の開戦で参戦）') : 'を攻める提案中'}</span>
          </>
        )}
      </span>
      {incoming ? (
        <>
          <button className={btn(phone, 'primary')} onClick={() => onCommand({ type: 'respondWarPact', countryId: me, pactId: pact.id, accept: true })}>
            賛成
          </button>
          <button className={btn(phone)} onClick={() => onCommand({ type: 'respondWarPact', countryId: me, pactId: pact.id, accept: false })}>
            断る
          </button>
        </>
      ) : (
        <button className={btn(phone)} onClick={() => onCommand({ type: 'cancelWarPact', countryId: me, pactId: pact.id })}>
          取り消す
        </button>
      )}
    </div>
  );
}

/** 貸し出し中・借りている */
export function LoanRow({ view, me, onCommand, phone, loan }: Base & { loan: Loan }) {
  const out = loan.from === me;
  const parts = [loan.civ && `民需${loan.civ}`, loan.mil && `軍需${loan.mil}`, loan.manpower && `人的資源${loan.manpower.toLocaleString()}`].filter(Boolean).join('・');
  return (
    <div className={phone ? 'ph-dip ph-ask' : 'proposal-row ask-row'}>
      <span className="ask-text">
        <Chip view={view} id={out ? loan.to : loan.from} />
        <span>
          {out ? 'に貸し出し中' : 'から借りている'}：{parts}
        </span>
      </span>
      <button className={btn(phone)} onClick={() => onCommand({ type: 'recallLoan', countryId: me, loanId: loan.id })}>
        {out ? '返してもらう' : '返す'}
      </button>
    </div>
  );
}

/** 戦争の提案：target を一緒に攻める国を選ぶ。人が動かす国を先に、同盟国を先に */
export function PactPicker({ view, me, onCommand, phone, target, onClose }: Base & { target: CountryId; onClose: () => void }) {
  const sent = new Set((view.warPacts ?? []).filter((p) => p.from === me && p.target === target).map((p) => p.to));
  const ids = Object.values(view.countries)
    .filter((c) => (c.major || c.controller === 'human' || view.playerCountries.includes(c.id)) && canPactWar(view, me, c.id, target))
    .map((c) => c.id);
  const majorSet = new Set(majors(view));
  ids.sort(
    (a, b) =>
      Number(view.countries[b].controller === 'human') - Number(view.countries[a].controller === 'human') ||
      Number(sameFaction(view, me, b)) - Number(sameFaction(view, me, a)) ||
      Number(majorSet.has(b)) - Number(majorSet.has(a)),
  );
  return (
    <div className={phone ? 'pact-picker phone' : 'pact-picker'}>
      <div className="aa-title">
        <Chip view={view} id={target} />
        <span>を一緒に攻めようと誘う</span>
      </div>
      {ids.length === 0 ? (
        <div className="muted small">誘える国がありません。</div>
      ) : (
        <div className="pp-list">
          {ids.map((c) => (
            <button
              key={c}
              className={btn(phone, 'pp-item')}
              disabled={sent.has(c)}
              onClick={() => onCommand({ type: 'proposeWar', countryId: me, targetCountryId: target, toCountryId: c })}
            >
              <Chip view={view} id={c} />
              <PlayerTag countryId={c} humanOnly />
              {sent.has(c) && <span className="muted small">提案済</span>}
            </button>
          ))}
        </div>
      )}
      <div className="muted small aa-hint">賛成した国は、あなたが宣戦して開戦したときに自動で参戦します。AIの国はその場で答えます。</div>
      <div className="aa-actions">
        <button className={phone ? 'ph-btn wide' : 'btn sm'} onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}

const MANPOWER_STEP = 1000;

/** 同盟国への貸し出し：民需工場・軍需工場・人的資源 */
export function LendForm({ view, me, onCommand, phone, ally, onClose }: Base & { ally: CountryId; onClose: () => void }) {
  const own = ownFactoryTotals(view, me);
  const lent = lentFactories(view, me);
  const freeCiv = Math.max(0, own.civ - lent.civ);
  const freeMil = Math.max(0, own.mil - lent.mil);
  const pool = Math.floor(view.countries[me].manpowerPool);
  const [civ, setCiv] = useState(0);
  const [mil, setMil] = useState(0);
  const [mp, setMp] = useState(0);
  const step = (label: string, v: number, set: (n: number) => void, max: number, d: number, fmt = (n: number) => String(n)) => (
    <div className="lend-row">
      <span className="lend-label">{label}</span>
      <button className={btn(phone)} disabled={v <= 0} onClick={() => set(Math.max(0, v - d))}>
        −
      </button>
      <span className="lend-value">{fmt(v)}</span>
      <button className={btn(phone)} disabled={v + d > max} onClick={() => set(Math.min(max, v + d))}>
        ＋
      </button>
      <span className="muted small">／{fmt(max)}</span>
    </div>
  );
  return (
    <div className={phone ? 'lend-form phone' : 'lend-form'}>
      <div className="aa-title">
        <Chip view={view} id={ally} />
        <span>に貸し出す</span>
      </div>
      {step('民需工場', civ, setCiv, freeCiv, 1)}
      {step('軍需工場', mil, setMil, freeMil, 1)}
      {step('人的資源', mp, setMp, Math.floor(pool / MANPOWER_STEP) * MANPOWER_STEP, MANPOWER_STEP, (n) => n.toLocaleString())}
      <div className="muted small aa-hint">貸した工場は相手の生産・建設に使われます。同盟が切れると工場と人的資源（相手に残っている分）が戻ります。いつでも返してもらえます。</div>
      <div className="aa-actions">
        <button
          className={phone ? 'ph-btn wide primary' : 'btn sm primary'}
          disabled={civ + mil + mp === 0}
          onClick={() => {
            onCommand({ type: 'lend', countryId: me, toCountryId: ally, civ, mil, manpower: mp });
            onClose();
          }}
        >
          貸す
        </button>
        <button className={phone ? 'ph-btn wide' : 'btn sm'} onClick={onClose}>
          やめる
        </button>
      </div>
    </div>
  );
}
