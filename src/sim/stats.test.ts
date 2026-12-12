import { describe, it, expect } from 'vitest';
import { Hand, type Action } from '../engine/game.ts';
import { Deck, parseCards } from '../engine/cards.ts';
import { recordHand, summarize, type StatCounters } from './stats.ts';

/**
 * Three players, button = seat 0 (A), SB = B, BB = C. Cards are dealt one at a
 * time starting left of the button: B, C, A, B, C, A, then burn + flop, etc.
 */
function play(top: string, actions: Action[]): Map<string, StatCounters> {
  const hand = new Hand({
    seats: [
      { id: 'A', stack: 200 },
      { id: 'B', stack: 200 },
      { id: 'C', stack: 200 },
    ],
    button: 0,
    smallBlind: 1,
    bigBlind: 2,
    deck: Deck.stacked(parseCards(top)),
  });
  for (const a of actions) hand.act(a);
  expect(hand.isComplete).toBe(true);
  const byPlayer = new Map<string, StatCounters>();
  recordHand(hand.events, hand.result!, byPlayer);
  return byPlayer;
}

// B: 7c 2d, C: 8h 3s, A: As Ah. Flop Kd 9c 4h, turn 5s, river Jd (burns in between).
const DECK = '7c 8h As 2d 3s Ah 2c Kd 9c 4h 3c 5s 3d Jd';

describe('recordHand', () => {
  it('counts VPIP, PFR, c-bet and fold to c-bet', () => {
    const s = play(DECK, [
      { type: 'raise', amount: 6 }, // A opens
      { type: 'fold' }, // B
      { type: 'call' }, // C defends
      { type: 'check' }, // C checks flop
      { type: 'bet', amount: 8 }, // A c-bets
      { type: 'fold' }, // C folds to c-bet
    ]);
    const a = s.get('A')!;
    const c = s.get('C')!;
    expect(a.vpip).toBe(1);
    expect(a.pfr).toBe(1);
    expect(a.cbetOpp).toBe(1);
    expect(a.cbet).toBe(1);
    expect(c.vpip).toBe(1);
    expect(c.pfr).toBe(0);
    expect(c.threeBetOpp).toBe(1);
    expect(c.foldToCbetOpp).toBe(1);
    expect(c.foldToCbet).toBe(1);
    expect(c.postFolds).toBe(1);
    expect(s.get('B')!.vpip).toBe(0);
    expect(a.sawFlop + c.sawFlop).toBe(2);
    expect(a.showdowns).toBe(0);
    // A wins B's SB (1) + C's 6: net +7. B -1, C -6.
    expect(a.net).toBe(7);
    expect(s.get('B')!.net).toBe(-1);
    expect(c.net).toBe(-6);
  });

  it('counts showdowns, air calls and 3-bets', () => {
    const s = play(DECK, [
      { type: 'raise', amount: 6 }, // A opens
      { type: 'raise', amount: 18 }, // B 3-bets
      { type: 'fold' }, // C
      { type: 'call' }, // A calls
      { type: 'bet', amount: 20 }, // B bets the flop with 7-high (air)
      { type: 'call' }, // A
      { type: 'check' },
      { type: 'check' },
      { type: 'check' },
      { type: 'check' },
    ]);
    const a = s.get('A')!;
    const b = s.get('B')!;
    expect(b.threeBetOpp).toBe(1);
    expect(b.threeBet).toBe(1);
    expect(b.airAggr).toBe(1);
    expect(a.postCalls).toBe(1);
    expect(a.airCalls).toBe(0); // aces are a pair
    expect(a.showdowns).toBe(1);
    expect(a.wonAtShowdown).toBe(1);
    expect(b.showdowns).toBe(1);
    expect(b.wonAtShowdown).toBe(0);
    // B made the last preflop raise, so B (not A) had the c-bet spot.
    expect(b.cbetOpp).toBe(1);
    expect(a.cbetOpp).toBe(0);
    const sum = summarize(b, 2);
    expect(sum.wtsd).toBe(100);
    expect(sum.wsd).toBe(0);
  });
});
