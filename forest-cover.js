// v0.117 Forest cover.
//
// A non-Leader Unit with Forestwalk standing on a Forest tile is hidden:
//   - enemy Spells can't target it (Cleanse/Purge still can, as with Cloak);
//   - enemy attacks, Reactive attacks and Absorb can only reach it from an
//     adjacent tile.
// Silence, Nullify or a suppressed Cloak switch the cover off. Forest itself
// keeps no movement penalty: Water is the terrain that slows; Forest hides.
//
// Leaders are left out on purpose: Faelan is a Ranged Leader, and a Leader that
// can't be shot or targeted while it shoots from cover would be very hard to
// beat. Revisit after playtests.
(function () {
  "use strict";

  const VERSION = "0.117.0";

  function inForestCover(unit) {
    if (!unit || !unit.alive || unit.type === "Leader") return false;
    if (!unit.pos) return false;
    if (unit.statuses?.CloakSuppressed) return false;
    // v0.160: Duneborn Burrow is the same cover, under Sand; it breaks for a turn when the Unit surfaces to attack.
    if (terrainAt(unit.pos) === Terrain.SAND) return hasKeyword(unit, "Burrow") && !unit.surfacedV160 && !(window.CornDuneborn?.glassBlocksBurrow ? window.CornDuneborn.glassBlocksBurrow(unit) : window.CornDuneborn?.isGlass(unit.pos));
    if (terrainAt(unit.pos) !== Terrain.FOREST) return false;
    return hasKeyword(unit, "Forestwalk");
  }

  // Can `attacker` reach `target` with an attack-like action right now?
  function coverAllowsAttack(attacker, target) {
    if (!inForestCover(target) || !attacker || attacker.owner === target.owner) return true;
    return distance(attacker.pos, target.pos) <= 1;
  }

  // v0.143: a caster next to the hidden Unit can target it (playtest rule).
  function coverBlocksSpell(owner, target, card, source) {
    if (!inForestCover(target) || target.owner === owner) return false;
    if (source?.pos && distance(source.pos, target.pos) <= 1) return false;
    return !(typeof v029CardHasCleanseOrPurge === "function" && v029CardHasCleanseOrPurge(card));
  }

  // v0.199.1: one place for the words, so a Burrowed Unit is never called hidden in the Forest.
  function coverText(unit) {
    const sand = !!unit?.pos && terrainAt(unit.pos) === Terrain.SAND;
    return sand
      ? { sand, chip: "Burrowed under the Sand", short: "Burrowed under the Sand", glyph: "∴",
        why: "Burrowed under the Sand: only an adjacent unit can attack it.",
        tip: "Burrowed under the Sand: only adjacent enemies can attack it or target it with spells." }
      : { sand, chip: "Hidden in forest", short: "hidden in the forest", glyph: "\u{1F33F}",
        why: "Hidden in the forest: only an adjacent unit can attack it.",
        tip: "Hidden in the forest: only adjacent enemies can attack it or target it with spells." };
  }

  function coverMessage(target) {
    return `${target.name} is ${coverText(target).sand ? "Burrowed under the Sand" : "hidden in the forest"}: only enemies next to it can attack it or target it with spells.`;
  }

  function install() {
    // Taunt forces an attack "if able": a hidden taunter the unit can't reach
    // doesn't force anything. (Taunt range is 1 today, so this is a guard.)
    const previousTauntPressure = tauntPressure;
    tauntPressure = function (unit) {
      return previousTauntPressure.apply(this, arguments).filter((taunter) => coverAllowsAttack(unit, taunter));
    };

    const previousLegalAttacks = legalAttacks;
    legalAttacks = function (unit) {
      return previousLegalAttacks.apply(this, arguments).filter((target) => coverAllowsAttack(unit, target));
    };

    const previousAttackUnit = attackUnit;
    attackUnit = function (attacker, target) {
      if (target && !coverAllowsAttack(attacker, target)) throw new Error(coverMessage(target));
      return previousAttackUnit.apply(this, arguments);
    };

    // Reactive attacks call resolveAttack directly, so guard there too.
    const previousResolveAttack = resolveAttack;
    resolveAttack = function (attacker, defender, opts = {}) {
      if (opts?.reactive && defender && !coverAllowsAttack(attacker, defender)) {
        log(`${attacker.name} can't see ${defender.name} ${coverText(defender).sand ? "under the Sand" : "in the forest"}; no Reactive attack.`);
        return;
      }
      return previousResolveAttack.apply(this, arguments);
    };

    const previousAbsorbTargets = legalAbsorbTargets;
    legalAbsorbTargets = function (unit) {
      return previousAbsorbTargets.apply(this, arguments).filter((target) => coverAllowsAttack(unit, target));
    };

    const previousSpellTargets = legalSpellTargets;
    legalSpellTargets = function (cardId, owner, source) {
      const card = CARD_DB[cardId];
      return previousSpellTargets.apply(this, arguments).filter((target) => !coverBlocksSpell(owner, target, card, source));
    };

    const previousExplain = v028ExplainSpellTargetIssue;
    v028ExplainSpellTargetIssue = function (cardId, owner, source, target) {
      if (target && target.alive && coverBlocksSpell(owner, target, CARD_DB[cardId], source)) return coverMessage(target);
      return previousExplain.apply(this, arguments);
    };

    const previousRenderBoard = renderBoard;
    renderBoard = function () {
      const result = previousRenderBoard.apply(this, arguments);
      markHiddenTokens();
      return result;
    };
  }

  function markHiddenTokens() {
    const svg = document.getElementById("boardSvg");
    if (!svg || !state?.units) return;
    const hidden = new Map(state.units.filter(inForestCover).map((unit) => [unit.id, coverText(unit)]));
    for (const token of svg.querySelectorAll("g.unit-token[data-v067-unit-id]")) {
      const isHidden = hidden.has(token.dataset.v067UnitId);
      token.classList.toggle("fc-hidden", isHidden);
      token.classList.toggle("fc-sand", isHidden && hidden.get(token.dataset.v067UnitId).sand);
      const title = token.querySelector(":scope > title.fc-title");
      if (isHidden && !title) {
        const node = document.createElementNS("http://www.w3.org/2000/svg", "title");
        node.setAttribute("class", "fc-title");
        node.textContent = hidden.get(token.dataset.v067UnitId).tip;
        token.prepend(node);
      } else if (!isHidden && title) {
        title.remove();
      }
    }
  }

  function updateRulesText() {
    const forestwalk = "Forestwalk: while this Unit stands on Forest it is hidden: only adjacent enemies can attack it or target it with Spells (Cleanse and Purge reach it from anywhere). Leaders don't get this cover. Silence or Nullify removes it.";
    const armour = "Reduces incoming combat damage by X. A hit from a Unit with at least 1 Attack always deals at least 1.";
    if (typeof STATUS_RULES !== "undefined") {
      STATUS_RULES.Forestwalk = forestwalk;
      STATUS_RULES.Armour = armour;
    }
    if (typeof KEYWORD_DB !== "undefined") {
      if (KEYWORD_DB.Forestwalk) KEYWORD_DB.Forestwalk.text = forestwalk;
      if (KEYWORD_DB.Armour) KEYWORD_DB.Armour.text = armour;
    }
    if (typeof V068_TILE_REGISTRY !== "undefined" && V068_TILE_REGISTRY.Forest) {
      V068_TILE_REGISTRY.Forest.rulesText = "Forest terrain. No movement penalty. Units with Forestwalk (not Leaders) standing here are hidden: only adjacent enemies can attack them or target them with Spells.";
    }
  }

  function installStyles() {
    if (document.getElementById("fcStyles")) return;
    const style = document.createElement("style");
    style.id = "fcStyles";
    style.textContent = `
      #boardSvg g.unit-token.fc-hidden { filter: drop-shadow(0 0 4px rgba(126, 224, 106, .95)); }
      #boardSvg g.unit-token.fc-hidden .v067-token-ring { stroke: #8fe07a !important; stroke-dasharray: 4 3; }
      #boardSvg g.unit-token.fc-hidden .v067-token-art { opacity: .78; }
      #boardSvg g.unit-token.fc-sand { filter: drop-shadow(0 0 4px rgba(232, 184, 92, .95)); }
      #boardSvg g.unit-token.fc-sand .v067-token-ring { stroke: #e8b85c !important; }
    `;
    document.head.appendChild(style);
  }

  install();
  updateRulesText();
  installStyles();
  window.CornForestCover = { version: VERSION, inForestCover, coverAllowsAttack, coverText };
})();
