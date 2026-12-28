// v0.201.0 — Tunnel: the Duneborn's way forward (the user's idea).
//
// Every Unit with Burrow has it, and so does whoever wears the Scarab Amulet:
//   1. Play: it can be played on any empty Sand within 2 of one of your Units (where a card may be played: spawn-paths.js).
//   2. Travel: once each turn, while it is Burrowed, it can go under the Sand to any empty Sand within 3 for 1 AP, past
//      whatever is in between. Attacking surfaces it, so it can come up and strike, but not strike and slip away.
// It arrives like any other step: a hidden Glass Trap goes off, enemy Glass Fuses it, and Pike and Reactive see it come up.
(function () {
  "use strict";
  if (typeof legalMoves !== "function" || typeof moveUnit !== "function" || !window.CornDuneborn) return;

  const VERSION = "0.205.0";
  const tuning = { travel: 3 };
  const D = window.CornDuneborn;
  const TEXT = `It can be played on any empty Sand within 2 of one of your Units. Once each turn, while it is Burrowed, it can go under the Sand to any empty Sand within ${tuning.travel} for 1 AP, past anything in between.`;
  if (window.KEYWORD_DB) window.KEYWORD_DB.Tunnel = { group: "Duneborn", text: TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Tunnel = TEXT;

  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  // later: could it on its owner's next turn (the bots look ahead)? By then it is under the Sand again and hasn't Tunnelled.
  function ready(unit, later = false) {
    if (!unit?.alive || !unit.pos || !hasKeyword(unit, "Tunnel") || !hasKeyword(unit, "Burrow") || !D.isSand(unit.pos)) return false;
    if (unit.statuses?.Root || unit.statuses?.Fused || unit.statuses?.Stun || D.glassBlocksBurrow(unit)) return false;
    return later || (!unit.surfacedV160 && unit.tunnelV201 !== turnNow());
  }
  // One of the tiles it can only reach by Tunnelling (the ones next to it are ordinary steps).
  function hop(unit, h, later = false) {
    if (!h || !unit?.pos) return false;
    const d = distance(unit.pos, h);
    return d > 1 && d <= tuning.travel && ready(unit, later) && isPlayableCell(h) && D.isSand(h);
  }
  function tiles(unit) {
    if (!ready(unit) || unit.remainingAP <= 0) return [];
    return allCells().filter((h) => hop(unit, h) && !unitAt(h) && movementCost(unit, h) <= unit.remainingAP);
  }

  const previousLegalMoves = legalMoves;
  legalMoves = function (unit) {
    const base = previousLegalMoves.apply(this, arguments);
    if (!ready(unit) || (typeof canActWith === "function" && canActWith(unit))) return base;
    return base.concat(tiles(unit).filter((h) => !base.some((b) => sameHex(b, h))));
  };
  const previousMoveUnit = moveUnit;
  moveUnit = function (unit, dest) {
    const under = hop(unit, dest), from = unit?.pos ? { ...unit.pos } : null;
    const result = previousMoveUnit.apply(this, arguments); // throws if it isn't a legal move
    if (under) {
      unit.tunnelV201 = turnNow();
      log(`Tunnel: ${unit.name} went under the Sand from (${from.q},${from.r}) and came up at (${dest.q},${dest.r}).`);
    }
    return result;
  };

  window.CornTunnel = { version: VERSION, tuning, ready, hop, tiles };
})();
