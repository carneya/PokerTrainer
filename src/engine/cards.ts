/** Card ranks: 2..10, J=11, Q=12, K=13, A=14. */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type Suit = 'c' | 'd' | 'h' | 's';

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const SUITS: readonly Suit[] = ['c', 'd', 'h', 's'];

const RANK_CHARS = '23456789TJQKA';

/** Random number source returning a float in [0, 1). Injectable for deterministic tests. */
export type Rng = () => number;

export function parseCard(text: string): Card {
  if (text.length !== 2) throw new Error(`Invalid card: "${text}"`);
  const rankIndex = RANK_CHARS.indexOf(text[0]!.toUpperCase());
  const suit = text[1]!.toLowerCase();
  if (rankIndex < 0 || !SUITS.includes(suit as Suit)) throw new Error(`Invalid card: "${text}"`);
  return { rank: (rankIndex + 2) as Rank, suit: suit as Suit };
}

/** Parse a space-separated list such as "As Kd 7h". */
export function parseCards(text: string): Card[] {
  return text.trim() === '' ? [] : text.trim().split(/\s+/).map(parseCard);
}

export function cardToString(card: Card): string {
  return `${RANK_CHARS[card.rank - 2]}${card.suit}`;
}

export function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  return deck;
}

/** Fisher-Yates shuffle. Returns a new array; does not mutate the input. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Small seeded PRNG (mulberry32) for reproducible hands and tests. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled deck that deals from the top. */
export class Deck {
  private readonly cards: Card[];

  constructor(rng: Rng = Math.random, cards?: readonly Card[]) {
    this.cards = cards ? cards.slice() : shuffle(createDeck(), rng);
  }

  /** Build a deck whose top cards are exactly `top`, in order, followed by the rest shuffled. */
  static stacked(top: readonly Card[], rng: Rng = Math.random): Deck {
    const rest = createDeck().filter((c) => !top.some((t) => sameCard(t, c)));
    if (rest.length + top.length !== 52) throw new Error('Stacked deck contains duplicate or invalid cards');
    return new Deck(rng, [...top, ...shuffle(rest, rng)]);
  }

  get remaining(): number {
    return this.cards.length;
  }

  deal(count = 1): Card[] {
    if (count > this.cards.length) throw new Error('Not enough cards left in deck');
    return this.cards.splice(0, count);
  }
}
