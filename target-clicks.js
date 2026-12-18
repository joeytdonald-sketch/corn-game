// v0.126 — Clicking a unit's portrait while playing a card targets it.
//
// Units on the board are portrait tokens whose click selects the unit. While
// a card was being played that cancelled the card, and for a half-cast spell
// it forfeited the remaining casts, so a caster or target could only be
// picked by clicking the sliver of tile around the token. Now, while a card
// is in play, a token click goes to the same step as clicking its tile. A
// click on a unit that is not a legal choice keeps the card and says why.
(function () {
  "use strict";

  const VERSION = "0.147.4";
  const CARD_MODES = ["card", "spell_source", "spell_target"];

  function playingCard() {
    return (CARD_MODES.includes(mode) && selectedCardIndex != null) || mode === "absorb_target";
  }

  function onList(list, unit) {
    return Array.isArray(list) && list.some((entry) => entry && (entry.id === unit.id || (entry.q === unit.pos.q && entry.r === unit.pos.r)));
  }

  function isLegalChoice(unit) {
    const cache = legalCache || {};
    if (mode === "absorb_target") return onList(cache.absorbTargets, unit);
    const card = CARD_DB[state.players[state.activePlayer]?.hand?.[selectedCardIndex]];
    if (!card) return false;
    if (card.type === "Unit") return onList(cache.spawns, unit);
    if (mode === "spell_source") return onList(cache.cardSources, unit);
    return onList(cache.cardTargets, unit) || onList(cache.spellTileTargets, unit);
  }

  // Is this unit a highlighted choice for the selected Unit or ability?
  function isHighlighted(unit) {
    const cache = legalCache || {};
    if (mode === "unit") {
      if (!selectedUnitId || unit.owner === state.activePlayer) return false;
      return onList(cache.attacks, unit);
    }
    // Ability target modes keep their choices in legalCache lists (absorbTargets,
    // spellTileTargets, ...). Selecting a Unit is not one of them.
    return Object.entries(cache).some(([key, list]) => key !== "moves" && key !== "spawns" && Array.isArray(list) && onList(list, unit));
  }

    function hint() {
    if (mode === "spell_source") return "Click a highlighted allied Unit or Leader to cast from.";
    if (mode === "absorb_target") return "Click a highlighted enemy to Absorb.";
    return "Click a highlighted target.";
  }

  if (typeof selectUnit === "function" && !selectUnit.__tcWrapped) {
    const previous = selectUnit;
    selectUnit = function (unitId) {
      const unit = state?.units?.find((u) => u.id === unitId && u.alive);
      // v0.147.4: with one of your Units selected, clicking an enemy's portrait
      // only inspected it, so an attack needed the sliver of tile around the
      // token. Now a portrait that is a highlighted choice in any mode (attack,
      // Absorb, Leader and Unit abilities) acts like a click on its tile.
      if (unit && !playingCard() && isHighlighted(unit)) return onHexClick(unit.pos);
      if (unit && playingCard()) {
        if (isLegalChoice(unit)) return onHexClick(unit.pos);
        const card = CARD_DB[state.players[state.activePlayer]?.hand?.[selectedCardIndex]];
        // A Unit card that can't be placed here: picking a unit instead is the
        // normal way to change your mind, unless a spell is already part-cast.
        if (card?.type === "Unit" && !spellProgress?.paid) return previous.apply(this, arguments);
        window.CornSoundMotion?.play("buzz");
        setMessage(`${unit.name} isn't a legal choice for ${card?.name || "this"}. ${hint()} Click the card again to cancel.`);
        if (typeof render === "function") render();
        return;
      }
      return previous.apply(this, arguments);
    };
    selectUnit.__tcWrapped = true;
  }
  window.CornTargetClicks = { version: VERSION };
})();
