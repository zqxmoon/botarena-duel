// leaderboard-and-version-compare.js — round-robin league of all built-in bots
// (each pair, both seat orders) and bot version X vs Y on the same three
// opponents and the same seeds, listing every order where the result changed.
import { runDuel } from "./duel-engine.js";

// Each pair plays two duels: X vs Y and Y vs X (both seat orders), fixed seeds,
// so the whole table is deterministic and reproducible.
export function runRoundRobinLeague(bots, seedBase = 4100) {
  const table = new Map(
    bots.map((bot) => [
      bot.id,
      { bot, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, scoreFor: 0, scoreAgainst: 0 },
    ]),
  );
  const matches = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const [home, away, seed] of [
        [bots[i], bots[j], seedBase + pairIndex],
        [bots[j], bots[i], seedBase + 1000 + pairIndex],
      ]) {
        const log = runDuel(home, away, seed);
        matches.push({ home: home.id, away: away.id, seed, log });
        for (const bot of [home, away]) {
          const row = table.get(bot.id);
          const other = bot === home ? away : home;
          row.played++;
          row.scoreFor += log.totals[bot.id];
          row.scoreAgainst += log.totals[other.id];
          if (log.winner === bot.id) {
            row.wins++;
            row.leaguePoints += 3;
          } else if (log.winner === null) {
            row.draws++;
            row.leaguePoints += 1;
          } else row.losses++;
        }
      }
      pairIndex++;
    }
  }
  const standings = [...table.values()]
    .map((row) => ({ ...row, averageScore: row.scoreFor / row.played }))
    .sort((a, b) => b.leaguePoints - a.leaguePoints || b.averageScore - a.averageScore);
  return { standings, matches };
}

// Version X and version Y each face the same three opponents on the same seeds.
// Changed orders: rows where the version bot's bid or the order winner differs.
export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const fixtures = [];
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      const changedOrders = [];
      for (let playing = 0; playing < 2; playing++) {
        for (let i = 0; i < logX.playings[playing].length; i++) {
          const rowX = logX.playings[playing][i];
          const rowY = logY.playings[playing][i];
          const bidX = rowX.seatABot === versionX.id ? rowX.bidSeatA : rowX.bidSeatB;
          const bidY = rowY.seatABot === versionY.id ? rowY.bidSeatA : rowY.bidSeatB;
          const winnerX = rowX.winnerBot === versionX.id ? "version" : rowX.winnerBot;
          const winnerY = rowY.winnerBot === versionY.id ? "version" : rowY.winnerBot;
          // "Result changed" = the order's winner changed (bid shown for context).
          if (winnerX !== winnerY) {
            changedOrders.push({
              playing: playing + 1,
              orderIndex: i,
              size: rowX.size,
              ceiling: rowX.ceiling,
              bidX,
              bidY,
              winnerX: winnerX === "version" ? versionX.id : winnerX,
              winnerY: winnerY === "version" ? versionY.id : winnerY,
            });
          }
        }
      }
      fixtures.push({
        opponent,
        seed,
        scoreX: logX.totals[versionX.id],
        scoreY: logY.totals[versionY.id],
        opponentScoreX: logX.totals[opponent.id],
        opponentScoreY: logY.totals[opponent.id],
        winnerX: logX.winner,
        winnerY: logY.winner,
        changedOrders,
      });
    }
  }
  const sum = (key) => fixtures.reduce((total, f) => total + f[key], 0);
  return {
    versionX,
    versionY,
    fixtures,
    totalX: sum("scoreX"),
    totalY: sum("scoreY"),
    changedCount: fixtures.reduce((total, f) => total + f.changedOrders.length, 0),
  };
}
