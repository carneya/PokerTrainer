import type { Action, ArchetypeProfile, Bot, DecisionView, Rng } from './types.ts';
import { inTopPercent } from './preflop.ts';
import { estimateEquity } from './equity.ts';
import { PROFILES, POSITION_RANGE_FACTOR, STREET_RESPECT_FACTOR } from './profiles.ts';

/**
 * One bot implementation driven entirely by an ArchetypeProfile. The four
 * player types differ only in parameters, so new types (or a slider-based
 * custom opponent) need no new code.
 */
export class ParametricBot implements Bot {
  readonly name: string;
  readonly profile: ArchetypeProfile;
  private readonly equityIterations: number;

  constructor(profile: ArchetypeProfile, name?: string, equityIterations = 300) {
    this.profile = profile;
    this.name = name ?? profile.label;
    this.equityIterations = equityIterations;
  }

  get archetype() {
    return this.profile.id;
  }

  decide(view: DecisionView, rng: Rng): Action {
    return view.street === 'preflop' ? this.decidePreflop(view, rng) : this.decidePostflop(view, rng);
  }

  private decidePreflop(view: DecisionView, _rng: Rng): Action {
    const p = this.profile.preflop;
    const factor = POSITION_RANGE_FACTOR[view.position];
    const top = (pct: number) => inTopPercent(view.holeCards, Math.min(100, pct * factor));
    const currentBet = view.committedThisStreet + view.toCall;

    if (!view.facingRaise) {
      if (top(p.pfr)) return this.raiseTo(view, p.openSizeBb * view.bigBlind);
      if (top(p.vpip)) return this.passive(view);
      return this.checkOrFold(view);
    }
    if (top(p.threeBet)) return this.raiseTo(view, currentBet * p.threeBetMultiplier);
    if (top(p.continueVsRaise)) return this.passive(view);
    return this.checkOrFold(view);
  }

  private decidePostflop(view: DecisionView, rng: Rng): Action {
    const p = this.profile.postflop;
    const opponents = Math.max(1, view.numActiveOpponents);
    const equity = estimateEquity(view.holeCards, view.board, opponents, rng, this.equityIterations);
    // Normalise multiway equity to a heads-up scale so thresholds mean the same
    // thing with 1 or 4 opponents: e_hu ~= e^(1/n).
    const strength = Math.pow(equity, 1 / opponents);
    const isValue = strength >= p.valueThreshold;
    const betSize = Math.max(view.bigBlind, Math.round(view.pot * p.betSizePot));

    if (view.toCall === 0) {
      if (isValue && rng() < p.valueBetFrequency) return this.bet(view, betSize);
      if (isValue) return { type: 'check' }; // slow-play
      // Non-value hands: the previous street's aggressor continues (c-bet or
      // barrel) at cbetFrequency; anyone else stabs at bluffFrequency.
      const stab = view.wasPreviousAggressor ? p.cbetFrequency : p.bluffFrequency;
      if (rng() < stab) return this.bet(view, betSize);
      return { type: 'check' };
    }

    const currentBet = view.committedThisStreet + view.toCall;
    const potBeforeBet = Math.max(1, view.pot - view.toCall);
    // A bet on a later street comes from a narrower, stronger range than a
    // random hand, so it is credited more (see STREET_RESPECT_FACTOR).
    const respect =
      p.betRespect * STREET_RESPECT_FACTOR[view.street] * Math.min(2, view.toCall / potBeforeBet);
    if (strength - respect >= p.valueThreshold && rng() < p.raiseFrequency) {
      const potAfterCall = view.pot + view.toCall;
      return this.raiseTo(view, currentBet + Math.round(potAfterCall * p.betSizePot));
    }
    // Calling uses raw equity: that is what pot odds compare against.
    const potOdds = view.toCall / (view.pot + view.toCall);
    if (equity >= potOdds + p.callMargin + respect) return { type: 'call' };
    return { type: 'fold' };
  }

  private passive(view: DecisionView): Action {
    return view.toCall > 0 ? { type: 'call' } : { type: 'check' };
  }

  private checkOrFold(view: DecisionView): Action {
    return view.toCall > 0 ? { type: 'fold' } : { type: 'check' };
  }

  private bet(view: DecisionView, size: number): Action {
    const action = this.raiseTo(view, view.committedThisStreet + size);
    return action.type === 'raise' ? { type: 'bet', amount: action.amount } : action;
  }

  /** Raise to `target`, clamped to the legal minimum and to all-in. */
  private raiseTo(view: DecisionView, target: number): Action {
    const allIn = view.committedThisStreet + view.stack;
    // Cannot raise if calling already puts us all in.
    if (view.toCall >= view.stack) return { type: 'call' };
    const amount = Math.min(allIn, Math.max(view.minRaiseTo, Math.round(target)));
    return { type: 'raise', amount };
  }
}

export function createBot(id: keyof typeof PROFILES, name?: string): ParametricBot {
  return new ParametricBot(PROFILES[id], name);
}
