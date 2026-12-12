import type { ArchetypeId } from '../bots/types.ts';
import type { StatSummary } from './stats.ts';

export type TargetStat = Exclude<keyof StatSummary, 'hands' | 'bb100'>;
export type Range = readonly [min: number, max: number];

/**
 * What each archetype should look like on a HUD in a 6-max cash game. Ranges
 * follow commonly quoted player-type reads (e.g. TAG ~20/17, station 40+/<8,
 * AF under 1 for passive players). They are coaching heuristics, not solver
 * output; the goal is that each type plays recognisably, not optimally.
 *
 * airAggr and airCalls are this project's own gauges (share of postflop
 * bets / calls made with no pair), so their ranges are judgement calls.
 */
export const TARGETS: Record<ArchetypeId, Partial<Record<TargetStat, Range>>> = {
  tag: {
    vpip: [18, 25],
    pfr: [14, 20],
    threeBet: [5, 9],
    af: [2.5, 4.5],
    cbet: [60, 75],
    foldToCbet: [40, 55],
    wtsd: [24, 30],
    wsd: [50, 58],
    airAggr: [15, 30],
    airCalls: [5, 20],
  },
  lag: {
    vpip: [27, 36],
    pfr: [21, 30],
    threeBet: [8, 13],
    af: [3, 6],
    cbet: [70, 85],
    foldToCbet: [30, 45],
    wtsd: [26, 33],
    wsd: [47, 55],
    airAggr: [30, 45],
    airCalls: [10, 25],
  },
  rock: {
    vpip: [9, 15],
    pfr: [4, 9],
    threeBet: [1, 4],
    af: [1, 2],
    cbet: [30, 50],
    foldToCbet: [55, 75],
    wtsd: [18, 25],
    wsd: [55, 65],
    airAggr: [0, 10],
    airCalls: [0, 8],
  },
  station: {
    vpip: [40, 55],
    pfr: [3, 9],
    threeBet: [0.5, 3],
    af: [0.3, 1],
    cbet: [20, 40],
    foldToCbet: [10, 30],
    wtsd: [35, 50],
    wsd: [40, 48],
    airAggr: [0, 12],
    airCalls: [25, 50],
  },
};

/**
 * Showdown stats depend heavily on the field (a calling station in every
 * pot drags everyone to showdown) and on how simple the bots' hand reading
 * is. They are reported against these ranges for reference but are not
 * counted as misses; the simulation test checks their ordering instead.
 */
export const REFERENCE_ONLY: readonly TargetStat[] = ['wtsd', 'wsd'];

export function inRange(value: number, range: Range): boolean {
  return value >= range[0] && value <= range[1];
}

/** Stats outside their target range, per archetype. */
export function misses(stats: Record<ArchetypeId, StatSummary>): { id: ArchetypeId; stat: TargetStat; value: number; range: Range }[] {
  const out: { id: ArchetypeId; stat: TargetStat; value: number; range: Range }[] = [];
  for (const id of Object.keys(TARGETS) as ArchetypeId[]) {
    for (const [stat, range] of Object.entries(TARGETS[id]) as [TargetStat, Range][]) {
      if (REFERENCE_ONLY.includes(stat)) continue;
      const value = stats[id][stat];
      if (!inRange(value, range)) out.push({ id, stat, value, range });
    }
  }
  return out;
}
