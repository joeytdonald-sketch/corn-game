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
//   Heads (X)   a Hydra attacks X times a turn (each attack costs AP). When damage
//               doesn't kill it, it grows a Head, up to 3 (2 for a Leader).
//   Sandbound   the price: off Sand and outside your zone, the Unit starts your turn
//               with 1 less AP (never below 1). Duneborn are slow until the desert spreads.
//   Mirage      the first damage it would take each turn is ignored.
//   Glass       Yusef's Sun-Glass and the Glasswright fuse a Sand tile into Glass until
//               the caster's next turn: a Unit on Glass takes 1 damage at the start of its
//               turn and can't Burrow.
// Two Leaders: Sehkara, Mother of Hydras (Hydras and Burrow) and Yusef, Sand Seer
// (Sun, Glass and Mirages). 34 cards, two 50-card Leader decks, a 30-card starter deck,
// a draft core, two Saga Spells and a finisher, and bot support.
(function () {
  "use strict";

  const VERSION = "0.160.0";
  const helpers = window.CornNewCards;
  const addCard = window.CornExpansionCards?.addCard;
  const db = window.CARD_DB;
  if (!db || !window.DECK_DB || !window.LEADER_DB || !helpers || !addCard || typeof Terrain === "undefined") return;
  const F = "Duneborn";
  const SAND = Terrain.SAND || "Sand";
  const tuning = { sandShare: 0.3, glassRounds: 1, sunGlassReach: 3, maxHatchlings: 2, headCap: 3, leaderHeadCap: 2 };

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
    U("hydra", "dune_hydra_hatchling", "Hydra Hatchling", 1, 1, 2, { Heads: 1, Sandbound: 1 },
      { text: "Heads (1). Sandbound.", flavour: "Cut off its head and it thanks you for the room." }),
    U("hydra", "dune_skitter", "Dune Skitter", 1, 1, 2, { Erode: 1, Sandbound: 1 },
      { text: "Erode. Sandbound.", flavour: "Where it scuttles, the ground forgets it was ever green." }),
    U("hydra", "dune_scarab_swarm", "Scarab Swarm", 2, 1, 3, { Swarm: 1, Sandbound: 1 },
      { text: "Swarm: when played, a Scarab (1/1) joins it on an empty tile next to it, or two if it is played on Sand. Sandbound.", flavour: "One beetle is a curiosity. The rest is weather." }),
    U("hydra", "dune_sand_wurmling", "Sand Wurmling", 2, 2, 2, { Burrow: 1, Sandbound: 1 },
      { text: "Burrow. Sandbound.", flavour: "You feel it before you see it. Then you don't see it at all." }),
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
    U("hydra", "dune_burrowing_wyrm", "Burrowing Wyrm", 5, 5, 6, { Burrow: 1, Erode: 1, Sandbound: 1 },
      { text: "Burrow. Erode. Sandbound.", flavour: "The dunes move at night. Now you know why." }),
    U("hydra", "dune_hydra_broodmother", "Hydra Broodmother", 6, 4, 8, { Heads: 2, Clutch: 1, Sandbound: 1 },
      { text: "Heads (2). Clutch: when played, a Hydra Hatchling hatches on an empty tile next to it. Sandbound.", flavour: "Every egg is a promise. Every promise has teeth." }),
    S("hydra", "dune_swallowing_sands", "Swallowing Sands", 2, "enemy", { kind: "dune_swallow", amount: 2, bonus: 4 },
      { text: "Deal 2 damage to target enemy. If it stands on Sand, deal 4 instead and Root it (1).", flavour: "The desert opens its mouth, and closes it." }),
    S("hydra", "dune_regrowth", "Regrowth", 2, "ally", { kind: "dune_regrowth", amount: 3 },
      { text: "Heal (3) target allied Unit. If it has Heads, it grows another (up to 3).", flavour: "Cut one, two grow back. Heal one, three do." }),
    S("hydra", "dune_entomb", "Entomb", 5, "enemy_unit", { kind: "dune_entomb", amount: 4 },
      { text: "Deal 4 damage to target enemy Unit (not a Leader). If it stands on Sand, destroy it instead.", flavour: "The sand keeps what it takes." }),
    A("hydra", "dune_scarab_amulet", "Scarab Amulet", 2, { health: 1, keywords: { Burrow: 1 } },
      { text: "Equipped Unit gains +1 Health and Burrow.", flavour: "The beetle on the clasp still digs, if you listen." }),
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
      { text: "Glassmaker: when played, the Sand tile within 3 with the weakest enemy on it turns to Glass until your next turn. Sandbound.", flavour: "He blows the desert into windows, with whoever is standing on it." }),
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

    // ---- tokens (not in decks or drafts) -------------------------------------------------------------
    U("hydra", "dune_scarab", "Scarab", 1, 1, 1, { Sandbound: 1 },
      { token: true, draftHidden: true, text: "Sandbound.", flavour: "Click. Click. Click." })
  ];
  for (const card of CARDS) addCard(card, "duneborn-v0.160");
  const ids = CARDS.map((c) => c.id);

  // ---- keywords --------------------------------------------------------------------------------
  const KEYWORDS = {
    Sand: ["Terrain", "A destroyed tile. It never burns, never floods, and never becomes Forest or a Mountain again. Parched: a Unit on Sand can't be healed unless it is Duneborn."],
    Erode: ["Duneborn", "At the end of your turn, one tile next to this Unit turns to Sand (it picks an enemy's tile, then Water, Forest or fire). A Mountain cracks on the first Erode and turns to Sand on the second."],
    Burrow: ["Duneborn", "On Sand it is Burrowed: only adjacent enemies can attack it or target it with Spells (Cleanse and Purge reach it anywhere). Its first attack from the Sand surfaces it: +1 Attack for that strike, and it can be seen until its next turn. Glass stops it Burrowing."],
    Heads: ["Duneborn", "Heads (X): attacks up to X times a turn (each attack costs 1 AP). Whenever it takes damage and survives, it grows a Head, up to 3 (2 for a Leader)."],
    Sandbound: ["Duneborn", "Off Sand and outside your player zone, this Unit starts your turn with 1 less AP (never below 1)."],
    Parched: ["Duneborn", "A Unit standing on Sand can't be healed unless it is Duneborn."],
    Mirage: ["Duneborn", "The first damage it would take each turn is ignored."],
    Swarm: ["Duneborn", "When played, a Scarab (1/1) joins it on an empty tile next to it, or two if it is played on Sand."],
    Clutch: ["Duneborn", "When played, a Hydra Hatchling hatches on an empty tile next to it."],
    Glassmaker: ["Duneborn", "When played, the Sand tile within 3 with the weakest enemy on it turns to Glass until your next turn."],
    Glass: ["Terrain", "Sand fused by the sun, until its maker's next turn. A Unit on Glass takes 1 damage at the start of its turn and can't Burrow."],
    Watered: ["Duneborn", "Ignores Sandbound."],
    Brood: ["Leader", "At the start of your turn, if Sehkara stands on Sand and you have fewer than 2 Hydra Hatchlings, one hatches on an empty tile next to her."],
    SunGlass: ["Leader", "At the start of your turn, the Sand tile within 3 of Yusef with the weakest enemy on it turns to Glass until your next turn."]
  };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text, ...(name === "SunGlass" ? { label: "Sun-Glass" } : {}) };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- Leaders -------------------------------------------------------------------------------------
  const L = (id, archetype, name, attack, health, move, range, keywords, text, flavour) =>
    ({ id, faction: F, archetype, name, type: "Leader", attack, health, move, range, keywords, text, flavour });
  const LEADERS = [
    L("dune_sehkara", "hydra", "Sehkara, Mother of Hydras", 3, 13, 2, 1, { SpellWard: 1, Heads: 1, Brood: 1 },
      "Spell Ward. Heads (1). Brood: at the start of your turn, if Sehkara stands on Sand and you have fewer than 2 Hydra Hatchlings, one hatches on an empty tile next to her.",
      "She has buried a hundred husbands. Each grew back as a son."),
    L("dune_yusef", "sun", "Yusef, Sand Seer", 2, 12, 2, 2, { SpellWard: 1, Ranged: 2, SunGlass: 1 },
      "Spell Ward. Ranged (2). Sun-Glass: at the start of your turn, the Sand tile within 3 of Yusef with the weakest enemy on it turns to Glass until your next turn.",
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
  const isDuneborn = (u) => !!u && (db[u.cardId]?.faction === F || window.LEADER_DB?.[u.cardId]?.faction === F || factionOf(u.owner) === F);
  const unitOn = (h) => state.units.find((u) => u.alive && sameHex(u.pos, h)) || null;
  const foesOf = (owner) => state.units.filter((u) => u.alive && u.owner !== owner);
  const glass = () => (state.glassV160 = state.glassV160 || {});
  const cracked = () => (state.crackedV160 = state.crackedV160 || {});
  function isGlass(h) {
    if (!live() || !h) return false;
    const g = state.glassV160?.[k(h)];
    return !!g && state.turnNumber <= g.until && isSand(h);
  }

  // Turn a tile to Sand. Spells turn Mountains straight to Sand; Erode cracks them first.
  function makeSand(h, { erode = false } = {}) {
    if (!h || !isPlayableCell(h) || inZone(h) || isSand(h)) return false;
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
  function fuseGlass(owner, from, reach, why) {
    const picks = foesOf(owner).filter((u) => isSand(u.pos) && distance(u.pos, from) <= reach)
      .sort((a, b) => a.health - b.health || (a.type === "Leader") - (b.type === "Leader"));
    const target = picks[0];
    if (!target) return false;
    glass()[k(target.pos)] = { until: state.turnNumber + tuning.glassRounds, by: owner };
    log(`${why}: the Sand under ${target.name} at (${target.pos.q},${target.pos.r}) fuses into Glass.`);
    return true;
  }

  // ---- Erode: end of turn -------------------------------------------------------------------------
  function erodeScore(h, owner) {
    const u = unitOn(h);
    let s = 1;
    if (u && u.owner !== owner) s += 5;
    const t = terrainAt(h);
    if (t === Terrain.WATER || t === Terrain.FLOOD) s += 4;
    else if (t === Terrain.FOREST) s += 3;
    else if (t === Terrain.MOUNTAIN) s -= 0.5;
    if (state.flames?.[k(h)]) s += 3;
    return s;
  }
  function erodeFor(seat) {
    for (const u of state.units.filter((x) => x.alive && x.owner === seat && hasKeyword(x, "Erode"))) {
      const spot = neighbors(u.pos).filter((h) => isMainBoard(h) && !isSand(h))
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
      for (const [kk, g] of Object.entries(glass())) if (state.turnNumber > g.until) delete glass()[kk];
      for (const u of mine.filter((x) => isGlass(x.pos))) dealDamage(null, u, 1, "Glass burn");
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
      if (leader && hasKeyword(leader, "SunGlass")) fuseGlass(playerId, leader.pos, tuning.sunGlassReach, `${leader.name}'s Sun-Glass`);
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
        const now = keywordValue(target, "Heads", 1);
        if (now < cap) {
          target.keywords = { ...(target.keywords || {}), Heads: now + 1 };
          log(`${target.name} grows another Head (Heads ${now + 1}).`);
        }
      }
    } catch (error) { console.warn("Duneborn Heads:", error); }
    return result;
  };

  // ---- attacks: Burrow surfacing and extra Heads ----------------------------------------------------------
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    const burst = !!attacker && hasKeyword(attacker, "Burrow") && isSand(attacker.pos) && !attacker.surfacedV160 && !isGlass(attacker.pos);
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
        if (attacker.headsUsedV160 < keywordValue(attacker, "Heads", 1) && attacker.attacksMade > 0) attacker.attacksMade -= 1;
      }
    }
  };

  // The attack forecast (and the bots that use it) knows about Burrow's burst and Mirage.
  const mirageReady = (u) => !!u && (u.mirageVeilV160 || (hasKeyword(u, "Mirage") && !u.mirageUsedV160));
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      if (!attacker || !target) return previousForecast.apply(this, arguments);
      const burst = hasKeyword(attacker, "Burrow") && isSand(attacker.pos) && !attacker.surfacedV160 && !isGlass(attacker.pos);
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
        if (hasKeyword(unit, "Glassmaker") && !fuseGlass(unit.owner, unit.pos, 3, `${unit.name}'s Glassmaker`)) log(`${unit.name}: no enemy stands on Sand within 3, so nothing turns to Glass.`);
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
      const now = keywordValue(target, "Heads", 0);
      if (hasKeyword(target, "Heads") && now < tuning.headCap) {
        target.keywords = { ...(target.keywords || {}), Heads: now + 1 };
        log(`${target.name} grows another Head (Heads ${now + 1}).`);
      }
    } else if (kind === "dune_entomb") {
      if (isSand(target.pos) && target.type !== "Leader") {
        target.health = 0;
        log(`${card.name}: the sand swallows ${target.name} whole.`);
      } else dealDamage(null, target, amount, `${card.name} damage`);
    } else if (kind === "dune_veil") {
      target.mirageVeilV160 = true;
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
    return allCells().filter((h) => distance(source.pos, h) <= range && isMainBoard(h) && !(onlyMakesSand && Number(normalizedSpellEffects(card)[0]?.radius || 0) === 0 && isSand(h)));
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
    dune_sehkara: [
      ...x(2, "hydra_hatchling"), ...x(2, "skitter"), ...x(2, "scarab_swarm"), ...x(2, "sand_wurmling"), ...x(2, "strider"),
      ...x(2, "twin_hydra"), ...x(2, "warden"), ...x(2, "three_hydra"), ...x(2, "burrowing_wyrm"), ...x(2, "scout"),
      ...x(2, "caravan_trader"), ...x(2, "desertify"), ...x(2, "shifting_dunes"), ...x(2, "swallowing_sands"), ...x(2, "regrowth"),
      ...x(2, "read_the_dunes"), ...x(2, "entomb"), ...x(2, "sunsteel_khopesh"), ...x(2, "scarab_amulet"), ...x(2, "oasis_lost"),
      ...x(1, "tomb_guardian"), ...x(1, "hydra_broodmother"), ...x(1, "waterskin"), ...x(1, "great_sandstorm"), ...x(1, "the_desert_reclaims"),
      ...x(1, "sun_scorch"), ...x(1, "mirage_veil"), ...x(1, "dust_devil"), ...x(1, "sandstorm"), ...x(1, "colossus")
    ],
    dune_yusef: [
      ...x(2, "skitter"), ...x(2, "scout"), ...x(2, "dust_devil"), ...x(2, "mirage_dancer"), ...x(2, "caravan_trader"),
      ...x(2, "salt_witch"), ...x(2, "glasswright"), ...x(2, "warden"), ...x(2, "seer"), ...x(2, "desertify"),
      ...x(2, "shifting_dunes"), ...x(2, "mirage_veil"), ...x(2, "read_the_dunes"), ...x(2, "sun_scorch"), ...x(2, "sandstorm"),
      ...x(2, "oasis_lost"), ...x(2, "swallowing_sands"), ...x(2, "waterskin"), ...x(2, "strider"), ...x(2, "tomb_guardian"),
      ...x(1, "sand_wurmling"), ...x(1, "twin_hydra"), ...x(1, "colossus"), ...x(1, "burrowing_wyrm"), ...x(1, "entomb"),
      ...x(1, "scarab_amulet"), ...x(1, "sunsteel_khopesh"), ...x(1, "regrowth"), ...x(1, "great_sandstorm"), ...x(1, "the_desert_reclaims")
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

  window.CornDuneborn = { version: VERSION, ids, leaders: LEADERS.map((l) => l.id), tuning, isSand, isGlass, makeSand, sandShare, erodeFor };
})();
