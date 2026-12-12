import type { Card, Rank, Suit } from './types.ts';

const RANK_CHARS = '23456789TJQKA';
const SUITS: readonly Suit[] = ['c', 'd', 'h', 's'];

/** Parse "Ah", "Td", "2c" into a Card. Throws on bad input. */
export function parseCard(text: string): Card {
  const rankIndex = RANK_CHARS.indexOf(text[0]?.toUpperCase() ?? '');
  const suit = text[1]?.toLowerCase() as Suit;
  if (text.length !== 2 || rankIndex < 0 || !SUITS.includes(suit)) {
    throw new Error(`Invalid card: ${text}`);
  }
  return { rank: rankIndex + 2, suit };
}

/** Parse a space-separated list such as "Ah Kd 7c". */
export function parseCards(text: string): Card[] {
  return text.trim() === '' ? [] : text.trim().split(/\s+/).map(parseCard);
}

export function rankChar(rank: Rank): string {
  const ch = RANK_CHARS[rank - 2];
  if (ch === undefined) throw new Error(`Invalid rank: ${rank}`);
  return ch;
}

export function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
  }
  return deck;
}

export function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

/** Deck minus the given cards. */
export function remainingDeck(exclude: readonly Card[]): Card[] {
  return fullDeck().filter((c) => !exclude.some((e) => sameCard(c, e)));
}
