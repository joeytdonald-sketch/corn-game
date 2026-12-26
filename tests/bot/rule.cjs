// What does a trial rule do to the game? The same bot plays itself with the rule off and on: same Leaders, decks, map and seed.
//   node tests/bot/rule.cjs <match-ups> <bot spec> <round cap> <trials per ms> <first match-up> <results.jsonl>     play
//   node tests/bot/rule.cjs report <results.jsonl>
// The rule: two or more Mana Wells at the start of your turn draw an extra card (well-draw.js).
"use strict";
const fs = require("fs");
if (process.argv[2] === "report") { console.log(report(fs.readFileSync(process.argv[3], "utf8").trim().split("\n").map((l) => JSON.parse(l)))); process.exit(0); }
function report(rows) {
  const out = [], mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), pc = (a, b) => (b ? Math.round(a / b * 100) + "%" : "-");
  const by = {};
  for (const r of rows) (by[r.i] ||= {})[r.on ? "on" : "off"] = r;
  const pairs = Object.values(by).filter((p) => p.on && p.off);
  out.push(`${pairs.length} match-ups, each played with the rule off and on`);
  for (const k of ["off", "on"]) {
    const g = pairs.map((p) => p[k]), won = g.filter((x) => x.winner);
    const both = g.map((x) => x.two.P1 + x.two.P2), turns = g.map((x) => x.turns.P1 + x.turns.P2);
    // The side that started more turns with two Wells: how often did it win? And the side behind on army in round 10?
    const more = won.filter((x) => x.two.P1 !== x.two.P2), lead = won.filter((x) => x.mid && x.mid.P1 !== x.mid.P2);
    out.push(`rule ${k.padEnd(3)}: kill in round ${mean(won.map((x) => x.rounds)).toFixed(1)}, no kill ${pc(g.length - won.length, g.length)}; P1 won ${pc(won.filter((x) => x.winner === "P1").length, won.length)}; turns begun with two Wells ${pc(both.reduce((a, b) => a + b, 0), turns.reduce((a, b) => a + b, 0))} (${mean(both).toFixed(1)} a game, in ${pc(both.filter((x) => x).length, g.length)} of games); one Well ${pc(g.reduce((n, x) => n + x.one.P1 + x.one.P2, 0), turns.reduce((a, b) => a + b, 0))}; ` +
      `the side with more two-Well turns won ${pc(more.filter((x) => (x.two.P1 > x.two.P2 ? "P1" : "P2") === x.winner).length, more.length)} of ${more.length}; the side with the smaller army in round 10 won ${pc(lead.filter((x) => (x.mid.P1 < x.mid.P2 ? "P1" : "P2") === x.winner).length, lead.length)} of ${lead.length}; Mana unspent a turn ${mean(g.map((x) => (x.mana.P1 + x.mana.P2) / (x.turns.P1 + x.turns.P2))).toFixed(1)}, cards in hand at the end of a turn ${mean(g.map((x) => (x.hand.P1 + x.hand.P2) / (x.turns.P1 + x.turns.P2))).toFixed(1)}`);
  }
  const f = {};
  for (const p of pairs) for (const k of ["off", "on"]) for (const [s, l] of [["P1", p[k].l1], ["P2", p[k].l2]]) { const x = ((f[l.split("_")[0]] ||= { off: [0, 0], on: [0, 0], two: [0, 0] })[k]); if (p[k].winner) { x[1]++; if (p[k].winner === s) x[0]++; } if (k === "on") { f[l.split("_")[0]].two[0] += p[k].two[s]; f[l.split("_")[0]].two[1] += p[k].turns[s]; } }
  out.push("factions, wins off → on (turns with two Wells): " + Object.entries(f).map(([k, x]) => `${k} ${pc(...x.off)} → ${pc(...x.on)} (${pc(...x.two)})`).join(", "));
  out.push(`same winner with and without the rule: ${pairs.filter((p) => p.on.winner === p.off.winner).length} of ${pairs.length}`);
  return out.join("\n");
}
module.exports = { report };
if (require.main !== module) return;
const { game, load } = require("./scene.cjs");
const [n, spec, cap, tpm, first, file] = process.argv.slice(2);
const LEADERS = ["humanum_darius", "sylph_zephyra", "daemon_karzul", "elphin_nyxa", "nereid_leader", "dune_sehkara", "humanum_seraphine", "nereid_ondine", "elphin_oakheart", "sylph_voltaris", "dune_yusef", "daemon_malgrith"], PRESETS = ["balanced", "watery", "forested", "rugged"];
const list = [];
for (let gap = 1; gap < 12; gap++) for (let i = 0; i < 12; i++) if (LEADERS[i].split("_")[0] !== LEADERS[(i + gap) % 12].split("_")[0] && i % 2 === (gap % 2 ? 0 : i % 2)) list.push([LEADERS[i], LEADERS[(i + gap) % 12]]);
const g = game({ fast: process.env.SLOW !== "1" }), level = load(g, spec);
g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = " + Number(tpm));
g.run(`window.TALLY = null; { const start = startTurn, end = endTurn;
  const army = (s) => Math.round(state.units.filter((u) => u.alive && u.owner === s && u.type !== "Leader").reduce((n, u) => n + u.attack * 2.2 + u.health * 1.4 + 2, 0));
  startTurn = function (seat, isFirst) { const r = start.apply(this, arguments); if (TALLY && !window.CORN_TRIAL_RUN && !isFirst) { const h = v061ManaWellsControlledBy(seat).length; TALLY.turns[seat]++; if (h >= 2) TALLY.two[seat]++; else if (h === 1) TALLY.one[seat]++; if (state.turnNumber === 10 && seat === "P2") TALLY.mid = { P1: army("P1"), P2: army("P2") }; } return r; };
  endTurn = function () { if (TALLY && !window.CORN_TRIAL_RUN && !state.winner) { const p = state.players[state.activePlayer]; TALLY.mana[state.activePlayer] += p.manaCurrent; TALLY.hand[state.activePlayer] += p.hand.length; } return end.apply(this, arguments); }; }`);
for (let i = Number(first); i < Number(first) + Number(n); i++) for (const on of [false, true]) {
  let [l1, l2] = list[i % list.length];
  if (i % 2) [l1, l2] = [l2, l1]; // who goes first takes turns
  g.ctx.Q = { l1, l2, seed: "rule-" + i, preset: PRESETS[i % 4], level, cap: Number(cap), on };
  const r = g.json(`T.start(Q.l1, Q.l2, Q.seed, Q.preset); T.bots(Q.level); CornWellDraw.set(Q.on); const z = () => ({ P1: 0, P2: 0 }); TALLY = { turns: z(), two: z(), one: z(), mana: z(), hand: z(), mid: null };
    const f = CornPlanner.stats.fallbacks; let k = 0; while (!state.winner && state.turnNumber <= Q.cap && k++ < 9000) v058RunBotStep();
    return { ...TALLY, winner: state.winner || null, rounds: state.turnNumber, fallbacks: CornPlanner.stats.fallbacks - f }`);
  fs.appendFileSync(file, JSON.stringify({ i, on, l1, l2, won: null, errors: g.errors.filter((e) => !e.startsWith("(inline)")), ...r }) + "\n");
}
process.exit(0);
