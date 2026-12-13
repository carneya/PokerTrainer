import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })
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

  it('shows equity only when toggled on, and remembers the choice', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Sit down' }))
    const toggle = screen.getByRole('checkbox', { name: 'Equity' })
    expect(toggle).not.toBeChecked()
    expect(screen.queryByTestId('equity')).not.toBeInTheDocument()

    fireEvent.click(toggle)
    expect(screen.getByTestId('equity')).toHaveTextContent(/calculating/)
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByTestId('equity')).toHaveTextContent(/Equity \d+% vs \d random hands?/)
    expect(localStorage.getItem('pokertrainer.showEquity')).toBe('1')

    cleanup()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Sit down' }))
    expect(screen.getByRole('checkbox', { name: 'Equity' })).toBeChecked()
  })

  it('hides equity once the hero folds', () => {
    localStorage.setItem('pokertrainer.showEquity', '1')
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Sit down' }))
    for (let i = 0; i < 50 && !screen.queryByRole('button', { name: 'Fold' }); i++) act(() => vi.advanceTimersByTime(1500))
    const fold = screen.queryByRole('button', { name: 'Fold' })
    if (!fold) return // hand ended before the hero had to act
    expect(screen.getByTestId('equity')).toBeInTheDocument()
    fireEvent.click(fold)
    expect(screen.queryByTestId('equity')).not.toBeInTheDocument()
  })
})
