// 戦争中一覧と同盟一覧の行（PCの外交パネルとスマホの外交で使う）
import type { CountryId, Faction, GameView } from '../../../shared/types';
import type { WarGroup, WarSide } from '../lib/game';
import { Flag } from './Flag';

/** 国旗と名前を並べる（自分の国は太字）。compact は1行に収めて、はみ出した分を省く */
function Names({ view, ids, me }: { view: GameView; ids: CountryId[]; me?: CountryId }) {
  return (
    <>
      {ids.map((id) => {
        const c = view.countries[id];
        return (
          <span key={id} className={`wl-name ${id === me ? 'me' : ''} ${c.capitulated ? 'gone' : ''}`}>
            <Flag id={id} color={c.color} name={c.name} size="sm" />
            {c.name}
          </span>
        );
      })}
    </>
  );
}

function Side({ view, side, me }: { view: GameView; side: WarSide; me?: CountryId }) {
  return (
    <span className="wl-side">
      {side.faction && <b className="wl-faction">{side.faction}</b>}
      <Names view={view} ids={side.members} me={me} />
    </span>
  );
}

/** 戦争中の1行：左の陣営 ⚔ 右の陣営 */
export function WarRow({ view, group, me, since }: { view: GameView; group: WarGroup; me?: CountryId; since?: string }) {
  return (
    <div className={`wl-row war ${me && group.a.members.includes(me) ? 'mine' : ''}`}>
      <div className="wl-line">
        <Side view={view} side={group.a} me={me} />
      </div>
      <div className="wl-line">
        <span className="wl-vs" aria-label="対">
          ⚔
        </span>
        <Side view={view} side={group.b} me={me} />
      </div>
      {since && <div className="wl-since">{since}から</div>}
    </div>
  );
}

/** 同盟の1行：同盟の名前と、入っている国 */
export function FactionRow({ view, faction, me }: { view: GameView; faction: Faction; me?: CountryId }) {
  return (
    <div className={`wl-row ${me && faction.members.includes(me) ? 'mine' : ''}`}>
      <div className="wl-line">
        <b className="wl-faction">{faction.name}</b>
        <span className="wl-count">{faction.members.length}か国</span>
      </div>
      <div className="wl-line wrap">
        <Names view={view} ids={faction.members} me={me} />
      </div>
    </div>
  );
}
