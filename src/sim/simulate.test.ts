import { describe, it, expect } from 'vitest';
import { simulate, ARCHETYPES } from './simulate.ts';

describe('simulate', () => {
  it('is reproducible for a seed and conserves chips', () => {
    const a = simulate({ hands: 150, seed: 3, equityIterations: 40 });
    const b = simulate({ hands: 150, seed: 3, equityIterations: 40 });
    expect(a.stats).toEqual(b.stats);
    const net = ARCHETYPES.reduce((sum, id) => sum + a.counters[id].net, 0);
    expect(net).toBe(0);
    const seats = ARCHETYPES.reduce((sum, id) => sum + a.counters[id].hands, 0);
    expect(seats).toBe(150 * 6);
  });

  it('separates the archetypes on the two classic axes', () => {
    const { stats } = simulate({ hands: 1500, seed: 9, equityIterations: 60 });
    // Loose vs tight.
    expect(stats.station.vpip).toBeGreaterThan(stats.tag.vpip);
    expect(stats.lag.vpip).toBeGreaterThan(stats.tag.vpip);
    expect(stats.tag.vpip).toBeGreaterThan(stats.rock.vpip);
    // Aggressive vs passive.
    expect(stats.lag.af).toBeGreaterThan(stats.rock.af);
    expect(stats.tag.af).toBeGreaterThan(stats.station.af);
    expect(stats.station.pfr).toBeLessThan(stats.tag.pfr);
    // Stations go to showdown the most; rocks fold to c-bets the most.
    expect(stats.station.wtsd).toBeGreaterThan(stats.tag.wtsd);
    expect(stats.rock.foldToCbet).toBeGreaterThan(stats.station.foldToCbet);
    expect(stats.station.wtsd).toBeGreaterThan(stats.rock.wtsd);
    expect(stats.rock.wsd).toBeGreaterThan(stats.station.wsd);
  });
});
