// v0.118 Phase 1 — board-first layout.
//
// On screens at least 1000x600 the board gets nearly the whole window:
//   - there is no top bar: turn info, Leader health and an always-visible card
//     preview sit in a left side panel (board-side-panel.js), using the space
//     the board leaves free beside it (the board is limited by height);
//   - the hand docks over the board's bottom edge: it rests as a short strip
//     (its title bar) and rises when hovered or focused;
//   - the Command Rail becomes a drawer, opened from a tab on the board's right
//     edge (or the R key; Escape closes it).
// Smaller screens keep the previous layout.
//
// The old layout pins sizes with !important rules on chained body classes, so
// these rules repeat the element ID to outrank them.
(function () {
  "use strict";

  const VERSION = "0.118.0";
  const MIN_WIDTH = 1000;
  const MIN_HEIGHT = 600;
  const RAIL_KEY = "cornBoardFirstRailOpen";
    const HAND_H = 232;
  const HAND_PEEK = 58;
  const HAND_PEEK_CARDS = 110;

  function byId(id) {
    return document.getElementById(id);
  }

  function installStyles() {
    if (byId("bfStyles")) return;
    const style = document.createElement("style");
    style.id = "bfStyles";
    style.textContent = `
      body.bf-wide {
        --bf-hand-h: ${HAND_H}px; --bf-hand-peek: ${HAND_PEEK}px;
        --bf-side-w: clamp(196px, 19vw, 290px);
      }
      /* v0.187.2: the resting hand shows the top of each card (cost and name), not just its title
         bar, so you can plan while looking at the board; hover still raises it. Short windows keep
         the slim strip so the board stays big. */
      @media (min-height: 720px) { body.bf-wide { --bf-hand-peek: ${HAND_PEEK_CARDS}px; } }

      /* No top bar: turn info and Leader health live in the side panel (board-side-panel.js). */
      html body.bf-wide #cg77Shell#cg77Shell {
        grid-template-rows: 0px minmax(0, 1fr) !important;
        grid-template-columns: minmax(0, 1fr) 0px !important;
        grid-template-areas: "top rail" "board rail" !important;
      }
      html body.bf-wide #cg77Top#cg77Top { display: none !important; }
      /* Shown in the side panel instead. */
      html body.bf-wide #winHelperV072, html body.bf-wide #turnBanner#turnBanner,
      html body.bf-wide #msSeatStrip#msSeatStrip { display: none !important; }
      /* The old info boxes lie under the side panel and the board, and showed through the gap between them. */
      html body.bf-wide #v062UnitInfoHud { visibility: hidden !important; }
      html body.bf-wide #cg77Board#cg77Board { grid-area: board !important; height: auto !important; min-height: 0 !important; }
      /* The board sits right of the side panel and above the resting hand strip, so nothing covers a tile. */
      html body.bf-wide #boardSvg#boardSvg {
        /* Margins keep end-zone Leader tokens clear of the panel and the drawer tab when width is the limit. */
        top: 0 !important; left: calc(var(--bf-side-w) + 12px) !important; width: calc(100% - var(--bf-side-w) - 46px) !important;
        height: calc(100% - var(--bf-hand-peek)) !important;
      }

      /* Hand: shares the board's grid cell, anchored to the bottom, and slides up. */
      html body.bf-wide #cg77Hand#cg77Hand {
        grid-area: board !important; align-self: end !important; position: relative !important;
        z-index: 70 !important; height: var(--bf-hand-h) !important; min-height: 0 !important;
        transform: translateY(calc(var(--bf-hand-h) - var(--bf-hand-peek)));
        transition: transform .2s ease, box-shadow .2s ease;
        box-shadow: 0 -8px 22px rgba(0, 0, 0, .45);
      }
      html body.bf-wide #cg77Hand#cg77Hand:hover,
      html body.bf-wide #cg77Hand#cg77Hand:focus-within,
      html body.bf-wide.bf-hand-pinned #cg77Hand#cg77Hand { transform: translateY(0); box-shadow: 0 -12px 30px rgba(0, 0, 0, .6); }
      @media (prefers-reduced-motion: reduce) { html body.bf-wide #cg77Hand#cg77Hand { transition: none; } }
      /* Let the card row use the docked panel's full height (older rules pin it at ~134px). */
      html body.bf-wide #cg77Hand #hand#hand,
      html body.bf-wide #cg77Hand #hand .traditional-zone-board {
        height: calc(var(--bf-hand-h) - 74px) !important; max-height: none !important; min-height: 0 !important;
      }
      html body.bf-wide #cg77Hand #hand .traditional-hand-area,
      html body.bf-wide #cg77Hand #hand .traditional-hand { height: 100% !important; max-height: none !important; min-height: 0 !important; }

      /* Command Rail: a drawer over the right side of the board. */
      html body.bf-wide #cg77Rail#cg77Rail {
        position: fixed !important; top: 0 !important; right: 0 !important; bottom: 0 !important;
        width: 320px !important; min-width: 320px !important; max-width: 320px !important; height: auto !important; max-height: none !important; z-index: 120 !important;
        overflow-y: auto !important; transform: translateX(100%); visibility: hidden;
        transition: transform .2s ease, visibility 0s linear .2s;
        box-shadow: -10px 0 28px rgba(0, 0, 0, .55);
      }
      html body.bf-wide.bf-rail-open #cg77Rail#cg77Rail {
        transform: translateX(0); visibility: visible; transition: transform .2s ease;
      }

      /* The drawer's handle: a tab in the board's empty top-right corner that travels with the drawer. */
      #bfRailToggle {
        display: none; position: fixed; top: 14px; right: 0; z-index: 130; padding: 14px 7px;
        writing-mode: vertical-rl; border-radius: 8px 0 0 8px;
        border: 1px solid rgba(240, 209, 130, .55); border-right: 0; background: rgba(16, 13, 8, .92);
        color: #f1e2b6; font: 700 12px/1 system-ui, sans-serif; letter-spacing: .06em; cursor: pointer;
        transition: right .2s ease;
      }
      #bfRailToggle:hover, #bfRailToggle:focus-visible { border-color: #f0d182; background: rgba(40, 31, 14, .95); }
      body.bf-wide #bfRailToggle { display: inline-flex; align-items: center; gap: 8px; }
      body.bf-wide.bf-rail-open #bfRailToggle { right: 320px; border-color: #f0d182; background: #3a2c10; }
      @media (prefers-reduced-motion: reduce) { #bfRailToggle, html body.bf-wide #cg77Rail#cg77Rail { transition: none !important; } }
    `;
    document.head.appendChild(style);
  }

  function railOpenPreference() {
    try {
      const saved = localStorage.getItem(RAIL_KEY);
      if (saved != null) return saved === "1";
    } catch {}
    return false;
  }

  function setRailOpen(open, persist = true) {
    document.body.classList.toggle("bf-rail-open", !!open);
    const toggle = byId("bfRailToggle");
    if (toggle) toggle.setAttribute("aria-expanded", String(!!open));
    if (persist) {
      try { localStorage.setItem(RAIL_KEY, open ? "1" : "0"); } catch {}
    }
  }

  function ensureRailToggle() {
    if (byId("bfRailToggle")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "bfRailToggle";
    button.setAttribute("aria-controls", "cg77Rail");
    button.title = "Card preview, action feed, turn actions, tools (R)";
    button.innerHTML = "<span aria-hidden=\"true\">☰</span> Command Rail";
    button.addEventListener("click", () => setRailOpen(!document.body.classList.contains("bf-rail-open")));
    document.body.appendChild(button);
  }

  function applyMode() {
    const wide = window.innerWidth >= MIN_WIDTH && window.innerHeight >= MIN_HEIGHT && !!byId("cg77Shell");
    const changed = wide !== document.body.classList.contains("bf-wide");
    document.body.classList.toggle("bf-wide", wide);
    if (changed && typeof render === "function" && typeof state !== "undefined" && state?.players) {
      // The board, card sizes and overlays depend on the new space.
      window.requestAnimationFrame(() => render());
    }
  }

  function bindKeys() {
    document.addEventListener("keydown", (event) => {
      if (!document.body.classList.contains("bf-wide")) return;
      const target = event.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape" && document.body.classList.contains("bf-rail-open")) {
        setRailOpen(false);
      } else if (event.key === "r" || event.key === "R") {
        setRailOpen(!document.body.classList.contains("bf-rail-open"));
      }
    });
  }

  function init() {
    installStyles();
    ensureRailToggle();
    setRailOpen(railOpenPreference(), false);
    applyMode();
    bindKeys();
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(applyMode, 120);
    });
    window.CornBoardFirst = { version: VERSION, setRailOpen, applyMode };
  }

  init();
})();
