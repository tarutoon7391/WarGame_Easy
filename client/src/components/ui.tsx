import type { CountryId, GameView } from '../../../shared/types';
import { Flag } from './Flag';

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
