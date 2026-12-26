// Whole games, new bot against old, without a browser. Every match-up is played twice with the same
// decks, map and seed and the bots swapping seats. Only a Leader kill counts; a game that reaches the
// round cap is a draw. One process uses about 250 MB; it counts as a sim worker (2 at most on this Mac).
// A level can be an older Strategist: strategist@4f510f7.
//   node tests/bot/games.cjs [match-ups] [new level] [old level] [round cap] [trials per ms]
"use strict";
const { game } = require("./scene.cjs");
const [pairs, A, B, cap, tpm] = [Number(process.argv[2] || 3), process.argv[3] || "strategist", process.argv[4] || "normal", Number(process.argv[5] || 40), Number(process.argv[6] || 0.6)];
const LEADERS = ["humanum_darius", "sylph_zephyra", "daemon_karzul", "elphin_nyxa", "nereid_leader", "dune_sehkara", "humanum_seraphine", "nereid_ondine", "elphin_oakheart", "sylph_voltaris", "dune_yusef", "daemon_malgrith"];
const g = game();
// "strategist@<commit>" plays the Strategist as it was in that commit.
for (const level of new Set([A, B])) {
  const [, commit] = level.split("@");
  if (!commit) continue;
  const code = require("child_process").execFileSync("git", ["show", commit + ":strategist-bot.js"], { cwd: __dirname }).toString();
  g.run(code.replace('const LEVEL = "strategist"', `const LEVEL = "${level}"`).replace("window.CornStrategist = {", "window.CornStrategistOld = {"));
}
g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = " + tpm);
const score = { [A]: 0, [B]: 0, draw: 0, P1: 0, P2: 0 };
for (let i = 0; i < pairs; i++) {
  const l1 = LEADERS[(i * 2) % 12], l2 = LEADERS[(i * 2 + 1 + 2 * Math.floor(i / 6)) % 12];
  for (const flip of [false, true]) {
    const seats = flip ? { P1: B, P2: A } : { P1: A, P2: B };
    g.ctx.Q = { l1, l2, seats, cap, seed: "games-" + i };
    const r = g.json(`T.start(Q.l1, Q.l2, Q.seed); T.bots(Q.seats.P1, Q.seats.P2); const t0 = performance.now(), used = { P1: 0, P2: 0 }, s = CornPlanner.stats, e0 = s.fallbacks; let steps = 0;
      while (!state.winner && state.turnNumber <= Q.cap && steps < 6000) { const who = state.activePlayer, ms = s.ms; v058RunBotStep(); used[who] += s.ms - ms; steps++; }
      const hp = (p) => Math.max(0, T.leader(p)?.alive === false ? 0 : T.leader(p)?.health ?? 0);
      return { winner: state.winner, rounds: state.turnNumber, steps, used, hp: { P1: hp("P1"), P2: hp("P2") }, fallbacks: s.fallbacks - e0, errors: state.fullLog.filter((x) => /planner error/.test(x)).slice(0, 2), sec: Math.round((performance.now() - t0) / 1000) }`);
    const who = r.winner ? seats[r.winner] : "draw";
    score[who] += 1;
    if (r.winner) score[r.winner] += 1;
    console.log(`${l1} (P1 ${seats.P1}) v ${l2} (P2 ${seats.P2}): ${r.winner ? `${who} wins as ${r.winner}` : "no kill"}, round ${r.rounds}, Leaders ${r.hp.P1}/${r.hp.P2}, thinking ${Math.round(r.used.P1 / 1000)}s/${Math.round(r.used.P2 / 1000)}s, ${r.sec}s${r.fallbacks ? `, ${r.fallbacks} fallbacks` : ""}${r.errors.length ? " " + r.errors.join(" ") : ""}`);
  }
}
console.log(`\n${A} ${score[A]} kills, ${B} ${score[B]} kills, ${score.draw} without a kill. By seat: P1 ${score.P1}, P2 ${score.P2}.`);
process.exit(0);
