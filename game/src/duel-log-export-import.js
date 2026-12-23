// duel-log-export-import.js — JSON export and import of a full duel log.
// Export: exportDuelLogJson(log) -> pretty JSON text (seed, bots, orders,
// both playings row by row, totals, winner, hash).
// Import: importDuelLogJson(text) -> validated log, hash re-checked, so an
// imported replay is provably the duel that was exported.
import { duelLogHash, ORDERS_PER_DUEL } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error("not valid JSON");
  }
  if (!log || log.format !== "botarena-duel-log/1")
    throw new Error('missing format "botarena-duel-log/1"');
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL)
    throw new Error(`log must carry exactly ${ORDERS_PER_DUEL} orders`);
  if (!Array.isArray(log.playings) || log.playings.length !== 2)
    throw new Error("log must carry both playings (seats swapped)");
  for (const rows of log.playings)
    if (!Array.isArray(rows) || rows.length !== ORDERS_PER_DUEL)
      throw new Error(`each playing must carry ${ORDERS_PER_DUEL} order rows`);
  const recomputed = duelLogHash(log);
  if (log.hash !== recomputed)
    throw new Error(`hash mismatch: log says ${log.hash}, recomputed ${recomputed}`);
  return log;
}

export function downloadDuelLogJson(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
