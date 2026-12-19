// v0.126 — Start Match screen clean-up.
//
// Each player panel shows the chosen Leader: painted art, name and title,
// stats, ability and play style, plus portrait buttons for the faction's
// other Leaders. The Leader <select> stays the source of truth (other code
// reads and sets it), so the showcase only mirrors it and sets it on click.
//
// The rest of the screen is tidied, never rebuilt: element ids stay put so
// setup, multiseat, draft, bot and online code keep working. Player panels
// get a wider grid, Board and Rules move to their own row, deck notes shrink
// to one line (full text on hover), and JSON deck upload, the playtest pack
// and build notes fold away.
(function () {
  "use strict";

  const VERSION = "0.126.0";
  const SEAT_RE = /^setup(P\d)Faction$/;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const $ = (id) => document.getElementById(id);

  function installStyles() {
    if ($("suStyles")) return;
    const style = document.createElement("style");
    style.id = "suStyles";
    style.textContent = `
      #setupScreen .setup-card.su-ready { width: min(1180px, 96vw); max-width: 1180px; padding: 22px 24px; }
      #setupScreen .su-ready .setup-header h2 { font: 700 26px/1.1 Georgia, "Times New Roman", serif; }
      #setupScreen .setup-grid.su-players { grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); align-items: start; }
      #setupScreen .setup-grid.su-options { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); margin-top: 12px; align-items: start; }
      #setupScreen .setup-grid > fieldset[hidden] { display: none; }
      #setupScreen .setup-grid fieldset { min-width: 0; }
      #setupScreen .su-players > fieldset[data-faction] {
        border: 2px solid var(--fc); padding: 10px 12px 12px;
        background: linear-gradient(170deg, color-mix(in srgb, var(--fd) 55%, #000) 0%, rgba(10, 8, 5, .6) 70%);
      }
      #setupScreen .su-players > fieldset[data-faction] > legend { color: var(--fc); font: 700 15px Georgia, serif; }
      #setupScreen .su-players .su-pickers { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
      #setupScreen .su-players .su-pickers label { margin: 6px 0; }
      #setupScreen .su-players .su-pickers label.su-deck { grid-column: 1 / -1; }

      .su-leader { display: grid; grid-template-columns: 96px 1fr; gap: 10px; margin: 6px 0 8px; }
      .su-leader-art { position: relative; width: 96px; height: 128px; border-radius: 9px; overflow: hidden;
        border: 1px solid rgba(255, 228, 160, .55); background: #0c0906; box-shadow: 0 4px 12px rgba(0, 0, 0, .55); }
      .su-leader-art img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; display: block; }
      .su-leader-info { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .su-leader-name { font: 700 17px/1.15 Georgia, "Times New Roman", serif; color: #fbeccb; }
      .su-leader-title { font: italic 13px/1.2 Georgia, serif; color: var(--fc, #d8b45d); }
      .su-stats { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
      .su-stat { padding: 1px 7px; border-radius: 9px; font: 600 11.5px/1.5 system-ui, sans-serif; color: #f6ecd2;
        background: rgba(0, 0, 0, .4); border: 1px solid rgba(255, 228, 160, .25); }
      .su-stat.su-arch { border-color: var(--fc, #d8b45d); color: #ffe7a3; }
      .su-ability { margin: 2px 0 0; padding: 6px 8px; border-radius: 6px; color: #2b1e0d; font: 12.5px/1.35 Georgia, serif;
        background: linear-gradient(180deg, #f1e5c3, #dcc895); box-shadow: inset 0 0 0 1px rgba(90, 60, 20, .35); }
      .su-ability em { display: block; margin-top: 3px; color: #5a4220; }
      .su-roster { display: flex; gap: 6px; margin: 2px 0 4px; }
      .su-roster button { position: relative; width: 44px; height: 44px; padding: 0; border-radius: 50%; overflow: hidden; cursor: pointer;
        border: 2px solid rgba(255, 228, 160, .35); background: #0c0906; opacity: .62; transition: opacity .12s, transform .12s, border-color .12s; }
      .su-roster button img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .su-roster button:hover, .su-roster button:focus-visible { opacity: 1; transform: translateY(-2px); outline: none; border-color: #ffe7a3; }
      .su-roster button[aria-pressed="true"] { opacity: 1; border-color: var(--fc, #f2d488); box-shadow: 0 0 10px color-mix(in srgb, var(--fc, #f2d488) 70%, transparent); }
      .su-roster button:disabled { cursor: default; }

      #setupScreen .su-deck-line { margin: -2px 0 6px; font-size: 12px; color: #cbbd9c; }
      #setupScreen .su-deck-line.su-warn { color: #ffb36b; }
      #setupScreen .setup-deck-info.su-deck-full { display: none; }
      #setupScreen details.su-fold { margin-top: 4px; font-size: 12px; color: #cbbd9c; }
      #setupScreen details.su-fold > summary { cursor: pointer; color: #d8c391; list-style: none; }
      #setupScreen details.su-fold > summary::-webkit-details-marker { display: none; }
      #setupScreen details.su-fold > summary::before { content: "▸ "; }
      #setupScreen details.su-fold[open] > summary::before { content: "▾ "; }
      #setupScreen details.su-fold .setup-deck-upload-v066 { margin-top: 6px; }
      #setupScreen .su-about { margin-top: 12px; }
      #setupScreen .su-about .setup-playtest-pack { margin-top: 8px; }
      #setupScreen .su-ready .bot-setup-note-v058 { font-size: 12px; color: #cbbd9c; margin: 4px 0 0; }
      #setupScreen .su-pickers label { min-width: 0; }
      #setupScreen .su-pickers select, #setupScreen .su-players select { width: 100%; min-width: 0; box-sizing: border-box; }
      /* 3-4 seats: smaller Leader art so four panels fit side by side. */
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-leader { grid-template-columns: 64px 1fr; gap: 8px; }
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-leader-art { width: 64px; height: 86px; }
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-leader-name { font-size: 15px; }
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-ability { font-size: 11.5px; }
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-roster button { width: 36px; height: 36px; }
      #setupScreen .su-players:has(> fieldset:nth-of-type(3):not([hidden])) .su-pickers { grid-template-columns: 1fr; }
      /* The shared button skin image has "Open Setup" painted into it, which
         shows whenever a button is wider than its label; setup buttons get a
         plain bronze style instead. */
      body #setupScreen .su-ready button:not(.su-roster button) {
        background: linear-gradient(180deg, #4a3818, #2c200d) !important; color: #ffe6a3;
        border: 1px solid rgba(216, 180, 93, .75); border-radius: 10px; box-shadow: 0 3px 8px rgba(0, 0, 0, .45);
        text-shadow: 0 1px 2px rgba(0, 0, 0, .7); padding: 8px 14px; font-weight: 600;
      }
      body #setupScreen .su-ready button:not(.su-roster button):hover { filter: brightness(1.18); }
      body #setupScreen .su-ready button.primary-action:not(.su-roster button) {
        background: linear-gradient(180deg, #c8952e, #8a611a) !important; color: #1f1405; border-color: #f2d488; font-weight: 800; text-shadow: none;
      }
      body #setupScreen .su-ready button.mini-button-v066:not(.su-roster button) { padding: 4px 9px; font-size: 12px; }
      #setupScreen .su-ready .v111-room-controls { grid-template-columns: auto auto auto minmax(110px, 1fr) auto; }
      @media (max-width: 760px) { #setupScreen .su-ready .v111-room-controls { grid-template-columns: 1fr 1fr; } }
      @media (max-width: 640px) {
        .su-leader { grid-template-columns: 72px 1fr; }
        .su-leader-art { width: 72px; height: 96px; }
        #setupScreen .su-players .su-pickers { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // ---------- Leader showcase ----------
  function splitName(name) {
    const at = String(name || "").indexOf(", ");
    return at > 0 ? [name.slice(0, at), name.slice(at + 2)] : [name || "", ""];
  }
  function archetypeOf(leader) {
    const tag = leader.archetype;
    const set = window.CornLeaders?.ARCHETYPES?.[leader.faction];
    return tag && set?.[tag] ? set[tag] : null;
  }
  function portraitSrc(id) {
    // A Leader whose painting isn't saved yet (v0.131 Sylphs) has no portrait either: use its placeholder.
    const lookup = window.CornArtLookup;
    if (lookup?.missing?.(`assets/art/leaders/${id}.png`)) return lookup.painting(id) || "";
    return `assets/art/leaders/portraits/${id}.png`;
  }

  function renderLeader(seat) {
    const select = $(`setup${seat}Leader`);
    const box = $(`suLeader${seat}`);
    const roster = $(`suRoster${seat}`);
    if (!select || !box || !roster) return;
    const db = window.LEADER_DB || {};
    const id = select.value;
    const leader = db[id];
    const fieldset = select.closest("fieldset");
    const faction = leader?.faction || $(`setup${seat}Faction`)?.value || "";
    if (fieldset) fieldset.dataset.faction = faction;

    // v0.152.7: archived Leaders are never drawn (no art download for them).
    const options = [...select.options].map((o) => o.value).filter((v) => db[v] && !db[v].archived);
    const rosterKey = options.join("|") + "#" + id + "#" + select.disabled;
    if (roster.dataset.key !== rosterKey) {
      roster.dataset.key = rosterKey;
      roster.innerHTML = options.map((oid) => {
        const [n] = splitName(db[oid].name);
        return `<button type="button" data-leader="${esc(oid)}" aria-pressed="${oid === id}" title="${esc(db[oid].name)}" aria-label="${esc(db[oid].name)}"${select.disabled ? " disabled" : ""}>
          <img loading="lazy" src="${esc(portraitSrc(oid))}" alt="" onerror="this.onerror=null;this.src='${esc(db[oid].artOnlySrc || "")}'"></button>`;
      }).join("");
    }

    const key = id + "#" + (leader ? leader.text : "");
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    if (!leader) { box.innerHTML = ""; return; }
    const [name, title] = splitName(leader.name);
    const arch = archetypeOf(leader);
    const stats = [
      leader.attack != null ? `<span class="su-stat">Attack ${esc(leader.attack)}</span>` : "",
      leader.health != null ? `<span class="su-stat">Health ${esc(leader.health)}</span>` : "",
      leader.move != null ? `<span class="su-stat">Move ${esc(leader.move)}</span>` : "",
      leader.range > 1 ? `<span class="su-stat">Range ${esc(leader.range)}</span>` : "",
      arch ? `<span class="su-stat su-arch">${esc(arch.name)}</span>` : ""
    ].join("");
    const art = leader.artOnlySrc || leader.thumbnailSrc || "";
    box.innerHTML = `
      <div class="su-leader-art">${art ? `<img loading="lazy" src="${esc(art)}" alt="${esc(leader.name)}">` : ""}</div>
      <div class="su-leader-info">
        <div class="su-leader-name">${esc(name)}</div>
        ${title ? `<div class="su-leader-title">${esc(title)}</div>` : ""}
        <div class="su-stats">${stats}</div>
        ${leader.text || arch ? `<div class="su-ability">${esc(leader.text || "")}${arch ? `<em>${esc(arch.text)}</em>` : ""}</div>` : ""}
      </div>`;
  }

  function pickLeader(seat, id) {
    const select = $(`setup${seat}Leader`);
    if (!select || select.disabled || select.value === id) return;
    select.value = id;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    renderLeader(seat);
  }

  // ---------- deck line ----------
  function renderDeckLine(seat) {
    const info = $(`setup${seat}DeckInfo`);
    const line = $(`suDeck${seat}`);
    if (!info || !line) return;
    const full = info.textContent.trim();
    const head = (full.match(/^(.*?\d+\s*\/\s*\d+ cards\.?)/) || [null, full])[1];
    const warn = /Warnings:/.test(full);
    const text = warn ? `${head} Has deck warnings — hover for details.` : head;
    if (line.textContent !== text) line.textContent = text;
    line.title = full;
    line.classList.toggle("su-warn", warn);
  }

  // ---------- one-time layout ----------
  function enhanceSeat(fieldset, seat) {
    if (fieldset.dataset.suSeat) return;
    fieldset.dataset.suSeat = seat;
    const faction = $(`setup${seat}Faction`);
    const leader = $(`setup${seat}Leader`);
    const deck = $(`setup${seat}Deck`);
    const info = $(`setup${seat}DeckInfo`);
    if (!faction || !leader) return;

    const showcase = document.createElement("div");
    showcase.className = "su-leader";
    showcase.id = `suLeader${seat}`;
    showcase.setAttribute("aria-live", "polite");
    const roster = document.createElement("div");
    roster.className = "su-roster";
    roster.id = `suRoster${seat}`;
    roster.setAttribute("role", "group");
    roster.setAttribute("aria-label", `Player ${seat.slice(1)} Leaders`);
    roster.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-leader]");
      if (button) pickLeader(seat, button.dataset.leader);
    });

    const pickers = document.createElement("div");
    pickers.className = "su-pickers";
    const legend = fieldset.querySelector("legend");
    (legend || fieldset.firstChild)?.after?.(showcase);
    showcase.after(roster);
    roster.after(pickers);
    for (const select of [faction, leader, deck]) {
      const label = select?.closest("label");
      if (label && label.parentElement !== pickers) pickers.appendChild(label);
    }
    deck?.closest("label")?.classList.add("su-deck");

    if (info) {
      info.classList.add("su-deck-full");
      const line = document.createElement("div");
      line.className = "su-deck-line kv";
      line.id = `suDeck${seat}`;
      info.before(line);
      new MutationObserver(() => renderDeckLine(seat)).observe(info, { childList: true, characterData: true, subtree: true });
      renderDeckLine(seat);
    }

    const upload = fieldset.querySelector(".setup-deck-upload-v066");
    if (upload && !upload.closest("details")) {
      const fold = document.createElement("details");
      fold.className = "su-fold";
      fold.innerHTML = "<summary>Custom deck (upload JSON)</summary>";
      upload.before(fold);
      fold.appendChild(upload);
    }

    for (const el of [faction, leader]) {
      el.addEventListener("change", () => renderLeader(seat));
      new MutationObserver(() => renderLeader(seat)).observe(el, { childList: true, attributes: true, attributeFilter: ["disabled"] });
    }
    renderLeader(seat);
  }

  function enhance() {
    const screen = $("setupScreen");
    const card = screen?.querySelector(".setup-card");
    const grid = screen?.querySelector(".setup-grid");
    if (!card || !grid) return false;

    if (!card.classList.contains("su-ready")) {
      card.classList.add("su-ready");
      const intro = card.querySelector(".setup-header p");
      if (intro) intro.textContent = "Pick each player's faction, Leader and deck, then set up the board.";

      grid.classList.add("su-players");
      const options = document.createElement("div");
      options.className = "setup-grid su-options";
      grid.after(options);
      for (const fs of [...grid.querySelectorAll(":scope > fieldset")]) {
        const legend = fs.querySelector("legend")?.textContent.trim() || "";
        if (!/^Player \d/.test(legend)) options.appendChild(fs);
      }

      // Developer-only switch moves out of the way.
      const devToggle = $("setupDevTerrain")?.closest("label");
      const about = document.createElement("details");
      about.className = "su-fold su-about";
      about.innerHTML = "<summary>Playtest notes and developer options</summary>";
      const pack = card.querySelector(".setup-playtest-pack");
      const note = card.querySelector(".setup-note");
      const actions = card.querySelector(".setup-actions");
      (actions || options).after(about);
      if (devToggle) about.appendChild(devToggle);
      if (pack) { pack.open = false; about.appendChild(pack); }
      if (note) about.appendChild(note);

      const botNote = card.querySelector(".bot-setup-note-v059, .bot-setup-note-v058");
      if (botNote) botNote.textContent = "The bot plays Player 2 and logs each move in the Action Feed.";
    }

    for (const select of grid.querySelectorAll("select[id]")) {
      const match = select.id.match(SEAT_RE);
      if (match) enhanceSeat(select.closest("fieldset"), match[1]);
    }
    return true;
  }

  // Other code sets the Leader and deck selects directly (sim presets,
  // online room sync), which fires no event; a light check keeps the
  // showcase in step while the setup screen is open.
  function refreshAll() {
    const screen = $("setupScreen");
    if (!screen || screen.classList.contains("hidden")) return;
    enhance();
    for (const box of document.querySelectorAll(".su-leader[id^='suLeader']")) renderLeader(box.id.slice(8));
    for (const line of document.querySelectorAll(".su-deck-line[id^='suDeck']")) renderDeckLine(line.id.slice(6));
  }

  installStyles();
  if (!enhance()) document.addEventListener("DOMContentLoaded", enhance, { once: true });
  setInterval(refreshAll, 500);
  window.CornSetupScreen = { version: VERSION, refresh: refreshAll };
})();
