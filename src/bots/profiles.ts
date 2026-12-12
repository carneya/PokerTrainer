import type { ArchetypeId, ArchetypeProfile } from './types.ts';

/**
 * The four classic opponent types, laid out on two axes:
 *
 *                 passive            aggressive
 *   tight     rock (tight-passive)   TAG (tight-aggressive)
 *   loose     station (loose-passive) LAG (loose-aggressive)
 *
 * Preflop numbers are anchored on commonly quoted 6-max HUD stats
 * (VPIP / PFR / 3-bet). Postflop numbers are first-pass tuning guesses and
 * should be revisited once bots play against each other in simulation.
 */
export const PROFILES: Record<ArchetypeId, ArchetypeProfile> = {
  tag: {
    id: 'tag',
    label: 'Tight-Aggressive',
    description: 'Plays few hands but plays them hard. Raises rather than limps, bets for value, bluffs selectively.',
    preflop: { vpip: 20, pfr: 16, threeBet: 6, continueVsRaise: 14, openSizeBb: 2.5, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.65,
      callMargin: 0,
      betRespect: 0.35,
      valueBetFrequency: 0.85,
      cbetFrequency: 0.65,
      bluffFrequency: 0.12,
      raiseFrequency: 0.5,
      betSizePot: 0.66,
    },
  },
  lag: {
    id: 'lag',
    label: 'Loose-Aggressive',
    description: 'Plays many hands and applies constant pressure. Frequent raises, c-bets and bluffs.',
    preflop: { vpip: 32, pfr: 26, threeBet: 11, continueVsRaise: 22, openSizeBb: 2.5, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.58,
      callMargin: -0.03,
      betRespect: 0.25,
      valueBetFrequency: 0.9,
      cbetFrequency: 0.8,
      bluffFrequency: 0.3,
      raiseFrequency: 0.6,
      betSizePot: 0.75,
    },
  },
  rock: {
    id: 'rock',
    label: 'Tight-Passive (Rock)',
    description: 'Waits for premium hands, rarely raises, folds to pressure without a strong hand.',
    preflop: { vpip: 12, pfr: 5, threeBet: 2.5, continueVsRaise: 8, openSizeBb: 3, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.75,
      callMargin: 0.08,
      betRespect: 0.5,
      valueBetFrequency: 0.55,
      cbetFrequency: 0.35,
      bluffFrequency: 0.02,
      raiseFrequency: 0.15,
      betSizePot: 0.5,
    },
  },
  station: {
    id: 'station',
    label: 'Loose-Passive (Calling Station)',
    description: 'Plays too many hands and calls too often. Rarely raises or bluffs, hates to fold.',
    preflop: { vpip: 45, pfr: 6, threeBet: 1.5, continueVsRaise: 35, openSizeBb: 3, threeBetMultiplier: 3 },
    postflop: {
      valueThreshold: 0.8,
      callMargin: -0.15,
      betRespect: 0.05,
      valueBetFrequency: 0.4,
      cbetFrequency: 0.25,
      bluffFrequency: 0.03,
      raiseFrequency: 0.1,
      betSizePot: 0.5,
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
