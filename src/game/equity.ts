import { evaluate } from '../bots/index.ts';
import type { Card, Rng } from '../engine/index.ts';

/**
 * Hero equity against `opponents` random hands. `equity` is the expected share
 * of the pot at showdown (wins plus split shares), the number to compare with
 * pot odds. `win` and `tie` are the fractions of runouts the hero wins outright
 * or splits.
 */
export interface EquityResult {
  equity: number;
  win: number;
  tie: number;
  /** Runouts evaluated so far. */
  samples: number;
  /** True when every possible holding was enumerated (no sampling error). */
  exact: boolean;
}

interface Tally {
  share: number;
  wins: number;
  ties: number;
  samples: number;
}

function deckWithout(exclude: readonly Card[]): Card[] {
  const deck: Card[] = [];
  for (const suit of ['c', 'd', 'h', 's'] as const) {
    for (let rank = 2; rank <= 14; rank++) {
      if (!exclude.some((c) => c.rank === rank && c.suit === suit)) deck.push({ rank, suit } as Card);
    }
  }
  return deck;
}

function validate(hole: readonly Card[], board: readonly Card[], opponents: number): void {
  if (hole.length !== 2) throw new Error('Need exactly two hole cards');
  if (board.length > 5 || board.length === 1 || board.length === 2) throw new Error('Board must have 0, 3, 4 or 5 cards');
  if (!Number.isInteger(opponents) || opponents < 1 || opponents > 9) throw new Error('Opponents must be 1 to 9');
  const all = [...hole, ...board];
  if (deckWithout(all).length !== 52 - all.length) throw new Error('Duplicate card');
}

function toResult(t: Tally, exact: boolean): EquityResult {
  const n = t.samples || 1;
  return { equity: t.share / n, win: t.wins / n, tie: t.ties / n, samples: t.samples, exact };
}

/** Score one runout and add it to the tally. `cards` holds the opponents' hole cards in pairs. */
function score(t: Tally, hole: readonly Card[], fullBoard: readonly Card[], cards: readonly Card[], opponents: number, offset: number): void {
  const hero = evaluate([...hole, ...fullBoard]);
  let ties = 0;
  for (let o = 0; o < opponents; o++) {
    const a = cards[offset + o * 2] as Card;
    const b = cards[offset + o * 2 + 1] as Card;
    const villain = evaluate([a, b, ...fullBoard]);
    if (villain > hero) {
      t.samples++;
      return;
    }
    if (villain === hero) ties++;
  }
  t.samples++;
  t.share += 1 / (ties + 1);
  if (ties === 0) t.wins++;
  else t.ties++;
}

/**
 * Incremental Monte Carlo estimator. Call `run(n)` repeatedly to add samples;
 * the UI does this in small chunks so the page never blocks. A complete river
 * heads-up is enumerated exactly (990 holdings), so `run` returns the exact
 * answer on its first call and further calls change nothing.
 */
export class EquityEstimator {
  private readonly tally: Tally = { share: 0, wins: 0, ties: 0, samples: 0 };
  private readonly deck: Card[];
  private readonly exact: boolean;
  private done = false;

  private readonly hole: readonly Card[];
  private readonly board: readonly Card[];
  private readonly opponents: number;
  private readonly rng: Rng;

  constructor(hole: readonly Card[], board: readonly Card[], opponents: number, rng: Rng = Math.random) {
    validate(hole, board, opponents);
    this.hole = hole;
    this.board = board;
    this.opponents = opponents;
    this.rng = rng;
    this.deck = deckWithout([...hole, ...board]);
    this.exact = board.length === 5 && opponents === 1;
  }

  get result(): EquityResult {
    return toResult(this.tally, this.exact && this.done);
  }

  /** True once more samples cannot improve the answer. */
  get isComplete(): boolean {
    return this.exact && this.done;
  }

  run(iterations: number): EquityResult {
    if (this.exact) {
      if (!this.done) this.enumerateRiver();
      return this.result;
    }
    const { deck, board, hole, opponents, rng } = this;
    const boardNeeded = 5 - board.length;
    const needed = boardNeeded + opponents * 2;
    const fullBoard: Card[] = [...board];
    for (let it = 0; it < iterations; it++) {
      // Partial Fisher-Yates: shuffle only the cards drawn this runout.
      for (let i = 0; i < needed; i++) {
        const j = i + Math.floor(rng() * (deck.length - i));
        const tmp = deck[i] as Card;
        deck[i] = deck[j] as Card;
        deck[j] = tmp;
      }
      fullBoard.length = board.length;
      for (let i = 0; i < boardNeeded; i++) fullBoard.push(deck[i] as Card);
      score(this.tally, hole, fullBoard, deck, opponents, boardNeeded);
    }
    return this.result;
  }

  private enumerateRiver(): void {
    const { deck, board, hole } = this;
    for (let i = 0; i < deck.length; i++) {
      for (let j = i + 1; j < deck.length; j++) {
        score(this.tally, hole, board, [deck[i] as Card, deck[j] as Card], 1, 0);
      }
    }
    this.done = true;
  }
}

/** Synchronous convenience wrapper, mainly for tests and scripts. */
export function calculateEquity(
  hole: readonly Card[],
  board: readonly Card[],
  opponents: number,
  iterations = 10_000,
  rng: Rng = Math.random,
): EquityResult {
  return new EquityEstimator(hole, board, opponents, rng).run(iterations);
}

/**
 * Minimum equity needed for a call to break even: call / (pot after calling).
 * `pot` is everything already in the middle, including the bet being faced.
 */
export function potOddsToCall(pot: number, callAmount: number): number {
  if (callAmount <= 0) return 0;
  return callAmount / (pot + callAmount);
}
