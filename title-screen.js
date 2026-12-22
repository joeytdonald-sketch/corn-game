// v0.162 — Title screen: the first thing a player sees (it is also the loading screen;
// its markup and styles are inline in index.html so they paint before the scripts load).
//
// Four ways in: Harvest Run (roguelike), Play Online (rooms), Versus Bot, Deckbuilding,
// plus local hotseat. The title shows one faction per visit (index.html), and Versus Bot,
// local play and Harvest Run start on that faction. The Match Setup screen gets a "Main menu" button back here, and
// the setup shows only the parts that fit the chosen mode.
(function () {
  "use strict";
  const screen = document.getElementById("titleScreen");
  if (!screen) return;
  const $ = (id) => document.getElementById(id);
  const MODES = ["pvp", "bot", "local"];

  function show() {
    screen.hidden = false;
    screen.scrollTop = 0;
    try { document.getElementById("hrOverlay").hidden = true; } catch {}
  }
  function hide() {
    screen.hidden = true;
    document.getElementById("firstPlayOverlay")?.remove();
  }
  // The setup screen, trimmed to the chosen mode.
  function setup(mode) {
    hide();
    const setupEl = $("setupScreen");
    for (const m of MODES) setupEl?.classList.toggle(`ts-mode-${m}`, m === mode);
    const bot = $("setupBotOpponent");
    if (bot && mode !== "pvp") {
      bot.checked = mode === "bot";
      bot.dispatchEvent(new Event("change", { bubbles: true }));
    }
    // Player 1 starts on the faction the title showed.
    const fac = $("setupP1Faction");
    if (fac && window.CornTitleFaction && [...fac.options].some((o) => o.value === window.CornTitleFaction) && fac.value !== window.CornTitleFaction) {
      fac.value = window.CornTitleFaction;
      fac.dispatchEvent(new Event("change", { bubbles: true }));
    }
    try { showSetupScreen(true); } catch {}
    const title = setupEl?.querySelector("h2");
    if (title) title.textContent = { pvp: "Play Online", bot: "Versus Bot", local: "Local 2-Player" }[mode] || "Start Match";
    setTimeout(() => {
      if (mode === "pvp") {
        const online = $("v111SetupOnline");
        online?.scrollIntoView({ behavior: "smooth", block: "center" });
        online?.classList.add("ts-flash");
        setTimeout(() => online?.classList.remove("ts-flash"), 1600);
      } else setupEl?.scrollTo?.({ top: 0 });
    }, 60);
  }
  function choose(mode) {
    if (mode === "run") {
      hide();
      window.CornHarvestRun?.open({ faction: window.CornTitleFaction });
      return;
    }
    if (mode === "decks") {
      hide();
      openedDecks = true;
      window.CornDecksScreen?.open();
      return;
    }
    if (MODES.includes(mode)) setup(mode);
  }

  // Closing My Decks or the Harvest Run screens (when opened from here) comes back here.
  let openedDecks = false;
  new MutationObserver(() => {
    const decks = $("decksScreenV154");
    if (openedDecks && decks && decks.hidden) { openedDecks = false; show(); }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  // The old "Quick start" popup is replaced by the title (and the Harvest Run's How to play).
  const dropQuickStart = () => { if (!screen.hidden) document.getElementById("firstPlayOverlay")?.remove(); };
  dropQuickStart();
  new MutationObserver(dropQuickStart).observe(document.body, { childList: true });

  screen.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ts-mode]");
    if (b) choose(b.dataset.tsMode);
  });

  // "Main menu" on the setup screen.
  function installMenuButton() {
    const row = document.querySelector("#setupScreen .setup-actions");
    if (!row || $("tsMenuBtn")) return;
    const btn = document.createElement("button");
    btn.id = "tsMenuBtn";
    btn.type = "button";
    btn.textContent = "Main menu";
    btn.addEventListener("click", show);
    row.insertBefore(btn, row.firstChild);
  }
  installMenuButton();

  const style = document.createElement("style");
  style.textContent = `
    #setupScreen.ts-mode-bot #v111SetupOnline, #setupScreen.ts-mode-local #v111SetupOnline { display: none; }
    #setupScreen.ts-mode-pvp .bot-checkbox-v059 { display: none; }
    #v111SetupOnline.ts-flash { outline: 3px solid #f6d77a; outline-offset: 4px; transition: outline-color 1.4s; }
  `;
  document.head.appendChild(style);

  const version = $("tsVersion");
  if (version) version.textContent = window.CORN_GAME_VERSION ? `v${String(window.CORN_GAME_VERSION).replace(/^v/, "")}` : "";
  window.CornTitle = { show, hide, choose };
})();
