import { useState } from 'react';
import type { Command, CountryId, Focus, GameView, StaticData } from '../../../../shared/types';
import { Bar, Section } from '../ui';

type Props = {
  view: GameView;
  staticData: StaticData;
  me: CountryId;
  onCommand: (cmd: Command) => void;
};

const TREE_W = 344;
const ROW_H = 64;
const NODE_H = 46;
const FOCUS_DAYS = 35;

type Status = 'done' | 'active' | 'available' | 'locked' | 'blocked';

export function FocusPanel({ view, staticData, me, onCommand }: Props) {
  const c = view.countries[me];
  const focuses = staticData.focuses.filter((f) => f.country === me);
  const [selected, setSelected] = useState<string | null>(null);
  const byId = new Map(focuses.map((f) => [f.id, f]));

  const status = (f: Focus): Status => {
    if (c.focusDone.includes(f.id)) return 'done';
    if (c.currentFocus?.id === f.id) return 'active';
    if (f.exclusive?.some((x) => c.focusDone.includes(x) || c.currentFocus?.id === x)) return 'blocked';
    const reqOk = f.requires.every((r) => c.focusDone.includes(r));
    const anyOk = !f.requiresAny?.length || f.requiresAny.some((r) => c.focusDone.includes(r));
    return reqOk && anyOk ? 'available' : 'locked';
  };

  const cols = Math.max(...focuses.map((f) => f.x)) + 1;
  const COL_W = Math.min(116, Math.floor(TREE_W / cols));
  const NODE_W = COL_W - 8;
  const rows = Math.max(...focuses.map((f) => f.y)) + 1;
  const width = cols * COL_W;
  const height = rows * ROW_H;
  const center = (f: Focus) => ({ x: f.x * COL_W + NODE_W / 2, y: f.y * ROW_H + NODE_H / 2 });
  const sel = selected ? byId.get(selected) : null;
  const selStatus = sel ? status(sel) : null;
  const current = c.currentFocus ? byId.get(c.currentFocus.id) : null;

  return (
    <div className="panel">
      <Section title="進行中の国家方針">
        {current && c.currentFocus ? (
          <div className="focus-current">
            <b>{current.name}</b>
            <Bar value={1 - c.currentFocus.daysLeft / FOCUS_DAYS} color="#d9a441" />
            <span className="muted small">あと{c.currentFocus.daysLeft}日</span>
          </div>
        ) : (
          <div className="muted small">なし。下のツリーから選んでください（1つ{FOCUS_DAYS}日）。</div>
        )}
      </Section>

      <div className="focus-tree" style={{ width, height }}>
        <svg width={width} height={height} className="focus-lines">
          {focuses.flatMap((f) =>
            [...f.requires, ...(f.requiresAny ?? [])].map((r) => {
              const p = byId.get(r);
              if (!p) return null;
              const a = center(p);
              const b = center(f);
              return (
                <line
                  key={`${r}-${f.id}`}
                  x1={a.x}
                  y1={a.y + NODE_H / 2}
                  x2={b.x}
                  y2={b.y - NODE_H / 2}
                  className={f.requiresAny?.includes(r) ? 'any' : ''}
                />
              );
            }),
          )}
        </svg>
        {focuses.map((f) => {
          const st = status(f);
          return (
            <button
              key={f.id}
              className={`focus-node ${st} ${selected === f.id ? 'sel' : ''}`}
              style={{ left: f.x * COL_W, top: f.y * ROW_H, width: NODE_W, height: NODE_H }}
              onClick={() => setSelected(f.id)}
              title={f.description}
            >
              {f.name}
            </button>
          );
        })}
      </div>

      {sel && (
        <div className="focus-detail fade-in" key={sel.id}>
          <div className="focus-detail-name">{sel.name}</div>
          <div className="small">{sel.description}</div>
          {sel.requires.length > 0 && (
            <div className="muted small">前提：{sel.requires.map((r) => byId.get(r)?.name).join('・')}</div>
          )}
          {sel.requiresAny && sel.requiresAny.length > 0 && (
            <div className="muted small">前提（どれか1つ）：{sel.requiresAny.map((r) => byId.get(r)?.name).join('・')}</div>
          )}
          <div className="row-buttons">
            <button
              className="btn primary"
              disabled={selStatus !== 'available' || !!c.currentFocus}
              onClick={() => onCommand({ type: 'startFocus', countryId: me, focusId: sel.id })}
            >
              {selStatus === 'done'
                ? '完了済み'
                : selStatus === 'active'
                  ? '進行中'
                  : selStatus === 'blocked'
                    ? '選べません（両立しない）'
                    : selStatus === 'locked'
                      ? '前提が未完了'
                      : c.currentFocus
                        ? '別の方針を進行中'
                        : 'この方針を始める'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
