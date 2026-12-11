import type { CountryId, CountryMeta } from '../../../../shared/types';
import { Flag } from '../Flag';

type Props = {
  countries: CountryMeta[];
  /** 選んでいる国（主要国を選んでいるときは小国の一覧は「選ばない」のまま） */
  selected: CountryId | null;
  /** ほかの人が選んでいる小国（ロビー） → 名前 */
  takenBy?: Map<CountryId, string>;
  disabled?: boolean;
  onPick: (id: CountryId | null) => void;
};

/** 小国を選ぶ一覧（主要国のカードの下に出す） */
export function MinorPicker({ countries, selected, takenBy, disabled, onPick }: Props) {
  const minors = countries.filter((c) => c.minor);
  const chosen = minors.find((c) => c.id === selected);
  return (
    <label className={`minor-picker ${chosen ? 'on' : ''}`}>
      {chosen ? <Flag id={chosen.id} color={chosen.color} name={chosen.name} size="sm" /> : <span className="minor-picker-dot" />}
      <span className="minor-picker-label">小国で遊ぶ</span>
      <select value={chosen ? chosen.id : ''} disabled={disabled} onChange={(e) => onPick(e.target.value || null)}>
        <option value="">{chosen ? '選ぶのをやめる' : `${minors.length}か国から選ぶ…`}</option>
        {minors.map((c) => {
          const by = takenBy?.get(c.id);
          return (
            <option key={c.id} value={c.id} disabled={!!by}>
              {c.name}（工場{c.civFactories + c.milFactories}・師団{c.divisions}）{by ? `　${by}さん` : ''}
            </option>
          );
        })}
      </select>
    </label>
  );
}
