import { useMemo, useState } from 'react';
import { DIVISION_STATS, DIVISION_TYPES, TERRAIN_NAME, divisionKind } from '../../../../shared/constants';
import type { Command, CountryId, Division, GameView, StaticData } from '../../../../shared/types';
import { buildAdjacency, divisionsIn, divisionStatus, frontTargets, offshoreDivisions, orgRatio, ownBorderCountries, stateFactoryText, stateSeen } from '../../lib/game';
import { DivCount } from '../DivCount';
import { PlayerTag } from '../PlayerTag';
import { Icon } from '../Icon';
import { Bar, Chip, Section, UnitCount } from '../ui';

type Props = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  selectedState: string | null;
  selectedDivs: string[];
  setSelectedDivs: (ids: string[]) => void;
  /** 沖にいる師団を選んでいるとき、その相手の州 */
  offshore?: string | null;
  onCommand: (cmd: Command) => void;
  onFarMove?: () => void;
};

export function StatePanel({ view, staticData, me, selectedState, selectedDivs, setSelectedDivs, offshore, onCommand, onFarMove }: Props) {
  const [frontTarget, setFrontTarget] = useState<CountryId | ''>('');
  const adjacency = useMemo(() => buildAdjacency(staticData.edges), [staticData.edges]);
  if (!selectedState) {
    return (
      <div className="empty-hint">
        <p>地図の州をクリックすると、ここに情報が出ます。</p>
        <p>自国の師団がいる州を選んでから隣の州をクリックすると、移動・攻撃します。選んだ州から行き先まで引っぱっても命令できます（遠くの州でもよい）。</p>
        <p>国境への割り当てと攻勢は「軍」タブから。</p>
      </div>
    );
  }
  const s = view.states[selectedState];
  const divs = divisionsIn(view, s.id);
  // 沖の師団を選んでいるときは、その師団だけを並べる
  const mine = (offshore ? offshoreDivisions(view, me, s.id, offshore) : divs.filter((d) => d.owner === me)).sort((a, b) => (a.type === b.type ? (a.id < b.id ? -1 : 1) : DIVISION_TYPES.indexOf(b.type) - DIVISION_TYPES.indexOf(a.type)));
  const byOwner = new Map<CountryId, Division[]>();
  for (const d of divs) {
    if (d.owner === me) continue;
    if (!byOwner.has(d.owner)) byOwner.set(d.owner, []);
    byOwner.get(d.owner)!.push(d);
  }
  const others = [...byOwner].map(([c, ds]) => ({ c, ds }));
  const free = s.factorySlots - s.civFactories - s.milFactories - view.countries[me].constructionQueue.filter((q) => q.stateId === s.id).length;
  const battle = view.battles.find((b) => b.stateId === s.id);
  // 割り当てられる国：自国が接している国（戦争前でも、小国でも）と、同盟国に接している敵
  const touching = ownBorderCountries(view, adjacency, me);
  const frontOptions = frontTargets(view, me, adjacency).filter((c) => touching.has(c));
  const selectedSet = new Set(selectedDivs);

  const toggle = (id: string) => {
    setSelectedDivs(selectedSet.has(id) ? selectedDivs.filter((x) => x !== id) : [...selectedDivs, id]);
  };

  return (
    <div className="panel">
      <div className="state-head">
        <div className="state-name">
          {s.isCapital && <span className="capital-star">★</span>}
          {s.name}
        </div>
        <span>
          <Chip view={view} id={s.owner} />
          <PlayerTag countryId={s.owner} humanOnly />
        </span>
      </div>
      {s.owner !== s.core && (
        <div className="muted small">
          元は<Chip view={view} id={s.core} />の州（{view.countries[s.core].capitulated ? '併合地・人的資源は半分' : '占領地・人的資源は3割'}）
        </div>
      )}
      <div className="kv-grid">
        <span>地形</span>
        <b>{TERRAIN_NAME[s.terrain]}</b>
        <span>勝利点</span>
        <b>{s.victoryPoints}</b>
        <span>工場</span>
        <b>
          {stateFactoryText(view, s.id, '・')}（枠{s.factorySlots}）
        </b>
        <span>人的資源</span>
        <b>+{s.manpower}/日</b>
      </div>
      {s.owner === me && (
        <div className="row-buttons">
          <button className="btn" disabled={free <= 0} onClick={() => onCommand({ type: 'build', countryId: me, item: 'civFactory', stateId: s.id })}>
            <Icon name="civ" decorative /> ＋民需工場
          </button>
          <button className="btn" disabled={free <= 0} onClick={() => onCommand({ type: 'build', countryId: me, item: 'milFactory', stateId: s.id })}>
            <Icon name="mil" decorative /> ＋軍需工場
          </button>
          <span className="muted small">空き枠 {Math.max(0, free)}</span>
        </div>
      )}

      {battle && (
        <Section title="戦闘中">
          <div className="battle-box">
            <div>
              攻撃 {battle.attackers.map((c) => view.countries[c].name).join('・')} {battle.hidden ? '？' : battle.attackerDivisions}師団
              <Bar value={battle.attackerOrg} color="#d0473a" title="攻撃側の組織力" />
            </div>
            <div>
              防御 {battle.defenders.map((c) => view.countries[c].name).join('・')} {battle.hidden ? '？' : battle.defenderDivisions}師団
              <Bar value={battle.defenderOrg} color="#4c8fd6" title="防御側の組織力" />
            </div>
          </div>
        </Section>
      )}

      <Section
        title={offshore ? `沖の師団 ${mine.length}（${view.states[offshore]?.name ?? ''}の沖）` : `自国の師団 ${mine.length}`}
        right={
          mine.length > 0 && (
            <span className="head-actions">
              <button className="link" onClick={() => setSelectedDivs(mine.map((d) => d.id))}>
                全選択
              </button>
              <button className="link" onClick={() => setSelectedDivs([])}>
                解除
              </button>
            </span>
          )
        }
      >
        {mine.length === 0 ? (
          <div className="muted small">この州に自国の師団はいません。</div>
        ) : (
          <>
            <DivCount mine={mine} selected={selectedDivs} onChange={setSelectedDivs} />
            {!offshore && onFarMove && (
              <div className="row-buttons far-move-row">
                <button className="btn sm" disabled={selectedDivs.length === 0} onClick={onFarMove}>
                  遠くへ移動…
                </button>
                <span className="muted small">押したあと行き先の州を押す（右クリックでもすぐ送れます）</span>
              </div>
            )}
            <div className="div-list">
              {mine.map((d) => (
                <label key={d.id} className={`div-row ${selectedSet.has(d.id) ? 'on' : ''}`}>
                  <input type="checkbox" checked={selectedSet.has(d.id)} onChange={() => toggle(d.id)} />
                  <span className={`div-type ${divisionKind(d.type)}${divisionKind(d.type) !== d.type ? ' special' : ''}`} title={DIVISION_STATS[d.type].note ? `${DIVISION_STATS[d.type].name}：${DIVISION_STATS[d.type].note}` : undefined}>{DIVISION_STATS[d.type].short ?? DIVISION_STATS[d.type].name}</span>
                  <span className="div-bars">
                    <Bar value={d.strength / 100} color="#4caf7a" title={`戦力 ${Math.round(d.strength)}`} />
                    <Bar value={orgRatio(d)} color="#d9a441" title={`組織力 ${d.org.toFixed(1)}`} />
                  </span>
                  <span className="div-status">{divisionStatus(view, d)}</span>
                </label>
              ))}
            </div>
            {offshore && (
              <>
                <div className="hint">海からの上陸に失敗して、沖で待機しています。少しずつ消耗するので、もう一度上陸するか帰還させてください。</div>
                <div className="row-buttons">
                  <button
                    className="btn"
                    disabled={selectedDivs.length === 0}
                    onClick={() => onCommand({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: offshore })}
                  >
                    もう一度上陸
                  </button>
                  <button
                    className="btn"
                    disabled={selectedDivs.length === 0}
                    onClick={() => onCommand({ type: 'move', countryId: me, divisionIds: selectedDivs, toStateId: s.id })}
                  >
                    {s.name}へ帰還
                  </button>
                </div>
              </>
            )}
            {!offshore && <div className="hint">選択中 {selectedDivs.length} 師団 → 隣の州をクリック、またはこの州から行き先まで引っぱる（遠くの州・敵の州でもよい。敵の州は順番に攻めながら進む）</div>}
            <div className="row-buttons" style={offshore ? { display: 'none' } : undefined}>
              <select value={frontTarget} onChange={(e) => setFrontTarget(e.target.value as CountryId)}>
                <option value="">国境を選ぶ…</option>
                {frontOptions.map((c) => (
                  <option key={c} value={c}>
                    {view.countries[c].name}との国境
                  </option>
                ))}
              </select>
              <button
                className="btn"
                disabled={!frontTarget || selectedDivs.length === 0}
                onClick={() => frontTarget && onCommand({ type: 'assignFront', countryId: me, divisionIds: selectedDivs, targetCountryId: frontTarget })}
              >
                割り当て
              </button>
              <button
                className="btn"
                disabled={selectedDivs.length === 0}
                onClick={() => onCommand({ type: 'assignFront', countryId: me, divisionIds: selectedDivs, targetCountryId: me })}
              >
                解除
              </button>
            </div>
          </>
        )}
      </Section>

      {others.length > 0 && (
        <Section title="他国の師団">
          {others.map(({ c, ds }) => (
            <div key={c} className="other-row">
              <Chip view={view} id={c} />
              <UnitCount infantry={ds.filter((d) => divisionKind(d.type) === 'infantry').length} tank={ds.filter((d) => divisionKind(d.type) === 'tank').length} />
              <span className="muted small">
                戦力{Math.round(ds.reduce((a, d) => a + d.strength, 0) / ds.length)}％
              </span>
            </div>
          ))}
        </Section>
      )}
      {!stateSeen(view, adjacency, me, s.id) && (
        <div className="muted small">この州の師団は見えません。自国か同盟国の州と陸で接するか、攻め込むと見えます。</div>
      )}
    </div>
  );
}
