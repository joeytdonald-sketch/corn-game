// v0.150.2 — forward summoning: one Leader and one card per faction can bring
// Units into play away from the Player Zone.
//
//   Daemons   Karzul's Molten Crown and Hellgate Units (hellfire.js, unchanged)
//   Humanum   Darius's Muster: your Units may be played next to him, for 1 of his AP each,
//             twice a turn at most (v0.195; it took all his AP). They gain Shield (v0.207).
//             Card: War Engineer (Encampment).
//   Nereids   Ketos's Tidegate: your Units may be played on any empty Flood tile,
//             which drains back to its old terrain. Card: Pearl Diver (Surfacing).
//   Elphin    Sylvae's Moonpath: once a turn, one of your Units in a Forest can step
//             to any other empty Forest tile. Card: Mistwalker (Rootgate).
//   Sylphs    Aeris's Skydrop: your Flying Units may be played next to Aeris.
//             Card: Second Wind, which returns a Unit from your graveyard.
//   Duneborn  Tunnel (v0.201.0, tunnel.js): every Unit with Burrow, on Sand within 2 of one of
//             your Units.
//
// The bot is not taught these; it uses them when they turn up among its legal tiles.
(function () {
  "use strict";
  if (typeof legalSpawns !== "function" || !window.CARD_DB || !window.LEADER_DB) return;

  const TEXT = {
    Muster: "Your Units may be played on an empty tile next to this Leader. Each one costs it 1 AP; twice a turn at most. After entering play that way they gain Shield (too late for Imperial Guard to count it).",
    Tidegate: "Your Units may be played on any empty Flood tile. The Flood drains back to its old terrain.",
    Moonpath: "Once each turn, one of your Units standing in a Forest can step to any other empty Forest tile, paying that tile's AP cost.",
    Skydrop: "Your Flying Units may be played on an empty tile next to this Leader.",
    Surfacing: "You may play this on any empty Water or Flood tile within 2 of one of your Units.",
    Rootgate: "You may play this on any empty Forest tile within 2 of one of your Units."
  };
  for (const [name, text] of Object.entries(TEXT)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: "Summoning", text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }
  function grant(db, id, keyword, sentence) {
    const c = db[id];
    if (!c || c.keywords?.[keyword]) return;
    c.keywords = { ...(c.keywords || {}), [keyword]: 1 };
    c.text = `${(c.text || "").trim()} ${sentence}`.trim();
  }
  grant(window.LEADER_DB, "humanum_darius", "Muster", "Muster: your Units may be played next to him, for 1 of his AP each, and gain Shield after they enter play. Twice a turn at most.");
  grant(window.LEADER_DB, "nereid_ketos", "Tidegate", "Tidegate: your Units may be played on any empty Flood tile, draining it.");
  grant(window.LEADER_DB, "elphin_sylvae", "Moonpath", "Moonpath: once a turn, one of your Units in a Forest can step to any other empty Forest tile.");
  grant(window.LEADER_DB, "sylph_aeris", "Skydrop", "Skydrop: your Flying Units may be played next to Aeris.");
  grant(window.CARD_DB, "nereid_pearl_diver", "Surfacing", "Surfacing: may be played on any empty Water or Flood tile within 2 of your Units.");
  grant(window.CARD_DB, "elphin_mistwalker", "Rootgate", "Rootgate: may be played on any empty Forest tile within 2 of your Units.");

  const leaderWith = (owner, kw) => state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, kw));
  const nearAlly = (h, owner, reach) => state.units.some((u) => u.alive && u.owner === owner && distance(u.pos, h) <= reach);
  // Muster: 1 AP a Unit, MUSTERS a turn. The count lives on the Leader, so it travels with the match (online, replays, the bot's trials).
  const MUSTERS = 2, turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  const mustered = (u) => (u.musterTurn === turnNow() ? u.musterCount || 0 : 0);
  const canMuster = (u) => u.remainingAP >= 1 && !u.expended && mustered(u) < MUSTERS;

  // ---- where a Unit may enter -----------------------------------------------------------
  let ctx = null;
  function forwardSource(h, owner, card) {
    if (!card || card.type !== "Unit") return null;
    const t = terrainAt(h);
    const kw = card.keywords || {};
    if (kw.Surfacing && (t === Terrain.WATER || t === Terrain.FLOOD) && nearAlly(h, owner, 2)) return "Surfacing";
    if (kw.Rootgate && t === Terrain.FOREST && nearAlly(h, owner, 2)) return "Rootgate";
    if (kw.Tunnel && t === "Sand" && nearAlly(h, owner, 2)) return "Tunnel";
    if (t === Terrain.FLOOD && leaderWith(owner, "Tidegate")) return "Tidegate";
    const aeris = kw.Flying && leaderWith(owner, "Skydrop");
    if (aeris && distance(aeris.pos, h) === 1) return "Skydrop";
    if (ctx?.still && ctx.muster === undefined) ctx.muster = leaderWith(owner, "Muster") || null;
    const darius = ctx?.still ? ctx.muster : leaderWith(owner, "Muster");
    if (darius && canMuster(darius) && distance(darius.pos, h) === 1) return "Muster";
    return null;
  }
  const previousSource = spawnSourceFor;
  spawnSourceFor = function (h, owner) {
    const base = previousSource.apply(this, arguments);
    if (base || !ctx || ctx.owner !== owner) return base;
    return forwardSource(h, owner, ctx.card);
  };
  // The tiles where playing this card is a Muster that gives it Shield: labelled on the board, so it's known before the card is played.
  function shieldTiles(card, owner) {
    if (card?.type !== "Unit" || card.keywords?.Shield || !leaderWith(owner, "Muster")) return [];
    const outer = ctx;
    ctx = { card, owner };
    try { return (legalCache?.spawns || []).filter((h) => spawnSourceFor(h, owner) === "Muster"); } finally { ctx = outer; }
  }
  // What the card panels say about it, while he can still Muster.
  function musterHint(card, owner) {
    const lead = card?.type === "Unit" && leaderWith(owner, "Muster");
    return lead && canMuster(lead) ? `Or play it next to ${lead.name} for 1 of his AP${card.keywords?.Shield ? "" : ": it gains Shield"}.` : "";
  }
  if (typeof v111CardTargetText === "function") {
    const previousTargetText = v111CardTargetText;
    v111CardTargetText = function (card) {
      return [previousTargetText.apply(this, arguments), musterHint(card, state.activePlayer)].filter(Boolean).join(" ");
    };
  }
  const previousLegal = legalSpawns;
  legalSpawns = function (cardId, owner) {
    const outer = ctx;
    ctx = { card: CARD_DB[cardId], owner, still: true }; // still: nothing changes while the tiles are gone through, so Leaders are looked up once
    try { return previousLegal.apply(this, arguments); } finally { ctx = outer; }
  };
  const previousPlay = playUnitCardAt;
  playUnitCardAt = function (cardIndex, pos) {
    const owner = state.activePlayer;
    const cardId = state.players[owner]?.hand?.[cardIndex], card = CARD_DB[cardId];
    const outer = ctx;
    ctx = { card, owner };
    try {
      const source = card?.type === "Unit" && pos ? spawnSourceFor(pos, owner) : null;
      const before = state.units.length;
      const result = previousPlay.apply(this, arguments);
      if (state.units.length > before) {
        if (source === "Tidegate") {
          consumeFloodTile(pos);
          log(`Tidegate: ${card.name} rises out of the Flood at (${pos.q},${pos.r}), and the water drains away.`);
        } else if (source === "Muster") {
          const darius = leaderWith(owner, "Muster");
          if (darius) { darius.musterCount = mustered(darius) + 1; darius.musterTurn = turnNow(); darius.remainingAP = Math.max(0, darius.remainingAP - 1); }
          // v0.207: it gains Shield, without Imperial Guard's +1/+1. In 84 games each he won 57% like this, 82% with the +1/+1, and 34-41% with no Shield.
          const u = state.units.find((x) => x.alive && x.owner === owner && x.cardId === cardId && sameHex(x.pos, pos)), gains = !!u && !u.keywords?.Shield;
          if (gains) { u.keywords.Shield = 1; window.CornBuffs?.note(u, darius?.name || "Muster", { text: "Shield" }); }
          log(`Muster: ${card.name} answers ${darius?.name || "the Leader"}'s call for 1 AP${gains ? " and gains Shield" : ""} (${darius?.musterCount || 1} of ${MUSTERS} this turn).`);
        } else if (source === "Skydrop") log(`Skydrop: ${card.name} drops out of the sky beside Aeris.`);
        else if (source === "Surfacing") log(`${card.name} surfaces at (${pos.q},${pos.r}).`);
        else if (source === "Rootgate") log(`${card.name} steps out of the trees at (${pos.q},${pos.r}).`);
        else if (source === "Tunnel") {
          log(`Tunnel: ${card.name} comes up through the Sand at (${pos.q},${pos.r}).`);
          window.CornDuneborn?.landed(state.units.find((u) => u.alive && u.owner === owner && u.cardId === cardId && sameHex(u.pos, pos)));
        }
      }
      return result;
    } finally { ctx = outer; }
  };

  // ---- Moonpath: forest to forest ---------------------------------------------------------
  function moonpathReady(unit) {
    if (!unit?.alive || terrainAt(unit.pos) !== Terrain.FOREST) return false;
    if (state.moonpathUsed?.[unit.owner]) return false;
    return !!leaderWith(unit.owner, "Moonpath");
  }
  function portalTiles(unit) {
    return allCells().filter((h) => terrainAt(h) === Terrain.FOREST && distance(h, unit.pos) > 1 && !unitAt(h) &&
      Number.isFinite(movementCost(unit, h)) && movementCost(unit, h) <= unit.remainingAP);
  }
  const previousLegalMoves = legalMoves;
  legalMoves = function (unit) {
    const base = previousLegalMoves.apply(this, arguments);
    if (!moonpathReady(unit) || unit.remainingAP <= 0) return base;
    try { if (typeof canActWith === "function" && canActWith(unit)) return base; } catch { return base; }
    return base.concat(portalTiles(unit));
  };
  const previousMove = moveUnit;
  moveUnit = function (unit, dest) {
    const portal = moonpathReady(unit) && dest && distance(unit.pos, dest) > 1 && terrainAt(dest) === Terrain.FOREST;
    const from = unit && { ...unit.pos };
    const result = previousMove.apply(this, arguments);
    if (portal) {
      state.moonpathUsed = { ...(state.moonpathUsed || {}), [unit.owner]: true };
      log(`Moonpath: ${unit.name} slips through the trees from (${from.q},${from.r}) to (${dest.q},${dest.r}).`);
    }
    return result;
  };
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    if (typeof state !== "undefined" && state) state.moonpathUsed = {};
    return previousStartTurn.apply(this, arguments);
  };

  // ---- Second Wind: return a Unit from the graveyard --------------------------------------
  function reviveChoice(owner, maxCost) {
    const grave = state.players[owner]?.graveyard || [];
    let best = -1;
    grave.forEach((id, i) => {
      const c = CARD_DB[id];
      if (!c || c.type !== "Unit" || (Number(c.cost) || 0) > maxCost) return;
      if (best < 0 || c.cost >= CARD_DB[grave[best]].cost) best = i; // ties: the most recent
    });
    return best;
  }
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    if (effect?.kind !== "revive") return previousResolve.apply(this, arguments);
    const owner = target?.owner || state.activePlayer;
    const grave = state.players[owner]?.graveyard || [];
    const index = reviveChoice(owner, Number(effect.maxCost || 4));
    if (index < 0) { log(`${card.name}: no Unit costing ${effect.maxCost || 4} or less in the graveyard.`); return; }
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, owner));
    const near = (h) => foes.reduce((m, f) => Math.min(m, distance(h, f.pos)), 99);
    const spot = neighbors(target.pos).filter((h) => isPlayableCell(h) && !unitAt(h) && terrainAt(h) !== Terrain.MOUNTAIN)
      .sort((a, b) => near(a) - near(b) || a.q - b.q || a.r - b.r)[0];
    if (!spot) { log(`${card.name}: no empty tile next to ${target.name}.`); return; }
    const id = grave.splice(index, 1)[0];
    const unit = makeUnitFromCard(CARD_DB[id], owner, spot);
    unit.pos = { ...spot };
    state.units.push(unit);
    log(`${card.name}: ${unit.name} returns from the graveyard at (${spot.q},${spot.r}).`);
  };

  window.CornSpawnPaths = { forwardSource, shieldTiles, musterHint, portalTiles, reviveChoice, TEXT };
})();
