// duel-engine.js — the real sealed-bid duel engine that drives every BotArena screen.
// Rules: 30 orders (size 1-5, ceiling 8-28), 24 capacity per bot per playing,
// cost 3 points per capacity unit, a bid is valid only above cost, at or below
// the ceiling, with enough capacity left; lowest valid bid wins, equal bids go
// to Seat A (fixed seat priority); the same 30 orders are played twice with the
// seats swapped and capacity reset to 24; higher total score wins, equal is a draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat A"; // fixed: Seat A wins equal bids

export function hashSeedToUint32(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeSeededRandom(seed) {
  let state = hashSeedToUint32(seed) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const random = makeSeededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(random() * 5), // 1..5 capacity units
      ceiling: 8 + Math.floor(random() * 21), // 8..28 points
    });
  }
  return orders;
}

export function orderCost(order) {
  return order.size * COST_PER_UNIT;
}

// Returns { valid, reason } — the single place bid validity is decided.
export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: "pass" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (capacityLeft < order.size)
    return { valid: false, reason: `only ${capacityLeft} capacity left, order needs ${order.size}` };
  if (bid <= orderCost(order))
    return { valid: false, reason: `bid ${bid} is not above cost ${orderCost(order)} (3 × ${order.size})` };
  if (bid > order.ceiling)
    return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: `valid: cost ${orderCost(order)} < ${bid} ≤ ceiling ${order.ceiling}` };
}

// Resolve one order from the two sealed bids. Seat A has fixed priority on ties.
export function resolveOrder(order, bidSeatA, bidSeatB, capacitySeatA, capacitySeatB) {
  const checkA = validateBid(bidSeatA, order, capacitySeatA);
  const checkB = validateBid(bidSeatB, order, capacitySeatB);
  let winnerSeat = null;
  let why;
  if (checkA.valid && checkB.valid) {
    if (bidSeatA < bidSeatB) {
      winnerSeat = "A";
      why = `Seat A bid ${bidSeatA} < Seat B bid ${bidSeatB}: lowest valid bid wins`;
    } else if (bidSeatB < bidSeatA) {
      winnerSeat = "B";
      why = `Seat B bid ${bidSeatB} < Seat A bid ${bidSeatA}: lowest valid bid wins`;
    } else {
      winnerSeat = "A";
      why = `equal bids ${bidSeatA}: Seat A priority decides`;
    }
  } else if (checkA.valid) {
    winnerSeat = "A";
    why = `only Seat A bid valid (${checkB.reason === "pass" ? "Seat B passed" : "Seat B: " + checkB.reason})`;
  } else if (checkB.valid) {
    winnerSeat = "B";
    why = `only Seat B bid valid (${checkA.reason === "pass" ? "Seat A passed" : "Seat A: " + checkA.reason})`;
  } else {
    why = `no valid bid (${checkA.reason}; ${checkB.reason}) — order goes to nobody`;
  }
  const winningBid = winnerSeat === "A" ? bidSeatA : winnerSeat === "B" ? bidSeatB : null;
  return {
    winnerSeat,
    why,
    checkA,
    checkB,
    profit: winningBid === null ? 0 : winningBid - orderCost(order),
  };
}

// One playing of the 30 orders: botSeatA sits in Seat A, botSeatB in Seat B.
export function runPlaying(orders, botSeatA, botSeatB, seed, playingIndex) {
  let capacityA = START_CAPACITY;
  let capacityB = START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  const rows = [];
  for (const order of orders) {
    const stateFor = (seat, capacityLeft, score) => ({
      seed,
      playing: playingIndex + 1,
      seat,
      orderIndex: order.index,
      ordersLeft: ORDERS_PER_DUEL - order.index,
      orderSize: order.size,
      ceiling: order.ceiling,
      cost: orderCost(order),
      capacityLeft,
      score,
    });
    const bidA = botSeatA.bid(stateFor("A", capacityA, scoreA));
    const bidB = botSeatB.bid(stateFor("B", capacityB, scoreB));
    const result = resolveOrder(order, bidA, bidB, capacityA, capacityB);
    if (result.winnerSeat === "A") {
      capacityA -= order.size;
      scoreA += result.profit;
    } else if (result.winnerSeat === "B") {
      capacityB -= order.size;
      scoreB += result.profit;
    }
    rows.push({
      playing: playingIndex + 1,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: orderCost(order),
      seatABot: botSeatA.id,
      seatBBot: botSeatB.id,
      bidSeatA: bidA ?? null,
      bidSeatB: bidB ?? null,
      validSeatA: result.checkA.valid,
      validSeatB: result.checkB.valid,
      winnerSeat: result.winnerSeat,
      winnerBot: result.winnerSeat === "A" ? botSeatA.id : result.winnerSeat === "B" ? botSeatB.id : null,
      profit: result.profit,
      why: result.why,
      capacitySeatAAfter: capacityA,
      capacitySeatBAfter: capacityB,
      scoreSeatAAfter: scoreA,
      scoreSeatBAfter: scoreB,
    });
  }
  return { rows, scoreSeatA: scoreA, scoreSeatB: scoreB };
}

// A full duel: the same order sequence twice, seats swapped, capacity reset to 24.
export function runDuel(botA, botB, seed) {
  const orders = generateOrderSequence(seed);
  if (orders.length !== ORDERS_PER_DUEL) throw new Error("a duel is exactly 30 orders");
  const first = runPlaying(orders, botA, botB, seed, 0);
  const second = runPlaying(orders, botB, botA, seed, 1); // seats swapped
  const totalA = first.scoreSeatA + second.scoreSeatB;
  const totalB = first.scoreSeatB + second.scoreSeatA;
  const log = {
    format: "botarena-duel-log/1",
    seed: String(seed),
    botA: botA.id,
    botB: botB.id,
    seatPriority: SEAT_PRIORITY,
    ordersPerDuel: ORDERS_PER_DUEL,
    startCapacity: START_CAPACITY,
    costPerUnit: COST_PER_UNIT,
    orders,
    playings: [first.rows, second.rows],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null, // null = draw
  };
  log.hash = duelLogHash(log);
  return log;
}

// Short deterministic hash of the whole duel log (same seed + bots ⇒ same hash).
export function duelLogHash(log) {
  const { hash, ...core } = log;
  const text = JSON.stringify(core);
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}
