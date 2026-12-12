import { describe, it, expect } from 'vitest';
import { seededRng } from './cards.ts';
import { Hand } from './game.ts';
import { decisionView, positionOf } from './view.ts';

const hand = (n: number, button = 0) =>
  new Hand({ seats: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, stack: 1000 })), button, smallBlind: 5, bigBlind: 10, rng: seededRng(1) });

describe('positionOf', () => {
  it('labels a 6-max table', () => {
    const h = hand(6, 0); // SB p1, BB p2, UTG p3, MP p4, CO p5, BTN p0
    expect([0, 1, 2, 3, 4, 5].map((s) => positionOf(h, s))).toEqual(['late', 'blinds', 'blinds', 'early', 'middle', 'late']);
  });

  it('labels a 9-handed table', () => {
    const h = hand(9, 0); // UTG p3 .. BTN p0
    expect([3, 4, 5, 6, 7, 8, 0].map((s) => positionOf(h, s))).toEqual(['early', 'early', 'early', 'middle', 'middle', 'late', 'late']);
  });
});

describe('decisionView', () => {
  it('describes the spot for the player to act', () => {
    const h = hand(3, 0);
    h.act({ type: 'raise', amount: 30 });
    const v = decisionView(h); // p1 SB facing a raise
    expect(v).toMatchObject({
      street: 'preflop',
      pot: 45,
      toCall: 25,
      minRaiseTo: 50,
      stack: 995,
      committedThisStreet: 5,
      bigBlind: 10,
      position: 'blinds',
      numActiveOpponents: 2,
      facingRaise: true,
    });
    expect(v.holeCards).toHaveLength(2);
    expect(v.board).toHaveLength(0);
  });

  it('reports no raise when only the blinds are in', () => {
    const v = decisionView(hand(3, 0));
    expect(v.facingRaise).toBe(false);
    expect(v.toCall).toBe(10);
  });

  it('flags the previous street aggressor', () => {
    const h = hand(3, 0);
    h.act({ type: 'raise', amount: 30 }); // p0 raises
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    expect(h.street).toBe('flop');
    expect(decisionView(h).wasPreviousAggressor).toBe(false); // p1 to act
    h.act({ type: 'check' });
    h.act({ type: 'check' });
    expect(h.actingPlayer?.id).toBe('p0');
    expect(decisionView(h).wasPreviousAggressor).toBe(true);
    expect(decisionView(hand(3)).wasPreviousAggressor).toBe(false);
  });
});
