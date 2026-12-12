import { describe, it, expect } from 'vitest';
import { preflopPercentile, handKey } from '../preflop.ts';
import { parseCards } from '../cards.ts';
import type { Card } from '../types.ts';

const hand = (s: string) => parseCards(s) as [Card, Card];
const pct = (s: string) => preflopPercentile(hand(s));

describe('preflop ranking', () => {
  it('normalises hand keys', () => {
    expect(handKey(hand('Kd As'))).toBe('AKo');
    expect(handKey(hand('7h 8h'))).toBe('87s');
    expect(handKey(hand('Tc Td'))).toBe('TT');
  });

  it('ranks premiums at the top and trash at the bottom', () => {
    expect(pct('As Ad')).toBeLessThan(1);
    expect(pct('Ks Kd')).toBeLessThan(2);
    expect(pct('As Ks')).toBeLessThan(5);
    expect(pct('7c 2d')).toBeGreaterThan(95);
  });

  it('prefers suited over offsuit and connected over gapped', () => {
    expect(pct('Ah Kh')).toBeLessThan(pct('Ah Kd'));
    expect(pct('9h 8h')).toBeLessThan(pct('9h 5h'));
  });

  it('puts the worst hands in the last few percent', () => {
    expect(pct('7c 2d')).toBeGreaterThan(98);
  });
});
