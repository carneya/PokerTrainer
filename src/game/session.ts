import { CATEGORY_NAMES, Table, cardToString, decisionView } from '../engine/index.ts';
import type { Action, Card, Hand, HandEvent, LegalActions, Rng } from '../engine/index.ts';
import { PROFILES, createBot } from '../bots/index.ts';
import type { ArchetypeId, Bot, DecisionView as BotView } from '../bots/index.ts';

export const HERO_ID = 'you';

export interface SessionConfig {
  /** One entry per opponent, seated clockwise after the hero. */
  opponents: ArchetypeId[];
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
  /** Bots that bust buy back in for the starting stack at the next hand. Default true. */
  rebuyBots?: boolean;
  rng?: Rng;
}

export interface SeatInfo {
  id: string;
  name: string;
  /** 'hero' for the human player, otherwise the bot archetype. */
  kind: 'hero' | ArchetypeId;
}

export interface HandSummary {
  /** One line per pot awarded, e.g. "TAG 2 wins 340 with Two Pair". */
  lines: string[];
  /** Hero's net result for the hand. */
  heroNet: number;
  wentToShowdown: boolean;
}

/**
 * Drives a game between the human hero and a set of bots. Pure TypeScript so it
 * can be tested without React; the UI calls step methods and re-renders.
 */
export class GameSession {
  readonly table: Table;
  readonly seats: SeatInfo[];
  readonly config: SessionConfig;
  private readonly bots = new Map<string, Bot>();
  private readonly rng: Rng;
  /** Hero stack at the start of the current hand, for the net result. */
  private heroStartStack = 0;
  /** Total chips the hero has bought in for (starting stack plus rebuys). */
  heroBuyIns: number;
  handNumber = 0;

  constructor(config: SessionConfig) {
    if (config.opponents.length < 1 || config.opponents.length > 8) throw new Error('Choose 1 to 8 opponents');
    this.config = config;
    this.rng = config.rng ?? Math.random;
    const counts: Partial<Record<ArchetypeId, number>> = {};
    this.seats = [{ id: HERO_ID, name: 'You', kind: 'hero' }];
    config.opponents.forEach((type, i) => {
      counts[type] = (counts[type] ?? 0) + 1;
      const id = `bot${i + 1}`;
      const name = `${shortLabel(type)} ${counts[type]}`;
      this.seats.push({ id, name, kind: type });
      this.bots.set(id, createBot(type, name));
    });
    this.table = new Table({
      players: this.seats.map((s) => ({ id: s.id, stack: config.startingStack })),
      smallBlind: config.smallBlind,
      bigBlind: config.bigBlind,
      // Random first button so the hero does not always start in the same spot.
      button: Math.floor(this.rng() * this.seats.length),
      rng: this.rng,
    });
    this.heroBuyIns = config.startingStack;
  }

  get hand(): Hand | null {
    return this.table.hand;
  }

  seat(id: string): SeatInfo {
    const s = this.seats.find((x) => x.id === id);
    if (!s) throw new Error(`Unknown seat ${id}`);
    return s;
  }

  /** Current chip count for a seat: live from the hand if one is running, else from the table. */
  stackOf(id: string): number {
    const h = this.hand;
    if (h) {
      const p = h.players.find((x) => x.id === id);
      if (p) return p.stack;
    }
    return this.table.seats.find((s) => s.id === id)?.stack ?? 0;
  }

  get heroStack(): number {
    this.table.settleCurrent();
    return this.table.seats.find((s) => s.id === HERO_ID)!.stack;
  }

  /** True when the hero has no chips and no hand is in progress. */
  get heroBusted(): boolean {
    const h = this.hand;
    if (h && !h.isComplete) return false;
    return this.heroStack === 0;
  }

  /** True when every bot is out of chips and rebuys are off. */
  get botsBusted(): boolean {
    if (this.config.rebuyBots ?? true) return false;
    this.table.settleCurrent();
    return this.table.seats.every((s) => s.id === HERO_ID || s.stack === 0);
  }

  get canStartHand(): boolean {
    const h = this.hand;
    return (!h || h.isComplete) && !this.heroBusted && !this.botsBusted;
  }

  startHand(): Hand {
    this.table.settleCurrent();
    if (this.config.rebuyBots ?? true) {
      for (const s of this.table.seats) if (s.id !== HERO_ID && s.stack === 0) s.stack = this.config.startingStack;
    }
    this.heroStartStack = this.heroStack;
    this.handNumber++;
    return this.table.startHand();
  }

  /** Hero buys back in for the starting stack after busting. */
  rebuyHero(): void {
    this.table.settleCurrent();
    const s = this.table.seats.find((x) => x.id === HERO_ID)!;
    if (s.stack > 0) return;
    s.stack = this.config.startingStack;
    this.heroBuyIns += this.config.startingStack;
  }

  /** Hero is still in the current hand. */
  get heroInHand(): boolean {
    const h = this.hand;
    return !!h && !h.player(HERO_ID).folded;
  }

  get isHeroTurn(): boolean {
    return this.hand?.actingPlayer?.id === HERO_ID;
  }

  get isBotTurn(): boolean {
    const p = this.hand?.actingPlayer;
    return !!p && p.id !== HERO_ID;
  }

  heroLegal(): LegalActions | null {
    return this.isHeroTurn ? this.hand!.legalActions() : null;
  }

  heroAct(action: Action): void {
    if (!this.isHeroTurn) throw new Error('Not your turn');
    this.hand!.act(action);
  }

  /** Let the bot to act make one decision. Returns the action taken. */
  stepBot(): Action {
    const h = this.hand;
    const p = h?.actingPlayer;
    if (!h || !p || p.id === HERO_ID) throw new Error('No bot to act');
    const bot = this.bots.get(p.id)!;
    const view = decisionView(h) as unknown as BotView;
    const action = sanitize(bot.decide(view, this.rng), h.legalActions());
    h.act(action);
    return action;
  }

  /** Last action each player took on the current street, for seat labels. */
  lastActions(): Record<string, string> {
    const h = this.hand;
    const out: Record<string, string> = {};
    if (!h) return out;
    for (const e of h.events) {
      // A new street clears bet labels; folds and all-ins stay visible.
      if (e.type === 'board') for (const k of Object.keys(out)) if (out[k] !== 'Fold' && out[k] !== 'All-in') delete out[k];
      if (e.type === 'action') out[e.playerId] = actionLabel(e);
    }
    return out;
  }

  /** Human-readable hand history for the current hand. */
  log(): string[] {
    const h = this.hand;
    if (!h) return [];
    return h.events.flatMap((e) => describeEvent(e, this));
  }

  summary(): HandSummary | null {
    const h = this.hand;
    const r = h?.result;
    if (!h || !r) return null;
    const lines = r.pots.map((pot, i) => {
      const names = pot.winners.map((id) => this.seat(id).name);
      const potName = r.pots.length > 1 ? (i === 0 ? 'the main pot' : `side pot ${i}`) : 'the pot';
      const verb = names.length > 1 || pot.winners[0] === HERO_ID ? (names.length > 1 ? 'split' : 'win') : 'wins';
      const how = pot.winningHand ? ` with ${CATEGORY_NAMES[pot.winningHand.category]}` : '';
      return `${names.join(' and ')} ${verb} ${potName} (${pot.amount})${how}`;
    });
    return { lines, heroNet: r.finalStacks[HERO_ID]! - this.heroStartStack, wentToShowdown: r.wentToShowdown };
  }

  /** Whether a player's hole cards should be face up for the hero. */
  showCards(id: string): boolean {
    if (id === HERO_ID) return true;
    const h = this.hand;
    if (!h?.result?.wentToShowdown) return false;
    return !h.player(id).folded;
  }
}

/** Clamp a bot decision to something the engine accepts, so a bot bug never freezes the table. */
export function sanitize(action: Action, legal: LegalActions): Action {
  switch (action.type) {
    case 'fold':
      return legal.canFold ? action : { type: 'check' };
    case 'check':
      return legal.canCheck ? action : { type: 'fold' };
    case 'call':
      return legal.canCheck ? { type: 'check' } : action;
    case 'bet':
    case 'raise': {
      if (!legal.canBet && !legal.canRaise) return legal.canCheck ? { type: 'check' } : { type: 'call' };
      const amount = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(action.amount)));
      return { type: legal.canBet ? 'bet' : 'raise', amount };
    }
  }
}

function shortLabel(type: ArchetypeId): string {
  return { tag: 'TAG', lag: 'LAG', rock: 'Rock', station: 'Station' }[type];
}

export function archetypeLabel(type: ArchetypeId): string {
  return PROFILES[type].label;
}

export function archetypeDescription(type: ArchetypeId): string {
  return PROFILES[type].description;
}

function actionLabel(e: Extract<HandEvent, { type: 'action' }>): string {
  if (e.allIn && e.action.type !== 'fold' && e.action.type !== 'check') return 'All-in';
  switch (e.action.type) {
    case 'fold':
      return 'Fold';
    case 'check':
      return 'Check';
    case 'call':
      return `Call ${e.amountAdded}`;
    case 'bet':
      return `Bet ${e.action.amount}`;
    case 'raise':
      return `Raise to ${e.action.amount}`;
  }
}

const cards = (cs: Card[]) => cs.map(cardToString).join(' ');

function describeEvent(e: HandEvent, s: GameSession): string[] {
  const name = 'playerId' in e ? s.seat(e.playerId).name : '';
  switch (e.type) {
    case 'ante':
      return [`${name} posts ante ${e.amount}`];
    case 'blind':
      return [`${name} posts ${e.blind} blind ${e.amount}`];
    case 'deal-hole':
      return e.playerId === HERO_ID ? [`You are dealt ${cards(e.cards)}`] : [];
    case 'action':
      return [`${name}: ${actionLabel(e).toLowerCase()}`];
    case 'uncalled-return':
      return [`${e.amount} returned to ${name}`];
    case 'board':
      return [`${e.street[0]!.toUpperCase()}${e.street.slice(1)}: ${cards(e.cards)}`];
    case 'showdown':
      return [`${name} shows ${cards(s.hand!.player(e.playerId).holeCards)} (${CATEGORY_NAMES[e.hand.category]})`];
    case 'award':
      return [`${name} collects ${e.amount}`];
  }
}
