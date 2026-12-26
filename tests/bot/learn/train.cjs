// Learns to judge a position from practice games: given what the bot sees, how likely is it to win from here?
// Compares three judges on games none of them has seen, and can write the best to a file.
//   node tests/bot/learn/train.cjs <games.jsonl[,more.jsonl]> [mind.json] [hidden units 16]
// Lower loss is better; 0.693 is guessing.
"use strict";
const fs = require("fs");
const files = process.argv[2].split(","), out = process.argv[3] || "", HIDDEN = Number(process.argv[4] || 16);
const games = files.flatMap((f) => fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((g) => (g.learn ? { ...g, ...g.learn } : g)).filter((g) => g.seen?.length)); // results of games.cjs count too
const LEAD = [...new Set(games.flatMap((g) => [g.l1, g.l2]))].sort();
let r0 = 12345;
const rnd = () => (r0 = (r0 * 1103515245 + 12345) % 2147483648) / 2147483648;
const gauss = () => { let s = 0; for (let i = 0; i < 12; i++) s += rnd(); return s - 6; };

// One example per turn end, seen by the side that just played. Leaders are told to the learner only so that
// it doesn't mistake "this Leader is strong" for "this position is good"; the bot doesn't use that part.
const rows = [];
games.forEach((g, gi) => {
  const slot = (gi * 2654435761 % 4294967296) / 4294967296; // spreads the games evenly over 0..1
  for (const [seat, turn, hand, ...x] of g.seen) {
    x.push(hand / 100); // the hand-made score is one of the inputs: the rest is learned as corrections to it
    const me = LEAD.indexOf(seat === 1 ? g.l1 : g.l2), you = LEAD.indexOf(seat === 1 ? g.l2 : g.l1);
    rows.push({ g: gi, test: slot < 0.2, stop: slot >= 0.2 && slot < 0.32, turn, hand, x, me, you, seat, z: g.won === 0 ? 0.5 : g.won === seat ? 1 : 0, k: (g.won === 0 ? 0.5 : 1) / Math.sqrt(g.seen.length / 30) });
  }
});
const N = rows[0].x.length, tr = rows.filter((r) => !r.test && !r.stop), te = rows.filter((r) => r.test);
const inner = rows.filter((r) => r.stop); // decide when to stop, so the test games stay unseen
if (!inner.length || !te.length || !tr.length) throw new Error("too few games to split");
const mean = new Array(N).fill(0), sd = new Array(N).fill(0);
for (const r of tr) r.x.forEach((v, i) => (mean[i] += v / tr.length));
for (const r of tr) r.x.forEach((v, i) => (sd[i] += (v - mean[i]) ** 2 / tr.length));
for (let i = 0; i < N; i++) sd[i] = Math.max(0.05, Math.sqrt(sd[i]));
const phase = (turn) => Math.min(1, turn / 24);
// Inputs: every number twice, weighted for early and for late in the match, so its worth can change.
const wide = (x, turn) => { const p = phase(turn), v = new Float64Array(N * 2); for (let i = 0; i < N; i++) { const y = (x[i] - mean[i]) / sd[i]; v[i] = y * (1 - p); v[N + i] = y * p; } return v; };
for (const r of rows) { r.v = wide(r.x, r.turn); r.n = Float64Array.from(r.x, (v, i) => (v - mean[i]) / sd[i]); }
const sig = (u) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, u))));
const loss = (list, f) => { let s = 0, k = 0, ok = 0; for (const r of list) { const p = Math.min(0.999, Math.max(0.001, sig(f(r)))); s -= r.k * (r.z * Math.log(p) + (1 - r.z) * Math.log(1 - p)); k += r.k; ok += r.k * (r.z === 0.5 ? 0.5 : (p > 0.5) === (r.z === 1) ? 1 : 0); } return [s / k, ok / k]; };
const nuis = 2 * LEAD.length + 1;

// ---- a small Adam ----
function fit(size, start, grad, { epochs = 30, batch = 256, lr = 0.003, decay, check }) {
  const w = start, m = new Float64Array(size), s = new Float64Array(size), g = new Float64Array(size);
  let t = 0, best = [Infinity], keep = w.slice(), bad = 0;
  const idx = tr.map((_, i) => i);
  for (let e = 0; e < epochs; e++) {
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let b = 0; b < idx.length; b += batch) {
      g.fill(0);
      const end = Math.min(idx.length, b + batch);
      for (let i = b; i < end; i++) grad(w, tr[idx[i]], g);
      t++;
      for (let i = 0; i < size; i++) {
        const d = g[i] / (end - b) + decay(i) * w[i];
        m[i] = 0.9 * m[i] + 0.1 * d; s[i] = 0.999 * s[i] + 0.001 * d * d;
        w[i] -= lr * (m[i] / (1 - 0.9 ** t)) / (Math.sqrt(s[i] / (1 - 0.999 ** t)) + 1e-8);
      }
    }
    const l = check(w);
    if (!Number.isFinite(l[0])) throw new Error("training went wrong: loss is not a number");
    if (l[0] < best[0] - 1e-5) { best = l; keep = w.slice(); bad = 0; } else if (++bad >= 5) break;
  }
  return { w: keep, best };
}
const report = [];
// 1. The hand-made score, only scaled.
{
  const f = (w, r) => w[0] * (r.hand / 100) * (1 - phase(r.turn)) + w[1] * (r.hand / 100) * phase(r.turn) + w[2];
  const h = fit(3, new Float64Array([1, 1, 0]), (w, r, g) => { const d = r.k * (sig(f(w, r)) - r.z), p = phase(r.turn); g[0] += d * r.hand / 100 * (1 - p); g[1] += d * r.hand / 100 * p; g[2] += d; }, { lr: 0.02, decay: () => 0, check: (w) => loss(inner, (r) => f(w, r)) });
  report.push(["hand-made score", loss(te, (r) => f(h.w, r)), h.w]);
  var handScale = (h.w[0] + h.w[1]) / 2 / 100;
}
// The same, told which Leaders are playing, and the Leaders alone: what the judges below have to beat.
for (const useHand of [0, 1]) {
  const f = (w, r) => useHand * (w[0] * (1 - phase(r.turn)) + w[1] * phase(r.turn)) * r.hand / 100 + w[2] + w[3 + r.me] - w[3 + LEAD.length + r.you];
  const h = fit(3 + 2 * LEAD.length, new Float64Array(3 + 2 * LEAD.length), (w, r, g) => { const d = r.k * (sig(f(w, r)) - r.z), p = phase(r.turn); g[0] += useHand * d * r.hand / 100 * (1 - p); g[1] += useHand * d * r.hand / 100 * p; g[2] += d; g[3 + r.me] += d; g[3 + LEAD.length + r.you] -= d; }, { lr: 0.01, decay: (i) => (i < 3 ? 0 : 0.01), check: (w) => loss(inner, (r) => f(w, r)) });
  report.push([useHand ? "hand-made score + Leaders" : "Leaders alone", loss(te, (r) => f(h.w, r)), null, (r) => f(h.w, r)]);
}
// 2. A weighted sum. Corrections are held back (l2) unless many games ask for them; the hand-made score and the Leaders are not.
let linear;
{
  const D = 2 * N, f = (w, r) => { let u = w[D + nuis - 1] + w[D + r.me] - w[D + LEAD.length + r.you]; const v = r.v; for (let i = 0; i < D; i++) u += w[i] * v[i]; return u; };
  for (const l2 of [0.01, 0.03, 0.1, 0.3]) {
    const h = fit(D + nuis, new Float64Array(D + nuis), (w, r, g) => { const d = r.k * (sig(f(w, r)) - r.z), v = r.v; for (let i = 0; i < D; i++) g[i] += d * v[i]; g[D + nuis - 1] += d; g[D + r.me] += d; g[D + LEAD.length + r.you] -= d; }, { decay: (i) => (i % N === N - 1 && i < D ? 0 : i >= D ? 0.003 : l2), check: (w) => loss(inner, (r) => f(w, r)) });
    if (!linear || h.best[0] < linear.best[0]) linear = { ...h, l2, f };
  }
  report.push([`weighted sum (l2 ${linear.l2})`, loss(te, (r) => linear.f(linear.w, r)), null]);
}
// 3. A small net on top of that sum: H hidden units that can see combinations.
let net;
{
  const H = HIDDEN, D = 2 * N, base = D + nuis, size = base + H * (N + 2);
  const act = new Float64Array(H);
  const f = (w, r) => { let u = linear.f(w, r); for (let h = 0; h < H; h++) { const o = base + h * (N + 2); let a = w[o + N]; for (let i = 0; i < N; i++) a += w[o + i] * r.n[i]; act[h] = Math.tanh(a); u += act[h] * w[o + N + 1]; } return u; };
  for (const l2 of [0.003, 0.01, 0.03]) {
    const w0 = new Float64Array(size); w0.set(linear.w);
    for (let i = base; i < size; i++) w0[i] = gauss() * 0.06;
    const h = fit(size, w0, (w, r, g) => { const d = r.k * (sig(f(w, r)) - r.z), v = r.v; for (let i = 0; i < D; i++) g[i] += d * v[i]; g[D + nuis - 1] += d; g[D + r.me] += d; g[D + LEAD.length + r.you] -= d;
      for (let k = 0; k < H; k++) { const o = base + k * (N + 2); g[o + N + 1] += d * act[k]; const e = d * w[o + N + 1] * (1 - act[k] ** 2); g[o + N] += e; for (let i = 0; i < N; i++) g[o + i] += e * r.n[i]; } }, { lr: 0.0015, epochs: 40, decay: (i) => (i < base ? (i % N === N - 1 && i < D ? 0 : i >= D ? 0.003 : linear.l2) : l2), check: (w) => loss(inner, (r) => f(w, r)) });
    if (!net || h.best[0] < net.best[0]) net = { ...h, l2, f, H, base };
  }
  report.push([`small net (${HIDDEN} units, l2 ${net.l2})`, loss(te, (r) => net.f(net.w, r)), null]);
}
const wins = games.filter((g) => g.won).length;
console.log(`${games.length} games (${wins} won by a kill, P1 won ${games.filter((g) => g.won === 1).length}), ${rows.length} positions, ${te.length} kept aside to test.`);
for (const [name, [l, ok]] of report) console.log(name.padEnd(34), "loss", l.toFixed(4), " right about the winner", (ok * 100).toFixed(1) + "%");
const more = report.find((r) => r[0].includes("+ Leaders"))[3];
for (const [a, b] of [[1, 6], [7, 12], [13, 18], [19, 40]]) { const part = te.filter((r) => r.turn >= a && r.turn <= b); if (part.length) console.log(`  rounds ${a}-${b}: hand + Leaders ${loss(part, more)[0].toFixed(3)}, sum ${loss(part, (r) => linear.f(linear.w, r))[0].toFixed(3)}, net ${loss(part, (r) => net.f(net.w, r))[0].toFixed(3)} (${part.length})`); }
if (out) {
  const D = 2 * N, r4 = (a) => Array.from(a, (v) => Math.round(v * 1e4) / 1e4);
  // Weights are saved for the raw numbers (scaling folded in).
  const early = r4(Array.from({ length: N }, (_, i) => net.w[i] / sd[i])), late = r4(Array.from({ length: N }, (_, i) => net.w[N + i] / sd[i]));
  const sumEarly = r4(Array.from({ length: N }, (_, i) => linear.w[i] / sd[i])), sumLate = r4(Array.from({ length: N }, (_, i) => linear.w[N + i] / sd[i]));
  const hidden = Array.from({ length: net.H }, (_, h) => { const o = net.base + h * (N + 2); let b = net.w[o + N]; for (let i = 0; i < N; i++) b -= net.w[o + i] * mean[i] / sd[i]; return { w: r4(Array.from({ length: N }, (_, i) => net.w[o + i] / sd[i])), b: r4([b])[0], out: r4([net.w[o + N + 1]])[0] }; });
  const off = (w, at) => r4([-Array.from({ length: N }, (_, i) => w[at + i] * mean[i] / sd[i]).reduce((a, b) => a + b, 0)])[0];
  fs.writeFileSync(out, JSON.stringify({ games: games.length, points: Math.round(1 / handScale),
    net: { base: r4([net.w[D + nuis - 1]])[0], b0: off(net.w, 0), b1: off(net.w, N), early, late, hidden }, sum: { base: r4([linear.w[D + nuis - 1]])[0], b0: off(linear.w, 0), b1: off(linear.w, N), early: sumEarly, late: sumLate, hidden: [] } }));
  console.log("saved", out);
}
