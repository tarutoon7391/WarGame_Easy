import type { CountryMeta } from '../../../../shared/types';
import { Flag } from '../Flag';
import { Icon } from '../Icon';

type Props = {
  country: CountryMeta;
  selected: boolean;
  disabled?: boolean;
  /** カードの下に出す一言（ロビーで「〇〇さん」「AI」など） */
  owner?: React.ReactNode;
  onClick: () => void;
  onDoubleClick?: () => void;
};

export function CountryCard({ country: c, selected, disabled, owner, onClick, onDoubleClick }: Props) {
  return (
    <button
      className={`country-card ${selected ? 'selected' : ''} ${disabled ? 'taken' : ''}`}
      disabled={disabled}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      <Flag id={c.id} color={c.color} name={c.name} size="lg" />
      <span className="cc-name">{c.name}</span>
      <span className="cc-summary">{c.summary}</span>
      <span className="cc-stats">
        <Icon name="civ" /> {c.civFactories}　<Icon name="mil" /> {c.milFactories}　<Icon name="division" /> {c.divisions}
      </span>
      {owner !== undefined && <span className="cc-owner">{owner}</span>}
    </button>
  );
}
