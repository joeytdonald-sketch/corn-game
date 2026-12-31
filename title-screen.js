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
    if (mode === "run" || MODES.includes(mode)) setTimeout(() => window.CornTileCache?.warm?.(), 500); // v0.214.0: after the next screen's own pictures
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
    if (mode === "howto") { window.CornMatchScreens?.showHowTo(); return; }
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
    const how = document.createElement("button");
    how.id = "tsHowBtn";
    how.type = "button";
    how.textContent = "How to play";
    how.addEventListener("click", () => window.CornMatchScreens?.showHowTo());
    btn.insertAdjacentElement("afterend", how);
  }
  installMenuButton();

  // ---- Advanced options (v0.163) ----------------------------------------------------------
  // Seed, starting hand and Mana, A/B rule tests, the server address and the in-match
  // developer drawers are for testing. They hide behind one switch, remembered here.
  const ADV_KEY = "cornAdvancedOptions";
  const advOn = () => localStorage.getItem(ADV_KEY) === "1" || new URLSearchParams(location.search).has("dev");
  function tagAdvanced() {
    const setupEl = $("setupScreen");
    if (!setupEl) return;
    const mark = (el) => el && el.classList.add("ts-adv");
    mark($("setupTerrainSeed")?.closest("label"));
    mark($("setupRerollSeedBtn"));
    mark($("setupHideBtn"));
    mark($("v111ServerUrl")?.closest("label"));
    for (const label of setupEl.querySelectorAll("label")) {
      const t = (label.firstChild?.textContent || label.textContent || "").trim();
      if (/^(Starting Hand Size|Starting Mana|Draw per turn|Catch-up draw)/i.test(t)) mark(label);
    }
    for (const d of setupEl.querySelectorAll("details")) if (/developer|playtest pack/i.test(d.querySelector("summary")?.textContent || "")) mark(d);
    for (const d of document.querySelectorAll(".more-actions-drawer, .v075-dev, .developer-tools-panel")) mark(d);
    const row = setupEl.querySelector(".setup-actions");
    if (row && !$("tsAdvBtn")) {
      const btn = document.createElement("button");
      btn.id = "tsAdvBtn";
      btn.type = "button";
      btn.addEventListener("click", () => { localStorage.setItem(ADV_KEY, advOn() ? "0" : "1"); syncAdv(); });
      row.appendChild(btn);
    }
    syncAdv();
  }
  function syncAdv() {
    document.body.classList.toggle("ts-adv-on", advOn());
    const btn = $("tsAdvBtn");
    if (btn) btn.textContent = advOn() ? "Hide advanced options" : "Advanced options";
  }
  tagAdvanced();
  document.addEventListener("DOMContentLoaded", tagAdvanced);

  // ---- Full screen from the title (v0.167.2) ----------------------------------------------
  // A corner button on the main screen; F does the same anywhere. Browsers without the
  // Fullscreen API (Safari on iPhone) get no button.
  function syncFullscreenBtn() {
    const btn = $("tsFullBtn");
    if (!btn) return;
    const on = !!document.fullscreenElement;
    btn.textContent = on ? "⤡ Exit full screen" : "⤢ Full screen";
    btn.title = on ? "Leave full screen (F or Esc)" : "Play in full screen (F)";
  }
  function installFullscreenBtn() {
    const title = $("titleScreen");
    if (!title || $("tsFullBtn") || !document.documentElement.requestFullscreen) return;
    const btn = document.createElement("button");
    btn.id = "tsFullBtn";
    btn.type = "button";
    btn.addEventListener("click", () => {
      try {
        if (document.fullscreenElement) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
      } catch {}
    });
    title.appendChild(btn);
    syncFullscreenBtn();
  }
  installFullscreenBtn();
  document.addEventListener("DOMContentLoaded", installFullscreenBtn);
  document.addEventListener("fullscreenchange", syncFullscreenBtn);

  const style = document.createElement("style");
  style.textContent = `
    #setupScreen.ts-mode-bot #v111SetupOnline, #setupScreen.ts-mode-local #v111SetupOnline { display: none; }
    #setupScreen.ts-mode-pvp .bot-checkbox-v059 { display: none; }
    body:not(.ts-adv-on) .ts-adv { display: none !important; }
    #v111SetupOnline.ts-flash { outline: 3px solid #f6d77a; outline-offset: 4px; transition: outline-color 1.4s; }
    #tsFullBtn { position: fixed; top: 12px; right: 12px; z-index: 2; cursor: pointer; padding: 7px 14px; border-radius: 999px; font: 700 13px system-ui, sans-serif;
      color: #f3e7c9; background: rgba(22,16,8,.78); border: 1px solid rgba(233,194,94,.7); box-shadow: 0 4px 14px rgba(0,0,0,.45); }
    #tsFullBtn:hover { background: rgba(60,44,16,.92); color: #fff3cf; }
  `;
  document.head.appendChild(style);

  const version = $("tsVersion");
  if (version) version.textContent = window.CORN_GAME_VERSION ? `v${String(window.CORN_GAME_VERSION).replace(/^v/, "")}` : "";
  window.CornTitle = { show, hide, choose, tagAdvanced };
})();
