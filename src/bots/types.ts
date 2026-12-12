/**
 * Shared bot contract. Kept independent of the game engine so bots can be
 * built and tested in isolation; the engine adapts its state into a
 * DecisionView when it is a bot's turn to act.
 */

export type Suit = 'c' | 'd' | 'h' | 's';
/** 2..14, where 11=J, 12=Q, 13=K, 14=A. */
export type Rank = number;
export interface Card {
  rank: Rank;
  suit: Suit;
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type Position = 'early' | 'middle' | 'late' | 'blinds';

/**
 * Bet and raise amounts are "raise to": the bot's total contribution on this
 * street after the action, not the increment.
 */
export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'bet'; amount: number }
  | { type: 'raise'; amount: number };

/** Everything a bot may see when it acts. No opponent hole cards. */
export interface DecisionView {
  holeCards: [Card, Card];
  board: Card[];
  street: Street;
  /** Pot before this decision, including all bets already made this street. */
  pot: number;
  /** Chips needed to call. 0 means the bot can check. */
  toCall: number;
  /** Smallest legal "raise to" amount for this street. */
  minRaiseTo: number;
  /** Chips behind (not yet committed). */
  stack: number;
  /** Chips this bot already put in on this street. */
  committedThisStreet: number;
  bigBlind: number;
  position: Position;
  /** Opponents still in the hand (not folded). */
  numActiveOpponents: number;
  /** Preflop only: true if someone has raised beyond the big blind. */
  facingRaise: boolean;
  /** True if this bot made the last aggressive action on the previous street. */
  wasPreviousAggressor: boolean;
}

/** Source of randomness in [0, 1). Injected so behaviour is reproducible in tests. */
export type Rng = () => number;

export interface Bot {
  readonly name: string;
  readonly archetype: ArchetypeId;
  decide(view: DecisionView, rng: Rng): Action;
}

export type ArchetypeId = 'tag' | 'lag' | 'rock' | 'station';

/**
 * Parameters that define a player type. Percentages are of all 1,326 starting
 * combos. Probabilities are in [0, 1].
 */
export interface ArchetypeProfile {
  id: ArchetypeId;
  label: string;
  description: string;
  preflop: {
    /** Voluntarily put money in pot: top X% of hands played when unopened. */
    vpip: number;
    /** Preflop raise: top X% of hands opened with a raise. Must be <= vpip. */
    pfr: number;
    /** Top X% of hands re-raised when facing a raise. */
    threeBet: number;
    /** Top X% of hands that continue (call or 3-bet) when facing a raise. */
    continueVsRaise: number;
    /** Open raise size in big blinds. */
    openSizeBb: number;
    /** 3-bet size as a multiple of the raise faced. */
    threeBetMultiplier: number;
  };
  postflop: {
    /**
     * Heads-up-equivalent equity vs. random hands at or above which the bot
     * treats its hand as strong enough to bet or raise for value.
     */
    valueThreshold: number;
    /**
     * Added to pot odds to set the calling bar. Negative = calls too light
     * (station); positive = needs extra margin (rock).
     */
    callMargin: number;
    /**
     * How much the bot credits a bet as a sign of strength. Adds
     * betRespect * (bet / pot before the bet) to the equity it needs to call
     * or raise. Corrects for equity being measured against random hands.
     */
    betRespect: number;
    /** Chance of betting a value hand when checked to (rest are slow-played). */
    valueBetFrequency: number;
    /**
     * Chance of betting a non-value hand when checked to as the previous
     * street's aggressor (flop c-bet, turn/river barrel).
     */
    cbetFrequency: number;
    /** Chance of betting a non-value hand when checked to as a non-aggressor (stab/bluff). */
    bluffFrequency: number;
    /** Chance of raising (not just calling) a value hand when facing a bet. */
    raiseFrequency: number;
    /** Bet size as a fraction of the pot. */
    betSizePot: number;
  };
}
