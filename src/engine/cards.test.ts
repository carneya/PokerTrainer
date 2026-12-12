import { describe, it, expect } from 'vitest';
import { Deck, cardToString, createDeck, parseCard, parseCards, seededRng, shuffle } from './cards.ts';

describe('cards', () => {
  it('parses and prints cards', () => {
    expect(parseCard('As')).toEqual({ rank: 14, suit: 's' });
    expect(parseCard('Td')).toEqual({ rank: 10, suit: 'd' });
    expect(parseCard('2c')).toEqual({ rank: 2, suit: 'c' });
    expect(cardToString(parseCard('qh'))).toBe('Qh');
    expect(parseCards('Ah Kh  7c').map(cardToString)).toEqual(['Ah', 'Kh', '7c']);
  });

  it('rejects malformed cards', () => {
    expect(() => parseCard('1s')).toThrow();
    expect(() => parseCard('Ax')).toThrow();
    expect(() => parseCard('10s')).toThrow();
  });

  it('builds a full deck of 52 unique cards', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map(cardToString)).size).toBe(52);
  });

  it('shuffles deterministically with a seeded rng and keeps every card', () => {
    const a = shuffle(createDeck(), seededRng(42)).map(cardToString);
    const b = shuffle(createDeck(), seededRng(42)).map(cardToString);
    const c = shuffle(createDeck(), seededRng(7)).map(cardToString);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect([...a].sort()).toEqual(createDeck().map(cardToString).sort());
  });

  it('does not mutate the input when shuffling', () => {
    const deck = createDeck();
    const before = deck.map(cardToString);
    shuffle(deck, seededRng(1));
    expect(deck.map(cardToString)).toEqual(before);
  });

  it('deals from the top and tracks remaining cards', () => {
    const deck = new Deck(seededRng(3));
    const first = deck.deal(2);
    expect(first).toHaveLength(2);
    expect(deck.remaining).toBe(50);
    deck.deal(50);
    expect(() => deck.deal(1)).toThrow();
  });

  it('stacks chosen cards on top', () => {
    const deck = Deck.stacked(parseCards('As Ks Qs'), seededRng(1));
    expect(deck.deal(3).map(cardToString)).toEqual(['As', 'Ks', 'Qs']);
    expect(deck.remaining).toBe(49);
    expect(() => Deck.stacked(parseCards('As As'))).toThrow();
  });
});
