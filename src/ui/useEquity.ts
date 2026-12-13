import { useEffect, useState } from 'react';
import { cardToString, type Card } from '../engine/index.ts';
import { EquityEstimator, type EquityResult } from '../game/equity.ts';

/** Samples per chunk and total. 10k runouts gives a standard error under 0.5 points. */
export const EQUITY_CHUNK = 2_000;
export const EQUITY_TARGET = 10_000;

/**
 * Estimates hero equity in small chunks between frames so the table never
 * blocks. Restarts when the cards or opponent count change, and returns null
 * while disabled or before the first chunk finishes.
 */
export function useEquity(
  hole: readonly Card[] | undefined,
  board: readonly Card[],
  opponents: number,
  enabled: boolean,
): EquityResult | null {
  const key =
    enabled && hole && hole.length === 2 && opponents > 0
      ? `${hole.map(cardToString).join('')}|${board.map(cardToString).join('')}|${opponents}`
      : '';
  const [state, setState] = useState<{ key: string; result: EquityResult } | null>(null);

  useEffect(() => {
    if (!key || !hole) return;
    const est = new EquityEstimator(hole, board, opponents);
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const result = est.run(EQUITY_CHUNK);
      setState({ key, result });
      if (!est.isComplete && result.samples < EQUITY_TARGET) timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 0);
    return () => clearTimeout(timer);
    // `key` captures every input that matters.
  }, [key]);

  return state && state.key === key ? state.result : null;
}

const STORAGE_KEY = 'pokertrainer.showEquity';

/** Show-equity preference, persisted in localStorage. Off by default. */
export function useShowEquity(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const set = (value: boolean) => {
    setOn(value);
    try {
      localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
    } catch {
      // Storage can be unavailable (private mode); the toggle still works for the session.
    }
  };
  return [on, set];
}
