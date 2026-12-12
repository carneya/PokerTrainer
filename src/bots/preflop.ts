import type { Card } from './types.ts';
import { rankChar } from './cards.ts';

/**
 * Preflop hand ranking. Scores all 169 starting-hand classes with the Chen
 * formula, then converts each to a percentile of the 1,326 combos so a profile
 * can say "play the top 20% of hands".
 *
 * Chen is a coarse heuristic, not a solver ranking. It is good enough to give
 * each archetype a recognisable range; swap in an equity table later if needed.
 */

function chenScore(high: number, low: number, suited: boolean): number {
  const base = (r: number): number => (r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2);
  if (high === low) return Math.max(5, base(high) * 2);
  let score = base(high);
  if (suited) score += 2;
  const gap = high - low - 1;
  score -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && high < 12) score += 1;
  return Math.ceil(score);
}

export function handKey(cards: readonly [Card, Card]): string {
  const [a, b] = cards[0].rank >= cards[1].rank ? cards : [cards[1], cards[0]];
  if (a.rank === b.rank) return rankChar(a.rank) + rankChar(b.rank);
  return rankChar(a.rank) + rankChar(b.rank) + (a.suit === b.suit ? 's' : 'o');
}

interface HandClass {
  key: string;
  score: number;
  combos: number;
}

function buildPercentiles(): Map<string, number> {
  const classes: HandClass[] = [];
  for (let high = 2; high <= 14; high++) {
    for (let low = 2; low <= high; low++) {
      const r = rankChar(high) + rankChar(low);
      if (high === low) classes.push({ key: r, score: chenScore(high, low, false), combos: 6 });
      else {
        classes.push({ key: r + 's', score: chenScore(high, low, true), combos: 4 });
        classes.push({ key: r + 'o', score: chenScore(high, low, false), combos: 12 });
      }
    }
  }
  // Tie-break equal Chen scores by raw rank sum so ordering is deterministic.
  const r = (ch: string | undefined): number => '23456789TJQKA'.indexOf(ch ?? '');
  const tieBreak = (k: string): number => r(k[0]) * 13 + r(k[1]);
  classes.sort((x, y) => y.score - x.score || tieBreak(y.key) - tieBreak(x.key));
  const percentiles = new Map<string, number>();
  let cumulative = 0;
  for (const c of classes) {
    cumulative += c.combos;
    // Percentile = share of combos at or above this hand, 0..100.
    percentiles.set(c.key, (cumulative / 1326) * 100);
  }
  return percentiles;
}

const PERCENTILES = buildPercentiles();

/** Percentile rank of a starting hand: ~0.5 for AA, 100 for the worst hand. */
export function preflopPercentile(cards: readonly [Card, Card]): number {
  return PERCENTILES.get(handKey(cards)) ?? 100;
}

/** True if the hand falls inside the top `percent`% of starting hands. */
export function inTopPercent(cards: readonly [Card, Card], percent: number): boolean {
  return preflopPercentile(cards) <= percent;
}
