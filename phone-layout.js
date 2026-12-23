// v0.168.1 — Phone screen space.
//
// phone-fit.js marks phones with html.pl-portrait / html.cg-phone-landscape. This file
// gives the board and the hand the space on those screens.
//
// Upright phone (the stacked layout, after "Play anyway"):
//   - no top bar: the Leader banners on the board already show both Leaders, and the
//     two Leader cards in it were squeezed to 28px slivers;
//   - the board is sized to the screen height as well as its width, so the hand always fits
//     below it, on short phones too;
//   - the hand's header is one row (Mana, then a small ◐ button that opens the overlay
//     choices), the deck and graveyard are slim tiles, and the cards get the rest;
//   - the little combat-forecast box under the board is hidden (the forecast still shows
//     when you aim an attack);
//   - with 3+ players the seat strip is a one-line row above the board instead of covering it.
// Phone held sideways (the board-first layout, scaled to fit):
//   - compact Leader banners (leader-banners.js) and a slimmer side panel;
//   - picking a card from the raised hand lets the hand drop, so the whole board is free to
//     choose where it goes (unless "Keep hand up" is on).
(function () {
  "use strict";

  const VERSION = "0.168.1";
  const root = document.documentElement;
  // Upright layout: phones held upright, and any narrow, tall window (a small browser window).
  const portrait = () => root.classList.contains("pl-portrait");
  function markPortrait() {
    const on = root.classList.contains("cg-phone-portrait") || (!root.classList.contains("cg-phone") && innerWidth <= 600 && innerHeight > innerWidth);
    if (on !== root.classList.contains("pl-portrait")) {
      root.classList.toggle("pl-portrait", on);
      if (typeof render === "function" && typeof state !== "undefined" && state?.players) requestAnimationFrame(() => { try { render(); } catch {} });
    }
  }
  markPortrait();
  window.addEventListener("resize", markPortrait);
  const landscape = () => root.classList.contains("cg-phone-landscape");

  const style = document.createElement("style");
  style.id = "phoneLayoutStyles";
  style.textContent = `
    /* ---------- upright phone ---------- */
    html.pl-portrait body #cg77Top#cg77Top { display: none !important; }
    html.pl-portrait body {
      --pl-hand: 178px;
      --pl-board-svg: min(calc(100vw * 985 / 780), calc(100dvh - var(--pl-hand) - 60px - var(--pl-strip, 0px)));
    }
    html.pl-portrait body.board-vertical-v053 #cg77Board#cg77Board {
      height: calc(var(--pl-board-svg) + 56px) !important; min-height: 0 !important; max-height: none !important;
    }
    html.pl-portrait body.board-vertical-v053 #cg77Board #cg80BoardCore #boardSvg#boardSvg {
      height: var(--pl-board-svg) !important;
    }
    html.pl-portrait body #cg77Board #cg80CombatInfo#cg80CombatInfo { display: none !important; }
    html.pl-portrait body #boardActionDockV084#boardActionDockV084 { left: auto !important; right: 6px !important; }

    html.pl-portrait body #cg77Hand#cg77Hand { height: var(--pl-hand) !important; min-height: 0 !important; }
    html.pl-portrait body #cg77Hand .board-hand-panel { top: 4px !important; bottom: 4px !important; height: auto !important; padding: 4px 8px 6px !important; }
    html.pl-portrait body #cg77Hand .board-hand-panel > summary {
      display: flex !important; align-items: center; gap: 6px; flex-wrap: nowrap; min-height: 0 !important; height: 28px !important;
      padding: 0 !important; margin: 0 0 4px !important; font-size: 0 !important; position: relative;
    }
    /* The "Active Hand" title is bare text in the summary: font-size 0 hides it, the Mana row keeps its size. */
    html.pl-portrait body #cg77Hand .board-hand-panel > summary > * { font-size: 11px; }
    html.pl-portrait body #cg77Hand .mp-hand-mana { margin: 0 !important; }
    html.pl-portrait body #cg77Hand .mp-seat { display: none !important; }
    html.pl-portrait body #cg77Hand #boardOverlayBar {
      display: none !important; position: absolute !important; right: 0 !important; top: 30px !important; bottom: auto !important; left: auto !important; z-index: 40;
      flex-wrap: wrap; gap: 6px; padding: 8px; width: auto !important; max-width: calc(100vw - 30px);
      border: 1px solid rgba(240, 209, 130, .55); border-radius: 10px; background: rgba(16, 13, 8, .96); box-shadow: 0 8px 24px rgba(0, 0, 0, .6);
    }
    html.pl-portrait body.pl-overlay-open #cg77Hand #boardOverlayBar#boardOverlayBar { display: flex !important; }
    #plOverlayBtn { display: none; }
    html.pl-portrait #plOverlayBtn {
      display: inline-flex; align-items: center; justify-content: center; margin-left: auto; width: 30px; height: 26px;
      border-radius: 8px; border: 1px solid rgba(240, 209, 130, .5); background: rgba(16, 13, 8, .85); color: #f1e2b6; font: 700 14px/1 system-ui, sans-serif;
    }
    html.pl-portrait body.pl-overlay-open #plOverlayBtn { background: #3a2c10; border-color: #f0d182; }

    html.pl-portrait body #cg77Hand #hand#hand,
    html.pl-portrait body #cg77Hand #hand .traditional-zone-board {
      height: calc(var(--pl-hand) - 52px) !important; max-height: none !important; min-height: 0 !important; overflow: visible !important;
    }
    html.pl-portrait body #cg77Hand #hand .traditional-zone-board { display: flex !important; gap: 6px !important; align-items: stretch; }
    html.pl-portrait body #cg77Hand #hand .pile-slot {
      flex: 0 0 44px !important; width: 44px !important; min-width: 0 !important; height: auto !important; padding: 4px 2px !important;
      display: flex !important; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      margin: 0 !important; top: 0 !important; transform: none !important; max-height: 100% !important; align-self: stretch;
    }
    /* The floating sound button would sit on the hand; sound is in ◐ and in Settings. */
    html.pl-portrait body > #smControls { display: none !important; }
    /* Full screen goes to the free corner left of End Turn (top right is the enemy banner). */
    html.pl-portrait body #fullscreenBtn.pl-moved { right: auto !important; }
    html.pl-portrait body #cg77Hand #hand .pile-slot > :not(.pile-label) { display: none !important; }
    html.pl-portrait body #cg77Hand #hand .pile-label { flex-direction: column !important; font-size: 9px !important; gap: 2px; text-align: center; }
    html.pl-portrait body #cg77Hand #hand .traditional-hand-area { flex: 1 1 auto !important; width: auto !important; min-width: 0 !important; height: 100% !important; }
    html.pl-portrait body #cg77Hand #hand .traditional-hand { height: 100% !important; max-height: none !important; overflow-x: auto !important; overflow-y: hidden !important; }
    html.pl-portrait body #cg77Hand #hand .traditional-card.v062-hand-card { height: calc(100% - 6px) !important; width: 86px !important; flex: 0 0 86px !important; }

    /* 3+ players: one scrolling line above the board, not over it. */
    html.pl-portrait body #leaderBanners.lb-multi { display: none !important; }
    html.pl-portrait body #msSeatStrip#msSeatStrip {
      position: relative !important; inset: auto !important; transform: none !important; display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important;
      overflow-x: auto !important; gap: 6px; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 4px 6px !important; z-index: 5;
    }
    html.pl-portrait body #msSeatStrip#msSeatStrip[hidden] { display: none !important; }
    html.pl-portrait body #msSeatStrip .ms-seat { flex: 0 0 auto; display: inline-block !important; white-space: nowrap; font-size: 10px !important; width: auto !important; }

    /* ---------- phone held sideways ---------- */
    html.cg-phone-landscape body.bf-wide { --bf-side-w: 184px; }
    /* Touch has no hover: the hand rises on a tap (pl-hand-up) instead of on hover or focus. */
    html.cg-phone-landscape body.bf-wide:not(.pl-hand-up):not(.bf-hand-pinned) #cg77Hand#cg77Hand:is(:hover, :focus-within) {
      transform: translateY(calc(var(--bf-hand-h) - var(--bf-hand-peek)));
    }
    html.cg-phone-landscape body.bf-wide.pl-hand-up #cg77Hand#cg77Hand { transform: translateY(0); box-shadow: 0 -12px 30px rgba(0, 0, 0, .6); }
    html.cg-phone-landscape body.bf-wide #bfSide .bs-art { max-height: 92px !important; }
    html.cg-phone-landscape body.bf-wide #bfSide .bs-art img { max-height: 92px !important; object-fit: cover; }
  `;
  document.head.appendChild(style);

  // Upright: the ◐ button opens the overlay choices (Auto, Danger, Unit, Both, Off, Layers).
  function ensureOverlayButton() {
    const summary = document.querySelector("#cg77Hand .board-hand-panel > summary");
    if (!summary || document.getElementById("plOverlayBtn")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "plOverlayBtn";
    btn.textContent = "◐";
    btn.title = "Board overlays and sound";
    btn.setAttribute("aria-label", "Board overlays and sound");
    btn.addEventListener("click", (event) => {
      event.preventDefault(); // a click in a <summary> would fold the hand away
      event.stopPropagation();
      document.body.classList.toggle("pl-overlay-open");
    });
    summary.appendChild(btn);
  }
  document.addEventListener("click", (event) => {
    if (!document.body.classList.contains("pl-overlay-open")) return;
    if (event.target.closest?.("#boardOverlayBar, #plOverlayBtn, .bo-layers-menu")) return;
    document.body.classList.remove("pl-overlay-open");
  }, true);

  // Upright, 3+ players: the seat strip goes above the board.
  function placeSeatStrip() {
    const strip = document.getElementById("msSeatStrip");
    const board = document.getElementById("cg77Board");
    if (!strip || !board) return;
    if (portrait() && strip.nextElementSibling !== board) board.before(strip);
  }

  // Sideways: a tap on the lowered hand raises it (the tap does nothing else, so it can't open
  // the Mana or deck pop-ups by accident). Picking a card, or tapping outside the hand, lowers
  // it again so the whole board is free, unless "Keep hand up" is on.
  const sideways = () => landscape() && document.body.classList.contains("bf-wide");
  const handUp = (up) => document.body.classList.toggle("pl-hand-up", !!up);
  document.addEventListener("click", (event) => {
    if (!sideways()) return;
    const inHand = event.target.closest?.("#cg77Hand");
    const pinned = document.body.classList.contains("bf-hand-pinned");
    if (inHand && !pinned && !document.body.classList.contains("pl-hand-up") && !event.target.closest("#handPinBtn")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      handUp(true);
      return;
    }
    if (!inHand && !event.target.closest?.("[role=dialog], dialog, .pm-overlay")) { handUp(false); return; }
    if (inHand && event.target.closest(".traditional-card")) {
      setTimeout(() => {
        if (!pinned && typeof selectedCardIndex !== "undefined" && selectedCardIndex != null) { handUp(false); document.activeElement?.blur?.(); }
      }, 60);
    }
  }, true);

  // Upright: Full screen moves to the free corner left of End Turn (top right is the enemy banner).
  function placeFullscreen() {
    const fs = document.getElementById("fullscreenBtn");
    if (!fs) return;
    const dock = document.getElementById("boardActionDockV084")?.getBoundingClientRect();
    if (portrait() && dock && dock.height > 0) {
      fs.classList.add("pl-moved");
      fs.style.setProperty("top", `${Math.round(dock.top + (dock.height - fs.offsetHeight) / 2)}px`, "important");
      fs.style.setProperty("left", "10px", "important");
    } else if (fs.classList.contains("pl-moved")) {
      fs.classList.remove("pl-moved");
      fs.style.removeProperty("top");
      fs.style.removeProperty("left");
    }
  }

  // The seat strip's height comes off the board's, so the hand still fits on screen.
  function measureStrip() {
    const strip = document.getElementById("msSeatStrip");
    const h = portrait() && strip && !strip.hidden ? Math.round(strip.getBoundingClientRect().height) : 0;
    const want = `${h}px`;
    if (document.body.style.getPropertyValue("--pl-strip") !== want) {
      document.body.style.setProperty("--pl-strip", want);
      if (typeof msFitBoardView === "function") requestAnimationFrame(() => { try { msFitBoardView(); } catch {} });
    }
  }

  function tick() {
    try { markPortrait(); ensureOverlayButton(); placeSeatStrip(); measureStrip(); placeFullscreen(); } catch (error) { console.warn("phone-layout", error); }
  }
  setInterval(tick, 500);
  window.addEventListener("scroll", () => { if (portrait()) placeFullscreen(); }, { passive: true });
  tick();
  window.CornPhoneLayout = { version: VERSION };
})();
