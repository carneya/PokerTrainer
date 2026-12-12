import { describe, it, expect } from 'vitest';
import { createBot, ParametricBot } from '../bot.ts';
import { PROFILES } from '../profiles.ts';
import { parseCards, fullDeck } from '../cards.ts';
import { mulberry32 } from '../rng.ts';
import type { ArchetypeId, Card, DecisionView } from '../types.ts';

const ARCHETYPES: ArchetypeId[] = ['tag', 'lag', 'rock', 'station'];

function view(overrides: Partial<DecisionView> & { hole: string; boardCards?: string }): DecisionView {
  const { hole, boardCards = '', ...rest } = overrides;
  const board = parseCards(boardCards);
  return {
    holeCards: parseCards(hole) as [Card, Card],
    board,
    street: board.length === 0 ? 'preflop' : board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river',
    pot: 3,
    toCall: 2,
    minRaiseTo: 4,
    stack: 200,
    committedThisStreet: 0,
    bigBlind: 2,
    position: 'middle',
    numActiveOpponents: 1,
    facingRaise: false,
    wasPreviousAggressor: false,
    ...rest,
  };
}

/** All 1,326 starting hands, for measuring range stats. */
function allHands(): [Card, Card][] {
  const deck = fullDeck();
  const hands: [Card, Card][] = [];
  for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) hands.push([deck[i] as Card, deck[j] as Card]);
  return hands;
}

function preflopStats(bot: ParametricBot) {
  const hands = allHands();
  let voluntary = 0;
  let raised = 0;
  for (const h of hands) {
    const a = bot.decide({ ...view({ hole: 'As Ad' }), holeCards: h, position: 'blinds' }, mulberry32(0));
    if (a.type !== 'fold' && a.type !== 'check') voluntary++;
    if (a.type === 'raise') raised++;
  }
  return { vpip: (voluntary / hands.length) * 100, pfr: (raised / hands.length) * 100 };
}

describe('archetype profiles', () => {
  it('keep PFR within VPIP and 3-bet within continue range', () => {
    for (const id of ARCHETYPES) {
      const p = PROFILES[id].preflop;
      expect(p.pfr).toBeLessThanOrEqual(p.vpip);
      expect(p.threeBet).toBeLessThanOrEqual(p.continueVsRaise);
    }
  });

  it('produce unopened VPIP/PFR close to their targets (neutral position)', () => {
    for (const id of ARCHETYPES) {
      const stats = preflopStats(createBot(id));
      const p = PROFILES[id].preflop;
      // Range buckets are discrete hand classes, so allow a few points of slack.
      expect(Math.abs(stats.vpip - p.vpip)).toBeLessThan(4);
      expect(Math.abs(stats.pfr - p.pfr)).toBeLessThan(4);
    }
  });

  it('order the archetypes as expected on looseness and aggression', () => {
    const stat = (id: ArchetypeId) => preflopStats(createBot(id));
    const s = { rock: stat('rock'), tag: stat('tag'), lag: stat('lag'), station: stat('station') };
    expect(s.rock.vpip).toBeLessThan(s.tag.vpip);
    expect(s.tag.vpip).toBeLessThan(s.lag.vpip);
    expect(s.lag.vpip).toBeLessThan(s.station.vpip);
    expect(s.lag.pfr).toBeGreaterThan(s.tag.pfr);
    expect(s.tag.pfr).toBeGreaterThan(s.station.pfr);
    expect(s.station.pfr / s.station.vpip).toBeLessThan(0.2);
  });
});

describe('preflop decisions', () => {
  it('every archetype raises aces and folds 72o to a raise', () => {
    for (const id of ARCHETYPES) {
      const bot = createBot(id);
      expect(bot.decide(view({ hole: 'As Ad' }), mulberry32(1)).type).toBe('raise');
      const vsRaise = view({ hole: '7c 2d', facingRaise: true, toCall: 6, minRaiseTo: 14 });
      expect(bot.decide(vsRaise, mulberry32(1)).type).toBe('fold');
    }
  });

  it('checks the big blind instead of folding when unraised', () => {
    const a = createBot('rock').decide(view({ hole: '7c 2d', toCall: 0, committedThisStreet: 2, position: 'blinds' }), mulberry32(1));
    expect(a.type).toBe('check');
  });

  it('station limps hands that TAG folds', () => {
    const v = view({ hole: 'Tc 8d', position: 'middle' });
    expect(createBot('station').decide(v, mulberry32(1)).type).toBe('call');
    expect(createBot('tag').decide(v, mulberry32(1)).type).toBe('fold');
  });

  it('opens to the profile size and 3-bets by the multiplier', () => {
    const open = createBot('tag').decide(view({ hole: 'As Ad' }), mulberry32(1));
    expect(open).toEqual({ type: 'raise', amount: 5 });
    const threeBet = createBot('tag').decide(
      view({ hole: 'As Ad', facingRaise: true, toCall: 6, minRaiseTo: 10 }),
      mulberry32(1),
    );
    expect(threeBet).toEqual({ type: 'raise', amount: 18 });
  });

  it('clamps raises to all-in and calls when the call is already all-in', () => {
    const short = createBot('lag').decide(view({ hole: 'As Ad', stack: 4 }), mulberry32(1));
    expect(short).toEqual({ type: 'raise', amount: 4 });
    const covered = createBot('lag').decide(
      view({ hole: 'As Ad', facingRaise: true, toCall: 50, stack: 30, minRaiseTo: 100 }),
      mulberry32(1),
    );
    expect(covered.type).toBe('call');
  });
});

describe('postflop tendencies', () => {
  // Air facing a pot-sized bet on a dry board; frequency over many seeds.
  function foldRate(id: ArchetypeId, hole: string, board: string, toCall: number, pot: number): number {
    const bot = new ParametricBot(PROFILES[id], undefined, 150);
    let folds = 0;
    const n = 60;
    for (let seed = 0; seed < n; seed++) {
      const a = bot.decide(view({ hole, boardCards: board, toCall, pot, minRaiseTo: toCall * 2 }), mulberry32(seed));
      if (a.type === 'fold') folds++;
    }
    return folds / n;
  }

  function betRate(id: ArchetypeId, hole: string, board: string, aggressor: boolean): number {
    const bot = new ParametricBot(PROFILES[id], undefined, 150);
    let bets = 0;
    const n = 200;
    for (let seed = 0; seed < n; seed++) {
      const v = view({ hole, boardCards: board, toCall: 0, pot: 10, minRaiseTo: 2, wasPreviousAggressor: aggressor });
      if (bot.decide(v, mulberry32(seed)).type === 'bet') bets++;
    }
    return bets / n;
  }

  it('station calls a half-pot bet with bottom pair; rock usually folds it', () => {
    // Bottom pair, weak kicker, facing a half-pot bet (pot odds 25%).
    expect(foldRate('station', '2c 7d', 'Kh 9s 2d', 5, 15)).toBe(0);
    // Equity is sampled, so the rock sits near its threshold; it should fold most of the time.
    expect(foldRate('rock', '2c 7d', 'Kh 9s 2d', 5, 15)).toBeGreaterThan(0.6);
  });

  it('everyone folds pure air to a big river bet', () => {
    for (const id of ARCHETYPES) expect(foldRate(id, '4c 3d', 'Kh Qs 9d 8c Jh', 20, 20)).toBe(1);
  });

  it('aggressive types c-bet and bluff more than passive ones', () => {
    const lag = betRate('lag', '4c 3d', 'Kh Qs 9d', true);
    const tag = betRate('tag', '4c 3d', 'Kh Qs 9d', true);
    const rock = betRate('rock', '4c 3d', 'Kh Qs 9d', true);
    const station = betRate('station', '4c 3d', 'Kh Qs 9d', true);
    expect(lag).toBeGreaterThan(tag);
    expect(tag).toBeGreaterThan(rock);
    expect(rock).toBeGreaterThan(station - 0.05);
    expect(betRate('lag', '4c 3d', 'Kh Qs 9d', false)).toBeGreaterThan(betRate('rock', '4c 3d', 'Kh Qs 9d', false));
  });

  it('aggressive types value-bet strong hands more often', () => {
    expect(betRate('tag', 'Kc Kd', 'Kh 7s 2d', false)).toBeGreaterThan(betRate('station', 'Kc Kd', 'Kh 7s 2d', false) + 0.3);
  });

  it('always returns a legal action shape', () => {
    for (const id of ARCHETYPES) {
      const bot = new ParametricBot(PROFILES[id], undefined, 100);
      for (let seed = 0; seed < 50; seed++) {
        const a = bot.decide(view({ hole: 'Ah Th', boardCards: 'Ad 7h 3h', toCall: 6, pot: 12, minRaiseTo: 12 }), mulberry32(seed));
        if (a.type === 'raise' || a.type === 'bet') {
          expect(a.amount).toBeGreaterThanOrEqual(12);
          expect(a.amount).toBeLessThanOrEqual(200);
        }
      }
    }
  });
});
