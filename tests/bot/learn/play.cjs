// Practice games for the learner: the Strategist against itself, every faction pair, map and seat, each side
// with slightly different taste, so it sees many kinds of position. Writes one line per game: who won, and
// what the position looked like (CornStrategist.sense) each time a side ended its turn.
//   node tests/bot/learn/play.cjs <results.jsonl> <games> <first seed> [thinking 0.25] [bot spec]
// Counts as one sim worker. Stop it at any time: every finished game is already saved.
"use strict";
const fs = require("fs");
const { game, load, record } = require("../scene.cjs"), usage = require("../usage.cjs");
const [out, games, first, think, spec] = [process.argv[2], Number(process.argv[3] || 10), Number(process.argv[4] || 0), Number(process.argv[5] || 0.25), process.argv[6] || "strategist"];
const F = ["daemon_karzul", "daemon_malgrith", "elphin_nyxa", "elphin_oakheart", "humanum_darius", "humanum_seraphine", "nereid_leader", "nereid_ondine", "sylph_voltaris", "sylph_zephyra", "dune_sehkara", "dune_yusef"];
// How strong each Leader is in the bot's hands (log odds, from the first 635 games). When one Leader wins whatever happens
// there is little to learn, so most games are between Leaders that are closer than that.
const STRONG = { sylph_zephyra: 1.7, sylph_voltaris: 1.35, elphin_nyxa: 0.9, humanum_seraphine: 0.63, daemon_karzul: 0.45, daemon_malgrith: -0.2, elphin_oakheart: -0.58, dune_yusef: -0.59, humanum_darius: -0.65, nereid_ondine: -0.88, nereid_leader: -1.58, dune_sehkara: -2.2 };
const g = game({ fast: process.env.SLOW !== "1" });
const level = load(g, spec);
record(g);
usage.install(g);
g.ctx.Q = { level, think };
g.run(`
  render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.6;
  { const t = BOTS[Q.level].tuning; t.think = Q.think; t.wander = 0.15; }
`);
for (let n = first; n < first + games; n++) {
  let x = 77 + n * 7919;
  const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 5; i++) rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  let l1, l2;
  do { l1 = pick(F); l2 = pick(F.filter((l) => l.split("_")[0] !== l1.split("_")[0])); } while (Math.abs(STRONG[l1] - STRONG[l2]) > 1.3 && rnd() < 0.75);
  const taste = () => Object.fromEntries(["myLeader", "enemyLeader", "material", "threat", "lethalRisk", "pressure", "advance", "wells", "heart", "hand", "mana", "kill", "trade"].map((k) => [k, Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.7)]));
  g.ctx.Q = { level, l1, l2, seed: "learn-" + n, preset: pick(["balanced", "balanced", "watery", "forested", "rugged"]), taste: { P1: taste(), P2: taste() } };
  const r = g.json(`T.start(Q.l1, Q.l2, Q.seed, Q.preset); SEEN = []; usageStart();
    for (const p of ["P1", "P2"]) { const w = { ...CornPlanner.PERSONALITIES.tactician }; for (const k in Q.taste[p]) w[k] *= Q.taste[p][k]; CornPlanner.PERSONALITIES["taste" + p] = w; }
    CornPlanner.seatOverride = { P1: { level: Q.level, personality: "tasteP1" }, P2: { level: Q.level, personality: "tasteP2" } };
    const t0 = performance.now(), e0 = CornPlanner.stats.fallbacks; let steps = 0;
    while (!state.winner && state.turnNumber <= 40 && steps < 8000) { usageTurn(); v058RunBotStep(); steps++; }
    const seen = SEEN; SEEN = null;
    return { use: usageEnd(), winner: state.winner || null, won: state.winner === "P1" ? 1 : state.winner === "P2" ? 2 : 0, rounds: state.turnNumber, sec: Math.round((performance.now() - t0) / 1000), odd: CornPlanner.stats.fallbacks - e0, seen }`);
  fs.appendFileSync(out, JSON.stringify({ n, l1, l2, preset: g.ctx.Q.preset, ...r }) + "\n");
}
process.exit(0);
