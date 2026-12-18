// スマホ横画面用のパネル。PC のパネルと同じ命令（Command）を出すが、スクロールなしで収まる量だけ見せる
import { useMemo, useState } from 'react';
import type { BuildItem, Command, CountryId, GameView, StaticData } from '../../../../shared/types';
import { intelDots } from '../IntelGauge';
import {
  atWar,
  buildAdjacency,
  declared,
  divisionsOf,
  factoryTotals,
  frontTargets,
  ownBorderCountries,
  majors,
  minors,
  neighborCountries,
  sameFaction,
  seaAttackPct,
  exitDays,
  allianceFull,
  truceLeft,
  warGroups,
} from '../../lib/game';
import { BALANCE, DIVISION_STATS, canBuildDivision, divisionKind, specialDivisionOf } from '../../../../shared/constants';
import { type AmountMode, ArmyAmount, offensiveAttackers } from '../ArmyAmount';
import { PlayerTag } from '../PlayerTag';
import { FactionRow, WarRow } from '../WarList';
import { JoinRequestRow, LendForm, LoanRow, PactPicker, PactRow, dipInbox, PeaceButton, PeaceRow } from '../DipExtras';
import { Icon } from '../Icon';
import { Bar, Chip, UnitCount } from '../ui';
import { FitList, Paged } from './Paged';

const FOCUS_DAYS = 35;

type Base = { view: GameView; me: CountryId; onCommand: (cmd: Command) => void };

// ---------- 軍 ----------
export function PhoneMilitary({ view, me, onCommand, staticData }: Base & { staticData: StaticData }) {
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const divs = divisionsOf(view, me);
  const inf = divs.filter((d) => divisionKind(d.type) === 'infantry').length;
  const unassigned = divs.filter((d) => !d.front && !d.garrison);
  const rallying = divs.filter((d) => d.rallyFrom).length;
  const mine = view.countries[me];
  const targets = frontTargets(view, me, adjacency);
  const touching = ownBorderCountries(view, adjacency, me);
  // 数を決めている命令。開いている間は、引き出し全体を数を決める画面にする（詰めすぎないように）
  const [amount, setAmount] = useState<AmountMode | null>(null);
  if (amount) {
    return <ArmyAmount phone view={view} me={me} mode={amount} onCommand={onCommand} onClose={() => setAmount(null)} />;
  }
  return (
    <>
      <div className="ph-summary">
        <UnitCount infantry={inf} tank={divs.length - inf} />
        <span className={unassigned.length ? 'ph-accent' : 'muted'}>未割り当て {unassigned.length}</span>
        <span className="muted">海越しの攻撃 {seaAttackPct(mine.modifiers.seaAttack)}％</span>
      </div>
      <div className="ph-rally">
        <button className="ph-btn wide" disabled={divs.length === 0} onClick={() => setAmount({ kind: 'rally' })}>
          首都に集結…
        </button>
        <button className="ph-btn wide" disabled={rallying === 0} onClick={() => onCommand({ type: 'cancelRally', countryId: me })}>
          集結を解除{rallying > 0 ? `（${rallying}）` : ''}
        </button>
      </div>
      <Paged
        items={targets}
        rowH={52}
        keyOf={(t) => t}
        empty={<div className="ph-empty">割り当てる相手がいません。</div>}
        render={(t) => {
          const assigned = divs.filter((d) => d.front === t);
          const war = atWar(view, me, t);
          const decl = view.declarations.find((d) => (d.from === me && d.to === t) || (d.from === t && d.to === me));
          const on = mine.offensives.includes(t);
          const attackers = on ? offensiveAttackers(view, me, t).length : 0;
          const touch = touching.has(t);
          return (
            <div className={`ph-card ${war ? 'war' : ''}`}>
              <div className="ph-card-main">
                <span>
                  <Chip view={view} id={t} />
                  <PlayerTag countryId={t} humanOnly />
                </span>
                <span className={`ph-sub ${war ? 'danger' : decl ? 'warn' : ''}`}>
                  {war ? '戦争中・' : decl ? `開戦まで${decl.daysLeft}日・` : ''}
                  {touch ? '' : '接していない・'}
                  {assigned.length}師団{on && attackers < assigned.length ? `（攻勢${attackers}）` : ''}
                </span>
              </div>
              <button
                className="ph-btn"
                disabled={!touch || divs.length === assigned.length}
                onClick={() => setAmount({ kind: 'assign', target: t })}
                aria-label={`${view.countries[t].name}国境へ割り当てる師団の数を選ぶ`}
              >
                割当
              </button>
              <button
                className="ph-btn"
                disabled={assigned.length === 0}
                onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: assigned.map((d) => d.id), targetCountryId: me })}
              >
                解除
              </button>
              <button
                className={`ph-btn wide ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={!on && (!touch || assigned.length === 0)}
                onClick={() => (on ? onCommand({ type: 'setOffensive', countryId: me, targetCountryId: t, on: false }) : setAmount({ kind: 'offensive', target: t }))}
                aria-label={on ? '攻勢をやめる' : '攻勢に使う師団の数を選ぶ'}
              >
                攻勢{on ? 'ON' : 'OFF'}
              </button>
            </div>
          );
        }}
      />
    </>
  );
}

// ---------- 生産 ----------
const FACTORY_NAME = { civFactory: '民需', milFactory: '軍需' } as const;
const itemName = (item: BuildItem): string => (item === 'civFactory' || item === 'milFactory' ? FACTORY_NAME[item] : DIVISION_STATS[item].name);

export function PhoneProduction({ view, me, onCommand }: Base) {
  const c = view.countries[me];
  const build = (item: BuildItem) => onCommand({ type: 'build', countryId: me, item });
  // 独自の師団は作れるようになってから出す（詰めすぎないように）
  const sp = specialDivisionOf(me);
  const special = sp && canBuildDivision(c, sp) ? sp : null;
  const auto = c.autoBuild ?? { factories: false, divisions: false };
  const autoBtn = (key: 'factories' | 'divisions', label: string) => (
    <button
      className={`ph-btn ${auto[key] ? 'on' : ''}`}
      aria-pressed={auto[key]}
      aria-label={auto[key] ? `${label}の自動生産をやめる` : `${label}を自動で作る`}
      onClick={() => onCommand({ type: 'setAutoBuild', countryId: me, [key]: !auto[key] })}
    >
      自動
    </button>
  );
  const cancel = (id: string) => onCommand({ type: 'cancelBuild', countryId: me, queueItemId: id });
  const row = (q: { id: string; name: string; progress: number; note: string }, more: number) => (
    <>
      <span className="ph-qname">{q.name}</span>
      <Bar value={q.progress} color="#d9a441" />
      <span className="ph-qnote">
        {q.note}
        {more > 0 && `・他${more}`}
      </span>
      <button className="ph-x" onClick={() => cancel(q.id)} aria-label={`${q.name}を取り消す`}>
        ✕
      </button>
    </>
  );
  return (
    <>
      <div className="ph-head">
        <span className="ph-head-title">師団の生産</span>
        {autoBtn('divisions', '師団')}
        <button className="ph-btn wide" onClick={() => build('infantry')}>
          <Icon name="infantry" decorative /> ＋歩兵
        </button>
        <button className="ph-btn wide" onClick={() => build('tank')}>
          <Icon name="tank" decorative /> ＋戦車
        </button>
        {special && (
          <button className="ph-btn wide" onClick={() => build(special)} aria-label={`${DIVISION_STATS[special].name}を作る：${DIVISION_STATS[special].note}`}>
            <Icon name={divisionKind(special)} decorative /> ＋{DIVISION_STATS[special].short}
          </button>
        )}
      </div>
      <div className="ph-grow3">
        <FitList
          items={c.productionQueue.map((q) => ({
            id: q.id,
            name: itemName(q.item),
            progress: q.progress / q.cost,
            note: q.progress >= q.cost - 1e-6 ? '人員待ち' : `${Math.round((q.progress / q.cost) * 100)}%`,
          }))}
          rowH={30}
          keyOf={(q) => q.id}
          render={row}
          empty="生産していません。軍需工場が空いています。"
        />
      </div>
      <div className="ph-head line">
        <span className="ph-head-title">工場の建設</span>
        {autoBtn('factories', '工場')}
        <button className="ph-btn wide" onClick={() => build('civFactory')}>
          <Icon name="civ" decorative /> ＋民需
        </button>
        <button className="ph-btn wide" onClick={() => build('milFactory')}>
          <Icon name="mil" decorative /> ＋軍需
        </button>
      </div>
      <div className="ph-grow2">
        <FitList
          items={c.constructionQueue.map((q) => ({
            id: q.id,
            name: `${itemName(q.item)}・${view.states[q.stateId]?.name ?? '?'}`,
            progress: q.progress / q.cost,
            note: `${Math.round((q.progress / q.cost) * 100)}%`,
          }))}
          rowH={30}
          keyOf={(q) => q.id}
          render={row}
          empty="建設していません。"
        />
      </div>
    </>
  );
}

// ---------- 方針 ----------
export function PhoneFocus({ view, me, onCommand, staticData }: Base & { staticData: StaticData }) {
  const c = view.countries[me];
  const [picked, setPicked] = useState<string | null>(null);
  const focuses = staticData.focuses.filter((f) => f.country === me);
  const current = c.currentFocus ? focuses.find((f) => f.id === c.currentFocus!.id) : null;
  const available = focuses.filter((f) => {
    if (c.focusDone.includes(f.id) || c.currentFocus?.id === f.id) return false;
    if (f.exclusive?.some((x) => c.focusDone.includes(x) || c.currentFocus?.id === x)) return false;
    const reqOk = f.requires.every((r) => c.focusDone.includes(r));
    const anyOk = !f.requiresAny?.length || f.requiresAny.some((r) => c.focusDone.includes(r));
    return reqOk && anyOk;
  });
  const busy = !!c.currentFocus;
  return (
    <>
      <div className="ph-focus-now">
        {current && c.currentFocus ? (
          <>
            <div className="ph-focus-top">
              <b>{current.name}</b>
              <span className="muted">あと{c.currentFocus.daysLeft}日</span>
            </div>
            <Bar value={1 - c.currentFocus.daysLeft / FOCUS_DAYS} color="#d9a441" />
          </>
        ) : (
          <span className="ph-accent">方針を選んでください（1つ{FOCUS_DAYS}日）</span>
        )}
      </div>
      <div className="ph-label">
        {busy ? '次に選べる方針' : '選べる方針'}（{c.focusDone.length}／{focuses.length} 完了）
      </div>
      <Paged
        items={available}
        rowH={48}
        keyOf={(f) => f.id}
        empty={<div className="ph-empty">選べる方針はありません。</div>}
        render={(f) => (
          <button
            className={`ph-focus ${picked === f.id && !busy ? 'sel' : ''}`}
            disabled={busy}
            onClick={() => {
              if (picked === f.id) {
                onCommand({ type: 'startFocus', countryId: me, focusId: f.id });
                setPicked(null);
              } else setPicked(f.id);
            }}
          >
            <span className="ph-focus-text">
              <b>{f.name}</b>
              <span className="ph-focus-desc">{f.description}</span>
            </span>
            {picked === f.id && !busy && <span className="ph-start">開始</span>}
          </button>
        )}
      />
    </>
  );
}

// ---------- 外交 ----------
export function PhoneDiplomacy({
  view,
  me,
  onCommand,
  staticData,
  selectedState,
}: Base & { staticData: StaticData; selectedState: string | null }) {
  const [confirmWar, setConfirmWar] = useState<CountryId | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<CountryId | null>(null);
  const [askPeace, setAskPeace] = useState<CountryId | null>(null);
  // 国の一覧（宣戦・同盟の操作）・同盟一覧・戦争中一覧を切り替える
  const [mode, setMode] = useState<'countries' | 'factions' | 'wars' | 'pacts'>('countries');
  // 戦争の提案・貸し出しを開いている間は、引き出し全体をその画面にする
  const [sub, setSub] = useState<{ kind: 'pact' | 'lend'; c: CountryId } | null>(null);
  const inbox = dipInbox(view, me);
  const wars = useMemo(() => warGroups(view, me), [view, me]);
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  const myCapitulated = view.countries[me].capitulated;
  const incoming = new Set(view.proposals.filter((p) => p.to === me).map((p) => p.from));
  // 届いている停戦の申し込み（相手 → 申し込み）
  const peaceIn = new Map((view.peaceOffers ?? []).filter((o) => o.to === me).map((o) => [o.from, o]));

  // 主要国はいつも出す。小国は接している・戦争中・開戦前・地図で選んだ州の国だけ
  const near = neighborCountries(view, adjacency, me);
  const pickedOwner = selectedState ? view.states[selectedState].owner : null;
  const minorIds = minors(view).filter(
    (c) => c !== me && !view.countries[c].capitulated && (near.has(c) || atWar(view, me, c) || declared(view, me, c) || c === pickedOwner),
  );
  const rank = (c: CountryId) => (incoming.has(c) || peaceIn.has(c) ? 0 : atWar(view, me, c) ? 1 : declared(view, me, c) ? 2 : 3);
  const list = [...majors(view).filter((c) => c !== me), ...minorIds];
  list.sort((a, b) => rank(a) - rank(b) || Number(view.countries[b].major) - Number(view.countries[a].major));

  const relation = (c: CountryId): { text: string; cls: string } => {
    if (view.countries[c].capitulated) return { text: '降伏', cls: '' };
    if (peaceIn.has(c)) return { text: '停戦の申し込み', cls: 'accent' };
    if (askPeace === c && atWar(view, me, c)) return { text: `${BALANCE.PEACE_RETURN_OCCUPIED ? '占領地を返し' : '今の前線で'}停戦${BALANCE.TRUCE_DAYS > 0 ? `・${BALANCE.TRUCE_DAYS}日` : ''}`, cls: 'ok' };
    if (atWar(view, me, c)) return { text: '戦争中', cls: 'danger' };
    if (sameFaction(view, me, c)) {
      const mine = exitDays(view, me);
      if (mine !== null) return { text: `解除まで${mine}日`, cls: 'warn' };
      const theirs = exitDays(view, c);
      if (theirs !== null) return { text: `離脱通告・${theirs}日`, cls: 'warn' };
      return { text: '同盟', cls: 'ok' };
    }
    if (incoming.has(c)) return { text: '同盟の提案あり', cls: 'accent' };
    const out = view.declarations.find((d) => d.from === me && d.to === c);
    if (out) return { text: `開戦まで${out.daysLeft}日`, cls: 'warn' };
    const inn = view.declarations.find((d) => d.from === c && d.to === me);
    if (inn) return { text: `宣戦された・${inn.daysLeft}日`, cls: 'danger' };
    if (view.proposals.some((p) => p.from === me && p.to === c)) return { text: '同盟を提案中', cls: '' };
    const truce = truceLeft(view, me, c);
    if (truce > 0) return { text: `停戦中・${truce}日`, cls: 'ok' };
    const intel = view.intel?.[c];
    // 同盟国以外の国は、くわしい数の代わりに5段階の目安（●●●○○）
    if (intel) return { text: `師団${intelDots(intel.divisions)}・工場${intelDots(intel.factories)}`, cls: '' };
    const f = factoryTotals(view, c);
    return { text: `師団${divisionsOf(view, c).length}・工場${f.civ + f.mil}`, cls: '' };
  };

  const modeBtn = (m: typeof mode, label: string) => (
    <button className={`ph-btn wide seg ${mode === m ? 'sel' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
      {label}
    </button>
  );
  const pactItems = [
    ...inbox.joins.map((r) => ({ key: r.id, el: <JoinRequestRow phone view={view} me={me} onCommand={onCommand} req={r} /> })),
    ...inbox.pactsIn.map((p) => ({ key: p.id, el: <PactRow phone view={view} me={me} onCommand={onCommand} pact={p} /> })),
    ...inbox.peaceIn.map((o) => ({ key: o.id, el: <PeaceRow phone view={view} me={me} onCommand={onCommand} offer={o} /> })),
    ...inbox.peaceOut.map((o) => ({ key: o.id, el: <PeaceRow phone view={view} me={me} onCommand={onCommand} offer={o} /> })),
    ...inbox.pacts.map((p) => ({ key: p.id, el: <PactRow phone view={view} me={me} onCommand={onCommand} pact={p} /> })),
    ...inbox.loans.map((l) => ({ key: l.id, el: <LoanRow phone view={view} me={me} onCommand={onCommand} loan={l} /> })),
  ];
  const head = (
    <div className="ph-head ph-seg">
      {modeBtn('countries', '国')}
      {view.alliances && modeBtn('factions', `同盟${view.factions.length ? view.factions.length : ''}`)}
      {modeBtn('wars', `戦争${wars.length ? wars.length : ''}`)}
      {(pactItems.length > 0 || mode === 'pacts') && (
        <button className={`ph-btn wide seg ${mode === 'pacts' ? 'sel' : ''} ${inbox.count ? 'attn' : ''}`} aria-pressed={mode === 'pacts'} onClick={() => setMode('pacts')}>
          {inbox.count ? `答え${inbox.count}` : `約束${pactItems.length}`}
        </button>
      )}
    </div>
  );
  if (sub?.kind === 'pact') return <PactPicker phone view={view} me={me} onCommand={onCommand} target={sub.c} onClose={() => setSub(null)} />;
  if (sub?.kind === 'lend') return <LendForm phone view={view} me={me} onCommand={onCommand} ally={sub.c} onClose={() => setSub(null)} />;
  if (mode === 'pacts') {
    return (
      <>
        {head}
        <Paged
          items={pactItems}
          rowH={92}
          gap={4}
          keyOf={(x) => x.key}
          render={(x) => x.el}
          empty={<p className="ph-empty">約束も貸し借りもありません。</p>}
        />
      </>
    );
  }
  if (mode === 'wars') {
    return (
      <>
        {head}
        <Paged
          items={wars}
          rowH={56}
          gap={4}
          keyOf={(g) => g.key}
          render={(g) => <WarRow view={view} group={g} me={me} />}
          empty={<p className="ph-empty">いまはどこも戦争していません。</p>}
        />
      </>
    );
  }
  if (mode === 'factions') {
    return (
      <>
        {head}
        <Paged
          items={view.factions}
          rowH={56}
          gap={4}
          keyOf={(f) => f.id}
          render={(f) => <FactionRow view={view} faction={f} me={me} />}
          empty={<p className="ph-empty">同盟はまだありません。</p>}
        />
      </>
    );
  }
  return (
    <>
      {head}
      <Paged
        items={list}
        rowH={48}
        gap={4}
        keyOf={(c) => c}
        render={(c) => {
          const cc = view.countries[c];
          const rel = relation(c);
          const war = atWar(view, me, c);
          const ally = sameFaction(view, me, c);
          const leaving = ally && (exitDays(view, me) !== null || exitDays(view, c) !== null);
          const isDeclared = view.declarations.some((d) => d.from === me && d.to === c);
          const proposed = view.proposals.some((p) => (p.from === me && p.to === c) || (p.from === c && p.to === me));
          const canAct = !cc.capitulated && !myCapitulated;
          return (
            <div className="ph-dip">
              <div className="ph-card-main">
                <span>
                  <Chip view={view} id={c} />
                  <PlayerTag countryId={c} humanOnly={!cc.major} />
                </span>
                <span className={`ph-sub ${rel.cls}`}>{rel.text}</span>
              </div>
              {canAct && peaceIn.has(c) && (
                <>
                  <button className="ph-btn wide primary" onClick={() => onCommand({ type: 'respondPeace', countryId: me, offerId: peaceIn.get(c)!.id, accept: true })}>
                    受ける
                  </button>
                  <button className="ph-btn wide" onClick={() => onCommand({ type: 'respondPeace', countryId: me, offerId: peaceIn.get(c)!.id, accept: false })}>
                    断る
                  </button>
                </>
              )}
              {canAct && war && !peaceIn.has(c) && (
                <PeaceButton phone view={view} me={me} onCommand={onCommand} target={c} asking={askPeace === c} setAsking={(on) => setAskPeace(on ? c : null)} />
              )}
              {canAct && !ally && incoming.has(c) && (
                <>
                  <button className="ph-btn wide primary" disabled={!!allianceFull(view, c, me)} title={allianceFull(view, c, me) ?? undefined} onClick={() => onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: c, accept: true })}>
                    受ける
                  </button>
                  <button className="ph-btn wide" onClick={() => onCommand({ type: 'respondAlliance', countryId: me, fromCountryId: c, accept: false })}>
                    断る
                  </button>
                </>
              )}
              {canAct && !ally && !incoming.has(c) && confirmWar === c && (
                <>
                  <button
                    className="ph-btn wide danger"
                    onClick={() => {
                      onCommand({ type: 'declareWar', countryId: me, targetCountryId: c });
                      setConfirmWar(null);
                    }}
                  >
                    宣戦する
                  </button>
                  <button className="ph-btn wide" onClick={() => setConfirmWar(null)}>
                    やめる
                  </button>
                </>
              )}
              {canAct && ally && leaving && (
                <>
                  {exitDays(view, me) !== null && (
                    <button className="ph-btn wide" onClick={() => onCommand({ type: 'cancelLeaveAlliance', countryId: me })}>
                      通告取消
                    </button>
                  )}
                  {!isDeclared && (
                    <button
                      className="ph-btn wide danger"
                      onClick={() => onCommand({ type: 'declareWar', countryId: me, targetCountryId: c })}
                    >
                      宣戦する
                    </button>
                  )}
                </>
              )}
              {canAct && ally && !leaving && confirmLeave === c && (
                <>
                  <button
                    className="ph-btn wide danger-outline"
                    onClick={() => {
                      onCommand({ type: 'leaveAlliance', countryId: me });
                      setConfirmLeave(null);
                    }}
                  >
                    解除通告
                  </button>
                  <button
                    className="ph-btn wide danger"
                    onClick={() => {
                      // 解除と宣戦を同じ日に通告する（同盟が切れる日に開戦する）
                      onCommand({ type: 'leaveAlliance', countryId: me });
                      onCommand({ type: 'declareWar', countryId: me, targetCountryId: c });
                      setConfirmLeave(null);
                    }}
                  >
                    解除＋宣戦
                  </button>
                  <button className="ph-btn" onClick={() => setConfirmLeave(null)}>
                    やめる
                  </button>
                </>
              )}
              {canAct && ally && !leaving && confirmLeave !== c && (
                <>
                  <button className="ph-btn wide danger-outline" onClick={() => setConfirmLeave(c)}>
                    同盟解除
                  </button>
                  <button className="ph-btn" onClick={() => setSub({ kind: 'lend', c })}>
                    貸出
                  </button>
                </>
              )}
              {canAct && !ally && !war && !incoming.has(c) && confirmWar !== c && (
                <>
                  {view.alliances && (
                    <button
                      className="ph-btn wide"
                      disabled={war || ally || proposed || isDeclared || !!allianceFull(view, me, c)}
                      title={allianceFull(view, me, c) ?? undefined}
                      onClick={() => onCommand({ type: 'proposeAlliance', countryId: me, targetCountryId: c })}
                    >
                      同盟
                    </button>
                  )}
                  <button className="ph-btn wide danger-outline" disabled={war || ally || isDeclared || truceLeft(view, me, c) > 0} onClick={() => setConfirmWar(c)}>
                    宣戦
                  </button>
                  {!war && (
                    <button className="ph-btn" onClick={() => setSub({ kind: 'pact', c })}>
                      誘う
                    </button>
                  )}
                </>
              )}
            </div>
          );
        }}
      />
    </>
  );
}
