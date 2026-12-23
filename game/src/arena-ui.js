// arena-ui.js — the five BotArena screens, all driven by the real duel engine:
// 1 Arena/live duel, 2 Replay from seed, 3 Leaderboard round-robin,
// 4 Version comparison, 5 Developer page (bot interface + log export/import).
import { runDuel, START_CAPACITY } from "./duel-engine.js";
import { BUILTIN_BOTS, BOT_VERSIONS, botById, botLabel } from "./builtin-bots.js";
import { BOT_INTERFACE_EXAMPLE } from "./bot-interface.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLogJson } from "./duel-log-export-import.js";
import { runRoundRobinLeague, compareBotVersions } from "./leaderboard-and-version-compare.js";

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("screen") || "arena",
  botAId: params.get("a") || "taktik",
  botBId: params.get("b") || "marge",
  seed: params.get("seed") || "20261223",
  step: Number(params.get("step") || 17), // orders revealed in the arena (0..60)
  playing: false,
  timer: null,
  replaySeed: params.get("seed") || "20261223",
  replayStep: Number(params.get("rstep") || 23),
  importedLog: null,
  versionXId: params.get("vx") || "taktik-v1",
  versionYId: params.get("vy") || "taktik-v2",
  importMessage: "",
};
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bidText = (bid, valid) => (bid === null ? "pass" : valid ? String(bid) : `${bid} ✗`);

function botOptions(selectedId, bots = BUILTIN_BOTS) {
  return bots
    .map((bot) => `<option value="${bot.id}" ${bot.id === selectedId ? "selected" : ""}>${esc(botLabel(bot))}</option>`)
    .join("");
}
function seedHashChip(log) {
  return `<div class="seed-hash"><div class="lbl">seed · duel-log hash</div>
    <div class="big">${esc(log.seed)} · #${log.hash}</div></div>`;
}

// Flatten a duel log into 60 rows with running totals per named bot.
function flatRows(log) {
  const rows = [];
  let totalA = 0;
  let totalB = 0;
  for (const playing of log.playings)
    for (const row of playing) {
      if (row.winnerBot === log.botA) totalA += row.profit;
      if (row.winnerBot === log.botB) totalB += row.profit;
      rows.push({ ...row, runningA: totalA, runningB: totalB });
    }
  return rows;
}
function capacityOf(row, botId, before) {
  if (!row) return START_CAPACITY;
  if (before && row.orderIndex === 0) return START_CAPACITY;
  return row.seatABot === botId ? row.capacitySeatAAfter : row.capacitySeatBAfter;
}

function orderStrip(log, revealed) {
  const rows = flatRows(log);
  const strip = (playing) => {
    const chips = rows
      .filter((r) => r.playing === playing)
      .map((r, i) => {
        const globalIndex = (playing - 1) * 30 + i;
        if (globalIndex >= revealed) return `<span class="chip">${i + 1}</span>`;
        const cls = r.winnerSeat === null ? "win-none" : r.winnerBot === log.botA ? "win-a" : "win-b";
        const now = globalIndex === revealed - 1 ? " now" : "";
        return `<span class="chip ${cls}${now}" title="Order ${i + 1}: ${esc(r.why)}">${i + 1}</span>`;
      })
      .join("");
    const seatNote =
      playing === 1
        ? `P1 · ${botLabel(botById(log.botA))} = Seat A`
        : `P2 · ${botLabel(botById(log.botB))} = Seat A`;
    return `<div class="strip-row"><span class="strip-lbl">${seatNote}</span>${chips}</div>`;
  };
  return `<div class="strip-wrap">${strip(1)}${strip(2)}
    <div class="small">Each chip = one order, coloured by winner (teal ${esc(botLabel(botById(log.botA)))},
    orange ${esc(botLabel(botById(log.botB)))}, grey = no valid bid, nobody). Capacity resets to 24 for playing 2.</div></div>`;
}

function botCard(bot, seat, score, capacity, lastBid, isWinnerNow) {
  return `<section class="bot-card ${seat === "A" ? "seat-a" : "seat-b"} ${isWinnerNow ? "winner-now" : ""}">
    <span class="seat-badge">SEAT ${seat}${seat === "A" ? " · priority on equal bids" : ""}</span>
    <h2>${esc(botLabel(bot))}</h2><p class="blurb">${esc(bot.blurb)}</p>
    <div class="score-row"><div><div class="small">RUNNING SCORE</div><div class="score-num">${score}</div></div>
    <div style="text-align:right"><div class="small">SEALED BID → REVEALED</div><div class="bid-num">${lastBid}</div></div></div>
    <div class="cap-bar"><div class="cap-fill" style="width:${(capacity / START_CAPACITY) * 100}%"></div></div>
    <div class="cap-txt">Capacity left: ${capacity} / ${START_CAPACITY}</div></section>`;
}

function renderArena() {
  const botA = botById(state.botAId);
  const botB = botById(state.botBId);
  const log = runDuel(botA, botB, state.seed);
  const rows = flatRows(log);
  state.step = Math.max(0, Math.min(60, state.step));
  const current = state.step > 0 ? rows[state.step - 1] : null;
  const next = state.step < 60 ? rows[state.step] : null;
  const shown = current ?? next;
  const seatABot = botById(shown.seatABot);
  const seatBBot = botById(shown.seatBBot);
  const scoreOf = (botId) => (current ? (botId === log.botA ? current.runningA : current.runningB) : 0);
  const capOf = (botId) => capacityOf(current, botId, false);
  const bidOf = (botId) =>
    !current
      ? "— hidden —"
      : botId === current.seatABot
        ? bidText(current.bidSeatA, current.validSeatA)
        : bidText(current.bidSeatB, current.validSeatB);
  const finished = state.step >= 60;
  const result = finished
    ? log.winner === null
      ? `Draw ${log.totals[log.botA]} : ${log.totals[log.botB]} — equal totals`
      : `${botLabel(botById(log.winner))} wins the duel ${log.totals[log.botA]} : ${log.totals[log.botB]} (both playings summed)`
    : `Playing ${shown.playing} of 2 · order ${shown.orderIndex + 1} of 30 · ${state.step} of 60 orders revealed`;
  const recent = rows
    .slice(Math.max(0, state.step - 5), state.step)
    .map(
      (r) => `<tr class="${r === current ? "now" : ""}"><td>P${r.playing} #${r.orderIndex + 1}</td>
      <td>size ${r.size} · ceiling ${r.ceiling} · cost ${r.cost}</td>
      <td>${esc(botLabel(botById(r.seatABot)))} (A): ${bidText(r.bidSeatA, r.validSeatA)}</td>
      <td>${esc(botLabel(botById(r.seatBBot)))} (B): ${bidText(r.bidSeatB, r.validSeatB)}</td>
      <td>${r.winnerBot ? esc(botLabel(botById(r.winnerBot))) + " +" + r.profit : "nobody"}</td>
      <td>${r.runningA} : ${r.runningB}</td></tr>`,
    )
    .join("");
  app.innerHTML = `
  <div class="controls">
    <label>Bot A<select id="bot-a">${botOptions(state.botAId)}</select></label>
    <label>Bot B<select id="bot-b">${botOptions(state.botBId)}</select></label>
    <label>Seed<input id="seed" value="${esc(state.seed)}" size="10"></label>
    <button class="action" id="new-duel">New duel</button>
    <button class="ghost" id="step-back" ${state.step === 0 ? "disabled" : ""}>◀ Step back</button>
    <button class="ghost" id="play-pause">${state.playing ? "❚❚ Pause" : "▶ Play"}</button>
    <button class="ghost" id="step-fwd" ${finished ? "disabled" : ""}>Step forward ▶</button>
    ${seedHashChip(log)}
  </div>
  <div class="scoreboard">
    ${botCard(seatABot, "A", scoreOf(seatABot.id), capOf(seatABot.id), bidOf(seatABot.id), current?.winnerBot === seatABot.id)}
    <section class="order-card"><h2>${result}</h2>
      <div class="order-facts">
        <div class="fact"><div class="v">${shown.size}</div><div class="k">order size</div><div class="pips">${"●".repeat(shown.size)}${"○".repeat(5 - shown.size)}</div></div>
        <div class="fact"><div class="v">${shown.ceiling}</div><div class="k">price ceiling</div></div>
        <div class="fact"><div class="v">${shown.cost}</div><div class="k">cost = 3 × ${shown.size}</div></div>
      </div>
      <div class="valid-window">valid bid: ${shown.cost} &lt; bid ≤ ${shown.ceiling} · lowest valid wins · Seat A priority</div>
      <div class="why">${current ? esc(current.why) + (current.winnerBot ? ` · profit ${current.profit} = bid − cost` : "") : "Press Play or Step forward: both sealed bids are revealed together."}</div>
    </section>
    ${botCard(seatBBot, "B", scoreOf(seatBBot.id), capOf(seatBBot.id), bidOf(seatBBot.id), current?.winnerBot === seatBBot.id)}
  </div>
  ${orderStrip(log, state.step)}
  <div class="grid-2">
    <section class="panel" style="margin:0"><h3>Order log (latest revealed)</h3>
      <table><tr><th>Order</th><th>Terms</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Score A:B</th></tr>${recent || '<tr><td colspan="6">No orders revealed yet.</td></tr>'}</table></section>
    <section class="dev-strip" style="align-items:center"><div><b>Developer:</b> a bot is <code>bid(visibleState) → integer | null</code> — see tab 5 for the interface, JSON duel-log export &amp; import, and how to add your own bot. Replay this exact duel from seed <code>${esc(log.seed)}</code>, log hash <code>#${log.hash}</code>.</div></section>
  </div>`;
  const restart = () => {
    state.botAId = document.getElementById("bot-a").value;
    state.botBId = document.getElementById("bot-b").value;
    state.seed = document.getElementById("seed").value.trim() || "1";
    state.step = 0;
    stopPlaying();
    render();
  };
  document.getElementById("new-duel").onclick = restart;
  document.getElementById("step-back").onclick = () => { state.step--; render(); };
  document.getElementById("step-fwd").onclick = () => { state.step++; render(); };
  document.getElementById("play-pause").onclick = () => (state.playing ? stopPlaying() : startPlaying());
}

function startPlaying() {
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= 60) return stopPlaying(), render();
    state.step++;
    render();
  }, 850);
  render();
}
function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function renderReplay() {
  const log =
    state.importedLog ?? runDuel(botById(state.botAId), botById(state.botBId), state.replaySeed);
  const rows = flatRows(log);
  state.replayStep = Math.max(1, Math.min(60, state.replayStep));
  const current = rows[state.replayStep - 1];
  const half = (list) =>
    list
      .map(
        (r) => `<tr class="${r === current ? "now" : ""}"><td>P${r.playing}#${r.orderIndex + 1}</td>
        <td>${r.size}·≤${r.ceiling}</td><td>A ${bidText(r.bidSeatA, r.validSeatA)}</td><td>B ${bidText(r.bidSeatB, r.validSeatB)}</td>
        <td>${r.winnerBot ? esc(botLabel(botById(r.winnerBot))) : "—"}</td></tr>`,
      )
      .join("");
  app.innerHTML = `
  <div class="big-seed-hash">
    <div><div class="lbl">Replay seed</div><div class="val">${esc(log.seed)}</div></div>
    <div><div class="lbl">Duel-log hash</div><div class="val">#${log.hash}</div></div>
    <div class="small" style="max-width:330px">Same seed + same two bots always rebuilds this exact log.
    ${esc(botLabel(botById(log.botA)))} vs ${esc(botLabel(botById(log.botB)))} · final
    ${log.totals[log.botA]} : ${log.totals[log.botB]}${log.winner ? " · " + esc(botLabel(botById(log.winner))) + " wins" : " · draw"}</div>
  </div>
  <div class="controls">
    <label>Bot A<select id="r-bot-a">${botOptions(state.botAId)}</select></label>
    <label>Bot B<select id="r-bot-b">${botOptions(state.botBId)}</select></label>
    <label>Seed<input id="r-seed" value="${esc(state.replaySeed)}" size="10"></label>
    <button class="action" id="open-replay">Open replay from seed</button>
    <button class="ghost" id="r-back">◀ Prev order</button>
    <button class="ghost" id="r-fwd">Next order ▶</button>
    <label style="flex:1">Order ${state.replayStep} / 60<input type="range" id="r-range" min="1" max="60" value="${state.replayStep}"></label>
  </div>
  <section class="panel"><div class="grid-2" style="align-items:center">
    <div><h3>Playing ${current.playing} · Order ${current.orderIndex + 1} of 30 — why it went this way</h3>
      <p style="font-size:15.5px;line-height:1.5;margin:0">Size <b>${current.size}</b> · ceiling <b>${current.ceiling}</b> · cost <b>${current.cost}</b> (3 × ${current.size}) ·
      valid window <b>${current.cost} &lt; bid ≤ ${current.ceiling}</b>.
      Seat A ${esc(botLabel(botById(current.seatABot)))} bid <b>${bidText(current.bidSeatA, current.validSeatA)}</b> ·
      Seat B ${esc(botLabel(botById(current.seatBBot)))} bid <b>${bidText(current.bidSeatB, current.validSeatB)}</b>.<br>
      <b>${esc(current.why)}</b>${current.winnerBot ? ` Profit ${current.profit} = bid − cost; winner spends ${current.size} capacity.` : ""}
      Capacity after: Seat A ${current.capacitySeatAAfter}/24 · Seat B ${current.capacitySeatBAfter}/24 ·
      running score ${current.runningA} : ${current.runningB}.</p></div>
    <div>${orderStrip(log, state.replayStep)}</div>
  </div></section>
  <section class="panel"><h3>Full duel log — playing 1 (left) and playing 2, seats swapped, capacity reset to 24 (right)</h3>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
      <table class="compact"><tr><th>Order</th><th>Size·Ceil</th><th>A</th><th>B</th><th>Won</th></tr>${half(rows.slice(0, 15))}</table>
      <table class="compact"><tr><th>Order</th><th>Size·Ceil</th><th>A</th><th>B</th><th>Won</th></tr>${half(rows.slice(15, 30))}</table>
      <table class="compact"><tr><th>Order</th><th>Size·Ceil</th><th>A</th><th>B</th><th>Won</th></tr>${half(rows.slice(30, 45))}</table>
      <table class="compact"><tr><th>Order</th><th>Size·Ceil</th><th>A</th><th>B</th><th>Won</th></tr>${half(rows.slice(45, 60))}</table>
    </div>
  </section>`;
  document.getElementById("open-replay").onclick = () => {
    state.botAId = document.getElementById("r-bot-a").value;
    state.botBId = document.getElementById("r-bot-b").value;
    state.replaySeed = document.getElementById("r-seed").value.trim() || "1";
    state.importedLog = null;
    state.replayStep = 1;
    render();
  };
  document.getElementById("r-back").onclick = () => { state.replayStep--; render(); };
  document.getElementById("r-fwd").onclick = () => { state.replayStep++; render(); };
  document.getElementById("r-range").oninput = (e) => { state.replayStep = Number(e.target.value); render(); };
}

function renderLeaderboard() {
  const { standings, matches } = runRoundRobinLeague(BUILTIN_BOTS);
  const rows = standings
    .map(
      (r, i) => `<tr><td class="medal">${i + 1}</td><td style="white-space:normal"><b>${esc(botLabel(r.bot))}</b> <span class="small">— ${esc(r.bot.blurb)}</span></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td><td>${r.scoreFor} : ${r.scoreAgainst}</td></tr>`,
    )
    .join("");
  const matchRows = matches
    .map(
      (m) => `<tr><td>${esc(botLabel(botById(m.home)))} vs ${esc(botLabel(botById(m.away)))}</td><td>seed ${m.seed}</td>
      <td>${m.log.totals[m.home]} : ${m.log.totals[m.away]}</td><td>${m.log.winner ? esc(botLabel(botById(m.log.winner))) : "draw"}</td><td>#${m.log.hash}</td></tr>`,
    )
    .join("");
  app.innerHTML = `
  <section class="panel"><h3>Leaderboard — round-robin of all ${BUILTIN_BOTS.length} built-in bots</h3>
    <p class="small">Every pair plays <b>both seat orders</b> (X vs Y and Y vs X, fixed seeds 4100+/5100+);
    each duel is the same 30 orders twice with seats swapped. League points: <b>3 win · 1 draw · 0 loss</b>.
    Deterministic: this table is identical on every load.</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Score for:against</th></tr>${rows}</table>
  </section>
  <section class="panel"><h3>All ${matches.length} duels (replay any of them from its seed)</h3>
    <div class="grid-2" style="gap:8px">
      <table class="compact">${matchRows.split("</tr>").slice(0, 15).join("</tr>")}</tr></table>
      <table class="compact">${matchRows.split("</tr>").slice(15).join("</tr>")}</table>
    </div></section>`;
}

function renderCompare() {
  const versionX = BOT_VERSIONS.find((b) => b.id === state.versionXId) ?? BOT_VERSIONS[0];
  const versionY = BOT_VERSIONS.find((b) => b.id === state.versionYId) ?? BOT_VERSIONS[1];
  const opponents = BUILTIN_BOTS.filter((b) => !versionX.id.startsWith(b.id)).slice(0, 3);
  const seeds = [7101, 7102, 7103];
  const result = compareBotVersions(versionX, versionY, opponents, seeds);
  const delta = result.totalY - result.totalX;
  const fixtureRows = result.fixtures
    .map(
      (f) => `<tr><td>${esc(botLabel(f.opponent))}</td><td>${f.seed}</td>
      <td>${f.scoreX} <span class="small">(opp ${f.opponentScoreX})</span></td>
      <td>${f.scoreY} <span class="small">(opp ${f.opponentScoreY})</span></td>
      <td class="${f.scoreY - f.scoreX >= 0 ? "pos" : "neg"}">${f.scoreY - f.scoreX >= 0 ? "+" : ""}${f.scoreY - f.scoreX}</td>
      <td>${f.changedOrders.length} orders changed</td></tr>`,
    )
    .join("");
  const changed = result.fixtures
    .flatMap((f) =>
      f.changedOrders.map(
        (c) =>
          `<div>vs ${esc(botLabel(f.opponent))} ${f.seed} P${c.playing}#${c.orderIndex + 1} (sz${c.size} ≤${c.ceiling}): bid ${c.bidX ?? "pass"}→${c.bidY ?? "pass"} · ${c.winnerX ? esc(botLabel(botById(c.winnerX))) : "nobody"} → ${c.winnerY ? esc(botLabel(botById(c.winnerY))) : "nobody"}</div>`,
      ),
    )
    .slice(0, 18)
    .join("");
  app.innerHTML = `
  <div class="controls">
    <label>Version X<select id="vx">${botOptions(state.versionXId, BOT_VERSIONS)}</select></label>
    <label>Version Y<select id="vy">${botOptions(state.versionYId, BOT_VERSIONS)}</select></label>
    <button class="action" id="run-compare">Compare on identical tasks</button>
    <div class="seed-hash"><div class="lbl">same 3 opponents · same seeds ${seeds.join(", ")}</div>
    <div class="big">${esc(botLabel(versionX))} ${result.totalX} → ${esc(botLabel(versionY))} ${result.totalY}
    <span class="${delta >= 0 ? "pos" : "neg"}">(${delta >= 0 ? "+" : ""}${delta})</span></div></div>
  </div>
  <div class="grid-2">
    <section class="panel" style="margin:0"><h3>${esc(botLabel(versionX))} vs ${esc(botLabel(versionY))} — fixture by fixture</h3>
      <p class="small">${esc(versionX.blurb)}<br>${esc(versionY.blurb)}</p>
      <table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Y score</th><th>Δ Y−X</th><th>Changed</th></tr>${fixtureRows}</table>
      <div class="result-banner">${result.changedCount} orders changed result across ${result.fixtures.length} duels</div>
    </section>
    <section class="panel" style="margin:0"><h3>Orders where the result changed (first 18)</h3>
      <div class="changed-list">${changed || "No order changed: the two versions bid identically on these seeds."}</div>
    </section>
  </div>`;
  document.getElementById("run-compare").onclick = () => {
    state.versionXId = document.getElementById("vx").value;
    state.versionYId = document.getElementById("vy").value;
    render();
  };
}

function renderDeveloper() {
  const log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
  app.innerHTML = `
  <div class="grid-2">
    <section class="panel" style="margin:0"><h3>Developer page — the bot interface</h3>
      <p class="small">A bot is a JavaScript function that receives the <b>visible state</b> and returns
      one hidden integer bid, or <code>null</code> to pass. It never sees the opponent's bid or capacity.</p>
      <pre class="code">${esc(BOT_INTERFACE_EXAMPLE)}</pre>
      <table><tr><th>visibleState field</th><th>meaning</th></tr>
      <tr><td><code>orderSize / ceiling / cost</code></td><td>this order: size 1–5, ceiling 8–28, cost = 3 × size</td></tr>
      <tr><td><code>capacityLeft / score</code></td><td>your own remaining capacity (starts 24) and score</td></tr>
      <tr><td><code>orderIndex / ordersLeft / playing / seat</code></td><td>position in the duel; Seat A has priority on equal bids</td></tr>
      <tr><td><code>seed</code></td><td>duel seed — derive any randomness from it, never Math.random</td></tr></table>
      <p class="small"><b>Add a bot:</b> write it with <code>defineBot</code> in <code>game/src/builtin-bots.js</code>,
      add it to <code>BUILTIN_BOTS</code>, and it appears in Arena, Replay and the Leaderboard.</p>
    </section>
    <section class="panel" style="margin:0"><h3>Duel log — JSON export &amp; import</h3>
      <p class="small">Current duel: ${esc(botLabel(botById(log.botA)))} vs ${esc(botLabel(botById(log.botB)))},
      seed <b>${esc(log.seed)}</b>, log hash <b>#${log.hash}</b>. Export carries seed, bots, all 30 orders,
      both playings row by row, totals and winner. Import re-checks the hash before replaying.</p>
      <textarea class="logbox" id="export-box" readonly>${esc(exportDuelLogJson(log).slice(0, 1400))}…</textarea>
      <p><button class="action" id="download-log">Download full duel log JSON</button>
      <button class="ghost" id="copy-log">Copy full JSON</button></p>
      <textarea class="logbox" id="import-box" placeholder="Paste a duel log JSON here to import and replay it…"></textarea>
      <p><button class="action" id="import-log">Import log &amp; open replay</button>
      <span class="small" id="import-msg">${esc(state.importMessage)}</span></p>
    </section>
  </div>`;
  document.getElementById("download-log").onclick = () => downloadDuelLogJson(log);
  document.getElementById("copy-log").onclick = () => navigator.clipboard?.writeText(exportDuelLogJson(log));
  document.getElementById("import-log").onclick = () => {
    try {
      state.importedLog = importDuelLogJson(document.getElementById("import-box").value);
      state.replayStep = 1;
      state.screen = "replay";
      state.importMessage = "";
    } catch (err) {
      state.importMessage = "Import failed: " + err.message;
    }
    render();
  };
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.screen === state.screen),
  );
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     compare: renderCompare, developer: renderDeveloper })[state.screen]();
}
document.querySelectorAll("#tabs button").forEach((b) => {
  b.onclick = () => {
    stopPlaying();
    state.screen = b.dataset.screen;
    render();
  };
});
render();
