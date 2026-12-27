// A quick strength check, no full games: random mid-game battles made from real cards. Each bot plays
// one turn of each. Counts Leader kills made, and turns that end with its own Leader open to a kill.
//   node tests/bot/positions.cjs [positions] [levels,comma,separated] [first seed]
// Armies start close together with 8 Units a side, so most positions hold a kill or a danger.
"use strict";
const { game } = require("./scene.cjs");
const g = game();
const N = Number(process.argv[2] || 24), LEVELS = (process.argv[3] || "normal,hard,strategist").split(","), FROM = Number(process.argv[4] || 0);
g.run(`
  render = renderBoard = renderHand = function () {};
  T.battle = function (seed) {
    let x = 7 + seed * 7919; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, pick = (a) => a[Math.floor(rnd() * a.length)];
    const A = ["daemon_karzul","daemon_malgrith","elphin_nyxa","elphin_oakheart","humanum_darius","humanum_seraphine","nereid_leader","nereid_ondine","sylph_voltaris","sylph_zephyra","dune_sehkara","dune_yusef"];
    const l1 = pick(A), l2 = pick(A.filter((l) => LEADER_DB[l].faction !== LEADER_DB[l1].faction));
    T.start(l1, l2, "battle-" + seed);
    state.turnNumber = 10; state.activePlayer = "P1";
    const cells = allCells().filter((h) => isMainBoard(h) && terrainAt(h) !== Terrain.MOUNTAIN && !v061IsManaWell(h));
    const free = (f) => pick(cells.filter((h) => f(h) && !unitAt(h)));
    for (const seat of ["P1", "P2"]) {
      const s = seat === "P1" ? 1 : -1, lead = T.leader(seat), p = state.players[seat];
      lead.pos = { ...free((h) => h.r * s >= 1 && h.r * s <= 3) }; lead.health = 5 + Math.floor(rnd() * 6);
      const pool = p.deck.concat(p.hand).filter((id) => CARD_DB[id].type === "Unit" && CARD_DB[id].cost <= 5);
      for (let i = 0; i < 8; i++) { const h = free((h) => h.r * s >= -2 && h.r * s <= 3); const u = makeUnitFromCard(CARD_DB[pick(pool)], seat, { ...h }); if (!state.units.includes(u)) state.units.push(u); u.pos = { ...h }; u.health = Math.max(1, u.health - Math.floor(rnd() * 3)); }
      p.manaMax = 8; p.manaCurrent = 8; p.turnsTaken = 9;
    }
    for (const u of state.units) { u.remainingAP = u.move; u.attacksMade = 0; delete u.arrivedV015812; }
    clearSel();
    return l1 + " v " + l2;
  };
`);
const sum = {};
for (const l of LEVELS) sum[l] = { won: 0, open: 0, lost: 0, taken: 0, ms: 0, errors: 0 };
for (let i = FROM; i < FROM + N; i++) {
  const row = [];
  for (const l of LEVELS) {
    g.ctx.Q = { i, l };
    const r = g.json(`const name = T.battle(Q.i); T.bots(Q.l); const foes = state.units.filter((u) => u.owner === "P2").length;
      const w = (seat) => state.units.filter((u) => u.alive && u.owner === seat && u.type !== "Leader").reduce((n, u) => n + u.attack + Math.max(0, u.health), 0);
      const b = w("P2"), t = performance.now(); T.turn(); const ms = performance.now() - t;
      const won = state.winner === "P1", lost = state.winner === "P2";
      return { name, won, lost, ms, taken: b - w("P2"), open: !won && !lost && !!CornStrategist.findKill("P2", 6000), errors: state.fullLog.filter((x) => /planner error/.test(x)).length }`);
    const s = sum[l]; s.won += r.won; s.lost += r.lost; s.open += r.open; s.ms += r.ms; s.errors += r.errors; if (!r.won) s.taken += r.taken;
    row.push(`${l}: ${r.won ? "KILL" : r.lost ? "lost" : r.open ? "open to a kill" : "safe"} (${(r.ms / 1000).toFixed(1)}s)`);
    if (l === LEVELS[0]) row.unshift(`#${i} ${r.name}`);
  }
  console.log(row.join(" | "));
}
console.log("\nbot         kills  left open  lost  damage dealt  seconds a turn  errors");
for (const l of LEVELS) { const s = sum[l]; console.log(l.padEnd(12), String(s.won).padEnd(6), String(s.open).padEnd(10), String(s.lost).padEnd(5), String(s.taken).padEnd(13), (s.ms / N / 1000).toFixed(1).padEnd(15), s.errors); }
process.exit(0);
