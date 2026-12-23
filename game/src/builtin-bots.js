// builtin-bots.js — six deterministic reference bots shipped with BotArena,
// plus versioned variants (v1/v2) for the version-comparison screen.
import { defineBot, bidWithinWindow, seededUnitInterval } from "./bot-interface.js";

export const sprintBot = defineBot({
  id: "sprint",
  name: "Sprint",
  blurb: "Bids low to win volume: cost + 2, + 3 on small orders.",
  bid(state) {
    const extra = state.orderSize <= 2 ? 3 : 2;
    return bidWithinWindow(state, state.cost + extra);
  },
});

export const margeBot = defineBot({
  id: "marge",
  name: "Marge",
  blurb: "Bids for margin: wants at least 45% of the headroom, else passes.",
  bid(state) {
    const headroom = state.ceiling - state.cost;
    if (headroom < 4) return null;
    return bidWithinWindow(state, state.cost + Math.ceil(headroom * 0.45));
  },
});

export function makeTaktikBot(version) {
  // v2 guards capacity harder: bigger reserve, higher scarce share, and it
  // passes on thin headroom while scarce so late orders still find capacity.
  const tune =
    version === "v2"
      ? { reserve: 0.3, scarceShare: 0.6, normalShare: 0.2, scarceHeadroom: 7 }
      : { reserve: 0.18, scarceShare: 0.55, normalShare: 0.22, scarceHeadroom: 6 };
  return defineBot({
    id: `taktik-${version}`,
    name: "Taktik",
    version,
    blurb:
      version === "v2"
        ? "Adaptive v2: guards capacity per remaining order, shades bids when scarce."
        : "Adaptive v1: bids by remaining capacity vs orders left.",
    bid(state) {
      const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
      const scarce = capacityPerOrder < state.orderSize * (1 + tune.reserve);
      const headroom = state.ceiling - state.cost;
      if (headroom < 2) return null;
      if (scarce && headroom < tune.scarceHeadroom) return null; // save capacity
      const share = scarce ? tune.scarceShare : tune.normalShare;
      return bidWithinWindow(state, state.cost + Math.max(1, Math.round(headroom * share)));
    },
  });
}

export function makeSprintBot(version) {
  return defineBot({
    id: `sprint-${version}`,
    name: "Sprint",
    version,
    blurb: version === "v2" ? "Volume v2: cost + 1 always, skips size-5 orders." : sprintBot.blurb,
    bid(state) {
      if (version === "v2" && state.orderSize === 5) return null;
      return bidWithinWindow(state, state.cost + (version === "v2" ? 1 : state.orderSize <= 2 ? 3 : 2));
    },
  });
}

export function makeMargeBot(version) {
  return defineBot({
    id: `marge-${version}`,
    name: "Marge",
    version,
    blurb: version === "v2" ? "Margin v2: wants 35% of headroom, passes below 3." : margeBot.blurb,
    bid(state) {
      const headroom = state.ceiling - state.cost;
      const floor = version === "v2" ? 3 : 4;
      if (headroom < floor) return null;
      return bidWithinWindow(state, state.cost + Math.ceil(headroom * (version === "v2" ? 0.35 : 0.45)));
    },
  });
}

export const zufallFixBot = defineBot({
  id: "zufall-fix",
  name: "Zufall-fix",
  blurb: "Seeded pseudo-random bid in the valid window; same seed, same bids.",
  bid(state) {
    const r = seededUnitInterval(state.seed, "zufall-fix", state.playing, state.orderIndex);
    if (r < 0.12) return null;
    return bidWithinWindow(state, state.cost + 1 + r * Math.max(0, state.ceiling - state.cost - 1));
  },
});

export const rechnerBot = defineBot({
  id: "rechner",
  name: "Rechner",
  blurb: "Profit-per-capacity: only takes orders paying ≥ 2 points per unit.",
  bid(state) {
    const target = state.cost + 2 * state.orderSize;
    if (target > state.ceiling) return null;
    return bidWithinWindow(state, target);
  },
});

export const sparsamBot = defineBot({
  id: "sparsam",
  name: "Sparsam",
  blurb: "Patient: small orders only, bids a third of the headroom.",
  bid(state) {
    if (state.orderSize > 3) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 3) return null;
    return bidWithinWindow(state, state.cost + Math.max(1, Math.round(headroom / 3)));
  },
});

// The league roster: six built-in bots for arena, replay and leaderboard.
export const BUILTIN_BOTS = [
  makeSprintBot("v1"),
  makeMargeBot("v1"),
  makeTaktikBot("v1"),
  zufallFixBot,
  rechnerBot,
  sparsamBot,
];
BUILTIN_BOTS[0].id = "sprint";
BUILTIN_BOTS[1].id = "marge";
BUILTIN_BOTS[2].id = "taktik";

// Versioned variants offered on the version-comparison screen.
export const BOT_VERSIONS = [
  makeTaktikBot("v1"),
  makeTaktikBot("v2"),
  makeSprintBot("v1"),
  makeSprintBot("v2"),
  makeMargeBot("v1"),
  makeMargeBot("v2"),
];

export function botById(id) {
  return [...BUILTIN_BOTS, ...BOT_VERSIONS].find((bot) => bot.id === id) ?? BUILTIN_BOTS[0];
}
export function botLabel(bot) {
  return bot.version && bot.id.includes("-v") ? `${bot.name} ${bot.version}` : bot.name;
}
