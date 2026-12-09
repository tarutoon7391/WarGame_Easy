import type { Command, CountryId, GameView, StaticData } from '../../../shared/types';
import { DiplomacyPanel } from './panels/DiplomacyPanel';
import { FocusPanel } from './panels/FocusPanel';
import { MilitaryPanel } from './panels/MilitaryPanel';
import { ProductionPanel } from './panels/ProductionPanel';
import { StatePanel } from './panels/StatePanel';

export type TabId = 'state' | 'military' | 'production' | 'focus' | 'diplomacy';

const TABS: { id: TabId; label: string }[] = [
  { id: 'state', label: '州' },
  { id: 'military', label: '軍' },
  { id: 'production', label: '生産' },
  { id: 'focus', label: '方針' },
  { id: 'diplomacy', label: '外交' },
];

type Props = {
  tab: TabId;
  setTab: (t: TabId) => void;
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  selectedState: string | null;
  selectedDivs: string[];
  setSelectedDivs: (ids: string[]) => void;
  onCommand: (cmd: Command) => void;
};

export function SidePanel(props: Props) {
  const { tab, setTab, view, me } = props;
  const incoming = view.proposals.filter((p) => p.to === me).length;
  const focusIdle = !view.countries[me].currentFocus && !view.countries[me].capitulated;
  return (
    <div className="side">
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'diplomacy' && incoming > 0 && <span className="dot" />}
            {t.id === 'focus' && focusIdle && <span className="dot" />}
          </button>
        ))}
      </div>
      <div className="side-body fade-in" key={tab}>
        {tab === 'state' && <StatePanel {...props} />}
        {tab === 'military' && <MilitaryPanel {...props} />}
        {tab === 'production' && <ProductionPanel {...props} />}
        {tab === 'focus' && <FocusPanel {...props} />}
        {tab === 'diplomacy' && <DiplomacyPanel {...props} />}
      </div>
    </div>
  );
}
