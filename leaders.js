// v0.122 — Leaders: four per faction, one per archetype.
//
// Each faction now has four identities ("archetypes"). Every card carries an
// archetype tag (or "core" for cards any deck wants), and each Leader anchors
// one archetype. Draft mode (draft.js) uses the tags to steer card offers
// toward the drafted Leader.
//
// The 12 new Leaders' powers are written as keywords on the Leader, and each
// one hooks a single existing rule function, so they work the same for
// people and for the Playtest Bot (none of them needs the bot to plan).
// If a Leader is Silenced, its power switches off (hasKeyword respects Silence).
(function () {
  "use strict";

  const helpers = window.CornNewCards;
  if (!window.CARD_DB || !window.LEADER_DB || !helpers) return;

  // ---- archetypes ------------------------------------------------------------
  const ARCHETYPES = {
    Humanum: {
      formation: { name: "Formation", leader: "humanum_darius", text: "Shields, Taunt walls and Armour that hold a line." },
      healing: { name: "Faith", leader: "humanum_seraphine", text: "Healers and blessings that outlast the enemy." },
      archery: { name: "Archery", leader: "humanum_corwin", text: "Longbows and siege engines that strike from far away." },
      knights: { name: "Forge", leader: "humanum_aldreth", text: "Artifacts, the engineers who use abilities, and the knights they arm." }
    },
    Nereids: {
      tide: { name: "Tide", leader: "nereid_leader", text: "Water and Flood, and the Units that move through them." },
      currents: { name: "Currents", leader: "nereid_ondine", text: "Push, Pull and Reactive guards that control where the enemy stands." },
      assassins: { name: "Assassins", leader: "nereid_morwen", text: "Poison, Cloak and Stun to pick off one target at a time." },
      leviathans: { name: "Leviathans", leader: "nereid_ketos", text: "Huge sea creatures that heal in the water." }
    },
    Elphin: {
      archery: { name: "Archery", leader: "elphin_faelan", text: "Ranged Units that pick the enemy apart." },
      venom: { name: "Venom", leader: "elphin_nyxa", text: "Poison that wins the long fight." },
      grove: { name: "Grove", leader: "elphin_oakheart", text: "Roots, Taunt and treants: the forest as a wall." },
      ambush: { name: "Ambush", leader: "elphin_sylvae", text: "Fast Forestwalkers that strike from cover." }
    },
    Daemons: {
      flame: { name: "Flame", leader: "daemon_azhkar", text: "Set the board alight and fight in the fire." },
      sacrifice: { name: "Sacrifice", leader: "daemon_malgrith", text: "Last Wish Units that are meant to die." },
      swarm: { name: "Swarm", leader: "daemon_vex", text: "Cheap Imps and lesser daemons in numbers." },
      molten: { name: "Molten", leader: "daemon_karzul", text: "Flameborn brutes that grow stronger in fire." }
    }
  };

  const TAGS = {
    // Humanum
    humanum_legionnaire: "formation", humanum_shield_bearer: "formation", humanum_royal_commander: "formation",
    humanum_oathkeeper: "formation", humanum_bastion_knight: "formation", humanum_war_engineer: "formation",
    humanum_paladin: "healing", humanum_holy_light: "healing", humanum_divine_blessing: "healing", humanum_field_chaplain: "healing",
    humanum_longbowman: "archery", humanum_eagle_eye_arbalest: "archery", humanum_pinning_shot: "archery", humanum_sunlance_volley: "archery",
    humanum_war_engineer: "knights", humanum_cataphract: "knights", humanum_aegis: "knights", humanum_excalibur: "knights", humanum_rallying_standard: "knights",
    humanum_lionheart_champion: "knights", humanum_vanguard_squire: "knights",
    humanum_null_edict: "core", humanum_judgement_of_dawn: "core", humanum_call_to_arms: "core",
    // Nereids
    nereid_wavewalker: "tide", nereid_reef_scout: "tide", nereid_shoal_skirmisher: "tide", nereid_call_flood: "tide",
    nereid_water_sprite: "tide", nereid_floodblade: "tide",
    nereid_echoing_wave: "currents", nereid_riptide_lure: "currents", nereid_crashing_surge: "currents",
    nereid_sentinel: "currents", nereid_undertow_adept: "currents", nereid_tideguard: "currents",
    nereid_stalker: "assassins", nereid_brineblade_rogue: "assassins", nereid_mist_veil: "assassins",
    nereid_siren_song: "assassins", nereid_drowning_grip: "assassins", nereid_siren_silence: "assassins",
    nereid_water_wraith: "leviathans", nereid_coral_warden: "leviathans", nereid_leviathan: "leviathans", nereid_tide_hexer: "leviathans",
    nereid_tidal_bolt: "core", nereid_cleansing_tide: "core", nereid_void_current: "core", nereid_tidal_renewal: "core",
    nereid_maelstrom: "core", nereid_tidecaller: "core",
    // Elphin
    elphin_sylvan_archer: "archery", elphin_moonbow_adept: "archery", elphin_starbloom_mystic: "archery",
    elphin_venomblade: "venom", elphin_thorn_volley: "venom", elphin_duskleaf_ranger: "venom",
    elphin_briar_warden: "grove", elphin_ancient_treant: "grove", elphin_wildwood_sentinel: "grove", elphin_rootling_guard: "grove",
    elphin_binding_roots: "grove", elphin_thicket_grasp: "grove", elphin_thornsnare: "grove", elphin_heartwood_colossus: "grove",
    elphin_grove_healer: "grove",
    elphin_thorn_scout: "ambush", elphin_canopy_runner: "ambush", elphin_forest_ambush: "ambush", elphin_moonlit_veil: "ambush",
    elphin_verdant_mending: "core", elphin_grove_cleanse: "core", elphin_moonwell_ward: "core", elphin_wrath_of_the_wildwood: "core",
    // Daemons
    daemon_ember_whelp: "flame", daemon_hellhound: "flame", daemon_flame_warlock: "flame", daemon_scorched_earth: "flame",
    daemon_hellfire_bolt: "flame",
    daemon_cinder_imp: "swarm", daemon_pyre_zealot: "sacrifice", daemon_infernal_martyr: "sacrifice", daemon_immolate: "sacrifice",
    daemon_ashborn_thrall: "molten", daemon_brimstone_brute: "molten", daemon_molten_warden: "molten", daemon_abyssal_pyrelord: "molten",
    daemon_rain_of_cinders: "core"
  };
  for (const [id, tag] of Object.entries(TAGS)) if (CARD_DB[id]) CARD_DB[id].archetype = tag;
  // Existing Leaders get their archetype too.
  for (const [faction, set] of Object.entries(ARCHETYPES)) {
    for (const [tag, a] of Object.entries(set)) if (LEADER_DB[a.leader]) Object.assign(LEADER_DB[a.leader], { archetype: tag, faction });
  }

  // ---- powers for the original Leaders ---------------------------------------------
  // Darius, Thalassa and Azhkar were built for starter decks and fell to about
  // 25-35% in draft, so each gets a whole-board power that fits its archetype.
  const ORIGINAL_POWERS = {
    humanum_darius: { keyword: "ImperialGuard", text: "Shield. Imperial Guard: your Units with Shield or Taunt enter play with +1 Attack and +1 Health." },
    nereid_leader: { keyword: "TideSurge", append: " Tide Surge: your Units with Waterwalk or Floodwalk enter play with +1 Attack and +1 Health." },
    daemon_azhkar: { keyword: "PyreLegion", append: " Pyre Legion: your Units with Ignite enter play with +1 Health." }
  };
  // Faelan was the only Leader with Range 3 and topped every draft run (75%):
  // a Leader that shoots from 3 tiles away is very hard to pin down.
  if (LEADER_DB.elphin_faelan) {
    Object.assign(LEADER_DB.elphin_faelan, { range: 2, text: "Ranged (2). Forestwalk." });
    if (LEADER_DB.elphin_faelan.keywords?.Ranged) LEADER_DB.elphin_faelan.keywords.Ranged = 2;
  }
  for (const [id, power] of Object.entries(ORIGINAL_POWERS)) {
    const leader = LEADER_DB[id];
    if (!leader) continue;
    leader.keywords = { ...(leader.keywords || {}), [power.keyword]: 1 };
    leader.text = power.text || `${leader.text || ""}${power.append}`;
  }

  // ---- the 12 new Leaders ---------------------------------------------------------
  const L = (id, faction, archetype, name, attack, health, move, range, keywords, text, flavour) =>
    ({ id, faction, archetype, name, type: "Leader", attack, health, move, range, keywords, text, flavour });
  const NEW_LEADERS = [
    L("humanum_seraphine", "Humanum", "healing", "Seraphine, High Priestess", 2, 11, 2, 1, { Benediction: 2 },
      "Benediction: at the start of your turn, heal 2 to your two most damaged Units within 2 of her, herself included. Grace: any healing you do gives the Unit Shield, and healing past full Health gives +1 Attack and +1 Health (once a turn, and twice at most, per Unit). Eclipse (10 Mana, once): her healing Spells can target enemies, dealing double.", "Her prayers are answered before they are finished."),
    L("humanum_corwin", "Humanum", "archery", "Marshal Corwin", 2, 11, 2, 2, { Ranged: 2, VolleyCommand: 1 },
      "Ranged (2). Volley Command: your Ranged (2) Units that cost 3 or less enter play with Ranged (3).", "Loose on my mark. My mark is now."),
    L("humanum_aldreth", "Humanum", "knights", "Queen Aldreth, Forgemother", 2, 12, 2, 1, { Armour: 1, Forgemother: 2 },
      "Armour (1). Forgemother: your Artifacts cost 2 less (minimum 1) and draw you a card when played, and the first Artifact on each Unit also gives +1 Attack and +1 Health. Your Units' Expend abilities need 1 less AP.", "Every blade in the realm was blessed at her anvil."),
    L("nereid_ondine", "Nereids", "currents", "Ondine, Voice of the Deep", 2, 11, 2, 2, { Ranged: 2, Undertow: 1 },
      "Ranged (2). Undertow: an enemy your spell Pushes or Pulls takes 2 damage.", "The sea does not strike. It drags."),
    L("nereid_morwen", "Nereids", "assassins", "Morwen, the Drowned Blade", 3, 10, 3, 1, { Poison: 1, Executioner: 1 },
      "Poison (1). Executioner: your Units deal +1 combat damage to Stunned or Rooted enemies.", "She waits until you cannot run."),
    L("nereid_ketos", "Nereids", "leviathans", "Ketos, Leviathan-Keeper", 2, 13, 2, 1, { Waterwalk: 1, Deepcall: 1 },
      "Waterwalk. Deepcall: at the start of your turn, Flood a tile within 2, and your Tidemend Units heal 1 more.", "The deep follows him onto the land."),
    L("elphin_nyxa", "Elphin", "venom", "Nyx'a, Venomweaver", 2, 11, 2, 2, { Ranged: 2, Poison: 1, Venomweaver: 1 },
      "Ranged (2). Poison (1). Venomweaver: Poison your side applies is 1 stronger.", "Patience is the sharpest poison."),
    L("elphin_oakheart", "Elphin", "grove", "Oakheart the Elder", 2, 14, 2, 1, { Taunt: 1, Grovewarden: 1 },
      "Taunt. Grovewarden: your Units with Taunt, and your Units in Forest, gain Armour (1). Your Units with Taunt have +1 Attack.", "The oldest tree in the wood, and it remembers every axe."),
    L("elphin_sylvae", "Elphin", "ambush", "Sylvae, Moonshadow", 3, 10, 3, 1, { Forestwalk: 1, Ambush: 1 },
      "Forestwalk. Ambush: your Units with Forestwalk enter play with +1 Health. On your turn, your Units with Forestwalk, and your Units in Forest, have +1 Attack.", "You will see the leaves move. That is all."),
    L("daemon_malgrith", "Daemons", "sacrifice", "Malgrith, the Pyre Priest", 2, 11, 2, 1, { Flameborn: 1, PyreRite: 1 },
      "Flameborn. Pyre Rite: whenever one of your Units dies, deal 2 damage to an enemy next to it and set its tile aflame.", "Every death is a prayer."),
    L("daemon_vex", "Daemons", "swarm", "Vex, Mother of Imps", 2, 11, 2, 1, { Flameborn: 1, Broodmother: 1 },
      "Flameborn. Broodmother: at the start of every third turn, a Cinder Imp appears next to Vex, if you have none.", "She has never once been alone."),
    L("daemon_karzul", "Daemons", "molten", "Karzul, the Molten King", 3, 18, 2, 1, { Flameborn: 1, Ignite: 1, LavaStride: 1, KingsHeat: 1, MoltenBlade: 1, MoltenShield: 1, MoltenCrown: 1 },
      "Flameborn. Ignite. Lava Stride: when he moves outside a player zone, the tile he left and the tile he reaches catch fire. King's Heat: +1 Attack for each burning tile next to him; your Units standing on fire have +1 Attack. Molten Blade: his hits go through Armour, Shield and Plate, and Melt what they damage (it loses all three, and can't gain any until it is Cleansed). Molten Shield: Shield (1) toward each burning tile next to him. Molten Crown: your Units can be played on fire (not on fire he lit by moving this turn), putting out 1 burning tile for a 1-3 Mana Unit, 2 for 4-6 or 3 for 7+, the fire nearest him first. Your Flameborn Units light the tile they are played on, and have another +1 Attack on fire.", "His throne is still liquid.")
  ];
  for (const leader of NEW_LEADERS) {
    const art = helpers.placeholderArt(leader);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: leader.faction.toLowerCase(), watermark: leader.faction };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...leader, cardId: leader.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    LEADER_DB[leader.id] = entry;
  }

  const KEYWORDS = {
    Benediction: "At the start of your turn, heal X to your two most damaged Units within 2 of this Leader, the Leader included. Each Unit healed this way gains Shield.",
    VolleyCommand: "Your Ranged (2) Units that cost 3 or less enter play with Ranged (3).",
    Forgemother: "Your Artifacts cost X less (minimum 1) and draw you a card when played, and the first Artifact on each Unit also gives +1 Attack and +1 Health. Your Units' Expend abilities need 1 less AP.",
    Undertow: "An enemy your spell Pushes or Pulls takes 2 damage.",
    Executioner: "Your Units deal +1 combat damage to Stunned or Rooted enemies.",
    Deepcall: "At the start of your turn, Flood a tile within 2 of this Leader; your Tidemend Units heal 1 more.",
    Venomweaver: "Poison your side applies is 1 stronger.",
    Grovewarden: "Your Units with Taunt, and your Units in Forest, gain Armour (1). Your Units with Taunt have +1 Attack.",
    Ambush: "Your Units with Forestwalk enter play with +1 Health. On your turn, your Units with Forestwalk, and your Units in Forest, have +1 Attack.",
    PyreRite: "Whenever one of your Units dies, deal 2 damage to an enemy next to it and set its tile aflame.",
    Broodmother: "At the start of every third turn, a Cinder Imp appears next to this Leader, if you have none.",
    ImperialGuard: "Your Units with Shield or Taunt enter play with +1 Attack and +1 Health.",
    TideSurge: "Your Units with Waterwalk or Floodwalk enter play with +1 Attack and +1 Health.",
    PyreLegion: "Your Units with Ignite enter play with +1 Health.",
    MoltenCrown: "Your Units can be played on any empty Flame tile, except one Karzul lit by moving this turn. That puts out Flame tiles: 1 for a 1-3 Mana Unit, 2 for 4-6, 3 for 7+ (the tile it enters first, then the fire nearest him). Your Flameborn Units light the tile they are played on, and have +1 Attack while on Flame (as well as King's Heat's)."
  };
  for (const [name, text] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: "Leader", text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- helpers ----------------------------------------------------------------------
  function leaderWith(owner, keyword) {
    if (typeof state === "undefined" || !state?.units) return null;
    return state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, keyword)) || null;
  }
  const isWaterish = (h) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(h));
  const occupied = (h) => state.units.some((u) => u.alive && sameHex(u.pos, h));

  // ---- start-of-turn powers -------------------------------------------------------------
  function benediction(owner) {
    const lead = leaderWith(owner, "Benediction");
    if (!lead) return;
    const hurt = state.units
      // v0.180.4: she counts too (playtest: "she should heal herself if she meets requirements").
      .filter((u) => u.alive && u.owner === owner && u.health < u.maxHealth && distance(u.pos, lead.pos) <= 2)
      .sort((a, b) => (b.maxHealth - b.health) - (a.maxHealth - a.health) || a.id.localeCompare(b.id))
      .slice(0, 2);
    for (const unit of hurt) {
      healUnit(unit, keywordValue(lead, "Benediction", 2));
      // v0.150.6: a blessed Unit takes up the shield, which also lets it join Legion's March.
      if (!hasKeyword(unit, "Shield")) { unit.keywords = unit.keywords || {}; unit.keywords.Shield = 1; unit.blessedShield = true; }
    }
    if (hurt.length) log(`${lead.name}'s Benediction heals ${hurt.map((u) => u.name).join(" and ")}${hurt.some((u) => u.blessedShield) ? ", and they gain Shield" : ""}.`);
  }
  function deepcall(owner) {
    const lead = leaderWith(owner, "Deepcall");
    if (!lead) return;
    for (const u of state.units) {
      if (u.alive && u.owner === owner && u.type !== "Leader" && hasKeyword(u, "Tidemend") && isWaterish(u.pos) && u.health < u.maxHealth) {
        healUnit(u, 1);
      }
    }
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, owner));
    const tiles = allCells().filter((h) => distance(h, lead.pos) <= 2 && terrainAt(h) !== Terrain.MOUNTAIN && !isWaterish(h));
    if (!tiles.length) return;
    const near = (h) => foes.reduce((m, f) => Math.min(m, distance(h, f.pos)), 99);
    const best = [...tiles].sort((a, b) => near(a) - near(b) || a.q - b.q || a.r - b.r)[0];
    floodTile(best);
    log(`${lead.name}'s Deepcall floods (${best.q},${best.r}).`);
  }
  function broodmother(owner) {
    const lead = leaderWith(owner, "Broodmother");
    if (!lead || state.turnNumber % 3 !== 1 || !CARD_DB.daemon_cinder_imp) return;
    const imps = state.units.filter((u) => u.alive && u.owner === owner && u.cardId === "daemon_cinder_imp").length;
    if (imps >= 1) return;
    const spot = neighbors(lead.pos).find((h) => !occupied(h) && terrainAt(h) !== Terrain.MOUNTAIN && !isWaterish(h));
    if (!spot) return;
    const imp = makeUnitFromCard(CARD_DB.daemon_cinder_imp, owner, spot);
    state.units.push(imp);
    log(`${lead.name}'s Broodmother: a Cinder Imp crawls out at (${spot.q},${spot.r}).`);
  }
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (state.winner) return result;
    benediction(playerId);
    deepcall(playerId);
    broodmother(playerId);
    return result;
  };

  // ---- units entering play ------------------------------------------------------------------
  const previousMakeUnit = makeUnitFromCard;
  makeUnitFromCard = function (card, owner, pos) {
    const unit = previousMakeUnit.apply(this, arguments);
    if (unit.type !== "Leader" && hasKeyword(unit, "Ranged") && unit.range === 2 && (Number(card?.cost) || 0) <= 3 &&
        leaderWith(owner, "VolleyCommand")) {
      unit.range = 3;
      unit.keywords.Ranged = 3;
    }
    if (unit.type !== "Leader" && (hasKeyword(unit, "Shield") || hasKeyword(unit, "Taunt")) && leaderWith(owner, "ImperialGuard")) {
      unit.attack += 1; // v0.203: Health alone left him at 14% against the other Leaders
      unit.health += 1;
      unit.maxHealth += 1;
    }
    // Thalassa: the on-Water version still left her at 20% in draft; this one always applies.
    if (unit.type !== "Leader" && (hasKeyword(unit, "Waterwalk") || hasKeyword(unit, "Floodwalk")) && leaderWith(owner, "TideSurge")) {
      unit.attack += 1;
      unit.health += 1; // v0.203: with a remade deck and Attack alone she still won only 36%
      unit.maxHealth += 1;
    }
    // Sylvae: her ambushers were too fragile to survive the first hit (37% wins).
    if (unit.type !== "Leader" && hasKeyword(unit, "Forestwalk") && leaderWith(owner, "Ambush")) {
      unit.health += 1;
      unit.maxHealth += 1;
    }
    if (unit.type !== "Leader" && hasKeyword(unit, "Ignite") && leaderWith(owner, "PyreLegion")) {
      unit.health += 1;
      unit.maxHealth += 1;
    }
    if (unit.keywords?.Flameborn && leaderWith(owner, "MoltenCrown") && window.CornDaemons) {
      window.CornDaemons.ignite(pos, `${unit.name}'s Molten Crown`, owner);
    }
    return unit;
  };

  // ---- combat ---------------------------------------------------------------------------------
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    let value = previousAttackValue.apply(this, arguments);
    if (!unit || typeof state === "undefined" || !state) return value;
    if (state.activePlayer === unit.owner && unit.type !== "Leader" &&
        (terrainAt(unit.pos) === Terrain.FOREST || hasKeyword(unit, "Forestwalk")) && leaderWith(unit.owner, "Ambush")) value += 1;
    if (hasKeyword(unit, "Flameborn") && window.CornDaemons?.isAflame(unit.pos) && leaderWith(unit.owner, "MoltenCrown")) value += 1;
    if (unit.type !== "Leader" && hasKeyword(unit, "Taunt") && leaderWith(unit.owner, "Grovewarden")) value += 1;
    return value;
  };
  const previousArmour = armourReduction;
  armourReduction = function (defender) {
    let value = previousArmour.apply(this, arguments);
    if (defender && defender.type !== "Leader" && (terrainAt(defender.pos) === Terrain.FOREST || hasKeyword(defender, "Taunt")) &&
        leaderWith(defender.owner, "Grovewarden")) value += 1;
    return value;
  };
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    const execute = attacker && target && leaderWith(attacker.owner, "Executioner") &&
      ["Stun", "Root"].some((s) => target.statuses?.[s]); // not Poison: her deck poisons nearly everything (78% wins)
    if (!execute) return previousAttackUnit.apply(this, arguments);
    attacker.attack += 1;
    try {
      return previousAttackUnit.apply(this, arguments);
    } finally {
      attacker.attack -= 1;
    }
  };

  // ---- Aldreth's forge: Artifacts and Expend ------------------------------------------
  const previousEquip = equipArtifact;
  equipArtifact = function (card, unit) {
    const first = unit && !(unit.artifacts || []).length;
    const result = previousEquip.apply(this, arguments);
    const lead = unit && leaderWith(unit.owner, "Forgemother");
    if (lead && first && unit.type !== "Leader") {
      unit.attack += 1;
      unit.health += 1;
      unit.maxHealth += 1;
      window.CornBuffs?.note(unit, `${lead.name || "Aldreth"}'s Forgemother`, { attack: 1, health: 1 });
    }
    // An Artifact costs a card and adds no body; Forgemother gives the card back.
    if (lead && typeof drawCard === "function") {
      drawCard(unit.owner);
      log(`${lead.name}'s Forgemother: ${unit.owner} draws a card.`);
    }
    return result;
  };
  // Expend normally needs every AP unspent. With Forgemother, a Unit that has
  // spent 1 AP (moved one tile) and not attacked may still Expend.
  function withForgeAP(unit, run) {
    const eligible = unit && unit.alive && unit.attacksMade === 0 && !unit.expended &&
      unit.remainingAP === unit.move - 1 && unit.move > 1 && leaderWith(unit.owner, "Forgemother");
    if (!eligible) return run();
    const saved = unit.remainingAP;
    unit.remainingAP = unit.move;
    try {
      return run();
    } finally {
      if (unit.remainingAP === unit.move) unit.remainingAP = saved; // nothing was spent: put it back
    }
  }
  if (typeof expendSelected === "function") {
    const previousExpend = expendSelected;
    expendSelected = function () {
      const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
      return withForgeAP(unit, () => previousExpend.apply(this, arguments));
    };
  }
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      return withForgeAP(unit, () => previousAbilityInfo.apply(this, arguments));
    };
  }

  // ---- statuses, movement, deaths ----------------------------------------------------------------
  const previousApplyStatus = applyStatus;
  applyStatus = function (unit, name, value = 0, duration = null) {
    if (name === "Poison" && unit && typeof state !== "undefined" && state && isFoe(unit.owner, state.activePlayer) &&
        leaderWith(state.activePlayer, "Venomweaver")) {
      return previousApplyStatus.call(this, unit, name, (Number(value) || 1) + 1, duration);
    }
    return previousApplyStatus.apply(this, arguments);
  };
  // Ondine's Undertow. v0.209: 2 damage, not 1, and a dragged Unit has 1 less AP on its next turn (29% to 43% in 56 test games).
  const UNDERTOW = { damage: 2, slow: 1 };
  const previousForce = moveTargetByForce;
  moveTargetByForce = function (target, source, amount, modeName) {
    const before = target && { ...target.pos };
    const result = previousForce.apply(this, arguments);
    const lead = target && isFoe(target.owner, state.activePlayer) && leaderWith(state.activePlayer, "Undertow");
    if (lead && target.alive && !sameHex(before, target.pos)) {
      dealDamage(null, target, UNDERTOW.damage, `${lead.name}'s Undertow damage`);
      if (UNDERTOW.slow && target.alive && target.health > 0 && target.type !== "Leader") {
        target.statuses = { ...(target.statuses || {}), Dragged: { name: "Dragged", value: UNDERTOW.slow, duration: null } };
      }
      cleanupDead();
    }
    return result;
  };
  // Dragged: 1 less AP on its owner's next turn, never below 1. Once a turn, however often it was dragged. Leaders never are.
  const previousDraggedTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousDraggedTurn.apply(this, arguments), slowed = [];
    for (const u of (typeof state !== "undefined" && state?.units) || []) {
      const mark = u.owner === playerId && u.statuses?.Dragged;
      if (!mark) continue;
      delete u.statuses.Dragged;
      if (u.alive && u.remainingAP > 1) { u.remainingAP = Math.max(1, u.remainingAP - (Number(mark.value) || 1)); slowed.push(u.name); }
    }
    if (slowed.length) log(`Dragged: ${slowed.join(", ")} ${slowed.length === 1 ? "has" : "have"} 1 less AP this turn.`);
    return result;
  };
  let pyreDepth = 0;
  const previousCleanupDead = cleanupDead;
  cleanupDead = function () {
    const dying = (state?.units || [])
      .filter((u) => u.alive && u.health <= 0 && u.type !== "Leader" && leaderWith(u.owner, "PyreRite"))
      .map((u) => ({ owner: u.owner, pos: { ...u.pos }, name: u.name }));
    const result = previousCleanupDead.apply(this, arguments);
    if (!dying.length || pyreDepth > 6 || state.winner) return result;
    pyreDepth += 1;
    try {
      for (const d of dying) {
        const lead = leaderWith(d.owner, "PyreRite");
        if (!lead) continue;
        const target = state.units
          .filter((u) => u.alive && isFoe(u.owner, d.owner) && distance(u.pos, d.pos) <= 1)
          .sort((a, b) => distance(a.pos, d.pos) - distance(b.pos, d.pos) || a.health - b.health)[0];
        if (!target) continue;
        dealDamage(null, target, 2, `${lead.name}'s Pyre Rite (for ${d.name})`); // v0.203: 2, not 1 (21 to 41% in the test games)
        // v0.151: and the tile it stands on catches fire.
        try { window.CornDaemons?.ignite?.(target.pos, `${lead.name}'s Pyre Rite`, d.owner); } catch {}
      }
      cleanupDead();
    } finally {
      pyreDepth -= 1;
    }
    return result;
  };

  // ---- Forgemother: cheaper Artifacts --------------------------------------------------------------
  // Cards are shared between players, so the discount is a copy of the card
  // ("<id>__forged") swapped into the deck of the player whose Leader has it.
  function forgedVersion(id, discount) {
    const base = CARD_DB[id];
    if (!base || base.type !== "Artifact") return id;
    const forgedId = `${id}__forged${discount}`;
    if (!CARD_DB[forgedId]) {
      const copy = {};
      for (const k of Object.keys(base)) {
        if (["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image", "vanity"].includes(k)) continue;
        copy[k] = base[k];
      }
      Object.assign(copy, { id: forgedId, cardId: forgedId, cost: Math.max(1, (base.cost || 0) - discount), forgedFrom: id });
      const art = base.artOnlySrc || base.vanity?.art?.src;
      const thumb = base.thumbnailSrc || base.vanity?.thumbnail?.src || art;
      const vanity = { ...(base.vanity || {}) };
      helpers.lockPicture(vanity, ["art", "thumbnail"], { mode: "linked", src: art, fit: "cover" });
      helpers.lockPicture(copy, ["artOnlySrc", "image"], art);
      helpers.lockPicture(copy, ["thumbnailSrc"], thumb);
      helpers.lockPicture(copy, ["vanity"], vanity);
      CARD_DB[forgedId] = copy;
    }
    return forgedId;
  }
  function applyForgemother() {
    if (typeof state === "undefined" || !state?.players) return;
    for (const [seat, player] of Object.entries(state.players)) {
      const lead = leaderWith(seat, "Forgemother");
      if (!lead) continue;
      const discount = keywordValue(lead, "Forgemother", 2);
      for (const pile of ["deck", "hand"]) {
        if (Array.isArray(player[pile])) player[pile] = player[pile].map((id) => forgedVersion(id, discount));
      }
    }
  }
  const previousStartMatch = startConfiguredMatch;
  startConfiguredMatch = function () {
    const result = previousStartMatch.apply(this, arguments);
    applyForgemother();
    try { render(); } catch {}
    return result;
  };

  // Re-fill the Leader lists on screen now that the new Leaders exist.
  for (const seat of ["P1", "P2", "P3", "P4", "P5", "P6"]) {
    try { if (document.getElementById(`setup${seat}Faction`)) populateSetupLeaders(seat); } catch {}
  }

  window.CornLeaders = {
    version: "0.122.0",
    ARCHETYPES,
    leaders: NEW_LEADERS.map((l) => l.id),
    leadersFor: (faction) => Object.values(LEADER_DB).filter((l) => l.faction === faction).map((l) => l.id),
    archetypeOf: (id) => CARD_DB[id]?.archetype || LEADER_DB[id]?.archetype || "core",
    benediction
  };
})();
