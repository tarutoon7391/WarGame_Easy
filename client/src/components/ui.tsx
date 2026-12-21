import type { CountryId, GameView } from '../../../shared/types';
import { Flag } from './Flag';
import { Icon } from './Icon';

export function Bar({ value, color, title }: { value: number; color?: string; title?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <span className="bar" title={title}>
      <span className="bar-fill" style={{ width: `${v * 100}%`, background: color }} />
    </span>
  );
}

export function Chip({ view, id }: { view: GameView; id: CountryId }) {
  const c = view.countries[id];
  return (
    <span className="chip">
      <Flag id={id} color={c.color} name={c.name} size="sm" />
      {c.name}
    </span>
  );
}

/** 「歩兵3・戦車1・独自2」をアイコンで出す（独自の師団は0なら出さない） */
export function UnitCount({ infantry, tank, special = 0 }: { infantry: number; tank: number; special?: number }) {
  return (
    <span className="unit-count">
      <Icon name="infantry" /> {infantry}
      <Icon name="tank" /> {tank}
      {special > 0 && (
        <>
          <Icon name="special" /> {special}
        </>
      )}
    </span>
  );
}

export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <span>{title}</span>
        {right}
      </div>
      {children}
    </section>
  );
}
