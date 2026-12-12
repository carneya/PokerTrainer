import type { Card } from './cards.ts';
import type { Hand, Street } from './game.ts';

export type Position = 'early' | 'middle' | 'late' | 'blinds';

/** What a player is allowed to see when deciding. Matches the bot contract in src/bots/types.ts. */
export interface DecisionView {
  holeCards: Card[];
  board: Card[];
  street: Street;
  pot: number;
  toCall: number;
  minRaiseTo: number;
  stack: number;
  committedThisStreet: number;
  bigBlind: number;
  position: Position;
  numActiveOpponents: number;
  facingRaise: boolean;
  /** True if this player made the last bet or raise on the previous street (for c-bet decisions). */
  wasPreviousAggressor: boolean;
}

/**
 * Position for a seat: blinds, or early/middle/late among the remaining seats.
 * The button and cutoff are late; the rest split early then middle (early gets the extra seat).
 */
export function positionOf(hand: Hand, seat: number): Position {
  if (seat === hand.smallBlindSeat || seat === hand.bigBlindSeat) return 'blinds';
  const n = hand.players.length;
  const order: number[] = [];
  for (let i = 1; i <= n; i++) {
    const s = (hand.bigBlindSeat + i) % n;
    if (s === hand.smallBlindSeat || s === hand.bigBlindSeat) continue;
    order.push(s); // UTG ... button
  }
  const idx = order.indexOf(seat);
  const fromEnd = order.length - 1 - idx;
  if (fromEnd <= 1) return 'late';
  const rest = order.length - 2;
  return idx < Math.ceil(rest / 2) ? 'early' : 'middle';
}

const PREVIOUS_STREET: Record<Street, Street | undefined> = {
  preflop: undefined,
  flop: 'preflop',
  turn: 'flop',
  river: 'turn',
};

/** Build the view for the player currently to act. */
export function decisionView(hand: Hand): DecisionView {
  const p = hand.actingPlayer;
  if (!p || !hand.street) throw new Error('No player to act');
  const legal = hand.legalActions();
  const street = hand.street;
  const prev = PREVIOUS_STREET[street];
  return {
    holeCards: p.holeCards.slice(),
    board: hand.board.slice(),
    street,
    pot: hand.pot,
    toCall: legal.callAmount,
    minRaiseTo: legal.minRaiseTo,
    stack: p.stack,
    committedThisStreet: p.committed,
    bigBlind: hand.bigBlind,
    position: positionOf(hand, p.seat),
    numActiveOpponents: hand.players.filter((o) => o !== p && !o.folded).length,
    facingRaise: hand.currentBet > (street === 'preflop' ? hand.bigBlind : 0),
    wasPreviousAggressor: prev !== undefined && hand.lastAggressor[prev] === p.id,
  };
}
