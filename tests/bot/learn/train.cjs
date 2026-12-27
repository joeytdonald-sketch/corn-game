// Learns to judge a position from practice games: given what the bot sees, how likely is it to win from here?
// Tests what it learned on games it has not seen, and can write it to a file for the bot.
//   node tests/bot/learn/train.cjs <games.jsonl[,more.jsonl]> [strategist-mind.js or mind.json] [lessons.jsonl]
// lessons.jsonl (from lessons.cjs) teaches common sense next to the games: who wins says too little about small things.
// It once stood beside Mana Wells and never on them. SOON and NO_KILL can be set from outside, to compare.
// Lower loss is better; 0.693 is guessing. Results of tests/bot/games.cjs can be learned from too.
"use strict";
const fs = require("fs");
const { game } = require("../scene.cjs");
const SENSES = game().json("return CornStrategist.SENSES");
const files = process.argv[2].split(","), out = process.argv[3] || "";
const games = files.flatMap((f) => fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((g) => (g.learn ? { ...g, ...g.learn } : g)).filter((g) => g.seen?.length));
const LEAD = [...new Set(games.flatMap((g) => [g.l1, g.l2]))].sort(), M = LEAD.length;

// Which way each number may count, for "my" side (the other way round for "your" side). Without this it draws
// wrong lessons from who tends to win: it once saw Sehkara lose most games, decided that her Hydras were the
// reason, and stopped playing them. Traits can only help, and Sandbound (only on Units of a
// faction that was losing) is left out.
const WAY = { units: 1, attack: 1, health: 1, move: 1, range: 1, worth: 1, guard: 1, best: 1, bad: -1, stunned: -1, poison: -1, hp: 1, hpLow: -1, hpMid: -1, danger: -1, deadly: -1, clock: -1, guards: 1, lose: -1,
  wells: 1, nearWell: 1, heart: 1, advance: 1, near: 1, front: 1, hand: 1, mana: 1, ground: 1, tough: 1, wide: 1 };
// Cards in hand are left out too: in games where every bot plays what it can, a full hand only ever means "drew
// more", so it learned that cards are worth keeping, and stopped playing them.
const LEFT_OUT = ["more Sandbound", "my hand", "your hand", "late"]; // the round is used as the phase, below
const ways = SENSES.map((n) => { const [who, what] = n.split(" "); if (LEFT_OUT.includes(n)) return null; if (who === "more") return 1; if (!(what in WAY)) throw new Error("no direction for " + n); return who === "my" ? WAY[what] : -WAY[what]; });

let r0 = 12345;
const rnd = () => (r0 = (r0 * 1103515245 + 12345) % 2147483648) / 2147483648;

const at = (n) => SENSES.indexOf(n);
// What a game was worth, seen from a turn in it. Only a Leader kill counts, and a kill soon is worth more than one far
// off, so that it learns to finish. A game without a kill is a bad result for both, not half a win.
const SOON = Number(process.env.SOON || 0.97), NO_KILL = Number(process.env.NO_KILL || 0.25);
const worth = (g, seat, turn) => (g.won ? 0.5 + (g.won === seat ? 0.5 : -0.5) * SOON ** Math.max(0, g.rounds - turn) : NO_KILL);
// The bot counts a Well as "near" only while nobody of its own stands on it, so stepping on one used to cost credit. While
// learning, a Well it holds counts as near too (put back into the Well's own weight when the weights are written).
const HELD = ["my ", "your "].map((who) => [at(who + "nearWell"), at(who + "wells")]);
const near = (x) => { for (const [a, b] of HELD) x[a] += x[b]; };
// One example per turn end, seen by the side that just played.
const rows = [];
games.forEach((g, gi) => {
  const slot = (gi * 2654435761 % 4294967296) / 4294967296; // spreads the games evenly over 0..1
  for (const [seat, turn, hand, ...x] of g.seen) {
    for (const who of ["my ", "your "]) if (!(x[at(who + "danger")] > 0)) x[at(who + "guards")] = 0; // the first games counted guards of a Leader nobody threatened
    near(x);
    x.push(hand / 100); // the hand-made score is one of the inputs: the rest is learned as corrections to it
    rows.push({ g: gi, test: slot < 0.2, stop: slot >= 0.2 && slot < 0.32, turn, hand, x, me: LEAD.indexOf(seat === 1 ? g.l1 : g.l2), you: LEAD.indexOf(seat === 1 ? g.l2 : g.l1),
      z: worth(g, seat, turn), k: 1 / Math.sqrt(g.seen.length / 30) });
  }
});
const N = SENSES.length + 1, train = rows.filter((r) => !r.test && !r.stop), test = rows.filter((r) => r.test), inner = rows.filter((r) => r.stop); // inner decides when to stop
if (!inner.length || !test.length || !train.length) throw new Error("too few games to split");
if (rows.some((r) => r.x.length !== N)) throw new Error("these games were recorded with other senses");
const mean = new Array(N).fill(0), sd = new Array(N).fill(0);
for (const r of train) r.x.forEach((v, i) => (mean[i] += v / train.length));
for (const r of train) r.x.forEach((v, i) => (sd[i] += (v - mean[i]) ** 2 / train.length));
for (let i = 0; i < N; i++) sd[i] = Math.max(0.05, Math.sqrt(sd[i]));
const phase = (turn) => Math.min(1, turn / 24);
// Every number twice, weighted for early and for late in the match, so its worth can change.
for (const r of rows) { const p = phase(r.turn), v = (r.v = new Float64Array(N * 2)); for (let i = 0; i < N; i++) { const y = (r.x[i] - mean[i]) / sd[i]; v[i] = y * (1 - p); v[N + i] = y * p; } }
// A lesson: the better of two positions must score higher, by at least half of what the hand-made score says it is worth.
const POINTS = 177, FIRM = Number(process.env.FIRM || 20);
const lessons = process.argv[4] ? fs.readFileSync(process.argv[4], "utf8").trim().split("\n").map((l) => JSON.parse(l)).map(([kind, turn, ...d]) => {
  near(d);
  const p = phase(turn), v = new Float64Array(N * 2);
  for (let i = 0; i < N; i++) { v[i] = d[i] / sd[i] * (1 - p); v[N + i] = d[i] / sd[i] * p; }
  return { kind, v, need: Math.min(0.4, Math.max(0.01, 0.5 * d[N - 1] * 100 / POINTS)) };
}) : [];
const sig = (u) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, u))));
const loss = (list, f) => { let s = 0, k = 0, ok = 0, all = 0; for (const r of list) { const p = Math.min(0.999, Math.max(0.001, sig(f(r)))); s -= r.k * (r.z * Math.log(p) + (1 - r.z) * Math.log(1 - p)); k += r.k; if (games[r.g].won) { ok += r.k * ((p > 0.5) === (r.z > 0.5) ? 1 : 0); all += r.k; } } return [s / k, ok / all]; };

// Weights: the senses early (N) and late (N), one constant, and how strong each Leader is, early and late, as mine
// and as yours. The Leaders' part is only there so that the rest doesn't have to explain it; the bot doesn't use it.
const D = 2 * N, SIZE = D + 1 + 4 * M;
const score = (w, r) => { const p = phase(r.turn), q = 1 - p; let u = w[D] + q * (w[D + 1 + r.me] - w[D + 1 + M + r.you]) + p * (w[D + 1 + 2 * M + r.me] - w[D + 1 + 3 * M + r.you]); const v = r.v; for (let i = 0; i < D; i++) if (w[i]) u += w[i] * v[i]; return u; };
function fit(l2, use) { // use(i): may sense i be used, and which way (null: no)
  const w = new Float64Array(SIZE), m = new Float64Array(SIZE), s = new Float64Array(SIZE), g = new Float64Array(SIZE), idx = train.map((_, i) => i), lr = 0.003, batch = 256;
  let t = 0, best = [Infinity], keep = null, bad = 0;
  for (let e = 0; e < 60 && bad < 6; e++) {
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let b = 0; b < idx.length; b += batch) {
      g.fill(0);
      const end = Math.min(idx.length, b + batch);
      for (let i = b; i < end; i++) {
        const r = train[idx[i]], d = r.k * (sig(score(w, r)) - r.z), v = r.v, p = phase(r.turn), q = 1 - p;
        for (let j = 0; j < D; j++) g[j] += d * v[j];
        g[D] += d; g[D + 1 + r.me] += d * q; g[D + 1 + M + r.you] -= d * q; g[D + 1 + 2 * M + r.me] += d * p; g[D + 1 + 3 * M + r.you] -= d * p;
      }
      for (let i = 0; i < (lessons.length ? 128 : 0); i++) {
        const x = lessons[Math.floor(rnd() * lessons.length)], v = x.v;
        let u = -x.need;
        for (let j = 0; j < D; j++) u += w[j] * v[j];
        if (u < 0) for (let j = 0; j < D; j++) g[j] += FIRM * u * v[j] * (end - b) / 128;
      }
      t++;
      for (let i = 0; i < SIZE; i++) {
        const sense = i < D ? i % N : -1, hand = sense === N - 1;
        const d = g[i] / (end - b) + (sense < 0 ? 0.0005 : hand ? 0 : l2) * w[i];
        m[i] = 0.9 * m[i] + 0.1 * d; s[i] = 0.999 * s[i] + 0.001 * d * d;
        w[i] -= lr * (m[i] / (1 - 0.9 ** t)) / (Math.sqrt(s[i] / (1 - 0.999 ** t)) + 1e-8);
        if (sense >= 0) { const way = use(sense); if (way === null || (way && w[i] * way < 0)) w[i] = 0; }
      }
    }
    const l = loss(inner, (r) => score(w, r));
    if (!Number.isFinite(l[0])) throw new Error("training went wrong: loss is not a number");
    if (l[0] < best[0] - 1e-5) { best = l; keep = w.slice(); bad = 0; } else bad++;
  }
  return { w: keep, best, l2 };
}
const pickBest = (use, list) => list.map((l2) => fit(l2, use)).sort((a, b) => a.best[0] - b.best[0])[0];
const line = (name, w) => { const f = (r) => score(w, r), [l, ok] = loss(test, f); console.log(name.padEnd(38), "loss", l.toFixed(4), " right about the winner", (ok * 100).toFixed(1) + "%  by rounds", [[1, 6], [7, 12], [13, 18], [19, 40]].map(([a, b]) => `${a}-${b}: ${loss(test.filter((r) => r.turn >= a && r.turn <= b), f)[0].toFixed(3)}`).join("  ")); };
if (lessons.length) console.log(lessons.length, "common-sense lessons");
console.log(`${games.length} games (${games.filter((g) => g.won).length} won by a kill, P1 won ${games.filter((g) => g.won === 1).length}), ${rows.length} positions, ${test.length} kept aside to test.`);
line("Leaders alone", fit(0.01, () => null).w);
const base = fit(0.01, (i) => (i === N - 1 ? 1 : null));
line("Leaders + hand-made score", base.w);
const mind = pickBest((i) => (i === N - 1 ? 1 : ways[i]), [0.003, 0.01, 0.03, 0.1]);
line(`Leaders + what it learned (l2 ${mind.l2})`, mind.w);

// How many points of the hand-made score one step of its judgement (log odds) is worth.
const points = Math.round(200 / (base.w[N - 1] / sd[N - 1] + base.w[2 * N - 1] / sd[N - 1]));
const r4 = (v) => Math.round(v * 1e4) / 1e4, side = (at) => Array.from({ length: N }, (_, i) => r4(mind.w[at + i] / sd[i]));
const off = (at) => { let s = 0; for (let i = 0; i < N; i++) s -= mind.w[at + i] * mean[i] / sd[i]; return r4(s); };
const result = { games: games.length, points, base: r4(mind.w[D]), b0: off(0), b1: off(N), early: side(0), late: side(N) };
for (const list of [result.early, result.late]) for (const [a, b] of HELD) list[b] = r4(list[b] + list[a]);
const names = [...SENSES, "hand-made score"];
console.log("what counts most:", names.map((n, i) => [n, result.early[i], result.late[i], Math.abs(mind.w[i]) + Math.abs(mind.w[N + i])]).sort((a, b) => b[3] - a[3]).slice(0, 24).map((x) => `${x[0]} ${x[1]}/${x[2]}`).join(", "));
if (out) {
  const json = JSON.stringify(result);
  fs.writeFileSync(out, out.endsWith(".js") ? `// What the Strategist learned from ${games.length} games against itself. Written by tests/bot/learn/train.cjs: don't edit by hand.\n// early and late: how much each number in CornStrategist.SENSES counts (then the hand-made score), early and late in the match.\nwindow.CORN_STRATEGIST_MIND = ${json};\n` : json);
  console.log("saved", out);
}
process.exit(0);
