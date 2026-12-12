import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'

describe('App', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('starts on the setup screen', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Poker Trainer' })).toBeInTheDocument()
    expect(screen.getAllByRole('combobox', { name: /player type/ })).toHaveLength(4)
  })

  it('changes the number of opponents', () => {
    render(<App />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Opponents' }), { target: { value: '2' } })
    expect(screen.getAllByRole('combobox', { name: /player type/ })).toHaveLength(2)
  })

  it('sits down, deals the hero two face-up cards, and plays a hand to the end', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Sit down' }))
    const hero = screen.getByTestId('seat-you')
    expect(within(hero).getAllByRole('img').filter((el) => el.getAttribute('aria-label') !== 'face-down card')).toHaveLength(2)

    // Fold or check whenever it is our turn; let bots act on their timers.
    for (let i = 0; i < 200 && !screen.queryByRole('button', { name: /Deal/ }); i++) {
      const fold = screen.queryByRole('button', { name: 'Fold' })
      const check = screen.queryByRole('button', { name: 'Check' })
      if (fold) fireEvent.click(fold)
      else if (check) fireEvent.click(check)
      else act(() => vi.advanceTimersByTime(1500))
    }
    expect(screen.getByRole('button', { name: /Deal/ })).toBeInTheDocument()
    expect(screen.getByText(/this hand\./)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Deal/ }))
    expect(screen.getByText(/Hand 2/)).toBeInTheDocument()
  })
})
