// Corn Game deck metadata v0.26.
// Deck Builder uses these as starter templates. Card DB may add custom decks in-session.
window.DECK_DB = {
  humanum_starter: {
    id: "humanum_starter",
    name: "Humanum Starter Deck",
    faction: "Humanum",
    targetSize: 30,
    description: "Formation, Shield, Aura, armour, ranged support, and tactical spells.",
    cardIds: [
      "humanum_legionnaire","humanum_legionnaire","humanum_legionnaire",
      "humanum_shield_bearer","humanum_shield_bearer","humanum_shield_bearer",
      "humanum_longbowman","humanum_longbowman","humanum_longbowman",
      "humanum_war_engineer","humanum_war_engineer",
      "humanum_royal_commander","humanum_royal_commander",
      "humanum_paladin","humanum_paladin",
      "humanum_cataphract","humanum_cataphract",
      "humanum_aegis","humanum_aegis",
      "humanum_excalibur",
      "humanum_divine_blessing","humanum_divine_blessing","humanum_divine_blessing",
      "humanum_pinning_shot","humanum_pinning_shot","humanum_pinning_shot",
      "humanum_null_edict","humanum_null_edict",
      "humanum_legionnaire","humanum_longbowman"
    ]
  },
  nereids_starter: {
    id: "nereids_starter",
    name: "Nereids Starter Deck",
    faction: "Nereids",
    targetSize: 30,
    description: "Water/Flood positioning, Push/Pull, Absorb, ranged pressure, and control.",
    cardIds: [
      "nereid_stalker","nereid_stalker","nereid_stalker",
      "nereid_tideguard","nereid_tideguard",
      "nereid_sentinel","nereid_sentinel",
      "nereid_tidecaller","nereid_tidecaller","nereid_tidecaller",
      "nereid_water_sprite","nereid_water_sprite","nereid_water_sprite",
      "nereid_siren_silence","nereid_siren_silence",
      "nereid_tidal_bolt","nereid_tidal_bolt","nereid_tidal_bolt",
      "nereid_siren_song","nereid_siren_song",
      "nereid_cleansing_tide","nereid_void_current",
      "nereid_echoing_wave","nereid_echoing_wave",
      "nereid_riptide_lure","nereid_riptide_lure",
      "nereid_call_flood","nereid_call_flood",
      "nereid_water_wraith","nereid_wavewalker"
    ]
  },
  humanum_test: {
    id: "humanum_test",
    name: "Humanum Test Deck",
    faction: "Humanum",
    targetSize: 15,
    description: "Compact prototype test list.",
    cardIds: [
      "humanum_legionnaire","humanum_war_engineer","humanum_aegis","humanum_divine_blessing","humanum_shield_bearer","humanum_longbowman",
      "humanum_royal_commander","humanum_paladin","humanum_cataphract","humanum_excalibur","humanum_pinning_shot","humanum_null_edict",
      "humanum_legionnaire","humanum_longbowman","humanum_divine_blessing"
    ]
  },
  nereids_test: {
    id: "nereids_test",
    name: "Nereids Test Deck",
    faction: "Nereids",
    targetSize: 19,
    description: "Compact prototype test list.",
    cardIds: [
      "nereid_stalker","nereid_tideguard","nereid_sentinel","nereid_tidecaller","nereid_water_sprite","nereid_tidal_bolt",
      "nereid_siren_silence","nereid_siren_song","nereid_cleansing_tide","nereid_void_current","nereid_echoing_wave","nereid_riptide_lure",
      "nereid_call_flood","nereid_wavewalker","nereid_water_wraith","nereid_floodblade","nereid_tidecaller","nereid_tidal_bolt","nereid_siren_song"
    ]
  }
};


// v0.36 Starter Playtest Pack — locked starter decks for local hotseat.
window.DECK_DB = window.DECK_DB || {};
Object.assign(window.DECK_DB.humanum_starter, {
  locked: true,
  playtestPack: "v0.36",
  description: "LOCKED v0.36 starter: formations, Shield, Taunt, ranged support, healing, Root, and Silence."
});
Object.assign(window.DECK_DB.nereids_starter, {
  locked: true,
  playtestPack: "v0.36",
  description: "LOCKED v0.36 starter: Water/Flood movement, Cloak, Push/Pull, Stun, Purge, Silence, and ranged pressure."
});
window.DECK_DB.elphin_starter = {
  id: "elphin_starter",
  name: "Elphin Starter Deck",
  faction: "Elphin",
  targetSize: 30,
  locked: true,
  playtestPack: "v0.36",
  description: "LOCKED v0.36 prototype starter: Forestwalk identity, ranged pressure, Poison, Root, Cloak, healing, and cleanse.",
  cardIds: [
    "elphin_thorn_scout","elphin_thorn_scout","elphin_thorn_scout",
    "elphin_sylvan_archer","elphin_sylvan_archer","elphin_sylvan_archer",
    "elphin_venomblade","elphin_venomblade","elphin_venomblade",
    "elphin_briar_warden","elphin_briar_warden",
    "elphin_moonbow_adept","elphin_moonbow_adept",
    "elphin_grove_healer","elphin_grove_healer",
    "elphin_ancient_treant","elphin_ancient_treant",
    "elphin_binding_roots","elphin_binding_roots","elphin_binding_roots",
    "elphin_thorn_volley","elphin_thorn_volley","elphin_thorn_volley",
    "elphin_forest_ambush","elphin_forest_ambush",
    "elphin_verdant_mending","elphin_verdant_mending",
    "elphin_moonlit_veil","elphin_moonlit_veil",
    "elphin_grove_cleanse"
  ]
};


// v0.37 — expanded starter decks for fuller local hotseat testing.
(function(){
  if (!window.DECK_DB) return;
  if (window.DECK_DB.humanum_starter) {
    window.DECK_DB.humanum_starter.playtestPack = "v0.37";
    window.DECK_DB.humanum_starter.description = "LOCKED v0.37 starter: broader Humanum curve with formations, Shield, ranged support, healing, Root, Silence, and sturdier late game.";
    window.DECK_DB.humanum_starter.cardIds = [
      "humanum_vanguard_squire","humanum_vanguard_squire",
      "humanum_legionnaire","humanum_legionnaire",
      "humanum_shield_bearer","humanum_shield_bearer",
      "humanum_war_engineer","humanum_war_engineer",
      "humanum_longbowman","humanum_longbowman",
      "humanum_paladin","humanum_paladin",
      "humanum_royal_commander","humanum_royal_commander",
      "humanum_cataphract","humanum_cataphract",
      "humanum_bastion_knight",
      "humanum_aegis","humanum_aegis",
      "humanum_excalibur",
      "humanum_divine_blessing","humanum_divine_blessing",
      "humanum_holy_light","humanum_holy_light",
      "humanum_pinning_shot","humanum_pinning_shot",
      "humanum_null_edict","humanum_null_edict",
      "humanum_legionnaire","humanum_longbowman","humanum_paladin","humanum_cataphract","humanum_shield_bearer"
    ];
  }
  if (window.DECK_DB.nereids_starter) {
    window.DECK_DB.nereids_starter.playtestPack = "v0.37";
    window.DECK_DB.nereids_starter.description = "LOCKED v0.37 starter: broader Nereids curve with Water/Flood movement, Cloak, Push/Pull, Absorb, Purge, and ranged control.";
    window.DECK_DB.nereids_starter.cardIds = [
      "nereid_reef_scout","nereid_reef_scout",
      "nereid_water_sprite","nereid_water_sprite",
      "nereid_stalker","nereid_stalker",
      "nereid_sentinel","nereid_sentinel",
      "nereid_tidecaller","nereid_tidecaller",
      "nereid_tideguard","nereid_tideguard",
      "nereid_wavewalker","nereid_wavewalker",
      "nereid_siren_silence","nereid_siren_silence",
      "nereid_water_wraith","nereid_water_wraith",
      "nereid_tide_hexer",
      "nereid_tidal_bolt","nereid_tidal_bolt",
      "nereid_siren_song","nereid_siren_song",
      "nereid_cleansing_tide","nereid_cleansing_tide",
      "nereid_echoing_wave","nereid_echoing_wave",
      "nereid_riptide_lure","nereid_riptide_lure",
      "nereid_call_flood","nereid_call_flood",
      "nereid_void_current",
      "nereid_crashing_surge",
      "nereid_stalker","nereid_tidal_bolt","nereid_siren_song","nereid_wavewalker"
    ];
  }
  window.DECK_DB.elphin_starter = Object.assign(window.DECK_DB.elphin_starter || {}, {
    id: "elphin_starter",
    name: "Elphin Starter Deck",
    faction: "Elphin",
    targetSize: 30,
    locked: true,
    playtestPack: "v0.37",
    description: "LOCKED v0.37 prototype starter: broader Elphin curve with Forestwalk identity, ranged pressure, Poison, Root, Cloak, healing, and cleanse.",
    cardIds: [
      "elphin_thorn_scout","elphin_thorn_scout",
      "elphin_canopy_runner","elphin_canopy_runner",
      "elphin_sylvan_archer","elphin_sylvan_archer",
      "elphin_venomblade","elphin_venomblade",
      "elphin_briar_warden","elphin_briar_warden",
      "elphin_grove_healer","elphin_grove_healer",
      "elphin_moonbow_adept","elphin_moonbow_adept",
      "elphin_starbloom_mystic",
      "elphin_ancient_treant","elphin_ancient_treant",
      "elphin_binding_roots","elphin_binding_roots",
      "elphin_thicket_grasp","elphin_thicket_grasp",
      "elphin_thorn_volley","elphin_thorn_volley",
      "elphin_forest_ambush","elphin_forest_ambush",
      "elphin_verdant_mending","elphin_verdant_mending",
      "elphin_moonlit_veil",
      "elphin_grove_cleanse",
      "elphin_thorn_scout","elphin_sylvan_archer","elphin_venomblade","elphin_grove_cleanse"
    ]
  });
})();


// v0.37a — normalize locked starter decks to 30 cards each.
(function(){
  if (!window.DECK_DB) return;
  if (window.DECK_DB.humanum_starter) window.DECK_DB.humanum_starter.cardIds = [
    "humanum_vanguard_squire","humanum_vanguard_squire",
    "humanum_legionnaire","humanum_legionnaire",
    "humanum_shield_bearer","humanum_shield_bearer",
    "humanum_war_engineer","humanum_war_engineer",
    "humanum_longbowman","humanum_longbowman",
    "humanum_paladin","humanum_paladin",
    "humanum_royal_commander","humanum_royal_commander",
    "humanum_cataphract","humanum_cataphract",
    "humanum_bastion_knight",
    "humanum_aegis","humanum_aegis",
    "humanum_excalibur",
    "humanum_divine_blessing","humanum_divine_blessing",
    "humanum_holy_light","humanum_holy_light",
    "humanum_pinning_shot","humanum_pinning_shot",
    "humanum_null_edict","humanum_null_edict",
    "humanum_legionnaire","humanum_longbowman"
  ];
  if (window.DECK_DB.nereids_starter) window.DECK_DB.nereids_starter.cardIds = [
    "nereid_reef_scout","nereid_reef_scout",
    "nereid_water_sprite","nereid_water_sprite",
    "nereid_stalker","nereid_stalker",
    "nereid_sentinel","nereid_sentinel",
    "nereid_tidecaller","nereid_tidecaller",
    "nereid_tideguard","nereid_tideguard",
    "nereid_wavewalker","nereid_wavewalker",
    "nereid_siren_silence","nereid_siren_silence",
    "nereid_water_wraith","nereid_water_wraith",
    "nereid_tide_hexer",
    "nereid_tidal_bolt","nereid_tidal_bolt",
    "nereid_siren_song","nereid_siren_song",
    "nereid_cleansing_tide",
    "nereid_echoing_wave","nereid_echoing_wave",
    "nereid_riptide_lure",
    "nereid_call_flood",
    "nereid_void_current",
    "nereid_crashing_surge"
  ];
  if (window.DECK_DB.elphin_starter) window.DECK_DB.elphin_starter.cardIds = [
    "elphin_thorn_scout","elphin_thorn_scout",
    "elphin_canopy_runner","elphin_canopy_runner",
    "elphin_sylvan_archer","elphin_sylvan_archer",
    "elphin_venomblade","elphin_venomblade",
    "elphin_briar_warden","elphin_briar_warden",
    "elphin_grove_healer","elphin_grove_healer",
    "elphin_moonbow_adept","elphin_moonbow_adept",
    "elphin_starbloom_mystic",
    "elphin_ancient_treant","elphin_ancient_treant",
    "elphin_binding_roots","elphin_binding_roots",
    "elphin_thicket_grasp","elphin_thicket_grasp",
    "elphin_thorn_volley","elphin_thorn_volley",
    "elphin_forest_ambush","elphin_forest_ambush",
    "elphin_verdant_mending","elphin_verdant_mending",
    "elphin_moonlit_veil",
    "elphin_grove_cleanse","elphin_grove_cleanse"
  ];
})();


// v0.38 — Starter Deck Maturity Pass deck overrides.
// Each locked starter is 30 cards, with broader unique-card representation across the mana curve.
(function(){
  if (!window.DECK_DB) return;

  Object.assign(window.DECK_DB.humanum_starter, {
    locked: true,
    playtestPack: "v0.38",
    targetSize: 30,
    description: "LOCKED v0.38 mature starter: Shield line, formation pressure, ranged support, healing, Silence/Root, equipment, and late-game armour.",
    cardIds: [
      "humanum_vanguard_squire","humanum_vanguard_squire",
      "humanum_shield_bearer","humanum_shield_bearer",
      "humanum_legionnaire","humanum_legionnaire",
      "humanum_longbowman","humanum_longbowman",
      "humanum_war_engineer",
      "humanum_field_chaplain",
      "humanum_holy_light","humanum_holy_light",
      "humanum_pinning_shot","humanum_pinning_shot",
      "humanum_oathkeeper",
      "humanum_paladin","humanum_paladin",
      "humanum_eagle_eye_arbalest",
      "humanum_divine_blessing","humanum_divine_blessing",
      "humanum_null_edict","humanum_null_edict",
      "humanum_rallying_standard",
      "humanum_royal_commander",
      "humanum_cataphract","humanum_cataphract",
      "humanum_sunlance_volley",
      "humanum_bastion_knight",
      "humanum_aegis",
      "humanum_excalibur"
    ]
  });

  Object.assign(window.DECK_DB.nereids_starter, {
    locked: true,
    playtestPack: "v0.38",
    targetSize: 30,
    description: "LOCKED v0.38 mature starter: Water/Flood positioning, Cloak, Poison, Push/Pull, Stun/Silence/Purge, Absorb, and control.",
    cardIds: [
      "nereid_reef_scout","nereid_shoal_skirmisher",
      "nereid_water_sprite","nereid_water_sprite",
      "nereid_stalker","nereid_stalker",
      "nereid_sentinel","nereid_sentinel",
      "nereid_tidecaller","nereid_tidecaller",
      "nereid_wavewalker",
      "nereid_tidal_bolt","nereid_tidal_bolt",
      "nereid_echoing_wave",
      "nereid_riptide_lure","nereid_riptide_lure",
      "nereid_call_flood",
      "nereid_mist_veil",
      "nereid_tideguard","nereid_tideguard",
      "nereid_brineblade_rogue",
      "nereid_undertow_adept",
      "nereid_siren_song",
      "nereid_drowning_grip",
      "nereid_crashing_surge",
      "nereid_siren_silence",
      "nereid_water_wraith","nereid_water_wraith",
      "nereid_cleansing_tide",
      "nereid_void_current"
    ]
  });

  Object.assign(window.DECK_DB.elphin_starter, {
    locked: true,
    playtestPack: "v0.38",
    targetSize: 30,
    description: "LOCKED v0.38 mature starter: Forestwalk, range, Root, Poison, Cloak, light healing/cleanse, and resilient forest guards.",
    cardIds: [
      "elphin_thorn_scout","elphin_thorn_scout",
      "elphin_rootling_guard",
      "elphin_canopy_runner","elphin_canopy_runner",
      "elphin_sylvan_archer","elphin_sylvan_archer",
      "elphin_venomblade","elphin_venomblade",
      "elphin_binding_roots","elphin_binding_roots",
      "elphin_thicket_grasp",
      "elphin_verdant_mending","elphin_verdant_mending",
      "elphin_briar_warden","elphin_briar_warden",
      "elphin_moonbow_adept","elphin_moonbow_adept",
      "elphin_grove_healer",
      "elphin_duskleaf_ranger",
      "elphin_thorn_volley","elphin_thorn_volley",
      "elphin_forest_ambush",
      "elphin_moonlit_veil",
      "elphin_thornsnare",
      "elphin_moonwell_ward",
      "elphin_starbloom_mystic",
      "elphin_wildwood_sentinel",
      "elphin_ancient_treant","elphin_ancient_treant"
    ]
  });
})();
