import { useState } from 'react'
import { GameSession } from './game/session.ts'
import { SetupScreen, type SetupChoice } from './ui/SetupScreen.tsx'
import { TableScreen } from './ui/TableScreen.tsx'

const SMALL_BLIND = 1
const BIG_BLIND = 2

export default function App() {
  const [choice, setChoice] = useState<SetupChoice | undefined>()
  const [session, setSession] = useState<GameSession | null>(null)

  const start = (c: SetupChoice) => {
    setChoice(c)
    const s = new GameSession({
      opponents: c.opponents,
      startingStack: c.stackBb * BIG_BLIND,
      smallBlind: SMALL_BLIND,
      bigBlind: BIG_BLIND,
    })
    s.startHand()
    setSession(s)
  }

  return (
    <main className="app">
      {session ? (
        <TableScreen session={session} onLeave={() => setSession(null)} />
      ) : (
        <SetupScreen onStart={start} initial={choice} />
      )}
    </main>
  )
}
