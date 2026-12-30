// v0.131 — Sylphs: the fifth faction, storm-folk of the mountain peaks.
//
// Where the other factions own a terrain (Nereids water, Elphin forest, Daemons
// flame), the Sylphs own the sky and the peaks:
//   - Flying: they cross and stand on Mountains, which block everyone else.
//   - Gust and gust spells blow enemies in a straight line; an enemy that hits a
//     Unit, a Mountain or the board edge is slammed (a blow), and so is an enemy it hits.
//   - Static Units zap the nearest enemy whenever you cast a Spell, and Chain
//     lightning jumps from enemy to enemy.
//   - Perch Units fight better from a Mountain, and Cragcall raises new ones.
// Four archetypes, each with a Leader: Gale (Zephyra), Storm (Voltaris),
// Wings (Aeris) and Peaks (Nimbus). Rules: expansion-rules.js.
// 45 cards, four Leaders, a starter deck, a draft core, setup-screen support and bot hints.
// Art is placeholder until the paintings are saved (docs/art_prompts_v0_131.md).
(function () {
  "use strict";

  const helpers = window.CornNewCards;
  const addCard = window.CornExpansionCards?.addCard;
  if (!window.CARD_DB || !window.DECK_DB || !window.LEADER_DB || !helpers || !addCard) return;
  const F = "Sylphs";

  const U = (archetype, id, name, cost, attack, health, keywords, extra = {}) => ({
    id, name, faction: F, archetype, type: "Unit", cost, attack, health, move: 2,
    range: keywords.Ranged || 1, keywords, ...extra
  });
  const S = (archetype, id, name, cost, target, effectOrEffects, extra = {}) => ({
    id, name, faction: F, archetype, type: "Spell", cost, target,
    ...(Array.isArray(effectOrEffects) ? { effects: effectOrEffects } : { effect: effectOrEffects }), ...extra
  });
  const A = (archetype, id, name, cost, grants, extra = {}) => ({
    id, name, faction: F, archetype, type: "Artifact", cost, target: "ally",
    grants: { attack: 0, health: 0, move: 0, keywords: {}, ...grants }, ...extra
  });

  const CARDS = [
    // ---- Gale: Gust, Push and blows -----------------------------------------------------------
    U("gale", "sylph_zephyr_sprite", "Zephyr Sprite", 1, 1, 2, { Flying: 1, Gust: 1 },
      { text: "Flying. Gust (1).", flavour: "A breath of wind with opinions." }),
    U("gale", "sylph_windcaller_adept", "Windcaller Adept", 2, 1, 3, { Ranged: 2, Flying: 1, Gust: 1 },
      { text: "Ranged (2). Flying. Gust (1).", flavour: "She points, and the wind obeys." }),
    U("gale", "sylph_gale_dancer", "Gale Dancer", 2, 2, 3, { Flying: 1, Gust: 1, Tailwind: 1 },
      { text: "Flying. Gust (1). Tailwind.", flavour: "Her steps stir the air. Her partners stir the battlefield." }),
    U("gale", "sylph_gale_lancer", "Gale Lancer", 3, 3, 4, { Flying: 1, Gust: 1 },
      { move: 3, text: "Flying. Gust (1). Move 3.", flavour: "The lance hits. The wind finishes the job." }),
    U("gale", "sylph_cyclone_elemental", "Cyclone Elemental", 5, 3, 7, { Reactive: 1, Gust: 2 },
      { text: "Reactive. Gust (2).", flavour: "Walk into it and you'll walk out somewhere else." }),
    U("gale", "sylph_hurricane_djinn", "Hurricane Djinn", 6, 5, 7, { Flying: 1, Gust: 2 },
      { move: 3, text: "Flying. Gust (2). Move 3.", flavour: "It was bottled once. The bottle is still falling." }),
    S("gale", "sylph_gust_of_wind", "Gust of Wind", 1, "enemy", { kind: "gust", amount: 2, tailwind: true },
      { targetRange: 3, text: "Range 3. Blow target enemy 2 tiles straight away from the caster, leaving a Tailwind on each tile it leaves. A blow if it hits something.", flavour: "Not a strike. A suggestion, very firmly put." }),
    S("gale", "sylph_downburst", "Downburst", 3, "enemy", [{ kind: "damage", amount: 2 }, { kind: "gust", amount: 1 }],
      { text: "Deal 2 damage, then blow it 1 tile straight away. A blow if it hits something.", flavour: "The sky falls, briefly, on one person." }),
    S("gale", "sylph_galeforce", "Galeforce", 4, "enemy", { kind: "gust", amount: 1, radius: 1 },
      { text: "Blow target enemy and each enemy next to it 1 tile straight away from the caster. A blow for each that hits something.", flavour: "Hold on to something. Better yet, don't be there." }),
    A("gale", "sylph_whirlwind_blades", "Whirlwind Blades", 3, { attack: 1, keywords: { Gust: 1 } },
      { text: "Equipped Unit gains +1 Attack and Gust (1).", flavour: "Twin blades that sing the wind's song." }),

    // ---- Storm: Static and Chain lightning ----------------------------------------------------
    U("storm", "sylph_static_wisp", "Static Wisp", 1, 1, 2, { Flying: 1, Static: 1 },
      { text: "Flying. Static (1).", flavour: "Touch it. Go on. Everyone does once." }),
    U("storm", "sylph_stormcrow", "Stormcrow", 2, 2, 2, { Flying: 1, Static: 1 },
      { move: 3, text: "Flying. Static (1). Move 3.", flavour: "Crows gather before a storm. These ones bring it." }),
    U("storm", "sylph_storm_acolyte", "Storm Acolyte", 2, 2, 3, { Static: 1 },
      { text: "Static (1).", flavour: "Her hair stands on end. So will yours." }),
    U("storm", "sylph_spark_sentry", "Spark Sentry", 3, 2, 5, { Taunt: 1, Static: 1 },
      { text: "Taunt. Static (1).", flavour: "It hums. It crackles. It holds the pass." }),
    U("storm", "sylph_tempest_mage", "Tempest Mage", 4, 2, 5, { Ranged: 2, Static: 1 },
      { text: "Ranged (2). Static (1).", flavour: "Every spell she casts, the storm answers twice." }),
    U("storm", "sylph_thunderbird_matriarch", "Thunderbird Matriarch", 6, 5, 7, { Flying: 1, Static: 1 },
      { move: 3, text: "Flying. Static (1). Move 3.", flavour: "Her wingbeat is the thunder. Her eyes are the lightning." }),
    U("storm", "sylph_storm_titan", "Storm Titan", 7, 6, 8, { Flying: 1, Static: 2 },
      { text: "Flying. Static (2).", flavour: "The storm, given a body and a grudge." }),
    S("storm", "sylph_arc_bolt", "Arc Bolt", 2, "enemy", { kind: "chain", amount: 2, jumps: 1, reach: 2 },
      { text: "Deal 2 damage, then 2 damage to the nearest other enemy within 2 of it (Chain 1).", flavour: "It never strikes just once." }),
    S("storm", "sylph_thunderclap", "Thunderclap", 2, "enemy", { kind: "damage_status", amount: 1, status: "Stun", duration: 1 },
      { text: "Deal 1 damage. Stun (1).", flavour: "The sound alone knocks men flat." }),
    S("storm", "sylph_chain_lightning", "Chain Lightning", 3, "enemy", { kind: "chain", amount: 2, jumps: 2, reach: 2 },
      { text: "Deal 2 damage, then jump twice: 2 damage to the nearest other enemy within 2 of the last one hit (Chain 2).", flavour: "Three strikes. One spell." }),
    S("storm", "sylph_eye_of_the_storm", "Eye of the Storm", 5, "enemy", { kind: "area", amount: 2, radius: 1 },
      { text: "Deal 2 damage to target enemy and each enemy next to it.", flavour: "Calm in the middle. Nowhere else." }),
    S("storm", "sylph_storm_front", "Storm Front", 6, "enemy", { kind: "chain", amount: 3, jumps: 3, reach: 2 },
      { targetRange: 3, text: "Range 3. Deal 3 damage, then jump three times: 3 damage each to the nearest other enemy within 2 of the last one hit (Chain 3).", flavour: "The whole sky, turned on you." }),
    A("storm", "sylph_thunder_aegis", "Thunder Aegis", 3, { attack: 1, keywords: { Static: 1 } },
      { text: "Equipped Unit gains +1 Attack and Static (1).", flavour: "A shield that strikes back before you do." }),

    // ---- Wings: Flying, speed and Tailwind ------------------------------------------------------
    U("wings", "sylph_skyborn_scout", "Skyborn Scout", 1, 2, 1, { Flying: 1 },
      { move: 3, text: "Flying. Move 3.", flavour: "First to the fight. First to the feast." }),
    U("wings", "sylph_kite_rider", "Kite Rider", 2, 2, 2, { Flying: 1 },
      { move: 3, text: "Flying. Move 3.", flavour: "Silk, string and nerve." }),
    U("wings", "sylph_wind_runner", "Wind Runner", 3, 2, 4, { Flying: 1, Tailwind: 1 },
      { move: 3, text: "Flying. Tailwind. Move 3.", flavour: "Run with her and you'll never tire." }),
    U("wings", "sylph_thunderhawk", "Thunderhawk", 3, 3, 3, { Flying: 1, FirstStrike: 1 },
      { move: 3, text: "Flying. First Strike. Move 3.", flavour: "It dives faster than the thunder that follows." }),
    U("wings", "sylph_windborne_herald", "Windborne Herald", 3, 2, 4, { Flying: 1, Tailwind: 1 },
      { text: "Flying. Tailwind.", flavour: "Where she flies, the whole host follows faster." }),
    U("wings", "sylph_skyguard_captain", "Skyguard Captain", 4, 3, 5, { Flying: 1, Tailwind: 1 },
      { text: "Flying. Tailwind.", flavour: "Wing to wing, and never a feather out of place." }),
    U("wings", "sylph_swooping_harrier", "Swooping Harrier", 4, 3, 4, { Flying: 1, FirstStrike: 1, Gust: 1 },
      { move: 3, text: "Flying. First Strike. Gust (1). Move 3.", flavour: "Talons first. Then the wind." }),
    U("wings", "sylph_great_roc", "Great Roc", 6, 5, 6, { Flying: 1, Gust: 2 },
      { move: 3, text: "Flying. Gust (2). Move 3.", flavour: "Its shadow covers the valley. Its wings clear it." }),
    S("wings", "sylph_second_wind", "Second Wind", 4, "ally", { kind: "revive", maxCost: 4 },
      { text: "Return the most expensive Unit that costs 4 or less from your graveyard to play on an empty tile next to target allied Unit.", flavour: "The wind remembers every wing it ever carried." }),
    S("wings", "sylph_updraft", "Updraft", 1, "ally", { kind: "gain_ap", amount: 2 },
      { text: "Target allied Unit gains 2 AP this turn.", flavour: "Ride the rising air." }),
    A("wings", "sylph_stormfeather_cloak", "Stormfeather Cloak", 2, { health: 1, move: 1, keywords: { Flying: 1 } },
      { text: "Equipped Unit gains +1 Health, +1 Move and Flying.", flavour: "Woven from the feathers of a hundred storms." }),

    // ---- Peaks: Mountains, Perch and Cragcall ----------------------------------------------------
    U("peaks", "sylph_cliffside_watcher", "Cliffside Watcher", 1, 1, 2, { Flying: 1, Perch: 1 },
      { text: "Flying. Perch.", flavour: "From up there, she sees everything coming." }),
    U("peaks", "sylph_cloud_sentinel", "Cloud Sentinel", 2, 2, 3, { Flying: 1, Taunt: 1, Perch: 1 },
      { move: 1, text: "Flying. Taunt. Perch. Move 1.", flavour: "It guards the high passes. It has never been passed." }),
    U("peaks", "sylph_crag_archer", "Crag Archer", 3, 2, 4, { Ranged: 2, Flying: 1, Perch: 1 },
      { text: "Ranged (2). Flying. Perch.", flavour: "Arrows fall further from a mountaintop." }),
    U("peaks", "sylph_crag_hermit", "Crag Hermit", 3, 3, 4, { Flying: 1, Taunt: 1, Cragcall: 1 },
      { text: "Flying. Taunt. Cragcall.", flavour: "He sings to the stone, and the stone stands up." }),
    U("peaks", "sylph_peak_warden", "Peak Warden", 4, 4, 6, { Flying: 1, Taunt: 1, Armour: 1, Perch: 1 },
      { move: 1, text: "Flying. Taunt. Armour (1). Perch. Move 1.", flavour: "The mountain has a guardian. The guardian has a mountain." }),
    U("peaks", "sylph_eyrie_sniper", "Eyrie Sniper", 5, 2, 5, { Ranged: 3, Flying: 1, Perch: 1 },
      { text: "Ranged (3). Flying. Perch.", flavour: "Three valleys away, and still too close." }),
    U("peaks", "sylph_thunderpeak_colossus", "Thunderpeak Colossus", 5, 5, 7, { Flying: 1, Armour: 1, Perch: 1, Cragcall: 1 },
      { move: 1, text: "Flying. Armour (1). Perch. Cragcall. Move 1.", flavour: "A mountain that decided to come down and fight." }),
    S("peaks", "sylph_raise_the_crag", "Raise the Crag", 1, "tile", [{ kind: "crag" }, { kind: "draw", amount: 1 }],
      { targetRange: 1, text: "Range 1. An empty tile becomes a Mountain (not Water, a Mana Well, a Building or a player zone). Draw a card.", flavour: "The ground rises up to meet the sky." }),
    S("peaks", "sylph_avalanche", "Avalanche", 3, "enemy", { kind: "damage_if", amount: 3, bonus: 5, when: "mountain" },
      { text: "Deal 3 damage, or 5 if the target is on or next to a Mountain.", flavour: "The mountain shrugs." }),
    S("peaks", "sylph_cloud_shrine", "Cloud Shrine", 3, "ally", [{ kind: "heal", amount: 3 }, { kind: "buff", keywords: { Flying: 1 } }],
      { text: "Heal (3). Target allied Unit gains Flying.", flavour: "Pray at the summit, and leave with wings." }),

    // ---- Core -----------------------------------------------------------------------------------
    U("core", "sylph_windwall_guardian", "Windwall Guardian", 4, 3, 6, { Taunt: 1, Tailwind: 1 },
      { text: "Taunt. Tailwind.", flavour: "A wall of wind. Nothing passes it except allies, faster." }),
    S("core", "sylph_windshear", "Windshear", 2, "enemy", { kind: "damage", amount: 2 },
      { text: "Deal 2 damage.", flavour: "Air, sharpened." }),
    S("core", "sylph_zephyr_mending", "Zephyr Mending", 2, "ally", [{ kind: "heal", amount: 3 }, { kind: "gain_ap", amount: 1 }],
      { text: "Target an allied Unit on a Mountain. Heal (3). It gains 1 AP this turn.", flavour: "A cool breeze off the peak, and the wound is gone.", targetOnMountain: true })
  ];
  for (const card of CARDS) addCard(card, "sylphs-v0.131");

  // v0.147.3: cards marked targetOnMountain only target Units standing on a Mountain
  // (Sylphs heal on the peaks; it was a cheap answer to their weakness elsewhere).
  if (typeof legalSpellTargets === "function") {
    const previousTargets = legalSpellTargets;
    legalSpellTargets = function (cardId, owner, source) {
      const list = previousTargets.apply(this, arguments);
      if (!window.CARD_DB?.[cardId]?.targetOnMountain) return list;
      return (list || []).filter((u) => u?.pos && terrainAt(u.pos) === Terrain.MOUNTAIN);
    };
  }

  // ---- Leaders ----------------------------------------------------------------------------------
  const L = (id, archetype, name, attack, health, move, range, keywords, text, flavour) =>
    ({ id, faction: F, archetype, name, type: "Leader", attack, health, move, range, keywords, text, flavour });
  const LEADERS = [
    L("sylph_zephyra", "gale", "Zephyra, the Gale Queen", 3, 11, 2, 2, { Ranged: 2, Flying: 1, Gust: 1, Galeforce: 1 },
      "Ranged (2). Flying. Gust (1). Galeforce: your blows deal 2 damage instead of 1, and every Gust leaves a Tailwind on each tile it blows an enemy off.",
      "She doesn't fight the wind. She is the wind."),
    L("sylph_voltaris", "storm", "Voltaris, Storm Herald", 2, 11, 2, 2, { Ranged: 2, Flying: 1, Conductor: 1 },
      "Ranged (2). Flying. Conductor: your Chain spells jump one extra time, and your Static Units deal 1 more damage.",
      "Thunder is just the sky clearing its throat before he speaks."),
    L("sylph_aeris", "wings", "Aeris, Wing-Marshal", 3, 11, 3, 1, { Flying: 1, Skyhost: 1 },
      "Flying. Skyhost: your Flying Units enter play with +1 Attack.",
      "A thousand wings, and every one of them answers to her."),
    L("sylph_nimbus", "peaks", "Nimbus, Keeper of the Eyrie", 2, 13, 2, 1, { Flying: 1, Perch: 1, Eyrie: 1 },
      "Flying. Perch. Eyrie: at the start of your turn, if no Mountain is next to Nimbus, raise one on an empty tile next to it. Then your Units on a Mountain heal 1.",
      "He has lived on the mountaintop so long, the mountain follows him down.")
  ];
  for (const leader of LEADERS) {
    const art = helpers.placeholderArt(leader);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: "sylphs", watermark: F };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...leader, cardId: leader.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.LEADER_DB[leader.id] = entry;
  }
  const LEADER_KEYWORDS = {
    Galeforce: "Your blows deal 2 damage instead of 1, and every Gust leaves a Tailwind on each tile it blows an enemy off.",
    Conductor: "Your Chain spells jump one extra time, and your Static Units deal 1 more damage.",
    Skyhost: "Your Flying Units enter play with +1 Attack.",
    Eyrie: "At the start of your turn, if no Mountain is next to this Leader, raise one on an empty tile next to it. Then your Units on a Mountain heal 1."
  };
  for (const [name, text] of Object.entries(LEADER_KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: "Leader", text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }
  // Skyhost: Flying Units enter play with +1 Attack.
  const previousMakeUnit = makeUnitFromCard;
  makeUnitFromCard = function (card, owner) {
    const unit = previousMakeUnit.apply(this, arguments);
    if (unit.type !== "Leader" && card?.type !== "Leader" && unit.keywords?.Flying && typeof state !== "undefined" && state?.units &&
        state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Skyhost"))) unit.attack += 1;
    return unit;
  };

  // ---- archetypes and draft ------------------------------------------------------------------------
  if (window.CornLeaders?.ARCHETYPES) {
    window.CornLeaders.ARCHETYPES[F] = {
      gale: { name: "Gale", leader: "sylph_zephyra", text: "Gust and wind spells that throw the enemy into walls, Mountains and each other." },
      storm: { name: "Storm", leader: "sylph_voltaris", text: "Static Units and Chain lightning: every Spell you cast strikes twice." },
      wings: { name: "Wings", leader: "sylph_aeris", text: "Fast Flying Units and Tailwind that hit anywhere on the board." },
      peaks: { name: "Peaks", leader: "sylph_nimbus", text: "Raise Mountains and hold them: Perch Units fight best from the peaks." }
    };
  }
  if (window.CornDraft?.CORE) {
    window.CornDraft.CORE[F] = ["sylph_zephyr_sprite", "sylph_zephyr_sprite", "sylph_windcaller_adept", "sylph_windcaller_adept",
      "sylph_skyborn_scout", "sylph_storm_acolyte", "sylph_cloud_sentinel", "sylph_gale_lancer", "sylph_arc_bolt", "sylph_zephyr_mending"];
  }
  if (Array.isArray(window.CornSim?.FACTIONS) && !window.CornSim.FACTIONS.includes(F)) window.CornSim.FACTIONS.push(F);

  // ---- starter deck (30) ------------------------------------------------------------------------------
  const x = (n, id) => Array(n).fill(id);
  window.DECK_DB.sylphs_starter = {
    id: "sylphs_starter",
    name: "Sylphs Starter Deck",
    faction: F,
    targetSize: 30,
    locked: true,
    description: "Flying skirmishers, Gust that throws enemies into walls, and storm spells that set off Static.",
    cardIds: [
      ...x(3, "sylph_zephyr_sprite"), ...x(2, "sylph_skyborn_scout"), ...x(1, "sylph_updraft"),
      ...x(3, "sylph_windcaller_adept"), ...x(2, "sylph_cloud_sentinel"), ...x(2, "sylph_storm_acolyte"), ...x(2, "sylph_arc_bolt"), ...x(2, "sylph_gust_of_wind"),
      ...x(3, "sylph_gale_lancer"), ...x(2, "sylph_thunderhawk"), ...x(2, "sylph_crag_archer"),
      ...x(2, "sylph_tempest_mage"), ...x(2, "sylph_windwall_guardian"), ...x(1, "sylph_chain_lightning"),
      ...x(1, "sylph_great_roc")
    ]
  };
  if (window.FACTION_DB?.[F]) window.FACTION_DB[F].theme = "wind, storm, Flying, mountain peaks";

  // ---- setup screens --------------------------------------------------------------------------------------
  function addFactionOption(select) {
    if (!select || [...select.options].some((o) => o.value === F)) return;
    const option = document.createElement("option");
    option.value = F;
    option.textContent = F;
    select.appendChild(option);
  }
  const addFactionOptions = () => document.querySelectorAll('select[id^="setupP"][id$="Faction"]').forEach(addFactionOption);
  addFactionOptions();
  if (typeof msSetupSeatFieldsetHtml === "function") {
    const previousFieldset = msSetupSeatFieldsetHtml;
    msSetupSeatFieldsetHtml = function () {
      const html = previousFieldset.apply(this, arguments);
      return html.replace(/(<select id="setupP\dFaction">)([\s\S]*?)(<\/select>)/, (m, open, body, close) =>
        body.includes(`value="${F}"`) ? m : `${open}${body}<option value="${F}">${F}</option>${close}`);
    };
  }
  const setupScreen = document.getElementById("setupScreen");
  if (setupScreen) new MutationObserver(addFactionOptions).observe(setupScreen, { childList: true, subtree: true });
  if (typeof v026PopulateSetupDecks === "function") {
    const previousPopulateDecks = v026PopulateSetupDecks;
    v026PopulateSetupDecks = function (player) {
      const result = previousPopulateDecks.apply(this, arguments);
      const faction = document.getElementById(`setup${player}Faction`)?.value;
      const deckEl = document.getElementById(`setup${player}Deck`);
      if (faction === F && deckEl && [...deckEl.options].some((o) => o.value === "sylphs_starter")) deckEl.value = "sylphs_starter";
      return result;
    };
  }
  if (typeof v066KnownFaction === "function") {
    const previousKnown = v066KnownFaction;
    v066KnownFaction = function (faction) { return faction === F || previousKnown.apply(this, arguments); };
  }

  // ---- board look ---------------------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    .unit-token.v067-token.unit-faction-sylphs .body { fill: rgba(34, 32, 78, .97); stroke: #c9b8ff; }
    .unit-faction-sylphs .v067-token-ring { stroke: rgba(214, 200, 255, .95); }
    .unit-faction-sylphs .v067-token-glyph { fill: #f1ecff; }
    [data-faction="Sylphs"] { --fc: #b9a8ff; --fd: #2a2458; }
    .vp-f-sylphs { --vp-faction: #b9a8ff; }
  `;
  document.head.appendChild(style);

  // ---- Playtest Bot -----------------------------------------------------------------------------------------------
  // Raise the Crag is only worth casting with Perch Units in hand's reach or a Leader to wall in.
  if (typeof v058CardPriority === "function") {
    const previousPriority = v058CardPriority;
    v058CardPriority = function (card) {
      const base = previousPriority.apply(this, arguments);
      if (card?.faction !== F || typeof state === "undefined" || !state?.units) return base;
      const owner = state.activePlayer;
      const mine = state.units.filter((u) => u.alive && u.owner === owner);
      const foes = state.units.filter((u) => u.alive && isFoe(u.owner, owner));
      if (card.id === "sylph_raise_the_crag") {
        const perchers = mine.filter((u) => hasKeyword(u, "Perch")).length;
        const lead = mine.find((u) => u.type === "Leader");
        const threatened = lead && foes.some((f) => distance(f.pos, lead.pos) <= 3);
        return perchers || threatened ? base + 10 : -9999;
      }
      if (card.type === "Spell" && mine.some((u) => hasKeyword(u, "Static"))) return base + 12;
      return base;
    };
  }

  // v0.142 — Sylphs (storm): the storm casters reach further. (Windcaller
  // Adept 1/4 -> 2/4 as well overshot to 59% in bot games, so it was left out.)
  {
    const tempest = window.CARD_DB?.sylph_tempest_mage;
    if (typeof window.CornAddDraw === "function") window.CornAddDraw("sylph_updraft"); // v0.143: more draw
    if (tempest && !tempest.keywords?.Conduit) {
      tempest.keywords = { ...(tempest.keywords || {}), Conduit: 1 };
      tempest.text = `${(tempest.text || "").trim()} Conduit (1).`;
    }
  }

  window.CornSylphs = { version: "0.131.0", ids: CARDS.map((c) => c.id), leaders: LEADERS.map((l) => l.id) };
})();
