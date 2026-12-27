// v0.116 visual pass, built in code (CSS + SVG), on top of the existing art.
//
// 1. Hand cards get a real card frame: faction-coloured border and tint, a
//    hex cost gem matching the mana pips, a name banner, a type badge, attack
//    and health badges for units, and a short rules line for spells and
//    artifacts. Cards size themselves to the hand row, so they are never cut
//    off at shorter window heights.
// 2. Board tiles get depth: a light-from-above bevel and a terrain-coloured
//    inner rim (water's rim flows slowly). Both sit over the tile art and
//    ignore the mouse, so highlights, hover and clicks work as before.
(function () {
  "use strict";

  const VERSION = "0.116.0";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const FACTIONS = { Humanum: "humanum", Nereids: "nereids", Elphin: "elphin", Daemons: "daemons", Sylphs: "sylphs", Duneborn: "duneborn", Dwarves: "dwarves" };
  const TYPE_ICONS = { Unit: "⚔", Spell: "✦", Artifact: "⛨" };
  const TERRAINS = ["plains", "forest", "water", "flood", "mountain"];
  const RIM_SCALE = 0.86;

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function installStyles() {
    if (byId("vpStyles")) return;
    const style = document.createElement("style");
    style.id = "vpStyles";
    style.textContent = `
      :root {
        --vp-humanum: #e0b75c; --vp-humanum-deep: #5a4216;
        --vp-nereids: #48c1d2; --vp-nereids-deep: #123f4a;
        --vp-elphin: #79c76b;  --vp-elphin-deep: #1f4a22;
        --vp-daemons: #ff7a3c; --vp-daemons-deep: #4a140a;
        --vp-neutral: #b9b2a2; --vp-neutral-deep: #3b382f;
      }

      /* ---------- hand cards ---------- */
      #hand .traditional-hand.vp-row { align-items: flex-start; padding-top: 2px; }
      /* Mana now shows as pips in the title bar; the old text strip only took height from the cards. */
      #hand.vp-hand .hand-status-strip { display: none !important; }
      #hand .v062-hand-card.vp-card {
        --vp-c: var(--vp-neutral); --vp-d: var(--vp-neutral-deep);
        position: relative; flex: 0 0 auto;
        padding: 0; overflow: hidden; border-radius: 9px;
        border: 2px solid var(--vp-c);
        background: linear-gradient(170deg, color-mix(in srgb, var(--vp-d) 85%, #000) 0%, #0d0c09 70%);
        box-shadow: 0 0 0 1px rgba(0,0,0,.65), inset 0 0 0 1px rgba(255,255,255,.08), 0 6px 14px rgba(0,0,0,.45);
        display: flex; flex-direction: column; text-align: left;
        transition: transform .14s ease, box-shadow .14s ease, filter .14s ease;
      }
      /* An older layout layer pins card height with !important; size to the row instead. */
      body #cg77Hand #hand .v062-hand-card.vp-card, body #hand .v062-hand-card.vp-card {
        flex: 0 0 auto !important;
        width: max(calc(var(--vp-card-h, 150px) * 0.7), 88px) !important; min-width: 0 !important; max-width: none !important;
        height: var(--vp-card-h, 150px) !important; min-height: 0 !important; max-height: none !important;
      }
      body #cg77Hand #hand .vp-card .hand-card-image, body #hand .vp-card .hand-card-image {
        height: 56% !important; flex: 0 0 56% !important; min-height: 0 !important; max-height: none !important;
      }
      body #cg77Hand #hand .vp-row.vp-compact .vp-card .hand-card-image, body #hand .vp-row.vp-compact .vp-card .hand-card-image {
        height: 60% !important; flex-basis: 60% !important;
      }
      body #cg77Hand #hand .vp-card .hand-card-name, body #hand .vp-card .hand-card-name { display: block !important; }
      #hand .vp-card.vp-f-humanum { --vp-c: var(--vp-humanum); --vp-d: var(--vp-humanum-deep); }
      #hand .vp-card.vp-f-nereids { --vp-c: var(--vp-nereids); --vp-d: var(--vp-nereids-deep); }
      #hand .vp-card.vp-f-elphin  { --vp-c: var(--vp-elphin);  --vp-d: var(--vp-elphin-deep); }
      #hand .vp-card.vp-f-daemons { --vp-c: var(--vp-daemons); --vp-d: var(--vp-daemons-deep); }
      #hand .vp-card.vp-f-sylphs  { --vp-c: #b9a8ff; --vp-d: #2a2458; }

      #hand .vp-card .hand-card-image {
        display: block; width: 100%; height: 56%; flex: 0 0 56%; object-fit: cover;
        border-bottom: 1px solid color-mix(in srgb, var(--vp-c) 70%, #000);
        -webkit-mask-image: linear-gradient(#000 78%, rgba(0,0,0,.55));
                mask-image: linear-gradient(#000 78%, rgba(0,0,0,.55));
      }
      #hand .vp-card .hand-card-cost {
        position: absolute; z-index: 3; left: 3px; top: 3px; width: 24px; height: 27px;
        display: grid; place-items: center; margin: 0; padding: 0; border: 0; border-radius: 0;
        clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
        background: radial-gradient(circle at 35% 30%, #fff2b8 0 12%, #f0c64c 40%, #9a6a12 100%);
        color: #201503; font: 800 13px/1 Georgia, serif; text-shadow: 0 1px 0 rgba(255,255,255,.45);
        box-shadow: none;
      }
      #hand .vp-card .hand-card-name {
        display: block; position: relative; z-index: 2; margin: -10px 4px 0; padding: 2px 5px 3px;
        border-radius: 4px; border: 1px solid color-mix(in srgb, var(--vp-c) 75%, #000);
        background: linear-gradient(180deg, color-mix(in srgb, var(--vp-d) 70%, #222) 0%, #120f0a 100%);
        color: #f6ecd2; font: 700 10.5px/1.15 Georgia, serif; letter-spacing: .01em;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
        box-shadow: 0 2px 4px rgba(0,0,0,.5);
      }
      #hand .vp-card .hand-card-type, #hand .vp-card .hand-card-state { display: none; }
      #hand .vp-card .vp-type {
        position: absolute; z-index: 3; right: 4px; top: 4px; width: 19px; height: 19px;
        display: grid; place-items: center; border-radius: 50%;
        background: rgba(10,9,6,.82); border: 1px solid var(--vp-c); color: var(--vp-c);
        font-size: 11px; line-height: 1;
      }
      #hand .vp-card .vp-rules {
        display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
        margin: 3px 6px 0; color: #d8ccb0; font: 500 9px/1.25 system-ui, sans-serif; text-align: center;
      }
      #hand .vp-card.vp-t-unit .vp-rules { -webkit-line-clamp: 1; color: var(--vp-c); font-weight: 650; }
      #hand .vp-card .vp-stats {
        position: absolute; left: 3px; right: 3px; bottom: 3px; z-index: 3;
        display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none;
      }
      #hand .vp-card .vp-stat {
        min-width: 21px; height: 21px; padding: 0 3px; display: grid; place-items: center;
        font: 800 12px/1 Georgia, serif; color: #fff; text-shadow: 0 1px 1px #000;
        border: 1px solid rgba(0,0,0,.7); box-shadow: 0 1px 3px rgba(0,0,0,.6);
      }
      #hand .vp-card .vp-atk {
        border-radius: 4px 4px 4px 11px;
        background: radial-gradient(circle at 35% 30%, #ffb36b, #c4561b 60%, #6e2608);
      }
      #hand .vp-card .vp-hp {
        border-radius: 4px 4px 11px 4px;
        background: radial-gradient(circle at 35% 30%, #ff8b8b, #b71f2a 60%, #5d0b12);
      }
      #hand .vp-card .vp-reach {
        align-self: center; padding: 1px 5px; border-radius: 8px; background: rgba(10,9,6,.8);
        color: #cfc4a8; font: 600 8.5px/1.3 system-ui, sans-serif; border: 1px solid rgba(255,255,255,.12);
      }

      #hand .vp-card:not(.unaffordable):hover { transform: translateY(-3px); box-shadow: 0 0 0 1px rgba(0,0,0,.6), 0 0 14px color-mix(in srgb, var(--vp-c) 55%, transparent), 0 10px 18px rgba(0,0,0,.5); }
      #hand .vp-card:not(.unaffordable) { box-shadow: 0 0 0 1px rgba(0,0,0,.65), 0 0 9px color-mix(in srgb, var(--vp-c) 38%, transparent), 0 6px 14px rgba(0,0,0,.45); }
      #hand .vp-card.selected {
        transform: translateY(-4px);
        border-color: #fff4c9;
        box-shadow: 0 0 0 2px var(--vp-c), 0 0 20px color-mix(in srgb, var(--vp-c) 75%, transparent), 0 10px 18px rgba(0,0,0,.5);
      }
      /* Short windows: drop the rules line and tighten the badges. */
      #hand .vp-row.vp-compact .vp-card .vp-rules { display: none; }
      #hand .vp-row.vp-compact .vp-card .hand-card-image { height: 62%; flex-basis: 62%; }
      /* Names may wrap to two lines; the stat badges move up onto the art's corners. */
      #hand .vp-row.vp-compact .vp-card .hand-card-name {
        font-size: 9.5px; line-height: 1.12; margin: -6px 3px 0; padding: 2px 3px;
        white-space: normal; display: -webkit-box !important; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
      }
      #hand .vp-row.vp-compact .vp-card .vp-stats { bottom: auto; top: calc(60% - 25px); }
      #hand .vp-row.vp-compact .vp-card .hand-card-image { min-height: 0; }
      #hand .vp-row.vp-compact .vp-card .vp-stat { min-width: 18px; height: 18px; font-size: 11px; }
      #hand .vp-row.vp-compact .vp-card .vp-reach { display: none; }
      #hand .vp-card.unaffordable { filter: saturate(.45) brightness(.72); }
      #hand .vp-card.unaffordable .hand-card-cost {
        background: radial-gradient(circle at 35% 30%, #ffd0c8 0 12%, #e0604f 45%, #6d160d 100%);
        color: #fff; text-shadow: 0 1px 1px #000;
      }

      /* ---------- board tiles ---------- */
      #boardSvg .vp-bevel, #boardSvg .vp-rim { pointer-events: none; }
      #boardSvg .vp-bevel { fill: url(#vpTileBevel); stroke: none; }
      #boardSvg .vp-rim { fill: none; stroke-width: 1.4; stroke-linejoin: round; opacity: .75; }
      #boardSvg .vp-rim.plains   { stroke: #f3d98c; opacity: .45; }
      #boardSvg .vp-rim.forest   { stroke: #8fe07a; opacity: .55; }
      #boardSvg .vp-rim.mountain { stroke: #e4e2da; opacity: .5; stroke-width: 1.8; }
      #boardSvg .vp-rim.water, #boardSvg .vp-rim.flood {
        stroke: #8be6ff; opacity: .7; stroke-dasharray: 7 5; animation: vp-flow 4s linear infinite;
      }
      #boardSvg .vp-bevel.mountain { fill: url(#vpTileBevelHigh); }
      #boardSvg .vp-bevel.water, #boardSvg .vp-bevel.flood { fill: url(#vpTileBevelWater); }
      @keyframes vp-flow { to { stroke-dashoffset: -24; } }
      @media (prefers-reduced-motion: reduce) { #boardSvg .vp-rim { animation: none; } }
    `;
    document.head.appendChild(style);
  }

  // ---------- hand cards ----------

  function cardReach(card) {
    const parts = [];
    if (card.move != null) parts.push(`Mv ${card.move}`);
    if (card.range != null && card.range > 1) parts.push(`Rg ${card.range}`);
    return parts.join(" · ");
  }

  function rulesLine(card) {
    if (card.type === "Unit") {
      const names = Object.keys(card.keywords || {}).map((key) => {
        const value = card.keywords[key];
        const label = key.replace(/([a-z])([A-Z])/g, "$1 $2");
        return value > 1 && !/Ranged/.test(key) ? `${label} ${value}` : label;
      }).filter((label) => !/^Ranged/.test(label));
      return names.join(" · ");
    }
    return String(card.text || "").replace(/\s+/g, " ").trim();
  }

  // v0.179.1: measuring here forced a full page layout in the middle of every
  // redraw. The fitted height only changes when the window or layout does, so a
  // redraw reuses the last height at once and re-measures on the next frame.
  let fittedHeight = 0;
  let fitQueued = false;
  function applyCardHeight(row, height) {
    const value = `${height}px`;
    if (row.style.getPropertyValue("--vp-card-h") !== value) row.style.setProperty("--vp-card-h", value);
    row.classList.toggle("vp-compact", height < 128);
  }
  function scheduleFit(row) {
    if (fittedHeight) applyCardHeight(row, fittedHeight);
    else measureCardHeight(row);
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => {
      fitQueued = false;
      const current = byId("hand")?.querySelector(".traditional-hand");
      if (current) measureCardHeight(current);
    });
  }

  function measureCardHeight(row) {
    const rowTop = row.getBoundingClientRect().top;
    // Fit inside every ancestor that clips (the panel, its <details>, the
    // hand zone) and the window: the page doesn't scroll, and at some sizes
    // the panel runs past the window's bottom edge.
    // An ancestor may be slid out of view (the board-first layout tucks the
    // hand below the window until hovered), so measure as if it were slid in.
    let slide = 0;
    for (let node = row.parentElement; node && node !== document.body; node = node.parentElement) {
      const transform = getComputedStyle(node).transform;
      if (transform && transform !== "none") slide += new DOMMatrixReadOnly(transform).m42;
    }
    let limit = window.innerHeight + slide;
    for (let node = row.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowY !== "visible" || style.overflowX !== "visible") {
        limit = Math.min(limit, node.getBoundingClientRect().bottom);
      }
    }
    const available = Math.floor(limit - rowTop - 8);
    const height = Math.max(82, Math.min(196, available));
    fittedHeight = height;
    applyCardHeight(row, height);
  }

  function decorateHand() {
    const hand = byId("hand");
    if (!hand || typeof CARD_DB === "undefined") return;
    hand.classList.add("vp-hand");
    const row = hand.querySelector(".traditional-hand");
    if (row) {
      row.classList.add("vp-row");
      scheduleFit(row);
    }
    const player = state?.players?.[state.activePlayer];
    for (const button of hand.querySelectorAll(".v062-hand-card[data-hand-index]")) {
      const cardId = player?.hand?.[Number(button.dataset.handIndex)];
      const card = CARD_DB[cardId];
      if (!card) continue;
      if (button.dataset.vpCard === cardId) continue;
      button.dataset.vpCard = cardId;
      button.classList.add("vp-card", `vp-f-${FACTIONS[card.faction] || "neutral"}`, `vp-t-${String(card.type).toLowerCase()}`);
      // Thumbnails are crops of the full card render, with its name plate and
      // type ribbon baked in. The frame draws those itself, so show the clean art.
      const image = button.querySelector("img.hand-card-image");
      const artSrc = card.artOnlySrc || card.vanity?.art?.src;
      if (image && artSrc && !image.src.endsWith(artSrc)) {
        image.addEventListener("error", () => { if (image.dataset.vpFallback) image.src = image.dataset.vpFallback; }, { once: true });
        image.dataset.vpFallback = image.getAttribute("src");
        image.src = artSrc;
      }
      button.querySelectorAll(".vp-type, .vp-rules, .vp-stats").forEach((node) => node.remove());

      const type = document.createElement("span");
      type.className = "vp-type";
      type.textContent = TYPE_ICONS[card.type] || "•";
      type.title = card.type;
      button.appendChild(type);

      const rules = document.createElement("span");
      rules.className = "vp-rules";
      rules.textContent = rulesLine(card);
      button.appendChild(rules);

      if (card.type === "Unit") {
        const stats = document.createElement("span");
        stats.className = "vp-stats";
        stats.innerHTML = `<span class="vp-stat vp-atk" title="Attack">${escapeText(card.attack)}</span>` +
          `<span class="vp-reach">${escapeText(cardReach(card))}</span>` +
          `<span class="vp-stat vp-hp" title="Health">${escapeText(card.health)}</span>`;
        button.appendChild(stats);
      }
    }
  }

  // ---------- board tiles ----------

  function ensureTileDefs(svg) {
    let defs = svg.querySelector(":scope > defs");
    if (!defs) {
      defs = document.createElementNS(SVG_NS, "defs");
      svg.insertBefore(defs, svg.firstChild);
    }
    if (defs.querySelector("#vpTileBevel")) return;
    const gradient = (id, stops) => {
      const g = document.createElementNS(SVG_NS, "linearGradient");
      g.id = id;
      g.setAttribute("x1", "0");
      g.setAttribute("y1", "0");
      g.setAttribute("x2", "0.25");
      g.setAttribute("y2", "1");
      for (const [offset, color, opacity] of stops) {
        const stop = document.createElementNS(SVG_NS, "stop");
        stop.setAttribute("offset", offset);
        stop.setAttribute("stop-color", color);
        stop.setAttribute("stop-opacity", opacity);
        g.appendChild(stop);
      }
      defs.appendChild(g);
    };
    gradient("vpTileBevel", [["0", "#fff", ".20"], ["0.32", "#fff", ".04"], ["0.62", "#000", "0"], ["1", "#000", ".32"]]);
    gradient("vpTileBevelHigh", [["0", "#fff", ".30"], ["0.4", "#fff", ".06"], ["0.6", "#000", ".05"], ["1", "#000", ".45"]]);
    gradient("vpTileBevelWater", [["0", "#c8f6ff", ".22"], ["0.45", "#fff", "0"], ["1", "#001a2a", ".3"]]);
  }

  function scaledPoints(points, scale) {
    const pairs = points.trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
    if (pairs.some((pair) => pair.length !== 2 || pair.some(Number.isNaN))) return null;
    const cx = pairs.reduce((sum, [x]) => sum + x, 0) / pairs.length;
    const cy = pairs.reduce((sum, [, y]) => sum + y, 0) / pairs.length;
    return pairs.map(([x, y]) => `${(cx + (x - cx) * scale).toFixed(1)},${(cy + (y - cy) * scale).toFixed(1)}`).join(" ");
  }

  function decorateBoard() {
    const svg = byId("boardSvg");
    if (!svg) return;
    ensureTileDefs(svg);
    // v0.186.13 (speed): the tile layer (tile-language.js) hides every bevel and rim (Sand falls back to
    // "plains" here, which it hides too), and the hexes are new on every redraw, so this built 206
    // invisible shapes per redraw. Skip them while its stylesheet is in.
    if (document.getElementById("tileLanguageStyles")) {
      svg.querySelectorAll("polygon.vp-bevel, polygon.vp-rim").forEach((el) => el.remove());
      return;
    }
    for (const hex of svg.querySelectorAll("polygon.hex")) {
      const terrain = TERRAINS.find((name) => hex.classList.contains(name)) || "plains";
      const points = hex.getAttribute("points");
      if (!points) continue;
      // Other layers (e.g. the overlay's danger heat) also insert shapes right
      // after each hex, so keep a reference instead of trusting the next sibling.
      let bevel = hex.vpBevel;
      let rim = hex.vpRim;
      if (!bevel || !bevel.isConnected || !rim || !rim.isConnected) {
        bevel = document.createElementNS(SVG_NS, "polygon");
        rim = document.createElementNS(SVG_NS, "polygon");
        hex.after(bevel, rim);
        hex.vpBevel = bevel;
        hex.vpRim = rim;
      }
      if (bevel.dataset.vpKey === `${terrain}|${points}`) continue;
      bevel.dataset.vpKey = `${terrain}|${points}`;
      bevel.setAttribute("class", `vp-bevel ${terrain}`);
      bevel.setAttribute("points", points);
      rim.setAttribute("class", `vp-rim ${terrain}`);
      rim.setAttribute("points", scaledPoints(points, RIM_SCALE) || points);
    }
  }

  // ---------- hooks ----------

  function wrapGlobal(name, after) {
    const previous = window[name];
    if (typeof previous !== "function") return;
    const wrapped = function () {
      const result = previous.apply(this, arguments);
      try {
        after();
      } catch (error) {
        console.warn(`Visual pass ${name} decoration failed`, error);
      }
      return result;
    };
    // Function declarations and `let` bindings in game.js are global script
    // bindings; assign through the shared scope so callers see the wrapper.
    if (name === "renderHand") renderHand = wrapped;
    else if (name === "renderBoard") renderBoard = wrapped;
    else if (name === "render") render = wrapped;
  }

  function init() {
    installStyles();
    wrapGlobal("renderHand", decorateHand);
    wrapGlobal("renderBoard", decorateBoard);
    wrapGlobal("render", () => {
      decorateHand();
      decorateBoard();
    });
    window.addEventListener("resize", () => {
      const row = document.querySelector("#hand .traditional-hand");
      if (row) measureCardHeight(row);
    });
    document.addEventListener("toggle", (event) => {
      if (event.target.contains?.(byId("hand"))) decorateHand();
    }, true);
    window.CornVisualPass = { version: VERSION, decorateHand, decorateBoard };
    if (typeof state !== "undefined" && state?.players) {
      decorateHand();
      decorateBoard();
    }
  }

  init();
})();
