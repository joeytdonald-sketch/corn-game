// v0.162 — Harvest Run: a single-player roguelike mode.
//
// Design: docs/harvest_run_design.md. A run is a branching map of short fights
// against the bot. You draft a 12-card deck from your Leader's deck, your Leader's
// Health carries from fight to fight, and you add cards, Enchants and Oaths as you go.
//
// - Run setup: board size, acts, stops per act, difficulty, Heat (unlocked by wins).
// - Stops: Fights (Rout, Hold the Heartland, Seize, Hunt, Escort, Breach), Elites,
//   Camps, Events (21), Merchants, and an act Boss (Scarecrow King, Drowned Bell or
//   Ash Tyrant, and the Harvest Mother at the end of every run).
// - Kernels (currency), Enchants (one per card), Leader Oaths (after a boss).
//
// Everything here only acts while a run fight is in progress (state.matchSetup.harvestRun),
// so normal, online and simulated matches are untouched.
(function () {
  "use strict";

  const VERSION = "0.199.0";
  const STORE = "cornHarvestRun.v1";
  const PROFILE = "cornHarvestProfile.v1";
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  const SIZES = { 3: "Small", 4: "Medium", 5: "Large" };
  const LEVELS = { easy: "Easy", normal: "Normal", hard: "Hard", brutal: "Brutal" };
  const DRAFT_PICKS = 12;
  const MAX_COPIES = 2;
  const MIN_DECK = 8;
  // v0.181.0: every run starts with a fixed 8-card base deck from the Leader's own deck (cheap,
  // plain cards); the 12 draft picks go on top, so a fight's deck lasts about twice as long.
  const BASE_DECK = 8;
  const CENTRE = { q: 0, r: 0 };
  if (!window.CARD_DB || !window.DECK_DB || !window.LEADER_DB) return;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const $ = (id) => document.getElementById(id);
  const trial = () => !!window.CORN_TRIAL_RUN;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // ---- seeded randomness ------------------------------------------------------------
  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function rng(seedText) {
    let a = hashString(String(seedText)) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickOne = (list, rand) => list[Math.floor(rand() * list.length)];
  function shuffle(list, rand) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function weighted(table, rand) {
    const total = table.reduce((s, [, w]) => s + w, 0);
    let roll = rand() * total;
    for (const [value, w] of table) { roll -= w; if (roll < 0) return value; }
    return table[table.length - 1][0];
  }

  // ---- art ----------------------------------------------------------------------------------
  // Portraits (bosses, run tokens) sit with the card paintings; wide scenes in assets/harvest.
  const ART = (id) => `assets/art/harvest/${id}.png`;
  const SCENE = (id) => `assets/harvest/${id}.png`;

  // ---- run-only cards ------------------------------------------------------------------
  // Tokens the run puts on the board, and the Blighted Field's curse card.
  const RUN_CARDS = [
    { id: "hr_caravan", name: "Caravan", type: "Unit", cost: 0, attack: 0, health: 8, move: 0, range: 1, text: "Escort it to the far side. It moves on its own at the end of each of your turns." },
    { id: "hr_shrine", name: "Harvest Shrine", type: "Unit", cost: 0, attack: 0, health: 6, move: 0, range: 1, text: "At the start of each enemy turn, heals every enemy Unit 1." },
    { id: "hr_nest", name: "Brood Nest", type: "Unit", cost: 0, attack: 0, health: 6, move: 0, range: 1, text: "At the start of each enemy turn, a Unit crawls out next to it." },
    { id: "hr_fire_cage", name: "Fire Cage", type: "Unit", cost: 0, attack: 0, health: 6, move: 0, range: 1, text: "The Ash Tyrant's prison. The Leader inside can't act and takes 1 at the start of each of your turns. Break it to set them free." },
    { id: "hr_strawman", name: "Strawman", type: "Unit", cost: 1, attack: 1, health: 2, move: 1, range: 1, text: "Raised by the Scarecrow King." },
    { id: "hr_husk", name: "Withered Husk", type: "Unit", cost: 1, attack: 0, health: 1, move: 1, range: 1, text: "A curse from the Blighted Field. Does nothing.", curse: true }
  ];
  for (const c of RUN_CARDS) {
    if (CARD_DB[c.id]) continue;
    CARD_DB[c.id] = { faction: "Neutral", keywords: {}, token: !c.curse, draftHidden: true, harvestRun: true, cardId: c.id, flavour: "", artOnlySrc: ART(c.id), ...c };
  }

  // ---- card pools -----------------------------------------------------------------------
  const isSaga = (c) => !!(c && (c.finisher || c.finisherV160));
  function playable(c) {
    return !!c && ["Unit", "Spell", "Artifact"].includes(c.type) && !c.token && !c.draftHidden && !c.forgedFrom && !isSaga(c);
  }
  function factionCards(faction) {
    return Object.values(CARD_DB).filter((c) => c.faction === faction && playable(c));
  }
  function leaderDeckPool(leaderId, faction) {
    const ids = [...new Set(DECK_DB[`leader_${leaderId}`]?.cardIds || [])].filter((id) => playable(CARD_DB[id]));
    return ids.length >= 12 ? ids : factionCards(faction).map((c) => c.id);
  }
  const costOf = (id) => Number(CARD_DB[id]?.cost) || 0;
  const copies = (deck, id) => deck.filter((x) => x === id).length;
  // The Saga a boss can offer: the faction's Finisher, or the Leader's own when their deck has only that one (Magda).
  function sagaOf(faction, leaderId) {
    const own = (DECK_DB[`leader_${leaderId}`]?.cardIds || []).map((id) => CARD_DB[id]).filter((c) => c?.keywords?.Saga);
    if (own.length && !own.some(isSaga)) return own[0].id;
    return Object.values(CARD_DB).find((c) => c.faction === faction && isSaga(c))?.id || null;
  }
  // Offer `n` distinct cards from `ids` that the deck can still take.
  function offerFrom(ids, deck, n, rand) {
    return shuffle([...new Set(ids)].filter((id) => copies(deck, id) < MAX_COPIES), rand).slice(0, n);
  }

  // ---- Enchants ---------------------------------------------------------------------------
  // One per card, for the whole run. In a fight the card is a copy with the Enchant baked in
  // (id `<card>__hr_<enchant>`, forgedFrom the card), so the engine plays it like any card.
  const isUnit = (c) => c?.type === "Unit";
  const FACTION_ENCHANT = {
    Duneborn: { name: "Sandborn", text: "When it enters, its tile turns to Sand." },
    Nereids: { name: "Tideborn", text: "When it enters, its tile floods (not Sand)." },
    Elphin: { name: "Rootborn", text: "When it enters on Plains, Forest grows under it." },
    Humanum: { name: "Shieldbearer", text: "+1 Shield." },
    Sylphs: { name: "Windborne", text: "Gains Flying." },
    Daemons: { name: "Bloodpact", text: "+1 Attack and +1 Health; your Leader takes 1 damage when it enters." },
    Dwarves: { name: "Hearthforged", text: "+2 Plate." }
  };
  const ENCHANTS = {
    lighter: { name: "Lighter", text: "Costs 1 less Mana.", fits: (c) => (Number(c.cost) || 0) >= 1, bake: (c) => { c.cost = Math.max(0, (Number(c.cost) || 0) - 1); } },
    echo: { name: "Echo", text: "The first time you play it each fight, a copy returns to your hand.", fits: () => true },
    hardened: { name: "Hardened", text: "+1 Health.", fits: isUnit, bake: (c) => { c.health = (Number(c.health) || 0) + 1; } },
    honed: { name: "Honed", text: "+1 Attack.", fits: isUnit, bake: (c) => { c.attack = (Number(c.attack) || 0) + 1; } },
    swift: { name: "Swift", text: "+1 Move.", fits: isUnit, bake: (c) => { c.move = (Number(c.move) || 0) + 1; } },
    kindred: { name: "Kindred", text: "When you play it, draw a card if you control another Unit of your faction.", fits: () => true },
    rooted: { name: "Rooted", text: "Always starts in your opening hand.", fits: () => true },
    // v0.167 unlocks (see UNLOCKS): offered only once unlocked.
    plated: { name: "Plated", text: "+1 Armour.", unlock: true, fits: isUnit, bake: (c) => { c.keywords = { ...(c.keywords || {}), Armour: (Number(c.keywords?.Armour) || 0) + 1 }; } },
    quick: { name: "Quick", text: "Haste: it can move and attack the turn it's played.", unlock: true, fits: (c) => isUnit(c) && !c.keywords?.Haste, bake: (c) => { c.keywords = { ...(c.keywords || {}), Haste: 1 }; c.text = `Haste. ${c.text || ""}`.trim(); } },
    faction: {
      name: "Faction", text: "", fits: (c, faction) => isUnit(c) && !(faction === "Sylphs" && c.keywords?.Flying),
      bake: (c, faction) => {
        c.keywords = { ...(c.keywords || {}) };
        if (faction === "Humanum") c.keywords.Shield = (Number(c.keywords.Shield) || 0) + 1;
        if (faction === "Sylphs") c.keywords.Flying = 1;
        if (faction === "Dwarves") c.keywords.Plate = (Number(c.keywords.Plate) || 0) + 2;
        if (faction === "Daemons") { c.attack = (Number(c.attack) || 0) + 1; c.health = (Number(c.health) || 0) + 1; }
      }
    }
  };
  const enchantName = (key) => (key === "faction" ? FACTION_ENCHANT[run?.faction]?.name : ENCHANTS[key]?.name) || key;
  const enchantText = (key) => (key === "faction" ? FACTION_ENCHANT[run?.faction]?.text : ENCHANTS[key]?.text) || "";
  const enchantFits = (key, id) => !!CARD_DB[id] && !CARD_DB[id].curse && ENCHANTS[key].fits(CARD_DB[id], run.faction);
  function enchantedId(base, key, faction = run.faction) {
    const id = `${base}__hr_${key}${key === "faction" ? `_${faction}` : ""}`;
    if (CARD_DB[id]) return id;
    const src = CARD_DB[base];
    if (!src) return base;
    const copy = JSON.parse(JSON.stringify(src));
    Object.assign(copy, { id, cardId: id, forgedFrom: base, hrEnchant: key, hrFaction: faction, name: `${src.name} ✦` });
    ENCHANTS[key].bake?.(copy, faction);
    copy.text = `${src.text || ""} ✦ ${enchantName(key)}: ${enchantText(key)}`.trim();
    CARD_DB[id] = copy;
    return id;
  }

  // ---- v0.181.0 faction Patrons: before the first fight, your faction's patron offers 3 of 9
  // Blessings and you take 1 (first click picks, a second confirms). Small next to an Oath.
  const BLESSINGS = {
    granary: { name: "Full Granary", text: "Gain 25 Kernels." },
    hardy: { name: "Hardy", text: "+3 maximum Health." },
    anointed: { name: "Anointed", text: "Enchant a card of your choice (choose 1 of 3 Enchants)." },
    champion: { name: "The Patron's Champion", text: "Choose 1 of 3 strong cards of your faction (cost 4 or more) to add to your deck." },
    lighter: { name: "A Lighter Pack", text: "Remove up to 2 cards from your deck." },
    sight: { name: "Early Sight", text: "In Act 1, draw 1 extra card at the start of every fight." },
    spring: { name: "Early Spring", text: "In Act 1, start every fight with 1 extra Mana." },
    mercy: { name: "The Patron's Mercy", text: "In Act 1, heal 2 after every fight you win." },
    merchants: { name: "Friend of Merchants", text: "The Merchant's prices are 25% lower for the whole run." }
  };
  const PATRONS = {
    Humanum: { name: "The Divine Rite", art: "hr_patron_humanum", text: "The cathedral bells ring though no hand pulls them. Light pours down in a column, and a voice like a thousand choirs speaks your name: \"Go with the Rite, and the Rite goes with you.\"" },
    Nereids: { name: "The Old God of the Deep", art: "hr_patron_nereids", text: "The tide pulls back further than any tide should. Something vast stirs beneath the black water, older than the moon, and one great eye opens to look at you." },
    Elphin: { name: "The World Tree", art: "hr_patron_elphin", text: "Its roots hold up the world and its crown holds the stars. A single golden leaf drifts down, and every branch above you whispers at once." },
    Daemons: { name: "The Elder Daemon", art: "hr_patron_daemons", text: "The ground splits and the air turns to ash. The eldest of all daemons, first-born of the fire, leans out of the dark and smiles with too many teeth." },
    Sylphs: { name: "The True Seraph", art: "hr_patron_sylphs", text: "Six wings of white flame unfold across the sky. The True Seraph, whom every Sylph sings of and none has seen, turns its burning gaze on you." },
    Duneborn: { name: "The Faceless Eroded One", art: "hr_patron_duneborn", text: "The dunes rise and become a shape: a giant of drifting sand with no face, worn smooth by ten thousand years of wind. It does not speak. You simply understand." },
    Dwarves: { name: "The Grandmother of Mountains", art: "hr_patron_dwarves", text: "The lamps go out one by one, and the rock clears its throat. A hillside turns over, and it has a face: snow for hair, a seam of gold in every wrinkle. \"You're late,\" says the Grandmother of Mountains. \"Eat something. Then go.\"" }
  };

  // ---- the road: travel encounters and the recurring cast (v0.189.3) -------------------------------
  // Walking between stops, something sometimes happens on the road. The same faces come back (the
  // Hedge Witch, the Tinker, Captain Corvan Vey) and remember what you did. In the Scarecrow King's act
  // he steps out of the corn 2 or 3 times to ask a question; each answer sets one thing in his fight.
  const CAST = {
    witch: { name: "The Hedge Witch", art: "cast_witch" },
    tinker: { name: "The Tinker", art: "cast_tinker" },
    rival: { name: "Captain Corvan Vey", art: "cast_rival" },
    scout: { name: "A wounded scout", art: "cast_scout" },
    peddler: { name: "The Peddler", art: "cast_peddler" },
    scarecrow: { name: "The Scarecrow King", art: "cast_scarecrow" },
    weather: { name: "The weather turns", art: null }
  };
  // A portrait with a mood (pleased / angry); a missing mood falls back to the plain portrait.
  const castArt = (who, mood) => (CAST[who]?.art ? `assets/harvest/${CAST[who].art}${mood ? `_${mood}` : ""}.webp?v=${VERSION}` : "");
  const mem = () => (run.memory = run.memory || { rival: [], answers: {} });
  const rivalFaction = () => (run.rivalFaction = run.rivalFaction || pickOne(FACTIONS.filter((f) => f !== run.faction), rand("rival")));
  const SCARECROW_QS = [
    { key: "fear", q: "\"What do you fear more, little harvester: the fire, or the dark?\"",
      a: [{ v: "fire", label: "The fire", note: "His Strawmen will burn: each one that falls sets its tile aflame." },
          { v: "dark", label: "The dark", note: "His Strawmen will hide: each one rises Cloaked." }],
      says: { fire: "You fear the fire. So my straw men will burn when they fall.", dark: "You fear the dark. So my straw men will come out of it." } },
    { key: "stand", q: "\"When I come for you, where will you stand: out in the open, or with your back to a wall?\"",
      a: [{ v: "open", label: "Out in the open", note: "He starts a step nearer your side of the board." },
          { v: "wall", label: "With my back to a wall", note: "He starts a step further back, already ringed by tall corn." }],
      says: { open: "You like the open. So I came to meet you halfway.", wall: "You like a wall at your back. I grew my own." } },
    { key: "grow", q: "\"My corn is restless. Should it grow toward you, or away from you?\"",
      a: [{ v: "toward", label: "Toward me", note: "His field grows a turn sooner, nearest your Units." },
          { v: "away", label: "Away from me", note: "His field grows away from your Units, toward his own side." }],
      says: { toward: "You asked my corn to come to you. It heard.", away: "You asked my corn to keep its distance. It sulks at the edges." } }
  ];
  // Rows of the map where the Scarecrow asks (2 or 3 in his act) and where Vey waits (one per act).
  function scarecrowRows() {
    const last = run.perAct - 1;
    return [...new Set([1, Math.max(1, Math.round(last / 2) + 1), last].filter((r) => r >= 1 && r <= last))].slice(0, 3);
  }
  const rivalRow = () => Math.min(2, run.perAct - 1);
  const scarecrowAct = () => (run.bosses?.[run.act - 1] || actRows()?.[actRows().length - 1]?.[0]?.boss) === "scarecrow";
  // Which encounter, if any, waits on the road to (row, col).
  function roadEncounter(row) {
    if (run.coop || row < 1 || row > run.perAct - 1) return null;
    const m = mem();
    const tag = `${run.act}|${row}`;
    if (m.lastRoad === tag) return null;
    if (scarecrowAct()) {
      const qi = scarecrowRows().indexOf(row);
      const next = SCARECROW_QS.findIndex((q) => !m.answers[q.key]);
      if (qi >= 0 && next >= 0) return { id: "scarecrow", q: next };
    }
    if (row === rivalRow() && !m.rival[run.act - 1]) return { id: "rival" };
    const r = rand(`road|${tag}`);
    if (r() >= 0.3 || m.lastRandomRoad === run.act * 100 + row - 1) return null;
    const seenAct = m.seenAct?.[run.act] || [];
    const pool = [["weather", 3], ["peddler", 2], ["witch", 2], ["tinker", 2], [m.scout === "helped" && !m.scoutReturned && run.act > (m.scoutAct || 0) ? "scoutback" : "scout", 2]].filter(([id]) => !seenAct.includes(id));
    if (!pool.length) return null;
    m.lastRandomRoad = run.act * 100 + row;
    const id = weighted(pool, r);
    return { id, weather: id === "weather" ? (r() < 0.5 ? "flood" : "sand") : undefined };
  }
  // An encounter's text, portrait mood and options. Each option returns a result line, or takes over
  // the screen itself (a fight, a card choice, an Enchant).
  function roadScene(e) {
    const m = mem();
    const fac = rivalFaction();
    const res = (text) => () => text;
    if (e.id === "scarecrow") {
      const q = SCARECROW_QS[e.q];
      const first = e.q === 0;
      return { who: "scarecrow", mood: null, title: "The Scarecrow King",
        text: `${first ? "The corn parts. A lantern swings on a pole, and under it stands a scarecrow far too tall, wearing a crown of rusted sickles. It has been waiting for you. " : "The lantern again, further down the road. He has been walking alongside you in the rows. "}${q.q}`,
        options: q.a.map((a) => ({ label: a.label, note: a.note, go: () => { m.answers[q.key] = a.v; return `"${q.says[a.v].split(".")[0]}." He bows, and the corn closes behind him. He will remember it at his fight.`; } })) };
    }
    if (e.id === "rival") {
      const past = m.rival.filter(Boolean);
      const beaten = past.filter((x) => x === "beaten").length;
      const fight = (kind, rule, line) => () => {
        m.rival[run.act - 1] = "beaten?";
        run.queue.unshift("rival:won");
        startFight({ type: kind, objective: "rout", enemy: fac, road: "rival", rule, ambush: kind === "fight" });
        return line;
      };
      if (run.act === 1 || !past.length) return { who: "rival", mood: null, title: "Captain Corvan Vey",
        text: `A captain in a torn crimson half-cloak stands across the road with a dozen ${fac} sellswords at his back. "Corvan Vey," he says. "Remember the name: you'll be hearing it all the way down this road. Road's closed. There's a toll."`,
        options: [
          { label: "Fight him for the road", note: `A skirmish with Vey's ${fac} warband. Win: a card and double Kernels. He'll remember it.`, go: fight("fight", null) },
          { label: "Pay the toll", note: "Pay 15 Kernels. He'll remember that too.", disabled: () => run.kernels < 15, go: () => { run.kernels -= 15; m.rival[run.act - 1] = "paid"; return "He bites the coin and waves you through. \"Pleasure doing business.\""; } },
          { label: "Shove past him", note: "Lose 3 Health.", disabled: () => run.hp <= 3, go: () => { hurt(3); m.rival[run.act - 1] = "pushed"; return "A blade catches your arm as you force your way through. Vey laughs behind you: \"Next time.\""; } }] };
      if (run.act >= 3 && beaten >= 2) return { who: "rival", mood: "pleased", title: "Captain Corvan Vey",
        text: `Vey is waiting by the road, alone this time, his helm in his hands and two of your scars on his face. "Twice," he says. "Nobody beats me twice. Whatever's at the end of this road, I'd rather be standing next to you." His sellswords wait in the corn.`,
        options: [
          { label: "Take his sword", note: `Pick 1 of 3 strong ${fac} cards: his sellswords join you.`, go: () => { m.rival[run.act - 1] = "joined"; cardChoice("rival", offerFrom(factionCards(fac).filter((c) => c.type === "Unit" && costOf(c.id) >= 4).map((c) => c.id), run.deck, 3, rand(`rival|join|${run.act}`)), `Vey's ${fac} sellswords. Off-faction cards only reach your Leader's zone.`); return null; } },
          { label: "Send him home", note: "Gain 30 Kernels: he pays you back his old tolls.", go: () => { m.rival[run.act - 1] = "home"; gainKernels(30); return "\"Fair,\" he says, and tosses you a heavy purse. \"I never liked this country anyway.\""; } }] };
      const last = past[past.length - 1];
      if (last === "beaten") return { who: "rival", mood: "angry", title: "Captain Corvan Vey",
        text: `Vey again, with a fresh scar where you cut him and better armour than last time. "I've been practising," he says. "Just you and me this time. Let the sellswords watch."`,
        options: [
          { label: "Accept the duel", note: `An Elite fight: his champion takes double damage from your Leader and half from everything else (Duel). Win: a card, an Enchant and double Kernels.`, go: fight("elite", "duel") },
          { label: "Refuse him", note: "Lose 4 Health as he takes a cut at you anyway.", disabled: () => run.hp <= 4, go: () => { hurt(4); m.rival[run.act - 1] = "refused"; return "\"Coward,\" he spits, and lets you pass with blood on your sleeve."; } }] };
      if (last === "paid" || last === "home") return { who: "rival", mood: "pleased", title: "Captain Corvan Vey",
        text: `"My favourite customer!" Vey spreads his arms. His armour is newer, and so is the price. "Same road, same toll. Well. Nearly the same."`,
        options: [
          { label: "Pay the toll", note: "Pay 30 Kernels.", disabled: () => run.kernels < 30, go: () => { run.kernels -= 30; m.rival[run.act - 1] = "paid"; return "He counts it twice. \"See you in the next country.\""; } },
          { label: "Not this time", note: `A skirmish with his ${fac} warband. Win: a card and double Kernels.`, go: fight("fight", null) }] };
      return { who: "rival", mood: "angry", title: "Captain Corvan Vey",
        text: `Vey has been waiting, and he has brought more men. "You shoved past me once," he says. "My lads haven't let me forget it."`,
        options: [
          { label: "Fight", note: "An Elite fight: his champion takes at most 3 damage from each hit (Iron Hide). Win: a card, an Enchant and double Kernels.", go: fight("elite", "ironhide") },
          { label: "Shove past again", note: "Lose 5 Health.", disabled: () => run.hp <= 5, go: () => { hurt(5); m.rival[run.act - 1] = "pushed"; return "You get through, barely. He doesn't laugh this time."; } }] };
    }
    if (e.id === "witch") {
      const known = m.witch === "customer";
      return { who: "witch", mood: known ? "pleased" : null, title: "The Hedge Witch",
        text: known ? "The Hedge Witch is sitting on a milestone, sharing her pipe with a crow. \"Ah, my paying customer. Come here, you look half-dead.\"" : "An old woman with herbs in her braids sits on a milestone by the road. \"Long walk,\" she says. \"Longer still for those who don't carry a charm.\"",
        options: known
          ? [{ label: "Let her fuss over you", note: "Heal 5, free.", go: () => { heal(5); return "Her remedy tastes of mint and copper and burns going down. You feel better than you have in days."; } }]
          : [{ label: "Buy a charm", note: "Pay 20 Kernels: +2 maximum Health.", disabled: () => run.kernels < 20, go: () => { run.kernels -= 20; run.maxHp += 2; run.hp += 2; m.witch = "customer"; return "She ties a knot of corn husk around your wrist. \"Don't take it off.\""; } },
             { label: "Ask the way and move on", note: "Nothing happens.", go: res("\"That way,\" she says, pointing at the only road.") }] };
    }
    if (e.id === "tinker") {
      const known = m.tinker === "customer" || m.tinker === "friend";
      return { who: "tinker", mood: known ? "pleased" : null, title: "The Tinker",
        text: known ? "The tinker's cart rattles up behind you. \"Old friend! Hold still, I've had an idea about that deck of yours.\"" : "The tinker's cart is stuck in a rut, one wheel off and the tinker swearing at it in three languages.",
        options: known
          ? [{ label: "Let him tinker", note: "A free Enchant (choose 1 of 2).", go: () => { m.tinker = "used"; startEnchant(2); return null; } },
             { label: "No time today", note: "Nothing happens.", go: res("\"Next time, then!\" he shouts after you.") }]
          : [{ label: "Help him with the wheel", note: "Gain 15 Kernels, and a friend.", go: () => { gainKernels(15); m.tinker = "friend"; return "Between you the wheel goes back on. He presses a few Kernels into your hand. \"I won't forget this.\""; } },
             { label: "Walk past", note: "Nothing happens.", go: res("His swearing follows you a long way down the road.") }] };
    }
    if (e.id === "peddler") {
      const price = m.peddler === "customer" ? 10 : 20;
      const id = offerFrom(ownCards((c) => costOf(c.id) >= 4 && c.type !== "Artifact"), run.deck, 1, rand(`peddler|${run.act}|${run.pos?.row}`))[0];
      return { who: "peddler", mood: null, title: "The Peddler",
        text: `A bent old woman under a crooked straw hat holds up one thing from her enormous pack. "Just the one today, dearie, and cheap${m.peddler === "customer" ? ", for a regular" : ""}."${id ? ` It is ${CARD_DB[id]?.name}.` : ""}`,
        options: [
          { label: "Buy it", note: `Pay ${price} Kernels: add ${CARD_DB[id]?.name || "it"} to your deck.`, disabled: () => !id || run.kernels < price, go: () => { run.kernels -= price; addCard(id); run.stats.cardsAdded += 1; m.peddler = "customer"; return `She wraps ${CARD_DB[id]?.name} in brown paper and winks.`; } },
          { label: "Not today", note: "Nothing happens.", go: res("\"Your loss!\" she sings.") }] };
    }
    if (e.id === "scout") return { who: "scout", mood: null, title: "A Wounded Scout",
      text: "A scout lies in the corn by the road, his arm bound in a bloody rag. \"Their camp's ahead,\" he gasps. \"Help me up and I'll show you where they sleep.\"",
      options: [
        { label: "Bind his wounds", note: "Pay 10 Kernels. Your next fight starts with 1 extra Mana, and he may find you again.", disabled: () => run.kernels < 10, go: () => { run.kernels -= 10; m.scout = "helped"; m.scoutAct = run.act; run.scoutTip = true; return "He limps off into the rows. \"Next fight, watch their left flank.\""; } },
        { label: "Leave him", note: "Nothing happens.", go: () => { m.scout = "left"; return "You leave him to the crows."; } }] };
    if (e.id === "scoutback") return { who: "scout", mood: "pleased", title: "The Scout Returns",
      text: "The scout you saved steps out of the corn, his arm healed. \"Told you I'd find you. I found something else, too.\"",
      options: [{ label: "See what he found", note: "Pick 1 of 3 cards costing 3 or more.", go: () => { m.scoutReturned = true; cardChoice("scout", offerFrom(ownCards((c) => costOf(c.id) >= 3 && c.type !== "Artifact"), run.deck, 3, rand(`scout|${run.act}`)), "From the scout you saved."); return null; } }] };
    if (e.id === "weather") {
      const flood = e.weather === "flood";
      return { who: "weather", mood: null, title: flood ? "A Storm Rolls In" : "A Dry Wind",
        art: SCENE(flood ? "hr_event_storm" : "hr_event_blight"),
        text: flood ? "The sky goes the colour of a bruise and the first fat drops hit the dust. Whatever waits at the next stop, you'll be fighting it ankle-deep." : "A hot wind blows out of the east for a day and a night. The ground cracks, and the fields ahead are turning to sand.",
        options: [
          { label: "Press on", note: `Gain 15 Kernels. Your next fight is ${flood ? "Flooded (6 tiles turn to Flood)" : "parched (6 tiles turn to Sand)"}.`, go: () => { gainKernels(15); run.weather = e.weather; return flood ? "You walk on through the rain." : "You walk on with your scarf over your mouth."; } },
          { label: "Shelter and wait it out", note: "Heal 2. The weather passes.", go: () => { heal(2); return "By morning the sky is clear."; } }] };
    }
    return null;
  }
  function startRoad(row, col, e) {
    const m = mem();
    m.lastRoad = `${run.act}|${row}`;
    (m.seenAct = m.seenAct || {})[run.act] = [...(m.seenAct[run.act] || []), e.id];
    run.road = { ...e, row, col, result: null };
    run.queue.unshift(`stop:${row},${col}`);
    run.screen = "road";
    save();
    view();
  }
  function roadChoose(i) {
    const scene = roadScene(run.road);
    const o = scene?.options[i];
    if (!o || o.disabled?.()) return;
    const out = o.go();
    if (run.screen === "fight") return;
    if (typeof out === "string") { run.road.result = out; run.screen = "road"; }
    save();
    view();
  }
  function viewRoad() {
    const e = run.road;
    const s = roadScene(e);
    if (!s) return `<div class="hr-wrap"><button type="button" data-hr-go="map">Continue</button></div>`;
    const img = s.art || castArt(s.who, s.mood);
    const fallback = castArt(s.who, null);
    // v0.189.5: the Scarecrow King's questions play a lantern loop over his portrait.
    const castFile = (img || "").match(/(cast_[a-z_]+)\.webp/)?.[1] || "";
    const loop = e.id === "scarecrow" ? window.CornLeaderVideo?.road?.(SCARECROW_QS[e.q]?.key) || "" : window.CornLeaderVideo?.cast?.(castFile) || "";
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel hr-road">
      ${loop ? `<video class="hr-road-face" src="${esc(loop)}" poster="${img}" autoplay muted loop playsinline aria-label="${esc(CAST[s.who]?.name || "")}"></video>` : img ? `<img class="hr-road-face" src="${img}" alt="${esc(CAST[s.who]?.name || "")}" onerror="if(this.src.indexOf('${fallback}')<0)this.src='${fallback}';else this.remove()">` : ""}
      <div class="hr-road-body"><div class="hr-road-kicker">On the road</div><h2>${esc(s.title)}</h2>
      <p>${esc(e.result || s.text)}</p>
      ${e.result ? `<div class="hr-opt"><button type="button" data-hr-go="map">Continue to the stop</button></div>`
        : `<div class="hr-opt">${s.options.map((o, i) => `<button type="button" data-hr-road="${i}" ${o.disabled?.() ? "disabled" : ""}>${esc(o.label)}<small>${esc(o.note)}</small></button>`).join("")}</div>`}</div></div></div>`;
  }
  // In the Scarecrow King's fight he says what you told him.
  function scarecrowRecall() {
    const a = mem().answers;
    return SCARECROW_QS.filter((q) => a[q.key]).map((q) => q.says[a[q.key]]);
  }

  // ---- patron quests (v0.189.2) --------------------------------------------------------------
  // One quest per act from your faction's patron, shown in every fight. Completing it strengthens
  // your blessing (its Favour). Quests marked `act` count over the whole act; the others are judged
  // when you win a fight.
  const QUESTS = {
    Humanum: { text: "Win a fight with 3 of your Units next to your Leader.", goal: 3 },
    Nereids: { text: "Win a fight with 6 or more Water or Flood tiles on the board.", goal: 6 },
    Elphin: { text: "Win a fight with 3 of your Units standing in Forest.", goal: 3 },
    Daemons: { text: "Burn 3 enemy Units to death with fire this act.", goal: 3, act: true },
    Sylphs: { text: "Make 4 kills with Flying Units this act.", goal: 4, act: true },
    Duneborn: { text: "Turn 8 tiles to Sand in one fight, and win it.", goal: 8 },
    Dwarves: { text: "Settle 2 scores this act: destroy an enemy that has destroyed one of your Units.", goal: 2, act: true }
  };
  // What completing the quest does for each blessing.
  const FAVOURS = {
    granary: "Gain 25 more Kernels.",
    hardy: "+3 more maximum Health (and heal 3).",
    anointed: "Enchant another card (choose 1 of 3 Enchants).",
    champion: "Choose another strong card (cost 4 or more).",
    lighter: "Remove 1 more card from your deck.",
    sight: "Early Sight lasts one more act.",
    spring: "Early Spring lasts one more act.",
    mercy: "The Patron's Mercy lasts one more act.",
    merchants: "Gain 30 Kernels to spend with your friends."
  };
  // The acts an Act-1 blessing covers: one more for each Favour.
  const blessAct = (favour) => 1 + (Number(favour) || 0);
  function questNow() {
    const q = QUESTS[run?.faction];
    if (!q || !run) return null;
    if (!run.quest || run.quest.forAct !== run.act) run.quest = { forAct: run.act, n: 0, done: false };
    return { ...run.quest, ...q };
  }

  // ---- Leader Oaths (after a boss) ---------------------------------------------------------
  const OATHS = {
    iron: { name: "Oath of Iron", text: "+3 maximum Health (and heal 3 now)." },
    plenty: { name: "Oath of Plenty", text: "Start every fight with 1 extra Mana (maximum and current)." },
    vanguard: { name: "Oath of the Vanguard", text: "Your first Unit each fight enters with +1 Health." },
    mending: { name: "Oath of Mending", text: "Heal 2 after every fight you win." },
    reach: { name: "Oath of Reach", text: "Your Leader's attack range is 1 more.", worn: "Whoever wears your Leader has 1 more attack range." },
    swift: { name: "Oath of the Road", text: "Your Leader has +1 Move.", worn: "Whoever wears your Leader has +1 Move." },
    might: { name: "Oath of Might", text: "Your Leader has +1 Attack.", worn: "Whoever wears your Leader has +1 Attack." },
    plunder: { name: "Oath of Plunder", text: "Earn half as many Kernels again from fights." },
    foresight: { name: "Oath of Foresight", text: "Draw 1 extra card at the start of every fight." },
    // v0.167 unlocks
    bulwark: { name: "Oath of the Bulwark", text: "Your Leader has Armour 1.", unlock: true },
    hearth: { name: "Oath of the Hearth", text: "Resting at a Camp heals 15% more of your maximum Health.", unlock: true }
  };
  // ---- v0.167 unlocks between runs ------------------------------------------------------------
  // Milestones across all your runs add new Enchants, Oaths and starting bonuses. They only add:
  // nothing you had is taken away. Daily runs and runs from a friend's code use the base pool, so
  // they stay the same for everyone.
  const UNLOCKS = [
    { id: "purse", kind: "Starting bonus", name: "Full Purse", text: "Start the run with 30 Kernels.", need: (p) => (p.bestAct || 0) >= 1, needText: "Clear Act 1 once." },
    { id: "plated", kind: "Enchant", name: "Plated", text: ENCHANTS_TEXT("plated"), need: (p) => (p.fightsWon || 0) >= 10, progress: (p) => [p.fightsWon || 0, 10], needText: "Win 10 fights." },
    { id: "quick", kind: "Enchant", name: "Quick", text: ENCHANTS_TEXT("quick"), need: (p) => (p.elitesWon || 0) >= 3, progress: (p) => [p.elitesWon || 0, 3], needText: "Defeat 3 Elites." },
    { id: "bulwark", kind: "Oath", name: "Oath of the Bulwark", text: "Your Leader has Armour 1.", need: (p) => (p.bossesWon || 0) >= 2, progress: (p) => [p.bossesWon || 0, 2], needText: "Defeat 2 bosses." },
    { id: "seasoned", kind: "Starting bonus", name: "Seasoned", text: "Start the run with 2 more maximum Health.", need: (p) => (p.fightsWon || 0) >= 25, progress: (p) => [p.fightsWon || 0, 25], needText: "Win 25 fights." },
    { id: "hearth", kind: "Oath", name: "Oath of the Hearth", text: "Resting at a Camp heals 15% more.", need: (p) => (p.wins || 0) >= 1, needText: "Win a run." }
  ];
  function ENCHANTS_TEXT(k) { return { plated: "+1 Armour.", quick: "Haste: it can move and attack the turn it's played." }[k]; }
  const unlocked = (id) => !!UNLOCKS.find((u) => u.id === id)?.need(profile);
  const enchantPool = () => Object.keys(ENCHANTS).filter((k) => !ENCHANTS[k].unlock || run?.pool?.includes(k));
  const oathPool = () => Object.keys(OATHS).filter((k) => !OATHS[k].unlock || run?.pool?.includes(k));
  function checkUnlocks(before) {
    const fresh = UNLOCKS.filter((u) => !before.includes(u.id) && u.need(profile)).map((u) => u.id);
    if (fresh.length && run) run.newUnlocks = [...new Set([...(run.newUnlocks || []), ...fresh])];
  }
  const unlockedNow = () => UNLOCKS.filter((u) => u.need(profile)).map((u) => u.id);
  const hasOath = (key) => !!run?.oaths?.includes(key);
  // Skidbladnir passes these Oaths on to whoever wears him (v0.199).
  const oathText = (key) => (OATHS[key].worn && LEADER_DB[run?.leader]?.keywords?.HeroBlessing ? OATHS[key].worn : OATHS[key].text);

  // ---- bosses ---------------------------------------------------------------------------------
  const BOSSES = {
    scarecrow: { name: "The Scarecrow King", attack: 3, health: 18, move: 1, range: 1,
      twist: "The field grows: from his 3rd turn, tall corn rises in a ring around him each turn (1, 2, then 3 hexes out). Every 2 turns a Strawman (1/2) rises on each Forest and Plains tile next to him.",
      mood: "Hit him for 6 or more in one turn and he flees up to 5 hexes into the corn, Cloaked for a turn.",
      phase2: "Below half Health the field runs wild: Strawmen rise every turn and the corn grows two rings at a time." },
    bell: { name: "The Drowned Bell", attack: 2, health: 22, move: 1, range: 2,
      twist: "Every 3 turns it tolls and floods the ring of tiles 2 hexes around it.",
      mood: "A turn it goes unhit, the tide rises one ring from the edge and it heals 1. Once the tide reaches it, every unhit turn drowns: your Units on Water or Flood take 1. Hit it for 5 or more in one turn and it rings, Stunning your Units next to it.",
      phase2: "Below half Health the deep tolls every turn: your Units on Water or Flood take 1." },
    tyrant: { name: "The Ash Tyrant", attack: 4, health: 22, move: 2, range: 1,
      twist: "Fire follows him: at the end of his turns, his tile and the tiles around him catch fire.",
      mood: "When he kills a Unit he stops to gloat and doesn't move on his next turn.",
      phase2: "Below half Health he is Enraged: he drags your Leader into a Fire Cage beside him. Your Leader can't act and takes 1 each turn until you break the cage (6 Health)." },
    mother: { name: "The Harvest Mother", attack: 3, health: 28, move: 1, range: 2,
      twist: "She wears a faction's mask for 2 turns at a time: Daemon fire, Nereid flood, Humanum shields, Sylph gales, Duneborn sand, Elphin growth.",
      phase2: "Below half Health she hurries through any mask she hasn't worn yet, one turn each, then wears all six at once, each a little weaker." }
  };
  // v0.187.4: Growth (her heal) comes last; early on she has rarely been hurt, so it did nothing.
  const MASKS = ["Daemons", "Nereids", "Humanum", "Sylphs", "Duneborn", "Elphin"];

  // ---- objectives ------------------------------------------------------------------------------
  const OBJECTIVES = {
    rout: { name: "Rout", short: "" },
    heartland: { name: "Hold the Heartland", short: "Heartland" },
    seize: { name: "Seize", short: "Seize" },
    hunt: { name: "Hunt", short: "Hunt" },
    escort: { name: "Escort", short: "Escort" },
    breach: { name: "Breach", short: "Breach" },
    boss: { name: "Boss", short: "" }
  };

  // ---- Elite rules (v0.189.0) ----------------------------------------------------------------------
  // Each Elite bends one rule, like Balatro's boss blinds. The rule shows on the map before you pick
  // your road, on the fight box and on the Champion's name. Every rule is about the Champion or its
  // warband, so the player's own cards work as usual.
  const ELITE_RULES = {
    ironhide: { name: "Iron Hide", icon: "⛨", text: "The Champion takes at most 3 damage from each hit." },
    bodyguard: { name: "Bodyguard", icon: "⛉", text: "The Champion can't be attacked while another enemy Unit stands next to it. Spells still reach it." },
    rally: { name: "Rally", icon: "⚑", text: "The first time the Champion drops to half Health, it falls back from your Units and calls 2 Units to its side." },
    bloodprice: { name: "Blood Price", icon: "♥", text: "Each time another enemy Unit dies, the Champion heals 2." },
    duel: { name: "Duel", icon: "⚔", text: "The Champion takes double damage from your Leader, and half (rounded up) from everything else." },
    laststand: { name: "Last Stand", icon: "✸", text: "When the Champion falls, every other enemy Unit gains +2 Attack." },
    swift: { name: "Swift", icon: "➶", text: "Every enemy Unit has +1 Move." },
    thorns: { name: "Thorns", icon: "✶", text: "A Unit that attacks the Champion takes 1 damage." }
  };
  // Drawn from their own seed, so a run code still makes the same map as before.
  function assignEliteRules(rows, act, seed) {
    const r = rng(`${seed}|elite|${act}`), keys = Object.keys(ELITE_RULES);
    rows.forEach((row) => row.forEach((s) => { if (s.type === "elite" && !ELITE_RULES[s.rule]) s.rule = keys[Math.floor(r() * keys.length)]; }));
  }

  // ---- regions (v0.164) --------------------------------------------------------------------------
  // The map is split into painted regions; a stop's region sets the board for its fight, so
  // routes differ: the left road may climb into the Highlands while the right one is waterlogged.
  const REGIONS = {
    // `top`: the board's generator thins Mountains to keep a road open, so a few regions top
    // their terrain up to a share of the board afterwards (never closing the road, never
    // under a Unit, a building or a zone entrance).
    fields: { name: "Cornfields", preset: "balanced", flood: false, color: "#8a7a3a", tex: "hr_terrain_fields",
      note: "Open farmland: the usual mix of terrain." },
    highlands: { name: "Highlands", preset: "rugged", flood: false, top: { Mountain: 0.22 }, color: "#6d6a63", tex: "hr_terrain_highlands",
      note: "Rocky and mountainous: Mountains block movement, so the lanes are narrow." },
    marsh: { name: "Waterlogged", preset: "watery", flood: true, top: { Water: 0.2, Flood: 0.16 }, color: "#3f6a6e", tex: "hr_terrain_marsh",
      note: "Flooded fields: lots of Water and Flood. Good for the Nereids, slow for everyone else." },
    deepwood: { name: "Deepwood", preset: "forested", flood: false, color: "#3e5b32", tex: "hr_terrain_deepwood",
      note: "Thick forest: plenty of Forest cover." },
    dunes: { name: "Dunes", preset: "sandy", flood: false, color: "#b08d4e", tex: "hr_terrain_dunes",
      note: "Drifting sand: Sand instead of Water. Sand never burns or floods." }
  };
  const REGION_WEIGHTS = {
    1: [["fields", 4], ["deepwood", 3], ["marsh", 2], ["highlands", 1], ["dunes", 1]],
    2: [["marsh", 3], ["deepwood", 3], ["highlands", 2], ["fields", 1], ["dunes", 2]],
    3: [["highlands", 3], ["dunes", 3], ["marsh", 2], ["deepwood", 1], ["fields", 1]]
  };
  // Four region centres: two in the lower half, two in the upper half, one on each side, so the
  // left and right roads cross different country. Each stop takes the nearest centre's region.
  function regionSeeds(act, seed = run?.seed) {
    const r = rng(`${seed}|regions|${act}`);
    const table = REGION_WEIGHTS[Math.min(3, act)] || REGION_WEIGHTS[1];
    const used = [];
    const pick = () => {
      const left = table.filter(([id]) => !used.includes(id));
      const id = weighted(left.length ? left : table, r);
      used.push(id);
      return id;
    };
    const seeds = [
      { x: 0.12 + r() * 0.22, y: 0.15 + r() * 0.25 },
      { x: 0.66 + r() * 0.22, y: 0.15 + r() * 0.25 },
      { x: 0.12 + r() * 0.22, y: 0.62 + r() * 0.25 },
      { x: 0.66 + r() * 0.22, y: 0.62 + r() * 0.25 }
    ];
    for (const sd of seeds) sd.region = pick();
    return seeds;
  }
  const nearestRegion = (seeds, x, y) => seeds.reduce((best, sd) => ((sd.x - x) ** 2 + (sd.y - y) ** 2 < (best.x - x) ** 2 + (best.y - y) ** 2 ? sd : best), seeds[0]).region;
  // y runs 0 (first row) to 1 (boss).
  function assignRegions(rows, act, seed) {
    const seeds = regionSeeds(act, seed);
    rows.forEach((row, i) => row.forEach((s, j) => {
      if (!s.region) s.region = nearestRegion(seeds, (j + 0.5) / row.length, i / Math.max(1, rows.length - 1));
    }));
    return seeds;
  }

  // ---- profile (between runs) and Heat --------------------------------------------------------
  function loadProfile() {
    try { return { runs: 0, wins: 0, heat: 0, bestAct: 0, ...(JSON.parse(localStorage.getItem(PROFILE) || "null") || {}) }; } catch { return { runs: 0, wins: 0, heat: 0, bestAct: 0 }; }
  }
  let profile = loadProfile();
  function saveProfile() { try { localStorage.setItem(PROFILE, JSON.stringify(profile)); } catch {} }
  // v0.189.1 Mask Heat (replaces Heat 0–3): 7 levels. Each level cracks one more of the Harvest
  // Mother's Masks, in the order she wears them. A cracked Mask adds one run-wide rule, and its power
  // comes back unbound in her fight. Win a run of 2 or more acts at your top level to crack the next.
  // At 6 she is maskless: the Masks were seals the six factions put on her, not her faces.
  const MAX_HEAT = 6;
  const HEAT_MASKS = [
    { mask: "Daemons", rule: "one more enemy Unit in every fight; Hold the Heartland starts with 5 Resolve." },
    { mask: "Nereids", rule: "Camps heal 20% (not 30%); after a boss you heal a third of your wounds (not half)." },
    { mask: "Humanum", rule: "bosses have 4 more Health; War Standards have 3 more." },
    { mask: "Sylphs", rule: "enemy Units have +1 Move on their first turn of every fight." },
    { mask: "Duneborn", rule: "a Scarab rises with the enemy in every fight." },
    { mask: "Elphin", rule: "bosses heal 2 at the start of each of their turns. She is maskless." }
  ];
  const HEAT_NAMES = ["Mask of Fire", "Mask of the Flood", "Mask of Shields", "Mask of the Gale", "Mask of Sand", "Mask of Growth"];
  const HEAT_TEXT = [
    "Mask Heat 0: the standard run. Every Mask holds.",
    ...HEAT_MASKS.map((m, i) => `Mask Heat ${i + 1}: the ${HEAT_NAMES[i]} cracks: ${m.rule}${i ? ` Plus the rules of every lower level.` : ""}`)
  ];
  const heat = () => Number(run?.heat) || 0;
  // The Masks cracked at this run's Heat; they work unbound in her fight.
  const crackedMasks = () => HEAT_MASKS.slice(0, heat()).map((m) => m.mask);

  // ---- run state and saving ----------------------------------------------------------------
  let run = migrate(load());
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      return saved && saved.v === 1 ? saved : null;
    } catch { return null; }
  }
  function migrate(r) {
    if (!r) return null;
    r.ench = Array.isArray(r.ench) ? r.ench : [];
    while (r.ench.length < r.deck.length) r.ench.push(null);
    r.kernels = Number(r.kernels) || 0;
    r.oaths = Array.isArray(r.oaths) ? r.oaths : [];
    r.queue = Array.isArray(r.queue) ? r.queue : [];
    r.heat = Number(r.heat) || 0;
    r.removals = Number(r.removals) || 0;
    r.stats = { fights: 0, elites: 0, bosses: 0, cardsAdded: 0, enchants: 0, ...(r.stats || {}) };
    // v0.164: runs saved before regions get them now (the same ones a new run would draw).
    if (Array.isArray(r.map)) r.map.forEach((rows, i) => Array.isArray(rows) && assignRegions(rows, i + 1, r.seed));
    // v0.189.0: Elites on maps saved before Elite rules get theirs now.
    if (Array.isArray(r.map)) r.map.forEach((rows, i) => Array.isArray(rows) && assignEliteRules(rows, i + 1, r.seed));
    return r;
  }
  function save() {
    // v0.186.4: remember this browser's seat in the co-op room, for Rejoin room.
    const s = run?.coop && net();
    if (s?.connected && s.clientId && s.roomCode && s.roomCode === run.coop.room) run.coop.client = s.clientId;
    try {
      if (run) localStorage.setItem(STORE, JSON.stringify(run));
      else localStorage.removeItem(STORE);
    } catch {}
    syncEntryButton();
  }
  // v0.169 co-op: the host plays P1, the partner P3, the enemy is always P2.
  const ME = () => run?.coop?.seat || "P1";
  const MATE = () => (ME() === "P1" ? "P3" : "P1");
  const sameTeam = (a, b) => (typeof teamOf === "function" ? teamOf(a) === teamOf(b) : a === b);
  const isCoopFight = () => !!fightCfg()?.coop;
  const rand = (tag) => rng(`${run.seed}|${tag}`);
  const stopTag = (extra) => `${run.act}|${run.pos?.row}|${run.pos?.col}|${extra}`;
  const leaderMaxHealth = (leaderId) => Number(LEADER_DB[leaderId]?.health ?? 12);

  function newRun(opts) {
    const seed = opts.seed || `run-${Math.random().toString(36).slice(2, 8)}`;
    const maxHp = leaderMaxHealth(opts.leader);
    run = migrate({
      v: 1, version: VERSION, seed, startedAt: new Date().toISOString(),
      faction: opts.faction, leader: opts.leader, heat: Math.min(profile.heat, Number(opts.heat) || 0),
      radius: opts.radius, acts: opts.acts, perAct: opts.perAct, level: opts.level,
      deck: [], ench: [], hp: maxHp, maxHp, kernels: 0, oaths: [], queue: [],
      act: 1, pos: null, map: [], screen: "draft",
      draft: { pick: 0, offer: null },
      reward: null, event: null, fight: null, shop: null, enchanting: null, picking: null, oathOffer: null,
      stats: {}, history: [], daily: opts.daily || null,
      pool: opts.daily || opts.shared ? [] : unlockedNow(),
      bonus: !opts.daily && !opts.shared && !opts.coop && opts.bonus && unlocked(opts.bonus) ? opts.bonus : null,
      coop: opts.coop ? { votes: {}, fightNo: 0, mate: null, ...opts.coop } : null
    });
    if (run.bonus === "purse") run.kernels += 30;
    if (run.bonus === "seasoned") { run.maxHp += 2; run.hp += 2; }
    for (const id of baseDeck(run.leader, run.faction)) addCard(id);
    const bosses = bossOrder(run.acts, rand("bosses"));
    for (let a = 1; a <= run.acts; a++) run.map.push(buildAct(a, bosses[a - 1]));
    nextDraftOffer();
    run.screen = "story";
    run.story = { kind: "intro", i: 0, then: "draft" };
    profile.runs += 1;
    saveProfile();
    save();
  }
  function baseDeck(leaderId, faction) {
    const list = (DECK_DB[`leader_${leaderId}`]?.cardIds || [])
      .filter((id) => playable(CARD_DB[id]) && CARD_DB[id].type !== "Artifact" && costOf(id) <= 3)
      .map((id, i) => [id, i]).sort((a, b) => costOf(a[0]) - costOf(b[0]) || a[1] - b[1]).map(([id]) => id);
    const out = [];
    const take = (ids, n) => { for (const id of ids) { if (n <= 0 || out.length >= BASE_DECK) break; if (copies(out, id) < MAX_COPIES) { out.push(id); n--; } } };
    take(list.filter((id) => CARD_DB[id].type === "Unit"), 5);
    take(list.filter((id) => CARD_DB[id].type === "Spell"), BASE_DECK - out.length);
    take(list.filter((id) => CARD_DB[id].type === "Unit"), BASE_DECK - out.length);
    take(factionCards(faction).filter((c) => c.type === "Unit" && costOf(c.id) <= 3).map((c) => c.id), BASE_DECK - out.length);
    return out;
  }
  // Every run ends with the Harvest Mother; earlier acts get the Scarecrow King, then the Bell or the Tyrant.
  function bossOrder(acts, r) {
    if (acts === 1) return ["mother"];
    if (acts === 2) return ["scarecrow", "mother"];
    return ["scarecrow", r() < 0.5 ? "bell" : "tyrant", "mother"];
  }
  function addCard(id, ench = null) {
    run.deck.push(id);
    run.ench.push(ench);
  }
  function removeAt(index) {
    run.deck.splice(index, 1);
    run.ench.splice(index, 1);
  }

  // ---- the map ----------------------------------------------------------------------------------
  // Each act: `perAct` rows of 2–3 mixed stops, then one Camp, then the Boss.
  function buildAct(act, boss) {
    const r = rand(`map|${act}`);
    const rows = [];
    for (let i = 0; i < run.perAct; i++) {
      const count = i === 0 ? 3 : (r() < 0.5 ? 2 : 3);
      const row = [];
      for (let j = 0; j < count; j++) row.push(makeStop(i, r));
      // Every row offers at least one plain fight.
      if (!row.some((s) => s.type === "fight")) row[0] = makeStop(i, r, "fight");
      rows.push(row);
    }
    // At least one Merchant per act.
    if (!rows.flat().some((s) => s.type === "merchant")) {
      const i = Math.max(1, Math.floor(run.perAct / 2));
      const row = rows[i];
      const j = row.findIndex((s, k) => s.type !== "fight" || row.filter((x) => x.type === "fight").length > 1 || k > 0);
      row[j >= 0 ? j : row.length - 1] = { type: "merchant" };
      if (!row.some((s) => s.type === "fight")) row[0] = makeStop(i, r, "fight");
    }
    rows.push([{ type: "camp" }]);
    rows.push([{ type: "boss", boss, enemy: pickOne(FACTIONS.filter((f) => f !== run.faction), r) }]);
    assignRegions(rows, act);
    assignEliteRules(rows, act, run.seed);
    // Links: each stop leads to the nearest 1–2 stops in the next row; every stop is reachable.
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      const x = (j, n) => (j + 0.5) / n;
      a.forEach((s, j) => {
        const order = b.map((_, k) => k).sort((p, q) => Math.abs(x(p, b.length) - x(j, a.length)) - Math.abs(x(q, b.length) - x(j, a.length)));
        s.next = [order[0]];
        if (order.length > 1 && r() < 0.45 && Math.abs(x(order[1], b.length) - x(j, a.length)) < 0.5) s.next.push(order[1]);
      });
      b.forEach((_, k) => {
        if (a.some((s) => s.next.includes(k))) return;
        let best = 0;
        a.forEach((s, j) => { if (Math.abs(x(j, a.length) - x(k, b.length)) < Math.abs(x(best, a.length) - x(k, b.length))) best = j; });
        a[best].next.push(k);
      });
      a.forEach((s) => s.next.sort((p, q) => p - q));
    }
    rows[rows.length - 1][0].next = [];
    return rows;
  }
  function makeStop(row, r, force) {
    let type = force || "fight";
    if (!force && row > 0) {
      const table = [["fight", 50], ["event", 20], ["merchant", 8]];
      if (row >= 2) table.push(["elite", 12]);
      if (row < run.perAct - 1) table.push(["camp", 9]);
      type = weighted(table, r);
    }
    const stop = { type };
    if (type === "fight" || type === "elite") {
      stop.enemy = pickOne(FACTIONS.filter((f) => f !== run.faction), r);
      if (type === "elite") stop.objective = r() < 0.6 ? "rout" : "breach";
      else stop.objective = row === 0 ? "rout" : weighted([["rout", 40], ["heartland", 15], ["seize", 15], ["hunt", 10], ["escort", 10], ["breach", 10]], r);
    }
    if (type === "event") stop.event = pickOne(Object.keys(EVENTS).filter((k) => !run.coop || k !== "ambush"), r);
    return stop;
  }
  const actRows = () => run.map[run.act - 1];
  function reachable() {
    const rows = actRows();
    if (!run.pos) return rows[0].map((_, j) => ({ row: 0, col: j }));
    const here = rows[run.pos.row][run.pos.col];
    return (here.next || []).map((k) => ({ row: run.pos.row + 1, col: k }));
  }

  // ---- starting draft --------------------------------------------------------------------------
  function nextDraftOffer() {
    const pool = leaderDeckPool(run.leader, run.faction);
    const cheap = run.draft.pick < 6;
    const ids = pool.filter((id) => !cheap || costOf(id) <= 3);
    run.draft.offer = offerFrom(ids.length >= 3 ? ids : pool, run.deck, 3, rand(`draft|${run.draft.pick}`));
  }
  function draftPick(id) {
    if (!run?.draft?.offer?.includes(id)) return;
    addCard(id);
    run.draft.pick += 1;
    if (run.draft.pick >= DRAFT_PICKS) {
      run.draft = null;
      run.patron = { offer: shuffle(Object.keys(BLESSINGS), rand("patron")).slice(0, 3) };
      run.screen = "patron";
    } else nextDraftOffer();
    save();
    view();
  }

  function takeBlessing(key) {
    if (!run.patron?.offer?.includes(key)) return;
    run.blessing = key;
    run.patron = null;
    if (key === "granary") gainKernels(25);
    if (key === "hardy") { run.maxHp += 3; run.hp += 3; }
    if (key === "anointed") { startEnchant(3); save(); view(); return; }
    if (key === "champion") {
      const offer = offerFrom(ownCards((c) => costOf(c.id) >= 4 && c.type !== "Artifact"), run.deck, 3, rand("patron|champion"));
      cardChoice("patron", offer, `${PATRONS[run.faction]?.name || "Your patron"} offers you a champion.`);
      save(); view(); return;
    }
    if (key === "lighter") { run.queue.unshift("remove"); startPicking("remove"); save(); view(); return; }
    afterStop();
  }
  const blessed = (key) => run?.blessing === key;

  // ---- flow: stops and the step queue ----------------------------------------------------------
  function enterStop(row, col) {
    if (!reachable().some((p) => p.row === row && p.col === col)) return;
    // v0.189.3: something may be waiting on the road first.
    const e = roadEncounter(row);
    if (e) return startRoad(row, col, e);
    proceedStop(row, col);
  }
  // ---- the spreading blight (v0.189.4) --------------------------------------------------------------
  // Each step you take, a stop or two ahead turns blighted (1 in Act 1, 2 after), spreading from the
  // boss end of the map toward you. A blighted fight is harder (a Blighted Husk joins the enemy and
  // 4 tiles are Blight all fight) and pays more (1.5× Kernels and a choice of 4 stronger cards).
  const BLIGHT_TEXT = "Blighted: a Blighted Husk joins the enemy and 4 tiles are Blight all fight (a Unit that ends its turn there takes 1). Pays 1.5× Kernels and a choice of 4 stronger cards.";
  function spreadBlight(row) {
    const rows = actRows();
    if (!rows) return 0;
    const r = rand(`blight|${run.act}|${row}|${run.pos?.col}`);
    const want = run.act === 1 ? 1 : 2;
    const open = [];
    for (let i = rows.length - 1; i > row; i--) rows[i].forEach((s, j) => { if ((s.type === "fight" || s.type === "elite") && !s.blighted) open.push({ s, i, k: r() }); });
    open.sort((a, b) => b.i - a.i || a.k - b.k);
    const hit = open.slice(0, want);
    for (const o of hit) o.s.blighted = true;
    run.blightNote = hit.length ? `The blight spreads: ${hit.length === 1 ? "a stop" : `${hit.length} stops`} ahead turn${hit.length === 1 ? "s" : ""} grey.` : "";
    return hit.length;
  }
  function proceedStop(row, col) {
    run.pos = { row, col };
    try { spreadBlight(row); } catch {}
    const stop = actRows()[row][col];
    run.history.push(`${run.act}.${row + 1} ${stop.type}${stop.objective ? ` (${stop.objective})` : ""}`);
    if (stop.type === "camp") run.screen = "camp";
    else if (stop.type === "event") { run.screen = "event"; run.event = { id: stop.event }; }
    else if (stop.type === "merchant") { openShop(); }
    // v0.187.4: the Harvest Mother speaks before her fight, with her portrait (solo runs; co-op goes straight in).
    else if (stop.boss === "mother" && !run.coop) { run.story = { kind: "mother", i: 0, then: "fight" }; run.screen = "story"; }
    else { save(); startFight(stop); return; }
    save();
    view();
  }
  // Steps after a stop: "reward:<kind>", "enchant", "oath", "shop", "advance". Empty → the map.
  function afterStop() {
    run.reward = null;
    run.event = null;
    run.enchanting = null;
    run.picking = null;
    run.oathOffer = null;
    while (run.queue.length) {
      const step = run.queue.shift();
      if (step.startsWith("reward:")) { offerReward(step.slice(7)); save(); view(); return; }
      if (step === "enchant") { startEnchant(3); save(); view(); return; }
      if (step.startsWith("stop:")) { const [r0, c0] = step.slice(5).split(",").map(Number); run.road = null; proceedStop(r0, c0); return; }
      if (step === "rival:won") { const m = mem(); m.rival[run.act - 1] = "beaten"; continue; }
      if (step === "favour:champion") {
        const offer = offerFrom(ownCards((c) => costOf(c.id) >= 4 && c.type !== "Artifact"), run.deck, 3, rand(`favour|champion|${run.act}`));
        cardChoice("patron", offer, `${PATRONS[run.faction]?.name || "Your patron"} is pleased: choose another champion.`);
        save(); view(); return;
      }
      if (step === "oath") { offerOaths(); save(); view(); return; }
      if (step === "shop") { run.screen = "shop"; save(); view(); return; }
      if (step === "remove") { if (run.deck.length > MIN_DECK) { startPicking("remove"); save(); view(); return; } continue; }
      if (step === "advance") {
        if (run.act >= run.acts) { endRun(true); return; }
        run.act += 1;
        run.pos = null;
        run.blightNote = "";
        run.story = { kind: "act", act: run.act, i: 0, then: "map" };
        run.screen = "story";
        save();
        view();
        return;
      }
    }
    run.screen = "map";
    save();
    view();
  }
  function heal(amount) {
    const before = run.hp;
    run.hp = Math.min(run.maxHp, run.hp + Math.max(0, Math.round(amount)));
    return run.hp - before;
  }
  function hurt(amount) { run.hp = Math.max(1, run.hp - amount); }
  function gainKernels(n) { run.kernels += Math.max(0, Math.round(n)); }

  // Rewards: 1 of 3 cards, or skip.
  function offerReward(kind, custom) {
    const r = rand(`reward|${stopTag(kind)}`);
    let offer = custom;
    if (!offer) {
      let ids = factionCards(run.faction).map((c) => c.id);
      if (kind === "elite" || kind === "boss") {
        const big = ids.filter((id) => costOf(id) >= 4);
        if (big.length >= 3) ids = big;
      }
      // v0.189.4 a blighted fight offers 4 stronger cards.
      const blighted = run.lastBlighted && (kind === "fight" || kind === "elite");
      if (blighted) { const strong = ids.filter((id) => costOf(id) >= (kind === "elite" ? 5 : 3)); if (strong.length >= 4) ids = strong; }
      offer = offerFrom(ids, run.deck, blighted ? 4 : 3, r);
      // A boss can offer your faction's Saga.
      const saga = sagaOf(run.faction, run.leader);
      if (kind === "boss" && saga && !run.deck.includes(saga)) offer = [saga, ...offer.slice(0, 2)];
    }
    const kernels = ["fight", "elite", "boss"].includes(kind) ? Number(run.lastKernels) || 0 : 0;
    run.lastKernels = 0;
    run.reward = { kind, offer, kernels, blighted: !!run.lastBlighted && (kind === "fight" || kind === "elite") };
    run.lastBlighted = false;
    run.screen = "reward";
  }
  function claimReward(id) {
    if (!run || run.screen !== "reward") return;
    if (id && run.reward?.offer?.includes(id)) { addCard(id); run.stats.cardsAdded += 1; }
    afterStop();
  }

  // Enchanting: choose 1 of `n` Enchants, then a card it fits.
  function startEnchant(n, fixedKey) {
    const keys = enchantPool();
    const r = rand(`enchant|${stopTag(run.stats.enchants)}`);
    const options = fixedKey ? [fixedKey] : shuffle(keys, r).slice(0, n);
    run.enchanting = { options, chosen: fixedKey || null };
    run.screen = "enchant";
  }
  function enchantableIndexes(key) {
    return run.deck.map((id, i) => i).filter((i) => !run.ench[i] && enchantFits(key, run.deck[i]));
  }
  function applyEnchant(index) {
    const key = run.enchanting?.chosen;
    if (!key || run.ench[index] || !enchantFits(key, run.deck[index])) return;
    run.ench[index] = key;
    run.stats.enchants += 1;
    afterStop();
  }
  function enchantRandomCard() {
    const r = rand(`randench|${stopTag(run.stats.enchants)}`);
    for (const key of shuffle(enchantPool(), r)) {
      const open = enchantableIndexes(key);
      if (!open.length) continue;
      const i = pickOne(open, r);
      run.ench[i] = key;
      run.stats.enchants += 1;
      return `${CARD_DB[run.deck[i]]?.name} is now ${enchantName(key)}.`;
    }
    return "Nothing in your deck could take an Enchant.";
  }

  // Oaths: pick 1 of 3 after a boss (not after the last one).
  function offerOaths() {
    const open = oathPool().filter((k) => !run.oaths.includes(k));
    run.oathOffer = shuffle(open, rand(`oath|${run.act}`)).slice(0, 3);
    run.screen = "oath";
  }
  function takeOath(key) {
    if (!run.oathOffer?.includes(key)) return;
    run.oaths.push(key);
    if (key === "iron") { run.maxHp += 3; run.hp += 3; }
    afterStop();
  }

  // Picking a card from the deck: remove, transform (Mill), copy (Seed Vault).
  function startPicking(mode, price = 0, shop = false) {
    run.picking = { mode, price, shop };
    run.screen = "pick";
  }
  function pickCard(index) {
    const p = run.picking;
    const id = run.deck[index];
    if (!p || !id) return;
    if (p.mode === "remove") {
      if (run.deck.length <= MIN_DECK) return;
      if (p.price) { if (run.kernels < p.price) return; run.kernels -= p.price; if (p.shop) run.removals += 1; }
      removeAt(index);
    } else if (p.mode === "transform") {
      if (run.deck.length <= MIN_DECK - 1) return;
      const r = rand(`mill|${stopTag(index)}`);
      const target = Math.min(7, costOf(id) + 1);
      const pool = factionCards(run.faction).map((c) => c.id).filter((x) => costOf(x) === target && copies(run.deck, x) < MAX_COPIES);
      removeAt(index);
      if (pool.length) addCard(pickOne(pool, r));
    } else if (p.mode === "copy") {
      if (copies(run.deck, id) >= MAX_COPIES) return;
      addCard(id, run.ench[index]);
    }
    afterStop();
  }

  // ---- the Merchant -------------------------------------------------------------------------------
  const discount = (n) => (blessed("merchants") ? Math.round((n * 0.75) / 5) * 5 : n);
  const priceOf = (id, off) => discount((costOf(id) <= 2 ? 35 : costOf(id) <= 4 ? 50 : 70) + (off ? 15 : 0));
  function openShop() {
    const r = rand(`shop|${stopTag("")}`);
    const own = offerFrom(factionCards(run.faction).map((c) => c.id), run.deck, 5, r);
    const offFaction = pickOne(FACTIONS.filter((f) => f !== run.faction), r);
    const off = offerFrom(factionCards(offFaction).map((c) => c.id), run.deck, 1, r)[0];
    run.shop = {
      cards: [...own.map((id) => ({ id, price: priceOf(id, false) })), ...(off ? [{ id: off, price: priceOf(off, true), off: true }] : [])],
      enchant: discount(75), enchantSold: false
    };
    run.screen = "shop";
  }
  const removePrice = () => discount(50 + 25 * run.removals);
  function buy(kind, index) {
    const shop = run.shop;
    if (!shop) return;
    if (kind === "card") {
      const item = shop.cards[index];
      if (!item || item.sold || run.kernels < item.price || copies(run.deck, item.id) >= MAX_COPIES) return;
      run.kernels -= item.price;
      item.sold = true;
      addCard(item.id);
      run.stats.cardsAdded += 1;
      save(); view();
      return;
    }
    if (kind === "enchant") {
      if (shop.enchantSold || run.kernels < shop.enchant) return;
      run.kernels -= shop.enchant;
      shop.enchantSold = true;
      run.queue.unshift("shop");
      startEnchant(3);
      save(); view();
      return;
    }
    if (kind === "remove") {
      if (run.kernels < removePrice() || run.deck.length <= MIN_DECK) return;
      run.queue.unshift("shop");
      startPicking("remove", removePrice(), true);
      save(); view();
    }
  }

  // ---- events (21) ---------------------------------------------------------------------------------
  // Each option: label, note, optional disabled(), and go() which sets the next screen or calls done().
  const done = () => afterStop();
  function offFactionCards(filter, n, tag) {
    const r = rand(`${tag}|${stopTag("")}`);
    const faction = pickOne(FACTIONS.filter((f) => f !== run.faction), r);
    return { faction, offer: offerFrom(factionCards(faction).filter(filter).map((c) => c.id), run.deck, n, r) };
  }
  function cardChoice(kind, offer, note) {
    if (!offer.length) return done();
    offerReward(kind, offer);
    run.reward.note = note || "";
  }
  function ownCards(filter) { return factionCards(run.faction).filter(filter).map((c) => c.id); }
  function randomOwnCard(filter, tag) {
    const pool = ownCards(filter).filter((id) => copies(run.deck, id) < MAX_COPIES);
    return pool.length ? pickOne(pool, rand(`${tag}|${stopTag("")}`)) : null;
  }
  function eventNote(text) { run.event.result = text; }
  const witchPrice = () => 5 + 10 * Math.min(3, Math.max(1, run.act));
  const EVENTS = {
    trader: { title: "The Wandering Trader", text: "A cart creaks out of the rows, hung with charms from distant lands. \"Something foreign for your deck, friend? First one's free.\"",
      options: () => [
        { label: "Look at the wares", note: "Pick 1 of 3 cards from another faction.", go: () => { const o = offFactionCards((c) => costOf(c.id) <= 5, 3, "trader"); cardChoice("trader", o.offer, `${o.faction} cards. Off-faction cards only reach a run through events and the Merchant.`); } },
        { label: "Wave it on", note: "Nothing happens.", go: done }] },
    well: { title: "The Old Well", text: "A stone well stands alone in a stubble field. The water is cold and tastes of iron.",
      options: () => [
        { label: "Drink deeply", note: "Heal 4.", go: () => { heal(4); done(); } },
        { label: "Drop a coin and make a wish", note: "Gain 1 maximum Health.", go: () => { run.maxHp += 1; run.hp += 1; done(); } }] },
    bargain: { title: "The Scarecrow's Bargain", text: "The scarecrow's head turns to follow you. \"Leave something behind,\" it rasps, \"or bleed a little and take something better.\"",
      options: () => [
        { label: "Leave something behind", note: "Remove a card from your deck.", disabled: () => run.deck.length <= MIN_DECK, go: () => startPicking("remove") },
        { label: "Bleed a little", note: "Lose 3 Health. Pick 1 of 3 cards costing 4 or more.", disabled: () => run.hp <= 3, go: () => { hurt(3); cardChoice("bargain", offerFrom(ownCards((c) => costOf(c.id) >= 4), run.deck, 3, rand(`bargain|${stopTag("")}`))); } },
        { label: "Walk on", note: "Nothing happens.", go: done }] },
    granary: { title: "The Burnt Granary", text: "The granary is a black shell, but something in the ashes still glows with a strange warmth.",
      options: () => [
        { label: "Reach into the embers", note: "Lose 3 Health. Enchant a card (1 of 3 Enchants).", disabled: () => run.hp <= 3, go: () => { hurt(3); startEnchant(3); } },
        { label: "Leave it be", note: "Nothing happens.", go: done }] },
    ambush: { title: "Ambush in the Rows", text: "Stalks rustle on every side. Whoever is out there has been waiting for you.",
      options: () => [
        { label: "Turn and fight", note: "A Rout fight with 1 extra enemy. Win: a card, an Enchant and double Kernels.", go: () => { run.queue.push("enchant"); startFight({ type: "fight", objective: "rout", enemy: pickOne(FACTIONS.filter((f) => f !== run.faction), rand(`ambush|${stopTag("")}`)), ambush: true }); } },
        { label: "Slip away", note: "Lose 2 Health.", go: () => { hurt(2); done(); } }] },
    harvester: { title: "The Lost Harvester", text: "An abandoned harvester sits in a half-cut field, its hopper still full.",
      options: () => [
        { label: "Empty the hopper", note: "Gain 40 Kernels.", go: () => { gainKernels(40); done(); } },
        { label: "Search the cab", note: "Add a random card of your faction (cost 4 or less).", go: () => { const id = randomOwnCard((c) => costOf(c.id) <= 4, "harvester"); if (id) { addCard(id); eventNote(`You find ${CARD_DB[id].name}.`); } else done(); } }] },
    crows: { title: "A Murder of Crows", text: "Black wings boil up out of the corn, shrieking, and they want what you carry.",
      options: () => [
        { label: "Throw them some Kernels", note: "Lose 25 Kernels.", disabled: () => run.kernels < 25, go: () => { run.kernels -= 25; done(); } },
        { label: "Fight them off", note: "Lose 3 Health.", disabled: () => run.hp <= 3, go: () => { hurt(3); done(); } }] },
    mill: { title: "The Mill of Whispers", text: "The millstones turn with no wind and no water. Whatever goes in comes out changed.",
      options: () => [
        { label: "Feed it a card", note: "Remove a card; gain a random card of your faction costing 1 more.", go: () => startPicking("transform") },
        { label: "Back away", note: "Nothing happens.", go: done }] },
    sunshrine: { title: "Shrine of the Sun", text: "A ring of sunflowers turns as one to face you.",
      options: () => [
        { label: "Kneel and offer a card", note: "A random card in your deck gains a random Enchant.", go: () => eventNote(enchantRandomCard()) },
        { label: "Rest in the warmth", note: "Heal 3.", go: () => { heal(3); done(); } }] },
    // v0.181.0: her price grows with the act (15 / 25 / 35), and a cheap remedy is always there.
    witch: { title: "The Hedge Witch", get text() { return `"${["Fifteen", "Twenty-five", "Thirty-five"][witchPrice() / 10 - 1.5] || witchPrice()} Kernels," she says, stirring something that smells of mint and copper, "and you'll walk out whole."`; },
      options: () => [
        { label: "Pay her", note: `Pay ${witchPrice()} Kernels: heal to full.`, disabled: () => run.kernels < witchPrice() || run.hp >= run.maxHp, go: () => { run.kernels -= witchPrice(); heal(run.maxHp); mem().witch = "customer"; done(); } },
        { label: "A little remedy", note: "Pay 10 Kernels: heal 3.", disabled: () => run.kernels < 10 || run.hp >= run.maxHp, go: () => { run.kernels -= 10; heal(3); mem().witch = "customer"; done(); } },
        { label: "Decline", note: "Nothing happens.", go: done }] },
    healer: { title: "The Travelling Healer", text: "A healer with a donkey and a great many jars offers you a seat.",
      options: () => [
        { label: "Full treatment", note: "Pay 20 Kernels: heal 8.", disabled: () => run.kernels < 20, go: () => { run.kernels -= 20; heal(8); done(); } },
        { label: "Just a poultice", note: "Heal 2.", go: () => { heal(2); done(); } }] },
    envoy: { title: "The Foreign Envoy", text: "An envoy under a strange banner bows low and presses a gift into your hands.",
      options: () => [
        { label: "Accept the gift", note: "Add a random card from another faction (cost 4 or less) and gain 20 Kernels.", go: () => { const o = offFactionCards((c) => costOf(c.id) <= 4, 1, "envoy"); gainKernels(20); if (o.offer[0]) { addCard(o.offer[0]); eventNote(`The envoy gives you ${CARD_DB[o.offer[0]].name} (${o.faction}).`); } else done(); } },
        { label: "Decline politely", note: "Nothing happens.", go: done }] },
    deserter: { title: "The Deserter", text: "A soldier in torn colours steps out of the corn with his hands raised. \"Take me with you. Please.\"",
      options: () => [
        { label: "Let him join", note: "Add a random Unit from another faction (cost 3 or less).", go: () => { const o = offFactionCards((c) => c.type === "Unit" && costOf(c.id) <= 3, 1, "deserter"); if (o.offer[0]) { addCard(o.offer[0]); eventNote(`${CARD_DB[o.offer[0]].name} (${o.faction}) joins you.`); } else done(); } },
        { label: "Turn him in", note: "Gain 30 Kernels.", go: () => { gainKernels(30); done(); } }] },
    festival: { title: "The Harvest Festival", text: "Lanterns, music and long tables. For one night nobody is fighting.",
      options: () => [
        { label: "Feast", note: "Gain 2 maximum Health and heal 2.", go: () => { run.maxHp += 2; run.hp += 2; done(); } },
        { label: "Win the games", note: "Gain 50 Kernels.", go: () => { gainKernels(50); done(); } }] },
    blight: { title: "The Blighted Field", text: "Grey stalks, grey soil, grey air. The quick way across goes straight through it.",
      options: () => [
        { label: "Walk through", note: "Lose 4 Health.", disabled: () => run.hp <= 4, go: () => { hurt(4); done(); } },
        { label: "Go around", note: "Something follows you: add a Withered Husk (a 1-cost card that does nothing) to your deck.", go: () => { addCard("hr_husk"); done(); } }] },
    seedvault: { title: "The Seed Vault", text: "Rows of sealed jars, each holding seed from a famous harvest. One can be planted again.",
      options: () => [
        { label: "Plant a seed", note: "Copy a card in your deck (at most 2 copies, Enchant included).", go: () => startPicking("copy") },
        { label: "Leave the jars sealed", note: "Nothing happens.", go: done }] },
    storm: { title: "Storm Front", text: "The sky turns the colour of a bruise. A barn stands nearby; the road ahead is clear for now.",
      options: () => [
        { label: "Shelter in the barn", note: "Heal 3.", go: () => { heal(3); done(); } },
        { label: "Press on through it", note: "Lose 3 Health, gain 35 Kernels.", disabled: () => run.hp <= 3, go: () => { hurt(3); gainKernels(35); done(); } }] },
    tinker: { title: "The Tinker's Cart", text: "\"Fix anything, change anything,\" says the tinker, \"for a price.\"",
      options: () => [
        { label: "Have a card enchanted", note: "Pay 50 Kernels: Enchant a card (1 of 3 Enchants).", disabled: () => run.kernels < 50, go: () => { run.kernels -= 50; mem().tinker = "customer"; startEnchant(3); } },
        { label: "Have a card taken off your hands", note: "Pay 25 Kernels: remove a card.", disabled: () => run.kernels < 25 || run.deck.length <= MIN_DECK, go: () => { mem().tinker = "customer"; startPicking("remove", 25); } },
        { label: "Move along", note: "Nothing happens.", go: done }] },
    battlefield: { title: "The Old Battlefield", text: "Rusted blades and broken banners lie half-buried among the stalks. Something valuable might be down there, or something sharp.",
      options: () => [
        { label: "Dig", note: "Half the time you find a card costing 5 or more (1 of 3); otherwise you lose 4 Health.", go: () => {
          const r = rand(`battlefield|${stopTag("")}`);
          if (r() < 0.5) cardChoice("battlefield", offerFrom(ownCards((c) => costOf(c.id) >= 5), run.deck, 3, r), "Your spade strikes something.");
          else { hurt(4); eventNote("A buried blade bites your hand. You lose 4 Health."); }
        } },
        { label: "Leave the dead in peace", note: "Nothing happens.", go: done }] },
    maze: { title: "The Corn Maze", text: "Three paths. Somebody has scratched a picture at the mouth of each: a card, a coin, and a flame.",
      options: () => [
        { label: "The card path", note: "Pick 1 of 3 cards of your faction.", go: () => cardChoice("maze", offerFrom(ownCards(() => true), run.deck, 3, rand(`maze|${stopTag("")}`))) },
        { label: "The coin path", note: "Gain 40 Kernels.", go: () => { gainKernels(40); done(); } },
        { label: "The flame path", note: "Lose 3 Health. Enchant a card (1 of 3 Enchants).", disabled: () => run.hp <= 3, go: () => { hurt(3); startEnchant(3); } }] },
    library: { title: "The Exile's Library", text: "A scholar exiled from a far country has kept their spellbooks dry in a hayloft.",
      options: () => [
        { label: "Study", note: "Pick 1 of 3 Spells from another faction.", go: () => { const o = offFactionCards((c) => c.type === "Spell" && costOf(c.id) <= 5, 3, "library"); cardChoice("library", o.offer, `${o.faction} Spells.`); } },
        { label: "Leave them to their books", note: "Nothing happens.", go: done }] }
  };

  // ---- fights -------------------------------------------------------------------------------------
  // The two active Leaders of a faction: archived Leaders are not offered anywhere.
  function activeLeaders(faction) {
    const all = Object.values(LEADER_DB).filter((l) => l.faction === faction);
    const live = all.filter((l) => !l.archived);
    return live.length ? live : all;
  }
  function enemyLeaderFor(faction) {
    return activeLeaders(faction).map((l) => l.id)[0];
  }
  // v0.188.1: the Scarecrow King, the Drowned Bell and the Ash Tyrant fight with the blight's own cards
  // (harvest-cards.js): the shared Harvest core once each and their 3 signature cards twice, topped up
  // with more core. The Harvest Mother keeps a faction deck: her Masks choose what she draws.
  const harvestBoss = (b) => !!(b && b !== "mother" && window.CornHarvestCards?.SIGNATURES?.[b]);
  function harvestDeck(b, size, r) {
    const H = window.CornHarvestCards;
    const deck = [...H.CORE, ...H.SIGNATURES[b], ...H.SIGNATURES[b]].filter((id) => CARD_DB[id]);
    const extra = shuffle(H.CORE.filter((id) => CARD_DB[id]), r);
    for (let i = 0; deck.length < size && extra.length; i++) deck.push(extra[i % extra.length]);
    return shuffle(deck.slice(0, Math.max(size, 8)), r);
  }
  function enemyDeck(faction, act, size, r) {
    const cap = 3 + act;
    const cards = factionCards(faction).filter((c) => (Number(c.cost) || 0) <= cap && c.type !== "Artifact" && !c.leaderOnlyV161); // a warband has no Leader to target
    const units = shuffle(cards.filter((c) => c.type === "Unit"), r);
    const spells = shuffle(cards.filter((c) => c.type === "Spell"), r);
    const deck = [];
    const take = (list, n) => { for (const c of list) { if (n <= 0) break; if (copies(deck, c.id) < MAX_COPIES) { deck.push(c.id); n--; } } };
    take(units, Math.ceil(size * 0.65));
    take(spells, size - deck.length);
    take(units, size - deck.length);
    return shuffle(deck, r);
  }
  function fightDeck() {
    return run.deck.map((id, i) => (run.ench[i] ? enchantedId(id, run.ench[i]) : id));
  }
  function topUpTerrain(top, r) {
    if (!top) return;
    const cells = mainBoardCells();
    const keep = protectedTerrainKeys();
    for (const [terrain, share] of Object.entries(top)) {
      const want = Math.round(cells.length * share) - cells.filter((h) => terrainAt(h) === terrain).length;
      const open = cells.filter((h) => terrainAt(h) === Terrain.PLAINS && !keep.has(key(h.q, h.r)) && !buildingAt(h));
      for (let i = open.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [open[i], open[j]] = [open[j], open[i]]; }
      let added = 0;
      for (const h of open) {
        if (added >= want) break;
        const k = key(h.q, h.r);
        state.terrain[k] = terrain;
        if (terrain === Terrain.MOUNTAIN && !pathExistsBetweenPlayerZones(state.terrain)) { delete state.terrain[k]; continue; }
        if (terrain === Terrain.FLOOD) { state.floodBaseTerrain = state.floodBaseTerrain || {}; state.floodBaseTerrain[k] = Terrain.PLAINS; }
        added++;
      }
    }
  }
  function startFight(stop) {
    if (run.coop && !coopLaunching) return coopRequestFight(stop);
    const coop = !!run.coop;
    const act = run.act;
    const kind = stop.type === "boss" ? "boss" : stop.type === "elite" ? "elite" : "fight";
    const tag = `fight|${act}|${run.pos?.row}|${run.pos?.col}|${stop.ambush ? "ambush" : ""}${stop.road ? `|${stop.road}` : ""}`;
    const r = rand(tag);
    const enemy = stop.enemy;
    const objective = kind === "boss" ? "boss" : (stop.objective || "rout");
    // An ambush (from an event) is fought in the country of the stop you are standing on.
    const here = run.pos ? actRows()?.[run.pos.row]?.[run.pos.col] : null;
    const regionId = stop.region || here?.region || "fields";
    const region = REGIONS[regionId] || REGIONS.fields;
    const sizes = { heartland: 4, boss: 12 + 2 * act };
    // v0.180.9 skirmish: a plain Rout fight is a short brawl, like a roguelike's hallway fight. The
    // warband is on the board from the start and closes in at once; it has no Units to call in
    // (a few Spells only), so killing what you see wins. It should chip your Leader, not drag on
    // (playtest: early co-op Rout fights took ages).
    const skirmish = kind === "fight" && objective === "rout";
    const p2Deck = skirmish
      ? enemyDeck(enemy, act, 2 + act, r).filter((id) => CARD_DB[id]?.type === "Spell")
      : kind === "boss" && harvestBoss(stop.boss) ? harvestDeck(stop.boss, sizes.boss + (coop ? 4 : 0), r)
      : enemyDeck(enemy, act, (sizes[objective] ?? 10) + (kind === "boss" ? 0 : 2 * (act - 1)) + (kind === "elite" ? 2 : 0) + (coop ? 4 : 0), r);
    DECK_DB.__run_P1 = { id: "__run_P1", name: "Harvest Run deck", faction: run.faction, targetSize: run.deck.length, cardIds: fightDeck(), drafted: true, harvestRun: true };
    const mate = coop ? run.coop.mateLoadout : null;
    if (mate) {
      const ids = mate.cards.map(([id, ench]) => (ench ? enchantedId(id, ench, mate.faction) : id)).filter((id) => CARD_DB[id]);
      DECK_DB.__run_P3 = { id: "__run_P3", name: "Partner's Harvest Run deck", faction: mate.faction, targetSize: ids.length, cardIds: ids, drafted: true, harvestRun: true };
    }
    DECK_DB.__run_P2 = { id: "__run_P2", name: kind === "boss" ? BOSSES[stop.boss]?.name : `${enemy} warband`, faction: enemy, targetSize: p2Deck.length, cardIds: p2Deck, drafted: true, harvestRun: true };
    const extra = heat() >= 1 ? 1 : 0;
    const hr = {
      version: VERSION, kind, objective, act, enemy, radius: skirmish ? 3 : run.radius, heartRadius: 1, boss: stop.boss || null, ambush: !!stop.ambush, region: regionId, skirmish,
      rule: kind === "elite" && ELITE_RULES[stop.rule] ? stop.rule : null,
      blighted: !!stop.blighted && kind !== "boss",
      // v0.190.1: a blighted Heartland gets 1 more Resolve, for the Blighted Husk it adds.
      resolve: (heat() >= 1 ? 5 : 6) + (stop.blighted && kind !== "boss" && objective === "heartland" ? 1 : 0),
      turns: { heartland: run.radius + 3, seize: run.radius + 4, hunt: run.radius + 2 }[objective] || 0,
      held: 0, phase: 1,
      standardHealth: Math.round((5 + 2 * act + (kind === "elite" ? 3 : 0) + (heat() >= 3 ? 3 : 0)) * (coop ? 1.5 : 1)),
      preplaced: skirmish
        ? 3 + (act - 1) + (stop.ambush ? 1 : 0) + extra + (coop ? 1 : 0)
        : (kind === "boss" ? 2 : objective === "heartland" ? 0 : 2 + (act - 1) + (kind === "elite" ? 1 : 0) + (stop.ambush ? 1 : 0) + extra) + (coop && objective !== "heartland" ? 2 : 0),
      seed: tag, hpAtStart: run.hp
    };
    // Co-op: one tougher enemy against both players. Each partner brings their own Leader,
    // deck, Health and Oaths.
    if (coop && mate) hr.coop = { id: run.coop.id, fight: run.coop.fightNo, mates: { [MATE()]: { hp: mate.hp, maxHp: mate.maxHp, oaths: mate.oaths || [], blessing: mate.blessing || null, faction: mate.faction, leader: mate.leader } } };
    run.fight = { stop: { ...stop }, hr };
    run.screen = "fight";
    save();
    const cfg = {
      version: `harvest-${VERSION}`, createdAt: new Date().toISOString(),
      p1Faction: run.faction, p1Leader: run.leader, p2Faction: enemy, p2Leader: enemyLeaderFor(enemy),
      terrainPreset: region.preset, terrainSeed: `${run.seed}|${tag}`, includeFlood: region.flood,
      startingHandSize: 5, startingMana: 3, devTerrain: false,
      p1Deck: "__run_P1", p2Deck: "__run_P2",
      opponentMode: "bot", botControls: "P2", botSeats: ["P2"], botProfile: "Harvest Run",
      seatCount: 2, harvestRun: hr
    };
    if (hr.coop) Object.assign(cfg, { seatCount: 3, coopLayout: true, p3Faction: mate.faction, p3Leader: mate.leader, p3Deck: "__run_P3" });
    const box = $("setupBotOpponent");
    const was = box ? box.checked : null;
    if (box) box.checked = true;
    // v0.183: enemies keep their own style whatever the player last picked in Versus Bot (a saved
    // "Warden" made every warband sit back). Warbands press in; the Quarry plays it careful.
    // v0.195: enemies are played by the Strategist and know what the fight is about. Easy keeps the old gentle bot. The difficulty
    // is how long it thinks: Normal 0.5, Hard 1, Brutal 1.5 times its usual time.
    const strong = { normal: 0.5, hard: 1, brutal: 1.5 }[run.level];
    if (window.CornPlanner) {
      const style = objective === "hunt" ? "tactician" : "rusher";
      window.CornPlanner.seatOverride = { P2: strong && window.CornPlanner.LEVELS.strategist ? { level: "strategist", think: strong, personality: style } : { level: run.level, personality: style } };
      window.CornPlanner.goals = "P2";
    }
    hideOverlay();
    try {
      startConfiguredMatch(cfg);
    } finally {
      if (box && was !== null) box.checked = was;
    }
    if (!state?.matchSetup?.harvestRun) { showOverlay(); run.screen = "map"; save(); view(); return; }
    if (hr.coop) state.harvestCoop = { id: hr.coop.id, fight: hr.coop.fight };
    setUpForces();
    fitCamera();
    try { render(); } catch {}
    hud();
    if (hr.coop) coopCommitFight();
  }

  // The fight's extra rules, all keyed on the match's own setup.
  const fightCfg = () => (typeof state !== "undefined" && state?.matchSetup?.harvestRun) || null;
  function leaderOf(owner) { return state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader") || null; }
  function enemyUnits() { return state.units.filter((u) => u.alive && u.owner === "P2" && u.type !== "Leader"); }
  function myUnits(withLeader) { return state.units.filter((u) => u.alive && u.owner !== "P2" && sameTeam(u.owner, "P1") && (withLeader || u.type !== "Leader")); }
  const findUnit = (flag) => state.units.find((u) => u[flag]) || null;
  function freeCell(h) {
    return isPlayableCell(h) && !unitAt(h) && !buildingAt(h) && isPassableTerrain(terrainAt(h)) && terrainAt(h) !== Terrain.WATER;
  }
  function spawn(cardId, owner, cells) {
    const card = CARD_DB[cardId];
    const cell = cells.find(freeCell);
    if (!card || !cell) return null;
    const unit = makeUnitFromCard(card, owner, cell);
    unit.remainingAP = unit.move;
    unit.attacksMade = 0;
    state.units.push(unit);
    return unit;
  }
  const spawnEnemy = (cardId, cells) => spawn(cardId, "P2", cells);
  // v0.199: an Elite's Champion doesn't sleep through its own fight.
  function wideAwake(u) {
    if (!u?.statuses?.Slumber) return;
    delete u.statuses.Slumber;
    log(`${u.name} is already awake.`);
  }
  function enemyUnitIds(faction, cap) {
    return factionCards(faction).filter((c) => c.type === "Unit" && (Number(c.cost) || 0) <= cap).map((c) => c.id);
  }
  function enemyHalfCells(r) {
    const R = boardRadius();
    return shuffle(mainBoardCells().filter((h) => h.r <= -Math.max(1, Math.floor(R / 2))), r);
  }
  function warbandIds(faction, cap, n, r) {
    const pool = shuffle(factionCards(faction).filter((c) => c.type === "Unit" && costOf(c.id) <= cap), r);
    if (!pool.length) return [];
    const num = (v) => Number(v) || 0;
    const best = (list, score) => list.slice().sort((a, b) => score(b) - score(a))[0];
    const roles = [
      best(pool, (c) => num(c.health) * 2 + num(c.attack)),
      best(pool.filter((c) => num(c.range) >= 2), (c) => num(c.range) + num(c.attack)),
      best(pool.filter((c) => num(c.range) < 2), (c) => num(c.move) * 2 + (c.keywords?.Flying || c.keywords?.Haste ? 2 : 0) + num(c.attack))
    ].filter(Boolean).map((c) => c.id);
    const out = roles.slice(0, n);
    while (out.length < n) out.push(pickOne(pool, r).id);
    return out;
  }
  function bossScaled(base) {
    return Math.round((base + (heat() >= 3 ? 4 : 0)) * (isCoopFight() ? 1.5 : 1));
  }
  function setUpForces() {
    const hr = fightCfg();
    if (!hr) return;
    const r = rng(`${hr.seed}|forces`);
    // Each player's Leader: run Health and Oaths (the host's own run, the partner's from their loadout).
    const sides = [{ seat: "P1", hp: run.hp, maxHp: run.maxHp, oaths: run.oaths, blessing: run.blessing, favour: run.favour }];
    for (const [seat, m] of Object.entries(hr.coop?.mates || {})) sides.push({ seat, hp: m.hp, maxHp: m.maxHp, oaths: m.oaths || [], blessing: m.blessing });
    for (const side of sides) {
      const oath = (k) => side.oaths.includes(k);
      const me = leaderOf(side.seat);
      if (me) {
        me.maxHealth = side.maxHp;
        me.health = Math.max(1, Math.min(side.hp, side.maxHp));
        if (oath("reach")) me.range = (Number(me.range) || 1) + 1;
        if (oath("swift") && !me.keywords?.HeroBlessing) { me.move = (Number(me.move) || 2) + 1; me.remainingAP = me.move; }
        if (oath("might")) me.attack = (Number(me.attack) || 0) + 1;
        // v0.199: Skidbladnir's numbers are his wearer's while he is worn, so these Oaths go to whoever wears him (dwarf-leaders.js).
        if (me.keywords?.HeroBlessing) me.wearGiftV199 = { attack: oath("might") ? 1 : 0, move: oath("swift") ? 1 : 0, range: oath("reach") ? 1 : 0 };
        if (oath("bulwark")) me.keywords = { ...(me.keywords || {}), Armour: (Number(me.keywords?.Armour) || 0) + 1 };
      }
      const pl = state.players[side.seat];
      if (!pl) continue;
      if (oath("plenty")) { pl.manaMax += 1; pl.manaCurrent += 1; }
      if (oath("foresight")) drawCard(side.seat);
      if (hr.act <= blessAct(side.favour) && side.blessing === "spring") { pl.manaMax += 1; pl.manaCurrent += 1; }
      if (side.seat === "P1" && run.scoutTip) { pl.manaCurrent += 1; run.scoutTip = false; log("The scout's tip: you know where they are (1 extra Mana this turn)."); }
      if (hr.act <= blessAct(side.favour) && side.blessing === "sight") drawCard(side.seat);
      // A Skirmish: everyone starts with 1 more Mana, so Units hit the board at once.
      if (hr.skirmish) { pl.manaMax += 1; pl.manaCurrent += 1; }
      // Rooted cards start in the opening hand (a non-Rooted card goes back under the deck for each).
      const rooted = pl.deck.filter((id) => CARD_DB[id]?.hrEnchant === "rooted");
      for (const id of rooted) {
        pl.deck.splice(pl.deck.indexOf(id), 1);
        const back = pl.hand.findIndex((h) => CARD_DB[h]?.hrEnchant !== "rooted");
        if (back >= 0) pl.deck.push(pl.hand.splice(back, 1)[0]);
        pl.hand.push(id);
      }
    }
    if (hr.coop && state.players.P2) { state.players.P2.manaMax += 1; log("Co-op: the enemy starts with 1 more Mana."); }
    if (hr.skirmish && state.players.P2) { state.players.P2.manaMax += 1; state.players.P2.manaCurrent += 1; }
    topUpTerrain(REGIONS[hr.region]?.top, r);
    const std = leaderOf("P2");
    if (std && hr.objective !== "boss") {
      // Its own id, so Leader-specific rules (e.g. Thalassa's, matched by id or card id) leave it alone.
      std.id = "p2_war_standard";
      delete std.cardId;
      std.name = `War Standard, ${hr.enemy} warband`;
      std.rlStandard = true;
      std.hrArt = ART(`hr_standard_${String(hr.enemy).toLowerCase()}`);
      std.attack = 0; std.move = 0; std.remainingAP = 0; std.range = 0;
      const safe = hr.objective !== "rout";
      std.health = std.maxHealth = safe ? 99 : hr.standardHealth;
      std.keywords = safe ? { Cloak: 1 } : {};
    }
    if (std && hr.objective === "boss") {
      const b = BOSSES[hr.boss] || BOSSES.scarecrow;
      std.id = `p2_boss_${hr.boss}`;
      delete std.cardId;
      Object.assign(std, { name: b.name, attack: b.attack, move: b.move, remainingAP: b.move, range: b.range, keywords: {}, rlBoss: hr.boss, hrArt: ART(`hr_boss_${hr.boss}`) });
      std.health = std.maxHealth = bossScaled(b.health);
      if (hr.boss === "mother") try { window.CornSagaBoard?.preloadMasks?.(std.hrArt); } catch {}
      // v0.188.0: a boss is a force of nature, not an army: it starts in the middle of the board and
      // stands Dormant (no move, no attack) until its 3rd turn or until something hits it, so you can set up.
      // The Harvest Mother is different (user, 24 Dec): she is the enemy player, the conductor of the
      // blight, so she starts at the front of her own zone and is awake from the first turn.
      if (hr.boss === "mother") {
        const front = zoneEntryCells("P2").filter(freeCell).sort((a, c) => distance(a, CENTRE) - distance(c, CENTRE))[0]
          || p2ZoneCells().filter(freeCell).sort((a, c) => distance(a, CENTRE) - distance(c, CENTRE))[0];
        if (front) std.pos = { ...front };
        hr.mood = "awake"; state.hrBossHit = 0;
      } else {
        const mid = mainBoardCells().filter((h) => freeCell(h) || (h.q === std.pos.q && h.r === std.pos.r)).sort((a, c) => distance(a, CENTRE) - distance(c, CENTRE))[0];
        if (mid) std.pos = { q: mid.q, r: mid.r };
        // v0.189.3: the Scarecrow King remembers where you said you'd stand.
        const said = hr.boss === "scarecrow" ? mem().answers : {};
        if (said.stand) {
          const step = neighbors(std.pos).filter((h) => isMainBoard(h) && freeCell(h)).sort((a, c) => (said.stand === "open" ? c.r - a.r : a.r - c.r))[0];
          if (step) std.pos = { q: step.q, r: step.r };
          if (said.stand === "wall") for (const h of neighbors(std.pos)) try { window.CornHarvestCards?.addCorn(h); } catch {}
        }
        std.hrAttack = std.attack; std.attack = 0; std.remainingAP = 0;
        hr.mood = "dormant"; state.hrBossHit = 0; std.hrMood = "☾ Dormant";
        try { window.CornBossFx?.prime?.(hr.boss); } catch {}
      }
    }
    const cap = 2 + hr.act;
    const unitIds = hr.objective === "boss" && harvestBoss(hr.boss) ? window.CornHarvestCards.UNITS[hr.boss] : enemyUnitIds(hr.enemy, cap);
    // v0.180.10: a skirmish is always fought on the Small board (radius 3), whatever the run's size.
    // A skirmish warband waits mid-board, a turn or two from your zone, so the fight starts at once.
    const cells = hr.skirmish
      ? shuffle(mainBoardCells().filter((h) => h.r <= 1 && h.r >= -1), r)
      : enemyHalfCells(r);
    if (hr.skirmish) {
      // v0.181.0: no War Standard in a Skirmish; the warband is all there is. It takes a Brute, an
      // Archer and a Skirmisher first, then random Units.
      if (std) state.units.splice(state.units.indexOf(std), 1);
      for (const id of warbandIds(hr.enemy, cap, hr.preplaced, r)) spawnEnemy(id, cells);
    } else for (let i = 0; i < hr.preplaced; i++) spawnEnemy(pickOne(unitIds, r), cells);
    state.hrForcesReady = true;
    // v0.189.4 a blighted fight: a Blighted Husk joins the enemy and 4 tiles are Blight all fight.
    if (hr.blighted && window.CornHarvestCards) {
      const husk = spawnEnemy("hr_blighted_husk", hr.skirmish ? cells : enemyHalfCells(r));
      // v0.190.1 (measured: in a Heartland fight the Blight often landed inside the Heartland, so the
      // player's defenders took 1 a turn for holding it): in a Heartland fight, Blight stays 2+ hexes out.
      const keepOut = (h) => hr.objective !== "heartland" || distance(h, CENTRE) >= 2;
      const mid = shuffle(mainBoardCells().filter((h) => !unitAt(h) && !buildingAt(h) && Math.abs(h.r) <= 1 && terrainAt(h) !== Terrain.WATER && keepOut(h)), r).slice(0, 4);
      const n = mid.filter((h) => window.CornHarvestCards.addBlight(h, 99)).length;
      log(`The blight has reached this field: ${husk ? "a Blighted Husk lurches out of the grey corn, and " : ""}${plural(n, "tile")} ${n === 1 ? "is" : "are"} Blight.`);
    }
    // v0.189.3 weather from the road: the next fight is Flooded or parched.
    if (run.weather) {
      const tiles = shuffle(mainBoardCells().filter((h) => !unitAt(h) && !buildingAt(h) && [Terrain.PLAINS, Terrain.FOREST].includes(terrainAt(h))), r).slice(0, 6);
      const n = tiles.filter(run.weather === "flood" ? flood : makeSand).length;
      if (n) log(run.weather === "flood" ? `The storm has flooded ${plural(n, "tile")}.` : `The dry wind has turned ${plural(n, "tile")} to Sand.`);
      run.weather = null;
    }
    if (hr.boss === "scarecrow") {
      const lines = scarecrowRecall();
      if (lines.length) { log(`The Scarecrow King: "${lines.join(" ")}"`); try { setMessage(`The Scarecrow King remembers: "${lines[0]}"`); } catch {} }
    }
    state.hrSandStart = mainBoardCells().filter((h) => terrainAt(h) === Terrain.SAND).length;
    // Mask Heat 5 (Sand): a Scarab rises with the enemy in every fight.
    if (heat() >= 5) {
      const scarab = Object.values(CARD_DB).find((c) => c.faction === "Duneborn" && c.token && /scarab/i.test(c.name));
      if (scarab && spawnEnemy(scarab.id, hr.skirmish ? cells : enemyHalfCells(r))) log("Mask of Sand: a Scarab rises with the enemy.");
    }
    if (hr.kind === "elite") {
      const top = factionCards(hr.enemy).filter((c) => c.type === "Unit").sort((a, b) => (Number(b.cost) || 0) - (Number(a.cost) || 0)).slice(0, 4);
      const champion = spawnEnemy(pickOne(top, r).id, cells);
      if (champion) { champion.maxHealth += 2; champion.health += 2; champion.name = `${champion.name} (Elite)`; champion.rlChampion = true; wideAwake(champion); }
      if (hr.rule === "swift") for (const u of enemyUnits()) swiftUp(u);
      if (ELITE_RULES[hr.rule]) { log(`Elite rule: ${ELITE_RULES[hr.rule].name}. ${ELITE_RULES[hr.rule].text}`); }
    }
    if (hr.objective === "seize") {
      if ([Terrain.MOUNTAIN, Terrain.WATER].includes(terrainAt(CENTRE))) state.terrain[key(0, 0)] = Terrain.PLAINS;
    }
    if (hr.objective === "hunt") {
      const pool = factionCards(hr.enemy).filter((c) => c.type === "Unit" && !c.keywords?.Slumber && (Number(c.cost) || 0) <= 3 + hr.act).sort((a, b) => (Number(b.cost) || 0) - (Number(a.cost) || 0)).slice(0, 4);
      const quarry = spawnEnemy(pickOne(pool, r).id, cells);
      if (quarry) { quarry.rlQuarry = true; quarry.maxHealth += 3; quarry.health += 3; quarry.name = `${quarry.name} (Quarry)`; }
    }
    if (hr.objective === "escort") {
      const start = zoneEntryCells("P1").filter(freeCell).sort((a, b) => distance(a, CENTRE) - distance(b, CENTRE));
      const caravan = spawn("hr_caravan", "P1", [...start, ...p1ZoneCells()]);
      if (caravan) { caravan.rlCaravan = true; caravan.maxHealth = caravan.health = 8 + 2 * (hr.act - 1); }
    }
    if (hr.objective === "breach") {
      const far = mainBoardCells().filter((h) => h.r <= -1 && distance(h, CENTRE) >= 1);
      const spots = shuffle(far, r);
      const shrine = spawnEnemy("hr_shrine", spots);
      const rest = spots.filter((h) => !shrine || distance(h, shrine.pos) >= 3);
      const nest = spawnEnemy("hr_nest", rest.length ? rest : spots);
      if (shrine) shrine.rlShrine = true;
      if (nest) nest.rlNest = true;
      for (const u of [shrine, nest]) if (u) { u.rlTarget = true; u.maxHealth = u.health = 6 + 2 * (hr.act - 1); }
    }
    const goal = goalText(hr, true);
    log(`Harvest Run — Act ${hr.act}, ${hr.kind}. ${goal.replace(/<[^>]+>/g, "")}`);
    if (hr.objective === "boss") log(`${BOSSES[hr.boss]?.name}: ${BOSSES[hr.boss]?.twist}`);
    setMessage(goal.replace(/<[^>]+>/g, ""));
  }

  function winFight(text) {
    if (state.winner) return;
    state.winner = "P1";
    log(text);
    setMessage(text);
  }
  function loseFight(text) {
    if (state.winner) return;
    state.winner = "P2";
    log(text);
    setMessage(text);
  }

  // Hold the Heartland waves: at the start of every enemy turn, 2, 1, 2, 1, … Units (+1 per act after the first).
  function spawnWave() {
    const hr = fightCfg();
    const turns = Number(state.players.P2.turnsTaken) || 1;
    const count = (turns % 2 === 1 ? 2 : 1) + (hr.act - 1) + (hr.coop ? 1 : 0);
    const r = rng(`${hr.seed}|wave|${turns}`);
    const ids = enemyUnitIds(hr.enemy, 2 + hr.act);
    const tip = v025TipCell("P2");
    const cells = shuffle(allCells().filter((h) => distance(h, tip) <= 3), r).sort((a, b) => distance(a, tip) - distance(b, tip));
    let made = 0;
    for (let i = 0; i < count; i++) if (spawnEnemy(pickOne(ids, r), cells)) made++;
    if (made) log(`A wave of ${plural(made, "enemy Unit")} enters the field.`);
  }
  const inHeart = (h) => distance(h, CENTRE) <= 1;
  // The march: at the end of each enemy turn, every enemy Unit that didn't attack steps 1 hex
  // toward the centre (the bot doesn't know the objective; this keeps the pressure on).
  function march() {
    let moved = 0;
    const order = enemyUnits().filter((u) => !u.rlTarget).sort((a, b) => distance(a.pos, CENTRE) - distance(b.pos, CENTRE));
    for (const u of order) {
      if (u.attacksMade > 0 || inHeart(u.pos) || !(Number(u.move) > 0)) continue;
      if (u.statuses?.Root || u.statuses?.Stun || u.statuses?.Freeze || u.statuses?.Slumber) continue;
      const here = distance(u.pos, CENTRE);
      const step = neighbors(u.pos).filter((h) => isMainBoard(h) && freeCell(h) && distance(h, CENTRE) < here)[0];
      if (step) { u.pos = { ...step }; moved++; }
    }
    if (moved) log(`The enemy marches on the centre (${plural(moved, "Unit")} advance 1 hex).`);
  }
  function checkResolve() {
    const hr = fightCfg();
    // v0.183 (sim: a fresh wave walked 2 hexes and marched 1 more, so it reached the Heartland on
    // the enemy's first turn, before the player could block): no march on that first turn.
    if ((Number(state.players.P2.turnsTaken) || 0) > 1) march();
    const inside = enemyUnits().filter((u) => inHeart(u.pos));
    if (!inside.length) return;
    hr.resolve = Math.max(0, hr.resolve - inside.length);
    log(`${plural(inside.length, "enemy Unit")} in the Heartland: Resolve ${hr.resolve}.`);
    if (hr.resolve <= 0) loseFight("The Heartland is overrun. The fight is lost.");
  }
  // Seize: hold the centre tile with one of your Units at the end of 2 of your turns in a row.
  function checkSeize() {
    const hr = fightCfg();
    const holder = unitAt(CENTRE);
    if (holder && holder.owner !== "P2" && sameTeam(holder.owner, "P1")) {
      hr.held += 1;
      log(`You hold the centre (${hr.held}/2).`);
      if (hr.held >= 2) winFight("The centre is yours. Victory!");
    } else hr.held = 0;
  }
  // Hunt: the Quarry steps 1 hex away from your nearest Unit at the end of each enemy turn.
  function quarryFlees() {
    const q = findUnit("rlQuarry");
    if (!q || !q.alive) return;
    const mine = myUnits(true);
    if (!mine.length) return;
    const near = (h) => Math.min(...mine.map((u) => distance(u.pos, h)));
    const options = neighbors(q.pos).filter((h) => freeCell(h) && near(h) > near(q.pos)).sort((a, b) => near(b) - near(a));
    if (options[0]) { q.pos = { ...options[0] }; log(`${q.name} flees to (${q.pos.q},${q.pos.r}).`); }
  }
  // Escort: the Caravan moves 1 hex (2 on the Large board) toward the enemy's zone at the end of each of your turns.
  const caravanSpeed = () => ((fightCfg()?.radius || 5) >= 5 ? 2 : 1);
  function caravanMoves() {
    const c = findUnit("rlCaravan");
    if (!c || !c.alive) return;
    const tip = v025TipCell("P2");
    let steps = 0;
    const speed = caravanSpeed();
    for (let i = 0; i < speed; i++) {
      const here = distance(c.pos, tip);
      const step = neighbors(c.pos).filter((h) => freeCell(h) && distance(h, tip) < here).sort((a, b) => distance(a, tip) - distance(b, tip))[0];
      if (!step) break;
      c.pos = { ...step };
      steps++;
    }
    log(steps ? `The Caravan rolls ${steps === 1 ? "1 hex" : `${steps} hexes`} forward.` : "The Caravan is blocked: clear its path.");
    if (p2ZoneCells().some((z) => distance(z, c.pos) <= 1)) winFight("The Caravan gets through. Victory!");
  }
  // Breach: the Shrine heals the enemy, the Nest spawns a Unit, at the start of each enemy turn.
  function breachTurn() {
    const hr = fightCfg();
    const shrine = state.units.find((u) => u.alive && u.rlShrine);
    const nest = state.units.find((u) => u.alive && u.rlNest);
    if (shrine) {
      let healed = 0;
      for (const u of enemyUnits()) if (u !== shrine && u.health < u.maxHealth) { u.health += 1; healed++; }
      if (healed) log(`The Harvest Shrine heals ${plural(healed, "enemy Unit")}.`);
    }
    if (nest) {
      const r = rng(`${hr.seed}|nest|${state.players.P2.turnsTaken}`);
      const u = spawnEnemy(pickOne(enemyUnitIds(hr.enemy, 1 + hr.act), r), shuffle(neighbors(nest.pos), r));
      if (u) log(`${u.name} crawls out of the Brood Nest.`);
    }
  }

  // ---- boss twists ------------------------------------------------------------------------------
  const ignite = (h, why) => { try { return !!window.CornDaemons?.ignite(h, why, "P2"); } catch { return false; } };
  const canTerraform = (h) => isMainBoard(h) && ![Terrain.SAND, Terrain.MOUNTAIN].includes(terrainAt(h)) && !buildingAt(h);
  function flood(h) {
    if (!canTerraform(h) || terrainAt(h) === Terrain.WATER) return false;
    if (typeof floodTile === "function") floodTile(h); else state.terrain[key(h.q, h.r)] = Terrain.FLOOD;
    return true;
  }
  function ring(centre, radius) { return mainBoardCells().filter((h) => distance(h, centre) === radius); }
  function burnNear(centre, radius, count, why, r) {
    const tiles = shuffle(mainBoardCells().filter((h) => distance(h, centre) <= radius), r);
    let lit = 0;
    for (const h of tiles) { if (lit >= count) break; if (ignite(h)) lit++; }
    if (lit) log(`${why} sets ${plural(lit, "tile")} aflame.`);
  }
  function hitRandom(units, count, amount, why, r) {
    for (const u of shuffle(units, r).slice(0, count)) dealDamage(null, u, amount, why);
    try { cleanupDead(); } catch {}
  }
  function makeSand(h) {
    if (!isMainBoard(h) || unitAt(h)?.owner === "P1" || buildingAt(h)) return false;
    state.terrain[key(h.q, h.r)] = Terrain.SAND;
    if (state.flames) delete state.flames[key(h.q, h.r)];
    return true;
  }
  const MASK_INFO = {
    Daemons: { name: "Mask of Fire", does: "fire bursts around your Leader" },
    Nereids: { name: "Mask of the Flood", does: "the land around her floods" },
    Elphin: { name: "Mask of Growth", does: "her wounded heal" },
    Humanum: { name: "Mask of Shields", does: "her Units raise Shields" },
    Sylphs: { name: "Mask of the Gale", does: "a gale strikes your Units" },
    Duneborn: { name: "Mask of Sand", does: "sand spreads around her and a Scarab rises" }
  };
  function maskSnapshot() {
    return {
      terrain: { ...state.terrain }, flames: new Set(Object.keys(state.flames || {})),
      units: new Map(state.units.filter((u) => u.alive).map((u) => [u.id, { health: u.health, shield: !!u.keywords?.Shield, pos: { ...u.pos }, owner: u.owner }]))
    };
  }
  function announceMask(masks, boss, before, opts) {
    const pos = (k) => { const [q, r] = String(k).split(",").map(Number); return { q, r }; };
    const fx = { flames: [], flood: [], sand: [], healed: [], shielded: [], hurt: [], spawned: [] };
    for (const k of Object.keys(state.flames || {})) if (!before.flames.has(k)) fx.flames.push(pos(k));
    for (const [k, v] of Object.entries(state.terrain || {})) {
      if (before.terrain[k] === v) continue;
      if (v === Terrain.SAND) fx.sand.push(pos(k)); else if (v === Terrain.FLOOD || v === Terrain.WATER) fx.flood.push(pos(k));
    }
    const now = new Map(state.units.map((u) => [u.id, u]));
    for (const [id, b] of before.units) {
      const u = now.get(id);
      const hp = u?.alive ? u.health : 0;
      if (hp > b.health) fx.healed.push({ pos: { ...u.pos }, n: hp - b.health });
      else if (hp < b.health) fx.hurt.push({ pos: { ...(u?.alive ? u.pos : b.pos) }, n: b.health - hp, died: !u?.alive });
      if (u?.alive && !b.shield && u.keywords?.Shield) fx.shielded.push({ ...u.pos });
    }
    for (const u of state.units) if (u.alive && !before.units.has(u.id)) fx.spawned.push({ ...u.pos });
    const lines = [];
    if (fx.flames.length) lines.push(fx.flames.length === 1 ? "1 tile bursts into flame" : `${fx.flames.length} tiles burst into flame`);
    if (fx.flood.length) lines.push(fx.flood.length === 1 ? "1 tile floods" : `${fx.flood.length} tiles flood`);
    const n1 = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
    if (fx.healed.length) lines.push(n1(fx.healed.length, "1 enemy heals", "enemies heal"));
    if (fx.shielded.length) lines.push(n1(fx.shielded.length, "1 enemy Unit raises a Shield", "enemy Units raise Shields"));
    if (fx.hurt.length) lines.push(n1(fx.hurt.length, "1 of your Units is hit", "of your Units are hit"));
    if (fx.sand.length) lines.push(fx.sand.length === 1 ? "1 tile turns to Sand" : `${fx.sand.length} tiles turn to Sand`);
    if (fx.spawned.length) lines.push(fx.spawned.length === 1 ? "a Scarab rises" : `${fx.spawned.length} Scarabs rise`);
    const title = opts.all ? "The Harvest Mother wears all six Masks" : `The Harvest Mother wears the ${MASK_INFO[masks[0]].name}`;
    const cracked = crackedMasks();
    const what = opts.all ? (cracked.length >= MASKS.length ? "Every Mask at once, all unbound." : cracked.length ? `Every Mask at once, each a little weaker, except the cracked: ${cracked.map((m) => MASK_INFO[m].name).join(", ")}.` : "Every Mask at once, each a little weaker.")
      : `${MASK_INFO[masks[0]].does[0].toUpperCase()}${MASK_INFO[masks[0]].does.slice(1)}.${masks.length > 1 ? ` Cracked and unbound: ${masks.slice(1).map((m) => MASK_INFO[m].name).join(", ")}.` : ""}`;
    const result = lines.length ? `${lines.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()) : "Nothing for it to touch this turn.";
    const nextName = opts.next === "All six" ? "all six Masks at once" : MASK_INFO[opts.next]?.name || "";
    const foot = opts.all ? "" : (opts.turns || 2) === 1 ? `She hurries: 1 turn only. Next: ${nextName}.`
      : opts.turnOf === 1 ? `Turn 1 of 2. Then: ${nextName}.` : `Turn 2 of 2. Next: ${nextName}.`;
    try { setMessage(`${title}. ${result}`); } catch {}
    try { window.CornSagaBoard?.play?.("mask", { masks, boss: { ...boss.pos }, art: boss.hrArt, fx, title, what, result, foot, holdBot: true }); } catch (e) { console.warn(e); }
  }
  function wearMask(mask, boss, weak, r) {
    const me = leaderOf("P1");
    // v0.186.5: the nearest board tiles to your Leader (it used to look only 2 hexes out, which found
    // nothing while your Leader was still in its deployment zone, so the first Fire turns did nothing).
    if (mask === "Daemons" && me) {
      const d = (h) => distance(h, me.pos);
      const near = mainBoardCells().filter((h) => !unitAt(h) || unitAt(h).owner === "P1").sort((a, b) => d(a) - d(b));
      const cut = near.length ? d(near[0]) + 1 : 0;
      const pool = shuffle(near.filter((h) => d(h) <= Math.max(2, cut)), r);
      let lit = 0;
      for (const h of pool) { if (lit >= (weak ? 1 : 3)) break; if (ignite(h)) lit++; }
      if (lit) log(`Daemon mask: fire sets ${plural(lit, "tile")} aflame near your Leader.`);
    }
    if (mask === "Nereids") { const n = shuffle(ring(boss.pos, 2), r).slice(0, weak ? 2 : 12).filter(flood).length; if (n) log(`Nereid mask: ${plural(n, "tile")} flood${n === 1 ? "s" : ""}.`); }
    if (mask === "Elphin") { let n = 0; for (const u of [boss, ...enemyUnits()]) if (u.health < u.maxHealth) { u.health = Math.min(u.maxHealth, u.health + (weak ? 1 : 2)); n++; } if (n) log(`Elphin mask: ${n === 1 ? "1 enemy heals" : `${n} enemies heal`}.`); }
    if (mask === "Humanum") { const list = enemyUnits().filter((u) => !u.keywords?.Shield); for (const u of shuffle(list, r).slice(0, weak ? 1 : 99)) u.keywords = { ...(u.keywords || {}), Shield: 1 }; if (list.length) log("Humanum mask: enemy Units raise Shields."); }
    if (mask === "Sylphs") { const mine = myUnits(false); if (mine.length) { hitRandom(mine, weak ? 2 : 99, 1, "Sylph mask: gale", r); log("Sylph mask: a gale tears at your Units."); } }
    if (mask === "Duneborn") {
      const n = shuffle(neighbors(boss.pos), r).slice(0, weak ? 1 : 3).filter(makeSand).length;
      if (n) log(`Duneborn mask: ${plural(n, "tile")} turn${n === 1 ? "s" : ""} to Sand.`);
      const scarab = Object.values(CARD_DB).find((c) => c.faction === "Duneborn" && c.token && /scarab/i.test(c.name));
      if (!weak && scarab) spawnEnemy(scarab.id, shuffle(neighbors(boss.pos), r));
    }
  }
  function bossStartTurn() {
    const hr = fightCfg();
    const boss = state.units.find((u) => u.alive && u.rlBoss);
    if (!boss) return;
    const t = Number(state.players.P2.turnsTaken) || 1;
    const r = rng(`${hr.seed}|boss|${t}`);
    const def = BOSSES[hr.boss];
    if (hr.phase === 1 && boss.health <= boss.maxHealth / 2) {
      hr.phase = 2;
      log(`${def.name} enters a second phase! ${def.phase2}`);
      setMessage(`${def.name}: second phase. ${def.phase2}`);
    }
    bossMoodTurn(hr, boss, t);
    if (hr.boss === "scarecrow") {
      if (t >= (mem().answers.grow === "toward" ? 2 : 3) && hr.mood !== "dormant") growField(hr, boss);
      if (t % 2 === 0 || hr.phase === 2) {
        const spots = neighbors(boss.pos).filter((h) => [Terrain.FOREST, Terrain.PLAINS].includes(terrainAt(h)));
        let n = 0;
        for (const h of spots) {
          if (n >= 3) break;
          const sm = spawnEnemy("hr_strawman", [h]);
          if (!sm) continue;
          n++;
          // v0.189.3: you told him you fear the dark, so his Strawmen rise hidden.
          if (mem().answers.fear === "dark") sm.keywords = { ...(sm.keywords || {}), Cloak: 1 };
        }
        if (n) log(`${n === 1 ? "A Strawman rises" : `${n} Strawmen rise`} around the Scarecrow King.`);
      }
    }
    if (hr.boss === "bell") {
      if (t % 3 === 0) {
        // Around the Bell; if it is still at the edge, the tide rises round the middle of the board.
        const around = ring(boss.pos, 2).length >= 4 ? ring(boss.pos, 2) : ring(CENTRE, 2);
        const n = around.filter(flood).length;
        log(`The Drowned Bell tolls: ${plural(n, "tile")} flood.`);
      }
      if (hr.phase === 2) {
        const wet = myUnits(true).filter((u) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(u.pos)));
        for (const u of wet) dealDamage(null, u, 1, "the tolling deep");
        if (wet.length) { log(`The deep tolls: ${plural(wet.length, "Unit")} on Water or Flood take 1.`); try { cleanupDead(); } catch {} }
      }
    }
    if (hr.boss === "tyrant" && hr.phase === 2 && !hr.caged) cageLeader(hr, boss);
    if (hr.boss === "mother" && hr.mood !== "dormant") {
      // v0.186.5: she announces her Mask at the start of every turn: a banner, the Mask rising over her
      // and an effect on each tile and Unit it touched, with its own sound (saga-board.js "mask").
      const before = maskSnapshot();
      let masks, turnOf = 0, next = null;
      // v0.187.4 (playtest: she put on all six before showing them all): every Mask is worn on its own
      // before the six come together. Below half Health she hurries through the ones she hasn't worn,
      // one turn each, then wears all six.
      const seen = (hr.masksSeen = hr.masksSeen || []);
      const unseen = () => MASKS.filter((m) => !seen.includes(m));
      let turns = 2;
      // Mask Heat: a cracked Mask is unbound, so it works at full strength in the six.
      const cracked = crackedMasks();
      if (hr.phase === 2 && !unseen().length) { hr.mask = "All six"; masks = [...MASKS]; for (const m of MASKS) wearMask(m, boss, !cracked.includes(m), r); }
      else {
        let i;
        if (hr.phase === 2) {
          const from = MASKS.indexOf(hr.mask);
          i = [1, 2, 3, 4, 5, 6].map((k) => (from + k) % MASKS.length).find((j) => !seen.includes(MASKS[j]));
          turns = 1; turnOf = 1;
        } else {
          // Her Masks count from the turn she wakes (v0.188.0: she opens Dormant).
          if (hr.awakeAt == null) hr.awakeAt = t;
          const tm = t - hr.awakeAt;
          i = Math.floor(tm / 2) % MASKS.length; turnOf = (tm % 2) + 1;
        }
        hr.mask = MASKS[i]; masks = [hr.mask];
        if (!seen.includes(hr.mask)) seen.push(hr.mask);
        next = hr.phase === 2 ? (unseen()[0] || "All six") : MASKS[(i + 1) % MASKS.length];
        hr.maskTurns = turns; hr.maskTurnOf = turnOf; hr.maskNext = next;
        log(`The Harvest Mother wears the ${MASK_INFO[hr.mask].name} (turn ${turnOf} of ${turns}).`);
        wearMask(hr.mask, boss, false, r);
        // Mask Heat: every cracked Mask she isn't wearing still works, weakly, every turn.
        const loose = cracked.filter((m) => m !== hr.mask);
        for (const m of loose) wearMask(m, boss, true, r);
        if (loose.length) { masks = [hr.mask, ...loose]; log(`Cracked Masks work unbound: ${loose.map((m) => MASK_INFO[m].name).join(", ")}.`); }
      }
      announceMask(masks, boss, before, { turnOf, turns, next, all: hr.mask === "All six" });
      boss.hrMood = moodLabel(hr);
      // v0.188.1: her Mask chooses what she draws: the card she just drew becomes one of that faction's.
      try {
        const hand = state.players.P2.hand || [];
        const fac = hr.mask === "All six" ? pickOne(MASKS, r) : hr.mask;
        const pool = factionCards(fac).filter((c) => c.type !== "Artifact" && (Number(c.cost) || 0) <= 3 + (hr.act || 1)).map((c) => c.id);
        if (hand.length && pool.length) hand[hand.length - 1] = pickOne(pool, r);
      } catch {}
    }
  }
  // ---- boss moods (v0.188.0) -------------------------------------------------------------------
  // A mood is a plain rule on the boss's card and banner, changed by what you do to it.
  const MOODS = {
    dormant: { icon: "☾", name: "Dormant", text: "Rooted and still: it neither moves nor attacks until its 3rd turn, or until something hits it." },
    watchful: { icon: "👁", name: "Watchful", text: "Hit him for 6 or more in one turn and he flees: up to 5 hexes into the corn, Cloaked for a turn." },
    fleeing: { icon: "↯", name: "Fleeing", text: "He sank into the corn and ran. Cloaked until his next turn." },
    tolling: { icon: "🔔", name: "Tolling", text: "Strike it every turn: a turn it goes unhit, the tide rises one ring and it heals 1. Hit it for 5 or more in one turn and it rings, Stunning your Units next to it." },
    silent: { icon: "…", name: "Silent", text: "Nobody struck it. The tide rises one ring and it heals 1." },
    ringing: { icon: "⟡", name: "Ringing", text: "Struck hard, it rang: your Units next to it are Stunned." },
    proud: { icon: "♛", name: "Proud", text: "He advances. When he kills a Unit he stops to gloat and doesn't move on his next turn." },
    gloating: { icon: "☠", name: "Gloating", text: "He stands over his kill and doesn't move this turn." },
    enraged: { icon: "🔥", name: "Enraged", text: "He has caged your Leader in fire. Break the cage (6 Health) before the fire takes them." },
    drowning: { icon: "≋", name: "Drowning", text: "The tide has reached it. Every turn it goes unhit, your Units on Water or Flood take 1." }
  };
  const MOOD_REST = { scarecrow: "watchful", bell: "tolling", tyrant: "proud" };
  function moodLabel(hr) {
    if (!hr) return "";
    if (hr.boss === "mother" && hr.mood !== "dormant") return hr.mask === "All six" ? "🎭 All six Masks" : hr.mask ? `🎭 ${MASK_INFO[hr.mask]?.name || hr.mask}` : "";
    const m = MOODS[hr.mood];
    const tide = hr.boss === "bell" && hr.tide != null && hr.tide > 2 ? ` · tide ${hr.tide} out` : "";
    return m ? `${m.icon} ${m.name}${tide}` : "";
  }
  function setMood(hr, boss, mood, why) {
    if (hr.mood === mood) return;
    hr.mood = mood;
    boss.hrMood = moodLabel(hr);
    const m = MOODS[mood];
    if (m && why !== false) { log(`${boss.name} is ${m.name}: ${m.text}`); try { setMessage(`${boss.name}: ${m.name}. ${m.text}`); } catch {} }
  }
  function wakeBoss(boss, why) {
    const hr = fightCfg();
    if (!hr || hr.mood !== "dormant") return;
    boss.attack = boss.hrAttack ?? BOSSES[hr.boss]?.attack ?? boss.attack;
    log(`${boss.name} wakes${why ? ` ${why}` : ""}.`);
    setMood(hr, boss, MOOD_REST[hr.boss] || "awake");
    if (hr.boss === "mother") boss.hrMood = moodLabel(hr);
  }
  function bossFlees(boss) {
    const foes = myUnits(true);
    const near = (h) => (foes.length ? Math.min(...foes.map((u) => distance(u.pos, h))) : 9);
    // Up to 5 steps over open ground; corn (Forest and Plains) is where he hides.
    const seen = new Map([[`${boss.pos.q},${boss.pos.r}`, { ...boss.pos }]]);
    let edge = [boss.pos];
    const reach = boss.artifactCardIds?.includes("hr_lantern_field") ? 7 : 5;
    for (let step = 0; step < reach; step++) {
      const next = [];
      for (const h of edge) for (const n of neighbors(h)) {
        const k = `${n.q},${n.r}`;
        if (seen.has(k) || !freeCell(n)) continue;
        seen.set(k, n); next.push(n);
      }
      edge = next;
    }
    const corn = (h) => (window.CornHarvestCards?.cornAt(h) ? 2.5 : 0) + ([Terrain.FOREST, Terrain.PLAINS].includes(terrainAt(h)) ? 1.5 : 0);
    const best = [...seen.values()].sort((a, b) => near(b) + corn(b) - (near(a) + corn(a)))[0];
    if (best && (best.q !== boss.pos.q || best.r !== boss.pos.r)) { log(`${boss.name} flees to (${best.q},${best.r}).`); boss.pos = { q: best.q, r: best.r }; }
    boss.keywords = { ...(boss.keywords || {}), Cloak: 1 };
    boss.hrCloaked = true;
    boss.remainingAP = 0;
  }
  function tideRises(hr, boss) {
    const max = hr.radius || 4;
    const rope = state.units.some((u) => u.alive && u.owner === boss.owner && u.artifactCardIds?.includes("hr_bell_rope"));
    hr.tide = Math.max(2, (hr.tide ?? max + 1) - (rope ? 2 : 1));
    let n = 0;
    for (const h of ring(CENTRE, hr.tide)) if (![Terrain.MOUNTAIN, Terrain.WATER, Terrain.FLOOD].includes(terrainAt(h)) && flood(h)) n++;
    if (boss.health < boss.maxHealth) { boss.health += 1; }
    log(`The tide rises: ${plural(n, "tile")} flood ${hr.tide} hexes from the centre, and ${boss.name} heals 1.`);
  }
  // v0.188.3 boss reworks ------------------------------------------------------------------------
  // Scarecrow King: the field grows. Each turn a ring of tall corn rises around him (1, 2, then 3
  // hexes out, then round again); below half Health two rings at once. The board can't drown in
  // corn: at most 6 tiles a turn (9 below half Health) and about 40% of the board. Fire burns it away (harvest-cards.js).
  function growField(hr, boss) {
    const HC = window.CornHarvestCards;
    if (!HC) return;
    const cells = mainBoardCells();
    const cap = Math.round(cells.length * 0.4);
    const per = hr.phase === 2 ? 9 : 6;
    const count = () => Object.keys(state.hrCorn || {}).length;
    hr.grow = (hr.grow || 0) + 1;
    const radii = hr.phase === 2 ? [((hr.grow - 1) % 3) + 1, (hr.grow % 3) + 1] : [((hr.grow - 1) % 3) + 1];
    let n = 0;
    // nearest your Units first, so the corn walls you in rather than filling the empty edge
    const foes = myUnits(true);
    const near = (h) => (foes.length ? Math.min(...foes.map((u) => distance(u.pos, h))) : 0);
    const away = mem().answers.grow === "away" ? -1 : 1;
    for (const rad of radii) for (const h of ring(boss.pos, rad).sort((a, b) => away * (near(a) - near(b)))) { if (count() >= cap || n >= per) break; if (HC.addCorn(h)) n++; }
    if (n) {
      log(`The field grows: tall corn rises on ${plural(n, "tile")} around the Scarecrow King.`);
      bossMoment("grow", boss, `The field grows (${plural(n, "tile")})`);
    }
  }
  // Ash Tyrant: Enraged below half Health, he drags your Leader into a Fire Cage next to him.
  function cageLeader(hr, boss) {
    const leaders = state.units.filter((u) => u.alive && u.type === "Leader" && u.owner !== "P2" && sameTeam(u.owner, "P1"));
    const leader = leaders.sort((a, b) => distance(a.pos, boss.pos) - distance(b.pos, boss.pos))[0];
    if (!leader) return;
    // his side of the board: the free tile next to him furthest toward the enemy edge
    const spots = neighbors(boss.pos).filter((h) => freeCell(h) || (h.q === leader.pos.q && h.r === leader.pos.r)).sort((a, b) => a.r - b.r);
    const cell = spots[0];
    if (!cell) return;
    if (leader.wornV197) { // v0.199: Skidbladnir is torn off his wearer; the hero stays where he stood
      const hero = window.CornDwarfLeaders.takeOff(leader);
      log(`${boss.name} tears ${leader.name} from ${hero.name}'s back.`);
    }
    leader.pos = { q: cell.q, r: cell.r };
    const around = neighbors(cell).filter(freeCell).sort((a, b) => distance(b, boss.pos) - distance(a, boss.pos));
    const cage = spawnEnemy("hr_fire_cage", around);
    if (!cage) return;
    cage.rlCage = true; cage.remainingAP = 0;
    cage.statuses = { ...(cage.statuses || {}), Stun: { name: "Stun", value: 0, duration: null } }; // a cage never acts or casts
    hr.caged = true;
    leader.hrCagedBy = cage.id;
    applyStatus(leader, "Stun", 0, 1);
    setMood(hr, boss, "enraged");
    log(`${boss.name} drags ${leader.name} into a Fire Cage! Break the cage (6 Health) to free them.`);
    try { setMessage(`${boss.name} is Enraged: ${leader.name} is caged in fire. Break the cage before the fire takes them.`); } catch {}
    bossMoment("cage", boss, `${leader.name} is caged`);
  }
  const CAGE_FIRE = "from the Fire Cage";
  // Inside the cage only its fire can hurt the Leader: nothing can attack or strike them there.
  const caged = (u) => !!(u?.hrCagedBy && state.units.some((c) => c.alive && c.id === u.hrCagedBy));
  function cageTurn() {
    for (const leader of state.units.filter((u) => u.alive && u.hrCagedBy)) {
      const cage = state.units.find((u) => u.id === leader.hrCagedBy);
      if (!cage || !cage.alive) { freeLeader(leader); continue; }
      applyStatus(leader, "Stun", 0, 1);
      leader.remainingAP = 0;
      dealDamage(null, leader, 1, CAGE_FIRE);
      try { cleanupDead(); } catch {}
    }
  }
  function freeLeader(leader) {
    if (!leader?.hrCagedBy) return;
    leader.hrCagedBy = null;
    if (leader.statuses) delete leader.statuses.Stun;
    log(`The Fire Cage breaks: ${leader.name} is free.`);
    try { setMessage(`The cage breaks: ${leader.name} is free!`); } catch {}
    bossMoment("free", leader, `${leader.name} breaks free`);
  }
  // The big beats get a short on-board moment (harvest-boss-fx.js; nothing happens if it's absent).
  function bossMoment(kind, unit, label) {
    try { if (!trial()) window.CornBossFx?.play(kind, unit, label, fightCfg()?.boss); } catch {}
  }
  function bossMoodTurn(hr, boss, t) {
    const hit = Number(state.hrBossHit) || 0;
    if (boss.hrCloaked) { if (boss.keywords) delete boss.keywords.Cloak; boss.hrCloaked = false; }
    if (hr.mood === "dormant") {
      if (t >= 3 && !hit) { wakeBoss(boss, "and rises"); boss.hrMood = moodLabel(hr); return; } // the waking turn only wakes it
      if (!hit) { boss.remainingAP = 0; return; }
      wakeBoss(boss, "");
    }
    if (hr.boss === "scarecrow") {
      if (hit >= 6) { setMood(hr, boss, "fleeing"); bossMoment("flee", boss, "He sinks into the corn"); bossFlees(boss); }
      else setMood(hr, boss, "watchful", hr.mood === "fleeing" ? undefined : false);
    }
    if (hr.boss === "bell") {
      if (hit >= 5) {
        setMood(hr, boss, "ringing");
        bossMoment("ring", boss, "The Bell rings");
        for (const u of myUnits(true).filter((x) => distance(x.pos, boss.pos) <= 1)) applyStatus(u, "Stun", 0, 1);
      } else if (hit === 0) {
        if ((hr.tide ?? 99) <= 2) {
          setMood(hr, boss, "drowning");
          const wet = myUnits(true).filter((u) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(u.pos)));
          for (const u of wet) dealDamage(null, u, 1, "the drowning tide");
          if (boss.health < boss.maxHealth) boss.health += 1;
          log(`The tide is full: ${wet.length ? `${plural(wet.length, "Unit")} of yours on Water or Flood take 1` : "none of your Units stand in the water"}, and ${boss.name} heals 1.`);
          try { cleanupDead(); } catch {}
          bossMoment("drown", boss, "The tide is full");
        } else { setMood(hr, boss, "silent"); tideRises(hr, boss); bossMoment("tide", boss, `The tide rises (${hr.tide} hexes out)`); }
      }
      else setMood(hr, boss, "tolling", false);
    }
    if (hr.boss === "tyrant") {
      const rest = hr.caged && state.units.some((u) => u.alive && u.rlCage) ? "enraged" : "proud";
      if (state.hrBossKill) { setMood(hr, boss, "gloating"); boss.remainingAP = 0; }
      else setMood(hr, boss, rest, hr.mood === "gloating" ? undefined : false);
      state.hrBossKill = false;
    }
    boss.hrMood = moodLabel(hr);
  }
  function bossEndTurn() {
    const hr = fightCfg();
    const boss = state.units.find((u) => u.alive && u.rlBoss);
    if (boss && hr.boss === "tyrant") {
      const lit = [boss.pos, ...neighbors(boss.pos)].filter((h) => ignite(h)).length;
      if (lit) log(`Fire follows the Ash Tyrant: ${plural(lit, "tile")} aflame.`);
    }
  }

  // ---- patron quests in the fight (v0.189.2) ----------------------------------------------------
  function questProgress() {
    const q = questNow();
    if (!q) return null;
    if (q.act || q.done) return q.n;
    const me = state.units.find((u) => u.alive && u.owner === ME() && u.type === "Leader");
    const mine = state.units.filter((u) => u.alive && u.owner === ME() && u.type !== "Leader" && !u.rlCaravan);
    switch (run.faction) {
      case "Humanum": return me ? mine.filter((u) => distance(u.pos, me.pos) === 1).length : 0;
      case "Nereids": return mainBoardCells().filter((h) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(h))).length;
      case "Elphin": return mine.filter((u) => terrainAt(u.pos) === Terrain.FOREST).length;
      case "Duneborn": return Math.max(0, mainBoardCells().filter((h) => terrainAt(h) === Terrain.SAND).length - (Number(state.hrSandStart) || 0));
      default: return 0;
    }
  }
  // An act quest counts kills as they happen.
  function questKill(source, target, sourceText) {
    const q = questNow();
    if (!q || !q.act || q.done || !target || target.owner !== "P2" || target.health > 0) return;
    const fire = /flame|fire|burn|ember|ignite|inferno|blaze|cinder|magma|ash/i.test(String(sourceText || "")) || /flame|fire|burn|ember|inferno|blaze|cinder|magma/i.test(String(sourceText?.name || ""));
    if (run.faction === "Daemons" && fire) run.quest.n += 1;
    if (run.faction === "Sylphs" && source && typeof source === "object" && source.owner === ME() && hasKeyword(source, "Flying")) run.quest.n += 1;
    if (run.faction === "Dwarves" && target.slewV196?.[ME()]) run.quest.n += 1;
    if (run.quest.n >= q.goal && !run.quest.ready) { run.quest.ready = true; log(`Patron quest complete: ${q.text}`); try { setMessage(`${PATRONS[run.faction]?.name || "Your patron"} is pleased: quest complete.`); } catch {} }
  }
  // Called when you win a fight: returns the queue step for a Favour that needs a choice.
  function questOnWin(hr) {
    const q = questNow();
    run.lastFavour = null;
    if (!q || q.done) return null;
    const n = q.act ? run.quest.n : questProgress();
    if (!q.act) run.quest.best = Math.max(Number(run.quest.best) || 0, n);
    if (n < q.goal) return null;
    run.quest.done = true;
    run.favour = (Number(run.favour) || 0) + 1;
    run.stats.quests = (run.stats.quests || 0) + 1;
    run.lastFavour = `${PATRONS[run.faction]?.name || "Your patron"} is pleased (patron quest complete). ${BLESSINGS[run.blessing] ? `${BLESSINGS[run.blessing].name} grows stronger: ${FAVOURS[run.blessing]}` : ""}`;
    const b = run.blessing;
    if (b === "granary") gainKernels(25);
    if (b === "merchants") gainKernels(30);
    if (b === "hardy") { run.maxHp += 3; run.hp += 3; }
    if (b === "anointed") return "enchant";
    if (b === "lighter") return "remove";
    if (b === "champion") return "favour:champion";
    return null;
  }

  // ---- Mask Heat in the fight (v0.189.1) -----------------------------------------------------------
  function heatTurn(hr) {
    // Gale (4): every enemy Unit has +1 Move on its first turn of the fight.
    if (heat() >= 4 && !state.hrGale) {
      state.hrGale = true;
      for (const u of state.units) if (u.alive && u.owner === "P2" && u.type !== "Leader" || (u.alive && u.rlBoss)) u.remainingAP = (Number(u.remainingAP) || 0) + 1;
      log("Mask of the Gale: the enemy rides the wind (+1 Move this turn).");
    }
    // Growth (6): bosses heal 2 at the start of each of their turns.
    if (heat() >= 6 && hr.objective === "boss") {
      const b = state.units.find((u) => u.alive && u.rlBoss);
      if (b && b.health < b.maxHealth) { const n = Math.min(2, b.maxHealth - b.health); b.health += n; log(`Mask of Growth: ${b.name} heals ${n}.`); }
    }
  }

  // ---- Elite rules in the fight (v0.189.0) ---------------------------------------------------------
  const eliteRule = () => fightCfg()?.rule || null;
  const champion = () => state.units.find((u) => u.rlChampion && u.alive) || null;
  function swiftUp(u) { if (!u || u.hrSwift) return; u.hrSwift = true; u.move = (Number(u.move) || 0) + 1; u.remainingAP = (Number(u.remainingAP) || 0) + 1; }
  const playerSide = (o) => o && o !== "P2";
  // Rally: the Champion falls back from your Units and two of its warband step up beside it.
  function eliteRally(c) {
    const hr = fightCfg();
    const mine = myUnits(true);
    const near = (h) => (mine.length ? Math.min(...mine.map((u) => distance(u.pos, h))) : 9);
    for (let i = 0; i < 3; i++) {
      const step = neighbors(c.pos).filter((h) => freeCell(h) && near(h) > near(c.pos)).sort((a, b) => near(b) - near(a))[0];
      if (!step) break;
      c.pos = { ...step };
    }
    const r = rand(`rally|${hr.seed}`);
    const ids = enemyUnitIds(hr.enemy, 2 + hr.act);
    const cells = shuffle(neighbors(c.pos), r);
    let called = 0;
    for (let i = 0; i < 2 && ids.length; i++) { const u = spawnEnemy(pickOne(ids, r), cells); if (u) { called++; if (hr.rule === "swift") swiftUp(u); } }
    log(`${c.name} falls back and rallies the warband: ${called} Unit${called === 1 ? "" : "s"} answer the call.`);
    try { setMessage(`${c.name} rallies the warband!`); } catch {}
  }
  // Damage changes, applied in the bot's lookahead too so it plans with the real numbers.
  function eliteDamage(source, target, amount) {
    const rule = eliteRule();
    if (!rule || !target?.rlChampion || !(amount > 0)) return amount;
    if (rule === "ironhide") return Math.min(3, amount);
    if (rule === "duel") return source?.type === "Leader" && playerSide(source.owner) ? amount * 2 : Math.ceil(amount / 2);
    return amount;
  }
  // What happens after a hit (only in the real fight, not in the bot's lookahead).
  function eliteAfterHit(source, target, was, sourceText) {
    const hr = live();
    const rule = hr?.rule;
    if (!rule || !target || !(was > 0)) return;
    const died = target.health <= 0;
    if (target.rlChampion) {
      if (rule === "thorns" && sourceText === "combat damage" && state.activePlayer !== "P2" && source?.alive && playerSide(source.owner) && source.pos) {
        log(`Thorns: ${source.name} takes 1 damage.`);
        baseDealDamage(target, source, 1, "Thorns");
      }
      if (rule === "rally" && !died && !state.hrRallied && target.health <= Math.floor(target.maxHealth / 2)) { state.hrRallied = true; eliteRally(target); }
      if (rule === "laststand" && died) {
        const rest = enemyUnits().filter((u) => u !== target && u.alive);
        for (const u of rest) u.attack = (Number(u.attack) || 0) + 2;
        if (rest.length) log(`Last Stand: the warband swears revenge (+2 Attack to ${rest.length} Unit${rest.length === 1 ? "" : "s"}).`);
      }
    } else if (rule === "bloodprice" && died && target.owner === "P2" && target.type !== "Leader") {
      const c = champion();
      if (c && c.health < c.maxHealth) { const heal = Math.min(2, c.maxHealth - c.health); c.health += heal; log(`Blood Price: ${c.name} heals ${heal}.`); }
    }
  }

  // ---- engine hooks ------------------------------------------------------------------------------------
  const live = () => { const hr = fightCfg(); return hr && !trial() && !state.winner ? hr : null; };
  const baseStartTurn = startTurn;
  startTurn = function (playerId) {
    let hr = live();
    if (hr && playerId === "P1") state.hrBossHit = 0;
    if (hr && playerId === "P1") {
      const taken = Number(state.players.P1.turnsTaken) || 0;
      if (hr.objective === "heartland" && taken >= hr.turns) { winFight(`The Heartland held for ${hr.turns} turns. Victory!`); return; }
      if (hr.objective === "seize" && taken >= hr.turns) { loseFight("Time runs out before you take the centre. The fight is lost."); return; }
      if (hr.objective === "hunt" && taken >= hr.turns) { loseFight("The Quarry escapes. The fight is lost."); return; }
    }
    if (hr && playerId === "P2" && hr.rule === "swift") for (const u of enemyUnits()) swiftUp(u);
    const result = baseStartTurn.apply(this, arguments);
    hr = live();
    if (hr && playerId === "P2") heatTurn(hr);
    if (hr && playerId === "P1" && hr.objective === "boss") cageTurn();
    if (hr && playerId === "P2") {
      if (hr.objective === "heartland") spawnWave();
      if (hr.objective === "breach") breachTurn();
      if (hr.objective === "boss") bossStartTurn();
    }
    return result;
  };
  const baseEndTurn = endTurn;
  endTurn = function () {
    const hr = live();
    if (hr) {
      if (state.activePlayer === "P2") {
        if (hr.objective === "heartland") checkResolve();
        if (hr.objective === "seize") march();
        if (hr.objective === "hunt") quarryFlees();
        if (hr.objective === "boss") bossEndTurn();
      } else {
        if (hr.objective === "seize") checkSeize();
        if (hr.objective === "escort") caravanMoves();
      }
      if (!state.winner && hr.objective === "rout" && state.turnNumber >= 3 && !enemyUnits().length) winFight("The enemy warband is routed. Victory!");
      if (!state.winner) checkTargets();
      if (state.winner) { try { bootRender(); } catch {} return; }
    }
    return baseEndTurn.apply(this, arguments);
  };
  // Objective Units dying (Quarry, Caravan, Shrine and Nest) end the fight straight away.
  function checkTargets() {
    const hr = live();
    if (!hr) return;
    if (hr.objective === "hunt") { const q = findUnit("rlQuarry"); if (q && !q.alive) winFight("The Quarry is brought down. Victory!"); }
    if (hr.objective === "escort") { const c = findUnit("rlCaravan"); if (c && !c.alive) loseFight("The Caravan is destroyed. The fight is lost."); }
    if (hr.skirmish && state.hrForcesReady && !enemyUnits().length) winFight("The warband is cut down. Victory!");
    if (hr.objective === "breach") { const t = state.units.filter((u) => u.rlTarget); if (t.length && t.every((u) => !u.alive)) winFight("The Shrine and the Nest are destroyed. Victory!"); }
  }
  // A War Standard outside Rout can't be harmed.
  const baseDealDamage = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    const hr = fightCfg();
    if (target?.rlStandard && hr && hr.objective !== "rout") return baseDealDamage.call(this, source, target, 0, sourceText);
    if (hr && caged(target) && sourceText !== CAGE_FIRE) return 0;
    const was = target?.health;
    amount = eliteDamage(source, target, amount);
    const out = baseDealDamage.call(this, source, target, amount, sourceText);
    try { eliteAfterHit(source, target, was, sourceText); } catch {}
    try { if (live() && !trial() && target && was > 0 && target.health <= 0) questKill(source, target, sourceText); } catch {}
    try { if (live() && !trial() && target?.cardId === "hr_strawman" && was > 0 && target.health <= 0 && hr.boss === "scarecrow" && mem().answers.fear === "fire" && ignite(target.pos)) log("The Strawman bursts into flame as it falls."); } catch {}
    try {
      if (hr && !trial() && target && was > 0) {
        const lost = Math.max(0, was - Math.max(0, target.health || 0));
        if (target.rlBoss && lost > 0) { state.hrBossHit = (Number(state.hrBossHit) || 0) + lost; if (hr.mood === "dormant") wakeBoss(target, "with a roar"); }
        if (source?.rlBoss && target.owner !== "P2" && target.health <= 0) state.hrBossKill = true;
        if (target.rlCage && target.health <= 0) { const l = state.units.find((u) => u.hrCagedBy === target.id); if (l) freeLeader(l); }
      }
    } catch {}
    // v0.186.8 run highlights for the end screen: damage dealt, the biggest hit, kills, Health lost
    try {
      if (hr && run && !trial() && target && amount > 0) {
        const st = run.stats, me = ME(), by = source?.owner || (typeof source === "string" ? source : null);
        const mine = (o) => o && (hr.coop ? sameTeam(o, me) : o === me);
        // v0.186.13: count the Health actually lost (after Shields, Spell Ward and the like, and without
        // overkill), not the damage asked for: a fully Shielded hit used to count as a "Biggest hit".
        const lost = Math.max(0, Math.max(0, was || 0) - Math.max(0, target.health || 0));
        if (by && mine(by) && !mine(target.owner)) {
          st.dmg = (st.dmg || 0) + lost; st.big = Math.max(st.big || 0, lost);
          if (was > 0 && target.health <= 0) st.kills = (st.kills || 0) + 1;
        }
        if (target.owner === me && target.type === "Leader" && lost > 0) { st.taken = (st.taken || 0) + lost; state.hrHurt = true; }
      }
    } catch {}
    return out;
  };
  // a caged Leader can't be attacked (the cage stands between)
  const baseLegalAttacks = legalAttacks;
  legalAttacks = function (unit) {
    const out = baseLegalAttacks.apply(this, arguments);
    if (!fightCfg() || !Array.isArray(out)) return out;
    // Bodyguard: the Champion can't be attacked while another enemy Unit stands next to it.
    const guarded = (t) => t.rlChampion && eliteRule() === "bodyguard" && state.units.some((u) => u.alive && u !== t && u.owner === t.owner && u.type !== "Leader" && distance(u.pos, t.pos) === 1);
    return out.filter((t) => !caged(t) && !guarded(t));
  };
  // the cards you play in a run (for "most played")
  if (typeof spendManaForCard === "function") {
    const baseSpend = spendManaForCard;
    spendManaForCard = function (card) {
      const out = baseSpend.apply(this, arguments);
      try { if (fightCfg() && run && !trial() && card?.id && state.activePlayer === ME()) { const pl = run.stats.played = run.stats.played || {}; const id = card.forgedFrom || card.id; pl[id] = (pl[id] || 0) + 1; } } catch {}
      return out;
    };
  }
  // Enchanted Units: report the real card, and apply faction Enchants and the Vanguard Oath as they enter.
  const baseMake = makeUnitFromCard;
  makeUnitFromCard = function (card, owner) {
    const unit = baseMake.apply(this, arguments);
    if (!unit || !fightCfg()) return unit;
    if (card?.hrEnchant) {
      unit.hrFrom = card.id;
      unit.cardId = card.forgedFrom;
      if (card.hrEnchant === "faction" && !trial()) factionEntry(card.hrFaction, unit);
    }
    if (owner === ME() && !trial() && hasOath("vanguard") && !state.rlVanguard && !card?.token && card?.id !== "hr_caravan") {
      state.rlVanguard = true;
      unit.maxHealth += 1;
      unit.health += 1;
    }
    return unit;
  };
  function factionEntry(faction, unit) {
    const h = unit.pos;
    if (!h) return;
    const t = terrainAt(h);
    if (faction === "Duneborn" && t !== Terrain.SAND && t !== Terrain.MOUNTAIN) { state.terrain[key(h.q, h.r)] = Terrain.SAND; if (state.flames) delete state.flames[key(h.q, h.r)]; log(`Sandborn: (${h.q},${h.r}) turns to Sand.`); }
    if (faction === "Nereids" && ![Terrain.SAND, Terrain.MOUNTAIN, Terrain.WATER, Terrain.FLOOD].includes(t)) { flood(h); log(`Tideborn: (${h.q},${h.r}) floods.`); }
    if (faction === "Elphin" && t === Terrain.PLAINS) { state.terrain[key(h.q, h.r)] = Terrain.FOREST; log(`Rootborn: Forest grows at (${h.q},${h.r}).`); }
    if (faction === "Daemons") { const me = leaderOf(unit.owner); if (me) dealDamage(null, me, 1, "Bloodpact"); }
  }
  // Echo and Kindred trigger as the card leaves your hand.
  const baseRemove = removeCardFromHand;
  removeCardFromHand = function () {
    const seat = typeof state !== "undefined" ? state?.activePlayer : null;
    const cardId = baseRemove.apply(this, arguments);
    if (!cardId || trial() || seat !== ME() || !fightCfg()) return cardId;
    const card = CARD_DB[cardId];
    if (card?.hrEnchant === "echo") {
      state.rlEchoed = state.rlEchoed || {};
      if (!state.rlEchoed[cardId]) {
        state.rlEchoed[cardId] = true;
        state.players[seat].hand.push(card.forgedFrom);
        log(`Echo: a copy of ${CARD_DB[card.forgedFrom]?.name} returns to your hand.`);
      }
    }
    if (card?.hrEnchant === "kindred") {
      const kin = myUnits(false).some((u) => u.hrFrom !== cardId && CARD_DB[u.cardId]?.faction === run.faction);
      if (kin) { drawCard(seat); log("Kindred: you draw a card."); }
    }
    return cardId;
  };

  // Bosses have no card id (so Leader rules leave them alone): their art comes from hrArt.
  if (typeof v067ArtPathForUnit === "function") {
    const baseArtPath = v067ArtPathForUnit;
    v067ArtPathForUnit = function (unit) {
      if (unit?.hrArt) return unit.hrArt;
      return baseArtPath.apply(this, arguments);
    };
  }

  // v0.186.5 "I can't inspect the Harvest Mother": bosses and War Standards have no card, so the
  // card preview had nothing to show. It asks here (board-side-panel.js) and gets one built from the Unit.
  window.CornUnitCards = (unit) => {
    const hr = fightCfg();
    if (!hr || !unit) return null;
    const base = { id: unit.id, type: "Leader", attack: unit.attack, health: unit.maxHealth, move: unit.move, range: unit.range, keywords: { ...(unit.keywords || {}) }, artOnlySrc: unit.hrArt || "" };
    if (unit.rlBoss) {
      const b = BOSSES[unit.rlBoss];
      if (!b) return null;
      let mask = "";
      if (unit.rlBoss === "mother" && hr.mask) {
        const t = Number(state.players.P2.turnsTaken) || 1;
        const info = MASK_INFO[hr.mask];
        const nx = hr.maskNext || MASKS[(MASKS.indexOf(hr.mask) + 1) % MASKS.length];
        mask = info ? `Now wearing the ${info.name} (turn ${hr.maskTurnOf || ((t - 1) % 2) + 1} of ${hr.maskTurns || 2}): ${info.does}. Next: ${nx === "All six" ? "all six Masks at once" : MASK_INFO[nx].name}.`
          : "Now wearing all six Masks.";
      }
      const md = MOODS[hr.mood];
      if (md && (hr.boss !== "mother" || hr.mood === "dormant")) mask = `${md.icon} ${md.name}: ${md.text}`;
      return { ...base, name: b.name, faction: "Harvest Run", rarity: hr.phase === 2 ? "Boss, second phase" : "Boss",
        text: `${mask ? `${mask.trim()} ` : ""}${b.twist} ${b.mood ? `${b.mood} ` : ""}${b.phase2}${unit.rlBoss === "mother" && crackedMasks().length ? ` Mask Heat ${heat()}: cracked Masks (${crackedMasks().map((m) => MASK_INFO[m].name).join(", ")}) work unbound every turn.` : ""}${heat() >= 6 ? " Mask of Growth: heals 2 at the start of each of its turns." : ""}${unit.rlBoss === "scarecrow" && scarecrowRecall().length ? ` What you told him on the road: ${scarecrowRecall().join(" ")}` : ""}`, flavour: run && run.act >= run.acts ? "Defeat the boss to win the run." : "Defeat the boss to end the act." };
    }
    if (unit.rlStandard) {
      const safe = hr.objective !== "rout";
      return { ...base, name: unit.name, faction: hr.enemy, rarity: "Objective",
        text: safe ? "The enemy's War Standard. It can't be harmed in this fight." : "Destroy it, or every enemy Unit, to win the Rout." };
    }
    return null;
  };

  // ---- board size --------------------------------------------------------------------------------
  // The main board shrinks to the run's radius; player zones move in with the edge and the
  // Mana Wells sit one hex in from the left and right edges.
  let pendingRadius = null;
  const fightRadius = () => {
    const r = pendingRadius || fightCfg()?.radius || null;
    return r && r !== 5 ? r : null;
  };
  const baseBoardRadius = boardRadius;
  boardRadius = function () { return fightRadius() || baseBoardRadius(); };
  if (typeof msZoneCells === "function") {
    const baseZoneCells = msZoneCells;
    msZoneCells = function (owner, n) {
      const cells = baseZoneCells.apply(this, arguments);
      const R = fightRadius();
      const coopLayout = (n ?? msSeatCount()) === 3 && typeof msCoopLayout === "function" && msCoopLayout();
      if (!R || ((n ?? msSeatCount()) !== 2 && !coopLayout)) return cells;
      const p1Side = owner === "P1" || (coopLayout && owner === "P3");
      if (!p1Side && owner !== "P2") return cells;
      const flip = (list) => (p1Side ? list : list.map((h) => ({ q: -h.q, r: -h.r })));
      // v0.173.1: keep each zone on the board's centre line (screen x = 0 means q + r/2 = 0).
      // On an odd radius (3) the 3/2/1 triangle slides straight in: two rows in per two rings
      // smaller, half as many columns across. On an even radius the edge-side rows sit half a hex
      // off the centre line, so the triangle sits half a hex to one side.
      // v0.180.1: even radii (4, 6) use the usual 3/2/1 triangle too, half a hex off the centre
      // line (playtest: the 7-hex cluster touched the board with only 2 tiles, which bottlenecked
      // Units coming in, worst in co-op with two Leaders sharing it). The enemy's zone is its
      // mirror through the centre, so the two sides stay even.
      const dr = R - 5, dq = Math.ceil((5 - R) / 2);
      return flip(msOriginalP1ZoneCells().map((h) => ({ q: h.q + dq, r: h.r + dr })));
    };
  }
  function clearZoneCache() {
    try { for (const k of Object.keys(msZoneKeyCache)) delete msZoneKeyCache[k]; } catch {}
  }
  if (typeof v061ManaWells === "function") {
    const baseWells = v061ManaWells;
    v061ManaWells = function () {
      const R = fightRadius();
      if (!R) return baseWells.apply(this, arguments);
      return [
        { id: "left_mana_well", name: "Left Mana Well", q: -(R - 1), r: 0 },
        { id: "right_mana_well", name: "Right Mana Well", q: R - 1, r: 0 }
      ].map((w) => ({ ...w, pos: { q: w.q, r: w.r } }));
    };
  }
  if (typeof v053ViewBoxFor === "function") {
    const baseView = v053ViewBoxFor;
    v053ViewBoxFor = function () {
      const box = baseView.apply(this, arguments);
      const R = fightRadius();
      if (!R) return box;
      const [x, y, w, h] = String(box).split(/\s+/).map(Number);
      const k = (R + 3.8) / 8.8;
      const cx = x + w / 2, cy = y + h / 2;
      return [cx - (w * k) / 2, cy - (h * k) / 2, w * k, h * k].map(Math.round).join(" ");
    };
  }
  function fitCamera() {
    try { const board = $("boardSvg"); if (board && typeof v053ViewBoxFor === "function") board.setAttribute("viewBox", v053ViewBoxFor()); } catch {}
  }
  let presenceRadius = null;
  const baseStart = startConfiguredMatch;
  startConfiguredMatch = function (config) {
    const R = config?.harvestRun?.radius;
    pendingRadius = R && R !== 5 ? R : null;
    clearZoneCache();
    if (!config?.harvestRun && window.CornPlanner) window.CornPlanner.seatOverride = null;
    // In a run the Heartland is the centre and its ring (7 tiles), drawn and scored as usual.
    const presence = window.CornLeaderPresence?.tuning;
    if (presence) {
      if (presenceRadius == null) presenceRadius = presence.radius;
      presence.radius = config?.harvestRun ? 1 : presenceRadius;
    }
    try {
      return baseStart.apply(this, arguments);
    } finally {
      pendingRadius = null;
      clearZoneCache();
      if (!config?.harvestRun) { fitCamera(); hud(); }
    }
  };

  // ---- end of a fight -----------------------------------------------------------------------------
  const baseRender = render;
  render = function () {
    const result = baseRender.apply(this, arguments);
    const hr = fightCfg();
    if (hr && !trial()) {
      checkTargets();
      markObjectives();
      hud();
      if (hr.coop) coopOnRender(hr);
      const coopKey = hr.coop ? `${hr.coop.id}|${hr.coop.fight}` : null;
      if (state.winner && run?.screen === "fight" && (coopKey ? coopHandled !== coopKey : !state.rlHandled)) {
        if (coopKey) coopHandled = coopKey; else state.rlHandled = true;
        if (!motherFalls(hr, () => finishFight())) setTimeout(finishFight, 1600);
      }
    }
    return result;
  };
  // Outline the tile that matters: the centre in Seize.
  function markObjectives() {
    const hr = fightCfg();
    document.querySelectorAll("#boardSvg .hr-mark").forEach((el) => el.classList.remove("hr-mark"));
    if (hr?.objective === "seize") document.querySelector('#boardSvg polygon.hex[data-q="0"][data-r="0"]')?.classList.add("hr-mark");
  }
  // v0.186.8: when the Harvest Mother falls, her Mask cracks (but holds) and VICTORY is stamped, before the end screen.
  function motherFalls(hr, done) {
    const boss = state.units.find((u) => u.rlBoss === "mother");
    const won = hr.coop ? sameTeam(state.winner, ME()) : state.winner === "P1";
    const sb = window.CornSagaBoard;
    if (hr.boss !== "mother" || !boss || boss.alive || !won || !sb?.play) return false;
    const masks = hr.mask === "All six" ? [...MASKS] : hr.mask && MASKS.includes(hr.mask) ? [hr.mask] : [MASKS[0]];
    const t0 = Date.now();
    const go = () => {
      // let the killing blow's close-up finish first
      if (window.CornCutins?.busy?.() && Date.now() - t0 < 4000) { setTimeout(go, 120); return; }
      // v0.197.0: the scene stays until the player clicks on, then calls back; the timer is only a safety net.
      const ms = sb.crackMs?.() || 0;
      let told = false;
      const once = () => { if (told) return; told = true; done(); };
      try { sb.play("crack", { masks, art: boss.hrArt, done: once }); } catch (e) { console.warn(e); }
      setTimeout(once, ms ? ms + 4000 : 1200);
    };
    setTimeout(go, 700);
    return true;
  }
  function finishFight() {
    const hr = fightCfg();
    if (!run || run.screen !== "fight" || !hr) return;
    if (window.CornPlanner) window.CornPlanner.seatOverride = null;
    const me = state.units.find((u) => u.owner === ME() && u.type === "Leader");
    // Co-op: the fight is won if your side won it, even if your Leader fell; a fallen Leader
    // comes back at a quarter of its Health. Both Leaders falling loses the fight.
    const won = hr.coop ? !!state.winner && sameTeam(state.winner, ME()) : state.winner === "P1" && me && me.alive;
    run.fight = null;
    if (!won) { endRun(false); return; }
    run.revived = !!hr.coop && !(me && me.alive);
    run.hp = run.revived ? Math.max(1, Math.ceil(run.maxHp / 4)) : Math.max(1, Math.min(run.maxHp, me.health));
    run.stats.fights += 1;
    if (hr.kind === "elite") run.stats.elites += 1;
    run.stats.turns = (run.stats.turns || 0) + (state.turnNumber || 0);
    if (hr.kind === "boss" && !state.hrHurt) run.stats.flawless = (run.stats.flawless || 0) + 1;
    if (hr.boss === "mother") run.stats.mother = 1;
    {
      const before = unlockedNow();
      profile.fightsWon = (profile.fightsWon || 0) + 1;
      if (hr.kind === "elite") profile.elitesWon = (profile.elitesWon || 0) + 1;
      if (hr.kind === "boss") profile.bossesWon = (profile.bossesWon || 0) + 1;
      saveProfile();
      checkUnlocks(before);
    }
    const kernels = Math.round((10 + 5 * hr.act) * ({ fight: 1, elite: 2, boss: 3 }[hr.kind] || 1) * (hr.ambush ? 2 : 1) * (hr.blighted ? 1.5 : 1) * (hasOath("plunder") ? 1.5 : 1));
    run.lastBlighted = !!hr.blighted;
    gainKernels(kernels);
    if (hasOath("mending")) heal(2);
    if (blessed("mercy") && hr.act <= blessAct(run.favour)) heal(2);
    const favourStep = questOnWin(hr);
    const steps = [`reward:${hr.kind}`];
    if (favourStep) steps.push(favourStep);
    if (hr.kind === "elite") steps.push("enchant");
    if (hr.kind === "boss") {
      run.stats.bosses += 1;
      // v0.190.0 card packs: every boss beaten gives a pack (saved in this browser).
      try { window.CornPacks?.earn?.("boss"); } catch {}
      heal((run.maxHp - run.hp) / (heat() >= 2 ? 3 : 2));
      if (run.act < run.acts) steps.push("oath");
      steps.push("advance");
    }
    run.queue = [...steps, ...run.queue];
    run.lastKernels = kernels;
    showOverlay();
    afterStop();
  }
  // ---- score, run history and the daily run (v0.165) ------------------------------------------
  function scoreOf(r, won) {
    const st = r.stats || {};
    const cleared = won ? r.acts : r.act - 1;
    const lines = [
      ["Fights won", st.fights || 0, 10],
      ["Elites defeated", st.elites || 0, 25],
      ["Bosses defeated", st.bosses || 0, 60],
      ["Acts cleared", cleared, 50],
      ["Health left", won ? Math.max(0, r.hp) : 0, 3],
      ["Kernels left", Math.floor((r.kernels || 0) / 5), 1],
      ["Untouched boss fights", st.flawless || 0, 40],
      ["Enemies defeated", st.kills || 0, 1],
      ["Run won", won ? 1 : 0, 200]
    ];
    let total = lines.reduce((t, [, n, pts]) => t + n * pts, 0);
    // Heat multiplies everything; a longer run is worth more per act already.
    const mult = 1 + 0.25 * (Number(r.heat) || 0);
    total = Math.round(total * mult);
    return { lines, mult, total };
  }
  const today = () => new Date().toISOString().slice(0, 10); // UTC, so it is the same day for everyone
  // Everyone gets the same daily run: the same Leader, map, fights and card offers.
  function dailyOpts(date = today()) {
    const r = rng(`daily|${date}`);
    const faction = FACTIONS[Math.floor(r() * FACTIONS.length)];
    const leaders = activeLeaders(faction);
    const leader = leaders[Math.floor(r() * leaders.length)];
    return { faction, leader: leader.id, radius: 4, acts: 3, perAct: 4, level: "normal", heat: 0, seed: `daily-${date}`, daily: date };
  }
  // v0.166 shareable runs: a short code holds the seed and the setup, so a friend who enters it
  // gets the same Leader, map, fights and card offers. Example: 7kq2zd.dune_sehkara.2540.n
  function runCode(r = run) {
    if (!r) return "";
    const seed = String(r.seed || "").replace(/^run-/, "");
    return [seed, r.leader, `${r.acts}${r.perAct}${r.radius}${Number(r.heat) || 0}`, String(r.level || "normal")[0]].join(".");
  }
  function parseCode(text) {
    const m = String(text || "").trim().match(/^([A-Za-z0-9-]{3,24})\.([a-z0-9_]+)\.(\d)(\d)(\d)(\d)\.([enhb])$/);
    if (!m) return null;
    const leader = LEADER_DB[m[2]];
    if (!leader) return null;
    const level = { e: "easy", n: "normal", h: "hard", b: "brutal" }[m[7]];
    const opts = { faction: leader.faction, leader: leader.id, acts: +m[3], perAct: +m[4], radius: +m[5], heat: +m[6], level, seed: m[1].startsWith("daily-") ? m[1] : `run-${m[1]}`, shared: true };
    if (opts.acts < 1 || opts.acts > 3 || opts.perAct < 3 || opts.perAct > 7 || opts.radius < 3 || opts.radius > 6) return null;
    return opts;
  }
  function codeHtml() {
    const code = runCode();
    return code ? `<div class="hr-code">Run code <code>${esc(code)}</code> <button type="button" class="ghost" data-hr-copy="${esc(code)}">Copy</button><span class="hr-sub"> A friend can enter it to play this same run.</span></div>` : "";
  }
  function recordRun(won) {
    const sc = scoreOf(run, won);
    run.score = sc.total;
    const entry = { date: (run.endedAt || "").slice(0, 10), leader: run.leader, faction: run.faction, won, act: run.act, acts: run.acts, heat: run.heat || 0, score: sc.total, daily: run.daily || null };
    profile.history = [entry, ...(Array.isArray(profile.history) ? profile.history : [])].slice(0, 15);
    if (sc.total > (profile.bestScore || 0)) { profile.bestScore = sc.total; run.newBest = true; }
    if (run.daily) {
      profile.daily = profile.daily || {};
      const was = profile.daily[run.daily];
      if (!was || sc.total > was.score) profile.daily[run.daily] = { score: sc.total, won };
      // Keep a month of daily results.
      for (const d of Object.keys(profile.daily).sort().slice(0, -31)) delete profile.daily[d];
    }
  }
  // ---- v0.186.8 achievements ------------------------------------------------------------------
  // Kept for good in the profile; the end screen shows the ones a run earns. (They only celebrate:
  // unlocks still come from the milestones above.)
  const ACH = [
    { id: "first", icon: "🌽", name: "First Harvest", text: "Win a run.", ok: (r, w) => w },
    { id: "mask", icon: "🎭", name: "Mask Breaker", text: "Defeat the Harvest Mother.", ok: (r, w) => w && r.stats.mother },
    { id: "untouched", icon: "🛡️", name: "Untouchable", text: "Defeat a boss without your Leader taking damage.", ok: (r) => (r.stats.flawless || 0) > 0 },
    { id: "heavy", icon: "💥", name: "Heavy Hitter", text: "Deal 8 or more damage in one hit.", ok: (r) => (r.stats.big || 0) >= 8 },
    { id: "wreck", icon: "⚔️", name: "Wrecking Crew", text: "Deal 150 damage in one run.", ok: (r) => (r.stats.dmg || 0) >= 150 },
    { id: "reaper", icon: "💀", name: "Reaper", text: "Defeat 40 enemy Units in one run.", ok: (r) => (r.stats.kills || 0) >= 40 },
    { id: "lean", icon: "🍂", name: "Lean Harvest", text: "Win with 15 or fewer cards in your deck.", ok: (r, w) => w && r.deck.length <= 15 },
    { id: "hoard", icon: "💰", name: "Hoarder", text: "End a run with 150 or more Kernels.", ok: (r) => (r.kernels || 0) >= 150 },
    { id: "thread", icon: "🧵", name: "By a Thread", text: "Win a run with 5 or less Health left.", ok: (r, w) => w && r.hp <= 5 },
    { id: "heat1", icon: "🔥", name: "Feel the Heat", text: "Win a run at Mask Heat 1 or higher.", ok: (r, w) => w && (r.heat || 0) >= 1 },
    { id: "heat3", icon: "🌋", name: "Inferno", text: "Win a run at Mask Heat 3.", ok: (r, w) => w && (r.heat || 0) >= 3 },
    { id: "heat6", icon: "🎭", name: "Unmasked", text: "Win a run at Mask Heat 6, against the maskless Harvest Mother.", ok: (r, w) => w && (r.heat || 0) >= 6 },
    { id: "daily", icon: "📅", name: "Daily Bread", text: "Win a daily run.", ok: (r, w) => w && r.daily },
    { id: "coop", icon: "🤝", name: "Side by Side", text: "Win a co-op run.", ok: (r, w) => w && r.coop },
    ...FACTIONS.map((f) => ({ id: `win_${f}`, icon: "👑", name: `Champion of the ${f}`, text: `Win a run as the ${f}.`, ok: (r, w) => w && factionOf(r) === f })),
    { id: "allsix", icon: "✨", name: "Wearer of All Masks", text: "Win a run with each of the six factions that gave her a Mask.", ok: () => MASKS.every((f) => profile.ach?.[`win_${f}`]) }
  ];
  function checkAch(won) {
    profile.ach = profile.ach || {};
    const fresh = [];
    for (let pass = 0; pass < 2; pass++) for (const a of ACH) if (!profile.ach[a.id]) { let ok = false; try { ok = !!a.ok(run, won); } catch {} if (ok) { profile.ach[a.id] = (run.endedAt || "").slice(0, 10) || 1; fresh.push(a.id); } }
    run.newAch = fresh;
  }
  function achHtml() {
    const got = profile.ach || {}, n = ACH.filter((a) => got[a.id]).length;
    return `<details class="hr-history"><summary>Achievements (${n} of ${ACH.length})</summary><div class="hr-ach-grid">${ACH.map((a) => `<div class="hr-ach ${got[a.id] ? "" : "locked"}" title="${esc(a.text)}"><span class="hr-ach-i">${got[a.id] ? a.icon : "🔒"}</span><b>${esc(a.name)}</b><small>${esc(a.text)}</small></div>`).join("")}</div></details>`;
  }
  function endRun(won) {
    run.screen = won ? "won" : "over";
    if (!won) run.hp = 0;
    run.endedAt = new Date().toISOString();
    if (!run.recorded) {
      run.recorded = true;
      var unlocksBefore = unlockedNow();
      profile.bestAct = Math.max(profile.bestAct, won ? run.acts : run.act - 1);
      if (won) {
        profile.wins += 1;
        // A daily run is the same for everyone, so it doesn't unlock Heat.
        if (!run.daily && run.acts >= 2 && run.heat >= profile.heat && profile.heat < MAX_HEAT) { profile.heat = run.heat + 1; run.unlocked = profile.heat; }
      }
      recordRun(won);
      checkAch(won);
      saveProfile();
      checkUnlocks(unlocksBefore);
    }
    save();
    showOverlay();
    view();
  }
  function abandonFight() {
    if (!fightCfg() || state.winner) return;
    if (!confirm("Abandon this fight? It counts as a loss and ends the run.")) return;
    loseFight("You abandon the fight.");
    try { bootRender(); } catch {}
  }

  // ---- co-op Harvest Run (v0.169) ------------------------------------------------------------------
  // Two players, each with their own Leader, deck, card picks, Kernels and shop, travel one map.
  // Both vote on each stop; different picks are settled by a coin flip between the two. Fights
  // are 3-seat online matches on the 2-player board: P1 (the host) and P3 (the partner) share
  // the bottom zone against one tougher enemy (P2, played by the host's bot). A Leader that
  // falls comes back after a won fight; both falling in the same fight ends the run.
  let coopLaunching = false;
  let coopHandled = null;
  let coopStartMsg = null;
  let coopGoTimer = null;
  let lobby = null; // { role: "host" | "guest", code, mate, hostInfo, error }
  const net = () => window.CornOnline?.session || null;
  const rawSend = (msg) => !!window.CornOnline?.sendRun?.(msg);
  // v0.186.4: Rejoin room. A dropped connection reconnects by itself while the tab stays open;
  // after the tab was closed (or the room was lost) this takes the seat back from the saved run.
  let rejoinTimer = null;
  const coopOnline = () => !!(net()?.active && net()?.connected && net()?.roomCode === run?.coop?.room);
  function coopRejoin() {
    if (!run?.coop?.room || rejoinTimer) return;
    const ok = !!window.CornOnline?.rejoinRoom?.({ roomCode: run.coop.room, clientId: run.coop.client || net()?.clientId, seat: ME(), seatCount: 3, botSeats: ["P2"] });
    run.coop.rejoinErr = ok ? "" : "Online play isn't available on this page.";
    if (!ok) { view(); return; }
    let ticks = 0;
    rejoinTimer = setInterval(() => {
      ticks += 1;
      const s = net();
      const done = coopOnline() && s.assignedPlayer;
      if (!done && s?.active && ticks < 24) return;
      clearInterval(rejoinTimer);
      rejoinTimer = null;
      if (!run?.coop) return;
      if (done) {
        run.coop.rejoinErr = "";
        save();
        coopStatus(true);
        if (run.screen === "fightwait") { if (run.coop.host) coopTryLaunch(); else if (run.coop.pendingKey) coopSendLoadout(); }
        if (run.coop.host) coopTryResolve();
      } else {
        run.coop.rejoinErr = /closed/i.test(s?.notice || "") ? "That room was closed, so this run can't go on."
          : `Couldn't rejoin room ${run.coop.room}${s?.notice ? `: ${s.notice}` : "."}`;
      }
      if (run.screen !== "fight") view();
    }, 500);
    if (run.screen !== "fight") view();
  }
  // Redraw the partner line (and the fight wait screen) when the connection comes or goes.
  let lastOnline = null;
  setInterval(() => {
    if (!run?.coop || !overlay || overlay.hidden) { lastOnline = null; return; }
    const now = `${coopOnline()}|${!!net()?.active}|${!!rejoinTimer}`;
    if (now === lastOnline) return;
    const first = lastOnline === null;
    lastOnline = now;
    if (first) return;
    if (run.screen === "fightwait") view(); else refreshMateChip();
  }, 2000);
  function rejoinHtml() {
    if (!run?.coop?.room || coopOnline()) return "";
    const err = run.coop.rejoinErr ? `<p class="hr-sub" style="color:#f2a46a">${esc(run.coop.rejoinErr)}</p>` : "";
    return `<div class="hr-rejoin"><p>You're not connected to your partner's room <code class="hr-roomcode">${esc(run.coop.room)}</code>.</p>
      <div class="hr-row"><button type="button" data-hr-go="coop-rejoin" ${rejoinTimer ? "disabled" : ""}>${rejoinTimer ? "Rejoining…" : `Rejoin room ${esc(run.coop.room)}`}</button></div>${err}</div>`;
  }
  function coopSend(msg) { return rawSend({ ...msg, id: run?.coop?.id || null }); }
  function myInfo() { return { faction: setupState.faction, leader: setupState.leader, name: LEADER_DB[setupState.leader]?.name || "" }; }
  function sharedSettings() { return { radius: setupState.radius, acts: setupState.acts, perAct: setupState.perAct, level: setupState.level }; }
  const SCREEN_TEXT = { story: "reading the story", draft: "drafting", map: "on the map", reward: "choosing a reward", camp: "at the Camp", event: "at an event",
    pick: "choosing a card", enchant: "Enchanting", oath: "choosing an Oath", shop: "at the Merchant", fightwait: "ready to fight", fight: "fighting", over: "out of the run", won: "done" };
  const mateName = () => LEADER_DB[run?.coop?.mate?.leader]?.name || run?.coop?.mateName || "your partner";

  function lobbyHost() {
    if (!setupState.leader) return;
    if (!window.CornOnline?.createRoom) { alert("Online play isn't available on this page."); return; }
    if (net()?.active) window.CornOnline.leaveRoom();
    lobby = { role: "host", code: "", mate: null, error: "" };
    window.CornOnline.createRoom({ seatCount: 3, botSeats: ["P2"] });
    view();
  }
  function lobbyJoin() {
    const code = String(document.getElementById("hrCoopCode")?.value || "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 4);
    if (code.length !== 4) { lobby = { role: null, error: "Enter your friend's four-letter room code." }; view(); return; }
    if (!window.CornOnline?.joinRoom) { alert("Online play isn't available on this page."); return; }
    if (net()?.active) window.CornOnline.leaveRoom();
    lobby = { role: "guest", code: "", wanted: code, hostInfo: null, error: "" };
    window.CornOnline.joinRoom(code);
    view();
  }
  // v0.180: "Close room" (by either player) ends a co-op run: the run lives in the room.
  // Both players go back to the main menu.
  window.addEventListener("corn:room-closed", () => {
    if (!run?.coop) return;
    run = null;
    lobby = null;
    save();
    try { hideOverlay(); } catch {}
    try { window.CornTitle?.show(); } catch {}
  });
  function lobbyLeave() {
    if (net()?.active) window.CornOnline.leaveRoom();
    lobby = null;
    view();
  }
  function coopHostStart() {
    if (!lobby?.mate || !setupState.leader) return;
    const id = `coop-${Math.random().toString(36).slice(2, 8)}`;
    newRun({ ...setupState, heat: 0, bonus: null, coop: { seat: "P1", host: true, id, room: lobby.code, client: net()?.clientId || "", mateName: lobby.mate.name } });
    run.coop.mate = { leader: lobby.mate.leader, faction: lobby.mate.faction, screen: "story" };
    coopStartMsg = { t: "start", opts: { seed: run.seed, radius: run.radius, acts: run.acts, perAct: run.perAct, level: run.level }, map: run.map };
    coopSend(coopStartMsg);
    run.coop.startedAt = Date.now();
    lobby = null;
    save();
    view();
  }
  function coopGuestStart(msg) {
    if (!setupState.leader) return;
    const s = net();
    newRun({ ...setupState, ...msg.opts, heat: 0, bonus: null, coop: { seat: s?.assignedPlayer || "P3", host: false, id: msg.id, room: s?.roomCode || lobby?.code || "", client: s?.clientId || "", mateName: lobby?.hostInfo?.name || "" } });
    run.map = msg.map;
    if (lobby?.hostInfo) run.coop.mate = { leader: lobby.hostInfo.leader, faction: lobby.hostInfo.faction, screen: "story" };
    lobby = null;
    save();
    coopStatus(true);
    view();
  }
  function coopStatus(force) {
    if (!run?.coop) return;
    const st = { screen: run.screen, hp: run.hp, maxHp: run.maxHp, leader: run.leader, faction: run.faction, deck: run.deck.length, kernels: run.kernels, act: run.act, pos: run.pos };
    const sig = JSON.stringify(st);
    const now = Date.now();
    if (!force && sig === coopStatus.sig && now - (coopStatus.at || 0) < 5000) return;
    coopStatus.sig = sig;
    coopStatus.at = now;
    coopSend({ t: "status", s: st });
  }
  function onCoopMessage(player, msg) {
    if (!msg || typeof msg.t !== "string") return;
    if (msg.t === "hello" && lobby?.role === "host" && !run) {
      const mate = { faction: msg.faction, leader: msg.leader, name: msg.name, seat: player };
      if (JSON.stringify(mate) !== JSON.stringify(lobby.mate)) { lobby.mate = mate; lobby.sentAt = 0; view(); }
      return;
    }
    if (msg.t === "lobby" && lobby?.role === "guest" && !run) {
      const sig = JSON.stringify(msg);
      if (lobby.hostSig !== sig) { lobby.hostSig = sig; lobby.hostInfo = msg; view(); }
      return;
    }
    if (msg.t === "start" && lobby?.role === "guest" && !run) { coopGuestStart(msg); return; }
    if (!run?.coop || msg.id !== run.coop.id) return;
    switch (msg.t) {
      case "status": {
        const sig = JSON.stringify(msg.s);
        if (sig === run.coop.mateSig) break;
        run.coop.mateSig = sig;
        run.coop.mate = msg.s;
        coopStartMsg = null; // the partner is in the run
        if (["map", "fightwait"].includes(run.screen)) view();
        else refreshMateChip();
        if (run.coop.host) coopTryResolve();
        break;
      }
      case "vote":
        run.coop.votes[MATE()] = { act: msg.act, row: msg.row, col: msg.col };
        save();
        if (run.screen === "map") view();
        if (run.coop.host) coopTryResolve();
        break;
      case "go":
        if (!run.coop.host) coopGo(msg);
        break;
      case "loadout":
        if (run.coop.host) { run.coop.mateLoadout = msg.loadout; run.coop.mateKey = msg.key; coopTryLaunch(); }
        break;
      case "fight":
        if (!run.coop.host) {
          for (const [id, ench] of msg.cards || []) enchantedId(id, ench, msg.faction);
          run.coop.fightNo = msg.n;
          save();
        }
        break;
      case "abandon":
        if (["over", "won"].includes(run.screen)) break;
        run.coop.note = `${mateName()}'s player left the run, so it ends here.`;
        endRun(false);
        break;
    }
  }
  function refreshMateChip() {
    const el = overlay?.querySelector(".hr-mate");
    if (el) el.outerHTML = mateChip();
  }
  function mateChip() {
    if (!run?.coop) return "";
    const m = run.coop.mate;
    const online = net()?.active && net()?.connected;
    return `<span class="hr-mate">Partner: <b>${esc(mateName())}</b>${m?.hp != null ? ` · Health <b>${m.hp}/${m.maxHp}</b>` : ""}${m ? ` · <i>${esc(SCREEN_TEXT[m.screen] || m.screen || "")}</i>` : " · <i>joining…</i>"}${online ? "" : net()?.active || rejoinTimer ? ` · <i class="hr-off">you're offline: reconnecting…</i>` : ` · <i class="hr-off">you're offline</i> <button type="button" class="hr-rejoin-btn" data-hr-go="coop-rejoin">Rejoin room</button>`}</span>`;
  }

  // The route: both vote; the host settles it.
  function coopVote(row, col) {
    if (run.coop.going || run.screen !== "map") return;
    if (!reachable().some((p) => p.row === row && p.col === col)) return;
    run.coop.votes[ME()] = { act: run.act, row, col };
    coopSend({ t: "vote", act: run.act, row, col });
    save();
    view();
    if (run.coop.host) coopTryResolve();
  }
  function coopTryResolve() {
    if (!run?.coop?.host || run.screen !== "map" || run.coop.going) return;
    const mine = run.coop.votes[ME()], theirs = run.coop.votes[MATE()];
    if (!mine || !theirs || mine.act !== run.act || theirs.act !== run.act) return;
    const mate = run.coop.mate;
    if (!mate || mate.screen !== "map" || mate.act !== run.act || JSON.stringify(mate.pos || null) !== JSON.stringify(run.pos || null)) return;
    const ok = (v) => reachable().some((p) => p.row === v.row && p.col === v.col);
    if (!ok(mine) || !ok(theirs)) return;
    const same = mine.row === theirs.row && mine.col === theirs.col;
    const pick = same ? mine : Math.random() < 0.5 ? mine : theirs;
    const msg = { t: "go", act: run.act, row: pick.row, col: pick.col, flip: !same, votes: { [ME()]: mine, [MATE()]: theirs } };
    coopSend(msg);
    coopGo(msg);
  }
  function coopGo(msg) {
    if (!run?.coop || msg.act !== run.act) return;
    run.coop.votes = {};
    run.coop.going = { row: msg.row, col: msg.col, flip: msg.flip, votes: msg.votes };
    save();
    view();
    coopScheduleGo();
  }
  function coopScheduleGo() {
    if (coopGoTimer || !run?.coop?.going) return;
    coopGoTimer = setTimeout(() => {
      coopGoTimer = null;
      const g = run?.coop?.going;
      if (!g) return;
      run.coop.going = null;
      enterStop(g.row, g.col);
    }, run.coop.going.flip ? 2600 : 1400);
  }

  // A fight: the partner sends their Leader and deck; the host builds the board and commits it.
  const coopStopKey = () => `${run.act}|${run.pos?.row}|${run.pos?.col}`;
  function coopRequestFight(stop) {
    run.coop.pendingStop = { ...stop };
    run.coop.pendingKey = coopStopKey();
    run.screen = "fightwait";
    save();
    view();
    if (run.coop.host) coopTryLaunch();
    else coopSendLoadout();
  }
  function coopSendLoadout() {
    coopSendLoadout.at = Date.now();
    coopSend({ t: "loadout", key: run.coop.pendingKey, loadout: {
      faction: run.faction, leader: run.leader, hp: run.hp, maxHp: run.maxHp, oaths: [...run.oaths], blessing: run.blessing || null,
      cards: run.deck.map((id, i) => [id, run.ench[i] || null])
    } });
  }
  function coopTryLaunch() {
    if (!run?.coop?.host || run.screen !== "fightwait" || !run.coop.pendingStop) return;
    if (!run.coop.mateLoadout || run.coop.mateKey !== run.coop.pendingKey) return;
    const s = net();
    if (!s?.active || !s.connected || s.pendingAction) return;
    run.coop.fightNo = (run.coop.fightNo || 0) + 1;
    const stop = run.coop.pendingStop;
    coopSend({ t: "fight", n: run.coop.fightNo, faction: run.faction, cards: run.deck.map((id, i) => (run.ench[i] ? [id, run.ench[i]] : null)).filter(Boolean) });
    coopLaunching = true;
    const build = () => startFight(stop);
    try { window.CornOnline?.withoutAutoCommit ? window.CornOnline.withoutAutoCommit(build) : build(); } finally { coopLaunching = false; }
    run.coop.pendingStop = null;
    run.coop.mateLoadout = null;
    save();
  }
  function coopCommitFight() {
    try { window.CornOnline?.commitAs?.("coop-fight"); } catch (error) { console.error(error); }
  }
  // On every redraw of a co-op fight: the partner's screen joins the fight when it arrives.
  function coopOnRender(hr) {
    if (!run?.coop || hr.coop.id !== run.coop.id) return;
    // Reloaded after this fight ended but before it was settled: settle it now.
    if (run.screen === "fightwait" && !run.coop.pendingStop && state.winner && hr.coop.fight === run.coop.fightNo) {
      run.screen = "fight";
      save();
      return;
    }
    if (run.screen === "fightwait" && !state.winner && hr.coop.fight >= (run.coop.fightNo || 0)) {
      run.coop.fightNo = hr.coop.fight;
      run.fight = { stop: run.coop.pendingStop || {}, hr: { ...hr } };
      run.coop.pendingStop = null;
      run.screen = "fight";
      save();
      hideOverlay();
      try { showSetupScreen(false); } catch {}
    }
  }
  function coopTick() {
    const s = net();
    if (lobby && !run) {
      const code = s?.active ? s.roomCode || "" : "";
      const changed = code !== lobby.code;
      lobby.code = code;
      if (s?.active && s.assignedPlayer) {
        const info = lobby.role === "host" ? { t: "lobby", settings: sharedSettings(), ...myInfo() } : { t: "hello", ...myInfo() };
        const sig = JSON.stringify(info);
        const now = Date.now();
        if (sig !== lobby.lastSent || now - (lobby.sentAt || 0) > 3000) { lobby.lastSent = sig; lobby.sentAt = now; rawSend(info); }
      }
      if (changed) view();
      return;
    }
    if (!run?.coop || ["over", "won"].includes(run.screen)) return;
    // After a reload, a co-op run comes straight back (the partner is waiting on it).
    if (!coopTick.opened) {
      coopTick.opened = true;
      if (!(run.screen === "fight" && fightCfg())) { try { openRun(); } catch (error) { console.warn(error); } }
    }
    // A finished fight is normally picked up on the next redraw; a screen in the background
    // may not redraw, so check here too.
    const hr = fightCfg();
    if (hr?.coop && state.winner && run.screen === "fight" && hr.coop.id === run.coop.id && coopHandled !== `${hr.coop.id}|${hr.coop.fight}`) {
      coopHandled = `${hr.coop.id}|${hr.coop.fight}`;
      setTimeout(finishFight, 1600);
    }
    if (hr?.coop && run.screen === "fightwait") coopOnRender(hr);
    coopStatus(false);
    if (coopStartMsg && run.coop.host && Date.now() - (run.coop.startedAt || 0) > 2500) { run.coop.startedAt = Date.now(); coopSend(coopStartMsg); }
    if (run.coop.host) { coopTryResolve(); coopTryLaunch(); }
    else if (run.screen === "fightwait" && Date.now() - (coopSendLoadout.at || 0) > 4000) coopSendLoadout();
    if (run.coop.going) coopScheduleGo();
  }
  setInterval(coopTick, 800);
  function coopSetupHtml() {
    const rules = `<p class="hr-sub">Two players, one map. Each of you has your own Leader, deck, card picks, Kernels and Merchant. You both vote on every stop (if you pick different ones, a coin flip decides). In fights you share the bottom zone against one tougher enemy. If your Leader falls, your partner can still win the fight and you're revived; the run ends only if you both fall.</p>`;
    if (!lobby || !lobby.role) {
      return `<details class="hr-history hr-coop" ${lobby?.error ? "open" : ""}><summary>Play with a friend (online co-op)</summary>${rules}
        <div class="hr-row"><button type="button" data-hr-go="coop-host" ${setupState.leader ? "" : "disabled"}>Host a co-op run</button>
        <span class="hr-sub" style="margin:0">or join one:</span><input type="text" id="hrCoopCode" maxlength="4" placeholder="Room code" spellcheck="false" autocomplete="off" style="width:110px;text-transform:uppercase"><button type="button" class="ghost" data-hr-go="coop-join">Join</button></div>
        ${lobby?.error ? `<p class="hr-sub" style="color:#ffb3a0">${esc(lobby.error)}</p>` : ""}</details>`;
    }
    if (lobby.role === "host") {
      const m = lobby.mate;
      return `<div class="hr-panel hr-coop"><h3 style="margin-top:0">Co-op run</h3>
        <p>${lobby.code ? `Room code <code class="hr-roomcode">${esc(lobby.code)}</code> <button type="button" class="ghost" data-hr-copy="${esc(lobby.code)}">Copy</button> Send it to your friend: they choose <b>Play with a friend</b> in Harvest Run and enter it.` : "Opening a room…"}</p>
        <p>${m ? `Partner ready: <b>${esc(m.name || "?")}</b> (${esc(m.faction || "")}).` : "Waiting for your partner to join…"} You choose the board, length and difficulty above.</p>
        <div class="hr-row"><button type="button" data-hr-go="coop-begin" ${m && setupState.leader ? "" : "disabled"}>Begin the co-op run</button><button type="button" class="ghost" data-hr-go="coop-leave">Leave the room</button></div>${rules}</div>`;
    }
    const h = lobby.hostInfo;
    const st = h?.settings;
    return `<div class="hr-panel hr-coop"><h3 style="margin-top:0">Co-op run</h3>
      <p>${lobby.code ? `Joined room <code class="hr-roomcode">${esc(lobby.code)}</code>.` : `Joining room ${esc(lobby.wanted || "")}…`} ${h ? `Your partner leads <b>${esc(h.name || "?")}</b> (${esc(h.faction || "")}).` : ""}</p>
      ${st ? `<p>The host's settings: ${esc(SIZES[st.radius] || "")} board · ${plural(st.acts, "act")} · ${st.perAct} stops per act · ${esc(LEVELS[st.level] || "")} bot.</p>` : ""}
      <p>Pick your faction and Leader above. <b>The host begins the run</b> when you're both ready.</p>
      <div class="hr-row"><button type="button" class="ghost" data-hr-go="coop-leave">Leave the room</button></div>${rules}</div>`;
  }
  function viewFightWait() {
    const stop = run.coop?.pendingStop;
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel" style="max-width:640px"><h2>To battle!</h2>
      <p>${stop ? esc(stopLabel(stop)) : "The next fight"}.</p>
      ${!coopOnline() ? rejoinHtml() : `<p>${run.coop?.host ? `Waiting for ${esc(mateName())}'s deck, then the board is set up…` : "The host is setting up the board…"}</p>`}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="close">Main menu</button><button type="button" class="ghost" data-hr-go="abandon">Abandon run</button></div></div></div>`;
  }

  // ---- in-fight HUD ---------------------------------------------------------------------------------
  function goalText(hr, start) {
    const taken = Math.min(hr.turns, Number(state.players.P1.turnsTaken) || 0);
    switch (hr.objective) {
      case "rout": if (hr.skirmish) return `<b>Skirmish:</b> cut down the warband (${enemyUnits().length} left). No reinforcements are coming.`;
        return `<b>Rout:</b> destroy the War Standard (${leaderOf("P2")?.health ?? 0} Health) or every enemy Unit (${enemyUnits().length} left).`;
      case "heartland": return `<b>Hold the Heartland:</b> survive to the end of turn ${hr.turns}${start ? "" : ` (now ${taken})`}. Resolve <b>${hr.resolve}</b>: each enemy Unit in the Heartland at the end of an enemy turn costs 1.`;
      case "seize": return `<b>Seize:</b> end 2 of your turns in a row with one of your Units on the centre tile, within ${hr.turns} turns${start ? "" : ` (now ${taken}, held ${hr.held}/2)`}.`;
      case "hunt": { const q = findUnit("rlQuarry"); return `<b>Hunt:</b> kill ${esc(q?.name || "the Quarry")}${q ? ` (${q.health} Health)` : ""} within ${hr.turns} turns${start ? "" : ` (now ${taken})`}. It flees from your Units.`; }
      case "escort": { const c = findUnit("rlCaravan"); return `<b>Escort:</b> get the Caravan${c ? ` (${c.health} Health)` : ""} to the enemy's zone. It moves ${caravanSpeed() === 1 ? "1 hex" : "2 hexes"} at the end of your turns; clear its path.`; }
      case "breach": { const t = state.units.filter((u) => u.rlTarget && u.alive); return `<b>Breach:</b> destroy the Harvest Shrine and the Brood Nest (${t.length} left).`; }
      case "boss": { const b = BOSSES[hr.boss]; const u = state.units.find((x) => x.rlBoss); return `<b>Boss:</b> defeat ${esc(b?.name)}${u ? ` (${u.health}/${u.maxHealth})` : ""}. ${esc(hr.phase === 2 ? b?.phase2 : b?.twist)}${hr.mask ? ` Mask: <b>${esc(MASK_INFO[hr.mask]?.name || "all six Masks")}</b>${MASK_INFO[hr.mask] ? ` (${esc(MASK_INFO[hr.mask].does)})` : ""}.` : ""}`; }
      default: return "";
    }
  }
  // The patron quest in the fight box: the quest, its progress now, and whether it is done.
  function questHud() {
    const q = questNow();
    if (!q) return "";
    const n = q.done ? q.goal : q.act ? q.n : questProgress();
    const ok = q.done || n >= q.goal;
    const when = q.done ? "Done this act" : q.act ? "This act" : ok ? "Win now to complete it" : "Judged when you win";
    return `<div class="hr-quest${ok ? " ok" : ""}" title="${esc(`Complete it to strengthen your blessing${BLESSINGS[run.blessing] ? ` (${BLESSINGS[run.blessing].name}: ${FAVOURS[run.blessing]})` : ""}.`)}"><b>${esc(PATRONS[run.faction]?.name || "Patron")}'s quest:</b> ${esc(q.text)} <span class="hr-q-n">${Math.min(n, q.goal)}/${q.goal}${ok ? " ✓" : ""}</span> <i>${when}</i></div>`;
  }
  function hud() {
    let el = $("hrHud");
    const hr = fightCfg();
    if (!hr || !run) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "hrHud";
      document.body.appendChild(el);
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-hr-abandon]")) return abandonFight();
        if (e.target.closest("[data-hr-fold]")) { hudFold.open = !hudIsOpen(); hud(); }
      });
    }
    el.hidden = false;
    const title = `${{ fight: "Fight", elite: "Elite", boss: "Boss" }[hr.kind] || "Fight"}${hr.blighted ? " · ☣ Blighted" : ""}`;
    // v0.186.11 (lag): rewrite only when the text changes, and place the box once per frame after the
    // browser's own layout. It used to measure the Leader banner inside every render, forcing a full
    // layout each time (about a third of a render in a Harvest Run fight).
    const html = `<div><b>Harvest Run</b> · Act ${hr.act} · ${title}${hr.ambush ? " (ambush)" : ""}${REGIONS[hr.region] ? ` · ${REGIONS[hr.region].name}` : ""}</div><div class="hr-goal">${goalText(hr, false)}</div>${questHud()}${ELITE_RULES[hr.rule] ? `<div class="hr-rule"><b>${ELITE_RULES[hr.rule].icon} ${esc(ELITE_RULES[hr.rule].name)}:</b> ${esc(ELITE_RULES[hr.rule].text)}</div>` : ""}<div>Leader Health carries to the next fight.</div>${hr.coop ? `<div>Co-op with <b>${esc(mateName())}</b>. If your Leader falls, your partner can still win.</div>` : `<button type="button" data-hr-abandon>Abandon fight</button>`}`;
    // v0.191.1: the full box shows on your first turn (and whenever you open it); otherwise it
    // folds to a small tab with the goal's progress, so it no longer covers the board's edge.
    const key = `${state.matchSetup?.createdAt ?? ""}|${run.act}|${hr.kind}|${hr.objective}`;
    if (hudFold.key !== key) { hudFold.key = key; hudFold.open = null; }
    const open = hudIsOpen();
    const q = questNow();
    const qn = q ? (q.done ? q.goal : q.act ? q.n : questProgress()) : 0;
    const full = `<button type="button" class="hr-fold" data-hr-fold aria-expanded="true" title="Fold this box">▴</button>` + html;
    const tab = `<button type="button" class="hr-tab" data-hr-fold aria-expanded="false" title="Show the fight's goal, quest and rules">${shortGoal(hr)}${q ? ` <span class="hr-tab-q${q.done || qn >= q.goal ? " ok" : ""}">Quest ${Math.min(qn, q.goal)}/${q.goal}</span>` : ""}${ELITE_RULES[hr.rule] ? ` <span class="hr-tab-rule">${ELITE_RULES[hr.rule].icon}</span>` : ""} <span class="hr-tab-more">▾</span></button>`;
    const out = open ? full : tab;
    el.classList.toggle("folded", !open);
    if (el.__hrHtml !== out) { el.innerHTML = out; el.__hrHtml = out; }
    queuePlaceHud(el);
  }

  const hudFold = { key: null, open: null };
  function hudIsOpen() {
    if (hudFold.open != null) return hudFold.open;
    return (Number(state?.players?.P1?.turnsTaken) || 0) < 1;
  }
  function shortGoal(hr) {
    const taken = Math.min(hr.turns, Number(state.players.P1.turnsTaken) || 0);
    const turn = hr.turns ? ` · turn ${Math.min(hr.turns, taken + 1)}/${hr.turns}` : "";
    switch (hr.objective) {
      case "rout": return hr.skirmish ? `<b>Skirmish</b> · ${enemyUnits().length} left` : `<b>Rout</b> · Standard ${leaderOf("P2")?.health ?? 0} · ${enemyUnits().length} Units`;
      case "heartland": return `<b>Hold</b>${turn} · Resolve ${hr.resolve}`;
      case "seize": return `<b>Seize</b> · held ${hr.held}/2${turn}`;
      case "hunt": { const u = findUnit("rlQuarry"); return `<b>Hunt</b> · Quarry ${u?.health ?? 0}${turn}`; }
      case "escort": { const c = findUnit("rlCaravan"); return `<b>Escort</b> · Caravan ${c?.health ?? 0}`; }
      case "breach": return `<b>Breach</b> · ${state.units.filter((u) => u.rlTarget && u.alive).length} left`;
      case "boss": { const u = state.units.find((x) => x.rlBoss); return `<b>${esc(BOSSES[hr.boss]?.name || "Boss")}</b>${u ? ` · ${u.health}/${u.maxHealth}` : ""}`; }
      default: return "<b>Harvest Run</b>";
    }
  }
  // v0.173: on wide screens the box sits just under the enemy Leader's banner (top right) instead of
  // over it; narrow screens keep the centred strip from the stylesheet.
  let hudQueued = false;
  function queuePlaceHud(el) {
    if (hudQueued) return;
    hudQueued = true;
    requestAnimationFrame(() => { hudQueued = false; if (!el.hidden) placeHud(el); });
  }
  function placeHud(el) {
    if (innerWidth <= 900) { el.style.top = el.style.right = ""; return; }
    const banners = [...document.querySelectorAll("#leaderBanners .lb-banner.right, .lb-col.lb-right .lb-banner")];
    const r = banners.map((b) => b.getBoundingClientRect()).filter((x) => x.height).sort((a, b) => b.bottom - a.bottom)[0];
    if (!r) { el.style.top = el.style.right = ""; return; }
    el.style.top = `${Math.round(r.bottom + 10)}px`;
    el.style.right = `${Math.max(8, Math.round(innerWidth - r.right))}px`;
  }
  addEventListener("resize", () => { const el = $("hrHud"); if (el && !el.hidden) placeHud(el); });

  // ---- overlay UI ----------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    #hrOverlay { position: fixed; inset: 0; z-index: 9500; overflow: auto; color: #f3e7c9; font: 14px/1.4 system-ui, sans-serif;
      background: radial-gradient(ellipse at 50% 30%, transparent, rgba(10,7,3,.55) 75%),
        linear-gradient(rgba(10,7,3,.1), rgba(10,7,3,.35) 50%, rgba(10,7,3,.75)), var(--hr-act-bg, none) center 35% / cover no-repeat fixed, #0c0905; }
    #hrOverlay[hidden] { display: none; }
    #hrOverlay .hr-wrap { max-width: 1080px; margin: 0 auto; padding: 22px 18px 60px; }
    #hrOverlay h2 { font: 700 30px/1.1 Georgia, serif; margin: 0 0 4px; color: #f6d77a; }
    #hrOverlay h3 { font: 700 19px Georgia, serif; margin: 18px 0 8px; color: #f6d77a; }
    #hrOverlay .hr-sub { opacity: .85; margin: 0 0 14px; }
    #hrOverlay .hr-bar { display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center; padding: 8px 12px; border: 1px solid #6b5426; border-radius: 8px; background: rgba(0,0,0,.35); margin-bottom: 14px; }
    #hrOverlay .hr-bar b { color: #f6d77a; }
    #hrOverlay button { font: 600 14px system-ui, sans-serif; border: 0; border-radius: 6px; padding: 8px 14px; cursor: pointer; }
    #hrOverlay button.ghost { border: 1px solid #8a6d33; }
    #hrOverlay button:disabled { opacity: .45; cursor: default; }
    #hrOverlay .hr-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    #hrOverlay .hr-setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
    #hrOverlay .hr-setup label { display: grid; gap: 4px; font-weight: 600; }
    #hrOverlay .hr-setup select, #hrOverlay .hr-setup input { font: 14px system-ui; }
    #hrOverlay .hr-setup output { font-weight: 400; opacity: .85; }
    #hrOverlay .hr-leaders { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    #hrOverlay .hr-leader { width: 132px; padding: 6px; border-radius: 8px; border: 2px solid transparent; text-align: center; font-weight: 600; }
    #hrOverlay .hr-leader img { width: 100%; aspect-ratio: 2/3; object-fit: cover; border-radius: 5px; display: block; margin-bottom: 4px; }
    #hrOverlay .hr-leader.on { border-color: #f6d77a; }
    #hrOverlay .hr-leader-about { max-width: 720px; margin: 10px auto 0; padding: 10px 14px; border-radius: 10px; background: rgba(0,0,0,.35); text-align: left; }
    #hrOverlay .hr-leader-about p { margin: 0 0 6px; } #hrOverlay .hr-leader-about ul { margin: 0; padding-left: 18px; font-size: 13px; color: #d8c08a; }
    #hrOverlay .hr-cards { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; margin: 10px 0; }
    #hrOverlay .hr-card { width: 232px; border-radius: 10px; overflow: hidden; border: 2px solid #6b5426; padding: 0; text-align: left; font-weight: 400; cursor: pointer; }
    #hrOverlay .hr-card:hover:not(:disabled) { border-color: #f6d77a; transform: translateY(-2px); }
    #hrOverlay .hr-card img { width: 100%; height: 180px; object-fit: cover; display: block; background: #000; }
    #hrOverlay .hr-card .hr-c-body { padding: 8px 10px 10px; }
    #hrOverlay .hr-card .hr-c-name { font: 700 15px Georgia, serif; color: #f6d77a; display: flex; justify-content: space-between; gap: 6px; }
    #hrOverlay .hr-card .hr-c-cost { background: #2f6fb8; color: #fff; border-radius: 50%; min-width: 24px; height: 24px; display: inline-grid; place-items: center; font: 700 13px system-ui; }
    #hrOverlay .hr-card .hr-c-type { font-size: 12px; opacity: .75; margin: 2px 0 4px; }
    #hrOverlay .hr-card .hr-c-text { font-size: 13.5px; }
    #hrOverlay .hr-card .hr-c-price { margin-top: 8px; font-weight: 700; color: #f6d77a; }
    #hrOverlay .hr-card.hr-selected { border-color: #f6d77a; box-shadow: 0 0 0 3px rgba(246,215,122,.45), 0 8px 24px #000a; transform: translateY(-3px); }
    #hrOverlay .hr-chip.hr-selected, #hrOverlay .hr-opt button.hr-selected { outline: 3px solid #f6d77a; outline-offset: 2px; box-shadow: 0 0 18px rgba(246,215,122,.5); }
    #hrOverlay .hr-oath-take { display: flex; justify-content: center; margin-top: 14px; }
    #hrOverlay .hr-oath-take button { padding: 10px 26px; font-weight: 700; }
    #hrOverlay .hr-preview { position: fixed; right: 18px; top: 18px; bottom: 18px; width: 320px; z-index: 31; display: flex; flex-direction: column;
      border: 1px solid #c99a3c; border-radius: 12px; background: #1d150b; box-shadow: 0 12px 40px #000c; overflow: hidden; }
    #hrOverlay .hr-preview img, #hrOverlay .hr-preview video { width: 100%; height: 210px; object-fit: cover; display: block; background: #000; flex: none; }
    #hrOverlay .hr-pv-body { padding: 10px 14px; overflow: auto; flex: 1; display: flex; flex-direction: column; gap: 7px; }
    #hrOverlay .hr-pv-body .hr-c-name { font: 700 19px Georgia, serif; color: #f6d77a; display: flex; justify-content: space-between; gap: 6px; }
    #hrOverlay .hr-pv-body .hr-c-cost { background: #2f6fb8; color: #fff; border-radius: 50%; min-width: 28px; height: 28px; display: inline-grid; place-items: center; font: 700 14px system-ui; }
    #hrOverlay .hr-pv-body .hr-c-type { font-size: 12.5px; opacity: .8; }
    #hrOverlay .hr-pv-stats { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 13px; }
    #hrOverlay .hr-pv-text { font-size: 14.5px; }
    #hrOverlay .hr-pv-kws { margin: 0; padding: 7px 9px; list-style: none; font-size: 12.5px; line-height: 1.4; background: rgba(255,255,255,.05); border-radius: 7px; display: flex; flex-direction: column; gap: 4px; }
    #hrOverlay .hr-pv-kws b { color: #f6d77a; }
    #hrOverlay .hr-pv-flavour { font-size: 12.5px; font-style: italic; opacity: .7; }
    #hrOverlay .hr-pv-have { font-size: 12.5px; opacity: .85; }
    #hrOverlay .hr-pv-actions { display: flex; gap: 8px; padding: 10px 14px 14px; border-top: 1px solid #4a3a1c; flex: none; }
    #hrOverlay .hr-pv-confirm { flex: 1; font-size: 15px; }
    #hrOverlay .hr-rejoin { margin: 8px 0; }
    #hrOverlay .hr-rejoin-btn { padding: 2px 9px; font-size: 12.5px; margin-left: 4px; }
    #hrOverlay .hr-dv-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    #hrOverlay .hr-dv-row h3 { margin-right: auto; }
    #hrOverlay .hr-deckview { position: fixed; inset: 0; z-index: 30; overflow: auto; padding: 18px; background: rgba(10,8,5,.94); }
    #hrOverlay.hr-pv-open .hr-deckview { right: 350px; }
    @media (max-width: 999px) { #hrOverlay.hr-pv-open .hr-deckview { right: 0; } }
    #hrOverlay .hr-dv-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; max-width: 1100px; margin: 0 auto 12px; }
    #hrOverlay .hr-dv-head h3 { margin: 0; }
    #hrOverlay .hr-dv-head .hr-dv-close { margin-left: auto; }
    #hrOverlay .hr-dv-cards { max-width: 1100px; margin: 0 auto; }
    #hrOverlay .hr-dv-cards .hr-card { position: relative; }
    #hrOverlay .hr-dv-count { position: absolute; top: 6px; left: 6px; background: #f6d77a; color: #2a1d08; font: 700 13px system-ui; border-radius: 10px; padding: 1px 7px; box-shadow: 0 2px 6px rgba(0,0,0,.5); }
    @media (min-width: 1000px) { #hrOverlay.hr-pv-open .hr-wrap { margin-right: 350px; } }
    @media (max-width: 999px) {
      #hrOverlay .hr-preview { left: 10px; right: 10px; top: auto; bottom: 10px; width: auto; max-height: 64vh; }
      #hrOverlay .hr-preview img, #hrOverlay .hr-preview video { height: 120px; }
    }
    #hrOverlay .hr-ench { color: #f6d77a; }
    #hrOverlay .hr-deck { display: flex; flex-wrap: wrap; gap: 6px; }
    #hrOverlay .hr-chip { padding: 3px 8px; border-radius: 12px; border: 1px solid #6b5426; font-size: 12.5px; font-weight: 400; }
    #hrOverlay button.hr-chip:hover:not(:disabled) { border-color: #ff8a6b; }
    #hrOverlay .hr-map { display: block; margin: 0 auto; max-width: 100%; height: auto; }
    #hrOverlay .hr-map .node { cursor: default; }
    #hrOverlay .hr-map .node.open { cursor: pointer; }
    #hrOverlay .hr-map .node.open circle { stroke: #f6d77a; stroke-width: 3; animation: hrPulse 1.4s ease-in-out infinite; }
    #hrOverlay .hr-map .node.past circle { opacity: .45; }
    #hrOverlay .hr-map .node.here circle { stroke: #fff; stroke-width: 4; }
    @keyframes hrPulse { 50% { stroke-width: 6; } }
    #hrOverlay .hr-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; justify-content: center; font-size: 13px; opacity: .85; margin: 6px 0 0; }
    #hrOverlay .hr-panel { border: 1px solid #6b5426; border-radius: 10px; background: rgba(0,0,0,.35); padding: 16px 18px; max-width: 660px; margin: 18px auto; }
    #hrOverlay .hr-panel p { margin: 0 0 12px; }
    #hrOverlay .hr-opt { display: grid; gap: 8px; }
    #hrOverlay .hr-opt button { text-align: left; }
    #hrOverlay .hr-opt small { display: block; font-weight: 400; opacity: .8; }
    #hrOverlay .hr-scene { display: block; width: calc(100% + 36px); margin: -16px -18px 14px; aspect-ratio: 3/2; object-fit: cover; border-radius: 10px 10px 0 0; }
    #hrOverlay .hr-hero { height: 190px; border-radius: 10px; margin-bottom: 12px; display: flex; align-items: flex-end; padding: 14px 18px;
      background: linear-gradient(transparent 40%, rgba(0,0,0,.75)), var(--hr-bg) center 40% / cover no-repeat; border: 1px solid #6b5426; }
    #hrOverlay .hr-patron-hero { height: 320px; background-position: center, center 30%; }
    #hrOverlay .hr-bossthumb { float: right; width: 74px; height: 111px; object-fit: cover; border-radius: 6px; border: 1px solid #8a6d33; margin: 0 0 8px 12px; }
    #hrOverlay .hr-epilogue { font: 17px/1.55 Georgia, serif; color: #f3e7c9; margin: 4px 0 14px; }
    #hrOverlay .hr-epi-sub { color: #f6d77a; margin: 6px 0 4px; }
    #hrOverlay .hr-story { position: fixed; inset: 0; display: grid; grid-template-rows: 1fr auto; background: #0c0905; }
    #hrOverlay .hr-story-art { position: relative; background: var(--hr-bg) center / cover no-repeat; animation: hrKen 14s ease-out both; min-height: 0; }
    #hrOverlay .hr-story-art.portrait { background: radial-gradient(ellipse, rgba(0,0,0,.2), rgba(0,0,0,.85)), var(--hr-bg) center / cover no-repeat; animation: none; }
    #hrOverlay .hr-story-art.portrait::before { content: ""; position: absolute; inset: 0; backdrop-filter: blur(14px); }
    #hrOverlay .hr-story-art.portrait img, #hrOverlay .hr-story-art.portrait video { position: absolute; left: 50%; top: 50%; height: 94%; max-width: 92%; transform: translate(-50%, -50%); object-fit: contain; border-radius: 10px; box-shadow: 0 8px 40px rgba(0,0,0,.7); animation: hrRise .7s ease-out both; }
    #hrOverlay .hr-story.howto .hr-story-art { opacity: .35; }
    @keyframes hrKen { from { transform: scale(1.08); } to { transform: scale(1); } }
    @keyframes hrRise { from { opacity: 0; transform: translate(-50%, -46%); } }
    #hrOverlay .hr-story-art { overflow: hidden; }
    #hrOverlay .hr-story-text { max-width: 860px; width: 100%; margin: 0 auto; padding: 16px 22px 20px; background: linear-gradient(rgba(12,9,5,.0), #0c0905 30%); animation: hrFade .5s ease-out both; }
    #hrOverlay .hr-story-text p { font: 17px/1.5 Georgia, serif; margin: 6px 0 10px; }
    #hrOverlay .hr-story-text .hr-tip { font: 15px/1.45 system-ui, sans-serif; color: #f6d77a; }
    #hrOverlay .hr-story.howto { grid-template-rows: 22vh auto; }
    #hrOverlay .hr-howto { margin: 6px 0 12px; padding-left: 20px; font-size: 15.5px; line-height: 1.5; }
    #hrOverlay .hr-howto li { margin-bottom: 5px; }
    #hrOverlay .hr-story-nav { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 6px; }
    #hrOverlay .hr-dots span { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #5a4720; margin-right: 6px; }
    #hrOverlay .hr-dots span.on { background: #f6d77a; }
    @keyframes hrFade { from { opacity: 0; transform: translateY(8px); } }
    #hrOverlay .hr-records { font-size: 13px; opacity: .85; margin-top: 10px; }
    /* The game's own button styles are strong; the run screens keep their own look. */
    #hrOverlay button { background-image: none !important; background-color: #e9c25e !important; color: #1b1308 !important; box-shadow: none !important; text-shadow: none !important; }
    #hrOverlay button.ghost, #hrOverlay button.hr-chip { background-color: transparent !important; color: #f3e7c9 !important; }
    #hrOverlay button.hr-leader { background-color: rgba(0,0,0,.35) !important; color: #f3e7c9 !important; }
    #hrOverlay button.hr-card { background-color: #241a0d !important; color: #f3e7c9 !important; }
    #hrHud button { background-image: none !important; background-color: transparent !important; color: #f3e7c9 !important; }
    #hrHud { position: fixed; right: 64px; top: 96px; z-index: 1000; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; max-width: 260px;
      padding: 10px 12px; border-radius: 10px; background: rgba(20, 14, 6, .9); border: 1px solid #8a6d33; color: #f3e7c9; font: 13px/1.35 system-ui, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,.4); }
    #hrOverlay .hr-blight-note { text-align: center; color: #c8e59a; margin: 0 0 8px; }
    #hrOverlay .hr-map .node.blighted .hr-blight-ring { animation: hrBlight 2.4s linear infinite; }
    @keyframes hrBlight { to { stroke-dashoffset: -14; } }
    #hrOverlay .hr-road { display: flex; gap: 22px; align-items: flex-start; }
    #hrOverlay .hr-road-face { width: 300px; max-width: 38%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 10px; border: 2px solid #8a6d33; box-shadow: 0 6px 24px rgba(0,0,0,.55); flex: none; animation: hrFaceIn .5s ease-out both; }
    #hrOverlay .hr-road-body { flex: 1; min-width: 0; }
    #hrOverlay .hr-road-kicker { font: 600 12px/1 system-ui, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #c9a45a; margin-bottom: 6px; }
    #hrOverlay .hr-road p { font: 17px/1.5 Georgia, serif; }
    @keyframes hrFaceIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (max-width: 700px) { #hrOverlay .hr-road { flex-direction: column; align-items: center; } #hrOverlay .hr-road-face { max-width: 70%; width: 240px; } }
    #hrOverlay .hr-favour { display: block; margin-top: 4px; color: #d9c48a; font-style: italic; }
    #hrHud .hr-quest { color: #f3e7c9; border-left: 3px solid #d4a73a; padding-left: 7px; }
    #hrHud .hr-quest.ok { border-left-color: #6fbf5a; }
    #hrHud .hr-quest .hr-q-n { font-weight: 700; color: #f6d77a; }
    #hrHud .hr-quest.ok .hr-q-n { color: #9be08a; }
    #hrHud .hr-quest i { display: block; opacity: .75; font-size: 12px; }
    #hrHud .hr-rule { color: #ffc9b8; border-left: 3px solid #b8432f; padding-left: 7px; }
    @media (max-width: 900px) { #hrHud { right: auto; left: 50%; top: 4px; transform: translateX(-50%); flex-direction: row; flex-wrap: wrap; max-width: 96vw; padding: 5px 10px; font-size: 12px; } }
    #hrHud[hidden] { display: none; }
    #hrHud { position: fixed; }
    #hrHud .hr-fold { position: absolute; top: 4px; right: 6px; padding: 0 6px !important; font-size: 13px; line-height: 1.4; cursor: pointer; border: 0 !important; opacity: .75; }
    #hrHud .hr-fold:hover { opacity: 1; }
    #hrHud > div:first-of-type { padding-right: 18px; }
    #hrHud.folded { padding: 0; background: none; border: 0; box-shadow: none; }
    html body #hrHud button.hr-tab:not(#x) { display: flex; gap: 6px; align-items: center; padding: 6px 11px !important; border-radius: 999px !important; cursor: pointer; font: 13px/1.2 system-ui, sans-serif !important;
      background: rgba(20, 14, 6, .92) !important; color: #f3e7c9 !important; border: 1px solid #8a6d33 !important; box-shadow: 0 2px 10px rgba(0,0,0,.4) !important; white-space: nowrap; text-shadow: none !important; }
    html body #hrHud button.hr-tab:not(#x) b { color: #f6d77a; }
    html body #hrHud button.hr-fold:not(#x) { background: none !important; box-shadow: none !important; color: #f3e7c9 !important; text-shadow: none !important; }
    html body #hrHud button.hr-tab:not(#x):hover { border-color: #e9c25e !important; }
    #hrHud .hr-tab-q { padding: 0 6px; border-radius: 8px; background: rgba(212,167,58,.2); color: #f6d77a; font-weight: 700; font-size: 12px; }
    #hrHud .hr-tab-q.ok { background: rgba(111,191,90,.22); color: #9be08a; }
    #hrHud .hr-tab-more { opacity: .7; font-size: 11px; }
    #hrHud b { color: #f6d77a; }
    #hrHud button { font: 600 12px system-ui; padding: 3px 9px; border-radius: 10px; border: 1px solid #8a6d33; cursor: pointer; }
    #hrEntry { background: linear-gradient(#e9c25e, #b98b2c); color: #1b1308; font-weight: 700; }
    /* v0.162: glass panels over the act backdrop. */
    #hrOverlay h2 { text-shadow: 0 2px 12px rgba(0,0,0,.9); }
    #hrOverlay h3, #hrOverlay .hr-sub { text-shadow: 0 1px 6px rgba(0,0,0,.9); }
    #hrOverlay .hr-bar, #hrOverlay .hr-panel, #hrOverlay .hr-mapbox, #hrOverlay .hr-deck, #hrOverlay .hr-setup, #hrOverlay .hr-records {
      background: rgba(16,11,5,.72); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
      border: 1px solid rgba(214,172,84,.45); border-radius: 12px; box-shadow: 0 8px 28px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,230,160,.08); }
    #hrOverlay .hr-bar { position: sticky; top: 8px; z-index: 2; }
    #hrOverlay .hr-setup { padding: 14px 16px; }
    #hrOverlay .hr-deck { padding: 10px; }
    #hrOverlay .hr-records { display: inline-block; padding: 6px 12px; }
    #hrOverlay .hr-mapbox { padding: 14px 10px 10px; margin: 8px auto 0; max-width: 700px;
      background: radial-gradient(ellipse at center, rgba(70,52,22,.55), rgba(16,11,5,.8)); }
    #hrOverlay .hr-map .node.open:hover circle { filter: drop-shadow(0 0 8px #f6d77a); }
    #hrOverlay .hr-map { border-radius: 10px; box-shadow: 0 6px 30px rgba(0,0,0,.6), inset 0 0 0 1px rgba(214,172,84,.4); }
    #hrOverlay .hr-region-name { font: italic 700 15px Georgia, serif; fill: #fbf0d0; paint-order: stroke; stroke: #120c05; stroke-width: 4px; letter-spacing: .06em; opacity: .9; pointer-events: none; }
    #hrOverlay .hr-node-tag { font: 700 11px system-ui, sans-serif; fill: #fff3cf; paint-order: stroke; stroke: #120c05; stroke-width: 3.5px; pointer-events: none; }
    #hrOverlay .hr-score { margin: 12px auto; max-width: 420px; text-align: left; }
    #hrOverlay .hr-score h3 { margin: 0 0 6px; } #hrOverlay .hr-score h3 b { color: #f6d77a; font-size: 26px; }
    #hrOverlay .hr-score .hr-best { font: 700 13px system-ui; color: #1b1308; background: #f6d77a; padding: 2px 8px; border-radius: 10px; vertical-align: middle; }
    #hrOverlay .hr-score table, #hrOverlay .hr-history table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    #hrOverlay .hr-score td, #hrOverlay .hr-history td, #hrOverlay .hr-history th { padding: 3px 6px; border-bottom: 1px solid rgba(214,172,84,.18); }
    #hrOverlay .hr-score td:nth-child(n+2) { text-align: right; }
    #hrOverlay .hr-history { margin: 14px auto 0; max-width: 620px; text-align: left; } #hrOverlay .hr-history summary { cursor: pointer; color: #f6d77a; font-weight: 700; }
    #hrOverlay .hr-history th { text-align: left; color: #f6d77a; }
    #hrOverlay .hr-unlocked { margin: 12px auto; max-width: 560px; padding: 10px 14px; border-radius: 10px; border: 1px solid #f6d77a; background: rgba(90,66,20,.5); }
    #hrOverlay .hr-unlocked b { color: #f6d77a; }
    /* v0.186.8 the end of a run: VICTORY, the tallies counting up, highlights, achievements */
    #hrOverlay .hr-end { position: relative; overflow: hidden; }
    #hrOverlay .hr-vic { text-align: center; margin: 4px 0 10px; }
    #hrOverlay .hr-vic-word { font: 900 clamp(46px, 9vw, 92px)/1 Georgia, serif; letter-spacing: .06em; background: linear-gradient(#fff6c8, #f5c84a 55%, #b07818); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 0 18px rgba(255,200,90,.55)) drop-shadow(0 3px 0 rgba(30,15,0,.9)); animation: hrVicIn .7s cubic-bezier(.2,1.6,.4,1) both; }
    #hrOverlay .hr-vic-sub { font: 700 13px/1.5 system-ui; letter-spacing: .16em; text-wrap: balance; color: #f0dfb4; text-transform: uppercase; margin-top: 6px; animation: hrFade .6s .5s both; }
    #hrOverlay .hr-vic-lore { margin: 6px 0 0 !important; font: italic 16px/1.45 Georgia, serif; color: #f6e9cb; text-wrap: balance; }
    #hrOverlay .hr-end .hr-scene { margin-top: 14px; border-radius: 0; }
    #hrOverlay .hr-end.lost .hr-vic-word { background: linear-gradient(#e8ddd0, #9a8a78); -webkit-background-clip: text; background-clip: text; filter: none; animation-duration: .9s; }
    @keyframes hrVicIn { from { transform: scale(2.4); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes hrFade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @keyframes hrPop { 0% { opacity: 0; transform: scale(.4) rotate(-8deg); } 70% { transform: scale(1.12); } 100% { opacity: 1; transform: none; } }
    @keyframes hrFall { from { transform: translateY(-40px) rotate(0); opacity: .95; } 70% { opacity: .95; } to { transform: translateY(110vh) rotate(720deg); opacity: 0; } }
    #hrOverlay .hr-confetti { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 3; }
    #hrOverlay .hr-confetti i { position: absolute; top: -20px; width: 7px; height: 12px; border-radius: 50%; animation: hrFall linear both; opacity: 0; }
    #hrOverlay .hr-hl { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px; margin: 12px auto; max-width: 640px; }
    #hrOverlay .hr-hl > div { background: rgba(20,14,6,.78); border: 1px solid rgba(214,172,84,.4); border-radius: 10px; padding: 8px 6px; animation: hrFade .45s both; }
    #hrOverlay .hr-hl b { display: block; font: 800 22px Georgia, serif; color: #f6d77a; }
    #hrOverlay .hr-hl small { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; opacity: .75; }
    #hrOverlay .hr-hl .hr-hl-card { grid-column: span 2; display: flex; gap: 8px; align-items: center; text-align: left; }
    #hrOverlay .hr-hl .hr-hl-card img { width: 46px; height: 60px; object-fit: cover; border-radius: 6px; }
    #hrOverlay .hr-hl .hr-hl-card b { font-size: 15px; }
    #hrOverlay .hr-score tr.hr-sc-row { opacity: 1; } #hrOverlay .hr-anim .hr-score tr.hr-sc-row { opacity: 0; }
    #hrOverlay .hr-score tr.hr-sc-row.on { opacity: 1; animation: hrFade .3s both; }
    #hrOverlay .hr-newach { margin: 12px auto; max-width: 640px; }
    #hrOverlay .hr-newach h3 { margin: 0 0 6px; color: #f6d77a; }
    #hrOverlay .hr-ach-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; text-align: left; }
    #hrOverlay .hr-ach { display: grid; grid-template-columns: 34px 1fr; column-gap: 8px; align-items: center; padding: 7px 9px; border-radius: 10px; border: 1px solid rgba(214,172,84,.45); background: rgba(40,28,8,.8); }
    #hrOverlay .hr-ach .hr-ach-i { grid-row: span 2; font-size: 26px; text-align: center; }
    #hrOverlay .hr-ach b { font-size: 13px; color: #f6d77a; } #hrOverlay .hr-ach small { font-size: 11px; opacity: .8; }
    #hrOverlay .hr-ach.locked { opacity: .45; filter: grayscale(1); }
    #hrOverlay .hr-newach .hr-ach { border-color: #f6d77a; box-shadow: 0 0 16px rgba(246,215,122,.35); animation: hrPop .5s both; }
    #hrOverlay .hr-anim .hr-newach .hr-ach, #hrOverlay .hr-anim .hr-late { visibility: hidden; }
    #hrOverlay .hr-newach .hr-ach.on, #hrOverlay .hr-late.on { visibility: visible; }
    #hrOverlay .hr-history tr.locked { opacity: .6; } #hrOverlay .hr-history td small { opacity: .6; text-transform: uppercase; font-size: 10px; letter-spacing: .05em; }
    #hrOverlay .hr-col-tabs { justify-content: center; flex-wrap: wrap; }
    #hrOverlay .hr-col-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; text-align: left; }
    #hrOverlay .hr-col-card { border-radius: 10px; overflow: hidden; background: rgba(20,14,6,.85); border: 1px solid rgba(214,172,84,.45); font-size: 12px; }
    #hrOverlay .hr-col-card img, #hrOverlay .hr-col-q { display: block; width: 100%; aspect-ratio: 3 / 4; object-fit: cover; background: #1c1409; }
    #hrOverlay .hr-col-q { display: grid; place-items: center; font: 700 34px Georgia, serif; color: rgba(214,172,84,.35); }
    #hrOverlay .hr-col-card b { display: block; padding: 5px 7px 0; font-size: 12px; line-height: 1.25; }
    #hrOverlay .hr-col-card small { display: block; padding: 0 7px 6px; opacity: .65; }
    #hrOverlay .hr-col-card.unseen { opacity: .55; border-style: dashed; }
    #hrOverlay .hr-mate { padding: 2px 10px; border-radius: 12px; background: rgba(88,194,125,.16); border: 1px solid rgba(88,194,125,.5); }
    #hrOverlay .hr-mate .hr-off { color: #ffb3a0; }
    #hrOverlay .hr-roomcode { font: 700 22px/1 ui-monospace, monospace; letter-spacing: 4px; padding: 4px 12px; border-radius: 8px; background: rgba(0,0,0,.45); color: #f6d77a; user-select: all; }
    #hrOverlay .hr-coop { margin-top: 14px; }
    #hrOverlay .hr-vote { margin: 0 0 12px; padding: 8px 12px; border-radius: 8px; border: 1px solid #6b5426; background: rgba(0,0,0,.4); }
    #hrOverlay .hr-vote.go { border-color: #f6d77a; background: rgba(90,70,20,.55); }
    #hrOverlay .hr-map .node.voted-me > circle:first-of-type { stroke: #5ca8ff; stroke-width: 5; }
    #hrOverlay .hr-map .node.voted-mate > circle:first-of-type { stroke: #58c27d; stroke-width: 5; stroke-dasharray: 6 4; }
    #hrOverlay .hr-map .node.voted-me.voted-mate > circle:first-of-type { stroke: #f6d77a; stroke-dasharray: none; }
    #hrOverlay .hr-map .node.going > circle:first-of-type { stroke: #f6d77a; stroke-width: 7; }
    #hrOverlay button.hr-voted { border-color: #5ca8ff; box-shadow: 0 0 0 2px rgba(92,168,255,.4); }
    #hrOverlay .hr-code { margin: 14px 0 0; font-size: 13.5px; } #hrOverlay .hr-code code { padding: 2px 8px; border-radius: 6px; background: rgba(0,0,0,.4); color: #f6d77a; user-select: all; }
    #hrOverlay .hr-code button { padding: 3px 10px; margin-left: 4px; }
    #hrOverlay #hrCodeInput { flex: 1; min-width: 220px; padding: 8px 10px; border-radius: 8px; border: 1px solid #8a6d33; background: rgba(0,0,0,.35); color: #f3e7c9; font: 14px ui-monospace, monospace; }
    #hrOverlay .hr-daily { display: flex; gap: 14px; align-items: center; max-width: 620px; margin: 18px auto 0; padding: 12px 14px; text-align: left; border-radius: 12px; border: 1px solid rgba(246,215,122,.5); background: rgba(60,44,16,.55); }
    #hrOverlay .hr-daily img { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; object-position: 50% 20%; border: 2px solid #f6d77a; flex: none; }
    #hrOverlay .hr-daily p { margin: 4px 0 8px; font-size: 13.5px; }
    #hrOverlay .hr-regions { display: grid; gap: 6px; margin-top: 10px; text-align: left; font-size: 13px; }
    #hrOverlay .hr-regions > div { display: flex; align-items: center; gap: 8px; }
    #hrOverlay .hr-regions i { flex: none; width: 30px; height: 20px; border-radius: 4px; background-size: cover; border: 1px solid rgba(214,172,84,.5); }
    #hrOverlay .hr-regions b { color: #f6d77a; white-space: nowrap; }
    #hrOverlay .hr-regions .hr-regions-tip { opacity: .75; font-style: italic; }
    #hrOverlay .hr-hp i { display: inline-block; vertical-align: middle; width: 70px; height: 7px; margin-left: 6px; border-radius: 4px; background: rgba(255,255,255,.15); overflow: hidden; }
    #hrOverlay .hr-hp i i { display: block; height: 100%; margin: 0; border-radius: 4px; background: linear-gradient(90deg, #b8322a, #e9c25e); }
    #hrOverlay .hr-card { box-shadow: 0 6px 20px rgba(0,0,0,.6); transition: transform .15s, border-color .15s, box-shadow .15s; }
    #hrOverlay .hr-card:hover:not(:disabled) { box-shadow: 0 10px 28px rgba(0,0,0,.7), 0 0 0 1px #f6d77a; }
    #hrOverlay .hr-hero { box-shadow: 0 8px 28px rgba(0,0,0,.55); }
    #hrOverlay .hr-hero h2 { font-size: 40px; }
    #hrOverlay .hr-leaders { gap: 14px; }
    #hrOverlay .hr-leader { width: 170px; transition: transform .15s, border-color .15s; box-shadow: 0 6px 20px rgba(0,0,0,.55); }
    #hrOverlay .hr-leader:hover { transform: translateY(-3px); }
    #hrOverlay .hr-leader.on { box-shadow: 0 0 0 1px #f6d77a, 0 0 22px rgba(246,215,122,.35); }
    #hrOverlay button:not(.ghost):not(.hr-chip):not(.hr-card):not(.hr-leader) { background-image: linear-gradient(#f3d27a, #c99a3a) !important; box-shadow: 0 3px 10px rgba(0,0,0,.45) !important; }
    #hrOverlay button.ghost { background-color: rgba(16,11,5,.6) !important; }
    #hrOverlay button.ghost:hover:not(:disabled) { border-color: #f6d77a; }

    #boardSvg polygon.hex.hr-mark { stroke: #f6d77a !important; stroke-width: 4px !important; }
  `;
  document.head.appendChild(style);

  let overlay = null;
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "hrOverlay";
    overlay.hidden = true;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", onClick);
    overlay.addEventListener("input", onInput);
    return overlay;
  }
  function showOverlay() { ensureOverlay().hidden = false; }
  function hideOverlay() { ensureOverlay().hidden = true; }

  // v0.167 card collection: every card a run shows you (draft, rewards, events, the merchant)
  // is marked as seen, for good.
  let seenDirty = false;
  function markSeen(id) {
    if (!id || !playable(CARD_DB[id])) return;
    profile.seen = profile.seen || {};
    if (profile.seen[id]) return;
    profile.seen[id] = 1;
    if (!seenDirty) { seenDirty = true; setTimeout(() => { seenDirty = false; saveProfile(); }, 400); }
  }
  function cardHtml(id, attrs, extra = "", ench = null) {
    const c = CARD_DB[id];
    if (!c) return "";
    markSeen(id);
    let art = "";
    try { art = window.CornArtLookup?.painting(id, c) || c.artOnlySrc || ""; } catch {}
    const stats = c.type === "Unit" ? ` · ${c.attack}/${c.health}${c.range > 1 ? ` · Range ${c.range}` : ""}` : "";
    const saga = isSaga(c) ? " · Saga" : "";
    const enchLine = ench ? `<div class="hr-ench">✦ ${esc(enchantName(ench))}: ${esc(enchantText(ench))}</div>` : "";
    return `<button type="button" class="hr-card" data-rar-card="${esc(id)}" ${attrs}>
      ${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}
      <div class="hr-c-body"><div class="hr-c-name"><span>${esc(c.name)}</span><span class="hr-c-cost">${esc(c.cost ?? 0)}</span></div>
      <div class="hr-c-type">${esc(c.faction)} ${esc(c.type)}${stats}${saga}</div>
      <div class="hr-c-text">${esc(c.text || "")}</div>${enchLine}${extra}</div></button>`;
  }
  // v0.173.0: look before you pick. Tapping a card in the draft, a card reward or the Merchant
  // shows it in full in a preview; "Add to deck" (or tapping it again) takes it.
  let pick = null; // { key, id, kind, value }
  const KW_NAMES = { FirstStrike: "First Strike", AuraShield: "Aura: Shield", SlayerHeal: "Slayer: Heal" };
  function kwLine(k) {
    let t = "";
    try { if (typeof v062KeywordText === "function") t = v062KeywordText(k); } catch {}
    if (!t || t === "Keyword / ability.") t = window.KEYWORD_DB?.[k]?.text || "";
    return t ? `<li><b>${esc(KW_NAMES[k] || k.replace(/([a-z])([A-Z])/g, "$1 $2"))}:</b> ${esc(t)}</li>` : "";
  }
  function pickOf(btn) {
    const d = btn.dataset;
    if (d.hrDraft) return { key: `draft:${d.hrDraft}`, id: d.hrDraft, kind: "draft", value: d.hrDraft };
    if (d.hrReward) return { key: `reward:${d.hrReward}`, id: d.hrReward, kind: "reward", value: d.hrReward };
    if (d.hrView !== undefined && run) { const i = Number(d.hrView), id = run.deck[i]; return id ? { key: `view:${i}`, id, kind: "view", value: i, ench: run.ench[i] } : null; }
    // v0.177: picking a card from your deck (remove, Mill, copy) and the card for an Enchant also
    // preview first: they can't be undone.
    if (d.hrPick !== undefined && run?.picking) {
      const i = Number(d.hrPick), id = run.deck[i];
      return id ? { key: `pick:${i}`, id, kind: "pick", value: i, mode: run.picking.mode, price: run.picking.price, ench: run.ench[i] } : null;
    }
    if (d.hrEnchantCard !== undefined && run?.enchanting?.chosen) {
      const i = Number(d.hrEnchantCard), id = run.deck[i];
      return id ? { key: `ench:${i}`, id, kind: "enchant", value: i, key2: run.enchanting.chosen } : null;
    }
    if (d.hrBuy?.startsWith("card:")) {
      const i = Number(d.hrBuy.slice(5));
      const item = run?.shop?.cards?.[i];
      return item ? { key: `buy:${i}`, id: item.id, kind: "buy", value: i, price: item.price } : null;
    }
    return null;
  }
  function previewHtml(p) {
    const c = CARD_DB[p.id];
    if (!c) return "";
    let art = "";
    try { art = window.CornArtLookup?.painting(p.id, c) || c.artOnlySrc || ""; } catch {}
    const stats = c.type === "Unit" ? `<div class="hr-pv-stats"><span><b>${esc(c.attack)}</b> Attack</span><span><b>${esc(c.health)}</b> Health</span><span><b>${esc(c.move ?? 1)}</b> Move</span>${(c.range || 1) > 1 ? `<span><b>${esc(c.range)}</b> Range</span>` : ""}</div>` : "";
    // v0.180: the shared keyword inspector (keywords the card carries and those its text names).
    const kws = window.CornTileLanguage?.keywordRows ? window.CornTileLanguage.keywordRows(c) : Object.keys(c.keywords || {}).filter((k) => c.keywords[k]).map(kwLine).join("");
    const have = copies(run.deck, p.id);
    const label = p.kind === "buy" ? `Buy for ${p.price} Kernels`
      : p.kind === "enchant" ? `Enchant it: ${enchantName(p.key2)}`
      : p.kind === "pick" ? ({ remove: p.price ? `Remove it for ${p.price} Kernels` : "Remove it from your deck", transform: "Mill it", copy: "Copy it" }[p.mode] || "Choose it")
      : "Add to deck";
    const pickNote = p.kind === "enchant" ? `<div class="hr-ench">✦ ${esc(enchantName(p.key2))}: ${esc(enchantText(p.key2))}</div>`
      : p.kind === "pick" && p.mode === "transform" ? `<div class="hr-pv-have">Mill swaps it for a random ${esc(run.faction)} card costing ${Math.min(7, costOf(p.id) + 1)}.</div>`
      : (p.kind === "pick" || p.kind === "view") && p.ench ? `<div class="hr-ench">✦ ${esc(enchantName(p.ench))}: ${esc(enchantText(p.ench))}</div>` : "";
    return `<section class="hr-preview" data-rar-card="${esc(p.id)}" aria-label="Selected card">
      ${art ? (window.CornLeaderVideo?.card?.(p.id) ? `<video src="${esc(window.CornLeaderVideo.card(p.id))}" poster="${esc(art)}" autoplay muted loop playsinline></video>` : `<img src="${esc(art)}" alt="">`) : ""}
      <div class="hr-pv-body">
        <div class="hr-c-name"><span>${esc(c.name)}</span><span class="hr-c-cost">${esc(c.cost ?? 0)}</span></div>
        <div class="hr-c-type">${esc(c.faction)} ${esc(c.type)}${isSaga(c) ? " · Saga" : ""}${window.CornRarity ? ` · <span class="rar-label ${window.CornRarity.of(p.id)}">${esc(window.CornRarity.name(p.id))}</span>` : ""}</div>
        ${stats}
        <div class="hr-pv-text">${esc(c.text || "")}</div>
        ${kws ? `<ul class="hr-pv-kws">${kws}</ul>` : ""}
        ${c.flavour ? `<div class="hr-pv-flavour">“${esc(c.flavour)}”</div>` : ""}
        ${pickNote}
        <div class="hr-pv-have">${have ? `You have ${have} in your deck${have >= MAX_COPIES ? " (the most you can have)" : ""}.` : "Not in your deck yet."} Your deck: ${run.deck.length} cards.</div>
      </div>
      <div class="hr-pv-actions">${p.kind === "view" ? `<button type="button" class="ghost hr-pv-back" style="flex:1">Close</button>` : `<button type="button" class="hr-pv-confirm">${esc(label)}</button><button type="button" class="ghost hr-pv-back">Back</button>`}</div>
    </section>`;
  }
  function selectPick(btn) {
    const p = pickOf(btn);
    if (!p) return;
    pick = p;
    const el = ensureOverlay();
    el.querySelectorAll(".hr-selected").forEach((b) => b.classList.remove("hr-selected"));
    btn.classList.add("hr-selected");
    el.querySelector(".hr-preview")?.remove();
    el.insertAdjacentHTML("beforeend", previewHtml(p));
    el.classList.add("hr-pv-open");
    (el.querySelector(".hr-pv-confirm") || el.querySelector(".hr-pv-back"))?.focus({ preventScroll: true });
  }
  function clearPick() {
    pick = null;
    const el = overlay;
    if (!el) return;
    el.querySelectorAll(".hr-selected").forEach((b) => b.classList.remove("hr-selected"));
    el.querySelector(".hr-preview")?.remove();
    el.classList.remove("hr-pv-open");
  }
  function confirmPick() {
    const p = pick;
    clearPick();
    if (!p || !run) return;
    if (p.kind === "view") return;
    if (p.kind === "draft") return draftPick(p.value);
    if (p.kind === "reward") { run.shownUnlocks = [...(run.newUnlocks || [])]; return claimReward(p.value); }
    if (p.kind === "buy") return buy("card", p.value);
    if (p.kind === "pick") return pickCard(p.value);
    if (p.kind === "enchant") return applyEnchant(p.value);
  }
  document.addEventListener("keydown", (e) => {
    if (!pick && e.key === "Escape" && overlay && !overlay.hidden && overlay.querySelector(".hr-deckview")) { e.preventDefault(); closeDeckView(); return; }
    if (!pick || !overlay || overlay.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); clearPick(); }
    else if (e.key === "Enter" && !e.target.closest?.(".hr-pv-back")) { e.preventDefault(); confirmPick(); }
  });

  // The deck, one chip per card and Enchant (copies grouped). `pick(index)` makes chips clickable.
  function deckChips(clickable, filter = () => true) {
    const groups = new Map();
    run.deck.forEach((id, i) => {
      if (!filter(i)) return;
      const k = `${id}|${run.ench[i] || ""}`;
      if (!groups.has(k)) groups.set(k, { id, ench: run.ench[i], idx: [] });
      groups.get(k).idx.push(i);
    });
    const sorted = [...groups.values()].sort((a, b) => costOf(a.id) - costOf(b.id) || String(CARD_DB[a.id]?.name).localeCompare(CARD_DB[b.id]?.name));
    if (!sorted.length) return `<p class="hr-sub">No card in your deck fits.</p>`;
    return `<div class="hr-deck">${sorted.map((g) => {
      const c = CARD_DB[g.id];
      const label = `${esc(c?.cost ?? "")} · ${esc(c?.name || g.id)}${g.ench ? ` <span class="hr-ench">✦ ${esc(enchantName(g.ench))}</span>` : ""}${g.idx.length > 1 ? ` ×${g.idx.length}` : ""}`;
      const title = esc(`${c?.text || ""}${g.ench ? ` ✦ ${enchantName(g.ench)}: ${enchantText(g.ench)}` : ""}`);
      return clickable ? `<button type="button" class="hr-chip" title="${title}" data-hr-pick="${g.idx[0]}">${label}</button>` : `<button type="button" class="hr-chip" title="${title}" data-hr-view="${g.idx[0]}">${label}</button>`;
    }).join("")}</div>`;
  }
  // v0.186.4: "View deck": the whole deck as cards (copies grouped); click one for the full preview.
  function deckViewHtml() {
    const groups = new Map();
    run.deck.forEach((id, i) => { const k = `${id}|${run.ench[i] || ""}`; if (!groups.has(k)) groups.set(k, { id, ench: run.ench[i], idx: [] }); groups.get(k).idx.push(i); });
    const sorted = [...groups.values()].sort((a, b) => costOf(a.id) - costOf(b.id) || String(CARD_DB[a.id]?.name).localeCompare(CARD_DB[b.id]?.name));
    const units = run.deck.filter((id) => CARD_DB[id]?.type === "Unit").length;
    return `<div class="hr-deckview" role="dialog" aria-label="Your deck">
      <div class="hr-dv-head"><h3>Your deck: ${run.deck.length} cards</h3><span class="hr-sub">${units} Units · ${run.deck.length - units} Spells and others</span><button type="button" class="ghost hr-dv-close">Close</button></div>
      <div class="hr-cards hr-dv-cards">${sorted.map((g) => cardHtml(g.id, `data-hr-view="${g.idx[0]}"`, g.idx.length > 1 ? `<span class="hr-dv-count">×${g.idx.length}</span>` : "", g.ench)).join("")}</div>
    </div>`;
  }
  function openDeckView() {
    const el = ensureOverlay();
    el.querySelector(".hr-deckview")?.remove();
    el.insertAdjacentHTML("beforeend", deckViewHtml());
  }
  function closeDeckView() { clearPick(); overlay?.querySelector(".hr-deckview")?.remove(); }
  function statusBar() {
    const L = LEADER_DB[run.leader];
    return `<div class="hr-bar"><span><b>${esc(L?.name || run.leader)}</b> · ${esc(run.faction)}</span>
      <span class="hr-hp">Health <b>${run.hp}/${run.maxHp}</b><i><i style="width:${Math.round(100 * run.hp / Math.max(1, run.maxHp))}%"></i></i></span><span>Kernels <b>${run.kernels}</b></span><span>Act <b>${run.act}/${run.acts}</b></span>
      <span>Deck <b>${run.deck.length}</b></span>${run.blessing && BLESSINGS[run.blessing] ? `<span title="${esc(BLESSINGS[run.blessing].text)}">Blessing <b>${esc(BLESSINGS[run.blessing].name)}</b>${run.favour ? ` +${run.favour}` : ""}</span>` : ""}${run.blessing && questNow() && ["map", "road", "reward", "camp", "event", "shop", "pick", "enchant", "oath"].includes(run.screen) ? `<span title="${esc(questNow().text)}">Quest <b>${questNow().done ? "done ✓" : questNow().act ? `${Math.min(questNow().n, questNow().goal)}/${questNow().goal}` : "open"}</b></span>` : ""}<span>Board ${SIZES[run.radius]}</span><span>${LEVELS[run.level]} bot${run.heat ? ` · Mask Heat ${run.heat}` : ""}</span>
      <span>Fights won <b>${run.stats.fights}</b></span>${run.oaths.length ? `<span>Oaths: ${run.oaths.map((k) => `<b title="${esc(oathText(k))}">${esc(OATHS[k].name)}</b>`).join(", ")}</span>` : ""}${mateChip()}</div>`;
  }

  // Setup screen state (not saved until the run starts).
  const setupState = { faction: "Humanum", leader: null, radius: 4, acts: 2, perAct: 5, level: "normal", heat: 0 };
  function leadersFor(faction) { return activeLeaders(faction); }
  let collectionOpen = null; // null, or the faction shown
  function collectionCount() {
    const all = FACTIONS.flatMap((f) => factionCards(f));
    const seen = all.filter((c) => profile.seen?.[c.id]).length;
    return { seen, total: all.length };
  }
  function viewCollection() {
    const f = collectionOpen;
    const cards = factionCards(f).sort((a, b) => (Number(a.cost) || 0) - (Number(b.cost) || 0) || String(a.name).localeCompare(b.name));
    const seenHere = cards.filter((c) => profile.seen?.[c.id]).length;
    const { seen, total } = collectionCount();
    const tile = (c) => {
      if (!profile.seen?.[c.id]) return `<div class="hr-col-card unseen"><div class="hr-col-q">?</div><b>${esc(c.cost ?? 0)} · ???</b><small>${esc(c.type)}</small></div>`;
      let art = "";
      try { art = window.CornArtLookup?.painting(c.id, c) || ""; } catch {}
      return `<div class="hr-col-card" title="${esc(c.text || "")}">${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : `<div class="hr-col-q"></div>`}<b>${esc(c.cost ?? 0)} · ${esc(c.name)}</b><small>${esc(c.type)}${c.type === "Unit" ? ` ${esc(c.attack)}/${esc(c.health)}` : ""}</small></div>`;
    };
    return `<div class="hr-wrap"><div class="hr-panel" style="max-width:1100px"><h2>Card collection</h2>
      <p class="hr-sub">Every card a Harvest Run shows you is added here. You've seen <b>${seen}</b> of ${total}. Hover a card for its text.</p>
      <div class="hr-row hr-col-tabs">${FACTIONS.map((x) => { const all = factionCards(x); const n = all.filter((c) => profile.seen?.[c.id]).length; return `<button type="button" class="${x === f ? "" : "ghost"}" data-hr-col="${x}">${esc(x)} ${n}/${all.length}</button>`; }).join("")}</div>
      <h3>${esc(f)}: ${seenHere} of ${cards.length}</h3>
      <div class="hr-col-grid">${cards.map(tile).join("")}</div>
      <div class="hr-row" style="margin-top:18px"><button type="button" class="ghost" data-hr-col="close">Back</button></div></div></div>`;
  }
  function viewSetup() {
    if (collectionOpen) return viewCollection();
    const s = setupState;
    s.heat = Math.min(s.heat, profile.heat);
    const leaders = leadersFor(s.faction);
    if (!leaders.some((l) => l.id === s.leader)) s.leader = leaders[0]?.id || null;
    // About 70% of stops are fights; a fight is ~4 / 5 / 6.5 minutes by board size, plus the Boss.
    const perFight = s.radius === 3 ? 4 : s.radius === 4 ? 5 : 6.5;
    const minutes = Math.round(s.acts * ((s.perAct * 0.7 + 1.5) * perFight + 2));
    const guest = lobby?.role === "guest";
    const inLobby = !!lobby?.role;
    return `<div class="hr-wrap"><div class="hr-hero" style="--hr-bg:url('${SCENE("hr_scene_title")}')"><h2>Harvest Run</h2></div>
      <p class="hr-sub">A run of short fights against the bot. Draft a small deck, choose your path, earn Kernels, Enchant your cards and keep your Leader alive: wounds carry from fight to fight. Every run ends against the Harvest Mother.</p>
      <div class="hr-setup">
        <label>Faction<select data-hr-set="faction">${FACTIONS.map((f) => `<option ${f === s.faction ? "selected" : ""}>${f}</option>`).join("")}</select></label>
        ${guest ? "" : `<label>Difficulty<select data-hr-set="level">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}" ${k === s.level ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Board size <output>${SIZES[s.radius]} (radius ${s.radius})</output><input type="range" min="3" max="5" step="1" value="${s.radius}" data-hr-set="radius"></label>
        <label>Run length <output>${plural(s.acts, "act")}</output><input type="range" min="1" max="3" step="1" value="${s.acts}" data-hr-set="acts"></label>
        <label>Stops per act <output>${s.perAct} before the Camp and Boss</output><input type="range" min="4" max="6" step="1" value="${s.perAct}" data-hr-set="perAct"></label>
        ${profile.heat && !inLobby ? `<label>Mask Heat <output>${esc(HEAT_TEXT[s.heat])}</output><input type="range" min="0" max="${profile.heat}" step="1" value="${s.heat}" data-hr-set="heat"></label>` : ""}
        ${!inLobby && UNLOCKS.some((u) => u.kind === "Starting bonus" && u.need(profile)) ? `<label>Starting bonus<select data-hr-set="bonus"><option value="">None</option>${UNLOCKS.filter((u) => u.kind === "Starting bonus" && u.need(profile)).map((u) => `<option value="${u.id}" ${s.bonus === u.id ? "selected" : ""}>${esc(u.name)}: ${esc(u.text)}</option>`).join("")}</select></label>` : ""}
        <label>Estimated length <output>about ${minutes} minutes</output></label>`}
      </div>
      <h3>Leader</h3>
      <div class="hr-leaders">${leaders.map((l) => {
        let art = "";
        try { art = window.CornArtLookup?.painting(l.id, l) || ""; } catch {}
        return `<button type="button" class="hr-leader ${l.id === s.leader ? "on" : ""}" data-hr-leader="${esc(l.id)}">${art ? `<img src="${esc(art)}" alt="">` : ""}${esc(l.name)}<br><small>Health ${esc(l.health ?? 12)}</small></button>`;
      }).join("")}</div>
      ${(() => {
        // v0.189.7: what the chosen Leader does, with every keyword explained.
        const L = LEADER_DB[s.leader];
        if (!L) return "";
        let rows = "";
        try { rows = window.CornTileLanguage?.keywordRows?.({ ...L, keywords: L.keywords || {}, text: L.text || "" }) || ""; } catch {}
        return `<div class="hr-leader-about"><p class="hr-c-text">${esc(L.text || "")}</p>${rows ? `<ul class="hr-pv-kws">${rows}</ul>` : ""}</div>`;
      })()}
      ${inLobby ? `<div style="margin-top:20px">${coopSetupHtml()}</div>` : `<div class="hr-row" style="margin-top:20px"><button type="button" data-hr-go="begin">Begin the run</button><button type="button" class="ghost" data-hr-go="close">Main menu</button></div>
      ${coopSetupHtml()}
      ${dailyHtml()}`}
      <div class="hr-row" style="justify-content:center;margin-top:14px"><button type="button" class="ghost" data-hr-col="${esc(setupState.faction)}">Card collection: ${collectionCount().seen} of ${collectionCount().total} seen</button></div>
      <details class="hr-history"><summary>Play a friend's run</summary><p class="hr-sub">Enter the run code from their map or end screen.</p>
        <div class="hr-row"><input type="text" id="hrCodeInput" placeholder="e.g. 7kq2zd.dune_sehkara.2540.n" spellcheck="false" autocomplete="off"><button type="button" data-hr-go="code">Play this run</button></div><p class="hr-sub" id="hrCodeError" hidden>That code doesn't look right.</p></details>
      ${unlocksHtml()}
      ${achHtml()}
      ${historyHtml()}
      <div class="hr-records">${profile.bestScore ? `Best score ${profile.bestScore} · ` : ""}Runs started ${profile.runs} · runs won ${profile.wins} · best: ${plural(profile.bestAct, "act")} cleared${profile.heat ? ` · Mask Heat unlocked: ${profile.heat} of ${MAX_HEAT}` : " · Win a run of 2 or more acts to crack the first Mask (Mask Heat)"}.</div>
    </div>`;
  }
  function viewDraft() {
    return `<div class="hr-wrap">${statusBar()}<h2>Starting draft</h2>
      <p class="hr-sub">Pick ${run.draft.pick + 1} of ${DRAFT_PICKS}. You start with a ${BASE_DECK}-card base deck; these picks go on top. Cards come from ${esc(LEADER_DB[run.leader]?.name)}'s deck${run.draft.pick < 6 ? "; the first six picks cost 3 or less" : ""}. Tap a card to look at it, then add it.</p>
      <div class="hr-cards">${run.draft.offer.map((id) => cardHtml(id, `data-hr-draft="${esc(id)}"`)).join("")}</div>
      ${run.deck.length ? `<div class="hr-dv-row"><h3>Your deck so far (${run.deck.length})</h3><button type="button" class="ghost hr-dv-open">View deck</button></div><p class="hr-sub" style="margin:0 0 6px">Click a card to see it in full.</p>${deckChips(false)}` : ""}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="abandon">Abandon run</button></div></div>`;
  }
  const ICON = { fight: "⚔", elite: "☠", camp: "🔥", event: "?", boss: "♛", merchant: "⚖" };
  const COLOR = { fight: "#7a5a2a", elite: "#8b2a2a", camp: "#2f6b3a", event: "#3c4f8a", boss: "#6b2a7a", merchant: "#8a7322" };
  function stopLabel(s) {
    const where = REGIONS[s.region] ? ` · ${REGIONS[s.region].name}` : "";
    if (s.type === "fight") return `Fight: ${OBJECTIVES[s.objective]?.name || "Rout"} vs ${s.enemy}${where}`;
    if (s.type === "elite") return `Elite: ${OBJECTIVES[s.objective]?.name || "Rout"} vs ${s.enemy}${where}${ELITE_RULES[s.rule] ? ` · ${ELITE_RULES[s.rule].icon} ${ELITE_RULES[s.rule].name}: ${ELITE_RULES[s.rule].text}` : ""}`;
    if (s.type === "boss") return `Boss: ${BOSSES[s.boss]?.name || "?"}${where}`;
    if (s.type === "boss") return `Boss: ${BOSSES[s.boss]?.name || "?"}`;
    if (s.type === "camp") return "Camp";
    if (s.type === "merchant") return "Merchant";
    return "Event";
  }
  // The part of the W×H box nearer to `seed` than to any other seed (a Voronoi cell), as points.
  function regionPolygon(seed, seeds, W, H) {
    let poly = [[0, 0], [W, 0], [W, H], [0, H]];
    for (const o of seeds) {
      if (o === seed) continue;
      // Keep points p with |p-seed|² <= |p-o|²: a half-plane a·p <= c.
      const ax = 2 * (o.px - seed.px), ay = 2 * (o.py - seed.py);
      const c = o.px ** 2 + o.py ** 2 - seed.px ** 2 - seed.py ** 2;
      const inside = (p) => ax * p[0] + ay * p[1] <= c;
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ia = inside(a), ib = inside(b);
        if (ia) out.push(a);
        if (ia !== ib) {
          const t = (c - ax * a[0] - ay * a[1]) / (ax * (b[0] - a[0]) + ay * (b[1] - a[1]));
          out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        }
      }
      poly = out;
    }
    return poly.map((p) => p.map((v) => Math.round(v)).join(",")).join(" ");
  }
  function coopMapLine(rows) {
    const c = run.coop;
    const name = (v) => (v ? esc(stopLabel(rows[v.row]?.[v.col] || {})) : "");
    if (c.going) {
      const g = c.going, mine = g.votes?.[ME()], theirs = g.votes?.[MATE()];
      return `<div class="hr-vote go">${g.flip ? `You picked <b>${name(mine)}</b>, ${esc(mateName())} picked <b>${name(theirs)}</b>. A coin flip sends you to <b>${name(g)}</b>.` : `You both picked <b>${name(g)}</b>.`} Setting off…</div>`;
    }
    const mine = c.votes?.[ME()], theirs = c.votes?.[MATE()];
    const m = c.mate;
    const mateText = theirs ? `${esc(mateName())} votes <b>${name(theirs)}</b>.` : m && m.screen !== "map" ? `${esc(mateName())} is ${esc(SCREEN_TEXT[m.screen] || m.screen)}; their vote comes when they're back on the map.` : `${esc(mateName())} is still choosing.`;
    return `<div class="hr-vote">${mine ? `Your vote: <b>${name(mine)}</b> (tap another stop to change it).` : "Tap a stop to vote for it."} ${mateText}</div>`;
  }
  function viewMap() {
    const rows = actRows();
    const W = 640, rowH = 74, H = rows.length * rowH + 30;
    const pos = (i, j) => ({ x: ((j + 0.5) / rows[i].length) * W, y: H - 30 - i * rowH });
    // Painted regions: the same centres the stops were given (y 0 = first row, at the bottom).
    const seeds = regionSeeds(run.act).map((sd) => ({ ...sd, px: sd.x * W, py: (H - 30) - sd.y * (rows.length - 1) * rowH }));
    // A region's name goes where it is clearest: inside its region, as far from stops and roads as possible.
    const stopsXY = rows.flatMap((row, i) => row.map((_, j) => pos(i, j)));
    const labelSpot = (sd) => {
      let best = { x: sd.px, y: sd.py, d: -1 };
      for (let gx = 50; gx <= W - 50; gx += 18) for (let gy = 16; gy <= H - 10; gy += 12) {
        const near = seeds.reduce((b, o) => ((o.px - gx) ** 2 + (o.py - gy) ** 2 < (b.px - gx) ** 2 + (b.py - gy) ** 2 ? o : b), seeds[0]);
        if (near !== sd) continue;
        const d = Math.min(...stopsXY.map((p) => Math.hypot((p.x - gx) / 1.6, p.y - gy))) - 0.08 * Math.hypot(gx - sd.px, gy - sd.py);
        if (d > best.d) best = { x: gx, y: gy, d };
      }
      return best;
    };
    const present = [...new Set(rows.flat().map((st) => st.region).filter(Boolean))];
    const defs = `<defs>
      ${Object.entries(REGIONS).map(([id, g]) => `<pattern id="hrTex_${id}" patternUnits="userSpaceOnUse" width="256" height="256"><rect width="256" height="256" fill="${g.color}"/><image href="${SCENE(g.tex).replace(".png", `.webp?v=${VERSION}`)}" width="256" height="256" preserveAspectRatio="xMidYMid slice"/></pattern>`).join("")}
      <filter id="hrRagged" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="${run.act * 7}"/><feDisplacementMap in="SourceGraphic" scale="34"/></filter>
      <radialGradient id="hrVignette" cx="50%" cy="50%" r="70%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#0b0805" stop-opacity=".85"/></radialGradient>
    </defs>`;
    const land = `<g filter="url(#hrRagged)">${seeds.map((sd) => `<polygon points="${regionPolygon(sd, seeds, W, H)}" fill="url(#hrTex_${sd.region})" stroke="#1c140a" stroke-width="5" stroke-opacity=".55"/>`).join("")}</g>
      <rect width="${W}" height="${H}" fill="url(#hrVignette)"/>
      ${seeds.map((sd) => { const p = labelSpot(sd); return `<text x="${p.x}" y="${p.y}" text-anchor="middle" class="hr-region-name">${esc(REGIONS[sd.region].name)}</text>`; }).join("")}`;
    const open = reachable();
    const isOpen = (i, j) => open.some((p) => p.row === i && p.col === j);
    let lines = "", nodes = "";
    rows.forEach((row, i) => row.forEach((s, j) => {
      const a = pos(i, j);
      for (const k of s.next || []) {
        const b = pos(i + 1, k);
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#120c05" stroke-width="6" opacity=".55"/><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#f1dca0" stroke-width="2.5" stroke-dasharray="7 6" opacity=".9"/>`;
      }
    }));
    rows.forEach((row, i) => row.forEach((s, j) => {
      const a = pos(i, j);
      const here = run.pos && run.pos.row === i && run.pos.col === j;
      const past = run.pos && i <= run.pos.row && !here;
      const v = run.coop ? (run.coop.going ? run.coop.going.votes || {} : run.coop.votes || {}) : {};
      const at = (x) => x && x.row === i && x.col === j;
      const cls = `node ${isOpen(i, j) ? "open" : ""} ${here ? "here" : ""} ${past ? "past" : ""} ${at(v[ME()]) ? "voted-me" : ""} ${at(v[MATE()]) ? "voted-mate" : ""} ${run.coop?.going && at(run.coop.going) ? "going" : ""}`;
      const r = s.type === "boss" ? 26 : 20;
      const rule = s.type === "elite" ? ELITE_RULES[s.rule] : null;
      const short = [s.blighted && !past ? "Blighted" : "", OBJECTIVES[s.objective]?.short, rule ? `${rule.icon} ${rule.name}` : ""].filter(Boolean).join(" · ");
      nodes += `<g class="${cls}${s.blighted ? " blighted" : ""}" ${isOpen(i, j) ? `data-hr-stop="${i},${j}"` : ""}><title>${esc(stopLabel(s))}${s.blighted ? `
${esc(BLIGHT_TEXT)}` : ""}</title>
        <circle cx="${a.x}" cy="${a.y}" r="${r + 4}" fill="${REGIONS[s.region]?.color || "#2a1f0e"}" stroke="#120c05" stroke-width="2"/>
        ${s.blighted ? `<circle class="hr-blight-ring" cx="${a.x}" cy="${a.y}" r="${r + 8}" fill="none" stroke="#9fd45a" stroke-width="2.5" stroke-dasharray="4 3"/>` : ""}
        <circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${s.blighted ? "#4d5a3a" : COLOR[s.type]}" stroke="#2a1f0e" stroke-width="2"/>
        <text x="${a.x}" y="${a.y + 6}" text-anchor="middle" font-size="${s.type === "boss" ? 22 : 17}" fill="#fff" style="pointer-events:none">${ICON[s.type]}</text>
        ${short ? `<text x="${a.x}" y="${a.y + r + 17}" text-anchor="middle" class="hr-node-tag">${esc(short)}</text>` : ""}
        ${s.type === "boss" ? `<text x="${a.x}" y="${a.y - r - 8}" text-anchor="middle" font-size="13" fill="#f6d77a" style="pointer-events:none">${esc(BOSSES[s.boss]?.name || "")}</text>` : ""}</g>`;
    }));
    const boss = rows[rows.length - 1][0];
    const coopLine = run.coop ? coopMapLine(rows) : "";
    const tag = (p) => {
      if (!run.coop) return "";
      const v = run.coop.votes || {};
      const at = (x) => x && x.row === p.row && x.col === p.col;
      return `${at(v[ME()]) ? " · ✓ you" : ""}${at(v[MATE()]) ? ` · ✓ ${esc(mateName())}` : ""}`;
    };
    return `<div class="hr-wrap">${statusBar()}<h2>Act ${run.act}</h2>
      <p class="hr-sub"><img class="hr-bossthumb" src="${ART(`hr_boss_${boss.boss}`)}" alt="">${run.coop ? "Vote for your next stop (the glowing ones)." : "Choose your next stop (the glowing ones)."} Hover a stop to see what it is. This act's boss: <b>${esc(BOSSES[boss.boss]?.name)}</b>. ${esc(BOSSES[boss.boss]?.twist)}</p>
      ${coopLine}
      ${run.blightNote ? `<p class="hr-blight-note">☣ ${esc(run.blightNote)} Blighted fights are harder and pay more; race through clean stops or take the blight on.</p>` : ""}
      <div class="hr-mapbox"><svg class="hr-map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${land}${lines}${nodes}</svg>
      <div class="hr-legend"><span>⚔ Fight</span><span>☠ Elite</span><span>🔥 Camp</span><span>? Event</span><span>⚖ Merchant</span><span>♛ Boss</span><span title="${esc(BLIGHT_TEXT)}">☣ Blighted (harder, pays more)</span><span>Labels under a fight: its objective (none = Rout); an Elite also shows the rule it bends</span></div>
      <div class="hr-regions">${present.map((id) => `<div><i style="background-image:url(${SCENE(REGIONS[id].tex).replace(".png", `.webp?v=${VERSION}`)});background-color:${REGIONS[id].color}"></i><b>${esc(REGIONS[id].name)}</b> ${esc(REGIONS[id].note)}</div>`).join("")}<div class="hr-regions-tip">A fight is played on its region's ground.</div></div></div>
      <div class="hr-row" style="justify-content:center;margin:14px 0">${open.map((p) => `<button type="button" class="ghost${run.coop?.votes?.[ME()] && run.coop.votes[ME()].row === p.row && run.coop.votes[ME()].col === p.col ? " hr-voted" : ""}" data-hr-stop="${p.row},${p.col}" ${run.coop?.going ? "disabled" : ""}>${esc(stopLabel(rows[p.row][p.col]))}${tag(p)}</button>`).join("")}</div>
      <div class="hr-dv-row"><h3>Your deck (${run.deck.length})</h3><button type="button" class="ghost hr-dv-open">View deck</button></div>${deckChips(false)}
      ${run.coop ? "" : codeHtml()}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="close">Main menu</button><button type="button" class="ghost" data-hr-go="abandon">Abandon run</button></div></div>`;
  }
  function viewReward() {
    const rw = run.reward;
    const head = { patron: "The Patron's Champion", fight: "Victory!", elite: "Elite defeated!", boss: "Boss defeated!", trader: "The Trader's wares", bargain: "The Scarecrow's price", maze: "The card path", library: "The Exile's Library", battlefield: "Buried treasure" }[rw.kind] || "Choose a card";
    const bits = [];
    if (rw.kernels) bits.push(`+${rw.kernels} Kernels.`);
    if (rw.blighted) bits.push(`<b>☣ A blighted fight:</b> 1.5× Kernels and a choice of 4 stronger cards.`);
    if (run.lastFavour && ["fight", "elite", "boss"].includes(rw.kind)) bits.push(`<b>${esc(run.lastFavour)}</b>`);
    if (run.revived && ["fight", "elite", "boss"].includes(rw.kind)) bits.push(`<b>Your Leader fell, but your partner won the fight:</b> you're back on your feet.`);
    if (rw.kind === "boss") bits.push("Your Leader heals some of its wounds.");
    if (rw.note) bits.push(esc(rw.note));
    bits.push(`Health ${run.hp}/${run.maxHp}.`);
    return `<div class="hr-wrap">${statusBar()}<h2>${head}</h2><p class="hr-sub">${bits.join(" ")} Add 1 card to your deck, or skip. Tap a card to look at it first.</p>${newUnlocksHtml()}
      <div class="hr-cards">${rw.offer.map((id) => cardHtml(id, `data-hr-reward="${esc(id)}"`)).join("")}</div>
      <div class="hr-row" style="justify-content:center"><button type="button" class="ghost" data-hr-reward="">Skip</button></div></div>`;
  }
  function viewCamp() {
    const share = heat() >= 2 ? 0.2 : 0.3;
    const amount = Math.ceil(run.maxHp * share);
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><img class="hr-scene" src="${SCENE("hr_scene_camp")}" alt=""><h2>Camp</h2>
      <p>A fire in the lee of the corn. Choose one.</p>
      <div class="hr-opt">
        <button type="button" data-hr-camp="rest" ${run.hp >= run.maxHp ? "disabled" : ""}>Rest<small>${run.hp >= run.maxHp ? `Already at full Health (${run.maxHp}/${run.maxHp}).` : `Heal ${Math.min(amount, run.maxHp - run.hp)} (to ${Math.min(run.maxHp, run.hp + amount)}/${run.maxHp}).`}</small></button>
        <button type="button" data-hr-camp="enchant">Enchant a card<small>Choose 1 of 3 Enchants and put it on a card. It lasts the whole run.</small></button>
        <button type="button" data-hr-camp="trim" ${run.deck.length <= MIN_DECK ? "disabled" : ""}>Trim the deck<small>Remove 1 card.</small></button>
      </div></div></div>`;
  }
  function viewEvent() {
    const ev = EVENTS[run.event.id];
    if (run.event.result) {
      return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><img class="hr-scene" src="${SCENE(`hr_event_${run.event.id}`)}" alt=""><h2>${esc(ev.title)}</h2><p>${esc(run.event.result)}</p>
        <div class="hr-opt"><button type="button" data-hr-go="map">Continue</button></div></div></div>`;
    }
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><img class="hr-scene" src="${SCENE(`hr_event_${run.event.id}`)}" alt=""><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p>
      <div class="hr-opt">${ev.options().map((o, i) => `<button type="button" data-hr-event="${i}" ${o.disabled?.() ? "disabled" : ""}>${esc(o.label)}<small>${esc(o.note)}</small></button>`).join("")}</div></div></div>`;
  }
  function viewPick() {
    const p = run.picking;
    const text = {
      remove: [`Remove a card`, `Click a card to remove one copy${p.price ? ` (${p.price} Kernels)` : ""}. Your deck can't go below ${MIN_DECK} cards.`],
      transform: ["Feed the Mill", "Click a card: it's removed, and a random card of your faction costing 1 more takes its place."],
      copy: ["Plant a seed", "Click a card to add a copy of it (Enchant included). At most 2 copies of a card."]
    }[p.mode];
    const filter = p.mode === "copy" ? (i) => copies(run.deck, run.deck[i]) < MAX_COPIES : () => true;
    return `<div class="hr-wrap">${statusBar()}<h2>${text[0]}</h2><p class="hr-sub">${text[1]}</p>
      ${deckChips(true, filter)}<div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="map">Never mind</button></div></div>`;
  }
  function viewEnchant() {
    const e = run.enchanting;
    if (!e.chosen) {
      return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><h2>Choose an Enchant</h2>
        <p>An Enchant stays on its card for the whole run. A card can carry one.</p>
        <div class="hr-opt">${e.options.map((k) => {
          const n = enchantableIndexes(k).length;
          return `<button type="button" data-hr-ench="${k}" ${n ? "" : "disabled"}>✦ ${esc(enchantName(k))}<small>${esc(enchantText(k))} ${n ? `(${plural(n, "card")} in your deck can take it.)` : "(No card in your deck can take it.)"}</small></button>`;
        }).join("")}
        <button type="button" class="ghost" data-hr-go="map">Skip</button></div></div></div>`;
    }
    const open = new Set(enchantableIndexes(e.chosen));
    return `<div class="hr-wrap">${statusBar()}<h2>✦ ${esc(enchantName(e.chosen))}</h2><p class="hr-sub">${esc(enchantText(e.chosen))} Click the card to enchant.</p>
      ${deckChips(true, (i) => open.has(i)).replace(/data-hr-pick=/g, "data-hr-enchant-card=")}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="map">Skip</button></div></div>`;
  }
  function viewOath() {
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><h2>Swear an Oath</h2>
      <p>The boss is beaten. Your Leader swears an Oath that holds for the rest of the run.</p>
      <div class="hr-opt">${run.oathOffer.map((k) => `<button type="button" data-hr-oath="${k}">${esc(OATHS[k].name)}<small>${esc(oathText(k))}</small></button>`).join("")}</div></div></div>`;
  }
  function viewPatron() {
    const pt = PATRONS[run.faction] || PATRONS.Humanum;
    return `<div class="hr-wrap">${statusBar()}<div class="hr-hero hr-patron-hero" style="--hr-bg:url('${SCENE(pt.art).replace(".png", `.webp?v=${VERSION}`)}')"><h2>${esc(pt.name)}</h2></div>
      <div class="hr-panel"><p>${esc(pt.text)}</p><p class="hr-sub">Your patron offers a Blessing for the road. Choose 1 (it lasts the whole run).</p>
      <div class="hr-opt">${run.patron.offer.map((k) => `<button type="button" data-hr-bless="${k}">${esc(BLESSINGS[k].name)}<small>${esc(BLESSINGS[k].text)}</small><small class="hr-favour">Quest reward: ${esc(FAVOURS[k])}</small></button>`).join("")}</div>
      ${QUESTS[run.faction] ? `<p class="hr-sub"><b>Your patron's quest, once each act:</b> ${esc(QUESTS[run.faction].text)} Complete it to strengthen your Blessing.</p>` : ""}</div></div>`;
  }
  function viewShop() {
    const s = run.shop;
    const cards = s.cards.map((item, i) => {
      const full = copies(run.deck, item.id) >= MAX_COPIES;
      const note = item.sold ? "Sold" : full ? "You have 2 already" : `${item.price} Kernels${item.off ? " · from another faction" : ""}`;
      return cardHtml(item.id, `data-hr-buy="card:${i}" ${item.sold || full || run.kernels < item.price ? "disabled" : ""}`, `<div class="hr-c-price">${esc(note)}</div>`);
    }).join("");
    return `<div class="hr-wrap">${statusBar()}<div class="hr-hero" style="--hr-bg:url('${SCENE("hr_scene_merchant")}')"><h2>The Merchant</h2></div><p class="hr-sub">"Kernels only, friend. No credit."</p>
      <div class="hr-cards">${cards}</div>
      <div class="hr-panel"><div class="hr-opt">
        <button type="button" data-hr-buy="enchant" ${s.enchantSold || run.kernels < s.enchant ? "disabled" : ""}>Enchant a card · ${s.enchant} Kernels<small>${s.enchantSold ? "Sold." : "Choose 1 of 3 Enchants and put it on a card."}</small></button>
        <button type="button" data-hr-buy="remove" ${run.kernels < removePrice() || run.deck.length <= MIN_DECK ? "disabled" : ""}>Remove a card · ${removePrice()} Kernels<small>The price rises by 25 each time.</small></button>
        <button type="button" class="ghost" data-hr-go="map">Leave</button>
      </div></div></div>`;
  }
  function scoreHtml(won) {
    const sc = scoreOf(run, won);
    return `<div class="hr-score"><h3>Score <b class="hr-sc-total" data-n="${sc.total}">${sc.total}</b>${run.newBest ? ` <span class="hr-best">New best!</span>` : ""}</h3>
      <table>${sc.lines.filter(([, n]) => n).map(([label, n, pts]) => `<tr class="hr-sc-row"><td>${esc(label)}</td><td>${n} × ${pts}</td><td>${n * pts}</td></tr>`).join("")}
      ${sc.mult > 1 ? `<tr class="hr-sc-row"><td>Mask Heat ${run.heat}</td><td>× ${sc.mult}</td><td></td></tr>` : ""}</table>
      <p class="hr-sub">${run.daily ? `Daily run of ${esc(run.daily)}. Your best today: ${profile.daily?.[run.daily]?.score ?? sc.total}. ` : ""}Best ever: ${profile.bestScore || sc.total}.</p></div>`;
  }
  function unlocksHtml() {
    const done = UNLOCKS.filter((u) => u.need(profile)).length;
    return `<details class="hr-history"><summary>Unlocks (${done} of ${UNLOCKS.length})</summary><p class="hr-sub">Milestones across all your runs add new Enchants, Oaths and starting bonuses. Daily runs and friends' runs use the base set, so they're the same for everyone.</p>
      <table>${UNLOCKS.map((u) => { const ok = u.need(profile); const pr = u.progress?.(profile); return `<tr class="${ok ? "" : "locked"}"><td>${ok ? "✓" : "🔒"}</td><td><b>${esc(u.name)}</b> <small>${esc(u.kind)}</small><br>${esc(u.text)}</td><td>${ok ? "Unlocked" : `${esc(u.needText)}${pr ? ` (${Math.min(pr[0], pr[1])}/${pr[1]})` : ""}`}</td></tr>`; }).join("")}</table></details>`;
  }
  function newUnlocksHtml() {
    const list = (run?.screen === "reward" ? (run.newUnlocks || []).filter((id) => !(run.shownUnlocks || []).includes(id)) : run?.newUnlocks || []).map((id) => UNLOCKS.find((u) => u.id === id)).filter(Boolean);
    return list.length ? `<div class="hr-unlocked"><b>Unlocked!</b> ${list.map((u) => `${esc(u.name)} (${esc(u.kind)}: ${esc(u.text)})`).join(" · ")}<br><span class="hr-sub">${list.some((u) => u.kind === "Starting bonus") ? "Pick starting bonuses when you set up a run." : "They can turn up from your next run on."}</span></div>` : "";
  }
  function historyHtml() {
    const list = Array.isArray(profile.history) ? profile.history : [];
    if (!list.length) return "";
    return `<details class="hr-history"><summary>Recent runs (${list.length})</summary><table><tr><th>Date</th><th>Leader</th><th>Result</th><th>Score</th></tr>
      ${list.map((h) => `<tr><td>${esc(h.date)}${h.daily ? " · daily" : ""}</td><td>${esc((LEADER_DB[h.leader]?.name || h.leader || "").split(",")[0])}</td><td>${h.won ? `Won (${plural(h.acts, "act")})` : `Fell in Act ${h.act}`}${h.heat ? ` · Mask Heat ${h.heat}` : ""}</td><td>${h.score}</td></tr>`).join("")}</table></details>`;
  }
  function dailyHtml() {
    const d = dailyOpts();
    const l = LEADER_DB[d.leader];
    const mine = profile.daily?.[d.daily];
    return `<div class="hr-daily"><img src="${esc(`assets/art/leaders/portraits/${d.leader}.png`)}" alt=""><div><b>Daily run · ${esc(d.daily)}</b>
      <p>Today everyone plays <b>${esc(l?.name || d.leader)}</b> (${esc(d.faction)}) on the same map, with the same fights and card offers: 3 acts, normal bot.${mine ? ` Your best today: <b>${mine.score}</b>.` : ""}</p>
      <button type="button" data-hr-go="daily">Play today's run</button></div></div>`;
  }
  function viewEnd(won) {
    // v0.175: a won run opens with the faction's own epilogue (its art, title and ending).
    const ep = won ? FACTION_STORY[factionOf(run)]?.end : null;
    const epilogue = ep ? `<p class="hr-epilogue">${esc(ep.text(shortName(run.leader)))}</p>` : "";
    const anim = !run.celebrated;
    return `<div class="hr-wrap"><div class="hr-panel hr-end ${won ? "" : "lost"} ${anim ? "hr-anim" : ""}" style="max-width:760px">${won && anim ? confettiHtml() : ""}
      <div class="hr-vic"><div class="hr-vic-word">${won ? "VICTORY" : "DEFEAT"}</div><div class="hr-vic-sub">${won ? (run.stats.mother ? "The Harvest Mother is broken. The harvest is in." : "The harvest is in.") : `Fallen in Act ${run.act}`}</div>${won && run.stats.mother ? `<p class="hr-vic-lore">Her Mask cracked, but it held. No one has seen what lies beneath.</p>` : ""}</div><img class="hr-scene" src="${ep ? storyArt(ep.art) : SCENE(won ? "hr_scene_won" : "hr_scene_over")}" alt=""><h2>${ep ? esc(ep.title) : won ? "The harvest is in!" : "The run is over"}</h2>${epilogue}
      <p class="hr-sub">${won ? `${esc(LEADER_DB[run.leader]?.name)} · ${plural(run.acts, "act")} cleared` : `${esc(LEADER_DB[run.leader]?.name)} fell in Act ${run.act}`} · ${plural(run.stats.cardsAdded || 0, "card")} added · ${plural(run.stats.enchants || 0, "enchant")}</p>
      ${run.coop?.note ? `<p><b>${esc(run.coop.note)}</b></p>` : ""}
      ${highlightsHtml()}
      ${scoreHtml(won)}
      ${newAchHtml()}
      <div class="hr-late">${newUnlocksHtml()}
      ${run.unlocked ? `<p><b>Mask Heat ${run.unlocked} unlocked!</b> ${esc(HEAT_TEXT[run.unlocked])}</p>` : ""}
      ${won && run.heat >= MAX_HEAT ? `<p class="hr-unmasked"><b>The last seal breaks.</b> The six Masks were never her faces: they were seals, one from each people, pressed onto the Harvest in a hungry year to keep it in the furrows. Now there is nothing between her and the fields, and still you stand. Whatever is under the cracked halo, she turns it away from you, and the corn closes over her.</p>` : ""}</div>
      ${run.oaths.length ? `<p>Oaths: ${run.oaths.map((k) => esc(OATHS[k].name)).join(", ")}.</p>` : ""}
      ${run.coop ? "" : codeHtml()}
      <div class="hr-dv-row"><h3>Final deck (${run.deck.length})</h3><button type="button" class="ghost hr-dv-open">View deck</button></div>${deckChips(false)}
      <p class="hr-sub" style="margin-top:12px">Path: ${esc(run.history.join(" → "))}</p>
      <div class="hr-row" style="margin-top:18px"><button type="button" data-hr-go="new">New run</button><button type="button" class="ghost" data-hr-go="finish">Main menu</button></div></div></div>`;
  }
  function confettiHtml() {
    const cols = ["#f5c84a", "#ffe08a", "#e8b030", "#ff6a2a", "#4fb4f0", "#7ad85a", "#bba8ff", "#ecb46a"];
    let h = "";
    for (let k = 0; k < 70; k++) h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${cols[k % 3 ? k % 3 : 3 + (k % 5)]};animation-duration:${(2.2 + Math.random() * 2.2).toFixed(2)}s;animation-delay:${(Math.random() * 1.6).toFixed(2)}s"></i>`;
    return `<div class="hr-confetti" aria-hidden="true">${h}</div>`;
  }
  // the run in numbers, like the end of a run in other roguelikes
  function highlightsHtml() {
    const st = run.stats || {}, pl = Object.entries(st.played || {}).sort((a, b) => b[1] - a[1]);
    const total = pl.reduce((t, [, n]) => t + n, 0), fav = pl[0] && CARD_DB[pl[0][0]];
    let art = ""; try { art = fav ? window.CornArtLookup?.painting(fav.id, fav) || fav.artOnlySrc || "" : ""; } catch {}
    const tile = (n, label, d) => `<div style="animation-delay:${d}s"><b class="hr-count" data-n="${n}">${n}</b><small>${esc(label)}</small></div>`;
    return `<div class="hr-hl">${tile(st.dmg || 0, "Damage dealt", .1)}${tile(st.big || 0, "Biggest hit", .18)}${tile(st.kills || 0, "Enemies defeated", .26)}${tile(total, "Cards played", .34)}${tile(st.turns || 0, "Turns", .42)}${tile(st.taken || 0, "Damage taken", .5)}
      ${fav ? `<div class="hr-hl-card" style="animation-delay:.58s">${art ? `<img src="${esc(art)}" alt="">` : ""}<div><small>Most played</small><b>${esc(fav.name)}</b><small>${pl[0][1]} times</small></div></div>` : ""}</div>`;
  }
  function newAchHtml() {
    const list = (run.newAch || []).map((id) => ACH.find((a) => a.id === id)).filter(Boolean);
    return list.length ? `<div class="hr-newach"><h3>Achievements earned</h3><div class="hr-ach-grid">${list.map((a) => `<div class="hr-ach"><span class="hr-ach-i">${a.icon}</span><b>${esc(a.name)}</b><small>${esc(a.text)}</small></div>`).join("")}</div></div>` : "";
  }
  // the first time the end screen shows: the numbers count up, the score adds up line by line, then
  // each new achievement pops in with a chime
  function animateEnd(el, won) {
    const panel = el.querySelector(".hr-end.hr-anim");
    if (!panel) return;
    run.celebrated = true; save();
    const snd = (n, d = 0) => { try { window.CornSoundMotion?.play?.(n, d); } catch {} };
    if (won) snd("hr_victory", 0.15);
    const count = (node, ms) => { const n = +node.dataset.n || 0, t0 = performance.now(); const f = (now) => { const q = Math.min(1, (now - t0) / ms); node.textContent = Math.round(n * (1 - (1 - q) ** 3)); if (q < 1) requestAnimationFrame(f); }; node.textContent = "0"; requestAnimationFrame(f); };
    panel.querySelectorAll(".hr-hl .hr-count").forEach((b, i) => setTimeout(() => count(b, 900), 300 + i * 80));
    const rows = [...panel.querySelectorAll(".hr-score tr.hr-sc-row")];
    let at = 1300;
    rows.forEach((r) => { setTimeout(() => { r.classList.add("on"); snd("hr_tick"); }, at); at += 260; });
    const tot = panel.querySelector(".hr-sc-total"); if (tot) { tot.textContent = "0"; setTimeout(() => count(tot, 700), 1300); }
    at += 250;
    panel.querySelectorAll(".hr-newach .hr-ach").forEach((a) => { setTimeout(() => { a.classList.add("on"); snd("hr_ach"); }, at); at += 450; });
    panel.querySelectorAll(".hr-late").forEach((n) => setTimeout(() => n.classList.add("on"), at));
    // a click anywhere shows it all at once
    const all = () => { panel.classList.remove("hr-anim"); panel.querySelectorAll(".hr-sc-row,.hr-ach,.hr-late").forEach((n) => n.classList.add("on")); };
    panel.addEventListener("pointerdown", all, { once: true });
    setTimeout(all, at + 400);
  }
  // ---- story slides (start of a run, and between acts) ----------------------------------------
  // Each slide: art, a title and a few lines of story that hint at what's ahead. The start of a
  // run ends with a short how-to-play.
  const BOSS_TIPS = {
    scarecrow: "The corn he grows costs 2 AP to cross and hides whoever stands in it: bring fire to burn a path, and strike him hard only when you can follow him into the field.",
    bell: "Hit it every turn, even for 1, to hold the tide back. Once the water reaches it, keep your Units off Water and Flood. Don't stand next to it when you land a big hit.",
    tyrant: "Fire follows him, so don't end your turns next to him unless you mean to finish him. Before you push him below half, keep a Unit or two close to your Leader: they'll have a cage to break.",
    mother: "Each mask lasts 2 turns, always in the same order: fire, flood, shields, gale, sand, then growth, when she heals. Hurt her hard before Growth, and hold your healing for the gale."
  };
  const ACT_STORY = {
    2: { art: SCENE("hr_event_mill"), title: "The Deeper Fields", text: "The corn goes quiet for one night. Further in, the fields are older and stranger: mills turn with no wind, wells whisper, and the warbands march in step. The road splits more often here, and Elites guard the best of it." },
    3: { art: SCENE("hr_event_storm"), title: "The Last Field", text: "A storm sits over the heart of the harvest and never moves. Every faction's banners are here, torn and mixed together, as if one hand gathered them all. Spend your Kernels; there is nothing to save them for after this." }
  };
  // v0.174: each faction starts its run with its own reason to ride out. All the threads lead to the
  // same place: whatever is wrong with the harvest has taken something from every faction (the
  // Harvest Mother wears six of their faces; the Dwarves only made the pins).
  const FACTION_OPENINGS = {
    Humanum: { art: "hr_open_humanum", title: "The Empty Wagons",
      text: (who) => `The Empire's granaries feed half the world, and every autumn the grain wagons roll home along the old road. This year they came back empty, or not at all. The cohort sent to find them returned marching in perfect step, with nothing under their helms but straw. ${who} gathers the shields and rides out to bring the harvest home.` },
    Nereids: { art: "hr_open_nereids", title: "The River Runs Backward",
      text: (who) => `Every river finds the sea. This autumn the rivers turned and ran uphill, inland, into the corn. At night the drowned bells of the old flooded villages ring again, and the tide pulls toward something out in the fields. ${who} follows the water to see what is calling it.` },
    Elphin: { art: "hr_open_elphin", title: "The Wood Grows Husks",
      text: (who) => `The forest has stood longer than any field. Now the corn is creeping in among the trees, and the oldest of them have gone silent. This morning the oldest tree of all grew husks instead of leaves. ${who} leaves the wood for the fields, to find whatever is planting them.` },
    Daemons: { art: "hr_open_daemons", title: "The Pyre Bends",
      text: (who) => `Every death feeds the pyre, and the pyre answers to its priests. This autumn the flames lean toward the fields, and the offerings burn for someone else. Something out in the corn is taking what was promised. ${who} goes to take it back.` },
    Sylphs: { art: "hr_open_sylphs", title: "The Dead Calm",
      text: (who) => `The wind has always come when the Sylphs call it. This autumn it stopped. Feathers fall straight down from the peaks, and far out over the harvest country a storm that should be theirs sits fixed in the sky, answering another voice. ${who} comes down from the peaks to find whose.` },
    Dwarves: { art: "hr_open_dwarves", title: "The Scythes Come Home",
      text: (who) => `Half the scythes in the harvest country were forged under the mountain, and half of those were never paid for. This autumn they came home by themselves. The gate wardens found them at dawn, hundreds of them, standing upright in the snow with nobody holding them, every blade turned toward the door. ${who} takes the ledger and goes to ask who sent them.` },
    Duneborn: { art: "hr_open_duneborn", title: "Corn in the Dunes",
      text: (who) => `The desert has never had a harvest. This year the dunes grew corn: neat rows of it, overnight, marching out of the sand toward the old caravan roads. The sand remembers every footprint, and these lead east, into the fields. ${who} turns the caravan to follow them.` }
  };
  // v0.175: each faction's thread continues through the run. "mid" is the act between the first and
  // the last (Act 2 of 3); "last" is the final act (Act 2 of 2, Act 3 of 3); "end" is the epilogue
  // on the won screen. Bosses aren't named here: their order changes from run to run.
  const FACTION_STORY = {
    Humanum: {
      mid: { art: "hr_act2_humanum", title: "The Straw Legion",
        text: (who) => `Deeper in, ${who} finds the lost cohort's camp: tents pitched in perfect lines, fires still warm, a sentry at every post. Every helm is stuffed with straw. Someone out here is drilling the corn, teaching it to march, and the wagon tracks lead on.` },
      last: { art: "hr_act3_humanum", title: "The Standard in the Storm",
        text: (who) => `Under the storm the Empire's own eagle flies among five other torn banners, one trophy among six. Whoever holds this field has been gathering armies, not grain. ${who} means to bring the eagle home.` },
      end: { art: "hr_end_humanum", title: "The Wagons Roll Home",
        text: (who) => `The masks of her halo fall into the furrows and the straw soldiers fall still. By the next morning the grain wagons are rolling home along the old road, full, with the eagle at their head. The Empire will remember who brought them back: ${who}.` } },
    Nereids: {
      mid: { art: "hr_act2_nereids", title: "The Bells Beneath",
        text: (who) => `Further in, water lies in hollows where no lake should be, and under it are the streets of villages drowned a hundred years ago. The bells ring from below. The tide isn't being pulled inland, ${who} realises. It is being drunk.` },
      last: { art: "hr_act3_nereids", title: "The Dry Heart",
        text: (who) => `At the heart of the fields the earth is cracked and dry. Every river that ran inland has gone up into the storm overhead, heavy as a held breath. ${who} means to make it let go.` },
      end: { art: "hr_end_nereids", title: "The Tide Returns",
        text: (who) => `When the Harvest Mother falls, the storm breaks and the rain comes down for a day and a night. By morning every river runs the right way, the drowned bells are quiet, and the sea comes in on time. ${who} walks home along the riverbank.` } },
    Elphin: {
      mid: { art: "hr_act2_elphin", title: "Rings in the Field",
        text: (who) => `The deeper fields are planted in rings, like the rings of an old tree, and the seeds in the furrows are half acorn and half kernel. Whatever sows the corn learned it from the wood. ${who} understands: it is growing a forest of its own.` },
      last: { art: "hr_act3_elphin", title: "The Last Grove",
        text: (who) => `In the eye of the storm stands a single tree woven entirely of corn, its roots running out under every field. Its leaves whisper in the voice of the oldest tree in the wood. ${who} has come to cut the root.` },
      end: { art: "hr_end_elphin", title: "Green Again",
        text: (who) => `With the Harvest Mother gone, the tree of corn withers to chaff and blows away. In the wood, the oldest tree sheds its husks and opens one new green leaf. The forest will be slow to forgive the fields, but ${who} has given it the chance.` } },
    Daemons: {
      mid: { art: "hr_act2_daemons", title: "Ashes in the Rows",
        text: (who) => `Ash drifts through the deeper fields like snow, and the scarecrows here are burned black. Every fire in these rows was lit with an offering meant for the pyre. Something is feeding on the burning, and ${who} can feel it getting stronger.` },
      last: { art: "hr_act3_daemons", title: "The Hungry Storm",
        text: (who) => `The storm over the heart of the harvest glows red from inside. Every stolen offering of the autumn burns in it at once: enough fire to raise something that should stay buried. ${who} walks into it.` },
      end: { art: "hr_end_daemons", title: "The Pyre Answers",
        text: (who) => `The Harvest Mother falls and every stolen flame comes home at once. The pyre on the black hill flares so high it lights the whole harvest country. The offerings are paid. The priests will say it was always meant to end this way, and ${who} does not correct them.` } },
    Sylphs: {
      mid: { art: "hr_act2_sylphs", title: "Caged Winds",
        text: (who) => `Deeper in, the windmills turn with no wind, and now ${who} knows why: the winds are trapped inside them, beating at the sails. Every mill is a cage. The first one breaks open, and for the first time in weeks there is a breeze.` },
      last: { art: "hr_act3_sylphs", title: "Into the Eye",
        text: (who) => `The storm is the Sylphs' own, stolen and wound tight around the heart of the fields, and every gale that was taken is waiting inside it. ${who} flies straight into the eye.` },
      end: { art: "hr_end_sylphs", title: "The Wind Comes Home",
        text: (who) => `When the Harvest Mother falls, the storm comes apart and every stolen wind goes howling home to the peaks. Feathers lift again. Across the harvest country the corn bows all at once, in a wind that is finally free, and ${who} rides it home.` } },
    Dwarves: {
      mid: { art: "hr_act2_dwarves", title: "The Borrowed Tunnels",
        text: (who) => `Under the deeper fields ${who} finds tunnels, and they are good tunnels: square corners, sound props, drains that drain. Only the props are corn stalks, thick as oaks, and it is the roots that are digging. Somebody has been taking lessons from the mountain, and the work gets better the further in it goes.` },
      last: { art: "hr_act3_dwarves", title: "The Door in the Storm",
        text: (who) => `Under the storm a stone door stands alone in the middle of a field, with no wall around it. The hinges are Dwarf work. So are the bolts, and all of them are on the outside. ${who} knows the maker's mark. Long ago somebody paid the Dwarves to keep something in.` },
      end: { art: "hr_end_dwarves", title: "Paid in Full",
        text: (who) => `When the Harvest Mother falls, the tunnels under the corn settle with a sigh and the fields lie level again. By morning the farmers are coming up the mountain road with what their grandfathers owed. ${who} draws one line under a very long column, and every scythe goes home sharpened.` } },
    Duneborn: {
      mid: { art: "hr_act2_duneborn", title: "Sand Under the Soil",
        text: (who) => `The tracks go deeper into the fields and stop in the middle of a row, as if whoever made them sank. ${who} digs, and finds sand under the soil: a desert buried under the harvest. The fields are drinking the dunes.` },
      last: { art: "hr_act3_duneborn", title: "The Buried Sun",
        text: (who) => `At the heart of the harvest the ground is sand again, heaped into a dune taller than the storm, and something under it is warm. ${who} has crossed a thousand dunes. This one has a heart.` },
      end: { art: "hr_end_duneborn", title: "The Sand Remembers",
        text: (who) => `The Harvest Mother falls, and the corn in the desert dries to gold and blows away on the hot wind. The dunes are only dunes again. The caravans will tell this story for a hundred years, and the sand will remember every footprint ${who} left in it.` } }
  };
  const ACT_TIP = { 2: "The road splits more often from here, and Elites guard the best of it.", 3: "Spend your Kernels: there is nothing to save them for after this." };
  const storyArt = (id) => SCENE(id).replace(".png", `.webp?v=${VERSION}`);
  function shortName(id) { return (LEADER_DB[id]?.name || "Your Leader").split(",")[0].trim(); }
  function factionOf(r) { return LEADER_DB[r.leader]?.faction || r.faction; }
  function bossSlide(boss, title) {
    const b = BOSSES[boss];
    return { art: ART(`hr_boss_${boss}`), video: window.CornLeaderVideo?.boss?.(boss) || "", portrait: true, title: title || b.name,
      text: `${boss === "mother" ? "" : "It waits in the middle of the field, Dormant until its 3rd turn or until you strike it. "}${b.twist} ${b.mood ? `${b.mood} ` : ""}${b.phase2}`, tip: BOSS_TIPS[boss] };
  }
  function storySlides() {
    const st = run.story;
    const bosses = run.map.map((rows) => rows[rows.length - 1][0].boss);
    if (st.kind === "mother") {
      const who = shortName(run.leader), art = ART("hr_boss_mother");
      return [
        { art, video: window.CornLeaderVideo?.boss?.("mother") || "", portrait: true, title: "The Harvest Mother",
          text: `"So, ${who}. You followed the corn all the way to its root." The stalks lean toward her as she speaks, and the masks circling her head turn to look at you. "Every warband you broke on the road was mine. Every banner was one of my faces."` },
        { art, portrait: true, title: "\u201cYou will see every one\u201d",
          text: `${factionOf(run) === "Dwarves" ? `"The Dwarves never gave me a face. They made the pins that hold the others on, and they charged for them."` : `"The ${factionOf(run)} gave me one of these, in a hungry year, and were glad to."`} She lifts the first mask to her face, and the field goes silent. "Six faces, ${who}. You will meet them all before the end."`,
          tip: BOSS_TIPS.mother }
      ];
    }
    if (st.kind === "act") {
      const a = ACT_STORY[st.act] || ACT_STORY[3];
      const last = st.act === run.acts;
      const story = last ? ACT_STORY[3] : a;
      const fs = FACTION_STORY[factionOf(run)]?.[last ? "last" : "mid"];
      const slides = [fs
        ? { art: storyArt(fs.art), title: `Act ${st.act}: ${fs.title}`, text: fs.text(shortName(run.leader)), tip: ACT_TIP[last ? 3 : 2] }
        : { art: story.art, title: `Act ${st.act}: ${story.title}`, text: story.text }];
      slides.push(bossSlide(bosses[st.act - 1], `${last ? "At the end of it all" : "At the end of this act"}: ${BOSSES[bosses[st.act - 1]].name}`));
      if (run.oaths.length) slides[slides.length - 1].note = `Your Oaths: ${run.oaths.map((k) => OATHS[k].name).join(", ")}.`;
      return slides;
    }
    const L = LEADER_DB[run.leader];
    const opening = FACTION_OPENINGS[factionOf(run)];
    // Short name in the sentence ("Thalassa follows the water", not "Thalassa, Tide-Sovereign follows ...").
    const who = (L?.name || "Your Leader").split(",")[0].trim();
    const slides = [
      opening
        ? { art: SCENE(opening.art).replace(".png", `.webp?v=${VERSION}`), title: opening.title, text: opening.text(who) }
        : { art: SCENE("hr_scene_title"), title: "The Long Harvest", text: `Every autumn the corn grows taller than the year before. This year it whispers. Villages along the old road have gone quiet, and scarecrows stand where no farmer planted them. ${who} rides out to bring the harvest home.` },
      { art: SCENE("hr_event_ambush"), title: "The rows are not empty", text: "Warbands of every faction roam the fields under War Standards. Some fights are a plain Rout. Others ask you to hold the Heartland against waves, seize the centre, hunt a fleeing Quarry, escort a Caravan, or break a Shrine and its Nest. The goal of each fight is shown at the top right." },
      { art: SCENE("hr_scene_camp"), title: "Every wound remains", text: "Your Leader's Health carries from fight to fight, and when your Leader falls the run is over. Camps let you rest, Enchant a card or trim your deck. Pick your road on the map: a quiet path, or Elites with richer rewards." },
      { art: SCENE("hr_scene_merchant"), title: "Kernels and strangers", text: "Every win pays Kernels. The Merchant sells cards, Enchants and removals for them, and travellers on the road sometimes offer cards from other factions: a Trader, an Envoy, a Deserter, an exiled scholar." },
      bossSlide(bosses[0], `${run.acts === 1 ? "Waiting at the end" : "Waiting at the end of the first field"}: ${BOSSES[bosses[0]].name}`)
    ];
    if (run.acts > 1) slides.push({ ...bossSlide("mother", "Beyond them all: the Harvest Mother"), text: "Whatever is wrong with the harvest began with her. She wears the faces of six factions, and when she is wounded she wears them all at once." });
    slides.push({ howTo: true, art: SCENE("hr_scene_title"), title: "How to play", items: [
      "<b>Draft</b> 12 cards from your Leader's deck, 1 of 3 at a time.",
      "<b>The map:</b> click a glowing stop. ⚔ Fight · ☠ Elite · 🔥 Camp · ? Event · ⚖ Merchant · ♛ Boss. The label under a fight is its objective. Every Elite bends one rule around its Champion (Iron Hide, Bodyguard, Rally and more), shown under the stop before you choose your road.",
      "<b>Fights</b> are Corn Game matches against the bot on the board size you chose. The enemy has a War Standard instead of a Leader. Read the goal at the top right.",
      "<b>After a win</b> pick 1 of 3 cards (or skip) and earn Kernels. Elites also give an Enchant, bosses an Oath.",
      "<b>Your Leader's Health carries over.</b> Rest at Camps; if your Leader falls, the run ends.",
      "The run <b>saves after every stop</b>. Close the tab and use Resume Harvest Run any time."
    ] });
    return slides;
  }
  function viewStory() {
    const slides = storySlides();
    const i = Math.max(0, Math.min(run.story.i, slides.length - 1));
    const sl = slides[i];
    const last = i === slides.length - 1;
    const body = sl.howTo
      ? `<ul class="hr-howto">${sl.items.map((t) => `<li>${t}</li>`).join("")}</ul>`
      : `<p>${esc(sl.text)}</p>${sl.tip ? `<p class="hr-tip"><b>Hint:</b> ${esc(sl.tip)}</p>` : ""}${sl.note ? `<p class="hr-tip">${esc(sl.note)}</p>` : ""}`;
    const dots = slides.map((_, k) => `<span class="${k === i ? "on" : ""}"></span>`).join("");
    return `<div class="hr-story ${sl.howTo ? "howto" : ""}">
      <div class="hr-story-art ${sl.portrait ? "portrait" : ""}" style="--hr-bg:url('${esc(sl.art)}')">${sl.portrait ? (sl.video ? `<video src="${esc(sl.video)}" poster="${esc(sl.art)}" autoplay muted loop playsinline></video>` : `<img src="${esc(sl.art)}" alt="">`) : ""}</div>
      <div class="hr-story-text"><h2>${esc(sl.title)}</h2>${body}
        <div class="hr-story-nav"><div class="hr-dots">${dots}</div>
          <div class="hr-row">${i > 0 ? `<button type="button" class="ghost" data-hr-story="back">Back</button>` : ""}
          ${last ? "" : `<button type="button" class="ghost" data-hr-story="skip">Skip</button>`}
          <button type="button" data-hr-story="next">${last ? (run.story.then === "draft" ? "Start the draft" : run.story.then === "fight" ? "Face her" : "To the map") : "Next"}</button></div></div>
      </div></div>`;
  }
  function storyStep(how) {
    const n = storySlides().length;
    if (how === "back") run.story.i = Math.max(0, run.story.i - 1);
    else if (how === "skip" || run.story.i >= n - 1) {
      const then = run.story.then;
      run.story = null;
      if (then === "fight") { const stop = run.pos && actRows()[run.pos.row]?.[run.pos.col]; if (stop) { save(); startFight(stop); return; } run.screen = "map"; }
      else run.screen = then;
    }
    else run.story.i += 1;
    save();
    view();
  }

  // The painted backdrop behind every run screen: the corn fields, the mills, then the storm.
  const ACT_BG = { 1: "hr_scene_title", 2: "hr_event_mill", 3: "hr_event_storm" };
  function view() {
    const el = ensureOverlay();
    const bg = ACT_BG[run && !["over", "won"].includes(run.screen) ? Math.min(3, run.act) : 1];
    el.style.setProperty("--hr-act-bg", `url("assets/harvest/${bg}.webp")`);
    if (!run) { el.innerHTML = viewSetup(); return; }
    const screen = run.screen;
    const views = { road: viewRoad, fightwait: viewFightWait, story: viewStory, draft: viewDraft, patron: viewPatron, map: viewMap, reward: viewReward, camp: viewCamp, event: viewEvent, pick: viewPick, enchant: viewEnchant, oath: viewOath, shop: viewShop };
    pick = null;
    el.classList.remove("hr-pv-open");
    if (views[screen]) { el.innerHTML = views[screen](); el.scrollTop = 0; return; }
    if (screen === "over" || screen === "won") { el.innerHTML = viewEnd(screen === "won"); animateEnd(el, screen === "won"); return; }
    if (screen === "fight") {
      // Co-op: the fight lives in the online room; wait for it to come back.
      if (!fightCfg() && run.coop) { run.screen = "fightwait"; save(); view(); return; }
      // A fight in progress can't be restored after a reload: replay it from its start.
      if (!fightCfg()) {
        run.hp = run.fight?.hr?.hpAtStart ?? run.hp;
        const stop = run.fight?.stop;
        run.fight = null;
        if (stop) { run.history.push("fight restarted"); save(); startFight(stop); return; }
        run.screen = "map"; save(); view();
        return;
      }
      hideOverlay();
    }
  }

  function onInput(e) {
    const k = e.target.dataset.hrSet;
    if (!k) return;
    const v = e.target.value;
    setupState[k] = ["radius", "acts", "perAct", "heat"].includes(k) ? Number(v) : v || null;
    view();
  }
  function onClick(e) {
    const t = e.target.closest("button, [data-hr-stop]");
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.hrLeader) { setupState.leader = d.hrLeader; view(); return; }
    if (d.hrCol) { collectionOpen = d.hrCol === "close" ? null : d.hrCol; view(); ensureOverlay().scrollTop = 0; return; }
    if (d.hrCopy) {
      navigator.clipboard?.writeText(d.hrCopy).then(() => { t.textContent = "Copied"; }, () => { t.textContent = "Select and copy the code"; });
      return;
    }
    if (d.hrStory) return storyStep(d.hrStory);
    if (t.classList.contains("hr-pv-confirm")) return confirmPick();
    if (t.classList.contains("hr-pv-back")) return clearPick();
    if (t.classList.contains("hr-dv-open")) return openDeckView();
    if (t.classList.contains("hr-dv-close")) return closeDeckView();
    if (d.hrView !== undefined) { const p = pickOf(t); if (p) { if (pick?.key === p.key) clearPick(); else selectPick(t); } return; }
    if (t.classList.contains("hr-card") || t.classList.contains("hr-chip")) {
      const p = pickOf(t);
      if (p) { if (pick?.key === p.key) confirmPick(); else selectPick(t); return; }
    }
    if (d.hrDraft) return draftPick(d.hrDraft);
    if (d.hrStop) { const [i, j] = d.hrStop.split(",").map(Number); return run.coop ? coopVote(i, j) : enterStop(i, j); }
    if (d.hrReward !== undefined) { run.shownUnlocks = [...(run.newUnlocks || [])]; return claimReward(d.hrReward || null); }
    if (d.hrEvent !== undefined) {
      const o = EVENTS[run.event.id].options()[Number(d.hrEvent)];
      if (!o || o.disabled?.()) return;
      o.go();
      if (run && run.screen !== "fight") { save(); view(); }
      return;
    }
    if (d.hrRoad !== undefined) return roadChoose(Number(d.hrRoad));
    if (d.hrPick !== undefined) return pickCard(Number(d.hrPick));
    if (d.hrEnch) { run.enchanting.chosen = d.hrEnch; save(); return view(); }
    if (d.hrEnchantCard !== undefined) return applyEnchant(Number(d.hrEnchantCard));
    if (d.hrOathTake) return takeOath(d.hrOathTake);
    if (d.hrBlessTake) return takeBlessing(d.hrBlessTake);
    if (d.hrBless) {
      const box = t.closest(".hr-opt");
      box?.querySelectorAll(".hr-selected").forEach((b) => b.classList.remove("hr-selected"));
      t.classList.add("hr-selected");
      box?.parentElement?.querySelector(".hr-oath-take")?.remove();
      box?.insertAdjacentHTML("afterend", `<div class="hr-oath-take"><button type="button" data-hr-bless-take="${esc(d.hrBless)}">Take ${esc(BLESSINGS[d.hrBless]?.name || "this Blessing")}</button></div>`);
      return;
    }
    if (d.hrOath) {
      // v0.177: an Oath lasts the whole run, so the first click picks it and a second confirms.
      const box = t.closest(".hr-opt");
      box?.querySelectorAll(".hr-selected").forEach((b) => b.classList.remove("hr-selected"));
      t.classList.add("hr-selected");
      box?.parentElement?.querySelector(".hr-oath-take")?.remove();
      box?.insertAdjacentHTML("afterend", `<div class="hr-oath-take"><button type="button" data-hr-oath-take="${esc(d.hrOath)}">Take ${esc(OATHS[d.hrOath]?.name || "this Oath")}</button></div>`);
      return;
    }
    if (d.hrBuy) { const [kind, i] = d.hrBuy.split(":"); return buy(kind, Number(i)); }
    if (d.hrCamp === "rest") { heal(run.maxHp * ((heat() >= 2 ? 0.2 : 0.3) + (hasOath("hearth") ? 0.15 : 0))); return afterStop(); }
    if (d.hrCamp === "enchant") { startEnchant(3); save(); return view(); }
    if (d.hrCamp === "trim") { startPicking("remove"); save(); return view(); }
    const go = d.hrGo;
    if (go === "coop-host") return lobbyHost();
    if (go === "coop-join") return lobbyJoin();
    if (go === "coop-leave") return lobbyLeave();
    if (go === "coop-rejoin") return coopRejoin();
    if (go === "coop-begin") return coopHostStart();
    if (go === "begin") {
      if (!setupState.leader) return;
      newRun({ ...setupState });
      return view();
    }
    if (go === "daily") { newRun(dailyOpts()); return view(); }
    if (go === "code") {
      const opts = parseCode(document.getElementById("hrCodeInput")?.value);
      if (!opts) { const err = document.getElementById("hrCodeError"); if (err) err.hidden = false; return; }
      newRun(opts);
      return view();
    }
    if (go === "close") { hideOverlay(); window.CornTitle?.show(); return; }
    if (go === "map") { if (run?.screen === "pick") run.queue = run.queue.filter((q) => q !== "remove"); afterStop(); return; }
    if (go === "abandon") {
      if (!confirm(run?.coop ? "Abandon this run? It ends the run for your partner too." : "Abandon this run? It can't be resumed.")) return;
      if (run?.coop) { coopSend({ t: "abandon" }); if (net()?.active) window.CornOnline.leaveRoom(); }
      run = null; save(); view(); return;
    }
    if (run?.coop && (go === "new" || go === "finish") && net()?.active) window.CornOnline.leaveRoom();
    if (go === "new") { run = null; save(); view(); return; }
    if (go === "finish") { run = null; save(); hideOverlay(); if (window.CornTitle) window.CornTitle.show(); else try { showSetupScreen(true); } catch {} return; }
  }

  // ---- entry point on the Match Setup screen --------------------------------------------------
  function syncEntryButton() {
    const btn = $("hrEntry");
    if (btn) btn.textContent = run && !["over", "won"].includes(run.screen) ? "Resume Harvest Run" : "Harvest Run";
  }
  function openRun(opts) {
    if (opts?.faction && FACTIONS.includes(opts.faction) && !run) setupState.faction = opts.faction;
    // v0.180: a co-op fight needs its room; without one (closed or not connected) the old board
    // is a dead end, so show the run's waiting screen, which can go to the menu or abandon.
    if (run?.coop && run.screen === "fight" && !net()?.active) { run.screen = "fightwait"; save(); }
    // v0.186.4: coming back to a co-op run with no connection: rejoin its room straight away.
    if (run?.coop?.room && !net()?.active && !["over", "won"].includes(run.screen)) setTimeout(coopRejoin, 0);
    if (run && run.screen === "fight" && fightCfg()) { try { showSetupScreen(false); } catch {} hideOverlay(); return; }
    showOverlay();
    view();
  }
  function installEntry() {
    if ($("hrEntry")) return;
    const start = $("setupStartBtn");
    if (!start) return;
    const btn = document.createElement("button");
    btn.id = "hrEntry";
    btn.type = "button";
    btn.title = "Single-player roguelike: a run of short fights against the bot";
    btn.addEventListener("click", openRun);
    start.insertAdjacentElement("afterend", btn);
    syncEntryButton();
  }
  installEntry();
  document.addEventListener("DOMContentLoaded", installEntry);

  window.CornHarvestRun = {
    version: VERSION,
    get run() { return run; },
    get profile() { return profile; },
    open: openRun,
    newRun: (opts) => { newRun({ ...setupState, ...opts }); view(); return run; },
    draftPick, enterStop, claimReward, reachable, afterStop, startFight, startEnchant, applyEnchant, takeOath, pickCard, startPicking, buy, openShop,
    onCoopMessage, get lobby() { return lobby; },
    finishFight, fightCfg, factionCards, spawn, enchantedId, buildAct, bossOrder, endRun, scoreOf, dailyOpts, runCode, parseCode, REGIONS,
    EVENTS, ENCHANTS, OATHS, BOSSES, OBJECTIVES, PATRONS, sagaOf, oathText, cageLeader
  };
})();
