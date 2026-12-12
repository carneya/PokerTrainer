import { describe, it, expect } from 'vitest';
import { buildPots, splitPot } from './pots.ts';

const c = (playerId: string, amount: number, folded = false) => ({ playerId, amount, folded });

describe('buildPots', () => {
  it('makes a single pot when everyone put in the same', () => {
    expect(buildPots([c('a', 100), c('b', 100), c('c', 100)])).toEqual([{ amount: 300, eligible: ['a', 'b', 'c'] }]);
  });

  it('keeps folded chips in the pot without making the folder eligible', () => {
    expect(buildPots([c('a', 100), c('b', 100), c('c', 40, true)])).toEqual([{ amount: 240, eligible: ['a', 'b'] }]);
  });

  it('creates side pots for each all-in level', () => {
    expect(buildPots([c('a', 50), c('b', 150), c('c', 300), c('d', 300)])).toEqual([
      { amount: 200, eligible: ['a', 'b', 'c', 'd'] },
      { amount: 300, eligible: ['b', 'c', 'd'] },
      { amount: 300, eligible: ['c', 'd'] },
    ]);
  });

  it('merges levels created only by folded players', () => {
    // c folded after putting in 80; the 50 and 80 levels have the same eligible players.
    expect(buildPots([c('a', 50), c('b', 200), c('c', 80, true), c('d', 200)])).toEqual([
      { amount: 200, eligible: ['a', 'b', 'd'] },
      { amount: 330, eligible: ['b', 'd'] },
    ]);
  });

  it('conserves chips', () => {
    const contribs = [c('a', 13), c('b', 77, true), c('c', 200), c('d', 45), c('e', 200)];
    const total = buildPots(contribs).reduce((s, p) => s + p.amount, 0);
    expect(total).toBe(535);
  });
});

describe('splitPot', () => {
  it('splits evenly', () => {
    expect(Object.fromEntries(splitPot(300, ['a', 'b'], ['a', 'b', 'c']))).toEqual({ a: 150, b: 150 });
  });

  it('gives odd chips to the first winners left of the button', () => {
    const out = splitPot(100, ['a', 'c', 'd'], ['c', 'd', 'a', 'b']);
    expect(Object.fromEntries(out)).toEqual({ a: 33, c: 34, d: 33 });
  });
});
