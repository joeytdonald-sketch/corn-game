// v0.144 Leader's Presence (playtest: "reason to get Leaders out and not bunker
// down"; "aim for a 20 minute game").
//
// At the start of your turn, after Mana refill and Mana Wells, gain +1 Mana if
// your Leader stands in the Heartland: any tile within 2 hexes of the board's
// middle tile. The Heartland is outlined on the board. The Playtest Bot walks
// its Leader towards it when the Leader is healthy and not under threat.
(function () {
  "use strict";

  const VERSION = "0.149.1";
  const tuning = { radius: 2, mana: 1 }; // v0.146.4: radius 3 -> 2
  const CENTRE = { q: 0, r: 0 };

  // v0.149.1: Match Setup has a Heartland tickbox; unticked turns the whole
  // rule off for that match (no bonus, no outline, the bot stays put) so it can
  // be tested in isolation. Kept in the match state so online seats agree.
  const enabled = () => !(typeof state !== "undefined" && state?.heartlandOff);
  function inHeartland(pos) {
    return enabled() && !!pos && distance(pos, CENTRE) <= tuning.radius;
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
      // v0.150.2: base Mana stops at 8; Wells and the Heartland add on top, up to 11 a turn.
      if (player && player.manaCurrent > 11) player.manaCurrent = 11;
    } catch (error) { console.warn("leader-presence: bonus failed", error); }
    return result;
  };

  // ---- the bot -------------------------------------------------------------------
  // Runs where the bot already considers moving its Leader. If it doesn't need
  // to retreat, a healthy, safe Leader takes one step closer to the Heartland.
  const previousRetreat = v060TryLeaderRetreat;
  v060TryLeaderRetreat = function () {
    if (previousRetreat.apply(this, arguments)) return true;
    if (!enabled()) return false;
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
  // v0.146.4: a glowing gold border round the whole Heartland plus a soft tint,
  // drawn in the hexes' own group so it lines up with the board.
  const SVGNS = "http://www.w3.org/2000/svg";
  function parsePoints(hex) {
    return (hex.getAttribute("points") || "").trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
  }
  function outlineHeartland() {
    const svg = document.getElementById("boardSvg");
    if (!svg || typeof allCells !== "function") return;
    const cells = allCells();
    const hexes = [...svg.querySelectorAll("polygon.hex")];
    if (!hexes.length || hexes.length !== cells.length) return;
    const group = hexes[0].parentNode;
    const info = hexes.map((hex, i) => {
      const pts = parsePoints(hex);
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
      const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const on = inHeartland(cells[i]);
      hex.classList.toggle("heartland", on);
      return { hex, pts, cx, cy, on };
    });
    const sig = info.map((x) => (x.on ? 1 : 0)).join("") + "|" + hexes[0].getAttribute("points");
    let tint = group.querySelector(":scope > g.heartland-tint");
    let edge = group.querySelector(":scope > g.heartland-edge");
    if (tint && edge && tint.dataset.sig === sig) {
      // Re-append so the border stays on top after a redraw.
      if (group.lastElementChild !== edge) group.appendChild(edge);
      // v0.187.0: the hexes (and so this tint) are kept between redraws now; keep the tint where a
      // new one goes, straight after the last hex, below the tile layer drawn after it.
      let at = hexes[hexes.length - 1].nextSibling;
      while (at && at.nodeType === 1 && at.classList?.contains("vp-bevel")) at = at.nextSibling;
      if (at !== tint) group.insertBefore(tint, at);
      return;
    }
    tint?.remove(); edge?.remove();
    tint = document.createElementNS(SVGNS, "g"); tint.setAttribute("class", "heartland-tint"); tint.dataset.sig = sig;
    edge = document.createElementNS(SVGNS, "g"); edge.setAttribute("class", "heartland-edge");
    const size = info[0] ? Math.hypot(info[0].pts[0][0] - info[0].cx, info[0].pts[0][1] - info[0].cy) : 36;
    for (const x of info) {
      if (!x.on) continue;
      const poly = document.createElementNS(SVGNS, "polygon");
      poly.setAttribute("points", x.hex.getAttribute("points"));
      tint.appendChild(poly);
      for (let i = 0; i < x.pts.length; i++) {
        const a = x.pts[i], b = x.pts[(i + 1) % x.pts.length];
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const nx = x.cx + 2 * (mx - x.cx), ny = x.cy + 2 * (my - x.cy);
        const nb = info.find((o) => Math.hypot(o.cx - nx, o.cy - ny) < size * 0.5);
        if (nb && nb.on) continue;
        const line = document.createElementNS(SVGNS, "line");
        line.setAttribute("x1", a[0]); line.setAttribute("y1", a[1]);
        line.setAttribute("x2", b[0]); line.setAttribute("y2", b[1]);
        edge.appendChild(line);
      }
    }
    const lastHex = hexes[hexes.length - 1];
    let after = lastHex.nextSibling;
    while (after && after.nodeType === 1 && after.classList?.contains("vp-bevel")) after = after.nextSibling;
    group.insertBefore(tint, after);
    group.appendChild(edge);
  }
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { outlineHeartland(); } catch (error) { console.warn("leader-presence: outline failed", error); }
    return result;
  };
  const style = document.createElement("style");
  style.textContent = `
    #boardSvg g.heartland-tint polygon { fill: rgba(255, 196, 60, .13); stroke: none; pointer-events: none; }
    #boardSvg g.heartland-edge { pointer-events: none; }
    #boardSvg g.heartland-edge line { stroke: #ffd66b; stroke-width: 4px; stroke-linecap: round;
      filter: drop-shadow(0 0 4px rgba(255, 200, 70, .95)); animation: heartlandGlow 2.4s ease-in-out infinite; }
    @keyframes heartlandGlow { 0%, 100% { stroke-opacity: .7; } 50% { stroke-opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { #boardSvg g.heartland-edge line { animation: none; } }
  `;
  document.head.appendChild(style);

  try {
    window.CornTileLanguage?.defineEffect?.({
      id: "heartland",
      at: (h) => inHeartland(h),
      row: () => `<div class="tl-row" style="border-left:3px solid #ffd66b;padding-left:6px"><b style="color:#ffd66b">👑 Heartland</b>: if your Leader starts your turn on a Heartland tile (within ${tuning.radius} of the middle), gain +${tuning.mana} Mana.</div>`,
    });
  } catch (error) { console.warn("leader-presence: tile row failed", error); }

  if (window.STATUS_RULES && typeof window.STATUS_RULES === "object") {
    window.STATUS_RULES.LeadersPresence = "Leader's Presence: at the start of your turn, gain +1 Mana if your Leader is in the Heartland (the gold-bordered tiles within 2 hexes of the middle).";
  }

  // ---- setup: the Heartland tickbox -------------------------------------------------
  function installSetupBox() {
    if (document.getElementById("setupHeartland")) return;
    const anchor = document.getElementById("setupNewTiles")?.closest("label") || document.getElementById("setupIncludeFlood")?.closest("label");
    if (!anchor) return;
    const label = document.createElement("label");
    label.className = "checkbox-line";
    label.title = "Untick to play without the Heartland: no +1 Mana for a Leader near the middle, no gold outline, and the bot won't walk its Leader there.";
    label.innerHTML = '<input type="checkbox" id="setupHeartland" checked /> Heartland (Leader near the middle: +1 Mana)';
    anchor.after(label);
  }
  if (typeof readSetupConfig === "function") {
    const previousRead = readSetupConfig;
    readSetupConfig = function () {
      const config = previousRead.apply(this, arguments);
      const box = document.getElementById("setupHeartland");
      config.heartland = box ? !!box.checked : true;
      return config;
    };
  }
  if (typeof startConfiguredMatch === "function") {
    const previousStart = startConfiguredMatch;
    startConfiguredMatch = function (config) {
      const result = previousStart.apply(this, arguments);
      if (state) {
        state.heartlandOff = config?.heartland === false;
        if (state.heartlandOff) log("Heartland is off for this match (no Leader's Presence Mana).");
        try { render(); } catch (error) { /* drawing is off during simulations */ }
      }
      return result;
    };
  }
  installSetupBox();
  setTimeout(installSetupBox, 0);
  document.addEventListener("DOMContentLoaded", installSetupBox);

  window.CornLeaderPresence = { version: VERSION, tuning, inHeartland, enabled };
})();
