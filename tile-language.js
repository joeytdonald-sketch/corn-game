// v0.129 — Tiles that say what they do, a tile panel, and keyword tooltips.
//
// Board
//   - v0.133: the base terrains (Plains, Forest, Water, Flood, Mountain) are one
//     continuous surface each, painted in board space, so neighbouring tiles of
//     the same terrain run into each other; grid lines are thin. Water is still,
//     with sandy shores where it meets land. Forests are stands of small trees;
//     Mountains are snow-capped peaks (impassable unless Flying).
//   - v0.132: every tile has a height. Forest and Building tiles stand a little
//     above the Plains, Water and Flood sit a little below, and the board's own
//     edge drops away, so the board reads as a slab of ground. Each tile's flat
//     hex stays its top face and its click area; earth walls hang from its
//     front edges onto the lower tile in front.
//   - Flame is an overlay: the tile's own ground shows through a scorch and an
//     ember glow, with flames licking up around its rim. It carries a damage
//     badge ("2") with pips for the rounds left before it burns out.
//   - Empty Water tiles say "−1 AP" (v0.150.2: "+1" read like a bonus), Flood "0 AP extra", Mana Wells "+1 Mana".
// Tile panel
//   - Under the Card Preview (bottom left). Click a tile to see its terrain
//     rules and current state: flame (who lit it, damage, rounds left), Mana
//     Well holder, starting zone, who stands there, and what moving there costs
//     the selected unit. Shown only after an empty tile is clicked; closes with ×, Esc,
//     clicking the same tile again. Works on any turn.
// Keywords
//   - Hovering any keyword (chips such as "Shield" or "Poison (1)", and keyword
//     names inside card text) shows its rules in a tooltip.
(function () {
  const VERSION = "0.146.4";
  const NS = "http://www.w3.org/2000/svg";
  const SEAT_COLORS = { P1: "#4f8cff", P2: "#e2574c", P3: "#3fbf6f", P4: "#e0a83a", P5: "#d46fb8", P6: "#46c8d4" };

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
      #tlLayer .tl-well-tile .tl-well-rim { filter: drop-shadow(0 0 6px rgba(242, 201, 76, .8)); }
      #tlLayer .tl-well-tile:not(.held) .tl-well-rim { animation: tlWellPulse 2.4s ease-in-out infinite; }
      #tlLayer .tl-well-gem { filter: drop-shadow(0 0 5px rgba(127, 224, 255, .9)); }
      @keyframes tlWellPulse { 0%, 100% { stroke-opacity: .6; } 50% { stroke-opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { #tlLayer .tl-well-tile .tl-well-rim { animation: none; } }
      /* The old ring marker is replaced by the tile above. */
      #boardSvg .mana-well-marker-v061 .mana-well-ring-v061, #boardSvg .mana-well-marker-v061 .mana-well-glyph-v061 { display: none; }
      #tlLayer .tl-badge.well text { fill: #ffe39a; }
      #tlLayer .tl-badge.fire rect { fill: rgba(70, 10, 0, .9); stroke: #ff8a3d; stroke-width: 1.4; }
      #tlLayer .tl-badge.fire text { fill: #ffd2a0; font-size: 9.5px; }
      #tlLayer .tl-badge.fire .tl-pip { fill: #ff8a3d; }
      #tlLayer .tl-badge.fire .tl-glyph { fill: #ff9a3d; }
      #tlLayer .tl-badge.fire .tl-pip.spent { fill: rgba(255, 138, 61, .25); }
      /* Flame tiles are drawn by the tile layer (animated fire); hide the older marker. */
      #boardSvg .dm-flame { display: none; }
      #v055SyncedTileArt image[data-terrain="Plains"], #v055SyncedTileArt image[data-terrain="Forest"],
      #v055SyncedTileArt image[data-terrain="Water"], #v055SyncedTileArt image[data-terrain="Flood"],
      #v055SyncedTileArt image[data-terrain="Mountain"] { display: none; }
      #boardSvg .vp-rim.plains, #boardSvg .vp-rim.forest, #boardSvg .vp-rim.water, #boardSvg .vp-rim.flood, #boardSvg .vp-rim.mountain,
      #boardSvg .vp-bevel.plains, #boardSvg .vp-bevel.forest, #boardSvg .vp-bevel.water, #boardSvg .vp-bevel.flood, #boardSvg .vp-bevel.mountain,
      #boardSvg .bp-emblem.forest, #boardSvg .bp-emblem.water { display: none; }
      #boardSvg polygon.hex:not([class*="legal-"]):not([class*="preview-"]):not(.selected):not(.spell-source):not(.zone-p1):not(.zone-p2) {
        stroke: rgba(20, 16, 8, .38); stroke-width: 1; stroke-dasharray: none;
      }
      #tlGround { pointer-events: none; }
      #tlGround .tl-shore { fill: none; stroke-linecap: round; }
      #tlLayer .tl-wall, #tlGround .tl-wall { stroke: rgba(0, 0, 0, .45); stroke-width: .5; }
      #tlLayer .tl-wall-shadow, #tlGround .tl-wall-shadow { fill: rgba(0, 0, 0, .28); }
      #tlLayer .tl-lip, #tlGround .tl-lip { stroke: rgba(255, 240, 200, .22); stroke-width: 1; fill: none; }
      #tlLayer .tl-heat { animation: tl-heat 1.3s ease-in-out infinite alternate; }
      @keyframes tl-heat { 0% { opacity: .65; } 100% { opacity: 1; } }
      #tlLayer .tl-burn-edge { fill: none; stroke: #ffb347; stroke-width: 2; animation: tl-edge 1.6s ease-in-out infinite; }
      #tlLayer .tl-fire.dying { opacity: .6; }
      #tlLayer .tl-fire.dying .tl-burn-edge { stroke-dasharray: 5 4; }
      #tlLayer .tl-tongue { transform-box: fill-box; transform-origin: 50% 100%; animation: tl-lick 1.1s ease-in-out infinite alternate; }
      #tlLayer .tl-tongue.d1 { animation-duration: .9s; animation-delay: -.35s; }
      #tlLayer .tl-tongue.d2 { animation-duration: 1.3s; animation-delay: -.7s; }
      #tlLayer .tl-spark { animation: tl-rise 1.8s linear infinite; opacity: 0; }
      #tlLayer .tl-spark.d1 { animation-delay: -.45s; } #tlLayer .tl-spark.d2 { animation-delay: -.9s; } #tlLayer .tl-spark.d3 { animation-delay: -1.35s; }
      #tlLayer .tl-spin { transform-box: fill-box; transform-origin: center; animation: tl-spin 6s linear infinite; }
      #tlLayer .tl-twinkle { animation: tl-twinkle 2.4s ease-in-out infinite; }
      #tlLayer .tl-twinkle.d1 { animation-delay: -.8s; } #tlLayer .tl-twinkle.d2 { animation-delay: -1.6s; }
      #tlLayer .tl-bubble { animation: tl-twinkle 2s ease-in-out infinite; }
      #tlLayer .tl-bubble.d1 { animation-delay: -.7s; } #tlLayer .tl-bubble.d2 { animation-delay: -1.3s; }
      #tlLayer .tl-glow { filter: drop-shadow(0 0 2.5px #c08cff); }
      #tlLayer .tl-building { filter: drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
      @keyframes tl-lick { 0% { transform: scale(1, 1) skewX(-3deg); } 50% { transform: scale(.94, 1.1) skewX(3deg); } 100% { transform: scale(1.04, .92) skewX(-1deg); } }
      @keyframes tl-rise { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(-26px); opacity: 0; } }
      @keyframes tl-edge { 0%, 100% { stroke-opacity: .55; } 50% { stroke-opacity: 1; } }
      @keyframes tl-spin { to { transform: rotate(360deg); } }
      @keyframes tl-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
      #tlLayer.tl-still *, #tlLayer.tl-still { animation: none !important; }
      #tlLayer.tl-still .tl-spark { display: none; }
      @media (prefers-reduced-motion: reduce) { #tlLayer * { animation: none !important; } #tlLayer .tl-spark { display: none; } }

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
      #tlPanel .tl-cost { font-size: 11px; color: #bfae86; }
      #tlPanel .tl-row.preview { background: rgba(120, 100, 200, .16); border: 1px solid rgba(170, 150, 240, .35); }
      #tlPanel .tl-row.build { background: rgba(240, 209, 130, .1); border: 1px solid rgba(240, 209, 130, .35); }
      #tlPanel .tl-row.move { background: rgba(70, 160, 90, .18); border: 1px solid rgba(110, 210, 130, .4); }
      #tlPanel .tl-hint { color: #a8987a; font-style: italic; }

      .kt-word { text-decoration: underline dotted rgba(240, 209, 130, .7); text-underline-offset: 2px; cursor: help; }
      .kt-chip { cursor: help; }
      #ktTip { position: fixed; z-index: 10050; max-width: 280px; pointer-events: none; padding: 7px 10px; border-radius: 8px;
        background: rgba(18, 13, 7, .97); color: #eadfbf; border: 1px solid rgba(240, 209, 130, .55); box-shadow: 0 8px 20px rgba(0, 0, 0, .6);
        font: 12px/1.4 system-ui, sans-serif; display: none; }
      #ktTip b { display: block; color: #f6dc97; font-size: 12.5px; margin-bottom: 2px; }
    `;
    document.head.appendChild(style);
  }

  // ---- tile registry -------------------------------------------------------------------
  //
  // One entry per terrain. Add a tile by calling CornTileLanguage.defineTile(id, spec):
  //   name, icon, swatch (panel colour), rule (what it does), cost (AP to enter, text),
  //   emblem(g) (picture drawn upright at the tile centre, about ±16 units),
  //   block (a raised rock block with a peaked top; blocks movement), height (surface height in board
  //   units, Plains 0; a Building adds a plinth), wall (rgb of its earth walls), badge {cls, label, title} shown
  //   on empty tiles, preview (true for tiles not used in normal matches yet).
  // Effects sit on top of terrain (fire, Mana Wells, buildings). Add one with
  // defineEffect({ id, at(h) -> info|null, draw(layer, h, angle, info),
  //   badge(h, info) -> {cls, label, title, glyph, pips}|null, row(h, info) -> html }).

  const TILES = {};
  const EFFECTS = [];
  function defineTile(id, spec) { TILES[id] = Object.assign({ name: id, icon: "⬡", swatch: "#666", rule: "Board tile." }, TILES[id] || {}, spec); return TILES[id]; }
  function defineEffect(spec) { const i = EFFECTS.findIndex((e) => e.id === spec.id); if (i >= 0) EFFECTS.splice(i, 1, spec); else EFFECTS.push(spec); return spec; }

  const P = (g, d, attrs = {}) => el("path", Object.assign({ d }, attrs), g);
  const C = (g, cx, cy, r, attrs = {}) => el("circle", Object.assign({ cx, cy, r }, attrs), g);

  defineTile("Plains", { icon: "▱", swatch: "#8a7a45", wall: [118, 94, 56], cost: "1 AP", rule: "Open ground. No special rules." });
  defineTile("Forest", { icon: "♣", swatch: "#2f6b34", wall: [86, 66, 38], cost: "1 AP", rule: "A Forestwalk Unit (not a Leader) standing here is hidden: only adjacent enemies can attack it or target it with Spells." });
  defineTile("Water", {
    icon: "≈", swatch: "#2a5f9e", height: -4, wall: [70, 78, 80], cost: "2 AP (Waterwalk: 1)", rule: "Slow to cross: entering costs 1 extra AP unless the Unit has Waterwalk. Nereid abilities such as Absorb draw on Water.",
    badge: { cls: "water", label: "−1 AP", title: "Water: slow. Entering costs 1 extra AP, so 2 AP in all (Waterwalk: 1)." }
  });
  defineTile("Flood", {
    icon: "≋", swatch: "#2c87a8", height: -2, wall: [78, 84, 80], cost: "1 AP", rule: "Flood water over the ground. Counts as Water for abilities but costs no extra AP. Puts out Flame. Absorb uses it up.",
    emblem: (g) => {
      el("ellipse", { cx: 0, cy: 2, rx: 15, ry: 7, fill: "rgba(120, 210, 255, .22)" }, g);
      [[13, 6, .75], [9, 4, .6], [5, 2.2, .5]].forEach(([rx, ry, o]) => el("ellipse", { cx: 0, cy: 2, rx, ry, fill: "none", stroke: `rgba(215, 245, 255, ${o})`, "stroke-width": 1.4 }, g));
      P(g, "M-14 -8 q3.5 -3 7 0 t7 0 t7 0 t7 0", { fill: "none", stroke: "rgba(215, 245, 255, .7)", "stroke-width": 1.6, "stroke-linecap": "round" });
    }
  });
  // v0.160: Duneborn Sand, the end state of a tile.
  defineTile("Sand", { icon: "∴", swatch: "#d9b46a", height: -1, wall: [160, 124, 70], cost: "1 AP", rule: "Destroyed ground. Never burns, never floods, never turns to Forest or Mountain. Parched: a Unit here can't be healed unless it is Duneborn. Duneborn Burrow hides here; Sandbound Duneborn keep their full AP here." });
  defineTile("Mountain", { icon: "▲", swatch: "#6b6660", height: 10, block: true, cost: "Can't enter (Flying, Stonewalk and Dragons can)", rule: "Impassable: no Unit can enter or stand here unless it has Flying or Stonewalk, or is a Dragon. Blocks movement paths." });

  // Planned tiles: pictures now so they are ready; no rules in normal matches yet.
  const preview = (id, spec) => defineTile(id, Object.assign({ preview: true, rule: "" }, spec));
  preview("Sanctuary", {
    icon: "✚", swatch: "#b89a4a", plan: "Healing and protection; a holy control point.",
    emblem: (g) => {
      C(g, 0, 0, 14, { fill: "rgba(255, 238, 170, .28)" });
      P(g, "M-3 -12 h6 v8 h8 v6 h-8 v10 h-6 v-10 h-8 v-6 h8 Z", { fill: "#fff4cf", stroke: "#b8902f", "stroke-width": 1.2, "stroke-linejoin": "round" });
    }
  });
  preview("Ruins", {
    icon: "▥", swatch: "#8a7b62", plan: "Cover and artifact search.",
    emblem: (g) => {
      P(g, "M-13 11 V-5 l2 -2 l1.5 2 l1.5 -3 V11 Z", { fill: "#d4c4a0", stroke: "#5d4e36", "stroke-width": 1 });
      P(g, "M4 11 V-11 h6 V-4 l-2 2 l2 3 V11 Z", { fill: "#cbb995", stroke: "#5d4e36", "stroke-width": 1 });
      P(g, "M-4 11 l2 -5 h5 l1 5 Z", { fill: "#a8977a", stroke: "#5d4e36", "stroke-width": .8 });
      P(g, "M-15 11 H15", { stroke: "#5d4e36", "stroke-width": 1.4 });
    }
  });
  preview("Bridge", {
    icon: "═", swatch: "#7a5a34", plan: "A crossing over Water; a chokepoint.",
    emblem: (g) => {
      for (let x = -14; x <= 10; x += 4.8) el("rect", { x, y: -6, width: 3.8, height: 13, rx: .6, fill: "#b07a3e", stroke: "#4f3216", "stroke-width": .7 }, g);
      P(g, "M-16 -7 H16 M-16 8 H16", { stroke: "#4f3216", "stroke-width": 2.2, "stroke-linecap": "round" });
    }
  });
  preview("Road", {
    icon: "⇢", swatch: "#9b8659", plan: "Faster movement routes.",
    emblem: (g) => {
      P(g, "M-16 12 C-6 5 5 -4 16 -12", { fill: "none", stroke: "#dcc794", "stroke-width": 9, "stroke-linecap": "round" });
      P(g, "M-16 12 C-6 5 5 -4 16 -12", { fill: "none", stroke: "#7a6236", "stroke-width": 1.3, "stroke-dasharray": "3 3" });
    }
  });
  preview("Grove", {
    icon: "❦", swatch: "#2e7a3c", plan: "An enhanced Forest for Elphin effects.",
    emblem: (g) => {
      el("rect", { x: -2, y: 2, width: 4, height: 10, fill: "#5a3a1c" }, g);
      C(g, -6, -2, 7, { fill: "#3f8f45" }); C(g, 6, -2, 7, { fill: "#3f8f45" }); C(g, 0, -8, 8, { fill: "#57b35b" });
      [[-10, -10], [10, -9], [0, -16]].forEach(([x, y]) => C(g, x, y, 1.2, { fill: "#fff6b0" }));
    }
  });
  preview("Reef", {
    icon: "◌", swatch: "#2b6f8a", plan: "A Nereid obstacle in the water.",
    emblem: (g) => {
      P(g, "M-8 12 V2 L-12 -5 M-8 2 L-4 -6 M-8 2 V-9", { fill: "none", stroke: "#ff8f7a", "stroke-width": 2.4, "stroke-linecap": "round" });
      P(g, "M7 12 V0 L3 -6 M7 0 L11 -8 M7 4 L12 1", { fill: "none", stroke: "#ffb46b", "stroke-width": 2.4, "stroke-linecap": "round" });
      [[-12, -5], [-4, -6], [-8, -9], [3, -6], [11, -8]].forEach(([x, y]) => C(g, x, y, 1.6, { fill: "#ffd2c4" }));
    }
  });
  preview("Fortified", {
    icon: "▣", swatch: "#6e7078", plan: "Armour or Shield bonus; Humanum buildings.",
    emblem: (g) => {
      P(g, "M-14 11 V-3 h4 v-5 h4 v5 h4 v-5 h4 v5 h4 v-5 h4 v5 h4 V11 Z", { fill: "#9a9ca4", stroke: "#3c3e44", "stroke-width": 1.2, "stroke-linejoin": "round" });
      P(g, "M-14 4 H14 M-7 -3 V4 M3 -3 V4 M-2 4 V11 M8 4 V11", { stroke: "#3c3e44", "stroke-width": .8 });
    }
  });
  preview("Corrupted", {
    icon: "☣", swatch: "#5b2a6b", plan: "Poison and decay.",
    emblem: (g) => {
      el("ellipse", { cx: 0, cy: 4, rx: 14, ry: 7, fill: "#3f1a4d", stroke: "#8fd14f", "stroke-width": 1 }, g);
      [[-6, 3, 2.6], [3, 5, 2], [8, 1, 1.5], [-1, -3, 1.8], [4, -9, 1.3]].forEach(([x, y, r], i) => C(g, x, y, r, { fill: "#9be15d", class: `tl-bubble d${i % 3}` }));
    }
  });
  preview("Portal", {
    icon: "◉", swatch: "#3c4f8f", plan: "Teleports and summoning points.",
    emblem: (g) => {
      C(g, 0, 0, 13, { fill: "rgba(60, 40, 120, .55)" });
      const spin = el("g", { class: "tl-spin" }, g);
      C(spin, 0, 0, 12, { fill: "none", stroke: "#7fd6ff", "stroke-width": 2.2, "stroke-dasharray": "14 5" });
      C(spin, 0, 0, 8, { fill: "none", stroke: "#b48cff", "stroke-width": 2, "stroke-dasharray": "8 4" });
      C(g, 0, 0, 3.6, { fill: "#e8f6ff" });
    }
  });
  preview("Rift", {
    icon: "◇", swatch: "#3a1f52", plan: "Unstable movement; spell amplification.",
    emblem: (g) => {
      const d = "M-15 -9 L-7 -3 L-10 3 L-1 2 L2 10 L7 3 L15 6";
      P(g, d, { fill: "none", stroke: "#1a0726", "stroke-width": 6, "stroke-linejoin": "round", "stroke-linecap": "round" });
      P(g, d, { fill: "none", stroke: "#e6c8ff", "stroke-width": 2.2, "stroke-linejoin": "round", "stroke-linecap": "round", class: "tl-glow" });
    }
  });
  preview("Desolate", {
    icon: "□", swatch: "#5b5753", plan: "Scorched ground that can't be changed again.",
    rule: "Flood can't change this tile.",
    emblem: (g) => {
      P(g, "M-14 -6 L-5 -1 L-8 6 M-5 -1 L4 -3 L8 -10 M4 -3 L6 5 L14 8 M6 5 L-1 11", { fill: "none", stroke: "rgba(20, 18, 16, .75)", "stroke-width": 1.5, "stroke-linecap": "round" });
      [[-10, 9], [10, -4], [-2, -9]].forEach(([x, y]) => C(g, x, y, 1.6, { fill: "#8c8680" }));
    }
  });
  preview("Starlit", {
    icon: "✧", swatch: "#2c3566", plan: "Night and fae effects; mystic routes.",
    emblem: (g) => {
      const star = (x, y, s, cls) => P(g, `M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z`, { fill: "#fff8d6", class: cls });
      star(-6, -4, 6, "tl-twinkle d0"); star(8, 3, 4.5, "tl-twinkle d1"); star(-1, 9, 3, "tl-twinkle d2"); star(10, -9, 2.6, "tl-twinkle d1");
    }
  });

  // Pick up planned-tile wording from the game's own registry where it has it.
  try {
    for (const [id, def] of Object.entries(typeof V068_TILE_REGISTRY === "object" ? V068_TILE_REGISTRY : {})) {
      if (!TILES[id] && def?.layer !== "objective" && id !== "Flame") preview(id, { icon: def.icon || "⬡", plan: def.futureHook || "" });
    }
  } catch {}

  function tileSpec(t) {
    if (TILES[t]) return TILES[t];
    return { name: t || "Unknown", icon: "?", swatch: "#555", rule: "Unregistered tile: no description yet.", preview: true };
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

  function corners(center, scale = 1) {
    const list = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      list.push({ x: center.x + HEX_SIZE * scale * Math.cos(angle), y: center.y + HEX_SIZE * scale * Math.sin(angle) });
    }
    return list;
  }
  const pts = (list) => list.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const upright = (c, angle, extra = "") => `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)}) rotate(${(-angle).toFixed(2)})${extra}`;

  function terrainName(h) {
    try { return terrainAt(h); } catch { return "Plains"; }
  }

  function ensureDefs(board) {
    if (board.querySelector("#tlScorch")) return;
    board.querySelector("#tlRockTop")?.parentNode?.querySelectorAll("#tlRockTop, #tlEmber").forEach((n) => n.remove());
    const defs = board.querySelector("defs") || board.insertBefore(document.createElementNS(NS, "defs"), board.firstChild);
    const rock = el("linearGradient", { id: "tlRockTop", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    el("stop", { offset: "0", "stop-color": "#9b948a" }, rock);
    el("stop", { offset: ".55", "stop-color": "#6d675f" }, rock);
    el("stop", { offset: "1", "stop-color": "#4b4640" }, rock);
    const ember = el("radialGradient", { id: "tlEmber", cx: ".5", cy: ".62", r: ".62" }, defs);
    el("stop", { offset: "0", "stop-color": "#ffc15a" }, ember);
    el("stop", { offset: ".45", "stop-color": "#f0611a" }, ember);
    el("stop", { offset: ".85", "stop-color": "#8a1d06" }, ember);
    el("stop", { offset: "1", "stop-color": "#3a0b02" }, ember);
    // Flame overlay: a scorch that darkens the tile's rim, and a glow that brightens it.
    const scorch = el("radialGradient", { id: "tlScorch", cx: ".5", cy: ".5", r: ".55" }, defs);
    el("stop", { offset: "0", "stop-color": "#2a0c02", "stop-opacity": "0" }, scorch);
    el("stop", { offset: ".6", "stop-color": "#2a0c02", "stop-opacity": ".18" }, scorch);
    el("stop", { offset: "1", "stop-color": "#1a0600", "stop-opacity": ".7" }, scorch);
    const glow = el("radialGradient", { id: "tlEmberGlow", cx: ".5", cy: ".7", r: ".7" }, defs);
    el("stop", { offset: "0", "stop-color": "#ff8a1a", "stop-opacity": ".12" }, glow);
    el("stop", { offset: ".65", "stop-color": "#f06418", "stop-opacity": ".28" }, glow);
    el("stop", { offset: "1", "stop-color": "#ff7a1a", "stop-opacity": ".55" }, glow);
  }

  // ---- ground: continuous terrain, heights, trees and peaks ----------------------------------
  //
  // The base terrains are painted as patterns in board space (not one picture per hex), so
  // neighbouring tiles of the same terrain run into each other. Each tile's flat hex is its
  // top face and its click area. Where a tile stands higher than the tile in front of it
  // (lower on screen), earth walls hang from its front edges over that tile; the board's own
  // edge drops to BOARD_BASE. Trees and peaks stand upright on top, painted back to front.
  // All of this sits under the hex polygons, so move and attack highlights tint it.

  const BOARD_BASE = -8;
  const PW = 240, PH = 208;
  const GROUND_TERRAINS = { Plains: "tlGroundPlains", Forest: "tlGroundForest", Water: "tlGroundWater", Flood: "tlGroundFlood", Mountain: "tlGroundMountain", Sand: "tlGroundSand" };

  function seeded(seed) {
    let h = 2166136261 ^ seed;
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const n2 = (v) => v.toFixed(1);
  // Draw a motif at (x, y) and again across each pattern edge it overlaps, so the pattern tiles without seams.
  function wrap(x, y, reach, draw) {
    let out = "";
    for (const dx of [-PW, 0, PW]) for (const dy of [-PH, 0, PH]) {
      const X = x + dx, Y = y + dy;
      if (X > -reach && X < PW + reach && Y > -reach && Y < PH + reach) out += draw(X, Y);
    }
    return out;
  }
  function times(n, f) { let s = ""; for (let i = 0; i < n; i++) s += f(i); return s; }

  const GROUND_PAINT = {
    Plains(r) {
      return `<rect width="${PW}" height="${PH}" fill="#ad873a"/>` +
        times(30, () => { const x = r() * PW, y = r() * PH, rx = 16 + r() * 30, ry = 10 + r() * 20, c = ["#c49a46", "#93732e", "#9e9140", "#b8923f"][Math.floor(r() * 4)], o = .35 + r() * .25;
          return wrap(x, y, rx, (X, Y) => `<ellipse cx="${n2(X)}" cy="${n2(Y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="${c}" opacity="${o.toFixed(2)}"/>`); }) +
        times(220, () => { const x = r() * PW, y = r() * PH, a = r() * Math.PI * 2, l = 3 + r() * 4, c = r() > .5 ? "#dcbc68" : "#6e5a24";
          return wrap(x, y, 8, (X, Y) => `<path d="M${n2(X)} ${n2(Y)}l${n2(Math.cos(a) * l)} ${n2(Math.sin(a) * l)}" stroke="${c}" stroke-width="1.1" opacity=".55" stroke-linecap="round"/>`); }) +
        times(26, () => { const x = r() * PW, y = r() * PH;
          return wrap(x, y, 4, (X, Y) => `<circle cx="${n2(X)}" cy="${n2(Y)}" r="${n2(1 + r() * 1.2)}" fill="#f3d983" opacity=".7"/>`); });
    },
    Forest(r) {
      return `<rect width="${PW}" height="${PH}" fill="#24401f"/>` +
        times(30, () => { const x = r() * PW, y = r() * PH, s = 12 + r() * 26, c = ["#2e5226", "#1b3318", "#33592a"][Math.floor(r() * 3)];
          return wrap(x, y, s, (X, Y) => `<circle cx="${n2(X)}" cy="${n2(Y)}" r="${n2(s)}" fill="${c}" opacity=".5"/>`); }) +
        times(90, () => { const x = r() * PW, y = r() * PH, a = r() * Math.PI * 2;
          return wrap(x, y, 6, (X, Y) => `<path d="M${n2(X)} ${n2(Y)}l${n2(Math.cos(a) * 4)} ${n2(Math.sin(a) * 4)}" stroke="#6b5530" stroke-width="1" opacity=".35"/>`); });
    },
    Water(r) {
      return `<rect width="${PW}" height="${PH}" fill="#215a8f"/>` +
        times(22, () => { const x = r() * PW, y = r() * PH, rx = 26 + r() * 40, ry = 18 + r() * 26, c = r() > .5 ? "#2b6ba5" : "#1a4a7a";
          return wrap(x, y, rx, (X, Y) => `<ellipse cx="${n2(X)}" cy="${n2(Y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="${c}" opacity=".45"/>`); }) +
        times(16, () => { const x = r() * PW, y = r() * PH;
          return wrap(x, y, 3, (X, Y) => `<circle cx="${n2(X)}" cy="${n2(Y)}" r="${n2(.7 + r() * 1.1)}" fill="#e2f4ff" opacity=".45"/>`); });
    },
    Flood(r) {
      return `<rect width="${PW}" height="${PH}" fill="#3a8784"/>` +
        times(120, () => { const x = r() * PW, y = r() * PH, a = r() * Math.PI * 2;
          return wrap(x, y, 6, (X, Y) => `<path d="M${n2(X)} ${n2(Y)}l${n2(Math.cos(a) * 4)} ${n2(Math.sin(a) * 4)}" stroke="#6fae5c" stroke-width="1.3" opacity=".45"/>`); }) +
        times(18, () => { const x = r() * PW, y = r() * PH, rx = 22 + r() * 30;
          return wrap(x, y, rx, (X, Y) => `<ellipse cx="${n2(X)}" cy="${n2(Y)}" rx="${n2(rx)}" ry="${n2(rx * .6)}" fill="#62bfd0" opacity=".3"/>`); });
    },
    // v0.160: pale wind-rippled dunes.
    Sand(r) {
      return `<rect width="${PW}" height="${PH}" fill="#d8b26a"/>` +
        times(18, () => { const x = r() * PW, y = r() * PH, rx = 30 + r() * 40, ry = 12 + r() * 16, c = r() > .5 ? "#e6c584" : "#c49a52";
          return wrap(x, y, rx, (X, Y) => `<ellipse cx="${n2(X)}" cy="${n2(Y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="${c}" opacity=".45"/>`); }) +
        times(26, () => { const x = r() * PW, y = r() * PH, w = 24 + r() * 30, b = 3 + r() * 4;
          return wrap(x, y, w, (X, Y) => `<path d="M${n2(X - w / 2)} ${n2(Y)}q${n2(w / 4)} ${n2(-b)} ${n2(w / 2)} 0t${n2(w / 2)} 0" fill="none" stroke="#b88c44" stroke-width="1.3" opacity=".5" stroke-linecap="round"/>`); }) +
        times(160, () => { const x = r() * PW, y = r() * PH;
          return wrap(x, y, 3, (X, Y) => `<circle cx="${n2(X)}" cy="${n2(Y)}" r="${n2(.5 + r() * .8)}" fill="${r() > .5 ? "#f7e2a8" : "#9c7438"}" opacity=".6"/>`); });
    },
    Mountain(r) {
      return `<rect width="${PW}" height="${PH}" fill="#857559"/>` +
        times(24, () => { const x = r() * PW, y = r() * PH, s = 14 + r() * 24, c = r() > .5 ? "#94846a" : "#6c5f4a";
          return wrap(x, y, s, (X, Y) => `<circle cx="${n2(X)}" cy="${n2(Y)}" r="${n2(s)}" fill="${c}" opacity=".45"/>`); }) +
        times(70, () => { const x = r() * PW, y = r() * PH, s = 1.5 + r() * 3, c = r() > .5 ? "#a99c88" : "#4d4439";
          return wrap(x, y, 6, (X, Y) => `<ellipse cx="${n2(X)}" cy="${n2(Y)}" rx="${n2(s)}" ry="${n2(s * .7)}" fill="${c}" opacity=".75"/>`); });
    },
  };

  // Textures are baked once into PNG images (a vector texture would be repainted from
  // scratch every time the board redraws, which made the game lag), and the same
  // <pattern> nodes are moved into each new board drawing.
  const baked = {};
  let patternNodes = null;
  function textureSvg(t, i) {
    const art = `<svg xmlns="${NS}" viewBox="0 0 ${PW} ${PH}" width="${PW * 2}" height="${PH * 2}">${GROUND_PAINT[t](seeded(7919 * (i + 3)))}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}`;
  }
  function buildPatterns() {
    return Object.entries(GROUND_TERRAINS).map(([t, id], i) => {
      const pattern = el("pattern", { id, patternUnits: "userSpaceOnUse", width: PW, height: PH });
      el("image", { href: baked[t] || textureSvg(t, i), width: PW, height: PH }, pattern);
      return pattern;
    });
  }
  function bakeTextures() {
    const entries = Object.keys(GROUND_TERRAINS);
    let left = entries.length;
    entries.forEach((t, i) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = PW * 2; canvas.height = PH * 2;
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          baked[t] = canvas.toDataURL("image/png");
        } catch (error) { console.warn("Tile texture:", error); }
        if (--left === 0) {
          for (const node of patternNodes || []) node.remove();
          patternNodes = null;
          try { decorate(); } catch {}
        }
      };
      img.onerror = () => { --left; };
      img.src = textureSvg(t, i);
    });
  }
  function ensureGroundDefs(board) {
    if (board.querySelector("#tlGroundPlains")) return;
    const defs = board.querySelector("defs") || board.insertBefore(document.createElementNS(NS, "defs"), board.firstChild);
    if (!patternNodes) patternNodes = buildPatterns();
    for (const node of patternNodes) defs.appendChild(node);
  }

  function tileHeight(h) {
    const spec = tileSpec(terrainName(h));
    let height = spec.height || 0;
    try { if (typeof buildingAt === "function" && buildingAt(h)) height = Math.max(height, 5); } catch {}
    return height;
  }

  // The six neighbours, each with the edge of `h` it sits across (edge i runs from
  // corner i to corner i + 1 and faces 60 * i degrees).
  function edgeNeighbours(h) {
    const c = axialToPixel(h);
    return [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => {
      const n = { q: h.q + dq, r: h.r + dr };
      const p = axialToPixel(n);
      const i = ((Math.round(Math.atan2(p.y - c.y, p.x - c.x) / (Math.PI / 3)) % 6) + 6) % 6;
      return { n, i, dx: p.x - c.x, dy: p.y - c.y };
    });
  }

  function hashKey(h) { let x = 0; for (const ch of key(h)) x = (x * 31 + ch.charCodeAt(0)) | 0; return x; }

  // A small tree drawn upright with its base at (0, 0); hgt is its height.
  function drawTree(g, kind, hgt, r) {
    el("ellipse", { cx: 0, cy: 0, rx: n2(hgt * .3), ry: 2.2, fill: "rgba(0, 0, 0, .35)" }, g);
    el("rect", { x: -1.1, y: -3.5, width: 2.2, height: 4, fill: "#4a3320" }, g);
    if (kind === "pine") {
      const w = hgt * .56;
      for (let i = 0; i < 3; i++) {
        const yb = -2.5 - i * hgt * .22, wi = w * (1 - i * .24), apex = yb - hgt * .42;
        P(g, `M${n2(-wi / 2)} ${n2(yb)}L${n2(wi / 2)} ${n2(yb)}L0 ${n2(apex)}Z`, { fill: "#1e4524", stroke: "rgba(5, 20, 8, .6)", "stroke-width": .5 });
        P(g, `M${n2(-wi / 2)} ${n2(yb)}L0 ${n2(yb)}L0 ${n2(apex)}Z`, { fill: "#2f6a35" });
      }
    } else {
      const rr = hgt * .33, cy = -hgt * .62;
      C(g, 0, n2(cy), n2(rr), { fill: r() > .5 ? "#2d5f2b" : "#3a6a2c", stroke: "rgba(5, 20, 8, .6)", "stroke-width": .5 });
      C(g, n2(-rr * .28), n2(cy - rr * .3), n2(rr * .55), { fill: "#5d9a4c", opacity: .75 });
    }
  }

  // A raised rock block whose top rises to a snow-capped point, all inside the tile.
  function drawMountain(g, c, angle) {
    const up = screenVec(0, -1, angle);
    const down = screenVec(0.5, 1, angle);
    const lift = 10, rise = 30;
    const base = corners(c, 0.94);
    const top = base.map((p) => ({ x: p.x + up.x * lift, y: p.y + up.y * lift }));
    const apex = { x: c.x + up.x * rise, y: c.y + up.y * rise };
    const ar = (angle * Math.PI) / 180;
    const sx = (x, y) => x * Math.cos(ar) - y * Math.sin(ar);
    const sy = (x, y) => x * Math.sin(ar) + y * Math.cos(ar);
    const light = { x: -0.6, y: -0.8 };
    const m = el("g", { class: "tl-mountain", "data-at": `${Math.round(c.x)},${Math.round(c.y)}` }, g);
    el("title", {}, m).textContent = "Mountain: impassable (no Unit can enter unless it has Flying).";
    el("polygon", { points: pts(corners(c).map((p) => ({ x: p.x + down.x * 5, y: p.y + down.y * 5 }))), fill: "rgba(0, 0, 0, .4)" }, m);
    const faceShade = (a, b) => {
      const mx = (a.x + b.x) / 2 - c.x, my = (a.y + b.y) / 2 - c.y;
      const X = sx(mx, my), Y = sy(mx, my), len = Math.hypot(X, Y) || 1;
      return { Y: Y / len, shade: 0.5 + 0.5 * ((X * light.x + Y * light.y) / len) };
    };
    // Cliffs on the faces turned towards the viewer.
    for (let i = 0; i < 6; i++) {
      const a = base[i], b = base[(i + 1) % 6];
      const { Y, shade } = faceShade(a, b);
      if (Y < -0.2) continue;
      const tone = Math.round(40 + shade * 50);
      el("polygon", { points: pts([a, b, top[(i + 1) % 6], top[i]]), fill: `rgb(${tone + 8}, ${tone + 2}, ${tone - 6})`, stroke: "rgba(0, 0, 0, .5)", "stroke-width": .6 }, m);
    }
    // The peaked top: six rock facets meeting at a snowy point, back facets first.
    const facets = [0, 1, 2, 3, 4, 5].map((i) => ({ i, ...faceShade(top[i], top[(i + 1) % 6]) })).sort((p, q) => p.Y - q.Y);
    const lerp = (p, f) => ({ x: apex.x + (p.x - apex.x) * f, y: apex.y + (p.y - apex.y) * f });
    for (const { i, shade } of facets) {
      const a = top[i], b = top[(i + 1) % 6];
      const tone = Math.round(70 + shade * 85);
      el("polygon", { points: pts([a, b, apex]), fill: `rgb(${tone + 6}, ${tone + 1}, ${tone - 7})`, stroke: "rgba(25, 20, 15, .45)", "stroke-width": .6, "stroke-linejoin": "round" }, m);
      const snow = Math.round(195 + shade * 50);
      const notch = lerp({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, .3);
      el("polygon", { points: pts([apex, lerp(a, .46), notch, lerp(b, .46)]), fill: `rgb(${snow - 6}, ${snow - 2}, ${snow})` }, m);
    }
  }

  // The ground only changes with the terrain, buildings or the board's turn, so it is
  // built once and put back as it is on every other redraw.
  let groundCache = null;
  function groundSignature(angle, cells) {
    let s = `${Math.round(angle)}|`;
    for (const h of cells) s += `${key(h)}:${terrainName(h)}:${tileHeight(h)};`;
    return s;
  }

  function drawGround(board, angle, cells) {
    ensureGroundDefs(board);
    const art = board.querySelector("#v055SyncedTileArt");
    const firstHex = board.querySelector("polygon.hex");
    const place = (node) => { if (art) art.after(node); else if (firstHex) firstHex.before(node); };
    const sig = groundSignature(angle, cells);
    const old = board.querySelector("#tlGround");
    if (groundCache && groundCache.sig === sig) {
      if (old && old !== groundCache.node) old.remove();
      if (groundCache.node.parentNode !== (art || firstHex)?.parentNode || !groundCache.node.isConnected) place(groundCache.node);
      return;
    }
    old?.remove();
    if (!art && !firstHex) return;
    const ground = el("g", { id: "tlGround" });
    place(ground);
    groundCache = { sig, node: ground };

    const known = new Map(cells.map((h) => [key(h), tileHeight(h)]));
    const terr = new Map(cells.map((h) => [key(h), terrainName(h)]));
    const ar = (angle * Math.PI) / 180;
    const screenY = (x, y) => x * Math.sin(ar) + y * Math.cos(ar);
    const screenX = (x, y) => x * Math.cos(ar) - y * Math.sin(ar);
    const down = screenVec(0, 1, angle);
    const light = { x: -0.6, y: -0.8 };
    const isWet = (t) => t === "Water" || t === "Flood";

    // 1. The terrain surfaces (a hair larger than the hex, so no seams show between them).
    const fills = el("g", { class: "tl-fills" }, ground);
    for (const h of cells) {
      const id = GROUND_TERRAINS[terr.get(key(h))];
      if (id) el("polygon", { points: pts(corners(axialToPixel(h), 1.02)), fill: `url(#${id})` }, fills);
    }
    // 2. Shores: sand and a line of foam where Water or Flood meets land.
    const shores = el("g", { class: "tl-shores" }, ground);
    for (const h of cells) {
      if (!isWet(terr.get(key(h)))) continue;
      const c = axialToPixel(h);
      const outer = corners(c, 0.985), inner = corners(c, 0.93);
      for (const { n, i } of edgeNeighbours(h)) {
        const nt = terr.get(key(n));
        if (!nt || isWet(nt)) continue;
        const a = outer[i], b = outer[(i + 1) % 6], a2 = inner[i], b2 = inner[(i + 1) % 6];
        el("path", { class: "tl-shore", d: `M${n2(a.x)} ${n2(a.y)}L${n2(b.x)} ${n2(b.y)}`, stroke: "rgba(214, 190, 128, .75)", "stroke-width": 3.2 }, shores);
        el("path", { class: "tl-shore", d: `M${n2(a2.x)} ${n2(a2.y)}L${n2(b2.x)} ${n2(b2.y)}`, stroke: "rgba(225, 245, 255, .35)", "stroke-width": 1.2 }, shores);
      }
    }
    // 3. Walls, trees and peaks, painted back to front.
    const items = [];
    for (const h of cells) {
      const c = axialToPixel(h);
      const t = terr.get(key(h));
      const spec = tileSpec(t);
      const own = known.get(key(h));
      const base = corners(c);
      const [r0, g0, b0] = own > 0 && t === "Plains" ? [124, 116, 102] : (spec.wall || [110, 90, 58]);
      for (const { n, i, dx, dy } of spec.block ? [] : edgeNeighbours(h)) {
        const len = Math.hypot(dx, dy) || 1;
        if (screenY(dx, dy) / len <= 0.2) continue;
        const other = known.has(key(n)) ? known.get(key(n)) : BOARD_BASE;
        const drop = Math.min(own - other, 12);
        if (drop <= 0) continue;
        const a = base[i], b = base[(i + 1) % 6];
        const shade = 0.55 + 0.45 * ((screenX(dx, dy) * light.x + screenY(dx, dy) * light.y) / len);
        const k = 0.55 + 0.4 * shade;
        items.push({ y: screenY((a.x + b.x) / 2, (a.y + b.y) / 2), draw: (g) => {
          const a2 = { x: a.x + down.x * drop, y: a.y + down.y * drop };
          const b2 = { x: b.x + down.x * drop, y: b.y + down.y * drop };
          el("polygon", { class: "tl-wall-shadow", points: pts([a2, b2, { x: b2.x + down.x * 3, y: b2.y + down.y * 3 }, { x: a2.x + down.x * 3, y: a2.y + down.y * 3 }]) }, g);
          el("polygon", { class: "tl-wall", points: pts([a, b, b2, a2]), fill: `rgb(${Math.round(r0 * k)}, ${Math.round(g0 * k)}, ${Math.round(b0 * k)})` }, g);
          if (own > 0) el("line", { class: "tl-lip", x1: a.x, y1: a.y, x2: b.x, y2: b.y }, g);
        } });
      }
      if (t === "Forest") {
        const r = seeded(hashKey(h));
        const spots = [];
        const turn = r() * Math.PI * 2;
        for (let k = 0; k < 6; k++) { const a = turn + k * Math.PI / 3 + (r() - .5) * .5, d = 19 + r() * 6; spots.push([Math.cos(a) * d, Math.sin(a) * d]); }
        for (let k = 0; k < 3; k++) { const a = turn + Math.PI / 6 + k * 2 * Math.PI / 3 + (r() - .5) * .4, d = 10 + r() * 3; spots.push([Math.cos(a) * d, Math.sin(a) * d]); }
        for (const [ox, oy] of spots) {
          const at = { x: c.x + ox, y: c.y + oy };
          const kind = r() < .6 ? "pine" : "broad", hgt = 15 + r() * 7, seed = r();
          items.push({ y: screenY(at.x, at.y), draw: (g) => { const tg = el("g", { class: "tl-tree", transform: upright(at, angle) }, g); drawTree(tg, kind, hgt, seeded(Math.floor(seed * 1e6))); } });
        }
      } else if (spec.block) {
        items.push({ y: screenY(c.x, c.y), draw: (g) => drawMountain(g, c, angle) });
      }
    }
    items.sort((a, b) => a.y - b.y);
    const stand = el("g", { class: "tl-stand" }, ground);
    for (const item of items) item.draw(stand);
  }

  // ---- effects -------------------------------------------------------------------------------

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
  const FLAME_GLYPH = "M0 5 C-4 5 -5 1 -3 -2 C-2 -4 -2 -6 -1 -8 C1 -5 4 -3 4 0 C4 3 2 5 0 5 Z";
  const TONGUE = "M0 0 C-9 0 -11 -10 -6 -18 C-4 -22 -5 -27 -2 -32 C1 -25 7 -22 8 -14 C9 -8 8 0 0 0 Z";

  defineEffect({
    id: "flame",
    at: flameInfo,
    draw(layer, h, angle, fire) {
      const c = axialToPixel(h);
      const id = `tlClip_${h.q}_${h.r}`.replace(/-/g, "m");
      const defs = layer.querySelector(":scope > defs") || el("defs", {}, layer);
      const clip = el("clipPath", { id }, defs);
      el("polygon", { points: pts(corners(c)) }, clip);
      const g = el("g", { class: `tl-fire${fire.left ? "" : " dying"}`, "clip-path": `url(#${id})` }, layer);
      el("title", {}, g).textContent = `Aflame (lit by ${fire.by}): 1 damage to other players' Units here at the start of their turn.`;
      // An overlay: the tile's own ground stays visible under a scorched rim and an ember glow.
      el("polygon", { class: "tl-scorch", points: pts(corners(c)), fill: "url(#tlScorch)" }, g);
      el("polygon", { class: "tl-heat", points: pts(corners(c)), fill: "url(#tlEmberGlow)" }, g);
      const up = el("g", { transform: upright(c, angle) }, g);
      // Flames lick up around the rim and leave the middle clear for a Unit standing there.
      [[-20, 23, 0.42, "d1"], [-9, 27, 0.5, "d2"], [3, 28, 0.56, "d0"], [14, 26, 0.48, "d1"], [24, 21, 0.4, "d2"],
       [-28, 10, 0.36, "d0"], [28, 9, 0.34, "d1"], [-27, -6, 0.3, "d2"], [27, -7, 0.3, "d0"]].forEach(([x, y, s, d]) => {
        const at = el("g", { transform: `translate(${x} ${y}) scale(${s})` }, up);
        const tongue = el("g", { class: `tl-tongue ${d}` }, at);
        P(tongue, TONGUE, { fill: "#e8430f", "fill-opacity": .9 });
        P(tongue, TONGUE, { fill: "#ff8a1a", transform: "translate(0 -1) scale(.72)" });
        P(tongue, TONGUE, { fill: "#ffd35a", transform: "translate(0 -1) scale(.42)" });
      });
      [[-14, 14, "d0"], [12, 16, "d1"], [-22, 2, "d2"], [21, 0, "d3"]].forEach(([x, y, d]) => C(up, x, y, 1.2, { class: `tl-spark ${d}`, fill: "#ffe08a" }));
      el("polygon", { class: "tl-burn-edge", points: pts(corners(c, 0.97)) }, g);
    },
    badge: (h, fire) => ({
      cls: "fire", glyph: FLAME_GLYPH, label: "1", pips: { left: Math.min(fire.left, fire.total), total: fire.total },
      title: `Flame (lit by ${fire.by}): a Unit here takes 1 damage at the start of its owner's turn, unless it belongs to ${fire.by}. Flameborn Units heal 1 instead. ${burnText(fire)}`
    }),
    row: (h, fire) => `<div class="tl-row fire"><b>Aflame</b> (lit by ${esc(fire.by)}). A Unit here takes <b>1 damage</b> at the start of its owner's turn, unless it belongs to ${esc(fire.by)}; Flameborn Units heal 1 instead. ${burnText(fire, true)} Flood puts it out.</div>`
  });

  defineEffect({
    id: "manaWell",
    at(h) { try { return typeof v061ManaWellAt === "function" ? v061ManaWellAt(h) : null; } catch { return null; } },
    // v0.149.6: a Mana Well is drawn as its own tile, not a small ring on the ground.
    draw(layer, h, angle, well) {
      const c = axialToPixel(h);
      let holder = null;
      try { holder = typeof v061ManaWellController === "function" ? v061ManaWellController(well) : null; } catch { holder = null; }
      const rim = holder ? SEAT_COLORS[holder] || "#f2c94c" : "#f2c94c";
      const defs = layer.querySelector(":scope > defs") || el("defs", {}, layer);
      if (!defs.querySelector("#tlWellGround")) {
        const g1 = el("radialGradient", { id: "tlWellGround", cx: "50%", cy: "50%", r: "60%" }, defs);
        el("stop", { offset: "0%", "stop-color": "#fff3b0" }, g1);
        el("stop", { offset: "22%", "stop-color": "#9d7bff" }, g1);
        el("stop", { offset: "62%", "stop-color": "#3a1f73" }, g1);
        el("stop", { offset: "100%", "stop-color": "#1b0f38" }, g1);
      }
      const g = el("g", { class: `tl-well-tile${holder ? " held" : ""}` }, layer);
      el("title", {}, g).textContent = `Mana Well${holder ? ` (held by ${holder})` : ""}: a Unit standing here at the start of its owner's turn gives +1 Mana that turn.`;
      el("polygon", { points: pts(corners(c, 0.98)), fill: "url(#tlWellGround)", stroke: rim, "stroke-width": 3.2, class: "tl-well-rim" }, g);
      el("polygon", { points: pts(corners(c, 0.78)), fill: "none", stroke: "#f2c94c", "stroke-width": 1.2, "stroke-opacity": .7, "stroke-dasharray": "3 3" }, g);
      // Rays from the centre to each corner.
      for (const p of corners(c, 0.74)) el("line", { x1: c.x, y1: c.y, x2: p.x, y2: p.y, stroke: "#ffe39a", "stroke-opacity": .35, "stroke-width": 1 }, g);
      // The gem, kept upright.
      const gem = el("g", { transform: upright(c, angle), class: "tl-well-gem" }, g);
      P(gem, "M0 -13 L9 -3 L0 13 L-9 -3 Z", { fill: "#7fe0ff", stroke: "#fff6c8", "stroke-width": 1.4 });
      P(gem, "M0 -13 L4 -3 L0 13 L-4 -3 Z", { fill: "#c9f4ff", "fill-opacity": .8 });
      P(gem, "M-9 -3 H9", { stroke: "#fff6c8", "stroke-width": .9, fill: "none" });
    },
    badge: () => ({ cls: "well", label: "+1 Mana", title: "Mana Well: a Unit standing here at the start of its owner's turn gives +1 Mana that turn.", emptyOnly: true }),
    row(h, well) {
      const unit = unitAt(h);
      const holder = unit?.alive ? unit.owner : null;
      return `<div class="tl-row well">◆ <b>Mana Well</b>${well.name ? ` (${esc(well.name)})` : ""}. A Unit standing here at the start of its owner's turn gives <b>+1 Mana</b> that turn. ${holder ? `Held by <b>${esc(holder)}</b>.` : "Nobody holds it."}</div>`;
    }
  });

  defineEffect({
    id: "building",
    at(h) { try { return typeof buildingAt === "function" ? buildingAt(h) || null : null; } catch { return null; } },
    draw(layer, h, angle, b) {
      const c = axialToPixel(h);
      const off = screenVec(0, -HEX_SIZE * 0.6, angle);
      const g = el("g", { class: "tl-building", transform: upright({ x: c.x + off.x, y: c.y + off.y }, angle) }, layer);
      el("title", {}, g).textContent = `${b.name} (${b.owner})`;
      const seat = SEAT_COLORS[b.owner] || "#d8c38a";
      el("rect", { x: -11, y: -8, width: 22, height: 15, rx: 4, fill: "rgba(20, 14, 6, .88)", stroke: seat, "stroke-width": 1.6 }, g);
      P(g, "M-7 5 L0 -5 L7 5 Z", { fill: "#e9d6a4", stroke: "#5a4626", "stroke-width": .8 });
      P(g, "M0 -5 V5 M-2 5 L0 1 L2 5", { fill: "#5a4626", stroke: "#5a4626", "stroke-width": .8 });
      P(g, "M0 -5 V-8 L4 -7 L0 -6", { fill: seat, stroke: seat, "stroke-width": .6 });
    },
    row(h, b) {
      const extra = b.name === "Encampment" ? `${esc(b.owner)} can place new Units here, as in its starting zone.` : esc(Object.keys(b.keywords || {}).map(ruleFor).filter(Boolean).join(" "));
      return `<div class="tl-row build"><b>${esc(b.name)}</b> (${esc(b.owner)}'s building). ${extra}</div>`;
    }
  });

  // ---- badges --------------------------------------------------------------------------------

  // v0.172: movement-cost badges ("−1 AP") shrink to a small "−1" until a unit is selected,
  // so a board full of water stays calm; the full label comes back when it matters.
  function unitSelected() { try { return typeof selectedUnit === "function" && !!selectedUnit(); } catch { return false; } }
  function drawBadge(layer, h, angle, spec) {
    if ((spec.cls === "water" || spec.cls === "flood") && /AP/.test(spec.label) && !unitSelected()) spec = { ...spec, label: spec.label.replace(/\s*AP$/, ""), compact: true };
    const c = axialToPixel(h);
    const off = screenVec(0, HEX_SIZE * 0.62, angle);
    const x = c.x + off.x;
    const y = c.y + off.y;
    const g = el("g", { class: `tl-badge ${spec.cls}${spec.compact ? " compact" : ""}`, transform: `rotate(${(-angle).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})` }, layer);
    const glyphW = spec.glyph ? 9 : 0;
    const pipsW = spec.pips ? spec.pips.total * 6 + 2 : 0;
    const width = spec.compact ? 18 : Math.max(22, spec.label.length * 5.4 + 12 + glyphW + pipsW);
    const left = x - width / 2;
    el("rect", { x: left, y: y - 6.5, width, height: 13, rx: 6.5 }, g);
    let cursor = spec.compact ? x - spec.label.length * 2.7 : left + 7;
    if (spec.glyph) { P(g, spec.glyph, { class: "tl-glyph", transform: `translate(${(cursor + 2).toFixed(2)} ${(y + 0.6).toFixed(2)}) scale(.95)` }); cursor += glyphW; }
    const textW = spec.label.length * 5.4;
    el("text", { x: cursor + textW / 2, y: y + 0.3 }, g).textContent = spec.label;
    cursor += textW + 3;
    if (spec.pips) for (let i = 0; i < spec.pips.total; i++) C(g, cursor + 2 + i * 6, y + 0.3, 2.1, { class: `tl-pip${i < spec.pips.left ? "" : " spent"}` });
    if (spec.title) el("title", {}, g).textContent = spec.title;
  }

  // ---- drawing ---------------------------------------------------------------------------------

  function motionOff() {
    try { return window.CornSoundMotion?.settings?.motion === false; } catch { return false; }
  }

  // v0.179.1: during a redraw new layers sit at the SVG root until the board
  // orientation step moves them into the (kept) rotated group. Reading the angle
  // there gave 0, then the follow-up pass read 90: the ground cache missed both
  // times and ~1,700 ground elements were rebuilt twice per redraw. Use the
  // angle of the group the layer is about to join.
  function intendedAngle(board, layer) {
    const group = board.querySelector("#boardOrientationGroupV053");
    if (group && layer.parentNode === board && board.__v178FreshRoot) return readBoardAngle(group);
    return readBoardAngle(layer.parentNode);
  }

  function drawAll(board, layer) {
    const angle = intendedAngle(board, layer);
    layer.replaceChildren();
    layer.classList.toggle("tl-still", motionOff());
    const occupied = new Set((state.units || []).filter((u) => u.alive).map((u) => key(u.pos)));
    const badges = [];
    const cells = allCells();
    drawGround(board, angle, cells);
    for (const h of cells) {
      const t = terrainName(h);
      const spec = tileSpec(t);
      if (spec.emblem) {
        const g = el("g", { class: `tl-emblem ${String(t).toLowerCase()}`, transform: upright(axialToPixel(h), angle) }, layer);
        spec.emblem(g);
      }
      let badge = null;
      for (const fx of EFFECTS) {
        const info = fx.at?.(h);
        if (!info) continue;
        try { fx.draw?.(layer, h, angle, info); } catch (error) { console.warn(`Tile effect ${fx.id}:`, error); }
        const b = fx.badge?.(h, info);
        if (b && !badge && !(b.emptyOnly && occupied.has(key(h)))) badge = b;
      }
      if (!badge && spec.badge && !occupied.has(key(h))) badge = spec.badge;
      if (badge) badges.push([h, badge]);
    }
    for (const [h, b] of badges) drawBadge(layer, h, angle, b);
    return angle;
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
        && /\b(vp-|bo-heat|bp-emblem|dm-flame|bp-hidden)/.test(anchor.nextElementSibling.getAttribute("class") || "")) anchor = anchor.nextElementSibling;
      const zones = board.querySelector("#zmLayer");
      if (zones) zones.before(layer);
      else if (anchor) anchor.after(layer);
      else board.appendChild(layer);
      const drawnAt = drawAll(board, layer);
      // The board is turned by moving its contents into a rotated group after
      // drawing: redraw once that has happened so pictures stay upright.
      queueMicrotask(() => { if (layer.isConnected && readBoardAngle(layer.parentNode) !== drawnAt) drawAll(board, layer); });
    } catch (error) {
      console.warn("Tile language:", error);
    }
  }

  if (typeof renderBoard === "function" && !renderBoard.__tlWrapped) {
    const previous = renderBoard;
    renderBoard = function () {
      const result = previous.apply(this, arguments);
      decorate();
      schedulePanel();
      return result;
    };
    renderBoard.__tlWrapped = true;
  }

  // ---- tile panel ---------------------------------------------------------------------------

  let pinned = null;

  function pointerHex(event) {
    // v0.180: a click passed on from the 3D board (or any click on a tile or Unit) names its
    // tile; the pointer's position only matches the 2D board, which the 3D view covers.
    const t = event.target;
    const hexEl = t?.closest?.("polygon.hex[data-q]");
    if (hexEl) return { q: Number(hexEl.dataset.q), r: Number(hexEl.dataset.r) };
    const unitId = t?.closest?.("[data-v067-unit-id]")?.dataset.v067UnitId;
    const unit = unitId && typeof state !== "undefined" ? state?.units?.find((u) => u.id === unitId) : null;
    if (unit?.pos) return { q: unit.pos.q, r: unit.pos.r };
    if (document.body.classList.contains("b3d-on")) return null;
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

  function tileHtml(h) {
    const t = terrainName(h) || "Plains";
    // v0.197: an effect can describe the whole tile (a Watchtower is a Mountain that isn't blocked).
    const spec = Object.assign({}, tileSpec(t), ...EFFECTS.map((fx) => { try { const info = fx.tile && fx.at?.(h); return info ? fx.tile(h, info) : null; } catch { return null; } }));
    const rows = [];
    const unit = typeof unitAt === "function" ? unitAt(h) : null;
    if (spec.preview) rows.push(`<div class="tl-row preview"><b>Planned tile</b>: not used in normal matches yet.${spec.plan ? ` Intended for: ${esc(spec.plan)}` : ""}</div>`);
    if (spec.block) rows.push(`<div class="tl-row block">⛔ <b>Blocked</b>: Units can't move onto or through this tile.</div>`);
    for (const fx of EFFECTS) {
      try {
        const info = fx.at?.(h);
        if (info && fx.row) rows.push(fx.row(h, info));
      } catch {}
    }
    try {
      for (const seat of ["P1", "P2", "P3", "P4", "P5", "P6"]) {
        if (state.players?.[seat] && typeof isPlayerZone === "function" && isPlayerZone(h, seat)) {
          rows.push(`<div class="tl-row"><b>${seat} starting zone</b>: ${seat} places new Units here.</div>`);
        }
      }
    } catch {}
    if (unit?.alive) {
      let hidden = "";
      try { if (window.CornForestCover?.inForestCover?.(unit)) hidden = ` · ${window.CornForestCover.coverText(unit).short}`; } catch {}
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
      <div class="tl-head"><div class="tl-swatch" style="background:${spec.swatch}">${esc(spec.icon)}</div><div><div class="tl-name">${esc(spec.name)}</div>${spec.cost ? `<div class="tl-cost">Move cost: ${esc(spec.cost)}</div>` : ""}</div></div>
      ${spec.preview && !spec.rule ? "" : `<div class="tl-rule">${esc(spec.rule)}</div>`}${rows.join("")}`;
  }

  let lastHtml = "";
  let lastTurnKey = "";
  // v0.179.1: the board redraw refreshes the panel on the next frame (once,
  // however many redraws ask): it measures the board, and doing that mid-redraw
  // forced an extra page layout each time.
  let panelQueued = false;
  function schedulePanel() {
    if (panelQueued) return;
    panelQueued = true;
    requestAnimationFrame(() => { panelQueued = false; refreshPanel(); });
  }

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
      lastTurnKey = turnKey; // v0.146.4: stays open across turns, so it can be read off-turn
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
    window.addEventListener("click", (event) => {
      const board = document.getElementById("boardSvg");
      if (!board || !board.contains(event.target)) return;
      const h = pointerHex(event);
      if (!h) return;
      // v0.158.16: clicking a unit shows its card in the Card Preview and keeps the tile
      // panel below it, showing the ground the unit stands on (playtest: "the tile
      // display should still be down below").
      const unit = typeof unitAt === "function" ? unitAt(h) : null;
      if (unit?.alive) { pinned = h; setTimeout(refreshPanel, 0); return; }
      // Clicking the shown (empty) tile again closes the panel.
      pinned = pinned && key(pinned) === key(h) ? null : h;
      setTimeout(refreshPanel, 0);
    }, true); // v0.146.4: on window, so it runs before the off-turn guards
    document.addEventListener("click", (event) => {
      if (event.target.closest?.("#tlPanel .tl-close")) { pinned = null; refreshPanel(); }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && pinned) { pinned = null; refreshPanel(); }
    });
  }

  // ---- keyword tooltips -----------------------------------------------------------------------

  // v0.158.2: words that card text uses but that are not card keywords, so hovering them
  // explains them too (the deckbuilder preview, the board panels). Tiles use their tile rule.
  const TERMS = {
    Finisher: "A faction's game-ending card. It can only be played once the condition written on it is met, so your opponent can see it coming and fight the setup.",
    Recycle: "Pay X Mana: discard this card from your hand and draw 1.",
    Strain: "You may pay 2 less Mana for this card. If you do, you start your next turn with 2 less Mana. Used automatically when you can't pay the full cost.",
    Empower: "You may pay X more Mana when you play this Unit. If you do, it enters with +2 Attack and +2 Health.",
    Bloom: "A Bloom effect happens at the start of your next turn, not straight away.",
    Foresight: "Look at the top X cards of your deck. Put 1 in your hand and the rest on the bottom.",
    Rally: "When this Unit is played, an adjacent ally may give up its AP this turn to power the effect.",
    LastWish: "Happens when this Unit dies, however it dies (Sacrifice included).",
    Slayer: "Triggers when this Unit kills an enemy. Slayer: Heal (X) heals X after a kill, and 1 on any hit that deals damage. Slayer: Attack (X) gains +X Attack and +1 Health after a kill.",
    Heal: "Restore up to X lost Health. Health never goes above its maximum.",
    Aura: "A lasting effect on nearby Units while this Unit is on the board.",
    ManaWell: "A Unit or Leader standing on a Mana Well at the start of your turn gives you +1 Mana (up to 11).",
    Encampment: "A Building. Its owner can place new Units next to it, as in their starting zone.",
    Summon: "Put a new Unit onto the board. It is not a card from your deck."
  };
  function termText(name) {
    if (TERMS[name]) return TERMS[name];
    const tile = TILES[name];
    return tile && name !== "Plains" ? `${tile.rule}${tile.cost ? ` Moving in: ${tile.cost}.` : ""}` : "";
  }

  let keywordIndex = null;
  function keywords() {
    if (keywordIndex) return keywordIndex;
    const names = new Set([...Object.keys(window.KEYWORD_DB || {}), ...Object.keys(typeof STATUS_RULES === "object" ? STATUS_RULES : {}),
      ...Object.keys(TERMS), ...Object.keys(TILES).filter((t) => termText(t))]);
    const index = new Map();
    for (const name of names) index.set(norm(name), name);
    keywordIndex = index;
    return index;
  }
  function norm(text) { return String(text).toLowerCase().replace(/[^a-z]/g, ""); }
  function ruleFor(name) {
    let text = "";
    try { if (typeof v062KeywordText === "function") text = v062KeywordText(name); } catch {}
    if (text && text !== "Keyword / ability.") return text;
    return window.KEYWORD_DB?.[name]?.text || (typeof STATUS_RULES === "object" ? STATUS_RULES[name] : "") || termText(name) || "";
  }
  // Every keyword or term named in a card's rules text, in order: [{ name, label, text }].
  function termsIn(text) {
    const { re, forms } = pattern();
    const seen = new Set();
    const out = [];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(String(text || "")))) {
      const name = forms.get(m[1]);
      if (seen.has(name)) continue;
      seen.add(name);
      const rule = ruleFor(name);
      if (rule) out.push({ name, label: window.KEYWORD_DB?.[name]?.label || pretty(name), text: rule });
    }
    return out;
  }
  function pretty(name) { return name.replace(/([a-z])([A-Z])/g, "$1 $2"); }
  // v0.180: the keyword inspector every card viewer shows (Deckbuilding, Harvest Run, Draft,
  // Foresight, the Deck/Graveyard window): one <li> per keyword the card carries, then one per
  // keyword or term its rules text names, each with its rule. Returns "" when there are none.
  function keywordRows(card) {
    const c = card || {};
    const rows = new Map();
    const add = (key, label, text, value) => {
      if (!text || text === "Keyword / ability." || rows.has(norm(key))) return;
      const n = Number(value);
      const usesX = /\bX\b/.test(text);
      const shown = n > 0 && usesX ? text.replace(/\bX\b/g, String(n)) : text;
      rows.set(norm(key), `<li><b>${esc(label)}${n > 1 || (n > 0 && usesX) ? ` (${n})` : ""}:</b> ${esc(shown)}</li>`);
    };
    for (const k of Object.keys(c.keywords || {}).filter((k) => c.keywords[k])) {
      const label = window.KEYWORD_DB?.[k]?.label || window.KEYWORD_DB?.[k]?.name || k.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (m) => m.toUpperCase());
      add(k, label, ruleFor(k), c.keywords[k]);
    }
    let terms = [];
    try { terms = termsIn(c.text); } catch {}
    for (const t of terms) {
      const safe = t.label.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
      const m = new RegExp(safe + ":?\\s*\\((\\d+)\\)").exec(c.text || "");
      add(t.name, t.label, t.text, m ? m[1] : (c.keywords || {})[t.name]);
    }
    return [...rows.values()].join("");
  }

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

  // v0.149.6: "X" in a rule is the number next to the keyword ("Static (1)").
  function valueNear(target) {
    const own = /\((\d+)\)|\b(\d+)\s*$/.exec(target.textContent || "");
    if (own) return own[1] || own[2];
    const after = target.nextSibling?.nodeType === 3 ? /^\s*\((\d+)\)/.exec(target.nextSibling.nodeValue || "") : null;
    return after ? after[1] : null;
  }
  function showTip(target, name) {
    let text = ruleFor(name);
    if (!text) return;
    const value = valueNear(target);
    text = value ? text.replace(/\bX\b/g, value) : text.replace(/\bX\b/g, "X (the number after the keyword)");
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
  const TEXT_SELECTORS = ["#dkPreviewModal .pv-text", "#dkCardView .pv-text", "#bfSide .bs-text", "#bhUnitCard .bh-text", "#setupScreen .su-ability", ".selected-showcase .showcase-text", ".bs-leader-ability",
    // v0.180: every card viewer's rules text gets hoverable keywords too.
    "#hrOverlay .hr-pv-text", "#hrOverlay .hr-c-text", "#draftOverlay .dr-text", ".dk-text", ".fs-text", ".pm-d-text",
    // v0.189.7: Leader rules text in the deckbuilder and the draft.
    ".dk-leader-text", "#draftOverlay .dr-sub"];
  let wordPattern = null;
  function pattern() {
    if (wordPattern) return wordPattern;
    const forms = new Map();
    for (const name of keywords().values()) {
      for (const form of new Set([name, pretty(name), pretty(name).replace(/ /g, "-"), ...(window.KEYWORD_DB?.[name]?.words || [])])) if (form.length > 3) forms.set(form, name);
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
      schedulePanel();
      return result;
    };
    render.__tlWrapped = true;
  }

  try { bakeTextures(); } catch (error) { console.warn("Tile textures:", error); }
  window.CornTileLanguage = { version: VERSION, redraw: decorate, tileHtml, refreshPanel, defineTile, defineEffect, tiles: TILES, effects: EFFECTS, termsIn, ruleFor, keywordRows };
})();
