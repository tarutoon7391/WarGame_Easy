import type { Command, CountryId, GameView, StaticData } from '../../../shared/types';
import { DiplomacyPanel } from './panels/DiplomacyPanel';
import { FocusPanel } from './panels/FocusPanel';
import { dipInbox } from './DipExtras';
import { MilitaryPanel } from './panels/MilitaryPanel';
import { ProductionPanel } from './panels/ProductionPanel';
import { StatePanel } from './panels/StatePanel';
import { Icon, type IconName } from './Icon';

export type TabId = 'state' | 'military' | 'production' | 'focus' | 'diplomacy';

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'state', label: '州', icon: 'state' },
  { id: 'military', label: '軍', icon: 'military' },
  { id: 'production', label: '生産', icon: 'production' },
  { id: 'focus', label: '方針', icon: 'focus' },
  { id: 'diplomacy', label: '外交', icon: 'diplomacy' },
];

type Props = {
  tab: TabId;
  setTab: (t: TabId) => void;
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  selectedState: string | null;
  selectedDivs: string[];
  /** 沖にいる師団を選んでいるとき、その相手の州 */
  offshore: string | null;
  setSelectedDivs: (ids: string[]) => void;
  onCommand: (cmd: Command) => void;
  /** 選んだ師団を離れた州へ送る準備 */
  onFarMove?: () => void;
};

export function SidePanel(props: Props) {
  const { tab, setTab, view, me } = props;
  const incoming = view.proposals.filter((p) => p.to === me).length + dipInbox(view, me).count;
  const focusIdle = !view.countries[me].currentFocus && !view.countries[me].capitulated;
  return (
    <div className="side">
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} decorative />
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
