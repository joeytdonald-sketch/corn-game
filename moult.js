// v0.205.0 — Moult: a Hydra grows out of a Hatchling (the user's idea, 28 Dec), Sehkara's way forward.
//
// A Unit with Heads can be played onto one of your Hydra Hatchlings, wherever it stands, for 1 less Mana (never below 1). The
// Hatchling doesn't die: it grows, and whatever is on it stays, good and bad (the user, 28 Dec: "that gives some clarity and
// fairness"): Attack, Health, Heads it grew, Artifacts and what they gave, Poison, Stun, Root, Fused, lost Attack, the AP it has
// left. Only wounds don't carry: it enters at full Health.
// v0.213: the Hydra arrives like any Unit you play, so it can move but not attack until your next turn, unless it has Haste of its
// own (the user, 30 Dec: "Remove haste from the moulted hydras"). It used to attack at once from a Hatchling that was already there:
// about 7 times a game, and Sehkara won 63% of 168 games.
// v0.209: growing also gives +1 Attack (38% to 43% in 56 test games; +1/+1 was too much: 68%).
// v0.210: a Hatchling that lives to the start of its owner's next turn gains +1 Health, once, and the Hydra keeps it like any
// other buff. So the reward is for keeping it alive, and the enemy can answer by killing it young.
(function () {
  "use strict";
  const db = window.CARD_DB, HATCHLING = "dune_hydra_hatchling";
  if (!db?.[HATCHLING] || typeof legalSpawns !== "function" || typeof playUnitCardAt !== "function") return;

  const VERSION = "0.213.1";
  const tuning = { discount: 1, headCap: 3, growAttack: 1, growHealth: 1 }; // 2 less was too much: 77% in 15 bot games, against 47% in 52 at 1 less
  const TEXT = `You can play a Unit with Heads onto this for ${tuning.discount} less Mana (at least 1). It grows into that Unit where it stands with +${tuning.growAttack} Attack and keeps everything on it: buffs, grown Heads, Artifacts, debuffs such as Poison, Stun and Fused, and the AP it has left. It enters at full Health and arrives like any Unit you play: it can move, but can't attack until your next turn.${tuning.growHealth ? ` A Hatchling still alive at the start of your next turn gains +${tuning.growHealth} Health, once, and passes that on too.` : ""}`;
  if (window.KEYWORD_DB) window.KEYWORD_DB.Moult = { group: "Duneborn", text: TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Moult = TEXT;
  const base = db[HATCHLING];
  base.keywords = { ...base.keywords, Moult: 1 };
  base.text = "Haste. Heads (1). Sandbound. At the start of your next turn it gains +1 Health, once. Moult: you can play a Unit with Heads onto this for 1 less Mana. It gains +1 Attack, keeps this Unit's buffs and debuffs, and can attack from your next turn.";
  const headsText = window.KEYWORD_DB?.Heads;
  if (headsText?.text) headsText.text += " You can play a Unit with Heads onto one of your Hydra Hatchlings (Moult).";

  const mana = (owner) => state.players[owner]?.manaCurrent ?? 0;
  const hydra = (card) => card?.type === "Unit" && !!card.keywords?.Heads && card.id !== HATCHLING;
  const costOf = (card) => Math.max(1, (Number(card.cost) || 0) - tuning.discount);
  const canHost = (u, owner) => !!u?.alive && u.owner === owner && u.cardId === HATCHLING && !u.keywords?.NoMoult && hasKeyword(u, "Moult");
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
    return (mana(owner) < card.cost || window.CornXCost?.below?.(card) ? [] : tiles).concat(young.map((u) => ({ ...u.pos })));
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
    return { // less than its card counts too: a weakened Hatchling makes a weakened Hydra
      attack: (young.attack || 0) - base.attack, health: (young.maxHealth || 0) - base.health, heads, keywords,
      move: (young.move || 0) - base.move, range: Math.max(0, (young.range || 1) - (base.range || 1)),
      artifacts: (young.artifacts || []).slice(), artifactCardIds: (young.artifactCardIds || []).slice()
    };
  }
  function grow(young, unit) {
    const g = legacy(young);
    unit.attack = Math.max(0, unit.attack + g.attack + tuning.growAttack); unit.maxHealth = Math.max(1, unit.maxHealth + g.health); unit.health = unit.maxHealth;
    unit.move = Math.max(0, unit.move + g.move); unit.range += g.range;
    unit.statuses = { ...(unit.statuses || {}), ...JSON.parse(JSON.stringify(young.statuses || {})) };
    unit.keywords = { ...unit.keywords };
    for (const k in g.keywords) unit.keywords[k] = Math.max(Number(unit.keywords[k]) || 0, Number(g.keywords[k]) || 1);
    unit.keywords.Heads = Math.min(Math.max(tuning.headCap, unit.keywords.Heads), unit.keywords.Heads + g.heads);
    unit.artifacts = (unit.artifacts || []).concat(g.artifacts); unit.artifactCardIds = (unit.artifactCardIds || []).concat(g.artifactCardIds);
    // Buffs that end by themselves still do: their counters come along.
    for (const k of ["surgeV194", "frenzyV161", "frenzyExtraV161"]) if (young[k]) unit[k] = (unit[k] || 0) + young[k];
    for (const k of ["mirageVeilV160", "mirageFromV199"]) if (young[k]) unit[k] = young[k];
    for (const b of young.buffs || []) window.CornBuffs?.note(unit, b.from, b);
    if (tuning.growAttack) window.CornBuffs?.note(unit, "Moult", { attack: tuning.growAttack });
    unit.remainingAP = Math.max(0, Number(young.remainingAP) || 0);
    unit.facing = young.facing;
    unit.moultedV205 = young.id;
    window.CornEvolve?.settle(unit); // v0.213.0: a Head it took over can bring its ability at once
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
    const signed = (n, what) => (n ? `${n > 0 ? "+" : ""}${n} ${what}` : "");
    const g = grow(young, unit), kept = [signed(g.attack, "Attack"), signed(g.health, "Health"), g.heads ? `${g.heads} grown Head${g.heads === 1 ? "" : "s"}` : "", ...g.artifacts, ...Object.keys(unit.statuses)].filter(Boolean);
    // The base log line names the printed cost; show what was really paid (evolve.js does it for an X Hydra).
    if (!card.xCost) for (const list of [state.log, state.fullLog]) for (let i = (list || []).length - 1; i >= 0; i--) {
      if (typeof list[i] === "string" && list[i].startsWith(`${owner} plays ${card.name} at`)) { list[i] = list[i].replace(`for ${card.cost} Mana`, `for ${cost} Mana`); break; }
    }
    log(`Moult: ${unit.name} grows out of the Hydra Hatchling at (${pos.q},${pos.r}) with +${tuning.growAttack} Attack${kept.length ? ` and keeps ${kept.join(", ")}` : ""}. ${hasKeyword(unit, "Haste") ? "It has Haste: it can attack at once." : "It can move, and attack from its next turn."}`);
    return result;
  };

  // ---- a turn older ---------------------------------------------------------------------------------------
  // Only those that were there before the turn began: one the Brood brings now waits for the next.
  if (typeof startTurn === "function") {
    const previousStart = startTurn;
    startTurn = function (playerId) {
      const young = tuning.growHealth && state ? state.units.filter((u) => u.alive && u.owner === playerId && u.cardId === HATCHLING && !u.grownV210).map((u) => u.id) : [];
      const result = previousStart.apply(this, arguments);
      let n = 0;
      if (young.length) for (const u of state.units) {
        if (!u.alive || u.grownV210 || u.cardId !== HATCHLING || !young.includes(u.id)) continue;
        u.grownV210 = true; n++;
        u.maxHealth += tuning.growHealth; u.health += tuning.growHealth;
        window.CornBuffs?.note(u, "A turn older", { health: tuning.growHealth });
      }
      if (n) log(`${n === 1 ? "A Hydra Hatchling has" : `${n} Hydra Hatchlings have`} grown: +${tuning.growHealth} Health.`);
      return result;
    };
  }

  // ---- telling the player -------------------------------------------------------------------------------
  // What would stand there: for the tag on the board and the message.
  function preview(card, young) {
    if (card.xHydra && window.CornEvolve) card = window.CornEvolve.at(card, window.CornXCost.xNow(card, costOf(card)) + 1); // v0.213.0: X counts as 1 more here
    const g = legacy(young);
    return { attack: Math.max(0, card.attack + g.attack + tuning.growAttack), health: Math.max(1, card.health + g.health), heads: Math.min(Math.max(tuning.headCap, card.keywords.Heads), card.keywords.Heads + g.heads), ap: Math.max(0, Number(young.remainingAP) || 0), cost: costOf(card) };
  }
  if (typeof selectCard === "function") {
    const previousSelect = selectCard;
    selectCard = function () {
      const result = previousSelect.apply(this, arguments);
      try {
        const card = db[state.players[state.activePlayer]?.hand?.[selectedCardIndex]];
        if (mode === "card" && fits(card, state.activePlayer)) setMessage(`${card.name} selected. Click a Hydra Hatchling marked MOULT to grow it there for ${costOf(card)} Mana: it gains +${tuning.growAttack} Attack, keeps its buffs and debuffs, and ${card.keywords?.Haste ? "can attack at once" : "attacks from your next turn"}${mana(state.activePlayer) >= card.cost ? ", or a highlighted tile" : ""}.`);
      } catch { /* only a message */ }
      return result;
    };
  }

  window.CornMoult = { version: VERSION, tuning, hydra, costOf, hosts, hostAt, fits, preview, legacy, growing: () => growing };
})();
