// v0.154 Draw package (playtest note: "We need few more draw cards or existing ones
// can appear more to help curve").
//
// - Five draw Units, one per faction, each drawing the way its faction does. Each is a
//   fair (slightly small) body on its own; the condition only adds the card.
//     Quartermaster (Humanum)  Muster: draw if you control 3+ other Units.
//     Seed Keeper   (Elphin)   draw if played on or next to Forest.
//     Tide Scryer   (Nereids)  Absorb: draw if played on Water or Flood (Flood is used up).
//     Ash Oracle    (Daemons)  draw when it dies (pairs with Sacrifice).
//     Wind Scout    (Sylphs)   draw, then put your most expensive card on the bottom.
// - Deck swaps so every playable 50-card deck has 6–8 draw cards (it had 1–6).
(function () {
  "use strict";
  const VERSION = "0.154.0";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB) return;

  const CARDS = [
    { id: "humanum_quartermaster", name: "Quartermaster", faction: "Humanum", type: "Unit", cost: 3, attack: 2, health: 3, move: 2, range: 1,
      keywords: {}, drawRule: "muster",
      text: "Muster: when played, if you control 3 or more other Units, draw 1.",
      flavour: "A full camp is a fed camp. A fed camp marches." },
    { id: "elphin_seed_keeper", name: "Seed Keeper", faction: "Elphin", type: "Unit", cost: 2, attack: 1, health: 3, move: 2, range: 1,
      keywords: { Forestwalk: 1 }, drawRule: "forest",
      text: "Forestwalk. When played on or next to Forest, draw 1.",
      flavour: "Every seed remembers the tree it will become." },
    { id: "nereid_tide_scryer", name: "Tide Scryer", faction: "Nereids", type: "Unit", cost: 2, attack: 2, health: 2, move: 2, range: 1,
      keywords: { Waterwalk: 1 }, drawRule: "absorb",
      text: "Waterwalk. Absorb: when played on Water or Flood, draw 1 (a Flood tile is used up).",
      flavour: "She reads the ripples before the stone is thrown." },
    { id: "daemon_ash_oracle", name: "Ash Oracle", faction: "Daemons", type: "Unit", cost: 2, attack: 2, health: 1, move: 2, range: 1,
      keywords: {}, drawRule: "death",
      text: "When this dies, draw 1.",
      flavour: "Its prophecies are written in what is left of it." },
    { id: "sylph_wind_scout", name: "Wind Scout", faction: "Sylphs", type: "Unit", cost: 1, attack: 1, health: 1, move: 2, range: 1,
      keywords: { Flying: 1 }, drawRule: "filter",
      text: "Flying. When played, draw 1, then put the most expensive card in your hand on the bottom of your deck.",
      flavour: "It brings back news, and leaves the heavy things behind." }
  ];

  for (const card of CARDS) {
    if (db[card.id]) continue;
    const entry = { ...card, cardId: card.id, archetype: "core" };
    if (helpers?.placeholderArt) {
      const art = helpers.placeholderArt(card);
      const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
      const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
      helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
      Object.assign(entry, { artist: "Placeholder", placeholderArt: true });
      helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
      helpers.lockPicture(entry, ["vanity"], vanity);
    }
    db[card.id] = entry;
  }
  const ruleOf = (unit) => db[unit?.cardId]?.drawRule || null;

  // ---- the draw rules ---------------------------------------------------------------------
  function draw(owner, unit, why) {
    if (typeof drawCard !== "function" || !state.players[owner]) return;
    log(`${unit.name}: ${why}`);
    drawCard(owner);
  }
  function onPlayed(unit) {
    const rule = ruleOf(unit);
    if (!rule) return;
    const owner = unit.owner;
    if (rule === "muster") {
      const others = state.units.filter((u) => u.alive && u !== unit && u.owner === owner && u.type === "Unit").length;
      if (others >= 3) draw(owner, unit, `Muster (${others} other Units) — draw 1.`);
    } else if (rule === "forest") {
      const tiles = [unit.pos, ...neighbors(unit.pos)];
      if (tiles.some((h) => terrainAt(h) === Terrain.FOREST)) draw(owner, unit, "played by the Forest — draw 1.");
    } else if (rule === "absorb") {
      const t = terrainAt(unit.pos);
      if (t === Terrain.WATER || t === Terrain.FLOOD) {
        if (t === Terrain.FLOOD && typeof consumeFloodTile === "function") consumeFloodTile(unit.pos);
        draw(owner, unit, `Absorbs ${t === Terrain.FLOOD ? "the Flood" : "Water"} — draw 1.`);
      }
    } else if (rule === "filter") {
      draw(owner, unit, "draw 1.");
      const hand = state.players[owner].hand;
      if (!hand.length) return;
      let worst = 0;
      hand.forEach((id, i) => { if ((Number(db[id]?.cost) || 0) > (Number(db[hand[worst]]?.cost) || 0)) worst = i; });
      const [gone] = hand.splice(worst, 1);
      state.players[owner].deck.push(gone);
      log(`${unit.name} sends ${db[gone]?.name || gone} to the bottom of ${owner}'s deck.`);
    }
  }
  if (typeof playUnitCardAt === "function") {
    const previousPlay = playUnitCardAt;
    playUnitCardAt = function () {
      const before = new Set(state.units.map((u) => u.id));
      const result = previousPlay.apply(this, arguments);
      for (const unit of state.units) {
        if (!before.has(unit.id) && unit.alive) { try { onPlayed(unit); } catch (error) { console.warn("draw-units:", error); } }
      }
      return result;
    };
  }
  // Ash Oracle: watch for it leaving play, whatever killed it.
  if (typeof cleanupDead === "function") {
    const previousCleanup = cleanupDead;
    cleanupDead = function () {
      const watching = state.units.filter((u) => u.alive && ruleOf(u) === "death");
      const result = previousCleanup.apply(this, arguments);
      for (const unit of watching) {
        if (!unit.alive && !unit.oracleDrawn) { unit.oracleDrawn = true; draw(unit.owner, unit, "dies — draw 1."); }
      }
      return result;
    };
  }

  // ---- deck swaps ---------------------------------------------------------------------------
  const SWAPS = {
    nereid_ondine: { out: { nereid_deep_sting: 2, nereid_ancient_kraken: 1, nereid_tidal_bolt: 1, nereid_crushing_tide: 1 },
      in: { nereid_tide_augury: 1, nereid_siren_song: 2, nereid_tide_scryer: 2 } },
    nereid_leader: { out: { nereid_coral_warden: 2 }, in: { nereid_tide_scryer: 2 } },
    elphin_oakheart: { out: { elphin_thorn_scout: 2, elphin_shadowleaf_scout: 2 },
      in: { elphin_lifebloom: 1, elphin_grove_cleanse: 1, elphin_seed_keeper: 2 } },
    elphin_nyxa: { out: { elphin_ironroot_sentinel: 1, elphin_mossback_treant: 1 }, in: { elphin_seed_keeper: 2 } },
    humanum_darius: { out: { humanum_vanguard_squire: 2, humanum_lance_charge: 1 },
      in: { humanum_call_to_arms: 1, humanum_quartermaster: 2 } },
    humanum_seraphine: { out: { humanum_pinning_shot: 1, humanum_warhorse_barding: 2 },
      in: { humanum_war_council: 1, humanum_quartermaster: 2 } },
    daemon_karzul: { out: { daemon_imp_matron: 1, daemon_lesser_fiend: 2, daemon_gibbering_imp: 1 },
      in: { daemon_dark_tidings: 1, daemon_dark_pact: 1, daemon_ash_oracle: 2 } },
    daemon_malgrith: { out: { daemon_cinder_imp: 2 }, in: { daemon_ash_oracle: 2 } },
    sylph_zephyra: { out: { sylph_cliffside_watcher: 2 }, in: { sylph_wind_scout: 2 } },
    sylph_voltaris: { out: { sylph_skyborn_scout: 2 }, in: { sylph_wind_scout: 2 } }
  };
  for (const [leaderId, swap] of Object.entries(SWAPS)) {
    const deck = window.DECK_DB[`leader_${leaderId}`];
    if (!deck) continue;
    const ids = [...deck.cardIds];
    for (const [id, n] of Object.entries(swap.out)) {
      for (let i = 0; i < n; i++) {
        const at = ids.lastIndexOf(id);
        if (at < 0) { console.warn(`draw-units: ${deck.id} has no ${id} to swap out`); break; }
        ids.splice(at, 1);
      }
    }
    for (const [id, n] of Object.entries(swap.in)) for (let i = 0; i < n; i++) if (db[id]) ids.push(id);
    const before = deck.cardIds.length;
    deck.cardIds = ids;
    if (ids.length !== before) console.warn(`draw-units: ${deck.id} went from ${before} to ${ids.length} cards`);
  }

  window.CornDrawUnits = { version: VERSION, cards: CARDS.map((c) => c.id), swaps: SWAPS, onPlayed };
})();
