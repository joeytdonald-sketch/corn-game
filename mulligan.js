// v0.143 Mulligan (playtest request).
//
// On your first turn, before you play a card, you may redraw your hand once:
// your hand goes to the bottom of your deck, the deck is shuffled, and you
// draw the same number of cards. Playing a card or ending your first turn
// uses up the chance. Online, the click changes the game state, so the
// multiplayer client syncs it like any other action.
(function () {
  "use strict";

  const VERSION = "0.146.3";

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

  function ensureButton() {
    let btn = document.getElementById("mulliganBtn");
    if (btn) return btn;
    const end = document.getElementById("endTurnBtn");
    if (!end || !end.parentNode) return null;
    btn = document.createElement("button");
    btn.id = "mulliganBtn";
    btn.type = "button";
    btn.textContent = "Mulligan";
    btn.title = "Once, on your first turn before you play a card: shuffle your hand into your deck and draw a new hand of the same size.";
    btn.addEventListener("click", () => mulligan());
    // v0.146.3: its own row directly above End Turn.
    btn.style.cssText = "display:block;width:100%;flex:0 0 100%;margin:0 0 6px;";
    end.parentNode.insertBefore(btn, end);
    return btn;
  }

  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    const btn = ensureButton();
    if (btn) btn.hidden = !canMulligan();
    return result;
  };

  window.CornMulligan = { version: VERSION, canMulligan, mulligan };
})();
