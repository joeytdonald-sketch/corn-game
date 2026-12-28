// v0.205.0 — Moult: a Hydra grows out of a Hatchling (the user's idea, 28 Dec), Sehkara's way forward.
//
// A Unit with Heads can be played onto one of your Hydra Hatchlings that started your turn on the board, wherever it stands,
// for 2 less Mana (never below 1). The Hatchling doesn't die: it grows. The Hydra keeps every buff it had (Attack, Health,
// Heads it grew, Artifacts and what they gave), enters at full Health, sheds Poison, Stun and the like with the old skin, and
// can attack at once with the AP the Hatchling had left. The enemy gets a turn to kill the Hatchling first.
(function () {
  "use strict";
  const db = window.CARD_DB, HATCHLING = "dune_hydra_hatchling";
  if (!db?.[HATCHLING] || typeof legalSpawns !== "function" || typeof playUnitCardAt !== "function") return;

  const VERSION = "0.204.0";
  const tuning = { discount: 2, headCap: 3 };
  const TEXT = `If this started your turn on the board, you can play a Unit with Heads onto it for ${tuning.discount} less Mana (at least 1). It grows into that Unit where it stands: it keeps its buffs, the Heads it grew and its Artifacts, enters at full Health, and can attack at once with the AP this had left.`;
  if (window.KEYWORD_DB) window.KEYWORD_DB.Moult = { group: "Duneborn", text: TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Moult = TEXT;
  const base = db[HATCHLING];
  base.keywords = { ...base.keywords, Moult: 1 };
  base.text = "Haste. Heads (1). Moult: if this started your turn on the board, you can play a Unit with Heads onto it for 2 less Mana. It keeps this Unit's buffs and can attack at once. Sandbound.";
  const headsText = window.KEYWORD_DB?.Heads;
  if (headsText?.text) headsText.text += " You can play a Unit with Heads onto one of your Hydra Hatchlings (Moult).";

  const mana = (owner) => state.players[owner]?.manaCurrent ?? 0;
  const hydra = (card) => card?.type === "Unit" && !!card.keywords?.Heads && card.id !== HATCHLING;
  const costOf = (card) => Math.max(1, (Number(card.cost) || 0) - tuning.discount);
  // The mark every new Unit gets on the turn it is made (playtest-v015812.js).
  const isNew = (u) => u.arrivedV015812 === `${Number(state.turnSerialV015812) || 0}:${state.activePlayer}`;
  const canHost = (u, owner) => !!u?.alive && u.owner === owner && u.cardId === HATCHLING && !u.keywords?.NoMoult && hasKeyword(u, "Moult") && !isNew(u);
  const hosts = (owner) => state.units.filter((u) => canHost(u, owner));
  const hostAt = (h, owner = state.activePlayer) => state.units.find((u) => u.alive && sameHex(u.pos, h) && canHost(u, owner)) || null;
  const fits = (card, owner) => hydra(card) && costOf(card) <= mana(owner) && state.units.some((u) => canHost(u, owner));

  // ---- where, and for how much ----------------------------------------------------------------------
  let growing = null; // { pos, cardId, cost } while a Moult goes through
  const previousSource = spawnSourceFor;
  spawnSourceFor = function (h) {
    if (growing && sameHex(growing.pos, h)) return "Moult";
    return previousSource.apply(this, arguments);
  };
  const previousLegal = legalSpawns;
  legalSpawns = function (cardId, owner) {
    const tiles = previousLegal.apply(this, arguments), card = db[cardId];
    if (growing || !state || !hydra(card)) return tiles;
    const young = fits(card, owner) ? hosts(owner) : [];
    if (!young.length) return tiles;
    return (mana(owner) < card.cost ? [] : tiles).concat(young.map((u) => ({ ...u.pos })));
  };
  if (typeof v027CardCannotPlayReason === "function") {
    const previousReason = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId = state.activePlayer) {
      if (hydra(card) && card.cost > mana(playerId) && fits(card, playerId)) return previousReason.call(this, { ...card, cost: costOf(card) }, playerId);
      return previousReason.apply(this, arguments);
    };
  }
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    if (growing && card?.id === growing.cardId) return previousSpend.call(this, { ...card, cost: growing.cost });
    return previousSpend.apply(this, arguments);
  };

  // ---- growing ----------------------------------------------------------------------------------------
  // What the Hydra takes over from its Hatchling.
  function legacy(young) {
    const heads = Math.max(0, (Number(young.keywords?.Heads) || 1) - (base.keywords.Heads || 1)), keywords = {};
    for (const k in young.keywords || {}) if (!(k in base.keywords) && young.keywords[k]) keywords[k] = young.keywords[k];
    return {
      attack: Math.max(0, (young.attack || 0) - base.attack), health: Math.max(0, (young.maxHealth || 0) - base.health), heads, keywords,
      move: Math.max(0, (young.move || 0) - base.move), range: Math.max(0, (young.range || 1) - (base.range || 1)),
      artifacts: (young.artifacts || []).slice(), artifactCardIds: (young.artifactCardIds || []).slice()
    };
  }
  function grow(young, unit) {
    const g = legacy(young);
    unit.attack += g.attack; unit.maxHealth += g.health; unit.health = unit.maxHealth;
    unit.move += g.move; unit.range += g.range;
    unit.keywords = { ...unit.keywords };
    for (const k in g.keywords) unit.keywords[k] = Math.max(Number(unit.keywords[k]) || 0, Number(g.keywords[k]) || 1);
    unit.keywords.Heads = Math.min(Math.max(tuning.headCap, unit.keywords.Heads), unit.keywords.Heads + g.heads);
    unit.artifacts = (unit.artifacts || []).concat(g.artifacts); unit.artifactCardIds = (unit.artifactCardIds || []).concat(g.artifactCardIds);
    // Buffs that end by themselves still do: their counters come along.
    for (const k of ["surgeV194", "frenzyV161", "frenzyExtraV161"]) if (young[k]) unit[k] = (unit[k] || 0) + young[k];
    for (const k of ["mirageVeilV160", "mirageFromV199"]) if (young[k]) unit[k] = young[k];
    for (const b of young.buffs || []) window.CornBuffs?.note(unit, b.from, b);
    unit.remainingAP = Math.max(0, Number(young.remainingAP) || 0);
    unit.facing = young.facing;
    delete unit.arrivedV015812; // it was already here: it can attack
    unit.moultedV205 = young.id;
    return g;
  }

  const previousPlay = playUnitCardAt;
  playUnitCardAt = function (cardIndex, pos) {
    const owner = state.activePlayer, card = db[state.players[owner]?.hand?.[cardIndex]];
    const young = pos && !growing && hydra(card) ? hostAt(pos, owner) : null;
    if (!young) return previousPlay.apply(this, arguments);
    const cost = costOf(card);
    if (mana(owner) < cost) throw new Error(`${card.name} costs ${cost} Mana on a Hydra Hatchling; you have ${mana(owner)}.`);
    const at = state.units.indexOf(young), before = new Set(state.units.map((u) => u.id));
    state.units.splice(at, 1); // not a death: nothing that watches for one goes off
    growing = { pos: { ...pos }, cardId: card.id, cost };
    let result;
    try { result = previousPlay.apply(this, arguments); }
    catch (error) {
      if (!state.units.some((u) => !before.has(u.id) && u.alive && sameHex(u.pos, pos))) state.units.splice(at, 0, young);
      throw error;
    } finally { growing = null; }
    const unit = state.units.find((u) => !before.has(u.id) && u.alive && u.cardId === card.id && sameHex(u.pos, pos));
    if (!unit) return result;
    const g = grow(young, unit), kept = [g.attack ? `+${g.attack} Attack` : "", g.health ? `+${g.health} Health` : "", g.heads ? `${g.heads} grown Head${g.heads === 1 ? "" : "s"}` : "", ...g.artifacts].filter(Boolean);
    // The base log line names the printed cost; show what was really paid.
    for (const list of [state.log, state.fullLog]) for (let i = (list || []).length - 1; i >= 0; i--) {
      if (typeof list[i] === "string" && list[i].startsWith(`${owner} plays ${card.name} at`)) { list[i] = list[i].replace(`for ${card.cost} Mana`, `for ${cost} Mana`); break; }
    }
    log(`Moult: ${unit.name} grows out of the Hydra Hatchling at (${pos.q},${pos.r})${kept.length ? ` and keeps ${kept.join(", ")}` : ""}. It can attack at once.`);
    return result;
  };

  // ---- telling the player -------------------------------------------------------------------------------
  // What would stand there: for the tag on the board and the message.
  function preview(card, young) {
    const g = legacy(young);
    return { attack: card.attack + g.attack, health: card.health + g.health, heads: Math.min(Math.max(tuning.headCap, card.keywords.Heads), card.keywords.Heads + g.heads), ap: Math.max(0, Number(young.remainingAP) || 0), cost: costOf(card) };
  }
  if (typeof selectCard === "function") {
    const previousSelect = selectCard;
    selectCard = function () {
      const result = previousSelect.apply(this, arguments);
      try {
        const card = db[state.players[state.activePlayer]?.hand?.[selectedCardIndex]];
        if (mode === "card" && fits(card, state.activePlayer)) setMessage(`${card.name} selected. Click a Hydra Hatchling marked MOULT to grow it there for ${costOf(card)} Mana (it keeps its buffs and can attack at once)${mana(state.activePlayer) >= card.cost ? ", or a highlighted tile" : ""}.`);
      } catch { /* only a message */ }
      return result;
    };
  }

  window.CornMoult = { version: VERSION, tuning, hydra, costOf, hosts, hostAt, fits, preview, legacy };
})();
