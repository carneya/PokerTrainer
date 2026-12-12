import type { Rng } from './cards.ts';
import { Hand, type HandResult } from './game.ts';

export interface TableConfig {
  players: { id: string; stack: number }[];
  smallBlind: number;
  bigBlind: number;
  ante?: number;
  /** Seat index of the first button. Defaults to 0. */
  button?: number;
  rng?: Rng;
}

/**
 * Runs a sequence of hands: carries stacks forward, moves the button
 * clockwise and skips players who have busted.
 */
export class Table {
  readonly seats: { id: string; stack: number }[];
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly ante: number;
  private buttonSeat: number;
  private readonly rng: Rng;
  private current: Hand | null = null;
  private recorded = false;
  handsPlayed = 0;

  constructor(config: TableConfig) {
    this.seats = config.players.map((p) => ({ ...p }));
    this.smallBlind = config.smallBlind;
    this.bigBlind = config.bigBlind;
    this.ante = config.ante ?? 0;
    this.buttonSeat = (config.button ?? 0) - 1; // startHand advances it onto the first button
    this.rng = config.rng ?? Math.random;
  }

  get hand(): Hand | null {
    return this.current;
  }

  get button(): number {
    return this.buttonSeat;
  }

  /** Players still holding chips. */
  get activePlayers(): { id: string; stack: number }[] {
    return this.seats.filter((s) => s.stack > 0);
  }

  get isOver(): boolean {
    this.settleCurrent();
    return this.activePlayers.length < 2;
  }

  startHand(): Hand {
    if (this.current && !this.current.isComplete) throw new Error('Current hand is still in progress');
    this.settleCurrent();
    if (this.isOver) throw new Error('Fewer than two players have chips');
    const n = this.seats.length;
    do {
      this.buttonSeat = (this.buttonSeat + 1) % n;
    } while (this.seats[this.buttonSeat]!.stack === 0);

    const seatMap = this.seats.map((s, i) => (s.stack > 0 ? i : -1)).filter((i) => i >= 0);
    const handSeats = seatMap.map((i) => ({ id: this.seats[i]!.id, stack: this.seats[i]!.stack }));
    this.recorded = false;
    this.current = new Hand({
      seats: handSeats,
      button: seatMap.indexOf(this.buttonSeat),
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      ante: this.ante,
      rng: this.rng,
    });
    return this.current;
  }

  /**
   * Copy stacks back from the current hand once it is complete. Safe to call more than once;
   * startHand calls it automatically for the previous hand.
   */
  settleCurrent(): HandResult | null {
    const result = this.current?.result ?? null;
    if (!result || this.recorded) return result;
    for (const s of this.seats) {
      const stack = result.finalStacks[s.id];
      if (stack !== undefined) s.stack = stack;
    }
    this.recorded = true;
    this.handsPlayed++;
    return result;
  }
}
