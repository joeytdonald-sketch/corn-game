// v0.129 — Tiles that say what they do, a tile panel, and keyword tooltips.
//
// Board
//   - Mountains stand up off the board as rock blocks with cliff sides and a
//     shaded peak, so they read as walls (impassable unless Flying).
//   - Flame tiles flicker and carry a damage badge ("2") with pips for the
//     rounds left before they burn out.
//   - Empty Water tiles say "+1 AP", Flood "0 AP extra", Mana Wells "+1 Mana".
// Tile panel
//   - Under the Card Preview (bottom left). Click a tile to see its terrain
//     rules and current state: flame (who lit it, damage, rounds left), Mana
//     Well holder, starting zone, who stands there, and what moving there costs
//     the selected unit. Shown only after a tile is clicked; closes with ×, Esc,
//     clicking the same tile again, or a new turn.
// Keywords
//   - Hovering any keyword (chips such as "Shield" or "Poison (1)", and keyword
//     names inside card text) shows its rules in a tooltip.
(function () {
  const VERSION = "0.129.1";
  const NS = "http://www.w3.org/2000/svg";
  const SEAT_COLORS = { P1: "#4f8cff", P2: "#e2574c", P3: "#3fbf6f", P4: "#e0a83a" };

  const TERRAIN_TEXT = {
    Plains: { icon: "▱", rule: "Open ground. Moving here costs 1 AP. No special rules." },
    Forest: { icon: "♣", rule: "Moving here costs 1 AP. A Forestwalk Unit (not a Leader) standing here is hidden: enemy Spells can't target it, and only adjacent enemies can attack it." },
    Water: { icon: "≈", rule: "Moving here costs 2 AP (+1 for Water); Waterwalk Units pay 1. Nereid abilities such as Absorb draw on Water." },
    Flood: { icon: "≋", rule: "Counts as Water but costs only 1 AP to enter. Puts out Flame. Absorb uses it up." },
    Mountain: { icon: "▲", rule: "Impassable: no Unit can enter or stand here unless it has Flying. Blocks movement paths." }
  };

  function el(tag, attrs = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const key = (h) => `${h.q},${h.r}`;

  function installStyles() {
    if (document.getElementById("tileLanguageStyles")) return;
    const style = document.createElement("style");
    style.id = "tileLanguageStyles";
    style.textContent = `
      #tlLayer { pointer-events: none; }
      #boardSvg .bp-emblem.mountain { display: none; }
      #tlLayer .tl-cliff { stroke: rgba(0, 0, 0, .55); stroke-width: .6; }
      #tlLayer .tl-top { stroke: rgba(255, 255, 255, .28); stroke-width: 1.2; }
      #tlLayer .tl-shadow { fill: rgba(0, 0, 0, .45); filter: blur(2px); }
      #tlLayer .tl-badge rect { stroke-width: 1; }
      #tlLayer .tl-badge text { font: 800 8.5px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; }
      #tlLayer .tl-badge.water rect { fill: rgba(10, 40, 80, .78); stroke: rgba(150, 205, 255, .7); }
      #tlLayer .tl-badge.water text { fill: #cfe7ff; }
      #tlLayer .tl-badge.flood rect { fill: rgba(10, 60, 90, .78); stroke: rgba(120, 230, 255, .7); }
      #tlLayer .tl-badge.flood text { fill: #c8f4ff; }
      #tlLayer .tl-badge.well rect { fill: rgba(60, 40, 5, .85); stroke: #f2c94c; }
      #tlLayer .tl-badge.well text { fill: #ffe39a; }
      #tlLayer .tl-badge.fire rect { fill: rgba(70, 10, 0, .9); stroke: #ff8a3d; stroke-width: 1.4; }
      #tlLayer .tl-badge.fire text { fill: #ffd2a0; font-size: 9.5px; }
      #tlLayer .tl-badge.fire .tl-pip { fill: #ff8a3d; }
      #tlLayer .tl-badge.fire .tl-pip.spent { fill: rgba(255, 138, 61, .25); }
      @keyframes tl-flicker { 0%, 100% { opacity: .95; } 30% { opacity: .78; } 55% { opacity: 1; } 75% { opacity: .84; } }
      @keyframes tl-glow { 0%, 100% { filter: drop-shadow(0 0 2px #ff7a1a); } 50% { filter: drop-shadow(0 0 6px #ffb347); } }
      #boardSvg .dm-flame path { animation: tl-flicker 1.3s ease-in-out infinite, tl-glow 1.9s ease-in-out infinite; }
      #boardSvg .dm-flame path.inner { animation-duration: .9s, 1.4s; }
      @media (prefers-reduced-motion: reduce) { #boardSvg .dm-flame path { animation: none; } }

      #tlPanel { box-sizing: border-box; border-radius: 10px; padding: 8px 10px; color: #e6d9b6; font: 12px/1.4 system-ui, sans-serif;
        background: linear-gradient(180deg, rgba(34, 27, 16, .96), rgba(16, 12, 7, .96)); border: 1px solid rgba(240, 209, 130, .3); }
      #tlPanel.floating { position: fixed; z-index: 70; width: 260px; box-shadow: 0 8px 22px rgba(0, 0, 0, .55); }
      #bfSide #tlPanel { flex: none; max-height: 42%; overflow-y: auto; }
      #tlPanel .tl-label { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #f0d182; display: flex; justify-content: space-between; margin-bottom: 4px; }
      #tlPanel .tl-label span { color: #a8987a; font-weight: 600; letter-spacing: 0; flex: 1; margin-left: 6px; }
      #tlPanel .tl-close { all: unset; cursor: pointer; color: #d8caa6; font-size: 15px; line-height: 1; padding: 0 3px; }
      #tlPanel .tl-close:hover { color: #fff3cf; }
      #tlPanel .tl-head { display: flex; align-items: center; gap: 8px; }
      #tlPanel .tl-swatch { width: 26px; height: 26px; border-radius: 6px; display: grid; place-items: center; font-size: 15px; color: #fff; flex: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
      #tlPanel .tl-name { font-weight: 900; font-size: 14px; color: #f6e7b8; }
      #tlPanel .tl-rule { margin-top: 5px; }
      #tlPanel .tl-row { margin-top: 5px; padding: 4px 7px; border-radius: 6px; background: rgba(255, 255, 255, .05); }
      #tlPanel .tl-row b { color: #fff1c9; }
      #tlPanel .tl-row.fire { background: rgba(200, 70, 20, .22); border: 1px solid rgba(255, 138, 61, .45); }
      #tlPanel .tl-row.well { background: rgba(200, 160, 40, .16); border: 1px solid rgba(242, 201, 76, .4); }
      #tlPanel .tl-row.block { background: rgba(120, 120, 130, .18); border: 1px solid rgba(200, 200, 210, .3); }
      #tlPanel .tl-row.move { background: rgba(70, 160, 90, .18); border: 1px solid rgba(110, 210, 130, .4); }
      #tlPanel .tl-hint { color: #a8987a; font-style: italic; }

      .kt-word { text-decoration: underline dotted rgba(240, 209, 130, .7); text-underline-offset: 2px; cursor: help; }
      .kt-chip { cursor: help; }
      #ktTip { position: fixed; z-index: 400; max-width: 280px; pointer-events: none; padding: 7px 10px; border-radius: 8px;
        background: rgba(18, 13, 7, .97); color: #eadfbf; border: 1px solid rgba(240, 209, 130, .55); box-shadow: 0 8px 20px rgba(0, 0, 0, .6);
        font: 12px/1.4 system-ui, sans-serif; display: none; }
      #ktTip b { display: block; color: #f6dc97; font-size: 12.5px; margin-bottom: 2px; }
    `;
    document.head.appendChild(style);
  }

  // ---- board geometry --------------------------------------------------------------------

  function readBoardAngle(node) {
    let angle = 0;
    for (; node && node.tagName && node.id !== "boardSvg"; node = node.parentNode) {
      const m = /rotate\(\s*(-?[\d.]+)/.exec(node.getAttribute?.("transform") || "");
      if (m) angle += Number(m[1]);
    }
    return angle;
  }

  // Screen direction (dx, dy) expressed in board units, for a board turned by `angle`.
  function screenVec(dx, dy, angle) {
    const a = (-angle * Math.PI) / 180;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }

  function corners(center) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push({ x: center.x + HEX_SIZE * Math.cos(angle), y: center.y + HEX_SIZE * Math.sin(angle) });
    }
    return pts;
  }
  const pts = (list) => list.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");

  function terrainName(h) {
    try { return terrainAt(h); } catch { return "Plains"; }
  }

  // ---- mountains ---------------------------------------------------------------------------

  function ensureDefs(board) {
    if (board.querySelector("#tlRockTop")) return;
    const defs = board.querySelector("defs") || board.insertBefore(document.createElementNS(NS, "defs"), board.firstChild);
    const grad = el("linearGradient", { id: "tlRockTop", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    el("stop", { offset: "0", "stop-color": "#9b948a" }, grad);
    el("stop", { offset: ".55", "stop-color": "#6d675f" }, grad);
    el("stop", { offset: "1", "stop-color": "#4b4640" }, grad);
  }

  function drawMountain(layer, h, angle) {
    const c = axialToPixel(h);
    const up = screenVec(0, -1, angle);
    const lift = 11;
    const inset = 0.9;
    const base = corners(c).map((p) => ({ x: c.x + (p.x - c.x) * inset, y: c.y + (p.y - c.y) * inset }));
    const top = base.map((p) => ({ x: p.x + up.x * lift, y: p.y + up.y * lift }));
    const g = el("g", { class: "tl-mountain" }, layer);
    el("title", {}, g).textContent = "Mountain: impassable (no Unit can enter unless it has Flying).";
    // Shadow cast onto the board below and to the right of the block.
    const down = screenVec(0.5, 1, angle);
    el("polygon", { class: "tl-shadow", points: pts(corners(c).map((p) => ({ x: p.x + down.x * 5, y: p.y + down.y * 5 }))) }, g);
    // Cliff faces: one quad per edge, shaded by which way it faces on screen.
    const ar = (angle * Math.PI) / 180;
    const light = { x: -0.6, y: -0.8 };
    for (let i = 0; i < 6; i++) {
      const a = base[i];
      const b = base[(i + 1) % 6];
      const mid = { x: (a.x + b.x) / 2 - c.x, y: (a.y + b.y) / 2 - c.y };
      const n = { x: mid.x * Math.cos(ar) - mid.y * Math.sin(ar), y: mid.x * Math.sin(ar) + mid.y * Math.cos(ar) };
      const len = Math.hypot(n.x, n.y) || 1;
      if (n.y / len < -0.2) continue; // faces up the screen: hidden behind the top
      const shade = 0.5 + 0.5 * ((n.x * light.x + n.y * light.y) / len);
      const tone = Math.round(28 + shade * 55);
      el("polygon", { class: "tl-cliff", points: pts([a, b, top[(i + 1) % 6], top[i]]), fill: `rgb(${tone + 6}, ${tone}, ${tone - 8})` }, g);
      // Strata lines across the cliff.
      for (const f of [0.35, 0.7]) {
        const p1 = { x: a.x + up.x * lift * f, y: a.y + up.y * lift * f };
        const p2 = { x: b.x + up.x * lift * f, y: b.y + up.y * lift * f };
        el("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: "rgba(0,0,0,.35)", "stroke-width": 0.7 }, g);
      }
    }
    el("polygon", { class: "tl-top", points: pts(top), fill: "url(#tlRockTop)" }, g);
    // A big shaded massif on top, upright on screen and rising past the tile.
    const pc = { x: c.x + up.x * (lift + 4), y: c.y + up.y * (lift + 4) };
    const peak = el("g", { transform: `translate(${pc.x.toFixed(2)} ${pc.y.toFixed(2)}) rotate(${(-angle).toFixed(2)}) scale(1.35)` }, g);
    el("path", { d: "M-20 10 L-6 -16 L0 -6 L7 -13 L20 10 Z", fill: "#3e3a35", stroke: "rgba(0,0,0,.6)", "stroke-width": 0.8 }, peak);
    el("path", { d: "M-20 10 L-6 -16 L-2 10 Z", fill: "#a39c90" }, peak);
    el("path", { d: "M-2 10 L-6 -16 L0 -6 L3 10 Z", fill: "#5d5850" }, peak);
    el("path", { d: "M3 10 L7 -13 L10 10 Z", fill: "#7b756b" }, peak);
    el("path", { d: "M10 10 L7 -13 L20 10 Z", fill: "#2c2925" }, peak);
    el("path", { d: "M-6 -16 L-10.6 -7.2 L-7 -8.8 L-4.6 -6.6 L-2.2 -9.6 Z", fill: "#f4f6f9" }, peak);
    el("path", { d: "M7 -13 L4.4 -8 L6.8 -9 L9 -7.4 L10 -8.6 Z", fill: "#e8ebf0" }, peak);
  }

  // ---- badges --------------------------------------------------------------------------------

  function badge(layer, h, angle, cls, label, opts = {}) {
    const c = axialToPixel(h);
    const off = screenVec(0, opts.dy ?? HEX_SIZE * 0.62, angle);
    const x = c.x + off.x;
    const y = c.y + off.y;
    const g = el("g", { class: `tl-badge ${cls}`, transform: `rotate(${(-angle).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})` }, layer);
    const width = opts.width || Math.max(24, label.length * 5.2 + 10);
    el("rect", { x: x - width / 2, y: y - 6.5, width, height: 13, rx: 6.5 }, g);
    el("text", { x: opts.pips ? x - 6 : x, y: y + 0.3 }, g).textContent = label;
    if (opts.pips) {
      for (let i = 0; i < opts.pips.total; i++) {
        el("circle", { class: `tl-pip${i < opts.pips.left ? "" : " spent"}`, cx: x + 6 + i * 6, cy: y + 0.3, r: 2.1 }, g);
      }
    }
    if (opts.title) el("title", {}, g).textContent = opts.title;
    return g;
  }

  function flameInfo(h) {
    const flame = state?.flames?.[key(h)];
    if (!flame) return null;
    // Flames burn through round `until` and are gone when the next round starts.
    const left = Math.max(0, flame.until - state.turnNumber);
    return { by: flame.by, left, total: 2, until: flame.until };
  }

  function burnText(fire, bold) {
    const n = bold ? `<b>${fire.left}</b>` : fire.left;
    return fire.left ? `Burns until the end of round ${fire.until}: ${n} more round${fire.left === 1 ? "" : "s"} after this one.` : "Burns out at the end of this round.";
  }

  function drawBadges(layer, angle) {
    const occupied = new Set((state.units || []).filter((u) => u.alive).map((u) => key(u.pos)));
    for (const h of allCells()) {
      const t = terrainName(h);
      const fire = flameInfo(h);
      if (fire) {
        badge(layer, h, angle, "fire", "🔥2", {
          width: 40, pips: { left: Math.min(fire.left, fire.total), total: fire.total },
          title: `Flame (lit by ${fire.by}): a Unit here takes 2 damage at the start of its owner's turn, unless it belongs to ${fire.by}. Flameborn Units heal 1 instead. ${burnText(fire)}`
        });
        continue;
      }
      if (occupied.has(key(h))) continue;
      let well = null;
      try { well = typeof v061ManaWellAt === "function" ? v061ManaWellAt(h) : null; } catch {}
      if (well) badge(layer, h, angle, "well", "+1 Mana", { title: "Mana Well: a Unit standing here at the start of its owner's turn gives +1 Mana that turn." });
      else if (t === "Water") badge(layer, h, angle, "water", "+1 AP", { title: "Water: costs 2 AP to enter (Waterwalk: 1)." });
      else if (t === "Flood") badge(layer, h, angle, "flood", "Flood", { title: "Flood: counts as Water, costs only 1 AP to enter." });
    }
  }

  function decorate() {
    try {
      const board = document.getElementById("boardSvg");
      if (!board || !state?.units || typeof allCells !== "function") return;
      installStyles();
      ensureDefs(board);
      board.querySelector("#tlLayer")?.remove();
      const layer = el("g", { id: "tlLayer" });
      const hexes = board.querySelectorAll("polygon.hex");
      let anchor = hexes[hexes.length - 1];
      while (anchor?.nextElementSibling && /^(text|g)$/.test(anchor.nextElementSibling.tagName)
        && /\b(vp-|bo-heat|bp-emblem|dm-flame|bp-hidden)/.test(anchor.nextElementSibling.getAttribute("class") || "") ) anchor = anchor.nextElementSibling;
      const zones = board.querySelector("#zmLayer");
      if (zones) zones.before(layer);
      else if (anchor) anchor.after(layer);
      else board.appendChild(layer);
      const draw = () => {
        const angle = readBoardAngle(layer.parentNode);
        layer.replaceChildren();
        for (const hex of board.querySelectorAll("polygon.hex.mountain")) {
          const h = { q: Number(hex.dataset.q), r: Number(hex.dataset.r) };
          if (Number.isFinite(h.q) && Number.isFinite(h.r)) drawMountain(layer, h, angle);
        }
        drawBadges(layer, angle);
        return angle;
      };
      const drawnAt = draw();
      // The board is turned by moving its contents into a rotated group after
      // drawing: redraw once that has happened so blocks rise "up" on screen.
      queueMicrotask(() => { if (layer.isConnected && readBoardAngle(layer.parentNode) !== drawnAt) draw(); });
    } catch (error) {
      console.warn("Tile language:", error);
    }
  }

  if (typeof renderBoard === "function" && !renderBoard.__tlWrapped) {
    const previous = renderBoard;
    renderBoard = function () {
      const result = previous.apply(this, arguments);
      decorate();
      refreshPanel();
      return result;
    };
    renderBoard.__tlWrapped = true;
  }

  // ---- tile panel ---------------------------------------------------------------------------

  let pinned = null;

  function pointerHex(event) {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    const ctm = group?.getScreenCTM?.();
    if (!ctm) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    // Inverse of axialToPixel, then cube rounding.
    const x = (p.x - ORIGIN.x) / HEX_SIZE;
    const y = (p.y - ORIGIN.y) / HEX_SIZE;
    const r = (2 / 3) * y;
    const q = x / Math.sqrt(3) - r / 2;
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(-q - r);
    const dq = Math.abs(rq - q);
    const dr = Math.abs(rr - r);
    const ds = Math.abs(rs - (-q - r));
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    const h = { q: rq, r: rr };
    try { if (typeof isPlayableCell === "function" && !isPlayableCell(h)) return null; } catch {}
    return h;
  }

  function panelNode() {
    let panel = document.getElementById("tlPanel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "tlPanel";
      panel.setAttribute("aria-live", "polite");
    }
    const side = document.getElementById("bfSide");
    const sideShown = side && getComputedStyle(side).display !== "none";
    if (sideShown) {
      if (panel.parentNode !== side || side.lastElementChild !== panel) side.appendChild(panel);
      panel.classList.remove("floating");
      panel.style.left = panel.style.bottom = "";
    } else {
      if (panel.parentNode !== document.body) document.body.appendChild(panel);
      panel.classList.add("floating");
      const rect = document.getElementById("boardSvg")?.getBoundingClientRect();
      panel.style.left = `${Math.round((rect?.left ?? 0) + 10)}px`;
      panel.style.bottom = `${Math.round(Math.max(10, window.innerHeight - (rect?.bottom ?? window.innerHeight) + 10))}px`;
    }
    return panel;
  }

  const SWATCH = { Plains: "#8a7a45", Forest: "#2f6b34", Water: "#2a5f9e", Flood: "#2c87a8", Mountain: "#6b6660" };

  function tileHtml(h) {
    const t = terrainName(h) || "Plains";
    const meta = TERRAIN_TEXT[t] || { icon: "?", rule: "Board tile." };
    const rows = [];
    const fire = flameInfo(h);
    if (fire) {
      rows.push(`<div class="tl-row fire">🔥 <b>Aflame</b> (lit by ${esc(fire.by)}). At the start of each player's turn, their Units here take <b>2 damage</b>, except ${esc(fire.by)}'s own Units; Flameborn Units heal 1 instead. ${burnText(fire, true)} Flood puts it out.</div>`);
    }
    let well = null;
    try { well = typeof v061ManaWellAt === "function" ? v061ManaWellAt(h) : null; } catch {}
    const unit = typeof unitAt === "function" ? unitAt(h) : null;
    if (well) {
      const holder = unit?.alive ? unit.owner : null;
      rows.push(`<div class="tl-row well">◆ <b>Mana Well</b>${well.name ? ` (${esc(well.name)})` : ""}. A Unit standing here at the start of its owner's turn gives <b>+1 Mana</b> that turn. ${holder ? `Held by <b>${esc(holder)}</b>.` : "Nobody holds it."}</div>`);
    }
    if (t === "Mountain") rows.push(`<div class="tl-row block">⛔ <b>Blocked</b>: Units can't move onto or through this tile.</div>`);
    try {
      for (const seat of ["P1", "P2", "P3", "P4"]) {
        if (state.players?.[seat] && typeof isPlayerZone === "function" && isPlayerZone(h, seat)) {
          rows.push(`<div class="tl-row"><b>${seat} starting zone</b>: ${seat} places new Units here.</div>`);
        }
      }
    } catch {}
    if (unit?.alive) {
      let hidden = "";
      try { if (window.CornForestCover?.inForestCover?.(unit)) hidden = " · hidden in the forest"; } catch {}
      rows.push(`<div class="tl-row">Occupied by <b>${esc(unit.name)}</b> (${esc(unit.owner)}, ${Math.max(0, unit.health)}/${unit.maxHealth} Health${hidden}).</div>`);
    }
    // What it costs the selected unit to move here.
    try {
      const sel = typeof selectedUnit === "function" ? selectedUnit() : null;
      if (sel && sel.alive && sel.owner === state.activePlayer && !unit) {
        const reachable = (legalCache?.moves || []).some((m) => m.q === h.q && m.r === h.r);
        const step = typeof movementCost === "function" ? movementCost(sel, h) : null;
        if (reachable) rows.push(`<div class="tl-row move"><b>${esc(sel.name)}</b> can move here this turn.${Number.isFinite(step) ? ` Entering this tile costs ${step} AP.` : ""}</div>`);
        else if (step === Infinity) rows.push(`<div class="tl-row block"><b>${esc(sel.name)}</b> can't enter this tile.</div>`);
      }
    } catch {}
    return `<div class="tl-label">Tile <span>(${h.q}, ${h.r})</span><button type="button" class="tl-close" aria-label="Close tile info" title="Close (Esc)">×</button></div>
      <div class="tl-head"><div class="tl-swatch" style="background:${SWATCH[t] || "#555"}">${meta.icon}</div><div class="tl-name">${esc(t)}</div></div>
      <div class="tl-rule">${esc(meta.rule)}</div>${rows.join("")}`;
  }

  let lastHtml = "";
  let lastTurnKey = "";
  function refreshPanel() {
    try {
      const board = document.getElementById("boardSvg");
      const playing = !!(board && state?.units?.length && board.getBoundingClientRect().width > 200);
      const setup = document.getElementById("setupScreen");
      const setupShown = setup && getComputedStyle(setup).display !== "none" && setup.getClientRects().length > 0;
      const panel = panelNode();
      const r = board?.getBoundingClientRect();
      const onScreen = !!r && r.bottom > 80 && r.top < window.innerHeight - 80;
      panel.style.display = playing && !setupShown && (onScreen || !panel.classList.contains("floating")) ? "" : "none";
      if (!playing) return;
      installStyles();
      // A new turn closes the panel.
      const turnKey = `${state.turnNumber}:${state.activePlayer}`;
      if (turnKey !== lastTurnKey) { lastTurnKey = turnKey; pinned = null; }
      const h = pinned;
      if (!h) { panel.style.display = "none"; return; }
      const html = tileHtml(h);
      if (html !== lastHtml) { panel.innerHTML = html; lastHtml = html; }
    } catch (error) {
      console.warn("Tile panel:", error);
    }
  }

  function bindBoard() {
    let scrollQueued = false;
    const onScroll = () => {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(() => { scrollQueued = false; refreshPanel(); });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    document.addEventListener("click", (event) => {
      const board = document.getElementById("boardSvg");
      if (!board || !board.contains(event.target)) return;
      const h = pointerHex(event);
      if (!h) return;
      // Clicking the shown tile again closes the panel.
      pinned = pinned && key(pinned) === key(h) ? null : h;
      setTimeout(refreshPanel, 0);
    }, true);
    document.addEventListener("click", (event) => {
      if (event.target.closest?.("#tlPanel .tl-close")) { pinned = null; refreshPanel(); }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && pinned) { pinned = null; refreshPanel(); }
    });
  }

  // ---- keyword tooltips -----------------------------------------------------------------------

  let keywordIndex = null;
  function keywords() {
    if (keywordIndex) return keywordIndex;
    const names = new Set([...Object.keys(window.KEYWORD_DB || {}), ...Object.keys(typeof STATUS_RULES === "object" ? STATUS_RULES : {})]);
    const index = new Map();
    for (const name of names) index.set(norm(name), name);
    keywordIndex = index;
    return index;
  }
  function norm(text) { return String(text).toLowerCase().replace(/[^a-z]/g, ""); }
  function ruleFor(name) {
    try { if (typeof v062KeywordText === "function") return v062KeywordText(name); } catch {}
    return window.KEYWORD_DB?.[name]?.text || (typeof STATUS_RULES === "object" ? STATUS_RULES[name] : "") || "";
  }
  function pretty(name) { return name.replace(/([a-z])([A-Z])/g, "$1 $2"); }

  // A chip-like element: short text that is a keyword, optionally with a value.
  function keywordOf(node) {
    if (!node || node.nodeType !== 1) return null;
    if (node.dataset?.ktName) return node.dataset.ktName;
    if (node.children.length > 1) return null;
    const text = (node.textContent || "").trim();
    if (!text || text.length > 32) return null;
    const m = /^[^\p{L}]*([\p{L}][\p{L}\s'’-]*?)\s*(?:\(?[×x]?\s*\d+\)?)?(?:,\s*\d+t)?$/u.exec(text);
    if (!m) return null;
    const name = keywords().get(norm(m[1]));
    return name || null;
  }

  function tipNode() {
    let tip = document.getElementById("ktTip");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "ktTip";
      document.body.appendChild(tip);
    }
    return tip;
  }

  function showTip(target, name) {
    const text = ruleFor(name);
    if (!text) return;
    const tip = tipNode();
    tip.innerHTML = `<b>${esc(pretty(name))}</b>${esc(text)}`;
    tip.style.display = "block";
    const r = target.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }
  function hideTip() { const tip = document.getElementById("ktTip"); if (tip) tip.style.display = "none"; }

  function bindTips() {
    document.addEventListener("mouseover", (event) => {
      let node = event.target;
      if (node?.closest?.("#boardSvg")) return; // board has its own titles
      for (let i = 0; node && i < 3; i++, node = node.parentElement) {
        const name = keywordOf(node);
        if (name) { node.classList.add("kt-chip"); showTip(node, name); return; }
        if (node.matches?.("input, select, textarea, button.primary-action")) break;
      }
      hideTip();
    }, { passive: true });
    document.addEventListener("scroll", hideTip, { passive: true, capture: true });
  }

  // Underline keyword names inside rules text so they can be hovered.
  const TEXT_SELECTORS = ["#bfSide .bs-text", "#bhUnitCard .bh-text", "#setupScreen .su-ability", ".selected-showcase .showcase-text", ".bs-leader-ability"];
  let wordPattern = null;
  function pattern() {
    if (wordPattern) return wordPattern;
    const forms = new Map();
    for (const name of keywords().values()) {
      for (const form of new Set([name, pretty(name), pretty(name).replace(/ /g, "-")])) if (form.length > 3) forms.set(form, name);
    }
    const sorted = [...forms.keys()].sort((a, b) => b.length - a.length).map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    wordPattern = { re: new RegExp(`\\b(${sorted.join("|")})\\b`, "g"), forms };
    return wordPattern;
  }
  function markText(root) {
    const { re, forms } = pattern();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest(".kt-word") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const textNode of nodes) {
      const text = textNode.nodeValue;
      re.lastIndex = 0;
      if (!re.test(text)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      while ((m = re.exec(text))) {
        frag.append(text.slice(last, m.index));
        const span = document.createElement("span");
        span.className = "kt-word";
        span.dataset.ktName = forms.get(m[1]);
        span.textContent = m[1];
        frag.append(span);
        last = m.index + m[1].length;
      }
      frag.append(text.slice(last));
      textNode.replaceWith(frag);
    }
  }
  function markAll() {
    for (const sel of TEXT_SELECTORS) document.querySelectorAll(sel).forEach((n) => { try { markText(n); } catch {} });
  }
  let markQueued = false;
  function queueMark() {
    if (markQueued) return;
    markQueued = true;
    requestAnimationFrame(() => { markQueued = false; markAll(); });
  }

  function init() {
    installStyles();
    bindBoard();
    bindTips();
    new MutationObserver(queueMark).observe(document.body, { childList: true, subtree: true });
    queueMark();
    refreshPanel();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  if (typeof render === "function" && !render.__tlWrapped) {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      refreshPanel();
      return result;
    };
    render.__tlWrapped = true;
  }

  window.CornTileLanguage = { version: VERSION, redraw: decorate, tileHtml, refreshPanel };
})();
