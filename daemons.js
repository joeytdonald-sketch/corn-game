// v0.121 — Daemons: the fourth faction (draft), built around flame.
//
// New rules:
// - Flame tiles. A tile can be set aflame (not Water or Mountain; fire boils a Flood tile away). At the
//   start of a player's turn, each of their Units standing on Flame takes 2
//   damage, or heals 1 if it is Flameborn. A flame never hurts the Units of
//   the player who lit it. Flames burn out after 2 rounds. Flooding a tile
//   puts its flame out.
// - Flameborn: Flame heals this Unit instead of hurting it.
// - Ignite: when this Unit deals combat damage, the damaged Unit's tile is set aflame.
// - Last Wish effects (when the Unit dies, however it dies):
//     LastWishBlast (X): deal X damage to each enemy next to it.
//     LastWishIgnite: set its own tile aflame.
//     LastWishInferno: set its own tile and every tile next to it aflame.
// - Sacrifice spells destroy one of your own Units, which sets off its Last Wish.
// - Leader Azhkar's Brimstone Throne: at the start of your turn, set a tile
//   within 2 of Azhkar aflame (preferring one under an enemy). This keeps flames
//   appearing even on turns when no Daemon card is played.
//
// Also: Daemons in the setup screens (all four seats), a starter deck, the
// Leader, placeholder art, a flame overlay on the board, and Playtest Bot
// logic for the new spells. Design notes and results: docs/daemons_v0_121.md.
(function () {
  "use strict";

  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || !window.LEADER_DB || !helpers) return;

  // Tuning knobs (also on window.CornDaemons.tuning for simulator experiments).
  const tuning = { flameRounds: 2, flameDamage: 1, flameHeal: 1 };

  // ---- cards ------------------------------------------------------------------
  const unit = (id, name, cost, attack, health, extra) => ({
    id, name, faction: "Daemons", type: "Unit", cost, attack, health, move: 2, range: 1, keywords: {}, ...extra
  });
  const spell = (id, name, cost, extra) => ({ id, name, faction: "Daemons", type: "Spell", cost, ...extra });

  const CARDS = [
    unit("daemon_cinder_imp", "Cinder Imp", 1, 1, 2, {
      keywords: { LastWishBlast: 1, LastWishIgnite: 1 },
      text: "Last Wish: deal 1 damage to each enemy next to it and set its tile aflame.",
      flavour: "It laughs all the way down."
    }),
    unit("daemon_ember_whelp", "Ember Whelp", 1, 2, 2, {
      keywords: { Ignite: 1 }, text: "Ignite.", flavour: "Small, hungry, and very flammable."
    }),
    unit("daemon_ashborn_thrall", "Ashborn Thrall", 2, 2, 4, {
      keywords: { Flameborn: 1 }, text: "Flameborn.", flavour: "Forged in the pit, it remembers no other warmth."
    }),
    unit("daemon_pyre_zealot", "Pyre Zealot", 2, 2, 3, {
      keywords: { LastWishInferno: 1 },
      text: "Last Wish: set its tile and every tile next to it aflame.",
      flavour: "Her faith is the kindling."
    }),
    unit("daemon_hellhound", "Hellhound", 3, 3, 4, {
      move: 3, keywords: { Ignite: 1 }, text: "Ignite.", flavour: "Its trail smoulders for days."
    }),
    unit("daemon_brimstone_brute", "Brimstone Brute", 3, 2, 5, {
      keywords: { Taunt: 1, Flameborn: 1 }, text: "Taunt. Flameborn.", flavour: "Stand in the fire with it. See who leaves."
    }),
    unit("daemon_flame_warlock", "Flame Warlock", 3, 2, 4, {
      range: 2, keywords: { Ranged: 2, Ignite: 1 }, text: "Ranged (2). Ignite.", flavour: "Every word a spark."
    }),
    unit("daemon_infernal_martyr", "Infernal Martyr", 4, 3, 4, {
      keywords: { LastWishBlast: 2, LastWishInferno: 1 },
      text: "Last Wish: deal 2 damage to each enemy next to it, and set its tile and every tile next to it aflame.",
      flavour: "Death is only the fuse."
    }),
    unit("daemon_molten_warden", "Molten Warden", 5, 4, 6, {
      keywords: { Armour: 1, Flameborn: 1 }, text: "Armour (1). Flameborn.", flavour: "Its armour is still cooling."
    }),
    unit("daemon_abyssal_pyrelord", "Abyssal Pyrelord", 6, 5, 7, {
      keywords: { Flameborn: 1, Ignite: 1 }, text: "Flameborn. Ignite.", flavour: "The pit opens, and it climbs out burning."
    }),
    spell("daemon_scorched_earth", "Scorched Earth", 2, {
      target: "tile", targetRange: 3, effect: { kind: "ignite", target: "tile", radius: 1 },
      text: "Range 3. Set target tile and every tile next to it aflame.",
      flavour: "Nothing grows here now. Nothing needs to."
    }),
    spell("daemon_immolate", "Immolate", 1, {
      target: "ally", effects: [{ kind: "draw", amount: 1 }, { kind: "ignite", radius: 1 }, { kind: "sacrifice" }], // the Unit last: effects stop once the target dies
      text: "Destroy target allied Unit. Set its tile and each tile next to it aflame. Draw 1 card.", // v0.197.0: gives fire, where Blood for Fire gives Mana
      flavour: "A gift to the pyre is never wasted."
    }),
    spell("daemon_hellfire_bolt", "Hellfire Bolt", 2, {
      target: "enemy", effects: [{ kind: "ignite", radius: 0 }, { kind: "damage", amount: 2 }],
      text: "Deal 2 damage. Set the target's tile aflame.",
      flavour: "It burns twice: once in the air, once on the ground."
    }),
    spell("daemon_rain_of_cinders", "Rain of Cinders", 5, {
      target: "enemy", effect: { kind: "area", amount: 2, radius: 1, igniteAll: true },
      text: "Deal 2 damage to target enemy and each enemy next to it. Set their tiles aflame.",
      flavour: "The sky itself joins the war."
    })
  ];

  for (const card of CARDS) {
    const art = helpers.placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: "daemons", watermark: "Daemons" };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    db[card.id] = entry;
  }

  // ---- Leader ------------------------------------------------------------------
  const leader = {
    id: "daemon_azhkar", name: "Azhkar, the Ember Tyrant", faction: "Daemons", type: "Leader",
    attack: 3, health: 11, move: 2, range: 1,
    keywords: { Flameborn: 1, BrimstoneThrone: 1 },
    text: "Flameborn. Brimstone Throne: at the start of your turn, set a tile within 2 aflame."
  };
  {
    const art = helpers.placeholderArt(leader);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: "daemons", watermark: "Daemons" };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...leader, cardId: leader.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.LEADER_DB[leader.id] = entry;
  }

  // ---- starter deck (30) ---------------------------------------------------------
  const x = (n, id) => Array(n).fill(id);
  window.DECK_DB.daemons_starter = {
    id: "daemons_starter",
    name: "Daemons Starter Deck (draft)",
    faction: "Daemons",
    targetSize: 30,
    locked: true,
    description: "Flame tiles, Flameborn bodies that heal in fire, and Last Wish Units you sacrifice on purpose.",
    cardIds: [
      ...x(3, "daemon_cinder_imp"), ...x(2, "daemon_ember_whelp"), ...x(2, "daemon_immolate"),
      ...x(3, "daemon_ashborn_thrall"), ...x(2, "daemon_pyre_zealot"), ...x(2, "daemon_scorched_earth"), ...x(3, "daemon_hellfire_bolt"),
      ...x(3, "daemon_hellhound"), ...x(2, "daemon_brimstone_brute"), ...x(2, "daemon_flame_warlock"),
      ...x(2, "daemon_infernal_martyr"),
      ...x(2, "daemon_molten_warden"), ...x(1, "daemon_rain_of_cinders"),
      ...x(1, "daemon_abyssal_pyrelord")
    ]
  };

  // ---- faction metadata and keyword text --------------------------------------------
  if (window.FACTION_DB?.Daemons) window.FACTION_DB.Daemons.theme = "flame, sacrifice, Last Wish, Flameborn";
  const KEYWORDS = {
    Flameborn: "Flame tiles heal this Unit 1 at the start of your turn instead of dealing 1 damage.",
    Ignite: "When this Unit deals combat damage, the damaged Unit's tile is set aflame.",
    LastWishBlast: "Last Wish: deal X damage to each enemy next to this Unit when it dies.",
    LastWishIgnite: "Last Wish: set this Unit's tile aflame when it dies.",
    LastWishInferno: "Last Wish: set this Unit's tile and every tile next to it aflame when it dies.",
    BrimstoneThrone: "At the start of your turn, set a tile within 2 of this Leader aflame, preferring one with an enemy on it.",
    Flame: "A tile aflame: at the start of your turn, your Units on it take 1 damage (Flameborn heal 1 instead). A flame never hurts the Units of the player who lit it. Burns out after 2 rounds. Fire boils away a Flood tile and takes its place; real Water never burns. Flood puts it out."
  };
  for (const [name, text] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: name === "Flame" ? "Terrain" : "Daemons", text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- flame tiles ------------------------------------------------------------------------
  function flames() {
    if (!state.flames) state.flames = {};
    return state.flames;
  }
  function canBurn(pos) {
    if (typeof isPlayableCell === "function" && !isPlayableCell(pos)) return false;
    const t = terrainAt(pos);
    // v0.148.2: Flood can burn (the fire boils it off); real Water can't.
    // v0.160: Sand never burns.
    return t !== Terrain.WATER && t !== Terrain.MOUNTAIN && t !== Terrain.SAND;
  }
  function isAflame(pos) {
    return !!state?.flames?.[key(pos.q, pos.r)];
  }
  // `by` is the player who lit the flame; their own Units are not hurt by it.
  function ignite(pos, why, by = state.activePlayer) {
    if (!pos || !canBurn(pos)) return false;
    if (terrainAt(pos) === Terrain.FLOOD && typeof consumeFloodTile === "function") {
      consumeFloodTile(pos);
      log(`The fire boils away the Flood at (${pos.q},${pos.r}).`);
    }
    flames()[key(pos.q, pos.r)] = { until: state.turnNumber + tuning.flameRounds, by };
    if (why) log(`${why} sets (${pos.q},${pos.r}) aflame.`);
    return true;
  }
  function igniteArea(centre, radius, why, by = state.activePlayer) {
    const tiles = [centre, ...(radius > 0 ? neighbors(centre) : [])];
    const lit = tiles.filter((t) => ignite(t, null, by)).length;
    if (lit && why) log(`${why} sets ${lit} tile${lit === 1 ? "" : "s"} aflame around (${centre.q},${centre.r}).`);
    return lit;
  }

  // Flood puts a flame out.
  const previousFloodTile = floodTile;
  floodTile = function (h) {
    const result = previousFloodTile.apply(this, arguments);
    if (h && state?.flames?.[key(h.q, h.r)]) {
      delete state.flames[key(h.q, h.r)];
      log(`The flame at (${h.q},${h.r}) is put out by the Flood.`);
    }
    return result;
  };

  function burnOut() {
    const all = flames();
    for (const [k, flame] of Object.entries(all)) {
      const [q, r] = k.split(",").map(Number);
      if (state.turnNumber > flame.until || !canBurn({ q, r })) delete all[k];
    }
  }

  function flameUpkeep(playerId) {
    for (const u of state.units) {
      if (!u.alive || u.owner !== playerId || !isAflame(u.pos)) continue;
      const flame = state.flames[key(u.pos.q, u.pos.r)];
      if (hasKeyword(u, "Flameborn")) {
        if (u.health < u.maxHealth) {
          healUnit(u, tuning.flameHeal);
          log(`${u.name} is Flameborn: the flame heals it.`);
        }
      } else if (flame.by !== u.owner) {
        dealDamage(null, u, tuning.flameDamage, "Flame damage");
      }
    }
    cleanupDead();
  }

  function brimstoneThrone(playerId) {
    const lord = state.units.find((u) => u.alive && u.owner === playerId && u.type === "Leader" && hasKeyword(u, "BrimstoneThrone"));
    if (!lord) return;
    const tiles = allCells().filter((h) => distance(h, lord.pos) <= 2 && canBurn(h) && !isAflame(h));
    if (!tiles.length) return;
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, playerId));
    const occupant = (h) => state.units.find((u) => u.alive && sameHex(u.pos, h));
    const score = (h) => {
      const here = occupant(h);
      if (here && isFoe(here.owner, playerId)) return 100 - here.health;
      if (here && (here.type === "Leader" || !hasKeyword(here, "Flameborn"))) return -100; // never its own seat: no free Leader healing
      if (here) return 30; // a Flameborn ally that will heal
      const nearest = foes.reduce((m, f) => Math.min(m, distance(h, f.pos)), 99);
      return 20 - nearest;
    };
    const best = [...tiles].sort((a, b) => score(b) - score(a) || a.q - b.q || a.r - b.r)[0];
    ignite(best, `${lord.name}'s Brimstone Throne`, playerId);
  }

  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (state.winner) return result;
    burnOut();
    flameUpkeep(playerId);
    if (!state.winner) brimstoneThrone(playerId);
    return result;
  };

  // ---- Ignite (combat) --------------------------------------------------------------
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    const before = { a: attacker?.health, d: target?.health, aPos: attacker && { ...attacker.pos }, dPos: target && { ...target.pos } };
    const igniteAttacker = attacker && hasKeyword(attacker, "Ignite");
    const igniteDefender = target && hasKeyword(target, "Ignite");
    const result = previousAttackUnit.apply(this, arguments);
    if (igniteAttacker && target && target.health < before.d) ignite(before.dPos, `${attacker.name}'s Ignite`, attacker.owner);
    if (igniteDefender && attacker && attacker.health < before.a) ignite(before.aPos, `${target.name}'s Ignite`, target.owner);
    return result;
  };

  // ---- Last Wish ----------------------------------------------------------------------
  const LAST_WISH = ["LastWishBlast", "LastWishIgnite", "LastWishInferno"];
  let resolvingWishes = 0;
  const previousCleanupDead = cleanupDead;
  cleanupDead = function () {
    const dying = (state?.units || [])
      .filter((u) => u.alive && u.health <= 0 && LAST_WISH.some((k) => hasKeyword(u, k)))
      .map((u) => ({
        unit: u, pos: { ...u.pos },
        blast: keywordValue(u, "LastWishBlast", 0),
        ignite: hasKeyword(u, "LastWishIgnite"),
        inferno: hasKeyword(u, "LastWishInferno")
      }));
    const result = previousCleanupDead.apply(this, arguments);
    if (!dying.length || resolvingWishes > 6) return result;
    resolvingWishes += 1;
    try {
      for (const wish of dying) {
        if (wish.unit.alive) continue;
        if (wish.blast > 0) {
          const hit = state.units.filter((u) => u.alive && isFoe(u.owner, wish.unit.owner) && distance(u.pos, wish.pos) === 1);
          log(`${wish.unit.name}'s Last Wish explodes${hit.length ? "" : ", but no enemy is next to it"}.`);
          for (const target of hit) dealDamage(null, target, wish.blast, `${wish.unit.name} Last Wish damage`);
        }
        if (wish.inferno) igniteArea(wish.pos, 1, `${wish.unit.name}'s Last Wish`, wish.unit.owner);
        else if (wish.ignite) ignite(wish.pos, `${wish.unit.name}'s Last Wish`, wish.unit.owner);
      }
      cleanupDead(); // a blast can set off another Last Wish
    } finally {
      resolvingWishes -= 1;
    }
    return result;
  };

  // The combat forecast (shown on the board and used by the bot) includes Last
  // Wish blasts: killing a Unit with Last Wish hurts an attacker next to it,
  // and an attacker with Last Wish that dies to retaliation hurts its target.
  if (typeof v065CombatForecast === "function" && !v065CombatForecast.__lastWish) {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      const f = previousForecast.apply(this, arguments);
      if (!f || !attacker || !target) return f;
      const adjacent = distance(attacker.pos, target.pos) === 1;
      const out = { ...f, lastWishToAttacker: 0, lastWishToTarget: 0 };
      if (adjacent && f.targetDies) out.lastWishToAttacker = keywordValue(target, "LastWishBlast", 0);
      out.attackerDamageTaken = f.attackerDamageTaken + out.lastWishToAttacker;
      out.attackerDies = attacker.health <= out.attackerDamageTaken;
      // v0.148: an attacker that survives the blast heals after it with Slayer: Heal.
      if (out.lastWishToAttacker && !out.attackerDies && hasKeyword(attacker, "SlayerHeal")) {
        const room = (attacker.maxHealth || attacker.health) - (attacker.health - out.attackerDamageTaken);
        out.attackerDamageTaken -= Math.min(keywordValue(attacker, "SlayerHeal", 1), out.lastWishToAttacker, room);
      }
      if (adjacent && out.attackerDies && !f.targetDies) {
        out.lastWishToTarget = keywordValue(attacker, "LastWishBlast", 0);
        if (out.lastWishToTarget && target.health <= f.damage + out.lastWishToTarget) out.targetDies = true;
      }
      return out;
    };
    v065CombatForecast.__lastWish = true;
  }

  // ---- spell effects ------------------------------------------------------------------
  const previousResolveSingle = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    const kind = effect?.kind || "";
    if (kind === "sacrifice") {
      if (target.type === "Leader") { log(`${card.name} cannot destroy a Leader.`); return; }
      log(`${target.name} is sacrificed to ${card.name}.`);
      target.health = 0;
      cleanupDead();
      return;
    }
    if (kind === "ignite") {
      // Target-unit form: set the target's tile (and neighbours if radius) aflame.
      const radius = Number(effect.radius || 0);
      if (radius > 0) igniteArea(target.pos, radius, card.name);
      else ignite(target.pos, card.name);
      return;
    }
    if (kind === "area" && effect.igniteAll) {
      const caster = state.activePlayer;
      const tiles = [target, ...state.units.filter((u) => u.alive && u !== target && isFoe(u.owner, caster) && distance(u.pos, target.pos) <= Number(effect.radius || 1))]
        .map((u) => ({ ...u.pos }));
      const result = previousResolveSingle.apply(this, arguments);
      tiles.forEach((t) => ignite(t, null));
      log(`${card.name} sets ${tiles.length} tile${tiles.length === 1 ? "" : "s"} aflame.`);
      return result;
    }
    return previousResolveSingle.apply(this, arguments);
  };

  const previousResolveTile = resolveTileSpell;
  resolveTileSpell = function (card, tile, source = null) {
    const effects = normalizedSpellEffects(card);
    if (!effects.some((e) => e.kind === "ignite")) return previousResolveTile.apply(this, arguments);
    for (const effect of effects) {
      if (effect.kind === "ignite") igniteArea(tile, Number(effect.radius || 0), card.name);
    }
  };

  const previousSpellTargetsTiles = spellTargetsTiles;
  spellTargetsTiles = function (card) {
    if (card?.faction === "Daemons" && card.target === "tile") return true;
    if (card?.faction === "Daemons") return false; // unit-targeted Daemon spells may also carry an ignite rider
    return previousSpellTargetsTiles.apply(this, arguments);
  };
  const previousLegalTiles = legalSpellTargetTiles;
  legalSpellTargetTiles = function (cardId, owner, source) {
    const tiles = previousLegalTiles.apply(this, arguments);
    if (CARD_DB[cardId]?.faction !== "Daemons") return tiles;
    return tiles.filter(canBurn);
  };

  // ---- setup screens ---------------------------------------------------------------------
  function addFactionOption(select) {
    if (!select || [...select.options].some((o) => o.value === "Daemons")) return;
    const option = document.createElement("option");
    option.value = "Daemons";
    option.textContent = "Daemons";
    select.appendChild(option);
  }
  function addFactionOptions() {
    document.querySelectorAll('select[id^="setupP"][id$="Faction"]').forEach(addFactionOption);
  }
  addFactionOptions();
  if (typeof msSetupSeatFieldsetHtml === "function") {
    const previousFieldset = msSetupSeatFieldsetHtml;
    msSetupSeatFieldsetHtml = function () {
      const html = previousFieldset.apply(this, arguments);
      return html.replace(/(<select id="setupP\dFaction">)([\s\S]*?)(<\/select>)/, (m, open, body, close) =>
        body.includes('value="Daemons"') ? m : `${open}${body}<option value="Daemons">Daemons</option>${close}`);
    };
  }
  // The 4-player table defaults its fourth seat to the newest faction.
  if (typeof MS_DEFAULT_FACTIONS === "object" && MS_DEFAULT_FACTIONS) MS_DEFAULT_FACTIONS.P4 = "Daemons";
  const setupScreen = document.getElementById("setupScreen");
  if (setupScreen) new MutationObserver(addFactionOptions).observe(setupScreen, { childList: true, subtree: true });

  if (typeof v026PopulateSetupDecks === "function") {
    const previousPopulateDecks = v026PopulateSetupDecks;
    v026PopulateSetupDecks = function (player) {
      const result = previousPopulateDecks.apply(this, arguments);
      const faction = document.getElementById(`setup${player}Faction`)?.value;
      const deckEl = document.getElementById(`setup${player}Deck`);
      if (faction === "Daemons" && deckEl && [...deckEl.options].some((o) => o.value === "daemons_starter")) deckEl.value = "daemons_starter";
      return result;
    };
  }
  if (typeof v066KnownFaction === "function") {
    const previousKnown = v066KnownFaction;
    v066KnownFaction = function (faction) { return faction === "Daemons" || previousKnown.apply(this, arguments); };
  }
  // The fourth seat's controls are built before this file loads, so switch its
  // default to Daemons here (once, before anyone has changed it).
  const p4Faction = document.getElementById("setupP4Faction");
  if (p4Faction && p4Faction.value === "Humanum" && !p4Faction.dataset.dmTouched) {
    p4Faction.value = "Daemons";
    p4Faction.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Re-fill leader and deck lists now that Daemons exist, for every seat on screen.
  for (const seat of ["P1", "P2", "P3", "P4", "P5", "P6"]) {
    try { if (document.getElementById(`setup${seat}Faction`)) populateSetupLeaders(seat); } catch {}
  }

  // ---- board overlay ---------------------------------------------------------------------------
  const SVG_NS = "http://www.w3.org/2000/svg";
  const style = document.createElement("style");
  style.textContent = `
    .unit-token.v067-token.unit-faction-daemons .body { fill: rgba(70, 18, 10, .97); stroke: #ff8a3d; }
    .unit-faction-daemons .v067-token-ring { stroke: rgba(255, 150, 80, .95); }
    .unit-faction-daemons .v067-token-glyph { fill: #ffd2a0; }
    #boardSvg .dm-flame { pointer-events: none; }
    #boardSvg .dm-flame polygon { fill: url(#dmFlameFill); stroke: #ffcf5a; stroke-width: 2.6; animation: dmFlicker 1.4s ease-in-out infinite alternate; }
    #boardSvg .dm-flame path { fill: #ff7a1a; stroke: #5a0d02; stroke-width: .9; }
    #boardSvg .dm-flame path.inner { fill: #ffe27a; stroke: none; }
    #boardSvg .dm-flame.fading polygon { stroke-dasharray: 5 4; opacity: .6; }
    #boardSvg .dm-flame.fading path { opacity: .55; }
    @keyframes dmFlicker { from { opacity: .78; } to { opacity: 1; } }
    .vp-f-daemons { --vp-faction: #d96855; }
  `;
  document.head.appendChild(style);

  function screenAngle(node) {
    const m = node.getCTM?.();
    return m ? (Math.atan2(m.b, m.a) * 180) / Math.PI : 0;
  }
  function drawFlames() {
    const svg = document.getElementById("boardSvg");
    if (!svg || typeof state === "undefined" || !state) return;
    svg.querySelectorAll(".dm-flame").forEach((n) => n.remove());
    if (!svg.querySelector("#dmFlameFill")) {
      const defs = svg.querySelector("defs") || svg.insertBefore(document.createElementNS(SVG_NS, "defs"), svg.firstChild);
      const grad = document.createElementNS(SVG_NS, "radialGradient");
      grad.id = "dmFlameFill";
      grad.innerHTML = '<stop offset="0" stop-color="#ffb347" stop-opacity=".85"/><stop offset=".6" stop-color="#e8430f" stop-opacity=".72"/><stop offset="1" stop-color="#7a1206" stop-opacity=".8"/>';
      defs.appendChild(grad);
    }
    for (const [k, flame] of Object.entries(state.flames || {})) {
      const [q, r] = k.split(",");
      const hex = svg.querySelector(`polygon.hex[data-q="${q}"][data-r="${r}"]`);
      if (!hex || !hex.parentNode) continue;
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", `dm-flame${state.turnNumber >= flame.until ? " fading" : ""}`);
      const shape = document.createElementNS(SVG_NS, "polygon");
      shape.setAttribute("points", hex.getAttribute("points"));
      g.appendChild(shape);
      const b = hex.getBBox();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const turn = `translate(${cx} ${cy}) rotate(${-screenAngle(hex)}) translate(0 ${b.height * 0.02}) scale(${b.width / 46})`;
      const outer = document.createElementNS(SVG_NS, "path");
      outer.setAttribute("d", "M0 -11 C5 -5 8 -1 6 4 C5 8 2 10 0 10 C-2 10 -5 8 -6 4 C-7 0 -3 -3 -2 -7 C-1 -4 0 -3 1 -2 C2 -5 1 -8 0 -11 Z");
      outer.setAttribute("transform", turn);
      const inner = document.createElementNS(SVG_NS, "path");
      inner.setAttribute("class", "inner");
      inner.setAttribute("d", "M0 0 C2 2 3 4 2 6 C1 8 -1 8 -2 6 C-3 4 -1 2 0 0 Z");
      inner.setAttribute("transform", turn);
      g.append(outer, inner);
      let after = hex;
      while (after.nextElementSibling && /\b(vp-|bo-heat|bp-emblem)/.test(after.nextElementSibling.getAttribute("class") || "")) after = after.nextElementSibling;
      after.after(g);
    }
  }
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    const result = previousRenderBoard.apply(this, arguments);
    try { drawFlames(); } catch {}
    return result;
  };
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { drawFlames(); } catch {}
    return result;
  };

  // ---- Playtest Bot ---------------------------------------------------------------------------
  const isDaemonSpell = (card, id) => card?.id === id;
  function foesNear(pos, owner, radius = 1) {
    return state.units.filter((u) => u.alive && isFoe(u.owner, owner) && distance(u.pos, pos) <= radius).length;
  }
  function sacrificeValue(u, owner) {
    if (u.type === "Leader") return -1;
    const blast = keywordValue(u, "LastWishBlast", 0);
    const inferno = hasKeyword(u, "LastWishInferno");
    const adjacent = state.units.filter((e) => e.alive && isFoe(e.owner, owner) && distance(e.pos, u.pos) === 1).length;
    if (!adjacent) return -1;
    return adjacent * (blast + (inferno ? 1 : 0));
  }
  function bestScorchTile(owner) {
    const source = state.units.filter((u) => u.alive && u.owner === owner);
    let best = null;
    for (const h of allCells()) {
      if (!canBurn(h) || !source.some((s) => distance(s.pos, h) <= 3)) continue;
      const area = [h, ...neighbors(h)];
      let score = 0;
      for (const t of area) {
        const u = state.units.find((v) => v.alive && sameHex(v.pos, t));
        if (!u) continue;
        if (isFoe(u.owner, owner)) score += 2;
        else score += hasKeyword(u, "Flameborn") ? 1 : -2;
      }
      if (!best || score > best.score) best = { h, score };
    }
    return best;
  }
  const previousPriority = v058CardPriority;
  v058CardPriority = function (card) {
    const base = previousPriority.apply(this, arguments);
    if (card?.faction !== "Daemons" || typeof state === "undefined" || !state) return base;
    const owner = state.activePlayer;
    if (isDaemonSpell(card, "daemon_immolate")) {
      const best = state.units.filter((u) => u.alive && u.owner === owner).reduce((m, u) => Math.max(m, sacrificeValue(u, owner)), -1);
      return best >= 2 ? base + 60 : -9999;
    }
    if (isDaemonSpell(card, "daemon_scorched_earth")) {
      const best = bestScorchTile(owner);
      return best && best.score >= 4 ? base + 20 : -9999;
    }
    return base;
  };
  // Last Wish and Ignite Units are meant to trade themselves away, so the bot
  // lets them make attacks it would otherwise call suicide.
  const wantsToTrade = (u) => ["LastWishBlast", "LastWishInferno", "LastWishIgnite", "Ignite"].some((k) => hasKeyword(u, k));
  if (typeof v065BotAttackAllowed === "function") {
    const previousAllowed = v065BotAttackAllowed;
    v065BotAttackAllowed = function (attacker, target) {
      if (previousAllowed.apply(this, arguments)) return true;
      if (!wantsToTrade(attacker)) return false;
      const forecast = v065CombatForecast(attacker, target);
      return !!forecast && forecast.damage > 0;
    };
  }
  if (typeof v065ScoreBotAttackTarget === "function") {
    const previousScore = v065ScoreBotAttackTarget;
    v065ScoreBotAttackTarget = function (target, attacker) {
      let score = previousScore.apply(this, arguments);
      if (wantsToTrade(attacker) && v065CombatForecast(attacker, target)?.attackerDies) {
        score += 70; // undo the usual suicide penalty
        const blast = keywordValue(attacker, "LastWishBlast", 0);
        if (blast) score += 10 * blast * state.units.filter((u) => u.alive && isFoe(u.owner, attacker.owner) && distance(u.pos, attacker.pos) === 1).length;
      }
      return score;
    };
  }
  // Every bot (any faction) avoids moving onto a flame that would hurt it, the
  // way a person would. Only the bot's view of legal moves changes.
  const hurtsHere = (u, h) => {
    const flame = state.flames?.[key(h.q, h.r)];
    return !!flame && flame.by !== u.owner && !hasKeyword(u, "Flameborn");
  };
  const previousTryMove = v058TryMove;
  v058TryMove = function () {
    if (!state.flames || !Object.keys(state.flames).length) return previousTryMove.apply(this, arguments);
    const realLegalMoves = legalMoves;
    legalMoves = function (u) {
      const moves = realLegalMoves.apply(this, arguments);
      return u ? moves.filter((h) => !hurtsHere(u, h)) : moves;
    };
    try {
      return previousTryMove.apply(this, arguments);
    } finally {
      legalMoves = realLegalMoves;
    }
  };
  const previousChooseTarget = v058ChooseSpellTarget;
  v058ChooseSpellTarget = function (card, targets, owner) {
    if (isDaemonSpell(card, "daemon_immolate") && targets?.length) {
      return [...targets].sort((a, b) => sacrificeValue(b, owner) - sacrificeValue(a, owner))[0];
    }
    return previousChooseTarget.apply(this, arguments);
  };
  const previousChooseTile = v058ChooseBestTile;
  v058ChooseBestTile = function (tiles, owner) {
    const card = CARD_DB[activePlayer()?.hand?.[selectedCardIndex]];
    if (card?.faction === "Daemons" && tiles?.length) {
      const score = (h) => [h, ...neighbors(h)].reduce((s, t) => {
        const u = state.units.find((v) => v.alive && sameHex(v.pos, t));
        if (!u) return s;
        return s + (isFoe(u.owner, owner) ? 2 : hasKeyword(u, "Flameborn") ? 1 : -2);
      }, 0);
      return [...tiles].sort((a, b) => score(b) - score(a))[0];
    }
    return previousChooseTile.apply(this, arguments);
  };

  // v0.141 — the Playtest Bot steps out of enemy fire. Its movement never
  // moved Leaders, so a Leader set aflame by Ignite stood in the fire taking
  // 2 damage a turn until it died, which made Daemons look far stronger in bot
  // games than against a person. Runs first in the bot's turn (before Leader
  // retreat): any Unit or Leader on an enemy flame without Flameborn moves to
  // the safest reachable tile that isn't burning.
  const escapeTried = new Set();
  function botEscapeFire() {
    const owner = state.activePlayer;
    const turnKey = `${state.turnNumber}:${owner}`;
    const burning = state.units.filter((u) => u.alive && u.owner === owner && u.remainingAP > 0 &&
      !u.statuses?.Stun && !u.statuses?.Root && isAflame(u.pos) && !hasKeyword(u, "Flameborn") &&
      state.flames[key(u.pos.q, u.pos.r)]?.by !== owner && !escapeTried.has(`${turnKey}:${u.id}`))
      .sort((a, b) => (a.type === "Leader" ? -1 : 0) - (b.type === "Leader" ? -1 : 0));
    for (const unit of burning) {
      escapeTried.add(`${turnKey}:${unit.id}`);
      try {
        selectUnit(unit.id);
        const foes = state.units.filter((u) => u.alive && isFoe(u.owner, owner));
        const safe = [...(legalCache.moves || [])].filter((h) => !isAflame(h) || state.flames[key(h.q, h.r)]?.by === owner);
        if (!safe.length) continue;
        const danger = (h) => (typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(h, owner) : 0);
        const nearestFoe = (h) => Math.min(99, ...foes.map((f) => distance(h, f.pos)));
        safe.sort((a, b) => danger(a) - danger(b) || nearestFoe(b) - nearestFoe(a));
        onHexClick(safe[0]);
        if (typeof v058BotLog === "function") v058BotLog(`${unit.name} steps out of the fire.`);
        return true;
      } catch (e) {
        if (typeof v058ResetSelectionIfNeeded === "function") v058ResetSelectionIfNeeded();
      }
    }
    return false;
  }
  if (typeof v060TryLeaderRetreat === "function") {
    const previousRetreat = v060TryLeaderRetreat;
    v060TryLeaderRetreat = function () {
      return botEscapeFire() || previousRetreat.apply(this, arguments);
    };
  }

  // The bot's danger score for a tile counted only enemy attackers, so its
  // Units walked straight into flames a person would step around. An enemy
  // flame now counts as danger, so the bot routes around fire when it can.
  if (typeof v060ProjectedThreatScore === "function") {
    const previousThreat = v060ProjectedThreatScore;
    v060ProjectedThreatScore = function (tile, owner) {
      const score = previousThreat.apply(this, arguments);
      const flame = tile && state?.flames?.[key(tile.q, tile.r)];
      return flame && flame.by !== owner ? score + 25 : score;
    };
  }

  window.CornDaemons = { version: "0.121.0", cards: CARDS.map((c) => c.id), leader: leader.id, ignite, isAflame, tuning };
})();
