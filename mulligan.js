// v0.143 Mulligan (playtest request).
//
// On your first turn, before you play a card, you may redraw your hand once:
// your hand goes to the bottom of your deck, the deck is shuffled, and you
// draw the same number of cards. Playing a card or ending your first turn
// uses up the chance. Online, the click changes the game state, so the
// multiplayer client syncs it like any other action.
(function () {
  "use strict";

  const VERSION = "0.146.4";

  function canMulligan(playerId = state?.activePlayer) {
    const player = state?.players?.[playerId];
    if (!player || state.winner || player.mulliganDone) return false;
    if (Number(state.turnNumber) !== 1) return false; // v0.146.3: round 1 only
    if (window.CornOnline?.session?.assignedPlayer && window.CornOnline.session.assignedPlayer !== playerId) return false;
    if (typeof v058IsBotTurn === "function" && v058IsBotTurn()) return false;
    return (player.hand || []).length > 0;
  }

  function mulligan(playerId = state?.activePlayer) {
    if (!canMulligan(playerId)) return false;
    const player = state.players[playerId];
    const count = player.hand.length;
    const deck = [...player.deck, ...player.hand];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    player.deck = deck;
    player.hand = [];
    player.mulliganDone = true;
    for (let i = 0; i < count; i++) drawCard(playerId);
    log(`${playerId} takes a mulligan and draws a new hand of ${count}.`);
    if (typeof selectedCardIndex !== "undefined") selectedCardIndex = null;
    render();
    return true;
  }

  // Playing a card or ending the first turn uses up the chance.
  const previousSpend = spendManaForCard;
  spendManaForCard = function () {
    if (state?.players?.[state.activePlayer]) state.players[state.activePlayer].mulliganDone = true;
    return previousSpend.apply(this, arguments);
  };
  const previousEndTurn = endTurn;
  endTurn = function () {
    if (state?.players?.[state.activePlayer]) state.players[state.activePlayer].mulliganDone = true;
    return previousEndTurn.apply(this, arguments);
  };

  // v0.146.4: one Mulligan button above each End Turn: the board dock's
  // (#boardEndTurnV072) and the Command Rail's (#endTurnBtn, in Turn Actions).
  function ensureButton(id, endId, dockStyle) {
    const end = document.getElementById(endId);
    if (!end || !end.parentNode) return null;
    let btn = document.getElementById(id);
    if (!btn) {
      btn = document.createElement("button");
      btn.id = id;
      btn.type = "button";
      btn.className = "mulligan-btn";
      btn.textContent = "Mulligan";
      btn.title = "Once, in round 1 before you play a card: shuffle your hand into your deck and draw a new hand of the same size.";
      btn.addEventListener("click", () => mulligan());
    }
    if (btn.parentNode !== end.parentNode || btn.nextSibling !== end) end.parentNode.insertBefore(btn, end);
    btn.style.cssText = dockStyle
      ? "position:absolute;right:8px;bottom:calc(100% + 4px);min-width:150px;height:38px;margin:0;font-weight:700;"
      : "display:block;width:100%;grid-column:1 / -1;flex:0 0 100%;margin:0 0 6px;font-weight:700;";
    return btn;
  }

  function ensureButtons() {
    return [
      ensureButton("mulliganBtn", "boardEndTurnV072", true),
      ensureButton("mulliganRailBtn", "endTurnBtn", false),
    ].filter(Boolean);
  }

  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    const show = canMulligan();
    ensureButtons().forEach((btn) => { btn.hidden = !show; });
    return result;
  };

  window.CornMulligan = { version: VERSION, canMulligan, mulligan };
})();
