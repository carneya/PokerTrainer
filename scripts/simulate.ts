/**
 * Bot-vs-bot simulation report.
 *
 *   npm run sim -- [hands=20000] [seed=1]
 *
 * Plays mixed 6-max tables (every archetype seated each hand, stacks reset to
 * 100bb) and prints each archetype's HUD stats against its target range.
 */
import { simulate, ARCHETYPES } from '../src/sim/simulate.ts';
import { TARGETS, REFERENCE_ONLY, inRange, type TargetStat } from '../src/sim/targets.ts';

const hands = Number(process.argv[2] ?? 20000);
const seed = Number(process.argv[3] ?? 1);
const started = Date.now();
const { stats } = simulate({ hands, seed });

const rows: [TargetStat | 'bb100', string][] = [
  ['vpip', 'VPIP %'],
  ['pfr', 'PFR %'],
  ['threeBet', '3-bet %'],
  ['af', 'AF'],
  ['cbet', 'C-bet %'],
  ['foldToCbet', 'Fold to c-bet %'],
  ['wtsd', 'WTSD %'],
  ['wsd', 'W$SD %'],
  ['airAggr', 'Air bets %'],
  ['airCalls', 'Air calls %'],
  ['bb100', 'bb/100'],
];

const fmt = (v: number, stat: string) => (stat === 'af' ? v.toFixed(2) : v.toFixed(1));
const header = ['Stat', ...ARCHETYPES.map((a) => a.toUpperCase())];
const lines = [header.join(' | ')];
let missCount = 0;
for (const [stat, label] of rows) {
  const cells = ARCHETYPES.map((id) => {
    const v = stats[id][stat];
    if (stat === 'bb100') return fmt(v, stat);
    const range = TARGETS[id][stat];
    if (!range) return fmt(v, stat);
    const ok = inRange(v, range);
    const ref = REFERENCE_ONLY.includes(stat);
    if (!ok && !ref) missCount++;
    return `${fmt(v, stat)} ${ok ? 'ok' : ref ? 'ref' : 'MISS'} (${range[0]}-${range[1]})`;
  });
  lines.push([label, ...cells].join(' | '));
}
console.log(`${hands} hands, seed ${seed}, ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log(lines.join('\n'));
console.log(`Misses: ${missCount} (WTSD and W$SD are reference only, see src/sim/targets.ts)`);
console.log('JSON ' + JSON.stringify(stats));
