// ---- v0.114 Board Overlay ----
// One control for everything drawn over the tiles. It replaces the separate
// "Threat Preview" toggle and the Map Filters panel:
//
//   Auto    - Danger when no unit is selected, Unit when one is (default)
//   Danger  - where enemies can hit, shaded by how many threats reach a tile
//   Unit    - the selected unit's ranges (the old Map Filters layers)
//   Both    - unit ranges, with danger faded underneath
//   Off     - a clean board
//
// The seven per-layer toggles live in a small "Layers" menu. In 3-4 player
// games a "Danger from" picker narrows danger to one opponent. Press T to
// cycle modes. Purely visual: no rules or game state change, and the choice
// is saved in this browser only.

const BO_MODES = ["auto", "danger", "unit", "both", "off"];
const BO_MODE_LABELS = { auto: "Auto", danger: "Danger", unit: "Unit", both: "Both", off: "Off" };
const BO_MODE_HELP = {
  auto: "Danger when nothing is selected; your unit's ranges when you select one.",
  danger: "Where enemies can hit. Darker red means more threats reach the tile.",
  unit: "Ranges of the selected unit. Choose which in Layers.",
  both: "Selected unit's ranges, with enemy danger faded underneath.",
  off: "No overlays on the board."
};
const BO_LAYERS = [
  ["attackRange", "Attack"],
  ["tauntRange", "Taunt"],
  ["shieldArc", "Shield"],
  ["reactiveRange", "Reactive"],
  ["spellRange", "Spell"],
  ["auraRange", "Aura"],
  ["absorbRange", "Absorb"]
];
const BO_STORAGE_KEY = "cornBoardOverlayMode";

let boMode = (() => {
  try {
    const saved = localStorage.getItem(BO_STORAGE_KEY);
    return BO_MODES.includes(saved) ? saved : "auto";
  } catch {
    return "auto";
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

const boPreviousShouldShowOverlay = shouldShowOverlay;
shouldShowOverlay = function(name) {
  if (!boShowsUnitLayers()) return false;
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

function boEnsureBar() {
  let bar = document.getElementById("boardOverlayBar");
  if (bar) return bar;
  const host = document.querySelector('[aria-label="Board play area"]');
  if (!host) return null;
  bar = document.createElement("div");
  bar.id = "boardOverlayBar";
  bar.className = "bo-bar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Board overlay");
  bar.innerHTML = `
    <div class="bo-head">
      <span class="bo-title">Board overlay</span>
      <span class="bo-key" title="Press T to cycle modes">T</span>
    </div>
    <div class="bo-modes" role="radiogroup" aria-label="Overlay mode">
      ${BO_MODES.map(mode => `<button type="button" role="radio" data-bo-mode="${mode}" title="${BO_MODE_HELP[mode]}">${BO_MODE_LABELS[mode]}</button>`).join("")}
    </div>
    <div class="bo-row">
      <button type="button" class="bo-layers-btn" aria-expanded="false" aria-controls="boardOverlayLayers">Layers ▾</button>
      <label class="bo-from" hidden>Danger from <select id="boardOverlayFrom"></select></label>
    </div>
    <div id="boardOverlayLayers" class="bo-layers" hidden>
      ${BO_LAYERS.map(([key, label]) => `<label><input type="checkbox" data-bo-layer="${key}"> ${label}</label>`).join("")}
    </div>
    <div class="bo-legend" aria-live="polite"></div>`;
  host.appendChild(bar);

  bar.querySelectorAll("[data-bo-mode]").forEach(btn => btn.addEventListener("click", () => boSetMode(btn.dataset.boMode)));
  const layersBtn = bar.querySelector(".bo-layers-btn");
  const layers = bar.querySelector("#boardOverlayLayers");
  layersBtn.addEventListener("click", () => {
    layers.hidden = !layers.hidden;
    layersBtn.setAttribute("aria-expanded", String(!layers.hidden));
  });
  document.addEventListener("click", event => {
    if (!layers.hidden && !bar.contains(event.target)) {
      layers.hidden = true;
      layersBtn.setAttribute("aria-expanded", "false");
    }
  });
  bar.querySelectorAll("[data-bo-layer]").forEach(input => input.addEventListener("change", () => {
    if (typeof overlaySettings !== "undefined" && input.dataset.boLayer in overlaySettings) {
      overlaySettings[input.dataset.boLayer] = input.checked;
      boRedraw();
    }
  }));
  bar.querySelector("#boardOverlayFrom").addEventListener("change", event => {
    boDangerFrom = event.target.value || "all";
    boRedraw();
  });
  return bar;
}

function boLegendHtml(mode) {
  const parts = [];
  if (mode === "danger" || mode === "both") {
    parts.push(`<span class="bo-swatch bo-swatch-heat"></span>Danger: <b>⚔</b> attack <b>➜</b> move+attack <b>!</b> Reactive`);
  }
  if (mode === "unit" || mode === "both") {
    parts.push(boHasSelectedUnit() ? `<span class="bo-swatch bo-swatch-unit"></span>Selected unit's ranges` : `Select a unit to see its ranges`);
  }
  if (!parts.length) parts.push("No overlays");
  return parts.join("<br>");
}

function boPositionBar(bar) {
  const dock = document.getElementById("boardActionDockV084");
  const host = bar.parentElement;
  if (!dock || !host || !dock.offsetWidth) {
    bar.style.top = "";
    bar.style.bottom = "8px";
    return;
  }
  const hostRect = host.getBoundingClientRect();
  const dockRect = dock.getBoundingClientRect();
  bar.style.bottom = "";
  bar.style.top = `${Math.round(dockRect.bottom - hostRect.top + 8)}px`;
  bar.style.left = `${Math.round(dockRect.left - hostRect.left)}px`;
}

function boRenderBar() {
  const bar = boEnsureBar();
  if (!bar) return;
  const inMatch = !!window.state?.players && !document.getElementById("setupScreen")?.offsetParent;
  bar.hidden = !inMatch;
  if (!inMatch) return;
  boPositionBar(bar);

  const effective = boEffectiveMode();
  bar.querySelectorAll("[data-bo-mode]").forEach(btn => {
    const mode = btn.dataset.boMode;
    const on = mode === boMode;
    btn.classList.toggle("on", on);
    btn.classList.toggle("showing", boMode === "auto" && mode === effective);
    btn.setAttribute("aria-checked", String(on));
  });
  bar.querySelector(".bo-title").textContent = boMode === "auto" ? `Board overlay · Auto: ${BO_MODE_LABELS[effective]}` : "Board overlay";

  bar.querySelectorAll("[data-bo-layer]").forEach(input => {
    input.checked = typeof overlaySettings !== "undefined" && !!overlaySettings[input.dataset.boLayer];
  });

  const fromLabel = bar.querySelector(".bo-from");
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
  bar.querySelector(".bo-legend").innerHTML = boLegendHtml(effective);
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

window.addEventListener("resize", () => {
  const bar = document.getElementById("boardOverlayBar");
  if (bar && !bar.hidden) boPositionBar(bar);
});

function boInstallStyles() {
  if (document.getElementById("boStyles")) return;
  const style = document.createElement("style");
  style.id = "boStyles";
  style.textContent = `
    .bo-retired { display: none !important; }
    .bo-bar {
      position: absolute; left: 8px; z-index: 90; width: 236px; box-sizing: border-box;
      padding: 8px 9px; border-radius: 10px; font-size: 12px; color: #f1e2b6;
      background: rgba(20, 16, 10, 0.92); border: 1px solid rgba(214, 172, 82, 0.45);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    }
    .bo-bar[hidden] { display: none; }
    .bo-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .bo-title { font-weight: 700; letter-spacing: 0.02em; }
    .bo-key { font-size: 10px; padding: 1px 5px; border: 1px solid rgba(241, 226, 182, 0.45); border-radius: 4px; opacity: 0.8; }
    .bo-modes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px; }
    .bo-bar button {
      font: inherit; font-size: 11px; padding: 4px 0; border-radius: 6px; cursor: pointer;
      color: #f1e2b6; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(214, 172, 82, 0.35);
    }
    .bo-bar button:hover { background: rgba(255, 255, 255, 0.12); }
    .bo-modes button.on { background: #d6ac52; color: #1d160b; font-weight: 700; border-color: #d6ac52; }
    .bo-modes button.showing { box-shadow: inset 0 -2px 0 #ffe08a; }
    .bo-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px; }
    .bo-layers-btn { padding: 3px 8px !important; }
    .bo-from select { font: inherit; font-size: 11px; margin-left: 3px; }
    .bo-layers {
      position: absolute; left: 0; right: 0; bottom: calc(100% + 6px);
      display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 8px; padding: 8px 9px; border-radius: 10px;
      background: rgba(20, 16, 10, 0.97); border: 1px solid rgba(214, 172, 82, 0.45); box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    }
    .bo-layers[hidden] { display: none; }
    .bo-layers label { display: flex; align-items: center; gap: 4px; cursor: pointer; }
    .bo-legend { margin-top: 6px; font-size: 11px; line-height: 1.45; opacity: 0.9; }
    .bo-legend b { font-weight: 700; }
    .bo-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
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
  version: "0.114.0",
  mode: () => boMode,
  effectiveMode: boEffectiveMode,
  setMode: boSetMode,
  dangerFrom: () => boDangerFrom
};
