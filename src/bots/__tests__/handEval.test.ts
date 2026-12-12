import { describe, it, expect } from 'vitest';
import { evaluate, handCategory, HAND_CATEGORY } from '../handEval.ts';
import { parseCards } from '../cards.ts';

const score = (s: string) => evaluate(parseCards(s));
const cat = (s: string) => handCategory(score(s));

describe('evaluate', () => {
  it('identifies every category', () => {
    expect(cat('As Ks Qs Js Ts')).toBe(HAND_CATEGORY.straightFlush);
    expect(cat('9c 9d 9h 9s 2c')).toBe(HAND_CATEGORY.quads);
    expect(cat('9c 9d 9h 2s 2c')).toBe(HAND_CATEGORY.fullHouse);
    expect(cat('Ah 9h 7h 4h 2h')).toBe(HAND_CATEGORY.flush);
    expect(cat('5c 6d 7h 8s 9c')).toBe(HAND_CATEGORY.straight);
    expect(cat('Ac 2d 3h 4s 5c')).toBe(HAND_CATEGORY.straight);
    expect(cat('9c 9d 9h Ks 2c')).toBe(HAND_CATEGORY.trips);
    expect(cat('9c 9d Kh Ks 2c')).toBe(HAND_CATEGORY.twoPair);
    expect(cat('9c 9d Kh 3s 2c')).toBe(HAND_CATEGORY.pair);
    expect(cat('Ac 9d Kh 3s 2c')).toBe(HAND_CATEGORY.highCard);
  });

  it('orders kickers and special cases', () => {
    expect(score('Ac Ad Kh 3s 2c')).toBeGreaterThan(score('Ac Ad Qh Js Tc'));
    expect(score('6c 2d 3h 4s 5c')).toBeGreaterThan(score('Ac 2d 3h 4s 5c'));
    expect(score('Kc Kd Kh 2s 2c')).toBeGreaterThan(score('Qc Qd Qh As Ac'));
    expect(score('Ac Kd Qh Js 9c')).toBe(score('Ad Kc Qs Jh 9d'));
  });

  it('picks the best five of seven', () => {
    expect(cat('2h 7d Ah Kh Qh Jh 3c')).toBe(HAND_CATEGORY.flush);
    expect(cat('Th 9d Ah Kh Qh Jh 3c')).toBe(HAND_CATEGORY.straightFlush);
    expect(cat('2h 2d 2c 7s 7d 7h 3c')).toBe(HAND_CATEGORY.fullHouse);
    expect(score('As Kd 7c 7d 2h 3s 9c')).toBeGreaterThan(score('Qs Jd 7c 7d 2h 3s 9c'));
  });
});
