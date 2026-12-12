import type { Card } from '../engine/index.ts';

const RANK_TEXT: Record<number, string> = { 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SUIT_SYMBOL = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
const SUIT_NAME = { c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' } as const;
const RANK_NAME: Record<number, string> = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };

export function cardLabel(card: Card): string {
  return `${RANK_NAME[card.rank] ?? card.rank} of ${SUIT_NAME[card.suit]}`;
}

interface Props {
  card?: Card;
  /** Show the back instead of the face. */
  faceDown?: boolean;
  small?: boolean;
}

export function PlayingCard({ card, faceDown, small }: Props) {
  const size = small ? ' card--small' : '';
  if (!card || faceDown) return <div className={`card card--back${size}`} aria-label="face-down card" role="img" />;
  const red = card.suit === 'h' || card.suit === 'd';
  return (
    <div className={`card${red ? ' card--red' : ''}${size}`} role="img" aria-label={cardLabel(card)}>
      <span className="card__rank">{RANK_TEXT[card.rank] ?? card.rank}</span>
      <span className="card__suit">{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

/** Empty slot for a board card not dealt yet. */
export function CardSlot() {
  return <div className="card card--slot" aria-hidden="true" />;
}
