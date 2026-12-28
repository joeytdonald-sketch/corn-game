// v0.152.11 balance pass (from a Voltaris vs Karzul playtest):
// - Spell Ward: every Leader takes half damage from Spells, rounded up. It is a
//   keyword on every Leader so it shows on the Leader like any other.
// - Stoke (Karzul): once per turn, spend 1 AP to set an empty tile next to him
//   aflame, so Molten Crown has Flame tiles to use.
// - Heartland terrain: Mountains and Water near the Heartland that touch another
//   Mountain or Water are usually turned back into Plains, so clusters that force
//   a long detour are rarer. Lone tiles are untouched.
(function () {
  "use strict";
  if (typeof LEADER_DB === "undefined") return;

  // ---- keywords on Leaders -----------------------------------------------------------
  const WARD_TEXT = "Takes half damage from Spells, rounded up. Poison from a Spell deals half each turn, rounded up.";
  const STOKE_TEXT = "Once per turn, spend 1 AP: set an empty tile next to this Leader aflame.";
  const addKeyword = (name, text) => {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group: "Leader", text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  };
  addKeyword("SpellWard", WARD_TEXT);
  addKeyword("Stoke", STOKE_TEXT);
  for (const leader of Object.values(LEADER_DB)) {
    if (!leader || typeof leader !== "object") continue;
    leader.keywords = { SpellWard: 1, ...(leader.keywords || {}) };
    if (typeof leader.text === "string" && !/^Spell Ward\./.test(leader.text)) leader.text = `Spell Ward. ${leader.text}`;
  }
  const karzul = LEADER_DB.daemon_karzul;
  if (karzul) {
    karzul.keywords = { ...karzul.keywords, Stoke: 1 };
    if (!/Stoke:/.test(karzul.text || "")) karzul.text = `${karzul.text} Stoke: once per turn, spend 1 AP to set an empty tile next to him aflame.`;
  }

  // ---- Spell Ward ------------------------------------------------------------------------
  // Spells deal their damage with no source Unit (Static, Thorns and combat name
  // one), so a sourceless hit on a Leader while a Spell resolves is Spell damage.
  let spellDepth = 0;
  const duringSpell = (fn) => function () {
    spellDepth += 1;
    try { return fn.apply(this, arguments); } finally { spellDepth -= 1; }
  };
  if (typeof resolveSingleSpellEffect === "function") resolveSingleSpellEffect = duringSpell(resolveSingleSpellEffect);
  if (typeof resolveSpell === "function") resolveSpell = duringSpell(resolveSpell);
  if (typeof playSpellOnTile === "function") playSpellOnTile = duringSpell(playSpellOnTile);
  // v0.158.11: Poison a Spell put on a Leader is warded too. The Poison remembers
  // it came from a Spell, and each upkeep tick on a Leader is halved, rounded up.
  // Poison from an attack keeps its full strength. Poison never stacks (the
  // stronger one stays), so the flag follows whichever Poison is kept; on a tie
  // the attack's Poison wins.
  if (typeof applyStatus === "function") {
    const previousApplyStatus = applyStatus;
    applyStatus = function (unit, name) {
      const old = name === "Poison" && unit && unit.statuses ? unit.statuses.Poison : null;
      const oldValue = old ? Number(old.value) || 0 : 0;
      const oldSpell = !!(old && old.fromSpell);
      const result = previousApplyStatus.apply(this, arguments);
      const now = name === "Poison" && unit && unit.statuses ? unit.statuses.Poison : null;
      if (now && now !== old) {
        const newValue = Number(now.value) || 0;
        const bySpell = spellDepth > 0;
        if (!old) now.fromSpell = bySpell;
        else if (bySpell) now.fromSpell = newValue > oldValue ? true : oldSpell;
        else now.fromSpell = newValue >= oldValue ? false : oldSpell;
      }
      return result;
    };
  }
  const previousDealDamage = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    if (sourceText === "Poison upkeep" && !source && target && target.type === "Leader" && amount > 1 &&
        target.statuses && target.statuses.Poison && target.statuses.Poison.fromSpell) {
      const halved = Math.ceil(amount / 2);
      log(`${target.name}'s Spell Ward halves ${amount} Spell Poison to ${halved}.`);
      return previousDealDamage.call(this, source, target, halved, sourceText);
    }
    if (spellDepth > 0 && !source && target && target.type === "Leader" && amount > 1) {
      const halved = Math.ceil(amount / 2);
      log(`${target.name}'s Spell Ward halves ${amount} Spell damage to ${halved}.`);
      return previousDealDamage.call(this, source, target, halved, sourceText);
    }
    return previousDealDamage.apply(this, arguments);
  };

  // ---- Stoke -------------------------------------------------------------------------------
  const STOKE_MODE = "stoke_target_v0152";
  const turnKey = () => `${state.turnNumber}:${state.activePlayer}`;
  const occupied = (h) => state.units.some((u) => u.alive && sameHex(u.pos, h)) ||
    (state.buildings || []).some((b) => b && b.pos && sameHex(b.pos, h) && b.alive !== false);
  function stokeTiles(unit) {
    const D = window.CornDaemons;
    if (!D) return [];
    return neighbors(unit.pos).filter((h) =>
      (typeof isPlayableCell !== "function" || isPlayableCell(h)) && !occupied(h) && !D.isAflame(h) &&
      terrainAt(h) !== Terrain.WATER && terrainAt(h) !== Terrain.MOUNTAIN);
  }
  function stokeBlocker(unit) {
    if (!unit || !unit.alive || unit.owner !== state.activePlayer || !hasKeyword(unit, "Stoke")) return "no";
    if (typeof isSilenced === "function" && isSilenced(unit)) return `${unit.name} is Silenced and cannot Stoke.`;
    if (unit.statuses?.Stun) return `${unit.name} is Stunned.`;
    if (unit.stokedOn === turnKey()) return `${unit.name} has already Stoked this turn.`;
    if ((unit.remainingAP || 0) < 1) return "Stoke needs 1 AP.";
    if (!stokeTiles(unit).length) return "No empty tile next to him can burn.";
    return "";
  }
  let stokeCache = null;
  function beginStoke(unit) {
    const blocker = stokeBlocker(unit);
    if (blocker) { setMessage(blocker); return render(); }
    const tiles = stokeTiles(unit);
    mode = STOKE_MODE;
    stokeCache = { ...emptyLegalCache(), spellRange: cellsWithinRange(unit.pos, 1), spellTileTargets: tiles };
    legalCache = stokeCache;
    setMessage(`${unit.name}: choose an empty tile next to him to set aflame (1 AP).`);
    render();
  }
  const previousOnHexClick = onHexClick;
  onHexClick = function (h) {
    if (mode !== STOKE_MODE) return previousOnHexClick.apply(this, arguments);
    const unit = selectedUnit();
    mode = "unit";
    stokeCache = null;
    if (!unit || stokeBlocker(unit) || !stokeTiles(unit).some((t) => sameHex(t, h))) {
      setMessage("Stoke cancelled: that tile cannot be set aflame.");
      return render();
    }
    unit.remainingAP -= 1;
    unit.stokedOn = turnKey();
    window.CornDaemons.ignite(h, `${unit.name}'s Stoke`, unit.owner);
    render();
  };
  // render() rebuilds legalCache for known modes only; keep Stoke's targets lit.
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    if (mode === STOKE_MODE && stokeCache) legalCache = stokeCache;
    return previousRenderBoard.apply(this, arguments);
  };
  const previousExpendSelected = expendSelected;
  expendSelected = function () {
    const unit = selectedUnit();
    if (unit && hasKeyword(unit, "Stoke")) return beginStoke(unit);
    return previousExpendSelected.apply(this, arguments);
  };
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      if (unit && hasKeyword(unit, "Stoke")) {
        const blocker = stokeBlocker(unit);
        return { label: "Stoke", enabled: !blocker, hint: blocker || `${unit.name}: set an empty tile next to him aflame (1 AP).`, kind: "expend" };
      }
      return previousAbilityInfo.apply(this, arguments);
    };
  }

  // ---- Heartland terrain weighting -----------------------------------------------------------
  const AREA = 3;          // the Heartland (radius 2) and the ring around it
  const CLEAR_CHANCE = 0.65; // for a blocking tile that touches another blocking tile
  if (typeof buildRandomTerrainMap === "function" && typeof v022SeededRandom === "function") {
    const previousBuild = buildRandomTerrainMap;
    buildRandomTerrainMap = function (seedText, preset, includeFlood) {
      const map = previousBuild.apply(this, arguments);
      if (!map) return map;
      const rand = v022SeededRandom(`${seedText}|${preset}|heartland-v0152`);
      const blocking = (h) => {
        const t = map[key(h.q, h.r)];
        return t === Terrain.MOUNTAIN || t === Terrain.WATER;
      };
      const centre = { q: 0, r: 0 };
      const area = mainBoardCells()
        .filter((h) => distance(h, centre) <= AREA)
        .sort((a, b) => distance(a, centre) - distance(b, centre) || a.q - b.q || a.r - b.r);
      for (const h of area) {
        if (!blocking(h)) continue;
        const touching = neighbors(h).some((n) => blocking(n));
        // One roll per blocking tile, in a fixed order, so every screen agrees.
        const roll = rand();
        if (touching && roll < CLEAR_CHANCE) delete map[key(h.q, h.r)];
      }
      return map;
    };
    window.CornBaseTerrainBuilderV0152 = previousBuild; // for comparing maps before the weighting
  }

  // ---- Molten Crown arrivals (v0.152.12) ------------------------------------------------------
  // A Unit played onto a Flame tile through Karzul's Molten Crown can move that
  // turn but cannot attack until its owner's next turn.
  const EMERGING_TEXT = "Rose from the fire this turn: it can move, but cannot attack until your next turn.";
  addKeyword("Emerging", EMERGING_TEXT);
  const emerging = (u) => !!u && u.crownArrivedOn === turnKey();
  if (typeof playUnitCardAt === "function") {
    const previousPlayUnit = playUnitCardAt;
    playUnitCardAt = function () {
      const before = new Set(state.units.map((u) => u.id));
      const logStart = state.log.length;
      const result = previousPlayUnit.apply(this, arguments);
      if (state.log.slice(logStart).some((l) => /^Molten Crown: .* rises from the fire/.test(l))) {
        const unit = state.units.find((u) => !before.has(u.id) && u.type !== "Leader");
        if (unit) {
          unit.crownArrivedOn = turnKey();
          unit.statuses = unit.statuses || {};
          unit.statuses.Emerging = { name: "Emerging", value: 0, duration: 1 };
          log(`${unit.name} is Emerging: it can move, but cannot attack this turn.`);
        }
      }
      return result;
    };
  }
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker) {
    if (emerging(attacker)) throw new Error(`${attacker.name} rose from the fire this turn and cannot attack yet.`);
    return previousAttackUnit.apply(this, arguments);
  };
  const previousLegalAttacks = legalAttacks;
  legalAttacks = function (unit) {
    if (emerging(unit)) return [];
    return previousLegalAttacks.apply(this, arguments);
  };
  // The status is only a label; drop it once the turn it was earned has passed.
  const previousRenderForEmerging = render;
  render = function () {
    for (const u of state?.units || []) {
      if (u.statuses?.Emerging && !emerging(u)) delete u.statuses.Emerging;
    }
    return previousRenderForEmerging.apply(this, arguments);
  };

  // ---- Nereids: every Unit has Waterwalk (v0.152.12) ------------------------------------------
  if (typeof CARD_DB === "object" && CARD_DB) {
    for (const card of Object.values(CARD_DB)) {
      if (!card || card.type !== "Unit" || card.faction !== "Nereids") continue;
      if (card.keywords?.Waterwalk) continue;
      card.keywords = { Waterwalk: 1, ...(card.keywords || {}) };
      if (typeof card.text === "string" && !/\bWaterwalk\b/.test(card.text)) card.text = `Waterwalk. ${card.text}`.trim();
    }
  }

  // ---- Ondine: Undertow floods (v0.152.13) --------------------------------------------------------
  // The first time each turn her side Pushes or Pulls an enemy, the tile it
  // lands on becomes Flood (already Water or Flood: nothing changes, and the
  // once-a-turn use is kept).
  const UNDERTOW_TEXT = "An enemy your Spells or Units Push or Pull takes 1 damage. The first time each turn, the tile it lands on becomes Flood.";
  addKeyword("Undertow", UNDERTOW_TEXT);
  const ondine = LEADER_DB.nereid_ondine;
  if (ondine && typeof ondine.text === "string" && !/becomes Flood/.test(ondine.text)) {
    ondine.text = ondine.text.replace("an enemy your spell Pushes or Pulls takes 1 damage.",
      "an enemy your Spells or Units Push or Pull takes 1 damage; the first time each turn, the tile it lands on becomes Flood.");
  }
  if (typeof moveTargetByForce === "function" && typeof floodTile === "function") {
    const previousForce = moveTargetByForce;
    moveTargetByForce = function (target) {
      const before = target && target.pos ? { ...target.pos } : null;
      const result = previousForce.apply(this, arguments);
      const lead = state.units.find((u) => u.alive && u.type === "Leader" && u.owner === state.activePlayer && hasKeyword(u, "Undertow"));
      if (lead && target && target.alive && isFoe(target.owner, state.activePlayer) && before && !sameHex(before, target.pos) &&
          state.undertowFloodOn !== turnKey()) {
        const t = terrainAt(target.pos);
        if (t !== Terrain.WATER && t !== Terrain.FLOOD && t !== Terrain.MOUNTAIN) {
          floodTile(target.pos);
          state.undertowFloodOn = turnKey();
          log(`${lead.name}'s Undertow floods (${target.pos.q},${target.pos.r}) under ${target.name}.`);
        }
      }
      return result;
    };
  }

  window.CornLeaderRulesV0152 = { spellWard: WARD_TEXT, stoke: STOKE_TEXT, heartlandClearChance: CLEAR_CHANCE };
})();
