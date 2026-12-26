// Runs a queue of tests by itself, two games at a time at most: stops each test as soon as the answer is clear, carries what
// won into the next one, practises, learns, and never runs out before morning if the queue ends with a filler.
//   node tests/bot/ladder.cjs <queue.jsonl> <results folder> [folder to copy results to]
// One line of the queue is one of:
//   {"name":"together","try":{"together":1}}        the best bot so far with this setting, against the best bot so far. More than
//                                                   95% sure it is better: kept, and part of "@best" from then on ("keep":false: only told)
//   {"name":"normal","A":"@best","B":"normal"}      any two bots. "@best,think=3" and "@start" (the best bot when the queue began) work too
//   {"name":"practice1","practice":400}             practice games by the best bot, all Leaders, for the learner and the usage list
//   {"name":"mind8","train":["old.jsonl"],"lessons":"lessons.jsonl","env":{"SOON":1}}  learns from those files, every practice game and
//                                                   every test here, and writes <name>.json, which "try":{"brain":"@mind8"} can then use
//   {"name":"wells2","rule":"@best"}                a trial rule off and on (rule.cjs); always plays every game
//   {"name":"soak","practice":true,"until":"09:00"} the filler: practice games until then, giving way to any new line
// Settings: games 96, more 96 (extra games when a "try" is still in doubt), min 40 (before it may stop), tpm 0.15, first 0, close true
// (only match-ups of about equal Leaders), only "daemon_karzul,nereid_ondine" (just these), root (a frozen copy of the project to play from).
// Lines may be added while it runs. best.json holds the best bot. Results: <folder>/<name>.jsonl and ladder.txt.
// Safety: with little memory left it plays one game at a time, or none (this Mac has 8 GB); a stuck game is ended; it stops with
// under 3 GB of disk. It keeps the Mac awake while it runs. Make <folder>/stop to end it.
"use strict";
const fs = require("fs"), path = require("path"), { spawn, execFileSync } = require("child_process");
const { report } = require("./habits.cjs");
const [queue, dir, safe] = process.argv.slice(2), CHUNK = 2; // match-ups per process: a fresh start keeps memory low
const clock = () => new Date().toTimeString().slice(0, 5);
const say = (t) => { fs.appendFileSync(path.join(dir, "ladder.txt"), t + "\n"); console.log(t); };
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []); // a half-written line is skipped
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args) => { try { return execFileSync(cmd, args).toString(); } catch { return ""; } };
function room() { // how many games fit in memory: 2, 1 or 0
  const free = Number(/(\d+)%\s*$/.exec(run("memory_pressure", []).trim())?.[1] ?? 50), swap = Number(/free = ([\d.]+)M/.exec(run("sysctl", ["vm.swapusage"]))?.[1] ?? 1000);
  return free < 10 || swap < 250 ? 0 : free < 18 || swap < 500 ? 1 : 2;
}
const diskFree = () => { try { const s = fs.statfsSync(dir); return s.bavail * s.bsize / 1e9; } catch { return 99; } };
const cdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
// Scored by match-up (both seats together), so strong Leaders and the first turn cancel out.
function judge(rows) {
  const by = {};
  for (const x of rows) (by[x.i] ||= []).push(x);
  const s = Object.values(by).filter((p) => p.length === 2).map((p) => p.reduce((n, x) => n + (x.won ?? 0.5), 0) / 2), n = s.length;
  if (!n) return { n, mean: 0.5, se: 1, sure: 0.5, ahead: 0, behind: 0 };
  const mean = s.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1)), se = Math.max(sd, 0.12) / Math.sqrt(n);
  return { n, mean, se, sure: cdf((mean - 0.5) / se), ahead: s.filter((x) => x > 0.5).length, behind: s.filter((x) => x < 0.5).length };
}
const short = (s) => s.replace(/brain=\S*\/([^,/]*)/, "brain=$1");

// The best bot so far: {"root": folder, "set": {"brain": file, "ahead": 1, …}, "start": the settings the queue began with}.
const bestFile = path.join(dir, "best.json"), best = () => JSON.parse(fs.readFileSync(bestFile, "utf8"));
const specOf = (set) => "strategist?" + Object.entries(set).map(([k, v]) => `${k}=${k === "brain" && String(v).startsWith("@") ? path.join(dir, v.slice(1) + ".json") : v}`).join(",");
function spec(text) {
  const m = /^@(best|start)(?:,(.*))?$/.exec(text);
  if (!m) return text;
  const b = best();
  return specOf({ ...(m[1] === "best" ? b.set : b.start), ...Object.fromEntries((m[2] || "").split(",").filter(Boolean).map((p) => p.split("="))) });
}
const missing = (s) => { const f = /brain=([^,]+)/.exec(s)?.[1]; return f && !fs.existsSync(f) ? f : ""; };

function summary(t, rows, why) {
  if (t.rule) return say(`DONE ${t.name} (${why}) ${clock()}\n  bot ${short(t.rule)}\n${require("./rule.cjs").report(rows)}\nErrors ${rows.filter((x) => x.errors.length).length}, odd ${rows.reduce((n, x) => n + x.fallbacks, 0)}\n`);
  if (t.practice) return say(`DONE ${t.name} (${why}) ${clock()}\n  ${rows.length} practice games, ${rows.filter((x) => !x.won).length} without a kill, errors or odd turns ${rows.reduce((n, x) => n + (x.odd || 0), 0)}\n`);
  const j = judge(rows), w = rows.filter((x) => x.won === 1).length, l = rows.filter((x) => x.won === 0).length, h = { A: [], B: [] };
  for (const x of rows) for (const s of ["P1", "P2"]) if (x.habits?.[s]) h[(s === "P1") !== !!x.flip ? "A" : "B"].push(x.habits[s]);
  const rounds = (v) => { const y = rows.filter((x) => x.won === v); return y.length ? (y.reduce((n, x) => n + x.rounds, 0) / y.length).toFixed(0) : "-"; };
  const seat = (bot, s) => { const y = rows.filter((x) => ((bot === "A") !== !!x.flip ? "P1" : "P2") === s); return `${y.filter((x) => x.winner === s).length}/${y.length}`; };
  say(`DONE ${t.name} (${why}) ${clock()}\n  A ${short(t.A)}\n  B ${short(t.B)}\n  ${rows.length} games: A won ${w}, lost ${l}, no kill ${rows.length - w - l}; match-ups ahead ${j.ahead}, behind ${j.behind} of ${j.n}. Score ${(j.mean * 100).toFixed(1)}% ±${(j.se * 196).toFixed(1)}, ${(j.sure * 100).toFixed(1)}% sure A is better. Kills going first A ${seat("A", "P1")}, B ${seat("B", "P1")}; second A ${seat("A", "P2")}, B ${seat("B", "P2")}. Kills in round ${rounds(1)} v ${rounds(0)}. Errors ${rows.filter((x) => x.errors.length).length}, odd ${rows.reduce((n, x) => n + x.fallbacks, 0)}\n${report("  A", h.A)}\n${report("  B", h.B)}`);
  if (t.try && why !== "stopped") {
    if (t.keep !== false && j.sure > 0.95) {
      const b = best();
      b.set = { ...b.set, ...t.try }; b.root = t.root; (b.kept ||= []).push(t.name);
      fs.writeFileSync(bestFile, JSON.stringify(b, null, 1));
      say(`  KEPT ${t.name}: the best bot is now ${short(specOf(b.set))}`);
    } else say(`  ${t.keep === false ? "For information only" : "Not kept"}: ${t.name}`);
  }
  say("");
}
const copy = () => { if (!safe) return; try { fs.mkdirSync(safe, { recursive: true }); for (const f of fs.readdirSync(dir)) if (/\.(jsonl|json|txt)$/.test(f)) fs.copyFileSync(path.join(dir, f), path.join(safe, f)); } catch (e) { console.log("copy failed: " + e.message); } };

(async () => {
  const done = new Set((fs.existsSync(path.join(dir, "ladder.txt")) ? fs.readFileSync(path.join(dir, "ladder.txt"), "utf8") : "").split("\n").map((l) => /^DONE (\S+)/.exec(l)?.[1]).filter(Boolean));
  const stopped = () => fs.existsSync(path.join(dir, "stop")) || diskFree() < 3;
  const next = () => { const open = read(queue).filter((x) => x.name && !done.has(x.name)); return open.find((x) => !x.until) || open[0]; };
  try { spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {}
  const errors = () => fs.openSync(path.join(dir, "errors.txt"), "a"), started = Date.now();
  const busy = new Set();
  const start = (args, at, root, env = {}, file) => { const p = spawn("nice", ["-n", "5", process.execPath, ...args], { stdio: ["ignore", "ignore", errors()], env: { ...process.env, ...env }, cwd: root });
    p.at = at; p.from = Date.now(); p.size = file && fs.existsSync(file) ? fs.statSync(file).size : 0; busy.add(p); p.on("exit", (code) => { busy.delete(p); p.code = code; }); return p; };
  process.on("SIGTERM", () => { for (const p of busy) p.kill(); process.exit(143); });

  for (let t; !stopped() && (t = next()); ) {
    t = { ...t }; t.root ||= fs.existsSync(bestFile) ? best().root : path.resolve(__dirname, "../..");
    const file = path.join(dir, t.name + ".jsonl"), T = (f) => path.join(t.root, "tests/bot", f);

    // Learn from what has been played.
    if (t.train) {
      say(`START ${t.name} ${clock()}: learning`);
      const files = [...t.train, ...fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl") && f !== path.basename(queue)).map((f) => path.join(dir, f))].filter((f) => fs.existsSync(f) && read(f).some((x) => x.seen?.length || x.learn?.seen?.length));
      const out = path.join(dir, t.name + ".json"), res = await new Promise((r) => { let s = ""; const p = spawn(process.execPath, [T("learn/train.cjs"), files.join(","), out, ...(t.lessons ? [t.lessons] : [])], { cwd: t.root, env: { ...process.env, ...Object.fromEntries(Object.entries(t.env || {}).map(([k, v]) => [k, String(v)])) } }); const late = setTimeout(() => p.kill(), 25 * 60e3);
        p.stdout.on("data", (d) => (s += d)); p.stderr.on("data", (d) => (s += d)); p.on("exit", (code) => { clearTimeout(late); r({ code, s }); }); });
      const exam = t.lessons && fs.existsSync(out) ? run(process.execPath, [T("learn/lessons.cjs"), "exam", t.lessons, out]) : "";
      say(`DONE ${t.name} (${fs.existsSync(out) ? "learned" : "FAILED"}) ${clock()}\n  from ${files.length} files\n${(res.s.trim().split("\n").slice(-12).join("\n") + "\n" + exam).split("\n").map((l) => "  " + l.slice(0, 220)).join("\n")}\n`);
      done.add(t.name); copy(); continue;
    }

    if (t.try) { t.A = specOf({ ...best().set, ...t.try }); t.B = spec("@best"); }
    for (const k of ["A", "B", "rule"]) if (t[k]) t[k] = spec(t[k]);
    if (t.practice) t.A = spec("@best");
    const gone = [t.A, t.B, t.rule].filter(Boolean).map(missing).find(Boolean);
    if (gone) { say(`DONE ${t.name} (skipped: no ${path.basename(gone)}) ${clock()}\n`); done.add(t.name); continue; }

    const forever = !!t.until, min = t.min || 40, first = t.first || 0, CH = t.practice ? 5 : CHUNK;
    const end = forever ? (() => { const d = new Date(started), [h, m] = t.until.split(":"); d.setHours(h, m, 0, 0); if (d <= started) d.setDate(d.getDate() + 1); return d.getTime(); })() : Infinity;
    let pairs = t.practice ? (forever ? 1e6 : t.practice) : Math.ceil((t.games || 96) / 2), extended = false, fails = 0, over = false;
    const have = new Set(read(file).map((x) => x.i ?? x.n)), todo = [];
    for (let i = first; i < first + Math.min(pairs, 5000); i += CH) if (!have.has(i)) todo.push(i);
    say(`START ${t.name} ${clock()}: ${t.practice ? "practice by " + short(t.A) : t.rule ? "trial rule off v on, " + short(t.rule) : short(t.A) + " v " + short(t.B)}, ${forever ? "until " + t.until + " or a new test" : "up to " + (t.practice ? pairs : pairs * 2) + " games"}${have.size ? `, ${read(file).length} played before` : ""}`);
    let why = "all played";
    for (;;) {
      const rows = t.practice ? [] : read(file), j = judge(rows), n = j.n * 2;
      if (t.rule || t.practice) { /* no early end */ } else if (n >= min && j.sure > 0.99) why = "clearly better"; else if (n >= min && j.sure < 0.1) why = "not better";
      if (forever && (Date.now() > end || next()?.name !== t.name)) { why = "all played"; over = true; }
      if (why !== "all played" || over || stopped()) { if (stopped()) why = "stopped"; for (const p of busy) p.kill(); break; }
      if (!todo.length && !busy.size) {
        if (t.try && !extended && (t.more ?? 96) > 0 && j.sure > 0.7 && j.sure <= 0.95) { // still in doubt: play on
          extended = true; const from = first + pairs; pairs += Math.ceil((t.more ?? 96) / 2);
          for (let i = from; i < first + pairs; i += CH) if (!have.has(i)) todo.push(i);
          say(`  ${t.name}: ${(j.sure * 100).toFixed(0)}% sure after ${n} games, playing more`);
        } else break;
      }
      for (const p of busy) if (Date.now() - p.from > 60 * 60e3) { p.kill("SIGKILL"); say(`  ${t.name}: a game took over an hour and was ended`); }
      const fit = room();
      if (busy.size && fit === 0 && busy.size > 1) { const p = [...busy].pop(); p.kill(); todo.unshift(p.at); say("  low on memory: one game at a time for now"); }
      while (todo.length && busy.size < fit && fails < 6) {
        const at = todo.shift(), count = String(Math.min(CH, first + pairs - at)), tpm = String(t.tpm || 0.15);
        const args = t.practice ? [T("learn/play.cjs"), file, count, String(at), "0.25", t.A] : t.rule ? [T("rule.cjs"), count, t.rule, "40", tpm, String(at), file] : [T("games.cjs"), count, t.A, t.B, "40", tpm, String(at), file];
        const p = start(args, at, t.root, { CLOSE: t.close === false ? "" : "1", ONLY: t.only || "" }, file);
        p.on("exit", (code) => { fails = code ? fails + 1 : 0; });
      }
      if (fails >= 6) { say(`  ${t.name}: games keep failing, see errors.txt`); why = "FAILED"; break; }
      await wait(5000);
    }
    for (let i = 0; i < 20 && busy.size; i++) await wait(250); // let the last ones go before new ones start
    if (over && Date.now() < end) { say(`  ${t.name}: ${read(file).length} games so far, making way for a new test`); copy(); continue; }
    summary(t, read(file), why); copy();
    if (why === "stopped") break;
    done.add(t.name);
  }
  say(`END ${clock()}${diskFree() < 3 ? " (under 3 GB of disk left)" : ""}`); copy();
  process.exit(0);
})();
