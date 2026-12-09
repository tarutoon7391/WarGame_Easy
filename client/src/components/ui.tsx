import type { CountryId, GameView } from '../../../shared/types';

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
      <span className="swatch sm" style={{ background: c.color }} />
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
