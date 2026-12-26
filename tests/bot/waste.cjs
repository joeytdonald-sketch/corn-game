// Does a bot play its cards? Short games between random Leaders; counts turns that end with a Unit in hand it could
// have paid for and placed. A learned judgement can teach itself to hoard: this should stay at or near 0%.
//   node tests/bot/waste.cjs [bot spec] [games 6] [trials per ms 0.12]
"use strict";
const { game, load } = require("./scene.cjs");
const spec = process.argv[2] || "strategist", games = Number(process.argv[3] || 6);
const g = game(), level = load(g, spec);
g.run(`render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = ${Number(process.argv[4] || 0.12)}; window.WASTE = {};
  { const before = endTurn; endTurn = function () {
    if (!window.CORN_TRIAL_RUN && !state.winner) {
      const seat = state.activePlayer, p = state.players[seat], w = (WASTE[T.leader(seat)?.cardId] ||= [0, 0, 0]);
      w[0] += 1; w[1] += p.manaCurrent; w[2] += p.hand.some((id) => CARD_DB[id].type === "Unit" && CARD_DB[id].cost <= p.manaCurrent && legalSpawns(id, seat).length) ? 1 : 0;
    }
    return before.apply(this, arguments); }; }`);
const L = ["daemon_karzul", "elphin_nyxa", "humanum_darius", "nereid_leader", "sylph_voltaris", "dune_sehkara", "daemon_malgrith", "elphin_oakheart", "humanum_seraphine", "nereid_ondine", "sylph_zephyra", "dune_yusef"];
for (let i = 0; i < games; i++) {
  const a = L[(i * 2) % 12], b = L[(i * 2 + 1 + (Math.floor(i / 6) % 4) * 2) % 12];
  g.ctx.Q = { a, b, seed: "waste-" + i, level };
  g.run("T.start(Q.a, Q.b, Q.seed); T.bots(Q.level); for (let i = 0; i < 4000 && state.turnNumber <= 22 && !state.winner; i++) v058RunBotStep(); 0");
}
const w = g.json("return WASTE"), all = Object.values(w).reduce((t, x) => t.map((v, i) => v + x[i]), [0, 0, 0]);
console.log(`${spec.replace(/brain=\S*\//, "brain=")}: ${(all[2] / all[0] * 100).toFixed(0)}% of ${all[0]} turns end with a playable Unit in hand, ${(all[1] / all[0]).toFixed(1)} Mana unspent on average`);
console.log("  " + Object.entries(w).map(([l, x]) => `${l.replace(/^.*?_/, "")} ${(x[2] / x[0] * 100).toFixed(0)}%`).join("  "));
process.exit(0);
