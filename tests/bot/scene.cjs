// Shared helpers for the bot tests: start a match, set up a position, play a bot's turn.
"use strict";
const path = require("path"), fs = require("fs");
const { boot } = require("./harness.cjs");
const ROOT = path.resolve(__dirname, "../..");
// opts.fast: three times as fast, but only one game() per process (see harness.cjs).
function game(opts) {
  const b = boot(ROOT, opts);
  const real = b.errors.filter((e) => !e.startsWith("(inline)"));
  if (real.length) throw new Error("scripts failed to load:\n" + real.join("\n"));
  b.run(`
    v058BotSeats = () => ["P1", "P2"]; V058_PLAYTEST_BOT.delayMs = 1e9;
    window.BOTS = window.CornStrategist ? { strategist: CornStrategist } : {};
    if (window.CornStrategist && "slice" in CornStrategist.tuning) CornStrategist.tuning.slice = 0; // one step, one move: play thinks in slices, a test asks for that itself
    window.T = {
      start(l1, l2, seed = "bot-test", preset = "balanced", more = null) {
        const F = (l) => LEADER_DB[l].faction;
        startConfiguredMatch({ version: "v0.66", createdAt: "test-" + seed, p1Faction: F(l1), p1Leader: l1, p2Faction: F(l2), p2Leader: l2, terrainPreset: preset, terrainSeed: seed,
          includeFlood: false, startingHandSize: 5, startingMana: 3, devTerrain: false, opponentMode: "bot", botControls: "P1,P2", p1Deck: "leader_" + l1, p2Deck: "leader_" + l2, newTiles: false, heartland: true, ...(more || {}) });
        for (const bot of Object.values(window.BOTS)) bot.reset();
      },
      bots(a, b) { CornPlanner.seatOverride = { P1: { level: a, personality: "tactician" }, P2: { level: b || a, personality: "tactician" } }; },
      // An open board with both Leaders far apart and no hands.
      open(l1 = "humanum_darius", l2 = "nereid_leader") {
        T.start(l1, l2);
        state.terrain = {}; state.flames = {}; state.glassV160 = {}; state.turnNumber = 6;
        for (const p of ["P1", "P2"]) { state.players[p].hand = []; state.players[p].manaCurrent = 0; }
        clearSel();
      },
      leader: (seat) => state.units.find((u) => u.owner === seat && u.type === "Leader"),
      put(owner, q, r, o = {}) {
        const u = { id: "t" + state.nextId++, owner, name: o.name || "Test Unit", type: "Unit", pos: { q, r }, attack: 3, health: 4, maxHealth: o.health || 4, move: 3, remainingAP: o.move ?? 3, range: 1, facing: 0, keywords: {}, statuses: {}, artifacts: [], attacksMade: 0, alive: true, expended: false, cardId: "test_unit", artifactCardIds: [], ...o };
        state.units.push(u); return u;
      },
      fixture(name) {
        T.start(name.f.matchSetup.p1Leader, name.f.matchSetup.p2Leader, "fix");
        for (const k of ["players", "units", "buildings", "terrain"]) state[k] = JSON.parse(JSON.stringify(name.f[k]));
        state.winner = null; state.flames = {}; state.activePlayer = "P2"; state.turnNumber = 14;
        for (const u of state.units) { if (u.type === "Leader" && u.health <= 0) { u.health = 8; u.alive = true; } if (u.owner === "P2" && u.alive) { u.remainingAP = u.move; u.attacksMade = 0; } }
        state.players.P2.manaCurrent = state.players.P2.manaMax; clearSel();
      },
      // Plays the active seat's whole turn. Returns the number of steps.
      turn(limit = 80) { const t = state.turnNumber + state.activePlayer; let n = 0; while (!state.winner && state.turnNumber + state.activePlayer === t && n < limit) { v058RunBotStep(); n++; } return n; }
    };
    function clearSel() { selectedUnitId = null; selectedCardIndex = null; selectedSpellSourceId = null; spellProgress = null; mode = "unit"; legalCache = emptyLegalCache(); }
  `);
  b.fixture = (name) => { b.ctx.FIX = { f: JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures", name + ".json"), "utf8")) }; b.run("T.fixture(FIX)"); };
  b.json = (code) => JSON.parse(b.run(`JSON.stringify((() => { ${code} })() ?? null)`));
  return b;
}
// Adds a bot to the game and returns its level name. "strategist@<commit>" is the Strategist as it was in
// that commit, "strategist?beam=8,look=0" has other settings, "strategist?brain=mind.json" another judgement. tag keeps two of the same apart.
function load(g, spec, tag = "") {
  const [, name, commit, settings] = /^([^@?]+)(?:@([^?]+))?(?:\?(.*))?$/.exec(spec);
  if (name !== "strategist" || (!commit && !settings && !tag)) return name;
  const level = spec + tag;
  const code = commit ? require("child_process").execFileSync("git", ["show", commit + ":strategist-bot.js"], { cwd: __dirname }).toString() : fs.readFileSync(path.join(ROOT, "strategist-bot.js"), "utf8");
  g.run(`{ const keep = window.CornStrategist; ${code.replace('const LEVEL = "strategist"', "const LEVEL = " + JSON.stringify(level))}\n BOTS[${JSON.stringify(level)}] = window.CornStrategist; window.CornStrategist = keep; }`);
  for (const pair of (settings || "").split(",").filter(Boolean)) { const [k, v] = pair.split("=");
    if (k === "brain") { g.ctx.SET = { level, m: JSON.parse(fs.readFileSync(v, "utf8").replace(/^[^{]*/, "").replace(/;\s*$/, "")) }; g.run("BOTS[SET.level].learn(SET.m)"); continue; }
    g.ctx.SET = { level, k, v: /^-?[\d.]+$/.test(v) ? Number(v) : v }; g.run("if (!(SET.k in BOTS[SET.level].tuning)) throw new Error('no setting ' + SET.k); BOTS[SET.level].tuning[SET.k] = SET.v"); }
  return level;
}
// From now on SEEN (when it is an array) collects what the position looked like each time a side ended its turn:
// [seat, round, hand-made score, ...CornStrategist.sense]. This is what tests/bot/learn/train.cjs learns from.
function record(g) {
  g.run(`window.SEEN = null; { const before = endTurn; endTurn = function () {
    if (SEEN && !window.CORN_TRIAL_RUN && !state.winner) { const p = state.activePlayer, r = CornStrategist.sense(p); SEEN.push([p === "P1" ? 1 : 2, state.turnNumber, Math.round(r.hand * 10) / 10, ...r.x.map((v) => Math.round(v * 1000) / 1000)]); }
    return before.apply(this, arguments); }; }`);
}
module.exports = { game, load, record };
