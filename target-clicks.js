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

  const VERSION = "0.126.0";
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

  function hint() {
    if (mode === "spell_source") return "Click a highlighted allied Unit or Leader to cast from.";
    if (mode === "absorb_target") return "Click a highlighted enemy to Absorb.";
    return "Click a highlighted target.";
  }

  if (typeof selectUnit === "function" && !selectUnit.__tcWrapped) {
    const previous = selectUnit;
    selectUnit = function (unitId) {
      const unit = state?.units?.find((u) => u.id === unitId && u.alive);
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
