/*
  Corn Game data file v0.11.
  Card-facing text stays short; rules meaning lives in game.js and the handbook/glossary.

  v0.11 notes:
  - Larger test decks/hands for Humanum and Nereids.
  - More keyword coverage: AuraShield, Cleave, Pierce, FirstStrike, Slayer, Root, Stun, Silence, Purge, Nullify.
  - Separates metadata across data files and supports Card Creator/export workflow.
*/
window.CARD_DB = {
  // HUMANUM UNITS
  humanum_legionnaire: {
    id: "humanum_legionnaire",
    name: "Legionnaire",
    faction: "Humanum",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 4,
    move: 2,
    range: 1,
    keywords: { Shield: 1 },
    text: "Shield."
  },
  humanum_war_engineer: {
    id: "humanum_war_engineer",
    name: "War Engineer",
    faction: "Humanum",
    type: "Unit",
    cost: 2,
    attack: 1,
    health: 3,
    move: 2,
    range: 1,
    keywords: { Construct: 1, Expend: 1 },
    text: "Expend: Construct Encampment."
  },
  humanum_shield_bearer: {
    id: "humanum_shield_bearer",
    name: "Shield Bearer",
    faction: "Humanum",
    type: "Unit",
    cost: 1,
    attack: 1,
    health: 3,
    move: 1,
    range: 1,
    keywords: { Shield: 1, Taunt: 1 },
    text: "Shield. Taunt."
  },
  humanum_longbowman: {
    id: "humanum_longbowman",
    name: "Longbowman",
    faction: "Humanum",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 2,
    move: 2,
    range: 3,
    keywords: { Ranged: 3 },
    text: "Ranged (3)."
  },
  humanum_royal_commander: {
    id: "humanum_royal_commander",
    name: "Royal Commander",
    faction: "Humanum",
    type: "Unit",
    cost: 4,
    attack: 3,
    health: 4,
    move: 2,
    range: 1,
    keywords: { AuraShield: 1, Armour: 1 },
    text: "Aura (1): allied Units gain Shield. Armour (1)."
  },
  humanum_paladin: {
    id: "humanum_paladin",
    name: "Paladin",
    faction: "Humanum",
    type: "Unit",
    cost: 3,
    attack: 3,
    health: 3,
    move: 2,
    range: 1,
    keywords: { SlayerHeal: 2 },
    text: "Slayer: Heal (2)."
  },
  humanum_cataphract: {
    id: "humanum_cataphract",
    name: "Armoured Cataphract",
    faction: "Humanum",
    type: "Unit",
    cost: 4,
    attack: 3,
    health: 5,
    move: 2,
    range: 1,
    keywords: { Shield: 1, Armour: 2 },
    text: "Shield. Armour (2)."
  },

  // HUMANUM ARTIFACTS/SPELLS
  humanum_aegis: {
    id: "humanum_aegis",
    name: "Aegis",
    faction: "Humanum",
    type: "Artifact",
    cost: 2,
    grants: { keywords: { Armour: 2, Thorns: 1 }, attack: 0, health: 0, move: 0 },
    target: "ally",
    text: "Equipped Unit gains Armour (2) and Thorns (1)."
  },
  humanum_excalibur: {
    id: "humanum_excalibur",
    name: "Excalibur",
    faction: "Humanum",
    type: "Artifact",
    cost: 10,
    grants: { keywords: { Cleave: 1, Pierce: 1, FirstStrike: 1 }, attack: 0, health: 0, move: 0 },
    target: "ally",
    text: "Equipped Unit gains Cleave, Pierce (1), and First Strike."
  },
  humanum_divine_blessing: {
    id: "humanum_divine_blessing",
    name: "Divine Blessing",
    faction: "Humanum",
    type: "Spell",
    cost: 6,
    target: "ally",
    effect: { kind: "heal", amount: 3, repeats: 3 },
    text: "Heal (3) three times."
  },
  humanum_pinning_shot: {
    id: "humanum_pinning_shot",
    name: "Pinning Shot",
    faction: "Humanum",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "damage_status", amount: 1, status: "Root", duration: 1 },
    text: "Deal 1 damage. Root (1)."
  },
  humanum_null_edict: {
    id: "humanum_null_edict",
    name: "Null Edict",
    faction: "Humanum",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "status", status: "Silence", duration: 1 },
    text: "Silence (1)."
  },

  // NEREID UNITS
  nereid_stalker: {
    id: "nereid_stalker",
    name: "Daggerfin Stalker",
    faction: "Nereids",
    type: "Unit",
    cost: 2,
    attack: 3,
    health: 2,
    move: 2,
    range: 1,
    keywords: { Poison: 1 },
    text: "Poison (1)."
  },
  nereid_tideguard: {
    id: "nereid_tideguard",
    name: "Tideguard Taunter",
    faction: "Nereids",
    type: "Unit",
    cost: 3,
    attack: 1,
    health: 5,
    move: 1,
    range: 1,
    keywords: { Shield: 1, Taunt: 1 },
    text: "Shield. Taunt."
  },
  nereid_sentinel: {
    id: "nereid_sentinel",
    name: "Reactive Sentinel",
    faction: "Nereids",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 3,
    move: 1,
    range: 1,
    keywords: { Reactive: 1 },
    text: "Reactive."
  },
  nereid_tidecaller: {
    id: "nereid_tidecaller",
    name: "Tidecaller",
    faction: "Nereids",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 2,
    move: 2,
    range: 3,
    keywords: { Ranged: 3 },
    text: "Ranged (3)."
  },
  nereid_water_sprite: {
    id: "nereid_water_sprite",
    name: "Water Sprite",
    faction: "Nereids",
    type: "Unit",
    cost: 1,
    attack: 1,
    health: 1,
    move: 2,
    range: 1,
    keywords: { Cloak: 1, LastWishFlood: 1 },
    text: "Cloak (1). Last Wish: Flood."
  },
  nereid_siren_silence: {
    id: "nereid_siren_silence",
    name: "Siren of Silence",
    faction: "Nereids",
    type: "Unit",
    cost: 3,
    attack: 1,
    health: 3,
    move: 2,
    range: 2,
    keywords: { Ranged: 2 },
    text: "Ranged (2)."
  },

  nereid_wavewalker: {
    id: "nereid_wavewalker",
    name: "Wavewalker",
    faction: "Nereids",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 3,
    move: 3,
    range: 1,
    keywords: { Waterwalk: 1 },
    text: "Waterwalk."
  },
  nereid_floodblade: {
    id: "nereid_floodblade",
    name: "Floodblade Duelist",
    faction: "Nereids",
    type: "Unit",
    cost: 3,
    attack: 3,
    health: 3,
    move: 2,
    range: 1,
    keywords: { Floodwalk: 1 },
    text: "Floodwalk."
  },
  nereid_water_wraith: {
    id: "nereid_water_wraith",
    name: "Water Wraith",
    faction: "Nereids",
    type: "Unit",
    cost: 4,
    attack: 2,
    health: 4,
    move: 2,
    range: 2,
    keywords: { Waterwalk: 1, Absorb: 3 },
    text: "Waterwalk. Absorb: 3 damage."
  },

  // NEREID SPELLS
  nereid_tidal_bolt: {
    id: "nereid_tidal_bolt",
    name: "Tidal Bolt",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "damage", amount: 2 },
    text: "Deal 2 damage."
  },
  nereid_siren_song: {
    id: "nereid_siren_song",
    name: "Siren Song",
    faction: "Nereids",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "status", status: "Stun", duration: 1 },
    text: "Stun (1)."
  },
  nereid_cleansing_tide: {
    id: "nereid_cleansing_tide",
    name: "Cleansing Tide",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "any",
    effect: { kind: "purge" },
    text: "Purge."
  },
  nereid_void_current: {
    id: "nereid_void_current",
    name: "Void Current",
    faction: "Nereids",
    type: "Spell",
    cost: 4,
    target: "enemy",
    effect: { kind: "status", status: "Nullify", duration: 1 },
    text: "Nullify (1)."
  },
  nereid_echoing_wave: {
    id: "nereid_echoing_wave",
    name: "Echoing Wave",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "push", amount: 1 },
    effects: [{ trigger: "on_cast", kind: "push", amount: 1, target: "enemy", range: "source_attack_range" }],
    text: "Push (1)."
  },
  nereid_riptide_lure: {
    id: "nereid_riptide_lure",
    name: "Riptide Lure",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "enemy",
    targetRange: 2,
    effect: { kind: "pull", amount: 1, targetRange: 2 },
    effects: [{ trigger: "on_cast", kind: "pull", amount: 1, target: "enemy", range: "fixed", targetRange: 2 }],
    text: "Pull (1), Range 2."
  },
  nereid_call_flood: {
    id: "nereid_call_flood",
    name: "Call the Flood",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "tile",
    effect: { kind: "flood", target: "tile" },
    effects: [{ trigger: "on_cast", kind: "flood", target: "tile", range: "source_attack_range" }],
    text: "Flood target tile."
  }
};

window.STARTER_SCENARIO = {
  players: {
    P1: {
      name: "P1 — Humanum",
      deck: [
        "humanum_legionnaire", "humanum_war_engineer", "humanum_aegis", "humanum_divine_blessing", "humanum_shield_bearer", "humanum_longbowman",
        "humanum_royal_commander", "humanum_paladin", "humanum_cataphract", "humanum_excalibur", "humanum_pinning_shot", "humanum_null_edict",
        "humanum_legionnaire", "humanum_longbowman", "humanum_divine_blessing"
      ],
      hand: ["humanum_legionnaire", "humanum_war_engineer", "humanum_aegis", "humanum_divine_blessing", "humanum_shield_bearer", "humanum_longbowman", "humanum_royal_commander", "humanum_pinning_shot"]
    },
    P2: {
      name: "P2 — Nereids",
      deck: [
        "nereid_stalker", "nereid_tideguard", "nereid_sentinel", "nereid_tidecaller", "nereid_water_sprite", "nereid_tidal_bolt",
        "nereid_siren_silence", "nereid_siren_song", "nereid_cleansing_tide", "nereid_void_current", "nereid_echoing_wave", "nereid_riptide_lure",
        "nereid_call_flood", "nereid_wavewalker", "nereid_water_wraith", "nereid_floodblade", "nereid_tidecaller", "nereid_tidal_bolt", "nereid_siren_song"
      ],
      hand: ["nereid_stalker", "nereid_tideguard", "nereid_sentinel", "nereid_tidecaller", "nereid_water_sprite", "nereid_tidal_bolt", "nereid_siren_song", "nereid_void_current", "nereid_echoing_wave", "nereid_riptide_lure", "nereid_call_flood", "nereid_water_wraith", "nereid_wavewalker"]
    }
  },
  units: [
    {
      id: "darius",
      owner: "P1",
      name: "Emperor Darius",
      type: "Leader",
      q: -3,
      r: 6,
      attack: 2,
      health: 12,
      move: 2,
      range: 1,
      facing: 0,
      keywords: { Shield: 1 }
    },
    {
      id: "legionnaire",
      owner: "P1",
      name: "Legionnaire",
      type: "Unit",
      q: -4,
      r: 6,
      attack: 2,
      health: 4,
      move: 2,
      range: 1,
      facing: 0,
      keywords: { Shield: 1 }
    },
    {
      id: "war_engineer",
      owner: "P1",
      name: "War Engineer",
      type: "Unit",
      q: -3,
      r: 6,
      attack: 1,
      health: 3,
      move: 2,
      range: 1,
      facing: 0,
      keywords: { Construct: 1, Expend: 1 }
    },
    {
      id: "longbowman",
      owner: "P1",
      name: "Longbowman",
      type: "Unit",
      q: -1,
      r: 2,
      attack: 2,
      health: 2,
      move: 2,
      range: 3,
      facing: 0,
      keywords: { Ranged: 3 }
    },
    {
      id: "royal_commander",
      owner: "P1",
      name: "Royal Commander",
      type: "Unit",
      q: -2,
      r: 3,
      attack: 3,
      health: 4,
      move: 2,
      range: 1,
      facing: 0,
      keywords: { AuraShield: 1, Armour: 1 }
    },
    {
      id: "nereid_leader",
      owner: "P2",
      name: "Thalassa, Tide-Sovereign",
      type: "Leader",
      q: 3,
      r: -6,
      attack: 2,
      health: 12,
      move: 2,
      range: 1,
      facing: 3,
      keywords: { Spellveil: 1, TideSovereign: 1, CallTheTide: 2 }
    },
    {
      id: "sentinel",
      owner: "P2",
      name: "Reactive Sentinel",
      type: "Unit",
      q: 2,
      r: -6,
      attack: 2,
      health: 3,
      move: 1,
      range: 1,
      facing: 3,
      keywords: { Reactive: 1 }
    },
    {
      id: "tideguard",
      owner: "P2",
      name: "Tideguard Taunter",
      type: "Unit",
      q: 3,
      r: -6,
      attack: 1,
      health: 5,
      move: 1,
      range: 1,
      facing: 3,
      keywords: { Shield: 1, Taunt: 1 }
    },
    {
      id: "tidecaller",
      owner: "P2",
      name: "Tidecaller",
      type: "Unit",
      q: 1,
      r: -2,
      attack: 2,
      health: 2,
      move: 2,
      range: 3,
      facing: 3,
      keywords: { Ranged: 3 }
    },
    {
      id: "water_wraith",
      owner: "P2",
      name: "Water Wraith",
      type: "Unit",
      q: 1,
      r: -1,
      attack: 2,
      health: 4,
      move: 2,
      range: 2,
      facing: 3,
      keywords: { Waterwalk: 1, Absorb: 3 },
      cardId: "nereid_water_wraith"
    },
    {
      id: "wavewalker",
      owner: "P2",
      name: "Wavewalker",
      type: "Unit",
      q: 4,
      r: -6,
      attack: 2,
      health: 3,
      move: 3,
      range: 1,
      facing: 3,
      keywords: { Waterwalk: 1 },
      cardId: "nereid_wavewalker"
    },
    {
      id: "sprite",
      owner: "P2",
      name: "Water Sprite",
      type: "Unit",
      q: 0,
      r: -2,
      attack: 1,
      health: 1,
      move: 2,
      range: 1,
      facing: 3,
      keywords: { Cloak: 1, LastWishFlood: 1 }
    }
  ],
  terrain: {
    "0,-1": "Forest",
    "1,-1": "Water",
    "-1,1": "Flood",
    "0,2": "Mountain",
    "-3,1": "Forest",
    "3,-1": "Water",
    "2,1": "Flood",
    "-1,-2": "Forest",
    "1,2": "Mountain"
  }
};


// v0.36 Starter Playtest Pack — Elphin prototype cards.
// Uses already-supported engine effects: ranged attacks, Poison, Root, Cloak, Heal, Cleanse, and damage.
window.CARD_DB = window.CARD_DB || {};
Object.assign(window.CARD_DB, {
  elphin_thorn_scout: {
    id: "elphin_thorn_scout",
    name: "Thorn Scout",
    faction: "Elphin",
    type: "Unit",
    cost: 1,
    attack: 1,
    health: 2,
    move: 3,
    range: 1,
    keywords: { Forestwalk: 1 },
    text: "Forestwalk."
  },
  elphin_sylvan_archer: {
    id: "elphin_sylvan_archer",
    name: "Sylvan Archer",
    faction: "Elphin",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 2,
    move: 2,
    range: 3,
    keywords: { Ranged: 3, Forestwalk: 1 },
    text: "Ranged (3). Forestwalk."
  },
  elphin_venomblade: {
    id: "elphin_venomblade",
    name: "Venomblade",
    faction: "Elphin",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 2,
    move: 2,
    range: 1,
    keywords: { Poison: 1 },
    text: "Poison (1)."
  },
  elphin_briar_warden: {
    id: "elphin_briar_warden",
    name: "Briar Warden",
    faction: "Elphin",
    type: "Unit",
    cost: 3,
    attack: 2,
    health: 4,
    move: 2,
    range: 1,
    keywords: { Taunt: 1, Forestwalk: 1 },
    text: "Taunt. Forestwalk."
  },
  elphin_moonbow_adept: {
    id: "elphin_moonbow_adept",
    name: "Moonbow Adept",
    faction: "Elphin",
    type: "Unit",
    cost: 3,
    attack: 2,
    health: 3,
    move: 2,
    range: 3,
    keywords: { Ranged: 3 },
    text: "Ranged (3)."
  },
  elphin_grove_healer: {
    id: "elphin_grove_healer",
    name: "Grove Healer",
    faction: "Elphin",
    type: "Unit",
    cost: 3,
    attack: 1,
    health: 4,
    move: 2,
    range: 2,
    keywords: { Forestwalk: 1 },
    text: "Forestwalk."
  },
  elphin_ancient_treant: {
    id: "elphin_ancient_treant",
    name: "Ancient Treant",
    faction: "Elphin",
    type: "Unit",
    cost: 5,
    attack: 4,
    health: 6,
    move: 1,
    range: 1,
    keywords: { Taunt: 1, Armour: 1 },
    text: "Taunt. Armour (1)."
  },
  elphin_binding_roots: {
    id: "elphin_binding_roots",
    name: "Binding Roots",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "status", status: "Root", duration: 1 },
    text: "Root (1)."
  },
  elphin_thorn_volley: {
    id: "elphin_thorn_volley",
    name: "Thorn Volley",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "damage_status", amount: 1, status: "Poison", duration: 2 },
    text: "Deal 1 damage. Poison (1): 1 damage at the start of each of its owner's turns, for 2 turns."
  },
  elphin_forest_ambush: {
    id: "elphin_forest_ambush",
    name: "Forest Ambush",
    faction: "Elphin",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "damage", amount: 2 },
    text: "Deal 2 damage."
  },
  elphin_verdant_mending: {
    id: "elphin_verdant_mending",
    name: "Verdant Mending",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "ally",
    effect: { kind: "heal", amount: 2, repeats: 2 },
    text: "Heal (2) twice."
  },
  elphin_moonlit_veil: {
    id: "elphin_moonlit_veil",
    name: "Moonlit Veil",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "ally",
    effect: { kind: "status", status: "Cloak", duration: 1 },
    text: "Cloak (1)."
  },
  elphin_grove_cleanse: {
    id: "elphin_grove_cleanse",
    name: "Grove Cleanse",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "ally",
    effect: { kind: "cleanse" },
    text: "Cleanse."
  }
});


// v0.37 — card art attachment pass and expanded starter card pool.
(function(){
  const card = window.CARD_DB || {};
  function art(src, artist, flavour) {
    return {
      artist: artist || "OpenAI",
      flavour: flavour || "",
      vanity: {
        border: card.border || "default",
        rarity: card.rarity || "common",
        frame: card.type || "Unit",
        texture: (card.faction || "neutral").toLowerCase(),
        watermark: card.faction || "Neutral",
        art: { mode: "linked", src, fit: "cover" }
      }
    };
  }
  const map = {
    humanum_legionnaire: ["assets/art/humanum_legionnaire.png", "OpenAI", "Hold the line."],
    humanum_war_engineer: ["assets/art/humanum_war_engineer.png", "OpenAI", "Every empire is built twice — first in plans, then in stone."],
    humanum_shield_bearer: ["assets/art/humanum_shield_bearer.png", "OpenAI", "Stand firm."],
    humanum_longbowman: ["assets/art/humanum_longbowman.png", "OpenAI", "The horizon is their battlefield."],
    humanum_royal_commander: ["assets/art/humanum_royal_commander.png", "OpenAI", "Advance beneath the standard."],
    humanum_paladin: ["assets/art/humanum_paladin.png", "OpenAI", "Faith made steel."],
    humanum_cataphract: ["assets/art/humanum_cataphract.png", "OpenAI", "Where the charge lands, the line breaks."],
    humanum_aegis: ["assets/art/humanum_aegis.png", "OpenAI", "The wall that walks with you."],
    humanum_excalibur: ["assets/art/humanum_excalibur.png", "OpenAI", "A promise forged into a blade."],
    humanum_divine_blessing: ["assets/art/humanum_divine_blessing.png", "OpenAI", "Light remembers the worthy."],
    humanum_pinning_shot: ["assets/art/humanum_pinning_shot.png", "OpenAI", "One arrow. One moment. No escape."],
    humanum_null_edict: ["assets/art/humanum_null_edict.png", "OpenAI", "What is spoken can be unspoken."],
    nereid_stalker: ["assets/art/nereid_stalker.png", "OpenAI", "The tide hides its knives."],
    nereid_tideguard: ["assets/art/nereid_tideguard.png", "OpenAI", "Break upon me."],
    nereid_sentinel: ["assets/art/nereid_sentinel.png", "OpenAI", "Each wave answers trespass."],
    nereid_tidecaller: ["assets/art/nereid_tidecaller.png", "OpenAI", "The sea obeys her hand."],
    nereid_water_sprite: ["assets/art/nereid_water_sprite.png", "OpenAI", "Born of laughter and spray."],
    nereid_siren_silence: ["assets/art/nereid_siren_silence.png", "OpenAI", "A hush that drowns thought."],
    nereid_tidal_bolt: ["assets/art/nereid_tidal_bolt.png", "OpenAI", "The wave strikes harder than steel."],
    nereid_siren_song: ["assets/art/nereid_siren_song.png", "OpenAI", "Listen, and forget to fight."],
    nereid_cleansing_tide: ["assets/art/nereid_cleansing_tide.png", "OpenAI", "The sea takes what should not remain."],
    nereid_void_current: ["assets/art/nereid_void_current.png", "OpenAI", "Where the tide turns black, meaning unravels."],
    nereid_echoing_wave: ["assets/art/nereid_echoing_wave.png", "OpenAI", "Momentum is a weapon."],
    nereid_riptide_lure: ["assets/art/nereid_riptide_lure.png", "OpenAI", "Come closer."],
    nereid_call_flood: ["assets/art/nereid_call_flood.png", "OpenAI", "Water remembers every hollow."],
    nereid_water_wraith: ["assets/art/nereid_water_wraith.png", "OpenAI", "Bound by nothing but the deep."],
    nereid_wavewalker: ["assets/art/nereid_wavewalker.png", "OpenAI", "She runs where others drown."],
    elphin_thorn_scout: ["assets/art/elphin_thorn_scout.png", "OpenAI", "Leaf-shadows carry quick feet."],
    elphin_sylvan_archer: ["assets/art/elphin_sylvan_archer.png", "OpenAI", "A bowstring hums with the forest."],
    elphin_venomblade: ["assets/art/elphin_venomblade.png", "OpenAI", "Green silence, silver edge."],
    elphin_briar_warden: ["assets/art/elphin_briar_warden.png", "OpenAI", "The thicket itself stands guard."],
    elphin_moonbow_adept: ["assets/art/elphin_moonbow_adept.png", "OpenAI", "Moonlight finds the mark."],
    elphin_grove_healer: ["assets/art/elphin_grove_healer.png", "OpenAI", "Life answers life."],
    elphin_ancient_treant: ["assets/art/elphin_ancient_treant.png", "OpenAI", "Older than kingdoms, slower than wrath."],
    elphin_binding_roots: ["assets/art/elphin_binding_roots.png", "OpenAI", "The forest does not forget your step."],
    elphin_thorn_volley: ["assets/art/elphin_thorn_volley.png", "OpenAI", "Every branch can become a spear."],
    elphin_forest_ambush: ["assets/art/elphin_forest_ambush.png", "OpenAI", "From shadow and leaf, the strike is unseen."],
    elphin_verdant_mending: ["assets/art/elphin_verdant_mending.png", "OpenAI", "Life answered by life."],
    elphin_moonlit_veil: ["assets/art/elphin_moonlit_veil.png", "OpenAI", "Moonlight weaves, and harm turns aside."],
    elphin_grove_cleanse: ["assets/art/elphin_grove_cleanse.png", "OpenAI", "The grove remembers what is true."]
  };
  Object.entries(map).forEach(([id, cfg]) => { if (window.CARD_DB[id]) Object.assign(window.CARD_DB[id], art(cfg[0], cfg[1], cfg[2])); });
})();

Object.assign(window.CARD_DB, {
  humanum_vanguard_squire: {
    id: "humanum_vanguard_squire",
    name: "Vanguard Squire",
    faction: "Humanum",
    type: "Unit",
    cost: 1,
    attack: 2,
    health: 1,
    move: 2,
    range: 1,
    keywords: { FirstStrike: 1 },
    text: "First Strike.",
    artist: "OpenAI",
    flavour: "The first to surge and the first to bleed.",
    vanity: { frame: "Unit", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_vanguard_squire.png", fit: "cover" } }
  },
  humanum_bastion_knight: {
    id: "humanum_bastion_knight",
    name: "Bastion Knight",
    faction: "Humanum",
    type: "Unit",
    cost: 5,
    attack: 3,
    health: 6,
    move: 1,
    range: 1,
    keywords: { Shield: 1, Taunt: 1, Armour: 1 },
    text: "Shield. Taunt. Armour (1).",
    artist: "OpenAI",
    flavour: "Advance stops where the bastion stands.",
    vanity: { frame: "Unit", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_bastion_knight.png", fit: "cover" } }
  },
  humanum_holy_light: {
    id: "humanum_holy_light",
    name: "Holy Light",
    faction: "Humanum",
    type: "Spell",
    cost: 2,
    target: "ally",
    effect: { kind: "heal", amount: 2, repeats: 1 },
    text: "Heal (2).",
    artist: "OpenAI",
    flavour: "A brief warmth against the dark.",
    vanity: { frame: "Spell", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_holy_light.png", fit: "cover" } }
  },
  nereid_reef_scout: {
    id: "nereid_reef_scout",
    name: "Reef Scout",
    faction: "Nereids",
    type: "Unit",
    cost: 1,
    attack: 1,
    health: 2,
    move: 3,
    range: 1,
    keywords: { Waterwalk: 1 },
    text: "Waterwalk.",
    artist: "OpenAI",
    flavour: "The reef is a road if you learn its rhythm.",
    vanity: { frame: "Unit", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_reef_scout.png", fit: "cover" } }
  },
  nereid_tide_hexer: {
    id: "nereid_tide_hexer",
    name: "Tide Hexer",
    faction: "Nereids",
    type: "Unit",
    cost: 4,
    attack: 2,
    health: 4,
    move: 2,
    range: 2,
    keywords: { Ranged: 2 },
    text: "Ranged (2).",
    artist: "OpenAI",
    flavour: "Some currents erode more than stone.",
    vanity: { frame: "Unit", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_tide_hexer.png", fit: "cover" } }
  },
  nereid_crashing_surge: {
    id: "nereid_crashing_surge",
    name: "Crashing Surge",
    faction: "Nereids",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "push", amount: 2 },
    effects: [{ trigger: "on_cast", kind: "push", amount: 2, target: "enemy", range: "source_attack_range" }],
    text: "Push (2).",
    artist: "OpenAI",
    flavour: "Not every wave recedes gently.",
    vanity: { frame: "Spell", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_crashing_surge.png", fit: "cover" } }
  },
  elphin_canopy_runner: {
    id: "elphin_canopy_runner",
    name: "Canopy Runner",
    faction: "Elphin",
    type: "Unit",
    cost: 2,
    attack: 2,
    health: 3,
    move: 3,
    range: 1,
    keywords: { Forestwalk: 1 },
    text: "Forestwalk.",
    artist: "OpenAI",
    flavour: "From branch to branch, never touching the ground long enough to die.",
    vanity: { frame: "Unit", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_canopy_runner.png", fit: "cover" } }
  },
  elphin_starbloom_mystic: {
    id: "elphin_starbloom_mystic",
    name: "Starbloom Mystic",
    faction: "Elphin",
    type: "Unit",
    cost: 4,
    attack: 2,
    health: 4,
    move: 2,
    range: 2,
    keywords: { Ranged: 2 },
    text: "Ranged (2).",
    artist: "OpenAI",
    flavour: "Moonlight and memory become arrows in her hands.",
    vanity: { frame: "Unit", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_starbloom_mystic.png", fit: "cover" } }
  },
  elphin_thicket_grasp: {
    id: "elphin_thicket_grasp",
    name: "Thicket Grasp",
    faction: "Elphin",
    type: "Spell",
    cost: 2,
    target: "enemy",
    effect: { kind: "status", status: "Root", duration: 1 },
    text: "Root (1).",
    artist: "OpenAI",
    flavour: "Step once, and the roots learn your name.",
    vanity: { frame: "Spell", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_thicket_grasp.png", fit: "cover" } }
  }
});


// v0.38 — Starter Deck Maturity Pass: extra unique cards across the mana curve.
// These cards intentionally use already-supported rules hooks so the core engine remains stable.
Object.assign(window.CARD_DB, {
  humanum_field_chaplain: {
    id: "humanum_field_chaplain",
    name: "Field Chaplain",
    faction: "Humanum",
    type: "Unit",
    cost: 2,
    attack: 1,
    health: 3,
    move: 2,
    range: 2,
    keywords: { Ranged: 2 },
    text: "Ranged (2).",
    artist: "Art Department / OpenAI",
    flavour: "Order, courage, and a steady hand.",
    vanity: { frame: "Unit", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_divine_blessing.png", fit: "cover" } }
  },
  humanum_oathkeeper: {
    id: "humanum_oathkeeper",
    name: "Oathkeeper",
    faction: "Humanum",
    type: "Unit",
    cost: 3,
    attack: 2,
    health: 5,
    move: 1,
    range: 1,
    keywords: { Shield: 1, Taunt: 1 },
    text: "Shield. Taunt.",
    artist: "Art Department / OpenAI",
    flavour: "An oath can weigh more than armour.",
    vanity: { frame: "Unit", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_shield_bearer.png", fit: "cover" } }
  },
  humanum_eagle_eye_arbalest: {
    id: "humanum_eagle_eye_arbalest",
    name: "Eagle-Eye Arbalest",
    faction: "Humanum",
    type: "Unit",
    cost: 3,
    attack: 3,
    health: 2,
    move: 1,
    range: 4,
    keywords: { Ranged: 4 },
    text: "Ranged (4).",
    artist: "Art Department / OpenAI",
    flavour: "A longer sightline is a kind of authority.",
    vanity: { frame: "Unit", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum/humanum_eagle_eye_arbalest.png", fit: "cover" } }
  },
  humanum_rallying_standard: {
    id: "humanum_rallying_standard",
    name: "Rallying Standard",
    faction: "Humanum",
    type: "Artifact",
    cost: 3,
    grants: { keywords: { Armour: 1 }, attack: 1, health: 1, move: 0 },
    target: "ally",
    text: "Equipped Unit gains +1 Attack, +1 Health, and Armour (1).",
    artist: "Art Department / OpenAI",
    flavour: "Where the banner stands, the line remembers itself.",
    vanity: { frame: "Artifact", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_royal_commander.png", fit: "cover" } }
  },
  humanum_sunlance_volley: {
    id: "humanum_sunlance_volley",
    name: "Sunlance Volley",
    faction: "Humanum",
    type: "Spell",
    cost: 4,
    target: "enemy",
    effect: { kind: "damage", amount: 3 },
    text: "Deal 3 damage.",
    artist: "Art Department / OpenAI",
    flavour: "The sky becomes a regiment.",
    vanity: { frame: "Spell", texture: "humanum", watermark: "Humanum", art: { mode: "linked", src: "assets/art/humanum_pinning_shot.png", fit: "cover" } }
  },

  nereid_shoal_skirmisher: {
    id: "nereid_shoal_skirmisher",
    name: "Shoal Skirmisher",
    faction: "Nereids",
    type: "Unit",
    cost: 1,
    attack: 2,
    health: 1,
    move: 3,
    range: 1,
    keywords: { Waterwalk: 1 },
    text: "Waterwalk.",
    artist: "Art Department / OpenAI",
    flavour: "Fast as foam, sharp as reef glass.",
    vanity: { frame: "Unit", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_wavewalker.png", fit: "cover" } }
  },
  nereid_brineblade_rogue: {
    id: "nereid_brineblade_rogue",
    name: "Brineblade Rogue",
    faction: "Nereids",
    type: "Unit",
    cost: 3,
    attack: 3,
    health: 3,
    move: 2,
    range: 1,
    keywords: { Waterwalk: 1, Poison: 1 },
    text: "Waterwalk. Poison (1).",
    artist: "Art Department / OpenAI",
    flavour: "Salt keeps the wound open.",
    vanity: { frame: "Unit", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_stalker.png", fit: "cover" } }
  },
  nereid_undertow_adept: {
    id: "nereid_undertow_adept",
    name: "Undertow Adept",
    faction: "Nereids",
    type: "Unit",
    cost: 3,
    attack: 2,
    health: 3,
    move: 2,
    range: 2,
    keywords: { Ranged: 2, Waterwalk: 1 },
    text: "Ranged (2). Waterwalk.",
    artist: "Art Department / OpenAI",
    flavour: "The pull begins before you feel it.",
    vanity: { frame: "Unit", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_riptide_lure.png", fit: "cover" } }
  },
  nereid_mist_veil: {
    id: "nereid_mist_veil",
    name: "Mist Veil",
    faction: "Nereids",
    type: "Spell",
    cost: 2,
    target: "ally",
    effect: { kind: "status", status: "Cloak", duration: 1 },
    text: "Cloak (1).",
    artist: "Art Department / OpenAI",
    flavour: "A body is only visible when the water permits it.",
    vanity: { frame: "Spell", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_water_sprite.png", fit: "cover" } }
  },
  nereid_drowning_grip: {
    id: "nereid_drowning_grip",
    name: "Drowning Grip",
    faction: "Nereids",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "damage_status", amount: 1, status: "Stun", duration: 1 },
    text: "Deal 1 damage. Stun (1).",
    artist: "Art Department / OpenAI",
    flavour: "The sea does not need hands to hold you.",
    vanity: { frame: "Spell", texture: "nereids", watermark: "Nereids", art: { mode: "linked", src: "assets/art/nereid_siren_song.png", fit: "cover" } }
  },

  elphin_rootling_guard: {
    id: "elphin_rootling_guard",
    name: "Rootling Guard",
    faction: "Elphin",
    type: "Unit",
    cost: 1,
    attack: 1,
    health: 3,
    move: 1,
    range: 1,
    keywords: { Taunt: 1 },
    text: "Taunt.",
    artist: "Art Department / OpenAI",
    flavour: "Small roots can still trip giants.",
    vanity: { frame: "Unit", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_briar_warden.png", fit: "cover" } }
  },
  elphin_duskleaf_ranger: {
    id: "elphin_duskleaf_ranger",
    name: "Duskleaf Ranger",
    faction: "Elphin",
    type: "Unit",
    cost: 3,
    attack: 2,
    health: 2, // v0.158.0 balance: was 3
    move: 2,
    range: 3,
    keywords: { Ranged: 3, Poison: 1 },
    text: "Ranged (3). Poison (1).",
    artist: "Art Department / OpenAI",
    flavour: "The arrow is only the first symptom.",
    vanity: { frame: "Unit", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_venomblade.png", fit: "cover" } }
  },
  elphin_wildwood_sentinel: {
    id: "elphin_wildwood_sentinel",
    name: "Wildwood Sentinel",
    faction: "Elphin",
    type: "Unit",
    cost: 4,
    attack: 2,
    health: 5,
    move: 1,
    range: 1,
    keywords: { Taunt: 1, Armour: 1, Forestwalk: 1 },
    text: "Taunt. Armour (1). Forestwalk.",
    artist: "Art Department / OpenAI",
    flavour: "The forest chooses where the battle stops.",
    vanity: { frame: "Unit", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_ancient_treant.png", fit: "cover" } }
  },
  elphin_thornsnare: {
    id: "elphin_thornsnare",
    name: "Thornsnare",
    faction: "Elphin",
    type: "Spell",
    cost: 3,
    target: "enemy",
    effect: { kind: "damage_status", amount: 1, status: "Root", duration: 1 },
    text: "Deal 1 damage. Root (1).",
    artist: "Art Department / OpenAI",
    flavour: "The briars punish every struggle.",
    vanity: { frame: "Spell", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_binding_roots.png", fit: "cover" } }
  },
  elphin_moonwell_ward: {
    id: "elphin_moonwell_ward",
    name: "Moonwell Ward",
    faction: "Elphin",
    type: "Spell",
    cost: 3,
    target: "ally",
    effect: { kind: "heal", amount: 3, repeats: 1 },
    text: "Heal (3).",
    artist: "Art Department / OpenAI",
    flavour: "Still water, patient light.",
    vanity: { frame: "Spell", texture: "elphin", watermark: "Elphin", art: { mode: "linked", src: "assets/art/elphin_verdant_mending.png", fit: "cover" } }
  }
});


// v0.44 — Art Department Import v0.01.
// Approved full-card renders are kept separate from art-only crops.
// The selected-card panel uses vanity.cardRender.src when available.
(function(){
  const artDepartmentVersion = "art_v0_01";
  const template = "standard_card_template_v1";
  const imported = {
  "elphin_sylvan_archer": {
    "cardRenderSrc": "assets/art_department/art_v0_01/cards/elphin/elphin_sylvan_archer.png",
    "artOnlySrc": "assets/art_department/art_v0_01/art/elphin/elphin_sylvan_archer.png",
    "artist": "Art Department / OpenAI"
  },
  "humanum_legionnaire": {
    "cardRenderSrc": "assets/art_department/art_v0_01/cards/humanum/humanum_legionnaire.png",
    "artOnlySrc": "assets/art_department/art_v0_01/art/humanum/humanum_legionnaire.png",
    "artist": "Art Department / OpenAI"
  },
  "nereid_call_flood": {
    "cardRenderSrc": "assets/art_department/art_v0_01/cards/nereids/nereid_call_flood.png",
    "artOnlySrc": "assets/art_department/art_v0_01/art/nereids/nereid_call_flood.png",
    "artist": "Art Department / OpenAI"
  }
};
  Object.entries(imported).forEach(([cardId, cfg]) => {
    const card = window.CARD_DB?.[cardId];
    if (!card) return;
    card.artist = cfg.artist || card.artist || "Art Department / OpenAI";
    card.artDepartment = {
      version: artDepartmentVersion,
      template,
      status: "approved",
      importedIn: "v0.44"
    };
    card.vanity = card.vanity || {};
    card.vanity.frame = card.vanity.frame || card.type || "Card";
    card.vanity.texture = card.vanity.texture || String(card.faction || "neutral").toLowerCase();
    card.vanity.watermark = card.vanity.watermark || card.faction || "Neutral";
    if (cfg.artOnlySrc) card.vanity.art = { mode: "linked", src: cfg.artOnlySrc, fit: "cover" };
    if (cfg.cardRenderSrc) card.vanity.cardRender = { mode: "linked", src: cfg.cardRenderSrc, fit: "contain", template };
  });
})();


// v0.44 — Humanum Full Card Render Import.
// Approved Humanum full-card renders from Art Department batches art_v0_05 and art_v0_06.
// These override earlier prototype/crop art for the matching Humanum cards.
(function(){
  const imported = {
  "humanum_legionnaire": {
    "cardId": "humanum_legionnaire",
    "name": "Legionnaire",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_legionnaire.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_legionnaire.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_legionnaire.png"
  },
  "humanum_shield_bearer": {
    "cardId": "humanum_shield_bearer",
    "name": "Shield Bearer",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_shield_bearer.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_shield_bearer.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_shield_bearer.png"
  },
  "humanum_longbowman": {
    "cardId": "humanum_longbowman",
    "name": "Longbowman",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_longbowman.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_longbowman.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_longbowman.png"
  },
  "humanum_war_engineer": {
    "cardId": "humanum_war_engineer",
    "name": "War Engineer",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_war_engineer.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_war_engineer.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_war_engineer.png"
  },
  "humanum_divine_blessing": {
    "cardId": "humanum_divine_blessing",
    "name": "Divine Blessing",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_divine_blessing.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_divine_blessing.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_divine_blessing.png"
  },
  "humanum_pinning_shot": {
    "cardId": "humanum_pinning_shot",
    "name": "Pinning Shot",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_05",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_05/cards/humanum/humanum_pinning_shot.png",
    "artOnlySrc": "assets/art_department/art_v0_05/art/humanum/humanum_pinning_shot.png",
    "thumbnailSrc": "assets/art_department/art_v0_05/thumbnails/humanum/humanum_pinning_shot.png"
  },
  "humanum_vanguard_squire": {
    "cardId": "humanum_vanguard_squire",
    "name": "Vanguard Squire",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_vanguard_squire.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_vanguard_squire.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_vanguard_squire.png"
  },
  "humanum_holy_light": {
    "cardId": "humanum_holy_light",
    "name": "Holy Light",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_holy_light.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_holy_light.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_holy_light.png"
  },
  "humanum_paladin": {
    "cardId": "humanum_paladin",
    "name": "Paladin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_paladin.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_paladin.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_paladin.png"
  },
  "humanum_royal_commander": {
    "cardId": "humanum_royal_commander",
    "name": "Royal Commander",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_royal_commander.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_royal_commander.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_royal_commander.png"
  },
  "humanum_cataphract": {
    "cardId": "humanum_cataphract",
    "name": "Armoured Cataphract",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_cataphract.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_cataphract.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_cataphract.png"
  },
  "humanum_bastion_knight": {
    "cardId": "humanum_bastion_knight",
    "name": "Bastion Knight",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_bastion_knight.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_bastion_knight.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_bastion_knight.png"
  },
  "humanum_aegis": {
    "cardId": "humanum_aegis",
    "name": "Aegis",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_aegis.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_aegis.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_aegis.png"
  },
  "humanum_excalibur": {
    "cardId": "humanum_excalibur",
    "name": "Excalibur",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_excalibur.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_excalibur.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_excalibur.png"
  },
  "humanum_null_edict": {
    "cardId": "humanum_null_edict",
    "name": "Null Edict",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_06",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_06/cards/humanum/humanum_null_edict.png",
    "artOnlySrc": "assets/art_department/art_v0_06/art/humanum/humanum_null_edict.png",
    "thumbnailSrc": "assets/art_department/art_v0_06/thumbnails/humanum/humanum_null_edict.png"
  }
};
  Object.entries(imported).forEach(([cardId, cfg]) => {
    const card = window.CARD_DB?.[cardId];
    if (!card) return;
    card.artist = cfg.artist || card.artist || "Art Department / OpenAI";
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.humanumRenderImport = {
      version: cfg.version,
      template: cfg.template,
      status: "approved",
      importedIn: "v0.44"
    };
    card.vanity = card.vanity || {};
    card.vanity.frame = card.vanity.frame || card.type || "Card";
    card.vanity.texture = card.vanity.texture || String(card.faction || "humanum").toLowerCase();
    card.vanity.watermark = card.vanity.watermark || card.faction || "Humanum";
    card.vanity.cardRender = { mode: "linked", src: cfg.cardRenderSrc, fit: "contain", template: cfg.template };
    card.vanity.art = { mode: "linked", src: cfg.artOnlySrc, fit: "cover" };
    card.vanity.thumbnail = { mode: "linked", src: cfg.thumbnailSrc, fit: "cover" };
  });
})();


// v0.44 — Complete Approved Card Art Import (regular cards).
(function(){
  const imported = {
  "humanum_legionnaire": {
    "name": "Legionnaire",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_legionnaire.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_legionnaire.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_legionnaire.png"
  },
  "humanum_shield_bearer": {
    "name": "Shield Bearer",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_shield_bearer.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_shield_bearer.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_shield_bearer.png"
  },
  "humanum_longbowman": {
    "name": "Longbowman",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_longbowman.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_longbowman.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_longbowman.png"
  },
  "humanum_war_engineer": {
    "name": "War Engineer",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_war_engineer.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_war_engineer.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_war_engineer.png"
  },
  "humanum_divine_blessing": {
    "name": "Divine Blessing",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_divine_blessing.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_divine_blessing.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_divine_blessing.png"
  },
  "humanum_pinning_shot": {
    "name": "Pinning Shot",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_pinning_shot.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_pinning_shot.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_pinning_shot.png"
  },
  "humanum_vanguard_squire": {
    "name": "Vanguard Squire",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_vanguard_squire.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_vanguard_squire.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_vanguard_squire.png"
  },
  "humanum_holy_light": {
    "name": "Holy Light",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_holy_light.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_holy_light.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_holy_light.png"
  },
  "humanum_paladin": {
    "name": "Paladin",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_paladin.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_paladin.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_paladin.png"
  },
  "humanum_royal_commander": {
    "name": "Royal Commander",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_royal_commander.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_royal_commander.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_royal_commander.png"
  },
  "humanum_cataphract": {
    "name": "Armoured Cataphract",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_cataphract.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_cataphract.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_cataphract.png"
  },
  "humanum_bastion_knight": {
    "name": "Bastion Knight",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_bastion_knight.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_bastion_knight.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_bastion_knight.png"
  },
  "humanum_aegis": {
    "name": "Aegis",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_aegis.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_aegis.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_aegis.png"
  },
  "humanum_excalibur": {
    "name": "Excalibur",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_excalibur.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_excalibur.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_excalibur.png"
  },
  "humanum_null_edict": {
    "name": "Null Edict",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/humanum/humanum_null_edict.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/humanum/humanum_null_edict.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/humanum/humanum_null_edict.png"
  },
  "nereid_water_sprite": {
    "name": "Water Sprite",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_water_sprite.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_water_sprite.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_water_sprite.png"
  },
  "nereid_reef_scout": {
    "name": "Reef Scout",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_reef_scout.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_reef_scout.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_reef_scout.png"
  },
  "nereid_stalker": {
    "name": "Daggerfin Stalker",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_stalker.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_stalker.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_stalker.png"
  },
  "nereid_sentinel": {
    "name": "Reactive Sentinel",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_sentinel.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_sentinel.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_sentinel.png"
  },
  "nereid_tidecaller": {
    "name": "Tidecaller",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_tidecaller.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_tidecaller.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_tidecaller.png"
  },
  "nereid_tidal_bolt": {
    "name": "Tidal Bolt",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_tidal_bolt.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_tidal_bolt.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_tidal_bolt.png"
  },
  "nereid_cleansing_tide": {
    "name": "Cleansing Tide",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_cleansing_tide.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_cleansing_tide.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_cleansing_tide.png"
  },
  "nereid_riptide_lure": {
    "name": "Riptide Lure",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_riptide_lure.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_riptide_lure.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_riptide_lure.png"
  },
  "nereid_call_flood": {
    "name": "Call the Flood",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_call_flood.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_call_flood.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_call_flood.png"
  },
  "nereid_tideguard": {
    "name": "Tideguard Taunter",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_tideguard.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_tideguard.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_tideguard.png"
  },
  "nereid_siren_silence": {
    "name": "Siren of Silence",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_siren_silence.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_siren_silence.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_siren_silence.png"
  },
  "nereid_siren_song": {
    "name": "Siren Song",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_siren_song.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_siren_song.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_siren_song.png"
  },
  "nereid_echoing_wave": {
    "name": "Echoing Wave",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_echoing_wave.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_echoing_wave.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_echoing_wave.png"
  },
  "nereid_water_wraith": {
    "name": "Water Wraith",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_water_wraith.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_water_wraith.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_water_wraith.png"
  },
  "nereid_wavewalker": {
    "name": "Wavewalker",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_wavewalker.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_wavewalker.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_wavewalker.png"
  },
  "nereid_crashing_surge": {
    "name": "Crashing Surge",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_crashing_surge.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_crashing_surge.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_crashing_surge.png"
  },
  "nereid_tide_hexer": {
    "name": "Tide Hexer",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_tide_hexer.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_tide_hexer.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_tide_hexer.png"
  },
  "nereid_void_current": {
    "name": "Void Current",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/nereids/nereid_void_current.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/nereids/nereid_void_current.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/nereids/nereid_void_current.png"
  },
  "elphin_thorn_scout": {
    "name": "Thorn Scout",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_thorn_scout.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_thorn_scout.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_thorn_scout.png"
  },
  "elphin_canopy_runner": {
    "name": "Canopy Runner",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_canopy_runner.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_canopy_runner.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_canopy_runner.png"
  },
  "elphin_sylvan_archer": {
    "name": "Sylvan Archer",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_sylvan_archer.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_sylvan_archer.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_sylvan_archer.png"
  },
  "elphin_venomblade": {
    "name": "Venomblade",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_venomblade.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_venomblade.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_venomblade.png"
  },
  "elphin_binding_roots": {
    "name": "Binding Roots",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_binding_roots.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_binding_roots.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_binding_roots.png"
  },
  "elphin_thicket_grasp": {
    "name": "Thicket Grasp",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_thicket_grasp.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_thicket_grasp.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_thicket_grasp.png"
  },
  "elphin_verdant_mending": {
    "name": "Verdant Mending",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_verdant_mending.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_verdant_mending.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_verdant_mending.png"
  },
  "elphin_moonlit_veil": {
    "name": "Moonlit Veil",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_moonlit_veil.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_moonlit_veil.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_moonlit_veil.png"
  },
  "elphin_grove_cleanse": {
    "name": "Grove Cleanse",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_grove_cleanse.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_grove_cleanse.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_grove_cleanse.png"
  },
  "elphin_briar_warden": {
    "name": "Briar Warden",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_briar_warden.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_briar_warden.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_briar_warden.png"
  },
  "elphin_moonbow_adept": {
    "name": "Moonbow Adept",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_moonbow_adept.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_moonbow_adept.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_moonbow_adept.png"
  },
  "elphin_grove_healer": {
    "name": "Grove Healer",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_grove_healer.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_grove_healer.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_grove_healer.png"
  },
  "elphin_thorn_volley": {
    "name": "Thorn Volley",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_thorn_volley.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_thorn_volley.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_thorn_volley.png"
  },
  "elphin_forest_ambush": {
    "name": "Forest Ambush",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_forest_ambush.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_forest_ambush.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_forest_ambush.png"
  },
  "elphin_starbloom_mystic": {
    "name": "Starbloom Mystic",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_starbloom_mystic.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_starbloom_mystic.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_starbloom_mystic.png"
  },
  "elphin_ancient_treant": {
    "name": "Ancient Treant",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/elphin/elphin_ancient_treant.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/elphin/elphin_ancient_treant.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/elphin/elphin_ancient_treant.png"
  }
};
  Object.entries(imported).forEach(([cardId, cfg]) => {
    const card = window.CARD_DB?.[cardId]; if (!card) return;
    card.artist = cfg.artist || card.artist || "Art Department / OpenAI";
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.completeApprovedImport = { version: cfg.version, template: cfg.template, status: "approved", importedIn: "v0.44" };
    card.vanity = card.vanity || {};
    card.vanity.frame = card.vanity.frame || card.type || "Card";
    card.vanity.texture = card.vanity.texture || String(card.faction || "neutral").toLowerCase();
    card.vanity.watermark = card.vanity.watermark || card.faction || "Neutral";
    card.vanity.cardRender = { mode: "linked", src: cfg.cardRenderSrc, fit: "contain", template: cfg.template };
    card.vanity.art = { mode: "linked", src: cfg.artOnlySrc, fit: "cover" };
    card.vanity.thumbnail = { mode: "linked", src: cfg.thumbnailSrc, fit: "cover" };
  });
})();


// v0.44 — Runtime art_manifest.json synchronous fallback for regular cards.
(function(){
  const manifestAssets = {
  "humanum_legionnaire": {
    "name": "Legionnaire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_legionnaire.png",
    "art": "assets/art/humanum/humanum_legionnaire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_legionnaire.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_shield_bearer": {
    "name": "Shield Bearer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_shield_bearer.png",
    "art": "assets/art/humanum/humanum_shield_bearer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_shield_bearer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_longbowman": {
    "name": "Longbowman",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_longbowman.png",
    "art": "assets/art/humanum/humanum_longbowman.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_longbowman.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_war_engineer": {
    "name": "War Engineer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_war_engineer.png",
    "art": "assets/art/humanum/humanum_war_engineer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_war_engineer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_divine_blessing": {
    "name": "Divine Blessing",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_divine_blessing.png",
    "art": "assets/art/humanum/humanum_divine_blessing.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_divine_blessing.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_pinning_shot": {
    "name": "Pinning Shot",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_pinning_shot.png",
    "art": "assets/art/humanum/humanum_pinning_shot.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_pinning_shot.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_vanguard_squire": {
    "name": "Vanguard Squire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_vanguard_squire.png",
    "art": "assets/art/humanum/humanum_vanguard_squire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_vanguard_squire.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_holy_light": {
    "name": "Holy Light",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_holy_light.png",
    "art": "assets/art/humanum/humanum_holy_light.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_holy_light.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_paladin": {
    "name": "Paladin",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_paladin.png",
    "art": "assets/art/humanum/humanum_paladin.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_paladin.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_royal_commander": {
    "name": "Royal Commander",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_royal_commander.png",
    "art": "assets/art/humanum/humanum_royal_commander.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_royal_commander.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_cataphract": {
    "name": "Armoured Cataphract",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_cataphract.png",
    "art": "assets/art/humanum/humanum_cataphract.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_cataphract.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_bastion_knight": {
    "name": "Bastion Knight",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_bastion_knight.png",
    "art": "assets/art/humanum/humanum_bastion_knight.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_bastion_knight.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_aegis": {
    "name": "Aegis",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_aegis.png",
    "art": "assets/art/humanum/humanum_aegis.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_aegis.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_excalibur": {
    "name": "Excalibur",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_excalibur.png",
    "art": "assets/art/humanum/humanum_excalibur.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_excalibur.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_null_edict": {
    "name": "Null Edict",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_null_edict.png",
    "art": "assets/art/humanum/humanum_null_edict.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_null_edict.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_water_sprite": {
    "name": "Water Sprite",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_sprite.png",
    "art": "assets/art/nereids/nereid_water_sprite.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_sprite.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_reef_scout": {
    "name": "Reef Scout",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_reef_scout.png",
    "art": "assets/art/nereids/nereid_reef_scout.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_reef_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_stalker": {
    "name": "Daggerfin Stalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_stalker.png",
    "art": "assets/art/nereids/nereid_stalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_stalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_sentinel": {
    "name": "Reactive Sentinel",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_sentinel.png",
    "art": "assets/art/nereids/nereid_sentinel.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_sentinel.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tidecaller": {
    "name": "Tidecaller",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidecaller.png",
    "art": "assets/art/nereids/nereid_tidecaller.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidecaller.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tidal_bolt": {
    "name": "Tidal Bolt",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidal_bolt.png",
    "art": "assets/art/nereids/nereid_tidal_bolt.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidal_bolt.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_cleansing_tide": {
    "name": "Cleansing Tide",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_cleansing_tide.png",
    "art": "assets/art/nereids/nereid_cleansing_tide.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_cleansing_tide.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_riptide_lure": {
    "name": "Riptide Lure",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_riptide_lure.png",
    "art": "assets/art/nereids/nereid_riptide_lure.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_riptide_lure.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_call_flood": {
    "name": "Call the Flood",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_call_flood.png",
    "art": "assets/art/nereids/nereid_call_flood.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_call_flood.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tideguard": {
    "name": "Tideguard Taunter",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tideguard.png",
    "art": "assets/art/nereids/nereid_tideguard.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tideguard.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_silence": {
    "name": "Siren of Silence",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_silence.png",
    "art": "assets/art/nereids/nereid_siren_silence.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_silence.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_song": {
    "name": "Siren Song",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_song.png",
    "art": "assets/art/nereids/nereid_siren_song.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_song.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_echoing_wave": {
    "name": "Echoing Wave",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_echoing_wave.png",
    "art": "assets/art/nereids/nereid_echoing_wave.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_echoing_wave.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_water_wraith": {
    "name": "Water Wraith",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_wraith.png",
    "art": "assets/art/nereids/nereid_water_wraith.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_wraith.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_wavewalker": {
    "name": "Wavewalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_wavewalker.png",
    "art": "assets/art/nereids/nereid_wavewalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_wavewalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_crashing_surge": {
    "name": "Crashing Surge",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_crashing_surge.png",
    "art": "assets/art/nereids/nereid_crashing_surge.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_crashing_surge.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tide_hexer": {
    "name": "Tide Hexer",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tide_hexer.png",
    "art": "assets/art/nereids/nereid_tide_hexer.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tide_hexer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_void_current": {
    "name": "Void Current",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_void_current.png",
    "art": "assets/art/nereids/nereid_void_current.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_void_current.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_scout": {
    "name": "Thorn Scout",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_scout.png",
    "art": "assets/art/elphin/elphin_thorn_scout.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_canopy_runner": {
    "name": "Canopy Runner",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_canopy_runner.png",
    "art": "assets/art/elphin/elphin_canopy_runner.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_canopy_runner.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_sylvan_archer": {
    "name": "Sylvan Archer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_sylvan_archer.png",
    "art": "assets/art/elphin/elphin_sylvan_archer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_sylvan_archer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_venomblade": {
    "name": "Venomblade",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_venomblade.png",
    "art": "assets/art/elphin/elphin_venomblade.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_venomblade.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_binding_roots": {
    "name": "Binding Roots",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_binding_roots.png",
    "art": "assets/art/elphin/elphin_binding_roots.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_binding_roots.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thicket_grasp": {
    "name": "Thicket Grasp",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thicket_grasp.png",
    "art": "assets/art/elphin/elphin_thicket_grasp.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thicket_grasp.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_verdant_mending": {
    "name": "Verdant Mending",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_verdant_mending.png",
    "art": "assets/art/elphin/elphin_verdant_mending.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_verdant_mending.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_moonlit_veil": {
    "name": "Moonlit Veil",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonlit_veil.png",
    "art": "assets/art/elphin/elphin_moonlit_veil.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonlit_veil.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_cleanse": {
    "name": "Grove Cleanse",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_cleanse.png",
    "art": "assets/art/elphin/elphin_grove_cleanse.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_cleanse.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_briar_warden": {
    "name": "Briar Warden",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_briar_warden.png",
    "art": "assets/art/elphin/elphin_briar_warden.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_briar_warden.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_moonbow_adept": {
    "name": "Moonbow Adept",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonbow_adept.png",
    "art": "assets/art/elphin/elphin_moonbow_adept.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonbow_adept.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_healer": {
    "name": "Grove Healer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_healer.png",
    "art": "assets/art/elphin/elphin_grove_healer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_healer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_volley": {
    "name": "Thorn Volley",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_volley.png",
    "art": "assets/art/elphin/elphin_thorn_volley.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_volley.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_forest_ambush": {
    "name": "Forest Ambush",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_forest_ambush.png",
    "art": "assets/art/elphin/elphin_forest_ambush.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_forest_ambush.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_starbloom_mystic": {
    "name": "Starbloom Mystic",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_starbloom_mystic.png",
    "art": "assets/art/elphin/elphin_starbloom_mystic.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_starbloom_mystic.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_ancient_treant": {
    "name": "Ancient Treant",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_ancient_treant.png",
    "art": "assets/art/elphin/elphin_ancient_treant.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_ancient_treant.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.CARD_DB?.[cardId]; if (!card) return;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_44', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.44' };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.45 — Modernised art_v0_17 runtime fallback for regular cards.
(function(){
  const manifestAssets = {
  "elphin_ancient_treant": {
    "name": "Ancient Treant",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_ancient_treant.png",
    "art": "assets/art/elphin/elphin_ancient_treant.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_ancient_treant.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_binding_roots": {
    "name": "Binding Roots",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_binding_roots.png",
    "art": "assets/art/elphin/elphin_binding_roots.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_binding_roots.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_briar_warden": {
    "name": "Briar Warden",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_briar_warden.png",
    "art": "assets/art/elphin/elphin_briar_warden.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_briar_warden.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_canopy_runner": {
    "name": "Canopy Runner",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_canopy_runner.png",
    "art": "assets/art/elphin/elphin_canopy_runner.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_canopy_runner.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_forest_ambush": {
    "name": "Forest Ambush",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_forest_ambush.png",
    "art": "assets/art/elphin/elphin_forest_ambush.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_forest_ambush.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_cleanse": {
    "name": "Grove Cleanse",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_cleanse.png",
    "art": "assets/art/elphin/elphin_grove_cleanse.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_cleanse.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_healer": {
    "name": "Grove Healer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_healer.png",
    "art": "assets/art/elphin/elphin_grove_healer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_healer.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_moonbow_adept": {
    "name": "Moonbow Adept",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonbow_adept.png",
    "art": "assets/art/elphin/elphin_moonbow_adept.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonbow_adept.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_moonlit_veil": {
    "name": "Moonlit Veil",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonlit_veil.png",
    "art": "assets/art/elphin/elphin_moonlit_veil.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonlit_veil.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_starbloom_mystic": {
    "name": "Starbloom Mystic",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_starbloom_mystic.png",
    "art": "assets/art/elphin/elphin_starbloom_mystic.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_starbloom_mystic.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_sylvan_archer": {
    "name": "Sylvan Archer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_sylvan_archer.png",
    "art": "assets/art/elphin/elphin_sylvan_archer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_sylvan_archer.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_thicket_grasp": {
    "name": "Thicket Grasp",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thicket_grasp.png",
    "art": "assets/art/elphin/elphin_thicket_grasp.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thicket_grasp.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_scout": {
    "name": "Thorn Scout",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_scout.png",
    "art": "assets/art/elphin/elphin_thorn_scout.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_volley": {
    "name": "Thorn Volley",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_volley.png",
    "art": "assets/art/elphin/elphin_thorn_volley.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_volley.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_venomblade": {
    "name": "Venomblade",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_venomblade.png",
    "art": "assets/art/elphin/elphin_venomblade.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_venomblade.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "elphin_verdant_mending": {
    "name": "Verdant Mending",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_verdant_mending.png",
    "art": "assets/art/elphin/elphin_verdant_mending.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_verdant_mending.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_aegis": {
    "name": "Aegis",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_aegis.png",
    "art": "assets/art/humanum/humanum_aegis.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_aegis.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_bastion_knight": {
    "name": "Bastion Knight",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_bastion_knight.png",
    "art": "assets/art/humanum/humanum_bastion_knight.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_bastion_knight.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_cataphract": {
    "name": "Armoured Cataphract",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_cataphract.png",
    "art": "assets/art/humanum/humanum_cataphract.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_cataphract.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_divine_blessing": {
    "name": "Divine Blessing",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_divine_blessing.png",
    "art": "assets/art/humanum/humanum_divine_blessing.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_divine_blessing.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_excalibur": {
    "name": "Excalibur",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_excalibur.png",
    "art": "assets/art/humanum/humanum_excalibur.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_excalibur.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_holy_light": {
    "name": "Holy Light",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_holy_light.png",
    "art": "assets/art/humanum/humanum_holy_light.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_holy_light.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_legionnaire": {
    "name": "Legionnaire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_legionnaire.png",
    "art": "assets/art/humanum/humanum_legionnaire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_legionnaire.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_longbowman": {
    "name": "Longbowman",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_longbowman.png",
    "art": "assets/art/humanum/humanum_longbowman.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_longbowman.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_null_edict": {
    "name": "Null Edict",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_null_edict.png",
    "art": "assets/art/humanum/humanum_null_edict.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_null_edict.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_paladin": {
    "name": "Paladin",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_paladin.png",
    "art": "assets/art/humanum/humanum_paladin.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_paladin.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_pinning_shot": {
    "name": "Pinning Shot",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_pinning_shot.png",
    "art": "assets/art/humanum/humanum_pinning_shot.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_pinning_shot.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_royal_commander": {
    "name": "Royal Commander",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_royal_commander.png",
    "art": "assets/art/humanum/humanum_royal_commander.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_royal_commander.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_shield_bearer": {
    "name": "Shield Bearer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_shield_bearer.png",
    "art": "assets/art/humanum/humanum_shield_bearer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_shield_bearer.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_vanguard_squire": {
    "name": "Vanguard Squire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_vanguard_squire.png",
    "art": "assets/art/humanum/humanum_vanguard_squire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_vanguard_squire.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_war_engineer": {
    "name": "War Engineer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_war_engineer.png",
    "art": "assets/art/humanum/humanum_war_engineer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_war_engineer.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_call_flood": {
    "name": "Call the Flood",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_call_flood.png",
    "art": "assets/art/nereids/nereid_call_flood.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_call_flood.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_cleansing_tide": {
    "name": "Cleansing Tide",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_cleansing_tide.png",
    "art": "assets/art/nereids/nereid_cleansing_tide.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_cleansing_tide.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_crashing_surge": {
    "name": "Crashing Surge",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_crashing_surge.png",
    "art": "assets/art/nereids/nereid_crashing_surge.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_crashing_surge.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_echoing_wave": {
    "name": "Echoing Wave",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_echoing_wave.png",
    "art": "assets/art/nereids/nereid_echoing_wave.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_echoing_wave.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_reef_scout": {
    "name": "Reef Scout",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_reef_scout.png",
    "art": "assets/art/nereids/nereid_reef_scout.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_reef_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_riptide_lure": {
    "name": "Riptide Lure",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_riptide_lure.png",
    "art": "assets/art/nereids/nereid_riptide_lure.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_riptide_lure.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_sentinel": {
    "name": "Reactive Sentinel",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_sentinel.png",
    "art": "assets/art/nereids/nereid_sentinel.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_sentinel.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_silence": {
    "name": "Siren of Silence",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_silence.png",
    "art": "assets/art/nereids/nereid_siren_silence.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_silence.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_song": {
    "name": "Siren Song",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_song.png",
    "art": "assets/art/nereids/nereid_siren_song.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_song.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_stalker": {
    "name": "Daggerfin Stalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_stalker.png",
    "art": "assets/art/nereids/nereid_stalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_stalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_tidal_bolt": {
    "name": "Tidal Bolt",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidal_bolt.png",
    "art": "assets/art/nereids/nereid_tidal_bolt.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidal_bolt.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_tide_hexer": {
    "name": "Tide Hexer",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tide_hexer.png",
    "art": "assets/art/nereids/nereid_tide_hexer.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tide_hexer.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_tidecaller": {
    "name": "Tidecaller",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidecaller.png",
    "art": "assets/art/nereids/nereid_tidecaller.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidecaller.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_tideguard": {
    "name": "Tideguard Taunter",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tideguard.png",
    "art": "assets/art/nereids/nereid_tideguard.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tideguard.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_void_current": {
    "name": "Void Current",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_void_current.png",
    "art": "assets/art/nereids/nereid_void_current.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_void_current.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_water_sprite": {
    "name": "Water Sprite",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_sprite.png",
    "art": "assets/art/nereids/nereid_water_sprite.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_sprite.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_water_wraith": {
    "name": "Water Wraith",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_wraith.png",
    "art": "assets/art/nereids/nereid_water_wraith.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_wraith.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_wavewalker": {
    "name": "Wavewalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_wavewalker.png",
    "art": "assets/art/nereids/nereid_wavewalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_wavewalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.CARD_DB?.[cardId]; if (!card) return;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_45', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.45' };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.46 — art_v0_19 runtime fallback for regular cards.
(function(){
  const manifestAssets = {
  "elphin_ancient_treant": {
    "name": "Ancient Treant",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_ancient_treant.png",
    "art": "assets/art/elphin/elphin_ancient_treant.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_ancient_treant.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_binding_roots": {
    "name": "Binding Roots",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_binding_roots.png",
    "art": "assets/art/elphin/elphin_binding_roots.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_binding_roots.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_briar_warden": {
    "name": "Briar Warden",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_briar_warden.png",
    "art": "assets/art/elphin/elphin_briar_warden.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_briar_warden.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_canopy_runner": {
    "name": "Canopy Runner",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_canopy_runner.png",
    "art": "assets/art/elphin/elphin_canopy_runner.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_canopy_runner.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_forest_ambush": {
    "name": "Forest Ambush",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_forest_ambush.png",
    "art": "assets/art/elphin/elphin_forest_ambush.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_forest_ambush.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_cleanse": {
    "name": "Grove Cleanse",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_grove_cleanse.png",
    "art": "assets/art/elphin/elphin_grove_cleanse.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_cleanse.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_healer": {
    "name": "Grove Healer",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_grove_healer.png",
    "art": "assets/art/elphin/elphin_grove_healer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_healer.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_moonbow_adept": {
    "name": "Moonbow Adept",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_moonbow_adept.png",
    "art": "assets/art/elphin/elphin_moonbow_adept.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonbow_adept.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_moonlit_veil": {
    "name": "Moonlit Veil",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_moonlit_veil.png",
    "art": "assets/art/elphin/elphin_moonlit_veil.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonlit_veil.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_starbloom_mystic": {
    "name": "Starbloom Mystic",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_starbloom_mystic.png",
    "art": "assets/art/elphin/elphin_starbloom_mystic.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_starbloom_mystic.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_sylvan_archer": {
    "name": "Sylvan Archer",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_sylvan_archer.png",
    "art": "assets/art/elphin/elphin_sylvan_archer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_sylvan_archer.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_thicket_grasp": {
    "name": "Thicket Grasp",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_thicket_grasp.png",
    "art": "assets/art/elphin/elphin_thicket_grasp.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thicket_grasp.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_scout": {
    "name": "Thorn Scout",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_thorn_scout.png",
    "art": "assets/art/elphin/elphin_thorn_scout.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_volley": {
    "name": "Thorn Volley",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_thorn_volley.png",
    "art": "assets/art/elphin/elphin_thorn_volley.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_volley.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_venomblade": {
    "name": "Venomblade",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_venomblade.png",
    "art": "assets/art/elphin/elphin_venomblade.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_venomblade.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "elphin_verdant_mending": {
    "name": "Verdant Mending",
    "faction": "Elphin",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/elphin/elphin_verdant_mending.png",
    "art": "assets/art/elphin/elphin_verdant_mending.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_verdant_mending.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_aegis": {
    "name": "Aegis",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_aegis.png",
    "art": "assets/art/humanum/humanum_aegis.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_aegis.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_bastion_knight": {
    "name": "Bastion Knight",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_bastion_knight.png",
    "art": "assets/art/humanum/humanum_bastion_knight.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_bastion_knight.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_cataphract": {
    "name": "Armoured Cataphract",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_cataphract.png",
    "art": "assets/art/humanum/humanum_cataphract.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_cataphract.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_divine_blessing": {
    "name": "Divine Blessing",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_divine_blessing.png",
    "art": "assets/art/humanum/humanum_divine_blessing.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_divine_blessing.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_excalibur": {
    "name": "Excalibur",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_excalibur.png",
    "art": "assets/art/humanum/humanum_excalibur.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_excalibur.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_holy_light": {
    "name": "Holy Light",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_holy_light.png",
    "art": "assets/art/humanum/humanum_holy_light.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_holy_light.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_legionnaire": {
    "name": "Legionnaire",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_legionnaire.png",
    "art": "assets/art/humanum/humanum_legionnaire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_legionnaire.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_longbowman": {
    "name": "Longbowman",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_longbowman.png",
    "art": "assets/art/humanum/humanum_longbowman.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_longbowman.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_null_edict": {
    "name": "Null Edict",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_null_edict.png",
    "art": "assets/art/humanum/humanum_null_edict.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_null_edict.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_paladin": {
    "name": "Paladin",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_paladin.png",
    "art": "assets/art/humanum/humanum_paladin.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_paladin.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_pinning_shot": {
    "name": "Pinning Shot",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_pinning_shot.png",
    "art": "assets/art/humanum/humanum_pinning_shot.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_pinning_shot.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_royal_commander": {
    "name": "Royal Commander",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_royal_commander.png",
    "art": "assets/art/humanum/humanum_royal_commander.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_royal_commander.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_shield_bearer": {
    "name": "Shield Bearer",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_shield_bearer.png",
    "art": "assets/art/humanum/humanum_shield_bearer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_shield_bearer.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_vanguard_squire": {
    "name": "Vanguard Squire",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_vanguard_squire.png",
    "art": "assets/art/humanum/humanum_vanguard_squire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_vanguard_squire.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_war_engineer": {
    "name": "War Engineer",
    "faction": "Humanum",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/humanum/humanum_war_engineer.png",
    "art": "assets/art/humanum/humanum_war_engineer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_war_engineer.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_call_flood": {
    "name": "Call the Flood",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_call_flood.png",
    "art": "assets/art/nereids/nereid_call_flood.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_call_flood.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_cleansing_tide": {
    "name": "Cleansing Tide",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_cleansing_tide.png",
    "art": "assets/art/nereids/nereid_cleansing_tide.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_cleansing_tide.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_crashing_surge": {
    "name": "Crashing Surge",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_crashing_surge.png",
    "art": "assets/art/nereids/nereid_crashing_surge.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_crashing_surge.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_echoing_wave": {
    "name": "Echoing Wave",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_echoing_wave.png",
    "art": "assets/art/nereids/nereid_echoing_wave.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_echoing_wave.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_reef_scout": {
    "name": "Reef Scout",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_reef_scout.png",
    "art": "assets/art/nereids/nereid_reef_scout.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_reef_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_riptide_lure": {
    "name": "Riptide Lure",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_riptide_lure.png",
    "art": "assets/art/nereids/nereid_riptide_lure.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_riptide_lure.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_sentinel": {
    "name": "Reactive Sentinel",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_sentinel.png",
    "art": "assets/art/nereids/nereid_sentinel.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_sentinel.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_silence": {
    "name": "Siren of Silence",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_siren_silence.png",
    "art": "assets/art/nereids/nereid_siren_silence.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_silence.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_song": {
    "name": "Siren Song",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_siren_song.png",
    "art": "assets/art/nereids/nereid_siren_song.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_song.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_stalker": {
    "name": "Daggerfin Stalker",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_stalker.png",
    "art": "assets/art/nereids/nereid_stalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_stalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_tidal_bolt": {
    "name": "Tidal Bolt",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_tidal_bolt.png",
    "art": "assets/art/nereids/nereid_tidal_bolt.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidal_bolt.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_tide_hexer": {
    "name": "Tide Hexer",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_tide_hexer.png",
    "art": "assets/art/nereids/nereid_tide_hexer.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tide_hexer.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_tidecaller": {
    "name": "Tidecaller",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_tidecaller.png",
    "art": "assets/art/nereids/nereid_tidecaller.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidecaller.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_tideguard": {
    "name": "Tideguard Taunter",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_tideguard.png",
    "art": "assets/art/nereids/nereid_tideguard.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tideguard.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_void_current": {
    "name": "Void Current",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_void_current.png",
    "art": "assets/art/nereids/nereid_void_current.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_void_current.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_water_sprite": {
    "name": "Water Sprite",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_water_sprite.png",
    "art": "assets/art/nereids/nereid_water_sprite.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_sprite.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_water_wraith": {
    "name": "Water Wraith",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_water_wraith.png",
    "art": "assets/art/nereids/nereid_water_wraith.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_wraith.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_wavewalker": {
    "name": "Wavewalker",
    "faction": "Nereids",
    "type": null,
    "assetType": "full_card_render",
    "cardRender": "assets/cards/nereids/nereid_wavewalker.png",
    "art": "assets/art/nereids/nereid_wavewalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_wavewalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.CARD_DB?.[cardId]; if (!card) return;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_46', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.46', assetType: asset.assetType };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.104 — Normalize all runtime card asset links after updated art package.
(function(){
  const V104_ART_LINK_NORMALIZER = {
    version: "v0.104",
    source: "corn_game_art_assets_complete_v0_101_1",
    purpose: "Ensure every CARD_DB entry points to the updated full-card, art-only, and thumbnail asset paths."
  };

  function folderForCard(id, card) {
    if (card?.type === "Leader" || id === "humanum_darius" || id === "nereid_leader" || id === "elphin_faelan") return "leaders";
    if (card?.type === "Building" || String(id).startsWith("building_")) return "buildings";
    if (String(id).startsWith("humanum_") || card?.faction === "Humanum") return "humanum";
    if (String(id).startsWith("nereid_") || card?.faction === "Nereids") return "nereids";
    if (String(id).startsWith("elphin_") || card?.faction === "Elphin") return "elphin";
    return "neutral";
  }

  window.v104ExpectedAssetPaths = function(id, card) {
    const folder = folderForCard(id, card);
    return {
      folder,
      cardRender: `assets/cards/${folder}/${id}.png`,
      art: `assets/art/${folder}/${id}.png`,
      thumbnail: `assets/thumbnails/${folder}/${id}.png`
    };
  };

  for (const [id, card] of Object.entries(window.CARD_DB || {})) {
    const paths = window.v104ExpectedAssetPaths(id, card);
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: "linked", src: paths.cardRender, fit: "contain", template: "standard_card_template_v1" };
    card.vanity.art = { mode: "linked", src: paths.art, fit: "cover" };
    card.vanity.thumbnail = { mode: "linked", src: paths.thumbnail, fit: "cover" };
    card.runtimeAssetLinksV104 = { ...V104_ART_LINK_NORMALIZER, ...paths };
  }
})();
