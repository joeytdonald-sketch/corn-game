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
  // v0.125 art pass: until a card has a painting, it gets a small scene in its
  // faction's style (dawn fields, the deep, moonlit forest, the burning pit)
  // with a sigil for its type. The card id seeds the details, so no two
  // placeholders look quite the same. Replace by giving the card real art.
  const FACTION_LOOK = {
    Humanum: { sky: ["#f3c46b", "#b5622d", "#3a2414"], ink: "#ffe3a0", glow: "#ffd27a" },
    Nereids: { sky: ["#2a8fa6", "#0d4a63", "#04151f"], ink: "#a8f0ff", glow: "#7fe3f5" },
    Elphin: { sky: ["#3c5f7a", "#183424", "#07130a"], ink: "#c9f5c0", glow: "#e9f7ff" },
    Daemons: { sky: ["#1a0605", "#5a1409", "#ff6a1a"], ink: "#ffc48a", glow: "#ff8a2a" },
    Sylphs: { sky: ["#c9d6f2", "#5d64a8", "#1b1a3d"], ink: "#f2eeff", glow: "#d9ccff" },
    Duneborn: { sky: ["#f6d48a", "#c8843a", "#3d220c"], ink: "#fff1c8", glow: "#ffe08a" },
    Dwarves: { sky: ["#3b3330", "#6b3a20", "#140d0a"], ink: "#ffdcc0", glow: "#ff9a4a" },
    Neutral: { sky: ["#555", "#2a2a2a", "#111"], ink: "#eee", glow: "#fff" }
  };
  function seeded(text) {
    let h = 2166136261;
    for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  }
  function sceneryFor(faction, rand, look) {
    const n = (k, f) => Array.from({ length: k }, (_, i) => f(i)).join("");
    if (faction === "Humanum") {
      const hills = `<path d="M0 300 Q70 ${262 + rand() * 20} 140 290 T280 ${280 + rand() * 12} T400 284 V400 H0Z" fill="#2a1a0e" opacity=".9"/>`;
      const wheat = n(26, (i) => { const x = i * 16 + rand() * 8; const h = 30 + rand() * 26; return `<path d="M${x} 400 Q${x + 3} ${400 - h / 2} ${x + 1} ${400 - h}" stroke="#d9a441" stroke-width="2.4" fill="none" opacity=".75"/><ellipse cx="${x + 1}" cy="${400 - h}" rx="3" ry="7" fill="#e8b94e" opacity=".8"/>`; });
      return `<circle cx="${120 + rand() * 160}" cy="300" r="70" fill="${look.glow}" opacity=".55"/>${hills}${wheat}`;
    }
    if (faction === "Nereids") {
      const rays = n(5, () => { const x = rand() * 400; return `<path d="M${x} 0 L${x + 40} 0 L${x + 120} 400 L${x + 60} 400Z" fill="#bff4ff" opacity=".07"/>`; });
      const bubbles = n(16, () => `<circle cx="${rand() * 400}" cy="${rand() * 400}" r="${2 + rand() * 6}" fill="none" stroke="#bff4ff" stroke-opacity=".35"/>`);
      const kelp = n(7, () => { const x = rand() * 400; const h = 90 + rand() * 120; return `<path d="M${x} 400 C${x - 20} ${400 - h / 3} ${x + 20} ${400 - h / 1.5} ${x} ${400 - h}" stroke="#06303d" stroke-width="${6 + rand() * 6}" fill="none" stroke-linecap="round"/>`; });
      return rays + kelp + bubbles;
    }
    if (faction === "Elphin") {
      const stars = n(22, () => `<circle cx="${rand() * 400}" cy="${rand() * 180}" r="${0.6 + rand() * 1.4}" fill="#fff" opacity="${0.3 + rand() * 0.5}"/>`);
      const tree = (x, base, h, c) => `<path d="M${x} ${base - h} L${x - h * 0.28} ${base} H${x + h * 0.28}Z" fill="${c}"/>`;
      const far = n(9, (i) => tree(i * 50 + rand() * 30, 330, 110 + rand() * 60, "#12301c"));
      const near = n(6, (i) => tree(i * 75 + rand() * 40, 410, 150 + rand() * 80, "#081a0e"));
      return `${stars}<circle cx="${280 + rand() * 60}" cy="${70 + rand() * 30}" r="34" fill="${look.glow}" opacity=".85"/>${far}${near}`;
    }
    if (faction === "Sylphs") {
      const clouds = n(7, () => { const x = rand() * 400; const y = 60 + rand() * 200; const w = 60 + rand() * 90; return `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.22}" fill="#eef2ff" opacity="${0.12 + rand() * 0.18}"/>`; });
      const peaks = `<path d="M0 400 L0 320 L${60 + rand() * 30} ${230 + rand() * 30} L${140 + rand() * 20} 310 L${220 + rand() * 30} ${190 + rand() * 30} L${300 + rand() * 20} 300 L${360 + rand() * 20} ${250 + rand() * 20} L400 290 L400 400Z" fill="#14132e" opacity=".95"/>`;
      let x = 80 + rand() * 240, y = 0, bolt = `M${x} 0`;
      for (let i = 0; i < 6; i++) { x += rand() * 50 - 25; y += 26 + rand() * 18; bolt += ` L${x} ${y}`; }
      return `${clouds}<path d="${bolt}" stroke="#fff6c2" stroke-width="3" fill="none" opacity=".75"/>${peaks}`;
    }
    if (faction === "Daemons") {
      const cracks = n(6, () => { let x = rand() * 400, y = 400; let d = `M${x} ${y}`; for (let i = 0; i < 5; i++) { x += rand() * 50 - 25; y -= 18 + rand() * 18; d += ` L${x} ${y}`; } return `<path d="${d}" stroke="#ffb347" stroke-width="${1.5 + rand() * 2}" fill="none" opacity=".75"/>`; });
      const embers = n(26, () => `<circle cx="${rand() * 400}" cy="${rand() * 360}" r="${1 + rand() * 2.6}" fill="#ffb066" opacity="${0.35 + rand() * 0.6}"/>`);
      return `<path d="M0 330 Q100 ${300 + rand() * 20} 200 325 T400 318 V400 H0Z" fill="#140403"/>${cracks}${embers}`;
    }
    if (faction === "Dwarves") {
      const pillars = n(5, (i) => `<rect x="${i * 90 - 10 + rand() * 20}" y="${20 + rand() * 40}" width="${34 + rand() * 14}" height="400" fill="#1c1411" opacity=".85"/>`);
      const sparks = n(28, () => `<circle cx="${rand() * 400}" cy="${160 + rand() * 230}" r="${0.8 + rand() * 1.8}" fill="#ffb066" opacity="${0.35 + rand() * 0.6}"/>`);
      return `<circle cx="${150 + rand() * 100}" cy="320" r="90" fill="${look.glow}" opacity=".5"/>${pillars}${sparks}`;
    }
    if (faction === "Duneborn") {
      const dunes = n(4, (i) => { const y = 290 + i * 30 + rand() * 10; return `<path d="M0 ${y} Q${100 + rand() * 60} ${y - 40 - rand() * 20} ${220 + rand() * 40} ${y} T400 ${y - 10} V400 H0Z" fill="${["#a8662a", "#7e4718", "#5a3010", "#3a1d08"][i]}" opacity=".95"/>`; });
      const grains = n(30, () => `<circle cx="${rand() * 400}" cy="${200 + rand() * 200}" r="${0.6 + rand() * 1.2}" fill="#ffe7a8" opacity="${0.3 + rand() * 0.4}"/>`);
      return `<circle cx="${120 + rand() * 160}" cy="${120 + rand() * 40}" r="56" fill="${look.glow}" opacity=".8"/>${dunes}${grains}`;
    }
    return "";
  }
  const SIGILS = {
    Unit: `<g transform="translate(200 175)"><path d="M-62 62 L44 -44 L54 -66 L32 -56 L-74 50Z M62 62 L-44 -44 L-54 -66 L-32 -56 L74 50Z"/><path d="M-70 40 L-40 70 M70 40 L40 70" stroke-width="10" stroke-linecap="round"/></g>`,
    Spell: `<g transform="translate(200 175)"><circle r="70" fill="none" stroke-width="3"/><circle r="56" fill="none" stroke-width="1.5" stroke-dasharray="4 7"/><path d="M0 -60 L12 -12 L60 0 L12 12 L0 60 L-12 12 L-60 0 L-12 -12Z"/></g>`,
    Artifact: `<g transform="translate(200 175)"><path d="M0 -70 L58 -48 C58 10 38 46 0 72 C-38 46 -58 10 -58 -48Z" fill-opacity=".25" stroke-width="5"/><path d="M0 -40 V40 M-28 -6 H28" stroke-width="8" stroke-linecap="round"/></g>`,
    Leader: `<g transform="translate(200 180)"><path d="M-66 34 L-70 -40 L-34 -6 L0 -60 L34 -6 L70 -40 L66 34Z"/><rect x="-66" y="40" width="132" height="16" rx="4"/></g>`,
  };
  function placeholderArt(card) {
    // Painted art saved so far (art-manifest.js) replaces the drawn placeholder.
    const painted = window.CORN_ART?.[card.id];
    if (painted) return painted;
    const faction = FACTION_LOOK[card.faction] ? card.faction : "Neutral";
    const look = FACTION_LOOK[faction];
    const rand = seeded(card.id || card.name);
    const sigil = SIGILS[card.type] || SIGILS.Unit;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <defs>
        <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${look.sky[0]}"/><stop offset=".55" stop-color="${look.sky[1]}"/><stop offset="1" stop-color="${look.sky[2]}"/></linearGradient>
        <radialGradient id="v" cx="50%" cy="45%" r="72%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>
        <radialGradient id="h" cx="50%" cy="44%" r="32%"><stop offset="0" stop-color="${look.glow}" stop-opacity=".45"/><stop offset="1" stop-color="${look.glow}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="400" height="400" fill="url(#s)"/>
      ${sceneryFor(faction, rand, look)}
      <circle cx="200" cy="176" r="130" fill="url(#h)"/>
      <g fill="${look.ink}" stroke="${look.ink}" fill-opacity=".82" stroke-opacity=".82">${sigil}</g>
      <rect width="400" height="400" fill="url(#v)"/>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s{2,}/g, " "))}`;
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
      id: "humanum_judgement_of_dawn", name: "Judgement of Dawn", faction: "Humanum", type: "Spell", cost: 6, target: "enemy", targetRange: 3,
      effect: { kind: "area", amount: 3, radius: 1 },
      text: "Range 3. Deal 3 damage to target enemy and each enemy next to it.",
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
      id: "elphin_wrath_of_the_wildwood", name: "Wrath of the Wildwood", faction: "Elphin", type: "Spell", cost: 6, target: "enemy", targetRange: 3,
      effect: { kind: "area", amount: 3, status: "Root", duration: 1, radius: 1 },
      text: "Range 3. Deal 3 damage and Root (1) to target enemy and each enemy next to it.",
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
    const others = state.units.filter((u) => u.alive && u !== target && isFoe(u.owner, caster) && distance(u.pos, centre) <= radius);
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
      .filter((u) => u.alive && isFoe(u.owner, owner) && distance(u.pos, t.pos) <= radius)
      .reduce((sum, u) => sum + (u.type === "Leader" ? 3 : 2) + (u.attack || 0) * 0.3, 0);
    return [...targets].sort((a, b) => score(b) - score(a))[0];
  };
  // Hold an area spell until it would hit at least two enemies.
  const previousCardPriority = v058CardPriority;
  v058CardPriority = function (card) {
    const base = previousCardPriority.apply(this, arguments);
    if (!isArea(card) || typeof state === "undefined" || !state) return base;
    const owner = state.activePlayer;
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, owner));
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
