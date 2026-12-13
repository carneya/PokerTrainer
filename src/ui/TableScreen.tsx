import { useEffect, useReducer, useState } from 'react';
import type { Action } from '../engine/index.ts';
import { GameSession, HERO_ID, archetypeLabel } from '../game/session.ts';
import { potOddsToCall } from '../game/equity.ts';
import { ActionBar } from './ActionBar.tsx';
import { EquityPanel } from './EquityPanel.tsx';
import { useEquity, useShowEquity } from './useEquity.ts';
import { CardSlot, PlayingCard } from './PlayingCard.tsx';

const SPEEDS = { slow: 1200, normal: 700, fast: 250 } as const;
type Speed = keyof typeof SPEEDS;

interface Props {
  session: GameSession;
  onLeave: () => void;
}

export function TableScreen({ session, onLeave }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [showLog, setShowLog] = useState(false);
  const [showEquity, setShowEquity] = useShowEquity();
  const hand = session.hand;
  const done = !hand || hand.isComplete;

  // Bots act on a timer so the hero can follow the action. Once the hero folds, play out faster.
  useEffect(() => {
    if (!session.isBotTurn) return;
    const delay = session.heroInHand ? SPEEDS[speed] : Math.min(SPEEDS[speed], 200);
    const t = setTimeout(() => {
      session.stepBot();
      rerender();
    }, delay);
    return () => clearTimeout(t);
  });

  const deal = () => {
    if (session.heroBusted) session.rebuyHero();
    session.startHand();
    rerender();
  };
  const act = (a: Action) => {
    session.heroAct(a);
    rerender();
  };

  const n = session.seats.length;
  const acting = hand?.actingPlayer?.id;
  const lastActions = session.lastActions();
  const summary = session.summary();
  const legal = session.heroLegal();
  const heroState = hand?.player(HERO_ID);
  const winners = new Set(hand?.result?.pots.flatMap((p) => p.winners) ?? []);
  const sessionNet = done ? session.heroStack - session.heroBuyIns : 0;

  // Equity is shown while the hero is still live in an unfinished hand.
  const heroLive = !done && !!heroState && !heroState.folded && heroState.holeCards.length === 2;
  const liveOpponents = hand ? hand.players.filter((p) => p.id !== HERO_ID && !p.folded).length : 0;
  const equity = useEquity(heroState?.holeCards, hand?.board ?? [], liveOpponents, showEquity && heroLive);
  const needed = legal && legal.callAmount > 0 ? potOddsToCall(hand!.pot, legal.callAmount) : null;

  return (
    <section className="table-screen">
      <header className="topbar">
        <button type="button" className="link-btn" onClick={onLeave}>
          ← Leave table
        </button>
        <span className="topbar__stats">
          Hand {session.handNumber} · Blinds {session.config.smallBlind}/{session.config.bigBlind}
          {done && ` · Session ${sessionNet >= 0 ? '+' : ''}${sessionNet}`}
        </span>
        <label className="topbar__toggle">
          <input type="checkbox" checked={showEquity} onChange={(e) => setShowEquity(e.target.checked)} />
          Equity
        </label>
        <label className="topbar__speed">
          <span className="sr-only">Bot speed</span>
          <select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} aria-label="Bot speed">
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </label>
      </header>

      <div className="felt">
        <div className="felt__center">
          <div className="board" aria-label="Board">
            {Array.from({ length: 5 }, (_, i) => {
              const c = hand?.board[i];
              return c ? <PlayingCard key={i} card={c} /> : <CardSlot key={i} />;
            })}
          </div>
          <div className="pot" aria-live="polite">
            {hand ? `Pot ${hand.pot}` : 'Press Deal to start'}
          </div>
        </div>

        {session.seats.map((seat, k) => {
          // Hero at the bottom; seats run clockwise (to the hero's left first).
          const angle = Math.PI / 2 + (k * 2 * Math.PI) / n;
          const x = 50 + 39 * Math.cos(angle);
          const y = 50 + 41 * Math.sin(angle);
          const bx = 50 + 25 * Math.cos(angle);
          const by = 50 + 23 * Math.sin(angle);
          const p = hand?.players.find((pl) => pl.id === seat.id);
          const stack = session.stackOf(seat.id);
          const out = !p && !!hand; // busted, sat out this hand
          const isButton = !!hand && p?.seat === hand.button;
          const label = lastActions[seat.id];
          const reveal = session.showCards(seat.id);
          const cls = [
            'seat',
            seat.id === HERO_ID && 'seat--hero',
            acting === seat.id && 'seat--acting',
            (p?.folded || out) && 'seat--folded',
            done && winners.has(seat.id) && 'seat--winner',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={seat.id}>
              <div className={cls} style={{ left: `${x}%`, top: `${y}%` }} data-testid={`seat-${seat.id}`}>
                <div className="seat__cards">
                  {p && !(p.folded && seat.id !== HERO_ID) && p.holeCards.length > 0
                    ? p.holeCards.map((c, i) => <PlayingCard key={i} card={c} faceDown={!reveal} small={seat.id !== HERO_ID} />)
                    : null}
                </div>
                <div className="seat__plate">
                  <div className="seat__name">
                    {seat.name}
                    {isButton && (
                      <span className="dealer" title="Dealer button">
                        D
                      </span>
                    )}
                  </div>
                  {seat.kind !== 'hero' && <div className="seat__type">{archetypeLabel(seat.kind)}</div>}
                  <div className="seat__stack">{out ? 'Out' : stack}</div>
                  {label && <div className="seat__action">{label}</div>}
                </div>
              </div>
              {p && p.committed > 0 && (
                <div className="bet" style={{ left: `${bx}%`, top: `${by}%` }}>
                  {p.committed}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="controls">
        {showEquity && heroLive && <EquityPanel result={equity} opponents={liveOpponents} needed={needed} />}
        {legal && heroState ? (
          <ActionBar
            legal={legal}
            pot={hand!.pot}
            committed={heroState.committed}
            bigBlind={session.config.bigBlind}
            onAct={act}
          />
        ) : done ? (
          <div className="result">
            {summary && (
              <>
                <ul className="result__lines">
                  {summary.lines.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
                <p className={summary.heroNet >= 0 ? 'win' : 'loss'}>
                  You {summary.heroNet >= 0 ? 'won' : 'lost'} {Math.abs(summary.heroNet)} this hand.
                </p>
              </>
            )}
            {session.heroBusted ? (
              <button type="button" className="btn btn--primary btn--wide" onClick={deal}>
                You are out of chips. Rebuy for {session.config.startingStack} and deal
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--wide" onClick={deal} autoFocus>
                Deal {hand ? 'next hand' : ''}
              </button>
            )}
          </div>
        ) : (
          <p className="waiting muted">
            {session.heroInHand ? `Waiting for ${session.seat(acting!).name}…` : 'You folded. Playing out the hand…'}
          </p>
        )}
      </div>

      {hand && (
        <details className="log" open={showLog} onToggle={(e) => setShowLog((e.target as HTMLDetailsElement).open)}>
          <summary>Hand history</summary>
          <ol>
            {session.log().map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
