# Poker Trainer

Practice Texas Hold'em against different opponent player types.

## Stack

TypeScript, React, Vite. Tests run on Vitest with jsdom and Testing Library.

## Scripts

- `npm install` once
- `npm run dev` starts the app at http://localhost:5173
- `npm test` runs the tests once (`npm run test:watch` to watch)
- `npm run typecheck` checks types
- `npm run build` type-checks and builds to `dist/`

## Layout

- `src/engine/` game rules: deck, betting, hand evaluation. Pure TypeScript, no React.
- `src/bots/` opponent player types. Pure TypeScript, no React.
- `src/game/` session controller: seats the hero against bots, runs hands, builds labels and history. Pure TypeScript.
- `src/ui/` React screens: setup (pick opponents) and the table.

Conventions: strict TypeScript with `erasableSyntaxOnly` (no enums or namespaces). Tests sit next to the code as `*.test.ts(x)`.
