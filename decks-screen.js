// v0.154.1 Decks screen for players (the tools-page builder stays for development).
//
// - My Decks: the official Leader decks (read-only; "Copy and edit") and your own decks,
//   each with its Leader, faction and a Legal / Not legal yet badge. New deck, Paste code.
// - Builder: Leader at the top (it sets the faction), a card browser with cost, type,
//   role and text filters, and the deck list with the Mana curve, Units / Spells /
//   Artifacts, the draw-card count (nudges under 5) and legality as sentences.
// - Fill for me completes a deck from its Leader's official list and the faction's cards,
//   following that deck's Mana curve and keeping at least 5 draw cards.
// - Test against the bot starts a match with the deck as P1 against the bot.
// - Decks stay in this browser (with the other custom decks); share codes move them.
// - Under 760px wide the three panels become tabs: Leader, Cards, Deck.
(function () {
  "use strict";
  const VERSION = "0.154.1";
  const D = window.CornDecks;
  if (!D || !window.DECK_DB || !window.CARD_DB) return;
  const db = window.CARD_DB;
  const esc = (v) => (typeof escapeHtml === "function" ? escapeHtml(String(v ?? "")) : String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const playable = () => (window.CornRoster?.playable || Object.keys(window.LEADER_DB)).filter((id) => window.LEADER_DB[id]);
  const leaderOf = (id) => window.LEADER_DB[id];
  const officialId = (leaderId) => `leader_${leaderId}`;
  const isDraw = (c) => !!c && ((c.effects || []).some((e) => /draw/.test(e.kind)) || /\bdraw/i.test(c.text || ""));

  // ---- roles for the filter ------------------------------------------------------------------
  const ROLES = {
    draw: { label: "Draw", test: isDraw },
    removal: { label: "Removal", test: (c) => /\b(deal|destroy|damage)\b/i.test(c.text || "") && c.type !== "Unit" },
    taunt: { label: "Taunt", test: (c) => !!c.keywords?.Taunt },
    ranged: { label: "Ranged", test: (c) => (c.range || 1) > 1 || !!c.keywords?.Ranged },
    flying: { label: "Flying", test: (c) => !!c.keywords?.Flying },
    heal: { label: "Healing", test: (c) => /\bheal/i.test(c.text || "") },
    terrain: { label: "Terrain", test: (c) => /\b(flood|forest|mountain|fire|aflame|tailwind)\b/i.test(c.text || "") }
  };

  // Cards a player may put in a deck: every Unit, Spell and Artifact of the faction.
  // Leaders and summoned tokens (Militia, The Old God, The World Tree) are not deck cards.
  const poolCache = {};
  function pool(faction) {
    if (poolCache[faction]) return poolCache[faction];
    const list = Object.values(db).filter((c) => c && c.faction === faction && !c.token && !c.summonOnly
      && ["Unit", "Spell", "Artifact"].includes(c.type));
    list.sort((a, b) => (Number(a.cost) || 0) - (Number(b.cost) || 0) || a.name.localeCompare(b.name));
    return (poolCache[faction] = list);
  }
  const thumb = (c) => c?.vanity?.thumbnail?.src || c?.thumbnailSrc || c?.vanity?.art?.src || c?.artOnlySrc || "";
  function portrait(leaderId) {
    const lookup = window.CornArtLookup;
    if (lookup?.missing?.(`assets/art/leaders/${leaderId}.png`)) return lookup.painting(leaderId) || "";
    return `assets/art/leaders/portraits/${leaderId}.png`;
  }

  // ---- storage ---------------------------------------------------------------------------------
  const myDecks = () => Object.values(window.DECK_DB).filter((d) => /^custom_deck_/.test(d.id));
  function save(deck) {
    window.DECK_DB[deck.id] = deck;
    try { v026SaveDecksToLocal(); } catch {}
    try { v026PopulateAllSetupDecks(); } catch {}
  }
  function newId(name) {
    const slug = String(name || "deck").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "deck";
    let id = `custom_deck_${slug}`;
    for (let n = 2; window.DECK_DB[id]; n++) id = `custom_deck_${slug}_${n}`;
    return id;
  }

  // ---- Fill for me ------------------------------------------------------------------------------
  function fill(cardIds, leaderId) {
    const leader = leaderOf(leaderId);
    const ids = [...cardIds];
    const official = window.DECK_DB[officialId(leaderId)]?.cardIds || [];
    const bucket = (c) => Math.min(7, Math.max(1, Number(c?.cost) || 1));
    const target = {};
    official.forEach((id) => { const b = bucket(db[id]); target[b] = (target[b] || 0) + 1; });
    const count = (id) => ids.filter((x) => x === id).length;
    const room = (id) => count(id) < D.maxCopies(id);
    const candidates = pool(leader.faction);
    const officialLeft = (id) => official.filter((x) => x === id).length - count(id);
    const rank = (c) => (officialLeft(c.id) > 0 ? 0 : 1);
    while (ids.length < D.DECK_SIZE) {
      const open = candidates.filter((c) => room(c.id));
      if (!open.length) break;
      let pick = null;
      if (ids.filter((id) => isDraw(db[id])).length < 5) pick = open.filter(isDraw).sort((a, b) => rank(a) - rank(b))[0];
      if (!pick) {
        const have = {};
        ids.forEach((id) => { const b = bucket(db[id]); have[b] = (have[b] || 0) + 1; });
        const order = [1, 2, 3, 4, 5, 6, 7].sort((a, b) => ((target[b] || 0) - (have[b] || 0)) - ((target[a] || 0) - (have[a] || 0)));
        for (const b of order) {
          pick = open.filter((c) => bucket(c) === b).sort((a, c) => rank(a) - rank(c))[0];
          if (pick) break;
        }
      }
      ids.push((pick || open[0]).id);
    }
    return ids;
  }

  // ---- screen ------------------------------------------------------------------------------------
  let root = null;
  let view = "home";
  let edit = null; // { id, name, leader, cardIds, official }
  let filters = { cost: "all", type: "all", role: "all", rarity: "all", text: "" };
  let tab = "cards";
  let addTo = "main"; // v0.157: where a card click goes: "main" or "side"
  // v0.158.3: a card panel on the left shows one card in full (art, all its text, every rule
  // it names, what it summons), scrollable. It and the deck panel on the right fold away.
  let focusId = null;
  const PANELS_KEY = "cornDecksPanelsV1583";
  let panels = { view: true, deck: true };
  try { Object.assign(panels, JSON.parse(localStorage.getItem(PANELS_KEY) || "{}")); } catch {}
  function savePanels() { try { localStorage.setItem(PANELS_KEY, JSON.stringify(panels)); } catch {} }

  function open() {
    ensure();
    view = "home";
    root.hidden = false;
    document.body.classList.add("decks-open-v154");
    draw();
  }
  function close() {
    if (!root) return;
    root.hidden = true;
    document.body.classList.remove("decks-open-v154");
  }
  function startEdit(deck, official) {
    const leaderId = deck.leader || playable().find((id) => leaderOf(id).faction === deck.faction) || playable()[0];
    edit = { id: official ? null : deck.id, name: official ? `${deck.name} (copy)` : deck.name, leader: leaderId, cardIds: [...deck.cardIds], side: [...(deck.sideboard || [])] };
    addTo = "main";
    view = "build";
    tab = "cards";
    draw();
  }
  function newDeck() {
    const leaderId = playable()[0];
    edit = { id: null, name: "New deck", leader: leaderId, cardIds: [], side: [] };
    addTo = "main";
    view = "build";
    tab = "leader";
    draw();
  }

  function badge(deck) {
    const problems = D.problems(deck.cardIds, deck.faction, deck.sideboard);
    return problems.length ? `<span class="dk-badge dk-bad" title="${esc(problems.join(" "))}">Not legal yet</span>` : ""; // v0.191.1: only a deck with a problem gets a badge (every official deck said "Legal").
  }
  function tile(deck, official) {
    const leaderId = deck.leader || "";
    const art = leaderId ? portrait(leaderId) : "";
    return `<div class="dk-tile" data-faction="${esc(deck.faction || "")}">
      <div class="dk-portrait">${art ? `<img loading="lazy" src="${esc(art)}" alt="">` : ""}</div>
      <div class="dk-tile-body">
        <b>${esc(deck.name)}</b>
        <span class="dk-sub">${esc(deck.faction)}${leaderId ? ` · ${esc(leaderOf(leaderId)?.name.split(",")[0] || "")}` : ""} · ${deck.cardIds.length} cards${deck.sideboard?.length ? ` + ${deck.sideboard.length} sideboard` : ""}</span>
        ${badge(deck)}
        <div class="dk-actions">
          ${official
            ? `<button type="button" data-dk="copy" data-id="${esc(deck.id)}">Copy and edit</button>`
            : `<button type="button" data-dk="edit" data-id="${esc(deck.id)}">Edit</button>
               <button type="button" data-dk="dup" data-id="${esc(deck.id)}">Copy</button>
               <button type="button" data-dk="del" data-id="${esc(deck.id)}" class="dk-danger">Delete</button>`}
          <button type="button" data-dk="code" data-id="${esc(deck.id)}">Share code</button>
        </div>
      </div>
    </div>`;
  }

  // v0.172: official decks grouped by faction, each under its carved emblem.
  const FACTION_ORDER = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  function officialByFaction(official) {
    const known = FACTION_ORDER.filter((f) => official.some((d) => d.faction === f));
    const rest = official.filter((d) => !FACTION_ORDER.includes(d.faction));
    const emb = (f) => window.CornEmblem?.svg(f, { carved: true }) || "";
    return `<div class="dk-facs">${known.map((f) => {
      const list = official.filter((d) => d.faction === f);
      return `<section class="dk-fac" data-faction="${esc(f)}"><header class="dk-fac-head"><span class="dk-fac-emb">${emb(f)}</span><b>${esc(f)}</b><small>${list.length} deck${list.length === 1 ? "" : "s"}</small></header>${list.map((d) => tile(d, true)).join("")}</section>`;
    }).join("")}</div>${rest.length ? `<div class="dk-grid">${rest.map((d) => tile(d, true)).join("")}</div>` : ""}`;
  }

  function drawHome() {
    const mine = myDecks();
    const official = playable().map((id) => window.DECK_DB[officialId(id)]).filter(Boolean);
    return `
      <header class="dk-head"><h2>My Decks</h2>
        <div class="dk-head-actions">
          <button type="button" data-dk="new" class="dk-primary">New deck</button>
          <button type="button" data-dk="paste">Paste code</button>
          <button type="button" data-dk="close">Close</button>
        </div></header>
      <div class="dk-scroll">
        <h3>Your decks</h3>
        ${mine.length ? `<div class="dk-grid">${mine.map((d) => tile(d, false)).join("")}</div>` : `<p class="dk-empty">No decks yet. Start a new one, or copy an official deck below and change it.</p>`}
        <h3>Official Leader decks</h3>
        ${officialByFaction(official)}
      </div>`;
  }

  function drawBuild() {
    const leader = leaderOf(edit.leader);
    const faction = leader.faction;
    const ids = edit.cardIds;
    const counts = {};
    ids.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    const side = edit.side || [];
    const problems = D.problems(ids, faction, side);
    const sideCounts = {};
    side.forEach((id) => { sideCounts[id] = (sideCounts[id] || 0) + 1; });
    const draws = ids.filter((id) => isDraw(db[id])).length;
    const types = { Unit: 0, Spell: 0, Artifact: 0 };
    ids.forEach((id) => { if (db[id] && types[db[id].type] != null) types[db[id].type]++; });
    const curve = [0, 0, 0, 0, 0, 0, 0, 0];
    ids.forEach((id) => { curve[Math.min(7, Math.max(0, Number(db[id]?.cost) || 0))]++; });
    const peak = Math.max(1, ...curve);

    const cards = pool(faction).filter((c) => {
      const cost = Number(c.cost) || 0;
      if (filters.cost !== "all" && (filters.cost === "7" ? cost < 7 : cost !== Number(filters.cost))) return false;
      if (filters.type !== "all" && c.type !== filters.type) return false;
      if (filters.role !== "all" && !ROLES[filters.role].test(c)) return false;
      if (filters.rarity !== "all" && window.CornRarity?.of(c.id) !== filters.rarity) return false;
      if (filters.text && !`${c.name} ${c.text}`.toLowerCase().includes(filters.text.toLowerCase())) return false;
      return true;
    });

    const leaderPanel = `
      <section class="dk-panel dk-leader" data-tab="leader">
        <div class="dk-leader-row">
          <button type="button" class="dk-leader-btn" data-leader-view title="See ${esc(leader.name || "your Leader")} in the card panel, with their strike"><img class="dk-leader-art" src="${esc(portrait(edit.leader))}" alt=""><span class="dk-leader-eye">View</span></button>
          <div class="dk-leader-info">
            <label>Deck name <input id="dkName" type="text" maxlength="40" value="${esc(edit.name)}"></label>
            <label>Leader <select id="dkLeader">${playable().map((id) => `<option value="${esc(id)}"${id === edit.leader ? " selected" : ""}>${esc(leaderOf(id).name)} (${esc(leaderOf(id).faction)})</option>`).join("")}</select></label>
            ${leaderStats(leader)}
            <p class="dk-leader-text">${esc(leader.text || "")}</p>
          </div>
        </div>
      </section>`;

    const browser = `
      <section class="dk-panel dk-cards" data-tab="cards">
        <div class="dk-filters">
          <div class="dk-chips">${["all", "0", "1", "2", "3", "4", "5", "6", "7"].map((v) => `<button type="button" data-cost="${v}" class="${filters.cost === v ? "on" : ""}">${v === "all" ? "All" : v === "7" ? "7+" : v}</button>`).join("")}</div>
          <select id="dkType"><option value="all">All types</option>${["Unit", "Spell", "Artifact"].map((t) => `<option${filters.type === t ? " selected" : ""}>${t}</option>`).join("")}</select>
          <select id="dkRole"><option value="all">All roles</option>${Object.entries(ROLES).map(([k, r]) => `<option value="${k}"${filters.role === k ? " selected" : ""}>${r.label}</option>`).join("")}</select>
          ${window.CornRarity ? `<select id="dkRarity" title="Rarity: how rare a card is to find. It changes nothing in play."><option value="all">All rarities</option>${window.CornRarity.TIERS.map((t) => `<option value="${t}"${filters.rarity === t ? " selected" : ""}>${window.CornRarity.NAMES[t]}</option>`).join("")}</select>` : ""}
          <input id="dkSearch" type="search" placeholder="Search name or text" value="${esc(filters.text)}">
          <span class="dk-addto">Add to <button type="button" data-addto="main" class="${addTo === "main" ? "on" : ""}">Main</button><button type="button" data-addto="side" class="${addTo === "side" ? "on" : ""}">Sideboard ${side.length}/${D.SIDE_MAX}</button></span>
        </div>
        <div class="dk-card-grid">${cards.map((c) => {
          const n = (counts[c.id] || 0) + (sideCounts[c.id] || 0);
          const full = n >= D.maxCopies(c.id);
          const stats = c.type === "Unit" ? `${c.attack}/${c.health}` : c.type;
          return `<div class="dk-tile" data-hover="${esc(c.id)}"><button type="button" class="dk-card${full ? " full" : ""}" data-add="${esc(c.id)}" aria-label="Add ${esc(c.name)}">
            <span class="dk-cost">${esc(c.cost)}</span>${n ? `<span class="dk-have">×${n}</span>` : ""}
            <span class="dk-art">${thumb(c) ? `<img loading="lazy" src="${esc(thumb(c))}" alt="">` : ""}</span>
            <span class="dk-name">${esc(c.name)}</span>
            <span class="dk-meta">${esc(stats)}${isDraw(c) ? " · Draw" : ""}</span>
            <span class="dk-text">${esc(c.text || "")}</span>
          </button><button type="button" class="dk-peek" data-preview="${esc(c.id)}" aria-label="Show ${esc(c.name)}">i</button>${window.CornSagaPreview?.button(c, "tile") || ""}</div>`;
        }).join("") || `<p class="dk-empty">No cards match.</p>`}</div>
      </section>`;

    const viewPanel = `
      <section class="dk-panel dk-view${panels.view ? "" : " dk-folded"}" data-tab="view">
        <button type="button" class="dk-unfold" data-fold="view" title="Show the card panel">Card ›</button>
        <div class="dk-ph"><b>Card</b><button type="button" data-fold="view" title="Hide the card panel">‹ Hide</button></div>
        <div id="dkCardView" class="dk-view-body">${cardViewHtml()}</div>
      </section>`;

    const rows = Object.keys(counts).map((id) => db[id]).filter(Boolean)
      .sort((a, b) => (Number(a.cost) || 0) - (Number(b.cost) || 0) || a.name.localeCompare(b.name));
    const list = `
      <section class="dk-panel dk-list${panels.deck ? "" : " dk-folded"}" data-tab="deck">
        <button type="button" class="dk-unfold" data-fold="deck" title="Show the deck panel">‹ Deck ${ids.length}/${D.DECK_SIZE}</button>
        <div class="dk-ph"><b>Deck</b><button type="button" data-fold="deck" title="Hide the deck panel">Hide ›</button></div>
        <div class="dk-count ${ids.length === D.DECK_SIZE ? "ok" : ""}">${ids.length} / ${D.DECK_SIZE}</div>
        <div class="dk-curve">${curve.map((n, i) => `<div class="dk-bar"><span style="height:${Math.round((n / peak) * 100)}%"></span><b>${n || ""}</b><i>${i === 7 ? "7+" : i}</i></div>`).join("")}</div>
        <div class="dk-mix">Units ${types.Unit} · Spells ${types.Spell} · Artifacts ${types.Artifact} · <span class="${draws < 5 ? "dk-warn" : ""}">Draw ${draws}</span></div>
        ${draws < 5 ? `<p class="dk-nudge">Under 5 draw cards: this deck may run out of things to do. Try the Draw role filter.</p>` : ""}
        <ul class="dk-problems">${problems.map((p) => `<li>${esc(p)}</li>`).join("") || `<li class="ok">Legal — ready to play.</li>`}</ul>
        <div class="dk-rows">${rows.map((c) => `<div class="dk-row"><span class="dk-rc">${esc(c.cost)}</span><button type="button" class="dk-rn" data-preview="${esc(c.id)}" data-hover="${esc(c.id)}">${esc(c.name)}</button>${window.CornSagaPreview?.button(c, "row") || ""}<span class="dk-rx">×${counts[c.id]}</span><button type="button" data-remove="${esc(c.id)}" aria-label="Remove one ${esc(c.name)}">−</button><button type="button" data-add="${esc(c.id)}" data-to="main" aria-label="Add one ${esc(c.name)}">+</button></div>`).join("")}</div>
        <h4 class="dk-side-head">Sideboard ${side.length}/${D.SIDE_MAX} <small>swap in between games of a best of 3</small></h4>
        <div class="dk-rows">${Object.keys(sideCounts).map((id) => db[id]).filter(Boolean).sort((a, b) => (Number(a.cost) || 0) - (Number(b.cost) || 0) || a.name.localeCompare(b.name)).map((c) => `<div class="dk-row"><span class="dk-rc">${esc(c.cost)}</span><button type="button" class="dk-rn" data-preview="${esc(c.id)}" data-hover="${esc(c.id)}">${esc(c.name)}</button>${window.CornSagaPreview?.button(c, "row") || ""}<span class="dk-rx">×${sideCounts[c.id]}</span><button type="button" data-side-remove="${esc(c.id)}" aria-label="Remove one ${esc(c.name)} from the sideboard">−</button><button type="button" data-add="${esc(c.id)}" data-to="side" aria-label="Add one ${esc(c.name)} to the sideboard">+</button></div>`).join("") || `<p class="dk-empty">Empty. Switch "Add to" to Sideboard, then click cards.</p>`}</div>
      </section>`;

    return `
      <header class="dk-head"><h2>${edit.id ? "Edit deck" : "New deck"}</h2>
        <div class="dk-head-actions">
          <button type="button" data-dk="save" class="dk-primary">Save</button>
          <button type="button" data-dk="fill">Fill for me</button>
          <button type="button" data-dk="test">Test against the bot</button>
          <button type="button" data-dk="code-edit">Share code</button>
          <button type="button" data-dk="back">Back</button>
        </div></header>
      <nav class="dk-tabs">${["leader", "cards", "deck"].map((t) => `<button type="button" data-tab-btn="${t}" class="${tab === t ? "on" : ""}">${t === "leader" ? "Leader" : t === "cards" ? "Cards" : `Deck ${ids.length}/${D.DECK_SIZE}`}</button>`).join("")}</nav>
      <div class="dk-build" data-active="${tab}" style="--dk-left:${panels.view ? "320px" : "38px"};--dk-right:${panels.deck ? "330px" : "38px"}">${leaderPanel}${viewPanel}${browser}${list}</div>`;
  }

  function draw() {
    if (!root) return;
    const scroll = root.querySelector(".dk-card-grid")?.scrollTop || 0;
    const viewScroll = root.querySelector("#dkCardView")?.scrollTop || 0;
    const listScroll = root.querySelector(".dk-list")?.scrollTop || 0;
    root.querySelector(".dk-body").innerHTML = view === "home" ? drawHome() : drawBuild();
    const grid = root.querySelector(".dk-card-grid");
    if (grid) grid.scrollTop = scroll;
    const cv = root.querySelector("#dkCardView");
    if (cv) cv.scrollTop = viewScroll;
    const dl = root.querySelector(".dk-list");
    if (dl) dl.scrollTop = listScroll;
  }

  function flash(text) {
    const box = root.querySelector(".dk-flash");
    box.textContent = text;
    box.classList.add("on");
    clearTimeout(flash.t);
    flash.t = setTimeout(() => box.classList.remove("on"), 2600);
  }
  async function shareCode(cardIds, faction, leader, side) {
    const code = D.encode(cardIds, faction, leader, side);
    try { await navigator.clipboard.writeText(code); flash("Share code copied."); }
    catch { prompt("Copy this share code:", code); }
  }
  function storeEdit() {
    const leader = leaderOf(edit.leader);
    const name = (root.querySelector("#dkName")?.value || edit.name || "My deck").trim().slice(0, 40) || "My deck";
    edit.name = name;
    const id = edit.id || newId(name);
    edit.id = id;
    save({ id, name, faction: leader.faction, leader: edit.leader, targetSize: D.DECK_SIZE, cardIds: [...edit.cardIds], sideboard: [...(edit.side || [])], description: "Made in My Decks." });
    return window.DECK_DB[id];
  }
  function testAgainstBot() {
    const deck = storeEdit();
    const problems = D.problems(deck.cardIds, deck.faction, deck.sideboard);
    if (problems.length) { flash(`Not legal yet: ${problems[0]}`); return; }
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.type === "checkbox") { if (el.checked !== value) el.click(); return; }
      if ([...(el.options || [])].some((o) => o.value === value) || el.tagName !== "SELECT") { el.value = value; el.dispatchEvent(new Event("change", { bubbles: true })); }
    };
    set("setupSeatCount", "2");
    set("setupP1Faction", deck.faction);
    set("setupP1Leader", deck.leader);
    try { v026PopulateSetupDecks("P1"); } catch {}
    set("setupP1Deck", deck.id);
    set("setupP2Controller", "bot");
    set("setupBotOpponent", true);
    close();
    setTimeout(() => document.getElementById("setupStartBtn")?.click(), 50);
  }

  // ---- card preview: hover on a computer, the "i" button anywhere -------------------------------
  function bigArt(c) { return c?.vanity?.art?.src || c?.artOnlySrc || c?.artSrc || thumb(c); }
  // v0.158.2: the card's own keywords plus every term its text names (Finisher, Forest,
  // Recycle...), with the keyword's number in place of X.
  function keywordRows(c) {
    if (window.CornTileLanguage?.keywordRows) return window.CornTileLanguage.keywordRows(c); // v0.180: shared
    const TL = window.CornTileLanguage;
    const norm = (k) => String(k).toLowerCase().replace(/[^a-z]/g, "");
    const rows = new Map();
    const add = (key, label, text, value) => {
      if (!text || text === "Keyword / ability." || rows.has(norm(key))) return;
      const n = Number(value);
      const shown = n > 0 && /\bX\b/.test(text) ? text.replace(/\bX\b/g, String(n)) : text;
      rows.set(norm(key), `<li><b>${esc(label)}${n > 1 || (n > 0 && /\bX\b/.test(text)) ? ` (${n})` : ""}:</b> ${esc(shown)}</li>`);
    };
    for (const k of Object.keys(c.keywords || {}).filter((k) => c.keywords[k])) {
      let text = "";
      try { text = TL?.ruleFor ? TL.ruleFor(k) : (typeof v062KeywordText === "function" ? v062KeywordText(k) : ""); } catch {}
      if (!text || text === "Keyword / ability.") text = window.KEYWORD_DB?.[k]?.text || "";
      const label = window.KEYWORD_DB?.[k]?.label || window.KEYWORD_DB?.[k]?.name || k.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (m) => m.toUpperCase());
      add(k, label, text, c.keywords[k]);
    }
    let terms = [];
    try { terms = TL?.termsIn ? TL.termsIn(c.text) : []; } catch {}
    for (const t of terms) {
      const safe = t.label.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
      const m = new RegExp(safe + ":?\\s*\\((\\d+)\\)").exec(c.text || "");
      add(t.name, t.label, t.text, m ? m[1] : (c.keywords || {})[t.name]);
    }
    return [...rows.values()].join("");
  }
  // Units a card puts onto the board (the World Tree, Militia...), found by name in its text.
  function summonedBy(c) {
    const text = String(c.text || "").toLowerCase();
    if (!text) return [];
    return Object.values(db).filter((t) => t && t.id !== c.id && (t.token || t.summonOnly) && t.type === "Unit" && t.name
      && text.includes(t.name.toLowerCase().replace(/^the /, ""))).slice(0, 2);
  }
  function summonRows(c) {
    return summonedBy(c).map((t) => `<div class="pv-summon">
        ${thumb(t) ? `<img src="${esc(thumb(t))}" alt="">` : ""}
        <div><div class="pv-summon-name">Summons: ${esc(t.name)}</div>
        <div class="pv-summon-stats">⚔ ${esc(t.attack)} · ♥ ${esc(t.health)} · Move ${esc(t.move ?? 2)}</div>
        <div class="pv-text">${esc(t.text || "")}</div>
        ${keywordRows(t) ? `<ul class="pv-kw">${keywordRows(t)}</ul>` : ""}</div>
      </div>`).join("");
  }
  function previewCard(c) {
    const stats = c.type === "Unit"
      ? `<span class="pv-stat">⚔ ${esc(c.attack)}</span><span class="pv-stat">♥ ${esc(c.health)}</span><span class="pv-stat">Move ${esc(c.move ?? 2)}</span>${(c.range || 1) > 1 ? `<span class="pv-stat">Range ${esc(c.range)}</span>` : ""}`
      : "";
    const kw = keywordRows(c);
    // v0.185.0: the art sits in the card's rarity frame; Fabled and Legendary ones are living (living-card.js).
    const R = window.CornRarity, LC = window.CornLivingCard, tier = R ? R.of(c.id) : "common";
    const art = bigArt(c) ? `<img class="art" src="${esc(bigArt(c))}" alt="">` : "";
    const framed = LC ? LC.card({ rarity: tier, art, faction: c.faction, id: c.id }) : art;
    return `<div class="pv-card">
      <div class="pv-art${LC ? " pv-art-lc" : ""}">${framed}<span class="pv-cost">${esc(c.cost)}</span>${window.CornSagaPreview?.button(c, "art") || ""}</div>
      <div class="pv-body">
        <div class="pv-name">${esc(c.name)}</div>
        <div class="pv-type">${esc(c.faction)} ${esc(c.type)}${isDraw(c) ? " · Draw" : ""}${R ? ` · <span class="rar-label ${tier}">${esc(R.NAMES[tier])}</span>` : ""}</div>
        ${stats ? `<div class="pv-stats">${stats}</div>` : ""}
        <div class="pv-text">${esc(c.text || "")}</div>
        ${kw ? `<ul class="pv-kw">${kw}</ul>` : ""}
        ${summonRows(c)}
        ${c.flavour ? `<div class="pv-flavour">“${esc(c.flavour)}”</div>` : ""}
      </div>
    </div>`;
  }
  function openPreview(id) {
    const c = db[id];
    if (!c || !edit) return;
    hideHover();
    let box = root.querySelector("#dkPreviewModal");
    if (!box) { box = document.createElement("div"); box.id = "dkPreviewModal"; root.appendChild(box); }
    const have = [...edit.cardIds, ...(edit.side || [])].filter((x) => x === id).length;
    const room = have < D.maxCopies(id);
    box.innerHTML = `<div class="pv-shade" data-pv-close-shade></div><div class="pv-modal" role="dialog" aria-label="${esc(c.name)}">
      ${previewCard(c)}
      <div class="pv-actions">
        <span class="pv-have">In this deck: ${edit.cardIds.filter((x) => x === id).length} main · ${(edit.side || []).filter((x) => x === id).length} sideboard (max ${D.maxCopies(id)})</span>
        <button type="button" data-pv-add="${esc(id)}" data-pv-to="main" ${room ? "" : "disabled"}>Add to deck</button>
        <button type="button" data-pv-add="${esc(id)}" data-pv-to="side" ${room ? "" : "disabled"} class="ghost">Add to sideboard</button>
        <button type="button" data-pv-close class="ghost">Close</button>
      </div></div>`;
    box.hidden = false;
    box.querySelector("[data-pv-close-shade]").addEventListener("click", closePreview);
    box.querySelector("[data-pv-close]").focus({ preventScroll: true });
  }
  // v0.184.3: your Leader in the card panel, as a living Legendary card, with a button to watch their strike.
  const LEADER_FOCUS = "@leader";
  // Each Leader strikes a rival from another faction.
  const RIVAL = { Humanum: "daemon_karzul", Daemons: "humanum_darius", Nereids: "dune_sehkara", Duneborn: "nereid_leader", Elphin: "sylph_voltaris", Sylphs: "elphin_oakheart", Dwarves: "daemon_karzul" };
  function leaderViewHtml() {
    const id = edit.leader, ld = leaderOf(id), LC = window.CornLivingCard;
    // The full painting (not the square portrait), so the card shows the whole figure.
    const full = window.CornArtLookup?.missing?.(`assets/art/leaders/${id}.png`) ? portrait(id) : `assets/art/leaders/${id}.webp`;
    const cardHtml = LC ? LC.leader(id, full) : `<img class="dk-leader-art" src="${esc(portrait(id))}" alt="">`;
    const canStrike = !!(window.CornCutins && LC?.posed(id));
    return `<div class="dk-lc">${cardHtml}</div>
      ${leaderStats(ld)}
      ${canStrike ? `<button type="button" class="dk-primary dk-lc-strike" data-leader-strike="${esc(id)}">▶ Watch the strike <small>(sound on)</small></button>
      <p class="dk-lc-note">The card plays through their poses: portrait, wind-up, strike, cast. Click a dot on the card to hold it on that pose; click it again to let it cycle.</p>` : ""}
      <p class="dk-leader-text">${esc(ld.text || "")}</p>
      ${leaderKw(ld)}`;
  }
  // v0.197.0: a Leader's numbers, like a Unit's. AP is what it can spend on steps, attacks and abilities each turn.
  function leaderStats(ld) {
    const stat = (icon, n, label) => `<span class="pv-stat" title="${esc(label)}">${icon} ${esc(n)}</span>`;
    return `<div class="pv-stats dk-leader-stats">${stat("⚔", ld.attack ?? 0, "Attack")}${stat("♥", ld.health ?? 0, "Health")}${stat("AP", ld.move ?? 2, "Action Points each turn: a step or an attack costs 1")}${(ld.range || 1) > 1 ? stat("Range", ld.range, "How many tiles away it can attack") : ""}</div>`;
  }
  // v0.189.7: what each of a Leader's keywords and terms means (Spell Ward, Ranged, Sand, Glass...).
  function leaderKw(ld) {
    let rows = "";
    try { rows = keywordRows({ ...ld, keywords: ld.keywords || {}, text: ld.text || "" }); } catch {}
    return rows ? `<ul class="pv-kw dk-leader-kw">${rows}</ul>` : "";
  }
  let striking = false;
  function watchStrike(id) {
    const CC = window.CornCutins;
    if (!CC || striking) return;
    const ld = leaderOf(id), rivalId = RIVAL[ld.faction] || "daemon_karzul", rv = leaderOf(rivalId);
    const unit = (lid, l, owner) => ({ id: `dk_${owner}_${lid}`, type: "Leader", cardId: lid, leaderId: lid, name: l.name || lid, faction: l.faction, owner, maxHealth: 14, health: 14 });
    // Sound on for this one strike, then the player's own setting is put back.
    const S = window.CornSoundMotion?.settings, keep = S ? { muted: S.muted, volume: S.volume } : null;
    if (S) { S.muted = false; if (!(S.volume > 0.2)) S.volume = 0.7; window.CornSoundMotion.apply?.(); }
    striking = true;
    CC.play({ a: unit(id, ld, "P1"), d: unit(rivalId, rv, "P2"), aBefore: 14, aAfter: 14, dBefore: 14, dAfter: 10, dLost: 4, aLost: 0, dDied: false, aDied: false });
    setTimeout(() => {
      striking = false;
      if (S && keep) { S.muted = keep.muted; S.volume = keep.volume; window.CornSoundMotion.apply?.(); }
    }, 5200);
  }
  function cardViewHtml() {
    if (focusId === LEADER_FOCUS && edit) return leaderViewHtml();
    const c = db[focusId];
    if (!c || !edit) return `<p class="dk-empty">Point at a card, or press its <b>i</b>, to see it here in full: its art, all of its text and what every rule on it means.</p>`;
    const main = edit.cardIds.filter((x) => x === focusId).length;
    const sideN = (edit.side || []).filter((x) => x === focusId).length;
    const room = main + sideN < D.maxCopies(focusId);
    const inPool = edit && pool(leaderOf(edit.leader).faction).some((x) => x.id === focusId);
    return `${previewCard(c)}
      ${inPool ? `<div class="pv-actions">
        <span class="pv-have">In this deck: ${main} main · ${sideN} sideboard (max ${D.maxCopies(focusId)})</span>
        <button type="button" data-pv-add="${esc(focusId)}" data-pv-to="main" ${room ? "" : "disabled"}>Add to deck</button>
        <button type="button" data-pv-add="${esc(focusId)}" data-pv-to="side" ${room ? "" : "disabled"}>Add to sideboard</button>
      </div>` : ""}`;
  }
  function cardViewShown() {
    const cv = root?.querySelector("#dkCardView");
    return !!(cv && cv.offsetParent);
  }
  function showInView(id) {
    if (!db[id] && id !== LEADER_FOCUS) return false;
    if (!cardViewShown()) return false;
    if (focusId === id) return true;
    focusId = id;
    const cv = root.querySelector("#dkCardView");
    cv.innerHTML = cardViewHtml();
    cv.scrollTop = 0;
    return true;
  }
  function closePreview() { const box = root?.querySelector("#dkPreviewModal"); if (box) box.hidden = true; }

  let hoverTimer = null;
  function hideHover() { clearTimeout(hoverTimer); const h = root?.querySelector("#dkHover"); if (h) h.hidden = true; }
  function onHover(event) {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    const el = event.target.closest?.("[data-hover]");
    if (!el || !root.contains(el)) { hideHover(); return; }
    const id = el.dataset.hover;
    clearTimeout(hoverTimer);
    if (cardViewShown()) { hideHover(); hoverTimer = setTimeout(() => showInView(id), 120); return; }
    hoverTimer = setTimeout(() => {
      const c = db[id];
      if (!c || root.querySelector("#dkPreviewModal:not([hidden])")) return;
      let h = root.querySelector("#dkHover");
      if (!h) { h = document.createElement("div"); h.id = "dkHover"; root.appendChild(h); }
      h.innerHTML = previewCard(c);
      h.hidden = false;
      const r = el.getBoundingClientRect();
      const w = 300, gap = 12;
      const left = r.right + gap + w < window.innerWidth ? r.right + gap : Math.max(8, r.left - gap - w);
      h.style.left = `${left}px`;
      h.style.top = `${Math.max(8, Math.min(r.top, window.innerHeight - h.offsetHeight - 8))}px`;
    }, 250);
  }

  function onClick(event) {
    const t = event.target.closest("button");
    if (!t || !root.contains(t)) return;
    if (t.dataset.tabBtn) { tab = t.dataset.tabBtn; draw(); return; }
    if (t.dataset.cost) { filters.cost = t.dataset.cost; draw(); return; }
    if (t.dataset.addto) { addTo = t.dataset.addto; draw(); return; }
    if (t.dataset.fold) { panels[t.dataset.fold] = !panels[t.dataset.fold]; savePanels(); hideHover(); draw(); return; }
    if (t.dataset.leaderView != null) {
      hideHover();
      if (showInView(LEADER_FOCUS)) { const cv = root.querySelector("#dkCardView"); cv.classList.remove("dk-pulse"); void cv.offsetWidth; cv.classList.add("dk-pulse"); return; }
      // Card panel folded or on a phone: open it in the preview box instead.
      let box = root.querySelector("#dkPreviewModal");
      if (!box) { box = document.createElement("div"); box.id = "dkPreviewModal"; root.appendChild(box); }
      box.innerHTML = `<div class="pv-shade" data-pv-close-shade></div><div class="pv-modal pv-leader" role="dialog" aria-label="${esc(leaderOf(edit.leader).name)}">${leaderViewHtml()}
        <div class="pv-actions"><button type="button" data-pv-close class="ghost">Close</button></div></div>`;
      box.hidden = false;
      box.querySelector("[data-pv-close-shade]").addEventListener("click", closePreview);
      box.querySelector("[data-pv-close]").focus({ preventScroll: true });
      return;
    }
    if (t.dataset.leaderStrike) { watchStrike(t.dataset.leaderStrike); return; }
    if (t.dataset.preview) {
      if (showInView(t.dataset.preview)) { const cv = root.querySelector("#dkCardView"); cv.classList.remove("dk-pulse"); void cv.offsetWidth; cv.classList.add("dk-pulse"); return; }
      openPreview(t.dataset.preview); return;
    }
    if (t.dataset.pvAdd) { closePreview(); const fake = { dataset: { add: t.dataset.pvAdd, to: t.dataset.pvTo } }; addCard(fake); return; }
    if (t.dataset.pvClose != null) { closePreview(); return; }
    if (t.dataset.add) { addCard(t); return; }
    onOtherClick(t);
  }

  function addCard(t) {
    {
      const id = t.dataset.add;
      const to = t.dataset.to || addTo;
      const have = [...edit.cardIds, ...edit.side].filter((x) => x === id).length;
      if (have >= D.maxCopies(id)) { flash(`Max ${D.maxCopies(id)} copies of ${db[id].name} (main deck and sideboard together).`); return; }
      if (to === "side") {
        if (edit.side.length >= D.SIDE_MAX) { flash(`The sideboard is full (${D.SIDE_MAX}).`); return; }
        edit.side.push(id); draw(); return;
      }
      if (edit.cardIds.length >= D.DECK_SIZE) { flash(`The deck is full (${D.DECK_SIZE}). Remove a card first.`); return; }
      edit.cardIds.push(id); draw(); return;
    }
  }

  function onOtherClick(t) {
    if (t.dataset.sideRemove) {
      const at = edit.side.lastIndexOf(t.dataset.sideRemove);
      if (at >= 0) edit.side.splice(at, 1);
      draw(); return;
    }
    if (t.dataset.remove) {
      const at = edit.cardIds.lastIndexOf(t.dataset.remove);
      if (at >= 0) edit.cardIds.splice(at, 1);
      draw(); return;
    }
    const action = t.dataset.dk;
    const deck = t.dataset.id ? window.DECK_DB[t.dataset.id] : null;
    if (action === "close") close();
    else if (action === "new") newDeck();
    else if (action === "copy" && deck) startEdit(deck, true);
    else if (action === "edit" && deck) startEdit(deck, false);
    else if (action === "dup" && deck) { const id = newId(`${deck.name} copy`); save({ ...deck, id, name: `${deck.name} (copy)`.slice(0, 40), cardIds: [...deck.cardIds] }); draw(); }
    else if (action === "del" && deck) {
      if (!confirm(`Delete "${deck.name}"? This can't be undone (copy its share code first to keep it).`)) return;
      delete window.DECK_DB[deck.id];
      try { v026SaveDecksToLocal(); v026PopulateAllSetupDecks(); } catch {}
      draw();
    }
    else if (action === "code" && deck) shareCode(deck.cardIds, deck.faction, deck.leader, deck.sideboard);
    else if (action === "paste") {
      const code = prompt("Paste a deck share code:");
      if (!code) return;
      try {
        const got = D.decode(code);
        const leader = got.leader && leaderOf(got.leader) ? got.leader : playable().find((id) => leaderOf(id).faction === got.faction);
        edit = { id: null, name: "Pasted deck", leader, cardIds: got.cardIds, side: got.sideboard || [] };
        view = "build"; tab = "deck"; draw();
      } catch (error) { flash(error.message); }
    }
    else if (action === "back") { view = "home"; draw(); }
    else if (action === "save") { storeEdit(); flash(`Saved "${edit.name}". Pick it in the Deck list on Start Match.`); draw(); }
    else if (action === "fill") { const before = edit.cardIds.length; edit.cardIds = fill(edit.cardIds, edit.leader); flash(`Added ${edit.cardIds.length - before} cards.`); draw(); }
    else if (action === "test") testAgainstBot();
    else if (action === "code-edit") shareCode(edit.cardIds, leaderOf(edit.leader).faction, edit.leader, edit.side);
  }
  function onChange(event) {
    const t = event.target;
    if (t.id === "dkType") filters.type = t.value;
    else if (t.id === "dkRole") filters.role = t.value;
    else if (t.id === "dkRarity") filters.rarity = t.value;
    else if (t.id === "dkName") { edit.name = t.value; return; }
    else if (t.id === "dkLeader") {
      const next = leaderOf(t.value);
      if (next.faction !== leaderOf(edit.leader).faction && edit.cardIds.length &&
        !confirm(`${next.name} is ${next.faction}. Switching faction empties this deck. Continue?`)) { t.value = edit.leader; return; }
      if (next.faction !== leaderOf(edit.leader).faction) { edit.cardIds = []; edit.side = []; }
      edit.leader = t.value;
    } else return;
    draw();
  }
  function onInput(event) {
    if (event.target.id !== "dkSearch") return;
    filters.text = event.target.value;
    const pos = event.target.selectionStart;
    draw();
    const box = root.querySelector("#dkSearch");
    box.focus();
    try { box.setSelectionRange(pos, pos); } catch {}
  }

  function ensure() {
    if (root) return;
    root = document.createElement("div");
    root.id = "decksScreenV154";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "My Decks");
    root.innerHTML = `<div class="dk-body"></div><div class="dk-flash" role="status"></div>`;
    document.body.appendChild(root);
    root.addEventListener("click", onClick);
    root.addEventListener("mouseover", onHover);
    root.addEventListener("mouseleave", hideHover);
    // Escape closes an open card preview first, and only then the whole screen.
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && root.querySelector("#dkPreviewModal:not([hidden])")) { closePreview(); e.stopPropagation(); }
    });
    root.addEventListener("change", onChange);
    root.addEventListener("input", onInput);
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || root.hidden) return;
      if (root.querySelector("#dkPreviewModal:not([hidden])")) { closePreview(); return; }
      close();
    });
  }

  // ---- entry point on Start Match -----------------------------------------------------------------
  function addEntry() {
    const start = document.getElementById("setupStartBtn");
    if (!start || document.getElementById("myDecksBtnV154")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "myDecksBtnV154";
    btn.textContent = "My Decks";
    btn.addEventListener("click", open);
    start.before(btn);
  }
  addEntry();
  document.addEventListener("DOMContentLoaded", addEntry);
  if (/[#&?]decks\b/.test(location.hash + location.search)) setTimeout(open, 300);

  const style = document.createElement("style");
  style.textContent = `
    #myDecksBtnV154 { margin-right: 8px; }
    body.decks-open-v154 #firstPlayOverlay { display: none !important; }
    #decksScreenV154 { position: fixed; inset: 0; z-index: 9400; background: #0e0c08; color: #f1e6cc; display: flex; flex-direction: column; font: 14px/1.35 system-ui, sans-serif; }
    #decksScreenV154[hidden] { display: none; }
    #decksScreenV154 .dk-body { flex: 1; display: flex; flex-direction: column; min-height: 0; padding: 14px 20px; gap: 10px; }
    #decksScreenV154 button { background: #3a2f1c; color: #f1e6cc; border: 1px solid #6b5a36; border-radius: 6px; padding: 5px 10px; cursor: pointer; font: inherit; }
    #decksScreenV154 button:hover { border-color: #f2c14e; }
    #decksScreenV154 .dk-primary { background: #8a6a1e; border-color: #f2c14e; font-weight: 600; }
    #decksScreenV154 .dk-danger { border-color: #8a3a2a; }
    #decksScreenV154 input, #decksScreenV154 select { background: #211b10; color: #f1e6cc; border: 1px solid #6b5a36; border-radius: 6px; padding: 5px 8px; font: inherit; }
    .dk-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .dk-head h2 { margin: 0; font-size: 22px; }
    .dk-head-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .dk-scroll { overflow: auto; flex: 1; }
    .dk-scroll h3 { margin: 14px 0 8px; font-size: 15px; color: #d8c08a; }
    .dk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
    .dk-tile { display: flex; gap: 10px; background: #231c11; border: 1px solid #4d3f24; border-radius: 10px; padding: 8px; }
    .dk-portrait { width: 72px; height: 72px; flex: none; border-radius: 8px; overflow: hidden; background: #120e08; }
    .dk-portrait img { width: 100%; height: 100%; object-fit: cover; }
    .dk-tile-body { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .dk-sub { color: #bfae86; font-size: 12px; }
    .dk-badge { align-self: flex-start; font-size: 11px; padding: 1px 7px; border-radius: 9px; }
    .dk-ok { background: #24502c; } .dk-bad { background: #6a2a1e; }
    .dk-actions { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 3px; }
    .dk-actions button { padding: 2px 8px; font-size: 12px; }
    .dk-empty { color: #bfae86; }
    .dk-tabs { display: none; gap: 6px; }
    .dk-tabs .on { background: #8a6a1e; }
    .dk-build { flex: 1; min-height: 0; display: grid; grid-template-columns: var(--dk-left, 320px) minmax(0, 1fr) var(--dk-right, 330px); grid-template-rows: auto minmax(0, 1fr); gap: 10px; }
    .dk-view { display: flex; flex-direction: column; gap: 6px; padding: 8px; }
    .dk-view-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 2px; }
    .dk-view-body .pv-card { box-shadow: none; flex: none; }
    .dk-view-body .pv-art { aspect-ratio: 2 / 3; }
    .dk-view-body .pv-art img { object-position: center; }
    .dk-view-body .pv-actions { justify-content: flex-start; } .dk-view-body .pv-have { text-align: left; }
    .dk-view-body.dk-pulse .pv-card { animation: dkPulse .6s; }
    @keyframes dkPulse { from { border-color: #fff3c4; box-shadow: 0 0 0 3px rgba(242, 193, 78, .6); } }
    .dk-ph { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 13px; color: #d8c08a; flex: none; }
    #decksScreenV154 .dk-ph button { padding: 1px 8px; font-size: 12px; }
    .dk-unfold { display: none !important; }
    @media (min-width: 761px) {
      .dk-folded { padding: 0 !important; overflow: hidden !important; }
      .dk-folded > :not(.dk-unfold) { display: none !important; }
      .dk-folded > .dk-unfold { display: block !important; width: 100%; height: 100%; writing-mode: vertical-rl; padding: 10px 0 !important; border: none !important; border-radius: 10px !important; background: #231c11 !important; letter-spacing: .06em; }
    }
    .dk-panel { background: #1b150c; border: 1px solid #4d3f24; border-radius: 10px; padding: 10px; min-height: 0; }
    .dk-leader { grid-column: 1 / -1; }
    .dk-leader-row { display: flex; gap: 12px; align-items: flex-start; }
    .dk-leader-art { width: 84px; height: 84px; object-fit: cover; border-radius: 8px; flex: none; }
    .dk-leader-btn { position: relative; padding: 0 !important; border: 0 !important; background: none !important; border-radius: 8px; cursor: pointer; flex: none; line-height: 0; }
    .dk-leader-btn:hover .dk-leader-art, .dk-leader-btn:focus-visible .dk-leader-art { outline: 2px solid #f0d182; outline-offset: 1px; }
    .dk-leader-eye { position: absolute; left: 4px; right: 4px; bottom: 4px; padding: 2px 0; border-radius: 5px; background: rgba(12,9,4,.78); color: #f6dc97; font: 600 10.5px/1.3 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
    .dk-lc { padding: 4px 6px 2px; }
    .dk-lc-strike { margin: 2px 6px 0; padding: 8px 10px !important; font-size: 14px !important; }
    .dk-lc-strike small { opacity: .75; font-size: 11px; margin-left: 4px; }
    .dk-lc-note { margin: 0 6px; font-size: 12px; color: #bfae86; }
    #dkPreviewModal .dk-lc { width: min(70vw, 240px); margin: 0 auto; }
    /* The battle close-up plays over the deckbuilder when a Leader's strike is watched from here. */
    body:has(#decksScreenV154:not([hidden])) #bciLayer { z-index: 9600; }
    .dk-leader-info { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; flex: 1; }
    .dk-leader-info label { display: flex; gap: 6px; align-items: center; }
    #dkPreviewModal .pv-leader { background: #17110a; border: 1px solid #6b5426; border-radius: 14px; padding: 16px 18px; max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box; justify-content: flex-start; }
    .dk-leader-stats { flex-basis: 100%; } .dk-lc ~ .dk-leader-stats { justify-content: center; } .dk-leader-stats .pv-stat { font-size: 15px; padding: 2px 10px; }
    .dk-leader-text { margin: 0; flex-basis: 100%; color: #d8c08a; font-size: 13px; }
    .dk-cards { display: flex; flex-direction: column; gap: 8px; }
    .dk-filters { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .dk-chips { display: flex; gap: 3px; } .dk-chips button { padding: 3px 8px; } .dk-chips .on { background: #8a6a1e; }
    .dk-card-grid { overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; align-content: start; }
    .dk-card { position: relative; display: flex !important; flex-direction: column; text-align: left; padding: 6px !important; gap: 2px; background: #2a2114 !important; }
    .dk-card.full { opacity: .45; }
    .dk-tile { position: relative; display: flex; } .dk-tile > .dk-card { flex: 1; }
    .dk-peek { position: absolute !important; bottom: 6px; right: 6px; width: 24px; height: 24px; padding: 0 !important; border-radius: 50% !important; font: italic 700 13px Georgia, serif; z-index: 2; }
    button.dk-rn { background: none !important; border: none !important; padding: 0 !important; color: inherit; text-align: left; cursor: pointer; font: inherit; flex: 1; }
    button.dk-rn:hover { text-decoration: underline; }
    .pv-summon { display: flex; gap: 8px; margin: 8px 0 4px; padding: 7px; border: 1px solid rgba(240, 209, 130, .3); border-radius: 8px; background: rgba(255, 255, 255, .03); }
    .pv-summon img { width: 52px; height: 78px; object-fit: cover; border-radius: 5px; flex: none; }
    .pv-summon-name { font-weight: 700; color: #f6dc97; font-size: 13px; }
    .pv-summon-stats { font-size: 12px; opacity: .85; margin: 1px 0 3px; }
    .pv-summon .pv-text { font-size: 12px; }
    #dkPreviewModal .pv-modal { max-height: 94vh; overflow-y: auto; }
    #dkPreviewModal .pv-card, #dkPreviewModal .pv-actions { flex: none; }
    #dkPreviewModal .pv-art { aspect-ratio: 2 / 3; } #dkPreviewModal .pv-art img { object-position: center; }
    #dkHover { position: fixed; z-index: 30; width: 300px; pointer-events: none; }
    #dkHover[hidden], #dkPreviewModal[hidden] { display: none; }
    #dkPreviewModal { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; }
    #dkPreviewModal .pv-shade { position: absolute; inset: 0; background: rgba(0,0,0,.7); }
    #dkPreviewModal .pv-modal { position: relative; width: min(92vw, 360px); max-height: 92vh; overflow: auto; display: flex; flex-direction: column; gap: 8px; }
    .pv-card { background: #1b150c; border: 2px solid #c9a24a; border-radius: 12px; overflow: hidden; color: #f1e6cc; box-shadow: 0 10px 30px rgba(0,0,0,.6); }
    .pv-art { position: relative; aspect-ratio: 2 / 2.1; background: #120e08; }
    .pv-art.pv-art-lc { aspect-ratio: auto !important; background: none; padding: 4px 4px 0; }
    .pv-art-lc .lc-card .art { object-position: center 22% !important; }
    .pv-art-lc .pv-cost { z-index: 8; top: 12px !important; left: 12px !important; }
    .pv-art img { width: 100%; height: 100%; object-fit: cover; object-position: center 30%; display: block; }
    .pv-cost { position: absolute; top: 8px; left: 8px; background: #1f4f8a; border: 2px solid #9cc3f0; border-radius: 50%; width: 34px; height: 34px; display: grid; place-items: center; font-weight: 800; font-size: 18px; }
    .pv-body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 5px; }
    .pv-name { font-size: 19px; font-weight: 700; } .pv-type { font-size: 12px; color: #d8c08a; text-transform: uppercase; letter-spacing: .04em; }
    .pv-stats { display: flex; gap: 6px; flex-wrap: wrap; } .pv-stat { background: #2a2114; border: 1px solid #4d3f24; border-radius: 6px; padding: 1px 7px; font-size: 13px; font-weight: 700; }
    .pv-text { font-size: 14px; line-height: 1.35; } .pv-kw { margin: 0; padding-left: 16px; font-size: 12px; color: #d8c08a; display: flex; flex-direction: column; gap: 2px; }
    .pv-flavour { font-style: italic; font-size: 12px; color: #bfae86; }
    .pv-actions button[disabled] { opacity: .4; cursor: default; }
    .pv-actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; } .pv-have { flex-basis: 100%; font-size: 12px; color: #f1e6cc; text-align: right; }
    .dk-cost { position: absolute; top: 4px; left: 4px; background: #1f4f8a; border-radius: 50%; width: 22px; height: 22px; display: grid; place-items: center; font-weight: 700; z-index: 1; }
    .dk-have { position: absolute; top: 4px; right: 4px; background: #8a6a1e; border-radius: 9px; padding: 0 6px; font-size: 12px; z-index: 1; }
    .dk-art { display: block; height: 78px; border-radius: 6px; overflow: hidden; background: #120e08; }
    .dk-art img { width: 100%; height: 100%; object-fit: cover; }
    .dk-name { font-weight: 600; font-size: 13px; }
    .dk-meta { font-size: 11px; color: #d8c08a; }
    .dk-text { font-size: 11px; color: #bfae86; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .dk-list { display: flex; flex-direction: column; gap: 6px; overflow: auto; }
    .dk-count { font-size: 22px; font-weight: 700; color: #e08a6a; } .dk-count.ok { color: #8ad08a; }
    .dk-curve { display: flex; gap: 4px; height: 70px; align-items: flex-end; }
    .dk-bar { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; font-size: 10px; }
    .dk-bar span { width: 100%; background: #f2c14e; border-radius: 3px 3px 0 0; min-height: 1px; }
    .dk-bar b { order: -1; font-weight: 400; } .dk-bar i { font-style: normal; color: #bfae86; }
    .dk-mix { font-size: 12px; } .dk-warn { color: #e08a6a; font-weight: 700; }
    .dk-nudge { margin: 0; font-size: 12px; color: #e0b06a; }
    .dk-problems { margin: 0; padding-left: 18px; font-size: 12px; color: #e08a6a; } .dk-problems .ok { color: #8ad08a; }
    .dk-rows { display: flex; flex-direction: column; gap: 2px; }
    .dk-row { display: grid; grid-template-columns: 24px 1fr auto 26px 26px; gap: 4px; align-items: center; font-size: 13px; }
    .dk-row button { padding: 0 !important; height: 24px; }
    .dk-rc { background: #1f4f8a; border-radius: 50%; width: 20px; height: 20px; display: grid; place-items: center; font-size: 11px; }
    .dk-addto { display: inline-flex; gap: 3px; align-items: center; margin-left: auto; } .dk-addto .on { background: #8a6a1e; }
    .dk-side-head { margin: 8px 0 2px; font-size: 13px; color: #d8c08a; } .dk-side-head small { font-weight: 400; color: #bfae86; }
    .dk-flash { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #3a2f1c; border: 1px solid #f2c14e; padding: 8px 14px; border-radius: 8px; opacity: 0; pointer-events: none; transition: opacity .2s; }
    .dk-flash.on { opacity: 1; }
    @media (max-width: 760px) {
      .dk-tabs { display: flex; }
      .dk-build { display: block; overflow: auto; }
      .dk-build > .dk-panel { display: none; height: 100%; }
      .dk-ph { display: none; }
      .dk-build[data-active="leader"] > .dk-leader, .dk-build[data-active="cards"] > .dk-cards, .dk-build[data-active="deck"] > .dk-list { display: flex; flex-direction: column; }
      .dk-card-grid { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
      #decksScreenV154 .dk-body { padding: 10px; }
    }
  `;
  document.head.appendChild(style);

  window.CornDecksScreen = { version: VERSION, open, close, fill, pool };
})();
