import { Deck, type Card, type Rng } from './cards.ts';
import { evaluateHand, type HandValue } from './evaluator.ts';
import { buildPots, splitPot, type Pot } from './pots.ts';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type Phase = Street | 'complete';

/** `amount` on bet/raise is the total the player will have in front of them this street ("raise to"). */
export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'bet'; amount: number }
  | { type: 'raise'; amount: number };

export interface SeatSetup {
  id: string;
  stack: number;
}

export interface HandConfig {
  /** Players in clockwise seat order. All must have chips. */
  seats: readonly SeatSetup[];
  /** Index into `seats` of the dealer button. */
  button: number;
  smallBlind: number;
  bigBlind: number;
  ante?: number;
  rng?: Rng;
  /** Supply a prepared deck (e.g. Deck.stacked) for scripted scenarios. */
  deck?: Deck;
}

export interface PlayerState {
  readonly id: string;
  readonly seat: number;
  stack: number;
  holeCards: Card[];
  /** Chips put in on the current street. */
  committed: number;
  /** Chips put in during the whole hand. */
  totalCommitted: number;
  folded: boolean;
  allIn: boolean;
  hasActed: boolean;
  /** The bet level this player last acted against; used to decide if a short all-in reopens raising. */
  actedAtBet: number;
}

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  /** Chips needed to call (capped at stack). 0 if checking is allowed. */
  callAmount: number;
  /** Whether the player may bet (no bet yet) or raise (facing a bet). */
  canBet: boolean;
  canRaise: boolean;
  /** Smallest legal bet/raise-to total. If the stack is short of this, it equals maxRaiseTo (all-in). */
  minRaiseTo: number;
  /** Largest legal bet/raise-to total: the player's whole stack. */
  maxRaiseTo: number;
}

export type HandEvent =
  | { type: 'ante'; playerId: string; amount: number }
  | { type: 'blind'; playerId: string; blind: 'small' | 'big'; amount: number }
  | { type: 'deal-hole'; playerId: string; cards: Card[] }
  | { type: 'action'; playerId: string; street: Street; action: Action; amountAdded: number; allIn: boolean }
  | { type: 'uncalled-return'; playerId: string; amount: number }
  | { type: 'board'; street: Exclude<Street, 'preflop'>; cards: Card[] }
  | { type: 'showdown'; playerId: string; hand: HandValue }
  | { type: 'award'; playerId: string; amount: number; potIndex: number; potSize: number };

export interface PotResult {
  amount: number;
  eligible: string[];
  winners: string[];
  /** Best hand at showdown; undefined when the pot was won uncontested. */
  winningHand?: HandValue;
}

export interface HandResult {
  pots: PotResult[];
  /** Net chips each player won from the pots (not counting their own contribution). */
  payouts: Record<string, number>;
  wentToShowdown: boolean;
  finalStacks: Record<string, number>;
}

export class Hand {
  readonly players: PlayerState[];
  readonly board: Card[] = [];
  readonly events: HandEvent[] = [];
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly button: number;
  readonly smallBlindSeat: number;
  readonly bigBlindSeat: number;

  private _phase: Phase = 'preflop';
  private _toAct: number | null = null;
  private _result: HandResult | null = null;
  private readonly deck: Deck;
  /** Highest `committed` on this street. */
  currentBet = 0;
  /** Player who made the last bet or raise on each street, if any. */
  readonly lastAggressor: Partial<Record<Street, string>> = {};
  /** Size of the last full bet or raise on this street; the minimum raise increment. */
  lastRaiseSize: number;

  constructor(config: HandConfig) {
    const { seats, button, smallBlind, bigBlind } = config;
    if (seats.length < 2 || seats.length > 10) throw new Error('A hand needs 2 to 10 players');
    if (new Set(seats.map((s) => s.id)).size !== seats.length) throw new Error('Player ids must be unique');
    if (seats.some((s) => !(s.stack > 0) || !Number.isInteger(s.stack))) throw new Error('Every player needs a positive integer stack');
    if (button < 0 || button >= seats.length) throw new Error('Button index out of range');
    if (!(smallBlind > 0 && bigBlind >= smallBlind)) throw new Error('Invalid blinds');

    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;
    this.button = button;
    this.lastRaiseSize = bigBlind;
    this.deck = config.deck ?? new Deck(config.rng ?? Math.random);
    this.players = seats.map((s, seat) => ({
      id: s.id,
      seat,
      stack: s.stack,
      holeCards: [],
      committed: 0,
      totalCommitted: 0,
      folded: false,
      allIn: false,
      hasActed: false,
      actedAtBet: 0,
    }));

    const n = seats.length;
    // Heads-up: the button posts the small blind and acts first preflop.
    this.smallBlindSeat = n === 2 ? button : (button + 1) % n;
    this.bigBlindSeat = (this.smallBlindSeat + 1) % n;

    const ante = config.ante ?? 0;
    if (ante > 0) {
      for (const p of this.players) {
        const amt = Math.min(ante, p.stack);
        p.stack -= amt;
        p.totalCommitted += amt;
        if (p.stack === 0) p.allIn = true;
        this.events.push({ type: 'ante', playerId: p.id, amount: amt });
      }
    }
    this.postBlind(this.smallBlindSeat, smallBlind, 'small');
    this.postBlind(this.bigBlindSeat, bigBlind, 'big');
    this.currentBet = bigBlind;

    // Deal two cards each, one at a time, starting left of the button.
    for (let round = 0; round < 2; round++) {
      for (let i = 1; i <= n; i++) this.players[(button + i) % n]!.holeCards.push(...this.deck.deal(1));
    }
    for (const p of this.players) this.events.push({ type: 'deal-hole', playerId: p.id, cards: p.holeCards.slice() });

    this._toAct = this.nextToAct(this.bigBlindSeat);
    if (this._toAct === null) this.finishRound();
  }

  get phase(): Phase {
    return this._phase;
  }

  get street(): Street | null {
    return this._phase === 'complete' ? null : this._phase;
  }

  get isComplete(): boolean {
    return this._phase === 'complete';
  }

  /** The player whose turn it is, or null if the hand is complete. */
  get actingPlayer(): PlayerState | null {
    return this._toAct === null ? null : this.players[this._toAct]!;
  }

  get result(): HandResult | null {
    return this._result;
  }

  /** Total chips in the middle, including bets on the current street. */
  get pot(): number {
    return this.players.reduce((sum, p) => sum + p.totalCommitted, 0);
  }

  player(id: string): PlayerState {
    const p = this.players.find((x) => x.id === id);
    if (!p) throw new Error(`Unknown player ${id}`);
    return p;
  }

  legalActions(): LegalActions {
    const p = this.actingPlayer;
    if (!p) throw new Error('Hand is complete');
    const toCall = Math.max(0, this.currentBet - p.committed);
    const maxRaiseTo = p.committed + p.stack;
    const opponentsWhoCanAct = this.players.some((o) => o !== p && !o.folded && !o.allIn);
    // Raising is closed if the player already acted and has only faced a short (incomplete) raise since.
    const reopened = !p.hasActed || this.currentBet - p.actedAtBet >= this.lastRaiseSize;
    const canAggress = maxRaiseTo > this.currentBet && reopened && opponentsWhoCanAct;
    const fullMin = this.currentBet === 0 ? this.bigBlind : this.currentBet + this.lastRaiseSize;
    return {
      canFold: toCall > 0,
      canCheck: toCall === 0,
      callAmount: Math.min(toCall, p.stack),
      canBet: canAggress && this.currentBet === 0,
      canRaise: canAggress && this.currentBet > 0,
      minRaiseTo: Math.min(fullMin, maxRaiseTo),
      maxRaiseTo,
    };
  }

  /** Apply an action for the acting player. Throws on illegal actions. */
  act(action: Action): void {
    const p = this.actingPlayer;
    if (!p) throw new Error('Hand is complete');
    const street = this._phase as Street;
    const legal = this.legalActions();
    let added = 0;

    switch (action.type) {
      case 'fold':
        if (!legal.canFold) throw new Error('Cannot fold when checking is free');
        p.folded = true;
        break;
      case 'check':
        if (!legal.canCheck) throw new Error('Cannot check facing a bet');
        break;
      case 'call':
        if (legal.canCheck) throw new Error('Nothing to call; check instead');
        added = this.commit(p, legal.callAmount);
        break;
      case 'bet':
      case 'raise': {
        if (action.type === 'bet' && !legal.canBet) throw new Error('Cannot bet now');
        if (action.type === 'raise' && !legal.canRaise) throw new Error('Cannot raise now');
        const to = action.amount;
        if (!Number.isInteger(to)) throw new Error('Bet amount must be a whole number of chips');
        if (to > legal.maxRaiseTo) throw new Error(`Cannot ${action.type} to ${to}; max is ${legal.maxRaiseTo}`);
        if (to < legal.minRaiseTo) throw new Error(`Cannot ${action.type} to ${to}; min is ${legal.minRaiseTo}`);
        const raiseSize = to - this.currentBet;
        const isFull = raiseSize >= this.lastRaiseSize || (this.currentBet === 0 && to >= this.bigBlind);
        added = this.commit(p, to - p.committed);
        if (isFull) this.lastRaiseSize = Math.max(raiseSize, this.bigBlind);
        this.currentBet = to;
        this.lastAggressor[street] = p.id;
        break;
      }
    }

    p.hasActed = true;
    p.actedAtBet = this.currentBet;
    this.events.push({ type: 'action', playerId: p.id, street, action, amountAdded: added, allIn: p.allIn });

    if (this.players.filter((x) => !x.folded).length === 1) {
      this.finishRound();
      return;
    }
    const next = this.nextToAct(p.seat);
    if (next === null) this.finishRound();
    else this._toAct = next;
  }

  // ---- internals ----

  private postBlind(seat: number, amount: number, blind: 'small' | 'big'): void {
    const p = this.players[seat]!;
    if (p.allIn) return; // went all-in on the ante
    const posted = this.commit(p, amount);
    this.events.push({ type: 'blind', playerId: p.id, blind, amount: posted });
  }

  private commit(p: PlayerState, amount: number): number {
    const amt = Math.min(amount, p.stack);
    p.stack -= amt;
    p.committed += amt;
    p.totalCommitted += amt;
    if (p.stack === 0) p.allIn = true;
    return amt;
  }

  private needsAction(p: PlayerState): boolean {
    if (p.folded || p.allIn) return false;
    if (p.committed < this.currentBet) return true;
    if (p.hasActed) return false;
    // A lone player who has matched the bet and has no one left to bet against has nothing to decide.
    return this.players.some((o) => o !== p && !o.folded && !o.allIn);
  }

  /** Next seat clockwise after `fromSeat` that needs to act, or null if the round is over. */
  private nextToAct(fromSeat: number): number | null {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const seat = (fromSeat + i) % n;
      if (this.needsAction(this.players[seat]!)) return seat;
    }
    return null;
  }

  private returnUncalled(): void {
    const live = this.players.filter((p) => p.committed > 0);
    if (live.length === 0) return;
    const sorted = live.slice().sort((a, b) => b.committed - a.committed);
    const top = sorted[0]!;
    const second = this.players
      .filter((p) => p !== top)
      .reduce((m, p) => Math.max(m, p.committed), 0);
    const excess = top.committed - second;
    if (excess > 0) {
      top.committed -= excess;
      top.totalCommitted -= excess;
      top.stack += excess;
      if (top.stack > 0) top.allIn = false;
      this.events.push({ type: 'uncalled-return', playerId: top.id, amount: excess });
    }
  }

  private finishRound(): void {
    this.returnUncalled();
    const remaining = this.players.filter((p) => !p.folded);
    if (remaining.length === 1) {
      this.settle(false);
      return;
    }
    if (this._phase === 'river') {
      this.settle(true);
      return;
    }
    this.advanceStreet();
  }

  private advanceStreet(): void {
    const order: Street[] = ['preflop', 'flop', 'turn', 'river'];
    const next = order[order.indexOf(this._phase as Street) + 1] as Exclude<Street, 'preflop'>;
    this._phase = next;
    this.deck.deal(1); // burn
    const cards = this.deck.deal(next === 'flop' ? 3 : 1);
    this.board.push(...cards);
    this.events.push({ type: 'board', street: next, cards });

    for (const p of this.players) {
      p.committed = 0;
      p.hasActed = false;
      p.actedAtBet = 0;
    }
    this.currentBet = 0;
    this.lastRaiseSize = this.bigBlind;

    // Postflop action starts with the first live player left of the button.
    this._toAct = this.nextToAct(this.button);
    if (this._toAct === null) this.finishRound(); // everyone is all-in: run out the board
  }

  /** Seats ordered clockwise starting left of the button, used for odd-chip awards. */
  private orderFromButton(): string[] {
    const n = this.players.length;
    return Array.from({ length: n }, (_, i) => this.players[(this.button + 1 + i) % n]!.id);
  }

  private settle(showdown: boolean): void {
    this._phase = 'complete';
    this._toAct = null;
    const pots: Pot[] = buildPots(
      this.players.map((p) => ({ playerId: p.id, amount: p.totalCommitted, folded: p.folded })),
    );
    const hands = new Map<string, HandValue>();
    if (showdown) {
      for (const p of this.orderFromButton().map((id) => this.player(id))) {
        if (p.folded) continue;
        const hv = evaluateHand([...p.holeCards, ...this.board]);
        hands.set(p.id, hv);
        this.events.push({ type: 'showdown', playerId: p.id, hand: hv });
      }
    }

    const payouts: Record<string, number> = Object.fromEntries(this.players.map((p) => [p.id, 0]));
    const order = this.orderFromButton();
    const potResults: PotResult[] = pots.map((pot, potIndex) => {
      let winners: string[];
      let winningHand: HandValue | undefined;
      if (pot.eligible.length === 1 || !showdown) {
        winners = pot.eligible.slice(0, 1);
      } else {
        const best = Math.max(...pot.eligible.map((id) => hands.get(id)!.score));
        winners = pot.eligible.filter((id) => hands.get(id)!.score === best);
        winningHand = hands.get(winners[0]!);
      }
      for (const [id, amt] of splitPot(pot.amount, winners, order)) {
        payouts[id]! += amt;
        this.player(id).stack += amt;
        this.events.push({ type: 'award', playerId: id, amount: amt, potIndex, potSize: pot.amount });
      }
      return { amount: pot.amount, eligible: pot.eligible, winners, winningHand };
    });

    for (const p of this.players) p.committed = 0;
    this._result = {
      pots: potResults,
      payouts,
      wentToShowdown: showdown,
      finalStacks: Object.fromEntries(this.players.map((p) => [p.id, p.stack])),
    };
  }
}
