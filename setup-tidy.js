// v0.191.0 — Match Setup, shorter and clearer.
//
// Versus Bot: the opponent is picked once, in "Choose your opponent". Player 2's full panel is
// hidden; their deck, the bot's difficulty and its style move into the opponent box (moved,
// not copied: the same <select>s with the same ids, so every other module keeps working, and
// they go back where they were in the other modes). Options that mean nothing against one
// bot (player count, teams, the "Play against bot" box, Harvest Run) are hidden.
//
// Every mode: the Start row sticks to the bottom of the screen with a one-line matchup, and
// each Leader's ability text shows two lines until "Show abilities" opens it (remembered).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ABIL_KEY = "cornSetupAbilities";
  const home = new Map(); // element -> { parent, next } it came from

  function moveTo(el, parent, before) {
    if (!el || !parent) return;
    if (!home.has(el)) home.set(el, { parent: el.parentNode, next: el.nextSibling });
    if (el.parentNode !== parent || (before !== undefined && el.nextSibling !== before)) parent.insertBefore(el, before || null);
  }
  function moveHome(el) {
    const h = el && home.get(el);
    if (!h) return;
    if (el.parentNode !== h.parent) h.parent.insertBefore(el, h.next && h.next.parentNode === h.parent ? h.next : null);
    home.delete(el);
  }

  function isBotMode() {
    const s = $("setupScreen");
    return !!(s && s.classList.contains("ts-mode-bot") && $("setupBotOpponent")?.checked && !window.CornOnline?.session?.active);
  }
  const shortName = (id) => String(window.LEADER_DB?.[id]?.name || "").split(",")[0];

  function botBox() {
    const gallery = $("opGallery");
    if (!gallery) return null;
    let box = $("tidyBotRow");
    if (!box) {
      box = document.createElement("div");
      box.id = "tidyBotRow";
      gallery.appendChild(box);
    }
    return box;
  }

  function sync() {
    const screen = $("setupScreen");
    if (!screen || screen.classList.contains("hidden")) return;
    const bot = isBotMode();
    screen.classList.toggle("tidy-bot", bot);
    const p2 = $("setupP2Faction")?.closest("fieldset");
    p2?.classList.add("tidy-p2");
    const deckLabel = $("setupP2Deck")?.closest("label");
    const brain = $("setupBotBrainV153");
    if (bot) {
      // One bot means two players.
      const seats = $("setupSeatCount");
      if (seats && seats.value !== "2") { seats.value = "2"; seats.dispatchEvent(new Event("change", { bubbles: true })); }
      const box = botBox();
      if (box) {
        if (deckLabel) { moveTo(deckLabel, box); deckLabel.firstChild && (deckLabel.firstChild.textContent = "Their deck "); }
        if (brain) moveTo(brain, box);
      }
    } else {
      if (deckLabel) { moveHome(deckLabel); deckLabel.firstChild && (deckLabel.firstChild.textContent = "Deck"); }
      if (brain) moveHome(brain);
    }
    const intro = screen.querySelector(".setup-header p");
    if (intro) {
      intro.dataset.tidyBase = intro.dataset.tidyBase || intro.textContent;
      const text = bot ? "Pick an opponent, then your Leader and deck." : intro.dataset.tidyBase;
      if (intro.textContent !== text) intro.textContent = text;
    }
    matchup(bot);
    abilities();
  }

  // ---- the Start bar's matchup line -------------------------------------------------------------
  function matchup(bot) {
    const row = document.querySelector("#setupScreen .setup-actions");
    if (!row) return;
    let line = $("tidyMatchup");
    if (!line) {
      line = document.createElement("div");
      line.id = "tidyMatchup";
      line.setAttribute("aria-live", "polite");
      row.insertBefore(line, row.firstChild);
    }
    const n = Number($("setupSeatCount")?.value || 2);
    const map = $("setupTerrainPreset")?.selectedOptions?.[0]?.textContent || "";
    const randomOp = bot && localStorage.getItem("cornOpRandom") === "1";
    const p1 = shortName($("setupP1Leader")?.value), p2 = randomOp ? "a random opponent" : shortName($("setupP2Leader")?.value);
    let text = n > 2 ? `${n} players · ${map}` : p1 && p2 ? `${p1} vs ${p2}${map ? ` · ${map}` : ""}` : "";
    const sec = Number($("setupTurnTimer")?.value === "custom" ? $("setupTurnTimerCustom")?.value : $("setupTurnTimer")?.value) || 0;
    if (sec) text += ` · ⏱ ${sec < 120 ? `${sec}s` : `${sec / 60} min`}`;
    if (line.textContent !== text) line.textContent = text;
  }

  // ---- Leader ability text: two lines until opened -------------------------------------------------
  function abilities() {
    const open = localStorage.getItem(ABIL_KEY) === "1";
    document.body.classList.toggle("tidy-abil-open", open);
    for (const leader of document.querySelectorAll("#setupScreen .su-leader[id^='suLeader']")) {
      let btn = leader.nextElementSibling?.classList?.contains("tidy-abil-btn") ? leader.nextElementSibling : null;
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tidy-abil-btn";
        btn.addEventListener("click", () => { localStorage.setItem(ABIL_KEY, localStorage.getItem(ABIL_KEY) === "1" ? "0" : "1"); abilities(); });
        leader.after(btn);
      }
      const label = open ? "Hide abilities ▴" : "Show abilities ▾";
      if (btn.textContent !== label) btn.textContent = label;
      btn.setAttribute("aria-expanded", String(open));
    }
  }
  // Clicking the folded text opens it too.
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("#setupScreen .su-ability") || document.body.classList.contains("tidy-abil-open")) return;
    localStorage.setItem(ABIL_KEY, "1");
    abilities();
  });

  const style = document.createElement("style");
  style.textContent = `
    /* Versus Bot: Player 2 lives in the opponent box. */
    #setupScreen.tidy-bot fieldset.tidy-p2 { display: none !important; }
    #setupScreen.tidy-bot .setup-grid.su-players { grid-template-columns: minmax(0, 760px); justify-content: center; }
    #setupScreen.tidy-bot #setupSeatCount, #setupScreen.tidy-bot #msTeamsLabel, #setupScreen.tidy-bot .bot-checkbox-v059,
    #setupScreen.tidy-bot .bot-setup-note-v058, #setupScreen.tidy-bot #msSeatNote, #setupScreen.tidy-bot #hrEntry { display: none !important; }
    #setupScreen.tidy-bot label:has(> #setupSeatCount) { display: none !important; }
    #tidyBotRow { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: end; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(214,172,84,.25); }
    #setupScreen:not(.tidy-bot) #tidyBotRow { display: none; }
    #tidyBotRow > label { display: flex; flex-direction: column; gap: 3px; margin: 0; font-size: 12.5px; min-width: 150px; flex: 1 1 160px; }
    #tidyBotRow > label select { width: 100%; }
    #tidyBotRow .setup-bot-brain-v153 { display: contents; }
    #tidyBotRow .setup-bot-brain-v153 > label { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; flex: 1 1 140px; }
    #tidyBotRow .setup-bot-brain-v153 select { margin-left: 0; width: 100%; }

    /* The Start row stays on screen. */
    #setupScreen .setup-actions { position: sticky; bottom: 0; z-index: 20; margin: 14px -24px -22px; padding: 10px 24px 12px;
      background: linear-gradient(180deg, rgba(14,10,5,.86), rgba(14,10,5,.97)); border-top: 1px solid rgba(214,172,84,.4);
      box-shadow: 0 -10px 24px rgba(0,0,0,.45); backdrop-filter: blur(3px); border-radius: 0 0 12px 12px; align-items: center; }
    #tidyMatchup { flex: 1 1 100%; order: -1; font: 700 14px Georgia, serif; color: #f6d77a; text-align: center; min-height: 1.2em; margin-bottom: 2px; }
    #tidyMatchup:empty { display: none; }

    /* Leader text: two lines until opened. */
    body:not(.tidy-abil-open) #setupScreen .su-ability { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; cursor: pointer; }
    body:not(.tidy-abil-open) #setupScreen .su-ability em { display: none; }
    #setupScreen .su-ready button.tidy-abil-btn:not(#st):not(#st2) { all: unset; cursor: pointer; display: block; margin: -4px 0 6px 106px; padding: 0 !important; font: 600 12px system-ui, sans-serif !important;
      color: #e9cf8a !important; background: none !important; border: 0 !important; box-shadow: none !important; text-shadow: none !important; }
    #setupScreen .su-ready button.tidy-abil-btn:not(#st):not(#st2):hover { color: #fff1c4 !important; text-decoration: underline; }
    @media (max-width: 640px) { #setupScreen .su-ready button.tidy-abil-btn:not(#st):not(#st2) { margin-left: 82px; } #setupScreen .setup-actions { margin-left: -12px; margin-right: -12px; padding-left: 12px; padding-right: 12px; } }
    /* Phones: Start full width, the rest a row of small buttons, so the bar stays short. */
    @media (max-width: 640px) {
      #setupScreen .setup-actions { gap: 6px !important; padding-top: 8px; padding-bottom: 8px; }
      #setupScreen .setup-actions > button:not(#setupStartBtn):not(#st) { flex: 1 1 auto; min-width: 0; padding: 5px 8px !important; font-size: 11.5px !important; margin: 0 !important; }
      #setupScreen .setup-actions > #setupStartBtn:not(#st) { order: 0; flex: 1 1 100%; margin: 0 0 2px !important; }
      #setupScreen .setup-actions > :not(#setupStartBtn):not(#tidyMatchup) { order: 1; }
      #tidyMatchup { font-size: 13px; margin: 0; }
      #opGallery { padding: 10px 8px !important; }
      #opGallery .op-list { grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)) !important; gap: 5px !important; }
      #opGallery button { padding: 5px 2px 6px !important; }
      #setupScreen .setup-card.su-ready { width: 100vw !important; padding: 14px 10px !important; box-sizing: border-box; }
      #setupScreen .setup-actions { margin-left: -10px !important; margin-right: -10px !important; padding-left: 10px !important; padding-right: 10px !important; }
      #setupScreen .setup-actions > #tsAdvBtn { display: none !important; }
      #opGallery button img, #opGallery .op-dice { width: 46px !important; height: 46px !important; }
      #opGallery .op-dice { font-size: 22px !important; }
      #opGallery button b { font-size: 11px !important; }
      #opGallery button small { font-size: 9.5px !important; }
    }
  `;
  document.head.appendChild(style);

  sync();
  document.addEventListener("DOMContentLoaded", sync);
  document.addEventListener("change", (e) => { if (e.target.closest?.("#setupScreen")) setTimeout(sync, 0); }, true);
  document.addEventListener("click", (e) => { if (e.target.closest?.("#setupScreen, #titleScreen")) setTimeout(sync, 30); }, true);
  setInterval(sync, 600);
  window.CornSetupTidy = { sync };
})();
