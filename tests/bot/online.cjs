// Whole games in which each side only ever holds what the server would send it: after every step the state goes through
// JSON, the server puts hidden cards back, and the next viewer gets a copy with the other hand and deck hidden.
//   node tests/bot/online.cjs <games 2> <first 0>   Counts as one sim worker, about 2 minutes a game.
"use strict";
const path = require("path"), { game, load } = require("./scene.cjs");
const SRV = require("url").pathToFileURL(path.join(__dirname, "../../server/hidden-cards.js")).href;
const P = [["humanum_darius", "nereid_leader"], ["elphin_nyxa", "daemon_malgrith"], ["sylph_voltaris", "dune_sehkara"], ["dune_yusef", "nereid_ondine"], ["daemon_karzul", "elphin_oakheart"], ["humanum_seraphine", "sylph_zephyra"]];
(async () => {
  const { redactSnapshot, resolveHiddenCards, isHiddenToken } = await import(SRV), none = new Set();
  const g = game({ fast: true }); const lvl = load(g, "normal");
  g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.6;");
  for (let n = +process.argv[3] || 0, end = n + (+process.argv[2] || 2); n < end; n++) {
    const [l1, l2] = P[n % 6]; g.ctx.Q = { l1, l2, seed: "online-" + n, preset: ["balanced", "watery", "forested", "rugged"][n % 4], lvl };
    g.run("T.start(Q.l1, Q.l2, Q.seed, Q.preset, {}); T.bots(Q.lvl, Q.lvl);");
    const known = new Set(g.json("return Object.keys(CARD_DB)")); let full = g.json("return state"), steps = 0, bad = 0, err = {}, seen = new Set();
    const count = (s) => ["P1", "P2"].map((p) => ["hand", "deck"].reduce((k, z) => k + (s.players[p][z]?.length || 0), 0));
    while (!full.winner && full.turnNumber <= 18 && steps < 4000) {
      const viewer = full.activePlayer; g.ctx.V = JSON.stringify(redactSnapshot({ state: full }, { viewer, botSeats: none }).state); g.run("state = JSON.parse(V)");
      try { g.run("v058RunBotStep()"); } catch (e) { const k = String(e.message).slice(0, 110); err[k] = (err[k] || 0) + 1; if (++bad > 5) break; }
      const sent = g.json("return state"); steps++;
      try { full = resolveHiddenCards({ state: sent }, { state: full }, { committer: viewer, botSeats: none }).state; } catch (e) { err["server: " + e.message] = 1; break; }
      for (const p of ["P1", "P2"]) for (const z of ["hand", "deck", "discard"]) if ((full.players[p][z] || []).some((c) => isHiddenToken(c) || !known.has(c))) err["unknown card left in " + z] = 1;
      for (const u of full.units) if (u.owner && u.cardId) seen.add(u.cardId);
    }
    const oops = (full.fullLog || []).filter((l) => /error|undefined|NaN|hidden:/i.test(l)).slice(0, 3);
    console.log(n, l1, "v", l2, "winner", full.winner || "-", "round", full.turnNumber, "steps", steps, "units seen", seen.size, "cards left", count(full).join("/"), JSON.stringify(err), JSON.stringify(oops));
  }
  process.exit(0);
})();
