// Trial rule (off unless asked for): start your turn holding two or more Mana Wells and you draw one extra card.
//
// Why: from mid-game, base Mana is 8 a turn and hands are nearly empty, so the +1 Mana of a Well has little to buy.
// "Two or more", not "all": the board has 2 Wells for two players, 3 for three, 4 for four. It is one card however
// many you hold, and in co-op and 2 v 2 an ally's Wells count, as they do for Mana.
//
// Try it: add ?welldraw=1 to the address, then start a match on this computer. Never online: the rule is kept in the
// match itself, and online matches don't get it.
(function () {
  "use strict";
  const NEED = 2;
  const asked = new URLSearchParams(location.search).get("welldraw") === "1";
  const playingOnline = () => { try { return !!window.CornOnline?.session?.active; } catch { return false; } };
  const api = (window.CornWellDraw = {
    NEED, asked,
    on: () => !!(typeof state !== "undefined" && state?.wellDraw),
    set(on) { if (state) { if (on) state.wellDraw = true; else delete state.wellDraw; } }
  });
  const text = "Start your turn holding 2 or more Mana Wells: draw 1 extra card (trial).";
  api.text = text;

  const previousStartTurn = startTurn;
  startTurn = function (playerId, first) {
    const result = previousStartTurn.apply(this, arguments);
    if (!api.on() || first || state.winner || !state.players?.[playerId]?.deck?.length) return result;
    const held = v061ManaWellsControlledBy(playerId).length;
    if (held < NEED) return result;
    log(`${playerId} holds ${held} Mana Wells and draws an extra card.`);
    drawCard(playerId);
    setMessage(`${playerId} holds ${held} Mana Wells: +${held} Mana and an extra card.`);
    return result;
  };

  if (asked) for (const name of ["startConfiguredMatch", "resetGame"]) {
    const previous = window[name];
    if (typeof previous !== "function") continue;
    window[name] = function () {
      const result = previous.apply(this, arguments);
      if (!playingOnline()) { api.set(true); try { log(`Trial rule: ${text}`); } catch {} }
      return result;
    };
  }
})();
