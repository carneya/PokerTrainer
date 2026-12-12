import { describe, it, expect } from 'vitest';
import { cardToString, createDeck, parseCards, seededRng, shuffle } from './cards.ts';
import { HandCategory, compareHands, evaluateHand } from './evaluator.ts';

const ev = (s: string) => evaluateHand(parseCards(s));
const cmp = (a: string, b: string) => Math.sign(compareHands(ev(a), ev(b)));

describe('evaluateHand categories', () => {
  it.each([
    ['As Ks Qs Js Ts 2d 3c', HandCategory.StraightFlush],
    ['5h 4h 3h 2h Ah Kd Kc', HandCategory.StraightFlush],
    ['9c 9d 9h 9s 2d 3c 4h', HandCategory.FourOfAKind],
    ['Kc Kd Kh 2s 2d 7c 8h', HandCategory.FullHouse],
    ['Ac Jc 8c 4c 2c Kd Qh', HandCategory.Flush],
    ['9c Td Jh Qs Kd 2c 2h', HandCategory.Straight],
    ['Ac 2d 3h 4s 5d Kc Kh', HandCategory.Straight],
    ['7c 7d 7h As Kd 3c 2h', HandCategory.ThreeOfAKind],
    ['7c 7d 5h 5s Kd 3c 2h', HandCategory.TwoPair],
    ['7c 7d Qh 5s Kd 3c 2h', HandCategory.Pair],
    ['Ac Jd 9h 5s 4d 3c 2h', HandCategory.Straight],
    ['Ac Jd 9h 6s 4d 3c 2h', HandCategory.HighCard],
  ])('%s is category %i', (cards, category) => {
    expect(ev(cards).category).toBe(category);
  });

  it('works with exactly five or six cards', () => {
    expect(ev('As Ks Qs Js Ts').category).toBe(HandCategory.StraightFlush);
    expect(ev('2c 2d 5h 5s 9d 9c').category).toBe(HandCategory.TwoPair);
    expect(() => ev('As Ks Qs Js')).toThrow();
  });

  it('picks the best five cards', () => {
    expect(ev('Kc Kd Kh 2s 2d 7c 7h').cards.map(cardToString).sort()).toEqual(['7c', '7h', 'Kc', 'Kd', 'Kh'].sort());
    expect(ev('6s 5s 4s 3s 2s As 7d').tiebreak).toEqual([6]); // 6-high straight flush beats wheel
    expect(ev('Ac 2d 3h 4s 5d 6c Kh').tiebreak).toEqual([6]);
  });

  it('prefers a straight flush over a bigger flush or straight on the same board', () => {
    expect(ev('8h 7h 6h 5h 4h Ah 9d').category).toBe(HandCategory.StraightFlush);
  });

  it('builds a full house from two sets of trips', () => {
    const h = ev('Qc Qd Qh 8s 8d 8c 2h');
    expect(h.category).toBe(HandCategory.FullHouse);
    expect(h.tiebreak).toEqual([12, 8]);
  });

  it('uses the best kicker with three pairs', () => {
    const h = ev('Ac Ad Kh Ks 2d 2c Qh');
    expect(h.tiebreak).toEqual([14, 13, 12]);
  });
});

describe('compareHands', () => {
  it('orders categories', () => {
    expect(cmp('2c 2d 2h 2s 3d', 'Ac Kc Qc Jc 9c')).toBe(1);
    expect(cmp('Ac Kc Qc Jc 9c', 'Ah Kd Qh Js Td')).toBe(1);
  });

  it('breaks ties with kickers', () => {
    expect(cmp('Ac Ad Kh 5s 3d', 'Ah As Qh Js Td')).toBe(1);
    expect(cmp('Ac Ad Kh 5s 4d', 'Ah As Kd 5c 3h')).toBe(1);
    expect(cmp('9c 9d 4h 4s Ad', '9h 9s 4c 4d Kh')).toBe(1);
    expect(cmp('Ac Jc 8c 4c 3c', 'Ad Jd 8d 4d 2d')).toBe(1);
  });

  it('ranks the wheel as the lowest straight', () => {
    expect(cmp('Ac 2d 3h 4s 5d', '2c 3d 4h 5s 6d')).toBe(-1);
    expect(cmp('Ac 2d 3h 4s 5d', 'Ah Kd Kh Ks 2d')).toBe(1); // straight beats trips
  });

  it('splits identical hands across suits', () => {
    expect(cmp('Ac Kd Qh Js 9d', 'Ad Kc Qs Jh 9c')).toBe(0);
    expect(cmp('As Ks 2c 3d 4h 7s 9c', 'As Kh 2c 3d 4h 7s 9c')).toBe(0);
  });

  it('plays the board when the board is best', () => {
    expect(cmp('2c 3d Ah Kh Qh Jh Th', '9c 9d Ah Kh Qh Jh Th')).toBe(0);
  });

  it('finds the best 5-card subset on 2,000 random 7-card hands', () => {
    const rng = seededRng(99);
    for (let i = 0; i < 2000; i++) {
      const cards = shuffle(createDeck(), rng).slice(0, 7);
      const best = evaluateHand(cards);
      expect(best.cards).toHaveLength(5);
      // The chosen five cards must evaluate to the same score on their own.
      expect(evaluateHand(best.cards).score).toBe(best.score);
      // No 5-card subset may beat the reported best.
      for (let a = 0; a < 7; a++)
        for (let b = a + 1; b < 7; b++) {
          const five = cards.filter((_, k) => k !== a && k !== b);
          expect(evaluateHand(five).score).toBeLessThanOrEqual(best.score);
        }
    }
  });
});
