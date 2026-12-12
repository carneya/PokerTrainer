import { describe, it, expect } from 'vitest';
import { Deck, cardToString, parseCard, parseCards, seededRng, type Card } from './cards.ts';
import { HandCategory } from './evaluator.ts';
import { Hand, type Action, type HandConfig } from './game.ts';

/**
 * Build a deck that deals `holes[seat]` to each seat and then `board` (5 cards), with burns.
 * Deal order is one card at a time starting left of the button.
 */
function riggedDeck(button: number, holes: string[], board: string): Deck {
  const n = holes.length;
  const hc = holes.map(parseCards);
  const top: Card[] = [];
  for (let r = 0; r < 2; r++) for (let i = 1; i <= n; i++) top.push(hc[(button + i) % n]![r]!);
  const b = parseCards(board);
  const used = new Set([...top, ...b].map(cardToString));
  const burns = ['2c', '2d', '2h', '2s', '3c', '3d', '3h', '3s'].filter((x) => !used.has(x)).slice(0, 3).map(parseCard);
  top.push(burns[0]!, b[0]!, b[1]!, b[2]!, burns[1]!, b[3]!, burns[2]!, b[4]!);
  return Deck.stacked(top, seededRng(1));
}

function newHand(stacks: number[], opts: Partial<HandConfig> & { holes?: string[]; board?: string } = {}): Hand {
  const button = opts.button ?? 0;
  return new Hand({
    seats: stacks.map((stack, i) => ({ id: `p${i}`, stack })),
    button,
    smallBlind: opts.smallBlind ?? 5,
    bigBlind: opts.bigBlind ?? 10,
    ante: opts.ante,
    deck: opts.holes ? riggedDeck(button, opts.holes, opts.board ?? 'Kd 8s 4c 2h 7d') : undefined,
    rng: seededRng(5),
  });
}

const fold: Action = { type: 'fold' };
const check: Action = { type: 'check' };
const call: Action = { type: 'call' };
const bet = (amount: number): Action => ({ type: 'bet', amount });
const raise = (amount: number): Action => ({ type: 'raise', amount });

function play(hand: Hand, ...actions: Action[]): void {
  for (const a of actions) hand.act(a);
}

function totalChips(hand: Hand): number {
  return hand.players.reduce((s, p) => s + p.stack, 0) + (hand.isComplete ? 0 : hand.pot);
}

describe('hand setup', () => {
  it('posts blinds left of the button and deals two cards each', () => {
    const h = newHand([1000, 1000, 1000, 1000], { button: 0 });
    expect(h.player('p1').committed).toBe(5);
    expect(h.player('p2').committed).toBe(10);
    expect(h.pot).toBe(15);
    expect(h.players.every((p) => p.holeCards.length === 2)).toBe(true);
    expect(h.actingPlayer?.id).toBe('p3'); // UTG
    expect(h.street).toBe('preflop');
  });

  it('heads-up: button posts the small blind and acts first preflop, last postflop', () => {
    const h = newHand([1000, 1000], { button: 0 });
    expect(h.player('p0').committed).toBe(5);
    expect(h.player('p1').committed).toBe(10);
    expect(h.actingPlayer?.id).toBe('p0');
    play(h, call, check);
    expect(h.street).toBe('flop');
    expect(h.actingPlayer?.id).toBe('p1');
  });

  it('collects antes as dead money', () => {
    const h = newHand([1000, 1000, 1000], { ante: 2 });
    expect(h.pot).toBe(21);
    expect(h.player('p0').stack).toBe(998);
    expect(h.player('p0').committed).toBe(0);
  });

  it('deals hole cards from a rigged deck in seat order', () => {
    const h = newHand([1000, 1000, 1000], { button: 2, holes: ['As Ad', 'Ks Kd', 'Qs Qd'], board: '2c 7h 9s Jd 3c' });
    expect(h.players.map((p) => p.holeCards.map(cardToString).join(' '))).toEqual(['As Ad', 'Ks Kd', 'Qs Qd']);
  });

  it('rejects bad configs', () => {
    expect(() => newHand([1000])).toThrow();
    expect(() => newHand([1000, 0])).toThrow();
    expect(() => newHand([1000, 1000], { button: 5 })).toThrow();
  });
});

describe('betting rounds', () => {
  it('gives the big blind the option when the pot is limped', () => {
    const h = newHand([1000, 1000, 1000]);
    play(h, call, call); // button calls, SB completes
    expect(h.actingPlayer?.id).toBe('p2');
    expect(h.legalActions()).toMatchObject({ canCheck: true, canRaise: true, minRaiseTo: 20 });
    h.act(check);
    expect(h.street).toBe('flop');
    expect(h.board).toHaveLength(3);
    expect(h.actingPlayer?.id).toBe('p1'); // first left of button
  });

  it('reopens action after a raise', () => {
    const h = newHand([1000, 1000, 1000]);
    play(h, call, call, raise(40));
    expect(h.actingPlayer?.id).toBe('p0');
    expect(h.legalActions().callAmount).toBe(30);
    play(h, call, call);
    expect(h.street).toBe('flop');
    expect(h.pot).toBe(120);
  });

  it('enforces the minimum raise as the size of the last full raise', () => {
    const h = newHand([1000, 1000, 1000]);
    h.act(raise(30)); // raise of 20
    expect(h.legalActions().minRaiseTo).toBe(50);
    expect(() => h.act(raise(45))).toThrow(/min is 50/);
    h.act(raise(80)); // raise of 50
    expect(h.legalActions().minRaiseTo).toBe(130);
  });

  it('uses the big blind as the minimum bet postflop', () => {
    const h = newHand([1000, 1000]);
    play(h, call, check);
    expect(h.legalActions()).toMatchObject({ canBet: true, canRaise: false, minRaiseTo: 10, maxRaiseTo: 990 });
    expect(() => h.act(bet(5))).toThrow();
    h.act(bet(25));
    expect(h.legalActions()).toMatchObject({ canRaise: true, minRaiseTo: 50, callAmount: 25 });
  });

  it('rejects out-of-turn style illegal actions', () => {
    const h = newHand([1000, 1000, 1000]);
    expect(() => h.act(check)).toThrow();
    expect(() => h.act(bet(30))).toThrow(); // must raise, not bet, facing the blind
    expect(() => h.act(raise(5000))).toThrow();
    play(h, call, call, check);
    expect(() => h.act(fold)).toThrow(); // checking is free
    expect(() => h.act(call)).toThrow();
  });

  it('plays a full hand to showdown and awards the pot', () => {
    const h = newHand([1000, 1000, 1000], {
      holes: ['As Ah', 'Kc Qd', '9h 9d'],
      board: 'Ad 7c 2s 5h Jd',
    });
    play(h, call, call, check); // preflop
    play(h, check, bet(20), call, call); // flop
    play(h, check, check, check); // turn
    play(h, check, check, check); // river
    expect(h.isComplete).toBe(true);
    const r = h.result!;
    expect(r.wentToShowdown).toBe(true);
    expect(r.pots).toHaveLength(1);
    expect(r.pots[0]!.winners).toEqual(['p0']);
    expect(r.pots[0]!.winningHand?.category).toBe(HandCategory.ThreeOfAKind);
    expect(r.finalStacks).toEqual({ p0: 1060, p1: 970, p2: 970 });
  });

  it('ends without showdown when everyone folds, returning the uncalled bet', () => {
    const h = newHand([1000, 1000, 1000]);
    play(h, raise(30), fold, fold);
    expect(h.isComplete).toBe(true);
    expect(h.result!.wentToShowdown).toBe(false);
    expect(h.result!.finalStacks).toEqual({ p0: 1015, p1: 995, p2: 990 });
    expect(h.events.some((e) => e.type === 'uncalled-return' && e.amount === 20)).toBe(true);
    expect(h.events.some((e) => e.type === 'showdown')).toBe(false);
  });

  it('walks the big blind when everyone folds preflop', () => {
    const h = newHand([1000, 1000, 1000]);
    play(h, fold, fold);
    expect(h.result!.finalStacks).toEqual({ p0: 1000, p1: 995, p2: 1005 });
  });

  it('records an event log of the hand', () => {
    const h = newHand([1000, 1000]);
    play(h, call, check, check, check, check, check, check, check);
    const types = h.events.map((e) => e.type);
    expect(types.filter((t) => t === 'board')).toHaveLength(3);
    expect(types.filter((t) => t === 'action')).toHaveLength(8);
    expect(types.at(-1)).toBe('award');
  });
});

describe('all-ins and side pots', () => {
  it('runs out the board when everyone is all-in', () => {
    const h = newHand([100, 100], { holes: ['As Ad', 'Ks Kd'], board: '2c 7h 9s Jd 3c' });
    play(h, raise(100), call);
    expect(h.isComplete).toBe(true);
    expect(h.board).toHaveLength(5);
    expect(h.result!.finalStacks).toEqual({ p0: 200, p1: 0 });
  });

  it('builds a side pot when a short stack is all-in', () => {
    // p0 button 1000, p1 SB 50, p2 BB 1000
    const h = newHand([1000, 50, 1000], {
      holes: ['Ks Kd', 'As Ad', 'Qs Qd'],
      board: '2c 7h 9s Jd 3c',
    });
    play(h, raise(200), call, call); // p1 calls all-in for 50 total, p2 calls 200
    expect(h.street).toBe('flop');
    play(h, check, check, check, check, check, check);
    const r = h.result!;
    expect(r.pots.map((p) => p.amount)).toEqual([150, 300]);
    expect(r.pots[0]!.winners).toEqual(['p1']);
    expect(r.pots[1]!.winners).toEqual(['p0']);
    expect(r.finalStacks).toEqual({ p0: 1100, p1: 150, p2: 800 });
  });

  it('awards the main pot to the short stack and side pot to the best of the rest', () => {
    const h = newHand([300, 100, 300, 300], {
      button: 0,
      holes: ['Ts Td', 'As Ad', '9s 9d', '8s 8d'],
      board: '2c 7h Ks Jd 3c',
    });
    // UTG p3 raises to 100, p0 calls, p1 (SB, 100 stack) calls all-in, p2 calls
    play(h, raise(100), call, call, call);
    expect(h.player('p1').allIn).toBe(true);
    play(h, bet(200), call, fold); // flop: p2 shoves 200, p3 calls, p0 folds
    expect(h.isComplete).toBe(true);
    const r = h.result!;
    expect(r.pots.map((p) => p.amount)).toEqual([400, 400]);
    expect(r.pots[0]!.winners).toEqual(['p1']);
    expect(r.pots[1]!.eligible.sort()).toEqual(['p2', 'p3']);
    expect(r.pots[1]!.winners).toEqual(['p2']);
    expect(r.finalStacks).toEqual({ p0: 200, p1: 400, p2: 400, p3: 0 });
  });

  it('does not reopen raising after a short all-in raise', () => {
    // p0 button, p1 SB, p2 BB short with 135 total
    const h = newHand([1000, 1000, 135]);
    play(h, call, call, check); // limped pot; p2 has 125 left
    play(h, bet(100), call); // p1 bets 100, p2 calls... p2 has 25 left
    expect(h.player('p2').stack).toBe(25);
    play(h, call); // p0 calls
    expect(h.street).toBe('turn');
    play(h, bet(20), raise(25), call); // p2 shove of 25 is not a full raise; p0 calls
    expect(h.actingPlayer?.id).toBe('p1');
    const legal = h.legalActions();
    expect(legal.canRaise).toBe(false);
    expect(legal.callAmount).toBe(5);
    h.act(call);
    expect(h.street).toBe('river');
  });

  it('lets a player raise who had not yet acted when facing a short all-in', () => {
    const h = newHand([1000, 1000, 1000, 45]);
    // p3 UTG short shoves 45 (a full raise of 35 over 10, it counts as full)
    h.act(raise(45));
    expect(h.legalActions().minRaiseTo).toBe(80);
    h.act(call); // p0
    h.act(raise(200)); // p1 SB re-raises
    expect(h.legalActions().minRaiseTo).toBe(355);
  });

  it('caps calls at the remaining stack', () => {
    const h = newHand([1000, 1000, 60]);
    play(h, raise(300), fold);
    expect(h.legalActions().callAmount).toBe(50);
    h.act(call);
    expect(h.isComplete).toBe(true);
    expect(h.events.some((e) => e.type === 'uncalled-return' && e.playerId === 'p0' && e.amount === 240)).toBe(true);
  });

  it('allows an all-in for less than the minimum bet', () => {
    const h = newHand([1000, 1000, 15]);
    play(h, call, call, check);
    // p2 has 5 left; flop goes p1, p2, p0
    play(h, check);
    expect(h.legalActions()).toMatchObject({ canBet: true, minRaiseTo: 5, maxRaiseTo: 5 });
    h.act(bet(5));
    expect(h.player('p2').allIn).toBe(true);
    expect(h.legalActions()).toMatchObject({ callAmount: 5, canRaise: true, minRaiseTo: 15 });
  });

  it('splits a tied pot and gives the odd chip left of the button', () => {
    // Antes make the pot odd: 3 + 10 + 10 = 23. p1 and p2 both play the royal flush on board.
    const h = newHand([100, 100, 100], {
      button: 0,
      ante: 1,
      holes: ['2c 3d', '4c 5d', '6c 7d'],
      board: 'As Ks Qs Js Ts',
    });
    play(h, fold, call, check); // preflop: button folds, SB completes, BB checks
    play(h, check, check, check, check, check, check);
    const r = h.result!;
    expect(r.pots).toEqual([expect.objectContaining({ amount: 23, winners: ['p1', 'p2'] })]);
    // p1 is first left of the button, so p1 takes the odd chip
    expect(r.payouts).toEqual({ p0: 0, p1: 12, p2: 11 });
    expect(r.finalStacks).toEqual({ p0: 99, p1: 101, p2: 100 });
  });
});

describe('chip conservation', () => {
  it('never creates or destroys chips across random legal play', () => {
    const rng = seededRng(2024);
    for (let game = 0; game < 300; game++) {
      const n = 2 + Math.floor(rng() * 7);
      const stacks = Array.from({ length: n }, () => 1 + Math.floor(rng() * 400));
      const start = stacks.reduce((a, b) => a + b, 0);
      const h = new Hand({
        seats: stacks.map((stack, i) => ({ id: `p${i}`, stack })),
        button: Math.floor(rng() * n),
        smallBlind: 5,
        bigBlind: 10,
        ante: rng() < 0.3 ? 1 : 0,
        rng,
      });
      let guard = 0;
      while (!h.isComplete) {
        expect(totalChips(h)).toBe(start);
        const l = h.legalActions();
        const roll = rng();
        if ((l.canBet || l.canRaise) && roll < 0.3) {
          const to = l.minRaiseTo + Math.floor(rng() * (l.maxRaiseTo - l.minRaiseTo + 1));
          h.act({ type: l.canBet ? 'bet' : 'raise', amount: to });
        } else if (l.canFold && roll < 0.45) h.act(fold);
        else h.act(l.canCheck ? check : call);
        if (++guard > 500) throw new Error('hand did not terminate');
      }
      const end = Object.values(h.result!.finalStacks).reduce((a, b) => a + b, 0);
      expect(end).toBe(start);
      const payoutTotal = Object.values(h.result!.payouts).reduce((a, b) => a + b, 0);
      expect(payoutTotal).toBe(h.result!.pots.reduce((s, p) => s + p.amount, 0));
      expect(h.players.every((p) => p.stack >= 0)).toBe(true);
    }
  });
});
