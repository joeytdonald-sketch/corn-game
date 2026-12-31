// v0.196: the Dwarves, a trial seventh faction. One Leader (Motsognir, Forged Glory), 31 cards, 3 tokens, one 50-card deck.
//
// Motsognir is the user's own design (docs/dwarves_design.md has it word for word, with Magda and Skidbladnir, who are
// in dwarf-leaders.js). How it was read into the game's rules:
//   "Armor 3"                                        Plate (3). The game's Armour never wears off, so this one has its own name.
//   "Aura: 1 Armor"                                  Forge-Aura: his Units start each turn with at least Plate (2) (1 until v0.214).
//   "Units can use armor additive to their strength" Forged Glory: they add their Plate to their Attack, +3 at most (v0.202.1).
//   "Each time a unit engages combat, reduce armor -2"  Plate wears off by 2 after every fight, attacking or attacked.
//   "When a unit's armor is broken, give +1 movement"   Unburdened: at 0 Plate it gains 1 AP (now, or at the start of its next turn).
//   "Sacrifice Dwarven Construct and create Dwarven Armory (Aura: radius 2, all Units have +3 Armor)"
//                                                    Raise the Armoury: 1 AP, once a turn; the Armoury re-plates Units within 2.
//
// Plate lives in unit.keywords.Plate, so chips, Silence, saves, replays and online matches handle it like any other ability.
// Loads before duneborn.js, so a Lance that ignores Armour ignores Plate as well.
// In Harvest Run and the card packs since v0.199.0.
(function () {
  "use strict";

  const VERSION = "0.216.1";
  const helpers = window.CornNewCards;
  const addCard = window.CornExpansionCards?.addCard;
  const db = window.CARD_DB;
  if (!db || !window.DECK_DB || !window.LEADER_DB || !helpers || !addCard || typeof Terrain === "undefined") return;
  const F = "Dwarves";
  const tuning = { wear: 2, cap: 6, glory: 3, aura: 2, armoury: 3, armouryReach: 2, refitReach: 2, shatterMost: 5, hammersMost: 8, hammersReach: 2 }; // hammersReach: see legalSpellTargets

  // ---- cards ---------------------------------------------------------------------------------------------------------------
  const U = (archetype, id, name, cost, attack, health, move, keywords, text, flavour, extra = {}) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Unit", cost, attack, health, move, range: keywords.Ranged || 1, keywords, text, flavour, ...extra
  });
  const S = (archetype, id, name, cost, target, effects, text, flavour, extra = {}) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Spell", cost, target, ...(Array.isArray(effects) ? { effects } : { effect: effects }), text, flavour, ...extra
  });
  const A = (archetype, id, name, cost, grants, text, flavour) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Artifact", cost, target: "ally", grants: { attack: 0, health: 0, move: 0, keywords: {}, ...grants }, text, flavour
  });
  const C = { DwarvenConstruct: 1 };
  const RECKON = "Reckoning: +1 Attack against an enemy that has destroyed one of your Units.";
  const STONE = "Stonewalk: it can walk onto Mountains.";
  const HEIR = "Heirloom: when the Unit dies, this returns to your hand.";

  const CARDS = [
    // ---- the hold: Dwarves ---------------------------------------------------------------------------------------------------
    U("forge", "bellows_apprentice", "Bellows Apprentice", 1, 1, 2, 2, { Smith: 1 }, "Smith (1): at the start of your turn, the Unit next to it with the least Plate gains Plate (1).", "Pump. Breathe. Pump. He has been told there is more to smithing. He will believe it when he sees it."),
    U("hold", "tunnel_scout", "Tunnel Scout", 1, 1, 2, 2, { Plate: 1, Stonewalk: 1 }, `Plate (1). ${STONE}`, "She has walked under every mountain you have ever walked around."),
    U("hold", "gate_warden", "Gate Warden", 2, 1, 5, 1, { Plate: 1, Taunt: 1 }, "Taunt. Plate (1). Move 1.", "The gate has never been taken. The gate is him."),
    U("forge", "hammer_thane", "Hammer Thane", 2, 2, 3, 2, { Plate: 2 }, "Plate (2).", "Every dent has a story. He tells them in order."),
    U("reckoning", "reckoner", "Hold Reckoner", 2, 2, 3, 2, { Reckoning: 1 }, RECKON, "He wrote your name down. In stone. It took all night and he enjoyed it."),
    U("works", "tinkerer", "Hold Tinkerer", 2, 1, 2, 2, { Retinue: 1 }, "Retinue: when played, a Scrap Hound (1/1, Dwarven Construct) joins it.", "It fetches. It has never once been asked what.", { retinueV194: ["dwarf_scrap_hound"] }),
    U("forge", "anvil_smith", "Anvil Smith", 3, 2, 4, 2, { Smith: 2 }, "Smith (2): at the start of your turn, the Unit next to it with the least Plate gains Plate (2).", "You bring it back broken. She sends it out angry."),
    U("hold", "well_miner", "Well Miner", 3, 2, 4, 2, { WellMiner: 1 }, "Well Miner: starting your turn on a Mana Well, it brings you 1 more Mana.", "Others drink from the well. He asked what was underneath."),
    U("hold", "tunnel_fighter", "Tunnel Fighter", 3, 3, 4, 2, { Plate: 1, Stonewalk: 1 }, `Plate (1). ${STONE}`, "Low ceilings taught him everything he knows about aiming for the knees."),
    U("reckoning", "oathkeeper", "Oathsworn Widow", 4, 3, 5, 2, { Plate: 1, Reckoning: 1 }, `Plate (1). ${RECKON}`, "She swore it at the graveside. She swore it louder at the bar."),
    U("forge", "forge_priest", "Forge Priest", 4, 3, 5, 2, { Refit: 2 }, "Refit (2): when played, it and each of your Units within 2 gain Plate (2).", "He blesses the iron first, then the dwarf. The iron listens."),
    U("works", "master_builder", "Master Builder", 5, 3, 6, 2, { Retinue: 1, Plate: 1 }, "Plate (1). Retinue: when played, two Scrap Hounds (1/1, Dwarven Constructs) join it.", "Give her a week and a quarry. Actually, never mind the week.", { retinueV194: ["dwarf_scrap_hound", "dwarf_scrap_hound"] }),
    U("reckoning", "deep_thane", "Thane of the Deep Hold", 6, 5, 7, 2, { Plate: 3, Cleave: 1 }, "Plate (3). Cleave.", "He came up for the war. He finds the sky excessive."),

    // ---- the works: Dwarven Constructs -----------------------------------------------------------------------------------------
    U("works", "cog_hound", "Cog-Hound", 1, 1, 2, 3, { ...C }, "Dwarven Construct. Move 3.", "Oil it once a week. Do not oil it in the house."),
    U("works", "iron_ram", "Iron Ram", 3, 3, 3, 2, { ...C, Pierce: 1 }, "Dwarven Construct. Pierce (1).", "It knocks once."),
    U("works", "bolt_thrower", "Bolt Thrower", 3, 2, 3, 1, { ...C, Ranged: 3 }, "Dwarven Construct. Ranged (3). Move 1.", "Somebody asked if it could throw two bolts. They are still arguing about the hinge."),
    U("works", "halls_guardian", "Guardian of the Halls", 4, 3, 7, 2, { ...C, Taunt: 1 }, "Dwarven Construct. Taunt.", "It was a statue for six hundred years. Then somebody touched the door."),
    U("works", "steam_behemoth", "Steam Behemoth", 6, 5, 8, 1, { ...C, Plate: 2 }, "Dwarven Construct. Plate (2). Move 1.", "You can hear it coming. That has never helped."),
    U("works", "iron_ancestor", "The Iron Ancestor", 7, 6, 8, 2, { ...C, Plate: 3, Reckoning: 1 }, `Dwarven Construct. Plate (3). ${RECKON}`, "They built him from his own memorial. He has read the inscription, and he has notes."),

    // ---- Spells -----------------------------------------------------------------------------------------------------------------
    S("forge", "quick_rivets", "Quick Rivets", 1, "ally", { kind: "dwarf_plate", amount: 3 }, "Target allied Unit gains Plate (3).", "Hold still. Stiller. That one was meant to go there."),
    S("works", "scrap_and_salvage", "Scrap and Salvage", 1, "ally", { kind: "dwarf_salvage", draw: 2 }, "Destroy one of your Dwarven Constructs. Draw 2.", "Nothing is wasted in the hold. Ask the soup.", { constructOnlyV196: true }),
    S("forge", "hammer_and_tongs", "Hammer and Tongs", 2, "ally", { kind: "dwarf_plate", amount: 2, radius: 1 }, "Target allied Unit and each of your Units next to it gain Plate (2).", "One to hold it, one to hit it, and one to say it was better in his day."),
    S("forge", "shatterplate", "Shatterplate", 2, "enemy", { kind: "dwarf_shatter", amount: 2 }, "Deal 2 damage to target enemy, plus the most Plate on one of your Units next to it (5 damage at most). That Unit's Plate breaks.", "It is only armour. There is always more armour."),
    S("works", "raise_the_rampart", "Raise the Rampart", 2, "ally", { kind: "dwarf_rampart" }, "A Rampart (0/5, Taunt, Dwarven Construct, can't move) rises next to target allied Unit.", "First the wall. Then the war. Then a better wall."),
    S("reckoning", "long_ledger", "The Long Ledger", 2, "ally", { kind: "dwarf_book", amount: 1, bonus: 2 }, "Draw 1. If an enemy on the board has destroyed one of your Units, draw 2 instead.", "Volume nine. The index alone is three volumes."),
    S("hold", "cave_in", "Cave-In", 3, "enemy", { kind: "damage_status", amount: 2, status: "Root", duration: 1 }, "Deal 2 damage. Root (1).", "The mountain was not consulted. It has made its feelings clear."),
    S("reckoning", "settle_the_score", "Settle the Score", 4, "enemy", { kind: "dwarf_settle", amount: 3, bonus: 6 }, "Deal 3 damage to target enemy. If it has destroyed one of your Units, destroy it instead (a Leader takes 6).", "He crosses the name out. He sharpens the pencil. He turns the page."),
    S("works", "the_hold_is_sealed", "The Hold Is Sealed", 6, "ally", { kind: "dwarf_seal", amount: 1, bonus: 3 }, "Saga. Target your Leader. Each enemy takes 1 damage. Those next to one of your Dwarven Constructs take 3 instead and are Rooted (1).", "The doors shut. Then the ones you had not noticed shut.", { leaderOnlyV161: true, keywords: { Saga: 1 } }),
    S("forge", "every_hammer_at_once", "Every Hammer at Once", 6, "enemy", { kind: "dwarf_hammers", throughWard: true }, "Saga. Finisher. All the Plate on your Units breaks. Target enemy within 2 of one of your Units with Plate takes that much damage (8 at most). Spell Ward doesn't halve it.", "For a thousand years they struck in turn. Tonight he raised his hand, and they struck together.", { finisher: "hammers", keywords: { Saga: 1 } }),

    // ---- Artifacts --------------------------------------------------------------------------------------------------------------
    A("reckoning", "rune_axe", "Grandmother's Axe", 2, { attack: 1, health: 1, keywords: { Heirloom: 1 } }, `Equipped Unit gains +1 Attack and +1 Health. ${HEIR}`, "The head was replaced twice and the handle five times. It is the same axe. Do not argue."),
    A("forge", "kings_coat", "The Ninth King's Coat", 3, { health: 1, keywords: { Plate: 3, Heirloom: 1 } }, `Equipped Unit gains +1 Health and Plate (3). ${HEIR}`, "Eight kings wore it. It fits you, and that ought to worry you."),

    // ---- tokens (not in decks) -----------------------------------------------------------------------------------------------------
    U("works", "scrap_hound", "Scrap Hound", 1, 1, 1, 2, { ...C }, "Token. Dwarven Construct.", "Mostly kettle.", { token: true, draftHidden: true }),
    U("works", "rampart", "Rampart", 2, 0, 5, 0, { ...C, Taunt: 1 }, "Token. Dwarven Construct. Taunt. It can't move or attack.", "Somebody has already carved a face on it.", { token: true, draftHidden: true }),
    U("works", "dwarven_armoury", "Dwarven Armoury", 3, 0, 6, 0, { ...C, Armoury: 3 }, "Token. Dwarven Construct. Armoury: when it is raised and at the start of your turn, your Units within 2 are re-plated to 3 more than their own Plate. It can't move or attack.", "Racks to the ceiling, and every one of them numbered. Do not put it back in the wrong place.", { token: true, draftHidden: true })
  ];
  for (const card of CARDS) addCard(card, "dwarves-v0.196");
  const ids = CARDS.map((c) => c.id);

  // ---- ability help ------------------------------------------------------------------------------------------------------------
  const KEYWORDS = {
    Plate: ["Dwarves", "Plate (X): each hit on it in combat does X less damage (like Armour, at most half a hit is blocked). After every fight, attacking or attacked, it loses 2 Plate; at 0 the Plate is broken. A Unit can hold 6 at most."],
    DwarvenConstruct: ["Dwarves", "Built, not born. Poison does nothing to it, and Motsognir can turn it into a Dwarven Armoury."],
    Smith: ["Dwarves", "Smith (X): at the start of your turn, the Unit next to it with the least Plate gains Plate (X)."],
    Refit: ["Dwarves", "Refit (X): when played, it and each of your Units within 2 gain Plate (X)."],
    Reckoning: ["Dwarves", "+1 Attack against an enemy that has destroyed one of your Units."],
    Stonewalk: ["Dwarves", "It can walk onto Mountains, for 1 AP."],
    WellMiner: ["Dwarves", "If it stands on a Mana Well at the start of your turn, you gain 1 more Mana."],
    Heirloom: ["Dwarves", "When the Unit carrying it dies, the Artifact returns to your hand."],
    Armoury: ["Dwarves", "When it is raised and at the start of your turn, each of your Units within 2 is re-plated to 3 more than its own Plate. Two Armouries don't add up."],
    ForgeAura: ["Leader", `Your Units enter play and start your turns with at least Plate (${tuning.aura}).`],
    ForgedGlory: ["Leader", "Your Units add their Plate to their Attack, +3 at most (a Unit with 0 Attack stays at 0). Plate above 3 still blocks."],
    Unburdened: ["Leader", "When a Unit's Plate breaks, it gains 1 AP: at once on your turn, or at the start of your next turn."],
    RaiseArmoury: ["Leader", "Once a turn, for 1 AP: sacrifice one of your Dwarven Constructs. A Dwarven Armoury (0/6) rises on its tile."]
  };
  const LABELS = { DwarvenConstruct: "Dwarven Construct", WellMiner: "Well Miner", ForgeAura: "Forge-Aura", ForgedGlory: "Forged Glory", RaiseArmoury: "Raise the Armoury" };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text, ...(LABELS[name] ? { label: LABELS[name] } : {}) };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- the Leader ----------------------------------------------------------------------------------------------------------------
  const MOTSOGNIR = {
    id: "dwarf_motsognir", faction: F, archetype: "forge", name: "Motsognir, Forged Glory", type: "Leader", attack: 2, health: 14, move: 2, range: 1, // v0.214: 14 Health (was 12) and an aura of 2 (was 1): 32% -> 53% of 112 bot games
    keywords: { SpellWard: 1, Plate: 3, ForgeAura: 1, ForgedGlory: 1, Unburdened: 1, RaiseArmoury: 1 },
    text: "Spell Ward. Plate (3). Forge-Aura: your Units start your turn with at least Plate (2). Forged Glory: your Units add their Plate to their Attack (+3 at most). Unburdened: when a Unit's Plate breaks, it gains 1 AP. Raise the Armoury (1 AP, once a turn): turn one of your Dwarven Constructs into a Dwarven Armoury, which re-plates your Units within 2 every turn.",
    flavour: "The first of them all. He made himself, he says, and nobody has found the seam."
  };
  {
    const art = helpers.placeholderArt(MOTSOGNIR);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: "dwarves", watermark: F };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...MOTSOGNIR, cardId: MOTSOGNIR.id, artist: "Placeholder", placeholderArt: true, archived: false };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.LEADER_DB[MOTSOGNIR.id] = entry;
  }
  if (Array.isArray(window.CornRoster?.playable) && !window.CornRoster.playable.includes(MOTSOGNIR.id)) window.CornRoster.playable.push(MOTSOGNIR.id);

  // ---- helpers ----------------------------------------------------------------------------------------------------------------------
  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const guard = (what, fn) => { try { return fn(); } catch (error) { console.warn(`Dwarves ${what}:`, error); return undefined; } };
  const kw = (u, name) => (u?.keywords?.[name] && hasKeyword(u, name) ? Number(keywordValue(u, name, 1)) || 1 : 0);
  const mineOf = (owner) => state.units.filter((u) => u.alive && u.owner === owner);
  const foesOf = (owner) => state.units.filter((u) => u.alive && isFoe(u.owner, owner));
  const isConstruct = (u) => !!u?.keywords?.DwarvenConstruct; // what it is made of: Silence doesn't change that
  const occupied = (h) => state.units.some((u) => u.alive && sameHex(u.pos, h));
  const lead = (owner, name) => state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && u.keywords?.[name] && hasKeyword(u, name));
  const names = (list) => list.map((u) => u.name).join(", ");
  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;

  // ---- Plate ------------------------------------------------------------------------------------------------------------------------
  const plateOf = (u) => Number(u?.keywords?.Plate) || 0;
  function setPlate(u, n) {
    n = u.statuses?.Melted ? 0 : Math.max(0, Math.min(tuning.cap, n)); // v0.212: Melted, it takes no Plate
    if (n) u.keywords.Plate = n; else delete u.keywords.Plate;
  }
  // A Unit's own Plate: what its card and its Artifacts say.
  function ownPlate(u) {
    let n = Number((db[u.cardId] || window.LEADER_DB[u.cardId])?.keywords?.Plate) || 0;
    for (const id of u.artifactCardIds || []) n = Math.max(n, Number(db[id]?.grants?.keywords?.Plate) || 0);
    return n;
  }
  function addPlate(list, n, why) {
    const got = list.filter((u) => u.alive && plateOf(u) < tuning.cap);
    for (const u of got) setPlate(u, plateOf(u) + n);
    if (got.length) log(`${why}: Plate (${n}) for ${names(got)}.`);
    window.CornDwarfDragons?.plated(got); // v0.198: it wakes them
  }
  // Losing Plate. At 0 it is broken, and Motsognir's Units feel lighter for it.
  function losePlate(u, n) {
    const before = plateOf(u);
    if (!before || !u.alive) return 0;
    setPlate(u, before - n);
    if (plateOf(u)) return n;
    const light = u.move > 0 && lead(u.owner, "Unburdened");
    if (light && state.activePlayer === u.owner) u.remainingAP += 1; else if (light) u.lighterV196 = 1;
    log(`${u.name}'s Plate breaks.${light ? ` Unburdened, it gains 1 AP${state.activePlayer === u.owner ? "" : " at the start of its next turn"}.` : ""}`);
    return before;
  }
  // The Forge-Aura and the Armoury don't pile up turn after turn: they fill a Unit's Plate up to a line.
  function rePlate(owner) {
    const mine = mineOf(owner), racks = mine.filter((u) => kw(u, "Armoury")), aura = lead(owner, "ForgeAura") ? tuning.aura : 0;
    if (!aura && !racks.length) return;
    const fitted = [];
    for (const u of mine) {
      const near = !kw(u, "Armoury") && racks.some((a) => distance(a.pos, u.pos) <= tuning.armouryReach);
      const line = Math.min(tuning.cap, near ? Math.max(aura, ownPlate(u) + tuning.armoury) : aura);
      if (plateOf(u) >= line) continue;
      setPlate(u, line);
      if (near) fitted.push(u);
    }
    if (fitted.length) log(`The Dwarven Armoury re-plates ${names(fitted)}.`);
  }

  const previousArmour = armourReduction;
  armourReduction = function (defender) {
    return previousArmour.apply(this, arguments) + kw(defender, "Plate");
  };
  // The Attack a Unit has only because of its Plate (Forged Glory). At most 3 since v0.202.1: with 5 or 6 Plate a 2-Mana Unit
  // hit a Leader for 7 or 8. In 12 trial games with the cap he won as often (7), and no Unit of 4 Mana or less hit for 8.
  const gloryOf = (u) => (u?.keywords?.Plate && live() && lead(u.owner, "ForgedGlory") ? Math.min(tuning.glory, kw(u, "Plate")) : 0);
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    let value = previousAttackValue.apply(this, arguments);
    if (!unit?.keywords || !live()) return value;
    if (unit.reckoningV196) value += 1;
    if (value > 0) value += gloryOf(unit);
    return value;
  };

  // ---- Reckoning, and what a fight does to Plate -----------------------------------------------------------------------------------------
  const wronged = (foe, owner) => !!foe?.slewV196?.[owner]; // it has destroyed one of owner's Units
  const reckonsWith = (u, foe) => !!u && kw(u, "Reckoning") > 0 && wronged(foe, u.owner);
  function withReckoning(a, b, fn) {
    const mad = [];
    if (reckonsWith(a, b)) mad.push(a);
    if (reckonsWith(b, a)) mad.push(b);
    for (const u of mad) u.reckoningV196 = 1;
    try { return fn(); } finally { for (const u of mad) delete u.reckoningV196; }
  }
  const remember = (killer, victim) => { if (killer && victim.type !== "Leader") (killer.slewV196 ||= {})[victim.owner] = (killer.slewV196[victim.owner] || 0) + 1; };
  const previousResolveAttack = resolveAttack;
  resolveAttack = function (attacker, defender) {
    if (!live() || !attacker?.alive || !defender?.alive) return previousResolveAttack.apply(this, arguments);
    const args = arguments, self = this, standing = state.units.filter((u) => u.alive && u !== attacker);
    const result = withReckoning(attacker, defender, () => previousResolveAttack.apply(self, args));
    guard("fight", () => {
      for (const u of standing) if (!u.alive && isFoe(u.owner, attacker.owner)) remember(attacker, u);
      if (!attacker.alive) remember(defender, attacker);
      for (const u of [attacker, defender]) if (u.alive && plateOf(u) && !window.CornDwarfLeaders?.movedOn(u)) losePlate(u, tuning.wear);
    });
    return result;
  };
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      if (!live() || !attacker || !target) return previousForecast.apply(this, arguments);
      const args = arguments, self = this;
      return withReckoning(attacker, target, () => previousForecast.apply(self, args));
    };
    for (const k of Object.keys(previousForecast)) v065CombatForecast[k] = previousForecast[k];
  }

  // ---- Stonewalk, and Constructs against Poison ------------------------------------------------------------------------------------------
  const previousMovementCost = movementCost;
  movementCost = function (unit, dest) {
    if (unit?.keywords?.Stonewalk && terrainAt(dest) === Terrain.MOUNTAIN && hasKeyword(unit, "Stonewalk")) return 1;
    return previousMovementCost.apply(this, arguments);
  };
  const previousApplyStatus = applyStatus;
  applyStatus = function (unit, name) {
    if (name === "Poison" && isConstruct(unit)) { log(`${unit.name} is a Dwarven Construct: Poison does nothing to it.`); return undefined; }
    return previousApplyStatus.apply(this, arguments);
  };

  // ---- arriving, and the start of the turn ----------------------------------------------------------------------------------------------
  function spawn(id, owner, spot, why) {
    const u = makeUnitFromCard(db[id], owner, { ...spot });
    u.cardId = id;
    state.units.push(u);
    log(`${why}: ${u.name} at (${spot.q},${spot.r}).`);
    return u;
  }
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function () {
    const before = new Set(state.units), owner = state.activePlayer;
    const result = previousPlayUnit.apply(this, arguments);
    guard("play", () => {
      const fresh = state.units.filter((u) => !before.has(u) && u.alive);
      if (!fresh.length) return;
      for (const u of fresh) {
        const n = kw(u, "Refit");
        if (n) addPlate(mineOf(owner).filter((a) => distance(a.pos, u.pos) <= tuning.refitReach && !kw(a, "Armoury")), n, `${u.name}'s Refit`);
      }
      rePlate(owner);
    });
    return result;
  };
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    guard("start of turn", () => {
      if (!live() || state.winner) return;
      rePlate(playerId);
      const mine = mineOf(playerId), player = state.players[playerId];
      for (const u of mine) {
        if (u.lighterV196) { delete u.lighterV196; if (!u.statuses?.Stun) u.remainingAP += 1; }
        const smith = kw(u, "Smith");
        if (smith) {
          const next = mine.filter((a) => a !== u && distance(a.pos, u.pos) === 1 && !kw(a, "Armoury") && plateOf(a) < tuning.cap)
            .sort((a, b) => (a.attack > 0 ? 0 : 1) - (b.attack > 0 ? 0 : 1) || plateOf(a) - plateOf(b))[0];
          if (next) addPlate([next], smith, `${u.name} at the anvil`);
        }
        if (kw(u, "WellMiner") && v061ManaWells().some((w) => sameHex(w.pos || w, u.pos))) { player.manaCurrent += 1; log(`${u.name} brings up 1 more Mana.`); }
      }
    });
    return result;
  };

  // ---- Heirloom ----------------------------------------------------------------------------------------------------------------------------
  const previousCleanup = cleanupDead;
  cleanupDead = function () {
    const bearers = live() ? state.units.filter((u) => u.alive && u.artifactCardIds?.length) : [];
    const result = previousCleanup.apply(this, arguments);
    guard("heirloom", () => {
      for (const u of bearers) {
        if (u.alive) continue;
        const p = state.players[u.owner];
        for (const id of u.artifactCardIds) {
          if (!p || !db[id]?.grants?.keywords?.Heirloom) continue;
          const at = p.graveyard.lastIndexOf(id);
          if (at < 0) continue;
          p.graveyard.splice(at, 1);
          p.hand.push(id);
          log(`Heirloom: ${db[id].name} returns to ${u.owner}'s hand.`);
        }
      }
    });
    return result;
  };

  // ---- Raise the Armoury: Motsognir's button -------------------------------------------------------------------------------------------------
  const RAISE_MODE = "raise_armoury_v196";
  const raisable = (owner) => mineOf(owner).filter((u) => isConstruct(u) && u.type !== "Leader" && u.cardId !== "dwarf_dwarven_armoury");
  function raiseBlocker(unit) {
    if (!unit?.alive || unit.owner !== state.activePlayer || !unit.keywords?.RaiseArmoury) return "no";
    if (isSilenced(unit)) return `${unit.name} is Silenced and cannot raise an Armoury.`;
    if (unit.statuses?.Stun) return `${unit.name} is Stunned.`;
    if (unit.raisedV196 === turnNow()) return "An Armoury has already been raised this turn.";
    if ((unit.remainingAP || 0) < 1) return "Raise the Armoury needs 1 AP.";
    if (!raisable(unit.owner).length) return "You have no Dwarven Construct to turn into an Armoury.";
    return "";
  }
  function raiseArmoury(unit, target) {
    const spot = { ...target.pos }, owner = unit.owner;
    unit.remainingAP -= 1;
    unit.raisedV196 = turnNow();
    target.health = 0;
    log(`${unit.name} gives ${target.name} to the forge.`);
    cleanupDead();
    if (occupied(spot)) return;
    spawn("dwarf_dwarven_armoury", owner, spot, "Raise the Armoury");
    rePlate(owner);
  }
  let raiseCache = null;
  function beginRaise(unit) {
    const blocker = raiseBlocker(unit);
    if (blocker) { setMessage(blocker); return render(); }
    const list = raisable(unit.owner);
    mode = RAISE_MODE;
    raiseCache = { ...emptyLegalCache(), spellRange: list.map((u) => ({ ...u.pos })), spellTileTargets: list.map((u) => ({ ...u.pos })), cardTargets: list };
    legalCache = raiseCache;
    setMessage(`${unit.name}: choose one of your Dwarven Constructs to turn into an Armoury (1 AP).`);
    render();
  }
  const previousOnHexClick = onHexClick;
  onHexClick = function (h) {
    if (mode !== RAISE_MODE) return previousOnHexClick.apply(this, arguments);
    const unit = selectedUnit(), target = state.units.find((u) => u.alive && sameHex(u.pos, h));
    mode = "unit";
    raiseCache = null;
    if (!unit || raiseBlocker(unit) || !target || !raisable(unit.owner).includes(target)) setMessage("No Armoury raised: choose one of your Dwarven Constructs.");
    else raiseArmoury(unit, target);
    render();
  };
  const previousRenderBoard = renderBoard; // render() rebuilds legalCache for the modes it knows; keep these targets lit
  renderBoard = function () {
    if (mode === RAISE_MODE && raiseCache) legalCache = raiseCache;
    return previousRenderBoard.apply(this, arguments);
  };
  const previousExpendSelected = expendSelected;
  expendSelected = function () {
    const unit = selectedUnit();
    if (unit?.keywords?.RaiseArmoury) return beginRaise(unit);
    return previousExpendSelected.apply(this, arguments);
  };
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      if (!unit?.keywords?.RaiseArmoury) return previousAbilityInfo.apply(this, arguments);
      const blocker = raiseBlocker(unit);
      return { label: "Raise Armoury", enabled: !blocker, hint: blocker || `${unit.name}: turn one of your Dwarven Constructs into an Armoury (1 AP).`, kind: "expend" };
    };
  }

  // ---- Spells --------------------------------------------------------------------------------------------------------------------------------
  const hammersOf = (owner) => mineOf(owner).filter((u) => plateOf(u) > 0);
  const previousSpellTargets = legalSpellTargets;
  legalSpellTargets = function (cardId) {
    const out = previousSpellTargets.apply(this, arguments);
    // v0.206 (the user's call): the Leader still casts Every Hammer at Once, but at an enemy near any of its Units with Plate,
    // for they are the hammers. Cloak, Spellveil and cover count as if that Unit were casting.
    if (tuning.hammersReach && db[cardId]?.effect?.kind === "dwarf_hammers" && Array.isArray(out)) {
      const [, owner, source] = arguments, found = new Set(source && !plateOf(source) ? [] : out); // a caster with no Plate is no hammer
      for (const u of source ? hammersOf(owner) : []) if (u !== source) for (const f of previousSpellTargets.call(this, cardId, owner, u)) if (distance(u.pos, f.pos) <= tuning.hammersReach) found.add(f);
      return state.units.filter((u) => found.has(u));
    }
    return db[cardId]?.constructOnlyV196 && Array.isArray(out) ? out.filter((u) => isConstruct(u) && u.type !== "Leader") : out;
  };
  // The board shows it: every tile within reach of a hammer lights up, and the messages say what counts.
  const isHammers = (card) => !!tuning.hammersReach && card?.effect?.kind === "dwarf_hammers";
  const outOfReach = (card) => isHammers(card) ? `${card.name} has no target yet: an enemy must stand within ${tuning.hammersReach} of one of your Units with Plate.` : "";
  if (typeof v111CardTargetText === "function") {
    const previousTargetText = v111CardTargetText;
    v111CardTargetText = function (card) {
      return isHammers(card) ? `Cast by your Leader, from anywhere. Choose an enemy Unit or Leader within ${tuning.hammersReach} of one of your Units with Plate.` : previousTargetText.apply(this, arguments);
    };
  }
  if (typeof previewForSpellSource === "function") {
    const previousPreview = previewForSpellSource;
    previewForSpellSource = function (source, card) {
      const cache = previousPreview.apply(this, arguments);
      if (source && isHammers(card)) {
        cache.spellRange = []; // not the caster's own reach: he may have no Plate left
        for (const u of hammersOf(source.owner)) for (const h of cellsWithinRange(u.pos, tuning.hammersReach)) if (!cache.spellRange.some((c) => sameHex(c, h))) cache.spellRange.push(h);
      }
      return cache;
    };
  }
  if (typeof chooseSpellSource === "function") {
    const previousSource = chooseSpellSource;
    chooseSpellSource = function (cardIndex) {
      const result = previousSource.apply(this, arguments), card = db[activePlayer()?.hand?.[cardIndex]];
      if (mode === "spell_target" && isHammers(card)) setMessage(`${card.name}: choose an enemy within ${tuning.hammersReach} of one of your Units with Plate.`);
      return result;
    };
  }
  if (typeof v028ExplainSpellTargetIssue === "function") {
    const previousExplain = v028ExplainSpellTargetIssue;
    v028ExplainSpellTargetIssue = function (cardId, owner, source, target) {
      const said = previousExplain.apply(this, arguments);
      return isHammers(db[cardId]) && /outside|range/i.test(said) ? `${target.name} is out of reach: it must stand within ${tuning.hammersReach} of one of your Units with Plate.` : said;
    };
  }
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    const kind = effect?.kind || "";
    if (!kind.startsWith("dwarf_")) return previousResolve.apply(this, arguments);
    const owner = state.activePlayer, amount = Number(effect.amount || 0);
    if (!target) return undefined;
    if (kind === "dwarf_plate") addPlate(mineOf(owner).filter((u) => u === target || (effect.radius && distance(u.pos, target.pos) <= effect.radius)), amount, card.name);
    else if (kind === "dwarf_salvage") {
      target.health = 0;
      log(`${card.name}: ${target.name} is taken apart.`);
      cleanupDead();
      for (let i = 0; i < effect.draw; i++) drawCard(owner);
    } else if (kind === "dwarf_shatter") {
      const by = mineOf(owner).filter((u) => distance(u.pos, target.pos) === 1 && plateOf(u)).sort((a, b) => plateOf(b) - plateOf(a))[0];
      dealDamage(null, target, Math.min(tuning.shatterMost, amount + plateOf(by)), `${card.name} damage`);
      if (by) losePlate(by, tuning.cap);
    } else if (kind === "dwarf_rampart") {
      const foe = foesOf(owner).sort((a, b) => distance(a.pos, target.pos) - distance(b.pos, target.pos))[0];
      const spot = neighbors(target.pos).filter((h) => isPlayableCell(h) && !occupied(h) && terrainAt(h) !== Terrain.MOUNTAIN).sort((a, b) => (foe ? distance(a, foe.pos) - distance(b, foe.pos) : 0))[0];
      if (spot) { spawn("dwarf_rampart", owner, spot, card.name); rePlate(owner); } else log(`${card.name}: no room next to ${target.name}.`);
    } else if (kind === "dwarf_book") {
      for (let i = 0; i < (foesOf(owner).some((u) => wronged(u, owner)) ? effect.bonus : amount); i++) drawCard(owner);
    } else if (kind === "dwarf_settle") {
      const owed = wronged(target, owner);
      dealDamage(null, target, !owed ? amount : target.type === "Leader" ? effect.bonus : Math.max(99, target.health), `${card.name}${owed && target.type !== "Leader" ? " destroys it" : " damage"}`);
    } else if (kind === "dwarf_seal") {
      const works = mineOf(owner).filter(isConstruct);
      for (const foe of foesOf(owner)) {
        const shut = works.some((w) => distance(w.pos, foe.pos) === 1);
        dealDamage(null, foe, shut ? effect.bonus : amount, `${card.name} damage`);
        if (shut && foe.health > 0) applyStatus(foe, "Root", 1, 1);
      }
    } else if (kind === "dwarf_hammers") {
      let sum = 0;
      for (const u of mineOf(owner)) { const n = plateOf(u); if (n) { sum += n; losePlate(u, tuning.cap); } }
      log(`${card.name}: ${sum} Plate breaks as one.`);
      const strike = () => dealDamage(null, target, Math.min(tuning.hammersMost, sum), `${card.name} damage`), ward = window.CornLeaderRulesV0152?.throughWard;
      if (ward) ward(strike); else strike();
    }
    cleanupDead();
    return undefined;
  };

  // ---- the deck --------------------------------------------------------------------------------------------------------------------------------
  const x = (n, list) => list.split(" ").flatMap((id) => Array(n).fill(`dwarf_${id}`));
  const DECK = [
    ...x(2, "cog_hound bellows_apprentice quick_rivets gate_warden hammer_thane reckoner tinkerer hammer_and_tongs shatterplate long_ledger"),
    ...x(2, "iron_ram anvil_smith bolt_thrower tunnel_fighter cave_in oathkeeper forge_priest halls_guardian master_builder"),
    ...x(1, "tunnel_scout scrap_and_salvage raise_the_rampart rune_axe well_miner kings_coat settle_the_score steam_behemoth deep_thane iron_ancestor the_hold_is_sealed every_hammer_at_once")
  ];
  window.DECK_DB[`leader_${MOTSOGNIR.id}`] = {
    id: `leader_${MOTSOGNIR.id}`, name: "Motsognir deck", faction: F, leader: MOTSOGNIR.id, targetSize: DECK.length,
    cardIds: DECK, leaderDeck: true, notes: `Built around ${MOTSOGNIR.name}: ${MOTSOGNIR.text}`
  };
  if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[MOTSOGNIR.id] = DECK;

  // ---- faction data and the setup screens --------------------------------------------------------------------------------------------------------
  if (window.FACTION_DB && !window.FACTION_DB[F]) window.FACTION_DB[F] = { id: F, emblem: "⚒", colour: "#d8925c", theme: "Plate, Constructs, smiths and long memories" };
  if (window.CornLeaders?.ARCHETYPES) window.CornLeaders.ARCHETYPES[F] = { forge: { name: "Forge", leader: MOTSOGNIR.id, text: "Plate is both shield and hammer: hit hard while it lasts, step back to the Armoury, and go again." } };
  if (window.CornDraft?.CORE) window.CornDraft.CORE[F] = "cog_hound cog_hound bellows_apprentice gate_warden hammer_thane reckoner tinkerer iron_ram quick_rivets cave_in".split(" ").map((id) => `dwarf_${id}`);
  if (Array.isArray(window.CornSim?.FACTIONS) && !window.CornSim.FACTIONS.includes(F)) window.CornSim.FACTIONS.push(F);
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

  // ---- board look -------------------------------------------------------------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    .unit-token.v067-token.unit-faction-dwarves .body { fill: rgba(58, 38, 28, .97); stroke: #e0a070; }
    .unit-faction-dwarves .v067-token-ring { stroke: rgba(224, 160, 112, .95); }
    .unit-faction-dwarves .v067-token-glyph { fill: #ffe6d2; }
    [data-faction="Dwarves"] { --fc: #d8925c; --fd: #3a2418; }
    .vp-f-dwarves { --vp-faction: #d8925c; }`;
  document.head.appendChild(style);

  window.CornDwarves = { outOfReach, version: VERSION, ids, tuning, keywords: Object.keys(KEYWORDS), plateOf, gloryOf, setPlate, addPlate, rePlate, losePlate, remember, raiseBlocker, raiseArmoury, wronged };
})();
