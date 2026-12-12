import { useEffect, useState } from 'react';
import type { Action, LegalActions } from '../engine/index.ts';

interface Props {
  legal: LegalActions;
  /** Chips in the middle including bets on this street. */
  pot: number;
  /** Chips the hero already has in front of them on this street. */
  committed: number;
  bigBlind: number;
  onAct: (a: Action) => void;
}

/** Fold / check / call / bet-raise controls for the hero. Amounts are "raise to" totals. */
export function ActionBar({ legal, pot, committed, bigBlind, onAct }: Props) {
  const canAggress = legal.canBet || legal.canRaise;
  const [amount, setAmount] = useState(legal.minRaiseTo);
  useEffect(() => setAmount(legal.minRaiseTo), [legal.minRaiseTo, legal.maxRaiseTo]);

  const clamp = (n: number) => Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(n)));
  // Pot-fraction sizing: call first, then add a fraction of the pot after the call.
  const potAfterCall = pot + legal.callAmount;
  const sized = (f: number) => clamp(committed + legal.callAmount + f * potAfterCall);
  const presets = [
    { label: '½ pot', value: sized(0.5) },
    { label: '¾ pot', value: sized(0.75) },
    { label: 'Pot', value: sized(1) },
    { label: 'All-in', value: legal.maxRaiseTo },
  ];
  const verb = legal.canBet ? 'Bet' : 'Raise to';
  const isAllIn = amount >= legal.maxRaiseTo;
  const onlyAllIn = legal.minRaiseTo >= legal.maxRaiseTo;

  return (
    <div className="action-bar" role="group" aria-label="Your action">
      {canAggress && !onlyAllIn && (
        <div className="action-bar__sizing">
          <div className="action-bar__presets">
            {presets.map((p) => (
              <button key={p.label} type="button" className="chip-btn" onClick={() => setAmount(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="action-bar__slider">
            <input
              type="range"
              aria-label="Bet size"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              step={Math.max(1, Math.floor(bigBlind / 2))}
              value={amount}
              onChange={(e) => setAmount(clamp(Number(e.target.value)))}
            />
            <input
              type="number"
              aria-label="Bet amount"
              inputMode="numeric"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              onBlur={() => setAmount(clamp(amount))}
            />
          </div>
        </div>
      )}
      <div className="action-bar__buttons">
        {legal.canFold && (
          <button type="button" className="btn btn--fold" onClick={() => onAct({ type: 'fold' })}>
            Fold
          </button>
        )}
        {legal.canCheck ? (
          <button type="button" className="btn" onClick={() => onAct({ type: 'check' })}>
            Check
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => onAct({ type: 'call' })}>
            Call {legal.callAmount}
          </button>
        )}
        {canAggress && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onAct({ type: legal.canBet ? 'bet' : 'raise', amount: clamp(amount) })}
          >
            {isAllIn || onlyAllIn ? `All-in ${legal.maxRaiseTo}` : `${verb} ${clamp(amount)}`}
          </button>
        )}
      </div>
    </div>
  );
}
