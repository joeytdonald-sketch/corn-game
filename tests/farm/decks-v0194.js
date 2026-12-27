// Test decks for the v0.194 cards: every new card in at least one of its faction's two Leader decks. NOT loaded by the game:
// the starter decks are unchanged. The night runner adds this file to its own copy of the page.
(function () {
  "use strict";
  // Leader: [cards in, cards out], as name*copies without the faction's prefix.
  const MOVES = {
    humanum_darius: ["pike_recruit*2 banner_bearer*2 pike_sergeant*2 recruiting_officer halberd_guard castellan praetorian forced_march shield_wall mercy_stroke war_pike captains_colours outrider",
      "lance_charge war_council smiths_hammer*2 aegis muster_the_levy testudo steady_the_line field_engineer*2 rose_squire volley_master*2 tower_warden bastion_knight crossbow_volley"],
    humanum_seraphine: ["gravewatch_chaplain*2 shrine_guardian*2 field_surgeon*2 scorpion_crew*2 longbow_captain*2 master_arbalester vigil_of_candles pilgrims_reliquary",
      "tower_shield*2 pinning_shot null_edict purifying_light divine_blessing*2 ballista watchtower_archer*2 cataphract lionheart_champion call_to_arms"],
    nereid_leader: ["foam_runner*2 wake_dancer*2 manta_glider*2 gulper_eel coral_golem barnacled_whale high_water moon_tide drowning_season tidewoven_mantle lionfish_duelist pearl_oyster drowned_matriarch",
      "reef_runner brine_skimmer shoal_skirmisher reef_scout void_current mist_veil*2 paralytic_sting eel_assassin moray_ambusher*2 brineblade_rogue*2 floodblade call_flood tide_augury"],
    nereid_ondine: ["breakwater_guard*2 surf_breaker*2 harpoon_siren*2 nautilus_sage*2 trench_witch called_back kelp_snare*2 salt_in_the_wound*2 coral_trident",
      "ink_shade*2 siren_silence*2 tide_hexer*2 tidal_bolt crushing_tide echoing_wave undertow whirlpool leviathan breaker_wave whirlpool_adept tideguard"],
    elphin_oakheart: ["mossfoot_sprite*2 trailwarden*2 acorn_guard*2 thornback_boar*2 hollow_oak*2 dewdrop_shaman greenway_stag*2 rootmother toadstool_brute breath_of_the_wood grove_rising strangling_vines whispering_leaves thornmail deepwood_dryad",
      "rootling_guard seed_keeper mistwalker*2 canopy_runner*2 grove_healer bloomtender*2 wildwood_surge*2 binding_roots thicket_grasp lifebloom*2 thornsnare nightblade_huntress*2 starfall_archer*2 ancient_treant"],
    elphin_nyxa: ["rotfang_viper*2 thicket_stalker firefly_keeper*2 owlfeather_hunter*2 twin_bow_dancer plaguebow_ranger*2 blackbough_panther longshot_veteran carrion_mantis pounce every_bow*2 season_of_rot vipers_fang",
      "sylvan_archer*2 seed_keeper*2 shadow_lynx glade_stalker starbloom_mystic*2 hawkeye_sentinel*2 sap_harvest moonwell_ward forest_ambush*2 thorn_volley strike_from_the_leaves lifebloom huntmaster"],
    daemon_malgrith: ["bomb_belly_imp*2 carnage_imp imp_wrangler*2 gravecoal_ghoul*2 gorehorn_berserker brood_tyrant abattoir_lord blood_frenzy burnt_offering*2 siphon_soul open_the_pit imp_kings_crown butchers_cleaver devils_loan oathburned_thug pactbound_ravager debt_collector",
      "ember_sprite*2 flame_warlock chittering_horror*2 magma_hulk elder_of_cinders elder_of_embers magma_titan wildfire*2 searing_brand*2 brimstone_chains hellfire_lance rain_of_cinders conflagration hellbrand ash_oracle immolate soul_rend"],
    daemon_karzul: ["soot_runner*2 furnace_whelp*2 blazetrail_hound*2 gate_ember*2 kiln_guardian*2 forge_tyrant ring_of_fire*2 feed_the_fire into_the_furnace ember_collar",
      "gibbering_imp ash_oracle cinderbound_zealot dark_tidings immolate imp_swarm*2 lava_bath*2 dark_pact*2 soul_rend molten_carapace hellbrand brimstone_chains molten_warden"],
    sylph_zephyra: ["breezeling ridge_glider fledgling_diver*2 slipstream_racer*2 cloud_shepherd whirling_dervish*2 kestrel_lancer*2 nimbus_guardian nest_warden gale_herald peregrine_captain spire_wyvern zephyr_matron elder_of_four_winds ride_the_wind_home scatter headlong talon_spurs",
      "windcaller_adept crag_hermit gale_lancer wind_runner windwall_guardian skyguard_captain peak_warden*2 swooping_harrier eyrie_sniper*2 cyclone_elemental*2 hurricane_djinn great_roc updraft gale_shear zephyr_mending whirlwind_blades*2 galeforce skyfall"],
    sylph_voltaris: ["spark_apprentice*2 livewire_duelist*2 rockhopper high_pass_goatherd storm_petrel*2 thunder_drummer*2 copper_sentinel cliff_sniper cloudbreaker_ram stormcaller_oracle walking_thundercloud skyshard_golem grounded high_vantage ball_lightning*2 rockslide thunder_on_the_peaks spark_quiver skyhook_harness",
      "cloud_sentinel*2 gale_dancer*2 storm_acolyte spark_sentry thunderhawk*2 windborne_herald*2 crag_archer tempest_mage windwall_guardian thunderbird_matriarch storm_titan raise_the_crag thunderclap stormfeather_cloak*2 thunder_aegis avalanche eye_of_the_storm skyreading wind_scout"],
    dune_sehkara: ["desert_fox*2 scarab_nest jackal_pack saltpan_scorpion scarab_queen shed_skin plague_of_scarabs",
      "skitter scout furrow_wyrm scarab_amulet shifting_dunes burrowing_wyrm sand_hydra caravan_trader"],
    dune_yusef: ["mirror_bearer water_seller linen_dead*2 glass_dancer*2 noon_herald*2 tomb_legionary*2 sun_chariot obelisk_caster buried_king safe_passage sand_in_the_eyes grave_goods open_the_tomb judgement_of_noon canopic_charm",
      "salt_flats_nomad dust_devil*2 lancer*2 mirage_twins wind_carved_sentinel*2 colossus mirage_veil wind_erosion heat_haze waterskin sandstorm oasis_lost sun_disc_standard drought scout sunfall"]
  };
  const read = (leader, list) => list.split(" ").flatMap((x) => { const [n, k] = x.split("*"); return Array(Number(k || 1)).fill(leader.split("_")[0] + "_" + n); });
  for (const [leader, [add, cut]] of Object.entries(MOVES)) {
    const deck = window.DECK_DB["leader_" + leader], list = deck.cardIds.slice(), was = list.length;
    for (const id of read(leader, cut)) { const at = list.indexOf(id); if (at < 0) throw new Error(`${leader}: no ${id} to take out`); list.splice(at, 1); }
    for (const id of read(leader, add)) { if (!window.CARD_DB[id]) throw new Error(`${leader}: no card ${id}`); list.push(id); }
    if (list.length !== was) throw new Error(`${leader}: ${list.length} cards, was ${was}`);
    deck.cardIds = list;
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[leader] = list;
  }
  const used = new Set(Object.keys(MOVES).flatMap((l) => window.DECK_DB["leader_" + l].cardIds));
  window.CORN_TEST_DECKS = { version: "0.194", missing: (window.CornNinety?.ids || []).filter((id) => !used.has(id) && !window.CARD_DB[id].token) };
})();
