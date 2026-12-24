// v0.131 — Expansion: 15 new cards for each of Humanum, Nereids, Elphin and Daemons.
//
// Each set deepens the faction's four archetypes (the Leaders' identities) and
// adds a few new keywords (rules in expansion-rules.js):
//   Humanum   Phalanx, Warcry, Mend, Steady; Militia tokens.
//   Nereids   Tidebound, Wellspring, Drag; tide spells that hit harder in water.
//   Elphin    Overgrowth, Seedfall, Verdant, Sporeburst; spells that grow Forest.
//   Daemons   Kindle, Broodborn, Packfury, Soulfeed; Imp swarms and fire payoffs.
// They join the draft pool and custom decks; the starter decks don't change.
// Art is placeholder until the paintings are saved (prompts: docs/art_prompts_v0_131.md).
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
  const CARDS = [
    // ---- Humanum: the line, the faithful, the archers and the forge -------------------------------
    U(H, "formation", "humanum_militia", "Militia", 1, 1, 2, { Haste: 1 },
      { token: true, draftHidden: true, text: "Token. Haste.", flavour: "Farmers yesterday. Soldiers today." }),
    U(H, "formation", "humanum_phalanx_veteran", "Phalanx Veteran", 2, 2, 3, { Phalanx: 1 },
      { text: "Phalanx.", flavour: "Twenty years in the line. Never once alone in it." }),
    U(H, "formation", "humanum_line_hoplite", "Line Hoplite", 3, 2, 4, { Shield: 1, Phalanx: 1 },
      { text: "Shield. Phalanx.", flavour: "Shield to shield, the wall has no gaps." }),
    S(H, "formation", "humanum_testudo", "Testudo", 3, "ally", { kind: "buff", keywords: { Shield: 1 }, health: 1 },
      { text: "Target allied Unit gains Shield and +1 Health.", flavour: "Shields up, shields over, shields everywhere." }),
    U(H, "formation", "humanum_iron_centurion", "Iron Centurion", 5, 4, 6, { Shield: 1, Warcry: 1 },
      { text: "Shield. Warcry (1).", flavour: "His voice carries further than any trumpet." }),
    S(H, "formation", "humanum_muster_the_levy", "Muster the Levy", 2, "ally", { kind: "summon", card: "humanum_militia", count: 2 },
      { text: "Two Militia (1/2, Haste) appear next to target allied Unit. The game places them on the first empty tiles around it; you don't choose the tiles.", flavour: "Every village owes the crown two spears." }),
    U(H, "healing", "humanum_dawn_cleric", "Dawn Cleric", 2, 1, 3, { Mend: 1 },
      { text: "Mend (1).", flavour: "She walks the line at first light, a hand on every shoulder." }),
    S(H, "healing", "humanum_hymn_of_renewal", "Hymn of Renewal", 4, "ally", { kind: "heal_area", amount: 3, radius: 1 },
      { text: "Heal (3) target allied Unit and each of your Units next to it.", flavour: "The whole company sings. The whole company stands." }),
    U(H, "healing", "humanum_saint_of_the_vigil", "Saint of the Last Vigil", 6, 4, 7, { SlayerHeal: 2, Mend: 2 },
      { text: "Slayer: Heal (2). Mend (2).", flavour: "She has kept watch over the dying for a hundred nights. None of them have." }),
    U(H, "archery", "humanum_watchtower_archer", "Watchtower Archer", 3, 2, 3, { Ranged: 2, Steady: 1 },
      { text: "Ranged (2). Steady.", flavour: "Plant your feet. Breathe out. Loose." }),
    U(H, "archery", "humanum_arbalest_squad", "Arbalest Squad", 4, 3, 4, { Ranged: 2, Steady: 1, Pierce: 1 },
      { text: "Ranged (2). Steady. Pierce (1).", flavour: "Three crossbows, one target, no armour that helps." }),
    S(H, "archery", "humanum_rain_of_steel", "Rain of Steel", 5, "enemy", { kind: "area", amount: 2, radius: 1 },
      { text: "Deal 2 damage to target enemy and each enemy next to it.", flavour: "The sky goes dark, and then it goes red." }),
    U(H, "knights", "humanum_knight_commander", "Knight-Commander", 4, 3, 5, { Shield: 1, Warcry: 1 },
      { text: "Shield. Warcry (1).", flavour: "For the crown, and for the knight beside you." }),
    S(H, "knights", "humanum_lance_charge", "Lance Charge", 1, "ally", { kind: "gain_ap", amount: 2 },
      { text: "Target allied Unit gains 2 AP this turn.", flavour: "Lower lances. Spur. Do not stop." }),
    U(H, "knights", "humanum_destrier_lancer", "Destrier Lancer", 5, 5, 4, { FirstStrike: 1 },
      { move: 3, text: "First Strike. Move 3.", flavour: "Half a ton of horse, and a point at the end of it." }),
    A(H, "knights", "humanum_masterwork_blade", "Masterwork Blade", 3, { attack: 2, keywords: { Cleave: 1 } },
      { text: "Equipped Unit gains +2 Attack and Cleave.", flavour: "Forty folds of steel, and an edge you could shave a shadow with." }),

    // ---- Nereids: the tide, the currents, the assassins and the deep ------------------------------
    U(N, "tide", "nereid_reef_runner", "Reef Runner", 1, 1, 2, { Waterwalk: 1, Tidebound: 1 },
      { text: "Waterwalk. Tidebound.", flavour: "In the shallows she's a minnow. In the surf, a shark." }),
    U(N, "tide", "nereid_flood_priestess", "Flood Priestess", 3, 2, 4, { Ranged: 2, Wellspring: 1 },
      { text: "Ranged (2). Wellspring.", flavour: "Where she stands, the sea comes to meet her." }),
    S(N, "tide", "nereid_spring_tide", "Spring Tide", 2, "tile", { kind: "flood_tiles", radius: 1 },
      { targetRange: 3, text: "Range 3. Flood target tile and each tile next to it.", flavour: "Twice a month the sea climbs higher. Tonight it doesn't stop." }),
    U(N, "tide", "nereid_tidal_lancer", "Tidal Lancer", 4, 4, 4, { Waterwalk: 1, Floodwalk: 1, Tidebound: 1 },
      { move: 3, text: "Waterwalk. Floodwalk. Tidebound. Move 3.", flavour: "She rides the breaker in, and the breaker does the rest." }),
    S(N, "currents", "nereid_whirlpool", "Whirlpool", 3, "enemy", [{ kind: "damage", amount: 2 }, { kind: "pull", amount: 2 }],
      { text: "Deal 2 damage. Pull (2).", flavour: "Round and round, and always closer." }),
    U(N, "currents", "nereid_undertow_siren", "Undertow Siren", 3, 2, 3, { Ranged: 2, Drag: 1 },
      { text: "Ranged (2). Drag.", flavour: "Her song is a hook, and she reels you in." }),
    U(N, "currents", "nereid_maelstrom_caller", "Maelstrom Caller", 5, 3, 6, { Ranged: 2, Reactive: 1, Drag: 1 },
      { text: "Ranged (2). Reactive. Drag.", flavour: "Step into her waters and you'll never step out." }),
    S(N, "currents", "nereid_crushing_depths", "Crushing Depths", 4, "enemy", { kind: "damage_if", amount: 2, bonus: 4, when: "water" },
      { text: "Deal 2 damage, or 4 if the target is on Water or Flood.", flavour: "A thousand fathoms of sea, all pressing on one point." }),
    U(N, "assassins", "nereid_ink_shade", "Ink Shade", 2, 3, 1, { Cloak: 1, FirstStrike: 1 },
      { text: "Cloak (1). First Strike.", flavour: "A cloud of ink, a flash of steel, and nothing more." }),
    S(N, "assassins", "nereid_paralytic_sting", "Paralytic Sting", 3, "enemy",
      [{ kind: "damage_status", amount: 1, status: "Poison", value: 1, duration: 2 }, { kind: "status", status: "Stun", duration: 1 }],
      { text: "Deal 1 damage. Poison (1) for 2 turns: 1 damage at the start of each of its owner's turns. Stun (1).", flavour: "First the sting. Then the stillness." }),
    U(N, "assassins", "nereid_wreck_siren", "Wreck Siren", 4, 3, 3, { Ranged: 2, Poison: 1, Cloak: 1 },
      { text: "Ranged (2). Poison (1). Cloak (1).", flavour: "Ships hear her and turn for the rocks." }),
    U(N, "assassins", "nereid_moray_ambusher", "Moray Ambusher", 3, 3, 2, { Waterwalk: 1, Poison: 1, Cloak: 1 },
      { text: "Waterwalk. Poison (1). Cloak (1).", flavour: "It lives in the crack between two rocks, and it is always hungry." }),
    U(N, "leviathans", "nereid_brine_serpent", "Brine Serpent", 4, 4, 5, { Waterwalk: 1, Tidebound: 1, Tidemend: 1 },
      { text: "Waterwalk. Tidebound. Tidemend (1).", flavour: "Coil after coil after coil." }),
    U(N, "leviathans", "nereid_reef_colossus", "Reef Colossus", 6, 5, 8, { Waterwalk: 1, Taunt: 1, Tidemend: 2 },
      { text: "Waterwalk. Taunt. Tidemend (2).", flavour: "An island that walks, and it isn't friendly." }),
    S(N, "leviathans", "nereid_call_of_the_deep", "Call of the Deep", 5, "ally",
      [{ kind: "heal", amount: 4 }, { kind: "buff", attack: 1, keywords: { Tidemend: 1 } }],
      { text: "Heal (4). Target allied Unit gains +1 Attack and Tidemend (1).", flavour: "The abyss answers, and the answer is: grow." }),

    // ---- Elphin: the grove, the venom, the archers and the hunters ---------------------------------
    U(E, "grove", "elphin_seedcaller_druid", "Seedcaller Druid", 2, 1, 3, { Forestwalk: 1, Overgrowth: 1 },
      { text: "Forestwalk. Overgrowth.", flavour: "She plants an acorn, and by morning it's a wood." }),
    S(E, "grove", "elphin_wildwood_surge", "Wildwood Surge", 2, "tile", { kind: "forest", radius: 1 },
      { targetRange: 3, text: "Range 3. Target tile and each tile next to it become Forest (not Water or Mountain).", flavour: "Roots crack the stone. Trunks split the road." }),
    U(E, "grove", "elphin_ironroot_sentinel", "Ironroot Sentinel", 4, 3, 6, { Taunt: 1, Forestwalk: 1, Seedfall: 1 },
      { text: "Taunt. Forestwalk. Seedfall.", flavour: "Cut it down, and its seeds are already in the soil." }),
    U(E, "grove", "elphin_bramble_hulk", "Bramble Hulk", 5, 4, 7, { Taunt: 1, Thorns: 1, Verdant: 2 },
      { text: "Taunt. Thorns (1). Verdant (2).", flavour: "Every scratch it takes, it gives back, and then it grows." }),
    U(E, "grove", "elphin_heart_of_the_world_tree", "Heart of the World Tree", 7, 5, 10, { Taunt: 1, Armour: 1, Verdant: 2, Overgrowth: 1 },
      { move: 1, text: "Taunt. Armour (1). Verdant (2). Overgrowth. Move 1.", flavour: "Every forest is a branch of it." }),
    U(E, "archery", "elphin_canopy_sniper", "Canopy Sniper", 4, 3, 3, { Ranged: 3, Cloak: 1 },
      { text: "Ranged (3). Cloak (1).", flavour: "No one has ever seen which tree it was." }),
    S(E, "archery", "elphin_moonshot", "Moonshot", 3, "enemy", { kind: "damage", amount: 3 },
      { targetRange: 4, text: "Range 4. Deal 3 damage.", flavour: "Aimed at the moon. Hit the heart." }),
    S(E, "archery", "elphin_twinned_arrows", "Twinned Arrows", 2, "enemy", { kind: "damage", amount: 1, repeats: 2 },
      { text: "Deal 1 damage twice (choose a target each time).", flavour: "One string, two shafts, two targets." }),
    U(E, "venom", "elphin_sporemother", "Sporemother", 4, 2, 5, { Poison: 1, Sporeburst: 2 },
      { text: "Poison (1). Sporeburst (2).", flavour: "Kill it, and breathe in." }),
    U(E, "venom", "elphin_widow_queen", "Widow Queen", 6, 4, 6, { Ranged: 2, Poison: 2 },
      { text: "Ranged (2). Poison (2).", flavour: "Her web covers half the forest. Her patience covers the rest." }),
    S(E, "venom", "elphin_toxic_bloom", "Toxic Bloom", 2, "enemy", { kind: "damage_if", amount: 1, bonus: 3, when: "poisoned" },
      { text: "Deal 1 damage, or 3 if the target is Poisoned.", flavour: "The poison was only the seed." }),
    U(E, "ambush", "elphin_mistwalker", "Mistwalker", 2, 2, 2, { Forestwalk: 1, Cloak: 1 },
      { move: 3, text: "Forestwalk. Cloak (1). Move 3.", flavour: "Fog between the trees, and footprints that stop." }),
    U(E, "ambush", "elphin_shadow_lynx", "Shadow Lynx", 3, 4, 2, { Forestwalk: 1, FirstStrike: 1 },
      { move: 3, text: "Forestwalk. First Strike. Move 3.", flavour: "Green eyes in the dark, then teeth." }),
    S(E, "ambush", "elphin_strike_from_the_leaves", "Strike from the Leaves", 3, "enemy", { kind: "damage_if", amount: 1, bonus: 4, when: "forest" },
      { text: "Deal 1 damage, or 4 if the target is in or next to Forest.", flavour: "Never walk beside the trees." }),
    U(E, "ambush", "elphin_huntmaster", "Huntmaster of the Wilds", 5, 4, 5, { Ranged: 2, Forestwalk: 1, Cloak: 1 },
      { move: 3, text: "Ranged (2). Forestwalk. Cloak (1). Move 3.", flavour: "The forest's oldest hunter, and its best." }),

    // ---- Daemons: the flame, the sacrifice, the swarm and the molten ---------------------------------
    U(D, "flame", "daemon_fire_dancer", "Fire Dancer", 2, 2, 3, { Flameborn: 1, Kindle: 1 },
      { text: "Flameborn. Kindle.", flavour: "Every step leaves a burning footprint." }),
    U(D, "flame", "daemon_pyroclast_shaman", "Pyroclast Shaman", 4, 2, 4, { Ranged: 2, Ignite: 1 },
      { text: "Ranged (2). Ignite.", flavour: "He throws stones. The stones are on fire." }),
    S(D, "flame", "daemon_eruption", "Eruption", 3, "enemy", { kind: "damage_if", amount: 1, bonus: 4, when: "aflame" },
      { text: "Deal 1 damage, or 4 if the target is on a burning tile.", flavour: "The ground was warm. Then it wasn't ground." }),
    S(D, "flame", "daemon_conflagration", "Conflagration", 6, "enemy", { kind: "area", amount: 3, radius: 1, igniteAll: true },
      { text: "Deal 3 damage to target enemy and each enemy next to it. Set their tiles aflame.", flavour: "Not a fire. The fire." }),
    U(D, "sacrifice", "daemon_pyre_cultist", "Pyre Cultist", 2, 2, 2, { LastWishBlast: 1, LastWishIgnite: 1 },
      { text: "Last Wish: deal 1 damage to each enemy next to it and set its tile aflame.", flavour: "He was always going to burn. He chose where." }),
    S(D, "sacrifice", "daemon_blood_for_fire", "Blood for Fire", 0, "ally", [{ kind: "gain_mana", amount: 2 }, { kind: "draw", amount: 1 }, { kind: "sacrifice" }],
      { text: "Destroy target allied Unit. Gain 2 Mana and draw a card.", flavour: "Blood is just fuel that hasn't been lit." }),
    U(D, "sacrifice", "daemon_doom_harbinger", "Doom Harbinger", 5, 4, 5, { LastWishBlast: 3 },
      { text: "Last Wish: deal 3 damage to each enemy next to it.", flavour: "It doesn't bring the end. It is the end." }),
    U(D, "sacrifice", "daemon_soulfeeder", "Soulfeeder", 3, 2, 4, { Soulfeed: 1 },
      { text: "Soulfeed.", flavour: "Every death in the pit feeds something. This is that something." }),
    S(D, "swarm", "daemon_imp_swarm", "Imp Swarm", 2, "ally", { kind: "summon", card: "daemon_cinder_imp", count: 2 },
      { text: "Two Cinder Imps appear on empty tiles next to target allied Unit.", flavour: "Where there's one, there's a dozen." }),
    U(D, "swarm", "daemon_brood_warden", "Brood Warden", 3, 2, 4, { Broodborn: 1 },
      { text: "Broodborn.", flavour: "It carries its young inside it. Kill it and meet them." }),
    U(D, "swarm", "daemon_gibbering_imp", "Gibbering Imp", 1, 1, 2, { Packfury: 1 },
      { text: "Packfury.", flavour: "Alone, it chatters. In a pack, it screams." }),
    U(D, "swarm", "daemon_hellion_packlord", "Hellion Packlord", 4, 2, 5, { Packfury: 1, Taunt: 1 },
      { text: "Packfury. Taunt.", flavour: "The pack follows it. The pack would die for it. The pack usually does." }),
    U(D, "molten", "daemon_cinderhide_brute", "Cinderhide Brute", 3, 3, 4, { Flameborn: 1, Thorns: 1 },
      { text: "Flameborn. Thorns (1).", flavour: "Punching it is like punching a forge." }),
    A(D, "molten", "daemon_molten_carapace", "Molten Carapace", 2, { health: 2, keywords: { Flameborn: 1 } },
      { text: "Equipped Unit gains +2 Health and Flameborn.", flavour: "Wear the pit, and the pit won't burn you." }),
    U(D, "molten", "daemon_magma_titan", "Magma Titan", 8, 7, 9, { Flameborn: 1, Armour: 1, Kindle: 1 },
      { move: 1, text: "Flameborn. Armour (1). Kindle. Move 1.", flavour: "When it walks, the world melts to make room." })
  ];

  function addCard(card, pool) {
    if (window.CARD_DB[card.id]) return; // never overwrite a real card
    const art = helpers.placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true, pool };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.CARD_DB[card.id] = entry;
  }
  for (const card of CARDS) addCard(card, "expansion-v0.131");

  window.CornExpansionCards = { version: "0.131.0", ids: CARDS.map((c) => c.id), addCard };
})();
