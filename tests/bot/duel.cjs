// Play against a bot by hand, one command at a time (for finding its weak spots). The match is kept in a file.
//   node tests/bot/duel.cjs <save.json> new <my Leader> <bot's Leader> [seed] [bot spec]
//   node tests/bot/duel.cjs <save.json> "u:t12>3,-1" "c:card_id>0,4" "end"     several commands in a row; no command: show
// u:<unit>>q,r walks or attacks (what a click would do); c:<card>>q,r[>q,r] plays a card; a:<unit>[>q,r] uses its ability; r:<unit> lists where it can go.
"use strict";
const fs = require("fs"), { game, load } = require("./scene.cjs");
const [file, ...cmds] = process.argv.slice(2);
const g = game();
g.run("render = renderBoard = renderHand = function () {}; CornPlanner.trialsPerMs = 0.3");
let save;
if (cmds[0] === "new") {
  const [, mine, theirs, seed = "duel", spec = "strategist"] = cmds;
  save = { mine, theirs, seed, spec, me: "P1" };
} else save = JSON.parse(fs.readFileSync(file, "utf8"));
const level = load(g, save.spec, save.spec === "strategist" ? "" : "");
g.ctx.Q = { ...save, level };
g.run("T.start(Q.mine, Q.theirs, Q.seed); T.bots(Q.level); v058BotSeats = () => ['P2']; if (Q.state) state = JSON.parse(Q.state); clearSel(); window.ME = Q.me;");
g.run(`window.SHOW = () => {
  const me = state.players[ME], foe = state.players.P2, L = T.leader("P2"), M = T.leader(ME), out = [];
  const line = (u) => { const kw = Object.entries(u.keywords || {}).filter(([, v]) => v).map(([k, v]) => k + (v > 1 ? v : "")).join(" "), st = Object.entries(u.statuses || {}).map(([k, v]) => k + (v?.value ? v.value : "")).join(" ");
    return u.id + " " + u.name + (u.type === "Leader" ? " LEADER" : "") + " @" + u.pos.q + "," + u.pos.r + " atk" + u.attack + " hp" + u.health + " ap" + u.remainingAP + "/" + u.move + " rng" + (u.range || 1) + (u.attacksMade ? " (attacked)" : "") + (kw ? " [" + kw + "]" : "") + (st ? " {" + st + "}" : "") + " | to foe Leader " + distance(u.pos, L.pos) + ", to mine " + distance(u.pos, M.pos) + (terrainAt(u.pos) ? " on " + terrainAt(u.pos) : ""); };
  out.push("ROUND " + state.turnNumber + ", " + state.activePlayer + " to play" + (state.winner ? ", WINNER " + state.winner : "") + " | Mana " + me.manaCurrent + "/" + me.manaMax + " | foe hand " + foe.hand.length);
  out.push("MINE"); for (const u of state.units) if (u.alive && u.owner === ME) out.push("  " + line(u));
  out.push("THEIRS"); for (const u of state.units) if (u.alive && u.owner !== ME) out.push("  " + line(u));
  out.push("HAND"); for (const id of me.hand) { const c = CARD_DB[id]; out.push("  " + id + " (" + c.cost + ") " + c.name + " " + c.type + (c.type === "Unit" ? " " + c.attack + "/" + c.health + " mv" + (c.move ?? "") + " rng" + (c.range || 1) + " " + Object.keys(c.keywords || {}).join(" ") : "") + " — " + (c.text || "").slice(0, 170)); }
  const T2 = {}; for (const k in state.terrain) if (state.terrain[k]) (T2[state.terrain[k]] ||= []).push(k); out.push("TERRAIN " + Object.entries(T2).map(([k, v]) => k + ": " + v.join(" ")).join(" | "));
  return out.join("\\n"); };
window.LOGN = () => (state.fullLog?.length ? state.fullLog : state.log || []);`);
const say = (code) => g.json(code);
const hex = (s) => { const [q, r] = s.split(",").map(Number); return { q, r }; };
for (const c of cmds[0] === "new" ? [] : cmds) {
  if (c === "end") {
    save.before = g.run("endTurn(); JSON.stringify(state)"); // their turn, before they do anything: to study a mistake
    g.ctx.HP = 0;
    const r = say(`const n = LOGN().length; let k = 0, had = [], left = 0; const start = state.players.P2.manaCurrent; while (!state.winner && state.activePlayer !== ME && k++ < 90) { had = state.players.P2.hand.slice(); left = state.players.P2.manaCurrent; v058RunBotStep(); } const L = LOGN(); return { log: (L.length >= n && state.fullLog?.length ? L.slice(n) : L.slice(0, 40)).map((x) => (typeof x === "string" ? x : x.text || x.message || JSON.stringify(x))), diary: { round: state.turnNumber, mana: start, left, hand: had } };`);
    (save.diary ||= []).push(r.diary); // what it held back: for afterwards, not for the one playing
    console.log("--- their turn\n" + r.log.map((x) => "  " + String(x).slice(0, 170)).join("\n"));
    continue;
  }
  const [kind, rest = ""] = c.split(/:(.*)/), [id, ...spots] = rest.split(">");
  g.ctx.A = { kind, id, spots: spots.map(hex) };
  const did = say(`const before = JSON.stringify([state.units, state.players[ME].hand, state.players[ME].manaCurrent]); clearSel();
    if (A.kind === "r") { const u = state.units.find((x) => x.id === A.id); selectUnit(A.id); return "moves " + legalMoves(u).map((h) => h.q + "," + h.r).join(" ") + " attacks " + legalAttacks(u).map((t) => t.name + "@" + t.pos.q + "," + t.pos.r).join(" "); }
    if (A.kind === "s") { const i = state.players[ME].hand.indexOf(A.id); selectCard(i); const L = legalCache || {}; return JSON.stringify(L).slice(0, 600); }
    if (A.kind === "u") { selectUnit(A.id); }
    if (A.kind === "a") { selectUnit(A.id); CornPlanner.internals.runStep({ t: "ability" }); }
    if (A.kind === "c") { const i = state.players[ME].hand.indexOf(A.id); if (i < 0) return "NOT IN HAND"; selectCard(i); }
    for (const h of A.spots) onHexClick(h);
    const after = JSON.stringify([state.units, state.players[ME].hand, state.players[ME].manaCurrent]); const L = LOGN();
    return (after === before ? "NOTHING HAPPENED" : "ok") + (after === before ? " " + (document.getElementById("message")?.textContent || "") : "");`);
  console.log(c + " → " + did);
  if (/^NO/.test(did)) break; // don't end the turn on a slip
}
save.state = g.run("JSON.stringify(state)");
fs.writeFileSync(file, JSON.stringify(save));
console.log(g.run("SHOW()"));
process.exit(0);
