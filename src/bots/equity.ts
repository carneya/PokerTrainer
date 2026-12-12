import type { Card, Rng } from './types.ts';
import { remainingDeck } from './cards.ts';
import { evaluate } from './handEval.ts';

/**
 * Monte Carlo equity of the hero's hand against `opponents` random hands,
 * running the board out to five cards. Ties count as a split share.
 *
 * Assumes random opponent ranges, which overstates equity against tight
 * players. Profiles absorb that via their thresholds.
 */
export function estimateEquity(
  hole: readonly Card[],
  board: readonly Card[],
  opponents: number,
  rng: Rng,
  iterations = 300,
): number {
  const deck = remainingDeck([...hole, ...board]);
  const needed = 5 - board.length + opponents * 2;
  let total = 0;
  for (let it = 0; it < iterations; it++) {
    // Partial Fisher-Yates: only shuffle the cards we draw.
    for (let i = 0; i < needed; i++) {
      const j = i + Math.floor(rng() * (deck.length - i));
      const tmp = deck[i] as Card;
      deck[i] = deck[j] as Card;
      deck[j] = tmp;
    }
    const fullBoard = [...board, ...deck.slice(0, 5 - board.length)];
    const hero = evaluate([...hole, ...fullBoard]);
    let best = true;
    let ties = 0;
    for (let o = 0; o < opponents; o++) {
      const start = 5 - board.length + o * 2;
      const villain = evaluate([...deck.slice(start, start + 2), ...fullBoard]);
      if (villain > hero) {
        best = false;
        break;
      }
      if (villain === hero) ties++;
    }
    if (best) total += 1 / (ties + 1);
  }
  return total / iterations;
}
