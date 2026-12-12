import { Hand } from '../engine/game.ts';
import { seededRng } from '../engine/cards.ts';
import { decisionView } from '../engine/view.ts';
import { ParametricBot } from '../bots/bot.ts';
import { PROFILES } from '../bots/profiles.ts';
import type { Action as BotAction, ArchetypeId, ArchetypeProfile, DecisionView as BotView } from '../bots/types.ts';
import { emptyCounters, mergeCounters, recordHand, summarize, type StatCounters, type StatSummary } from './stats.ts';

export const ARCHETYPES: readonly ArchetypeId[] = ['tag', 'lag', 'rock', 'station'];

export interface SimulationConfig {
  hands: number;
  seed: number;
  /** Players per table. Default 6. */
  tableSize?: number;
  /** Stack each player starts every hand with, in big blinds. Default 100 (cash game, auto top-up). */
  stackBb?: number;
  /** Profiles to use. Defaults to the shipped PROFILES. */
  profiles?: Record<ArchetypeId, ArchetypeProfile>;
  /** Monte Carlo runouts per postflop decision. Lower is faster and noisier. Default 200. */
  equityIterations?: number;
  /**
   * Fixed seats to play every hand (shuffled each hand), e.g. six TAGs to see
   * a type in a mirror field. Default: every archetype once, rest random.
   */
  lineup?: readonly ArchetypeId[];
}

export interface SimulationResult {
  counters: Record<ArchetypeId, StatCounters>;
  stats: Record<ArchetypeId, StatSummary>;
  hands: number;
}

const SMALL_BLIND = 1;
const BIG_BLIND = 2;

/**
 * Random lineup with every archetype at least once, the remaining seats
 * filled at random, then shuffled. Mixed tables mean each type's stats are
 * measured against the same field.
 */
function lineup(size: number, rng: () => number, fixed?: readonly ArchetypeId[]): ArchetypeId[] {
  const seats: ArchetypeId[] = fixed ? [...fixed] : [...ARCHETYPES].slice(0, size);
  while (seats.length < size) seats.push(ARCHETYPES[Math.floor(rng() * ARCHETYPES.length)]!);
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
  }
  return seats;
}

/** Bots may return a size the engine rejects at the edges; map it to the closest legal action. */
function legalize(hand: Hand, action: BotAction): BotAction {
  const legal = hand.legalActions();
  if (action.type === 'bet' || action.type === 'raise') {
    if (!legal.canBet && !legal.canRaise) return legal.canCheck ? { type: 'check' } : { type: 'call' };
    const amount = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(action.amount)));
    return { type: legal.canBet ? 'bet' : 'raise', amount };
  }
  if (action.type === 'check' && !legal.canCheck) return { type: 'fold' };
  if (action.type === 'fold' && !legal.canFold) return { type: 'check' };
  if (action.type === 'call' && legal.canCheck) return { type: 'check' };
  return action;
}

/** Play `hands` hands of bot-vs-bot poker and return HUD stats per archetype. */
export function simulate(config: SimulationConfig): SimulationResult {
  const size = config.lineup?.length ?? config.tableSize ?? 6;
  const stack = (config.stackBb ?? 100) * BIG_BLIND;
  const profiles = config.profiles ?? PROFILES;
  const iterations = config.equityIterations ?? 200;
  const rng = seededRng(config.seed);
  const bots = Object.fromEntries(
    ARCHETYPES.map((id) => [id, new ParametricBot(profiles[id], profiles[id].label, iterations)]),
  ) as Record<ArchetypeId, ParametricBot>;

  const counters = Object.fromEntries(ARCHETYPES.map((id) => [id, emptyCounters()])) as Record<ArchetypeId, StatCounters>;

  for (let h = 0; h < config.hands; h++) {
    const types = lineup(size, rng, config.lineup);
    const seats = types.map((t, i) => ({ id: `${t}#${i}`, stack }));
    const hand = new Hand({ seats, button: h % size, smallBlind: SMALL_BLIND, bigBlind: BIG_BLIND, rng });
    let guard = 0;
    while (!hand.isComplete) {
      if (++guard > 500) throw new Error('Hand did not terminate');
      const actor = hand.actingPlayer!;
      const type = types[actor.seat]!;
      const view = decisionView(hand) as BotView;
      hand.act(legalize(hand, bots[type].decide(view, rng)));
    }
    const perPlayer = new Map<string, StatCounters>();
    recordHand(hand.events, hand.result!, perPlayer);
    for (const [id, c] of perPlayer) mergeCounters(counters[id.split('#')[0] as ArchetypeId], c);
  }

  const stats = Object.fromEntries(ARCHETYPES.map((id) => [id, summarize(counters[id], BIG_BLIND)])) as Record<
    ArchetypeId,
    StatSummary
  >;
  return { counters, stats, hands: config.hands };
}
