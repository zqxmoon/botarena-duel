// bot-interface.js — the developer bot interface: a bot is a JavaScript function
// bid(visibleState) that returns one hidden integer bid, or null to pass.
// visibleState = { seed, playing, seat, orderIndex, ordersLeft, orderSize,
//                  ceiling, cost, capacityLeft, score }  (own state only: the
// opponent's bid and capacity stay hidden until both bids are revealed).

export function defineBot({ id, name, version, blurb, bid }) {
  if (typeof bid !== "function") throw new Error(`bot ${id} needs a bid(state) function`);
  return { id, name, version: version ?? "v1", blurb, bid };
}

// Clamp a desired bid into the valid window (cost, ceiling], or pass if empty.
export function bidWithinWindow(state, desired) {
  if (state.capacityLeft < state.orderSize) return null;
  const lowestValid = state.cost + 1;
  if (lowestValid > state.ceiling) return null; // no bid can be valid: pass
  return Math.min(state.ceiling, Math.max(lowestValid, Math.round(desired)));
}

// Deterministic pseudo-random in [0,1) from seed + bot + order — no Math.random,
// so Zufall-fix replays identically from the same seed.
export function seededUnitInterval(seed, botId, playing, orderIndex) {
  const text = `${seed}|${botId}|${playing}|${orderIndex}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export const BOT_INTERFACE_EXAMPLE = `// A bot is one function: visible state in, integer bid or null (pass) out.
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
});`;
