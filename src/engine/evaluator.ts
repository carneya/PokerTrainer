import type { Card, Rank } from './cards.ts';

export const HandCategory = {
  HighCard: 0,
  Pair: 1,
  TwoPair: 2,
  ThreeOfAKind: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  FourOfAKind: 7,
  StraightFlush: 8,
} as const;
export type HandCategory = (typeof HandCategory)[keyof typeof HandCategory];

export const CATEGORY_NAMES: Record<HandCategory, string> = {
  0: 'High Card',
  1: 'Pair',
  2: 'Two Pair',
  3: 'Three of a Kind',
  4: 'Straight',
  5: 'Flush',
  6: 'Full House',
  7: 'Four of a Kind',
  8: 'Straight Flush',
};

export interface HandValue {
  category: HandCategory;
  /** Ranks that decide ties within the category, most significant first. */
  tiebreak: Rank[];
  /** Single comparable number: higher is better, equal means a split. */
  score: number;
  /** The five cards that make the hand. */
  cards: Card[];
  name: string;
}

function encode(category: HandCategory, tiebreak: readonly number[]): number {
  let score = category;
  for (let i = 0; i < 5; i++) score = score * 16 + (tiebreak[i] ?? 0);
  return score;
}

/** Highest straight top card in a set of distinct ranks, treating A as 1 for the wheel. */
function straightHigh(ranks: ReadonlySet<number>): Rank | null {
  for (let top = 14; top >= 5; top--) {
    let ok = true;
    for (let r: number = top; r > top - 5; r--) {
      if (!ranks.has(r === 1 ? 14 : r)) {
        ok = false;
        break;
      }
    }
    if (ok) return top as Rank;
  }
  return null;
}

function straightCards(cards: readonly Card[], top: Rank): Card[] {
  const out: Card[] = [];
  for (let r: number = top; r > top - 5; r--) {
    const want = r === 1 ? 14 : r;
    out.push(cards.find((c) => c.rank === want)!);
  }
  return out;
}

/** Evaluate exactly the best 5-card hand from 5 to 7 cards. */
export function evaluateHand(cards: readonly Card[]): HandValue {
  if (cards.length < 5 || cards.length > 7) throw new Error(`Need 5 to 7 cards, got ${cards.length}`);
  const sorted = cards.slice().sort((a, b) => b.rank - a.rank);

  const make = (category: HandCategory, tiebreak: Rank[], five: Card[]): HandValue => ({
    category,
    tiebreak,
    score: encode(category, tiebreak),
    cards: five,
    name: CATEGORY_NAMES[category],
  });

  // Flush and straight flush
  const bySuit = new Map<string, Card[]>();
  for (const c of sorted) bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), c]);
  let flushCards: Card[] | null = null;
  for (const group of bySuit.values()) if (group.length >= 5) flushCards = group;
  if (flushCards) {
    const sfTop = straightHigh(new Set(flushCards.map((c) => c.rank)));
    if (sfTop) return make(HandCategory.StraightFlush, [sfTop], straightCards(flushCards, sfTop));
  }

  // Group by rank: sort by count desc, then rank desc
  const counts = new Map<Rank, Card[]>();
  for (const c of sorted) counts.set(c.rank, [...(counts.get(c.rank) ?? []), c]);
  const groups = [...counts.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  const kickers = (exclude: Rank[], n: number) => sorted.filter((c) => !exclude.includes(c.rank)).slice(0, n);

  const [g0, g1] = groups;
  if (g0![1].length === 4) {
    const k = kickers([g0![0]], 1);
    return make(HandCategory.FourOfAKind, [g0![0], k[0]!.rank], [...g0![1], ...k]);
  }
  if (g0![1].length === 3 && g1 && g1[1].length >= 2) {
    return make(HandCategory.FullHouse, [g0![0], g1[0]], [...g0![1], ...g1[1].slice(0, 2)]);
  }
  if (flushCards) {
    const five = flushCards.slice(0, 5);
    return make(HandCategory.Flush, five.map((c) => c.rank), five);
  }
  const sTop = straightHigh(new Set(sorted.map((c) => c.rank)));
  if (sTop) return make(HandCategory.Straight, [sTop], straightCards(sorted, sTop));
  if (g0![1].length === 3) {
    const k = kickers([g0![0]], 2);
    return make(HandCategory.ThreeOfAKind, [g0![0], ...k.map((c) => c.rank)], [...g0![1], ...k]);
  }
  if (g0![1].length === 2 && g1 && g1[1].length === 2) {
    const k = kickers([g0![0], g1[0]], 1);
    return make(HandCategory.TwoPair, [g0![0], g1[0], k[0]!.rank], [...g0![1], ...g1[1], ...k]);
  }
  if (g0![1].length === 2) {
    const k = kickers([g0![0]], 3);
    return make(HandCategory.Pair, [g0![0], ...k.map((c) => c.rank)], [...g0![1], ...k]);
  }
  const five = sorted.slice(0, 5);
  return make(HandCategory.HighCard, five.map((c) => c.rank), five);
}

/** Positive if a beats b, negative if b beats a, zero for a tie. */
export function compareHands(a: HandValue, b: HandValue): number {
  return a.score - b.score;
}
