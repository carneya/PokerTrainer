export interface Contribution {
  playerId: string;
  /** Total chips put in during the hand (after any uncalled amount was returned). */
  amount: number;
  folded: boolean;
}

export interface Pot {
  amount: number;
  /** Players who can win this pot, in the order they were given. */
  eligible: string[];
}

/**
 * Split total contributions into a main pot and side pots.
 * Each level of all-in creates a new pot. Folded chips stay in the pots but folded players are not eligible.
 * Adjacent pots with the same eligible players are merged.
 */
export function buildPots(contributions: readonly Contribution[]): Pot[] {
  const levels = [...new Set(contributions.filter((c) => c.amount > 0).map((c) => c.amount))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    for (const c of contributions) amount += Math.max(0, Math.min(c.amount, level) - prev);
    const eligible = contributions.filter((c) => !c.folded && c.amount >= level).map((c) => c.playerId);
    prev = level;
    if (amount === 0) continue;
    const last = pots[pots.length - 1];
    if (last && (eligible.length === 0 || sameMembers(last.eligible, eligible))) {
      last.amount += amount;
    } else {
      pots.push({ amount, eligible });
    }
  }
  return pots;
}

function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/**
 * Split a pot among winners. Odd chips go one at a time to winners in `order`
 * (pass players ordered clockwise starting left of the button).
 */
export function splitPot(amount: number, winners: readonly string[], order: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (winners.length === 0) return out;
  const share = Math.floor(amount / winners.length);
  let remainder = amount - share * winners.length;
  for (const w of winners) out.set(w, share);
  for (const id of order) {
    if (remainder === 0) break;
    if (out.has(id)) {
      out.set(id, out.get(id)! + 1);
      remainder--;
    }
  }
  return out;
}
