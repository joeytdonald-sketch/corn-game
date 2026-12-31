// v0.205.0 — Karzul, the Molten King: fire and fighting (the user's design, 28 Dec). Malgrith keeps the sacrifices.
//
//   Lava Stride    When he moves, the tile he left catches fire. Units can't be played on that fire until your next turn
//                  (or it would be Darius's Muster). Not in a player zone: he shouldn't gain by pacing about at home.
//   King's Heat    +1 Attack for each burning tile next to him, whoever lit it and whoever stands on it. v0.212: and his Units standing on a
//                  burning tile have +1 Attack (Flameborn Units have another 1 from Molten Crown).
//   Molten Blade   His hits go through Armour, Shield and Plate, attacking or striking back. (Lance, a Duneborn Unit's, only
//                  ignores Armour, and only from Sand.) v0.212: and they Melt what they hit (melt.js).
//   Molten Shield  Shield (1) toward each burning tile next to him: one fire covers one of his six sides, six cover them all.
//   Molten Crown   (hellfire.js) Your Units can be played on fire, and that puts fire out, the fire nearest him first. So each
//                  turn he chooses: command (spend the fire on Units) or fight (keep it for his Attack and his Shield).
// Flameborn heals him 1 at the start of your turn if he stands in fire, as before. It replaces Stoke (1 AP: light a tile next to him).
(function () {
  "use strict";
  const D = window.CornDaemons;
  if (typeof moveUnit !== "function" || typeof shieldReductionDetail !== "function" || !D) return;

  const VERSION = "0.215.0";
  const tuning = { heat: 1, heatCap: 6, shield: 1, hotTrail: 1, homeFire: 0, arrive: 1, relight: 1, kin: 0, mend: 0, blade: 1, share: 1 };
  const KEYWORDS = {
    LavaStride: ["When he moves, the tile he left and the tile he reaches catch fire (not in a player zone, and not Water, Mountains or Sand). Units can't be played on that fire until your next turn.", "Lava Stride"],
    KingsHeat: ["+1 Attack for each burning tile next to him. Your Units standing on a burning tile have +1 Attack.", "King's Heat"],
    MoltenShield: ["Shield (1) toward each burning tile next to him: attacks from that side deal 2 less damage. Six burning tiles cover him all the way round.", "Molten Shield"],
    MoltenBlade: ["Every hit he lands goes through Armour, Shield and Plate, and Melts what it damages: it loses all three for good, and can't gain any until it is Cleansed. When he attacks and when he strikes back.", "Molten Blade"]
  };
  for (const [name, [text, label]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: "Leader", text, label };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  const keyOf = (h) => `${h.q},${h.r}`;
  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  const beside = (h) => DIRECTIONS.map((d) => add(h, d));
  // Which of the six sides burn, in the order of DIRECTIONS.
  const sides = (pos) => (pos ? beside(pos).map((h) => D.isAflame(h)) : []);
  const fires = (pos) => sides(pos).filter(Boolean).length;
  // A tile next to him counts once: if it burns, or (kin) if one of his own Flameborn Units stands there.
  const warm = (unit) => sides(unit.pos).map((burning, i) => {
    if (burning || !tuning.kin) return burning;
    const u = unitAt(add(unit.pos, DIRECTIONS[i]));
    return !!u && u !== unit && u.owner === unit.owner && hasKeyword(u, "Flameborn");
  });
  const heatOf = (unit) => (unit?.pos && hasKeyword(unit, "KingsHeat") ? Math.min(tuning.heatCap, warm(unit).filter(Boolean).length * tuning.heat) : 0);

  // v0.212: what his fire gives one of his Units that stands in it.
  const sharedHeat = (unit) => (tuning.share && unit.pos && unit.type !== "Leader" && D.isAflame(unit.pos)
    && state.units.some((u) => u.type === "Leader" && u.alive && u.owner === unit.owner && hasKeyword(u, "KingsHeat")) ? tuning.share : 0);

  // Too hot to walk out of: fire he trailed this turn.
  const hot = (h) => !!tuning.hotTrail && state.flames?.[keyOf(h)]?.hotV205 === turnNow();

  const zone = (h) => (typeof MS_ALL_SEATS === "undefined" ? ["P1", "P2"] : MS_ALL_SEATS).some((s) => { try { return isPlayerZone(h, s); } catch { return false; } });
  // Would his step set this tile alight? (Whether it can burn at all is ignite's business.)
  const lights = (h) => !!tuning.homeFire || !zone(h);

  // ---- Lava Stride ------------------------------------------------------------------------------
  const previousMoveUnit = moveUnit;
  moveUnit = function (unit) {
    const from = unit?.pos ? { ...unit.pos } : null;
    const result = previousMoveUnit.apply(this, arguments);
    if (from && unit.alive && !sameHex(from, unit.pos) && hasKeyword(unit, "LavaStride") && !unitAt(from) && lights(from)) {
      const burning = D.isAflame(from), ready = burning && !hot(from); // fire that was already there can still be used
      if (D.ignite(from, burning ? null : `${unit.name}'s Lava Stride`, unit.owner) && !ready) state.flames[keyOf(from)].hotV205 = turnNow();
    }
    if (tuning.arrive && from && unit.alive && !sameHex(from, unit.pos) && hasKeyword(unit, "LavaStride") && lights(unit.pos)) {
      const ready = D.isAflame(unit.pos) && !hot(unit.pos); // his own new fire is too hot as well, or he could walk up and play Units at once
      if (D.ignite(unit.pos, null, unit.owner) && !ready) state.flames[keyOf(unit.pos)].hotV205 = turnNow();
    }
    return result;
  };

  // ---- King's Heat ------------------------------------------------------------------------------
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    const value = previousAttackValue.apply(this, arguments);
    if (!state || !unit) return value;
    return unit.type === "Leader" ? (unit.keywords?.KingsHeat ? value + heatOf(unit) : value) : value + sharedHeat(unit);
  };

  // And at the start of your turn it heals him: mend for each burning tile next to him (Flameborn heals 1 more if he stands in fire).
  const previousStartTurn = startTurn;
  startTurn = function () {
    const result = previousStartTurn.apply(this, arguments);
    if (tuning.mend && state && !state.winner) for (const u of state.units) {
      if (!u.alive || u.owner !== state.activePlayer || !u.keywords?.KingsHeat || u.health >= u.maxHealth) continue;
      const n = Math.min(u.maxHealth - u.health, fires(u.pos) * tuning.mend);
      if (n > 0) { u.health += n; log(`${u.name}'s King's Heat heals ${n}.`); }
    }
    return result;
  };

  // ---- Molten Shield ----------------------------------------------------------------------------
  const angle = (from, to) => { const a = axialToPixel(from), b = axialToPixel(to); return Math.atan2(b.y - a.y, b.x - a.x); };
  const TURN = Math.PI * 2, SIDE = Math.PI / 6 + 1e-6; // half of the 60 degrees one side covers; exactly between two sides, either will do
  function shielded(unit, from) {
    if (!unit?.pos || !from || sameHex(unit.pos, from) || !hasKeyword(unit, "MoltenShield")) return false;
    const at = angle(unit.pos, from), burning = sides(unit.pos);
    return beside(unit.pos).some((h, i) => {
      if (!burning[i]) return false;
      const gap = Math.abs(angle(unit.pos, h) - at) % TURN;
      return Math.min(gap, TURN - gap) <= SIDE;
    });
  }
  // ---- Molten Blade -----------------------------------------------------------------------------
  // His hits meet no Armour, Shield or Plate. Since v0.212 what they damage loses all three as well (melt.js).
  const bladed = (striker) => !!tuning.blade && !!striker?.keywords?.MoltenBlade && hasKeyword(striker, "MoltenBlade");
  const previousArmour = armourReduction;
  armourReduction = function (defender, striker) {
    return bladed(striker) ? 0 : previousArmour.apply(this, arguments);
  };
  // What his blade goes through on this hit, in words ("" if there was nothing in the way).
  function cutsThrough(striker, target) {
    if (!bladed(striker) || !target) return "";
    const plate = Number(target.keywords?.Plate) || 0, armour = previousArmour(target) - plate;
    const list = [covered(target, striker).amount > 0 ? "Shield" : "", armour > 0 ? "Armour" : "", plate > 0 ? "Plate" : ""].filter(Boolean);
    return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0] || "";
  }
  const previousResolve = resolveAttack;
  resolveAttack = function (attacker, defender) {
    const through = attacker?.alive && defender?.alive ? cutsThrough(attacker, defender) : "";
    if (through) log(`${attacker.name}'s Molten Blade goes through ${defender.name}'s ${through}.`);
    return previousResolve.apply(this, arguments);
  };

  const previousShield = shieldReductionDetail;
  shieldReductionDetail = function (defender, source) {
    return bladed(source) ? { amount: 0, fromAura: false } : covered(defender, source);
  };
  function covered(defender, source) {
    const base = previousShield(defender, source);
    if (!defender?.keywords?.MoltenShield || defender.statuses?.Melted || !source?.pos || !shielded(defender, source.pos)) return base;
    const amount = tuning.shield * SHIELD_BLOCK_PER_LEVEL;
    return base.amount >= amount ? base : { amount, fromAura: false };
  }
  if (typeof previewForUnit === "function") {
    const previousPreview = previewForUnit;
    previewForUnit = function (unit) {
      const cache = previousPreview.apply(this, arguments);
      if (cache && unit?.pos && hasKeyword(unit, "MoltenShield")) cache.shieldArc = [...(cache.shieldArc || []), ...beside(unit.pos).filter((h) => D.isAflame(h))];
      return cache;
    };
  }

  window.CornMoltenKing = { version: VERSION, tuning, sides, fires, heatOf, sharedHeat, hot, lights, shielded, bladed, cutsThrough, blocks: () => tuning.shield * SHIELD_BLOCK_PER_LEVEL };
})();
