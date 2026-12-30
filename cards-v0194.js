// v0.194: every faction to 90 cards (157 new cards), and the 20 abilities they bring.
//
// Each card is built from its faction's own identity (docs/faction_identities.md). Rules live here, card art prompts in
// docs/art_prompts_v0_194.md. The starter decks don't change: the new cards join the draft pool, packs and custom decks.
//
//   Humanum   Banner       Your Units next to it have +1 Attack (once, however many Banners).
//             Pike (X)     An enemy that moves next to it takes X damage.
//             Last Rites (X) When another of your Units dies within 2 of it, heal your Leader X.
//   Nereids   Breaker      Standing on Water or Flood, its attack Pushes an enemy it damages 1 tile.
//             Wake         When it moves, the tile it left becomes Flood.
//             Drown (X)    At the end of your turn, each enemy next to it on Water or Flood takes X damage.
//   Elphin    Wildstrike   +1 Attack while in Forest.
//             Trailbloom   When it moves, the tile it left becomes Forest.
//             Festering    Its attacks deal 1 more damage to Poisoned enemies.
//             Saproot      When it dies, a Sapling (1/2, Taunt) grows on its tile.
//   Daemons   Cinderwake   When it moves, the tile it left is set aflame.
//             Blood Price (X) When played, your Leader takes X damage.
//             Rampage      When its attack destroys a Unit, it gains 1 AP and can attack again (once a turn).
//             Firefed      +1 Attack while on Flame.
//   Sylphs    Slipstream   When it moves, it leaves a Tailwind on the tile it left.
//             Dive         On your turn, +1 Attack while it is 2 or more hexes from where it began the turn.
//             Thermal      If it starts your turn on or next to a Mountain, it has 1 more AP.
//             Charged      Whenever you cast a Spell, +1 Attack this turn.
//   Duneborn  Nest         At the start of your turn, on Sand, a Scarab crawls out next to it (while you have fewer than 2).
//             Entombed     The first time it dies on Sand, it rises there at the start of your next turn with half its Health.
//   Shared    Retinue      When played, the Units the card names join it.
(function () {
  "use strict";

  const addCard = window.CornExpansionCards?.addCard;
  const db = window.CARD_DB;
  if (!addCard || !db || typeof makeUnitFromCard !== "function") return;
  const VERSION = "0.213.0";
  const SAND = Terrain.SAND || "Sand";
  const H = "Humanum", N = "Nereids", E = "Elphin", D = "Daemons", Y = "Sylphs", B = "Duneborn";

  const U = (faction, archetype, id, name, cost, attack, health, keywords, text, flavour, extra = {}) => ({
    id, name, faction, archetype, type: "Unit", cost, attack, health, move: 2, range: keywords.Ranged || 1, keywords, text, flavour, ...extra
  });
  const S = (faction, archetype, id, name, cost, target, effects, text, flavour, extra = {}) => ({
    id, name, faction, archetype, type: "Spell", cost, target, ...(Array.isArray(effects) ? { effects } : { effect: effects }), text, flavour, ...extra
  });
  const A = (faction, archetype, id, name, cost, grants, text, flavour) => ({
    id, name, faction, archetype, type: "Artifact", cost, target: "ally", grants: { attack: 0, health: 0, move: 0, keywords: {}, ...grants }, text, flavour
  });
  const BANNER = "Banner: your Units next to it have +1 Attack.", PIKE = "Pike (1): an enemy that moves next to it takes 1 damage.";
  const BREAKER = "Breaker: on Water or Flood, its attacks Push (1).", WAKE = "Wake: when it moves, the tile it left becomes Flood.";
  const WILD = "Wildstrike: +1 Attack while in Forest.", TRAIL = "Trailbloom: when it moves, the tile it left becomes Forest.";
  const FESTER = "Festering: its attacks deal 1 more damage to Poisoned enemies.", SAP = "Saproot: when it dies, a Sapling (1/2, Taunt) grows on its tile.";
  const CINDER = "Cinderwake: when it moves, the tile it left is set aflame.", RAMPAGE = "Rampage: when its attack destroys a Unit, it gains 1 AP and can attack again (once a turn).";
  const FIREFED = "Firefed: +1 Attack while on Flame.", SLIP = "Slipstream: when it moves, it leaves a Tailwind behind.";
  const DIVE = "Dive: +1 Attack while 2 or more hexes from where it began your turn.", THERMAL = "Thermal: starting your turn on or next to a Mountain, it has 1 more AP.";
  const CHARGED = "Charged: +1 Attack this turn whenever you cast a Spell.";
  const NEST = "Nest: at the start of your turn, on Sand, a Scarab crawls out next to it (while you have fewer than 2).";
  const TOMB = "Entombed: the first time it dies on Sand, it rises there at the start of your next turn with half its Health.";
  const price = (n) => `Blood Price (${n}): when played, your Leader takes ${n} damage.`;

  const CARDS = [
    // ---- Humanum (21): the banner, the pike and the last rites -------------------------------------------------
    U(H, "formation", "humanum_pike_recruit", "Pike Recruit", 1, 1, 2, { Pike: 1 }, PIKE, "They gave him the long end. He is still working out which one that is."),
    U(H, "knights", "humanum_outrider", "Outrider", 2, 2, 2, { Haste: 1 }, "Haste. Move 3.", "First to see the enemy. First to see dinner, too, on a good day.", { move: 3 }),
    U(H, "formation", "humanum_banner_bearer", "Banner Bearer", 2, 1, 4, { Banner: 1 }, BANNER, "He carries no sword. Forty people carry theirs better because of him."),
    U(H, "formation", "humanum_pike_sergeant", "Pike Sergeant", 3, 2, 4, { Pike: 1, Taunt: 1 }, `Taunt. ${PIKE}`, "Hold. Hold. Hold. You see? They always walk onto it."),
    U(H, "healing", "humanum_gravewatch_chaplain", "Gravewatch Chaplain", 3, 2, 4, { LastRites: 1 }, "Last Rites (1): when another of your Units dies within 2 of it, heal your Leader 1.", "He knows every name. He says each one twice: once for them, once for her."),
    U(H, "healing", "humanum_shrine_guardian", "Shrine Guardian", 3, 2, 4, { Shield: 1, SlayerHeal: 2 }, "Shield. Slayer: Heal (2).", "Her order swore to keep one candle lit. It has been lit for six hundred years."),
    U(H, "formation", "humanum_recruiting_officer", "Recruiting Officer", 3, 2, 3, { Retinue: 1 }, "Retinue: when played, a Militia (1/2, Haste) joins it.", "Three meals a day, he says. He has never said which three.", { retinueV194: ["humanum_militia"] }),
    U(H, "archery", "humanum_scorpion_crew", "Scorpion Crew", 3, 3, 3, { Ranged: 2, Pierce: 1 }, "Ranged (2). Pierce (1). Move 1.", "One aims, one loads, one apologises to whoever was standing behind him.", { move: 1 }),
    U(H, "knights", "humanum_halberd_guard", "Halberd Guard", 4, 3, 5, { Pike: 1, Cleave: 1 }, `Cleave. ${PIKE}`, "Eight feet of ash and steel, and he sweeps the barracks with the same grip."),
    U(H, "healing", "humanum_field_surgeon", "Field Surgeon", 4, 2, 5, { Mend: 2 }, "Mend (2).", "Her hands do not shake until the tent is empty."),
    U(H, "archery", "humanum_longbow_captain", "Longbow Captain", 4, 2, 4, { Ranged: 2, Banner: 1 }, `Ranged (2). ${BANNER}`, "She calls the range by eye and has never yet had to correct it."),
    U(H, "archery", "humanum_master_arbalester", "Master Arbalester", 5, 4, 4, { Ranged: 3, Pierce: 1 }, "Ranged (3). Pierce (1).", "He bills by the bolt. He has never sent a second bill."),
    U(H, "knights", "humanum_castellan", "Castellan", 5, 3, 7, { Taunt: 1, Expend: 1, Construct: 1 }, "Taunt. Expend: Construct Encampment.", "Give him a hill and a week. Give him only the week, and he'll bring a hill."),
    U(H, "formation", "humanum_praetorian", "Praetorian", 6, 5, 7, { Shield: 1, Armour: 1, Pike: 1 }, `Shield. Armour (1). ${PIKE}`, "Twelve stand at the emperor's door. Nobody has ever met the eleventh."),
    S(H, "knights", "humanum_mercy_stroke", "Mercy Stroke", 2, "enemy_unit", { kind: "slay_when", when: "weak", amount: 1 }, "Target an enemy Unit. If it has 3 or less Health, destroy it. Otherwise deal 1 damage.", "Quick is the last kindness a soldier owes a soldier."),
    S(H, "formation", "humanum_forced_march", "Forced March", 3, "ally", { kind: "area_ap", amount: 1, radius: 1 }, "Target allied Unit and each of your Units next to it gain 1 AP this turn.", "Twenty miles before breakfast. Breakfast was at the enemy camp."),
    S(H, "healing", "humanum_vigil_of_candles", "Vigil of Candles", 3, "ally", { kind: "heal_all", when: "wounded", amount: 2 }, "Heal (2) each of your wounded Units, and your Leader if wounded.", "One for each of them. Nobody blows theirs out."),
    S(H, "formation", "humanum_shield_wall", "Shield Wall", 4, "ally", { kind: "area_buff", keywords: { Shield: 1 }, health: 1, radius: 1 }, "Target allied Unit and each of your Units next to it gain Shield and +1 Health.", "Your shield is not for you. It is for the man on your left."),
    A(H, "knights", "humanum_war_pike", "War Pike", 2, { attack: 1, keywords: { Pike: 1 } }, "Equipped Unit gains +1 Attack and Pike (1): an enemy that moves next to it takes 1 damage.", "The trick is simple: be at the other end of it."),
    A(H, "healing", "humanum_pilgrims_reliquary", "Pilgrim's Reliquary", 2, { health: 1, keywords: { Mend: 1 } }, "Equipped Unit gains +1 Health and Mend (1).", "A saint's finger bone, or a chicken's. It works either way."),
    A(H, "formation", "humanum_captains_colours", "Captain's Colours", 3, { health: 2, keywords: { Banner: 1 } }, "Equipped Unit gains +2 Health and Banner: your Units next to it have +1 Attack.", "Torn in four battles and mended in four, always by the same three hands."),

    // ---- Nereids (22): wakes, breakers and drowning ----------------------------------------------------------------
    U(N, "tide", "nereid_foam_runner", "Foam Runner", 1, 1, 2, { Waterwalk: 1, Wake: 1 }, `Waterwalk. ${WAKE}`, "Where she has been, the sea now is."),
    U(N, "core", "nereid_pearl_oyster", "Giant Pearl Oyster", 2, 1, 4, { Taunt: 1 }, "Taunt. When this dies, draw 1. Move 1.", "Every pearl begins as an insult it never got over.", { move: 1, drawRule: "death" }),
    U(N, "tide", "nereid_wake_dancer", "Wake Dancer", 2, 2, 3, { Waterwalk: 1, Wake: 1 }, `Waterwalk. ${WAKE}`, "Learn the steps. The floor will come to you."),
    U(N, "tide", "nereid_manta_glider", "Manta Glider", 3, 3, 3, { Waterwalk: 1, Floodwalk: 1, Wake: 1 }, `Waterwalk. Floodwalk. ${WAKE} Move 3.`, "It flies. It simply does so in something thicker.", { move: 3 }),
    U(N, "currents", "nereid_breakwater_guard", "Breakwater Guard", 3, 2, 5, { Waterwalk: 1, Taunt: 1, Breaker: 1 }, `Waterwalk. Taunt. ${BREAKER} Move 1.`, "Waves break on him. So do most other things.", { move: 1 }),
    U(N, "leviathans", "nereid_gulper_eel", "Gulper Eel", 3, 2, 4, { Waterwalk: 1, Drown: 1 }, "Waterwalk. Drown (1): at the end of your turn, each enemy next to it on Water or Flood takes 1 damage.", "Mostly mouth. The rest of it exists to move the mouth about."),
    U(N, "assassins", "nereid_lionfish_duelist", "Lionfish Duelist", 3, 2, 4, { Waterwalk: 1, Poison: 1, Thorns: 1 }, "Waterwalk. Poison (1). Thorns (1).", "He bows before every duel. The spines do the rest."),
    U(N, "core", "nereid_nautilus_sage", "Nautilus Sage", 3, 1, 4, { Waterwalk: 1, Ranged: 2, Conduit: 1 }, "Waterwalk. Ranged (2). Conduit (1).", "He has been solving the same spiral since the first tide. He is close."),
    U(N, "currents", "nereid_surf_breaker", "Surf Breaker", 4, 3, 5, { Waterwalk: 1, Breaker: 1, Tidebound: 1 }, `Waterwalk. Tidebound. ${BREAKER}`, "She counts the waves. The seventh one is hers."),
    U(N, "leviathans", "nereid_coral_golem", "Coral Golem", 4, 3, 6, { Waterwalk: 1, Taunt: 1, Tidemend: 1 }, "Waterwalk. Taunt. Tidemend (1). Move 1.", "Ten thousand small animals, in rare agreement.", { move: 1 }),
    U(N, "currents", "nereid_harpoon_siren", "Harpoon Siren", 4, 3, 3, { Waterwalk: 1, Ranged: 2, Drag: 1 }, "Waterwalk. Ranged (2). Drag.", "Her sisters sing. She finds this quicker."),
    U(N, "assassins", "nereid_trench_witch", "Trench Witch", 5, 3, 4, { Waterwalk: 1, Ranged: 2, Poison: 2 }, "Waterwalk. Ranged (2). Poison (2).", "The only light down there is hers, and you will wish it weren't."),
    U(N, "leviathans", "nereid_drowned_matriarch", "Drowned Matriarch", 5, 3, 7, { Waterwalk: 1, Drown: 2 }, "Waterwalk. Drown (2): at the end of your turn, each enemy next to it on Water or Flood takes 2 damage.", "She took a whole fleet once. She still sets the table for them."),
    U(N, "leviathans", "nereid_barnacled_whale", "Barnacled Whale", 7, 5, 9, { Waterwalk: 1, Taunt: 1, Tidemend: 2, Wake: 1 }, `Waterwalk. Taunt. Tidemend (2). ${WAKE}`, "Three villages are built on it. It has not been told."),
    S(N, "assassins", "nereid_called_back", "Called Back to the Deep", 1, "ally", [{ kind: "recall" }, { kind: "gain_mana", amount: 1 }], "Return target allied Unit to your hand (not your Leader). Gain 1 Mana.", "The sea lends. The sea collects.", { unitOnlyV194: true }),
    S(N, "currents", "nereid_kelp_snare", "Kelp Snare", 2, "enemy", { kind: "damage_status", amount: 1, status: "Root", duration: 1 }, "Deal 1 damage. Root (1).", "It is not holding you. You are simply not leaving."),
    S(N, "tide", "nereid_high_water", "High Water", 2, "ally", [{ kind: "ring", terrain: "flood", radius: 1, self: true }, { kind: "gain_ap", amount: 1 }], "The tile under target allied Unit and each tile next to it become Flood. It gains 1 AP this turn.", "The mark on the harbour wall says 1482. Today it says today."),
    S(N, "leviathans", "nereid_moon_tide", "Moon Tide", 2, "ally", { kind: "heal_all", when: "water", amount: 2 }, "Heal (2) each of your Units on Water or Flood, your Leader included.", "Twice a night she rises for them, and twice she lets them go."),
    S(N, "assassins", "nereid_salt_in_the_wound", "Salt in the Wound", 3, "enemy", { kind: "bounty", amount: 3, draw: 1 }, "Deal 3 damage. If that destroys a Unit, draw 1.", "The ocean has never once been sorry."),
    S(N, "core", "nereid_drowning_season", "Drowning Season", 4, "ally", { kind: "strike_all", when: "water", amount: 2 }, "Deal 2 damage to each enemy on Water or Flood.", "The fishermen know the week. They mend nets, and stay indoors."),
    A(N, "tide", "nereid_tidewoven_mantle", "Tidewoven Mantle", 2, { health: 2, keywords: { Tidemend: 1 } }, "Equipped Unit gains +2 Health and Tidemend (1).", "Woven from nine tides. It never quite dries."),
    A(N, "currents", "nereid_coral_trident", "Coral Trident", 3, { attack: 2, keywords: { Breaker: 1 } }, "Equipped Unit gains +2 Attack and Breaker: on Water or Flood, its attacks Push (1).", "Three points, each making the same one."),

    // ---- Elphin (28): the walking wood --------------------------------------------------------------------------------
    U(E, "grove", "elphin_mossfoot_sprite", "Mossfoot Sprite", 1, 1, 2, { Forestwalk: 1, Trailbloom: 1 }, `Forestwalk. ${TRAIL}`, "It wipes its feet on the way in. That is how the wood spreads."),
    U(E, "ambush", "elphin_thicket_stalker", "Thicket Stalker", 2, 2, 2, { Forestwalk: 1, Wildstrike: 1 }, `Forestwalk. ${WILD}`, "The thicket has one more pair of eyes than it did yesterday."),
    U(E, "grove", "elphin_trailwarden", "Trailwarden", 2, 2, 3, { Forestwalk: 1, Trailbloom: 1 }, `Forestwalk. ${TRAIL}`, "Ask her the way. She'll grow you one."),
    U(E, "venom", "elphin_rotfang_viper", "Rotfang Viper", 2, 2, 3, { Forestwalk: 1, Festering: 1 }, `Forestwalk. ${FESTER}`, "It can smell a wound from three trees away."),
    U(E, "grove", "elphin_acorn_guard", "Acorn Guard", 2, 1, 3, { Taunt: 1, Saproot: 1 }, `Taunt. ${SAP}`, "Small. Round. Immovable, eventually."),
    U(E, "core", "elphin_firefly_keeper", "Firefly Keeper", 2, 1, 2, { Ranged: 2 }, "Ranged (2). When played, Foresight (2): look at the top 2 cards of your deck, put 1 in your hand and the other on the bottom.", "She has named them all. They answer in the dark, one at a time.", { drawRule: "foresight" }),
    U(E, "archery", "elphin_owlfeather_hunter", "Owlfeather Hunter", 3, 2, 3, { Ranged: 2, Forestwalk: 1, Wildstrike: 1 }, `Ranged (2). Forestwalk. ${WILD}`, "Fletched with owl, so you never hear the one you should have ducked."),
    U(E, "archery", "elphin_twin_bow_dancer", "Twin-Bow Dancer", 3, 2, 3, { Ranged: 2 }, "Ranged (2). Move 3.", "Two bows, one breath, and not one foot on the ground.", { move: 3 }),
    U(E, "venom", "elphin_toadstool_brute", "Toadstool Brute", 3, 2, 5, { Taunt: 1, Sporeburst: 1 }, "Taunt. Sporeburst (1).", "Do not hit it. Do not stand near whoever hits it."),
    U(E, "grove", "elphin_thornback_boar", "Thornback Boar", 3, 3, 4, { Thorns: 1 }, "Thorns (1).", "It has met six hunters. It remembers them fondly, and in places."),
    U(E, "ambush", "elphin_deepwood_dryad", "Deepwood Dryad", 4, 3, 4, { Forestwalk: 1, Verdant: 2, Rootgate: 1 }, "Forestwalk. Verdant (2). Rootgate: may be played on any empty Forest tile within 2 of your Units.", "You walked past her twice. She let you, the first time."),
    U(E, "venom", "elphin_plaguebow_ranger", "Plaguebow Ranger", 4, 3, 4, { Ranged: 2, Festering: 1 }, `Ranged (2). ${FESTER}`, "The first arrow is a question. The second already knows the answer."),
    U(E, "grove", "elphin_hollow_oak", "Hollow Oak", 4, 2, 7, { Taunt: 1, Saproot: 1 }, `Taunt. ${SAP} Move 1.`, "There is a door in it. The owls have asked that you knock.", { move: 1 }),
    U(E, "core", "elphin_dewdrop_shaman", "Dewdrop Shaman", 4, 2, 5, { Forestwalk: 1, Mend: 2 }, "Forestwalk. Mend (2).", "One drop from the first leaf at dawn. She collects them all year for you."),
    U(E, "grove", "elphin_greenway_stag", "Greenway Stag", 4, 3, 5, { Forestwalk: 1, Trailbloom: 1 }, `Forestwalk. ${TRAIL} Move 3.`, "Follow it for a day and you will need an axe to get home.", { move: 3 }),
    U(E, "ambush", "elphin_blackbough_panther", "Blackbough Panther", 5, 4, 5, { Forestwalk: 1, Wildstrike: 1, FirstStrike: 1 }, `Forestwalk. First Strike. ${WILD} Move 3.`, "The wood goes quiet twice: once when it arrives, once when it leaves.", { move: 3 }),
    U(E, "archery", "elphin_longshot_veteran", "Longshot Veteran", 5, 4, 4, { Ranged: 3, Steady: 1 }, "Ranged (3). Steady.", "He says it is all in the waiting. He has been waiting since Tuesday."),
    U(E, "venom", "elphin_carrion_mantis", "Carrion Mantis", 5, 4, 6, { Poison: 1, Festering: 1 }, `Poison (1). ${FESTER}`, "It looks as though it is praying. It is doing the sums."),
    U(E, "grove", "elphin_rootmother", "Rootmother", 6, 4, 8, { Taunt: 1, Overgrowth: 1, Mend: 1, Saproot: 1 }, `Taunt. Overgrowth. Mend (1). ${SAP}`, "Every tree here is a grandchild. She expects them to visit."),
    S(E, "ambush", "elphin_pounce", "Pounce", 2, "ally", [{ kind: "gain_ap", amount: 1 }, { kind: "turn_attack", amount: 2 }], "Target allied Unit gains 1 AP and +2 Attack this turn.", "The branch moved. There was no wind."),
    S(E, "grove", "elphin_breath_of_the_wood", "Breath of the Wood", 2, "ally", { kind: "heal_all", when: "forest", amount: 2 }, "Heal (2) each of your Units in Forest, your Leader included.", "Breathe in. That was a tree, once, thinking of you."),
    S(E, "core", "elphin_whispering_leaves", "Whispering Leaves", 2, "ally", { kind: "draw_if", when: "forest", amount: 1, bonus: 2 }, "Draw 1. If target ally stands in or next to Forest, draw 2 instead.", "The leaves gossip. It is almost never good news, but it is always news."),
    S(E, "grove", "elphin_grove_rising", "Grove Rising", 3, "ally", [{ kind: "draw", amount: 1 }, { kind: "ring", terrain: "forest", radius: 1, self: true }], "The tile under target allied Unit and each tile next to it become Forest. Draw 1.", "By lunch it was a wood. By supper it was an old one."),
    S(E, "archery", "elphin_every_bow", "Every Bow in the Wood", 3, "enemy", { kind: "volley_count", amount: 2, within: 3, max: 5 }, "Deal 2 damage, plus 1 for each of your Ranged Units within 3 of the target (up to 5).", "One string is a note. All of them together is a chord."),
    S(E, "grove", "elphin_strangling_vines", "Strangling Vines", 4, "enemy_unit", { kind: "slay_when", when: "rooted", amount: 3 }, "Target an enemy Unit. Deal 3 damage. If it is Rooted, destroy it instead.", "The first vine is to hold you. The rest are not."),
    S(E, "venom", "elphin_season_of_rot", "Season of Rot", 4, "ally", { kind: "strike_all", when: "poisoned", amount: 2 }, "Deal 2 damage to each Poisoned enemy.", "Everything that falls is eaten. The wood wastes nothing, and nobody."),
    A(E, "venom", "elphin_vipers_fang", "Viper's Fang", 2, { attack: 1, keywords: { Poison: 1 } }, "Equipped Unit gains +1 Attack and Poison (1).", "The viper donated it. The viper was not consulted."),
    A(E, "grove", "elphin_thornmail", "Thornmail", 2, { health: 1, keywords: { Thorns: 1 } }, "Equipped Unit gains +1 Health and Thorns (1).", "Comfortable enough, provided nobody hugs you."),

    // ---- Daemons (27): debts, rampage and burning footprints ------------------------------------------------------------
    U(D, "core", "daemon_oathburned_thug", "Oathburned Thug", 1, 3, 2, { BloodPrice: 1 }, price(1), "He signed in blood. It wasn't his, which is where the trouble started."),
    U(D, "flame", "daemon_soot_runner", "Soot Runner", 1, 2, 1, { Flameborn: 1, Cinderwake: 1 }, `Flameborn. ${CINDER}`, "It can't help the footprints. It has tried shoes."),
    U(D, "molten", "daemon_furnace_whelp", "Furnace Whelp", 2, 2, 3, { Flameborn: 1, Firefed: 1 }, `Flameborn. ${FIREFED}`, "Raised by hand, on coal."),
    U(D, "swarm", "daemon_carnage_imp", "Carnage Imp", 2, 2, 2, { Haste: 1, Rampage: 1 }, `Haste. ${RAMPAGE}`, "One is never enough. It has checked."),
    U(D, "sacrifice", "daemon_bomb_belly_imp", "Bomb-Belly Imp", 2, 2, 1, { Haste: 1, LastWishBlast: 2 }, "Haste. Last Wish: deal 2 damage to each enemy next to it.", "He ate the fuse first. He says it is the best part."),
    U(D, "core", "daemon_pactbound_ravager", "Pactbound Ravager", 3, 5, 4, { BloodPrice: 2 }, price(2), "Strength now. Payment later. Later always comes."),
    U(D, "flame", "daemon_blazetrail_hound", "Blazetrail Hound", 3, 3, 3, { Flameborn: 1, Cinderwake: 1 }, `Flameborn. ${CINDER} Move 3.`, "Best walked somewhere you don't mind losing.", { move: 3 }),
    U(D, "swarm", "daemon_imp_wrangler", "Imp Wrangler", 3, 2, 3, { Retinue: 1 }, "Retinue: when played, a Cinder Imp joins it.", "He has lost four fingers and gained eleven friends.", { retinueV194: ["daemon_cinder_imp"] }),
    U(D, "molten", "daemon_gate_ember", "Gatecoal Sentinel", 3, 3, 4, { Flameborn: 1, Hellgate: 1 }, "Hellgate: may be played on any empty tile ringed by Flame. Flameborn.", "Light a circle. Step back. Further back than that."),
    U(D, "sacrifice", "daemon_gravecoal_ghoul", "Gravecoal Ghoul", 4, 3, 5, { Soulfeed: 1 }, "Soulfeed.", "It cries at every funeral. It is crying with its mouth."),
    U(D, "swarm", "daemon_gorehorn_berserker", "Gorehorn Berserker", 4, 4, 4, { Rampage: 1 }, RAMPAGE, "He counts them aloud. He is not good at counting, so he starts again."),
    U(D, "molten", "daemon_kiln_guardian", "Kiln Guardian", 4, 3, 6, { Taunt: 1, Flameborn: 1, Firefed: 1 }, `Taunt. Flameborn. ${FIREFED} Move 1.`, "Its door has been shut for a century. Something in there still knocks.", { move: 1 }),
    U(D, "core", "daemon_debt_collector", "Debt Collector", 5, 6, 7, { BloodPrice: 3 }, price(3), "Read the contract. Read the small print. Read the skin it is written on."),
    U(D, "swarm", "daemon_brood_tyrant", "Brood Tyrant", 5, 3, 5, { Retinue: 1, Packfury: 1 }, "Packfury. Retinue: when played, two Cinder Imps join it.", "She has no favourite. She tells each of them this, separately.", { retinueV194: ["daemon_cinder_imp", "daemon_cinder_imp"] }),
    U(D, "flame", "daemon_abattoir_lord", "Abattoir Lord", 6, 5, 6, { Rampage: 1, Ignite: 1 }, `Ignite. ${RAMPAGE} Move 3.`, "His apron was white. He mentions it often.", { move: 3 }),
    U(D, "molten", "daemon_forge_tyrant", "Forge Tyrant", 6, 5, 8, { Flameborn: 1, Kindle: 1, Firefed: 1 }, `Flameborn. Kindle. ${FIREFED}`, "He hammers the same blade every night. It has never been hot enough."),
    S(D, "core", "daemon_devils_loan", "Devil's Loan", 1, "ally", [{ kind: "self_damage", amount: 2 }, { kind: "gain_mana", amount: 3 }], "Your Leader takes 2 damage. Gain 3 Mana.", "The rate is excellent. Ask anyone who has finished paying."),
    S(D, "sacrifice", "daemon_blood_frenzy", "Blood Frenzy", 1, "ally", [{ kind: "damage", amount: 1 }, { kind: "turn_attack", amount: 3 }], "Deal 1 damage to target allied Unit. It gains +3 Attack this turn.", "Pain is only a door. It goes through it, and through the wall beside it."),
    S(D, "flame", "daemon_ring_of_fire", "Ring of Fire", 2, "ally", [{ kind: "draw", amount: 1 }, { kind: "ring", terrain: "flame", radius: 1 }], "Set each tile next to target allied Unit aflame. Draw 1.", "Warm company. No visitors."),
    S(D, "sacrifice", "daemon_burnt_offering", "Burnt Offering", 2, "ally", [{ kind: "summon", card: "daemon_cinder_imp", count: 3 }, { kind: "sacrifice" }], "Three Cinder Imps appear on empty tiles next to target allied Unit. Destroy that Unit.", "One goes in. Three come out. Nobody asks about the arithmetic.", { unitOnlyV194: true }),
    S(D, "core", "daemon_siphon_soul", "Siphon Soul", 3, "enemy", { kind: "drain", amount: 3, heal: 2 }, "Deal 3 damage. Heal the caster (2).", "It comes out like thread, if you find the end."),
    S(D, "swarm", "daemon_open_the_pit", "Open the Pit", 4, "ally", { kind: "summon", card: "daemon_cinder_imp", count: 4 }, "Four Cinder Imps appear on empty tiles next to target allied Unit.", "The lid was there for a reason. The reason has teeth."),
    S(D, "flame", "daemon_feed_the_fire", "Feed the Fire", 4, "ally", { kind: "strike_all", when: "aflame", amount: 2 }, "Deal 2 damage to each enemy standing on Flame.", "It was only waiting to be asked."),
    S(D, "molten", "daemon_into_the_furnace", "Into the Furnace", 4, "enemy_unit", { kind: "slay_when", when: "aflame", amount: 3 }, "Target an enemy Unit. Deal 3 damage. If it stands on Flame, destroy it instead.", "Everything is fuel if you are patient, and he is not patient."),
    A(D, "flame", "daemon_ember_collar", "Ember Collar", 2, { attack: 1, keywords: { Flameborn: 1, Cinderwake: 1 } }, "Equipped Unit gains +1 Attack, Flameborn and Cinderwake: when it moves, the tile it left is set aflame.", "The leash burned through years ago. Nobody has told the hound."),
    A(D, "swarm", "daemon_imp_kings_crown", "Imp-King's Crown", 3, { health: 2, keywords: { Packfury: 1 } }, "Equipped Unit gains +2 Health and Packfury.", "It is made of forks. He is very proud of it."),
    A(D, "sacrifice", "daemon_butchers_cleaver", "Butcher's Cleaver", 3, { attack: 2, keywords: { Rampage: 1 } }, "Equipped Unit gains +2 Attack and Rampage: when its attack destroys a Unit, it gains 1 AP and can attack again (once a turn).", "It has never been sharpened. It has never needed to be."),

    // ---- Sylphs (37): the slipstream, the dive and the thermals ----------------------------------------------------------
    U(Y, "gale", "sylph_breezeling", "Breezeling", 1, 1, 1, { Flying: 1, Slipstream: 1 }, `Flying. ${SLIP} Move 3.`, "It was sent with a message. It is still enjoying the trip.", { move: 3 }),
    U(Y, "peaks", "sylph_ridge_glider", "Ridge Glider", 1, 1, 2, { Flying: 1, Thermal: 1 }, `Flying. ${THERMAL}`, "Lean out until the mountain lets go of you."),
    U(Y, "storm", "sylph_spark_apprentice", "Spark Apprentice", 1, 1, 2, { Charged: 1 }, CHARGED, "Day one: do not touch the rod. Day two: new apprentice."),
    U(Y, "wings", "sylph_fledgling_diver", "Fledgling Diver", 2, 2, 2, { Flying: 1, Dive: 1 }, `Flying. ${DIVE} Move 3.`, "The hard part is not the falling. The hard part is choosing when to stop.", { move: 3 }),
    U(Y, "gale", "sylph_slipstream_racer", "Slipstream Racer", 2, 2, 2, { Flying: 1, Slipstream: 1 }, `Flying. ${SLIP} Move 3.`, "Second place is the comfortable one. Nobody tells first place.", { move: 3 }),
    U(Y, "wings", "sylph_cloud_shepherd", "Cloud Shepherd", 2, 1, 3, { Flying: 1, Mend: 1 }, "Flying. Mend (1).", "She counts them each evening. The number has never once been the same."),
    U(Y, "storm", "sylph_livewire_duelist", "Livewire Duelist", 2, 2, 2, { Flying: 1, Charged: 1 }, `Flying. ${CHARGED}`, "Never shake her hand. Never, above all, shake it in the rain."),
    U(Y, "peaks", "sylph_rockhopper", "Rockhopper", 2, 2, 3, { Flying: 1, Thermal: 1 }, `Flying. ${THERMAL}`, "Ledge to ledge to ledge to you."),
    U(Y, "gale", "sylph_whirling_dervish", "Whirlwind Dervish", 3, 2, 4, { Gust: 1, Slipstream: 1 }, `Gust (1). ${SLIP}`, "He began spinning as a prayer. He has not had his answer yet."),
    U(Y, "peaks", "sylph_high_pass_goatherd", "High Pass Goatherd", 3, 2, 4, { Cragcall: 1, Thermal: 1 }, `Cragcall. ${THERMAL}`, "The goats chose the route. The mountain moved to suit them."),
    U(Y, "wings", "sylph_kestrel_lancer", "Kestrel Lancer", 3, 3, 3, { Flying: 1, Dive: 1 }, `Flying. ${DIVE} Move 3.`, "She hangs on the wind, perfectly still, until you relax.", { move: 3 }),
    U(Y, "storm", "sylph_storm_petrel", "Storm Petrel", 3, 2, 3, { Flying: 1, Static: 1 }, "Flying. Static (1). Move 3.", "Sailors say it brings the storm. It says the storm brings it.", { move: 3 }),
    U(Y, "storm", "sylph_thunder_drummer", "Thunder Drummer", 3, 2, 3, { Static: 1, Charged: 1 }, `Static (1). ${CHARGED}`, "Count the seconds after the flash. If you get to one, you were lucky."),
    U(Y, "storm", "sylph_copper_sentinel", "Copper Sentinel", 3, 1, 6, { Taunt: 1, Static: 1 }, "Taunt. Static (1). Move 1.", "It was built to be struck. It has come to look forward to it.", { move: 1 }),
    U(Y, "peaks", "sylph_cliff_sniper", "Cliff Sniper", 4, 2, 4, { Ranged: 3, Perch: 1 }, "Ranged (3). Perch.", "The wind told her where you would be. The wind is a terrible gossip."),
    U(Y, "wings", "sylph_zephyr_matron", "Zephyr Matron", 4, 2, 5, { Flying: 1, Tailwind: 1, Mend: 1 }, "Flying. Tailwind. Mend (1).", "She pushes them from the nest with great love, and quite hard."),
    U(Y, "gale", "sylph_nimbus_guardian", "Nimbus Guardian", 4, 2, 6, { Flying: 1, Taunt: 1, Gust: 1 }, "Flying. Taunt. Gust (1). Move 1.", "A cloud with an opinion about who goes past it.", { move: 1 }),
    U(Y, "peaks", "sylph_cloudbreaker_ram", "Cloudbreaker Ram", 4, 4, 5, { Gust: 1, Thermal: 1 }, `Gust (1). ${THERMAL}`, "It has never lost an argument with a mountain."),
    U(Y, "wings", "sylph_nest_warden", "Nest Warden", 4, 3, 5, { Flying: 1, Taunt: 1 }, "Flying. Taunt.", "Come no closer. That is the whole of the law up here."),
    U(Y, "core", "sylph_stormcaller_oracle", "Stormcaller Oracle", 4, 2, 4, { Ranged: 2, Conduit: 1 }, "Ranged (2). Conduit (1). When played, Foresight (2): look at the top 2 cards of your deck, put 1 in your hand and the other on the bottom.", "She reads the sky. The sky, these days, reads back.", { drawRule: "foresight" }),
    U(Y, "gale", "sylph_gale_herald", "Gale Herald", 5, 3, 5, { Flying: 1, Gust: 1, Tailwind: 1, Slipstream: 1 }, `Flying. Gust (1). Tailwind. ${SLIP}`, "When he blows the horn, the army is already gone."),
    U(Y, "wings", "sylph_peregrine_captain", "Peregrine Captain", 5, 4, 5, { Flying: 1, Dive: 1, FirstStrike: 1 }, `Flying. First Strike. ${DIVE} Move 3.`, "From up there you are a mouse. From down here you are still a mouse.", { move: 3 }),
    U(Y, "storm", "sylph_walking_thundercloud", "Walking Thundercloud", 5, 3, 6, { Flying: 1, Static: 2 }, "Flying. Static (2).", "It rained on one man for nine days. He must have said something."),
    U(Y, "peaks", "sylph_skyshard_golem", "Skyshard Golem", 5, 4, 7, { Taunt: 1, Perch: 1 }, "Taunt. Perch. Move 1.", "A piece of the summit that got tired of the view.", { move: 1 }),
    U(Y, "wings", "sylph_spire_wyvern", "Spire Wyvern", 6, 6, 6, { Flying: 1, Dive: 1 }, `Flying. ${DIVE} Move 3.`, "The shadow arrives first, as a courtesy.", { move: 3 }),
    U(Y, "core", "sylph_elder_of_four_winds", "Elder of the Four Winds", 7, 5, 8, { Flying: 1, Gust: 2, Tailwind: 1, Slipstream: 1 }, `Flying. Gust (2). Tailwind. ${SLIP} Move 3.`, "North obeys him. South adores him. East and West are not speaking.", { move: 3 }),
    S(Y, "gale", "sylph_ride_the_wind_home", "Ride the Wind Home", 1, "ally", [{ kind: "draw", amount: 1 }, { kind: "recall" }], "Return target allied Unit to your hand (not your Leader). Draw 1.", "Leave before the bill comes.", { unitOnlyV194: true }),
    S(Y, "gale", "sylph_scatter", "Scatter", 2, "ally", [{ kind: "draw", amount: 1 }, { kind: "ring", terrain: "tailwind", radius: 1 }], "Leave a Tailwind on each tile next to target allied Unit. Draw 1.", "Everyone, everywhere, now."),
    S(Y, "wings", "sylph_headlong", "Headlong", 2, "ally", [{ kind: "gain_ap", amount: 2 }, { kind: "turn_attack", amount: 1 }], "Target allied Unit gains 2 AP and +1 Attack this turn.", "Wings in. Eyes open. Regrets later."),
    S(Y, "core", "sylph_grounded", "Grounded", 2, "enemy", { kind: "damage_status", amount: 1, status: "Root", duration: 1 }, "Deal 1 damage. Root (1).", "The sky has been told not to let you in."),
    S(Y, "peaks", "sylph_high_vantage", "High Vantage", 3, "ally", { kind: "draw_if", when: "mountain", amount: 2, bonus: 3 }, "Draw 2. If target ally is on or next to a Mountain, draw 3 instead.", "From here you can see tomorrow. It looks windy."),
    S(Y, "storm", "sylph_ball_lightning", "Ball Lightning", 4, "enemy", { kind: "chain", amount: 3, jumps: 1, reach: 2 }, "Deal 3 damage, then 3 damage to the nearest other enemy within 2 of it (Chain 1).", "It came in through the window, looked round, and chose."),
    S(Y, "peaks", "sylph_rockslide", "Rockslide", 4, "enemy_unit", { kind: "slay_when", when: "mountain", amount: 3 }, "Target an enemy Unit. Deal 3 damage. If it is on or next to a Mountain, destroy it instead.", "The mountain shrugged. That was all."),
    S(Y, "storm", "sylph_thunder_on_the_peaks", "Thunder on the Peaks", 4, "ally", { kind: "strike_all", when: "mountain", amount: 2 }, "Deal 2 damage to each enemy on or next to a Mountain.", "Echoes are only the mountain repeating itself. This was not an echo."),
    A(Y, "wings", "sylph_talon_spurs", "Talon Spurs", 2, { attack: 1, keywords: { Dive: 1 } }, "Equipped Unit gains +1 Attack and Dive: +1 Attack while 2 or more hexes from where it began your turn.", "Taken from a hawk that had no further use for them."),
    A(Y, "storm", "sylph_spark_quiver", "Spark Quiver", 2, { health: 2, keywords: { Charged: 1 } }, "Equipped Unit gains +2 Health and Charged: +1 Attack this turn whenever you cast a Spell.", "Never empty. Never, ever, put it down."),
    A(Y, "peaks", "sylph_skyhook_harness", "Skyhook Harness", 2, { health: 1, keywords: { Flying: 1, Thermal: 1 } }, "Equipped Unit gains +1 Health, Flying and Thermal: starting your turn on or next to a Mountain, it has 1 more AP.", "Two straps, one buckle, no refunds."),

    // ---- Duneborn (22): mirrors for Yusef, scarabs and the buried dead ----------------------------------------------------
    U(B, "sun", "dune_mirror_bearer", "Mirror-Bearer", 1, 1, 2, { Mirage: 1, Sandbound: 1 }, "Mirage. Sandbound.", "Hold it so. A little higher. Now tell me which of you is real."),
    U(B, "sun", "dune_water_seller", "Water-Seller", 1, 1, 2, { Watered: 1, SandMend: 1 }, "Watered: ignores Sandbound. Sand-Mend: at the start of your turn, if it stands on Sand, heal (1) the most wounded Duneborn ally next to it.", "One coin a cup. Two, if he can see you need it."),
    U(B, "hydra", "dune_desert_fox", "Desert Fox", 1, 2, 1, { Burrow: 1, Tunnel: 1, Sandbound: 1 }, "Burrow. Tunnel. Sandbound.", "Ears like sails, and it has heard you since yesterday."),
    U(B, "sun", "dune_linen_dead", "Linen-Wrapped Dead", 2, 2, 3, { Entombed: 1, Sandbound: 1 }, `${TOMB} Sandbound.`, "Buried once with honour. Buried twice out of caution."),
    U(B, "sun", "dune_glass_dancer", "Glass Dancer", 2, 2, 2, { Glassmaker: 1, Sandbound: 1 }, "Glassmaker: when played, the weakest enemy standing on Sand within 3 is Fused. If there is none, hide a Glass Trap on empty Sand within 3. Sandbound.", "Where her feet turn, the sand sets hard and clear behind her."),
    U(B, "sun", "dune_noon_herald", "Noon Herald", 2, 1, 3, { Ranged: 2, Sunstrike: 1, Sandbound: 1 }, "Ranged (2). Sunstrike: its attacks deal 1 more damage to enemies standing on Sand. Sandbound.", "He announces the hour. The hour does the rest."),
    U(B, "hydra", "dune_scarab_nest", "Scarab Nest", 3, 1, 5, { Nest: 1, Sandbound: 1 }, `${NEST} Sandbound. Move 1.`, "Put your ear to it. No, on second thoughts, don't.", { move: 1 }),
    U(B, "hydra", "dune_jackal_pack", "Dust Jackal Pack", 3, 3, 3, { Sandswift: 1, Erode: 1, Sandbound: 1 }, "Sandswift: if it starts your turn on Sand, it has 1 more AP. Erode. Sandbound.", "They follow every caravan. They have learned which ones are late."),
    U(B, "hydra", "dune_saltpan_scorpion", "Saltpan Scorpion", 3, 2, 4, { Burrow: 1, Tunnel: 1, Quicksand: 1, Sandbound: 1 }, "Burrow. Tunnel. Quicksand: an enemy that starts its turn on Sand next to it is Rooted (1). Sandbound.", "The tail is for show. Watch the ground."),
    U(B, "sun", "dune_tomb_legionary", "Tomb Legionary", 4, 3, 5, { Taunt: 1, Entombed: 1, Sandbound: 1 }, `Taunt. ${TOMB} Sandbound.`, "The order was to hold until relieved. Nobody remembered to relieve him."),
    U(B, "sun", "dune_sun_chariot", "Sun-Chariot", 4, 4, 4, { Sunstrike: 1, Sandbound: 1 }, "Sunstrike: its attacks deal 1 more damage to enemies standing on Sand. Sandbound. Move 3.", "Four white horses, one gold wheel, and the noon itself for a driver.", { move: 3 }),
    U(B, "sun", "dune_obelisk_caster", "Obelisk Caster", 5, 4, 5, { Ranged: 3, Sunstrike: 1, Sandbound: 1 }, "Ranged (3). Sunstrike: its attacks deal 1 more damage to enemies standing on Sand. Sandbound.", "He moves the shadow an inch, and a city goes blind."),
    U(B, "hydra", "dune_scarab_queen", "Scarab Queen", 5, 3, 6, { Nest: 1, Swarm: 1, Sandbound: 1 }, `Swarm: when played, a Scarab (1/1) joins it, or two on Sand. ${NEST} Sandbound.`, "She has a hundred thousand sons and is disappointed in each of them."),
    U(B, "sun", "dune_buried_king", "The Buried King", 7, 6, 7, { Entombed: 1, Upheaval: 1, Armour: 1, Sandbound: 1 }, `Armour (1). Upheaval: when played, its tile and each tile next to it become Sand. ${TOMB} Sandbound.`, "He took his army with him. He has decided to bring it back."),
    S(B, "hydra", "dune_shed_skin", "Shed Skin", 1, "ally", [{ kind: "cleanse" }, { kind: "heal", amount: 2 }], "Cleanse. Heal (2).", "Leave yesterday on the rocks to dry."),
    S(B, "hydra", "dune_plague_of_scarabs", "Plague of Scarabs", 2, "ally", { kind: "summon", card: "dune_scarab", count: 3 }, "Three Scarabs (1/1) appear on empty tiles next to target allied Unit.", "First the clicking. Then the dark. Then the clicking."),
    S(B, "sun", "dune_safe_passage", "Safe Passage", 2, "ally", { kind: "area_ap", amount: 1, radius: 1, desert: true }, "Target allied Unit and each of your Units next to it standing on Sand gain 1 AP this turn.", "Walk where the lead camel walks. Only there."),
    S(B, "sun", "dune_sand_in_the_eyes", "Sand in the Eyes", 2, "enemy", { kind: "damage_status", amount: 1, status: "Silence", duration: 1 }, "Deal 1 damage. Silence (1).", "The oldest trick in the desert. It is old because it works."),
    S(B, "sun", "dune_grave_goods", "Grave Goods", 3, "enemy", { kind: "bounty", amount: 3, draw: 1 }, "Deal 3 damage. If that destroys a Unit, draw 1.", "The dead can keep their secrets. The cups are worth something."),
    S(B, "sun", "dune_open_the_tomb", "Open the Tomb", 3, "ally", { kind: "revive", maxCost: 3 }, "Return the most expensive Unit that costs 3 or less from your graveyard to play on an empty tile next to target allied Unit.", "The seal was intact. From the inside."),
    S(B, "sun", "dune_judgement_of_noon", "Judgement of Noon", 4, "ally", { kind: "strike_all", when: "sand", amount: 2 }, "Deal 2 damage to each enemy standing on Sand.", "There is no shade out here. There never was."),
    A(B, "sun", "dune_canopic_charm", "Canopic Charm", 3, { health: 2, keywords: { Entombed: 1 } }, "Equipped Unit gains +2 Health and Entombed: the first time it dies on Sand, it rises there at the start of your next turn with half its Health.", "Four little jars. Best not to ask which is the heart."),

    // ---- token -----------------------------------------------------------------------------------------------------------
    U(E, "grove", "elphin_sapling", "Sapling", 1, 1, 2, { Taunt: 1 }, "Token. Taunt. Move 1.", "Give it a hundred years. Or one good reason.", { move: 1, token: true, draftHidden: true })
  ];
  for (const card of CARDS) addCard(card, "ninety-v0.194");
  const ids = CARDS.map((c) => c.id);

  // ---- keyword help ---------------------------------------------------------------------------------------------------------
  const KEYWORDS = {
    Banner: ["Support", "Your Units next to it have +1 Attack (once, however many Banners are next to them)."],
    Pike: ["Control", "Pike (X): an enemy that moves next to it takes X damage."],
    LastRites: ["Support", "Last Rites (X): when another of your Units dies within 2 of it, heal your Leader X."],
    Breaker: ["Movement", "While it stands on Water or Flood, an enemy its attack damages is Pushed 1 tile away."],
    Wake: ["Terrain", "When it moves, the tile it left becomes Flood (not Mountains or Sand)."],
    Drown: ["Terrain", "Drown (X): at the end of your turn, each enemy next to it standing on Water or Flood takes X damage."],
    Wildstrike: ["Terrain", "+1 Attack while in Forest."],
    Trailbloom: ["Terrain", "When it moves, the tile it left becomes Forest (not Water, Flood, Mountains or Sand)."],
    Festering: ["Combat", "Its attacks deal 1 more damage to Poisoned enemies."],
    Saproot: ["Death", "When it dies, a Sapling (1/2, Taunt) grows on its tile."],
    Cinderwake: ["Flame", "When it moves, the tile it left is set aflame."],
    BloodPrice: ["Daemons", "Blood Price (X): when played, your Leader takes X damage."],
    Rampage: ["Combat", "When its attack destroys a Unit, it gains 1 AP and can attack again (once a turn)."],
    Firefed: ["Flame", "+1 Attack while on Flame."],
    Slipstream: ["Movement", "When it moves, it leaves a Tailwind on the tile it left: each of your Units can move onto it once a turn for 0 AP."],
    Dive: ["Combat", "On your turn, +1 Attack while it is 2 or more hexes from where it began the turn."],
    Thermal: ["Movement", "If it starts your turn on or next to a Mountain, it has 1 more AP that turn."],
    Charged: ["Storm", "Whenever you cast a Spell, +1 Attack until the end of the turn."],
    Nest: ["Duneborn", "At the start of your turn, if it stands on Sand and you have fewer than 2 Scarabs, a Scarab (1/1) crawls out next to it."],
    Entombed: ["Duneborn", "The first time it dies on Sand, it rises there at the start of your next turn with half its Health (rounded up)."],
    Retinue: ["Support", "When played, the Units the card names join it on empty tiles next to it."]
  };
  const LABELS = { LastRites: "Last Rites", BloodPrice: "Blood Price" };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text, ...(LABELS[name] ? { label: LABELS[name] } : {}) };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- helpers ------------------------------------------------------------------------------------------------------------------
  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const kw = (u, name) => (hasKeyword(u, name) ? Number(keywordValue(u, name, 1)) || 1 : 0);
  const mineOf = (owner) => state.units.filter((u) => u.alive && u.owner === owner);
  const foesOf = (owner) => state.units.filter((u) => u.alive && isFoe(u.owner, owner));
  const leaderOf = (owner) => state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader") || null;
  const isWaterish = (h) => { const t = terrainAt(h); return t === Terrain.WATER || t === Terrain.FLOOD; };
  const isSand = (h) => terrainAt(h) === SAND;
  const isMountain = (h) => terrainAt(h) === Terrain.MOUNTAIN;
  const isForest = (h) => terrainAt(h) === Terrain.FOREST;
  const aflame = (h) => !!window.CornDaemons?.isAflame?.(h);
  const occupied = (h) => state.units.some((u) => u.alive && sameHex(u.pos, h));
  const nearMountain = (h) => isMountain(h) || neighbors(h).some(isMountain);
  const guard = (what, fn) => { try { return fn(); } catch (error) { console.warn(`v0.194 ${what}:`, error); return undefined; } };
  const HOLDS = {
    water: (u) => isWaterish(u.pos),
    sand: (u) => isSand(u.pos),
    aflame: (u) => aflame(u.pos),
    poisoned: (u) => !!u.statuses?.Poison,
    rooted: (u) => !!u.statuses?.Root,
    mountain: (u) => nearMountain(u.pos),
    forest: (u) => isForest(u.pos),
    wounded: (u) => u.health < u.maxHealth,
    weak: (u) => u.health <= 3
  };
  function spawn(cardId, owner, near, why, onTile = false) {
    const card = db[cardId];
    const spot = onTile && isPlayableCell(near) && !occupied(near) ? near
      : neighbors(near).find((h) => isPlayableCell(h) && !occupied(h) && !isMountain(h));
    if (!card || !spot) return null;
    const u = makeUnitFromCard(card, owner, { ...spot });
    u.cardId = cardId;
    state.units.push(u);
    log(`${why}: ${card.name} at (${spot.q},${spot.r}).`);
    return u;
  }

  // ---- Attack: Banner, Wildstrike, Firefed, Dive, Festering ------------------------------------------------------------------------
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    let value = previousAttackValue.apply(this, arguments);
    if (!unit?.keywords || !live()) return value;
    if (unit.festerV194) value += 1;
    if (hasKeyword(unit, "Wildstrike") && isForest(unit.pos)) value += 1;
    if (hasKeyword(unit, "Firefed") && aflame(unit.pos)) value += 1;
    if (unit.beganV194 && state.activePlayer === unit.owner && hasKeyword(unit, "Dive") && distance(unit.beganV194, unit.pos) >= 2) value += 1;
    if (unit.type !== "Leader" && state.units.some((a) => a.alive && a !== unit && a.owner === unit.owner && a.keywords?.Banner && distance(a.pos, unit.pos) === 1 && hasKeyword(a, "Banner"))) value += 1;
    return value;
  };
  const festers = (attacker, target) => !!attacker && !!target?.statuses?.Poison && hasKeyword(attacker, "Festering");
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      if (!live() || !festers(attacker, target)) return previousForecast.apply(this, arguments);
      attacker.festerV194 = 1;
      try { return previousForecast.apply(this, arguments); } finally { delete attacker.festerV194; }
    };
    for (const k of Object.keys(previousForecast)) v065CombatForecast[k] = previousForecast[k];
  }
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    if (!attacker || !target || !live()) return previousAttackUnit.apply(this, arguments);
    const before = target.health, was = target.alive, on = { ...attacker.pos };
    if (festers(attacker, target)) attacker.festerV194 = 1;
    let result;
    try { result = previousAttackUnit.apply(this, arguments); } finally { delete attacker.festerV194; }
    guard("attack", () => {
      if (!attacker.alive || state.winner) return;
      if (target.alive && target.health < before && hasKeyword(attacker, "Breaker") && isWaterish(on)) {
        moveTargetByForce(target, attacker, 1, "push");
        cleanupDead();
      }
      if (was && !target.alive && target.type !== "Leader" && hasKeyword(attacker, "Rampage") && attacker.rampagedV194 !== state.turnNumber) {
        attacker.rampagedV194 = state.turnNumber;
        attacker.remainingAP += 1;
        attacker.attacksMade = Math.max(0, (attacker.attacksMade || 0) - 1);
        log(`${attacker.name}'s Rampage: it gains 1 AP and can attack again.`);
      }
    });
    return result;
  };

  // ---- moving: the trails, and Pike -----------------------------------------------------------------------------------------------------
  const previousMoveUnit = moveUnit;
  moveUnit = function (unit) {
    const from = unit?.pos ? { ...unit.pos } : null;
    const result = previousMoveUnit.apply(this, arguments);
    guard("move", () => {
      if (!live() || !from || !unit.alive || sameHex(from, unit.pos)) return;
      if (!occupied(from)) {
        if (hasKeyword(unit, "Wake") && isPlayableCell(from) && !isMountain(from) && !isSand(from) && !isWaterish(from)) {
          floodTile(from);
          log(`${unit.name}'s Wake floods (${from.q},${from.r}).`);
        }
        if (hasKeyword(unit, "Trailbloom") && window.CornExpansionRules?.makeForest(from)) log(`${unit.name}'s Trailbloom: (${from.q},${from.r}) becomes Forest.`);
        if (hasKeyword(unit, "Cinderwake")) window.CornDaemons?.ignite?.(from, `${unit.name}'s Cinderwake`, unit.owner);
        if (hasKeyword(unit, "Slipstream")) window.CornExpansionRules?.addTailwind(from, unit.owner);
      }
      for (const p of state.units) {
        if (!p.alive || !p.keywords?.Pike || !isFoe(p.owner, unit.owner) || distance(p.pos, unit.pos) !== 1 || distance(p.pos, from) === 1) continue;
        const n = kw(p, "Pike");
        if (n && unit.alive) dealDamage(p, unit, n, `${p.name}'s Pike`);
      }
      if (!unit.alive || unit.health <= 0) cleanupDead();
    });
    return result;
  };

  // ---- playing a Unit: Blood Price, Retinue ------------------------------------------------------------------------------------------------
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function () {
    const before = new Set(state.units);
    const result = previousPlayUnit.apply(this, arguments);
    guard("play", () => {
      const unit = state.units.find((u) => !before.has(u) && u.alive && !db[u.cardId]?.token) || null;
      if (!unit) return;
      unit.beganV194 = { ...unit.pos };
      const owed = kw(unit, "BloodPrice"), lead = leaderOf(unit.owner);
      if (hasKeyword(unit, "Retinue")) for (const id of db[unit.cardId]?.retinueV194 || []) spawn(id, unit.owner, unit.pos, `${unit.name}'s Retinue`);
      if (owed && lead) { dealDamage(null, lead, owed, `${unit.name}'s Blood Price`); cleanupDead(); }
    });
    return result;
  };

  // ---- start and end of the turn --------------------------------------------------------------------------------------------------------------
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    guard("start of turn", () => {
      if (!live() || state.winner) return;
      if (state.tombsV194?.length) {
        const mine = state.tombsV194.filter((t) => t.owner === playerId);
        state.tombsV194 = state.tombsV194.filter((t) => t.owner !== playerId);
        for (const t of mine) {
          const u = spawn(t.cardId, t.owner, { q: t.q, r: t.r }, "Entombed, it rises from the Sand", true);
          if (!u) continue;
          u.entombedDoneV194 = true;
          u.health = Math.max(1, Math.ceil(u.maxHealth / 2));
          u.remainingAP = u.move;
        }
      }
      const mine = mineOf(playerId);
      for (const u of mine) {
        u.beganV194 = { ...u.pos };
        if (hasKeyword(u, "Thermal") && !u.statuses?.Stun && nearMountain(u.pos)) { u.remainingAP += 1; log(`${u.name} rides the Thermal: 1 more AP.`); }
      }
      for (const u of mine) if (hasKeyword(u, "Nest") && isSand(u.pos) && mineOf(playerId).filter((a) => a.cardId === "dune_scarab").length < 2) spawn("dune_scarab", playerId, u.pos, `${u.name}'s Nest`);
    });
    return result;
  };
  const previousEndTurn = endTurn;
  endTurn = function () {
    guard("end of turn", () => {
      if (!live() || state.winner || window.CornSpectating) return;
      const owner = state.activePlayer;
      for (const u of mineOf(owner)) {
        const n = kw(u, "Drown");
        if (n) for (const f of foesOf(owner)) if (distance(f.pos, u.pos) === 1 && isWaterish(f.pos)) dealDamage(u, f, n, `${u.name}'s Drown`);
      }
      for (const u of state.units) if (u.surgeV194) { u.attack -= u.surgeV194; u.surgeV194 = 0; }
      cleanupDead();
    });
    return previousEndTurn.apply(this, arguments);
  };

  // ---- deaths: Last Rites, Saproot, Entombed -------------------------------------------------------------------------------------------------------
  const previousCleanup = cleanupDead;
  cleanupDead = function () {
    const watching = live() ? state.units.filter((u) => u.alive) : [];
    const result = previousCleanup.apply(this, arguments);
    if (!live()) return result;
    guard("deaths", () => {
      for (const u of watching) {
        if (u.alive || u.type === "Leader" || u.diedV194) continue;
        u.diedV194 = true;
        if (hasKeyword(u, "Saproot")) spawn("elphin_sapling", u.owner, u.pos, `${u.name}'s Saproot`, true);
        if (hasKeyword(u, "Entombed") && !u.entombedDoneV194 && isSand(u.pos) && db[u.cardId]) (state.tombsV194 ||= []).push({ owner: u.owner, cardId: u.cardId, q: u.pos.q, r: u.pos.r });
        for (const a of mineOf(u.owner)) {
          const n = kw(a, "LastRites"), lead = n && distance(a.pos, u.pos) <= 2 ? leaderOf(u.owner) : null;
          if (lead && lead.health < lead.maxHealth) { healUnit(lead, n); log(`${a.name}'s Last Rites for ${u.name}: ${lead.name} heals ${n}.`); }
        }
      }
    });
    return result;
  };

  // ---- casting: Charged -------------------------------------------------------------------------------------------------------------------------------
  const surge = (u, n) => { u.attack += n; u.surgeV194 = (u.surgeV194 || 0) + n; };
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    const result = previousSpend.apply(this, arguments);
    if (card?.type === "Spell" && live() && !state.winner) for (const u of mineOf(state.activePlayer)) if (hasKeyword(u, "Charged")) { surge(u, 1); log(`${u.name} is Charged: +1 Attack this turn.`); }
    return result;
  };

  // ---- Spell effects -------------------------------------------------------------------------------------------------------------------------------------
  const MINE = new Set(["slay_when", "area_ap", "area_buff", "heal_all", "strike_all", "bounty", "drain", "draw_if", "turn_attack", "ring", "recall", "self_damage", "volley_count"]);
  const near = (target, radius) => mineOf(target.owner).filter((a) => a === target || (a.type !== "Leader" && distance(a.pos, target.pos) <= radius));
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    const kind = effect?.kind;
    if (!MINE.has(kind)) return previousResolve.apply(this, arguments);
    const owner = state.activePlayer, amount = Number(effect.amount || 0);
    if (kind === "self_damage") {
      const lead = leaderOf(owner);
      if (lead) dealDamage(null, lead, amount, card.name);
    } else if (kind === "strike_all") {
      const hit = foesOf(owner).filter(HOLDS[effect.when]);
      for (const f of hit) dealDamage(null, f, amount, `${card.name} damage`);
      log(`${card.name} strikes ${hit.length} ${hit.length === 1 ? "enemy" : "enemies"}.`);
    } else if (kind === "heal_all") {
      for (const u of mineOf(owner)) if (u.health < u.maxHealth && HOLDS[effect.when](u)) healUnit(u, amount);
    } else if (kind === "volley_count") {
      const bows = mineOf(owner).filter((u) => hasKeyword(u, "Ranged") && u.type !== "Leader" && distance(u.pos, target.pos) <= effect.within).length;
      dealDamage(null, target, Math.min(effect.max, amount + bows), `${card.name} damage`);
    } else if (kind === "draw_if") {
      const held = effect.when === "forest" ? isForest(target.pos) || neighbors(target.pos).some(isForest) : HOLDS[effect.when](target);
      for (let i = 0; i < (held ? effect.bonus : amount); i++) drawCard(owner);
    } else if (target?.alive) {
      if (kind === "slay_when") {
        const slain = HOLDS[effect.when](target) && target.type !== "Leader";
        dealDamage(null, target, slain ? Math.max(99, target.health) : amount, `${card.name}${slain ? " destroys it" : " damage"}`);
      } else if (kind === "bounty") {
        dealDamage(null, target, amount, `${card.name} damage`);
        cleanupDead();
        if (!target.alive && target.type !== "Leader") for (let i = 0; i < effect.draw; i++) drawCard(owner);
      } else if (kind === "drain") {
        dealDamage(null, target, amount, `${card.name} damage`);
        const by = source?.alive ? source : leaderOf(owner);
        if (by) healUnit(by, Number(effect.heal || 0));
      } else if (kind === "area_ap") {
        const group = near(target, effect.radius).filter((u) => u === target || !effect.desert || isSand(u.pos));
        for (const u of group) u.remainingAP += amount;
        log(`${card.name}: ${group.map((u) => u.name).join(", ")} gain${group.length === 1 ? "s" : ""} ${amount} AP.`);
      } else if (kind === "area_buff") {
        for (const u of near(target, effect.radius)) {
          u.attack += Number(effect.attack || 0); u.health += Number(effect.health || 0); u.maxHealth += Number(effect.health || 0);
          for (const [k, v] of Object.entries(effect.keywords || {})) u.keywords[k] = Math.max(u.keywords[k] || 0, v);
          window.CornBuffs?.note(u, card.name, { attack: effect.attack, health: effect.health, text: Object.keys(effect.keywords || {}).map((k) => window.KEYWORD_DB?.[k]?.label || k).join(", ") });
        }
        log(`${card.name} strengthens the line around ${target.name}.`);
      } else if (kind === "turn_attack") {
        surge(target, amount);
        log(`${target.name} gains +${amount} Attack this turn from ${card.name}.`);
      } else if (kind === "ring") {
        const tiles = [...(effect.self ? [{ ...target.pos }] : []), ...neighbors(target.pos)].filter((h) => isPlayableCell(h));
        for (const h of tiles) {
          if (effect.terrain === "flood" && !isMountain(h) && !isSand(h)) { floodTile(h); if (state.flames) delete state.flames[key(h.q, h.r)]; }
          else if (effect.terrain === "forest") window.CornExpansionRules?.makeForest(h);
          else if (effect.terrain === "flame") window.CornDaemons?.ignite?.(h, card.name, owner);
          else if (effect.terrain === "tailwind") window.CornExpansionRules?.addTailwind(h, owner);
        }
      } else if (kind === "recall" && target.type !== "Leader") {
        const id = target.cardId;
        state.units = state.units.filter((u) => u !== target);
        if (db[id] && !db[id].token) state.players[target.owner].hand.push(id);
        log(`${card.name}: ${target.name} returns to ${target.owner}'s hand.`);
      }
    }
    cleanupDead();
    return undefined;
  };
  const previousSpellTargets = legalSpellTargets;
  legalSpellTargets = function (cardId) {
    const out = previousSpellTargets.apply(this, arguments);
    return db[cardId]?.unitOnlyV194 && Array.isArray(out) ? out.filter((u) => u.type !== "Leader") : out;
  };

  // Sehkara's starter deck with this set's cards in it (v0.195; the deck that won 56% of its test games). duneborn.js, which
  // builds her deck, loads before these cards exist, so the swap is made here. The other starter decks are as they were.
  const swap = (leader, cut, add) => {
    const deck = window.DECK_DB[`leader_${leader}`]; if (!deck) return;
    const list = deck.cardIds.slice();
    for (const id of cut) { const at = list.indexOf(id); if (at >= 0) list.splice(at, 1); }
    deck.cardIds = list.concat(add.filter((id) => db[id])); deck.targetSize = deck.cardIds.length;
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[leader] = deck.cardIds;
  };
  swap("dune_sehkara",
    ["dune_skitter", "dune_scout", "dune_furrow_wyrm", "dune_scarab_amulet", "dune_shifting_dunes", "dune_burrowing_wyrm", "dune_sand_hydra", "dune_caravan_trader"],
    ["dune_desert_fox", "dune_desert_fox", "dune_scarab_nest", "dune_jackal_pack", "dune_saltpan_scorpion", "dune_scarab_queen", "dune_shed_skin", "dune_plague_of_scarabs"]);

  window.CornNinety = { version: VERSION, ids, keywords: Object.keys(KEYWORDS) };
})();
