import { describe, expect, it } from 'vitest'
import { seededRng } from '../engine/index.ts'
import { GameSession, HERO_ID, sanitize } from './session.ts'

function playOut(s: GameSession, hero: 'call' | 'fold' = 'call') {
  let guard = 0
  while (!s.hand!.isComplete) {
    if (++guard > 500) throw new Error('hand did not finish')
    if (s.isHeroTurn) {
      const legal = s.heroLegal()!
      if (hero === 'fold' && legal.canFold) s.heroAct({ type: 'fold' })
      else s.heroAct(legal.canCheck ? { type: 'check' } : { type: 'call' })
    } else s.stepBot()
  }
}

const total = (s: GameSession) => s.table.seats.reduce((sum, x) => sum + x.stack, 0)

describe('GameSession', () => {
  it('seats the hero first and names bots by type', () => {
    const s = new GameSession({ opponents: ['tag', 'tag', 'station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(1) })
    expect(s.seats.map((x) => x.name)).toEqual(['You', 'TAG 1', 'TAG 2', 'Station 1'])
  })

  it('plays many hands and conserves chips (bots rebuy)', () => {
    const s = new GameSession({ opponents: ['tag', 'lag', 'rock', 'station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(7) })
    for (let i = 0; i < 25 && !s.heroBusted; i++) {
      const before = total(s) + s.table.seats.filter((x) => x.id !== HERO_ID && x.stack === 0).length * 200
      s.startHand()
      playOut(s)
      expect(s.summary()).not.toBeNull()
      s.table.settleCurrent()
      expect(total(s)).toBe(before)
    }
    expect(s.handNumber).toBeGreaterThan(0)
  })

  it('hides bot cards unless the hand reaches showdown, and never shows folded hands', () => {
    const s = new GameSession({ opponents: ['station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(3) })
    s.startHand()
    expect(s.showCards(HERO_ID)).toBe(true)
    expect(s.showCards('bot1')).toBe(false)
    playOut(s)
    const r = s.hand!.result!
    expect(s.showCards('bot1')).toBe(r.wentToShowdown && !s.hand!.player('bot1').folded)
  })

  it('reports the hero net for the hand', () => {
    const s = new GameSession({ opponents: ['station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(5) })
    s.startHand()
    playOut(s, 'fold')
    const net = s.summary()!.heroNet
    expect(net).toBe(s.heroStack - 200)
  })

  it('lets the hero rebuy after busting', () => {
    const s = new GameSession({ opponents: ['station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(9) })
    s.table.seats[0]!.stack = 0
    expect(s.heroBusted).toBe(true)
    s.rebuyHero()
    expect(s.heroStack).toBe(200)
    expect(s.heroBuyIns).toBe(400)
  })

  it('labels the last action per player and clears bets on a new street', () => {
    const s = new GameSession({ opponents: ['station', 'station'], startingStack: 200, smallBlind: 1, bigBlind: 2, rng: seededRng(11) })
    s.startHand()
    while (s.hand!.street === 'preflop') {
      if (s.isHeroTurn) s.heroAct(s.heroLegal()!.canCheck ? { type: 'check' } : { type: 'call' })
      else s.stepBot()
    }
    if (s.hand!.isComplete) return
    const labels = Object.values(s.lastActions())
    expect(labels.every((l) => l === 'Fold' || l === 'All-in')).toBe(true)
  })
})

describe('sanitize', () => {
  const legal = { canFold: true, canCheck: false, callAmount: 4, canBet: false, canRaise: true, minRaiseTo: 8, maxRaiseTo: 100 }
  it('clamps raise sizes into the legal range', () => {
    expect(sanitize({ type: 'raise', amount: 3 }, legal)).toEqual({ type: 'raise', amount: 8 })
    expect(sanitize({ type: 'raise', amount: 500 }, legal)).toEqual({ type: 'raise', amount: 100 })
  })
  it('turns an illegal check into a fold and a free fold into a check', () => {
    expect(sanitize({ type: 'check' }, legal)).toEqual({ type: 'fold' })
    expect(sanitize({ type: 'fold' }, { ...legal, canFold: false, canCheck: true })).toEqual({ type: 'check' })
  })
  it('converts a raise into a call when raising is closed', () => {
    expect(sanitize({ type: 'raise', amount: 20 }, { ...legal, canRaise: false })).toEqual({ type: 'call' })
  })
})
