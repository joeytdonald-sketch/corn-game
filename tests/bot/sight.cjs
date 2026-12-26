// Does the bot see who can hit whom? At the end of some turns it asks the bot which enemies each Unit of the
// side to move can hit next turn, and for how much. Then the turn starts and every Unit is walked through the
// game's own legal moves and attacks. Lists what the bot sees that can't happen, and what it misses.
//   node tests/bot/sight.cjs [bot] [games] [first game] [every n-th turn] [thinking per ms]
"use strict";
const { game, load } = require("./scene.cjs");
const g = game(), lv = load(g, process.argv[2] || "strategist");
const GAMES = Number(process.argv[3] || 6), FIRST = Number(process.argv[4] || 0), EVERY = Number(process.argv[5] || 3), TPM = Number(process.argv[6] || 0.03);
const PAIRS = [["dune_sehkara", "nereid_ondine"], ["sylph_zephyra", "daemon_karzul"], ["dune_yusef", "humanum_darius"], ["elphin_nyxa", "nereid_leader"], ["sylph_voltaris", "elphin_oakheart"], ["daemon_malgrith", "humanum_seraphine"],
  ["elphin_oakheart", "dune_sehkara"], ["humanum_darius", "sylph_zephyra"], ["nereid_leader", "dune_yusef"], ["daemon_karzul", "elphin_nyxa"], ["humanum_seraphine", "sylph_voltaris"], ["nereid_ondine", "daemon_malgrith"]];
g.run(`render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = ${TPM};
  T.truth = function (seat) { // the state is the start of seat's turn; returns { unit: { target: damage } }
    return CornPlanner.internals.sandbox(() => {
      const root = JSON.stringify(state), out = {};
      for (const { id } of JSON.parse(root).units.filter((u) => u.alive && u.owner === seat)) {
        state = JSON.parse(root); clearSel();
        const me = () => state.units.find((u) => u.id === id), u = me(), best = new Map(), key = (h) => h.q + "," + h.r;
        out[id] = {};
        if (canActWith(u) || u.remainingAP < 1) continue;
        // Two rules give one free step a turn each: riding a Tailwind, and a ranged Unit skirmishing back.
        const list = [{ pos: { ...u.pos }, ap: u.remainingAP, wind: !!state.tailwindUsed?.[id], back: u.skirmishKey }]; best.set(key(u.pos), u.remainingAP);
        for (let i = 0; i < list.length; i++) {
          const c = list[i]; if (best.get(key(c.pos)) > c.ap) continue;
          u.pos = { ...c.pos }; u.remainingAP = c.ap; u.skirmishKey = c.back; state.tailwindUsed = { ...(state.tailwindUsed || {}), [id]: c.wind };
          for (const h of legalMoves(u)) {
            const cost = movementCost(u, h), ap = c.ap - cost; if (ap < 0 || (best.get(key(h)) ?? -1) >= ap) continue;
            const wind = cost === 0 && !c.wind && (state.tailwindTiles || []).some((t) => t.pos ? t.pos.q === h.q && t.pos.r === h.r : t.q === h.q && t.r === h.r);
            best.set(key(h), ap); list.push({ pos: { q: h.q, r: h.r }, ap, wind: c.wind || wind, back: cost === 0 && !wind ? state.turnNumber + ":" + state.activePlayer : c.back });
          }
        }
        u.skirmishKey = list[0].back;
        const spots = list.filter((c) => best.get(key(c.pos)) === c.ap && c.ap >= 1).sort((a, b) => b.ap - a.ap), from = {};
        for (const c of spots) { u.pos = { ...c.pos }; u.remainingAP = c.ap; for (const t of legalAttacks(u)) if (t.owner !== seat) (from[t.id] ??= []).push(c); }
        for (const t in from) {
          let most = 0;
          for (const c of from[t].slice(0, 2)) {
            state = JSON.parse(root); const m = me(), foe = state.units.find((x) => x.id === t); if (!foe) continue;
            m.pos = { ...c.pos }; m.remainingAP = c.ap; m.health = 99; m.maxHealth = 99; foe.health = foe.maxHealth = 99;
            for (let k = 0; k < 4; k++) { const mm = me(); clearSel(); if (!mm?.alive || mm.remainingAP < 1) break; try { selectUnit(id); if (!(legalCache?.attacks || []).some((x) => x.id === t)) break; onHexClick({ ...state.units.find((x) => x.id === t).pos }); } catch { break; } }
            most = Math.max(most, 99 - (state.units.find((x) => x.id === t)?.health ?? 99));
          }
          out[id][t] = most;
        }
      }
      return out;
    });
  };`);
const rows = [];
// UNTIL=<ms since 1970> starts no more games after that time.
for (let n = FIRST; n < FIRST + GAMES; n++) {
  const [a, b] = PAIRS[n % PAIRS.length];
  g.ctx.Q = { a, b, lv, seed: "sight-" + n, every: EVERY };
  if (process.env.UNTIL && Date.now() > Number(process.env.UNTIL)) { console.log(`(stopped after ${n - FIRST} games)`); break; }
  rows.push(...g.json(`T.start(Q.a, Q.b, Q.seed); T.bots(Q.lv); const B = BOTS[Q.lv] || CornStrategist, out = [], real = endTurn; let k = 0, turns = 0;
    const tell = (u) => ({ n: u.name, l: u.type === "Leader", kw: Object.keys(u.keywords || {}), st: Object.keys(u.statuses || {}).filter((s) => u.statuses[s]), ground: String(terrainAt(u.pos)), move: u.move, range: u.range, atk: u.attack, at: u.pos.q + "," + u.pos.r });
    endTurn = function () {
      if (window.CORN_TRIAL_RUN || state.winner || ++turns % Q.every) return real.apply(this, arguments);
      const next = state.activePlayer === "P1" ? "P2" : "P1", seen = B.survey(next).mine, r = real.apply(this, arguments);
      if (state.winner || state.activePlayer !== next) return r;
      const truth = T.truth(next), who = {}; for (const u of state.units) if (u.alive) who[u.id] = tell(u);
      for (const s of seen) { if (!truth[s.id]) continue; for (const t in who) { const p = s.deals[t] || 0, w = truth[s.id][t]; if (!p && w === undefined) continue; out.push({ round: state.turnNumber, a: who[s.id], t: who[t], saw: p, real: w ?? null }); } }
      return r;
    };
    while (!state.winner && state.turnNumber <= 26 && k++ < 4000) v058RunBotStep();
    endTurn = real; return out`).map((x) => ({ game: a + " v " + b, ...x })));
}
const kind = (x) => (x.real === null ? "ghost" : !x.saw ? "unseen" : x.saw > x.real ? "over" : x.saw < x.real ? "under" : "right");
const count = {}; for (const x of rows) count[kind(x)] = (count[kind(x)] || 0) + 1;
const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "-");
console.log(`${GAMES} games, ${rows.length} attacks seen or possible: right ${pct(count.right || 0, rows.length)}, reaches in the bot's eyes only ${pct(count.ghost || 0, rows.length)}, possible but not seen ${pct(count.unseen || 0, rows.length)}, damage too high ${pct(count.over || 0, rows.length)}, too low ${pct(count.under || 0, rows.length)}`);
for (const k of ["ghost", "unseen", "over", "under"]) {
  const tags = (x) => [...x.a.kw.map((w) => "attacker " + w), ...x.a.st.map((w) => "attacker is " + w), "attacker on " + x.a.ground, ...x.t.kw.map((w) => "target " + w), ...x.t.st.map((w) => "target is " + w), "target on " + x.t.ground, x.a.range > 1 ? "attacker ranged" : "attacker melee", x.t.l ? "target Leader" : "target Unit"];
  const by = {}; for (const x of rows) for (const w of new Set(tags(x))) { by[w] ??= [0, 0]; by[w][0] += kind(x) === k; by[w][1]++; }
  const base = (count[k] || 0) / rows.length;
  const top = Object.entries(by).filter(([, v]) => v[0] >= 4 && v[0] / v[1] > base * 1.5).sort((x, y) => y[1][0] * (y[1][0] / y[1][1]) - x[1][0] * (x[1][0] / x[1][1])).slice(0, 12);
  console.log(`\n${{ ghost: "SEEN BUT IMPOSSIBLE", unseen: "POSSIBLE BUT NOT SEEN", over: "DAMAGE TOO HIGH", under: "DAMAGE TOO LOW" }[k]}: ${count[k] || 0}. Most often with: ${top.map(([w, v]) => `${w} ${v[0]} of ${v[1]}`).join(", ") || "-"}`);
  const bad = rows.filter((x) => kind(x) === k);
  for (const x of bad.filter((y, i) => i % Math.max(1, Math.ceil(bad.length / 6)) === 0)) console.log(`  round ${x.round}: ${x.a.n} (${x.a.atk} attack, move ${x.a.move}, range ${x.a.range}, on ${x.a.ground}, ${[...x.a.kw, ...x.a.st].join(" ")}) at ${x.a.at} on ${x.t.n} (${[...x.t.kw, ...x.t.st].join(" ")}, on ${x.t.ground}) at ${x.t.at}: saw ${x.saw}, real ${x.real}`);
}
process.exit(0);
