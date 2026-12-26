// Common sense, as lessons and as an exam. Takes positions from real matches and changes one thing that is plainly good
// for a side (an enemy Unit gone, a Well taken, a Leader hurt...). A learned judgement must like the better version more.
//   node tests/bot/learn/lessons.cjs make <lessons.jsonl> [games 12] [first seed 1]     collect them (plays quick matches)
//   node tests/bot/learn/lessons.cjs exam <lessons.jsonl> <mind.json> [more minds...]   how often does each judgement agree?
"use strict";
const fs = require("fs");
const { game } = require("../scene.cjs");
const [what, file, ...rest] = process.argv.slice(2);
const g = game();
if (what === "make") {
  const games = Number(rest[0] || 12), first = Number(rest[1] || 1);
  const L = ["daemon_karzul", "elphin_nyxa", "humanum_darius", "nereid_leader", "sylph_voltaris", "dune_sehkara", "daemon_malgrith", "elphin_oakheart", "humanum_seraphine", "nereid_ondine", "sylph_zephyra", "dune_yusef"];
  g.run(`render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.05; window.LESSONS = [];
  { let r = 7; const rnd = (n) => (r = (r * 1103515245 + 12345) % 2147483648) % n;
    const some = (list, n) => { const a = list.slice(); while (a.length > n) a.splice(rnd(a.length), 1); return a; };
    const read = (me) => { const s = CornStrategist.sense(me); return [...s.x, s.hand / 100]; };
    window.teach = (me) => {
      const you = me === "P1" ? "P2" : "P1", now = read(me);
      // good: the change is good for me; else it is bad for me.
      const lesson = (kind, good, change, undo) => { change(); let then; try { then = read(me); } finally { undo(); }
        LESSONS.push([kind, state.turnNumber, ...then.map((v, i) => Math.round((good ? v - now[i] : now[i] - v) * 1e4) / 1e4)]); };
      const units = (s) => state.units.filter((u) => u.alive && u.owner === s && u.type !== "Leader"), lead = (s) => state.units.find((u) => u.alive && u.owner === s && u.type === "Leader");
      for (const [s, good] of [[you, true], [me, false]]) {
        const side = good ? "enemy" : "own";
        for (const u of some(units(s), 3)) lesson(side + " Unit gone", good, () => (u.alive = false), () => (u.alive = true));
        for (const u of some(units(s).filter((u) => u.health >= 2), 2)) { const h = u.health; lesson(side + " Unit hurt", good, () => (u.health = Math.ceil(h / 2)), () => (u.health = h)); }
        for (const u of some(units(s).filter((u) => !u.statuses.Stun), 1)) lesson(side + " Unit stunned", good, () => (u.statuses.Stun = { value: 1, duration: 1 }), () => delete u.statuses.Stun);
        const l = lead(s);
        if (l && l.health > 2) { const h = l.health; lesson(side + " Leader hurt", good, () => (l.health = h - 2), () => (l.health = h)); }
        for (const w of v061ManaWells()) {
          const on = unitAt(w.pos);
          if (on && on.owner === s && on.type !== "Leader") { // leaving a Well for the hex beside it
            const to = neighbors(w.pos).find((h) => isMainBoard(h) && !unitAt(h) && movementCost(on, h) < 9);
            if (to) { const p = on.pos; lesson(side + " Unit leaves a Well", good, () => (on.pos = { q: to.q, r: to.r }), () => (on.pos = p)); }
          } else if (!on) { // stepping on one from close by
            const u = units(s).filter((u) => distance(u.pos, w.pos) <= 2).sort((a, b) => distance(a.pos, w.pos) - distance(b.pos, w.pos))[0];
            if (u) { const p = u.pos; lesson(side + " Unit takes a Well", !good, () => (u.pos = { q: w.pos.q, r: w.pos.r }), () => (u.pos = p)); }
          }
        }
      }
    };
    const before = endTurn; endTurn = function () { if (!window.CORN_TRIAL_RUN && !state.winner && state.turnNumber >= 3) teach(state.activePlayer); return before.apply(this, arguments); }; }`);
  for (let i = first; i < first + games; i++) {
    let b; const a = L[i % 12]; do b = L[(i * 5 + 1 + Math.floor(i / 12) * 2) % 12]; while (b === a);
    g.ctx.Q = { a, b, seed: "lesson-" + i, preset: "balanced" };
    g.run("LESSONS.length = 0; CornPlanner.trialsPerMs = 0.05; T.start(Q.a, Q.b, Q.seed); T.bots('strategist'); for (let i = 0; i < 4000 && state.turnNumber <= 30 && !state.winner; i++) v058RunBotStep(); 0");
    const list = g.json("return LESSONS");
    fs.appendFileSync(file, list.map((x) => JSON.stringify(x)).join("\n") + "\n");
    console.log(i, a, "v", b, list.length, "lessons");
  }
} else {
  const list = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)), kinds = [...new Set(list.map((x) => x[0]))].sort();
  for (const f of rest) {
    const m = JSON.parse(fs.readFileSync(f, "utf8").replace(/^[^{]*/, "").replace(/;\s*$/, ""));
    const like = ([, turn, ...d]) => { const p = Math.min(1, turn / 24); return d.reduce((n, v, i) => n + v * (m.early[i] * (1 - p) + m.late[i] * p), 0); };
    console.log("\n" + f.split("/").pop() + ": gets it wrong (average change in its judgement, log odds)");
    for (const k of kinds) { const v = list.filter((x) => x[0] === k).map(like); console.log("  " + k.padEnd(26), String(Math.round(v.filter((x) => x <= 0.0005).length / v.length * 100)).padStart(3) + "% of " + v.length, (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3)); }
  }
}
process.exit(0);
