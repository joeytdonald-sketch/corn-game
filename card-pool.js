// v0.122 — Draft card pool: 83 new cards (25 Humanum, 18 Nereids, 18 Elphin, 22 Daemons).
//
// These cards are offered in draft mode (draft.js) and can go in custom decks.
// The starter decks don't change. Every card uses rules the engine already has
// (no new keywords), and carries an archetype tag so draft can steer offers
// toward the drafted Leader. Art is placeholder until real art exists.
(function () {
  "use strict";

  const helpers = window.CornNewCards;
  if (!window.CARD_DB || !helpers) return;

  const U = (faction, archetype, id, name, cost, attack, health, keywords, extra = {}) => ({
    id, name, faction, archetype, type: "Unit", cost, attack, health, move: 2,
    range: keywords.Ranged || 1, keywords, ...extra
  });
  const S = (faction, archetype, id, name, cost, target, effectOrEffects, extra = {}) => ({
    id, name, faction, archetype, type: "Spell", cost, target,
    ...(Array.isArray(effectOrEffects) ? { effects: effectOrEffects } : { effect: effectOrEffects }), ...extra
  });
  const A = (faction, archetype, id, name, cost, grants, extra = {}) => ({
    id, name, faction, archetype, type: "Artifact", cost, target: "ally",
    grants: { attack: 0, health: 0, move: 0, keywords: {}, ...grants }, ...extra
  });

  const H = "Humanum", N = "Nereids", E = "Elphin", D = "Daemons";
  const POOL = [
    // ---- Humanum ----------------------------------------------------------------
    U(H, "formation", "humanum_shieldwall_recruit", "Shieldwall Recruit", 1, 2, 3, { Shield: 1 },
      { text: "Shield.", flavour: "Day one: hold the shield. Day two: hold the line." }),
    U(H, "formation", "humanum_phalanx_sergeant", "Phalanx Sergeant", 4, 3, 6, { Shield: 1, Taunt: 1, Armour: 1 },
      { text: "Shield. Taunt. Armour (1).", flavour: "Nobody passes. Nobody." }),
    U(H, "formation", "humanum_tower_warden", "Tower Warden", 5, 4, 7, { Taunt: 1, Armour: 1 },
      { text: "Taunt. Armour (1).", flavour: "A wall that walks." }),
    S(H, "formation", "humanum_steady_the_line", "Steady the Line", 2, "ally", [{ kind: "cleanse" }, { kind: "heal", amount: 2 }],
      { text: "Cleanse. Heal (2).", flavour: "Breathe. Brace. Again." }),
    U(H, "healing", "humanum_temple_acolyte", "Temple Acolyte", 1, 1, 2, { SlayerHeal: 1 },
      { text: "Slayer: Heal (1).", flavour: "Still learning the words." }),
    U(H, "healing", "humanum_sister_of_mercy", "Sister of Mercy", 3, 2, 4, { SlayerHeal: 2 },
      { text: "Slayer: Heal (2).", flavour: "She mends the soldiers she walks beside." }),
    S(H, "healing", "humanum_prayer_of_mending", "Prayer of Mending", 3, "ally", { kind: "heal", amount: 2, repeats: 2 },
      { text: "Heal (2) twice.", flavour: "Asked once, answered twice." }),
    S(H, "healing", "humanum_purifying_light", "Purifying Light", 1, "ally", [{ kind: "cleanse" }, { kind: "heal", amount: 1 }],
      { text: "Cleanse. Heal (1).", flavour: "A single candle, a clean wound." }),
    U(H, "healing", "humanum_templar", "Templar of the Dawn", 5, 4, 5, { Shield: 1, SlayerHeal: 2 },
      { text: "Shield. Slayer: Heal (2).", flavour: "Sword in one hand, prayer in the other." }),
    U(H, "archery", "humanum_crossbowman", "Crossbowman", 2, 2, 3, { Ranged: 2 },
      { text: "Ranged (2).", flavour: "Slow to load. Quick to end things." }),
    U(H, "archery", "humanum_volley_master", "Volley Master", 4, 3, 3, { Ranged: 3 },
      { text: "Ranged (3).", flavour: "He counts the volleys. The enemy counts the losses." }),
    U(H, "archery", "humanum_ballista", "Siege Ballista", 5, 4, 4, { Ranged: 2, Pierce: 1 },
      { move: 1, text: "Ranged (2). Pierce (1). Move 1.", flavour: "It goes through shields, and through what's behind them." }),
    S(H, "archery", "humanum_hail_of_arrows", "Hail of Arrows", 4, "enemy", { kind: "area", amount: 1, radius: 1 },
      { text: "Deal 1 damage to target enemy and each enemy next to it.", flavour: "Look up. Too late." }),
    U(H, "knights", "humanum_rose_squire", "Squire of the Rose", 2, 3, 2, { FirstStrike: 1 },
      { text: "First Strike.", flavour: "Eager to earn the spurs." }),
    U(H, "knights", "humanum_knight_errant", "Knight Errant", 3, 3, 4, { Shield: 1 },
      { move: 3, text: "Shield. Move 3.", flavour: "Wherever the trouble is, she rides." }),
    A(H, "knights", "humanum_warhorse_barding", "Warhorse Barding", 2, { attack: 1, move: 1 },
      { text: "Equipped Unit gains +1 Attack and +1 Move.", flavour: "The horse wears more steel than the rider." }),
    A(H, "knights", "humanum_tower_shield", "Tower Shield", 1, { health: 1, keywords: { Shield: 1 } },
      { text: "Equipped Unit gains +1 Health and Shield.", flavour: "Heavy. Worth it." }),
    // Forge (Aldreth): more Artifacts and engineers
    A(H, "knights", "humanum_smiths_hammer", "Smith's Hammer", 1, { attack: 1 },
      { text: "Equipped Unit gains +1 Attack.", flavour: "Every blade starts as a hammer blow." }),
    A(H, "knights", "humanum_chainmail_hauberk", "Chainmail Hauberk", 2, { health: 2 },
      { text: "Equipped Unit gains +2 Health.", flavour: "Ten thousand rings, one promise." }),
    A(H, "knights", "humanum_knights_lance", "Knight's Lance", 3, { attack: 2, keywords: { FirstStrike: 1 } },
      { text: "Equipped Unit gains +2 Attack and First Strike.", flavour: "The charge ends where the lance does." }),
    A(H, "knights", "humanum_royal_plate", "Royal Plate", 4, { health: 2, keywords: { Armour: 1 } },
      { text: "Equipped Unit gains +2 Health and Armour (1).", flavour: "Forged for a king. Worn by whoever holds the line." }),
    A(H, "knights", "humanum_standard_of_dawn", "Standard of the Dawn", 4, { health: 1, keywords: { AuraShield: 1 } },
      { text: "Equipped Unit gains +1 Health and Aura (1): allied Units gain Shield.", flavour: "Where it flies, no one stands alone." }),
    U(H, "knights", "humanum_field_engineer", "Field Engineer", 2, 1, 3, { Expend: 1, Construct: 1 },
      { text: "Expend: Construct Encampment.", flavour: "Give her an hour and she'll give you a fort." }),
    U(H, "knights", "humanum_siege_sapper", "Siege Sapper", 4, 3, 4, { Expend: 1, Construct: 1 },
      { text: "Expend: Construct Encampment.", flavour: "Digs in under fire, and digs out the other side." }),
    U(H, "knights", "humanum_grand_paladin", "Grand Paladin", 7, 6, 7, { Shield: 1, Cleave: 1, FirstStrike: 1 },
      { text: "Shield. Cleave. First Strike.", flavour: "The kingdom's last answer, and its best." }),

    // ---- Nereids ------------------------------------------------------------------
    U(N, "tide", "nereid_brine_skimmer", "Brine Skimmer", 1, 2, 1, { Waterwalk: 1, Floodwalk: 1 },
      { text: "Waterwalk. Floodwalk.", flavour: "It barely touches the water." }),
    U(N, "tide", "nereid_pearl_diver", "Pearl Diver", 2, 2, 3, { Waterwalk: 1 },
      { text: "Waterwalk.", flavour: "Down where the light gives up." }),
    U(N, "tide", "nereid_floodtide_runner", "Floodtide Runner", 3, 3, 4, { Waterwalk: 1, Floodwalk: 1 },
      { move: 3, text: "Waterwalk. Floodwalk. Move 3.", flavour: "Wherever the water goes, she's already there." }),
    U(N, "tide", "nereid_drowned_sentry", "Drowned Sentry", 3, 3, 5, { Waterwalk: 1, LastWishFlood: 1 },
      { text: "Waterwalk. Last Wish: Flood.", flavour: "It guarded the harbour. It still does." }),
    U(N, "tide", "nereid_tidebreaker", "Tidebreaker", 5, 4, 6, { Waterwalk: 1, Floodwalk: 1 },
      { text: "Waterwalk. Floodwalk.", flavour: "The wave that comes after the wave." }),
    U(N, "currents", "nereid_whirlpool_adept", "Whirlpool Adept", 2, 1, 3, { Ranged: 2, Reactive: 1 },
      { text: "Ranged (2). Reactive.", flavour: "She stirs, and the sea turns." }),
    S(N, "currents", "nereid_undertow", "Undertow", 1, "enemy", { kind: "pull", amount: 1, targetRange: 3 },
      { targetRange: 3, text: "Pull (1), Range 3.", flavour: "Just one step closer." }),
    S(N, "currents", "nereid_breaker_wave", "Breaker Wave", 3, "enemy", [{ kind: "damage", amount: 1 }, { kind: "push", amount: 1 }],
      { text: "Deal 1 damage. Push (1).", flavour: "It hits, and then it carries." }),
    U(N, "currents", "nereid_current_warden", "Current Warden", 4, 2, 6, { Reactive: 1, Taunt: 1 },
      { text: "Reactive. Taunt.", flavour: "Come at her, and the tide comes back at you." }),
    U(N, "assassins", "nereid_eel_assassin", "Eel Assassin", 2, 2, 2, { Poison: 1, Cloak: 1 },
      { text: "Poison (1). Cloak (1).", flavour: "A ripple, then a sting." }),
    U(N, "assassins", "nereid_venom_siren", "Venom Siren", 3, 2, 2, { Ranged: 2, Poison: 1 },
      { text: "Ranged (2). Poison (1).", flavour: "Her song has a bite in it." }),
    S(N, "assassins", "nereid_deep_sting", "Deep Sting", 2, "enemy", { kind: "damage_status", amount: 1, status: "Poison", duration: 2 },
      { text: "Deal 1 damage. Poison (1): 1 damage at the start of each of its owner's turns, for 2 turns.", flavour: "The jellyfish don't apologise either." }),
    U(N, "assassins", "nereid_abyssal_assassin", "Abyssal Assassin", 5, 4, 4, { Poison: 2, Cloak: 1 },
      { text: "Poison (2). Cloak (1).", flavour: "No one has seen her face and lived to describe it." }),
    U(N, "leviathans", "nereid_shellback_turtle", "Shellback Turtle", 3, 1, 6, { Taunt: 1, Waterwalk: 1, Tidemend: 1 },
      { text: "Taunt. Waterwalk. Tidemend (1).", flavour: "Older than the reef it sleeps on." }),
    U(N, "leviathans", "nereid_kraken_spawn", "Kraken Spawn", 4, 3, 5, { Waterwalk: 1, Tidemend: 1 },
      { text: "Waterwalk. Tidemend (1).", flavour: "It's only a baby. That's the worrying part." }),
    U(N, "leviathans", "nereid_ancient_kraken", "Ancient Kraken", 7, 6, 8, { Waterwalk: 1, Tidemend: 2 },
      { text: "Waterwalk. Tidemend (2).", flavour: "Sailors' stories were too small." }),
    S(N, "leviathans", "nereid_abyssal_renewal", "Abyssal Renewal", 4, "ally", { kind: "heal", amount: 3, repeats: 2 },
      { text: "Heal (3) twice.", flavour: "The deep keeps its own alive." }),

    // ---- Elphin -------------------------------------------------------------------
    U(E, "archery", "elphin_leafshot_novice", "Leafshot Novice", 1, 1, 2, { Ranged: 2 },
      { text: "Ranged (2).", flavour: "Her first bow was a bent twig." }),
    U(E, "archery", "elphin_hawkeye_sentinel", "Hawkeye Sentinel", 4, 3, 3, { Ranged: 3, Forestwalk: 1 },
      { text: "Ranged (3). Forestwalk.", flavour: "She saw you three valleys ago." }),
    S(E, "archery", "elphin_moonlit_volley", "Moonlit Volley", 4, "enemy", { kind: "area", amount: 1, radius: 1 },
      { text: "Deal 1 damage to target enemy and each enemy next to it.", flavour: "Silver arrows, silver light." }),
    U(E, "archery", "elphin_starfall_archer", "Starfall Archer", 6, 5, 5, { Ranged: 3 },
      { text: "Ranged (3).", flavour: "Her arrows fall like the night sky." }),
    U(E, "venom", "elphin_nettle_sprite", "Nettle Sprite", 1, 1, 2, { Poison: 1 },
      { text: "Poison (1).", flavour: "Tiny, bright and furious." }),
    U(E, "venom", "elphin_blightfang_spider", "Blightfang Spider", 3, 2, 4, { Poison: 2 },
      { text: "Poison (2).", flavour: "It waits. That's the whole plan." }),
    S(E, "venom", "elphin_envenom", "Envenom", 1, "enemy", { kind: "status", status: "Poison", duration: 2 },
      { text: "Poison (1): 1 damage at the start of each of its owner's turns, for 2 turns.", flavour: "A scratch is all it takes." }),
    S(E, "venom", "elphin_plague_bloom", "Plague Bloom", 5, "enemy", { kind: "area", amount: 1, radius: 1, status: "Poison", duration: 2 },
      { text: "Deal 1 damage and Poison (1) to target enemy and each enemy next to it: 1 damage at the start of each of their owner's turns, for 2 turns.", flavour: "Beautiful, for a while." }),
    U(E, "venom", "elphin_deathcap_lurker", "Deathcap Lurker", 5, 3, 6, { Poison: 2, Cloak: 1 },
      { text: "Poison (2). Cloak (1).", flavour: "Don't pick the mushrooms. Don't step near them either." }),
    U(E, "grove", "elphin_sapling_guard", "Sapling Guard", 2, 2, 4, { Taunt: 1, Forestwalk: 1 },
      { text: "Taunt. Forestwalk.", flavour: "Young wood bends. It doesn't break." }),
    U(E, "grove", "elphin_mossback_treant", "Mossback Treant", 4, 4, 6, { Taunt: 1, Armour: 1 },
      { text: "Taunt. Armour (1).", flavour: "It has been standing there for two hundred years." }),
    S(E, "grove", "elphin_entangling_grove", "Entangling Grove", 4, "enemy", { kind: "area", amount: 1, radius: 1, status: "Root", duration: 1 },
      { text: "Deal 1 damage and Root (1) to target enemy and each enemy next to it.", flavour: "The ground holds on." }),
    U(E, "grove", "elphin_elder_ironbark", "Elder Ironbark", 7, 6, 9, { Taunt: 1, Armour: 2 },
      { text: "Taunt. Armour (2).", flavour: "Axes break on it. Ages break on it." }),
    U(E, "ambush", "elphin_shadowleaf_scout", "Shadowleaf Scout", 1, 2, 1, { Forestwalk: 1 },
      { move: 3, text: "Forestwalk. Move 3.", flavour: "Gone before the branch stops swaying." }),
    U(E, "ambush", "elphin_glade_stalker", "Glade Stalker", 3, 3, 3, { Forestwalk: 1, FirstStrike: 1 },
      { move: 3, text: "Forestwalk. First Strike. Move 3.", flavour: "The first sound you hear is the last." }),
    S(E, "ambush", "elphin_canopy_strike", "Canopy Strike", 2, "enemy", { kind: "damage", amount: 2 },
      { text: "Deal 2 damage.", flavour: "From above, without warning." }),
    U(E, "ambush", "elphin_nightblade_huntress", "Nightblade Huntress", 5, 5, 4, { Forestwalk: 1, FirstStrike: 1 },
      { move: 3, text: "Forestwalk. First Strike. Move 3.", flavour: "She hunts what hunts the forest." }),

    // ---- Daemons --------------------------------------------------------------------
    U(D, "flame", "daemon_ember_sprite", "Ember Sprite", 1, 2, 2, { Ignite: 1, Flameborn: 1 },
      { text: "Ignite. Flameborn.", flavour: "A spark with ambitions." }),
    U(D, "flame", "daemon_firebrand_cultist", "Firebrand Cultist", 2, 2, 4, { Ignite: 1 },
      { text: "Ignite.", flavour: "He carries the torch so you don't have to." }),
    S(D, "flame", "daemon_wildfire", "Wildfire", 3, "tile", { kind: "ignite", target: "tile", radius: 2 },
      { targetRange: 3, text: "Range 3. Set target tile and every tile within 2 of it aflame.", flavour: "It spreads faster than the screams." }),
    U(D, "flame", "daemon_inferno_drake", "Inferno Drake", 5, 5, 6, { Ignite: 1, Flameborn: 1 },
      { move: 3, text: "Ignite. Flameborn. Move 3.", flavour: "Its wings fan the fire it leaves behind." }),
    U(D, "sacrifice", "daemon_bloodbound_cultist", "Bloodbound Cultist", 1, 1, 1, { LastWishBlast: 1 },
      { text: "Last Wish: deal 1 damage to each enemy next to it.", flavour: "He signed in blood. The ink was his." }),
    S(D, "sacrifice", "daemon_dark_pact", "Dark Pact", 2, "ally", [{ kind: "draw", amount: 2 }, { kind: "sacrifice" }],
      { text: "Destroy target allied Unit. Draw 2 cards.", flavour: "The price is always a life. Usually someone else's." }),
    U(D, "sacrifice", "daemon_soul_bomb", "Soul Bomb", 3, 2, 3, { LastWishBlast: 2 },
      { text: "Last Wish: deal 2 damage to each enemy next to it.", flavour: "Handle with no care at all." }),
    U(D, "sacrifice", "daemon_martyr_of_ash", "Martyr of Ash", 5, 3, 5, { LastWishBlast: 3, LastWishInferno: 1 },
      { text: "Last Wish: deal 3 damage to each enemy next to it, and set its tile and every tile next to it aflame.", flavour: "Her last breath is a firestorm." }),
    U(D, "swarm", "daemon_imp_trickster", "Imp Trickster", 1, 2, 1, { Cloak: 1 },
      { text: "Cloak (1).", flavour: "Was it ever there? It was. Check your purse." }),
    U(D, "swarm", "daemon_lesser_fiend", "Lesser Fiend", 2, 2, 3, {},
      { move: 3, text: "Move 3.", flavour: "There are always more of them." }),
    U(D, "swarm", "daemon_chittering_horror", "Chittering Horror", 3, 3, 4, { Ignite: 1 },
      { text: "Ignite.", flavour: "You hear it long before you see it." }),
    U(D, "swarm", "daemon_imp_matron", "Imp Matron", 4, 2, 5, { Taunt: 1, LastWishBlast: 1 },
      { text: "Taunt. Last Wish: deal 1 damage to each enemy next to it.", flavour: "Lay a finger on her brood. Go on." }),
    S(D, "swarm", "daemon_swarm_of_embers", "Swarm of Embers", 3, "enemy", { kind: "area", amount: 1, radius: 1, igniteAll: true },
      { text: "Deal 1 damage to target enemy and each enemy next to it. Set their tiles aflame.", flavour: "A thousand tiny fires, all hungry." }),
    U(D, "molten", "daemon_slag_brute", "Slag Brute", 3, 3, 5, { Flameborn: 1 },
      { text: "Flameborn.", flavour: "Dripping, steaming, smiling." }),
    U(D, "molten", "daemon_magma_hulk", "Magma Hulk", 4, 3, 7, { Flameborn: 1, Taunt: 1 },
      { text: "Flameborn. Taunt.", flavour: "Hitting it only makes it warmer." }),
    U(D, "molten", "daemon_obsidian_golem", "Obsidian Golem", 6, 4, 8, { Flameborn: 1, Armour: 2 },
      { move: 1, text: "Flameborn. Armour (2). Move 1.", flavour: "Cooled lava, with a grudge." }),
    S(D, "molten", "daemon_lava_bath", "Lava Bath", 2, "ally", [{ kind: "ignite", radius: 0 }, { kind: "heal", amount: 3 }],
      { text: "Heal (3). Set the target's tile aflame.", flavour: "Restorative, if you were born in it." }),
    U(D, "molten", "daemon_pit_fiend", "Pit Fiend", 7, 6, 8, { Flameborn: 1, Ignite: 1, Armour: 1 },
      { text: "Flameborn. Ignite. Armour (1).", flavour: "The pit's oldest resident, and its angriest." }),
    S(D, "flame", "daemon_searing_brand", "Searing Brand", 1, "enemy", [{ kind: "ignite", radius: 0 }, { kind: "damage", amount: 1 }],
      { text: "Deal 1 damage. Set the target's tile aflame.", flavour: "A mark that never quite heals." }),
    S(D, "core", "daemon_brimstone_chains", "Brimstone Chains", 3, "enemy", { kind: "damage_status", amount: 1, status: "Stun", duration: 1 },
      { text: "Deal 1 damage. Stun (1).", flavour: "Hot iron holds better than cold." }),
    S(D, "sacrifice", "daemon_blood_tithe", "Blood Tithe", 3, "enemy", { kind: "damage", amount: 3 },
      { text: "Deal 3 damage.", flavour: "Someone always pays. Today it's you." }),
    S(D, "core", "daemon_hellfire_lance", "Hellfire Lance", 4, "enemy", [{ kind: "ignite", radius: 0 }, { kind: "damage", amount: 3 }],
      { text: "Deal 3 damage. Set the target's tile aflame.", flavour: "A spear of the pit's own fire." })
  ];

  for (const card of POOL) {
    if (window.CARD_DB[card.id]) continue; // never overwrite a real card
    const art = helpers.placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true, pool: "draft-v0.122" };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.CARD_DB[card.id] = entry;
  }

  // ---- archery pass: shorter range on the cheap long-range shooters ---------------
  // Ranged Units take no retaliation from melee, and Range 3 for 2 mana made
  // archery the strongest archetype in every draft run (Corwin 84%, Faelan 75%).
  // Only printed numbers change, so the cards read exactly as they play.
  const RANGE_CUTS = {
    humanum_longbowman: 2,
    elphin_sylvan_archer: 2,
    nereid_tidecaller: 2,
    humanum_eagle_eye_arbalest: 3
  };
  // Tidecaller lost its third tile of range above; +1 Health keeps it in the Nereid core.
  if (window.CARD_DB.nereid_tidecaller) window.CARD_DB.nereid_tidecaller.health = 4;
  // Maelstrom tested worst of the Nereid spells for 5 mana: 2 damage, up from 1.
  if (window.CARD_DB.nereid_maelstrom) {
    const m = window.CARD_DB.nereid_maelstrom;
    m.effect = { ...m.effect, amount: 2 };
    m.text = "Deal 2 damage and Stun (1) to target enemy and each enemy next to it. Flood the target's tile.";
  }
  for (const [id, range] of Object.entries(RANGE_CUTS)) {
    const card = window.CARD_DB[id];
    if (!card) continue;
    card.range = range;
    card.keywords = { ...(card.keywords || {}), Ranged: range };
    if (typeof card.text === "string") card.text = card.text.replace(/Ranged \(\d\)/, `Ranged (${range})`);
  }

  window.CornCardPool = { version: "0.122.0", ids: POOL.map((c) => c.id) };
})();
