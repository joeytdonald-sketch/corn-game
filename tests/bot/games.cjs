// Whole games between two bots, without a browser. Every match-up is played twice with the same decks,
// map and seed and the bots swapping seats. Only a Leader kill counts; a game that reaches the round
// cap is a draw. One process uses about 250 MB and counts as a sim worker (2 at most on this Mac).
//   node tests/bot/games.cjs [match-ups] [new] [old] [round cap] [trials per ms] [first match-up] [results file]
// A bot is a level (normal, strategist), an older Strategist (strategist@4f510f7), or the Strategist with
// other settings (strategist?think=4 or strategist?plans=1,look=0).
"use strict";
const fs = require("fs");
const { game, load, record } = require("./scene.cjs"), habits = require("./habits.cjs"), usage = require("./usage.cjs");
const arg = (i, d) => process.argv[i] ?? d;
const pairs = Number(arg(2, 3)), A = arg(3, "strategist"), B = arg(4, "normal"), cap = Number(arg(5, 40)), tpm = Number(arg(6, 0.6)), first = Number(arg(7, 0)), out = arg(8, "");
const LEADERS = ["humanum_darius", "sylph_zephyra", "daemon_karzul", "elphin_nyxa", "nereid_leader", "dune_sehkara", "humanum_seraphine", "nereid_ondine", "elphin_oakheart", "sylph_voltaris", "dune_yusef", "daemon_malgrith"];
const PRESETS = ["balanced", "watery", "forested", "rugged"];
const g = game({ fast: process.env.SLOW !== "1" });
const a = load(g, A), b = load(g, B, "B");
if (out) record(g);
habits.install(g);
usage.install(g);
g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = " + tpm);
const kept = { [A]: [], [B]: [] };
const score = { [a]: 0, [b]: 0, draw: 0, P1: 0, P2: 0 };
// Every Leader meets every other faction's Leaders before a pair comes round again.
// CLOSE=1 plays only match-ups between Leaders that are about equally strong for the bots: more telling games.
const list = [];
for (let gap = 1; gap < 12; gap++) for (let i = 0; i < 12; i++) if (LEADERS[i].split("_")[0] !== LEADERS[(i + gap) % 12].split("_")[0] && i % 2 === (gap % 2 ? 0 : i % 2)) list.push([LEADERS[i], LEADERS[(i + gap) % 12]]);
const STRONG = { sylph_zephyra: 1.7, sylph_voltaris: 1.35, elphin_nyxa: 0.9, humanum_seraphine: 0.63, daemon_karzul: 0.45, daemon_malgrith: -0.2, elphin_oakheart: -0.58, dune_yusef: -0.59, humanum_darius: -0.65, nereid_ondine: -0.88, nereid_leader: -1.58, dune_sehkara: -2.2 };
if (process.env.CLOSE) list.splice(0, list.length, ...list.filter(([x, y]) => Math.abs(STRONG[x] - STRONG[y]) <= 1.3));
// ONLY=a,b,c plays only match-ups between these Leaders.
if (process.env.ONLY && !/^decks?:/.test(process.env.ONLY)) list.splice(0, list.length, ...list.filter((p) => p.every((x) => process.env.ONLY.split(",").includes(x)) && Math.abs(STRONG[p[0]] - STRONG[p[1]]) <= 1.7));
// ONLY=decks:x+y asks whether a Leader's results come from the deck or the Leader: Leaders x and y (same faction), each with both
// decks, against every other faction's Leaders on the same maps, from both seats. Four match-ups an opponent; bot A plays x and y, and "won" is theirs.
const swap = /^decks:(\w+)\+(\w+)$/.exec(process.env.ONLY || ""), foes = swap && LEADERS.filter((l) => l.split("_")[0] !== swap[1].split("_")[0]);
// ONLY=deck:x-card*2+card*2 tries another deck list for Leader x, in this process only: cards out (-) and in (+). Every other faction's Leaders,
// on the same maps as decks:x+y above, so the games can be laid side by side.
const trial = /^deck:(\w+?)((?:[-+]\w+(?:\*\d)?)*)$/.exec(process.env.ONLY || ""), rivals = trial && LEADERS.filter((l) => l.split("_")[0] !== trial[1].split("_")[0]);
if (trial) {
  g.ctx.DECKTRIAL = { id: "leader_" + trial[1], moves: [...trial[2].matchAll(/([-+])(\w+)(?:\*(\d))?/g)].map((m) => [m[1], m[2], Number(m[3] || 1)]) };
  console.log(g.json(`const d = DECK_DB[DECKTRIAL.id], list = d.cardIds.slice(), was = list.length; for (const [way, id, n] of DECKTRIAL.moves) { if (!CARD_DB[id]) throw new Error("no card " + id); for (let k = 0; k < n; k++) { if (way === "+") list.push(id); else { const at = list.indexOf(id); if (at < 0) throw new Error("not in the deck: " + id); list.splice(at, 1); } } }
    const most = Math.max(...list.map((id) => list.filter((x) => x === id).length)); if (list.length !== was || most > 2) throw new Error("not a legal deck: " + list.length + " cards, " + most + " copies"); d.cardIds = list; return "deck of " + list.length`));
}
// FOCUS=leader plays only that Leader, against every other faction's Leaders, from both seats.
const focus = process.env.FOCUS;
if (focus) list.splice(0, list.length, ...LEADERS.filter((l) => l.split("_")[0] !== focus.split("_")[0]).map((l) => [focus, l]));
for (let i = first; i < first + pairs; i++) {
  const [x, y] = swap ? [swap[1 + (i % 2)], foes[(i >> 2) % foes.length]] : trial ? [trial[1], rivals[i % rivals.length]] : list[i % list.length], deck = swap ? swap[1 + ((i >> 1) % 2)] : x;
  for (const flip of [false, true]) {
    const seats = flip ? { P1: b, P2: a } : { P1: a, P2: b }, [l1, l2] = (swap || trial || focus) && flip ? [y, x] : [x, y];
    g.ctx.Q = { l1, l2, seats, cap, seed: swap ? "swap-" + (i >> 2) : trial ? "swap-" + i : "games-" + i, preset: PRESETS[(swap ? i >> 2 : i) % 4], deck: swap ? { [l1 === x ? "p1Deck" : "p2Deck"]: "leader_" + deck } : null };
    const r = g.json(`T.start(Q.l1, Q.l2, Q.seed, Q.preset, Q.deck); T.bots(Q.seats.P1, Q.seats.P2); window.SEEN = []; watchStart(); usageStart(); const t0 = performance.now(), used = { P1: 0, P2: 0 }, s = CornPlanner.stats, e0 = s.fallbacks; let steps = 0;
      while (!state.winner && state.turnNumber <= Q.cap && steps < 8000) { watchTurn(); usageTurn(); const who = state.activePlayer, ms = s.ms; v058RunBotStep(); used[who] += s.ms - ms; steps++; }
      const hp = (p) => Math.max(0, T.leader(p)?.alive === false ? 0 : T.leader(p)?.health ?? 0);
      const seen = SEEN; SEEN = null;
      return { habits: HABITS, use: usageEnd(), seen, winner: state.winner, rounds: state.turnNumber, steps, used, hp: { P1: hp("P1"), P2: hp("P2") }, fallbacks: s.fallbacks - e0, errors: state.fullLog.filter((x) => /planner error/.test(x)).slice(0, 2), sec: Math.round((performance.now() - t0) / 1000) }`);
    const who = r.winner ? seats[r.winner] : "draw";
    score[who] += 1;
    if (r.winner) score[r.winner] += 1;
    const label = (x) => (x === a ? A : B);
    console.log(`${i} ${l1} (P1 ${label(seats.P1)}) v ${l2} (P2 ${label(seats.P2)}): ${r.winner ? `${label(who)} wins as ${r.winner}` : "no kill"}, round ${r.rounds}, Leaders ${r.hp.P1}/${r.hp.P2}, thinking ${Math.round(r.used.P1 / 1000)}s/${Math.round(r.used.P2 / 1000)}s, ${r.sec}s${r.fallbacks ? `, ${r.fallbacks} fallbacks` : ""}${r.errors.length ? " " + r.errors.join(" ") : ""}`);
    for (const p of ["P1", "P2"]) if (r.habits[p]) kept[label(seats[p])].push(r.habits[p]);
    if (out) fs.appendFileSync(out, JSON.stringify({ i, l1, l2, flip, ...(swap ? { deck, leader: x } : trial ? { deck: process.env.ONLY, leader: x } : {}), a: A, b: B, won: who === a ? 1 : who === b ? 0 : null, ...r, seen: undefined, learn: { won: r.winner === "P1" ? 1 : r.winner === "P2" ? 2 : 0, seen: r.seen } }) + "\n");
  }
}
for (const x of [A, B]) console.log(habits.report(x, kept[x]));
console.log(`\n${A} ${score[a]} kills, ${B} ${score[b]} kills, ${score.draw} without a kill. By seat: P1 ${score.P1}, P2 ${score.P2}.`);
process.exit(0);
