import type { EquityResult } from '../game/equity.ts';

interface Props {
  result: EquityResult | null;
  opponents: number;
  /** Equity needed to call, when facing a bet. */
  needed: number | null;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Hero's estimated equity vs. random hands, with the pot-odds threshold when facing a bet. */
export function EquityPanel({ result, opponents, needed }: Props) {
  const vs = `vs ${opponents} random hand${opponents === 1 ? '' : 's'}`;
  if (!result) {
    return (
      <div className="equity" aria-live="polite" data-testid="equity">
        <span className="muted">Equity: calculating…</span>
      </div>
    );
  }
  const good = needed !== null ? result.equity >= needed : null;
  return (
    <div className="equity" aria-live="polite" data-testid="equity">
      <span className="equity__main">
        Equity <strong>{pct(result.equity)}</strong> <span className="muted">{vs}</span>
      </span>
      <span className="equity__detail muted">
        Win {pct(result.win)} · Tie {pct(result.tie)}
        {result.exact ? ' · exact' : ''}
      </span>
      {needed !== null && (
        <span className={`equity__odds ${good ? 'win' : 'loss'}`}>
          Need {pct(needed)} to call
        </span>
      )}
    </div>
  );
}
