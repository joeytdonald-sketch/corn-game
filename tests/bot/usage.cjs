// Does the bot use what each Leader brings? Counts, for every seat: how often the Leader's abilities do something, turns its
// button (or a Unit's) could be pressed and wasn't, and what became of every card.
//   node tests/bot/usage.cjs <results.jsonl> [more.jsonl ...] [--bot=A|B|all] [--cards=8]      report, one block per Leader
// games.cjs records it with every game (field "use"). It changes nothing in the match: each question is asked on a copy.
"use strict";
// Per Leader: [what, pattern in the match log, how to read it]. {S} stands for the seat, {L} for the Leader's name.
const SIGNS = {
  humanum_darius: [["Muster: Unit called to his side", "^Muster: "]],
  humanum_seraphine: [["Benediction heals", "^{L}'s Benediction heals"], ["Grace gives Shield", "gains Shield from Seraphine's Grace"], ["Grace +1/+1", "is overhealed: Grace"], ["Eclipse", "^{S}'s Seraphine enters Eclipse"]],
  sylph_zephyra: [["enemy blown back", " is blown to "], ["Tailwind made", "^A Tailwind blows across .* for {S}"], ["Tailwind ridden", " rides the Tailwind"]],
  sylph_voltaris: [["Stormgate: Unit rides in", "^Stormgate: "], ["Static zap", "'s Static damage"]],
  daemon_karzul: [["Molten Crown: Unit from fire", "^Molten Crown: "], ["Lava Stride lights a tile", "^{L}'s Lava Stride"]],
  daemon_malgrith: [["Pyre Rite burns an enemy", "Pyre Rite"]],
  elphin_nyxa: [["enemy hurt by Poison", " suffers Poison "]],
  elphin_oakheart: [["Rootcall: Unit from Forest", "^Rootcall: "]],
  nereid_leader: [["Call the Tide", "^{L} expends all AP to Call the Tide"], ["healed on water", "^{L}'s Tide-Sovereign heals"]],
  nereid_ondine: [["Undertow floods a tile", "^{L}'s Undertow floods"], ["Undertow damage", "{L}'s Undertow damage"], ["Tidegate: Unit from Flood", "^Tidegate: "]],
  dune_sehkara: [["Brood hatches", "{L}'s Brood"], ["A Hundred Husbands feeds her", "^{L}'s A Hundred Husbands"], ["husband grows back", "^A Hundred Husbands: "], ["Moult: Hydra out of a Hatchling", "^Moult: "]],
  dune_yusef: [["enemy Fused", "^{L}'s Sun-Glass: .* is Fused"], ["Glass Trap hidden", "^{L}'s Sun-Glass: a Glass Trap"], ["trap sprung by an enemy", " steps on a hidden Glass Trap"]]
};
function install(g) {
  g.ctx.SIGNS_IN = Object.fromEntries(Object.entries(SIGNS).map(([k, v]) => [k, v.map(([n, p]) => [n, p])]));
  g.run(`window.USAGE = null; {
    const foeOf = (s) => (s === "P1" ? "P2" : "P1");
    let signs = null, now = null;
    const onCopy = (fn) => { const keep = { state, flag: window.CORN_TRIAL_RUN }; window.CORN_TRIAL_RUN = true; try { return fn(() => { state = JSON.parse(JSON.stringify(keep.state)); clearSel(); }); } catch { return null; } finally { state = keep.state; window.CORN_TRIAL_RUN = keep.flag; clearSel(); } };
    // Is there a legal play for this card right now? Spells: some ally can cast it and has something to aim at.
    const playable = (s, id) => {
      const card = CARD_DB[id]; if (!card || v027CardCannotPlayReason(card, s)) return false;
      if (card.type !== "Spell") return true;
      return !!onCopy((fresh) => {
        for (const from of legalSpellSources(id, s).slice(0, 6)) {
          fresh();
          const hand = state.players[s].hand, n = hand.length, u = from.pos || from;
          selectCard(hand.indexOf(id)); if (state.players[s].hand.length < n) return true;
          onHexClick({ q: u.q, r: u.r }); if (state.players[s].hand.length < n) return true;
          if ((legalCache.cardTargets || []).length || (legalCache.spellTileTargets || []).length || (legalCache.attacks || []).length || (legalCache.moves || []).length) return true;
        }
        return false;
      });
    };
    // Units (and the Leader) whose ability button is lit.
    const buttons = (s) => onCopy((fresh) => { fresh(); return state.units.filter((u) => u.alive && u.owner === s).filter((u) => { try { clearSel(); selectUnit(u.id); return !!v084AbilityInfo()?.enabled; } catch { return false; } }).map((u) => [u.id, u.type === "Leader" ? "@" : u.name]); }) || [];
    window.usageStart = () => {
      USAGE = {}; signs = {}; now = null;
      for (const s of ["P1", "P2"]) { const L = T.leader(s), id = L.cardId || L.baseId || L.leaderId || Object.keys(LEADER_DB).find((k) => LEADER_DB[k].name === L.name);
        USAGE[s] = { leader: id, turns: 0, did: {}, lit: {}, unlit: {}, pressed: {}, cards: {}, hits: 0, inReach: 0, sand: 0, weak: 0, fused: 0 };
        signs[s] = (SIGNS_IN[id] || []).map(([n, p]) => [n, new RegExp(p.replaceAll("{L}", L.name).replaceAll("{S}", s))]); }
    };
    window.usageTurn = () => { // before each bot step
      if (!USAGE || state.winner) return;
      const s = state.activePlayer, id = state.turnNumber + s;
      if (now?.id === id) return;
      const U = USAGE[s], L = T.leader(s); if (!U || !L) return;
      now = { id, s, open: new Set([...new Set(state.players[s].hand)].filter((c) => playable(s, c))), lit: new Map(buttons(s)), mana: state.players[s].manaCurrent };
      U.turns++;
      const foes = state.units.filter((u) => u.alive && u.owner === foeOf(s) && u.type !== "Leader"), gap = Math.min(99, ...foes.map((u) => distance(u.pos, L.pos))), reach = (L.move || 2) - 1 + (L.range || 1);
      if (gap <= reach) U.inReach++;
      if (foes.some((u) => distance(u.pos, L.pos) <= reach && u.health <= L.attack)) U.weak++;
      if (/sand/i.test(String(terrainAt(L.pos)))) U.sand++;
      for (const n of now.lit.values()) U.lit[n] = (U.lit[n] || 0) + 1;
    };
    const card = (s, id) => (USAGE[s].cards[id] ||= { played: 0, recycled: 0, left: 0, held: 0, short: 0, noTarget: 0, passed: 0, skipped: 0 });
    const byName = {}; for (const id in CARD_DB) byName[CARD_DB[id].name] ||= id;
    const idOf = (s, name) => { for (const id in USAGE[s].cards) if (CARD_DB[id].name === name) return id; const p = state.players[s]; return [...p.deck, ...p.hand, ...(p.graveyard || []), ...(p.discard || [])].find((id) => CARD_DB[id]?.name === name) || byName[name]; };
    // The card a log line starts with: the longest name that fits, as names can hold "to" and "from" (Call to Arms).
    const cardNamed = (rest) => { let best = ""; for (const n in byName) if (n.length > best.length && rest.startsWith(n) && !/\\w/.test(rest[n.length] || "")) best = n; return best; };
    const says = log;
    log = function (text) {
      const r = says.apply(this, arguments);
      if (USAGE && !window.CORN_TRIAL_RUN && typeof text === "string") {
        for (const s of ["P1", "P2"]) for (const [n, re] of signs[s]) if (re.test(text) && !(n.startsWith("enemy") && state.activePlayer !== s && !/Poison/.test(n))) USAGE[s].did[n] = (USAGE[s].did[n] || 0) + 1;
        const m = /^(P[12]) (plays|casts|equips|Recycles) (.+)/.exec(text); if (m) m[3] = cardNamed(m[3]);
        if (m && USAGE[m[1]]) { const id = idOf(m[1], m[3]); if (id) card(m[1], id)[m[2] === "Recycles" ? "recycled" : "played"]++; }
      }
      return r;
    };
    const press = v084UseCardAbility;
    v084UseCardAbility = function () {
      const u = !window.CORN_TRIAL_RUN && USAGE ? v084SelectedFriendlyUnit() : null;
      if (u && now?.s === u.owner) { const n = u.type === "Leader" ? "@" : u.name, P = USAGE[u.owner].pressed; (now.did ||= new Set()); if (!now.did.has(u.id)) { now.did.add(u.id); P[n] = (P[n] || 0) + 1; if (!now.lit.has(u.id)) USAGE[u.owner].lit[n] = (USAGE[u.owner].lit[n] || 0) + 1; } }
      return press.apply(this, arguments);
    };
    const hits = attackUnit;
    attackUnit = function (a, t) {
      if (USAGE && !window.CORN_TRIAL_RUN && a && t && state.activePlayer === a.owner && USAGE[a.owner]) { if (a.type === "Leader") USAGE[a.owner].hits++; if (t.statuses?.Fused) USAGE[a.owner].fused++; }
      return hits.apply(this, arguments);
    };
    const ends = endTurn;
    endTurn = function () {
      if (USAGE && now && !window.CORN_TRIAL_RUN && !state.winner && now.s === state.activePlayer) {
        const s = now.s, hand = state.players[s].hand, ok = new Map();
        for (const id of hand) { const c = card(s, id); c.held++; if (!ok.has(id)) ok.set(id, playable(s, id));
          if (ok.get(id)) c.skipped++; else if (now.open.has(id)) c.passed++; else if (CARD_DB[id].cost > now.mana) c.short++; else c.noTarget++; }
        for (const [, n] of buttons(s)) USAGE[s].unlit[n] = (USAGE[s].unlit[n] || 0) + 1; // still lit: not pressed
      }
      return ends.apply(this, arguments);
    };
    window.usageEnd = () => { const u = USAGE; if (u) for (const s in u) for (const id of state.players[s].hand) card(s, id).left++; USAGE = null; return u; };
  }`);
}
module.exports = { install, SIGNS };
if (require.main !== module) return;

const fs = require("fs"), args = process.argv.slice(2), opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const rows = args.filter((a) => !a.startsWith("--")).flatMap((f) => fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))).filter((r) => r.use);
const { game } = require("./scene.cjs"), g = game(), DB = g.json("const o = {}; for (const id in CARD_DB) o[id] = [CARD_DB[id].name, CARD_DB[id].cost, CARD_DB[id].type]; return o");
const by = {}, want = opt("bot", "all"), top = Number(opt("cards", 8));
for (const r of rows) for (const s of ["P1", "P2"]) {
  const bot = (s === "P1") !== !!r.flip ? "A" : "B", u = r.use[s]; if (want !== "all" && want !== bot) continue;
  const t = (by[u.leader] ||= { games: 0, won: 0, ended: 0, turns: 0, did: {}, lit: {}, unlit: {}, pressed: {}, cards: {}, hits: 0, inReach: 0, sand: 0, weak: 0, fused: 0 });
  t.games++; if (r.winner) t.ended++; if (r.winner === s) t.won++;
  for (const k of ["turns", "hits", "inReach", "sand", "weak", "fused"]) t[k] += u[k];
  for (const k of ["did", "lit", "unlit", "pressed"]) for (const n in u[k]) t[k][n] = (t[k][n] || 0) + u[k][n];
  for (const id in u.cards) { const c = (t.cards[id] ||= {}); for (const k in u.cards[id]) c[k] = (c[k] || 0) + u.cards[id][k]; }
}
const pc = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "-");
console.log(`${rows.length} games, bot ${want}`);
for (const [id, t] of Object.entries(by).sort((a, b) => a[1].won / (a[1].ended || 1) - b[1].won / (b[1].ended || 1))) {
  const per = (n) => (n / t.games).toFixed(1);
  console.log(`\n${id}: ${t.games} games, won ${t.won} of ${t.ended} with a kill, ${per(t.turns)} turns a game`);
  console.log("  abilities a game: " + (SIGNS[id] || []).map(([n]) => `${n} ${per(t.did[n] || 0)}`).join(", ") + (t.lit["@"] ? `, Leader's button pressed ${pc(t.pressed["@"] || 0, t.lit["@"])} of ${t.lit["@"]} turns` : ""));
  console.log(`  Leader: attacks on ${pc(t.hits, t.turns)} of turns (a Unit in reach on ${pc(t.inReach, t.turns)}, one it could kill on ${pc(t.weak, t.turns)})${id.startsWith("dune") ? `, starts on Sand ${pc(t.sand, t.turns)}, hits on Fused enemies ${per(t.fused)}` : ""}`);
  const btn = Object.keys(t.lit).filter((n) => n !== "@"); if (btn.length) console.log("  Unit buttons pressed: " + btn.map((n) => `${n} ${t.pressed[n] || 0}/${t.lit[n]}`).join(", "));
  const cards = Object.entries(t.cards).map(([c, x]) => ({ c, n: x.played + x.recycled + x.left, ...x })), sum = (k) => cards.reduce((n, x) => n + x[k], 0);
  console.log(`  cards: ${pc(sum("played"), sum("n"))} played, ${pc(sum("recycled"), sum("n"))} Recycled, ${pc(sum("left"), sum("n"))} still in hand at the end; a card held over a turn was too dear ${pc(sum("short"), sum("held"))}, without a target ${pc(sum("noTarget"), sum("held"))}, passed over for another ${pc(sum("passed"), sum("held"))}, skipped with a legal play and the Mana left ${pc(sum("skipped"), sum("held"))}`);
  const worst = cards.filter((x) => x.n >= 3).sort((a, b) => a.played / a.n - b.played / b.n || b.held - a.held).slice(0, top);
  for (const x of worst) console.log(`    ${DB[x.c][0]} (${DB[x.c][2]}, ${DB[x.c][1]}): played ${x.played} of ${x.n}, Recycled ${x.recycled}, left ${x.left}; turns held ${x.held}: too dear ${x.short}, no target ${x.noTarget}, passed over ${x.passed}, skipped ${x.skipped}`);
}
process.exit(0);
