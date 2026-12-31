// v0.203: starter decks remade after the 15-Leader round robin of 28 December 2026 (docs/balance_report_2026-12-28.md).
//
// The weakest Leaders were still playing the decks from before the 90-card factions: none of the new cards, few Units that shoot,
// and many Spells that change nothing on the board. Each list below is a whole deck; delete an entry to get the old deck back.
// "name:2" is two copies. Loads after every file that adds cards or edits a deck.
(function () {
  "use strict";
  const db = window.CARD_DB, decks = window.DECK_DB;
  if (!db || !decks) return;
  const LISTS = {
    // Darius: a wall that hits back. More Shield and Taunt bodies for Imperial Guard, Banners and Pikes, 8 Ranged Units (2 before), fewer tricks.
    humanum_darius: `
      shieldwall_recruit:2 shield_bearer smiths_hammer legionnaire:2 phalanx_veteran:2 rose_squire:2 banner_bearer:2 crossbow_volley:2
      aegis war_council:2 knight_errant:2 line_hoplite:2 pike_sergeant:2 scorpion_crew:2 call_to_arms:2 captains_colours
      phalanx_sergeant:2 volley_master:2 longbow_captain:2 halberd_guard:2 knight_commander royal_commander shield_wall
      iron_centurion:2 tower_warden:2 master_arbalester:2 royal_execution praetorian:2 legions_march grand_paladin
    `,
    // Thalassa (v0.209): the Drown Units went to Ondine; tide bodies that get Tide Surge took their place.
    nereid_leader: `
      foam_runner:2 reef_scout shoal_skirmisher wavewalker:2 wake_dancer:2 pearl_diver:2 tide_augury:2 tide_scryer siren_song
      moon_tide spring_tide floodtide_runner:2 manta_glider:2 floodblade:2 flood_priestess:2 drowned_sentry:2 salt_in_the_wound:2
      tidal_lancer:2 water_wraith:2 harpoon_siren:2 brine_serpent:2 drag_under:2 trench_witch:2 deluge_priestess:2
      tidebreaker:2 maelstrom reef_colossus:2 leviathan barnacled_whale call_of_the_old_god
    `,
    // Ondine (v0.209): the deck that drags. The Drown Units and more Push and Pull; the cards she shared with Thalassa went.
    nereid_ondine: `
      undertow:2 tidecaller:2 whirlpool_adept:2 riptide_lure:2 tide_augury:2 siren_song tidal_bolt breaker_wave:2
      undertow_adept:2 undertow_siren:2 nautilus_sage breakwater_guard:2 gulper_eel:2 whirlpool:2 flood_priestess:2
      harpoon_siren:2 surf_breaker:2 wreck_siren:2 tide_hexer:2 drag_under:2 drowning_season maelstrom_caller:2
      trench_witch:2 drowned_matriarch:2 crushing_depths maelstrom reef_colossus leviathan:2 ancient_kraken
    `,
    // Oakheart: more Taunt for Grovewarden, Saproot bodies that leave a Sapling, 9 Ranged Units (4 before), fewer draw and heal Spells.
    elphin_oakheart: `
      rootling_guard:2 mossfoot_sprite sapling_guard:2 acorn_guard:2 whispering_leaves:2 canopy_runner wildwood_surge:2 trailwarden
      toadstool_brute:2 briar_warden:2 grove_healer grove_rising thornsnare bloomtender owlfeather_hunter:2 mossback_treant:2
      ironroot_sentinel:2 hollow_oak:2 strangling_vines entangling_grove:2 hawkeye_sentinel:2 deepwood_dryad bramble_hulk:2
      nightblade_huntress:2 longshot_veteran:2 heartwood_colossus:2 starfall_archer:2 rootmother elder_ironbark:2
      heart_of_the_world_tree the_world_tree_awakens
    `,
    // Malgrith: deaths that hurt. Units that bite on the way out, Soulfeed Units that grow from it, Rampage Units that keep going; seven fewer Spells.
    daemon_malgrith: `
      blood_for_fire bloodbound_cultist:2 ember_sprite:2 gibbering_imp searing_brand immolate ash_oracle:2 bomb_belly_imp:2
      carnage_imp:2 ashborn_thrall dark_pact:2 pyre_cultist soulfeeder:2 flame_warlock:2 hellhound:2 siphon_soul:2 soul_rend:2
      hellbrand:2 gravecoal_ghoul:2 gorehorn_berserker:2 infernal_martyr into_the_furnace hellfire_lance magma_hulk elder_of_embers
      elder_of_ash inferno_drake:2 elder_of_cinders doom_harbinger abattoir_lord:2 elder_of_brimstone the_burning_pact
      elder_of_the_abyss elder_of_the_pyre
    `,
    // Karzul (v0.205): the Molten King fights in his own fire. Ring of Fire lights all six tiles next to him and draws; Units that burn,
    // breathe and hold the line with him, for the Spells that killed his own side (Dark Pact, Soul Rend: those are Malgrith's): 9 cards.
    // v0.212: two each of Slag Spitter, Ember Charger, Meltdown, Turn the Blade and White Heat, for 2 Ash Oracle, 2 Slag Brute, 2 Lava Bath,
    // Obsidian Golem, Magma Titan, Molten Carapace and The Burning Pact.
    daemon_karzul: `
      dark_tidings:2 ring_of_fire:2 cinderhide_brute:2 inferno_drake:2 fire_dancer:2 hellhound:2
      pyroclast_shaman:2 hellfire_bolt:2 imp_swarm:2 cinderbound_zealot:2 hellbrand:2 hellfire_lance magma_hulk
      molten_warden abyssal_pyrelord pit_fiend elder_of_cinders elder_of_ash
      elder_of_embers elder_of_the_pyre elder_of_brimstone elder_of_the_abyss
      flame_warlock:2 blazetrail_hound:2 furnace_whelp:2 forge_tyrant
      slag_spitter:2 ember_charger:2 meltdown:2 turn_the_blade:2 white_heat:2
    `,
    // Seraphine: her best healers behind a line that can hold. Field Surgeons, better archers, four fewer Spells.
    humanum_seraphine: `
      tower_shield shieldwall_recruit:2 dawn_cleric holy_light:2 war_council:2 crossbowman:2 longbowman crossbow_volley:2 mercy_stroke
      call_to_arms paladin:2 sister_of_mercy:2 watchtower_archer:2 eagle_eye_arbalest knight_errant:2 shrine_guardian vigil_of_candles
      prayer_of_mending field_surgeon:2 arbalest_squad:2 volley_master:2 phalanx_sergeant:2 hymn_of_renewal longbow_captain
      master_arbalester:2 templar iron_centurion tower_warden royal_execution divine_blessing saint_of_the_vigil lionheart_champion:2
      judgement_of_dawn legions_march grand_paladin
    `,
    // Voltaris: more Static to strengthen and more Chain to stretch. Walking Thunderclouds, Storm Petrels and Ball Lightning for the small fliers. v0.214: 2 Scatter and 2 Slipstream Racers for Stormgate, which had no Tailwind to use.
    sylph_voltaris: `
      static_wisp:2 wind_scout skyreading arc_bolt:2 read_the_winds:2 stormcrow:2 gale_dancer:2 scatter:2 slipstream_racer:2 thunderclap storm_acolyte
      chain_lightning:2 storm_petrel:2 copper_sentinel crag_archer:2 thunderhawk thunder_drummer spark_sentry avalanche
      tempest_mage:2 ball_lightning:2 cliff_sniper:2 stormcaller_oracle walking_thundercloud:2
      eye_of_the_storm:2 eyrie_sniper:2 thunderpeak_colossus thunderbird_matriarch:2 storm_front spire_wyvern storm_titan:2
      heavens_wrath
    `,
    // Nyx'a: Poison first, then Festering Units that hit the poisoned harder; five fewer Spells, more archers.
    elphin_nyxa: `
      envenom nettle_sprite:2 sap_harvest lifebloom toxic_bloom venomblade:2 sylvan_archer:2 rotfang_viper:2 seed_keeper
      whispering_leaves:2 moonlit_veil blightfang_spider:2 duskleaf_ranger:2 owlfeather_hunter:2 strike_from_the_leaves:2
      toadstool_brute:2 shadow_lynx forest_ambush sporemother hawkeye_sentinel:2 canopy_sniper:2 plaguebow_ranger:2 deathbloom:2
      season_of_rot deathcap_lurker huntmaster:2 carrion_mantis:2 plague_bloom:2 widow_queen:2 wrath_of_the_wildwood starfall_archer
      the_world_tree_awakens
    `,
    // Motsognir: four Units that shoot (one before) and heavier bodies to wear his Plate, for the small Constructs and spare Plate Spells.
    dwarf_motsognir: `
      cog_hound:2 bellows_apprentice:2 quick_rivets gate_warden hammer_thane:2 hammer_and_tongs shatterplate:2 long_ledger:2 tinkerer
      bang_the_pots rune_axe iron_ram anvil_smith:2 bolt_thrower:2 cliff_crossbow:2 cave_in well_miner tunnel_fighter:2 cellar_drake:2
      long_sleep_keeper kings_coat oathkeeper:2 forge_priest:2 halls_guardian:2 settle_the_score master_builder the_bellmouth:2
      ridge_thane deep_thane:2 the_hold_is_sealed every_hammer_at_once ninth_stair_sleeper:2 iron_ancestor the_one_we_dug_around
    `,
    // Sehkara (v0.204): her Scarabs did almost no damage, so more Hydras and cards that want Heads instead: 6 cards.
    // v0.213: the four Hydras that evolve, 2 each, for Hydra Hunter, Twin-Headed and Three-Headed Hydra (2 each), Fanged Bridle and Saltpan Scorpion.
    dune_sehkara: `
      desert_fox:2 desertify:2 hydra_hatchling:2 shed_skin read_the_dunes regrowth scarab_amulet shifting_dunes sidewinder:2
      swallowing_sands:2 egg_laden_hydra:2 every_mouth_open:2 hydra_frenzy x_hydra:2 venomcoil_hydra:2 jackal_pack salt_witch:2
      changing_hydra:2 hydra_queens_clutch:2 sand_hydra seer:2 spitting_hydra:2 burrowing_wyrm entomb:2 stampeding_hydra:2 harvest_hydra:2
      great_sandstorm hydra_broodmother:2 hydra_tyrant:2 elder_sand_wyrm the_desert_reclaims
    `,
    // Yusef (v0.204): the sun strikes harder on Sand. Obelisk Casters, Noon Heralds and Judgement of Noon; 10 Ranged Units (6 before): 6 cards.
    dune_yusef: `
      desertify:2 salt_flats_nomad scout:2 caravan_trader:2 dust_devil:2 mirage_dancer:2 noon_herald:2 read_the_dunes:2 shifting_dunes:2
      waterskin glassfire:2 glasswright:2 lancer:2 mirage_twins oasis_lost salt_witch:2 sandstorm sun_disc_standard sunpriest:2 drought
      judgement_of_noon:2 mirage_assassin seer:2 sun_scorch:2 wind_carved_sentinel:2 glass_golem obelisk_caster:2 sunfall:2 colossus
      great_sandstorm the_desert_reclaims
    `,
  };
  for (const [leader, text] of Object.entries(LISTS)) {
    const deck = decks[`leader_${leader}`], prefix = `${leader.split("_")[0]}_`;
    const ids = text.trim().split(/\s+/).flatMap((w) => { const [id, n] = w.split(":"); return Array(Number(n) || 1).fill(prefix + id); });
    const lost = ids.filter((id) => !db[id]);
    if (!deck || lost.length) { console.error(`decks-v0203: ${leader} keeps its old deck`, lost); continue; }
    deck.cardIds = ids; deck.targetSize = ids.length;
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[leader] = ids;
  }
  window.CornDecksV0203 = { version: "0.217.0", leaders: Object.keys(LISTS) };
})();
