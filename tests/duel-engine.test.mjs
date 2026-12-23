// Local rule tests: node tests/duel-engine.test.mjs
import assert from "node:assert";
import { runDuel, validateBid, resolveOrder, generateOrderSequence } from "../game/src/duel-engine.js";
import { BUILTIN_BOTS, botById } from "../game/src/builtin-bots.js";
import { exportDuelLogJson, importDuelLogJson } from "../game/src/duel-log-export-import.js";
import { runRoundRobinLeague, compareBotVersions } from "../game/src/leaderboard-and-version-compare.js";
import { BOT_VERSIONS } from "../game/src/builtin-bots.js";

// Determinism: same seed + same bots => identical log and hash.
const a = runDuel(botById("taktik"), botById("sprint"), "20261223");
const b = runDuel(botById("taktik"), botById("sprint"), "20261223");
assert.equal(a.hash, b.hash);
assert.deepEqual(a, b);
assert.notEqual(a.hash, runDuel(botById("taktik"), botById("sprint"), "999").hash);

// Orders: exactly 30, size 1-5, ceiling 8-28.
const orders = generateOrderSequence("42");
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5);
  assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
}

// Bid validity boundaries: = cost invalid, > ceiling invalid, capacity, pass.
const order = { index: 0, size: 3, ceiling: 20 }; // cost 9
assert.equal(validateBid(9, order, 24).valid, false); // equal to cost
assert.equal(validateBid(10, order, 24).valid, true);
assert.equal(validateBid(20, order, 24).valid, true); // equal to ceiling
assert.equal(validateBid(21, order, 24).valid, false); // above ceiling
assert.equal(validateBid(12, order, 2).valid, false); // capacity 2 < size 3
assert.equal(validateBid(null, order, 24).valid, false); // pass

// No valid bid => nobody; equal bids => Seat A priority; lowest wins.
assert.equal(resolveOrder(order, null, 9, 24, 24).winnerSeat, null);
assert.equal(resolveOrder({ index: 0, size: 5, ceiling: 8 }, 16, 17, 24, 24).winnerSeat, null); // ceiling below cost
assert.equal(resolveOrder(order, 12, 12, 24, 24).winnerSeat, "A");
assert.equal(resolveOrder(order, 14, 11, 24, 24).winnerSeat, "B");
assert.equal(resolveOrder(order, 14, 11, 24, 24).profit, 2); // bid - cost

// Double playing: seats swapped, capacity reset to 24, totals are the sum.
assert.equal(a.playings.length, 2);
assert.equal(a.playings[0][0].seatABot, "taktik");
assert.equal(a.playings[1][0].seatABot, "sprint");
const sum = (rows, id) => rows.filter((r) => r.winnerBot === id).reduce((s, r) => s + r.profit, 0);
assert.equal(a.totals.taktik, sum(a.playings[0], "taktik") + sum(a.playings[1], "taktik"));
assert.equal(a.totals.sprint, sum(a.playings[0], "sprint") + sum(a.playings[1], "sprint"));
for (const rows of a.playings)
  for (const r of rows) {
    assert.ok(r.capacitySeatAAfter >= 0 && r.capacitySeatBAfter >= 0);
    if (r.winnerBot) assert.ok(r.profit > 0);
  }

// Export/import round-trip with hash check; tampering is rejected.
assert.deepEqual(importDuelLogJson(exportDuelLogJson(a)), a);
assert.throws(() => importDuelLogJson(exportDuelLogJson({ ...a, seed: "x" })));

// Leaderboard: 6 bots, each pair both seat orders => 30 duels, 10 played each.
const league = runRoundRobinLeague(BUILTIN_BOTS);
assert.equal(league.matches.length, 30);
for (const row of league.standings) {
  assert.equal(row.played, 10);
  assert.equal(row.wins + row.draws + row.losses, 10);
  assert.equal(row.leaguePoints, row.wins * 3 + row.draws);
}

// Version comparison: same 3 opponents, same seeds, changed orders listed.
const cmp = compareBotVersions(BOT_VERSIONS[0], BOT_VERSIONS[1], BUILTIN_BOTS.slice(3), [7101, 7102, 7103]);
assert.equal(cmp.fixtures.length, 9);
assert.ok(cmp.changedCount > 0, "taktik v1 vs v2 should change some orders");

console.log("all BotArena engine tests passed; sample hash", a.hash, "totals", a.totals);
console.log("league:", league.standings.map((r) => `${r.bot.id} ${r.leaguePoints}pts avg ${r.averageScore.toFixed(1)}`).join(" | "));
console.log("compare taktik v1->v2 totals", cmp.totalX, "->", cmp.totalY, "changed orders", cmp.changedCount);
