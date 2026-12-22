// v0.131 — Rules for the expansion cards (expansion-cards.js) and the Sylphs (sylphs.js).
//
// Every rule here is a keyword on a Unit or an effect kind on a Spell, and each
// hooks one existing engine function, so people, the Playtest Bot, the combat
// forecast and the rules tests all see the same thing.
//
// Unit keywords
//   Humanum   Phalanx      +1 Armour while next to an allied Unit with Shield or Taunt.
//             Warcry (X)   When played, your Units next to it gain +X Attack.
//             Mend (X)     At the start of your turn, heal X to your Units next to it.
//             Steady       +1 Attack when it attacks on your turn without having moved.
//   Nereids   Tidebound    +1 Attack while on Water or Flood.
//             Wellspring   When played, Flood its tile.
//             Drag         When it attacks and damages an enemy, Pull that enemy 1 tile toward it.
//   Elphin    Overgrowth   When played, its tile becomes Forest.
//             Seedfall     Last Wish: its tile and each tile next to it become Forest.
//             Verdant (X)  At the start of your turn, if it is in Forest, heal X.
//             Sporeburst (X) Last Wish: Poison (X) each enemy next to it.
//   Daemons   Kindle       When played, set its tile aflame.
//             Broodborn    Last Wish: a Cinder Imp appears on its tile.
//             Packfury     +1 Attack for each other allied Unit next to it.
//             Soulfeed     Whenever another allied Unit dies, +1 Attack and +1 Health.
//   Sylphs    Flying       (existing) can cross and stand on Mountains; Water costs it 1 AP.
//             Gust (X)     When it attacks and damages an enemy, Push that enemy X tiles away.
//             Perch        While on a Mountain, +1 Attack and Armour (1).
//             Tailwind     At the start of your turn, your other Units next to it gain +1 AP.
//             Static (X)   When you cast a Spell, deal X damage to the nearest enemy within 2.
//             Cragcall     When played, raise a Mountain on an empty tile next to it.
//   Push from Gust or a gust Spell is a "blow": an enemy that can't be pushed any
//   further (another Unit, a Mountain or the board edge is in the way) takes 1
//   damage instead of moving.
//
// Spell effect kinds
//   summon {card, count}         that many copies appear on empty tiles next to the target.
//   buff {attack, health, keywords}  permanent.
//   gain_ap {amount}             this turn only.
//   heal_area {amount, radius}   the target and your Units within radius.
//   damage_if {amount, bonus, when}  amount, or bonus instead when the target is on
//                                water / mountain-adjacent / aflame / forest-adjacent / poisoned.
//   gust {amount, radius}        Push with blows (radius: also each enemy next to the target).
//   chain {amount, jumps, reach} damage, then jumps to the nearest other enemy within reach.
//   Tile spells: forest {radius}, flood_tiles {radius}, crag.
(function () {
  "use strict";

  if (typeof makeUnitFromCard !== "function" || !window.CARD_DB) return;
  const VERSION = "0.131.2";

  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const alliesOf = (owner) => state.units.filter((u) => u.alive && u.owner === owner);
  const foesOf = (owner) => state.units.filter((u) => u.alive && isFoe(u.owner, owner));
  const occupied = (h) => state.units.some((u) => u.alive && sameHex(u.pos, h));
  const isWaterish = (h) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(h));
  const isForest = (h) => terrainAt(h) === Terrain.FOREST;
  const isMountain = (h) => terrainAt(h) === Terrain.MOUNTAIN;
  const nextTo = (a, b) => distance(a, b) === 1;
  const kw = (u, name) => (hasKeyword(u, name) ? keywordValue(u, name, 1) : 0);
  const aflame = (h) => !!window.CornDaemons?.isAflame?.(h);
  const wellAt = (h) => { try { return !!v061ManaWellAt?.(h); } catch { return false; } };
  const buildingOn = (h) => { try { return !!buildingAt?.(h); } catch { return false; } };

  // Terrain changers. A tile keeps its Mana Well, Building or player zone.
  function canReshape(h) {
    if (!isPlayableCell(h) || isMountain(h) || isWaterish(h) || wellAt(h) || buildingOn(h) || terrainAt(h) === Terrain.SAND) return false;
    try { if (isPlayerZone(h, "P1") || isPlayerZone(h, "P2")) return false; } catch {}
    return true;
  }
  function makeForest(h) {
    if (!isPlayableCell(h) || isMountain(h) || isWaterish(h) || isForest(h) || terrainAt(h) === Terrain.SAND) return false;
    state.terrain[key(h.q, h.r)] = Terrain.FOREST;
    return true;
  }
  function raiseCrag(h, why) {
    if (!canReshape(h) || occupied(h)) return false;
    state.terrain[key(h.q, h.r)] = Terrain.MOUNTAIN;
    if (state.flames) delete state.flames[key(h.q, h.r)];
    log(`${why || "A crag"} raises a Mountain at (${h.q},${h.r}).`);
    return true;
  }
  function cragSpotNear(pos, owner) {
    const foes = foesOf(owner);
    const near = (h) => foes.reduce((m, f) => Math.min(m, distance(h, f.pos)), 99);
    return neighbors(pos).filter((h) => canReshape(h) && !occupied(h))
      .sort((a, b) => near(a) - near(b) || a.q - b.q || a.r - b.r)[0] || null;
  }

  // ---- forced movement with blows --------------------------------------------------------
  // Push the target `amount` tiles away from `from`. Each step it can't take is a
  // blow: 1 damage (2 with Zephyra's Galeforce) and the push stops.
  function galeforce(owner) {
    return state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Galeforce"));
  }
  function blowDamage(owner) {
    return galeforce(owner) ? 2 : 1;
  }
  // v0.150.2 — wind blows in a straight line. It never slides around things: an enemy
  // that would hit a Unit, a Mountain or the board edge stops and is slammed (a blow),
  // and an enemy Unit it slams into takes the blow too. Your own Units are never hurt.
  function windStep(target, from) {
    // The direction that best continues the line from the source through the target.
    const t = axialToPixel(target.pos), f = axialToPixel(from);
    const vx = t.x - f.x, vy = t.y - f.y;
    if (!vx && !vy) return null;
    let best = null, bestDot = -Infinity;
    for (const d of DIRECTIONS) {
      const n = axialToPixel(add(target.pos, d));
      const dot = (n.x - t.x) * vx + (n.y - t.y) * vy;
      if (dot > bestDot + 1e-6) { bestDot = dot; best = d; }
    }
    return best;
  }
  function windBlocker(pos) {
    if (!isPlayableCell(pos)) return { what: "the board edge" };
    if (terrainAt(pos) === Terrain.MOUNTAIN) return { what: "a Mountain" };
    const unit = unitAt(pos);
    return unit ? { what: unit.name, unit } : null;
  }
  function gustPush(target, from, amount, owner, why, opts = {}) {
    if (!target?.alive || !from) return;
    const dir = windStep(target, from);
    if (!dir) return;
    const left = [];
    for (let i = 0; i < amount; i++) {
      const next = add(target.pos, dir);
      const block = windBlocker(next);
      if (block) {
        const hit = blowDamage(owner);
        if (isFoe(target.owner, owner)) dealDamage(null, target, hit, `${why}: slammed into ${block.what}`);
        if (block.unit && block.unit.alive && isFoe(block.unit.owner, owner)) dealDamage(null, block.unit, hit, `${why}: ${target.name} is slammed into it`);
        break;
      }
      left.push({ ...target.pos });
      target.pos = { ...next };
      log(`${target.name} is blown to (${next.q},${next.r}) by ${why}.`);
    }
    // Tailwind: Gust of Wind always leaves one; Zephyra's Galeforce makes every Gust leave one.
    if (left.length && (opts.tailwind || galeforce(owner))) left.forEach((h) => addTailwind(h, owner));
  }
  // Will a 1-tile Gust of target away from `from` slam into something? (forecast and bot)
  function pushBlocked(target, from) {
    const dir = windStep(target, from);
    return !!dir && !!windBlocker(add(target.pos, dir));
  }

  // ---- Tailwind tiles ----------------------------------------------------------------------
  // Each of the owner's Units can move onto a Tailwind tile once a turn for 0 AP. It lasts
  // until the end of the owner's next turn.
  function tailwinds() {
    if (!Array.isArray(state.tailwindTiles)) state.tailwindTiles = [];
    return state.tailwindTiles;
  }
  function addTailwind(h, owner) {
    if (!isPlayableCell(h) || terrainAt(h) === Terrain.MOUNTAIN) return;
    const list = tailwinds();
    const old = list.find((t) => t.q === h.q && t.r === h.r);
    if (old) { old.owner = owner; old.turns = 2; }
    else list.push({ q: h.q, r: h.r, owner, turns: 2 });
    log(`A Tailwind blows across (${h.q},${h.r}) for ${owner}.`);
  }
  function freeWind(unit, dest) {
    if (!unit || !dest || !Array.isArray(state?.tailwindTiles)) return false;
    if (state.tailwindUsed?.[unit.id]) return false;
    return state.tailwindTiles.some((t) => t.q === dest.q && t.r === dest.r && t.owner === unit.owner);
  }

  // ---- combat: Attack and Armour ----------------------------------------------------------
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    let value = previousAttackValue.apply(this, arguments);
    if (!unit || !live()) return value;
    if (hasKeyword(unit, "Tidebound") && isWaterish(unit.pos)) value += 1;
    if (hasKeyword(unit, "Perch") && isMountain(unit.pos)) value += 1;
    if (hasKeyword(unit, "Packfury")) value += alliesOf(unit.owner).filter((a) => a !== unit && nextTo(a.pos, unit.pos)).length;
    if (hasKeyword(unit, "Steady")) {
      const steady = unit.__steady !== undefined ? unit.__steady : (state.activePlayer === unit.owner && unit.remainingAP >= unit.move);
      if (steady) value += 1;
    }
    return value;
  };
  const previousArmour = armourReduction;
  armourReduction = function (defender) {
    let value = previousArmour.apply(this, arguments);
    if (!defender || !live()) return value;
    if (hasKeyword(defender, "Perch") && isMountain(defender.pos)) value += 1;
    if (hasKeyword(defender, "Phalanx") &&
        alliesOf(defender.owner).some((a) => a !== defender && nextTo(a.pos, defender.pos) && (hasKeyword(a, "Shield") || hasKeyword(a, "Taunt")))) value += 1;
    return value;
  };

  // Steady is decided before the attack spends AP; Gust and Drag act after the blow lands.
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    if (!attacker || !target) return previousAttackUnit.apply(this, arguments);
    const steady = hasKeyword(attacker, "Steady") && attacker.remainingAP >= attacker.move;
    const healthBefore = target.health;
    const from = { ...attacker.pos };
    attacker.__steady = steady;
    let result;
    try {
      result = previousAttackUnit.apply(this, arguments);
    } finally {
      delete attacker.__steady;
    }
    const hurt = target.alive && target.health < healthBefore;
    if (hurt && attacker.alive) {
      const gust = kw(attacker, "Gust");
      if (gust) gustPush(target, from, gust, attacker.owner, `${attacker.name}'s Gust`);
      else if (hasKeyword(attacker, "Drag") && distance(attacker.pos, target.pos) > 1) {
        moveTargetByForce(target, attacker, 1, "pull");
      }
      cleanupDead();
    }
    return result;
  };

  // Forecast: a Gust blow that can't push adds 1 (or 2) damage.
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      const f = previousForecast.apply(this, arguments);
      if (!f || !attacker || !target || f.targetDies || f.attackerDies) return f;
      const gust = kw(attacker, "Gust");
      if (!gust || f.damage <= 0) return f;
      // Only the first step can be predicted from here: a blocked first step means a blow.
      if (!pushBlocked(target, attacker.pos)) return f;
      const blow = blowDamage(attacker.owner);
      const out = { ...f, blow };
      if (target.health <= f.damage + (f.lastWishToTarget || 0) + blow) out.targetDies = true;
      return out;
    };
    v065CombatForecast.__lastWish = previousForecast.__lastWish;
  }

  // ---- movement ----------------------------------------------------------------------------
  const previousCost = movementCost;
  movementCost = function (unit, dest) {
    const cost = previousCost.apply(this, arguments);
    if (unit && hasKeyword(unit, "Flying") && terrainAt(dest) === Terrain.WATER && Number.isFinite(cost)) return Math.min(cost, 1);
    if (Number.isFinite(cost) && freeWind(unit, dest)) return 0;
    return cost;
  };
  const previousMoveUnit = moveUnit;
  moveUnit = function (unit, dest) {
    const free = freeWind(unit, dest);
    const result = previousMoveUnit.apply(this, arguments);
    if (free) {
      state.tailwindUsed = state.tailwindUsed || {};
      state.tailwindUsed[unit.id] = true;
      log(`${unit.name} rides the Tailwind (0 AP).`);
    }
    return result;
  };

  // ---- playing a Unit -----------------------------------------------------------------------
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function () {
    const before = state.units.length;
    const result = previousPlayUnit.apply(this, arguments);
    const unit = state.units.length > before ? state.units[state.units.length - 1] : null;
    if (unit && unit.alive) onPlayed(unit);
    return result;
  };
  function onPlayed(unit) {
    const warcry = kw(unit, "Warcry");
    if (warcry) {
      const lifted = alliesOf(unit.owner).filter((a) => a !== unit && a.type === "Unit" && nextTo(a.pos, unit.pos));
      lifted.forEach((a) => { a.attack += warcry; window.CornBuffs?.note(a, `${unit.name}'s Warcry`, { attack: warcry }); });
      if (lifted.length) log(`${unit.name}'s Warcry: ${lifted.map((a) => a.name).join(", ")} gain +${warcry} Attack.`);
    }
    if (hasKeyword(unit, "Wellspring") && !isWaterish(unit.pos)) {
      floodTile(unit.pos);
      log(`${unit.name}'s Wellspring floods (${unit.pos.q},${unit.pos.r}).`);
    }
    if (hasKeyword(unit, "Overgrowth") && makeForest(unit.pos)) log(`${unit.name}'s Overgrowth: (${unit.pos.q},${unit.pos.r}) becomes Forest.`);
    if (hasKeyword(unit, "Kindle") && window.CornDaemons) {
      // v0.152.11: if its tile is already aflame (Karzul's Molten Crown lights it
      // first), Kindle lights the empty neighbour nearest an enemy Leader instead.
      const D = window.CornDaemons;
      let spot = unit.pos;
      if (D.isAflame(unit.pos)) {
        const enemies = state.units.filter((u) => u.alive && u.type === "Leader" && isFoe(u.owner, unit.owner));
        const near = (h) => Math.min(99, ...enemies.map((e) => distance(h, e.pos)));
        spot = neighbors(unit.pos)
          .filter((h) => (typeof isPlayableCell !== "function" || isPlayableCell(h)) && !D.isAflame(h) &&
            terrainAt(h) !== Terrain.WATER && terrainAt(h) !== Terrain.MOUNTAIN &&
            !state.units.some((u) => u.alive && sameHex(u.pos, h)))
          .sort((a, b) => near(a) - near(b))[0] || null;
      }
      if (spot) D.ignite(spot, `${unit.name}'s Kindle`, unit.owner);
    }
    if (hasKeyword(unit, "Cragcall")) {
      const spot = cragSpotNear(unit.pos, unit.owner);
      if (spot) raiseCrag(spot, `${unit.name}'s Cragcall`);
    }
  }

  // ---- start of turn ------------------------------------------------------------------------
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (!live() || state.winner) return result;
    // Tailwind tiles fade at the start of their owner's turn after next.
    state.tailwindUsed = {};
    if (Array.isArray(state.tailwindTiles)) {
      state.tailwindTiles.forEach((t) => { if (t.owner === playerId) t.turns -= 1; });
      state.tailwindTiles = state.tailwindTiles.filter((t) => t.turns > 0);
    }
    const mine = alliesOf(playerId);
    // Tailwind: +1 AP at most once per Unit, however many Tailwinds are next to it.
    const winds = mine.filter((u) => hasKeyword(u, "Tailwind"));
    for (const u of mine) {
      if (winds.some((w) => w !== u && nextTo(w.pos, u.pos)) && !u.statuses?.Stun) u.remainingAP += 1;
    }
    for (const u of mine) {
      const mend = kw(u, "Mend");
      if (mend) for (const a of mine) if (a !== u && nextTo(a.pos, u.pos) && a.health < a.maxHealth) healUnit(a, mend);
      const verdant = kw(u, "Verdant");
      if (verdant && isForest(u.pos) && u.health < u.maxHealth) healUnit(u, verdant);
    }
    // Nimbus's Eyrie: keep a Mountain beside the Leader.
    const nimbus = mine.find((u) => u.type === "Leader" && hasKeyword(u, "Eyrie"));
    if (nimbus && !neighbors(nimbus.pos).some(isMountain)) {
      const spot = cragSpotNear(nimbus.pos, playerId);
      if (spot) raiseCrag(spot, `${nimbus.name}'s Eyrie`);
    }
    // ...and the Eyrie shelters its own: your Units on a Mountain heal 1.
    if (nimbus) for (const u of mine) if (isMountain(u.pos) && u.health < u.maxHealth) healUnit(u, 1);
    return result;
  };

  // ---- deaths: Last Wish and Soulfeed --------------------------------------------------------
  const previousCleanup = cleanupDead;
  cleanupDead = function () {
    const aliveBefore = live() ? state.units.filter((u) => u.alive) : [];
    const result = previousCleanup.apply(this, arguments);
    if (!live()) return result;
    const died = aliveBefore.filter((u) => !u.alive && !u.__expansionWish);
    if (!died.length) return result;
    for (const u of died) {
      u.__expansionWish = true;
      const spores = kw(u, "Sporeburst");
      if (spores) for (const f of foesOf(u.owner)) if (nextTo(f.pos, u.pos)) applyStatus(f, "Poison", spores);
      if (hasKeyword(u, "Seedfall")) {
        const grown = [u.pos, ...neighbors(u.pos)].filter((h) => makeForest(h)).length;
        if (grown) log(`${u.name}'s Seedfall: ${grown} tile${grown === 1 ? "" : "s"} become Forest.`);
      }
      if (hasKeyword(u, "Broodborn") && CARD_DB.daemon_cinder_imp && !occupied(u.pos)) {
        const imp = makeUnitFromCard(CARD_DB.daemon_cinder_imp, u.owner, u.pos);
        state.units.push(imp);
        log(`${u.name}'s Broodborn: a Cinder Imp crawls from the remains.`);
      }
    }
    for (const feeder of state.units) {
      if (!feeder.alive || !hasKeyword(feeder, "Soulfeed")) continue;
      const fed = died.filter((u) => u.owner === feeder.owner && u !== feeder).length;
      if (!fed) continue;
      feeder.attack += fed;
      feeder.health += fed;
      feeder.maxHealth += fed;
      log(`${feeder.name}'s Soulfeed: +${fed} Attack and +${fed} Health.`);
    }
    return result;
  };

  // ---- Static: casting a Spell -----------------------------------------------------------------
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    const result = previousSpend.apply(this, arguments);
    if (card?.type === "Spell" && live() && !state.winner) {
      const owner = state.activePlayer;
      const bonus = state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Conductor")) ? 1 : 0;
      for (const u of alliesOf(owner)) {
        const zap = kw(u, "Static");
        if (!zap) continue;
        const target = foesOf(owner).filter((f) => distance(f.pos, u.pos) <= 2)
          .sort((a, b) => distance(a.pos, u.pos) - distance(b.pos, u.pos) || a.health - b.health || a.id.localeCompare(b.id))[0];
        if (target) dealDamage(u, target, zap + bonus, `${u.name}'s Static damage`);
      }
      cleanupDead();
    }
    return result;
  };

  // ---- Spell effects ------------------------------------------------------------------------------
  function damageIfHolds(when, target) {
    if (when === "water") return isWaterish(target.pos);
    if (when === "mountain") return isMountain(target.pos) || neighbors(target.pos).some(isMountain);
    if (when === "aflame") return aflame(target.pos);
    if (when === "forest") return isForest(target.pos) || neighbors(target.pos).some(isForest);
    if (when === "poisoned") return !!target.statuses?.Poison;
    return false;
  }
  function emptyAround(pos) {
    return neighbors(pos).filter((h) => isPlayableCell(h) && !occupied(h) && !isMountain(h));
  }
  function chainTargets(first, owner, jumps, reach) {
    const hit = [first];
    let last = first;
    for (let i = 0; i < jumps; i++) {
      const next = foesOf(owner).filter((f) => !hit.includes(f) && distance(f.pos, last.pos) <= reach)
        .sort((a, b) => distance(a.pos, last.pos) - distance(b.pos, last.pos) || a.health - b.health || a.id.localeCompare(b.id))[0];
      if (!next) break;
      hit.push(next);
      last = next;
    }
    return hit;
  }
  function conductorBonus(owner) {
    return state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Conductor")) ? 1 : 0;
  }

  const previousResolveSingle = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    const kind = effect?.kind || "";
    const owner = state.activePlayer;
    if (kind === "summon") {
      const tokenCard = CARD_DB[effect.card];
      if (!tokenCard) return;
      const spots = emptyAround(target.pos).slice(0, Number(effect.count || 1));
      for (const spot of spots) state.units.push(makeUnitFromCard(tokenCard, owner, spot));
      log(`${card.name}: ${spots.length} ${tokenCard.name}${spots.length === 1 ? "" : "s"} join ${target.name}${spots.length ? ` at ${spots.map((h) => `(${h.q},${h.r})`).join(" and ")}` : ""}.`);
      return;
    }
    if (kind === "buff") {
      if (effect.attack) target.attack += effect.attack;
      if (effect.health) { target.health += effect.health; target.maxHealth += effect.health; }
      for (const [k, v] of Object.entries(effect.keywords || {})) target.keywords[k] = Math.max(target.keywords[k] || 0, v);
      window.CornBuffs?.note(target, card.name, { attack: effect.attack, health: effect.health,
        text: Object.keys(effect.keywords || {}).map((k) => (window.KEYWORD_DB?.[k]?.label || k)).join(", ") });
      log(`${target.name} is empowered by ${card.name}.`);
      return;
    }
    if (kind === "gain_ap") {
      target.remainingAP += Number(effect.amount || 1);
      log(`${target.name} gains ${effect.amount || 1} AP from ${card.name}.`);
      return;
    }
    if (kind === "heal_area") {
      const radius = Number(effect.radius || 1);
      const group = [target, ...alliesOf(target.owner).filter((a) => a !== target && distance(a.pos, target.pos) <= radius)];
      group.forEach((u) => healUnit(u, Number(effect.amount || 1)));
      return;
    }
    if (kind === "damage_if") {
      const amount = damageIfHolds(effect.when, target) ? Number(effect.bonus || 0) : Number(effect.amount || 0);
      dealDamage(null, target, amount, `${card.name} damage`);
      return;
    }
    if (kind === "gust") {
      const from = source?.pos || target.pos;
      const group = [target];
      if (effect.radius) group.push(...foesOf(owner).filter((f) => f !== target && distance(f.pos, target.pos) <= effect.radius));
      for (const u of group) gustPush(u, from, Number(effect.amount || 1), owner, card.name, { tailwind: !!effect.tailwind });
      cleanupDead();
      return;
    }
    if (kind === "chain") {
      const jumps = Number(effect.jumps || 1) + conductorBonus(owner);
      const hit = chainTargets(target, owner, jumps, Number(effect.reach || 2));
      hit.forEach((u, i) => dealDamage(null, u, Number(effect.amount || 1), i ? `${card.name} chain damage` : `${card.name} damage`));
      if (hit.length > 1) log(`${card.name} arcs through ${hit.length} enemies.`);
      cleanupDead();
      return;
    }
    return previousResolveSingle.apply(this, arguments);
  };

  const TILE_KINDS = ["forest", "flood_tiles", "crag"];
  const isTileCard = (card) => card?.type === "Spell" && card.target === "tile" && normalizedSpellEffects(card).some((e) => TILE_KINDS.includes(e.kind));
  const previousResolveTile = resolveTileSpell;
  resolveTileSpell = function (card, tile) {
    if (!isTileCard(card)) return previousResolveTile.apply(this, arguments);
    for (const effect of normalizedSpellEffects(card)) {
      const area = [tile, ...(effect.radius ? allCells().filter((h) => distance(h, tile) > 0 && distance(h, tile) <= effect.radius) : [])];
      if (effect.kind === "forest") {
        const n = area.filter((h) => makeForest(h)).length;
        log(`${card.name}: ${n} tile${n === 1 ? "" : "s"} become Forest.`);
      } else if (effect.kind === "flood_tiles") {
        const wet = area.filter((h) => isPlayableCell(h) && !isMountain(h));
        wet.forEach((h) => floodTile(h));
        // Flood puts fires out, as it does everywhere else.
        if (state.flames) wet.forEach((h) => delete state.flames[key(h.q, h.r)]);
        log(`${card.name} floods ${wet.length} tile${wet.length === 1 ? "" : "s"}.`);
      } else if (effect.kind === "crag") {
        if (!raiseCrag(tile, card.name)) log(`${card.name}: no Mountain can rise at (${tile.q},${tile.r}).`);
      } else if (effect.kind === "draw") {
        for (let i = 0; i < Number(effect.amount || 1); i++) drawCard(state.activePlayer);
      }
    }
  };
  const previousTargetsTiles = spellTargetsTiles;
  spellTargetsTiles = function (card) {
    if (isTileCard(card)) return true;
    return previousTargetsTiles.apply(this, arguments);
  };
  const previousLegalTiles = legalSpellTargetTiles;
  legalSpellTargetTiles = function (cardId, owner, source) {
    const card = CARD_DB[cardId];
    if (!isTileCard(card) || !source) return previousLegalTiles.apply(this, arguments);
    const range = spellRangeFor(card, source);
    const kinds = normalizedSpellEffects(card).map((e) => e.kind);
    return allCells().filter((h) => distance(source.pos, h) <= range && !isMountain(h) &&
      (!kinds.includes("crag") || (canReshape(h) && !occupied(h))));
  };

  // ---- Playtest Bot ----------------------------------------------------------------------------------
  // Ally-targeted expansion spells pick a sensible ally; tile spells pick a useful tile.
  const kindsOf = (card) => (card?.type === "Spell" ? normalizedSpellEffects(card).map((e) => e.kind) : []);
  if (typeof v058ChooseSpellTarget === "function") {
    const previousChoose = v058ChooseSpellTarget;
    v058ChooseSpellTarget = function (card, targets, owner) {
      const kinds = kindsOf(card);
      const foes = live() ? foesOf(owner) : [];
      const closeness = (u) => foes.reduce((m, f) => Math.min(m, distance(u.pos, f.pos)), 99);
      if (kinds.includes("gain_ap") || kinds.includes("buff")) {
        const pick = [...targets].filter((u) => u.type !== "Leader" || targets.length === 1)
          .sort((a, b) => closeness(a) - closeness(b) || attackValue(b) - attackValue(a))[0];
        if (pick) return pick;
      }
      if (kinds.includes("summon")) {
        const pick = [...targets].sort((a, b) => emptyAround(b.pos).length - emptyAround(a.pos).length || closeness(a) - closeness(b))[0];
        if (pick) return pick;
      }
      if (kinds.includes("heal_area")) {
        const missing = (u) => [u, ...alliesOf(u.owner).filter((a) => a !== u && distance(a.pos, u.pos) <= 1)]
          .reduce((s, a) => s + (a.maxHealth - a.health), 0);
        const pick = [...targets].sort((a, b) => missing(b) - missing(a))[0];
        if (pick) return pick;
      }
      if (kinds.includes("chain")) {
        const score = (u) => chainTargets(u, owner, 3, 2).length * 10 - u.health;
        const pick = [...targets].sort((a, b) => score(b) - score(a))[0];
        if (pick) return pick;
      }
      if (kinds.includes("damage_if")) {
        const effect = normalizedSpellEffects(card).find((e) => e.kind === "damage_if");
        const pick = [...targets].sort((a, b) => Number(damageIfHolds(effect.when, b)) - Number(damageIfHolds(effect.when, a)) ||
          v058ScoreTarget(b, { attack: 99 }) - v058ScoreTarget(a, { attack: 99 }))[0];
        if (pick) return pick;
      }
      return previousChoose.apply(this, arguments);
    };
  }
  if (typeof v058ChooseBestTile === "function") {
    const previousTile = v058ChooseBestTile;
    v058ChooseBestTile = function (tiles, owner) {
      const card = (() => { try { return CARD_DB[activePlayer().hand[selectedCardIndex]]; } catch { return null; } })();
      const kinds = kindsOf(card);
      if (!tiles?.length || !kinds.some((k) => TILE_KINDS.includes(k)) || !live()) return previousTile.apply(this, arguments);
      const mine = alliesOf(owner);
      const foes = foesOf(owner);
      const score = (h) => {
        if (kinds.includes("crag")) {
          // A wall between the enemy and our Leader, or a perch for our Flying Units.
          const lead = mine.find((u) => u.type === "Leader");
          const guard = lead ? 4 - Math.min(4, distance(h, lead.pos)) : 0;
          const front = foes.some((f) => distance(f.pos, h) <= 2) ? 2 : 0;
          const perch = mine.some((u) => hasKeyword(u, "Perch") && distance(u.pos, h) <= u.move) ? 3 : 0;
          return guard + front + perch;
        }
        const area = [h, ...neighbors(h)];
        const wanted = kinds.includes("forest") ? (u) => hasKeyword(u, "Forestwalk") || hasKeyword(u, "Verdant") || u.type === "Leader"
          : (u) => hasKeyword(u, "Waterwalk") || hasKeyword(u, "Tidebound") || hasKeyword(u, "Tidemend") || hasKeyword(u, "Floodwalk");
        return area.reduce((s, t) => {
          const u = state.units.find((v) => v.alive && sameHex(v.pos, t));
          if (!u) return s;
          if (u.owner === owner) return s + (wanted(u) ? 3 : 1);
          return s + (kinds.includes("flood_tiles") && aflame(t) ? 0 : 0);
        }, 0);
      };
      return [...tiles].sort((a, b) => score(b) - score(a))[0];
    };
  }
  // Units that want to trade (Gust into a wall, Broodborn, Sporeburst) attack more freely.
  if (typeof v065BotAttackAllowed === "function") {
    const previousAllowed = v065BotAttackAllowed;
    v065BotAttackAllowed = function (attacker, target) {
      if (previousAllowed.apply(this, arguments)) return true;
      if (!["Broodborn", "Sporeburst", "Seedfall"].some((k) => hasKeyword(attacker, k))) return false;
      const forecast = v065CombatForecast(attacker, target);
      return !!forecast && forecast.damage > 0;
    };
  }

  // ---- keyword text ------------------------------------------------------------------------------------
  const KEYWORDS = {
    Phalanx: ["Combat", "+1 Armour while next to an allied Unit with Shield or Taunt."],
    Warcry: ["Combat", "When played, your Units next to it gain +X Attack."],
    Mend: ["Support", "At the start of your turn, heal X to each of your Units next to it."],
    Steady: ["Combat", "+1 Attack when it attacks on your turn without having moved."],
    Tidebound: ["Terrain", "+1 Attack while on Water or Flood."],
    Wellspring: ["Terrain", "When played, Flood its tile."],
    Drag: ["Movement", "When it attacks and damages an enemy that isn't next to it, Pull that enemy 1 tile toward it."],
    Overgrowth: ["Terrain", "When played, its tile becomes Forest."],
    Seedfall: ["Death", "Last Wish: its tile and each tile next to it become Forest."],
    Verdant: ["Terrain", "At the start of your turn, if it is in Forest, heal X."],
    Sporeburst: ["Death", "Last Wish: Poison (X) each enemy next to it."],
    Kindle: ["Flame", "When played, set its tile aflame. If it is already aflame, set an empty tile next to it aflame instead."],
    Broodborn: ["Death", "Last Wish: a Cinder Imp appears on its tile."],
    Packfury: ["Combat", "+1 Attack for each other allied Unit next to it."],
    Soulfeed: ["Death", "Whenever another allied Unit dies, it gains +1 Attack and +1 Health."],
    Flying: ["Movement", "Can cross and stand on Mountains. Water costs it 1 AP."],
    Gust: ["Movement", "When it attacks and damages an enemy, blow that enemy X tiles straight away from it. Wind doesn't bend: an enemy that hits a Unit, a Mountain or the board edge stops and takes 1 damage (a blow)."],
    Perch: ["Terrain", "While on a Mountain, +1 Attack and Armour (1)."],
    Tailwind: ["Movement", "At the start of your turn, your other Units next to it gain +1 AP."],
    Static: ["Storm", "When you cast a Spell, deal X damage to the nearest enemy within 2."],
    Cragcall: ["Terrain", "When played, raise a Mountain on an empty tile next to it."],
    Blow: ["Movement", "Gust and gust Spells blow in a straight line. An enemy that hits a Unit, a Mountain or the board edge stops and takes 1 damage; an enemy Unit it is slammed into takes 1 too. Your own Units are never hurt."],
    "Tailwind tile": ["Movement", "Left by Gust of Wind, and by every Gust under Zephyra. Each of your Units can move onto it once a turn for 0 AP. Lasts until the end of your next turn."],
    Chain: ["Storm", "Lightning that jumps: after the target, it hits the nearest other enemy within 2 of the last one hit."]
  };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // v0.140 — Cloak breaks when its Unit attacks (Ability Matrix audit).
  // Printed Cloak used to last forever, so a Cloaked Unit could attack every
  // turn and never be attacked back. Now attacking (Reactive attacks too)
  // reveals it until the start of its owner's next turn. The reveal uses the
  // existing CloakSuppressed status, so targeting, the bot and the forecast
  // already treat it as uncloaked.
  const previousResolveAttack = resolveAttack;
  resolveAttack = function (attacker, defender, opts = {}) {
    const wasCloaked = !!attacker && typeof v029HasUnsuppressedCloak === "function" && v029HasUnsuppressedCloak(attacker);
    const result = previousResolveAttack.apply(this, arguments);
    if (wasCloaked && attacker.alive && !attacker.statuses?.CloakSuppressed) {
      attacker.statuses.CloakSuppressed = { name: "CloakSuppressed", value: 1, duration: null, revealedByAttack: true };
      log(`${attacker.name} attacks and loses Cloak until its next turn.`);
    }
    return result;
  };
  const previousStartTurnCloak = startTurn;
  startTurn = function (playerId) {
    for (const u of state.units) {
      if (u.owner === playerId && u.statuses?.CloakSuppressed?.revealedByAttack) {
        delete u.statuses.CloakSuppressed;
        if (u.alive) log(`${u.name} is Cloaked again.`);
      }
    }
    return previousStartTurnCloak.apply(this, arguments);
  };

  // v0.140 — tooltips corrected to match what the code does (docs/ability_matrix.md).
  const FIXED_TEXT = {
    Cloak: ["Status", "Can't be attacked or targeted by enemy Spells. Attacking breaks Cloak until the start of your next turn. Cleanse, Purge, Silence and Nullify also suppress it. Cloak from a Spell lasts the turns stated."],
    FirstStrike: ["Combat", "When it attacks, it never takes retaliation, even if the defender survives."],
    Taunt: ["Control", "Taunt (X): an enemy within X hexes of this Unit may only attack a Taunt Unit. It can still move and use abilities."],
    Poison: ["Status", "Poison (X): an enemy it damages in combat is Poisoned and takes X damage at the start of each of its owner's turns until Cleansed or Purged. Poison from a Spell deals X damage a turn for the number of turns shown. Poison doesn't stack: a second Poison keeps the higher damage and the longer duration of the two."],
    Shield: ["Combat", "Attacks from in front (the 3 directions it faces, at any range) deal 2 less damage. Stacks with Armour, but Shield and Armour block at most half a hit. From the side or behind it doesn't help, so facing matters."],
    Ranged: ["Combat", "Ranged (X): can attack enemies up to X hexes away; no line of sight needed. Spell range is not affected: Spells reach 2, or the range they state, plus Conduit."],
    Thorns: ["Combat", "Thorns (X): when it survives an attack, it deals X damage to the attacker."],
    VolleyCommand: ["Leader", "Your Ranged (2) Units that cost 3 or less enter play with Ranged (3)."],
  };
  for (const [name, [group, text]] of Object.entries(FIXED_TEXT)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }
  if (typeof STATUS_RULES === "object" && STATUS_RULES) {
    STATUS_RULES.CloakSuppressed = "Cloak is suppressed: this Unit can be attacked and targeted until it wears off (after attacking, until the start of its next turn).";
  }
  if (typeof renderKeywordMatrix === "function") setTimeout(() => { try { renderKeywordMatrix(); } catch {} }, 0);

  // v0.141 — balance and faction identity (Ability Matrix review).
  // Conduit (from the old design sheet's "Magical Conduit"): Spells cast from
  // this Unit reach X hexes further, on top of the normal or printed range.
  if (typeof spellRangeFor === "function") {
    const previousSpellRange = spellRangeFor;
    spellRangeFor = function (card, source) {
      const base = previousSpellRange.apply(this, arguments);
      const conduit = source && typeof keywordValue === "function" ? keywordValue(source, "Conduit", 0) : 0;
      return base + Math.max(0, Number(conduit) || 0);
    };
  }
  const CONDUIT_TEXT = "Conduit (X): Spells cast from this Unit reach X hexes further.";
  if (window.KEYWORD_DB) window.KEYWORD_DB.Conduit = { group: "Spell", text: CONDUIT_TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Conduit = CONDUIT_TEXT;

  // Card changes. Each names what it was, so the history stays readable.
  const cards = window.CARD_DB || {};
  const addKeyword = (id, name, value, label) => {
    const c = cards[id];
    if (!c) return;
    c.keywords = { ...(c.keywords || {}), [name]: value };
    c.text = `${(c.text || "").trim()} ${label}`.trim();
  };
  // Daemons: Pyre Zealot was their strongest card by far (it burns 7 tiles for 2 Mana).
  if (cards.daemon_pyre_zealot) cards.daemon_pyre_zealot.cost = 3; // 2 -> 3
  // Nereids: tide and control. Tidebound and Conduit reward fighting from the water.
  addKeyword("nereid_tidecaller", "Tidebound", 1, "Tidebound.");
  addKeyword("nereid_undertow_adept", "Conduit", 1, "Conduit (1).");
  if (cards.nereid_riptide_lure) Object.assign(cards.nereid_riptide_lure, { // was Pull (1), Range 2, no damage
    targetRange: 3,
    effect: { kind: "pull", amount: 2, targetRange: 3 },
    effects: [
      { trigger: "on_cast", kind: "pull", amount: 2, target: "enemy", range: "fixed", targetRange: 3 },
      { trigger: "on_cast", kind: "damage", amount: 1, target: "enemy" }
    ],
    text: "Range 3. Pull (2), then deal 1 damage."
  });
  // Elphin: the forest heals its own. Verdant on the Forestwalk bodies, a healer that heals.
  addKeyword("elphin_canopy_runner", "Verdant", 1, "Verdant (1).");
  addKeyword("elphin_briar_warden", "Verdant", 1, "Verdant (1).");
  addKeyword("elphin_grove_healer", "Mend", 1, "Mend (1).");
  addKeyword("elphin_starbloom_mystic", "Conduit", 1, "Conduit (1).");
  // Humanum: formation. Royal Commander is the only Aura: Shield card, and died
  // before its aura mattered; Divine Blessing was the deck's least useful card.
  if (cards.humanum_royal_commander) cards.humanum_royal_commander.health = 5; // 3/4 -> 3/5
  if (cards.humanum_divine_blessing) cards.humanum_divine_blessing.cost = 5;   // 6 -> 5
  // Faelan was the only Leader with no power of his own (his range-3 shot was
  // taken away in an earlier pass). Treetop Watch: Elphin archers are 2/2 and
  // died to any hit, so they enter play sturdier.
  const TREETOP_TEXT = "Your Units with Ranged enter play with +1 Health.";
  const faelan = window.LEADER_DB?.elphin_faelan;
  if (faelan && !faelan.keywords?.TreetopWatch) {
    faelan.keywords = { ...(faelan.keywords || {}), TreetopWatch: 1 };
    faelan.text = `${(faelan.text || "").trim()} Treetop Watch: ${TREETOP_TEXT.charAt(0).toLowerCase()}${TREETOP_TEXT.slice(1)}`;
  }
  if (window.KEYWORD_DB) window.KEYWORD_DB.TreetopWatch = { group: "Leader", text: TREETOP_TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.TreetopWatch = TREETOP_TEXT;
  if (typeof makeUnitFromCard === "function") {
    const previousMakeUnitTreetop = makeUnitFromCard;
    makeUnitFromCard = function (card, owner) {
      const unit = previousMakeUnitTreetop.apply(this, arguments);
      if (unit && unit.type !== "Leader" && card?.type !== "Leader" && hasKeyword(unit, "Ranged") && typeof state !== "undefined" &&
          state?.units?.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "TreetopWatch"))) {
        unit.health += 1;
        unit.maxHealth += 1;
      }
      return unit;
    };
  }

  // v0.143 — more draw (playtest): cheap utility Spells also draw a card.
  // Draw runs first, so it still happens if the target dies to the effect.
  window.CornAddDraw = function (id) {
    const c = (window.CARD_DB || {})[id];
    if (!c || c.drawAdded) return;
    const base = Array.isArray(c.effects) && c.effects.length ? c.effects : (c.effect ? [c.effect] : []);
    c.effects = [{ kind: "draw", amount: 1 }, ...base];
    c.text = `${(c.text || "").trim()} Draw 1.`;
    c.drawAdded = true;
  };
  ["humanum_holy_light", "nereid_mist_veil", "nereid_siren_song", "elphin_grove_cleanse", "elphin_moonlit_veil"].forEach(window.CornAddDraw);

  // Draw Tailwind tiles on the board (they turn with it; labels stay upright).
  // v0.150.6: Tailwind is a tile effect like Flame: an overlay of wind streaks on the
  // tile, a "0 AP" badge with the turns left, and a line in the tile panel.
  const SEAT_WIND = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const tailwindAt = (h) => (state?.tailwindTiles || []).find((t) => t.q === h.q && t.r === h.r) || null;
  const tailwindText = (t) => `Tailwind (${t.owner}): the first time each of ${t.owner}'s Units enters this tile in a turn, it costs 0 AP. Lasts ${t.turns} more of ${t.owner}'s turn${t.turns === 1 ? "" : "s"}.`;
  function registerTailwindTile() {
    const tl = window.CornTileLanguage;
    if (!tl?.defineEffect) return false;
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); parent.appendChild(n); return n; };
    tl.defineEffect({
      id: "tailwind",
      at: tailwindAt,
      draw(layer, h, angle, t) {
        const c = axialToPixel(h);
        const size = Math.hypot(axialToPixel({ q: 1, r: 0 }).x - axialToPixel({ q: 0, r: 0 }).x, 0) / Math.sqrt(3);
        const pts = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(c.x + size * 0.96 * Math.cos(a)).toFixed(1)},${(c.y + size * 0.96 * Math.sin(a)).toFixed(1)}`; }).join(" ");
        const g = mk("g", { class: "tw-tile", "pointer-events": "none" }, layer);
        mk("title", {}, g).textContent = tailwindText(t);
        mk("polygon", { points: pts, fill: "rgba(190, 240, 255, .18)", stroke: SEAT_WIND[t.owner] || "#bdf0ff", "stroke-width": 2.2, "stroke-dasharray": "7 5", class: "tw-edge" }, g);
        // Streaks blow across the tile in screen space, whatever way the board is turned.
        const up = mk("g", { transform: `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${(-angle).toFixed(1)})` }, g);
        [[-12, "d0"], [-3, "d1"], [6, "d2"]].forEach(([y, d], i) => {
          mk("path", { d: `M-22 ${y} q8 -5 16 0 t16 0 t12 -2`, fill: "none", stroke: "#e6fbff", "stroke-width": 2, "stroke-linecap": "round", "stroke-opacity": .85, class: `tw-streak ${d}` }, up);
          if (i === 1) mk("path", { d: `M16 ${y - 4} l6 2 -5 4`, fill: "none", stroke: "#e6fbff", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", class: `tw-streak ${d}` }, up);
        });
      },
      badge: (h, t) => ({ cls: "wind", label: `≋ 0 AP`, pips: { left: Math.min(t.turns, 2), total: 2 }, title: tailwindText(t) }),
      row: (h, t) => `<div class="tl-row wind">≋ <b>Tailwind</b> (${t.owner}). The first time each of ${t.owner}'s Units enters this tile in a turn, it costs <b>0 AP</b>. Other players' Units move normally. Lasts ${t.turns} more of ${t.owner}'s turn${t.turns === 1 ? "" : "s"}.</div>`
    });
    if (!document.getElementById("twStyle")) {
      const style = document.createElement("style");
      style.id = "twStyle";
      style.textContent = `
        @keyframes twBlow { 0% { stroke-dashoffset: 40; opacity: 0; } 30% { opacity: 1; } 100% { stroke-dashoffset: -40; opacity: 0; } }
        @keyframes twEdge { to { stroke-dashoffset: -48; } }
        .tw-tile .tw-streak { stroke-dasharray: 22 40; animation: twBlow 1.8s linear infinite; }
        .tw-tile .tw-streak.d1 { animation-delay: -.6s; } .tw-tile .tw-streak.d2 { animation-delay: -1.2s; }
        .tw-tile .tw-edge { animation: twEdge 3s linear infinite; }
        #tlLayer .tl-badge.wind rect { fill: rgba(6, 40, 56, .9); stroke: #9fe6ff; stroke-width: 1.4; }
        #tlLayer .tl-badge.wind text { fill: #dff7ff; }
        #tlLayer .tl-badge.wind .tl-pip { fill: #9fe6ff; } #tlLayer .tl-badge.wind .tl-pip.spent { fill: rgba(159, 230, 255, .25); }
        #tlPanel .tl-row.wind { background: rgba(60, 160, 200, .16); border: 1px solid rgba(159, 230, 255, .45); }
        @media (prefers-reduced-motion: reduce) { .tw-tile .tw-streak, .tw-tile .tw-edge { animation: none; } }`;
      document.head.appendChild(style);
    }
    return true;
  }
  if (!registerTailwindTile()) window.addEventListener("load", registerTailwindTile, { once: true });

  window.CornExpansionRules = { version: VERSION, gustPush, raiseCrag, makeForest, chainTargets, canReshape, addTailwind, pushBlocked };
})();
