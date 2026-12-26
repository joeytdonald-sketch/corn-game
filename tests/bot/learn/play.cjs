// Practice games for the learner: the Strategist against itself, every faction pair, map and seat, each side
// with slightly different taste, so it sees many kinds of position. Writes one line per game: who won, and
// what the position looked like (CornStrategist.sense) each time a side ended its turn.
//   node tests/bot/learn/play.cjs <results.jsonl> <games> <first seed> [thinking 0.25] [bot spec]
// Counts as one sim worker. Stop it at any time: every finished game is already saved.
"use strict";
const fs = require("fs");
const { game, load } = require("../scene.cjs");
const [out, games, first, think, spec] = [process.argv[2], Number(process.argv[3] || 10), Number(process.argv[4] || 0), Number(process.argv[5] || 0.25), process.argv[6] || "strategist"];
const F = ["daemon_karzul", "daemon_malgrith", "elphin_nyxa", "elphin_oakheart", "humanum_darius", "humanum_seraphine", "nereid_leader", "nereid_ondine", "sylph_voltaris", "sylph_zephyra", "dune_sehkara", "dune_yusef"];
const g = game();
const level = load(g, spec);
g.ctx.Q = { level, think };
g.run(`
  render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.6;
  { const t = BOTS[Q.level].tuning; t.think = Q.think; t.wander = 0.15; }
  window.SEEN = null;
  { const before = endTurn; endTurn = function () { if (SEEN && !window.CORN_TRIAL_RUN && !state.winner) { const p = state.activePlayer, r = CornStrategist.sense(p); SEEN.push([p === "P1" ? 1 : 2, state.turnNumber, Math.round(r.hand * 10) / 10, ...r.x.map((v) => Math.round(v * 1000) / 1000)]); } return before.apply(this, arguments); }; }
`);
for (let n = first; n < first + games; n++) {
  let x = 77 + n * 7919;
  const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 5; i++) rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const l1 = pick(F), l2 = pick(F.filter((l) => l.split("_")[0] !== l1.split("_")[0]));
  const taste = () => Object.fromEntries(["myLeader", "enemyLeader", "material", "threat", "lethalRisk", "pressure", "advance", "wells", "heart", "hand", "mana", "kill", "trade"].map((k) => [k, Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.7)]));
  g.ctx.Q = { level, l1, l2, seed: "learn-" + n, preset: pick(["balanced", "balanced", "watery", "forested", "rugged"]), taste: { P1: taste(), P2: taste() } };
  const r = g.json(`T.start(Q.l1, Q.l2, Q.seed, Q.preset); SEEN = [];
    for (const p of ["P1", "P2"]) { const w = { ...CornPlanner.PERSONALITIES.tactician }; for (const k in Q.taste[p]) w[k] *= Q.taste[p][k]; CornPlanner.PERSONALITIES["taste" + p] = w; }
    CornPlanner.seatOverride = { P1: { level: Q.level, personality: "tasteP1" }, P2: { level: Q.level, personality: "tasteP2" } };
    const t0 = performance.now(), e0 = CornPlanner.stats.fallbacks; let steps = 0;
    while (!state.winner && state.turnNumber <= 40 && steps < 8000) { v058RunBotStep(); steps++; }
    const seen = SEEN; SEEN = null;
    return { won: state.winner === "P1" ? 1 : state.winner === "P2" ? 2 : 0, rounds: state.turnNumber, sec: Math.round((performance.now() - t0) / 1000), odd: CornPlanner.stats.fallbacks - e0, seen }`);
  fs.appendFileSync(out, JSON.stringify({ n, l1, l2, preset: g.ctx.Q.preset, ...r }) + "\n");
}
process.exit(0);
