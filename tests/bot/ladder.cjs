// Runs A/B tests one after the other, two games at a time at most, and stops each as soon as the answer is clear.
//   node tests/bot/ladder.cjs <queue.jsonl> <results folder>
// Each line of the queue is a test: {"name":"wells","A":"strategist?brain=new.json","B":"strategist?brain=old.json"}
//   only "daemon_karzul,nereid_ondine": just match-ups between these Leaders
//   more settings: games 96 (at most), min 40 (before it may stop), tpm 0.15, first 0 (match-up), close true (only match-ups
//   of about equal Leaders), root (a frozen copy of the project to play from). Lines may be added while it runs.
//   {"name":"wells2","rule":"strategist?brain=mind.json"} plays a trial rule off and on instead (rule.cjs); it always plays every game. Results and habits go to <folder>/<name>.jsonl and <folder>/ladder.txt.
// Memory: with little left it plays one game at a time, and waits when it gets worse (this Mac has 8 GB). Make <folder>/stop to end it.
"use strict";
const fs = require("fs"), path = require("path"), { spawn, execFileSync } = require("child_process");
const { report } = require("./habits.cjs");
const [queue, dir] = process.argv.slice(2), CHUNK = 2; // match-ups per process: a fresh start keeps memory low
const say = (t) => { fs.appendFileSync(path.join(dir, "ladder.txt"), t + "\n"); console.log(t); };
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args) => { try { return execFileSync(cmd, args).toString(); } catch { return ""; } };
function room() { // how many games fit in memory: 2, 1 or 0
  const free = Number(/(\d+)%\s*$/.exec(run("memory_pressure", []).trim())?.[1] ?? 50), swap = Number(/free = ([\d.]+)M/.exec(run("sysctl", ["vm.swapusage"]))?.[1] ?? 1000);
  return free < 10 || swap < 250 ? 0 : free < 18 || swap < 500 ? 1 : 2;
}
const cdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
// Scored by match-up (both seats together), so strong Leaders and the first turn cancel out.
function judge(rows) {
  const by = {};
  for (const x of rows) (by[x.i] ||= []).push(x);
  const s = Object.values(by).filter((p) => p.length === 2).map((p) => p.reduce((n, x) => n + (x.won ?? 0.5), 0) / 2), n = s.length;
  if (!n) return { n, mean: 0.5, se: 1, sure: 0.5 };
  const mean = s.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1)), se = Math.max(sd, 0.12) / Math.sqrt(n);
  return { n, mean, se, sure: cdf((mean - 0.5) / se), ahead: s.filter((x) => x > 0.5).length, behind: s.filter((x) => x < 0.5).length };
}
const short = (s) => s.replace(/brain=\S*\/([^,/]*)/, "brain=$1");
function summary(t, rows, why) {
  if (t.rule) return say(`DONE ${t.name} (${why}) ${new Date().toTimeString().slice(0, 5)}\n  bot ${short(t.rule)}\n${require("./rule.cjs").report(rows)}\nErrors ${rows.filter((x) => x.errors.length).length}, odd ${rows.reduce((n, x) => n + x.fallbacks, 0)}\n`);
  const j = judge(rows), w = rows.filter((x) => x.won === 1).length, l = rows.filter((x) => x.won === 0).length, h = { A: [], B: [] };
  for (const x of rows) for (const s of ["P1", "P2"]) if (x.habits?.[s]) h[(s === "P1") !== !!x.flip ? "A" : "B"].push(x.habits[s]);
  const rounds = (v) => { const y = rows.filter((x) => x.won === v); return y.length ? (y.reduce((n, x) => n + x.rounds, 0) / y.length).toFixed(0) : "-"; };
  say(`DONE ${t.name} (${why}) ${new Date().toTimeString().slice(0, 5)}\n  A ${short(t.A)}\n  B ${short(t.B)}\n  ${rows.length} games: A won ${w}, lost ${l}, no kill ${rows.length - w - l}; match-ups ahead ${j.ahead}, behind ${j.behind} of ${j.n}. Score ${(j.mean * 100).toFixed(1)}% ±${(j.se * 196).toFixed(1)}, ${(j.sure * 100).toFixed(1)}% sure A is better. Kills in round ${rounds(1)} v ${rounds(0)}. Errors ${rows.filter((x) => x.errors.length).length}, odd ${rows.reduce((n, x) => n + x.fallbacks, 0)}\n${report("  A", h.A)}\n${report("  B", h.B)}\n`);
}
(async () => {
  const done = new Set((fs.existsSync(path.join(dir, "ladder.txt")) ? fs.readFileSync(path.join(dir, "ladder.txt"), "utf8") : "").split("\n").map((l) => /^DONE (\S+)/.exec(l)?.[1]).filter(Boolean));
  const stopped = () => fs.existsSync(path.join(dir, "stop"));
  for (let t; !stopped() && (t = read(queue).find((x) => !done.has(x.name))); done.add(t.name)) {
    const file = path.join(dir, t.name + ".jsonl"), pairs = Math.ceil((t.games || 96) / 2), min = t.min || 40, first = t.first || 0, root = t.root || path.resolve(__dirname, "../..");
    const have = new Set(read(file).map((x) => x.i)), todo = [];
    for (let i = first; i < first + pairs; i += CHUNK) if (!have.has(i)) todo.push(i);
    say(`START ${t.name} ${new Date().toTimeString().slice(0, 5)}: ${t.rule ? "trial rule off v on, " + short(t.rule) : short(t.A) + " v " + short(t.B)}, up to ${pairs * 2} games${have.size ? `, ${read(file).length} played before` : ""}`);
    const busy = new Set();
    let why = "all played";
    for (;;) {
      const j = judge(read(file)), n = j.n * 2;
      if (t.rule) { /* no early end */ } else if (n >= min && j.sure > 0.99) why = "clearly better"; else if (n >= min && j.sure < 0.1) why = "not better";
      if (why !== "all played" || stopped()) { for (const p of busy) p.kill(); if (stopped()) why = "stopped"; break; }
      if (!todo.length && !busy.size) break;
      const fit = room();
      if (busy.size && fit === 0 && busy.size > 1) { const p = [...busy].pop(); p.kill(); todo.unshift(p.at); say("  low on memory: one game at a time for now"); }
      while (todo.length && busy.size < fit) {
        const at = todo.shift(), p = spawn("nice", ["-n", "5", process.execPath, path.join(root, t.rule ? "tests/bot/rule.cjs" : "tests/bot/games.cjs"), String(Math.min(CHUNK, first + pairs - at)), ...(t.rule ? [t.rule] : [t.A, t.B]), "40", String(t.tpm || 0.15), String(at), file], { stdio: ["ignore", "ignore", fs.openSync(path.join(dir, "errors.txt"), "a")], env: { ...process.env, CLOSE: t.close === false ? "" : "1", ...(t.only ? { ONLY: t.only } : {}) }, cwd: root });
        p.at = at; busy.add(p); p.on("exit", () => busy.delete(p));
      }
      await wait(5000);
    }
    await wait(500);
    summary(t, read(file), why);
    if (why === "stopped") break;
  }
  say("END " + new Date().toTimeString().slice(0, 5));
})();
