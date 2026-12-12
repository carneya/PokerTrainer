import type { ArchetypeId, ArchetypeProfile } from './types.ts';

/**
 * The four classic opponent types, laid out on two axes:
 *
 *                 passive            aggressive
 *   tight     rock (tight-passive)   TAG (tight-aggressive)
 *   loose     station (loose-passive) LAG (loose-aggressive)
 *
 * Numbers are tuned with the bot-vs-bot simulation (`npm run sim`, see
 * src/sim/) so each type's measured HUD stats land in the ranges in
 * src/sim/targets.ts. Preflop inputs sit a little above the target VPIP/PFR
 * because facing raises at a real table narrows what a type actually plays.
 */
export const PROFILES: Record<ArchetypeId, ArchetypeProfile> = {
  tag: {
    id: 'tag',
    label: 'Tight-Aggressive',
    description: 'Plays few hands but plays them hard. Raises rather than limps, bets for value, bluffs selectively.',
    preflop: { vpip: 25, pfr: 19, threeBet: 7, continueVsRaise: 14, openSizeBb: 2.5, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.65,
      callMargin: 0,
      betRespect: 0.25,
      valueBetFrequency: 0.9,
      cbetFrequency: 0.5,
      bluffFrequency: 0.23,
      raiseFrequency: 0.45,
      betSizePot: 0.66,
    },
  },
  lag: {
    id: 'lag',
    label: 'Loose-Aggressive',
    description: 'Plays many hands and applies constant pressure. Frequent raises, c-bets and bluffs.',
    preflop: { vpip: 33, pfr: 27, threeBet: 11, continueVsRaise: 22, openSizeBb: 2.5, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.58,
      callMargin: 0,
      betRespect: 0.15,
      valueBetFrequency: 0.9,
      cbetFrequency: 0.75,
      bluffFrequency: 0.6,
      raiseFrequency: 0.25,
      betSizePot: 0.75,
    },
  },
  rock: {
    id: 'rock',
    label: 'Tight-Passive (Rock)',
    description: 'Waits for premium hands, rarely raises, folds to pressure without a strong hand.',
    preflop: { vpip: 12, pfr: 6, threeBet: 2.5, continueVsRaise: 10, openSizeBb: 3, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.77,
      callMargin: 0.1,
      betRespect: 0.45,
      valueBetFrequency: 0.35,
      cbetFrequency: 0.25,
      bluffFrequency: 0.03,
      raiseFrequency: 0.03,
      betSizePot: 0.5,
    },
  },
  station: {
    id: 'station',
    label: 'Loose-Passive (Calling Station)',
    description: 'Plays too many hands and calls too often. Rarely raises or bluffs, hates to fold.',
    preflop: { vpip: 52, pfr: 6, threeBet: 1.5, continueVsRaise: 42, openSizeBb: 3, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.72,
      callMargin: -0.08,
      betRespect: 0.1,
      valueBetFrequency: 0.55,
      cbetFrequency: 0,
      bluffFrequency: 0.06,
      raiseFrequency: 0.15,
      betSizePot: 0.6,
    },
  },
};

/** Range multipliers by seat: tighter early, wider late. Guess, tune later. */
export const POSITION_RANGE_FACTOR = {
  early: 0.7,
  middle: 0.9,
  late: 1.3,
  blinds: 1.0,
} as const;

/**
 * Multiplier on betRespect by street. Equity is measured against random
 * hands, but a bettor's range narrows as the hand goes on, so later-street
 * bets deserve more credit. Tuned with the bot-vs-bot simulation (src/sim/).
 */
export const STREET_RESPECT_FACTOR = {
  preflop: 1,
  flop: 1,
  turn: 2.0,
  river: 2.8,
} as const;
