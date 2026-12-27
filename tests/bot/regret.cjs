// What is more thinking worth? The same turns are played with different thinking times, and the position each turn ends in
// is judged the same way (after your reply). Shows how far short of its best turn the bot falls at each speed.
// Several bots ("strategist|strategist?deepen=8") each play every turn at every speed; the first one judges them all.
//   node tests/bot/regret.cjs [bots] [positions] [speeds, tries per ms] [first game]      UNTIL=<ms since 1970> stops there
// Tests run at 0.3; a browser on a fast computer manages about 7. Fixed tries, so the same every time.
"use strict";
const { game, load } = require("./scene.cjs");
const g = game({ fast: true }), SPECS = (process.argv[2] || "strategist").split("|"), BOTS_ = SPECS.map((x) => load(g, x)), lv = BOTS_[0];
const N = Number(process.argv[3] || 20), SPEEDS = (process.argv[4] || "0.15,0.3,1,3,7,20").split(",").map(Number), FIRST = Number(process.argv[5] || 0);
const PAIRS = [["humanum_darius", "daemon_karzul"], ["elphin_nyxa", "nereid_ondine"], ["sylph_voltaris", "humanum_seraphine"], ["dune_yusef", "elphin_oakheart"], ["daemon_malgrith", "nereid_leader"], ["sylph_zephyra", "elphin_nyxa"], ["nereid_ondine", "humanum_darius"], ["daemon_karzul", "sylph_voltaris"]];
g.run("render = renderBoard = renderHand = function () {}");
const RUNS = SPECS.flatMap((x, i) => SPEEDS.map((speed) => ({ bot: BOTS_[i], speed, name: SPECS.length > 1 ? `${x.replace(/^strategist\??/, "") || "as it is"}, ${speed}` : String(speed) })));
const rows = [];
for (let n = FIRST; rows.length < N && !(process.env.UNTIL && Date.now() > Number(process.env.UNTIL)); n++) {
  const [a, b] = PAIRS[n % PAIRS.length];
  g.ctx.Q = { a, b, lv, seed: "regret-" + n, runs: RUNS, until: Number(process.env.UNTIL || 9e15), want: Math.min(5, N - rows.length) };
  rows.push(...g.json(`T.start(Q.a, Q.b, Q.seed); T.bots(Q.lv); const B = BOTS[Q.lv] || CornStrategist, out = []; let k = 0, last = "";
    const play = (root, { speed, bot }) => { // one whole turn from this position; returns how it is judged
      state = JSON.parse(root); clearSel(); for (const x of Object.values(BOTS)) x.reset(); CornPlanner.trialsPerMs = speed; const seat = state.activePlayer, turn = state.turnNumber; let value = null, steps = 0; const s = CornPlanner.stats, t0 = s.trials;
      const cfg = { level: bot, personality: "tactician" }; // asked directly: the game's own loop hands a turn that won't end to the Classic bot
      while (value === null && !state.winner && steps++ < 60) { const c = CornPlanner.planners[bot](cfg); if (c.end) value = B.afterReply(seat); else for (const x of c.steps) CornPlanner.internals.runStep(x); }
      return { v: state.winner ? (state.winner === seat ? 1000 : -1000) : value, tries: s.trials - t0 };
    };
    while (!state.winner && state.turnNumber <= 26 && k++ < 4000 && out.length < Q.want && Date.now() < Q.until) {
      const now = state.turnNumber + state.activePlayer;
      if (now !== last) { last = now; if (state.turnNumber >= 6 && (state.turnNumber * 2 + (state.activePlayer === "P1" ? 0 : 1)) % 7 === 0) {
        const root = JSON.stringify(state), r = Q.runs.map((x) => play(root, x)); out.push({ round: JSON.parse(root).turnNumber, r }); state = JSON.parse(root); clearSel(); B.reset(); } }
      CornPlanner.trialsPerMs = 0.1; v058RunBotStep();
    }
    return out`).map((x) => ({ game: a + " v " + b, ...x })));
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), kills = (i) => rows.filter((x) => x.r[i].v === 1000).length;
const calm = rows.filter((x) => x.r.every((y) => y.v !== null && Math.abs(y.v) < 900));
console.log(`${rows.length} positions (${calm.length} without a Leader kill at any speed). Value is in the bot's own points: a Hydra Hatchling is worth about 13, winning about 200.`);
console.log("tries per ms | tries a turn | short of the best turn found | turns as good as the best | Leader kills found");
RUNS.forEach(({ name: s }, i) => { const gap = calm.map((x) => Math.max(...x.r.map((y) => y.v)) - x.r[i].v), se = Math.sqrt(mean(gap.map((v) => (v - mean(gap)) ** 2)) / Math.max(1, gap.length)); console.log(`${String(s).padStart(SPECS.length > 1 ? 26 : 12)} | ${String(Math.round(mean(rows.map((x) => x.r[i].tries)))).padStart(12)} | ${mean(gap).toFixed(1).padStart(8)} ±${(1.96 * se).toFixed(1)}`.padEnd(60) + `| ${gap.filter((v) => v < 0.5).length} of ${gap.length}`.padEnd(28) + `| ${kills(i)}`); });
process.exit(0);
