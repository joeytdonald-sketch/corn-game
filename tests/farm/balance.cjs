// Balance sims with the Strategist bot on both sides, without a browser. All 60 match-ups between Leaders of different
// factions, each played twice per set with the same decks, map and seed and the Leaders swapping seats: 120 games a set.
// Only a Leader kill is a win; a game that reaches the round cap is a draw.
//   node tests/farm/balance.cjs run <config.json>      plays what is missing, 2 games at a time at most; safe to stop and restart
//   node tests/farm/balance.cjs report <results.jsonl>
//   node tests/farm/balance.cjs list <config.json>     shows the plan, plays nothing
// Config: {"root": "<folder with the bot and tests/bot>", "bot": "strategist", "out": "<results.jsonl>",
//   "sets": 2, "cap": 40, "tpm": 0.6, "preset": "balanced", "stop": "2026-12-27T08:00", "leaders": [only match-ups with one of these]}
// "root" must not change during a run: use a frozen copy or a clean worktree. Make <out>.stop to end after the current games.
"use strict";
const fs = require("fs"), path = require("path"), { spawn, execFileSync } = require("child_process");
const LEADERS = ["daemon_karzul", "daemon_malgrith", "elphin_nyxa", "elphin_oakheart", "humanum_darius", "humanum_seraphine", "nereid_leader", "nereid_ondine", "sylph_voltaris", "sylph_zephyra", "dune_sehkara", "dune_yusef"];
const NAMES = { nereid_leader: "thalassa" }, name = (l) => NAMES[l] || l.split("_")[1], faction = (l) => l.split("_")[0];
const [mode, file, one] = process.argv.slice(2);
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

function plan(c) {
  const pairs = [], games = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (faction(LEADERS[i]) !== faction(LEADERS[j])) pairs.push([LEADERS[i], LEADERS[j]]);
  // Spread the match-ups out, so a run that is cut short still covers every Leader about equally.
  const order = pairs.map((p, i) => [p, (i * 23) % pairs.length]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  for (let s = 0; s < (c.sets || 1); s++) for (const [a, b] of order) {
    if (c.leaders && !c.leaders.includes(a) && !c.leaders.includes(b)) continue;
    const seed = `balance-${s}-${a}-${b}`;
    games.push([{ id: seed + "-1", seed, l1: a, l2: b }, { id: seed + "-2", seed, l1: b, l2: a }]);
  }
  return games;
}

// One match-up in its own process, so memory is freed afterwards.
function play(c, pair) {
  const { game, load } = require(path.join(c.root, "tests/bot/scene.cjs"));
  const g = game(), level = load(g, c.bot || "strategist"), have = new Set(read(c.out).map((x) => x.id));
  g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = " + Number(c.tpm ?? 0.6));
  for (const m of pair) {
    if (have.has(m.id)) continue;
    g.ctx.Q = { ...m, level, cap: c.cap ?? 40, preset: c.preset || "balanced" };
    const r = g.json(`T.start(Q.l1, Q.l2, Q.seed, Q.preset); T.bots(Q.level, Q.level); const t0 = performance.now(), e0 = CornPlanner.stats.fallbacks; let steps = 0;
      while (!state.winner && state.turnNumber <= Q.cap && steps < 8000) { v058RunBotStep(); steps++; }
      const lead = T.leader, dead = (p) => !lead(p) || lead(p).alive === false || lead(p).health <= 0;
      return { winner: state.winner || null, kill: !!state.winner && dead(state.winner === "P1" ? "P2" : "P1"), rounds: state.turnNumber, steps, version: window.CORN_GAME_VERSION,
        fallbacks: CornPlanner.stats.fallbacks - e0, errors: state.fullLog.filter((x) => /planner error/.test(x)).slice(0, 2), sec: Math.round((performance.now() - t0) / 1000) }`);
    fs.appendFileSync(c.out, JSON.stringify({ ...m, bot: c.bot || "strategist", tpm: c.tpm ?? 0.6, preset: c.preset || "balanced", ...r }) + "\n");
  }
}

const sh = (cmd, args) => { try { return execFileSync(cmd, args).toString(); } catch { return ""; } };
function room() { // how many games fit in memory: 2, 1 or 0
  const free = Number(/(\d+)%\s*$/.exec(sh("memory_pressure", []).trim())?.[1] ?? 0), swap = Number(/free = ([\d.]+)M/.exec(sh("sysctl", ["vm.swapusage"]))?.[1] ?? 0);
  return free < 12 || swap < 250 ? 0 : free < 20 || swap < 500 ? 1 : 2;
}
async function run(c) {
  const others = sh("pgrep", ["-fl", "tests/bot/(games|rule|ladder|duel|learn/play)|run_base.py|balance.cjs run"]).split("\n").filter((l) => l && !l.startsWith(process.pid + " ") && !/^\d+ \S*(zsh|bash|sh) /.test(l));
  if (others.length) { console.log("Other sims are running (2 at most on this Mac), so nothing was started:\n" + others.map((l) => l.slice(0, 160)).join("\n")); process.exit(1); }
  const done = () => new Set(read(c.out).map((x) => x.id)), have = done(), log = (t) => console.log(new Date().toTimeString().slice(0, 5), t);
  const todo = plan(c).filter((p) => p.some((m) => !have.has(m.id))), busy = new Set(), tries = {}, end = c.stop ? new Date(c.stop).getTime() : Infinity;
  if (Number.isNaN(end)) throw new Error("bad stop time " + c.stop);
  const halt = () => Date.now() > end || fs.existsSync(c.out + ".stop");
  log(`${have.size} games saved, ${todo.length} match-ups to play`);
  while (busy.size || (todo.length && !halt())) {
    const fit = room();
    if (fit === 0 && busy.size > 1) { const p = [...busy].pop(); log("low on memory: stopping one game, it will be played again"); p.cut = true; p.kill(); busy.delete(p); }
    while (todo.length && busy.size < fit && !halt()) {
      const pair = todo.shift(), p = spawn("nice", ["-n", "5", process.execPath, __filename, "one", file, JSON.stringify(pair)], { stdio: ["ignore", "ignore", "inherit"] });
      busy.add(p);
      p.on("exit", (code) => { busy.delete(p); if (p.cut) return todo.unshift(pair);
        const key = pair[0].seed; if (code !== 0) { tries[key] = (tries[key] || 0) + 1; log(`${key} failed (${code})`); if (tries[key] < 2) todo.push(pair); } else log(`${key} done, ${done().size} games saved`); });
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  log(todo.length ? `stopped with ${todo.length} match-ups left` : "all played");
  console.log(report(read(c.out)));
}

function report(rows) {
  rows = [...new Map(rows.map((x) => [x.id, x])).values()];
  const res = (x, seat) => (!x.kill ? "D" : x.winner === seat ? "W" : "L"), S = {}, F = {}, M = {}, out = [];
  const add = (o, k, r) => ((o[k] ||= { W: 0, L: 0, D: 0 })[r]++), n = (s) => s.W + s.L + s.D, pct = (s) => 100 * (s.W + s.D / 2) / n(s);
  for (const x of rows) for (const [seat, me, foe] of [["P1", x.l1, x.l2], ["P2", x.l2, x.l1]]) {
    const r = res(x, seat); add(S, me, r); add(S, me + seat, r); add(F, faction(me), r); add(M, faction(me) + ">" + faction(foe), r);
  }
  const kills = rows.filter((x) => x.kill), line = (s) => `${n(s)} | ${s.W}-${s.L}-${s.D} | ${pct(s).toFixed(0)}% ±${(196 * Math.sqrt(((s.W + s.D / 4) / n(s) - (pct(s) / 100) ** 2) / n(s))).toFixed(0)}`, seat = (s) => (s ? pct(s).toFixed(0) + "%" : "-");
  out.push(`${rows.length} games, ${kills.length} Leader kills, ${rows.length - kills.length} draws. Player 1 made ${kills.filter((x) => x.winner === "P1").length} of the kills. Average kill in round ${kills.length ? (kills.reduce((a, x) => a + x.rounds, 0) / kills.length).toFixed(1) : "-"}. Errors ${rows.filter((x) => x.errors?.length).length}, fallbacks ${rows.reduce((a, x) => a + (x.fallbacks || 0), 0)}.`);
  const mixed = ["bot", "tpm", "preset", "version"].filter((k) => new Set(rows.map((x) => x[k])).size > 1); if (mixed.length) out.push("WARNING: these results mix different values of " + mixed.join(", "));
  out.push("\n| Leader | Games | W-L-D | Score | First | Second |\n|---|---|---|---|---|---|");
  for (const l of LEADERS.filter((l) => S[l]).sort((a, b) => pct(S[b]) - pct(S[a]))) out.push(`| ${name(l)} | ${line(S[l])} | ${seat(S[l + "P1"])} | ${seat(S[l + "P2"])} |`);
  const fs_ = Object.keys(F).sort((a, b) => pct(F[b]) - pct(F[a]));
  out.push("\n| Faction | Games | W-L-D | Score |\n|---|---|---|---|"); for (const f of fs_) out.push(`| ${f} | ${line(F[f])} |`);
  out.push(`\n| W-L-D | ${fs_.join(" | ")} |\n|---|${fs_.map(() => "---|").join("")}`); for (const f of fs_) out.push(`| ${f} | ${fs_.map((o) => { const s = M[f + ">" + o]; return s ? `${s.W}-${s.L}-${s.D}` : "-"; }).join(" | ")} |`);
  return out.join("\n");
}

if (mode === "report") console.log(report(read(file)));
else {
  const c = JSON.parse(fs.readFileSync(file, "utf8"));
  if (mode === "one") { play(c, JSON.parse(one)); process.exit(0); }
  else if (mode === "list") { const p = plan(c), count = {}; for (const g of p.flat()) for (const l of [g.l1, g.l2]) count[name(l)] = (count[name(l)] || 0) + 1; console.log(`${p.flat().length} games, ${read(c.out).length} saved`, count); }
  else if (mode === "run") run(c); else throw new Error("run, report or list");
}
