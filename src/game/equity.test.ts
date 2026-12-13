import { describe, expect, it } from 'vitest';
import { parseCards, seededRng } from '../engine/index.ts';
import { EquityEstimator, calculateEquity, potOddsToCall } from './equity.ts';

const eq = (hole: string, board: string, opps: number, n = 20_000, seed = 1) =>
  calculateEquity(parseCards(hole), parseCards(board), opps, n, seededRng(seed));

describe('calculateEquity', () => {
  it('matches published preflop equities vs one random hand', () => {
    // Reference values: AA 85.2%, AKs 67.0%, 72o 34.6%.
    expect(eq('As Ad', '', 1).equity).toBeCloseTo(0.852, 1);
    expect(Math.abs(eq('As Ks', '', 1).equity - 0.67)).toBeLessThan(0.015);
    expect(Math.abs(eq('7c 2d', '', 1).equity - 0.346)).toBeLessThan(0.015);
  });

  it('falls as opponents are added (AA vs 5 random is about 49%)', () => {
    const r = eq('As Ad', '', 5);
    expect(Math.abs(r.equity - 0.49)).toBeLessThan(0.02);
  });

  it('splits win, tie and equity consistently', () => {
    const r = eq('Ah Kh', 'Qh 7h 2c', 2, 5_000);
    expect(r.samples).toBe(5_000);
    expect(r.win + r.tie).toBeLessThanOrEqual(1);
    expect(r.equity).toBeGreaterThanOrEqual(r.win);
    expect(r.equity).toBeLessThanOrEqual(r.win + r.tie);
    expect(r.exact).toBe(false);
  });

  it('is deterministic with a seeded rng', () => {
    expect(eq('Tc 9c', '8c 7d 2s', 3, 3_000, 42)).toEqual(eq('Tc 9c', '8c 7d 2s', 3, 3_000, 42));
  });

  it('enumerates a heads-up river exactly', () => {
    const nuts = eq('As Ks', 'Qs Js Ts 2d 3c', 1);
    expect(nuts).toEqual({ equity: 1, win: 1, tie: 0, samples: 990, exact: true });

    // Board plays: every holding splits.
    const board = eq('2c 3d', 'Ah Kh Qh Jh Th', 1);
    expect(board).toMatchObject({ equity: 0.5, win: 0, tie: 1, exact: true });
  });

  it('agrees with exact enumeration on the turn', () => {
    // Exact turn equity = average of the exact river equities over every river card.
    const hole = parseCards('Kd Qc');
    const turn = parseCards('Ks 8h 4d 2c');
    const used = [...hole, ...turn].map((c) => `${c.rank}${c.suit}`);
    let total = 0;
    let rivers = 0;
    for (const suit of ['c', 'd', 'h', 's']) {
      for (let rank = 2; rank <= 14; rank++) {
        if (used.includes(`${rank}${suit}`)) continue;
        const river = [...turn, { rank, suit } as (typeof turn)[number]];
        total += calculateEquity(hole, river, 1).equity;
        rivers++;
      }
    }
    expect(rivers).toBe(46);
    const sampled = eq('Kd Qc', 'Ks 8h 4d 2c', 1, 20_000, 7);
    expect(Math.abs(sampled.equity - total / rivers)).toBeLessThan(0.01);
  });

  it('accumulates across chunks', () => {
    const est = new EquityEstimator(parseCards('Qs Qd'), [], 2, seededRng(3));
    est.run(1_000);
    expect(est.run(1_000).samples).toBe(2_000);
  });

  it('rejects bad input', () => {
    expect(() => eq('As', '', 1)).toThrow();
    expect(() => eq('As Kd', 'Qc Jc', 1)).toThrow();
    expect(() => eq('As Kd', 'As 7c 2d', 1)).toThrow(/Duplicate/);
    expect(() => eq('As Kd', '', 0)).toThrow();
  });
});

describe('potOddsToCall', () => {
  it('is call over the pot after calling', () => {
    // Pot 100 including a 50 bet: call 50 into a final pot of 150 -> need 1/3.
    expect(potOddsToCall(100, 50)).toBeCloseTo(1 / 3);
    expect(potOddsToCall(150, 50)).toBe(0.25);
    expect(potOddsToCall(30, 0)).toBe(0);
  });
});
