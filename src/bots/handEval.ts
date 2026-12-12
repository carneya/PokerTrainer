import type { Card } from './types.ts';

/**
 * Minimal 5-to-7 card hand evaluator using rank counts and bitmasks (no
 * subset enumeration), fast enough for the bots' Monte Carlo equity
 * estimates. Returns a single comparable number: higher is better.
 */

export const HAND_CATEGORY = {
  highCard: 0,
  pair: 1,
  twoPair: 2,
  trips: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  quads: 7,
  straightFlush: 8,
} as const;

const SUIT_INDEX = { c: 0, d: 1, h: 2, s: 3 } as const;

function encode(category: number, kickers: readonly number[]): number {
  let score = category;
  for (let i = 0; i < 5; i++) score = score * 15 + (kickers[i] ?? 0);
  return score;
}

/** Highest straight in a rank bitmask (bit r set for rank r), or 0. Handles the wheel. */
function straightHigh(mask: number): number {
  const m = mask & (1 << 14) ? mask | (1 << 1) : mask;
  for (let high = 14; high >= 5; high--) {
    const run = 0b11111 << (high - 4);
    if ((m & run) === run) return high;
  }
  return 0;
}

/** Top `n` ranks present in a bitmask, descending. */
function topRanks(mask: number, n: number): number[] {
  const out: number[] = [];
  for (let r = 14; r >= 2 && out.length < n; r--) if (mask & (1 << r)) out.push(r);
  return out;
}

export function evaluate(cards: readonly Card[]): number {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`evaluate needs 5-7 cards, got ${cards.length}`);
  }
  const counts = new Array<number>(15).fill(0);
  const suitMasks = [0, 0, 0, 0];
  const suitCounts = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const s = SUIT_INDEX[c.suit];
    counts[c.rank] = (counts[c.rank] ?? 0) + 1;
    suitMasks[s] = (suitMasks[s] ?? 0) | (1 << c.rank);
    suitCounts[s] = (suitCounts[s] ?? 0) + 1;
    mask |= 1 << c.rank;
  }

  const flushSuit = suitCounts.findIndex((n) => n >= 5);
  if (flushSuit >= 0) {
    const fm = suitMasks[flushSuit] ?? 0;
    const sf = straightHigh(fm);
    if (sf) return encode(HAND_CATEGORY.straightFlush, [sf]);
  }

  // Ranks grouped by multiplicity, each list descending.
  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  for (let r = 14; r >= 2; r--) {
    const n = counts[r] ?? 0;
    if (n === 4) quads.push(r);
    else if (n === 3) trips.push(r);
    else if (n === 2) pairs.push(r);
  }
  const kickers = (exclude: readonly number[], n: number) =>
    topRanks(exclude.reduce((m, r) => m & ~(1 << r), mask), n);

  if (quads[0] !== undefined) return encode(HAND_CATEGORY.quads, [quads[0], ...kickers([quads[0]], 1)]);
  if (trips[0] !== undefined) {
    const pairRank = Math.max(trips[1] ?? 0, pairs[0] ?? 0);
    if (pairRank) return encode(HAND_CATEGORY.fullHouse, [trips[0], pairRank]);
  }
  if (flushSuit >= 0) return encode(HAND_CATEGORY.flush, topRanks(suitMasks[flushSuit] ?? 0, 5));
  const straight = straightHigh(mask);
  if (straight) return encode(HAND_CATEGORY.straight, [straight]);
  if (trips[0] !== undefined) return encode(HAND_CATEGORY.trips, [trips[0], ...kickers([trips[0]], 2)]);
  if (pairs[0] !== undefined && pairs[1] !== undefined) {
    return encode(HAND_CATEGORY.twoPair, [pairs[0], pairs[1], ...kickers([pairs[0], pairs[1]], 1)]);
  }
  if (pairs[0] !== undefined) return encode(HAND_CATEGORY.pair, [pairs[0], ...kickers([pairs[0]], 3)]);
  return encode(HAND_CATEGORY.highCard, topRanks(mask, 5));
}

export function handCategory(score: number): number {
  return Math.floor(score / 15 ** 5);
}
