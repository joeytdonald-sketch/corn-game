// v0.144 Leader's Presence (playtest: "reason to get Leaders out and not bunker
// down"; "aim for a 20 minute game").
//
// At the start of your turn, after Mana refill and Mana Wells, gain +1 Mana if
// your Leader stands in the Heartland: any tile within 3 hexes of the board's
// middle tile. The Heartland is outlined on the board. The Playtest Bot walks
// its Leader towards it when the Leader is healthy and not under threat.
(function () {
  "use strict";

  const VERSION = "0.144.0";
  const tuning = { radius: 3, mana: 1 };
  const CENTRE = { q: 0, r: 0 };

  function inHeartland(pos) {
    return !!pos && distance(pos, CENTRE) <= tuning.radius;
  }
  function leaderOf(owner) {
    return state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader") || null;
  }

  // ---- the rule ------------------------------------------------------------------
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    try {
      const player = state?.players?.[playerId];
      const leader = player && !state.winner ? leaderOf(playerId) : null;
      player && (player.presenceBonusThisTurn = 0);
      if (leader && inHeartland(leader.pos)) {
        player.manaCurrent += tuning.mana;
        player.presenceBonusThisTurn = tuning.mana;
        log(`${playerId} gains +${tuning.mana} Mana from Leader's Presence (${leader.name} is in the Heartland).`);
      }
    } catch (error) { console.warn("leader-presence: bonus failed", error); }
    return result;
  };

  // ---- the bot -------------------------------------------------------------------
  // Runs where the bot already considers moving its Leader. If it doesn't need
  // to retreat, a healthy, safe Leader takes one step closer to the Heartland.
  const previousRetreat = v060TryLeaderRetreat;
  v060TryLeaderRetreat = function () {
    if (previousRetreat.apply(this, arguments)) return true;
    const owner = state.activePlayer;
    const leader = leaderOf(owner);
    if (!leader || leader.remainingAP <= 0 || leader.statuses?.Stun || leader.statuses?.Root) return false;
    if (inHeartland(leader.pos)) return false;
    if (typeof v060LeaderIsLowHealth === "function" && v060LeaderIsLowHealth(leader)) return false;
    if (typeof v060LeaderDanger === "function" && v060LeaderDanger(leader) > 20) return false;
    try {
      selectUnit(leader.id);
      const here = distance(leader.pos, CENTRE);
      const flames = (h) => (typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(h, owner) : 0);
      const ranked = [...(legalCache.moves || [])]
        .map((h) => ({ h, d: distance(h, CENTRE), now: typeof v060ImmediateThreatScore === "function" ? v060ImmediateThreatScore(h, owner) : 0, later: flames(h) }))
        .filter((x) => x.d < here && x.now === 0 && x.later <= 20)
        .sort((a, b) => a.d - b.d || a.later - b.later);
      if (!ranked.length) { v058ResetSelectionIfNeeded?.(); return false; }
      onHexClick(ranked[0].h);
      v058BotLog?.(`${leader.name} advances towards the Heartland.`);
      return true;
    } catch (error) {
      v058BotLog?.(`could not advance leader: ${error.message}`);
      if (typeof v058ResetSelectionIfNeeded === "function") v058ResetSelectionIfNeeded();
    }
    return false;
  };

  // ---- the board -----------------------------------------------------------------
  function outlineHeartland() {
    const svg = document.getElementById("boardSvg");
    if (!svg || typeof allCells !== "function") return;
    const cells = allCells();
    const hexes = svg.querySelectorAll("polygon.hex");
    if (hexes.length !== cells.length) return;
    hexes.forEach((hex, i) => {
      const on = inHeartland(cells[i]);
      hex.classList.toggle("heartland", on);
      if (on && !hex.querySelector("title")) {
        const t = document.createElementNS("http://www.w3.org/2000/svg", "title");
        t.textContent = "Heartland: if your Leader starts your turn here, gain +1 Mana (Leader's Presence).";
        hex.appendChild(t);
      }
    });
  }
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { outlineHeartland(); } catch (error) { console.warn("leader-presence: outline failed", error); }
    return result;
  };
  const style = document.createElement("style");
  style.textContent = `#boardSvg polygon.hex.heartland { stroke: rgba(255, 214, 102, .75) !important; stroke-width: 2px !important; }`;
  document.head.appendChild(style);

  if (window.STATUS_RULES && typeof window.STATUS_RULES === "object") {
    window.STATUS_RULES.LeadersPresence = "Leader's Presence: at the start of your turn, gain +1 Mana if your Leader is in the Heartland (the gold-edged tiles within 3 hexes of the middle).";
  }

  window.CornLeaderPresence = { version: VERSION, tuning, inHeartland };
})();
