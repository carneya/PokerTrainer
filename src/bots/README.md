# Opponent bots

One bot class (`ParametricBot`) driven by an `ArchetypeProfile`. The four player
types differ only in numbers, so tuning or adding a type needs no new code.

## Contract (`types.ts`)

The engine calls `bot.decide(view, rng)` with a `DecisionView` (hole cards, board,
pot, amount to call, min raise, stack, position, opponents left, etc.) and gets
back an `Action`: `fold | check | call | bet(amount) | raise(amount)`. Amounts are
"raise to" totals for the current street. `rng` is injected so games replay.

## How a decision is made

- **Preflop:** hands are ranked by the Chen formula and converted to a percentile
  of all 1,326 combos. Unopened: raise if in top `pfr`%, limp/check if in top
  `vpip`%, else fold. Facing a raise: 3-bet top `threeBet`%, call top
  `continueVsRaise`%, else fold. Ranges scale by seat (early 0.7x, late 1.3x).
- **Postflop:** Monte Carlo equity (300 runouts) vs. random hands. Multiway equity
  is normalised to a heads-up scale (`e^(1/n)`) for value decisions. Checked to:
  value hands bet at `valueBetFrequency` (else slow-play); other hands bet at
  `cbetFrequency` if the bot was the previous street's aggressor (c-bet or
  barrel), otherwise at `bluffFrequency`. Facing a bet: raise strong hands,
  call when equity beats pot odds plus `callMargin` plus `betRespect` times the
  bet's size relative to the pot times a street factor (`STREET_RESPECT_FACTOR`:
  later-street bets are credited more, since equity is measured vs. random
  hands), else fold.

## Profiles (`profiles.ts`)

| | TAG | LAG | Rock | Station |
|---|---|---|---|---|
| VPIP % | 25 | 33 | 12 | 52 |
| PFR % | 19 | 27 | 6 | 6 |
| 3-bet % | 7 | 11 | 2.5 | 1.5 |
| Continue vs raise % | 14 | 22 | 10 | 42 |
| Value threshold | 0.65 | 0.58 | 0.77 | 0.72 |
| Call margin | 0 | 0 | +0.10 | -0.08 |
| Bet respect | 0.25 | 0.15 | 0.45 | 0.10 |
| Value-bet freq | 0.90 | 0.90 | 0.35 | 0.55 |
| C-bet / barrel freq | 0.50 | 0.75 | 0.25 | 0 |
| Bluff (stab) freq | 0.23 | 0.60 | 0.03 | 0.06 |
| Raise freq (value) | 0.45 | 0.25 | 0.03 | 0.15 |
| Bet size (x pot) | 0.66 | 0.75 | 0.50 | 0.60 |

Street respect factor: flop 1.0, turn 2.0, river 2.8.

These are inputs, not observed stats. Preflop inputs sit above the observed
VPIP/PFR because facing raises narrows what a type actually plays. All numbers
were tuned with the bot-vs-bot simulation; run `npm run sim` to see measured
HUD stats against the targets in `src/sim/targets.ts`.

## Simulation (`src/sim/`)

`simulate()` plays mixed 6-max tables (every type seated each hand, the rest
random, stacks reset to 100bb) and replays each hand's event log into HUD
counters (`stats.ts`): VPIP, PFR, 3-bet, AF, c-bet, fold to c-bet, WTSD, W$SD,
share of bets and calls made with air, and bb/100. `npm run sim -- 30000 1`
prints a report. WTSD and W$SD depend heavily on the field and run about 15 to
20 points above human HUD norms here, so they are reported for reference and
tested only for ordering (station highest WTSD, rock highest W$SD).

## Known limits

- Chen is a coarse ranking (it rates suited connectors highly and some offsuit
  broadways low). Swap for an equity table if ranges look off.
- Equity is vs. random hands, not a modelled range; `betRespect` compensates.
- No draws, board texture, stack-to-pot, or opponent modelling. No bet sizing
  tells. Bots do not adapt to the human.
- Bots check down medium hands often, so pots reach showdown more than in
  human games (see Simulation above).
