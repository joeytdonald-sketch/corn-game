// v0.158.7 playtest fixes.
//
// 1. Spells that only draw cards (Call to Arms, War Council) have nothing to target, so
//    they resolve as soon as you pick the Unit that casts them instead of asking for an
//    allied target that does nothing ("it seemed weird that I had to target units to
//    draw 2").
// 2. A Unit hidden by Forest cover shows a leaf on its token, so it's clear which Units
//    in a Forest can and can't be shot from range (Forest only hides Forestwalk Units).
(function () {
  "use strict";

  const VERSION = "0.158.7";

  // Effects that act on the caster's player, never on the target Unit.
  const PLAYER_ONLY = new Set(["draw", "gain_mana", "self_damage"]);
  function effectsOf(card) {
    if (Array.isArray(card?.effects)) return card.effects;
    return card?.effect ? [card.effect] : [];
  }
  function needsNoTarget(card) {
    if (!card || card.type !== "Spell" || card.target !== "ally" || card.finisher) return false;
    const effects = effectsOf(card);
    return effects.length > 0 && effects.every((e) => PLAYER_ONLY.has(e.kind) && !e.when);
  }

  if (typeof chooseSpellSource === "function") {
    const previousSource = chooseSpellSource;
    chooseSpellSource = function (cardIndex, source) {
      const card = CARD_DB[activePlayer().hand[cardIndex]];
      if (!needsNoTarget(card)) return previousSource.apply(this, arguments);
      // Let the normal step validate the source and set up the cast, then resolve on the
      // caster itself (an allied Unit, so always a legal "ally" target in range 0).
      const result = previousSource.apply(this, arguments);
      if (mode === "spell_target" && typeof playSpellOnTarget === "function") playSpellOnTarget(cardIndex, source);
      return result;
    };
  }

  if (typeof selectCard === "function") {
    const previousSelect = selectCard;
    selectCard = function (index) {
      const result = previousSelect.apply(this, arguments);
      try {
        const card = CARD_DB[activePlayer().hand[index]];
        if (needsNoTarget(card) && mode === "spell_source" && !v027CardCannotPlayReason(card)) {
          setMessage(`${card.name} selected. Click any of your Units or your Leader to cast it; it has no target.`);
        }
      } catch (error) { /* message only */ }
      return result;
    };
  }

  // ---- Forest cover marker ----------------------------------------------------------
  const SVG_NS = "http://www.w3.org/2000/svg";
  function markForestCover() {
    const board = document.getElementById("boardSvg");
    const cover = window.CornForestCover?.inForestCover;
    if (!board || !cover || !state?.units) return;
    // v0.214.0 (speed): all the pieces are measured before the first leaf is drawn. Measuring one after drawing on
    // another made the browser lay the whole board out again for every hidden Unit (a quarter of each redraw).
    const wanted = [];
    for (const token of board.querySelectorAll("g.unit-token[data-v067-unit-id]")) {
      const unit = state.units.find((u) => u.id === token.dataset.v067UnitId);
      const hidden = !!unit && cover(unit);
      const leaf = token.querySelector(":scope > .fc-leaf");
      if (!hidden) { if (leaf) leaf.remove(); continue; }
      if (!leaf) wanted.push({ token, unit });
    }
    for (const w of wanted) try { w.box = w.token.getBBox(); } catch (error) { /* not on the page */ }
    for (const { token, unit, box } of wanted) {
      if (!box || !box.width) continue;
      const leaf = document.createElementNS(SVG_NS, "g");
      // v0.199.1: a Burrowed Unit gets a sand mark, not the Forest's leaf.
      const words = window.CornForestCover.coverText(unit);
      leaf.setAttribute("class", `fc-leaf${words.sand ? " sand" : ""}`);
      const size = Math.max(9, Math.min(16, box.width * 0.3));
      const x = box.x + size * 0.55, y = box.y + size * 0.55;
      const disc = document.createElementNS(SVG_NS, "circle");
      disc.setAttribute("cx", x); disc.setAttribute("cy", y); disc.setAttribute("r", size * 0.62);
      const glyph = document.createElementNS(SVG_NS, "text");
      glyph.setAttribute("x", x); glyph.setAttribute("y", y);
      glyph.setAttribute("font-size", size); glyph.textContent = words.glyph;
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = `${unit.name}: ${words.tip}`;
      leaf.append(disc, glyph, title);
      token.appendChild(leaf);
    }
  }

  function installStyles() {
    if (document.getElementById("v01587Styles")) return;
    const style = document.createElement("style");
    style.id = "v01587Styles";
    style.textContent = `
      #boardSvg .fc-leaf circle { fill: rgba(18, 52, 22, .92); stroke: #9fdc7c; stroke-width: 1.2; }
      #boardSvg .fc-leaf.sand circle { fill: rgba(70, 46, 14, .95); stroke: #e8b85c; }
      #boardSvg .fc-leaf.sand text { fill: #ffe0a0 !important; font-weight: 900; }
      #boardSvg .fc-leaf text { text-anchor: middle; dominant-baseline: central; pointer-events: none; }
    `;
    document.head.appendChild(style);
  }

  installStyles();
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { markForestCover(); } catch (error) { console.warn("Forest marker:", error); }
      return result;
    };
  }

  window.CornPlaytestV01587 = { version: VERSION, needsNoTarget, markForestCover };
})();
