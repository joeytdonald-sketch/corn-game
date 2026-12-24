// v0.188.1: the Harvest cards, the blight's own cards (user approved 24 Dec 2026). Bosses other than the
// Harvest Mother fight with them: a shared core (corn, crows, straw and rot) and 3 signature cards each.
// The board gets two new overlays, kept in the match state so the bot's trial games see them too:
//   Corn (state.hrCorn): costs 2 AP to enter (Flying ignores it); a Unit standing in corn can only be
//     attacked from next to it. Fire burns it away.
//   Blight (state.hrBlight, key -> last turn): a Unit that ends its turn on Blight takes 1.
(() => {
  "use strict";
  const VERSION = "0.188.1";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const k = (h) => `${h.q},${h.r}`;
  const ART = (id) => `assets/art/harvest/${id}.png`;

  // art: until each card has its own painting, it borrows the nearest one.
  const CARDS = [
    // Shared core
    { id: "hr_crow_flock", name: "Crow Flock", type: "Unit", cost: 2, attack: 1, health: 2, move: 3, range: 1, keywords: { Flying: 1 },
      text: "Flying. When it attacks, the target's owner loses 1 Mana at the start of their next turn (the crows steal seed).", art: "hr_strawman" },
    { id: "hr_blighted_husk", name: "Blighted Husk", type: "Unit", cost: 2, attack: 2, health: 3, move: 1, range: 1,
      text: "When it dies, its tile turns to Blight for 2 turns.", art: "hr_husk" },
    { id: "hr_rows_of_corn", name: "Rows of Corn", type: "Spell", cost: 1, target: "tile", hrTile: "corn",
      text: "Tall corn rises on the target tile and the 2 tiles beyond it in a line. Corn costs 2 AP to enter, and a Unit in corn can only be attacked from next to it. Fire burns it away.", art: "hr_boss_scarecrow" },
    { id: "hr_creeping_blight", name: "Creeping Blight", type: "Spell", cost: 2, target: "tile", hrTile: "blight",
      text: "The target tile and the tile beyond it turn to Blight for 3 turns. A Unit that ends its turn on Blight takes 1.", art: "hr_husk" },
    { id: "hr_harvest_moon", name: "Harvest Moon", type: "Spell", cost: 3, target: "ally", hrSpell: "moon",
      text: "Your Units heal 2. Your Strawmen gain +1 Attack this turn.", art: "hr_boss_mother" },
    { id: "hr_scythe_wind", name: "Scythe Wind", type: "Spell", cost: 3, target: "tile", hrTile: "scythe",
      text: "2 damage to every Unit on the target tile and the 2 tiles beyond it in a line. Corn there is cut down.", art: "hr_boss_scarecrow" },
    { id: "hr_rotting_granary", name: "Rotting Granary", type: "Artifact", cost: 2, grants: {},
      text: "Equip. At the start of your turn, a Strawman rises next to the bearer.", art: "hr_nest" },
    // Scarecrow King
    { id: "hr_lantern_field", name: "Lantern of the Field", type: "Artifact", cost: 2, grants: {}, boss: "scarecrow",
      text: "Equip. While the Scarecrow King carries it, he flees up to 7 hexes, not 5.", art: "hr_boss_scarecrow" },
    { id: "hr_straw_double", name: "Straw Double", type: "Spell", cost: 2, target: "ally", hrSpell: "double", boss: "scarecrow",
      text: "Target one of your Strawmen: it and the Scarecrow King swap places.", art: "hr_strawman" },
    { id: "hr_long_rows", name: "The Long Rows", type: "Spell", cost: 3, target: "ally", hrSpell: "rows", boss: "scarecrow",
      text: "Corn rises on every open tile 2 hexes from the target.", art: "hr_boss_scarecrow" },
    // Drowned Bell
    { id: "hr_undertow", name: "Undertow", type: "Spell", cost: 2, target: "enemy", hrSpell: "undertow", boss: "bell",
      text: "Drag an enemy Unit up to 2 hexes toward the nearest Water or Flood.", art: "hr_boss_bell" },
    { id: "hr_drowned_choir", name: "Drowned Choir", type: "Unit", cost: 3, attack: 2, health: 4, move: 2, range: 1, keywords: { Waterwalk: 1 }, boss: "bell",
      text: "Waterwalk. While it stands on Water or Flood, the Drowned Bell takes 1 less damage from each hit.", art: "hr_boss_bell" },
    { id: "hr_bell_rope", name: "Bell Rope", type: "Artifact", cost: 2, grants: {}, boss: "bell",
      text: "Equip. While the bearer lives, the tide rises one extra ring when the Bell is Silent.", art: "hr_boss_bell" },
    // Ash Tyrant
    { id: "hr_ember_herald", name: "Ember Herald", type: "Unit", cost: 2, attack: 2, health: 2, move: 2, range: 1, boss: "tyrant",
      text: "When it dies, its tile catches fire.", art: "hr_boss_tyrant" },
    { id: "hr_chain_cinders", name: "Chain of Cinders", type: "Spell", cost: 3, target: "enemy", hrSpell: "chain", boss: "tyrant",
      text: "Mark an enemy Unit. The next time the Ash Tyrant kills a Unit, every marked Unit takes 2.", art: "hr_boss_tyrant" },
    { id: "hr_crown_ash", name: "Crown of Ash", type: "Artifact", cost: 3, grants: {}, boss: "tyrant",
      text: "Equip. While the bearer is Gloating, it takes 1 less damage from each hit.", art: "hr_boss_tyrant" }
  ];
  for (const c of CARDS) {
    if (CARD_DB[c.id]) continue;
    const { art, ...rest } = c;
    CARD_DB[c.id] = { faction: "Neutral", keywords: {}, draftHidden: true, harvestRun: true, harvestCard: true, cardId: c.id, flavour: "", artOnlySrc: ART(art || c.id), ...rest };
  }
  const CORE = ["hr_strawman", "hr_crow_flock", "hr_blighted_husk", "hr_rows_of_corn", "hr_creeping_blight", "hr_harvest_moon", "hr_scythe_wind", "hr_rotting_granary"];
  const SIGNATURES = Object.fromEntries(["scarecrow", "bell", "tyrant"].map((b) => [b, CARDS.filter((c) => c.boss === b).map((c) => c.id)]));
  const UNITS = { scarecrow: ["hr_strawman", "hr_crow_flock", "hr_blighted_husk"], bell: ["hr_crow_flock", "hr_blighted_husk", "hr_drowned_choir"], tyrant: ["hr_crow_flock", "hr_blighted_husk", "hr_ember_herald"] };

  // ---- the overlays ----------------------------------------------------------------------------
  const corn = () => (state.hrCorn = state.hrCorn || {});
  const blight = () => (state.hrBlight = state.hrBlight || {});
  const cornAt = (h) => !!(h && state?.hrCorn?.[k(h)]);
  const blightAt = (h) => !!(h && state?.hrBlight?.[k(h)] != null);
  const open = (h) => isPlayableCell(h) && ![Terrain.MOUNTAIN, Terrain.WATER].includes(terrainAt(h));
  function addCorn(h) { if (!open(h) || state.flames?.[k(h)]) return false; corn()[k(h)] = true; return true; }
  function addBlight(h, turns) { if (!isPlayableCell(h) || terrainAt(h) === Terrain.MOUNTAIN) return false; blight()[k(h)] = (state.turnNumber || 1) + turns; return true; }
  // The target tile and the tiles beyond it, straight away from the caster.
  function lineFrom(source, tile, n) {
    const out = [tile];
    const dir = typeof dirIndexForBestStep === "function" && source ? dirIndexForBestStep(tile, source.pos, "push") : null;
    let h = tile;
    for (let i = 1; i < n && dir != null; i++) { h = add(h, DIRECTIONS[dir]); if (isPlayableCell(h)) out.push(h); }
    return out;
  }
  const hasArt = (u, id) => !!u?.artifactCardIds?.includes(id);

  // ---- spells ------------------------------------------------------------------------------------
  const baseTile = resolveTileSpell;
  resolveTileSpell = function (card, tile, source) {
    if (!card?.hrTile) return baseTile.apply(this, arguments);
    if (card.hrTile === "corn") {
      const n = lineFrom(source, tile, 3).filter(addCorn).length;
      log(`${card.name}: corn rises on ${n} tile${n === 1 ? "" : "s"}.`);
    } else if (card.hrTile === "blight") {
      const n = lineFrom(source, tile, 2).filter((h) => addBlight(h, 3)).length;
      log(`${card.name}: ${n} tile${n === 1 ? "" : "s"} turn to Blight.`);
    } else if (card.hrTile === "scythe") {
      for (const h of lineFrom(source, tile, 3)) {
        if (state.hrCorn) delete state.hrCorn[k(h)];
        const u = unitAt(h);
        if (u?.alive) dealDamage(null, u, 2, `${card.name} damage`);
      }
      log(`${card.name} cuts through the field.`);
    }
    cleanupDead();
  };
  const boss = () => state.units.find((u) => u.alive && u.rlBoss);
  const baseResolve = resolveSpell;
  resolveSpell = function (card, target, times, source) {
    if (!card?.hrSpell) return baseResolve.apply(this, arguments);
    const owner = source?.owner || state.activePlayer;
    if (card.hrSpell === "moon") {
      for (const u of state.units.filter((x) => x.alive && x.owner === owner)) {
        if (u.health < u.maxHealth) healUnit(u, 2);
        if (u.cardId === "hr_strawman") { u.attack += 1; u.hrMoon = (u.hrMoon || 0) + 1; }
      }
      log(`${card.name}: ${owner}'s Units heal 2 and the Strawmen grow fierce.`);
    } else if (card.hrSpell === "double") {
      const b = boss();
      if (b && target?.cardId === "hr_strawman") { const p = { ...b.pos }; b.pos = { ...target.pos }; target.pos = p; log(`${b.name} and a Strawman swap places.`); }
    } else if (card.hrSpell === "rows") {
      const ring = allCells().filter((h) => distance(h, target.pos) === 2 && !unitAt(h));
      const n = ring.filter(addCorn).length;
      log(`${card.name}: corn rises on ${n} tiles around ${target.name}.`);
    } else if (card.hrSpell === "undertow") {
      const wet = allCells().filter((h) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(h)));
      for (let step = 0; step < 2 && wet.length && target.alive; step++) {
        const d = (h) => Math.min(...wet.map((w) => distance(w, h)));
        if (d(target.pos) === 0) break;
        const next = neighbors(target.pos).filter((h) => isPlayableCell(h) && !unitAt(h) && terrainAt(h) !== Terrain.MOUNTAIN).sort((a, c) => d(a) - d(c))[0];
        if (!next || d(next) >= d(target.pos)) break;
        target.pos = { ...next };
      }
      log(`${card.name} drags ${target.name} to (${target.pos.q},${target.pos.r}).`);
    } else if (card.hrSpell === "chain") {
      target.hrChained = true;
      log(`${target.name} is bound in a Chain of Cinders.`);
    }
    cleanupDead();
  };
  // Straw Double only targets your Strawmen.
  const baseMatch = targetMatchesCardTarget;
  targetMatchesCardTarget = function (card, owner, unit) {
    if (card?.hrSpell === "double") return unit.owner === owner && unit.cardId === "hr_strawman";
    return baseMatch.apply(this, arguments);
  };

  // ---- corn on the board -----------------------------------------------------------------------
  const baseCost = movementCost;
  movementCost = function (unit, dest) {
    const c = baseCost.apply(this, arguments);
    return Number.isFinite(c) && cornAt(dest) && !hasKeyword(unit, "Flying") ? Math.max(c, 2) : c;
  };
  const inCornCover = (attacker, target) => cornAt(target?.pos) && attacker && distance(attacker.pos, target.pos) > 1;
  const baseLegal = legalAttacks;
  legalAttacks = function (unit) { return baseLegal.apply(this, arguments).filter((t) => !inCornCover(unit, t)); };
  const baseAttack = attackUnit;
  attackUnit = function (attacker, target) {
    if (inCornCover(attacker, target)) throw new Error(`${target.name} is hidden in the corn: attack from next to it.`);
    const out = baseAttack.apply(this, arguments);
    if (attacker?.cardId === "hr_crow_flock" && target && state.players[target.owner]) {
      state.players[target.owner].hrSteal = (state.players[target.owner].hrSteal || 0) + 1;
      log(`The crows steal seed: ${target.owner} will have 1 less Mana next turn.`);
    }
    return out;
  };

  // ---- damage and deaths ------------------------------------------------------------------------
  const baseDamage = dealDamage;
  dealDamage = function (source, target, amount, why) {
    let n = amount;
    const hr = window.CornHarvestRun?.fightCfg?.();
    if (target?.rlBoss === "bell" && n > 0 && state.units.some((u) => u.alive && u.cardId === "hr_drowned_choir" && u.owner === target.owner && [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(u.pos)))) n = Math.max(0, n - 1);
    if (hasArt(target, "hr_crown_ash") && hr?.mood === "gloating" && target.rlBoss && n > 0) n = Math.max(0, n - 1);
    const was = target?.health;
    const out = baseDamage.call(this, source, target, n, why);
    if (source?.rlBoss === "tyrant" && was > 0 && target.health <= 0 && target.owner !== source.owner) {
      const chained = state.units.filter((u) => u.alive && u.hrChained && u !== target);
      for (const u of chained) { u.hrChained = false; baseDamage.call(this, null, u, 2, "Chain of Cinders"); }
      if (chained.length) log(`The Chain of Cinders burns: ${chained.length} marked Unit${chained.length === 1 ? "" : "s"} take 2.`);
    }
    return out;
  };
  const baseCleanup = cleanupDead;
  cleanupDead = function () {
    const dying = (state?.units || []).filter((u) => u.alive && u.health <= 0 && (u.cardId === "hr_blighted_husk" || u.cardId === "hr_ember_herald")).map((u) => ({ id: u.cardId, pos: { ...u.pos } }));
    const out = baseCleanup.apply(this, arguments);
    for (const d of dying) {
      if (d.id === "hr_blighted_husk" && addBlight(d.pos, 2)) log(`The Husk bursts: (${d.pos.q},${d.pos.r}) turns to Blight.`);
      if (d.id === "hr_ember_herald") { try { window.CornDaemons?.ignite?.(d.pos, "the Ember Herald", "P2"); } catch {} }
    }
    return out;
  };

  // ---- turns -------------------------------------------------------------------------------------
  const baseStart = startTurn;
  startTurn = function (playerId) {
    const out = baseStart.apply(this, arguments);
    try {
      const t = state.turnNumber || 1;
      for (const [key, until] of Object.entries(state.hrBlight || {})) if (t > until) delete state.hrBlight[key];
      for (const key of Object.keys(state.hrCorn || {})) if (state.flames?.[key]) { delete state.hrCorn[key]; log(`Corn at (${key}) burns away.`); }
      const p = state.players[playerId];
      if (p?.hrSteal) { p.manaCurrent = Math.max(0, (p.manaCurrent || 0) - p.hrSteal); log(`${playerId} loses ${p.hrSteal} Mana to the crows.`); p.hrSteal = 0; }
      for (const u of state.units.filter((x) => x.alive && x.owner === playerId && hasArt(x, "hr_rotting_granary"))) {
        const spot = neighbors(u.pos).find((h) => isPlayableCell(h) && !unitAt(h) && !buildingAt?.(h) && isPassableTerrain(terrainAt(h)) && terrainAt(h) !== Terrain.WATER);
        if (spot && window.CornHarvestRun?.spawn?.("hr_strawman", playerId, [spot])) log(`A Strawman crawls out of the Rotting Granary.`);
      }
    } catch (e) { console.warn(e); }
    return out;
  };
  const baseEnd = endTurn;
  endTurn = function () {
    try {
      const me = state.activePlayer;
      for (const u of state.units.filter((x) => x.alive && x.owner === me)) {
        if (u.hrMoon) { u.attack -= u.hrMoon; u.hrMoon = 0; }
        if (blightAt(u.pos)) dealDamage(null, u, 1, "the Blight");
      }
      cleanupDead();
    } catch (e) { console.warn(e); }
    return baseEnd.apply(this, arguments);
  };

  // ---- drawing -----------------------------------------------------------------------------------
  function drawOverlays() {
    const svg = document.getElementById("boardSvg");
    if (!svg || typeof state === "undefined" || !state) return;
    svg.querySelectorAll(".hc-corn, .hc-blight").forEach((n) => n.remove());
    if (!svg.querySelector("#hcCornPat")) {
      const defs = svg.querySelector("defs") || svg.insertBefore(document.createElementNS(SVG_NS, "defs"), svg.firstChild);
      const pat = document.createElementNS(SVG_NS, "pattern");
      pat.id = "hcCornPat"; pat.setAttribute("patternUnits", "userSpaceOnUse"); pat.setAttribute("width", "9"); pat.setAttribute("height", "14");
      // a stalk with two husks, repeated: tall corn standing in rows
      pat.innerHTML = '<rect width="9" height="14" fill="#5b4314" fill-opacity=".55"/>'
        + '<path d="M4.5 14 V1" stroke="#f3cf62" stroke-width="1.4"/>'
        + '<path d="M4.5 9 Q1 7 1.5 3 M4.5 6 Q8 4 7.5 1" stroke="#c9a23c" stroke-width="1.1" fill="none"/>'
        + '<ellipse cx="4.5" cy="2.4" rx="1.4" ry="2.4" fill="#ffd96b"/>';
      defs.appendChild(pat);
      const bp = document.createElementNS(SVG_NS, "pattern");
      bp.id = "hcBlightPat"; bp.setAttribute("patternUnits", "userSpaceOnUse"); bp.setAttribute("width", "12"); bp.setAttribute("height", "12");
      bp.innerHTML = '<rect width="12" height="12" fill="#3b2442" fill-opacity=".62"/><circle cx="3" cy="4" r="1.6" fill="#9fd45a" fill-opacity=".7"/><circle cx="9" cy="9" r="1.2" fill="#9fd45a" fill-opacity=".55"/>';
      defs.appendChild(bp);
    }
    const draw = (key, cls, glyph) => {
      const [q, r] = key.split(",");
      const hex = svg.querySelector(`polygon.hex[data-q="${q}"][data-r="${r}"]`);
      if (!hex || !hex.parentNode) return;
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", cls);
      const shape = document.createElementNS(SVG_NS, "polygon");
      shape.setAttribute("points", hex.getAttribute("points"));
      g.appendChild(shape);
      const b = hex.getBBox();
      const t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("x", b.x + b.width / 2); t.setAttribute("y", b.y + b.height * 0.36);
      t.setAttribute("text-anchor", "middle"); t.setAttribute("font-size", Math.round(b.width * 0.28));
      t.textContent = glyph;
      g.appendChild(t);
      hex.after(g);
    };
    for (const key of Object.keys(state.hrBlight || {})) draw(key, "hc-blight", "☣");
    for (const key of Object.keys(state.hrCorn || {})) draw(key, "hc-corn", "🌾");
  }
  const baseRenderBoard = renderBoard;
  renderBoard = function () { const out = baseRenderBoard.apply(this, arguments); try { drawOverlays(); } catch {} return out; };
  const css = document.createElement("style");
  css.textContent = `
    .hc-corn, .hc-blight { pointer-events: none; }
    .hc-corn polygon { fill: url(#hcCornPat); stroke: #3a2a08; stroke-width: 2.2; }
    .hc-blight polygon { fill: url(#hcBlightPat); stroke: #9fd45a; stroke-width: 1.8; }
    .hc-corn text, .hc-blight text { opacity: .9; }`;
  document.head.appendChild(css);

  window.CornHarvestCards = { version: VERSION, CARDS, CORE, SIGNATURES, UNITS, cornAt, blightAt, addCorn, addBlight };
})();
