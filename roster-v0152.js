// v0.152 — a smaller roster for playtesting, 50-card decks, and a draw-per-turn rule.
//
//   Roster    Ten Leaders are playable: Darius, Seraphine, Oakheart, Nyx'a, Thalassa, Ondine,
//             Malgrith, Karzul, Zephyra and Voltaris. The other ten stay in LEADER_DB
//             (archived: true) with their decks, so old logs, rooms and tests still load.
//   Decks     each playable Leader's 30-card deck gains 20 cards (10 cards, 2 copies)
//             drafted from the archived Leaders of its faction: the two Leaders of a
//             faction took turns picking the card that fit best, 7 Units and 3 Spells or
//             Artifacts each. Fixed here so the decks are stable.
//   Ondine    Tidegate: your Units may be played on any empty Flood tile, draining it.
//   Voltaris  Stormgate: your Units may be played on any of your Tailwind tiles, using the
//             Tailwind up (v0.214; only those next to him before).
//   Draw      Setup › Rules › Draw per turn (1 or 2), for A/B tests.
(function () {
  "use strict";
  const VERSION = "0.152.0";
  if (!window.LEADER_DB || !window.DECK_DB || !window.CARD_DB) return;

  const PLAYABLE = ["humanum_darius", "humanum_seraphine", "elphin_oakheart", "nereid_leader", "nereid_ondine",
    "daemon_malgrith", "daemon_karzul", "sylph_zephyra", "sylph_voltaris", "elphin_nyxa"];
  for (const [id, leader] of Object.entries(window.LEADER_DB)) leader.archived = !PLAYABLE.includes(id);

  // ---- 50-card decks --------------------------------------------------------------------
  // "name" = 2 copies, "name:1" = 1 copy; the faction prefix is added below.
  const ADDED = {
    humanum_darius: ["knight_commander", "knight_errant", "vanguard_squire", "rose_squire", "war_engineer", "field_engineer", "volley_master", "lance_charge", "smiths_hammer", "aegis"],
    humanum_seraphine: ["lionheart_champion", "crossbowman", "longbowman", "eagle_eye_arbalest", "watchtower_archer", "arbalest_squad", "ballista", "tower_shield", "pinning_shot", "warhorse_barding"],
    // v0.152.5: Wildwood Surge ×3 and a second Seedcaller Druid instead of Twinned Arrows and
    // Moonshot, so Oakheart can grow the Forest The World Tree Awakens needs (a quarter of the board; 30% before v0.212).
    elphin_oakheart: ["canopy_runner", "shadowleaf_scout", "thorn_scout", "mistwalker", "nightblade_huntress", "moonbow_adept", "starfall_archer", "moonlit_volley", "wildwood_surge:3", "seedcaller_druid:1"],
    elphin_nyxa: ["huntmaster", "sylvan_archer", "hawkeye_sentinel", "canopy_sniper", "leafshot_novice", "starbloom_mystic", "moonlit_veil", "strike_from_the_leaves", "canopy_strike", "forest_ambush"],
    nereid_leader: ["brine_serpent", "shellback_turtle", "moray_ambusher", "coral_warden", "kraken_spawn", "brineblade_rogue", "eel_assassin", "mist_veil", "siren_song", "paralytic_sting"],
    nereid_ondine: ["siren_silence", "venom_siren", "wreck_siren", "tide_hexer", "leviathan", "ancient_kraken", "ink_shade", "crushing_tide", "tidal_bolt", "deep_sting"],
    daemon_malgrith: ["ember_sprite", "cinder_imp", "ember_whelp", "flame_warlock", "chittering_horror", "hellion_packlord", "imp_trickster", "searing_brand", "conflagration", "wildfire"],
    daemon_karzul: ["inferno_drake", "fire_dancer", "firebrand_cultist", "hellhound", "pyroclast_shaman", "gibbering_imp", "lesser_fiend", "hellfire_bolt", "scorched_earth", "imp_swarm"],
    sylph_zephyra: ["great_roc", "eyrie_sniper", "wind_runner", "skyguard_captain", "cliffside_watcher", "updraft", "windshear", "zephyr_mending", "crag_hermit:1", "thunderhawk:1", "peak_warden:1", "swooping_harrier:1"],
    // Gale Dancers make Tailwinds, which Stormgate needs.
    sylph_voltaris: ["gale_dancer", "crag_archer", "cloud_sentinel", "windborne_herald", "skyborn_scout", "kite_rider", "raise_the_crag", "stormfeather_cloak", "avalanche", "read_the_winds:1", "thunderhawk:1"]
  };
  const PREFIX = { Humanum: "humanum_", Elphin: "elphin_", Nereids: "nereid_", Daemons: "daemon_", Sylphs: "sylph_", Duneborn: "dune_", Dwarves: "dwarf_" };
  const DECK_SIZE = 50;
  const base = window.CornLeaderDecks?.decks || {};
  for (const [leaderId, extra] of Object.entries(ADDED)) {
    const leader = window.LEADER_DB[leaderId];
    const deck = window.DECK_DB[`leader_${leaderId}`];
    if (!leader || !deck || !base[leaderId]) continue;
    const ids = [...base[leaderId]];
    for (const entry of extra) {
      const [name, n] = entry.split(":");
      const id = PREFIX[leader.faction] + name;
      for (let i = 0; i < (Number(n) || 2); i++) ids.push(id);
    }
    deck.cardIds = ids.filter((id) => window.CARD_DB[id]);
    deck.targetSize = DECK_SIZE;
    if (deck.cardIds.length !== DECK_SIZE) console.warn(`roster: ${deck.id} has ${deck.cardIds.length} cards`);
  }
  // Leader decks are legal at 50; the old 30-card check would warn about them.
  if (typeof v026DeckLegality === "function") {
    const previousLegality = v026DeckLegality;
    v026DeckLegality = function (cardIds, faction) {
      const warnings = previousLegality.apply(this, arguments);
      if (cardIds.length !== DECK_SIZE) return warnings;
      return warnings.filter((w) => !/^Deck size/.test(w));
    };
  }

  // ---- only playable Leaders on the setup screen ----------------------------------------
  if (typeof v026FactionDecks === "function") {
    const previousDecks = v026FactionDecks;
    v026FactionDecks = function () {
      return (previousDecks.apply(this, arguments) || []).filter((d) => !(d.leaderDeck && window.LEADER_DB[d.leader]?.archived));
    };
  }
  if (typeof v025LeaderOptionsForFaction === "function") {
    const previousOptions = v025LeaderOptionsForFaction;
    v025LeaderOptionsForFaction = function (faction) {
      const list = previousOptions.apply(this, arguments) || [];
      const live = list.filter((l) => !l.archived);
      return live.length ? live : list;
    };
  }
  setTimeout(() => {
    for (const seat of ["P1", "P2", "P3", "P4", "P5", "P6"]) {
      try {
        if (typeof populateSetupLeaders === "function") populateSetupLeaders(seat);
        if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat);
        document.getElementById(`setup${seat}Leader`)?.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (error) { console.warn("roster:", error); }
    }
  }, 0);

  // ---- Ondine: Tidegate ------------------------------------------------------------------
  const ondine = window.LEADER_DB.nereid_ondine;
  if (ondine && !ondine.keywords?.Tidegate) {
    ondine.keywords = { ...(ondine.keywords || {}), Tidegate: 1 };
    ondine.text = `${(ondine.text || "").trim()} Tidegate: your Units may be played on any empty Flood tile, draining it.`.trim();
  }

  // ---- Voltaris: Stormgate ---------------------------------------------------------------
  const STORMGATE = "Your Units may be played on any of your Tailwind tiles. The Tailwind is used up.";
  if (window.KEYWORD_DB) window.KEYWORD_DB.Stormgate = { group: "Summoning", text: STORMGATE };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Stormgate = STORMGATE;
  const voltaris = window.LEADER_DB.sylph_voltaris;
  if (voltaris && !voltaris.keywords?.Stormgate) {
    voltaris.keywords = { ...(voltaris.keywords || {}), Stormgate: 1 };
    voltaris.text = `${(voltaris.text || "").trim()} Stormgate: your Units may be played on any of your Tailwinds, using it up.`.trim();
  }
  const stormLeader = (owner) => state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Stormgate"));
  const windAt = (h, owner) => (Array.isArray(state.tailwindTiles) ? state.tailwindTiles : []).find((t) => t.q === h.q && t.r === h.r && t.owner === owner);
  let spawning = null;
  function stormgate(h, owner) {
    if (!spawning || spawning.owner !== owner || spawning.card?.type !== "Unit") return false;
    return !!windAt(h, owner) && !!stormLeader(owner);
  }
  // ---- Oakheart: Rootcall (v0.152.3; reach 1 → 2 in v0.195) ---------------------------------
  const ROOT_REACH = 2;
  const ROOTCALL = "Your Units may be played on an empty Forest tile within 2 of this Leader.";
  if (window.KEYWORD_DB) window.KEYWORD_DB.Rootcall = { group: "Summoning", text: ROOTCALL };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Rootcall = ROOTCALL;
  const oakheart = window.LEADER_DB.elphin_oakheart;
  if (oakheart && !oakheart.keywords?.Rootcall) {
    oakheart.keywords = { ...(oakheart.keywords || {}), Rootcall: 1 };
    oakheart.text = `${(oakheart.text || "").trim()} Rootcall: your Units may be played on an empty Forest tile within 2 of him.`.trim();
  }
  function rootcall(h, owner) {
    if (!spawning || spawning.owner !== owner || spawning.card?.type !== "Unit") return false;
    const find = () => state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Rootcall")) || null;
    if (spawning.still && spawning.root === undefined) spawning.root = find();
    const lead = spawning.still ? spawning.root : find();
    return !!lead && distance(lead.pos, h) <= ROOT_REACH && terrainAt(h) === Terrain.FOREST;
  }

  if (typeof spawnSourceFor === "function" && typeof legalSpawns === "function" && typeof playUnitCardAt === "function") {
    const previousSource = spawnSourceFor;
    spawnSourceFor = function (h, owner) {
      return previousSource.apply(this, arguments) || (stormgate(h, owner) ? "Stormgate" : rootcall(h, owner) ? "Rootcall" : null);
    };
    const previousLegal = legalSpawns;
    legalSpawns = function (cardId, owner) {
      const outer = spawning;
      spawning = { card: CARD_DB[cardId], owner, still: true }; // still: nothing changes while the tiles are gone through, so he is looked up once
      try { return previousLegal.apply(this, arguments); } finally { spawning = outer; }
    };
    const previousPlay = playUnitCardAt;
    playUnitCardAt = function (cardIndex, pos) {
      const owner = state.activePlayer;
      const card = CARD_DB[state.players[owner]?.hand?.[cardIndex]];
      const outer = spawning;
      spawning = { card, owner };
      try {
        // Only Stormgate's own tiles: a tile some other rule allows keeps its Tailwind.
        const viaStorm = !!pos && stormgate(pos, owner);
        const viaRoot = !viaStorm && !!pos && rootcall(pos, owner) && !previousSource(pos, owner);
        const before = state.units.length;
        const result = previousPlay.apply(this, arguments);
        if (viaStorm && state.units.length > before) {
          state.tailwindTiles = state.tailwindTiles.filter((t) => !(t.q === pos.q && t.r === pos.r));
          log(`Stormgate: ${card.name} rides a Tailwind down at (${pos.q},${pos.r}); the wind is spent.`);
        }
        if (viaRoot && state.units.length > before) log(`Rootcall: ${card.name} steps out of the forest near Oakheart.`);
        return result;
      } finally { spawning = outer; }
    };
  }

  // ---- draw per turn ---------------------------------------------------------------------
  function ensureDrawInput() {
    if (document.getElementById("setupDrawPerTurn")) return;
    const mana = document.getElementById("setupStartingMana")?.closest("label");
    if (!mana) return;
    const label = document.createElement("label");
    label.innerHTML = 'Draw per turn <select id="setupDrawPerTurn"><option value="1" selected>1 (standard)</option><option value="2">2 (A/B test)</option></select>';
    mana.after(label);
  }
  ensureDrawInput();
  if (typeof readSetupConfig === "function") {
    const previousRead = readSetupConfig;
    readSetupConfig = function () {
      const cfg = previousRead.apply(this, arguments) || {};
      cfg.drawPerTurn = Math.max(1, Math.min(3, parseInt(document.getElementById("setupDrawPerTurn")?.value || "1", 10) || 1));
      return cfg;
    };
  }
  if (typeof startConfiguredMatch === "function") {
    const previousStart = startConfiguredMatch;
    startConfiguredMatch = function (config) {
      const result = previousStart.apply(this, arguments);
      try {
        state.drawPerTurn = Math.max(1, Number(config?.drawPerTurn) || 1);
        state.matchSetup = state.matchSetup || {};
        state.matchSetup.drawPerTurn = state.drawPerTurn;
        if (state.drawPerTurn > 1) log(`Rule: each player draws ${state.drawPerTurn} cards at the start of their turn.`);
      } catch {}
      return result;
    };
  }
  if (typeof startTurn === "function" && typeof drawCard === "function") {
    const previousTurn = startTurn;
    startTurn = function (playerId, first = false) {
      const result = previousTurn.apply(this, arguments);
      const extra = (Number(state?.drawPerTurn || state?.matchSetup?.drawPerTurn) || 1) - 1;
      if (!first && extra > 0 && !state.winner) for (let i = 0; i < extra; i++) drawCard(playerId);
      return result;
    };
  }

  // ---- the turn player's effects resolve first ------------------------------------------
  // At the start of a turn, everything the turn player's own cards do (Benediction, Tide and
  // Flameborn heals, Eyrie, auras) happens before Poison and Flame hurt their Units. Those
  // two are held back while the turn starts, then dealt in the order they came.
  const HELD = /^(Poison upkeep|Flame damage)$/;
  let held = null;
  if (typeof dealDamage === "function") {
    const previousDamage = dealDamage;
    dealDamage = function (source, target, amount, why) {
      if (held && !source && HELD.test(String(why || ""))) { held.push([target, amount, why]); return true; }
      return previousDamage.apply(this, arguments);
    };
  }
  if (typeof startTurn === "function") {
    const previousTurn = startTurn;
    startTurn = function () {
      if (held) return previousTurn.apply(this, arguments); // nested: the outer call deals them
      held = [];
      let result, queue;
      try { result = previousTurn.apply(this, arguments); }
      finally { queue = held; held = null; }
      for (const [target, amount, why] of queue) if (target?.alive && !state.winner) dealDamage(null, target, amount, why);
      if (queue.length) cleanupDead();
      return result;
    };
  }

  window.CornRoster = { version: VERSION, playable: PLAYABLE, added: ADDED, deckSize: DECK_SIZE };
})();
