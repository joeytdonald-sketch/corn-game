// Does the bot foresee what the enemy does? At the end of each turn it says which of its Units the reply will
// destroy and what its Leader will lose. Then the enemy really plays, and the two are compared.
//   node tests/bot/foresight.cjs [bot] [games] [first game] [thinking per ms]      UNTIL=<ms since 1970> starts no more games after that
"use strict";
const { game, load } = require("./scene.cjs");
const g = game({ fast: true }), lv = load(g, process.argv[2] || "strategist");
const GAMES = Number(process.argv[3] || 4), FIRST = Number(process.argv[4] || 0), TPM = Number(process.argv[5] || 0.15);
const PAIRS = [["humanum_darius", "daemon_karzul"], ["elphin_nyxa", "nereid_ondine"], ["sylph_voltaris", "humanum_seraphine"], ["dune_yusef", "elphin_oakheart"], ["daemon_malgrith", "nereid_leader"], ["sylph_zephyra", "elphin_nyxa"], ["nereid_ondine", "humanum_darius"], ["daemon_karzul", "sylph_voltaris"]];
g.run(`render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = ${TPM}`);
const units = [], turns = [];
for (let n = FIRST; n < FIRST + GAMES; n++) {
  if (process.env.UNTIL && Date.now() > Number(process.env.UNTIL)) { console.log(`(stopped after ${n - FIRST} games)`); break; }
  const [a, b] = PAIRS[n % PAIRS.length];
  g.ctx.Q = { a, b, lv, seed: "foresight-" + n };
  const r = g.json(`T.start(Q.a, Q.b, Q.seed); T.bots(Q.lv); const B = BOTS[Q.lv] || CornStrategist, units = [], turns = [], real = endTurn; let k = 0, told = null;
    const text = (x) => typeof x === "string" ? x : x.text || JSON.stringify(x);
    endTurn = function () {
      if (window.CORN_TRIAL_RUN || state.winner) return real.apply(this, arguments);
      const seat = state.activePlayer;
      if (told && told.seat !== seat) { // the enemy has just played its turn
        const alive = {}; for (const u of state.units) if (u.alive) alive[u.id] = u.health;
        const log = state.fullLog.slice(told.log).map(text), L = told.leader;
        turns.push({ round: state.turnNumber, foe: state.players[seat].leaderId || "", leaderWas: L.hp, leaderSaw: L.hp - (told.f.health[L.id] ?? 0), leaderLost: L.hp - (alive[L.id] ?? 0), left: (log.join(" ").match(/ casts /g) || []).length });
        for (const u of told.mine) { const saw = !(u.id in told.f.health), lost = !(u.id in alive); if (!saw && !lost) { units.push({ kind: "safe" }); continue; }
          const last = log.filter((x) => x.includes(u.n)), why = last.filter((x) => /attacks|damage|destroy|casts|Poison|Flame|dies/.test(x)).slice(0, 3).join(" / ");
          units.push({ kind: saw && lost ? "both" : saw ? "saw" : "lost", n: u.n, hp: u.hp, cost: u.cost, round: state.turnNumber, spell: lost && !log.some((x) => x.includes("attacks " + u.n)), why: why.slice(0, 260) }); }
      }
      const f = B.foresee(seat), L = T.leader(seat);
      const out = real.apply(this, arguments);
      told = f && L ? { seat, f, log: state.fullLog.length, leader: { id: L.id, hp: L.health }, mine: state.units.filter((u) => u.alive && u.owner === seat && u.type !== "Leader").map((u) => ({ id: u.id, n: u.name, hp: u.health, cost: CARD_DB[u.cardId]?.cost ?? 1 })) } : null;
      return out;
    };
    while (!state.winner && state.turnNumber <= 34 && k++ < 5000) v058RunBotStep();
    endTurn = real; return { units, turns }`);
  units.push(...r.units.map((x) => ({ game: a + " v " + b, ...x }))); turns.push(...r.turns);
}
const n = (k) => units.filter((x) => x.kind === k).length, pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "-"), both = n("both"), saw = n("saw"), lost = n("lost");
console.log(`${turns.length} replies, ${units.length} Units. Really lost ${both + lost}: foreseen ${pct(both, both + lost)}. Foreseen losses ${both + saw}: came true ${pct(both, both + saw)}.`);
const mana = (k) => units.filter((x) => x.kind === k).reduce((s, x) => s + x.cost, 0);
console.log(`in Mana: lost ${mana("both") + mana("lost")}, foreseen ${mana("both") + mana("saw")}, both ${mana("both")}`);
const sp = units.filter((x) => x.kind === "lost" || x.kind === "both"), S = sp.filter((x) => x.spell), A = sp.filter((x) => !x.spell);
console.log(`lost to attacks ${A.length}, foreseen ${pct(A.filter((x) => x.kind === "both").length, A.length)}; to anything else ${S.length}, foreseen ${pct(S.filter((x) => x.kind === "both").length, S.length)}`);
const hit = turns.filter((t) => t.leaderLost > 0), said = turns.filter((t) => t.leaderSaw > 0);
console.log(`own Leader hurt on ${hit.length} turns, foreseen ${pct(hit.filter((t) => t.leaderSaw > 0).length, hit.length)}; foreseen on ${said.length}, came true ${pct(said.filter((t) => t.leaderLost > 0).length, said.length)}; lost ${hit.reduce((s, t) => s + t.leaderLost, 0)} Health, foreseen ${said.reduce((s, t) => s + t.leaderSaw, 0)}`);
for (const k of ["lost", "saw"]) { const l = units.filter((x) => x.kind === k); console.log(k === "lost" ? "\nLOST BUT NOT FORESEEN" : "\nFORESEEN BUT NOT LOST"); for (const x of l.filter((y, i) => i % Math.max(1, Math.ceil(l.length / 14)) === 0)) console.log(`  ${x.game} r${x.round} ${x.n} (cost ${x.cost}, ${x.hp} Health): ${x.why || "-"}`); }
process.exit(0);
