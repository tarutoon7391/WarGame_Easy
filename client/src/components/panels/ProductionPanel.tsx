import { DIVISION_STATS, FACTORY_COST, canBuildDivision, specialDivisionOf } from '../../../../shared/constants';
import type { BuildItem, Command, CountryId, GameView } from '../../../../shared/types';
import { dailyManpower, factoryTotals, formatManpower } from '../../lib/game';
import { Icon } from '../Icon';
import { Bar, Section } from '../ui';

type Props = {
  view: GameView;
  me: CountryId;
  onCommand: (cmd: Command) => void;
};

/** キューに出す名前 */
function itemName(item: BuildItem): string {
  if (item === 'civFactory') return '民需工場';
  if (item === 'milFactory') return '軍需工場';
  return `${DIVISION_STATS[item].name}師団`;
}

/** その国の独自の師団の生産ボタン（解禁前は、解禁する国家方針の名前を出す） */
function SpecialBuild({ me, onBuild }: { me: GameView['countries'][string]; onBuild: (item: BuildItem) => void }) {
  const sp = specialDivisionOf(me.id);
  if (!sp) return null;
  const st = DIVISION_STATS[sp];
  const ok = canBuildDivision(me, sp);
  return (
    <div className="special-build">
      <button className="btn" disabled={!ok} onClick={() => onBuild(sp)} title={st.note}>
        <span>
          <Icon name={st.kind} decorative /> ＋{st.name}
        </span>
        <small>
          {st.cost}・{formatManpower(st.manpower)}人
        </small>
      </button>
      <div className="hint">
        独自の師団：{st.note}（攻{st.attack}・防{st.defense}）{ok ? '' : `。国家方針「${st.unlockName}」で作れるようになります`}
      </div>
    </div>
  );
}

export function ProductionPanel({ view, me, onCommand }: Props) {
  const c = view.countries[me];
  const f = factoryTotals(view, me);
  const cp = f.civ * (1 + c.modifiers.construction);
  const pp = f.mil * (1 + c.modifiers.production);
  const auto = c.autoBuild ?? { factories: false, divisions: false };
  const autoToggle = (key: 'factories' | 'divisions', label: string) => (
    <button
      className={`btn sm toggle ${auto[key] ? 'on' : ''}`}
      aria-pressed={auto[key]}
      title={auto[key] ? `${label}の自動をやめる` : `キューが少なくなったら、${label}を自動で足す（自分で足した分はそのまま）`}
      onClick={() => onCommand({ type: 'setAutoBuild', countryId: me, [key]: !auto[key] })}
    >
      自動 {auto[key] ? 'ON' : 'OFF'}
    </button>
  );
  const build = (item: BuildItem, n = 1) => {
    for (let i = 0; i < n; i++) onCommand({ type: 'build', countryId: me, item });
  };

  return (
    <div className="panel">
      <div className="kv-grid">
        <span>建設力</span>
        <b>{cp.toFixed(1)}/日</b>
        <span>生産力</span>
        <b>{pp.toFixed(1)}/日</b>
        <span>人的資源</span>
        <b>
          {formatManpower(c.manpowerPool)}（+{Math.round(dailyManpower(view, me))}/日）
        </b>
      </div>

      <Section title="師団の生産（軍需工場）" right={autoToggle('divisions', '師団')}>
        <div className="build-grid">
          <button className="btn" onClick={() => build('infantry')}>
            <span>
              <Icon name="infantry" decorative /> ＋歩兵
            </span>
            <small>
              {DIVISION_STATS.infantry.cost}・{formatManpower(DIVISION_STATS.infantry.manpower)}人
            </small>
          </button>
          <button className="btn" onClick={() => build('infantry', 5)}>
            ＋歩兵×5
          </button>
          <button className="btn" onClick={() => build('tank')}>
            <span>
              <Icon name="tank" decorative /> ＋戦車
            </span>
            <small>
              {DIVISION_STATS.tank.cost}・{formatManpower(DIVISION_STATS.tank.manpower)}人
            </small>
          </button>
          <button className="btn" onClick={() => build('tank', 3)}>
            ＋戦車×3
          </button>
        </div>
        <SpecialBuild me={c} onBuild={(item) => build(item)} />
        <QueueList
          empty="生産キューは空です。軍需工場が遊んでいます。"
          items={c.productionQueue.map((q) => ({
            id: q.id,
            name: itemName(q.item),
            progress: q.progress / q.cost,
            note:
              q.progress >= q.cost - 1e-6
                ? c.manpowerPool < DIVISION_STATS[q.item].manpower
                  ? '人的資源待ち'
                  : '完成'
                : `${Math.round(q.progress)}/${q.cost}`,
          }))}
          onCancel={(id) => onCommand({ type: 'cancelBuild', countryId: me, queueItemId: id })}
        />
        <div className="hint">完成した師団は首都に出ます。人的資源は既存の師団の補充が優先です。自動ONにすると、国家方針の生産の割合に合わせて歩兵・戦車（作れるなら独自の師団も）を足します。</div>
      </Section>

      <Section title="工場の建設（民需工場）" right={autoToggle('factories', '工場')}>
        <div className="build-grid">
          <button className="btn" onClick={() => build('civFactory')}>
            ＋民需工場
            <small>{FACTORY_COST}</small>
          </button>
          <button className="btn" onClick={() => build('milFactory')}>
            ＋軍需工場
            <small>{FACTORY_COST}</small>
          </button>
        </div>
        <QueueList
          empty="建設キューは空です。"
          items={c.constructionQueue.map((q) => ({
            id: q.id,
            name: `${itemName(q.item)}（${view.states[q.stateId]?.name ?? '?'}）`,
            progress: q.progress / q.cost,
            note: `${Math.round(q.progress)}/${q.cost}`,
          }))}
          onCancel={(id) => onCommand({ type: 'cancelBuild', countryId: me, queueItemId: id })}
        />
        <div className="hint">州を選ばずに追加すると、空き枠の多い自国の州に建てます。自動ONにすると、民需と軍需の割合を見ながら空き枠に建てます。</div>
      </Section>
    </div>
  );
}

function QueueList({
  items,
  empty,
  onCancel,
}: {
  items: { id: string; name: string; progress: number; note: string }[];
  empty: string;
  onCancel: (id: string) => void;
}) {
  if (items.length === 0) return <div className="muted small queue-empty">{empty}</div>;
  return (
    <div className="queue">
      {items.map((q) => (
        <div key={q.id} className="queue-row">
          <span className="queue-name">{q.name}</span>
          <Bar value={q.progress} color="#d9a441" />
          <span className="muted small queue-note">{q.note}</span>
          <button className="link danger" onClick={() => onCancel(q.id)} title="取り消し">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
