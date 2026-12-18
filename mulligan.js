// v0.143 Mulligan (playtest request).
//
// On your first turn, before you play a card, you may redraw your hand: your
// hand is shuffled into your deck and you draw a new one. The first mulligan
// is free (same number of cards); v0.150.2: you may keep going, but every
// mulligan after the first draws one card fewer. Playing a card or ending
// your first turn uses up the chance. Online, the click changes the game state, so the
// multiplayer client syncs it like any other action.
(function () {
  "use strict";

  const VERSION = "0.150.2";

  function canMulligan(playerId = state?.activePlayer) {
    const player = state?.players?.[playerId];
    if (!player || state.winner || player.mulliganDone) return false;
    if (Number(state.turnNumber) !== 1) return false; // v0.146.3: round 1 only
    if (window.CornOnline?.session?.assignedPlayer && window.CornOnline.session.assignedPlayer !== playerId) return false;
    if (typeof v058IsBotTurn === "function" && v058IsBotTurn()) return false;
    const size = (player.hand || []).length;
    return (player.mulliganCount || 0) === 0 ? size > 0 : size > 1;
  }
  // Cards the next mulligan draws.
  function nextSize(playerId = state?.activePlayer) {
    const player = state?.players?.[playerId];
    if (!player) return 0;
    return (player.hand || []).length - ((player.mulliganCount || 0) > 0 ? 1 : 0);
  }

  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));

  function mulligan(playerId = state?.activePlayer) {
    if (!canMulligan(playerId)) return false;
    const player = state.players[playerId];
    const count = nextSize(playerId);
    const free = !(player.mulliganCount > 0);
    const deck = [...player.deck, ...player.hand];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    player.deck = deck;
    player.hand = [];
    player.mulliganCount = (player.mulliganCount || 0) + 1;
    for (let i = 0; i < count; i++) drawCard(playerId);
    log(free
      ? `${playerId} takes a mulligan and draws a new hand of ${count}.`
      : `${playerId} mulligans again (${ordinal(player.mulliganCount)} time) and draws a new hand of ${count}, one card fewer.`);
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
    const again = (state?.players?.[state?.activePlayer]?.mulliganCount || 0) > 0;
    ensureButtons().forEach((btn) => {
      btn.hidden = !show;
      btn.textContent = again ? `Mulligan again (draw ${nextSize()})` : "Mulligan";
      btn.title = again
        ? `Shuffle your hand into your deck and draw ${nextSize()} cards: each mulligan after the first costs a card.`
        : "In round 1 before you play a card: shuffle your hand into your deck and draw a new hand of the same size. The first is free; each one after draws a card fewer.";
    });
    return result;
  };

  window.CornMulligan = { version: VERSION, canMulligan, mulligan, nextSize };
})();
