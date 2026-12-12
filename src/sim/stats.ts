import { evaluateHand, HandCategory } from '../engine/evaluator.ts';
import type { Card } from '../engine/cards.ts';
import type { HandEvent, HandResult } from '../engine/game.ts';

/**
 * HUD-style counters for one player, accumulated from engine hand events.
 * Every rate is a pair of counters (hits / opportunities) so results from
 * many tables can be merged by simple addition.
 */
export interface StatCounters {
  hands: number;
  vpip: number;
  pfr: number;
  threeBet: number;
  threeBetOpp: number;
  /** Postflop bets + raises. */
  postAggr: number;
  postCalls: number;
  postFolds: number;
  postChecks: number;
  cbet: number;
  cbetOpp: number;
  foldToCbet: number;
  foldToCbetOpp: number;
  sawFlop: number;
  showdowns: number;
  wonAtShowdown: number;
  /** Postflop bets/raises made while holding no made pair or better (pure air). */
  airAggr: number;
  /** Postflop calls made while holding no made pair or better. */
  airCalls: number;
  /** Net chips won or lost. */
  net: number;
}

export function emptyCounters(): StatCounters {
  return {
    hands: 0,
    vpip: 0,
    pfr: 0,
    threeBet: 0,
    threeBetOpp: 0,
    postAggr: 0,
    postCalls: 0,
    postFolds: 0,
    postChecks: 0,
    cbet: 0,
    cbetOpp: 0,
    foldToCbet: 0,
    foldToCbetOpp: 0,
    sawFlop: 0,
    showdowns: 0,
    wonAtShowdown: 0,
    airAggr: 0,
    airCalls: 0,
    net: 0,
  };
}

export function mergeCounters(into: StatCounters, from: StatCounters): void {
  for (const k of Object.keys(into) as (keyof StatCounters)[]) into[k] += from[k];
}

/** Rates derived from counters. Percentages are 0..100; AF is a ratio. */
export interface StatSummary {
  hands: number;
  vpip: number;
  pfr: number;
  threeBet: number;
  /** Aggression factor: (bets + raises) / calls, postflop. */
  af: number;
  /** Aggression frequency: (bets + raises) / (bets + raises + calls + folds), postflop. */
  afq: number;
  cbet: number;
  foldToCbet: number;
  /** Went to showdown, as % of flops seen. */
  wtsd: number;
  /** Won money at showdown, as % of showdowns. */
  wsd: number;
  /** % of postflop bets/raises made with air (no pair). A bluffing gauge. */
  airAggr: number;
  /** % of postflop calls made with air (no pair). A loose-calling gauge. */
  airCalls: number;
  /** Win rate in big blinds per 100 hands. */
  bb100: number;
}

const pct = (n: number, d: number): number => (d === 0 ? 0 : (100 * n) / d);

export function summarize(c: StatCounters, bigBlind: number): StatSummary {
  return {
    hands: c.hands,
    vpip: pct(c.vpip, c.hands),
    pfr: pct(c.pfr, c.hands),
    threeBet: pct(c.threeBet, c.threeBetOpp),
    af: c.postCalls === 0 ? c.postAggr : c.postAggr / c.postCalls,
    afq: pct(c.postAggr, c.postAggr + c.postCalls + c.postFolds),
    cbet: pct(c.cbet, c.cbetOpp),
    foldToCbet: pct(c.foldToCbet, c.foldToCbetOpp),
    wtsd: pct(c.showdowns, c.sawFlop),
    wsd: pct(c.wonAtShowdown, c.showdowns),
    airAggr: pct(c.airAggr, c.postAggr),
    airCalls: pct(c.airCalls, c.postCalls),
    bb100: c.hands === 0 ? 0 : (c.net / bigBlind / c.hands) * 100,
  };
}

function isAir(hole: readonly Card[], board: readonly Card[]): boolean {
  return evaluateHand([...hole, ...board]).category === HandCategory.HighCard;
}

/**
 * Replays one completed hand's events and adds each player's counters to
 * `byPlayer` (keyed by player id). Uses only the public event log, so it
 * works for any mix of bots and humans.
 */
export function recordHand(
  events: readonly HandEvent[],
  result: HandResult,
  byPlayer: Map<string, StatCounters>,
): void {
  const get = (id: string): StatCounters => {
    let c = byPlayer.get(id);
    if (!c) byPlayer.set(id, (c = emptyCounters()));
    return c;
  };

  const hole = new Map<string, Card[]>();
  const board: Card[] = [];
  const vpip = new Set<string>();
  const pfr = new Set<string>();
  const sawFlop = new Set<string>();
  const folded = new Set<string>();
  let preflopRaises = 0;
  let preflopAggressor: string | undefined;
  let street: 'preflop' | 'flop' | 'turn' | 'river' = 'preflop';
  let streetBet = false;
  /** Flop c-bet state: did the preflop aggressor bet into an unbet flop? */
  let flopCbetBy: string | undefined;
  const facedCbet = new Set<string>();
  const cbetSeen = new Set<string>();

  for (const e of events) {
    switch (e.type) {
      case 'deal-hole':
        hole.set(e.playerId, e.cards);
        get(e.playerId).hands++;
        break;
      case 'board':
        board.push(...e.cards);
        street = e.street;
        streetBet = false;
        if (e.street === 'flop') for (const id of hole.keys()) if (!folded.has(id)) sawFlop.add(id);
        break;
      case 'action': {
        const c = get(e.playerId);
        const t = e.action.type;
        const aggressive = t === 'bet' || t === 'raise';
        if (e.street === 'preflop') {
          if (t === 'call' || aggressive) vpip.add(e.playerId);
          if (preflopRaises === 1) {
            c.threeBetOpp++;
            if (aggressive) c.threeBet++;
          }
          if (aggressive) {
            pfr.add(e.playerId);
            preflopRaises++;
            preflopAggressor = e.playerId;
          }
        } else {
          const cards = hole.get(e.playerId) ?? [];
          if (aggressive) {
            c.postAggr++;
            if (isAir(cards, board)) c.airAggr++;
          } else if (t === 'call') {
            c.postCalls++;
            if (isAir(cards, board)) c.airCalls++;
          } else if (t === 'fold') c.postFolds++;
          else c.postChecks++;

          if (street === 'flop') {
            // C-bet opportunity: preflop aggressor acts on an unbet flop.
            if (e.playerId === preflopAggressor && !streetBet && !cbetSeen.has(e.playerId)) {
              cbetSeen.add(e.playerId);
              c.cbetOpp++;
              if (aggressive) {
                c.cbet++;
                flopCbetBy = e.playerId;
              }
            } else if (flopCbetBy && e.playerId !== flopCbetBy && !facedCbet.has(e.playerId)) {
              // First response to the c-bet (before any raise changes the spot).
              facedCbet.add(e.playerId);
              c.foldToCbetOpp++;
              if (t === 'fold') c.foldToCbet++;
            }
            if (aggressive && e.playerId !== flopCbetBy) flopCbetBy = undefined;
          }
          if (aggressive) streetBet = true;
        }
        if (t === 'fold') folded.add(e.playerId);
        break;
      }
      default:
        break;
    }
  }

  for (const id of vpip) get(id).vpip++;
  for (const id of pfr) get(id).pfr++;
  for (const id of sawFlop) get(id).sawFlop++;

  if (result.wentToShowdown) {
    const winners = new Set(result.pots.flatMap((p) => p.winners));
    for (const id of hole.keys()) {
      if (folded.has(id) || !sawFlop.has(id)) continue;
      const c = get(id);
      c.showdowns++;
      if (winners.has(id)) c.wonAtShowdown++;
    }
  }

  // Net = chips won from pots minus everything put in.
  const contributed = new Map<string, number>();
  for (const e of events) {
    if (e.type === 'ante' || e.type === 'blind') contributed.set(e.playerId, (contributed.get(e.playerId) ?? 0) + e.amount);
    if (e.type === 'action') contributed.set(e.playerId, (contributed.get(e.playerId) ?? 0) + e.amountAdded);
    if (e.type === 'uncalled-return') contributed.set(e.playerId, (contributed.get(e.playerId) ?? 0) - e.amount);
  }
  for (const id of hole.keys()) get(id).net += (result.payouts[id] ?? 0) - (contributed.get(id) ?? 0);
}
