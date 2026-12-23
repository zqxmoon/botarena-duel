# botarena-duel

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zqxmoon/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zqxmoon/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable sealed-bid duel arena for autonomous bots. Two bot strategies bid on 30 delivery orders (size 1–5, price ceiling 8–28, cost 3 points per capacity unit, 24 capacity each); the lowest valid bid wins, Seat A has priority on equal bids, an order with no valid bid goes to nobody, and the same 30 orders are played twice with seats swapped and capacity reset to 24. Five screens, all driven by the real deterministic engine: live arena (play/pause/step), replay from seed with duel-log hash, round-robin leaderboard of six built-in bots, bot version comparison on identical opponents and seeds, and a developer page with the bot interface plus JSON duel-log export/import. Same seed + same two bots always produce exactly the same duel log. No network requests, no external fonts or scripts, no accounts or real money.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
```

## How to open

The app is the static files under `game/` (`game/index.html` at its root) with no build step. Serve that folder with any static HTTP server — `node serve.ts` in this repository does it on port 8080 — and open it in desktop Chrome. It runs fully offline. `main.ts` (Node 22) is the make.fun entry program: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json` there.

Screens: **1 Arena** (pick bot A, bot B and a seed; play, pause, step forward/back through all 60 orders), **2 Replay** (reopen a finished duel from its seed and step order by order; seed and log hash are shown large, with why each order was won or lost), **3 Leaderboard** (round-robin of all built-in bots, each pair in both seat orders; wins/draws/losses, league points 3/1/0, average score), **4 Version compare** (version X vs Y against the same three opponents on the same seeds, listing every order where the winner changed), **5 Developer** (bot interface, JSON export and import of a full duel log).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns one hidden integer bid, or `null` to pass. It sees only its own state — never the opponent's bid or capacity.

```js
import { defineBot, bidWithinWindow } from "./game/src/bot-interface.js";

export const myBot = defineBot({
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "Bids halfway between cost and ceiling.",
  bid(state) {
    // state: { seed, playing, seat, orderIndex, ordersLeft,
    //          orderSize, ceiling, cost, capacityLeft, score }
    if (state.capacityLeft < state.orderSize) return null; // pass
    const mid = state.cost + (state.ceiling - state.cost) / 2;
    return bidWithinWindow(state, mid); // valid iff cost < bid <= ceiling
  },
});
```

A bid is valid only if it is above cost (3 × order size), at or below the ceiling, and the bot has enough capacity left; anything else (including passing) simply cannot win that order. Derive any randomness from `state.seed` (see `seededUnitInterval` in `game/src/bot-interface.js`, used by Zufall-fix) so duels replay identically — never use `Math.random`.

## How to add a bot

1. Write the bot with `defineBot` in `game/src/builtin-bots.js` (or a new module it imports).
2. Add it to the `BUILTIN_BOTS` array — it then appears in the Arena and Replay pickers and joins the Leaderboard round-robin.
3. For version comparison, add `v1`/`v2` variants (see `makeTaktikBot`) to `BOT_VERSIONS`.
4. Run `node tests/duel-engine.test.mjs` to check the rules, determinism and log export/import still hold.

Built-in bots: Sprint (low bids, volume), Marge (margin), Taktik (adapts to remaining capacity and orders left), Zufall-fix (seeded pseudo-random), Rechner (profit per capacity), Sparsam (patient, small orders only) — all deterministic.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7r1zc446&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
