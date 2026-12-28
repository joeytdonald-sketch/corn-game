// v0.149.0 Hellfire: new ways for Daemons to bring Units into play.
//
// Sacrifice (keyword): as you play this Unit you may destroy one of your Units
//   (not your Leader). It costs that Unit's Mana cost less and enters on its
//   tile. Units that did not come from your hand (Broodmother and Imp Swarm
//   Imps, summoned tokens) give no discount, but can still be sacrificed.
// Hellgate (keyword): may be played on any empty tile whose neighbours are all
//   aflame. Water and Mountain neighbours (which can never burn) are ignored,
//   but at least 3 neighbours must be burning.
// Molten Crown (Karzul): your Units may be played on any empty Flame tile.
//   That puts out Flame tiles: 1 for a 1-3 Mana Unit, 2 for 4-6, 3 for 7+
//   (the tile it enters first, then the fire nearest him: he fights with it,
//   molten-king.js, so commanding costs him). Not on fire he trailed this turn.
//   v0.205: a Flameborn Unit lights the tile it came out of again; other tiles stay out. Played
//   anywhere else they light their tile (leaders.js); +1 Attack on Flame.
//
// Loads after leaders.js and finishers.js. The bot is not taught these; it
// only uses them when they happen to be among its legal spawn tiles.
(function () {
  "use strict";

  const VERSION = "0.149.0";
  const db = window.CARD_DB;
  if (!db || typeof legalSpawns !== "function") return;

  const tuning = { hellgateMinBurning: 3, crownBands: [[3, 1], [6, 2], [Infinity, 3]] };
  const key = (h) => `${h.q},${h.r}`;
  const cardKw = (card, name) => !!card?.keywords?.[name];
  const aflame = (h) => !!window.CornDaemons?.isAflame(h);
  const mana = (owner) => state.players[owner]?.manaCurrent ?? 0;
  const leaderHas = (owner, name) => state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, name));

  if (window.KEYWORD_DB) {
    window.KEYWORD_DB.Sacrifice = { group: "Daemon", text: "As you play this, you may destroy one of your Units (not your Leader). It costs that Unit's Mana cost less and enters on that Unit's tile. Units that did not come from your hand give no discount." };
    window.KEYWORD_DB.Hellgate = { group: "Flame", text: "You may play this on any empty tile whose neighbours are all aflame (Water and Mountains are ignored; at least 3 must burn)." };
  }

  // ---- helpers --------------------------------------------------------------------------------
  function canEverBurn(h) {
    if (typeof isPlayableCell === "function" && !isPlayableCell(h)) return false;
    const t = terrainAt(h);
    return t !== Terrain.WATER && t !== Terrain.MOUNTAIN;
  }
  function hellgateOpen(h) {
    const ring = neighbors(h).filter(canEverBurn);
    return ring.length >= tuning.hellgateMinBurning && ring.every(aflame);
  }
  function crownToll(cost) {
    return tuning.crownBands.find(([max]) => (Number(cost) || 0) <= max)[1];
  }
  function burningTiles() {
    return Object.keys(state.flames || {}).map((k) => { const [q, r] = k.split(",").map(Number); return { q, r }; });
  }
  function sacrificeValue(unit) {
    return Number(unit?.handCost) || 0;
  }
  function sacrificeOptions(card, owner) {
    if (!cardKw(card, "Sacrifice")) return [];
    return state.units.filter((u) => u.alive && u.owner === owner && u.type !== "Leader" &&
      Math.max(0, card.cost - sacrificeValue(u)) <= mana(owner));
  }

  // ---- where a Unit may enter -----------------------------------------------------------------
  let ctx = null;          // { card, owner } while legal spawn tiles are worked out
  let forced = null;       // { pos, source } while a chosen play goes through
  let costOverride = null; // { cardId, cost } while a Sacrifice play is paid for

  const previousSource = spawnSourceFor;
  spawnSourceFor = function (h, owner) {
    const base = previousSource.apply(this, arguments);
    if (base) return base;
    if (forced && forced.pos.q === h.q && forced.pos.r === h.r) return forced.source;
    if (!ctx || ctx.owner !== owner) return null;
    if (cardKw(ctx.card, "Hellgate") && hellgateOpen(h)) return "Hellgate";
    if (leaderHas(owner, "MoltenCrown") && aflame(h) && !window.CornMoltenKing?.hot(h) && burningTiles().length >= crownToll(ctx.card.cost)) return "Molten Crown";
    return null;
  };

  const previousLegal = legalSpawns;
  legalSpawns = function (cardId, owner) {
    const card = db[cardId];
    if (!card || card.type !== "Unit" || !state) return previousLegal.apply(this, arguments);
    const outer = ctx;
    ctx = { card, owner };
    let tiles;
    try { tiles = previousLegal.apply(this, arguments); } finally { ctx = outer; }
    if (cardKw(card, "Sacrifice")) {
      if (mana(owner) < card.cost) tiles = [];
      for (const u of sacrificeOptions(card, owner)) tiles.push({ ...u.pos });
      if (forced && !tiles.some((h) => h.q === forced.pos.q && h.r === forced.pos.r)) tiles.push({ ...forced.pos });
    }
    return tiles;
  };

  // A Sacrifice card can be picked up when a sacrifice makes it affordable.
  if (typeof v027CardCannotPlayReason === "function") {
    const previousReason = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId = state.activePlayer) {
      if (cardKw(card, "Sacrifice") && card.cost > mana(playerId)) {
        const best = Math.max(0, ...sacrificeOptions(card, playerId).map(sacrificeValue));
        if (best) return previousReason.call(this, { ...card, cost: Math.max(0, card.cost - best) }, playerId);
      }
      return previousReason.apply(this, arguments);
    };
  }

  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    if (costOverride && card?.id === costOverride.cardId) return previousSpend.call(this, { ...card, cost: costOverride.cost });
    return previousSpend.apply(this, arguments);
  };

  // ---- playing ----------------------------------------------------------------------------------
  function playThrough(run, pos, source, cardId, cost) {
    forced = { pos: { ...pos }, source };
    costOverride = cost == null ? null : { cardId, cost };
    try { return run(); } finally { forced = null; costOverride = null; }
  }

  const previousPlay = playUnitCardAt;
  playUnitCardAt = function (cardIndex, pos) {
    const owner = state.activePlayer;
    const card = db[state.players[owner]?.hand?.[cardIndex]];
    if (!card || card.type !== "Unit") return previousPlay.apply(this, arguments);
    const args = arguments;
    const self = this;
    const run = () => previousPlay.apply(self, args);
    let result;

    const victim = unitAt(pos);
    if (victim && cardKw(card, "Sacrifice") && victim.owner === owner && victim.type !== "Leader" && victim.alive) {
      const discount = sacrificeValue(victim);
      const cost = Math.max(0, card.cost - discount);
      if (mana(owner) < cost) throw new Error(`Not enough Mana. ${card.name} costs ${cost} after Sacrificing ${victim.name}.`);
      victim.health = 0;
      log(`${victim.name} is Sacrificed to ${card.name}${discount ? ` (-${discount} Mana)` : " (no discount: it did not come from a hand)"}.`);
      cleanupDead();
      if (unitAt(pos)) throw new Error("The Sacrificed Unit's tile is still occupied.");
      result = playThrough(run, pos, "Sacrifice", card.id, cost);
      // The base log line names the printed cost; show what was really paid.
      for (let i = state.log.length - 1; i >= 0; i--) {
        if (state.log[i].startsWith(`${owner} plays ${card.name} at`)) {
          state.log[i] = state.log[i].replace(`for ${card.cost} Mana`, `for ${cost} Mana`);
          break;
        }
      }
    } else {
      ctx = { card, owner };
      let source;
      try { source = spawnSourceFor(pos, owner); } finally { ctx = null; }
      if (source === "Molten Crown") {
        const toll = crownToll(card.cost);
        const king = state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "MoltenCrown"))?.pos || pos;
        const out = burningTiles().filter((h) => !(h.q === pos.q && h.r === pos.r))
          .sort((a, b) => distance(a, king) - distance(b, king) || distance(a, pos) - distance(b, pos) || a.q - b.q || a.r - b.r)
          .slice(0, toll - 1);
        result = playThrough(() => {
          // The play is checked first (Mana, legal tile), then the fire is spent.
          const before = state.units.length;
          const r = run();
          if (state.units.length > before) {
            for (const h of [pos, ...out]) delete state.flames[key(h)];
            log(`Molten Crown: ${card.name} rises from the fire, putting out ${toll} Flame tile${toll === 1 ? "" : "s"}.`);
            if (window.CornMoltenKing?.tuning.relight && hasKeyword(state.units[state.units.length - 1], "Flameborn")) window.CornDaemons.ignite(pos, null, owner);
          }
          return r;
        }, pos, "Molten Crown");
      } else if (source === "Hellgate") {
        result = playThrough(run, pos, "Hellgate");
        log(`${card.name} climbs out of the Hellgate at (${pos.q},${pos.r}).`);
      } else {
        result = run();
      }
    }

    // Remember what a Unit cost from hand, for later Sacrifices.
    const placed = state.units.filter((u) => u.alive && u.cardId === card.id && u.pos.q === pos.q && u.pos.r === pos.r).pop();
    if (placed && placed.handCost == null) placed.handCost = card.cost;
    return result;
  };

  window.CornHellfire = { version: VERSION, tuning, hellgateOpen, crownToll };
})();
