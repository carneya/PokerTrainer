import { describe, it, expect } from 'vitest';
import { estimateEquity } from '../equity.ts';
import { parseCards } from '../cards.ts';
import { mulberry32 } from '../rng.ts';

describe('estimateEquity', () => {
  it('matches known heads-up preflop equities within tolerance', () => {
    // AA vs random ~85%; 72o vs random ~35%.
    expect(estimateEquity(parseCards('As Ad'), [], 1, mulberry32(1), 3000)).toBeGreaterThan(0.81);
    const trash = estimateEquity(parseCards('7c 2d'), [], 1, mulberry32(2), 3000);
    expect(trash).toBeGreaterThan(0.3);
    expect(trash).toBeLessThan(0.4);
  });

  it('is near 1 for the nuts on the river', () => {
    const eq = estimateEquity(parseCards('As Ks'), parseCards('Qs Js Ts 2d 3c'), 3, mulberry32(3));
    expect(eq).toBe(1);
  });

  it('drops as opponents are added', () => {
    const one = estimateEquity(parseCards('Jh Jd'), [], 1, mulberry32(4), 2000);
    const four = estimateEquity(parseCards('Jh Jd'), [], 4, mulberry32(4), 2000);
    expect(four).toBeLessThan(one - 0.2);
  });
});
