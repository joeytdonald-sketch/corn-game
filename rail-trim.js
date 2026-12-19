// v0.152.9: the game page carries only what a match needs. Developer Tools
// (card library, deck builder, card creator, ability matrix, analytics, terrain
// tools, full log) was a third of the page and was updated on every click; it
// now lives on the tools page (tools.html, which opens /?tools). Runs before
// boot-done.js, so the first draw already skips the removed parts.
(function () {
  "use strict";
  const toolsPage = /[?&]tools\b/.test(location.search);
  window.CORN_TOOLS_PAGE = toolsPage;
  const byId = (id) => document.getElementById(id);

  if (toolsPage) {
    document.title = "The Corn Game — Tools";
    document.documentElement.classList.add("corn-tools-page");
    const dev = byId("developerRailV074");
    if (dev) dev.open = true;
    return;
  }

  // The bot recovery panel sits inside Developer Tools; it stays for players
  // (the rail's Bot Panel button opens it).
  const dev = byId("developerRailV074");
  const botPanel = byId("botRecoveryPanelV073");
  // Everything else in it goes; an older layer re-creates the section around
  // the bot panel anyway, so keep the section and name it for what is left.
  if (dev) {
    [...dev.children].forEach((child) => {
      if (child.tagName !== "SUMMARY" && child !== botPanel) child.remove();
    });
    // Several older layers write "Developer Tools" back on every render.
    const relabel = () => {
      const summary = document.querySelector("#developerRailV074 > summary");
      if (summary && summary.textContent !== "Bot Recovery") summary.textContent = "Bot Recovery";
    };
    relabel();
    if (typeof render === "function") {
      const previousRender = render;
      render = function () { const result = previousRender.apply(this, arguments); relabel(); return result; };
    }
  }

  // Duplicates: one Tile Gallery and one Tile Inspector button stay
  // (railTileGalleryBtnV087, railTileInspectorBtnV087).
  ["tileGalleryToggleV068", "v111TileGalleryButton", "v111TileInspectorButton",
   // Test-only turn actions.
   "drawBtn", "addManaBtn", "resetBtn"].forEach((id) => byId(id)?.remove());
  document.querySelectorAll("#cg77Rail button.bo-retired").forEach((b) => b.remove());
})();
