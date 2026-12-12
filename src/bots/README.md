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
  value-bet, c-bet or bluff by profile frequencies. Facing a bet: raise strong
  hands, call when equity beats pot odds plus `callMargin` plus `betRespect`
  times the bet's size relative to the pot, else fold.

## Profiles (`profiles.ts`)

| | TAG | LAG | Rock | Station |
|---|---|---|---|---|
| VPIP % | 20 | 32 | 12 | 45 |
| PFR % | 16 | 26 | 5 | 6 |
| 3-bet % | 6 | 11 | 2.5 | 1.5 |
| Continue vs raise % | 14 | 22 | 8 | 35 |
| Value threshold | 0.65 | 0.58 | 0.75 | 0.80 |
| Call margin | 0 | -0.03 | +0.08 | -0.15 |
| Bet respect | 0.35 | 0.25 | 0.50 | 0.05 |
| Value-bet freq | 0.85 | 0.90 | 0.55 | 0.40 |
| C-bet freq | 0.65 | 0.80 | 0.35 | 0.25 |
| Bluff freq | 0.12 | 0.30 | 0.02 | 0.03 |
| Raise freq (value) | 0.50 | 0.60 | 0.15 | 0.10 |
| Bet size (x pot) | 0.66 | 0.75 | 0.50 | 0.50 |

Preflop numbers follow commonly quoted 6-max HUD ranges. Postflop numbers and the
position factors are first-pass guesses, to be tuned once bots play each other.

## Known limits

- Chen is a coarse ranking (it rates suited connectors highly and some offsuit
  broadways low). Swap for an equity table if ranges look off.
- Equity is vs. random hands, not a modelled range; `betRespect` compensates.
- No draws, board texture, stack-to-pot, or opponent modelling. No bet sizing
  tells. Bots do not adapt to the human.
