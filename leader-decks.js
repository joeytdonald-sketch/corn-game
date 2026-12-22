// v0.147 Leader decks (playtest request: "a deck for each Leader ... the old
// decks are not great").
//
// - One 30-card deck per Leader (20 in all), built from that Leader's
//   archetype first (2 copies each), then core cards, then the faction's best
//   other cards to fill the Mana curve, with at least 8 Spells and some draw.
// - Three new core draw Spells for the factions that had no draw outside one
//   archetype, each in its faction's style: Dark Tidings (Daemons: hurt your
//   own Unit, draw 2), Tide Augury (Nereids: draw 2, Absorb for 1 more) and
//   Read the Winds (Sylphs: draw 2, 1 more if the target has Flying).
//   A condition only ever adds; the self-damage card costs 1 instead of 2.
// - The deck dropdown lists the Leader decks first. Picking a Leader switches
//   to that Leader's deck, unless a draft, an upload or an older deck is chosen.
(function () {
  "use strict";

  const VERSION = "0.147.1";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || !window.LEADER_DB) return;

  // ---- new core draw Spells -------------------------------------------------------
  // Each has a rider in its faction's style (playtest note: "consider faction
  // identities when making cards").
  const CARDS = [
    {
      // Daemons pay in blood (Sacrifice): hurt your own Unit for the cards.
      id: "daemon_dark_tidings", name: "Dark Tidings", faction: "Daemons", type: "Spell", cost: 1, archetype: "core",
      target: "ally", effects: [{ kind: "damage", amount: 1 }, { kind: "draw", amount: 2 }],
      text: "Deal 1 damage to target allied Unit or Leader. Draw 2.",
      flavour: "The pit always has news. It always takes something for it."
    },
    {
      // Nereids draw on the water beneath them (Absorb).
      id: "nereid_tide_augury", name: "Tide Augury", faction: "Nereids", type: "Spell", cost: 2, archetype: "core",
      target: "ally", effects: [{ kind: "draw", amount: 2 }, { kind: "bonus_draw", amount: 1, when: "absorb" }],
      text: "Draw 2. Absorb: if the target ally stands on Water or Flood, draw 1 more (a Flood tile is used up).",
      flavour: "Read the foam before it is gone."
    },
    {
      // Sylphs: the winged read the wind best.
      id: "sylph_read_the_winds", name: "Read the Winds", faction: "Sylphs", type: "Spell", cost: 2, archetype: "core",
      target: "ally", effects: [{ kind: "draw", amount: 2 }, { kind: "bonus_draw", amount: 1, when: "flying" }],
      text: "Draw 2. If the target ally has Flying, draw 1 more.",
      flavour: "Every gust carries a rumour from the valley."
    }
  ];

  // bonus_draw: draw more when the target meets the card's condition.
  if (typeof resolveSingleSpellEffect === "function") {
    const previousResolve = resolveSingleSpellEffect;
    resolveSingleSpellEffect = function (card, effect, target) {
      if (effect?.kind !== "bonus_draw") return previousResolve.apply(this, arguments);
      let met = false;
      try {
        if (effect.when === "flying") met = !!(target && hasKeyword(target, "Flying"));
        if (effect.when === "absorb" && target?.pos) {
          const t = terrainAt(target.pos);
          met = t === Terrain.WATER || t === Terrain.FLOOD;
          if (met) {
            if (t === Terrain.FLOOD && typeof consumeFloodTile === "function") consumeFloodTile(target.pos);
            log(`${target.name} Absorbs ${t === Terrain.FLOOD ? "the Flood" : "Water"} at (${target.pos.q},${target.pos.r}) for ${card.name}.`);
          }
        }
      } catch (error) { console.warn("leader-decks bonus_draw:", error); }
      if (!met) return undefined;
      return previousResolve.call(this, card, { kind: "draw", amount: effect.amount || 1 }, target);
    };
  }

  for (const card of CARDS) {
    if (db[card.id]) continue;
    if (helpers?.placeholderArt) {
      const art = helpers.placeholderArt(card);
      const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
      const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
      helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
      const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
      helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
      helpers.lockPicture(entry, ["vanity"], vanity);
      db[card.id] = entry;
    } else {
      db[card.id] = { ...card, cardId: card.id };
    }
  }

  // ---- the decks (generated, then fixed here so they are stable) ---------------------
  const DECKS = {
    "humanum_darius": ["humanum_shield_bearer", "humanum_shield_bearer", "humanum_shieldwall_recruit", "humanum_shieldwall_recruit", "humanum_legionnaire", "humanum_legionnaire", "humanum_muster_the_levy", "humanum_phalanx_veteran", "humanum_phalanx_veteran", "humanum_steady_the_line", "humanum_war_council", "humanum_war_council", "humanum_call_to_arms", "humanum_call_to_arms", "humanum_line_hoplite", "humanum_line_hoplite", "humanum_oathkeeper", "humanum_oathkeeper", "humanum_testudo", "humanum_testudo", "humanum_phalanx_sergeant", "humanum_phalanx_sergeant", "humanum_royal_commander", "humanum_royal_commander", "humanum_bastion_knight", "humanum_bastion_knight", "humanum_iron_centurion", "humanum_iron_centurion", "humanum_tower_warden", "humanum_tower_warden"],
    "nereid_leader": ["nereid_brine_skimmer", "nereid_reef_runner", "nereid_reef_scout", "nereid_shoal_skirmisher", "nereid_water_sprite", "nereid_call_flood", "nereid_pearl_diver", "nereid_spring_tide", "nereid_tide_augury", "nereid_tide_augury", "nereid_wavewalker", "nereid_wavewalker", "nereid_drowned_sentry", "nereid_drowned_sentry", "nereid_flood_priestess", "nereid_flood_priestess", "nereid_floodblade", "nereid_floodblade", "nereid_floodtide_runner", "nereid_floodtide_runner", "nereid_tidal_lancer", "nereid_tidal_lancer", "nereid_void_current", "nereid_void_current", "nereid_water_wraith", "nereid_maelstrom", "nereid_maelstrom", "nereid_tidebreaker", "nereid_tidebreaker", "nereid_reef_colossus"],
    "elphin_faelan": ["elphin_leafshot_novice", "elphin_leafshot_novice", "elphin_grove_cleanse", "elphin_grove_cleanse", "elphin_lifebloom", "elphin_lifebloom", "elphin_sylvan_archer", "elphin_sylvan_archer", "elphin_twinned_arrows", "elphin_twinned_arrows", "elphin_glade_stalker", "elphin_moonbow_adept", "elphin_moonbow_adept", "elphin_moonshot", "elphin_moonshot", "elphin_moonwell_ward", "elphin_shadow_lynx", "elphin_canopy_sniper", "elphin_canopy_sniper", "elphin_hawkeye_sentinel", "elphin_hawkeye_sentinel", "elphin_moonlit_volley", "elphin_moonlit_volley", "elphin_starbloom_mystic", "elphin_starbloom_mystic", "elphin_starfall_archer", "elphin_starfall_archer", "elphin_wrath_of_the_wildwood", "elphin_elder_ironbark", "elphin_heart_of_the_world_tree"],
    "daemon_azhkar": ["daemon_ember_sprite", "daemon_ember_sprite", "daemon_ember_whelp", "daemon_ember_whelp", "daemon_searing_brand", "daemon_dark_tidings", "daemon_dark_tidings", "daemon_fire_dancer", "daemon_fire_dancer", "daemon_firebrand_cultist", "daemon_firebrand_cultist", "daemon_hellfire_bolt", "daemon_scorched_earth", "daemon_eruption", "daemon_eruption", "daemon_flame_warlock", "daemon_flame_warlock", "daemon_hellhound", "daemon_hellhound", "daemon_wildfire", "daemon_wildfire", "daemon_hellfire_lance", "daemon_imp_matron", "daemon_pyroclast_shaman", "daemon_pyroclast_shaman", "daemon_inferno_drake", "daemon_inferno_drake", "daemon_rain_of_cinders", "daemon_conflagration", "daemon_conflagration"],
    "humanum_seraphine": ["humanum_purifying_light", "humanum_temple_acolyte", "humanum_temple_acolyte", "humanum_dawn_cleric", "humanum_dawn_cleric", "humanum_field_chaplain", "humanum_field_chaplain", "humanum_holy_light", "humanum_holy_light", "humanum_war_council", "humanum_call_to_arms", "humanum_null_edict", "humanum_paladin", "humanum_paladin", "humanum_prayer_of_mending", "humanum_prayer_of_mending", "humanum_sister_of_mercy", "humanum_sister_of_mercy", "humanum_cataphract", "humanum_hymn_of_renewal", "humanum_hymn_of_renewal", "humanum_phalanx_sergeant", "humanum_royal_commander", "humanum_divine_blessing", "humanum_divine_blessing", "humanum_templar", "humanum_templar", "humanum_saint_of_the_vigil", "humanum_saint_of_the_vigil", "humanum_grand_paladin"],
    "humanum_corwin": ["humanum_crossbowman", "humanum_crossbowman", "humanum_longbowman", "humanum_longbowman", "humanum_pinning_shot", "humanum_pinning_shot", "humanum_rose_squire", "humanum_war_council", "humanum_war_council", "humanum_call_to_arms", "humanum_call_to_arms", "humanum_eagle_eye_arbalest", "humanum_eagle_eye_arbalest", "humanum_knight_errant", "humanum_null_edict", "humanum_watchtower_archer", "humanum_watchtower_archer", "humanum_arbalest_squad", "humanum_arbalest_squad", "humanum_hail_of_arrows", "humanum_hail_of_arrows", "humanum_sunlance_volley", "humanum_volley_master", "humanum_volley_master", "humanum_ballista", "humanum_ballista", "humanum_destrier_lancer", "humanum_rain_of_steel", "humanum_rain_of_steel", "humanum_grand_paladin"],
    "humanum_aldreth": ["humanum_lance_charge", "humanum_tower_shield", "humanum_vanguard_squire", "humanum_vanguard_squire", "humanum_aegis", "humanum_rose_squire", "humanum_rose_squire", "humanum_war_council", "humanum_war_council", "humanum_war_engineer", "humanum_call_to_arms", "humanum_call_to_arms", "humanum_knight_errant", "humanum_knight_errant", "humanum_knights_lance", "humanum_knights_lance", "humanum_masterwork_blade", "humanum_rallying_standard", "humanum_cataphract", "humanum_cataphract", "humanum_knight_commander", "humanum_royal_plate", "humanum_siege_sapper", "humanum_standard_of_dawn", "humanum_destrier_lancer", "humanum_destrier_lancer", "humanum_lionheart_champion", "humanum_lionheart_champion", "humanum_grand_paladin", "humanum_grand_paladin"],
    "nereid_ondine": ["nereid_undertow", "nereid_echoing_wave", "nereid_riptide_lure", "nereid_riptide_lure", "nereid_sentinel", "nereid_sentinel", "nereid_tide_augury", "nereid_tide_augury", "nereid_tidecaller", "nereid_whirlpool_adept", "nereid_whirlpool_adept", "nereid_breaker_wave", "nereid_breaker_wave", "nereid_tideguard", "nereid_tideguard", "nereid_undertow_adept", "nereid_undertow_adept", "nereid_undertow_siren", "nereid_undertow_siren", "nereid_whirlpool", "nereid_whirlpool", "nereid_crushing_depths", "nereid_crushing_depths", "nereid_current_warden", "nereid_current_warden", "nereid_water_wraith", "nereid_maelstrom", "nereid_maelstrom_caller", "nereid_maelstrom_caller", "nereid_reef_colossus"],
    "nereid_morwen": ["nereid_deep_sting", "nereid_eel_assassin", "nereid_eel_assassin", "nereid_ink_shade", "nereid_ink_shade", "nereid_mist_veil", "nereid_mist_veil", "nereid_siren_song", "nereid_siren_song", "nereid_stalker", "nereid_stalker", "nereid_brineblade_rogue", "nereid_brineblade_rogue", "nereid_drowning_grip", "nereid_moray_ambusher", "nereid_moray_ambusher", "nereid_paralytic_sting", "nereid_siren_silence", "nereid_siren_silence", "nereid_venom_siren", "nereid_venom_siren", "nereid_void_current", "nereid_water_wraith", "nereid_wreck_siren", "nereid_wreck_siren", "nereid_abyssal_assassin", "nereid_abyssal_assassin", "nereid_maelstrom", "nereid_maelstrom", "nereid_reef_colossus"],
    "nereid_ketos": ["nereid_crushing_tide", "nereid_mist_veil", "nereid_siren_song", "nereid_tidal_bolt", "nereid_tide_augury", "nereid_tide_augury", "nereid_tidecaller", "nereid_tidecaller", "nereid_brineblade_rogue", "nereid_coral_warden", "nereid_coral_warden", "nereid_moray_ambusher", "nereid_shellback_turtle", "nereid_shellback_turtle", "nereid_abyssal_renewal", "nereid_brine_serpent", "nereid_brine_serpent", "nereid_kraken_spawn", "nereid_kraken_spawn", "nereid_tide_hexer", "nereid_tide_hexer", "nereid_water_wraith", "nereid_water_wraith", "nereid_call_of_the_deep", "nereid_leviathan", "nereid_leviathan", "nereid_reef_colossus", "nereid_reef_colossus", "nereid_ancient_kraken", "nereid_ancient_kraken"],
    "elphin_nyxa": ["elphin_envenom", "elphin_envenom", "elphin_nettle_sprite", "elphin_nettle_sprite", "elphin_grove_cleanse", "elphin_grove_cleanse", "elphin_lifebloom", "elphin_lifebloom", "elphin_thorn_volley", "elphin_toxic_bloom", "elphin_venomblade", "elphin_venomblade", "elphin_blightfang_spider", "elphin_blightfang_spider", "elphin_duskleaf_ranger", "elphin_duskleaf_ranger", "elphin_glade_stalker", "elphin_moonwell_ward", "elphin_shadow_lynx", "elphin_ironroot_sentinel", "elphin_mossback_treant", "elphin_sporemother", "elphin_sporemother", "elphin_deathcap_lurker", "elphin_deathcap_lurker", "elphin_plague_bloom", "elphin_plague_bloom", "elphin_widow_queen", "elphin_widow_queen", "elphin_wrath_of_the_wildwood"],
    "elphin_oakheart": ["elphin_rootling_guard", "elphin_rootling_guard", "elphin_binding_roots", "elphin_grove_cleanse", "elphin_lifebloom", "elphin_sapling_guard", "elphin_sapling_guard", "elphin_seedcaller_druid", "elphin_thicket_grasp", "elphin_briar_warden", "elphin_briar_warden", "elphin_grove_healer", "elphin_grove_healer", "elphin_thornsnare", "elphin_thornsnare", "elphin_entangling_grove", "elphin_entangling_grove", "elphin_ironroot_sentinel", "elphin_ironroot_sentinel", "elphin_mossback_treant", "elphin_mossback_treant", "elphin_wildwood_sentinel", "elphin_ancient_treant", "elphin_bramble_hulk", "elphin_heartwood_colossus", "elphin_heartwood_colossus", "elphin_elder_ironbark", "elphin_elder_ironbark", "elphin_heart_of_the_world_tree", "elphin_heart_of_the_world_tree"],
    "elphin_sylvae": ["elphin_shadowleaf_scout", "elphin_shadowleaf_scout", "elphin_thorn_scout", "elphin_canopy_runner", "elphin_canopy_runner", "elphin_canopy_strike", "elphin_grove_cleanse", "elphin_lifebloom", "elphin_mistwalker", "elphin_mistwalker", "elphin_moonlit_veil", "elphin_moonlit_veil", "elphin_forest_ambush", "elphin_forest_ambush", "elphin_glade_stalker", "elphin_glade_stalker", "elphin_shadow_lynx", "elphin_shadow_lynx", "elphin_strike_from_the_leaves", "elphin_strike_from_the_leaves", "elphin_ironroot_sentinel", "elphin_mossback_treant", "elphin_sporemother", "elphin_wildwood_sentinel", "elphin_huntmaster", "elphin_huntmaster", "elphin_nightblade_huntress", "elphin_nightblade_huntress", "elphin_wrath_of_the_wildwood", "elphin_elder_ironbark"],
    "daemon_malgrith": ["daemon_blood_for_fire", "daemon_blood_for_fire", "daemon_bloodbound_cultist", "daemon_bloodbound_cultist", "daemon_immolate", "daemon_immolate", "daemon_dark_pact", "daemon_dark_pact", "daemon_pyre_cultist", "daemon_pyre_cultist", "daemon_blood_tithe", "daemon_blood_tithe", "daemon_brimstone_chains", "daemon_pyre_zealot", "daemon_pyre_zealot", "daemon_soul_bomb", "daemon_soul_bomb", "daemon_soulfeeder", "daemon_soulfeeder", "daemon_hellfire_lance", "daemon_imp_matron", "daemon_infernal_martyr", "daemon_infernal_martyr", "daemon_magma_hulk", "daemon_doom_harbinger", "daemon_doom_harbinger", "daemon_martyr_of_ash", "daemon_martyr_of_ash", "daemon_rain_of_cinders", "daemon_magma_titan"],
    "daemon_vex": ["daemon_cinder_imp", "daemon_cinder_imp", "daemon_gibbering_imp", "daemon_gibbering_imp", "daemon_imp_trickster", "daemon_imp_trickster", "daemon_dark_tidings", "daemon_dark_tidings", "daemon_imp_swarm", "daemon_lesser_fiend", "daemon_lesser_fiend", "daemon_brimstone_chains", "daemon_brood_warden", "daemon_brood_warden", "daemon_chittering_horror", "daemon_chittering_horror", "daemon_soul_bomb", "daemon_swarm_of_embers", "daemon_swarm_of_embers", "daemon_hellfire_lance", "daemon_hellion_packlord", "daemon_hellion_packlord", "daemon_imp_matron", "daemon_imp_matron", "daemon_doom_harbinger", "daemon_rain_of_cinders", "daemon_rain_of_cinders", "daemon_obsidian_golem", "daemon_pit_fiend", "daemon_magma_titan"],
    "daemon_karzul": ["daemon_immolate", "daemon_ashborn_thrall", "daemon_ashborn_thrall", "daemon_dark_pact", "daemon_dark_tidings", "daemon_dark_tidings", "daemon_lava_bath", "daemon_lava_bath", "daemon_molten_carapace", "daemon_brimstone_brute", "daemon_brimstone_brute", "daemon_brimstone_chains", "daemon_cinderhide_brute", "daemon_cinderhide_brute", "daemon_slag_brute", "daemon_slag_brute", "daemon_hellfire_lance", "daemon_imp_matron", "daemon_magma_hulk", "daemon_magma_hulk", "daemon_molten_warden", "daemon_molten_warden", "daemon_abyssal_pyrelord", "daemon_abyssal_pyrelord", "daemon_obsidian_golem", "daemon_obsidian_golem", "daemon_pit_fiend", "daemon_pit_fiend", "daemon_magma_titan", "daemon_magma_titan"],
    "sylph_zephyra": ["sylph_gust_of_wind", "sylph_gust_of_wind", "sylph_zephyr_sprite", "sylph_zephyr_sprite", "sylph_gale_dancer", "sylph_gale_dancer", "sylph_read_the_winds", "sylph_read_the_winds", "sylph_windcaller_adept", "sylph_windcaller_adept", "sylph_crag_hermit", "sylph_downburst", "sylph_downburst", "sylph_gale_lancer", "sylph_gale_lancer", "sylph_thunderhawk", "sylph_whirlwind_blades", "sylph_whirlwind_blades", "sylph_galeforce", "sylph_galeforce", "sylph_peak_warden", "sylph_swooping_harrier", "sylph_windwall_guardian", "sylph_windwall_guardian", "sylph_cyclone_elemental", "sylph_cyclone_elemental", "sylph_thunderpeak_colossus", "sylph_hurricane_djinn", "sylph_hurricane_djinn", "sylph_storm_titan"],
    "sylph_voltaris": ["sylph_static_wisp", "sylph_static_wisp", "sylph_arc_bolt", "sylph_arc_bolt", "sylph_read_the_winds", "sylph_read_the_winds", "sylph_storm_acolyte", "sylph_storm_acolyte", "sylph_stormcrow", "sylph_stormcrow", "sylph_thunderclap", "sylph_thunderclap", "sylph_chain_lightning", "sylph_chain_lightning", "sylph_spark_sentry", "sylph_spark_sentry", "sylph_thunder_aegis", "sylph_thunder_aegis", "sylph_thunderhawk", "sylph_tempest_mage", "sylph_tempest_mage", "sylph_windwall_guardian", "sylph_eye_of_the_storm", "sylph_eye_of_the_storm", "sylph_storm_front", "sylph_storm_front", "sylph_thunderbird_matriarch", "sylph_thunderbird_matriarch", "sylph_storm_titan", "sylph_storm_titan"],
    "sylph_aeris": ["sylph_skyborn_scout", "sylph_skyborn_scout", "sylph_updraft", "sylph_updraft", "sylph_kite_rider", "sylph_kite_rider", "sylph_read_the_winds", "sylph_read_the_winds", "sylph_stormfeather_cloak", "sylph_second_wind", "sylph_zephyr_mending", "sylph_crag_hermit", "sylph_downburst", "sylph_thunderhawk", "sylph_thunderhawk", "sylph_wind_runner", "sylph_wind_runner", "sylph_windborne_herald", "sylph_windborne_herald", "sylph_skyguard_captain", "sylph_skyguard_captain", "sylph_swooping_harrier", "sylph_swooping_harrier", "sylph_windwall_guardian", "sylph_windwall_guardian", "sylph_eye_of_the_storm", "sylph_thunderpeak_colossus", "sylph_great_roc", "sylph_great_roc", "sylph_hurricane_djinn"],
    "sylph_nimbus": ["sylph_cliffside_watcher", "sylph_cliffside_watcher", "sylph_raise_the_crag", "sylph_raise_the_crag", "sylph_cloud_sentinel", "sylph_cloud_sentinel", "sylph_read_the_winds", "sylph_read_the_winds", "sylph_windshear", "sylph_avalanche", "sylph_avalanche", "sylph_cloud_shrine", "sylph_cloud_shrine", "sylph_crag_archer", "sylph_crag_archer", "sylph_crag_hermit", "sylph_crag_hermit", "sylph_thunderhawk", "sylph_peak_warden", "sylph_peak_warden", "sylph_skyguard_captain", "sylph_swooping_harrier", "sylph_windwall_guardian", "sylph_windwall_guardian", "sylph_eyrie_sniper", "sylph_eyrie_sniper", "sylph_thunderpeak_colossus", "sylph_thunderpeak_colossus", "sylph_hurricane_djinn", "sylph_storm_titan"]
  };

  const leaderDeckId = (leaderId) => `leader_${leaderId}`;
  for (const [leaderId, cardIds] of Object.entries(DECKS)) {
    const leader = window.LEADER_DB[leaderId];
    if (!leader) continue;
    const valid = cardIds.filter((id) => db[id]);
    window.DECK_DB[leaderDeckId(leaderId)] = {
      id: leaderDeckId(leaderId),
      name: `${leader.name.split(",")[0]} deck`,
      faction: leader.faction,
      leader: leaderId,
      targetSize: valid.length,
      cardIds: valid,
      leaderDeck: true,
      notes: `Built around ${leader.name}: ${leader.text || leader.archetype || ""}`.trim()
    };
  }

  // Leader decks first in the dropdown, the older decks after them.
  if (typeof v026FactionDecks === "function") {
    const previousFactionDecks = v026FactionDecks;
    v026FactionDecks = function () {
      const decks = previousFactionDecks.apply(this, arguments);
      return [...decks.filter((d) => d.leaderDeck), ...decks.filter((d) => !d.leaderDeck)];
    };
  }

  // Switch to the chosen Leader's deck unless the player picked something else on purpose.
  function syncSeat(seat) {
    const leaderEl = document.getElementById(`setup${seat}Leader`);
    const deckEl = document.getElementById(`setup${seat}Deck`);
    if (!leaderEl || !deckEl) return;
    const want = leaderDeckId(leaderEl.value);
    if (!window.DECK_DB[want]) return;
    const current = deckEl.value;
    const keep = current && current !== want && !window.DECK_DB[current]?.leaderDeck && !/_starter$/.test(current);
    if (keep || current === want) return;
    if (![...deckEl.options].some((o) => o.value === want)) return;
    deckEl.value = want;
    deckEl.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (typeof v026PopulateSetupDecks === "function") {
    const previousPopulate = v026PopulateSetupDecks;
    v026PopulateSetupDecks = function (seat) {
      const result = previousPopulate.apply(this, arguments);
      try { syncSeat(seat); } catch (error) { console.warn("leader-decks:", error); }
      return result;
    };
  }
  document.addEventListener("change", (event) => {
    const m = /^setup(P[1-6])Leader$/.exec(event.target?.id || "");
    // An online host applying another seat's choice sets the deck itself.
    if (m && !window.CornOnline?.session?.applyingRemote) setTimeout(() => syncSeat(m[1]), 0);
  });
  // The setup lists were filled before this file loaded: refill them now.
  setTimeout(() => ["P1", "P2", "P3", "P4", "P5", "P6"].forEach((seat) => {
    try { if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat); else syncSeat(seat); } catch {}
  }), 0);

  window.CornLeaderDecks = { version: VERSION, decks: DECKS, deckIdFor: leaderDeckId, cards: CARDS.map((c) => c.id) };
})();
