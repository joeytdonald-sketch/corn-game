// v0.120 — card expansion: staying power for Nereids, plus a board-breaker
// and a late-game threat for every starter deck.
//
// What this layer adds:
// - New cards (each with a placeholder picture until real art exists).
// - Two engine pieces the new cards need:
//     * "area" spell effects: hit the target and every enemy next to it.
//     * Tidemend (X): at the start of your turn, a Unit on Water or Flood heals X.
// - Number changes to three Nereid cards.
// - New starter deck lists (each stays at 30 cards).
// - The Playtest Bot aims area spells at the biggest cluster of enemies.
//
// The reasons for each change, and the simulator results, are in
// docs/card_expansion_v0_120.md.
(function () {
  "use strict";

  const db = window.CARD_DB;
  const decks = window.DECK_DB;
  if (!db || !decks) return;

  // ---- placeholder art -------------------------------------------------------
  // A faction-coloured picture with the faction emblem and the card's name, so a
  // new card never shows a broken image. Replace by giving the card real art.
  const FACTION_LOOK = {
    Humanum: { top: "#4a3c18", bottom: "#1c160a", ink: "#f2dc8c", emblem: "♛" },
    Nereids: { top: "#123f4f", bottom: "#071a22", ink: "#8fe6f5", emblem: "≋" },
    Elphin: { top: "#1d4423", bottom: "#0a1a0c", ink: "#a6efa6", emblem: "♣" },
    Daemons: { top: "#5a1a10", bottom: "#1c0704", ink: "#ffb27a", emblem: "♦" }
  };
  function placeholderArt(card) {
    const look = FACTION_LOOK[card.faction] || { top: "#333", bottom: "#111", ink: "#ddd", emblem: "✦" };
    const name = String(card.name).replace(/[&<>"]/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <defs><radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="${look.top}"/><stop offset="1" stop-color="${look.bottom}"/></radialGradient></defs>
      <rect width="400" height="400" fill="url(#g)"/>
      <circle cx="200" cy="170" r="104" fill="none" stroke="${look.ink}" stroke-opacity=".28" stroke-width="3"/>
      <text x="200" y="212" text-anchor="middle" font-family="Georgia,serif" font-size="120" fill="${look.ink}" fill-opacity=".85">${look.emblem}</text>
      <text x="200" y="330" text-anchor="middle" font-family="Georgia,serif" font-size="30" fill="${look.ink}">${name}</text>
      <text x="200" y="364" text-anchor="middle" font-family="system-ui,sans-serif" font-size="17" letter-spacing="3" fill="${look.ink}" fill-opacity=".6">ART TO COME</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  // ---- new cards ------------------------------------------------------------
  const NEW_CARDS = [
    // Nereids: staying power
    {
      id: "nereid_tidal_renewal", name: "Tidal Renewal", faction: "Nereids", type: "Spell", cost: 2, target: "ally",
      effects: [{ kind: "heal", amount: 3 }, { kind: "cleanse" }],
      text: "Heal (3). Cleanse.",
      flavour: "The sea gives back what it takes."
    },
    {
      id: "nereid_coral_warden", name: "Coral Warden", faction: "Nereids", type: "Unit", cost: 3,
      attack: 2, health: 4, move: 2, range: 1, keywords: { Waterwalk: 1, Tidemend: 2 },
      text: "Waterwalk. Tidemend (2).",
      flavour: "Coral grows back. So does she."
    },
    // Nereids: board-breaker and late threat
    {
      id: "nereid_maelstrom", name: "Maelstrom", faction: "Nereids", type: "Spell", cost: 5, target: "enemy",
      effect: { kind: "area", amount: 1, status: "Stun", duration: 1, radius: 1, floodCenter: true },
      text: "Deal 1 damage and Stun (1) to target enemy and each enemy next to it. Flood the target's tile.",
      flavour: "Everything the current touches, it keeps."
    },
    {
      id: "nereid_leviathan", name: "Leviathan of the Deep", faction: "Nereids", type: "Unit", cost: 6,
      attack: 5, health: 7, move: 2, range: 1, keywords: { Waterwalk: 1, Tidemend: 2 },
      text: "Waterwalk. Tidemend (2).",
      flavour: "The deep sends one answer."
    },
    // Humanum: board-breaker, late threat, refuel
    {
      id: "humanum_judgement_of_dawn", name: "Judgement of Dawn", faction: "Humanum", type: "Spell", cost: 6, target: "enemy",
      effect: { kind: "area", amount: 2, radius: 1 },
      text: "Deal 2 damage to target enemy and each enemy next to it.",
      flavour: "At first light, every shadow is counted."
    },
    {
      id: "humanum_lionheart_champion", name: "Lionheart Champion", faction: "Humanum", type: "Unit", cost: 6,
      attack: 5, health: 6, move: 2, range: 1, keywords: { Shield: 1, Cleave: 1 },
      text: "Shield. Cleave.",
      flavour: "Where the banner falls, she lifts it."
    },
    {
      id: "humanum_call_to_arms", name: "Call to Arms", faction: "Humanum", type: "Spell", cost: 3, target: "ally",
      effect: { kind: "draw", amount: 2 },
      text: "Draw 2 cards.",
      flavour: "The muster bell never rings once."
    },
    // Elphin: board-breaker and late threat (Grove Cleanse, which already exists, joins the deck too)
    {
      id: "elphin_wrath_of_the_wildwood", name: "Wrath of the Wildwood", faction: "Elphin", type: "Spell", cost: 6, target: "enemy",
      effect: { kind: "area", amount: 2, status: "Root", duration: 1, radius: 1 },
      text: "Deal 2 damage and Root (1) to target enemy and each enemy next to it.",
      flavour: "The forest rises all at once."
    },
    // A melee giant, not another archer: a 6-mana Ranged (4) shooter (tested as
    // "Elder Moonbow") won Elphin 34 of 40 games against Humanum.
    {
      id: "elphin_heartwood_colossus", name: "Heartwood Colossus", faction: "Elphin", type: "Unit", cost: 6,
      attack: 5, health: 6, move: 2, range: 1, keywords: { Armour: 1, Forestwalk: 1 },
      text: "Armour (1). Forestwalk.",
      flavour: "When the oldest tree walks, the forest walks with it."
    }
  ];

  // Older layers of game.js rewrite every card's picture paths from its id
  // (assets/art/<faction>/<id>.png). These cards have no files there yet, so
  // their picture fields are fixed to the placeholder and ignore those writes.
  function lockPicture(target, fields, value) {
    for (const field of fields) {
      Object.defineProperty(target, field, { get: () => value, set: () => {}, enumerable: true, configurable: true });
    }
  }
  for (const card of NEW_CARDS) {
    const art = placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
    lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
    lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    lockPicture(entry, ["vanity"], vanity);
    db[card.id] = entry;
  }

  // ---- number changes ---------------------------------------------------------
  const tweak = (id, changes) => { if (db[id]) Object.assign(db[id], changes); };
  tweak("nereid_tideguard", { attack: 2 });  // 1/5 -> 2/5: matches Humanum's Oathkeeper
  tweak("nereid_siren_song", { cost: 2 });   // 3 -> 2 mana: Drowning Grip already does Stun + 1 damage for 3
  tweak("nereid_tidecaller", { health: 3 }); // 2/2 -> 2/3: a back-line shooter that survives one hit
  // +1 Health on the small bodies, so they survive a trade more often.
  tweak("nereid_stalker", { health: 3 });      // Daggerfin Stalker 3/2 -> 3/3
  tweak("nereid_water_sprite", { health: 2 }); // 1/1 -> 1/2
  tweak("nereid_wavewalker", { health: 4 });   // 2/3 -> 2/4
  tweak("nereid_water_wraith", { attack: 3, health: 5 }); // 2/4 -> 3/5: the deck's 4-drop

  // ---- keyword text --------------------------------------------------------------
  if (window.KEYWORD_DB) {
    window.KEYWORD_DB.Tidemend = { group: "Terrain", text: "At the start of your turn, if this Unit is on Water or Flood, heal X." };
  }
  if (typeof STATUS_RULES === "object" && STATUS_RULES) {
    STATUS_RULES.Tidemend = "At the start of your turn, if on Water or Flood, heal X.";
  }

  // ---- starter decks (30 cards each) ------------------------------------------
  // Each swap names what leaves and what comes in, so the lists stay readable.
  function swap(deckId, out, add) {
    const deck = decks[deckId];
    if (!deck) return;
    const ids = [...deck.cardIds];
    for (const id of out) {
      const at = ids.indexOf(id);
      if (at < 0) throw new Error(`Deck change: ${deckId} has no ${id} to remove.`);
      ids.splice(at, 1);
    }
    ids.push(...add);
    deck.cardIds = ids;
  }
  swap("nereids_starter",
    ["nereid_reef_scout", "nereid_shoal_skirmisher", "nereid_water_sprite", "nereid_echoing_wave", "nereid_cleansing_tide", "nereid_siren_silence"],
    ["nereid_tidal_renewal", "nereid_tidal_renewal", "nereid_coral_warden", "nereid_coral_warden", "nereid_maelstrom", "nereid_leviathan"]);
  swap("humanum_starter",
    ["humanum_shield_bearer", "humanum_vanguard_squire", "humanum_divine_blessing"],
    ["humanum_judgement_of_dawn", "humanum_lionheart_champion", "humanum_call_to_arms"]);
  swap("elphin_starter",
    ["elphin_rootling_guard", "elphin_thicket_grasp", "elphin_thorn_scout"],
    ["elphin_wrath_of_the_wildwood", "elphin_heartwood_colossus", "elphin_grove_cleanse"]);

  // ---- area spell effect ---------------------------------------------------------
  // { kind: "area", amount, radius, status?, duration?, floodCenter? }
  // Hits the target, then every enemy (of the caster) within radius of it.
  // Splash is not "targeted", so Cloak does not protect neighbours.
  function areaVictims(target, radius) {
    const caster = state.activePlayer;
    const centre = { ...target.pos };
    const others = state.units.filter((u) => u.alive && u !== target && u.owner !== caster && distance(u.pos, centre) <= radius);
    return { centre, victims: [target, ...others] };
  }
  const previousResolveSingle = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    if ((effect?.kind || "") !== "area") return previousResolveSingle.apply(this, arguments);
    const { centre, victims } = areaVictims(target, Number(effect.radius || 1));
    const amount = Number(effect.amount || 0);
    for (const unit of victims) {
      if (!unit.alive) continue;
      if (amount > 0) dealDamage(null, unit, amount, `${card.name} damage`);
    }
    cleanupDead();
    if (effect.status) {
      for (const unit of victims) if (unit.alive) applyStatus(unit, effect.status, effect.value || 0, effect.duration ?? null);
    }
    if (effect.floodCenter) {
      floodTile(centre);
      log(`${card.name} floods (${centre.q},${centre.r}).`);
    }
    log(`${card.name} hits ${victims.length} ${victims.length === 1 ? "enemy" : "enemies"}.`);
  };

  // ---- Tidemend ----------------------------------------------------------------------
  function tidemend(playerId) {
    for (const unit of state.units) {
      if (!unit.alive || unit.owner !== playerId || unit.type === "Leader") continue;
      const amount = keywordValue(unit, "Tidemend", 0);
      if (!amount || unit.health >= unit.maxHealth) continue;
      const terrain = terrainAt(unit.pos);
      if (terrain !== Terrain.WATER && terrain !== Terrain.FLOOD) continue;
      healUnit(unit, amount);
      log(`${unit.name}'s Tidemend heals it on ${terrain}.`);
    }
  }
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (!state.winner) tidemend(playerId);
    return result;
  };

  // ---- bot: aim area spells at clusters ---------------------------------------------
  const isArea = (card) => [card?.effect, ...(card?.effects || [])].some((e) => e?.kind === "area");
  const previousChooseSpellTarget = v058ChooseSpellTarget;
  v058ChooseSpellTarget = function (card, targets, owner) {
    if (!isArea(card) || !targets?.length) return previousChooseSpellTarget.apply(this, arguments);
    const radius = Number(card.effect?.radius || 1);
    const score = (t) => state.units
      .filter((u) => u.alive && u.owner !== owner && distance(u.pos, t.pos) <= radius)
      .reduce((sum, u) => sum + (u.type === "Leader" ? 3 : 2) + (u.attack || 0) * 0.3, 0);
    return [...targets].sort((a, b) => score(b) - score(a))[0];
  };
  // Hold an area spell until it would hit at least two enemies.
  const previousCardPriority = v058CardPriority;
  v058CardPriority = function (card) {
    const base = previousCardPriority.apply(this, arguments);
    if (!isArea(card) || typeof state === "undefined" || !state) return base;
    const owner = state.activePlayer;
    const foes = state.units.filter((u) => u.alive && u.owner !== owner);
    const best = foes.reduce((m, t) => Math.max(m, foes.filter((u) => distance(u.pos, t.pos) <= 1).length), 0);
    return best >= 2 ? base + 40 : -9999;
  };
  const previousTryPlayCard = v058TryPlayCard;
  v058TryPlayCard = function () {
    // The bot only considers cards it can afford, so a held card is priced out
    // for this one decision and its cost restored straight after.
    const held = [...new Set(activePlayer().hand)].filter((id) => v058CardPriority(CARD_DB[id]) <= -9999);
    const costs = held.map((id) => [id, CARD_DB[id].cost]);
    for (const [id] of costs) CARD_DB[id].cost = 999;
    try {
      return previousTryPlayCard.apply(this, arguments);
    } finally {
      for (const [id, cost] of costs) CARD_DB[id].cost = cost;
    }
  };

  window.CornNewCards = { version: "0.120.0", cards: NEW_CARDS.map((c) => c.id), placeholderArt, lockPicture };
})();
