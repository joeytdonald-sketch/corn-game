// Harvest Run fights in Node. The same player bot against each enemy bot level, on the same fights.
//   node tests/bot/harvest.cjs <results.jsonl> <fights> <first> <enemy levels, comma separated> [player level] [thinking]
// LEADERS=dwarf_magda,... plays only those Leaders; ENEMY=Dwarves fights only that faction.
// Levels like normal or normal+goals (knows what the fight is about). Counts as one sim worker.
"use strict";
const fs = require("fs");
const { game, load } = require("./scene.cjs");
const [out, N, first, levels, me, think] = [process.argv[2], Number(process.argv[3] || 8), Number(process.argv[4] || 0), (process.argv[5] || "normal").split(","), process.argv[6] || "strategist", Number(process.argv[7] || 0.3)];
const L = process.env.LEADERS ? process.env.LEADERS.split(",") : ["humanum_darius", "nereid_leader", "elphin_nyxa", "daemon_karzul", "sylph_zephyra", "dune_yusef", "humanum_seraphine", "nereid_ondine", "elphin_oakheart", "daemon_malgrith", "sylph_voltaris", "dune_sehkara"];
const FAC = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn"];
const GOALS = ["rout", "heartland", "seize", "hunt", "escort", "breach", "elite", "boss"];
const g = game({ fast: true });
const plain = (l) => l.replace("+goals", "");
for (const s of new Set([...levels.map(plain), me])) load(g, s);
g.run(`render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.6;`);
const have = new Set((fs.existsSync(out) ? fs.readFileSync(out, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []).map((x) => x.n + x.level));
for (let n = first; n < first + N; n++) for (const level of levels) {
  if (have.has(n + level)) continue;
  const goal = GOALS[n % 8], leader = L[(n + Math.floor(n / 8)) % L.length], act = 1 + (Math.floor(n / 8) % 2);
  const mine = { h: 0, n: 1, e: 2, d: 3, s: 4 }[leader[0]], fac = leader.startsWith("dune") ? 5 : mine, own = leader.startsWith("dwarf") ? "Dwarves" : FAC[fac], enemy = process.env.ENEMY || FAC[own === "Dwarves" ? (Math.floor(n / 8) + n) % 6 : (fac + 1 + (Math.floor(n / 8) + n) % 5) % 6];
  g.ctx.Q = { goal, leader, fac: own, enemy, act, level: plain(level), goals: (process.env.BLIND ? "" : "P1") + (level.includes("+goals") ? "P2" : "") || false, me, n, think };
  let r;
  try {
    r = g.json(`
      let x = 91 + Q.n * 7919; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, real = Math.random; Math.random = rnd;
      try {
        for (const b of Object.values(BOTS)) { b.reset(); if (b.tuning) b.tuning.think = Q.think; }
        localStorage.removeItem("cornHarvestRun.v1"); const H = CornHarvestRun;
        H.newRun({ seed: "farm" + Q.n, faction: Q.fac, leader: Q.leader, radius: 4, acts: 3, perAct: 5, level: "normal" });
        if (H.run.screen === "story") H.run.screen = "draft";
        while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[Math.floor(rnd() * H.run.draft.offer.length)]);
        H.run.act = Q.act;
        const first = H.run.map[Q.act - 1][0][0], stop = { type: Q.goal === "boss" ? "boss" : Q.goal === "elite" ? "elite" : "fight", enemy: Q.enemy, next: first.next };
        if (Q.goal === "boss") stop.boss = H.bossOrder ? (H.run.bosses?.[Q.act - 1] || Object.keys(H.BOSSES)[(Q.act - 1) % 3]) : "scarecrow"; else if (Q.goal === "elite") { stop.objective = "rout"; stop.rule = ["ironhide", "bodyguard", "rally", "bloodprice", "duel", "laststand", "swift", "thorns"][Math.floor(Q.n / 8) % 8]; } else stop.objective = Q.goal;
        H.run.map[Q.act - 1][0][0] = stop; H.run.pos = null;
        H.enterStop(0, 0);
        if (!state?.matchSetup?.harvestRun) return { why: "no fight started, screen " + H.run.screen };
        CornPlanner.goals = Q.goals; CornPlanner.seatOverride = { P1: { level: Q.me, personality: "tactician" }, P2: { level: Q.level, personality: Q.goal === "hunt" ? "tactician" : "rusher" } };
        const hp = () => state.units.find((u) => u.owner === "P1" && u.type === "Leader")?.health ?? 0, was = hp(), t0 = performance.now(), e0 = CornPlanner.stats.fallbacks;
        let steps = 0; while (!state.winner && state.turnNumber <= 30 && steps < 5000) { v058RunBotStep(); steps++; }
        return { winner: state.winner || null, rounds: state.turnNumber, from: was, to: Math.max(0, hp()), sec: Math.round((performance.now() - t0) / 1000), odd: CornPlanner.stats.fallbacks - e0, boss: stop.boss, rule: stop.rule, last: String(state.log?.[0]?.text || state.log?.[0] || state.log?.at?.(-1) || "").slice(0, 120) };
      } finally { Math.random = real; }`);
  } catch (e) { r = { why: String(e.stack).split("\n").slice(0, 3).join(" | ") }; }
  fs.appendFileSync(out, JSON.stringify({ n, goal, leader, enemy, act, level, me, ...r }) + "\n");
}
process.exit(0);
