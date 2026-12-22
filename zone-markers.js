// v0.126 — Clearer player starting zones.
//
// Each player's zone is the only place (besides an allied Encampment) where
// they can play Units, but on the board it was only a dashed hex outline.
// This draws each zone in its seat colour with a solid border round the whole
// zone, a Unit marker on its empty tiles, and a "Units only" label. When the
// active player picks a Unit card their zone lights up (v0.134: otherwise it is
// only a faint tint and a thin border); when they pick a
// Spell or Artifact the zones fade, since those are not played there.
(function () {
  "use strict";

  const VERSION = "0.134.0";
  const NS = "http://www.w3.org/2000/svg";
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];

  function installStyles() {
    if (document.getElementById("zmStyles")) return;
    const style = document.createElement("style");
    style.id = "zmStyles";
    style.textContent = `
      #zmLayer, #zmLayer * { pointer-events: none; }
      #zmLayer .zm-fill { fill: var(--zc); fill-opacity: .06; stroke: none; }
      #zmLayer .zm-edge { fill: none; stroke: var(--zc); stroke-width: 2.5; stroke-linecap: round; stroke-opacity: .55; }
      #zmLayer .zm-edge-glow { display: none; fill: none; stroke: var(--zc); stroke-width: 13; stroke-linecap: round; stroke-opacity: .22; }
      #zmLayer .zm-pawn { display: none; fill: var(--zc); fill-opacity: .55; stroke: rgba(0,0,0,.55); stroke-width: 1; }
      #zmLayer .zm-tag rect { fill: rgba(14, 11, 7, .9); stroke: var(--zc); stroke-width: 2; }
      #zmLayer .zm-tag text { fill: #f6e8c6; font: 800 11px system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; }
      #zmLayer .zm-tag text .zm-seat { fill: var(--zc); }
      #zmLayer .zm-zone.dim { opacity: .35; }
      #zmLayer .zm-zone.quiet .zm-fill { fill-opacity: .07; }
      #zmLayer .zm-zone.quiet .zm-pawn { display: none; }
      #zmLayer .zm-zone.quiet .zm-edge { stroke-width: 3; stroke-opacity: .7; }
      #zmLayer .zm-zone.quiet .zm-edge-glow { display: none; }
      #zmLayer .zm-zone.hot .zm-fill { fill-opacity: .34; animation: zm-pulse 1.3s ease-in-out infinite; }
      #zmLayer .zm-zone.hot .zm-edge { stroke-width: 5; stroke-opacity: .95; }
      #zmLayer .zm-zone.hot .zm-edge-glow { display: inline; stroke-opacity: .5; }
      #zmLayer .zm-zone.hot .zm-pawn { display: inline; fill-opacity: .9; }
      @keyframes zm-pulse { 50% { fill-opacity: .14; } }
      /* The old dashed hex outline is replaced by the zone border. */
      #boardSvg .hex.zone-p1, #boardSvg .hex.zone-p2, #boardSvg .hex.zone-p3, #boardSvg .hex.zone-p4 { stroke-dasharray: none; stroke-width: 1.2; }
    `;
    document.head.appendChild(style);
  }

  const el = (name, attrs) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    return node;
  };

  function seats() {
    return SEATS.filter((seat) => state?.players?.[seat]);
  }

  function corners(center) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push({ x: center.x + HEX_SIZE * Math.cos(angle), y: center.y + HEX_SIZE * Math.sin(angle) });
    }
    return pts;
  }

  // What the active player has picked from their hand, if anything.
  function pickedCardType() {
    try {
      if (mode !== "card" || selectedCardIndex == null) return null;
      const cardId = state.players[state.activePlayer]?.hand?.[selectedCardIndex];
      return (window.CARD_DB && CARD_DB[cardId]?.type) || null;
    } catch (error) {
      return null;
    }
  }

  // The board can be turned (portrait/landscape), so markers and labels are
  // turned back by the same angle to stay upright on screen.
  let boardAngle = 0;
  function readBoardAngle(layerParent) {
    let angle = 0;
    for (let node = layerParent; node && node.tagName && node.id !== "boardSvg"; node = node.parentNode) {
      const m = /rotate\(\s*(-?[\d.]+)/.exec(node.getAttribute?.("transform") || "");
      if (m) angle += Number(m[1]);
    }
    return angle;
  }

  function pawn(cx, cy) {
    // A small helmeted figure: head and shoulders, drawn as paths so no font is needed.
    const s = HEX_SIZE / 36;
    return el("path", {
      class: "zm-pawn",
      transform: `rotate(${-boardAngle} ${cx} ${cy})`,
      d: `M ${cx} ${cy - 13 * s} a ${6 * s} ${6 * s} 0 1 1 -0.01 0 Z
          M ${cx - 11 * s} ${cy + 12 * s} q 0 ${-14 * s} ${11 * s} ${-14 * s} q ${11 * s} 0 ${11 * s} ${14 * s} Z`
    });
  }

  function drawZone(layer, seat, picked) {
    const cells = allCells().filter((h) => isPlayerZone(h, seat));
    if (!cells.length) return;
    const group = el("g", { class: "zm-zone", style: `--zc:${SEAT_COLORS[seat]}` });
    const mine = seat === state.activePlayer;
    if (picked === "Unit" && mine) group.classList.add("hot");
    else if (picked && picked !== "Unit") group.classList.add("dim");
    // Moving or targeting: the zone steps back so nothing hides the highlights.
    else if (busy()) group.classList.add("quiet");
    const open = highlighted();

    // Border: hex edges that only one zone tile uses.
    const edges = new Map();
    const round = (p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
    let sx = 0;
    let sy = 0;
    for (const h of cells) {
      const center = axialToPixel(h);
      sx += center.x;
      sy += center.y;
      // Never tint over a tile the player can move to, place on or target.
      if (!open.has(`${h.q},${h.r}`)) group.appendChild(el("polygon", { class: "zm-fill", points: hexPoints(center) }));
      const pts = corners(center);
      for (let i = 0; i < 6; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 6];
        const k = [round(a), round(b)].sort().join("|");
        const entry = edges.get(k);
        if (entry) entry.count++;
        else edges.set(k, { a, b, count: 1 });
      }
      const occupied = (state.units || []).some((u) => u.alive && sameHex(u.pos, h));
      if (!occupied && !open.has(`${h.q},${h.r}`) && (typeof terrainAt !== "function" || terrainClass(terrainAt(h)) !== "mountain")) {
        group.appendChild(pawn(center.x, center.y + 2));
      }
    }
    const border = [...edges.values()].filter((e) => e.count === 1).map((e) => `M${e.a.x},${e.a.y}L${e.b.x},${e.b.y}`).join("");
    group.appendChild(el("path", { class: "zm-edge-glow", d: border }));
    group.appendChild(el("path", { class: "zm-edge", d: border }));

    // The "Units only" tag shows only while placing a Unit: it sits over
    // board tiles, and at other times it hid where units could move.
    if (!group.classList.contains("hot")) { layer.appendChild(group); return; }
    // Label just above the zone as seen on screen (zones sit at the board's
    // outer edge, so "outward" would be off the board).
    const cx = sx / cells.length;
    const cy = sy / cells.length;
    const rad = (-boardAngle * Math.PI) / 180;
    const dx = Math.sin(rad); // screen-up (0,-1) turned into board units
    const dy = -Math.cos(rad);
    const reach = Math.max(...cells.map((h) => {
      const c = axialToPixel(h);
      return (c.x - cx) * dx + (c.y - cy) * dy;
    }));
    const lx = cx + dx * (reach + HEX_SIZE * 1.25);
    const ly = cy + dy * (reach + HEX_SIZE * 1.25);
    const tag = el("g", { class: "zm-tag", transform: `rotate(${-boardAngle} ${lx} ${ly})` });
    const text = el("text", { x: lx, y: ly + 4, "text-anchor": "middle" });
    const seatSpan = el("tspan", { class: "zm-seat" });
    seatSpan.textContent = `${seat} zone`;
    const rest = el("tspan");
    rest.textContent = " · Units only";
    text.append(seatSpan, rest);
    const width = 150;
    tag.appendChild(el("rect", { x: lx - width / 2, y: ly - 11, width, height: 22, rx: 11 }));
    tag.appendChild(text);
    group.appendChild(tag);
    layer.appendChild(group);
  }

  // Tiles the game is highlighting as choices right now.
  function highlighted() {
    const keys = new Set();
    try {
      const cache = legalCache || {};
      for (const list of [cache.moves, cache.spawns, cache.spellTileTargets]) {
        for (const h of list || []) keys.add(`${h.q},${h.r}`);
      }
      for (const list of [cache.attacks, cache.cardTargets, cache.cardSources, cache.absorbTargets]) {
        for (const u of list || []) if (u?.pos) keys.add(`${u.pos.q},${u.pos.r}`);
      }
    } catch (error) { /* no selection */ }
    return keys;
  }

  function busy() {
    try { return selectedUnitId != null || ["spell_source", "spell_target", "absorb_target"].includes(mode); } catch (error) { return false; }
  }

  function decorate() {
    try {
      const board = document.getElementById("boardSvg");
      if (!board || !state?.players || typeof allCells !== "function") return;
      installStyles();
      board.querySelector("#zmLayer")?.remove();
      const layer = el("g", { id: "zmLayer" });
      // Above the tiles, below units, buildings and highlights drawn after them.
      const hexes = board.querySelectorAll("polygon.hex");
      let anchor = hexes[hexes.length - 1];
      while (anchor?.nextElementSibling && anchor.nextElementSibling.tagName === "text") anchor = anchor.nextElementSibling;
      if (anchor) anchor.after(layer);
      else board.appendChild(layer);
      const draw = () => {
        boardAngle = readBoardAngle(layer.parentNode);
        layer.replaceChildren();
        const picked = pickedCardType();
        for (const seat of seats()) drawZone(layer, seat, picked);
        return boardAngle;
      };
      const drawnAt = draw();
      // The board is turned by moving its contents into a rotated group after
      // drawing; once that has happened, redraw so labels face the right way.
      queueMicrotask(() => { if (layer.isConnected && readBoardAngle(layer.parentNode) !== drawnAt) draw(); });
    } catch (error) {
      console.warn("Zone markers:", error);
    }
  }

  if (typeof renderBoard === "function" && !renderBoard.__zmWrapped) {
    const previous = renderBoard;
    renderBoard = function () {
      const result = previous.apply(this, arguments);
      decorate();
      return result;
    };
    renderBoard.__zmWrapped = true;
  }
  window.CornZoneMarkers = { version: VERSION, refresh: decorate };
})();
