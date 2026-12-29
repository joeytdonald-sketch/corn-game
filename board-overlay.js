// ---- v0.114 Board Overlay ----
// One control for everything drawn over the tiles. It replaces the separate
// "Threat Preview" toggle and the Map Filters panel:
//
//   Auto    - Danger when no unit is selected, Unit when one is
//   Danger  - where enemies can hit, shaded by how many threats reach a tile
//   Unit    - the selected unit's ranges (the old Map Filters layers)
//   Both    - unit ranges, with danger faded underneath
//   Off     - a clean board (default since v0.150.2), but for a Spell's reach while you aim it (v0.207)
//
// v0.187.0: the bar is one "Show ranges" button; its menu holds the five modes
// (in plain words), the seven per-layer toggles and, in 3-4 player games, the
// "Danger from" picker. Press T to cycle modes. Purely visual: no rules or game
// state change, and the choice is saved in this browser only.

const BO_MODES = ["auto", "danger", "unit", "both", "off"];
const BO_MODE_LABELS = { auto: "Automatic", danger: "Enemy danger", unit: "My Unit's ranges", both: "Both", off: "Nothing" };
const BO_MODE_HELP = {
  auto: "Enemy danger, then your Unit's ranges once you select one.",
  danger: "Where enemies can hit you. Darker red: more of them reach the tile.",
  unit: "Where the Unit you select can reach (choose which ranges below).",
  both: "Your Unit's ranges, with enemy danger faded underneath.",
  off: "A clean board. Only a Spell's reach shows, while you aim it."
};
// Setting, name, colour, and the class the board puts on its tiles. v0.207: the painted tiles hide those classes' own
// outlines, so board-pieces.js draws each range over them in this colour (Spells in their own violet), and the menu shows it.
const BO_LAYERS = [
  ["attackRange", "Attack", "#ffe27a", "preview-attack-range"],
  ["tauntRange", "Taunt", "#ff7c7c", "preview-taunt-range"],
  ["shieldArc", "Shield", "#8fb8ff", "preview-shield-arc"],
  ["reactiveRange", "Reactive", "#7edeff", "preview-reactive-range"],
  ["spellRange", "Spell", "#c89bff", "preview-spell-range"],
  ["auraRange", "Aura", "#7cf28c", "preview-aura-range"],
  ["absorbRange", "Absorb", "#2fd6c3", "preview-absorb-fuel"]
];
const BO_STORAGE_KEY = "cornBoardOverlayMode";

let boMode = (() => {
  try {
    const saved = localStorage.getItem(BO_STORAGE_KEY);
    return BO_MODES.includes(saved) ? saved : "off";
  } catch {
    return "off";
  }
})();
let boDangerFrom = "all";
let boThreatTotals = new Map();

function boHasSelectedUnit() {
  try { return typeof selectedUnit === "function" && !!state?.units && !!selectedUnit(); } catch { return false; }
}

// The mode actually drawn right now (Auto resolves to Danger or Unit).
function boEffectiveMode() {
  if (boMode !== "auto") return boMode;
  return boHasSelectedUnit() ? "unit" : "danger";
}

function boShowsDanger() {
  const mode = boEffectiveMode();
  return mode === "danger" || mode === "both";
}

function boShowsUnitLayers() {
  const mode = boEffectiveMode();
  return mode === "unit" || mode === "both";
}

function boMultiSeat() {
  return Number(state?.seatCount) > 2;
}

function boDangerSeats() {
  if (!boMultiSeat()) return [];
  const me = typeof v069ThreatPerspectivePlayer === "function" ? v069ThreatPerspectivePlayer() : state.activePlayer;
  const seats = window.CornMultiSeat?.seats ? window.CornMultiSeat.seats() : Object.keys(state.players || {});
  return seats.filter(seat => seat !== me && !(window.CornMultiSeat?.isEliminated?.(seat)));
}

function boSyncDangerFrom() {
  if (boDangerFrom !== "all" && !boDangerSeats().includes(boDangerFrom)) boDangerFrom = "all";
}

// ---- Hooks into the existing threat and range drawing ----

// The old Threat Preview reads this flag before drawing.
function boApplyThreatFlag() {
  try { v069ThreatPreviewEnabled = boShowsDanger(); } catch {}
}

// v0.207 (the user's call): a Spell's reach shows whenever a player aims one, even with "Show ranges" off.
// Not while a bot aims: its Spells land at once, and the tiles would only flash.
function boAimingSpell() {
  if (typeof mode === "undefined" || mode !== "spell_target") return false;
  const bots = typeof v058BotSeats === "function" ? v058BotSeats() : [];
  return !(bots || []).includes(state?.activePlayer);
}

const boPreviousShouldShowOverlay = shouldShowOverlay;
shouldShowOverlay = function(name) {
  if (!boShowsUnitLayers() && !(name === "spellRange" && boAimingSpell())) return false;
  return boPreviousShouldShowOverlay.apply(this, arguments);
};

const boPreviousEnemyUnits = v069EnemyUnits;
v069EnemyUnits = function() {
  const units = boPreviousEnemyUnits.apply(this, arguments);
  if (!boMultiSeat() || boDangerFrom === "all") return units;
  return units.filter(unit => unit.owner === boDangerFrom);
};

const boPreviousEnemyHandSpells = v069EnemyHandSpells;
v069EnemyHandSpells = function() {
  if (!boMultiSeat() || boDangerFrom === "all") return boPreviousEnemyHandSpells.apply(this, arguments);
  return (state.players[boDangerFrom]?.hand || [])
    .map(id => CARD_DB[id])
    .filter(card => card && card.type === "Spell");
};

// Record how many threats reach each tile while the preview is drawn, so the
// heat shading costs no extra work.
const boPreviousThreatSummary = v069ThreatSummaryForCell;
v069ThreatSummaryForCell = function(h) {
  const summary = boPreviousThreatSummary.apply(this, arguments);
  if (h && summary) {
    // Spell-source danger is hidden by the v0.97 privacy patch, so it is
    // left out of the count too.
    const total = (summary.attack?.length || 0) + (summary.moveAttack?.length || 0) + (summary.reactive?.length || 0);
    boThreatTotals.set(`${h.q},${h.r}`, total);
  }
  return summary;
};

function boDrawHeat() {
  const board = document.getElementById("boardSvg");
  if (!board) return;
  board.querySelectorAll(".bo-heat").forEach(el => el.remove());
  document.body.classList.toggle("bo-danger-faded", boEffectiveMode() === "both");
  if (!boShowsDanger() || typeof allCells !== "function") return;
  const cells = allCells();
  const polygons = Array.from(board.querySelectorAll("polygon.hex"));
  polygons.forEach((poly, idx) => {
    const h = cells[idx];
    const total = h ? boThreatTotals.get(`${h.q},${h.r}`) || 0 : 0;
    if (!total) return;
    const heat = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    heat.setAttribute("points", poly.getAttribute("points") || "");
    heat.setAttribute("class", `bo-heat bo-heat-${Math.min(total, 3)}`);
    heat.setAttribute("aria-hidden", "true");
    poly.parentNode.insertBefore(heat, poly.nextSibling);
  });
}

function boBeforeDraw() {
  boSyncDangerFrom();
  boApplyThreatFlag();
  boThreatTotals = new Map();
}

const boPreviousRenderBoard = renderBoard;
renderBoard = function() {
  boBeforeDraw();
  const result = boPreviousRenderBoard.apply(this, arguments);
  try { boDrawHeat(); } catch (error) { console.warn("Board overlay heat failed", error); }
  return result;
};

const boPreviousRender = render;
render = function() {
  boBeforeDraw();
  const result = boPreviousRender.apply(this, arguments);
  try { boDrawHeat(); } catch (error) { console.warn("Board overlay heat failed", error); }
  try { boRenderBar(); } catch (error) { console.warn("Board overlay bar failed", error); }
  try { boHideOldControls(); } catch (error) { console.warn("Board overlay cleanup failed", error); }
  return result;
};

// ---- The bar ----

function boSetMode(mode) {
  if (!BO_MODES.includes(mode)) return;
  boMode = mode;
  try { localStorage.setItem(BO_STORAGE_KEY, mode); } catch {}
  boRedraw();
}

function boCycleMode() {
  boSetMode(BO_MODES[(BO_MODES.indexOf(boMode) + 1) % BO_MODES.length]);
}

function boRedraw() {
  if (typeof render === "function" && window.state?.players) render();
  else boRenderBar();
}

// The bar sits in the Active Hand title bar, right of the mana pips. That
// strip is visible at every window size and never covers the board; the
// board area itself clips anything that overflows it.
function boBarHost() {
  const hand = document.getElementById("hand");
  return hand?.closest("details")?.querySelector(":scope > summary") || null;
}

function boEnsureLayersMenu() {
  let layers = document.getElementById("boardOverlayLayers");
  if (layers) return layers;
  // Lives on <body> with fixed positioning: inside the title bar it would be
  // clipped by the hand panel, and clicks would fold the panel away.
  layers = document.createElement("div");
  layers.id = "boardOverlayLayers";
  layers.className = "bo-layers bo-layers-menu";
  layers.hidden = true;
  layers.setAttribute("role", "dialog");
  layers.setAttribute("aria-label", "Show ranges");
  layers.innerHTML = `<div class="bo-menu-title">Show on the board</div>
    <div class="bo-menu-modes" role="radiogroup" aria-label="What to show">
      ${BO_MODES.map(mode => `<label class="bo-mode-row"><input type="radio" name="boModeV187" data-bo-mode="${mode}"><span><b>${BO_MODE_LABELS[mode]}</b><small>${BO_MODE_HELP[mode]}</small></span></label>`).join("")}
    </div>
    <label class="bo-from" hidden title="Show danger from one opponent">Danger from <select id="boardOverlayFrom"></select></label>
    <div class="bo-layers-title">Your Unit's ranges</div>
    <div class="bo-layer-grid">${BO_LAYERS.map(([key, label, color]) => `<label><input type="checkbox" data-bo-layer="${key}"><i class="bo-swatch" style="background:${color}"></i>${label}</label>`).join("")}</div>
    <div class="bo-menu-foot">Press <span class="bo-key">T</span> to switch between them.</div>`;
  document.body.appendChild(layers);
  layers.querySelectorAll("[data-bo-mode]").forEach(input => input.addEventListener("change", () => { if (input.checked) boSetMode(input.dataset.boMode); }));
  layers.querySelectorAll("[data-bo-layer]").forEach(input => input.addEventListener("change", () => {
    if (typeof overlaySettings !== "undefined" && input.dataset.boLayer in overlaySettings) {
      overlaySettings[input.dataset.boLayer] = input.checked;
      boRedraw();
    }
  }));
  layers.querySelector("#boardOverlayFrom").addEventListener("change", event => {
    boDangerFrom = event.target.value || "all";
    boRedraw();
  });
  return layers;
}

function boSetLayersOpen(open) {
  const layers = boEnsureLayersMenu();
  const btn = document.querySelector("#boardOverlayBar .bo-layers-btn");
  layers.hidden = !open;
  if (btn) btn.setAttribute("aria-expanded", String(open));
  if (!open || !btn) return;
  const r = btn.getBoundingClientRect();
  const width = layers.offsetWidth || 220;
  const height = layers.offsetHeight || 120;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
  // Open upwards over the board when there is room, otherwise downwards.
  const top = r.top - height - 6 >= 8 ? r.top - height - 6 : r.bottom + 6;
  layers.style.left = `${Math.round(left)}px`;
  layers.style.top = `${Math.round(top)}px`;
}

function boEnsureBar() {
  const host = boBarHost();
  if (!host) return null;
  let bar = document.getElementById("boardOverlayBar");
  if (bar && bar.parentElement === host) return bar;
  if (!bar) {
    bar = document.createElement("span");
    bar.id = "boardOverlayBar";
    bar.className = "bo-bar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Board overlay");
    // The legend sits before the button; the bot's "Arrows" toggle goes after it (planner-bot.js).
    bar.innerHTML = `
      <span class="bo-legend" aria-live="polite"></span>
      <button type="button" class="bo-ranges-btn bo-layers-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="boardOverlayLayers" title="Choose what to show over the board: enemy danger, your Unit's ranges, or nothing (T switches)">Show ranges ▾</button>`;
    // Clicks in the title bar would otherwise fold the hand panel away.
    bar.addEventListener("click", event => { event.preventDefault(); });
    bar.querySelector(".bo-layers-btn").addEventListener("click", () => boSetLayersOpen(boEnsureLayersMenu().hidden));
    document.addEventListener("click", event => {
      const layers = document.getElementById("boardOverlayLayers");
      if (layers && !layers.hidden && !layers.contains(event.target) && !event.target.closest?.(".bo-layers-btn")) boSetLayersOpen(false);
    });
    window.addEventListener("scroll", () => boSetLayersOpen(false), true);
  }
  host.appendChild(bar);
  return bar;
}

function boLegendHtml(mode) {
  const danger = `<span class="bo-swatch bo-swatch-heat"></span><b>⚔</b> attack <b>➜</b> move+attack <b>!</b> Reactive`;
  if (mode === "danger") return danger;
  if (mode === "unit") return boHasSelectedUnit() ? `<span class="bo-swatch bo-swatch-unit"></span>your unit's ranges` : "select a unit";
  if (mode === "both") return `<span class="bo-swatch bo-swatch-unit"></span>ranges over faded danger`;
  return "";
}

function boRenderBar() {
  const bar = boEnsureBar();
  if (!bar) return;
  // v0.179.1: the setup screen is shown/hidden with its "hidden" class; reading
  // offsetParent here forced a full page layout in the middle of every redraw.
  const setup = document.getElementById("setupScreen");
  const inMatch = !!window.state?.players && !(setup && !setup.classList.contains("hidden"));
  bar.hidden = !inMatch;
  if (!inMatch) {
    boSetLayersOpen(false);
    return;
  }

  const effective = boEffectiveMode();
  const menu = boEnsureLayersMenu();
  const btn = bar.querySelector(".bo-ranges-btn");
  btn.classList.toggle("on", boMode !== "off");
  btn.setAttribute("aria-label", `Show ranges: ${BO_MODE_LABELS[boMode]}${boMode === "auto" ? ` (${BO_MODE_LABELS[effective]} now)` : ""}`);
  menu.querySelectorAll("[data-bo-mode]").forEach(input => {
    const mode = input.dataset.boMode;
    input.checked = mode === boMode;
    input.closest(".bo-mode-row")?.classList.toggle("showing", boMode === "auto" && mode === effective);
  });
  menu.querySelectorAll("[data-bo-layer]").forEach(input => {
    input.checked = typeof overlaySettings !== "undefined" && !!overlaySettings[input.dataset.boLayer];
  });

  const fromLabel = menu.querySelector(".bo-from");
  const seats = boDangerSeats();
  fromLabel.hidden = !seats.length;
  if (seats.length) {
    const select = fromLabel.querySelector("select");
    const html = [`<option value="all">All</option>`, ...seats.map(seat => `<option value="${seat}">${seat}</option>`)].join("");
    if (select.dataset.html !== html) {
      select.dataset.html = html;
      select.innerHTML = html;
    }
    select.value = boDangerFrom;
  }
  const legend = boLegendHtml(effective);
  const legendEl = bar.querySelector(".bo-legend");
  if (legendEl.innerHTML !== legend) legendEl.innerHTML = legend;
}

// The old separate controls are replaced by the bar. They are hidden rather
// than removed, because older layers re-create some of them on render.
function boHideOldControls() {
  ["threatPreviewToggleV069", "threatPreviewPanelV069", "mapFiltersV089", "mapFiltersV088", "mapFiltersV087", "railThreatPreviewBtnV087"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("bo-retired");
    // Some old panels are forced visible with !important rules, which only
    // an inline !important style outranks.
    if (el.style.getPropertyPriority("display") !== "important") el.style.setProperty("display", "none", "important");
  });
  document.querySelectorAll("details > summary").forEach(summary => {
    if (/^\s*Tile \/ Threat Tools\s*$/i.test(summary.textContent || "")) summary.textContent = "Tile Tools";
  });
}

document.addEventListener("keydown", event => {
  if (event.key !== "t" && event.key !== "T") return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (!document.getElementById("boardOverlayBar") || document.getElementById("boardOverlayBar").hidden) return;
  event.preventDefault();
  boCycleMode();
});

window.addEventListener("resize", () => boSetLayersOpen(false));

function boInstallStyles() {
  if (document.getElementById("boStyles")) return;
  const style = document.createElement("style");
  style.id = "boStyles";
  style.textContent = `
    .bo-retired { display: none !important; }
    /* The bar floats right in the hand panel's title bar. When it wraps to a
       second line it must not hang below the title bar: #hand would then be
       squeezed beside the float down to a sliver. */
    summary:has(> #boardOverlayBar)::after { content: ""; display: block; clear: both; }
    /* In a narrow title bar drop the extras so the bar stays on one line and
       leaves the height to the cards. The legend is also in each mode's tooltip. */
    summary:has(> #boardOverlayBar) { container-type: inline-size; container-name: bo-host; }
    @container bo-host (max-width: 1000px) {
      .bo-bar .bo-legend { display: none; }
      .bo-bar { gap: 4px; margin-left: 6px; }
      .bo-bar button { padding-left: 4px; padding-right: 4px; }
      /* The mana pips share this line: drop their "P1 Mana" label and shrink them a little. */
      .mp-hand-mana .mp-seat { display: none; }
      .mp-hand-mana .mp-pip { width: 15px; height: 15px; }
    }
    .bo-bar {
      float: right; display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px;
      margin-left: 12px; max-width: 100%; font-size: 11px; color: #f1e2b6;
      text-transform: none; letter-spacing: normal; font-weight: 400; cursor: default;
    }
    .bo-bar[hidden] { display: none; }
    .bo-key { font-size: 10px; padding: 0 4px; border: 1px solid rgba(241, 226, 182, 0.45); border-radius: 4px; }
    .bo-bar button {
      font: inherit; font-size: 11px; line-height: 1.2; padding: 2px 7px; border-radius: 6px; cursor: pointer;
      color: #f1e2b6; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(214, 172, 82, 0.35);
    }
    .bo-bar button:hover { background: rgba(255, 255, 255, 0.12); }
    .bo-bar .bo-ranges-btn { min-height: 24px; padding: 3px 10px; font-weight: 700; }
    .bo-bar .bo-ranges-btn.on { border-color: #d6ac52; box-shadow: inset 0 0 0 1px rgba(214, 172, 82, 0.6); }
    .bo-from select { font: inherit; font-size: 11px; margin-left: 2px; }
    .bo-legend { opacity: 0.85; white-space: nowrap; }
    .bo-legend:empty { display: none; }
    .bo-legend b { font-weight: 700; }
    .bo-layers {
      position: fixed; z-index: 1000; display: flex; flex-direction: column; gap: 6px; width: 290px;
      padding: 10px 12px; border-radius: 10px; font-size: 12px; color: #f1e2b6;
      background: rgba(20, 16, 10, 0.97); border: 1px solid rgba(214, 172, 82, 0.5); box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55);
    }
    .bo-layers[hidden] { display: none; }
    .bo-menu-title, .bo-layers-title { font-weight: 700; color: #f6dc97; }
    .bo-layers-title { margin-top: 4px; padding-top: 6px; border-top: 1px solid rgba(214, 172, 82, 0.25); }
    .bo-menu-modes { display: flex; flex-direction: column; gap: 2px; }
    .bo-mode-row { display: flex; align-items: flex-start; gap: 8px; padding: 5px 6px; border-radius: 7px; cursor: pointer; }
    .bo-mode-row:hover { background: rgba(255, 255, 255, 0.07); }
    .bo-mode-row:has(input:checked) { background: rgba(214, 172, 82, 0.18); }
    .bo-mode-row input { margin: 2px 0 0; accent-color: #d6ac52; }
    .bo-mode-row b { display: block; font-size: 12.5px; }
    .bo-mode-row small { display: block; font-size: 11px; line-height: 1.3; opacity: 0.8; }
    .bo-mode-row.showing b::after { content: " (showing)"; font-weight: 400; opacity: 0.75; }
    .bo-layer-grid { display: grid; grid-template-columns: repeat(2, auto); gap: 4px 14px; }
    .bo-layers label { display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .bo-layers .bo-mode-row { align-items: flex-start; }
    .bo-from select { font: inherit; font-size: 12px; margin-left: 4px; }
    .bo-layers .bo-from[hidden] { display: none; }
    .bo-menu-foot { font-size: 11px; opacity: 0.7; }
    .bo-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
    .bo-layer-grid .bo-swatch { margin: 0 1px 0 0; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6); }
    .bo-swatch-heat { background: linear-gradient(90deg, rgba(255, 40, 40, 0.30), rgba(255, 40, 40, 0.70)); }
    .bo-swatch-unit { background: rgba(120, 190, 255, 0.6); }
    .bo-heat { pointer-events: none; stroke: none; }
    .bo-heat-1 { fill: rgba(255, 40, 40, 0.30); }
    .bo-heat-2 { fill: rgba(255, 40, 40, 0.45); }
    .bo-heat-3 { fill: rgba(255, 40, 40, 0.60); }
    body.bo-danger-faded .bo-heat { opacity: 0.45; }
    body.bo-danger-faded .hex.v069-threat-attack,
    body.bo-danger-faded .hex.v069-threat-move-attack,
    body.bo-danger-faded .hex.v069-threat-reactive { stroke-opacity: 0.35 !important; filter: none !important; }
    body.bo-danger-faded .v069-threat-mark { opacity: 0.4; }
  `;
  document.head.appendChild(style);
}

boInstallStyles();
if (window.state?.players && typeof render === "function") render();

window.CornBoardOverlay = {
  layers: BO_LAYERS,
  version: "0.114.0",
  mode: () => boMode,
  effectiveMode: boEffectiveMode,
  setMode: boSetMode,
  dangerFrom: () => boDangerFrom
};
