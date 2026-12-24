// v0.128 — One game version everywhere, and buttons without painted words.
//
// Version
//   CORN_GAME_VERSION is the single version number for the whole game. The tab
//   title, the header, the Start Match badge and the match log export all read
//   it. Older code still sets its own "v0.36" / "v0.105" titles while loading;
//   the title is put back whenever that happens. History is in CHANGELOG.md.
//
// Buttons
//   The old button skin images (ui/buttons/*.png) have words painted into them
//   ("Open Setup", "Play Card", "End Turn"), which showed through behind any
//   button wider than its label. Buttons are now drawn with CSS: a bronze frame
//   for ordinary buttons, gold for main actions, ember for End Turn and red for
//   dangerous ones.
(function () {
  const VERSION = "0.189.0";
  window.CORN_GAME_VERSION = VERSION;
  const TITLE = `The Corn Game v${VERSION}`;

  function installStyles() {
    if (document.getElementById("uiPolishStyles")) return;
    const style = document.createElement("style");
    style.id = "uiPolishStyles";
    style.textContent = `
      body.corn-skin button,
      body.corn-skin .doc-link,
      body.corn-skin .file-button {
        background: linear-gradient(180deg, #4a3a1c 0%, #33270f 55%, #241a09 100%) !important;
        border: 1px solid rgba(216, 180, 93, .62);
        border-radius: 10px;
        color: #f7e7bd;
        box-shadow: inset 0 1px 0 rgba(255, 230, 160, .18), inset 0 -2px 0 rgba(0, 0, 0, .35), 0 3px 8px rgba(0, 0, 0, .4);
        text-shadow: 0 1px 2px rgba(0, 0, 0, .75);
      }
      body.corn-skin button:hover,
      body.corn-skin .doc-link:hover,
      body.corn-skin .file-button:hover {
        background: linear-gradient(180deg, #5c4823 0%, #3f3013 55%, #2c200b 100%) !important;
        border-color: rgba(242, 212, 136, .85);
        filter: none;
      }
      body.corn-skin button:disabled,
      body.corn-skin button:disabled:hover {
        background: linear-gradient(180deg, #2c2a24, #1c1a15) !important;
        border-color: rgba(160, 150, 120, .3);
        color: rgba(230, 220, 190, .55);
        box-shadow: none;
      }
      /* Main actions, and toggles that are switched on (older styles give
         these dark text, expecting a light background). */
      body.corn-skin button.primary-action,
      body.corn-skin #setupStartBtn,
      body.corn-skin #firstPlayStartBtn,
      body.corn-skin button.active,
      body.corn-skin button.on,
      body.corn-skin button.selected,
      body.corn-skin button[aria-pressed="true"] {
        background: linear-gradient(180deg, #d4a23a 0%, #a8771f 55%, #7c5512 100%) !important;
        border-color: #f2d488;
        color: #1f1405 !important;
        font-weight: 800;
        text-shadow: 0 1px 0 rgba(255, 236, 180, .45);
      }
      body.corn-skin button.primary-action:hover,
      body.corn-skin #setupStartBtn:hover,
      body.corn-skin #firstPlayStartBtn:hover,
      body.corn-skin button.active:hover,
      body.corn-skin button.on:hover,
      body.corn-skin button.selected:hover,
      body.corn-skin button[aria-pressed="true"]:hover {
        background: linear-gradient(180deg, #e6b44a 0%, #b98625 55%, #8a5f16 100%) !important;
      }
      body.corn-skin #endTurnBtn {
        background: linear-gradient(180deg, #c8682c 0%, #8f3f17 60%, #66290c 100%) !important;
        border-color: #f0a868;
        color: #fff1dc;
        text-shadow: 0 1px 2px rgba(0, 0, 0, .6);
      }
      body.corn-skin #endTurnBtn:hover {
        background: linear-gradient(180deg, #da7a38 0%, #a14a1c 60%, #74300f 100%) !important;
      }
      body.corn-skin button.danger {
        background: linear-gradient(180deg, #9d3e30 0%, #6e2419 60%, #4e1a16 100%) !important;
        border-color: rgba(255, 128, 104, .55);
      }
      .ui-version-badge { cursor: help; }
    `;
    document.head.appendChild(style);
  }

  function applyLabels() {
    if (document.title !== TITLE) document.title = TITLE;
    const header = document.querySelector("header.topbar p");
    if (header && !header.dataset.uiVersion) {
      header.dataset.uiVersion = VERSION;
      header.textContent = `v${VERSION} · local hotseat, playtest bot and private online rooms`;
    }
    const badge = document.querySelector("#setupScreen .setup-version");
    if (badge && badge.textContent !== `v${VERSION}`) {
      badge.textContent = `v${VERSION}`;
      badge.classList.add("ui-version-badge");
      badge.title = "Game version. Include it when reporting a bug.";
    }
  }

  function watchTitle() {
    const title = document.querySelector("title");
    if (!title || title.__uiWatched) return;
    title.__uiWatched = true;
    new MutationObserver(() => { if (document.title !== TITLE) document.title = TITLE; })
      .observe(title, { childList: true, characterData: true, subtree: true });
  }

  function init() {
    installStyles();
    applyLabels();
    watchTitle();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  setTimeout(init, 0);

  window.CornUiPolish = { version: VERSION };
})();

// v0.174.0: the board sleeps under full-screen menus.
// The game shell (#cg77Shell) stays in the page under every menu. Its board animations (Mana Well
// pulses, ready pulses) and, when it is switched on, the 3D board's frame loop kept running and
// repainting under the title screen, and the see-through menus (Versus Bot, How to play) showed the
// board behind them. While one of these screens covers the window, body gets "cg-menu-up": the
// shell is hidden (visibility only, so its layout and every measurement stay valid), its
// animations pause, and board3d.js skips drawing.
(function () {
  "use strict";
  const MENUS = ["#titleScreen", "#setupScreen", "#decksScreenV154", "#draftOverlay", "#hrOverlay", "#pzMenu", "#msHowTo"];
  const style = document.createElement("style");
  style.id = "cgMenuSleep";
  style.textContent = `
    body.cg-menu-up #cg77Shell, body.cg-menu-up #leaderBanners, body.cg-menu-up #bfRailToggle, body.cg-menu-up #b3dHost { visibility: hidden !important; }
    body.cg-menu-up #cg77Shell *, body.cg-menu-up #leaderBanners * { animation-play-state: paused !important; }
    /* with nothing behind them now, the see-through menus get a stone ground of their own */
    body.cg-menu-up #setupScreen, body.cg-menu-up #msHowTo { background-color: #0d0a06 !important; }
  `;
  document.head.appendChild(style);
  function covers(el) {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9;
  }
  let last = null;
  function check() {
    const up = MENUS.some((sel) => covers(document.querySelector(sel)));
    if (up === last) return;
    last = up;
    document.body.classList.toggle("cg-menu-up", up);
  }
  window.CornMenuSleep = { check };
  // A cheap poll catches every way a menu opens or closes; clicks and keys check straight away.
  setInterval(check, 400);
  for (const ev of ["click", "keydown"]) document.addEventListener(ev, () => { setTimeout(check, 0); setTimeout(check, 120); }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check); else check();
})();

// v0.177.0: open Command Rail sections (Turn Actions, Tile Tools, Reference, Card Preview) float over
// the rail from the bottom, but the Action Feed sat above them (z-index 40), so their middle couldn't be
// clicked: "Back to room" and "Close room" were under it. Open sections now sit above the feed.
// "Back to room" also showed mid-match (where it can't do anything); it now stays hidden until the end.
(function () {
  if (document.getElementById("cgRailOpenFix")) return;
  const s = document.createElement("style");
  s.id = "cgRailOpenFix";
  s.textContent = `
    html body.cg77-layout-reset #cg77Rail #turnActionsRailV074[open],
    html body.cg77-layout-reset #cg77Rail .cg77-turn-actions[open],
    html body.cg77-layout-reset #cg77Rail #tileToolsRailV074[open],
    html body.cg77-layout-reset #cg77Rail #referenceRailV074[open],
    html body.cg77-layout-reset #cg77Rail .cg77-card-preview[open],
    html body.cg77-layout-reset #cg77Rail .showcase-panel[open] { z-index: 45 !important; }
    /* "Back to room" is hidden until the match is over, but the rail's display:block rule showed it anyway. */
    html body.cg77-layout-reset #cg77Rail #turnActionsRailV074 > [hidden],
    html body.cg77-layout-reset #cg77Rail .cg77-turn-actions > [hidden] { display: none !important; }
  `;
  (document.head || document.documentElement).appendChild(s);
})();

// v0.187.2: bigger tap targets. Small controls get at least 24 px (the usual minimum) without
// changing their look: the box grows, the text stays the same size.
(function () {
  "use strict";
  const style = document.createElement("style");
  style.id = "tapTargetsV187";
  style.textContent = `
    html body #fullscreenBtn { min-width: 28px; min-height: 28px; }
    html body #biToggle, html body #handPinBtn { min-height: 24px; }
    html body .tl-close { min-width: 24px; min-height: 24px; display: inline-flex; align-items: center; justify-content: center; }
    html.cg-phone-landscape body #fullscreenBtn, html.pl-portrait body #fullscreenBtn { min-width: 40px; min-height: 40px; }
  `;
  document.head.appendChild(style);
})();
