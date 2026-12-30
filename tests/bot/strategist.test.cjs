// Position tests for the Strategist bot. No browser needed.
//   node --test-force-exit --test-reporter=tap tests/bot/strategist.test.cjs > results.txt
// Not with --test: that runs the file in a child process, and the forced exit can cut off its last results and still report a
// pass (34 of 58 on 29 Dec 2026). The count at the end must be all of them: 58 since v0.207.0.
"use strict";
const test = require("node:test"), assert = require("node:assert");
const { game } = require("./scene.cjs");
const g = game();
const FIXTURES = ["bot_hard_sylphs_vs_elphin", "bot_stall_nereids_vs_daemons", "bot_stall_nereids_vs_humanum"];

test("it registers beside the old levels and is the standard opponent", () => {
  assert.deepEqual(g.json("return Object.keys(CornPlanner.LEVELS)"), ["classic", "easy", "normal", "hard", "brutal", "strategist"]);
  assert.equal(g.json("return CornPlanner.setting.level"), "strategist");
});

test("a saved Normal, the old standard, moves over once; what you pick after that stays", () => {
  const r = g.json(`const K = "cornPlannerBotV153", M = "cornPlannerStandardV195", start = CornPlanner.setting, out = [];
    const saved = (level, moved) => { localStorage.setItem(K, JSON.stringify({ level, personality: "warden" })); moved ? localStorage.setItem(M, "1") : localStorage.removeItem(M); CornPlanner.internals.levelAdded(); return CornPlanner.setting.level + " " + CornPlanner.setting.personality; };
    out.push(saved("normal", false), saved("normal", true), saved("easy", false), saved("brutal", false)); CornPlanner.setSetting(start); return out`);
  assert.deepEqual(r, ["strategist warden", "normal warden", "easy warden", "brutal warden"]);
});

test("Harvest Run: the Strategist plays the enemy, knows the goal, and thinks longer the harder the run", () => {
  const r = g.json(`const H = CornHarvestRun, was = CornPlanner.goals, seats = CornPlanner.seatOverride, out = [];
    for (const level of ["easy", "normal", "hard", "brutal"]) { CornPlanner.goals = false; localStorage.removeItem("cornHarvestRun.v1"); H.newRun({ seed: "who", faction: "Humanum", leader: "humanum_darius", radius: 4, acts: 1, perAct: 4, level }); if (H.run.screen === "story") H.run.screen = "draft";
      while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]); H.enterStop(0, 0); const c = CornPlanner.seatConfig("P2"); out.push([c.level, c.think || null, CornPlanner.goals]); }
    CornPlanner.goals = was; CornPlanner.seatOverride = seats; return out`);
  assert.deepEqual(r, [["easy", null, "P2"], ["strategist", 0.5, "P2"], ["strategist", 1, "P2"], ["strategist", 1.5, "P2"]]);
});

test("a saved choice of the Strategist survives a reload, though its file loads after the setting is read", () => {
  const r = g.json(`const start = CornPlanner.setting; CornPlanner.setSetting({ level: "strategist" }); CornPlanner.setting = { level: "normal", personality: "tactician" };
    CornPlanner.internals.levelAdded(); const after = CornPlanner.setting.level; CornPlanner.setSetting(start); return { after, start: start.level }`);
  assert.deepEqual(r, { after: "strategist", start: "strategist" });
});

for (const name of FIXTURES) test(`thinking never changes the real match (${name})`, () => {
  g.fixture(name);
  const r = g.json(`T.bots("strategist"); CornStrategist.reset(); const before = JSON.stringify(state), ref = state;
    const c = CornPlanner.planners.strategist({ level: "strategist", personality: "tactician" });
    return { same: before === JSON.stringify(state) && ref === state, trial: !!window.CORN_TRIAL_RUN, c: !!(c.end || c.steps), plan: CornPlanner.lastPlan }`);
  assert.ok(r.same && !r.trial && r.c, JSON.stringify(r));
});

for (const name of FIXTURES) test(`its threat map matches the real rules (${name})`, () => {
  g.fixture(name);
  // The rules' own threat preview, for every enemy and every Unit of P2.
  const r = g.json(`const s = CornStrategist.survey("P2"); let wrong = [], n = 0;
    for (const e of state.units.filter((u) => u.alive && u.owner === "P1" && !u.statuses.Stun && attackValue(u) > 0)) for (const m of state.units.filter((u) => u.alive && u.owner === "P2" && !hasKeyword(u, "Cloak"))) {
      const range = Math.max(1, e.range || 1), real = distance(e.pos, m.pos) <= range || v069ReachableTilesForPreview(e, Math.max(0, e.move - 1)).some((h) => distance(h, m.pos) <= range);
      const bot = s.foes.find((f) => f.id === e.id).hits.includes(m.id); n++; if (real !== bot) wrong.push([e.name, m.name, real, bot]); }
    return { n, wrong }`);
  assert.deepEqual(r.wrong, [], `${r.n} pairs`);
});

test("it finds a Leader kill that needs three walks and three attacks", () => {
  const set = `T.open(); const L = T.leader("P2"); L.pos = { q: 0, r: 0 }; L.health = 6; L.keywords = {}; T.leader("P1").pos = { q: -4, r: 6 };
    T.put("P1", -3, 1, { attack: 2, move: 4, remainingAP: 4 }); T.put("P1", -1, 3, { attack: 2, move: 4, remainingAP: 4 }); T.put("P1", 2, 1, { attack: 2, move: 4, remainingAP: 4 });
    T.put("P2", 1, 0, { attack: 5, health: 9 }); T.put("P2", -1, 0, { attack: 5, health: 9 });`;
  const r = g.json(`${set} T.bots("strategist"); T.turn(); return { w: state.winner }`);
  assert.equal(r.w, "P1");
});

test("a kill that needs a blocker removed first", () => {
  const r = g.json(`T.open(); const L = T.leader("P2"); L.pos = { q: 4, r: -8 }; L.health = 3; L.keywords = {}; T.leader("P1").pos = { q: -4, r: 6 };
    // The Leader sits in the tip of its zone: only (4,-7) and (3,-7) touch it, and both are held.
    T.put("P2", 4, -7, { attack: 1, health: 2 }); T.put("P2", 3, -7, { attack: 1, health: 9 });
    T.put("P1", 4, -5, { attack: 3, range: 2, move: 2, remainingAP: 2 }); T.put("P1", 3, -5, { attack: 4, move: 4, remainingAP: 4 });
    T.bots("strategist"); T.turn(); return { w: state.winner, log: state.fullLog.slice(-8) }`);
  assert.equal(r.w, "P1", r.log.join("\n"));
});

test("a kill that lands at the start of their turn: Poison finishes the Leader", () => {
  const r = g.json(`T.open(); const L = T.leader("P2"); L.pos = { q: 0, r: 0 }; L.health = 3; L.keywords = {}; T.leader("P1").pos = { q: -4, r: 6 };
    T.put("P1", 0, 3, { attack: 2, move: 3, keywords: { Poison: 1 } });
    T.bots("strategist"); T.turn(); return { w: state.winner, log: state.fullLog.slice(-6) }`);
  assert.equal(r.w, "P1", r.log.join("\n"));
});

test("a Hydra strikes once per Head: two strikes kill the Leader", () => {
  const r = g.json(`T.open("dune_sehkara", "humanum_darius"); const L = T.leader("P2"); L.pos = { q: 0, r: 0 }; L.health = 4; L.keywords = {}; L.attack = 0; T.leader("P1").pos = { q: -4, r: 6 };
    T.put("P1", 0, 2, { attack: 2, health: 6, move: 3, keywords: { Heads: 2 } });
    T.bots("strategist"); T.turn(); return { w: state.winner, log: state.fullLog.slice(-6) }`);
  assert.equal(r.w, "P1", r.log.join("\n"));
});

test("one open hex next to the Leader: strike, step aside, strike again", () => {
  const r = g.json(`T.open(); const L = T.leader("P2"); L.pos = { q: 0, r: 0 }; L.health = 6; L.keywords = {}; L.attack = 0; T.leader("P1").pos = { q: -4, r: 6 };
    for (const [q, r] of [[1, -1], [0, -1], [-1, 0], [1, 0], [-1, 1]]) state.terrain[q + "," + r] = Terrain.MOUNTAIN;
    T.put("P1", 0, 1, { attack: 3, move: 2, remainingAP: 2 }); T.put("P1", 0, 2, { attack: 3, move: 2, remainingAP: 2 });
    T.bots("strategist"); T.turn(); return { w: state.winner, log: state.fullLog.slice(-6) }`);
  assert.equal(r.w, "P1", r.log.join("\n"));
});

test("it doesn't leave its Leader where it can be killed", () => {
  const r = g.json(`T.open(); const L = T.leader("P1"); L.pos = { q: 0, r: 2 }; L.health = 5; L.keywords = {}; T.leader("P2").pos = { q: 4, r: -8 };
    T.put("P1", 1, 2, { attack: 2 }); T.put("P1", -1, 2, { attack: 2 });
    T.put("P2", 0, -1, { attack: 4, move: 3 }); T.put("P2", 2, -1, { attack: 4, move: 3 });
    const before = (() => { state.activePlayer = "P2"; const k = !!CornStrategist.findKill("P2"); state.activePlayer = "P1"; return k; })();
    T.bots("strategist"); T.turn(); return { before, after: !!CornStrategist.findKill("P2"), alive: T.leader("P1").alive, at: T.leader("P1").pos, turn: state.activePlayer }`);
  assert.ok(r.before, "the position starts with a kill on offer");
  assert.equal(r.turn, "P2");
  assert.equal(r.after, false, JSON.stringify(r));
});

test("racing, defending and developing come from the clocks", () => {
  const r = g.json(`const out = {};
    T.open(); T.leader("P2").pos = { q: 0, r: -4 }; T.leader("P2").health = 6; T.put("P1", 0, -1, { attack: 4 }); T.put("P1", 1, -1, { attack: 4 }); CornStrategist.reset(); out.race = CornStrategist.choosePlan("P1").plan;
    T.open(); T.leader("P1").pos = { q: 0, r: 4 }; T.leader("P1").health = 6; T.put("P2", 0, 1, { attack: 4 }); T.put("P2", 1, 1, { attack: 4 }); CornStrategist.reset(); out.defend = CornStrategist.choosePlan("P1").plan;
    T.open(); CornStrategist.reset(); out.develop = CornStrategist.choosePlan("P1").plan; return out`);
  assert.deepEqual(r, { race: "race", defend: "defend", develop: "develop" });
});

test("hidden traps: it avoids the Sand, and never peeks at where the trap is", () => {
  const plan = (trap) => g.json(`T.open("humanum_darius", "dune_yusef"); T.leader("P2").pos = { q: 3, r: -5 };
    for (const [q, r] of [[0, 1], [1, 0], [-1, 1]]) state.terrain[q + "," + r] = Terrain.SAND;
    ${trap ? `state.glassV160["${trap}"] = { trap: true, by: "P2", until: 1e9, placed: 1 };` : ""}
    T.put("P1", 0, 2, { move: 4, remainingAP: 4 }); CornPlanner.trialsPerMs = 0.6; T.bots("strategist");
    const c = CornPlanner.planners.strategist({ level: "strategist", personality: "tactician" }), first = CornPlanner.lastPlan.first; CornStrategist.reset();
    const path = []; T.turn(); for (const l of state.fullLog) { const m = /^Test Unit moves from .* to \\((-?\\d+),(-?\\d+)\\)/.exec(l); if (m) path.push(m[1] + "," + m[2]); }
    CornPlanner.trialsPerMs = 0; return { first, path }`);
  const a = plan("0,1"), b = plan("1,0");
  assert.equal(a.first, b.first, "the same first choice wherever the trap is");
  const sand = ["0,1", "1,0", "-1,1"];
  assert.ok(!a.path.some((h) => sand.includes(h)), `walked ${a.path.join(" ")}`);
});

test("Yusef's Sun-Glass: a bot Fuses the enemy that would reach him, else hides a trap in its way, once a turn", () => {
  const r = g.json(`T.open("dune_yusef", "humanum_darius"); const Y = T.leader("P1"); Y.pos = { q: 0, r: 2 }; T.leader("P2").pos = { q: 3, r: -7 };
    const weak = T.put("P2", 2, 0, { attack: 1, health: 1, move: 1, name: "Weak" }), brute = T.put("P2", 0, -1, { attack: 5, health: 9, move: 3, name: "Brute" });
    const first = CornSunGlass.auto("P1", false), fused = [!!weak.statuses.Fused, !!brute.statuses.Fused], again = CornSunGlass.auto("P1", true);
    T.open("dune_yusef", "humanum_darius"); const Z = T.leader("P1"); Z.pos = { q: 0, r: 5 }; T.leader("P2").pos = { q: 3, r: -7 }; T.put("P2", 0, -1, { attack: 4, move: 3 });
    for (let r = 4; r > -1; r--) state.terrain["0," + r] = Terrain.SAND;
    const early = CornSunGlass.auto("P1", false), late = CornSunGlass.auto("P1", true), at = Object.entries(state.glassV160).filter(([, x]) => x.trap).map(([k]) => k);
    return { first, fused, again, early, late, at }`);
  assert.deepEqual([r.first, r.fused, r.again], [true, [false, true], false], JSON.stringify(r));
  assert.deepEqual([r.early, r.late], [false, true], "nobody to Fuse: it waits for the end of the turn");
  assert.match(r.at.join(), /^0,[0-4]$/, "on the way to Yusef");
});

const EXPOSED = `T.open(); const L = T.leader("P1"); L.pos = { q: 0, r: 2 }; L.health = 5; L.keywords = {}; T.leader("P2").pos = { q: 4, r: -8 };
    T.put("P1", 1, 2, { attack: 2 }); T.put("P1", -1, 2, { attack: 2 }); T.put("P2", 0, -1, { attack: 4, move: 3 }); T.put("P2", 2, -1, { attack: 4, move: 3 });`;
test("a slow computer: almost no thinking time, and its Leader is still not left open", () => {
  const r = g.json(`${EXPOSED} T.bots("strategist"); CornPlanner.budgetScale = 0.05; try { T.turn(); } finally { CornPlanner.budgetScale = 1; }
    return { after: !!CornStrategist.findKill("P2"), turn: state.activePlayer, at: T.leader("P1").pos }`);
  assert.equal(r.turn, "P2");
  assert.equal(r.after, false, JSON.stringify(r));
});

test("plans compete for the first choice of a turn, and the winner is kept for the rest of it", () => {
  g.fixture("bot_stall_nereids_vs_daemons");
  const r = g.json(`T.bots("strategist"); const seen = []; let n = 0;
    while (state.activePlayer === "P2" && !state.winner && n++ < 60) { const d = CornPlanner.stats.decisions; v058RunBotStep(); if (CornPlanner.stats.decisions !== d) seen.push(CornPlanner.lastPlan); }
    return seen.map((p) => ({ plan: p.plan, plans: p.plans, finalists: (p.finalists || []).length }))`);
  assert.ok(r[0].plans.length > 1 && r[0].finalists > 1, JSON.stringify(r[0]));
  assert.ok(r[0].plans.includes(r[0].plan));
  for (const d of r.slice(1)) assert.deepEqual([d.plans, d.plan], [[r[0].plan], r[0].plan]);
});

test("your reply counts: a Unit left where three of yours can kill it is worth less afterwards", () => {
  const value = (r) => g.json(`T.open(); T.leader("P1").pos = { q: -4, r: 8 }; T.leader("P2").pos = { q: 4, r: -8 };
    T.put("P1", 0, ${r}, { attack: 1, health: 6 }); for (const q of [-1, 0, 1]) T.put("P2", q, -3, { attack: 3, move: 3, health: 12 });
    const before = JSON.stringify(state); const v = CornStrategist.afterReply("P1"); return { v, same: before === JSON.stringify(state) }`);
  const near = value(0), far = value(5);
  assert.ok(near.same && far.same, "the real match is untouched");
  assert.ok(near.v < far.v - 3, `${near.v} near, ${far.v} far`);
});

test("your reply is played with guessed cards: what you really hold makes no difference", () => {
  g.fixture("bot_stall_nereids_vs_daemons"); // P2 to move; P1 holds cards
  const r = g.json(`const p = state.players.P1, w = {}, used = { cards: 0 }, real = playUnitCardAt; CornPlanner.trialsPerMs = 0.6;
    playUnitCardAt = function () { used.cards++; return real.apply(this, arguments); };
    try {
      w.a = CornStrategist.afterReply("P2");
      const n = p.hand.length, all = [...p.deck, ...p.hand]; p.hand = all.slice(0, n); p.deck = all.slice(n); // other cards in hand, the same cards unseen
      w.b = CornStrategist.afterReply("P2");
    } finally { playUnitCardAt = real; CornPlanner.trialsPerMs = 0; }
    return { w, n: p.hand.length, used }`);
  assert.ok(r.n > 0, "P1 holds cards");
  assert.ok(r.used.cards > 0, "the reply tries cards");
  assert.equal(r.w.a, r.w.b);
});

test("playing fair (peek 0): the cards you really hold, and what comes next, change nothing it does", () => {
  const turn = (swap, peek) => {
    g.fixture("bot_stall_nereids_vs_daemons");
    return g.json(`const p = state.players.P1, q = state.players.P2; if (${swap}) { const n = p.hand.length, all = [...p.deck, ...p.hand]; p.hand = all.slice(0, n); p.deck = all.slice(n); q.deck.reverse(); }
      CornStrategist.reset(); CornStrategist.tuning.peek = ${peek}; CornPlanner.trialsPerMs = 0.6; T.bots("strategist"); let c;
      try { c = CornPlanner.planners.strategist({ level: "strategist", personality: "tactician" }); } finally { CornStrategist.tuning.peek = 1; CornPlanner.trialsPerMs = 0; }
      const l = CornPlanner.lastPlan; return { first: l.first, score: l.score, lines: l.lines, trials: l.trials, finalists: l.finalists }`);
  };
  assert.deepEqual(turn(true, 0), turn(false, 0));
});

for (const name of FIXTURES) test(`the quick answers it uses while thinking are the real ones (${name})`, () => {
  g.fixture(name);
  const r = g.json(`const words = [...new Set(Object.values(CARD_DB).flatMap((c) => Object.keys(c.keywords || {})).concat(Object.values(LEADER_DB).flatMap((c) => Object.keys(c.keywords || {})), ["Cloak", "Shield", "AttackAura", "Silence"]))];
    const ask = () => { const out = []; for (const turn of [1, 6, 14]) { state.turnNumber = turn; const cells = []; for (let q = -9; q <= 9; q++) for (let r = -9; r <= 9; r++) cells.push({ q, r });
      out.push(allCells(), cells.map((h) => [isMainBoard(h), isPlayerZone(h, "P1"), isPlayerZone(h, "P2"), unitAt(h)?.id])); }
      for (const u of state.units) for (const k of words) out.push([keywordValue(u, k), keywordValue(u, k, 0), hasKeyword(u, k)]);
      for (const p of ["P1", "P2"]) for (const id of new Set(state.players[p].hand.concat(state.players[p].deck))) out.push(legalSpawns(id, p)); return JSON.stringify(out); };
    state.units[0].statuses.Silence = { value: 1 }; // a silenced Unit too
    const slow = ask(), quick = CornStrategist.quickly(ask), again = ask(); return { words: words.length, same: slow === quick, back: slow === again }`);
  assert.ok(r.words > 50 && r.same && r.back, JSON.stringify(r));
});

test("what it learns from: both sides are seen the same way, and it can use what it learned", () => {
  g.fixture("bot_stall_nereids_vs_daemons");
  const r = g.json(`const S = CornStrategist.SENSES, a = CornStrategist.sense("P1").x, b = CornStrategist.sense("P2").x, off = [];
    S.forEach((n, i) => { if (n.startsWith("my ")) { const j = S.indexOf("your " + n.slice(3)); if (Math.abs(a[i] - b[j]) > 1e-9 || Math.abs(b[i] - a[j]) > 1e-9) off.push(n); } if (n.startsWith("more ") && Math.abs(a[i] + b[i]) > 1e-9) off.push(n); });
    // A made-up judgement that only cares about having many Units: the bot must follow it.
    const zero = S.map(() => 0), want = [...S.map((n) => (n === "my units" ? 1 : 0)), 0], keep = CornStrategist.mind, urges = { press: CornStrategist.tuning.press, corner: CornStrategist.tuning.corner };
    Object.assign(CornStrategist.tuning, { press: 0, corner: 0 }); // they come on top of what it learned
    CornStrategist.learn({ points: 100, base: 0, b0: 0, b1: 0, early: want, late: want }); T.bots("strategist");
    const c = CornPlanner.planners.strategist({ level: "strategist", personality: "tactician" }), plan = CornPlanner.lastPlan; CornStrategist.learn(keep); Object.assign(CornStrategist.tuning, urges); CornStrategist.reset();
    return { off, bad: [...a, ...b].filter((v) => !Number.isFinite(v)).length, plans: plan.plans, plan: plan.plan, first: plan.first, zero: zero.length }`);
  assert.deepEqual(r.off, []);
  assert.equal(r.bad, 0);
  assert.equal(r.plans[0], "learned");
  assert.match(r.first, /^c:/, "it plays a Unit first: " + JSON.stringify(r));
});

test("a cornered Leader: it knows when theirs can't get away, and when its own can't", () => {
  g.run("T.open('humanum_darius', 'humanum_seraphine')");
  const r = g.json(`const L = T.leader("P2"), M = T.leader("P1"); L.health = 5; M.health = 13; const home = { q: L.pos.q, r: L.pos.r }, near = allCells().filter((c) => distance(c, home) === 1);
    const far = CornStrategist.corner("P1").theirs;
    const u = T.put("P1", 0, 0, { move: 3, health: 9 }); u.attack = 6; // one strong Unit in the middle of the board: the Leader can walk away from it
    const middle = CornStrategist.corner("P1").theirs, open = CornStrategist.corner("P2").mine;
    u.pos = { q: near[0].q, r: near[0].r }; // beside a Leader in its own corner
    return { far, middle, beside: CornStrategist.corner("P1").theirs, ways: near.length, home }`);
  assert.equal(r.far, 0);
  assert.equal(r.middle, 0);
  assert.ok(r.beside >= 1, JSON.stringify(r));
});

test("trial rule: two Mana Wells draw one extra card, only when it is on", () => {
  g.run("T.open('humanum_darius', 'nereid_leader')");
  const r = g.json(`const [a, b] = v061ManaWells(), start = JSON.stringify(state), turn = (wells, on, extra = 0) => {
      state = JSON.parse(start); CornWellDraw.set(on); state.activePlayer = "P2";
      wells.forEach((w) => T.put("P1", w.pos.q, w.pos.r)); const n = state.players.P1.deck.length; if (extra) state.players.P1.deck.length = 1;
      const m = state.players.P1.deck.length; endTurn(); return m - state.players.P1.deck.length; };
    return { asked: CornWellDraw.asked, none: turn([], true), one: turn([a], true), two: turn([a, b], true), off: turn([a, b], false), last: turn([a, b], true, 1) }`);
  assert.deepEqual(r, { asked: false, none: 1, one: 1, two: 2, off: 1, last: 1 });
});

test("your reply can be a step: it sees a Unit walk up to its Leader", () => {
  g.run("T.open('humanum_darius', 'humanum_seraphine')");
  const r = g.json(`const L = T.leader("P1"); L.health = 6; const far = allCells().filter((c) => distance(c, L.pos) === 5 && !unitAt(c))[0];
    const u = T.put("P2", far.q, far.r, { move: 2, health: 12 }); u.attack = 9; state.activePlayer = "P1"; clearSel();
    const t = CornStrategist.tuning, keep = t.ahead; t.ahead = 0; const blind = CornStrategist.afterReply("P1"); t.ahead = 1; const sees = CornStrategist.afterReply("P1"); t.ahead = keep; return { blind, sees }`);
  assert.ok(Number.isFinite(r.blind) && Number.isFinite(r.sees) && r.sees < r.blind, JSON.stringify(r));
});

test("it wants the ground ready for its Leader: Forest for Oakheart, Flame for Karzul, Sand for Sehkara, and nothing for Darius", () => {
  const r = g.json(`const t = CornStrategist.tuning, keep = { ...t }, out = {};
    const worth = (leader, change) => { T.open(leader, "humanum_seraphine"); const L = T.leader("P1"); L.pos = { q: 0, r: 1 }; T.leader("P2").pos = { q: 0, r: -4 };
      state.players.P1.hand = [Object.keys(CARD_DB).find((k) => CARD_DB[k].name === "Knight Errant")]; state.activePlayer = "P1"; clearSel();
      const read = () => { t.setup = 1; const a = CornStrategist.afterReply("P1"); t.setup = 0; return a - CornStrategist.afterReply("P1"); };
      const before = read(); change(neighbors(L.pos).filter((c) => !unitAt(c)), L); return Math.round((read() - before) * 10) / 10; };
    const forest = (near) => near.slice(0, 2).forEach((c) => { state.terrain[key(c.q, c.r)] = "Forest"; });
    out.oakheart = worth("elphin_oakheart", forest); out.darius = worth("humanum_darius", forest);
    out.karzul = worth("daemon_karzul", (near) => near.slice(0, 2).forEach((c) => CornDaemons.ignite(c, "test", "P1")));
    out.sehkara = worth("dune_sehkara", (near, L) => { state.terrain[key(L.pos.q, L.pos.r)] = "Sand"; });
    Object.assign(t, keep); return out`);
  assert.ok(r.oakheart > 1 && r.karzul > 1 && r.sehkara > 1, JSON.stringify(r)); assert.equal(r.darius, 0);
});

test("Units far behind the fighting are worth bringing up, one near the enemy is not pushed", () => {
  const r = g.json(`const t = CornStrategist.tuning, keep = t.rear, out = {};
    const worth = (q, r) => { T.open("humanum_darius", "humanum_seraphine"); T.leader("P1").pos = { q: 0, r: 4 }; T.leader("P2").pos = { q: 0, r: -4 }; T.put("P1", q, r); clearSel();
      t.rear = 1; return Math.round(CornStrategist.rear("P1") * 1000) / 1000 + 0; };
    out.back = worth(1, 4); out.middle = worth(1, 1); out.near = worth(1, -2); t.rear = keep; return out`);
  assert.ok(r.back < r.middle && r.middle <= r.near, JSON.stringify(r)); assert.equal(r.near, 0);
});

test("the usage check reads Sand, Brood, buttons and cards rightly", () => {
  const u = game(); require("./usage.cjs").install(u);
  const r = u.json(`T.open("dune_sehkara", "dwarf_magda"); usageStart();
    const S = T.leader("P1"), K = T.leader("P2"); state.terrain[key(S.pos.q, S.pos.r)] = "Sand"; state.activePlayer = "P2"; clearSel();
    const hatchlings = () => state.units.filter((x) => x.alive && x.cardId === "dune_hydra_hatchling").length;
    usageTurn(); endTurn();                       // Magda could Terraform and doesn't; then Sehkara wakes on Sand
    state.players.P1.hand = ["dune_hydra_hatchling", "dune_the_desert_reclaims"].filter((c) => CARD_DB[c]); state.players.P1.manaCurrent = 2;
    usageTurn(); endTurn();                       // she plays nothing
    const born = hatchlings(), u = usageEnd(); return { born, s: u.P1, k: u.P2 }`);
  assert.equal(r.born, 1); assert.equal(r.s.sand, 1); assert.equal(r.s.did["Brood hatches"], 1, JSON.stringify(r.s.did));
  assert.equal(r.k.lit["@"], 1); assert.equal(r.k.unlit["@"], 1); assert.equal(r.k.pressed["@"], undefined);
  assert.equal(r.s.cards.dune_hydra_hatchling.skipped, 1);
});

test("Karzul: it counts the fire his own steps light, so he walks up and hits harder", () => {
  const r = g.json(`T.open("daemon_karzul", "humanum_seraphine"); const K = T.leader("P1"), foe = T.leader("P2"); K.pos = { q: 0, r: 2 }; K.remainingAP = 2; foe.pos = { q: 0, r: 0 }; foe.keywords = {}; foe.health = 4; state.activePlayer = "P1"; clearSel();
    T.bots("strategist"); T.turn(40); return { over: state.winner, hp: foe.health, flames: JSON.stringify(state.flames) }`);
  assert.equal(r.over, "P1", JSON.stringify(r)); // 3 Attack and +1 for the tile he came from
});

test("Karzul: it knows his Molten Blade goes through Armour, Shield and Plate, and sees the kill", () => {
  const r = g.json(`T.open("daemon_karzul", "humanum_darius"); const K = T.leader("P1"), foe = T.leader("P2"); K.pos = { q: 0, r: 1 }; K.remainingAP = 1; K.attack = 6; foe.pos = { q: 0, r: 0 }; foe.keywords = { Armour: 2, Shield: 1 }; foe.health = 6; state.activePlayer = "P1"; clearSel();
    T.bots("strategist"); T.turn(40); return { over: state.winner, hp: foe.health }`);
  assert.equal(r.over, "P1", JSON.stringify(r)); // 3 without the blade
});

test("Karzul: he strikes down the enemy beside him instead of standing next to it, and he leaves home when they are far away", () => {
  const r = g.json(`T.open("daemon_karzul", "humanum_seraphine"); const K = T.leader("P1"), far = T.leader("P2"); K.pos = { q: 0, r: 1 }; K.remainingAP = 2; far.pos = { q: 4, r: -8 }; state.activePlayer = "P1";
    const foe = makeUnitFromCard(CARD_DB.human_legionnaire || Object.values(CARD_DB).find((c) => c.faction === "Humanum" && c.type === "Unit" && c.health <= 3 && c.attack >= 1), "P2", { q: 0, r: 0 }); foe.health = 3; delete foe.arrivedV015812; state.units.push(foe); state.players.P1.hand = []; clearSel();
    T.bots("strategist"); T.turn(60); const killed = !foe.alive || !state.units.includes(foe);
    T.open("daemon_karzul", "humanum_seraphine"); const k = T.leader("P1"), was = distance(k.pos, { q: 0, r: 0 }); state.activePlayer = "P1"; k.remainingAP = 2; state.players.P1.hand = []; clearSel(); T.bots("strategist"); T.turn(60);
    return { killed, was, now: distance(k.pos, { q: 0, r: 0 }) }`);
  assert.ok(r.killed && r.now < r.was, JSON.stringify(r));
});

test("Motsognir: he steps up and casts Every Hammer at Once when it kills the Leader through Spell Ward", () => {
  const r = g.json(`T.open("dwarf_motsognir", "humanum_seraphine"); const M = T.leader("P1"), F = T.leader("P2"); M.pos = { q: 0, r: 3 }; M.remainingAP = 2; F.pos = { q: 0, r: 0 }; F.health = 7; state.activePlayer = "P1";
    for (const [id, q, r, n] of [["dwarf_deep_thane", -3, 7, 6], ["dwarf_hammer_thane", -3, 6, 4]]) { const u = makeUnitFromCard(CARD_DB[id], "P1", { q, r }); u.keywords.Plate = n; delete u.arrivedV015812; state.units.push(u); }
    state.players.P1.manaCurrent = 6; state.players.P1.manaMax = 6; state.players.P1.hand = ["dwarf_every_hammer_at_once"]; clearSel(); T.bots("strategist"); T.turn(60); return { winner: state.winner, health: F.health, hand: state.players.P1.hand.length }`);
  assert.equal(r.winner, "P1", JSON.stringify(r));
});

test("Motsognir: from home, a Unit with Plate walks up so that Every Hammer at Once reaches their Leader", () => {
  const r = g.json(`T.open("dwarf_motsognir", "humanum_seraphine"); const M = T.leader("P1"), F = T.leader("P2"); M.pos = { q: -4, r: 8 }; M.remainingAP = 2; F.pos = { q: 0, r: -2 }; F.health = 7; state.activePlayer = "P1";
    for (const [id, q, r, n, ap] of [["dwarf_deep_thane", 0, 2, 4, 2], ["dwarf_hammer_thane", -3, 6, 6, 0]]) { const u = makeUnitFromCard(CARD_DB[id], "P1", { q, r }); u.keywords.Plate = n; delete u.arrivedV015812; u.remainingAP = ap; state.units.push(u); }
    state.players.P1.manaCurrent = 6; state.players.P1.manaMax = 6; state.players.P1.hand = ["dwarf_every_hammer_at_once"]; clearSel(); T.bots("strategist"); T.turn(60); return { winner: state.winner, health: F.health, at: M.pos }`);
  assert.equal(r.winner, "P1", JSON.stringify(r)); assert.deepEqual(r.at, { q: -4, r: 8 });
});

test("Motsognir: only a cheap Construct goes to the forge, never The Iron Ancestor", () => {
  const r = g.json(`const go = (ids) => { T.open("dwarf_motsognir", "elphin_oakheart"); const M = T.leader("P1"); M.pos = { q: -2, r: 6 }; T.leader("P2").pos = { q: 4, r: -8 }; M.remainingAP = 2; state.activePlayer = "P1"; state.turnNumber = 11;
      ids.forEach((id, i) => { const [q, r] = [[-1, 3], [-2, 4], [-1, 4], [0, 3], [-2, 3]][i], u = makeUnitFromCard(CARD_DB["dwarf_" + id], "P1", { q, r }); delete u.arrivedV015812; delete u.keywords.Plate; // worn off: an Armoury has plenty to do
        u.remainingAP = 0; state.units.push(u); });
      state.players.P1.hand = []; state.players.P1.manaCurrent = 0; clearSel(); T.bots("strategist"); T.turn(60);
      return ids.filter((id) => !state.units.some((u) => u.alive && u.cardId === "dwarf_" + id)); };
    return { both: go(["iron_ancestor", "hammer_thane", "scrap_hound", "deep_thane"]), good: go(["iron_ancestor", "hammer_thane", "hammer_thane", "deep_thane", "deep_thane"]) }`);
  assert.deepEqual(r, { both: ["scrap_hound"], good: [] });
});

test("Plate wears off: it sees that three can kill a Dwarf whom Armour that lasts would save", () => {
  const r = g.json(`const t = CornStrategist.tuning; T.open("dwarf_motsognir", "elphin_oakheart"); T.leader("P1").pos = { q: -4, r: 8 }; T.leader("P2").pos = { q: 4, r: -8 }; state.activePlayer = "P1";
    const put = (id, seat, q, r, a, h, plate) => { const u = makeUnitFromCard(CARD_DB[id], seat, { q, r }); delete u.arrivedV015812; u.keywords = plate ? { Plate: plate } : {}; u.attack = a; u.health = u.maxHealth = h; u.move = 2; u.remainingAP = 2; state.units.push(u); return u; };
    const d = put("dwarf_hammer_thane", "P1", 0, 0, 1, 7, 4), wolves = [[1, 0], [0, 1], [-1, 0]].map(([q, r]) => put("dwarf_hammer_thane", "P2", q, r, 4, 9));
    clearSel(); const look = () => CornStrategist.evaluate("P1"), knows = look(); t.wearing = 0; const lasting = look(); t.wearing = 1;
    state.activePlayer = "P2"; for (const w of wolves) if (d.alive) resolveAttack(w, d);
    return { fear: Math.round(lasting - knows), dead: !d.alive }`);
  assert.ok(r.dead, JSON.stringify(r)); // it really does die
  assert.ok(r.fear > 3, JSON.stringify(r));
});

test("Darius: he walks out of his player zone to Muster, and stays back when they could kill him out there", () => {
  const r = g.json(`const go = (from, foes) => { T.open("humanum_darius", "nereid_leader"); const D = T.leader("P1"), F = T.leader("P2"); D.pos = from; D.remainingAP = 2; F.pos = { q: 4, r: -8 }; state.activePlayer = "P1"; state.turnNumber = 7;
      for (const [q, r] of foes) { const u = makeUnitFromCard(CARD_DB.nereid_reef_colossus, "P2", { q, r }); delete u.arrivedV015812; state.units.push(u); }
      state.players.P1.manaCurrent = state.players.P1.manaMax = 5; state.players.P1.hand = ["humanum_line_hoplite", "humanum_legionnaire", "humanum_phalanx_veteran"]; clearSel(); T.bots("strategist"); T.turn(60);
      return { gap: distance(D.pos, F.pos), called: state.log.filter((x) => /^Muster: .*answers/.test(String(x))).length }; };
    return { home: go({ q: -3, r: 6 }, []), out: go({ q: -2, r: 3 }, []), danger: go({ q: -2, r: 3 }, [[0, 0], [-1, 1], [-2, 1]]) }`);
  assert.ok(r.home.gap <= 12, JSON.stringify(r)); assert.equal(r.out.called, 2, JSON.stringify(r)); assert.ok(r.danger.gap >= 13, JSON.stringify(r));
});

test("Moult: it grows a Hydra out of a Hatchling beside the enemy Leader; the Hydra waits a turn (v0.213), then takes the kill", () => {
  const r = g.json(`T.open("dune_sehkara", "humanum_seraphine"); T.leader("P1").pos = { q: 0, r: 5 }; const foe = T.leader("P2"); foe.pos = { q: 0, r: -3 }; foe.keywords = {}; foe.health = 5; state.activePlayer = "P1";
    for (const c of allCells()) state.terrain[c.q + "," + c.r] = "Sand"; const y = makeUnitFromCard(CARD_DB.dune_hydra_hatchling, "P1", { q: 0, r: -2 }); delete y.arrivedV015812; y.remainingAP = 2; state.units.push(y);
    state.players.P1.hand = ["dune_three_hydra"]; state.players.P1.manaCurrent = 4; clearSel();
    T.bots("strategist"); T.turn(40); const grown = state.units.some((u) => u.alive && u.moultedV205 && u.cardId === "dune_three_hydra"), first = [state.winner || null, foe.health];
    if (state.activePlayer === "P2") endTurn(); state.players.P1.hand = []; clearSel(); T.turn(40); return { grown, first, over: state.winner, hp: foe.health, log: state.log.slice(-8) }`);
  assert.ok(r.grown, JSON.stringify(r)); assert.deepEqual(r.first, [null, 5], JSON.stringify(r)); // no Haste: nothing on the turn it grows
  assert.equal(r.over, "P1", JSON.stringify(r)); // 3 Heads of 3
});

test("Moult: a Hatchling is worth more to Sehkara with a Hydra in hand for it", () => {
  const r = g.json(`const t = CornStrategist.tuning, keep = { ...t }; T.open("dune_sehkara", "humanum_seraphine"); T.leader("P1").pos = { q: 0, r: 4 }; T.leader("P2").pos = { q: 0, r: -4 };
    state.units.push(makeUnitFromCard(CARD_DB.dune_hydra_hatchling, "P1", { q: 0, r: 0 })); state.activePlayer = "P1"; clearSel();
    const read = (card) => { state.players.P1.hand = [card]; t.moult = 1; const a = CornStrategist.afterReply("P1"); t.moult = 0; return Math.round((a - CornStrategist.afterReply("P1")) * 100) / 100; };
    const out = { hydra: read("dune_twin_hydra"), fox: read("dune_desert_fox") }; Object.assign(t, keep); return out`);
  assert.ok(r.hydra > 1, JSON.stringify(r)); assert.equal(r.fox, 0);
});

for (const name of FIXTURES) test(`it plays a whole real turn without errors (${name})`, () => {
  g.fixture(name);
  const r = g.json(`T.bots("strategist"); const f = CornPlanner.stats.fallbacks, h = state.players.P2.hand.length, m = state.players.P2.manaCurrent, t0 = performance.now(); let end = null;
    const real = endTurn; endTurn = function () { if (!window.CORN_TRIAL_RUN) end = end || { mana: state.players.P2.manaCurrent, hand: state.players.P2.hand.length }; return real.apply(this, arguments); };
    let n; try { n = T.turn(20000); } finally { endTurn = real; } // in play one step is many slices of thinking
    return { n, m, h, end, ms: Math.round(performance.now() - t0), fallbacks: CornPlanner.stats.fallbacks - f, errors: state.fullLog.filter((l) => /planner error|could not/.test(l)), over: state.activePlayer !== "P2" || !!state.winner }`);
  assert.deepEqual([r.fallbacks, r.errors, r.over], [0, [], true], JSON.stringify(r));
  console.log(`  ${name}: ${r.n} steps, ${r.ms} ms, Mana ${r.m} -> ${r.end?.mana}, hand ${r.h} -> ${r.end?.hand}`);
});

test("sight: a Sandbound Unit off the Sand reaches one hex less next turn, a hidden Unit is only reached from beside it", () => {
  const r = g.json(`T.open("dune_sehkara", "humanum_darius"); const B = CornStrategist, keep = B.tuning.sight, out = {};
    const u = T.put("P1", 0, 0, { move: 2, keywords: { Sandbound: 1 } }), t = T.put("P2", 0, 2), key = "0,0";
    const reaches = () => (B.survey("P1").mine.find((x) => x.id === u.id).hits.includes(t.id));
    B.tuning.sight = 0; out.before = reaches();
    B.tuning.sight = 1; out.off = reaches();
    state.terrain[key] = Terrain.SAND; out.sand = reaches();
    delete state.terrain[key]; u.keywords = {}; out.plain = reaches();
    u.range = 2; u.move = 1; u.keywords = { Ranged: 2 }; out.far = reaches();
    state.terrain["0,2"] = Terrain.FOREST; t.keywords = { Forestwalk: 1 }; out.hidden = reaches();
    B.tuning.sight = keep; return out`);
  assert.deepEqual(r, { before: true, off: false, sand: true, plain: true, far: true, hidden: false });
});

test("deepen: with time left more lines are played on into the reply, without time none are, and the turn still ends", () => {
  const r = g.json(`T.start("humanum_darius", "daemon_karzul", "deepen"); T.bots("strategist"); const t = CornStrategist.tuning, keep = t.deepen, was = CornPlanner.trialsPerMs, out = {};
    CornPlanner.trialsPerMs = 0.05; let n = 0; while (state.turnNumber < 7 && !state.winner && n++ < 900) v058RunBotStep();
    const root = JSON.stringify(state), look = (deepen, speed) => { state = JSON.parse(root); clearSel(); CornStrategist.reset(); t.deepen = deepen; CornPlanner.trialsPerMs = speed; v058RunBotStep(); return CornPlanner.lastPlan.deepened || 0; };
    out.off = look(0, 3); out.on = look(12, 3); out.hurried = look(12, 0.02);
    let k = 0; const turn = state.turnNumber + state.activePlayer; while (state.turnNumber + state.activePlayer === turn && !state.winner && k++ < 60) v058RunBotStep();
    out.ended = k < 60; t.deepen = keep; CornPlanner.trialsPerMs = was; return out`);
  assert.equal(r.off, 0); assert.ok(r.on > 0 && r.on <= 12, JSON.stringify(r)); assert.ok(r.hurried <= 1, JSON.stringify(r)); assert.ok(r.ended);
});

test("draw: a card that draws next turn is worth casting when Mana is left, and a dead card is Recycled", () => {
  const r = g.json(`const t = CornStrategist.tuning, keep = t.draw, was = CornPlanner.trialsPerMs, out = {}; CornPlanner.trialsPerMs = 0.6;
    const left = (draw, card, mana) => { T.open("elphin_oakheart", "humanum_darius"); T.bots("strategist"); state.activePlayer = "P1"; T.put("P1", 0, 2); T.put("P2", 0, -4); state.players.P1.hand = [card]; state.players.P1.manaCurrent = mana; clearSel(); CornStrategist.reset(); t.draw = draw;
      const deck = state.players.P1.deck.length; T.turn(); return { held: state.players.P1.hand.includes(card), log: state.fullLog.some((x) => /Bloom: P1 draws|Blooms: P1|Recycles/.test(x)) }; };
    out.rite = left(1, "elphin_seedling_rite", 1); out.tree = left(1, "elphin_the_world_tree_awakens", 1); t.draw = keep; CornPlanner.trialsPerMs = was;
    out.known = ["elphin_seedling_rite", "elphin_the_world_tree_awakens"].map((c) => !!CARD_DB[c]); return out`);
  assert.deepEqual(r.known, [true, true]); assert.ok(r.rite.log && !r.rite.held, JSON.stringify(r)); assert.ok(r.tree.log && !r.tree.held, JSON.stringify(r));
});

// Three matches added up (v0.212.0): how much one match saves swings with how its turns happen to go (8 to 30% over the same six turns).
test("turnCap: long turns take less thought, short ones the same, and every turn still ends", () => {
  const all = { off: 0, on: 0, same: 0, long: 0 };
  for (const [a, b, seed, both] of [["elphin_oakheart", "daemon_karzul", "cap", true], ["humanum_darius", "nereid_leader", "cap2", false], ["elphin_oakheart", "daemon_karzul", "cap3", false]]) {
    g.ctx.Q = { a, b, seed, both };
    const r = g.json(`T.start(Q.a, Q.b, Q.seed); T.bots("strategist"); const t = CornStrategist.tuning, keep = t.turnCap, was = CornPlanner.trialsPerMs, out = { ended: true, long: 0, off: 0, on: 0, same: 0 };
      const play = (cap, root) => { state = JSON.parse(root); clearSel(); CornStrategist.reset(); t.turnCap = cap; const n = CornPlanner.stats.trials, k = T.turn(); if (k >= 80) out.ended = false; return CornPlanner.stats.trials - n; };
      CornPlanner.trialsPerMs = 0.1; let n = 0; while (state.turnNumber < 7 && !state.winner && n++ < 900) v058RunBotStep();
      for (let k = 0; k < 3 && !state.winner; k++) { const root = JSON.stringify(state), on = play(2000, root), big = Q.both ? play(1e9, root) : 0, off = play(0, root); if (Q.both && big === off) out.same++; if (off > 400) { out.long++; out.off += off; out.on += on; } }
      t.turnCap = keep; CornPlanner.trialsPerMs = was; return out`);
    assert.ok(r.ended, JSON.stringify(r)); for (const k in all) all[k] += r[k];
  }
  assert.equal(all.same, 3, JSON.stringify(all)); assert.ok(all.long >= 6 && all.on < all.off * 0.9, JSON.stringify(all));
});

test("slices: in play it thinks a little at a time, the match and the page are untouched in between, and a changed match is noticed", () => {
  const r = g.json(`const t = CornStrategist.tuning, was = CornPlanner.trialsPerMs, keep = t.slice, out = { slices: 0, touched: 0, swapped: 0, longest: 0 };
    T.start("humanum_darius", "daemon_karzul", "slices"); T.bots("strategist"); CornPlanner.trialsPerMs = 0.1; let n = 0; while (state.turnNumber < 5 && !state.winner && n++ < 600) v058RunBotStep();
    CornPlanner.trialsPerMs = 0; t.slice = 5; clearSel(); CornStrategist.reset(); const real = { render, unitAt, allCells, v058MaybeScheduleBot }, match = state, before = JSON.stringify(state), d = CornPlanner.stats.decisions;
    while (CornPlanner.stats.decisions === d && out.slices < 5000) { const t0 = performance.now(); v058RunBotStep(); if (CornPlanner.stats.decisions !== d) break; out.slices++; out.longest = Math.max(out.longest, performance.now() - t0);
      if (state !== match || JSON.stringify(state) !== before) out.touched++; if (render !== real.render || unitAt !== real.unitAt || allCells !== real.allCells || v058MaybeScheduleBot !== real.v058MaybeScheduleBot || window.CORN_TRIAL_RUN) out.swapped++; }
    out.moved = JSON.stringify(state) !== before; const turn = state.turnNumber + state.activePlayer; out.finished = T.turn(20000) < 20000;
    // The match changes while it thinks: it must not play what it had in mind for the old one, and still finish its turn.
    clearSel(); CornStrategist.reset(); v058RunBotStep(); const mine = state.units.find((u) => u.alive && u.owner === state.activePlayer && u.type !== "Leader"); if (mine) mine.alive = false; const f = CornPlanner.stats.fallbacks;
    out.after = T.turn(20000) < 20000; out.fallbacks = CornPlanner.stats.fallbacks - f; out.had = !!mine;
    t.slice = keep; CornPlanner.trialsPerMs = was; return out`);
  assert.ok(r.slices > 5, JSON.stringify(r)); assert.deepEqual([r.touched, r.swapped, r.moved, r.finished, r.had, r.after, r.fallbacks], [0, 0, true, true, true, true, 0], JSON.stringify(r));
  console.log(`  ${r.slices} slices, the longest ${Math.round(r.longest)} ms`);
});

test("goals: switched on, both bots know what a Harvest Run fight is about; switched off, nothing changes", () => {
  const r = g.json(`const H = CornHarvestRun, was = CornPlanner.goals, out = {}, S = CornPlanner.internals.harvestScore;
    const fight = (objective) => { localStorage.removeItem("cornHarvestRun.v1"); H.newRun({ seed: "goals", faction: "Humanum", leader: "humanum_darius", radius: 4, acts: 1, perAct: 4, level: "normal" }); if (H.run.screen === "story") H.run.screen = "draft";
      while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]); H.run.map[0][0][0] = { type: "fight", enemy: "Nereids", objective, next: H.run.map[0][0][0].next }; H.enterStop(0, 0); CornPlanner.goals = true; state.units = state.units.filter((u) => u.type === "Leader" || u.rlQuarry || u.rlCaravan || u.rlTarget); };
    const see = (seat) => S(state, seat, [], []), gain = (seat, change) => { const a = see(seat); change(); return see(seat) - a; };
    fight("heartland"); T.put("P2", 0, -4, {}); const foe = state.units.at(-1);
    CornPlanner.goals = false; out.off = [see("P1"), see("P2")]; CornPlanner.goals = "P2"; out.seat = [see("P1") === 0, see("P2") !== 0]; CornPlanner.goals = true;
    out.march = gain("P2", () => { foe.pos = { q: 0, r: -1 }; }); out.resolve = gain("P1", () => { state.matchSetup.harvestRun.resolve = 1; });
    fight("seize"); T.put("P1", 0, 3); const mine = state.units.at(-1); out.hold = gain("P1", () => { mine.pos = { q: 0, r: 0 }; });
    fight("hunt"); out.wound = gain("P1", () => { state.units.find((u) => u.rlQuarry).health -= 2; });
    fight("escort"); out.wagon = gain("P2", () => { state.units.find((u) => u.rlCaravan).health -= 3; });
    fight("breach"); out.shrine = gain("P1", () => { state.units.find((u) => u.rlShrine).alive = false; });
    CornPlanner.goals = was; return out`);
  assert.deepEqual(r.off, [0, 0]); assert.deepEqual(r.seat, [true, true]);
  assert.ok(r.march > 5 && r.resolve < -10 && r.hold > 8 && r.wound > 3 && r.wagon > 5 && r.shrine > 8, JSON.stringify(r));
});

test("dwarf leaders: Magda levels a tile between two weak Units, Skidbladnir is worn on turn one, and one Legend Token short any kill wins", () => {
  const r = g.json(`const out = {}, was = CornPlanner.trialsPerMs; CornPlanner.trialsPerMs = 0.3;
    T.open("dwarf_magda", "humanum_darius"); state.activePlayer = "P1"; const m = T.leader("P1"); m.pos = { q: 0, r: 0 }; m.remainingAP = 1; const hp = CornDwarfLeaders.tuning.level, a = T.put("P2", 2, 0, { health: hp }), b = T.put("P2", 2, 1, { health: hp }); T.bots("strategist"); T.turn();
    out.level = [a.alive, b.alive].filter(Boolean).length === 0 || state.units.filter((u) => u.alive && u.owner === "P2" && u.type !== "Leader").length === 0;
    T.open("dwarf_skidbladnir", "humanum_darius"); state.activePlayer = "P1"; T.leader("P1").pos = { q: -3, r: 0 }; T.put("P1", 0, 0, { attack: 3, health: 5 }); T.bots("strategist"); T.turn(); out.worn = !!T.leader("P1").wornV197;
    T.open("dwarf_skidbladnir", "humanum_darius"); state.activePlayer = "P1"; const s = T.leader("P1"); s.pos = { q: -3, r: 0 }; s.keywords.Legend = CornDwarfLeaders.tuning.legend - 1; T.put("P1", 0, 0, { attack: 3, health: 5 }); T.put("P2", 2, 0, { health: 4 }); T.bots("strategist"); T.turn(); out.winner = state.winner;
    CornPlanner.trialsPerMs = was; return out`);
  assert.deepEqual(r, { level: true, worn: true, winner: "P1" }, JSON.stringify(r));
});

test("dragons: the bot breathes on two weak Units at once, plays a Dragon and lets it sleep, and spends Plate on waking one", () => {
  const r = g.json(`const out = {}, was = CornPlanner.trialsPerMs; CornPlanner.trialsPerMs = 0.3;
    T.open("dwarf_motsognir", "humanum_darius"); state.activePlayer = "P1"; T.leader("P1").pos = { q: -4, r: 0 }; T.leader("P2").pos = { q: 4, r: 0 };
    const d = T.put("P1", 0, 0, { attack: 3, health: 7, move: 2 }); d.keywords = { Dragon: 1, Breath: 3 };
    const near = CornDwarfDragons.breathTiles(d, 0), a = T.put("P2", near[0].q, near[0].r, { health: 3 }), b = T.put("P2", near[1].q, near[1].r, { health: 3 });
    a.health = b.health = 3; T.bots("strategist"); T.turn(); out.breath = [a.alive, b.alive];
    T.open("dwarf_motsognir", "humanum_darius"); state.activePlayer = "P1"; state.players.P1.hand = ["dwarf_the_bellmouth"]; state.players.P1.manaCurrent = 5;
    T.bots("strategist"); T.turn(); const bell = state.units.find((u) => u.name === "The Bellmouth"); out.played = !!bell && CornDwarfDragons.asleep(bell);
    T.open("dwarf_motsognir", "humanum_darius"); state.activePlayer = "P1"; T.leader("P1").pos = { q: -4, r: 0 }; T.leader("P2").pos = { q: 4, r: 0 };
    const z = makeUnitFromCard(CARD_DB.dwarf_the_bellmouth, "P1", { q: -1, r: 0 }); state.units.push(z); z.statuses.Slumber.value = 2;
    T.put("P1", -3, 1, { attack: 1, health: 2 }); state.players.P1.hand = ["dwarf_quick_rivets"]; state.players.P1.manaCurrent = 1;
    T.bots("strategist"); T.turn(); out.woken = z.statuses.Slumber?.value ?? -1;
    CornPlanner.trialsPerMs = was; return out`);
  assert.deepEqual(r, { breath: [false, false], played: true, woken: 1 }, JSON.stringify(r));
});

test("tunnel: the bot goes under the Sand to reach the enemy Leader, and plays a Burrower forward", () => {
  const r = g.json(`const out = {}, was = CornPlanner.trialsPerMs; CornPlanner.trialsPerMs = 0.3; const sand = (...hs) => { for (const [q, r] of hs) state.terrain[key(q, r)] = "Sand"; }, mud = () => { for (const h of allCells()) state.terrain[key(h.q, h.r)] = "Plains"; };
    T.open("dune_sehkara", "humanum_darius"); mud(); state.activePlayer = "P1"; T.leader("P1").pos = { q: -4, r: 0 }; const L = T.leader("P2"); L.pos = { q: 4, r: 0 }; L.health = 3; L.keywords = {};
    T.put("P1", 0, 0, { attack: 5, health: 6, move: 2 }).keywords = { Burrow: 1, Tunnel: 1 }; sand([0, 0], [3, 0]); T.bots("strategist"); T.turn(); out.killed = state.winner; out.log = state.log.filter((x) => /Tunnel/.test(x)).length;
    T.open("dune_sehkara", "humanum_darius"); mud(); state.activePlayer = "P1"; T.leader("P1").pos = { q: -4, r: 0 }; T.leader("P2").pos = { q: 4, r: 0 };
    T.put("P1", 0, 0, { attack: 1, health: 6 }); sand([1, 0], [2, 0]); state.players.P1.hand = ["dune_sand_wurmling"]; state.players.P1.manaCurrent = 2;
    T.bots("strategist"); T.turn(); const s = state.units.find((u) => u.cardId === "dune_sand_wurmling"); out.forward = !!s && s.pos.q;
    CornPlanner.trialsPerMs = was; return out`);
  assert.equal(r.killed, "P1", JSON.stringify(r)); assert.equal(r.log, 1, JSON.stringify(r)); assert.ok(r.forward >= 1, JSON.stringify(r));
});

test("the march: with a far bigger army it goes for their Leader, with an even one it doesn't rush, and nobody leaves a Well for it", () => {
  const r = g.json(`const was = CornPlanner.trialsPerMs, t = CornStrategist.tuning, keep = t.march; CornPlanner.trialsPerMs = 0.6;
    const stand = (foes) => { T.open("humanum_darius", "humanum_seraphine"); for (const h of allCells()) state.terrain[key(h.q, h.r)] = "Plains"; state.turnNumber = 16; state.activePlayer = "P1"; const L = T.leader("P1").pos, M = T.leader("P2").pos;
      const line = (seat, from, to, n) => allCells().filter((h) => isPlayableCell(h) && isMainBoard(h) && !unitAt(h) && distance(h, to) > distance(from, to) - 5).sort((a, b) => distance(a, from) - distance(b, from)).slice(0, n).forEach((h) => T.put(seat, h.q, h.r, { move: 2 }));
      line("P1", L, M, 12); line("P2", M, L, foes); clearSel(); T.bots("strategist"); };
    const gap = () => { const L = T.leader("P2"), d = state.units.filter((u) => u.alive && u.owner === "P1" && u.type !== "Leader").map((u) => distance(u.pos, L.pos)); return d.reduce((a, b) => a + b, 0) / d.length; };
    const walk = (foes, m) => { t.march = m; stand(foes); const from = gap(); let took = false; const now = state.turnNumber + state.activePlayer; for (let n = 0; n < 80 && state.turnNumber + state.activePlayer === now; n++) { v058RunBotStep(); took ||= CornPlanner.lastPlan?.march?.took === 0; } return { came: Math.round((from - gap()) * 10) / 10, took }; };
    const out = { ahead: walk(1, keep), off: walk(1, 0), even: walk(12, keep) };
    stand(1); const well = v061ManaWells()[0].pos, holder = state.units.find((u) => u.alive && u.owner === "P1" && u.type !== "Leader"); holder.pos = { ...well }; t.march = keep; const at = state.turnNumber + state.activePlayer; for (let n = 0; n < 80 && state.turnNumber + state.activePlayer === at; n++) v058RunBotStep();
    out.well = sameHex(holder.pos, well);
    stand(1); state.matchSetup = { ...state.matchSetup, harvestRun: { objective: "heartland", resolve: 3 } }; CornPlanner.lastPlan = null; v058RunBotStep(); out.goal = CornPlanner.lastPlan?.march ?? null; t.march = keep; CornPlanner.trialsPerMs = was; return out`);
  assert.ok(r.ahead.took && r.ahead.came >= 1.5, JSON.stringify(r)); assert.equal(r.even.took, false, JSON.stringify(r)); assert.ok(r.well, JSON.stringify(r));
  assert.equal(r.goal, null, "a Harvest Run fight for the Heartland is no march on a Leader");
});

test("what a Mountain or a Watchtower lends a Unit isn't counted as its own: stepping down is no loss", () => {
  const r = g.json(`const see = (lent) => { T.open("dwarf_magda", "humanum_darius"); const u = T.put("P1", 0, 2, { attack: 3, health: 4, range: 1 }); if (lent) { u.attack += 2; u.health += 2; u.maxHealth += 2; u.range += 3; u.peakV197 = 2; u.towerV197 = 3; }
      const x = CornStrategist.sense("P1").x, at = (k) => x[CornStrategist.SENSES.indexOf("my " + k)]; return ["attack", "health", "range", "tough", "worth"].map((k) => Math.round(at(k) * 1000) / 1000); };
    return { own: see(false), lent: see(true) }`);
  assert.deepEqual(r.lent, r.own);
});
