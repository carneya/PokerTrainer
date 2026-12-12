import { useState } from 'react';
import type { ArchetypeId } from '../bots/index.ts';
import { archetypeDescription, archetypeLabel } from '../game/session.ts';

export const ARCHETYPES: ArchetypeId[] = ['tag', 'lag', 'rock', 'station'];

export interface SetupChoice {
  opponents: ArchetypeId[];
  /** Starting stack in big blinds. */
  stackBb: number;
}

const PRESETS: { label: string; opponents: ArchetypeId[] }[] = [
  { label: 'One of each', opponents: ['tag', 'lag', 'rock', 'station'] },
  { label: 'Heads-up vs TAG', opponents: ['tag'] },
  { label: 'Tough table', opponents: ['tag', 'lag', 'tag', 'lag', 'tag'] },
  { label: 'Soft table', opponents: ['station', 'rock', 'station', 'rock', 'station'] },
];

export function SetupScreen({ onStart, initial }: { onStart: (c: SetupChoice) => void; initial?: SetupChoice }) {
  const [opponents, setOpponents] = useState<ArchetypeId[]>(initial?.opponents ?? PRESETS[0]!.opponents);
  const [stackBb, setStackBb] = useState(initial?.stackBb ?? 100);

  const setCount = (n: number) =>
    setOpponents((prev) => Array.from({ length: n }, (_, i) => prev[i] ?? ARCHETYPES[i % ARCHETYPES.length]!));

  return (
    <section className="setup">
      <h1>Poker Trainer</h1>
      <p className="muted">No-limit Texas Hold'em. Pick who sits at your table.</p>

      <div className="setup__presets">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="chip-btn" onClick={() => setOpponents(p.opponents)}>
            {p.label}
          </button>
        ))}
      </div>

      <label className="field">
        <span>Opponents</span>
        <select value={opponents.length} onChange={(e) => setCount(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      <ol className="setup__seats">
        {opponents.map((type, i) => (
          <li key={i}>
            <label className="field">
              <span>Seat {i + 1}</span>
              <select
                aria-label={`Seat ${i + 1} player type`}
                value={type}
                onChange={(e) =>
                  setOpponents((prev) => prev.map((t, j) => (j === i ? (e.target.value as ArchetypeId) : t)))
                }
              >
                {ARCHETYPES.map((a) => (
                  <option key={a} value={a}>
                    {archetypeLabel(a)}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted small">{archetypeDescription(type)}</p>
          </li>
        ))}
      </ol>

      <label className="field">
        <span>Starting stack</span>
        <select value={stackBb} onChange={(e) => setStackBb(Number(e.target.value))}>
          {[20, 50, 100, 200].map((n) => (
            <option key={n} value={n}>
              {n} big blinds
            </option>
          ))}
        </select>
      </label>

      <button type="button" className="btn btn--primary btn--wide" onClick={() => onStart({ opponents, stackBb })}>
        Sit down
      </button>
    </section>
  );
}
