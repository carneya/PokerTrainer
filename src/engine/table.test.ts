import { describe, it, expect } from 'vitest';
import { seededRng } from './cards.ts';
import { Table } from './table.ts';

describe('Table', () => {
  it('moves the button clockwise and carries stacks between hands', () => {
    const t = new Table({ players: [{ id: 'a', stack: 100 }, { id: 'b', stack: 100 }, { id: 'c', stack: 100 }], smallBlind: 5, bigBlind: 10, rng: seededRng(1) });
    const h1 = t.startHand();
    expect(t.button).toBe(0);
    h1.act({ type: 'fold' });
    h1.act({ type: 'fold' }); // c (BB) wins blinds
    const h2 = t.startHand();
    expect(t.handsPlayed).toBe(1);
    expect(t.seats.map((s) => s.stack)).toEqual([100, 95, 105]);
    expect(t.button).toBe(1);
    expect(h2.player('c').committed).toBe(5); // c is now SB
  });

  it('skips busted players and ends when one player is left', () => {
    const t = new Table({ players: [{ id: 'a', stack: 50 }, { id: 'b', stack: 50 }, { id: 'c', stack: 50 }], smallBlind: 5, bigBlind: 10, rng: seededRng(9) });
    let hands = 0;
    while (!t.isOver && hands < 500) {
      const h = t.startHand();
      expect(h.players.every((p) => p.stack + p.totalCommitted > 0)).toBe(true);
      while (!h.isComplete) {
        const l = h.legalActions();
        if (l.canRaise || l.canBet) h.act({ type: l.canBet ? 'bet' : 'raise', amount: l.maxRaiseTo });
        else h.act(l.canCheck ? { type: 'check' } : { type: 'call' });
      }
      hands++;
    }
    expect(t.isOver).toBe(true);
    expect(t.seats.reduce((s, p) => s + p.stack, 0)).toBe(150);
    expect(t.activePlayers).toHaveLength(1);
    expect(() => t.startHand()).toThrow();
  });

  it('refuses to start a new hand mid-hand', () => {
    const t = new Table({ players: [{ id: 'a', stack: 100 }, { id: 'b', stack: 100 }], smallBlind: 5, bigBlind: 10 });
    t.startHand();
    expect(() => t.startHand()).toThrow();
  });
});
