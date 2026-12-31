// v0.118 Phase 3 — tiles and units that show what they do.
//
// Tiles
//   - Forest, Mountain and Water get a drawn emblem instead of a tiny glyph,
//     and coordinate labels are hidden (press C to show them again).
//   - Mountains sit raised in a shadow; Mana Wells glow in their holder's colour.
//   - Move costs ("1 AP", "2 AP") on reachable tiles are larger and outlined.
//   - With a Forestwalk unit selected, reachable Forest tiles say "Hidden",
//     because the unit would get Forest cover there (see forest-cover.js).
// Units
//   - Attack and Health badges on every token (Health turns red when hurt).
//   - A facing wedge in the owner's colour, and for Shield units the shaded
//     front arc where Shield applies.
//   - Status icons (Poison, Stun, Root, Silence...) on the token's left edge.
//   - AP pips in a row along the top (they replace the sideways "2 AP" text);
//     Leaders drawn slightly larger.
//
// The board is drawn inside a rotated group, so every badge's position and
// text is laid out in screen space and converted back into the group's space.
(function () {
  "use strict";

  const VERSION = "0.118.0";
  const NS = "http://www.w3.org/2000/svg";
  const COORDS_KEY = "cornBoardShowCoords";
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const STATUS_ICONS = {
    Poison: { glyph: "☠", color: "#7bd389" },
    Stun: { glyph: "✷", color: "#ffd54a" },
    Root: { glyph: "⌀", color: "#c79a5b" },
    Silence: { glyph: "⊘", color: "#b9c2d0" },
    Nullify: { glyph: "∅", color: "#b9c2d0" },
    CloakSuppressed: { glyph: "◐", color: "#e0b0ff" },
    Slumber: { glyph: "z", color: "#9fb8ff" },
    Fused: { glyph: "◆", color: "#a8ecff" }, // v0.199.1: it only showed a small "F", unlike every other debuff
    Dragged: { glyph: "«", color: "#7fd6e8" }, // v0.209: Ondine's Undertow
    Melted: { glyph: "M", color: "#ff9a3c" } // v0.212: Karzul's Molten Blade
  };
  // v0.143: debuffs are drawn larger with a red rim, a turns-left number, and a
  // plain tooltip (playtest: "debuffs need to be way clearer").
  const DEBUFFS = new Set(["Poison", "Stun", "Root", "Fused", "Dragged", "Melted", "Silence", "Nullify"]);
  // v0.149.1: the card previews list these too (debuffBlock below).
  const PANEL_DEBUFFS = new Set([...DEBUFFS, "CloakSuppressed", "Slumber"]);
  const STATUS_HELP = {
    Poison: (v) => `Poisoned: takes ${v.value || 1} damage at the start of its owner's turn, ${v.duration != null ? `${v.duration} more turn${v.duration === 1 ? "" : "s"}` : "until Cleansed or Purged"}.`,
    Stun: () => "Stunned: can't move, attack or use actions.",
    Root: () => "Rooted: can't move, but can still attack.",
    Fused: (v) => `Fused in Glass: can't move, and takes 1 more damage from every attack and Spell. It can still attack. Ends at the end of ${v.byV192 || "its maker"}'s ${v.byV192 && v.byV192 === state?.activePlayer && v.endsV192 === 1 ? "turn" : "next turn"}.`,
    Dragged: () => "Dragged by Ondine: 1 less AP on its owner's next turn (at least 1).",
    Melted: () => "Melted: it has lost its Armour, Shield and Plate, and can't gain any until it is Cleansed.",
    Silence: () => "Silenced: loses its keywords and abilities.",
    Nullify: () => "Nullified: Silenced, and can't receive buffs.",
    CloakSuppressed: () => "Revealed: its Cloak is off, so it can be attacked and targeted.",
    Slumber: (v) => `Asleep: can't move or attack. It ${!(Number(v.value) > 0) ? "wakes at the start of its owner's next turn" : `sleeps through its owner's next ${Number(v.value) === 1 ? "turn" : `${Number(v.value)} turns`}, then wakes`}.`
  };
  const NAMES = { CloakSuppressed: "Revealed", Slumber: "Asleep" };

  // v0.149.1: a red "Debuffs" block for the card previews (playtest: debuffs not
  // clear enough on the card). Also flags standing in an enemy's fire.
  function debuffBlock(unit) {
    if (!unit) return "";
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const rows = [];
    for (const [name, value] of Object.entries(unit.statuses || {})) {
      if (!PANEL_DEBUFFS.has(name) || value === false || value == null) continue;
      const info = statusInfo(name, value);
      const icon = STATUS_ICONS[name] || { glyph: "!", color: "#ff8a7a" };
      const badge = name === "Poison" ? `${info.count} dmg` : info.turns != null ? `${info.turns} turn${info.turns === 1 ? "" : "s"}` : "";
      rows.push({ name: NAMES[name] || name, icon, badge, tip: info.tip });
    }
    const flame = state?.flames?.[`${unit.pos?.q},${unit.pos?.r}`];
    const flameborn = typeof hasKeyword === "function" ? hasKeyword(unit, "Flameborn") : !!unit.keywords?.Flameborn;
    if (flame && flame.by !== unit.owner && !flameborn) {
      rows.push({ name: "Burning", icon: { glyph: "🔥", color: "#ff9a4a" }, badge: "1 dmg", tip: "Standing in enemy fire: takes 2 damage at the start of its owner's turn unless it moves out." });
    }
    if (!rows.length) return "";
    return `<div class="cg-debuffs"><div class="cg-debuffs-head">Debuffs</div>${rows.map((r) =>
      `<div class="cg-debuff" title="${esc(r.tip)}"><span class="cg-debuff-icon" style="color:${r.icon.color}">${esc(r.icon.glyph)}</span>` +
      `<span class="cg-debuff-body"><b>${esc(r.name)}</b>${r.badge ? `<em>${esc(r.badge)}</em>` : ""}<small>${esc(r.tip)}</small></span></div>`).join("")}</div>`;
  }
  // v0.158.8: a green "Buffs" block for the card previews, listing each ally that buffed it.
  function buffBlock(unit) {
    const buffs = (unit && window.CornBuffs?.summary(unit)) || { list: [] };
    // v0.199.1: its own Mirage says whether it's ready or used this round.
    const mirage = unit && window.CornDuneborn?.mirageOf?.(unit);
    const own = mirage?.own ? `<div class="cg-buff${mirage.ready ? "" : " used"}"><span class="cg-buff-icon">≈</span><span class="cg-buff-body"><b>Mirage: ${mirage.ready ? "ready" : "used"}</b>` +
      `<small>${mirage.ready ? "ignores the next damage it would take" : `back at the start of ${unit.owner}'s next turn`}</small></span></div>` : "";
    const heads = window.CornEvolveScreen?.block(unit) || ""; // v0.213.0: the Heads it has grown and the ones to come
    if (!buffs.list.length && !own) return heads;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    return heads + `<div class="cg-buffs"><div class="cg-buffs-head">${buffs.list.length ? "Buffs from allies" : "Buffs"}</div>${own}${buffs.list.map((b) =>
      `<div class="cg-buff"><span class="cg-buff-icon">${b.mirage ? "≈" : "▲"}</span><span class="cg-buff-body"><b>${esc(b.from)}</b><small>${esc(window.CornBuffs.describe(b))}</small></span></div>`).join("")}</div>`;
  }
  function installPanelStyles() {
    if (document.getElementById("cgDebuffStyles")) return;
    const style = document.createElement("style");
    style.id = "cgDebuffStyles";
    style.textContent = `
      .cg-debuffs { margin: 6px 0; border: 1px solid rgba(255, 110, 90, .65); border-radius: 8px; background: rgba(120, 20, 15, .45); padding: 5px 7px; box-shadow: 0 0 8px rgba(255, 80, 60, .25) inset; }
      .cg-debuffs-head { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #ff9b8a; margin-bottom: 3px; }
      .cg-debuff { display: flex; gap: 7px; align-items: flex-start; padding: 3px 0; }
      .cg-debuff + .cg-debuff { border-top: 1px solid rgba(255, 120, 100, .2); }
      .cg-debuff-icon { flex: 0 0 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: rgba(0, 0, 0, .45); border: 1.5px solid #ff6b5a; font-size: 13px; font-weight: 900; }
      .cg-debuff-body { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; min-width: 0; }
      .cg-debuff-body b { color: #fff0ea; font-size: 13px; }
      .cg-debuff-body em { font-style: normal; font-size: 10.5px; font-weight: 800; color: #1d0805; background: #ff8a74; border-radius: 8px; padding: 0 6px; }
      .cg-debuff-body small { flex-basis: 100%; color: #f3cfc6; font-size: 11px; line-height: 1.3; }
      .cg-buffs { margin: 6px 0; border: 1px solid rgba(111, 224, 138, .6); border-radius: 8px; background: rgba(10, 60, 25, .45); padding: 5px 7px; }
      .cg-buffs-head { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #8ff0a5; margin-bottom: 3px; }
      .cg-buff.used { opacity: .6; }
      .cg-buff { display: flex; gap: 7px; align-items: flex-start; padding: 3px 0; }
      .cg-buff + .cg-buff { border-top: 1px solid rgba(111, 224, 138, .2); }
      .cg-buff-icon { flex: 0 0 22px; height: 22px; display: grid; place-items: center; border-radius: 5px; background: rgba(0, 0, 0, .45); border: 1.5px solid #6fe08a; color: #8ff0a5; font-size: 11px; }
      .cg-buff-body { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; min-width: 0; }
      .cg-buff-body b { color: #eafff0; font-size: 13px; }
      .cg-buff-body small { flex-basis: 100%; color: #c8efd3; font-size: 11px; line-height: 1.3; }
    `;
    document.head.appendChild(style);
  }
  function statusInfo(name, value) {
    const v = value && typeof value === "object" ? value : { value: typeof value === "number" ? value : 1 };
    const turns = Number.isFinite(Number(v.duration)) && v.duration != null ? Number(v.duration) : null;
    const rule = typeof STATUS_RULES === "object" && STATUS_RULES ? STATUS_RULES[name] : "";
    const help = STATUS_HELP[name] ? STATUS_HELP[name](v) : rule ? `${name}: ${rule}` : `${name}.`;
    const count = name === "Poison" ? (v.value || 1) : name === "Slumber" ? (Number(v.value) || 0) + 1 : turns; // Slumber: how many of its owner's turns begin until it wakes
    return { turns, count, tip: `${help}${turns != null ? ` ${turns} turn${turns === 1 ? "" : "s"} left.` : name === "Poison" ? " Lasts until removed." : ""}` };
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function el(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }

  function installStyles() {
    if (byId("bpStyles")) return;
    const style = document.createElement("style");
    style.id = "bpStyles";
    style.textContent = `
      #boardSvg text.terrain-icon { display: none !important; }
      body:not(.bp-show-coords) #boardSvg text.coord-label { display: none !important; }
      #boardSvg .bp-emblem { pointer-events: none; }
      #boardSvg polygon.hex.mountain { filter: drop-shadow(0 0 4px rgba(0, 0, 0, .75)); }
      #boardSvg text.move-cost-label {
        font-size: 12px !important; font-weight: 800 !important; fill: #fff6d6 !important;
        paint-order: stroke; stroke: rgba(10, 8, 4, .85); stroke-width: 3px; stroke-linejoin: round;
      }

      #boardSvg .mana-well-marker-v061 .mana-well-ring-v061 { stroke-width: 3; }
      ${Object.entries(SEAT_COLORS).map(([seat, color]) => `
      #boardSvg .mana-well-marker-v061[data-controller="${seat}"] .mana-well-ring-v061 { stroke: ${color} !important; filter: drop-shadow(0 0 6px ${color}); }`).join("")}
      #boardSvg .mana-well-marker-v061[data-controller="neutral"] .mana-well-ring-v061 { animation: bpWellPulse 2.4s ease-in-out infinite; }
      @keyframes bpWellPulse { 0%, 100% { stroke-opacity: .55; } 50% { stroke-opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { #boardSvg .mana-well-marker-v061 .mana-well-ring-v061 { animation: none !important; } }

      #boardSvg .bp-hidden-tag { pointer-events: none; }
      #boardSvg .bp-hidden-tag rect { fill: rgba(18, 60, 30, .92); stroke: #7ddc8f; stroke-width: 1; }
      #boardSvg .bp-hidden-tag text { fill: #d9ffe0; font: 800 7.5px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; }
      #boardSvg .bp-hidden-tag.fuses rect { fill: #1d4a5c; stroke: #a8ecff; }
      #boardSvg .bp-hidden-tag.fuses text { fill: #e2fbff !important; }
      #boardSvg .bp-way { fill: none; pointer-events: none; stroke-width: 3.5; stroke-linejoin: round; paint-order: stroke; }
      #boardSvg .bp-way.play { stroke: #27c7ff; fill: rgba(39, 199, 255, .16); }
      #boardSvg .bp-way.under { stroke: #7a4a08; stroke-dasharray: 7 4; fill: rgba(255, 214, 120, .22); }
      #boardSvg .bp-way.range { stroke: var(--c); stroke-width: 2.4; fill: none; }
      #boardSvg .bp-way.range.first { stroke-width: 3.2; fill: var(--c); fill-opacity: .2; }
      #boardSvg .bp-way.reach { stroke: rgba(222, 184, 255, .85); stroke-width: 1.8; fill: rgba(160, 84, 255, .3); }
      #boardSvg .bp-way.reach.target { stroke: #f7e4ff; stroke-width: 4.5; fill: rgba(190, 90, 255, .42); }
      #boardSvg .bp-way.moult { stroke: #b6f04a; stroke-width: 5; }
      #boardSvg .bp-hidden-tag.moult rect { fill: #2f4708; stroke: #b6f04a; }
      #boardSvg .bp-hidden-tag.moult text { fill: #f1ffd2 !important; }
      #boardSvg .bp-hidden-tag.shield rect { fill: #16305c; stroke: #8fb8ff; }
      #boardSvg .bp-hidden-tag.shield text { fill: #e6efff !important; }
      #boardSvg .bp-hidden-tag.under rect { fill: #4a3210; stroke: #f0c878; }
      #boardSvg .bp-hidden-tag.under text { fill: #fff0cf !important; }

      /* Unit tokens: replace the old HP plate, facing line and status letters. */
      #boardSvg g.unit-token rect.v067-hp-plate, #boardSvg g.unit-token text.v067-hp-text,
      #boardSvg g.unit-token line.facing, #boardSvg g.unit-token .v067-ap-text, #boardSvg .ready-ap-text-v062, #boardSvg g.unit-token .status-badge, #boardSvg g.unit-token .status-text { display: none !important; }
      #boardSvg g.unit-token[data-role="leader"] { transform-box: fill-box; transform-origin: center; transform: scale(1.14); }
      #boardSvg g.unit-token .v067-token-ring { stroke-width: 3 !important; }
      #boardSvg g.unit-token[data-role="leader"] .v067-token-ring { stroke-width: 4.5 !important; }
      #boardSvg .bp-leader-halo { fill-opacity: .22; stroke-width: 2; stroke-opacity: .7; animation: bpLeaderHalo 2.6s ease-in-out infinite; }
      @keyframes bpLeaderHalo { 0%, 100% { fill-opacity: .14; stroke-opacity: .45; } 50% { fill-opacity: .3; stroke-opacity: .95; } }
      #boardSvg .bp-leader-ring { fill: none; stroke: #f2c94c; stroke-width: 1.6; filter: drop-shadow(0 0 2px rgba(242, 201, 76, .9)); }
      #boardSvg .bp-leader-crown path { fill: #f2c94c; stroke: #5a3d05; stroke-width: 1.2; stroke-linejoin: round; filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, .8)); }
      #boardSvg .bp-leader-crown circle { fill: #fff3c2; stroke: #5a3d05; stroke-width: .8; }
      @media (prefers-reduced-motion: reduce) { #boardSvg .bp-leader-halo { animation: none; } }
      ${Object.entries(SEAT_COLORS).map(([seat, color]) => `
      #boardSvg g.unit-token.${seat.toLowerCase()} .v067-token-ring { stroke: ${color} !important; }`).join("")}
      #boardSvg .bp-piece { pointer-events: none; }
      #boardSvg .bp-badge text { font: 800 12px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; fill: #fff; }
      #boardSvg .bp-badge.atk circle { fill: #3a2a12; stroke: #f0b54a; stroke-width: 1.6; }
      #boardSvg .bp-badge.hp circle { fill: #2c1414; stroke: #e2685c; stroke-width: 1.6; }
      #boardSvg .bp-badge.hp.hurt circle { fill: #9c2a22; stroke: #ffb3a8; }
      #boardSvg .bp-shield-arc { fill: none !important; stroke: #d6ecff !important; stroke-width: 4.2 !important; stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(120, 190, 255, .9)); }
      #boardSvg .bp-shield-arc.under { stroke: rgba(8, 20, 40, .9) !important; stroke-width: 7.5 !important; filter: none; }
      #boardSvg .bp-shield-badge path { fill: #24476e !important; stroke: #d6ecff !important; stroke-width: 1.6 !important; stroke-linejoin: round; }
      #boardSvg .bp-plate path { fill: #8a4a22 !important; stroke: #ffd9b0 !important; stroke-width: 1.5 !important; stroke-linejoin: round; }
      #boardSvg .bp-plate text { font: 900 10px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; fill: #fff !important; }
      #boardSvg .bp-shield-badge text { font: 900 9px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; fill: #fff !important; }
      #boardSvg .bp-status circle { fill: rgba(12, 10, 8, .92); stroke-width: 1.3; }
      #boardSvg .bp-status text { font: 800 8px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; }
      #boardSvg .bp-status.debuff circle { stroke-width: 2.2; fill: rgba(60, 8, 8, .95); }
      #boardSvg .bp-status.debuff text { font-size: 10px; }
      #boardSvg .bp-status.bp-gear circle { stroke-width: 1.8; fill: rgba(40, 28, 6, .95); }
      #boardSvg .bp-status.bp-gear text { font-size: 9px; }
      #boardSvg .bp-status.bp-buff rect { fill: rgba(8, 40, 18, .95); stroke: #6fe08a; stroke-width: 1.8; }
      #boardSvg .bp-status.bp-buff text { font: 900 8px system-ui, sans-serif; fill: #8ff0a5 !important; text-anchor: middle; dominant-baseline: central; }
      #boardSvg .bp-mirage circle { fill: rgba(10, 44, 52, .95); stroke: #7fe6e0; stroke-width: 1.8; }
      #boardSvg .bp-mirage path { fill: none; stroke: #c9fffb; stroke-width: 1.9; stroke-linecap: round; }
      #boardSvg .bp-mirage text { font: 900 9px system-ui, sans-serif; fill: #fff !important; paint-order: stroke; stroke: #0a2c34; stroke-width: 2.4px; text-anchor: middle; dominant-baseline: central; }
      #boardSvg .bp-mirage.used { opacity: .65; }
      #boardSvg .bp-mirage.used circle { fill: rgba(30, 30, 30, .95); stroke: #8b8b8b; }
      #boardSvg .bp-mirage.used path { stroke: #a5a5a5; }
      #boardSvg .bp-mirage-ring { fill: none; stroke: #7fe6e0; stroke-width: 1.8; stroke-dasharray: 9 4 2 4; opacity: .85; pointer-events: none; }
      #boardSvg .bp-asleep image { filter: grayscale(.75) brightness(.55); }
      #boardSvg .bp-sleep rect { fill: #24365f; stroke: #9fb8ff; stroke-width: 1.3; }
      #boardSvg .bp-sleep text { fill: #eaf0ff !important; font: 700 10px system-ui, sans-serif; text-anchor: middle; dominant-baseline: middle; }
      #boardSvg .bp-status text.bp-status-count { font: 900 7px system-ui, sans-serif; fill: #fff !important; paint-order: stroke; stroke: #b00; stroke-width: 2px; }
      #boardSvg .bp-debuff-ring { fill: none; stroke: #ff4d4d; stroke-width: 2; stroke-dasharray: 3 2.5; opacity: .9; pointer-events: none; }
    `;
    document.head.appendChild(style);
  }

  // ---- geometry -------------------------------------------------------

  // The rotation (degrees) of the board group as seen on screen.
  // v0.179: worked out from the transform attributes up to the <svg> instead of
  // getCTM(), which forced a page layout in the middle of each redraw. Same
  // result (checked on every hex and piece in both board orientations).
  function screenAngle(node) {
    const chain = [];
    for (let n = node; n && n.nodeName !== "svg"; n = n.parentNode) chain.push(n);
    let m = new DOMMatrix();
    for (let i = chain.length - 1; i >= 0; i--) {
      const list = chain[i].transform?.baseVal;
      if (!list) continue;
      for (let j = 0; j < list.numberOfItems; j++) {
        const t = list.getItem(j).matrix;
        m = m.multiply(new DOMMatrix([t.a, t.b, t.c, t.d, t.e, t.f]));
      }
    }
    return Math.atan2(m.b, m.a) * 180 / Math.PI;
  }

  // A screen-space offset turned into the node's local space.
  function local(dx, dy, angle) {
    const a = -angle * Math.PI / 180;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }

  function upright(x, y, angle) {
    return `rotate(${(-angle).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`;
  }

  // ---- tiles ----------------------------------------------------------

  const EMBLEMS = {
    forest: (g) => {
      el("path", { d: "M-12 6 L-6.5 -6 L-1 6 Z M-3 8 L4 -10 L11 8 Z", fill: "rgba(14, 52, 24, .55)" }, g);
      el("path", { d: "M-7.3 6 h1.6 v3 h-1.6 Z M3.2 8 h1.6 v3.5 h-1.6 Z", fill: "rgba(40, 24, 10, .55)" }, g);
    },
    mountain: (g) => {
      el("path", { d: "M-13 9 L-3 -9 L2 -1 L5.5 -5 L13 9 Z", fill: "rgba(28, 28, 34, .6)" }, g);
      el("path", { d: "M-3 -9 L-6.4 -2.9 L-3.2 -4.6 L-0.6 -2.6 Z", fill: "rgba(255, 255, 255, .7)" }, g);
    },
    water: (g) => {
      const wave = "q3 -3.2 6 0 t6 0 t6 0";
      ["M-9 -5 ", "M-12 1 ", "M-6 7 "].forEach((start) => el("path", { d: start + wave, fill: "none", stroke: "rgba(225, 242, 255, .55)", "stroke-width": 1.8, "stroke-linecap": "round" }, g));
    }
  };

  function terrainKind(hex) {
    for (const kind of Object.keys(EMBLEMS)) if (hex.classList.contains(kind)) return kind;
    return null;
  }

  // v0.177.1: the centre comes from the hex's own corner points. getBBox() made the browser lay the
  // board out again for every hex (80 times a render), because each emblem's transform changes in between.
  function hexCentre(hex) {
    const nums = String(hex.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number);
    if (nums.length >= 12 && nums.every(Number.isFinite)) {
      let x = 0, y = 0, n = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) { minX = Math.min(minX, nums[i]); maxX = Math.max(maxX, nums[i]); minY = Math.min(minY, nums[i + 1]); maxY = Math.max(maxY, nums[i + 1]); n++; }
      if (n) return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    }
    const b = hex.getBBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }

  function decorateTiles(svg) {
    // Every hex sits in the same rotated group, so its angle is measured once, not once per hex.
    const angles = new Map();
    for (const hex of svg.querySelectorAll("polygon.hex")) {
      const kind = terrainKind(hex);
      const existing = hex.bpEmblem;
      if (!angles.has(hex.parentNode)) angles.set(hex.parentNode, screenAngle(hex));
      const angle = angles.get(hex.parentNode);
      const c = kind ? hexCentre(hex) : null;
      const transform = c ? `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)}) rotate(${(-angle).toFixed(2)}) translate(0 3)` : "";
      if (existing && existing.isConnected && existing.dataset.kind === kind) {
        // Later layers rotate the board after it is drawn, so keep the emblem upright.
        if (existing.getAttribute("transform") !== transform) existing.setAttribute("transform", transform);
        continue;
      }
      if (existing) existing.remove();
      hex.bpEmblem = null;
      if (!kind || !hex.parentNode) continue;
      const g = el("g", { class: `bp-emblem ${kind}`, transform });
      g.dataset.kind = kind;
      EMBLEMS[kind](g);
      // After the visual-pass bevel and rim, before the tile's labels.
      let after = hex;
      while (after.nextElementSibling && /\bvp-(bevel|rim)\b|\bbo-heat\b/.test(after.nextElementSibling.getAttribute("class") || "")) after = after.nextElementSibling;
      after.after(g);
      hex.bpEmblem = g;
    }
  }

  function forestCoverEligible(unit) {
    if (!unit || !unit.alive || unit.type === "Leader") return false;
    if (unit.statuses?.CloakSuppressed) return false;
    return typeof hasKeyword === "function" && hasKeyword(unit, "Forestwalk");
  }

  function decorateHiddenPreview(svg) {
    svg.querySelectorAll(".bp-hidden-tag, .bp-way").forEach((n) => n.remove());
    if (typeof legalCache === "undefined") return;
    // v0.201.0: a ring on the tiles a Unit can be played on away from its player zone (Tunnel, Rootgate, Muster…), and on
    // the tiles a Burrowed Unit can Tunnel to. The board's own marks are hard to see on Sand.
    const hexAt = (pos) => svg.querySelector(`polygon.hex[data-q="${pos.q}"][data-r="${pos.r}"]`);
    const ring = (hex, cls, size = 0.84, under = null) => {
      const c = hexCentre(hex);
      const points = String(hex.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number).map((n, i) => (i % 2 ? c.y + (n - c.y) * size : c.x + (n - c.x) * size).toFixed(1));
      const p = el("polygon", { class: `bp-way ${cls}`, points: points.join(" ") }, under?.parentNode || hex.parentNode);
      if (under) under.before(p);
      return p;
    };
    // v0.207: "My Unit's ranges". A tile in several ranges gets one ring inside the other.
    const token = svg.querySelector("#tlLayer") || svg.querySelector("g.unit-token"), rings = new Map(); // under the AP numbers
    for (const [, , color, mark] of window.CornBoardOverlay?.layers || []) {
      if (mark === "preview-spell-range") continue; // below, with its targets
      for (const hex of svg.querySelectorAll(`polygon.hex.${mark}`)) {
        const n = rings.get(hex) || 0;
        rings.set(hex, n + 1);
        ring(hex, n ? "range" : "range first", 0.93 - 0.1 * n, token).style.setProperty("--c", color);
      }
    }
    // v0.207: a Spell's reach, drawn over the painted tiles (which hide the board's own marks) and under the Units.
    const lit = svg.querySelectorAll("polygon.hex.preview-spell-range");
    if (lit.length) {
      const at = new Set();
      for (const u of legalCache.cardTargets || []) if (u?.pos) at.add(`${u.pos.q},${u.pos.r}`);
      for (const h of legalCache.spellTileTargets || []) at.add(`${h.q},${h.r}`);
      for (const hex of lit) ring(hex, at.has(`${hex.dataset.q},${hex.dataset.r}`) ? "reach target" : "reach", 0.93, token);
    }
    for (const pos of Array.isArray(legalCache?.spawns) ? legalCache.spawns : []) {
      if (typeof isPlayerZone !== "function" || isPlayerZone(pos, state.activePlayer)) continue;
      const hex = hexAt(pos);
      if (hex) ring(hex, "play");
    }
    // v0.205.0 Moult: the Hatchlings a Hydra can grow out of, with the Attack and Health it would have there.
    const moult = window.CornMoult, inHand = moult && typeof mode !== "undefined" && mode === "card" && selectedCardIndex != null ? CARD_DB[state.players[state.activePlayer]?.hand?.[selectedCardIndex]] : null;
    if (inHand && moult.fits(inHand, state.activePlayer)) for (const young of moult.hosts(state.activePlayer)) {
      const hex = hexAt(young.pos);
      if (!hex) continue;
      const c = hexCentre(hex), angle = screenAngle(hex), o = local(0, -25, angle), x = c.x + o.x, y = c.y + o.y, p = moult.preview(inHand, young);
      ring(hex, "moult");
      const above = svg.querySelector("g.unit-token")?.parentNode || hex.parentNode;
      const tag = el("g", { class: "bp-hidden-tag moult", transform: upright(x, y, angle) }, above);
      el("rect", { x: x - 27, y: y - 7, width: 54, height: 14, rx: 7 }, tag);
      el("text", { x, y }, tag).textContent = `MOULT ${p.attack}/${p.health}`;
    }
    // v0.207.0 Muster: a Unit without Shield gains it next to Darius.
    const picked = typeof mode !== "undefined" && mode === "card" && selectedCardIndex != null ? CARD_DB[state.players[state.activePlayer]?.hand?.[selectedCardIndex]] : null;
    for (const pos of (picked && window.CornSpawnPaths?.shieldTiles(picked, state.activePlayer)) || []) {
      const hex = hexAt(pos);
      if (!hex) continue;
      const c = hexCentre(hex), angle = screenAngle(hex), o = local(0, -19, angle), x = c.x + o.x, y = c.y + o.y;
      const tag = el("g", { class: "bp-hidden-tag shield", transform: upright(x, y, angle) }, hex.parentNode);
      el("rect", { x: x - 19, y: y - 6, width: 38, height: 12, rx: 6 }, tag);
      el("text", { x, y }, tag).textContent = "+SHIELD";
    }
    const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
    if (!unit) return;
    const hides = forestCoverEligible(unit);
    const moves = Array.isArray(legalCache?.moves) ? legalCache.moves : [];
    const forest = typeof Terrain !== "undefined" ? Terrain.FOREST : "Forest";
    for (const pos of moves) {
      // v0.199.1: a move onto an enemy's Glass is labelled too, so nobody is Fused by surprise.
      const fuses = !!window.CornDuneborn?.glassFuses?.(unit, pos);
      const under = !fuses && !!window.CornTunnel?.hop(unit, pos); // v0.201.0: a move under the Sand
      if (!fuses && !under && (!hides || typeof terrainAt !== "function" || terrainAt(pos) !== forest)) continue;
      const hex = hexAt(pos);
      if (!hex) continue;
      if (under) ring(hex, "under");
      const c = hexCentre(hex);
      const angle = screenAngle(hex);
      const o = local(0, -19, angle);
      const x = c.x + o.x;
      const y = c.y + o.y;
      const tag = el("g", { class: `bp-hidden-tag${fuses ? " fuses" : under ? " under" : ""}`, transform: upright(x, y, angle) }, hex.parentNode);
      el("rect", { x: x - 16, y: y - 6, width: 32, height: 12, rx: 6 }, tag);
      el("text", { x, y }, tag).textContent = fuses ? "FUSED" : under ? "TUNNEL" : "HIDDEN";
    }
  }

  // ---- units ----------------------------------------------------------

  function unitFor(token) {
    const id = token.dataset.v067UnitId;
    return (state?.units || []).find((u) => u.id === id) || null;
  }

  function tokenCentre(token) {
    const body = token.querySelector("circle.body");
    if (!body) return null;
    return { x: Number(body.getAttribute("cx")), y: Number(body.getAttribute("cy")), r: Number(body.getAttribute("r")) || 22 };
  }

  function badge(token, cls, value, at, angle) {
    const g = el("g", { class: `bp-piece bp-badge ${cls}`, transform: upright(at.x, at.y, angle) }, token);
    // v0.191.1: 25% bigger (r 8 -> 10, text 9.5 -> 12px) so Attack and Health read at a glance.
    el("circle", { cx: at.x, cy: at.y, r: 10 }, g);
    el("text", { x: at.x, y: at.y + 0.5 }, g).textContent = String(value);
    return g;
  }

  // Shield strength as combat uses it: printed or granted by an Aura, at least 1.
  function shieldValue(unit) {
    try {
      if (typeof hasKeyword !== "function" || !hasKeyword(unit, "Shield")) return 0;
      const own = typeof rawKeywordValue === "function" ? rawKeywordValue(unit, "Shield") || 0 : 0;
      const aura = typeof auraGrantedValue === "function" ? auraGrantedValue(unit, "Shield") || 0 : 0;
      return Math.max(own, aura, 1);
    } catch { return 0; }
  }

  function decorateToken(token) {
    token.querySelectorAll(".bp-piece").forEach((n) => n.remove());
    const unit = unitFor(token);
    const c = tokenCentre(token);
    if (!unit || !c) return;
    const angle = screenAngle(token);
    const at = (dx, dy) => { const o = local(dx, dy, angle); return { x: c.x + o.x, y: c.y + o.y }; };
    const seatColor = SEAT_COLORS[unit.owner] || "#ddd";

    // v0.205.0 Karzul's Molten Shield: a Shield arc over each side that has fire next to it.
    const king = window.CornMoltenKing;
    if (king && unit.keywords?.MoltenShield && !unit.statuses?.Melted && hasKeyword(unit, "MoltenShield")) king.sides(unit.pos).forEach((burning, i) => {
      if (!burning) return;
      const a = axialToPixel(unit.pos), b = axialToPixel(add(unit.pos, DIRECTIONS[i])), turn = Math.atan2(b.y - a.y, b.x - a.x), r = c.r + 7, half = Math.PI / 6 - 0.07;
      const pt = (t) => `${(c.x + r * Math.cos(t)).toFixed(2)},${(c.y + r * Math.sin(t)).toFixed(2)}`;
      const d = `M${pt(turn - half)} A${r} ${r} 0 0 1 ${pt(turn + half)}`;
      el("path", { class: "bp-piece bp-shield-arc under", d }, token);
      el("path", { class: "bp-piece bp-shield-arc", d }, token).appendChild(Object.assign(el("title"), { textContent: `Molten Shield: attacks from this side deal ${king.blocks()} less, while the tile here burns` }));
    });

    // Facing: a wedge on the ring, and the Shield front arc.
    const line = token.querySelector("line.facing");
    if (line) {
      const fx = Number(line.getAttribute("x2")) - c.x;
      const fy = Number(line.getAttribute("y2")) - c.y;
      const facing = Math.atan2(fy, fx);
      const pt = (r, a) => `${(c.x + r * Math.cos(a)).toFixed(2)},${(c.y + r * Math.sin(a)).toFixed(2)}`;
      const shield = shieldValue(unit);
      if (shield) {
        const r = c.r + 5, blocks = shield * (typeof SHIELD_BLOCK_PER_LEVEL === "number" ? SHIELD_BLOCK_PER_LEVEL : 2); // it said 1 where a hit loses 2
        // v0.212: Ondine's own Shield covers only the side she faces, a third as wide as the usual front.
        const slim = !!window.CornDuelist?.narrow(unit), half = slim ? Math.PI / 6 - 0.05 : Math.PI / 2;
        const a1 = facing - half;
        const a2 = facing + half;
        const d = `M${pt(r, a1)} A${r} ${r} 0 0 1 ${pt(r, a2)}`;
        el("path", { class: "bp-piece bp-shield-arc under", d }, token);
        el("path", { class: "bp-piece bp-shield-arc", d }, token).appendChild(Object.assign(el("title"), { textContent: `Shield ${shield}: attacks from this side deal ${blocks} less` }));
        // A shield emblem at the front, standing in for the facing wedge.
        const out = c.r + (slim ? 15 : 10), fx2 = c.x + out * Math.cos(facing); // further out over a small arc, so the arc shows
        const fy2 = c.y + out * Math.sin(facing);
        const g = el("g", { class: "bp-piece bp-shield-badge", transform: upright(fx2, fy2, angle) }, token);
        const x = fx2, y = fy2;
        el("path", { d: `M${x - 7},${y - 7.5} L${x + 7},${y - 7.5} L${x + 7},${y} Q${x + 7},${y + 6} ${x},${y + 9} Q${x - 7},${y + 6} ${x - 7},${y} Z` }, g);
        el("text", { x, y: y - 0.5 }, g).textContent = String(shield);
        el("title", {}, g).textContent = slim
          ? `Shield ${shield}, on one side only: attacks from the side she faces deal ${blocks} less damage. The other five sides are open.`
          : `Shield ${shield}: attacks from the front (the three sides under the arc) deal ${blocks} less damage`;
      } else el("polygon", {
        class: "bp-piece bp-facing",
        points: [pt(c.r + 9, facing), pt(c.r + 1, facing - 0.32), pt(c.r + 1, facing + 0.32)].join(" "),
        fill: seatColor, stroke: "rgba(0, 0, 0, .7)", "stroke-width": 1
      }, token);
    }

    // v0.150.6: Leaders stand out: a glowing halo in the seat colour behind the token,
    // a gold outer ring, and a gold crown above the AP pips.
    if (unit.type === "Leader") {
      const halo = el("circle", { class: "bp-piece bp-leader-halo", cx: c.x, cy: c.y, r: c.r + 9, fill: seatColor, stroke: seatColor }, null);
      token.insertBefore(halo, token.firstChild);
      el("circle", { class: "bp-piece bp-leader-ring", cx: c.x, cy: c.y, r: c.r + 2.5 }, token);
      const p = at(0, -c.r - 13);
      const g = el("g", { class: "bp-piece bp-leader-crown", transform: upright(p.x, p.y, angle) }, token);
      const x = p.x, y = p.y;
      el("path", { d: `M${x - 9},${y + 5} L${x - 10},${y - 4} L${x - 4.5},${y} L${x},${y - 7} L${x + 4.5},${y} L${x + 10},${y - 4} L${x + 9},${y + 5} Z` }, g);
      [[-10, -4], [0, -7], [10, -4]].forEach(([dx, dy]) => el("circle", { cx: x + dx, cy: y + dy, r: 1.7 }, g));
      el("title", {}, g).textContent = `${unit.owner}'s Leader: if it falls, ${unit.owner} is out`;
    }

    // AP pips: a row along the top.
    const pips = [...token.querySelectorAll("circle.v067-ap-pip")];
    pips.forEach((pip, i) => {
      const p = at((i - (pips.length - 1) / 2) * 6.5, -c.r - 3);
      pip.setAttribute("cx", p.x.toFixed(2));
      pip.setAttribute("cy", p.y.toFixed(2));
      pip.setAttribute("r", "2.6");
    });

    // Attack and Health.
    const atk = typeof attackValue === "function" ? attackValue(unit) : unit.attack;
    badge(token, "atk", atk, at(-15, c.r - 2), angle).appendChild(Object.assign(el("title"), { textContent: `Attack ${atk}` }));
    const hp = badge(token, `hp${unit.health < unit.maxHealth ? " hurt" : ""}`, Math.max(0, unit.health), at(15, c.r - 2), angle);
    hp.appendChild(Object.assign(el("title"), { textContent: `Health ${Math.max(0, unit.health)}/${unit.maxHealth}` }));

    // v0.196: a Dwarf's Plate, in copper on the upper right of the ring: it changes with every fight, so it has to show.
    const plate = window.CornDwarves?.plateOf(unit) || 0;
    if (plate) {
      const p = at(c.r * 0.74, -c.r * 0.74), g = el("g", { class: "bp-piece bp-plate", transform: upright(p.x, p.y, angle) }, token), { x, y } = p;
      el("path", { d: `M${x},${y - 8.5} L${x + 7.5},${y - 4.2} L${x + 7.5},${y + 4.2} L${x},${y + 8.5} L${x - 7.5},${y + 4.2} L${x - 7.5},${y - 4.2} Z` }, g);
      el("text", { x, y: y + 0.4 }, g).textContent = String(plate);
      el("title", {}, g).textContent = `Plate ${plate}: blocks ${plate} damage a hit (half of it at most) and wears down by ${window.CornDwarves.tuning.wear} after each fight`;
    }

    // v0.197: Skidbladnir. His wearer's own Health under the token, and his Legend Tokens on the upper left.
    const worn = unit.wornV197;
    if (worn) {
      const p = at(0, c.r + 9), left = Math.max(0, worn.hp), g = el("g", { class: "bp-piece bp-worn", transform: upright(p.x, p.y, angle) }, token);
      el("rect", { x: p.x - 13, y: p.y - 7, width: 26, height: 14, rx: 7 }, g);
      el("text", { x: p.x, y: p.y + 0.5 }, g).textContent = `♥${left}`;
      el("title", {}, g).textContent = `Worn by ${worn.unit.name}: ${left}/${worn.max} Health. ${worn.base.name.split(",")[0]} takes half of what it takes, rounded down; when it falls, he passes to the nearest Unit.`;
    }
    // v0.198: asleep. The piece goes dark and a label under it counts the turns until it wakes.
    const sleep = unit.statuses?.Slumber;
    token.classList.toggle("bp-asleep", !!sleep);
    if (sleep) {
      const info = statusInfo("Slumber", sleep), p = at(0, c.r + 15), g = el("g", { class: "bp-piece bp-sleep", transform: upright(p.x, p.y, angle) }, token);
      el("rect", { x: p.x - 18, y: p.y - 7.5, width: 36, height: 15, rx: 7.5 }, g);
      el("text", { x: p.x, y: p.y + 0.5 }, g).textContent = `zzz ${info.count}`;
      el("title", {}, g).textContent = info.tip;
    }
    const legend = Number(unit.keywords?.Legend) || 0;
    if (legend) {
      const p = at(-c.r * 0.8, -c.r * 0.8), most = window.CornDwarfLeaders?.tuning.legend || 15, g = el("g", { class: "bp-piece bp-legend", transform: upright(p.x, p.y, angle) }, token);
      el("circle", { cx: p.x, cy: p.y, r: 9 }, g);
      el("text", { x: p.x, y: p.y + 0.5 }, g).textContent = String(legend);
      el("title", {}, g).textContent = `${legend} of ${most} Legend Tokens: with ${most}, ${unit.owner} wins the game`;
    }

    // Status icons down the left edge.
    const statuses = Object.entries(unit.statuses || {}).filter(([, v]) => !!v)
      .filter(([name]) => name !== "Slumber").sort(([a], [b]) => (DEBUFFS.has(b) ? 1 : 0) - (DEBUFFS.has(a) ? 1 : 0));
    const debuffed = statuses.some(([name]) => DEBUFFS.has(name));
    token.classList.toggle("bp-debuffed", debuffed);
    if (debuffed) el("circle", { class: "bp-piece bp-debuff-ring", cx: c.x, cy: c.y, r: c.r + 3 }, token);
    statuses.slice(0, 3).forEach(([name, value], i) => {
      const meta = STATUS_ICONS[name] || { glyph: name[0], color: "#e8d8b0" };
      const bad = DEBUFFS.has(name);
      const info = statusInfo(name, value);
      const r = bad ? 8 : 6;
      const p = at(-c.r - (bad ? 8 : 6), -16 + i * (bad ? 17 : 12));
      const g = el("g", { class: `bp-piece bp-status${bad ? " debuff" : ""}`, transform: upright(p.x, p.y, angle) }, token);
      el("circle", { cx: p.x, cy: p.y, r, stroke: bad ? "#ff4d4d" : meta.color }, g);
      const t = el("text", { x: p.x, y: p.y + 0.4 }, g);
      t.style.setProperty("fill", meta.color, "important");
      t.textContent = meta.glyph;
      if (bad && info.count != null) {
        const n = el("text", { class: "bp-status-count", x: p.x + r - 1, y: p.y + r - 1 }, g);
        n.textContent = String(info.count);
      }
      el("title", {}, g).textContent = info.tip;
    });

    // v0.153: equipped Artifacts down the right edge, like the statuses on the left.
    const gear = (unit.artifacts || []).filter(Boolean);
    gear.slice(0, 3).forEach((name, i) => {
      const card = artifactByName(name);
      const p = at(c.r + 7, -16 + i * 15);
      const g = el("g", { class: "bp-piece bp-status bp-gear", transform: upright(p.x, p.y, angle) }, token);
      el("circle", { cx: p.x, cy: p.y, r: 7, stroke: "#f2c14e" }, g);
      const t = el("text", { x: p.x, y: p.y + 0.4 }, g);
      t.style.setProperty("fill", "#f2c14e", "important");
      t.textContent = gear.length > 3 && i === 2 ? `+${gear.length - 2}` : (name.replace(/^(the|a|an)\s+/i, "")[0] || "?").toUpperCase();
      el("title", {}, g).textContent = gear.length > 3 && i === 2
        ? `Equipped: ${gear.slice(2).join(", ")}`
        : `Equipped: ${name}${card?.text ? ` — ${card.text}` : ""}`;
    });

    // v0.158.8: buffs from allies (Warcry, buff spells, Leader bonuses) as one green badge
    // below the Artifacts: a rounded square, so it reads apart from the gold Artifact circles.
    // v0.199.1: a Mirage Veil isn't a stat, so it's left to the Mirage badge below.
    const buffs = window.CornBuffs?.summary(unit);
    if (buffs) buffs.list = buffs.list.filter((b) => !b.mirage);
    let rightSlot = Math.min(gear.length, 3);
    if (buffs && buffs.list.length) {
      rightSlot += 1;
      const label = buffs.attack && buffs.health ? `+${buffs.attack}/+${buffs.health}`
        : buffs.attack ? `+${buffs.attack}` : buffs.health ? `+${buffs.health}` : "▲";
      const w = Math.max(14, label.length * 5 + 5);
      const p = at(c.r + 7 + (w - 14) / 2, -16 + Math.min(gear.length, 3) * 15);
      const g = el("g", { class: "bp-piece bp-status bp-buff", transform: upright(p.x, p.y, angle) }, token);
      el("rect", { x: p.x - w / 2, y: p.y - 7, width: w, height: 14, rx: 3.5, ry: 3.5 }, g);
      const t = el("text", { x: p.x, y: p.y + 0.4 }, g);
      t.textContent = label;
      el("title", {}, g).textContent = `Buffed by allies:\n${buffs.list.map((b) => `${b.from}: ${window.CornBuffs.describe(b)}`).join("\n")}`;
    }

    // v0.199.1: Mirage (its own, a Mirage Veil or Heat Haze). A shimmering ring while it will ignore
    // a hit, and a badge with two heat-haze waves; grey once its own Mirage is used.
    const mirage = window.CornDuneborn?.mirageOf?.(unit);
    if (mirage) {
      const p = at(c.r + 9, rightSlot ? -15 + rightSlot * 15 : -5); // clear of the corner mark when it is alone
      if (mirage.blocks) el("circle", { class: "bp-piece bp-mirage-ring", cx: c.x, cy: c.y, r: c.r + 5.5 }, token);
      const g = el("g", { class: `bp-piece bp-mirage${mirage.blocks ? "" : " used"}`, transform: upright(p.x, p.y, angle) }, token);
      el("circle", { cx: p.x, cy: p.y, r: 9 }, g);
      for (const dy of [-2.6, 2.4]) el("path", { d: `M${p.x - 5},${p.y + dy} q2.5,-3.4 5,0 t5,0` }, g);
      if (mirage.blocks > 1) el("text", { x: p.x + 7, y: p.y + 7 }, g).textContent = String(mirage.blocks);
      el("title", {}, g).textContent = mirage.text + (mirage.veil ? ` (${mirage.from})` : "");
    }
  }

  // v0.186.11: Artifact cards by name, built once (was a scan of every card per badge per render).
  // Rebuilt when cards are added (Harvest Run forges enchanted Artifacts mid-run).
  let artifactNames = null, artifactCount = -1;
  function artifactByName(name) {
    const n = window.CARD_DB ? Object.keys(window.CARD_DB).length : 0;
    if (window.CARD_DB && n !== artifactCount) {
      artifactCount = n; artifactNames = new Map();
      for (const cd of Object.values(window.CARD_DB)) if (cd && cd.type === "Artifact" && !artifactNames.has(cd.name)) artifactNames.set(cd.name, cd);
    }
    return artifactNames?.get(name) || null;
  }

  // v0.214.0 (speed): render() draws the board and then calls this once more for what later layers changed, so the pieces were
  // built twice in every redraw. During a render() the first pass now does only the tiles; a renderBoard() on its own does it all.
  let rendering = 0;
  function decorate() {
    const svg = byId("boardSvg");
    if (!svg || typeof state === "undefined" || !state?.units) return;
    try {
      decorateTiles(svg);
      if (rendering) return;
      decorateHiddenPreview(svg);
      svg.querySelectorAll("g.unit-token").forEach(decorateToken);
    } catch (error) {
      console.warn("board-pieces: decorate failed", error);
    }
  }

  function wrapped(fn, whole = 0) {
    if (typeof fn !== "function" || fn.__bpWrapped) return fn;
    const next = function () {
      let result;
      rendering += whole;
      try { result = fn.apply(this, arguments); } finally { rendering -= whole; }
      decorate();
      return result;
    };
    next.__bpWrapped = true;
    return next;
  }

  function bindKeys() {
    try { if (localStorage.getItem(COORDS_KEY) === "1") document.body.classList.add("bp-show-coords"); } catch {}
    document.addEventListener("keydown", (event) => {
      const target = event.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "c" && event.key !== "C") return;
      const on = document.body.classList.toggle("bp-show-coords");
      try { localStorage.setItem(COORDS_KEY, on ? "1" : "0"); } catch {}
      try { if (typeof render === "function") render(); } catch {} // v0.186.13: coordinates are only drawn while shown
    });
  }

  installStyles();
  // Top-level function bindings in classic scripts can be reassigned from here.
  if (typeof renderBoard === "function") renderBoard = wrapped(renderBoard);
  if (typeof render === "function") render = wrapped(render, 1);
  bindKeys();
  decorate();
  installPanelStyles();
  window.CornBoardPieces = { version: VERSION, decorate, debuffBlock, buffBlock };
})();
