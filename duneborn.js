// v0.160 — Duneborn: the sixth faction, desert-folk of the endless sand.
//
// Every other faction owns a terrain. The Duneborn unmake terrain: they turn the
// board into Sand, a destroyed tile that never burns (sand doesn't burn), never
// floods (sand can't be quenched) and never grows Forest or a Mountain again
// (even mountains turn to sand). Their own rules:
//   Erode       at the end of your turn, one tile next to the Unit turns to Sand
//               (a Mountain cracks first and falls on the second Erode).
//   Burrow      on Sand, the Unit is hidden under it: only adjacent enemies can attack it
//               or target it with Spells. Its first attack from the Sand surfaces it:
//               +1 Attack for that strike, and it stays surfaced until its next turn.
//   Parched     a Unit standing on Sand can't be healed unless it is Duneborn.
//   Heads (X)   a Hydra attacks X times a turn; the extra attacks cost no AP (v0.193). When damage
//               doesn't kill it, it grows a Head, up to 3: +1 max Health, heal 2.
//   Sandbound   the price: off Sand and outside your zone, the Unit starts your turn
//               with 1 less AP (never below 1). Duneborn are slow until the desert spreads.
//   Mirage      the first damage it would take each turn is ignored.
//   Glass       Yusef's Sun-Glass (sun-glass.js: the player chooses the tile) and the Glasswright
//               fuse a Sand tile into Glass until the end of the caster's next turn: an enemy on it,
//               or one that walks onto it, is Fused. On empty Sand they hide a Glass Trap.
// Two Leaders: Sehkara, Mother of Hydras (Hydras and Burrow) and Yusef, Sand Seer
// (Sun, Glass and Mirages). 68 cards (v0.161 added 26, v0.193 added 8 for Sehkara), two 50-card Leader decks, a 30-card starter deck,
// a draft core, two Saga Spells and a finisher, and bot support.
(function () {
  "use strict";

  const VERSION = "0.213.0";
  const helpers = window.CornNewCards;
  const addCard = window.CornExpansionCards?.addCard;
  const db = window.CARD_DB;
  if (!db || !window.DECK_DB || !window.LEADER_DB || !helpers || !addCard || typeof Terrain === "undefined") return;
  const F = "Duneborn";
  const SAND = Terrain.SAND || "Sand";
  const tuning = { sandShare: 0.3, glassRounds: 1, trapCap: 3, trapDamage: 1, fusedBonus: 1, sunGlassReach: 3, maxHatchlings: 2, killHatchlings: 3, headCap: 3, leaderHeadCap: 3, freeHeads: 1, headHealth: 1, headHeal: 2 };

  // ---- cards -----------------------------------------------------------------------------------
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
    // ---- Hydras and Burrow (Sehkara) ------------------------------------------------------------
    // v0.164: Haste (user request): a hatchling bites the turn it hatches.
    U("hydra", "dune_hydra_hatchling", "Hydra Hatchling", 1, 1, 2, { Haste: 1, Heads: 1, Sandbound: 1 },
      { text: "Haste. Heads (1). Sandbound.", flavour: "Cut off its head and it thanks you for the room." }),
    U("hydra", "dune_skitter", "Dune Skitter", 1, 1, 2, { Erode: 1, Sandbound: 1 },
      { text: "Erode. Sandbound.", flavour: "Where it scuttles, the ground forgets it was ever green." }),
    U("hydra", "dune_scarab_swarm", "Scarab Swarm", 2, 1, 3, { Swarm: 1, Sandbound: 1 },
      { text: "Swarm: when played, a Scarab (1/1) joins it on an empty tile next to it, or two if it is played on Sand. Sandbound.", flavour: "One beetle is a curiosity. The rest is weather." }),
    U("hydra", "dune_sand_wurmling", "Sand Wurmling", 2, 2, 2, { Burrow: 1, Tunnel: 1, Sandbound: 1 },
      { text: "Burrow. Tunnel. Sandbound.", flavour: "You feel it before you see it. Then you don't see it at all." }),
    U("hydra", "dune_strider", "Dune Strider", 2, 2, 3, { Erode: 1, Sandbound: 1 },
      { move: 3, text: "Erode. Sandbound. Move 3.", flavour: "Her mount has crossed the deep desert twice. She has never needed to." }),
    U("hydra", "dune_twin_hydra", "Twin-Headed Hydra", 3, 2, 5, { Heads: 2, Sandbound: 1 },
      { text: "Heads (2). Sandbound.", flavour: "Two heads, one appetite." }),
    U("hydra", "dune_warden", "Dune Warden", 3, 2, 5, { Taunt: 1, Sandbound: 1 },
      { text: "Taunt. Sandbound.", flavour: "The dune does not move. Neither does he." }),
    U("hydra", "dune_tomb_guardian", "Tomb Guardian", 4, 3, 6, { Taunt: 1, Armour: 1, Sandbound: 1 },
      { move: 1, text: "Taunt. Armour (1). Sandbound. Move 1.", flavour: "Kings sleep beneath the sand. Something has to watch the door." }),
    U("hydra", "dune_three_hydra", "Three-Headed Hydra", 5, 3, 7, { Heads: 3, Sandbound: 1 },
      { text: "Heads (3). Sandbound.", flavour: "Arguments between its heads end only when there is something else to bite." }),
    U("hydra", "dune_burrowing_wyrm", "Burrowing Wyrm", 5, 5, 6, { Burrow: 1, Tunnel: 1, Erode: 1, Sandbound: 1 },
      { text: "Burrow. Tunnel. Erode. Sandbound.", flavour: "The dunes move at night. Now you know why." }),
    U("hydra", "dune_hydra_broodmother", "Hydra Broodmother", 6, 4, 8, { Heads: 2, Clutch: 1, Sandbound: 1 },
      { text: "Heads (2). Clutch: when played, a Hydra Hatchling hatches on an empty tile next to it. Sandbound.", flavour: "Every egg is a promise. Every promise has teeth." }),
    S("hydra", "dune_swallowing_sands", "Swallowing Sands", 2, "enemy", { kind: "dune_swallow", amount: 2, bonus: 4 },
      { text: "Deal 2 damage to target enemy. If it stands on Sand, deal 4 instead and Root it (1).", flavour: "The desert opens its mouth, and closes it." }),
    S("hydra", "dune_regrowth", "Regrowth", 2, "ally", { kind: "dune_regrowth", amount: 3 },
      { text: "Heal (3) target allied Unit. If it has Heads, it grows another (up to 3): +1 max Health and heal 2.", flavour: "Cut one, two grow back. Heal one, three do." }),
    S("hydra", "dune_entomb", "Entomb", 5, "enemy_unit", { kind: "dune_entomb", amount: 4 },
      { text: "Deal 4 damage to target enemy Unit (not a Leader). If it stands on Sand, destroy it instead.", flavour: "The sand keeps what it takes." }),
    A("hydra", "dune_scarab_amulet", "Scarab Amulet", 2, { health: 1, keywords: { Burrow: 1, Tunnel: 1 } },
      { text: "Equipped Unit gains +1 Health, Burrow and Tunnel.", flavour: "The beetle on the clasp still digs, if you listen." }),
    A("hydra", "dune_sunsteel_khopesh", "Sunsteel Khopesh", 2, { attack: 1, keywords: { Erode: 1 } },
      { text: "Equipped Unit gains +1 Attack and Erode.", flavour: "Forged in the noon sun. Every swing scatters sand." }),

    // ---- Sun, Glass and Mirages (Yusef) -----------------------------------------------------------
    U("sun", "dune_scout", "Dune Scout", 1, 1, 1, { Sandbound: 1 },
      { drawRule: "foresight", text: "When played, Foresight (2): look at the top 2 cards of your deck, put 1 in your hand and the other on the bottom. Sandbound.", flavour: "She reads the dunes like a letter from home." }),
    U("sun", "dune_dust_devil", "Dust Devil", 2, 2, 2, { Erode: 1 },
      { move: 3, text: "Erode. Move 3.", flavour: "A whirl of grit with somewhere to be." }),
    U("sun", "dune_mirage_dancer", "Mirage Dancer", 2, 2, 2, { Mirage: 1, Sandbound: 1 },
      { text: "Mirage: the first damage it would take each turn is ignored. Sandbound.", flavour: "You struck her. You struck the heat haze where she was." }),
    U("sun", "dune_caravan_trader", "Caravan Trader", 2, 1, 3, { Sandbound: 1 },
      { drawRule: "caravan", text: "When played, draw a card. If there is Sand next to it, draw 2 instead. Sandbound.", flavour: "Water, salt and news, in that order of price." }),
    U("sun", "dune_salt_witch", "Salt Witch", 3, 2, 4, { Ranged: 2, Erode: 1, Sandbound: 1 },
      { text: "Ranged (2). Erode. Sandbound.", flavour: "She salts the earth so nothing grows back but her people." }),
    U("sun", "dune_glasswright", "Glasswright", 3, 2, 4, { Glassmaker: 1, Sandbound: 1 },
      { text: "Glassmaker: when played, the weakest enemy standing on Sand within 3 is Fused (its tile turns to Glass). If there is none, hide a Glass Trap on empty Sand within 3. Sandbound.", flavour: "He blows the desert into windows, with whoever is standing on it." }),
    U("sun", "dune_seer", "Dune Seer", 4, 3, 5, { Ranged: 3, Erode: 1, Sandbound: 1 },
      { text: "Ranged (3). Erode. Sandbound.", flavour: "She sees three dunes ahead, and the bones beneath them." }),
    U("sun", "dune_colossus", "Sunscorched Colossus", 6, 5, 8, { Armour: 1, Erode: 1, Sandbound: 1 },
      { text: "Armour (1). Erode. Sandbound.", flavour: "A statue of a forgotten king, still walking to war." }),
    S("sun", "dune_desertify", "Desertify", 1, "tile", [{ kind: "dune_desert", radius: 0 }, { kind: "draw", amount: 1 }],
      { targetRange: 2, text: "Range 2. Target tile becomes Sand. Draw a card.", flavour: "Not destroyed. Finished." }),
    S("sun", "dune_shifting_dunes", "Shifting Dunes", 2, "tile", { kind: "dune_desert", radius: 1 },
      { targetRange: 3, text: "Range 3. Target tile and each tile next to it become Sand.", flavour: "By morning the valley was a beach without a sea." }),
    S("sun", "dune_mirage_veil", "Mirage Veil", 1, "ally", [{ kind: "dune_veil" }, { kind: "draw", amount: 1 }],
      { text: "The next damage target allied Unit would take before your next turn is ignored. Draw a card.", flavour: "Strike where you see it. It isn't there." }),
    S("sun", "dune_read_the_dunes", "Read the Dunes", 2, "ally", { kind: "dune_read", amount: 2, bonus: 3 },
      { text: "Draw 2. If target allied Unit stands on Sand, draw 3 instead.", flavour: "Every ripple is a word. Every dune is a sentence." }),
    S("sun", "dune_oasis_lost", "Oasis Lost", 3, "enemy", { kind: "dune_oasis", amount: 3, bonus: 5 },
      { text: "Deal 3 damage to target enemy. If it stands on Water or Flood, deal 5 instead and that tile becomes Sand.", flavour: "The last pool shrank to a puddle, then to a memory." }),
    S("sun", "dune_sandstorm", "Sandstorm", 3, "tile", { kind: "dune_storm", radius: 1, amount: 1 },
      { targetRange: 3, text: "Range 3. Deal 1 damage to each enemy on or next to target tile. Those tiles become Sand.", flavour: "It doesn't kill you. It buries you, slowly." }),
    S("sun", "dune_sun_scorch", "Sun-Scorch", 4, "enemy", { kind: "dune_scorch", amount: 2, radius: 1 },
      { text: "Deal 2 damage to target enemy and each enemy next to it. Enemies standing on Sand take 1 more.", flavour: "Noon, all at once." }),
    A("sun", "dune_waterskin", "Last Waterskin", 2, { health: 2, keywords: { Watered: 1 } },
      { text: "Equipped Unit gains +2 Health and Watered: it ignores Sandbound.", flavour: "Worth more than the gold it was traded for. Worth more than the trader." }),

    // ---- Sagas: only the Leader can cast these ------------------------------------------------------
    S("core", "dune_great_sandstorm", "Great Sandstorm", 6, "tile", { kind: "dune_storm", radius: 2, amount: 3 },
      { keywords: { Saga: 1 }, targetRange: 3, text: "Saga. Range 3. Deal 3 damage to each enemy within 2 of target tile. Those tiles become Sand.", flavour: "The sky turns the colour of old bone, and the world goes quiet." }),
    S("core", "dune_the_desert_reclaims", "The Desert Reclaims", 8, "ally", { kind: "dune_reclaim", amount: 6 },
      { keywords: { Saga: 1 }, finisherV160: "desert", text: "Saga. Finisher. Needs 30% of the board to be Sand; target your Leader. Every enemy Unit standing on Sand is buried (destroyed); an enemy Leader on Sand takes 6 damage instead.", flavour: "Everything returns to the sand. Everything." }),

    // ---- v0.161: 26 more cards ------------------------------------------------------------------------
    U("sun", "dune_salt_flats_nomad", "Salt Flats Nomad", 1, 2, 1, {},
      { move: 3, text: "Move 3. Not Sandbound: she carries her own water.", flavour: "The salt flats have no road. She is the road." }),
    U("hydra", "dune_scarab_priest", "Scarab Priest", 2, 1, 3, { SandMend: 1, Sandbound: 1 },
      { text: "Sand-Mend: at the start of your turn, if it stands on Sand, heal (1) the most wounded Duneborn ally next to it. Sandbound.", flavour: "He prays to the beetle that rolls the sun. The sun has never once refused him." }),
    U("hydra", "dune_sandstalker", "Sandstalker", 2, 2, 2, { Burrow: 1, Tunnel: 1, Reburrow: 1, Sandbound: 1 },
      { text: "Burrow. Tunnel. Reburrow: when its attack destroys a Unit, it sinks back under the Sand at once. Sandbound.", flavour: "It surfaces to eat. It never stays for the washing up." }),
    U("hydra", "dune_hydra_hunter", "Hydra Hunter", 3, 3, 3, { HydraHunter: 1, Sandbound: 1 },
      { text: "Hydra Hunter: +1 Attack while an allied Unit with Heads is next to it. Sandbound.", flavour: "She raised the beasts from eggs. They still let her walk in front." }),
    U("sun", "dune_lancer", "Dune Lancer", 3, 3, 3, { Lance: 1, Sandbound: 1 },
      { move: 3, text: "Move 3. Lance: attacking from Sand, it ignores the target's Armour. Sandbound.", flavour: "Down the dune face at a gallop, and no shield is thick enough." }),
    U("sun", "dune_sunpriest", "Sunpriest", 3, 2, 4, { Ranged: 2, Sunstrike: 1, Sandbound: 1 },
      { text: "Ranged (2). Sunstrike: its attacks deal 1 more damage to enemies standing on Sand. Sandbound.", flavour: "He does not call the sun down. He simply points." }),
    U("sun", "dune_mirage_twins", "Mirage Twins", 3, 2, 2, { Mirage: 1, Twin: 1, Sandbound: 1 },
      { text: "Mirage. Twin: when played, a Heat Shade (1/1, Mirage) appears on an empty tile next to it. Sandbound.", flavour: "One of them is real. They have never agreed which." }),
    U("hydra", "dune_sand_hydra", "Sand Hydra", 4, 3, 5, { Heads: 2, Burrow: 1, Tunnel: 1, Sandbound: 1 },
      { text: "Heads (2). Burrow. Tunnel. Sandbound.", flavour: "Two heads come up out of the dune. The rest of it stays down there, waiting." }),
    U("sun", "dune_mirage_assassin", "Mirage Assassin", 4, 3, 3, { Mirage: 1, Burrow: 1, Tunnel: 1, Sandbound: 1 },
      { text: "Mirage. Burrow. Tunnel. Sandbound.", flavour: "You never see her. You only see the heat haze, briefly, and then the sky." }),
    U("hydra", "dune_wind_carved_sentinel", "Wind-Carved Sentinel", 4, 3, 6, { Erode: 1, Windworn: 1, Sandbound: 1 },
      { text: "Erode. Windworn: on Sand, it takes 1 less damage from everything. Sandbound.", flavour: "The wind carved it a thousand years ago. It is still carving." }),
    U("hydra", "dune_quicksand_lurker", "Quicksand Lurker", 4, 2, 6, { Quicksand: 1, Sandbound: 1 },
      { text: "Quicksand: an enemy that starts its turn on Sand next to it is Rooted (1). Sandbound.", flavour: "The ground gives a little. Then it gives a lot." }),
    U("sun", "dune_caravan_master", "Caravan Master", 4, 3, 5, { Sandbound: 1 },
      { drawRule: "caravanMaster", text: "When played, draw a card for each Sand tile next to it (up to 2). Sandbound.", flavour: "Forty camels, sixty guards and one ledger, which he never lets out of his sight." }),
    U("sun", "dune_glass_golem", "Glass Golem", 5, 4, 6, { Armour: 1, GlassGaze: 1, Sandbound: 1 },
      { text: "Armour (1). Glass Gaze: when played, each enemy next to it standing on Sand is Fused (its tile turns to Glass). Sandbound.", flavour: "Lightning struck the dune and the dune got up." }),
    U("hydra", "dune_tomb_keeper", "Tomb Keeper", 5, 3, 7, { Taunt: 1, Deathsand: 1, Sandbound: 1 },
      { move: 1, text: "Taunt. Deathsand: when it dies, its tile and each tile next to it become Sand. Sandbound. Move 1.", flavour: "When the keeper falls, the tomb comes up to meet him." }),
    U("hydra", "dune_hydra_tyrant", "Hydra Tyrant", 6, 5, 8, { Heads: 2, Tyrant: 1, Sandbound: 1 },
      { text: "Heads (2). Tyrant: whenever it grows a Head, it deals 1 damage to each enemy next to it. Sandbound.", flavour: "Every wound you give it comes back with teeth." }),
    U("hydra", "dune_elder_sand_wyrm", "Elder Sand Wyrm", 7, 6, 8, { Burrow: 1, Tunnel: 1, Erode: 1, Upheaval: 1, Sandbound: 1 },
      { text: "Burrow. Tunnel. Erode. Upheaval: when played, its tile and each tile next to it become Sand. Sandbound.", flavour: "The oldest dune in the desert is not a dune." }),
    S("sun", "dune_wind_erosion", "Wind Erosion", 1, "ally", { kind: "dune_wind" },
      { text: "Target allied Unit and each of your Units with Erode Erode now. If 3 or more tiles changed, draw a card.", flavour: "The wind does in an hour what the years take a lifetime to do." }),
    S("sun", "dune_heat_haze", "Heat Haze", 2, "ally", { kind: "dune_haze" },
      { text: "Each of your Units standing on Sand: the next damage it would take before your next turn is ignored.", flavour: "Noon shimmers, and the whole army goes with it." }),
    S("hydra", "dune_hydra_frenzy", "Hydra Frenzy", 3, "ally", { kind: "dune_frenzy", amount: 2 },
      { needsHeadsV161: true, text: "Target allied Unit with Heads gains +2 Attack this turn and can attack one more time this turn.", flavour: "Feed one head and the others get ideas." }),
    S("sun", "dune_glassfire", "Glassfire", 3, "tile", { kind: "dune_glassfire", amount: 2 },
      { targetRange: 3, text: "Range 3. Target Sand tile: an enemy standing on it takes 2 damage and is Fused. If the tile is empty, it becomes a hidden Glass Trap.", flavour: "The sun leans in close and the sand runs like water." }),
    S("hydra", "dune_buried_cache", "Buried Cache", 3, "ally", { kind: "dune_cache", amount: 2 },
      { text: "Draw 2. The tile under target allied Unit becomes Sand (not in an enemy's zone).", flavour: "Dig where the scarab sleeps. Someone always buries something there." }),
    S("hydra", "dune_hydra_queens_clutch", "Hydra Queen's Clutch", 4, "ally", { kind: "dune_clutch", amount: 2, bonus: 3 },
      { leaderOnlyV161: true, text: "Target your Leader. 2 Hydra Hatchlings hatch on empty tiles next to it, or 3 if your Leader stands on Sand.", flavour: "She lays them in the warm sand at dusk. By dawn they are hungry." }),
    S("sun", "dune_drought", "Drought", 4, "tile", { kind: "dune_drought", radius: 2, amount: 2 },
      { targetRange: 3, text: "Range 3. Each Water and Flood tile within 2 of target tile becomes Sand. Each enemy on one of those tiles takes 2 damage.", flavour: "The river forgot its way to the sea." }),
    S("sun", "dune_sunfall", "Sunfall", 5, "enemy", { kind: "dune_sunfall", amount: 4, bonus: 7 },
      { text: "Deal 4 damage to target enemy. If it is Fused or stands on Glass, destroy it instead (a Leader takes 7).", flavour: "Look up. That is the last thing anyone does." }),
    A("hydra", "dune_glass_buckler", "Glass Buckler", 2, { health: 2, keywords: { Mirage: 1 } },
      { text: "Equipped Unit gains +2 Health and Mirage.", flavour: "Blown from a lightning strike. It shows the enemy a second target." }),
    A("sun", "dune_sun_disc_standard", "Sun-Disc Standard", 3, { keywords: { Watered: 1, SunDisc: 1 } },
      { text: "Equipped Unit gains Watered (it ignores Sandbound) and Sun-Disc: allied Units next to it on Sand have +1 Attack.", flavour: "Where the disc goes, the noon follows." }),

    // ---- v0.193 Sehkara's reach: Hydras that arrive, and bite when they do ------------------------
    U("hydra", "dune_sidewinder", "Sidewinder", 2, 2, 2, { Burrow: 1, Tunnel: 1, Sandswift: 1, Sandbound: 1 },
      { text: "Burrow. Tunnel. Sandswift: if it starts your turn on Sand, it has 1 more AP. Sandbound.", flavour: "It writes its name across the dune. By the time you can read it, it is behind you." }),
    U("hydra", "dune_hydra_charmer", "Hydra Charmer", 2, 1, 3, { Charm: 1, Sandbound: 1 },
      { text: "Charm: at the start of your turn, each allied Unit with Heads next to it has 1 more AP. Sandbound.", flavour: "Three heads, three tunes. She only has the one flute, so she plays quickly." }),
    U("hydra", "dune_furrow_wyrm", "Furrow Wyrm", 3, 3, 4, { Furrow: 1, Sandbound: 1 },
      { text: "Furrow: when it moves, the tile it left turns to Sand. Sandbound.", flavour: "Farmers plough for corn. It ploughs for company." }),
    U("hydra", "dune_egg_laden_hydra", "Egg-Laden Hydra", 3, 2, 4, { Heads: 1, Broodburst: 1, Sandbound: 1 },
      { text: "Heads (1). Broodburst: when it dies, 2 Hydra Hatchlings hatch where it fell. Sandbound.", flavour: "Do not strike it. Do not, above all, strike it well." }),
    U("hydra", "dune_spitting_hydra", "Spitting Hydra", 4, 2, 4, { Ranged: 2, Heads: 2, Sandbound: 1 },
      { text: "Ranged (2). Heads (2). Sandbound.", flavour: "One head aims. The other has never seen the point." }),
    U("hydra", "dune_stampeding_hydra", "Stampeding Hydra", 5, 3, 6, { Heads: 2, Sandswift: 1, Sandbound: 1 },
      { text: "Heads (2). Sandswift: if it starts your turn on Sand, it has 1 more AP. Sandbound.", flavour: "The heads disagree on everything except the direction." }),
    S("hydra", "dune_every_mouth_open", "Every Mouth Open", 3, "enemy", { kind: "dune_mouths", amount: 3, bonus: 5 },
      { text: "Deal 3 damage to target enemy, plus 1 for each Head after the first on your Unit with the most Heads (up to 5).", flavour: "She does not raise her voice. She raises all of theirs." }),
    A("hydra", "dune_fanged_bridle", "Fanged Bridle", 2, { attack: 1, keywords: { Sandswift: 1 } },
      { text: "Equipped Unit gains +1 Attack and Sandswift: if it starts your turn on Sand, it has 1 more AP.", flavour: "The bit is made of teeth. Nobody asks whose." }),

    // ---- tokens (not in decks or drafts) -------------------------------------------------------------
    U("hydra", "dune_scarab", "Scarab", 1, 1, 1, { Sandbound: 1 },
      { token: true, draftHidden: true, text: "Sandbound.", flavour: "Click. Click. Click." }),
    U("sun", "dune_heat_shade", "Heat Shade", 1, 1, 1, { Mirage: 1, Sandbound: 1 },
      { token: true, draftHidden: true, text: "Mirage. Sandbound.", flavour: "A shape in the haze that hits back." })
  ];
  for (const card of CARDS) addCard(card, "duneborn-v0.160");
  const ids = CARDS.map((c) => c.id);

  // ---- keywords --------------------------------------------------------------------------------
  const KEYWORDS = {
    Sand: ["Terrain", "A destroyed tile. It never burns, never floods, and never becomes Forest or a Mountain again. The only player zone that can turn to Sand is a Duneborn player's own. Parched: a Unit on Sand can't be healed unless it is Duneborn."],
    Erode: ["Duneborn", "At the end of your turn, one tile next to this Unit turns to Sand (it picks an enemy's tile, then Water, Forest or fire). A Mountain cracks on the first Erode and turns to Sand on the second."],
    Burrow: ["Duneborn", "On Sand it is Burrowed: only adjacent enemies can attack it or target it with Spells (Cleanse and Purge reach it anywhere). Its first attack from the Sand surfaces it: +1 Attack for that strike, and it can be seen until its next turn. Glass stops it Burrowing."],
    Heads: ["Duneborn", "Heads (X): attacks up to X times a turn, and the extra attacks cost no AP. Whenever it takes damage and survives, it grows a Head, up to 3: +1 max Health, and it heals 2."],
    HundredHusbands: ["Leader", "When Sehkara destroys an enemy Unit with an attack, she gains +1 max Health and heals 1, and the fallen grows back as a Hydra Hatchling on its tile (up to 3 Hatchlings)."],
    Sandbound: ["Duneborn", "Off Sand and outside your player zone, this Unit starts your turn with 1 less AP (never below 1)."],
    Parched: ["Duneborn", "A Unit standing on Sand can't be healed unless it is Duneborn."],
    Mirage: ["Duneborn", "The first damage it would take each turn is ignored."],
    Swarm: ["Duneborn", "When played, a Scarab (1/1) joins it on an empty tile next to it, or two if it is played on Sand."],
    Clutch: ["Duneborn", "When played, a Hydra Hatchling hatches on an empty tile next to it."],
    Glassmaker: ["Duneborn", "When played, the weakest enemy standing on Sand within 3 is Fused (its tile turns to Glass). If there is none, hide a Glass Trap on empty Sand within 3."],
    Glass: ["Terrain", "Sand fused by the sun, until the end of its maker's next turn. The enemy standing on it is Fused, and so is an enemy that walks onto it (Flyers aren't). Its maker's enemies can't Burrow on Glass; its maker's own Units are unaffected. Glass is still Sand for every Sand card."],
    GlassTrap: ["Terrain", "Glass hidden in the Sand. Only its maker can see it (a faint shimmer); to everyone else it is plain Sand. An enemy that steps on it shatters it: 1 damage, its move ends, and it is Fused. Flyers pass over a Glass Trap without setting it off. A Spell that hits the tile shatters the trap harmlessly. Each player can hide up to 3; a 4th replaces the oldest. Traps last until they are set off."],
    Fused: ["Status", "Fused in Glass until the end of its maker's next turn: it can't move, and it takes +1 damage from every attack and Spell."],
    Watered: ["Duneborn", "Ignores Sandbound."],
    Brood: ["Leader", "At the start of your turn, if Sehkara stands on Sand and you have fewer than 2 Hydra Hatchlings, one hatches on an empty tile next to her."],
    SunGlass: ["Leader", "Once each turn, for no AP: Fuse an enemy within 3 of Yusef (its tile turns to Glass), or hide a Glass Trap on an empty tile within 3 (it turns to Sand) or on any empty Sand. No Glass Traps in anybody's starting zone."],
    SandMend: ["Duneborn", "At the start of your turn, if it stands on Sand, heal (1) the most wounded Duneborn ally next to it."],
    Reburrow: ["Duneborn", "When its attack destroys a Unit, it sinks back under the Sand at once (it can be hidden again)."],
    HydraHunter: ["Duneborn", "+1 Attack while an allied Unit with Heads is next to it."],
    Lance: ["Duneborn", "Attacking from Sand, it ignores the target's Armour."],
    Sunstrike: ["Duneborn", "Its attacks deal 1 more damage to enemies standing on Sand."],
    Twin: ["Duneborn", "When played, a Heat Shade (1/1, Mirage) appears on an empty tile next to it."],
    Windworn: ["Duneborn", "On Sand, it takes 1 less damage from everything."],
    Quicksand: ["Duneborn", "An enemy that starts its turn on Sand next to it is Rooted (1)."],
    GlassGaze: ["Duneborn", "When played, each enemy next to it standing on Sand is Fused (its tile turns to Glass)."],
    Deathsand: ["Duneborn", "When it dies, its tile and each tile next to it become Sand."],
    Tyrant: ["Duneborn", "Whenever it grows a Head, it deals 1 damage to each enemy next to it."],
    Upheaval: ["Duneborn", "When played, its tile and each tile next to it become Sand."],
    Sandswift: ["Duneborn", "If it starts your turn on Sand, it has 1 more AP that turn."],
    Charm: ["Duneborn", "At the start of your turn, each allied Unit with Heads next to it has 1 more AP that turn (once, however many Charmers)."],
    Furrow: ["Duneborn", "When it moves, the tile it left turns to Sand (not in an enemy's zone)."],
    Broodburst: ["Duneborn", "When it dies, 2 Hydra Hatchlings hatch: one on its tile, one next to it."],
    SunDisc: ["Duneborn", "Allied Units next to it standing on Sand have +1 Attack."]
  };
  const LABELS = { GlassTrap: "Glass Trap", HundredHusbands: "A Hundred Husbands", SunGlass: "Sun-Glass", SandMend: "Sand-Mend", HydraHunter: "Hydra Hunter", GlassGaze: "Glass Gaze", SunDisc: "Sun-Disc" };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text, ...(LABELS[name] ? { label: LABELS[name] } : {}) };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- Leaders -------------------------------------------------------------------------------------
  const L = (id, archetype, name, attack, health, move, range, keywords, text, flavour) =>
    ({ id, faction: F, archetype, name, type: "Leader", attack, health, move, range, keywords, text, flavour });
  const LEADERS = [
    L("dune_sehkara", "hydra", "Sehkara, Mother of Hydras", 3, 13, 2, 1, { SpellWard: 1, Heads: 1, Brood: 1, HundredHusbands: 1 },
      "Spell Ward. Heads (1). Brood: at the start of your turn, if Sehkara stands on Sand and you have fewer than 2 Hydra Hatchlings, one hatches on an empty tile next to her. A Hundred Husbands: when she destroys an enemy Unit with an attack, she gains +1 max Health and heals 1, and the fallen grows back as a Hydra Hatchling on its tile (up to 3).",
      "She has buried a hundred husbands. Each grew back as a son."),
    L("dune_yusef", "sun", "Yusef, Sand Seer", 2, 12, 2, 2, { SpellWard: 1, Ranged: 2, SunGlass: 1 },
      "Spell Ward. Ranged (2). Sun-Glass: once each turn, Fuse an enemy within 3 of Yusef, or hide a Glass Trap on an empty tile within 3 or on any empty Sand.",
      "He has read every grain of this desert. It says you lose.")
  ];
  for (const leader of LEADERS) {
    const art = helpers.placeholderArt(leader);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: "duneborn", watermark: F };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...leader, cardId: leader.id, artist: "Placeholder", placeholderArt: true, archived: false };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.LEADER_DB[leader.id] = entry;
  }
  if (Array.isArray(window.CornRoster?.playable)) for (const l of LEADERS) if (!window.CornRoster.playable.includes(l.id)) window.CornRoster.playable.push(l.id);

  // ---- board helpers ----------------------------------------------------------------------------------
  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const k = (h) => key(h.q, h.r);
  const isSand = (h) => !!h && terrainAt(h) === SAND;
  const inZone = (h) => { try { return isPlayableCell(h) && !isMainBoard(h); } catch { return false; } };
  const factionOf = (seat) => state.players?.[seat]?.faction;
  // v0.193 (user): a Duneborn player's own zone can turn to Sand, as others' zones already take Water, Forest and fire.
  const zoneOwner = (h) => ["P1", "P2", "P3", "P4", "P5", "P6"].find((seat) => { try { return isPlayerZone(h, seat); } catch { return false; } });
  const canBeSand = (h) => !!h && isPlayableCell(h) && (!inZone(h) || factionOf(zoneOwner(h)) === F);
  const isDuneborn = (u) => !!u && (db[u.cardId]?.faction === F || window.LEADER_DB?.[u.cardId]?.faction === F || factionOf(u.owner) === F);
  const unitOn = (h) => state.units.find((u) => u.alive && sameHex(u.pos, h)) || null;
  const foesOf = (owner) => state.units.filter((u) => u.alive && isFoe(u.owner, owner));
  const glass = () => (state.glassV160 = state.glassV160 || {});
  const cracked = () => (state.crackedV160 = state.crackedV160 || {});
  function isGlass(h) {
    if (!live() || !h) return false;
    const g = state.glassV160?.[k(h)];
    return !!g && !g.trap && state.turnNumber <= g.until && isSand(h);
  }

  // v0.191.3: Glass stops Burrow only for its maker's enemies; the maker's own Units still Burrow on it.
  function glassBlocksBurrow(u) {
    if (!u || !isGlass(u.pos)) return false;
    const g = state.glassV160?.[k(u.pos)];
    return !g?.by || isFoe(g.by, u.owner);
  }

  // Turn a tile to Sand. Spells turn Mountains straight to Sand; Erode cracks them first.
  function makeSand(h, { erode = false } = {}) {
    if (!canBeSand(h) || isSand(h)) return false;
    const kk = k(h);
    if (erode && terrainAt(h) === Terrain.MOUNTAIN && !cracked()[kk]) {
      cracked()[kk] = true;
      return "cracked";
    }
    state.terrain[kk] = SAND;
    if (state.floodBaseTerrain) delete state.floodBaseTerrain[kk];
    if (state.flames) delete state.flames[kk];
    delete cracked()[kk];
    return true;
  }
  function sandShare() {
    const cells = typeof mainBoardCells === "function" ? mainBoardCells() : [];
    return cells.length ? cells.filter(isSand).length / cells.length : 0;
  }
  function emptyAround(pos) {
    return neighbors(pos).filter((h) => isPlayableCell(h) && !unitOn(h) && terrainAt(h) !== Terrain.MOUNTAIN);
  }
  function spawnToken(cardId, owner, near, why) {
    const card = db[cardId];
    const spot = card && emptyAround(near).sort((a, b) => isSand(b) - isSand(a) || a.q - b.q || a.r - b.r)[0];
    if (!spot) return null;
    const unit = makeUnitFromCard(card, owner, spot);
    unit.cardId = cardId;
    state.units.push(unit);
    log(`${why}: ${card.name} appears at (${spot.q},${spot.r}).`);
    return unit;
  }
  // v0.192: fusing an enemy's tile Fuses the enemy.
  // trap: with no enemy in reach, hide a Glass Trap instead.
  function fuseGlass(owner, from, reach, why, { trap = false } = {}) {
    const target = foesOf(owner).filter((u) => distance(u.pos, from) <= reach && isSand(u.pos))
      .sort((a, b) => a.health - b.health || (a.type === "Leader") - (b.type === "Leader"))[0];
    if (target) { fuseUnder(target, owner, why); return true; }
    return trap ? hideTrap(owner, from, reach, why) : false;
  }

  // ---- Erode: end of turn -------------------------------------------------------------------------
  function erodeScore(h, owner) {
    const u = unitOn(h);
    let s = inZone(h) ? 0.4 : 1; // the board first, its own zone after
    if (u && isFoe(u.owner, owner)) s += 5;
    const t = terrainAt(h);
    if (t === Terrain.WATER || t === Terrain.FLOOD) s += 4;
    else if (t === Terrain.FOREST) s += 3;
    else if (t === Terrain.MOUNTAIN) s -= 0.5;
    if (state.flames?.[k(h)]) s += 3;
    return s;
  }
  function erodeFor(seat) {
    for (const u of state.units.filter((x) => x.alive && x.owner === seat && hasKeyword(x, "Erode"))) {
      const spot = neighbors(u.pos).filter((h) => canBeSand(h) && !isSand(h))
        .sort((a, b) => erodeScore(b, seat) - erodeScore(a, seat) || a.q - b.q || a.r - b.r)[0];
      if (!spot) continue;
      const done = makeSand(spot, { erode: true });
      if (done === "cracked") log(`${u.name}'s Erode cracks the Mountain at (${spot.q},${spot.r}); one more Erode and it falls to Sand.`);
      else if (done) log(`${u.name}'s Erode turns (${spot.q},${spot.r}) to Sand.`);
    }
  }
  const previousEndTurn = endTurn;
  endTurn = function () {
    try { if (live() && !state.winner && factionOf(state.activePlayer) === F || live() && !state.winner && state.units.some((u) => u.alive && u.owner === state.activePlayer && hasKeyword(u, "Erode"))) erodeFor(state.activePlayer); } catch (error) { console.warn("Duneborn Erode:", error); }
    return previousEndTurn.apply(this, arguments);
  };

  // ---- start of turn: Glass, Sandbound, Brood, Sun-Glass, per-turn resets ------------------------
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    try {
      if (!live()) return result;
      const mine = state.units.filter((u) => u.alive && u.owner === playerId);
      for (const u of mine) { u.headsUsedV160 = 0; u.mirageUsedV160 = false; u.mirageVeilV160 = false; u.surfacedV160 = false; }
      // Glass that has cooled goes back to plain Sand.
      for (const [kk, g] of Object.entries(glass())) if (!g.trap && state.turnNumber > g.until) delete glass()[kk];
      // Sandbound: slow off the Sand.
      const slowed = [];
      for (const u of mine) {
        if (!hasKeyword(u, "Sandbound") || hasKeyword(u, "Watered") || isSand(u.pos) || inZone(u.pos)) continue;
        if (u.remainingAP > 1) { u.remainingAP -= 1; slowed.push(u.name); }
      }
      if (slowed.length) log(`Sandbound: ${slowed.join(", ")} ${slowed.length === 1 ? "is" : "are"} off the Sand and ${slowed.length === 1 ? "has" : "have"} 1 less AP.`);
      const leader = mine.find((u) => u.type === "Leader");
      if (leader && hasKeyword(leader, "Brood") && isSand(leader.pos)) {
        const hatchlings = mine.filter((u) => u.cardId === "dune_hydra_hatchling").length;
        if (hatchlings < tuning.maxHatchlings) spawnToken("dune_hydra_hatchling", playerId, leader.pos, `${leader.name}'s Brood`);
      }
      // v0.200: Yusef's Sun-Glass is no longer automatic. The player chooses the tile (sun-glass.js).
      cleanupDead();
    } catch (error) { console.warn("Duneborn start of turn:", error); }
    return result;
  };

  // ---- Parched: no healing on Sand for anyone but the Duneborn ----------------------------------------
  const previousHeal = healUnit;
  healUnit = function (unit, amount) {
    if (live() && unit?.alive && isSand(unit.pos) && !isDuneborn(unit) && amount > 0) {
      log(`${unit.name} is Parched on the Sand and can't be healed.`);
      return;
    }
    return previousHeal.apply(this, arguments);
  };

  // A new Head: one more attack a turn and, since v0.193, a tougher body.
  function growHead(u) {
    const now = keywordValue(u, "Heads", 1) + 1;
    u.keywords = { ...(u.keywords || {}), Heads: now };
    const was = u.health;
    u.maxHealth += tuning.headHealth;
    u.health = Math.min(u.maxHealth, u.health + tuning.headHeal);
    u.headHealedV193 = (u.headHealedV193 || 0) + u.health - was; // the battle close-up adds it back to the damage shown
    log(`${u.name} grows another Head (Heads ${now}): +${tuning.headHealth} max Health, heals ${tuning.headHeal}.`);
    window.CornEvolve?.settle(u); // v0.213.0: on some Hydras each new Head brings an ability
  }

  // ---- Mirage and Heads: damage ------------------------------------------------------------------------
  const previousDealDamage = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    if (live() && target?.alive && amount > 0) {
      if (target.mirageVeilV160) {
        target.mirageVeilV160 = false;
        log(`${target.name}'s Mirage Veil: the blow passes through a mirage (no damage).`);
        return false;
      }
      if (hasKeyword(target, "Mirage") && !target.mirageUsedV160) {
        target.mirageUsedV160 = true;
        log(`${target.name}'s Mirage: the blow passes through the heat haze (no damage).`);
        return false;
      }
    }
    const result = previousDealDamage.apply(this, arguments);
    try {
      if (result && target?.alive && target.health > 0 && hasKeyword(target, "Heads")) {
        const cap = target.type === "Leader" ? tuning.leaderHeadCap : tuning.headCap;
        if (keywordValue(target, "Heads", 1) < cap) growHead(target);
      }
    } catch (error) { console.warn("Duneborn Heads:", error); }
    return result;
  };

  // v0.191.3 Sehkara, A Hundred Husbands: each kill feeds her (+1 max Health, heal 1) and grows back as a son.
  if (typeof applySlayer === "function") {
    const previousApplySlayer = applySlayer;
    applySlayer = function (attacker, killedUnits = []) {
      const result = previousApplySlayer.apply(this, arguments);
      try {
        if (live() && attacker?.alive && killedUnits.length && hasKeyword(attacker, "HundredHusbands")) {
          for (const fallen of killedUnits) {
            attacker.maxHealth += 1;
            attacker.health = Math.min(attacker.maxHealth, attacker.health + 1);
            log(`${attacker.name}'s A Hundred Husbands: she feeds on ${fallen.name} (+1 max Health, heals 1; ${attacker.health}/${attacker.maxHealth}).`);
            if (fallen.type === "Leader") continue;
            const mine = state.units.filter((u) => u.alive && u.owner === attacker.owner && u.cardId === "dune_hydra_hatchling").length;
            if (mine >= tuning.killHatchlings) continue;
            const card = db.dune_hydra_hatchling;
            if (card && fallen.pos && isPlayableCell(fallen.pos) && !unitOn(fallen.pos)) {
              const unit = makeUnitFromCard(card, attacker.owner, { ...fallen.pos });
              unit.cardId = "dune_hydra_hatchling";
              state.units.push(unit);
              log(`A Hundred Husbands: ${fallen.name} grows back as a Hydra Hatchling at (${fallen.pos.q},${fallen.pos.r}).`);
            } else spawnToken("dune_hydra_hatchling", attacker.owner, attacker.pos, `${attacker.name}'s A Hundred Husbands`);
          }
        }
      } catch (error) { console.warn("Duneborn A Hundred Husbands:", error); }
      return result;
    };
  }

  // ---- attacks: Burrow surfacing and extra Heads ----------------------------------------------------------
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    const burst = !!attacker && hasKeyword(attacker, "Burrow") && isSand(attacker.pos) && !attacker.surfacedV160 && !glassBlocksBurrow(attacker);
    if (burst) attacker.attack += 1;
    let ok = false;
    try {
      const result = previousAttackUnit.apply(this, arguments);
      ok = true;
      return result;
    } finally {
      if (burst) {
        attacker.attack -= 1;
        if (ok) {
          attacker.surfacedV160 = true;
          log(`${attacker.name} bursts from the Sand: +1 Attack on that strike, and it stays surfaced until its next turn.`);
        }
      }
      if (ok && attacker?.alive && hasKeyword(attacker, "Heads")) {
        attacker.headsUsedV160 = (attacker.headsUsedV160 || 0) + 1;
        if (attacker.headsUsedV160 < keywordValue(attacker, "Heads", 1) && attacker.attacksMade > 0) {
          attacker.attacksMade -= 1;
          if (tuning.freeHeads) attacker.remainingAP += 1; // v0.193: only one of its attacks costs AP
        }
      }
    }
  };

  // The attack forecast (and the bots that use it) knows about Burrow's burst and Mirage.
  const mirageReady = (u) => !!u && (u.mirageVeilV160 || (hasKeyword(u, "Mirage") && !u.mirageUsedV160));
  // v0.199.1: what the token and the previews show: own (the keyword), ready (it still ignores a hit),
  // veil (a Mirage Veil or Heat Haze on top) and how many hits it ignores in all.
  function mirageOf(u) {
    if (!u?.alive) return null;
    const own = hasKeyword(u, "Mirage"), ready = own && !u.mirageUsedV160, veil = !!u.mirageVeilV160;
    if (!own && !veil) return null;
    const blocks = (ready ? 1 : 0) + (veil ? 1 : 0);
    const text = blocks === 2 ? "Mirage: ignores the next 2 hits it would take damage from."
      : blocks ? "Mirage: ignores the next damage it would take."
      : `Mirage used: it's back at the start of ${u.owner}'s next turn.`;
    return { own, ready, veil, from: veil ? u.mirageFromV199 || "Mirage Veil" : "", blocks, text };
  }
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      if (!attacker || !target) return previousForecast.apply(this, arguments);
      const burst = hasKeyword(attacker, "Burrow") && isSand(attacker.pos) && !attacker.surfacedV160 && !glassBlocksBurrow(attacker);
      const shielded = mirageReady(target);
      const health = target.health;
      if (burst) attacker.attack += 1;
      if (shielded) target.health = 9999;
      let f;
      try { f = previousForecast.apply(this, arguments); } finally {
        if (burst) attacker.attack -= 1;
        target.health = health;
      }
      if (!f) return f;
      if (shielded) { f.damage = 0; f.targetDies = false; }
      if (mirageReady(attacker) && f.attackerDamageTaken > 0) {
        if (f.thorns > 0) f.thorns = 0; else f.retaliation = 0;
        f.attackerDamageTaken = f.thorns + f.retaliation;
        f.attackerDies = attacker.health <= f.attackerDamageTaken;
      }
      return f;
    };
  }

  // ---- on play: Swarm, Clutch, Glassmaker, Caravan Trader --------------------------------------------------
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function () {
    const before = state.units.length;
    const result = previousPlayUnit.apply(this, arguments);
    try {
      const unit = state.units.length > before ? state.units[before] : null;
      if (unit?.alive && db[unit.cardId]?.faction === F) {
        if (hasKeyword(unit, "Swarm")) {
          const n = isSand(unit.pos) ? 2 : 1;
          for (let i = 0; i < n; i++) spawnToken("dune_scarab", unit.owner, unit.pos, `${unit.name}'s Swarm`);
        }
        if (hasKeyword(unit, "Clutch")) spawnToken("dune_hydra_hatchling", unit.owner, unit.pos, `${unit.name}'s Clutch`);
        if (hasKeyword(unit, "Glassmaker") && !fuseGlass(unit.owner, unit.pos, 3, `${unit.name}'s Glassmaker`, { trap: true })) log(`${unit.name}: no enemy on Sand and no empty Sand within 3, so nothing turns to Glass.`);
        if (db[unit.cardId]?.drawRule === "caravan") {
          const n = neighbors(unit.pos).some(isSand) ? 2 : 1;
          for (let i = 0; i < n; i++) drawCard(unit.owner);
          log(`${unit.name} trades for ${n} card${n === 1 ? "" : "s"}${n === 2 ? " (Sand next to it)" : ""}.`);
        }
      }
    } catch (error) { console.warn("Duneborn on play:", error); }
    return result;
  };

  // ---- Spells --------------------------------------------------------------------------------------
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    const kind = effect?.kind || "";
    if (!kind.startsWith("dune_")) return previousResolve.apply(this, arguments);
    const owner = state.activePlayer;
    const amount = Number(effect.amount || 0), bonus = Number(effect.bonus || 0);
    if (kind === "dune_swallow") {
      const sunk = isSand(target.pos);
      dealDamage(null, target, sunk ? bonus : amount, `${card.name} damage`);
      if (sunk && target.alive && target.health > 0) {
        applyStatus(target, "Root", 0, 1);
        log(`${target.name} is held fast by the sand (Rooted).`);
      }
    } else if (kind === "dune_regrowth") {
      healUnit(target, amount);
      if (hasKeyword(target, "Heads") && keywordValue(target, "Heads", 0) < tuning.headCap) growHead(target);
    } else if (kind === "dune_entomb") {
      if (isSand(target.pos) && target.type !== "Leader") {
        target.health = 0;
        log(`${card.name}: the sand swallows ${target.name} whole.`);
      } else dealDamage(null, target, amount, `${card.name} damage`);
    } else if (kind === "dune_veil") {
      target.mirageVeilV160 = true;
      target.mirageFromV199 = card.name;
      log(`${target.name} shimmers behind a Mirage Veil.`);
    } else if (kind === "dune_read") {
      const n = isSand(target.pos) ? bonus : amount;
      for (let i = 0; i < n; i++) drawCard(owner);
      log(`${card.name}: ${owner} draws ${n}${n === bonus ? " (on Sand)" : ""}.`);
    } else if (kind === "dune_oasis") {
      const t = terrainAt(target.pos);
      const wet = t === Terrain.WATER || t === Terrain.FLOOD;
      const at = { ...target.pos };
      dealDamage(null, target, wet ? bonus : amount, `${card.name} damage`);
      if (wet && makeSand(at)) log(`${card.name}: the water at (${at.q},${at.r}) dries to Sand.`);
    } else if (kind === "dune_scorch") {
      const group = [target, ...foesOf(owner).filter((f) => f !== target && distance(f.pos, target.pos) <= Number(effect.radius || 1))];
      for (const u of group) dealDamage(null, u, amount + (isSand(u.pos) ? 1 : 0), `${card.name} damage`);
    } else if (kind === "dune_reclaim") {
      const buried = [];
      for (const u of foesOf(owner).filter((x) => isSand(x.pos))) {
        if (u.type === "Leader") dealDamage(null, u, amount, `${card.name} damage`);
        else { u.health = 0; buried.push(u.name); }
      }
      log(`${card.name}: ${buried.length ? `${buried.join(", ")} ${buried.length === 1 ? "is" : "are"} buried by the desert` : "no enemy Unit is buried"}.`);
    }
    cleanupDead();
    return undefined;
  };

  // Tile spells: Desertify, Shifting Dunes, Sandstorm, Great Sandstorm.
  const TILE_KINDS = ["dune_desert", "dune_storm"];
  const isDuneTile = (card) => card?.type === "Spell" && card.target === "tile" && normalizedSpellEffects(card).some((e) => TILE_KINDS.includes(e.kind));
  const previousResolveTile = resolveTileSpell;
  resolveTileSpell = function (card, tile) {
    if (!isDuneTile(card)) return previousResolveTile.apply(this, arguments);
    const owner = state.activePlayer;
    for (const effect of normalizedSpellEffects(card)) {
      const radius = Number(effect.radius || 0);
      const area = allCells().filter((h) => distance(h, tile) <= radius);
      if (effect.kind === "dune_storm") {
        const hit = foesOf(owner).filter((u) => distance(u.pos, tile) <= radius);
        hit.forEach((u) => dealDamage(null, u, Number(effect.amount || 1), `${card.name} damage`));
      }
      if (effect.kind === "dune_desert" || effect.kind === "dune_storm") {
        const n = area.filter((h) => makeSand(h) === true).length;
        log(`${card.name}: ${n} tile${n === 1 ? "" : "s"} turn to Sand.`);
      } else if (effect.kind === "draw") {
        for (let i = 0; i < Number(effect.amount || 1); i++) drawCard(owner);
      }
    }
    cleanupDead();
  };
  const previousTargetsTiles = spellTargetsTiles;
  spellTargetsTiles = function (card) {
    if (isDuneTile(card)) return true;
    return previousTargetsTiles.apply(this, arguments);
  };
  const previousLegalTiles = legalSpellTargetTiles;
  legalSpellTargetTiles = function (cardId, owner, source) {
    const card = db[cardId];
    if (!isDuneTile(card) || !source) return previousLegalTiles.apply(this, arguments);
    const range = spellRangeFor(card, source);
    const onlyMakesSand = normalizedSpellEffects(card).every((e) => e.kind === "dune_desert" || e.kind === "draw");
    return allCells().filter((h) => distance(source.pos, h) <= range && canBeSand(h) && !(onlyMakesSand && Number(normalizedSpellEffects(card)[0]?.radius || 0) === 0 && isSand(h)));
  };

  // The finisher needs 30% Sand and targets your own Leader.
  function finisherBlocker(card) {
    if (card?.finisherV160 !== "desert") return null;
    const s = sandShare();
    return s >= tuning.sandShare ? null : `needs ${Math.round(tuning.sandShare * 100)}% of the board to be Sand (it is ${Math.round(s * 100)}%)`;
  }
  const previousSpellTargets = legalSpellTargets;
  legalSpellTargets = function (cardId, owner, source) {
    const list = previousSpellTargets.apply(this, arguments);
    const card = db[cardId];
    if (!card || card.faction !== F) return list;
    if (card.finisherV160) return finisherBlocker(card) ? [] : (list || []).filter((u) => u.type === "Leader");
    return list;
  };
  if (typeof v028ExplainSpellTargetIssue === "function") {
    const previousExplain = v028ExplainSpellTargetIssue;
    v028ExplainSpellTargetIssue = function (cardId, owner, source, target) {
      const card = db[cardId];
      const why = finisherBlocker(card);
      if (why) return `${card.name} ${why}.`;
      return previousExplain.apply(this, arguments);
    };
  }

  // ---- board look: Glass and cracked Mountains --------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    .unit-token.v067-token.unit-faction-duneborn .body { fill: rgba(78, 52, 20, .97); stroke: #f0c46a; }
    .unit-faction-duneborn .v067-token-ring { stroke: rgba(246, 208, 128, .95); }
    .unit-faction-duneborn .v067-token-glyph { fill: #fff0c8; }
    .hex.sand { fill: #d8b26a; }
    body.corn-skin .hex.sand, body.corn-skin.tile-sync-v055 .hex.sand { fill: rgba(5, 6, 4, .08); }
    .swatch.sand { background: #d8b26a; }
    [data-faction="Duneborn"] { --fc: #e8b85c; --fd: #4a3214; }
    .vp-f-duneborn { --vp-faction: #e8b85c; }
    #boardSvg polygon.hex.dune-glass { stroke: #bff3ff !important; stroke-width: 4 !important; fill: rgba(190, 240, 255, .28) !important; filter: drop-shadow(0 0 6px rgba(170, 235, 255, .9)); }
    #boardSvg polygon.hex.dune-cracked { stroke: #e8b85c !important; stroke-width: 3 !important; stroke-dasharray: 5 3; }
  `;
  document.head.appendChild(style);
  function decorate() {
    const board = document.getElementById("boardSvg");
    if (!board || !live()) return;
    const g = state.glassV160 || {}, c = state.crackedV160 || {};
    if (!Object.keys(g).length && !Object.keys(c).length && !board.querySelector(".dune-glass, .dune-cracked")) return;
    for (const poly of board.querySelectorAll("polygon.hex")) {
      if (poly.dataset.q == null) continue;
      const h = { q: Number(poly.dataset.q), r: Number(poly.dataset.r) };
      poly.classList.toggle("dune-glass", isGlass(h));
      poly.classList.toggle("dune-cracked", !!c[k(h)] && terrainAt(h) === Terrain.MOUNTAIN);
    }
  }
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    const result = previousRenderBoard.apply(this, arguments);
    try { decorate(); } catch (error) { console.warn("Duneborn board:", error); }
    return result;
  };

  // ---- v0.161 abilities --------------------------------------------------------------------------------
  const adjacentAllies = (u) => state.units.filter((a) => a.alive && a !== u && a.owner === u.owner && distance(a.pos, u.pos) === 1);
  // Hydra Hunter and Sun-Disc: Attack that depends on who stands next to whom.
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    let value = previousAttackValue.apply(this, arguments);
    try {
      if (live() && unit?.alive) {
        if (hasKeyword(unit, "HydraHunter") && adjacentAllies(unit).some((a) => hasKeyword(a, "Heads"))) value += 1;
        if (isSand(unit.pos) && adjacentAllies(unit).some((a) => hasKeyword(a, "SunDisc"))) value += 1;
      }
    } catch (error) { console.warn("Duneborn attack value:", error); }
    return value;
  };
  // Lance: attacking from Sand ignores the defender's Armour (not the attacker's own, on retaliation).
  let lanceTarget = null;
  const previousArmour = armourReduction;
  armourReduction = function (defender) {
    if (lanceTarget && defender === lanceTarget) return 0;
    return previousArmour.apply(this, arguments);
  };
  const lanceOn = (attacker, target) => !!attacker && hasKeyword(attacker, "Lance") && isSand(attacker.pos) && !!target;
  const sunstrikeOn = (attacker, target) => !!attacker && !!target && hasKeyword(attacker, "Sunstrike") && isSand(target.pos);
  function withAttackMods(attacker, target, fn) {
    const lance = lanceOn(attacker, target), sun = sunstrikeOn(attacker, target);
    const before = lanceTarget;
    if (lance) lanceTarget = target;
    if (sun) attacker.attack += 1;
    try { return fn(); } finally {
      lanceTarget = before;
      if (sun) attacker.attack -= 1;
    }
  }
  const previousAttackUnit161 = attackUnit;
  attackUnit = function (attacker, target) {
    const args = arguments, self = this;
    if (lanceOn(attacker, target)) log(`${attacker.name} charges down the dune: its Lance ignores ${target.name}'s Armour.`);
    if (sunstrikeOn(attacker, target)) log(`${attacker.name}'s Sunstrike: +1 damage to ${target.name} on the Sand.`);
    const result = withAttackMods(attacker, target, () => previousAttackUnit161.apply(self, args));
    try {
      if (attacker?.alive && target && !target.alive && hasKeyword(attacker, "Reburrow") && isSand(attacker.pos) && attacker.surfacedV160) {
        attacker.surfacedV160 = false;
        log(`${attacker.name} sinks back under the Sand (Reburrow).`);
      }
      // Hydra Frenzy: one more attack this turn, after the Heads have had theirs.
      if (attacker?.alive && attacker.frenzyExtraV161 > 0 && attacker.attacksMade > 0
        && (attacker.headsUsedV160 || 0) >= keywordValue(attacker, "Heads", 1)) {
        attacker.frenzyExtraV161 -= 1;
        attacker.attacksMade -= 1;
        if (tuning.freeHeads) attacker.remainingAP += 1;
      }
    } catch (error) { console.warn("Duneborn attacks v0.161:", error); }
    return result;
  };
  if (typeof v065CombatForecast === "function") {
    const previousForecast161 = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      const args = arguments, self = this;
      const f = withAttackMods(attacker, target, () => previousForecast161.apply(self, args));
      // Tyrant: struck back and still standing, it grows a Head and bites the target next to it.
      try {
        const capOf = (u) => (u?.type === "Leader" ? tuning.leaderHeadCap : tuning.headCap), cap = capOf(attacker);
        const hit = (Number(f?.damage) || 0) + (Number(f?.lastWishToTarget) || 0) + (Number(f?.blow) || 0);
        if (f && attacker && hasKeyword(attacker, "Tyrant") && !f.targetDies && !f.attackerDies && f.attackerDamageTaken > 0
          && keywordValue(attacker, "Heads", 0) < cap && distance(attacker.pos, target.pos) === 1) {
          f.damage = (Number(f.damage) || 0) + 1;
          if (hit + 1 >= target.health) f.targetDies = true;
        }
        // Struck and still standing, a Tyrant grows a Head and bites an attacker next to it (v0.193).
        const windworn = hasKeyword(attacker, "Windworn") && isSand(attacker.pos);
        if (f && target && hasKeyword(target, "Tyrant") && !f.targetDies && f.damage > 0 && keywordValue(target, "Heads", 0) < capOf(target)
          && distance(attacker.pos, target.pos) === 1 && !windworn && !mirageReady(attacker)) {
          f.thorns = (Number(f.thorns) || 0) + 1;
          f.attackerDamageTaken = (Number(f.attackerDamageTaken) || 0) + 1;
          if (attacker.health <= f.attackerDamageTaken) f.attackerDies = true;
        }
      } catch {}
      return f;
    };
  }
  // Windworn and Tyrant: damage.
  const previousDealDamage161 = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    const args = [...arguments];
    if (live() && target?.alive && amount > 0 && hasKeyword(target, "Windworn") && isSand(target.pos)) {
      args[2] = amount - 1;
      log(`${target.name} is Windworn: 1 less damage on the Sand.`);
      if (args[2] <= 0) return false;
    }
    const heads = target && hasKeyword(target, "Tyrant") ? keywordValue(target, "Heads", 0) : null;
    const result = previousDealDamage161.apply(this, args);
    try {
      if (heads != null && target.alive && target.health > 0 && keywordValue(target, "Heads", 0) > heads) {
        const near = foesOf(target.owner).filter((e) => distance(e.pos, target.pos) === 1);
        if (near.length) log(`${target.name} roars with its new Head (Tyrant).`);
        for (const e of near) if (e.alive) dealDamage(target, e, 1, "Tyrant damage");
      }
    } catch (error) { console.warn("Duneborn Tyrant:", error); }
    return result;
  };
  // Deathsand: the Tomb Keeper's tile and its neighbours become Sand when it dies.
  const previousCleanup = cleanupDead;
  cleanupDead = function () {
    const watching = live() ? state.units.filter((u) => u.alive && hasKeyword(u, "Deathsand")) : [];
    const result = previousCleanup.apply(this, arguments);
    try {
      for (const u of watching) {
        if (u.alive || u.deathsandDoneV161) continue;
        u.deathsandDoneV161 = true;
        const n = [u.pos, ...neighbors(u.pos)].filter((h) => makeSand(h) === true).length;
        log(`${u.name}'s Deathsand: ${n} tile${n === 1 ? "" : "s"} turn to Sand.`);
      }
    } catch (error) { console.warn("Duneborn Deathsand:", error); }
    return result;
  };
  // Start of turn: Sand-Mend and Quicksand.
  const previousStartTurn161 = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn161.apply(this, arguments);
    try {
      if (!live()) return result;
      for (const p of state.units.filter((u) => u.alive && u.owner === playerId && hasKeyword(u, "SandMend") && isSand(u.pos))) {
        const hurt = adjacentAllies(p).filter((a) => isDuneborn(a) && a.health < a.maxHealth).sort((a, b) => (a.health - a.maxHealth) - (b.health - b.maxHealth))[0];
        if (hurt) { log(`${p.name}'s Sand-Mend:`); healUnit(hurt, 1); }
      }
      const lurkers = state.units.filter((u) => u.alive && isFoe(u.owner, playerId) && hasKeyword(u, "Quicksand"));
      for (const v of state.units.filter((u) => u.alive && u.owner === playerId && isSand(u.pos))) {
        if (lurkers.some((l) => distance(l.pos, v.pos) === 1) && !v.statuses?.Root) {
          applyStatus(v, "Root", 0, 1);
          log(`${v.name} sinks into the quicksand (Rooted).`);
        }
      }
      for (const u of state.units) if (u.frenzyV161) { u.attack -= u.frenzyV161; u.frenzyV161 = 0; u.frenzyExtraV161 = 0; }
    } catch (error) { console.warn("Duneborn start of turn v0.161:", error); }
    return result;
  };
  // On play: Twin, Caravan Master, Glass Gaze, Upheaval.
  const previousPlayUnit161 = playUnitCardAt;
  playUnitCardAt = function () {
    const before = state.units.length;
    const result = previousPlayUnit161.apply(this, arguments);
    try {
      const unit = state.units.length > before ? state.units[before] : null;
      if (unit?.alive && db[unit.cardId]?.faction === F) {
        if (hasKeyword(unit, "Twin")) spawnToken("dune_heat_shade", unit.owner, unit.pos, `${unit.name}'s Twin`);
        if (db[unit.cardId]?.drawRule === "caravanMaster") {
          const n = Math.min(2, neighbors(unit.pos).filter(isSand).length);
          for (let i = 0; i < n; i++) drawCard(unit.owner);
          log(`${unit.name} trades for ${n} card${n === 1 ? "" : "s"} (${n} Sand tile${n === 1 ? "" : "s"} next to it).`);
        }
        if (hasKeyword(unit, "GlassGaze")) {
          const fused = foesOf(unit.owner).filter((e) => distance(e.pos, unit.pos) === 1 && isSand(e.pos));
          for (const e of fused) fuseUnder(e, unit.owner, `${unit.name}'s Glass Gaze`);
          log(fused.length ? `${unit.name}'s Glass Gaze fuses the Sand under ${fused.map((e) => e.name).join(", ")} into Glass.` : `${unit.name}: no enemy next to it stands on Sand, so nothing turns to Glass.`);
        }
        if (hasKeyword(unit, "Upheaval")) {
          const n = [unit.pos, ...neighbors(unit.pos)].filter((h) => makeSand(h) === true).length;
          log(`${unit.name}'s Upheaval: ${n} tile${n === 1 ? "" : "s"} turn to Sand.`);
        }
      }
    } catch (error) { console.warn("Duneborn on play v0.161:", error); }
    return result;
  };
  // Hydra Frenzy may only target a Unit with Heads; the Clutch only your Leader.
  const previousSpellTargets161 = legalSpellTargets;
  legalSpellTargets = function (cardId) {
    const list = previousSpellTargets161.apply(this, arguments);
    const card = db[cardId];
    if (card?.needsHeadsV161) return (list || []).filter((u) => hasKeyword(u, "Heads"));
    if (card?.leaderOnlyV161) return (list || []).filter((u) => u.type === "Leader");
    return list;
  };
  // Spells.
  const previousResolve161 = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    const kind = effect?.kind || "";
    const mine = ["dune_wind", "dune_haze", "dune_frenzy", "dune_cache", "dune_clutch", "dune_sunfall"];
    if (!mine.includes(kind)) return previousResolve161.apply(this, arguments);
    const owner = state.activePlayer;
    const amount = Number(effect.amount || 0), bonus = Number(effect.bonus || 0);
    if (kind === "dune_wind") {
      const cells = mainBoardCells();
      const sandBefore = cells.filter(isSand).length, crackedBefore = Object.keys(cracked()).length;
      const had = target && Object.prototype.hasOwnProperty.call(target.keywords || {}, "Erode");
      if (target && !had) target.keywords = { ...(target.keywords || {}), Erode: 1 };
      try { erodeFor(owner); } finally { if (target && !had) { const kw = { ...target.keywords }; delete kw.Erode; target.keywords = kw; } }
      const changed = (cells.filter(isSand).length - sandBefore) + Math.max(0, Object.keys(cracked()).length - crackedBefore);
      log(`${card.name}: ${changed} tile${changed === 1 ? "" : "s"} changed.`);
      if (changed >= 3) drawCard(owner);
    } else if (kind === "dune_haze") {
      const veiled = state.units.filter((u) => u.alive && u.owner === owner && isSand(u.pos));
      for (const u of veiled) { u.mirageVeilV160 = true; u.mirageFromV199 = card.name; }
      log(`${card.name}: ${veiled.length ? veiled.map((u) => u.name).join(", ") : "nobody"} shimmer${veiled.length === 1 ? "s" : ""} in the heat.`);
    } else if (kind === "dune_frenzy") {
      target.attack += amount;
      target.frenzyV161 = (target.frenzyV161 || 0) + amount;
      target.frenzyExtraV161 = (target.frenzyExtraV161 || 0) + 1;
      log(`${target.name} goes into a frenzy: +${amount} Attack and one more attack this turn.`);
    } else if (kind === "dune_cache") {
      for (let i = 0; i < amount; i++) drawCard(owner);
      if (target && makeSand(target.pos) === true) log(`${card.name}: (${target.pos.q},${target.pos.r}) turns to Sand.`);
    } else if (kind === "dune_clutch") {
      const n = isSand(target.pos) ? bonus : amount;
      for (let i = 0; i < n; i++) spawnToken("dune_hydra_hatchling", owner, target.pos, card.name);
    } else if (kind === "dune_sunfall") {
      if (isGlass(target.pos) || target.statuses?.Fused) {
        if (target.type === "Leader") dealDamage(null, target, bonus, `${card.name} damage`);
        else { target.health = 0; log(`${card.name}: ${target.name} burns away on the Glass.`); }
      } else dealDamage(null, target, amount, `${card.name} damage`);
    }
    cleanupDead();
    return undefined;
  };
  // Tile spells: Glassfire and Drought.
  const TILE_161 = ["dune_glassfire", "dune_drought"];
  const isTile161 = (card) => card?.type === "Spell" && card.target === "tile" && normalizedSpellEffects(card).some((e) => TILE_161.includes(e.kind));
  const previousResolveTile161 = resolveTileSpell;
  resolveTileSpell = function (card, tile) {
    if (!isTile161(card)) return previousResolveTile161.apply(this, arguments);
    const owner = state.activePlayer;
    for (const effect of normalizedSpellEffects(card)) {
      if (effect.kind === "dune_glassfire") {
        const u = unitOn(tile);
        if (u && isFoe(u.owner, owner)) {
          dealDamage(null, u, Number(effect.amount || 2), `${card.name} damage`);
          if (u.alive && u.health > 0) fuseUnder(u, owner, card.name);
        } else if (!u) {
          placeTrap(owner, tile, card.name);
        } else {
          glass()[k(tile)] = { until: roundFor(owner), by: owner };
          log(`${card.name}: the Sand at (${tile.q},${tile.r}) fuses into Glass.`);
        }
      } else if (effect.kind === "dune_drought") {
        const wet = allCells().filter((h) => distance(h, tile) <= Number(effect.radius || 2) && (terrainAt(h) === Terrain.WATER || terrainAt(h) === Terrain.FLOOD));
        const hit = foesOf(owner).filter((u) => wet.some((h) => sameHex(h, u.pos)));
        const n = wet.filter((h) => makeSand(h) === true).length;
        log(`${card.name}: ${n} Water tile${n === 1 ? "" : "s"} dry to Sand.`);
        for (const u of hit) dealDamage(null, u, Number(effect.amount || 2), `${card.name} damage`);
      }
    }
    cleanupDead();
  };
  const previousTargetsTiles161 = spellTargetsTiles;
  spellTargetsTiles = function (card) { return isTile161(card) || previousTargetsTiles161.apply(this, arguments); };
  const previousLegalTiles161 = legalSpellTargetTiles;
  legalSpellTargetTiles = function (cardId, owner, source) {
    const card = db[cardId];
    if (!isTile161(card) || !source) return previousLegalTiles161.apply(this, arguments);
    const range = spellRangeFor(card, source);
    const glassfire = normalizedSpellEffects(card).some((e) => e.kind === "dune_glassfire");
    return allCells().filter((h) => distance(source.pos, h) <= range && canBeSand(h) && (!glassfire || (isSand(h) && !isGlass(h) && !glass()[k(h)]?.trap)));
  };

  // ---- v0.193 abilities ------------------------------------------------------------------------------
  // The forecast: what a Hydra hit by these blows heals back by growing Heads, and whether it lives.
  function growsBack(u, blows) {
    let hp = u.health, max = u.maxHealth, heads = keywordValue(u, "Heads", 1), healed = 0;
    const cap = u.type === "Leader" ? tuning.leaderHeadCap : tuning.headCap;
    for (const b of blows) {
      if (!(b > 0)) continue;
      hp -= b;
      if (hp <= 0) return { healed, dies: true };
      if (heads < cap) { heads += 1; max += tuning.headHealth; const n = Math.min(max, hp + tuning.headHeal); healed += n - hp; hp = n; }
    }
    return { healed, dies: false };
  }
  if (typeof v065CombatForecast === "function") {
    const previousForecast193 = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      const f = previousForecast193.apply(this, arguments);
      try {
        if (f && target && hasKeyword(target, "Heads") && !f.targetDies && !mirageReady(target)) f.targetHeals = growsBack(target, [f.damage]).healed;
        if (f && attacker && hasKeyword(attacker, "Heads") && f.attackerDamageTaken > 0) {
          const g = growsBack(attacker, [f.thorns, f.retaliation, f.lastWishToAttacker]);
          f.attackerHeals = g.healed; f.attackerDies = g.dies;
        }
      } catch {}
      return f;
    };
  }
  // Sandswift and Charm: 1 more AP at the start of the turn.
  const previousStartTurn193 = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn193.apply(this, arguments);
    try {
      if (!live()) return result;
      const mine = state.units.filter((u) => u.alive && u.owner === playerId && !u.statuses?.Stun);
      const swift = mine.filter((u) => hasKeyword(u, "Sandswift") && isSand(u.pos));
      const charmed = mine.filter((u) => hasKeyword(u, "Heads") && adjacentAllies(u).some((a) => hasKeyword(a, "Charm")));
      for (const u of swift) u.remainingAP += 1;
      for (const u of charmed) u.remainingAP += 1;
      if (swift.length) log(`Sandswift: ${swift.map((u) => u.name).join(", ")} ${swift.length === 1 ? "has" : "have"} 1 more AP on the Sand.`);
      if (charmed.length) log(`Charm: ${charmed.map((u) => u.name).join(", ")} ${charmed.length === 1 ? "has" : "have"} 1 more AP.`);
    } catch (error) { console.warn("Duneborn start of turn v0.193:", error); }
    return result;
  };
  // Furrow: the tile it left turns to Sand.
  const previousMoveUnit193 = moveUnit;
  moveUnit = function (unit) {
    const from = unit?.pos ? { ...unit.pos } : null;
    const result = previousMoveUnit193.apply(this, arguments);
    try {
      if (live() && from && hasKeyword(unit, "Furrow") && !sameHex(from, unit.pos) && makeSand(from) === true) log(`${unit.name}'s Furrow: (${from.q},${from.r}) turns to Sand.`);
    } catch (error) { console.warn("Duneborn Furrow:", error); }
    return result;
  };
  // Broodburst: 2 Hatchlings hatch where it fell.
  const previousCleanup193 = cleanupDead;
  cleanupDead = function () {
    const watching = live() ? state.units.filter((u) => u.alive && hasKeyword(u, "Broodburst")) : [];
    const result = previousCleanup193.apply(this, arguments);
    try {
      for (const u of watching) {
        if (u.alive || u.broodburstDoneV193) continue;
        u.broodburstDoneV193 = true;
        const card = db.dune_hydra_hatchling;
        let n = 2;
        if (card && isPlayableCell(u.pos) && !unitOn(u.pos)) {
          const young = makeUnitFromCard(card, u.owner, { ...u.pos });
          young.cardId = "dune_hydra_hatchling";
          state.units.push(young);
          log(`${u.name}'s Broodburst: ${card.name} hatches at (${u.pos.q},${u.pos.r}).`);
          n -= 1;
        }
        while (n-- > 0) spawnToken("dune_hydra_hatchling", u.owner, u.pos, `${u.name}'s Broodburst`);
      }
    } catch (error) { console.warn("Duneborn Broodburst:", error); }
    return result;
  };
  // Every Mouth Open.
  const mostHeads = (seat) => Math.max(0, ...state.units.filter((u) => u.alive && u.owner === seat && hasKeyword(u, "Heads")).map((u) => keywordValue(u, "Heads", 1)));
  const previousResolve193 = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    if (effect?.kind !== "dune_mouths") return previousResolve193.apply(this, arguments);
    const amount = Math.min(Number(effect.bonus || 5), Number(effect.amount || 3) + Math.max(0, mostHeads(state.activePlayer) - 1));
    dealDamage(null, target, amount, `${card.name} damage`);
    cleanupDead();
    return undefined;
  };

  // ---- faction data, archetypes, draft, sim ---------------------------------------------------------
  if (window.FACTION_DB && !window.FACTION_DB[F]) window.FACTION_DB[F] = { id: F, emblem: "ᛞ", colour: "#e8b85c", theme: "sand, erosion, Burrow, Hydras, sun and Glass" };
  if (window.CornLeaders?.ARCHETYPES) {
    window.CornLeaders.ARCHETYPES[F] = {
      hydra: { name: "Hydra", leader: "dune_sehkara", text: "Hydras that grow a Head with every hit they survive, and wyrms that hide under the Sand." },
      sun: { name: "Sun", leader: "dune_yusef", text: "Turn the board to Sand, then burn it: Glass, Sun-Scorch and Mirages." }
    };
  }
  if (window.CornDraft?.CORE) {
    window.CornDraft.CORE[F] = ["dune_skitter", "dune_skitter", "dune_hydra_hatchling", "dune_scout", "dune_sand_wurmling", "dune_strider",
      "dune_twin_hydra", "dune_warden", "dune_desertify", "dune_swallowing_sands"];
  }
  if (Array.isArray(window.CornSim?.FACTIONS) && !window.CornSim.FACTIONS.includes(F)) window.CornSim.FACTIONS.push(F);

  // ---- decks --------------------------------------------------------------------------------------------
  const x = (n, id) => Array(n).fill(`dune_${id}`);
  const DECKS = {
    // v0.193: rebuilt round Hydras that arrive (ranged, Sandswift) after the old list lost 19 of 20 test games.
    dune_sehkara: [
      ...x(2, "hydra_hatchling"), ...x(2, "skitter"), ...x(2, "sidewinder"), ...x(2, "twin_hydra"), ...x(2, "egg_laden_hydra"),
      ...x(2, "salt_witch"), ...x(2, "spitting_hydra"), ...x(2, "seer"), ...x(2, "sand_hydra"), ...x(2, "stampeding_hydra"),
      ...x(2, "three_hydra"), ...x(2, "burrowing_wyrm"),
      ...x(2, "desertify"), ...x(2, "shifting_dunes"), ...x(2, "swallowing_sands"), ...x(2, "every_mouth_open"), ...x(2, "hydra_queens_clutch"),
      ...x(2, "entomb"), ...x(2, "scarab_amulet"),
      ...x(1, "hydra_charmer"), ...x(1, "furrow_wyrm"), ...x(1, "scout"), ...x(1, "caravan_trader"), ...x(1, "caravan_master"),
      ...x(1, "hydra_broodmother"), ...x(1, "hydra_tyrant"), ...x(1, "elder_sand_wyrm"), ...x(1, "read_the_dunes"), ...x(1, "fanged_bridle"),
      ...x(1, "great_sandstorm"), ...x(1, "the_desert_reclaims")
    ],
    dune_yusef: [
      ...x(2, "skitter"), ...x(2, "scout"), ...x(2, "dust_devil"), ...x(2, "mirage_dancer"), ...x(2, "caravan_trader"),
      ...x(2, "salt_witch"), ...x(2, "glasswright"), ...x(2, "sunpriest"), ...x(2, "lancer"), ...x(2, "seer"),
      ...x(2, "wind_carved_sentinel"), ...x(2, "desertify"), ...x(2, "shifting_dunes"), ...x(2, "read_the_dunes"), ...x(2, "glassfire"),
      ...x(2, "sun_scorch"), ...x(2, "sunfall"),
      ...x(1, "salt_flats_nomad"), ...x(1, "mirage_twins"), ...x(1, "mirage_assassin"), ...x(1, "caravan_master"), ...x(1, "glass_golem"),
      ...x(1, "colossus"), ...x(1, "wind_erosion"), ...x(1, "mirage_veil"), ...x(1, "heat_haze"), ...x(1, "drought"),
      ...x(1, "sandstorm"), ...x(1, "oasis_lost"), ...x(1, "waterskin"), ...x(1, "sun_disc_standard"),
      ...x(1, "great_sandstorm"), ...x(1, "the_desert_reclaims")
    ]
  };
  for (const [leaderId, cardIds] of Object.entries(DECKS)) {
    const leader = window.LEADER_DB[leaderId];
    const valid = cardIds.filter((id) => db[id]);
    const id = `leader_${leaderId}`;
    window.DECK_DB[id] = {
      id, name: `${leader.name.split(",")[0]} deck`, faction: F, leader: leaderId, targetSize: valid.length,
      cardIds: valid, leaderDeck: true, notes: `Built around ${leader.name}: ${leader.text}`
    };
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[leaderId] = valid;
  }
  window.DECK_DB.duneborn_starter = {
    id: "duneborn_starter", name: "Duneborn Starter Deck", faction: F, targetSize: 30, locked: true,
    description: "Turn the board to Sand, hide under it, and let the Hydras grow.",
    cardIds: [
      ...x(2, "skitter"), ...x(1, "mirage_dancer"), ...x(2, "hydra_hatchling"), ...x(2, "scout"), ...x(2, "strider"), ...x(2, "sand_wurmling"),
      ...x(2, "twin_hydra"), ...x(2, "warden"), ...x(2, "salt_witch"), ...x(2, "desertify"), ...x(2, "swallowing_sands"),
      ...x(2, "shifting_dunes"), ...x(1, "three_hydra"), ...x(1, "burrowing_wyrm"), ...x(1, "sun_scorch"), ...x(2, "oasis_lost"), ...x(2, "read_the_dunes")
    ]
  };

  // ---- setup screens -------------------------------------------------------------------------------------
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
  if (typeof v066KnownFaction === "function") {
    const previousKnown = v066KnownFaction;
    v066KnownFaction = function (faction) { return faction === F || previousKnown.apply(this, arguments); };
  }
  if (typeof MS_DEFAULT_FACTIONS === "object" && MS_DEFAULT_FACTIONS) MS_DEFAULT_FACTIONS.P6 = F;

  // ---- Playtest Bot (classic) -----------------------------------------------------------------------------
  if (typeof v058CardPriority === "function") {
    const previousPriority = v058CardPriority;
    v058CardPriority = function (card) {
      const base = previousPriority.apply(this, arguments);
      if (card?.faction !== F || !live()) return base;
      if (card.finisherV160) return finisherBlocker(card) ? -9999 : base + 40;
      if (isDuneTile(card)) return base + 6;
      return base;
    };
  }

  // ---- starting Sand (v0.189.7, user approved 24 Dec 2026 after a 31-game paired test: 28% -> 47%) ----
  // A Duneborn player starts with tuning.startSand (3) tiles of Sand, so their Sand cards work from turn 1.
  // v0.193: and the tile under their Leader. The 3 go on the main board just in front of the zone:
  // the empty non-Mountain tiles touching it, nearest that seat's Leader first.
  function seedStartSand(count) {
    for (const seat of ["P1", "P2"]) {
      if (factionOf(seat) !== F) continue;
      const leader = state.units.find((u) => u.alive && u.owner === seat && u.type === "Leader");
      const front = mainBoardCells().filter((h) => !isSand(h) && terrainAt(h) !== Terrain.MOUNTAIN && !unitOn(h)
        && neighbors(h).some((n) => isPlayerZone(n, seat)));
      const ring2 = mainBoardCells().filter((h) => !isSand(h) && terrainAt(h) !== Terrain.MOUNTAIN && !unitOn(h) && !front.some((f) => sameHex(f, h))
        && neighbors(h).some((n) => front.some((f) => sameHex(f, n))));
      const near = (a, b) => (leader ? distance(a, leader.pos) - distance(b, leader.pos) : 0) || a.q - b.q || a.r - b.r;
      const picks = [...front.sort(near), ...ring2.sort(near)].slice(0, count);
      for (const h of picks) makeSand(h);
      if (leader) makeSand(leader.pos);
      if (picks.length) log(`The Duneborn bring the desert: ${picks.length} tiles in front of ${seat}'s zone and the one under ${leader?.name || "their Leader"} start as Sand.`);
    }
  }
  if (typeof startConfiguredMatch === "function") {
    const previousStartMatch = startConfiguredMatch;
    startConfiguredMatch = function () {
      const result = previousStartMatch.apply(this, arguments);
      try { if (tuning.startSand > 0 && live()) { seedStartSand(tuning.startSand); if (typeof render === "function") render(); } }
      catch (error) { console.warn("Duneborn start Sand:", error); }
      return result;
    };
  }
  tuning.startSand = 3;


  // ---- v0.192 Glass Traps and Fused ------------------------------------------------------------
  // Glass marks and pins instead of burning. A hidden Glass Trap is a glass() entry with trap: true:
  // only its maker sees it; an enemy that steps on it sets it off. Online, the server strips other
  // players' traps from each player's copy (server/hidden-cards.js) and sets them off itself.
  const SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
  // The round in which `owner`'s next turn falls, for "until the end of its maker's next turn".
  function roundFor(owner) {
    const mine = SEATS.indexOf(owner), now = SEATS.indexOf(state.activePlayer);
    return mine > now ? state.turnNumber : state.turnNumber + 1;
  }
  const trialHides = (g) => window.CORN_TRIAL_RUN && g && g.by !== state.activePlayer; // the bot can't see the other side's traps
  function trapAt(h) {
    const g = state.glassV160?.[k(h)];
    return g && g.trap && isSand(h) && !trialHides(g) ? g : null;
  }
  function fuseUnit(u, by, why) {
    if (!u?.alive) return;
    u.statuses = u.statuses || {};
    u.statuses.Fused = { name: "Fused", value: 0, duration: null, byV192: by, endsV192: state.activePlayer === by ? 2 : 1 };
    log(`${why}: ${u.name} is Fused in Glass (can't move; +${tuning.fusedBonus} damage from attacks and Spells until the end of ${by}'s next turn).`);
  }
  // The tile under an enemy fuses into visible Glass and the enemy is Fused.
  function fuseUnder(u, by, why) {
    glass()[k(u.pos)] = { until: roundFor(by), by };
    log(`${why}: the Sand under ${u.name} at (${u.pos.q},${u.pos.r}) fuses into Glass.`);
    fuseUnit(u, by, why);
  }
  function trapsOf(owner) {
    return Object.entries(glass()).filter(([, g]) => g.trap && g.by === owner).sort((a, b) => (a[1].placed || 0) - (b[1].placed || 0));
  }
  function placeTrap(owner, h, why) {
    if (!isSand(h) && makeSand(h) !== true) return false;
    const mine = trapsOf(owner);
    while (mine.length >= tuning.trapCap) delete glass()[mine.shift()[0]];
    state.trapSeqV192 = (state.trapSeqV192 || 0) + 1;
    glass()[k(h)] = { trap: true, by: owner, until: 1e9, placed: state.trapSeqV192 };
    log(`${why}: a Glass Trap is hidden in the Sand.`); // no tile: the log is shared with the other players
    return true;
  }
  // Hide a trap on an empty tile within reach, as close to the nearest enemy as possible.
  function hideTrap(owner, from, reach, why) {
    const foes = foesOf(owner);
    const near = (h) => foes.length ? Math.min(...foes.map((f) => distance(f.pos, h))) : 99;
    const spots = allCells().filter((h) => distance(h, from) <= reach && isMainBoard(h) && !inZone(h) && !unitOn(h) && !glass()[k(h)] && isSand(h))
      .sort((a, b) => near(a) - near(b) || a.q - b.q || a.r - b.r);
    for (const h of spots) if (placeTrap(owner, h, why)) return true;
    return false;
  }
  function springTrap(u, h, g) {
    glass()[k(h)] = { until: roundFor(g.by), by: g.by };
    log(`${u.name} steps on a hidden Glass Trap at (${h.q},${h.r}): it shatters.`);
    dealDamage(null, u, tuning.trapDamage, "Glass Trap damage");
    if (u.alive && u.health > 0) { u.remainingAP = 0; fuseUnit(u, g.by, "Glass Trap"); }
    cleanupDead();
  }
  function shatterTraps(tiles, caster, why) {
    for (const h of tiles) {
      const g = trapAt(h);
      if (!g || !isFoe(g.by, caster)) continue;
      delete glass()[k(h)];
      log(`${why} shatters a hidden Glass Trap at (${h.q},${h.r}).`);
    }
  }
  const onlineSession = () => { try { const o = window.CornOnline?.session; return o?.active ? o : null; } catch { return null; } };

  // v0.199.1 (user): visible Glass also Fuses an enemy that walks onto it, not only the one it was made
  // under. Flyers pass over it, as they pass over traps. It keeps its AP, so it can still attack.
  function glassFuses(u, h) {
    return !!u && isGlass(h) && isFoe(state.glassV160[k(h)].by, u.owner) && !hasKeyword(u, "Flying");
  }

  // Fused: can't move.
  const previousLegalMoves192 = legalMoves;
  legalMoves = function (unit) {
    if (unit?.statuses?.Fused) return [];
    return previousLegalMoves192.apply(this, arguments);
  };
  // Fused: +1 damage from attacks and Spells (not from upkeep, Flame or the trap itself).
  const previousDealDamage192 = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    if (live() && target?.statuses?.Fused && amount > 0 && !(source && source.owner === target.owner)
      && !/upkeep|Flame|Glass Trap/i.test(String(sourceText || ""))) {
      return previousDealDamage192.call(this, source, target, amount + tuning.fusedBonus, `${sourceText} (+${tuning.fusedBonus} Fused)`);
    }
    return previousDealDamage192.apply(this, arguments);
  };
  // Fused ends at the end of its maker's next turn.
  const previousEndTurn192 = endTurn;
  endTurn = function () {
    try {
      if (live() && !state.winner) {
        for (const u of state.units) {
          const f = u.alive && u.statuses?.Fused;
          if (!f || f.byV192 !== state.activePlayer) continue;
          f.endsV192 = (Number(f.endsV192) || 1) - 1;
          if (f.endsV192 <= 0) { delete u.statuses.Fused; log(`${u.name} is no longer Fused.`); }
        }
      }
    } catch (error) { console.warn("Duneborn Fused:", error); }
    return previousEndTurn192.apply(this, arguments);
  };
  // Stepping on a hidden trap (flyers pass over). Online, the step is also noted for the server,
  // which sets off traps this browser was not allowed to see.
  function landed(unit) { // v0.201.0: also for a Unit played onto Sand away from its zone (Tunnel)
    try {
      if (live() && unit?.alive) {
        if (onlineSession() && !window.CORN_TRIAL_RUN) (state.stepsV192 = state.stepsV192 || []).push({ id: unit.id, q: unit.pos.q, r: unit.pos.r });
        const g = trapAt(unit.pos);
        if (g && isFoe(g.by, unit.owner) && !hasKeyword(unit, "Flying")) springTrap(unit, { ...unit.pos }, g);
        else if (!g && glassFuses(unit, unit.pos)) fuseUnit(unit, state.glassV160[k(unit.pos)].by, "Glass"); // v0.199.1
      }
    } catch (error) { console.warn("Duneborn Glass Trap:", error); }
  }
  const previousMoveUnit192 = moveUnit;
  moveUnit = function (unit, dest) {
    const result = previousMoveUnit192.apply(this, arguments);
    landed(unit);
    return result;
  };
  // A Spell that hits a tile shatters a hidden trap there (harmlessly).
  const spellRadius = (card) => Math.max(0, ...normalizedSpellEffects(card).map((e) => Number(e.radius || 0)));
  const tilesNear = (c, r) => allCells().filter((h) => distance(h, c) <= r);
  function noteSpell(tiles, caster) {
    if (onlineSession() && !window.CORN_TRIAL_RUN) (state.spellHitsV192 = state.spellHitsV192 || []).push(...tiles.map((h) => ({ q: h.q, r: h.r, by: caster })));
  }
  const previousResolveSpell192 = resolveSpell;
  resolveSpell = function (card, target) {
    try {
      const at = target?.pos || (target && Number.isFinite(target.q) ? target : null);
      if (live() && at) { const tiles = tilesNear(at, spellRadius(card)); shatterTraps(tiles, state.activePlayer, card?.name || "A Spell"); noteSpell(tiles, state.activePlayer); }
    } catch (error) { console.warn("Duneborn trap shatter:", error); }
    return previousResolveSpell192.apply(this, arguments);
  };
  const previousResolveTile192 = resolveTileSpell;
  resolveTileSpell = function (card, tile) {
    try {
      if (live() && tile) { const tiles = tilesNear(tile, spellRadius(card)); shatterTraps(tiles, state.activePlayer, card?.name || "A Spell"); noteSpell(tiles, state.activePlayer); }
    } catch (error) { console.warn("Duneborn trap shatter:", error); }
    return previousResolveTile192.apply(this, arguments);
  };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Fused = KEYWORDS.Fused[1];

  // Who is looking at this screen: online, your seat; against the bot, the human seat; otherwise the player to move.
  function viewerSeat() {
    const o = onlineSession();
    if (o) return o.assignedPlayer;
    try { const bots = typeof v058BotSeats === "function" ? v058BotSeats() : []; if (bots.length) return SEATS.find((p) => state.players?.[p] && !bots.includes(p)) || state.activePlayer; } catch {}
    return state.activePlayer;
  }
  // The board: visible Glass gets a glassy sheen and cracks; your own hidden traps a faint shimmer.
  function registerGlassTiles() {
    const tl = window.CornTileLanguage;
    if (!tl?.defineEffect) return false;
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const [a, v] of Object.entries(attrs)) n.setAttribute(a, v); parent.appendChild(n); return n; };
    const hexPts = (c, f) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); const size = 36 * f; return `${(c.x + size * Math.cos(a)).toFixed(1)},${(c.y + size * Math.sin(a)).toFixed(1)}`; }).join(" ");
    const info = (h) => {
      if (!live()) return null;
      const g = state.glassV160?.[k(h)];
      if (!g || !isSand(h)) return null;
      if (g.trap) return g.by === viewerSeat() ? { trap: true, by: g.by } : null;
      return isGlass(h) ? { trap: false, by: g.by } : null;
    };
    const glassText = (g) => `Glass (made by ${g.by}) until the end of ${g.by}'s next turn. An enemy on it, or one that walks onto it, is Fused: it can't move and takes +1 damage from every attack and Spell. ${g.by}'s enemies can't Burrow here. It is still Sand. Flyers pass over Glass Traps, and a Spell that hits a hidden trap shatters it.`;
    const trapText = () => `Your hidden Glass Trap. Your opponent sees plain Sand. An enemy that steps here takes 1 damage, stops, and is Fused (can't move; +1 damage from attacks and Spells). Flyers pass over it without setting it off, and a Spell that hits this tile shatters it.`;
    tl.defineEffect({
      id: "duneGlass",
      at: info,
      draw(layer, h, angle, g) {
        const c = axialToPixel(h);
        const grp = mk("g", { class: g.trap ? "dg-trap" : "dg-glass", "pointer-events": "none" }, layer);
        mk("title", {}, grp).textContent = g.trap ? trapText() : glassText(g);
        if (g.trap) { mk("polygon", { points: hexPts(c, 0.82), class: "dg-shimmer" }, grp); return; }
        mk("polygon", { points: hexPts(c, 0.97), class: "dg-pane" }, grp);
        const up = mk("g", { transform: `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${(-angle).toFixed(1)})` }, grp);
        mk("path", { d: "M-20 -14 L-4 -26 M-24 2 L6 -24 M-14 18 L20 -12", class: "dg-glint" }, up);
        mk("path", { d: "M-8 4 L2 -2 L10 6 M2 -2 L4 -14 M-8 4 L-16 10", class: "dg-crack" }, up);
      },
      badge: (h, g) => g.trap ? { cls: "glass trap", label: "◇ Trap", title: trapText() } : { cls: "glass", label: "◆ Glass", title: glassText(g) },
      row: (h, g) => g.trap
        ? `<div class="tl-row glass">◇ <b>Your Glass Trap</b> (hidden). An enemy that steps here takes <b>1 damage</b>, stops, and is <b>Fused</b>. Your opponent sees plain Sand. <i>Flyers pass over it; a Spell that hits this tile shatters it.</i></div>`
        : `<div class="tl-row glass">◆ <b>Glass</b> (${g.by}) until the end of ${g.by}'s next turn. An enemy on it, or one that walks onto it, is <b>Fused</b>: it can't move and takes <b>+1 damage</b> from every attack and Spell. ${g.by}'s enemies can't Burrow here. Still Sand for Sand cards. <i>Flyers pass over Glass Traps; a Spell that hits a hidden trap shatters it.</i></div>`
    });
    if (!document.getElementById("dgStyle")) {
      const st = document.createElement("style");
      st.id = "dgStyle";
      st.textContent = `
        @keyframes dgShimmer { 0%, 100% { opacity: .25; } 50% { opacity: .6; } }
        .dg-glass .dg-pane { fill: rgba(205, 240, 255, .42); stroke: #e6fbff; stroke-width: 2.4; filter: drop-shadow(0 0 5px rgba(170, 235, 255, .85)); }
        .dg-glass .dg-glint { fill: none; stroke: rgba(255, 255, 255, .85); stroke-width: 2.2; stroke-linecap: round; }
        .dg-glass .dg-crack { fill: none; stroke: rgba(40, 90, 120, .75); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
        .dg-trap .dg-shimmer { fill: rgba(205, 240, 255, .14); stroke: #bff3ff; stroke-width: 1.6; stroke-dasharray: 4 5; animation: dgShimmer 2.6s ease-in-out infinite; }
        #tlLayer .tl-badge.glass rect { fill: rgba(8, 40, 60, .9); stroke: #bff3ff; stroke-width: 1.4; }
        #tlLayer .tl-badge.glass text { fill: #e6fbff; }
        #tlPanel .tl-row.glass { background: rgba(120, 200, 240, .14); border: 1px solid rgba(190, 240, 255, .45); }
        #boardSvg polygon.hex.dune-glass { fill: inherit; filter: none; }
        @media (prefers-reduced-motion: reduce) { .dg-trap .dg-shimmer { animation: none; } }`;
      document.head.appendChild(st);
    }
    return true;
  }
  if (!registerGlassTiles()) window.addEventListener("load", registerGlassTiles, { once: true });

  window.CornDuneborn = { version: VERSION, ids, leaders: LEADERS.map((l) => l.id), tuning, isSand, isGlass, glassBlocksBurrow, makeSand, trapAt, hideTrap, placeTrap, fuseUnit, viewerSeat, sandShare, erodeFor, mirageOf, glassFuses, landed,
    leaderGlass: { canBeSand, makeSand, fuseUnder, placeTrap, trapsOf, glassAt: (h) => state.glassV160?.[k(h)] || null } };
})();
