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
- `npm run sim -- [hands] [seed]` runs bot-vs-bot tables and prints each opponent type's HUD stats against its targets

## Play on your phone

Every push to `main` builds, tests and deploys to GitHub Pages via `.github/workflows/deploy.yml`:
https://carneya.github.io/PokerTrainer/

The site is an installable web app (manifest, icons, offline service worker in `public/`).
- iPhone (Safari): Share, then Add to Home Screen.
- Android (Chrome): menu, then Install app (or Add to Home screen).

After a deploy, the installed app picks up the new version on its next launch with a connection.

One-time setup: repo Settings, Pages, Source: GitHub Actions.

## Layout

- `src/engine/` game rules: deck, betting, hand evaluation. Pure TypeScript, no React.
- `src/bots/` opponent player types. Pure TypeScript, no React.
- `src/sim/` bot-vs-bot simulation and HUD stats, used to tune the bots. Pure TypeScript.
- `src/game/` session controller: seats the hero against bots, runs hands, builds labels and history. Pure TypeScript.
- `src/ui/` React screens: setup (pick opponents) and the table.

Conventions: strict TypeScript with `erasableSyntaxOnly` (no enums or namespaces). Tests sit next to the code as `*.test.ts(x)`.
