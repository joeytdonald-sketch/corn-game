// v0.158.12 playtest fixes.
// - Units can't attack the turn they are played (they can still move and spend
//   AP), unless they have Haste.
// - Cloak is lost while an enemy is next to it (within 1 tile), as the original
//   design had it; its text says so.
// - Card preview helpers: keywords a card's text names, and temporary effects
//   (used by board-side-panel.js).
// - Deck and Graveyard open in a window you can browse (any time, either turn).
// - With "Keep hand up" on, End Turn and the action buttons sit above the hand.
// - On the hosted site the Server box is hidden: there is only one server.
(function () {
  "use strict";
  if (typeof state === "undefined") return;

  const setKeyword = (name, group, text) => {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { ...(window.KEYWORD_DB[name] || {}), group, text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- Units can't attack the turn they arrive ----------------------------------------------
  const HASTE_TEXT = "Can attack the turn it is played.";
  const ARRIVING_TEXT = "Played this turn: it can move and spend AP, but can't attack until your next turn (unless it has Haste).";
  setKeyword("Haste", "Combat", HASTE_TEXT);
  setKeyword("Arriving", "Status", ARRIVING_TEXT);
  // Every turn start counts, so the key changes even when a turn number repeats.
  const turnKey = () => `${state.turnSerialV015812 || 0}:${state.activePlayer}`;

  // Units made before the first turn starts (the starting board) are not "arriving".
  const previousStartTurn = startTurn;
  startTurn = function () {
    if (state) {
      state.matchLiveV015812 = true;
      state.turnSerialV015812 = (Number(state.turnSerialV015812) || 0) + 1;
    }
    return previousStartTurn.apply(this, arguments);
  };
  const previousMake = makeUnitFromCard;
  makeUnitFromCard = function () {
    const unit = previousMake.apply(this, arguments);
    try {
      if (unit && unit.type === "Unit" && state?.matchLiveV015812 && !state.winner) unit.arrivedV015812 = turnKey();
    } catch { /* never blocks making a Unit */ }
    return unit;
  };
  function arriving(unit) {
    return !!unit && unit.type === "Unit" && unit.arrivedV015812 === turnKey() && unit.owner === state.activePlayer &&
      !(typeof hasKeyword === "function" && hasKeyword(unit, "Haste"));
  }
  const previousLegalAttacks = legalAttacks;
  legalAttacks = function (unit) {
    if (arriving(unit)) return [];
    return previousLegalAttacks.apply(this, arguments);
  };
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker) {
    if (arriving(attacker)) throw new Error(`${attacker.name} was played this turn: it can move, but can't attack until your next turn (no Haste).`);
    return previousAttackUnit.apply(this, arguments);
  };

  // Haste goes to fast attackers, mostly Humanum knights and the Daemon swarm.
  // Their stats are unchanged: they attack at once, as every Unit did before.
  const HASTE_CARDS = [
    "humanum_destrier_lancer", "humanum_knight_errant", "humanum_rose_squire",
    "daemon_gibbering_imp", "daemon_lesser_fiend", "daemon_fire_dancer",
    "sylph_wind_scout"
  ];
  for (const id of HASTE_CARDS) {
    const card = typeof CARD_DB !== "undefined" ? CARD_DB[id] : null;
    if (!card) continue;
    card.keywords = { ...(card.keywords || {}), Haste: 1 };
    if (!/^Haste\b/.test(card.text || "")) card.text = card.text ? `Haste. ${card.text}` : "Haste.";
  }

  // ---- Cloak: lost while an enemy is next to it ---------------------------------------------
  const CLOAK_TEXT = "Can't be attacked or targeted by enemies, except while an enemy is next to it (within 1 tile). Attacking breaks Cloak until the start of your next turn. Cleanse, Purge, Silence and Nullify also suppress it. Cloak from a Spell lasts the turns stated.";
  setKeyword("Cloak", "Status", CLOAK_TEXT);
  function spotted(unit) {
    if (!unit?.pos || typeof distance !== "function") return false;
    return state.units.some((e) => e && e.alive && isFoe(e.owner, unit.owner) && e.pos && distance(e.pos, unit.pos) <= 1);
  }
  // ---- Submerge (v0.158.13): the Nereids' Cloak, only in Water or Flood ---------------------
  // A Nereid Unit printed with Cloak has Submerge instead. Submerged, it counts as Cloaked
  // (so every Cloak rule applies: targeting, the bot, an enemy next to it, Silence, Purge).
  const SUBMERGE_TEXT = "Cloak while on Water or Flood: can't be attacked or targeted by enemies, except while an enemy is next to it (within 1 tile). Attacking breaks it until the start of your next turn.";
  setKeyword("Submerge", "Status", SUBMERGE_TEXT);
  if (typeof CARD_DB !== "undefined") {
    for (const card of Object.values(CARD_DB)) {
      if (!card || card.faction !== "Nereids" || card.type !== "Unit" || !card.keywords?.Cloak) continue;
      const { Cloak, ...rest } = card.keywords;
      card.keywords = { ...rest, Submerge: Cloak };
      if (card.text) card.text = card.text.replace(/\bCloak\b/g, "Submerge");
    }
  }
  const inWater = (unit) => {
    const t = unit?.pos && typeof terrainAt === "function" ? terrainAt(unit.pos) : null;
    return t === Terrain.WATER || t === Terrain.FLOOD;
  };
  function submerged(unit) {
    if (!unit || !unit.alive || !unit.keywords?.Submerge) return false;
    if (typeof isSilenced === "function" && isSilenced(unit)) return false;
    if (unit.statuses?.CloakSuppressed) return false;
    return inWater(unit);
  }
  const previousKeywordValue = keywordValue;
  keywordValue = function (unit, name) {
    let value = previousKeywordValue.apply(this, arguments);
    if (name === "Cloak" && !(value > 0) && submerged(unit)) value = 1;
    if (name === "Cloak" && value > 0 && unit && spotted(unit)) return 0;
    return value;
  };
  // Attacking breaks Submerge until the owner's next turn, like Cloak (the same reveal status).
  const previousResolveAttack = resolveAttack;
  resolveAttack = function (attacker) {
    const was = !!attacker && attacker.keywords?.Submerge && submerged(attacker);
    const result = previousResolveAttack.apply(this, arguments);
    if (was && attacker.alive && !attacker.statuses?.CloakSuppressed) {
      attacker.statuses.CloakSuppressed = { name: "CloakSuppressed", value: 1, duration: null, revealedByAttack: true };
      if (typeof log === "function") log(`${attacker.name} attacks and surfaces until its next turn.`);
    }
    return result;
  };

  // ---- card preview helpers -----------------------------------------------------------------
  // Words that are in the keyword list but read as plain English in rules text.
  const SKIP = new Set(["Unit", "Units", "Spell", "Leader", "Mana", "AP", "Attack", "Health", "Move", "Range", "Plains", "Heartland", "Status"]);
  const labelsFor = (key) => {
    const spaced = key.replace(/([a-z])([A-Z])/g, "$1 $2");
    return spaced === key ? [key] : [key, spaced];
  };
  // The card's own text may name any keyword. Another keyword's rule only counts when it
  // grants one ("Armour (1)", "+1 Armour", "gains Shield"): rules that merely mention a
  // keyword (Spell Ward names Poison, Cloak names Silence) don't put it on the card.
  const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const answers = new Map();
  function referencedKeywords(card, have) {
    const db = window.KEYWORD_DB || {};
    const owned = new Set(Object.keys(have || {}).filter((k) => have[k]));
    const own = String(card?.text || "");
    const rules = [...owned].map((k) => db[k]?.text || "").join(" \n ");
    // v0.214.0 (speed): the side panel asks on every redraw, and the answer depends on nothing else.
    const asked = `${Object.keys(db).length}|${[...owned].join()}|${own}|${rules}`, known = answers.get(asked);
    if (known) return known.slice();
    if (answers.size > 300) answers.clear();
    const found = [];
    for (const key of Object.keys(db)) {
      if (owned.has(key) || SKIP.has(key) || key.length < 3) continue;
      const labels = labelsFor(key).map(escapeRe);
      const named = labels.some((l) => new RegExp(`(^|[^A-Za-z])${l}([^A-Za-z]|$)`).test(own));
      const granted = labels.some((l) => new RegExp(`(\\+\\d+ ${l}\\b|\\bgains? ${l}\\b|(^|[^A-Za-z])${l} \\(\\d)`).test(rules));
      if (named || granted) found.push(key);
      if (found.length >= 8) break;
    }
    answers.set(asked, found.slice());
    return found;
  }
  function temporaryChips(unit) {
    const out = {};
    if (!unit) return out;
    let armour = Number(unit.legionArmourV01589) || 0;
    try {
      const printed = Number(unit.keywords?.Armour) || 0;
      const total = typeof armourReduction === "function" ? Number(armourReduction(unit)) || 0 : printed;
      armour += Math.max(0, total - printed - (Number(unit.keywords?.Plate) || 0)); // Plate has its own chip
    } catch { /* optional */ }
    if (armour > 0) out.Armour = armour;
    if (arriving(unit)) out.Arriving = 1;
    return out;
  }

  // ---- Deck and Graveyard window ------------------------------------------------------------
  function viewerSeat() {
    return window.CornPlaytestV01589?.viewerSeat?.() || window.CornOnline?.session?.assignedPlayer || state.activePlayer;
  }
  const cardOf = (id) => (typeof CARD_DB !== "undefined" && CARD_DB[id]) || (typeof LEADER_DB !== "undefined" && LEADER_DB?.[id]) || null;
  const artOf = (card) => card?.thumbnailSrc || card?.artOnlySrc || card?.vanity?.art?.src || (typeof v050CardImageSrc === "function" ? v050CardImageSrc(card) : "");
  function ensureStyle() {
    if (document.getElementById("cgPileStyle")) return;
    const style = document.createElement("style");
    style.id = "cgPileStyle";
    style.textContent = `
      #cgPileModal { position: fixed; inset: 0; z-index: 4000; background: rgba(8,6,2,.66); display: flex; align-items: center; justify-content: center; }
      #cgPileModal .pm-box { width: min(760px, 94vw); max-height: 84vh; display: flex; flex-direction: column; background: #1c160c; color: #f1e5c4;
        border: 1px solid #b9974f; border-radius: 12px; box-shadow: 0 18px 50px rgba(0,0,0,.6); }
      #cgPileModal .pm-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid rgba(214,190,140,.3); }
      #cgPileModal .pm-head h3 { margin: 0; font-size: 17px; flex: 1; }
      #cgPileModal .pm-tab { padding: 3px 10px; border-radius: 999px; border: 1px solid rgba(233,196,106,.5); background: transparent; color: #f1e5c4; cursor: pointer; font-size: 12px; }
      #cgPileModal .pm-tab[aria-pressed="true"] { background: #3a2c10; border-color: #f0d182; }
      #cgPileModal .pm-close { border: 0; background: transparent; color: #f1e5c4; font-size: 22px; cursor: pointer; line-height: 1; }
      #cgPileModal .pm-note { padding: 6px 14px 0; font-size: 12px; color: #c9b27c; }
      #cgPileModal .pm-grid { overflow: auto; padding: 10px 14px 14px; display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
      #cgPileModal .pm-card { cursor: pointer; border: 1px solid rgba(214,190,140,.3); border-radius: 8px; background: rgba(255,255,255,.04); padding: 5px; text-align: left; color: inherit; font: inherit; }
      #cgPileModal .pm-card:hover, #cgPileModal .pm-card:focus-visible { border-color: #f0d182; background: rgba(240,209,130,.1); }
      #cgPileModal .pm-card img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 5px; display: block; }
      #cgPileModal .pm-card b { display: block; font-size: 12px; margin-top: 4px; }
      #cgPileModal .pm-card span { font-size: 10.5px; color: #bfae86; }
      #cgPileModal .pm-empty { padding: 20px 14px; color: #bfae86; }
      #cgPileModal .pm-box { width: min(1040px, 96vw); }
      #cgPileModal .pm-body { display: flex; min-height: 0; flex: 1; }
      #cgPileModal .pm-body .pm-grid { flex: 1; min-width: 0; }
      #cgPileModal .pm-detail { width: 300px; flex: none; overflow: auto; padding: 12px 14px 14px; border-left: 1px solid rgba(214,190,140,.3); background: rgba(0,0,0,.18); }
      #cgPileModal .pm-detail.pm-blank { display: flex; align-items: center; justify-content: center; color: #bfae86; font-size: 13px; text-align: center; }
      #cgPileModal .pm-detail img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 8px; display: block; }
      #cgPileModal .pm-detail h4 { margin: 8px 0 2px; font-size: 17px; color: #f6e7b8; }
      #cgPileModal .pm-d-type { font-size: 12px; color: #c9b27c; text-transform: uppercase; letter-spacing: .05em; }
      #cgPileModal .pm-d-stats { display: flex; gap: 6px; margin: 8px 0; flex-wrap: wrap; }
      #cgPileModal .pm-d-stats span { padding: 2px 8px; border-radius: 6px; background: rgba(255,255,255,.07); font-size: 12px; }
      #cgPileModal .pm-d-stats b { color: #ffe08a; }
      #cgPileModal .pm-d-kws { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 6px; }
      #cgPileModal .pm-d-kws span { font-size: 11px; padding: 1px 7px; border-radius: 9px; background: rgba(240,209,130,.14); border: 1px solid rgba(240,209,130,.25); }
      #cgPileModal .pm-d-text { font-size: 13px; line-height: 1.45; white-space: pre-wrap; }
      #cgPileModal .pm-d-kwlist { margin: 6px 0 0; padding: 7px 9px; list-style: none; font-size: 12px; line-height: 1.4; background: rgba(255,255,255,.05); border-radius: 7px; display: flex; flex-direction: column; gap: 4px; }
      #cgPileModal .pm-d-kwlist b { color: #f6d77a; }
      #cgPileModal .pm-d-flav { margin-top: 8px; font-size: 12px; font-style: italic; color: #bfae86; }
      #cgPileModal .pm-card.pm-on { border-color: #f0d182; background: rgba(240,209,130,.16); }
      @media (max-width: 700px) { #cgPileModal .pm-body { flex-direction: column-reverse; } #cgPileModal .pm-detail { width: auto; border-left: 0; border-top: 1px solid rgba(214,190,140,.3); max-height: 46vh; } #cgPileModal .pm-detail img { width: 40%; float: left; margin-right: 10px; } }
    `;
    document.head.appendChild(style);
  }
  let pileView = null; // { kind, seat }
  function closePiles() {
    document.getElementById("cgPileModal")?.remove();
    pileView = null;
  }
  // v0.158.20 (playtest: "you can click a card but can't review it, clicking brings you back to
  // the board"): the window shows the clicked card in full, beside the list.
  function detailHtml(id) {
    const card = cardOf(id);
    if (!card) return `<div class="pm-detail pm-blank">Click a card to read it here.</div>`;
    const big = card.artOnlySrc || card.vanity?.art?.src || artOf(card);
    const stats = card.type === "Unit" || card.type === "Leader"
      ? [["Attack", card.attack], ["Health", card.health], ["Move", card.move], ["Range", card.range || 1]]
      : card.type === "Spell" ? [["Range", card.needsNoTarget ? "none" : (typeof spellRangeFor === "function" ? (() => { try { return spellRangeFor(card); } catch { return 2; } })() : 2)]] : [];
    const db = window.KEYWORD_DB || {};
    const kws = Object.entries(card.keywords || card.grants?.keywords || {}).filter(([, v]) => v)
      .map(([k, v]) => `<span title="${esc(db[k]?.text || "")}">${esc(db[k]?.label || k)}${typeof v === "number" && v > 1 ? ` (${v})` : ""}</span>`).join("");
    const type = [card.faction, card.type, card.cost != null ? `${card.cost} Mana` : ""].filter(Boolean).join(" · ");
    return `<div class="pm-detail">${big ? `<img src="${esc(big)}" alt="">` : ""}<h4>${esc(card.name || id)}</h4><div class="pm-d-type">${esc(type)}</div>` +
      (stats.length ? `<div class="pm-d-stats">${stats.map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join("")}</div>` : "") +
      (kws ? `<div class="pm-d-kws">${kws}</div>` : "") +
      `<div class="pm-d-text">${esc(card.text || "")}</div>` +
      // v0.180: the shared keyword inspector.
      ((() => { const rows = window.CornTileLanguage?.keywordRows?.(card); return rows ? `<ul class="pm-d-kwlist">${rows}</ul>` : ""; })()) +
      `${card.flavour ? `<div class="pm-d-flav">${esc(card.flavour)}</div>` : ""}</div>`;
  }
  function showDetail(id) {
    const modal = document.getElementById("cgPileModal");
    const old = modal?.querySelector(".pm-detail");
    if (!old) return;
    old.outerHTML = detailHtml(id);
    modal.querySelectorAll(".pm-card").forEach((b) => b.classList.toggle("pm-on", b.dataset.pmCard === id));
  }
  function openPile(kind, seat) {
    ensureStyle();
    const me = viewerSeat();
    seat = seat || me;
    if (kind === "deck") seat = me; // only your own deck (and never its order)
    pileView = { kind, seat };
    const players = Object.keys(state.players || {});
    const player = state.players?.[seat];
    const pile = player ? (kind === "deck" ? player.deck || [] : player.graveyard || []) : [];
    let entries;
    if (kind === "deck") {
      const tally = new Map();
      pile.forEach((id) => tally.set(id, (tally.get(id) || 0) + 1));
      entries = [...tally.entries()].sort((a, b) => String(cardOf(a[0])?.name || a[0]).localeCompare(String(cardOf(b[0])?.name || b[0])));
    } else {
      entries = pile.slice().reverse().map((id) => [id, 1]);
    }
    const tabs = kind === "graveyard"
      ? players.map((s) => `<button type="button" class="pm-tab" data-pm-seat="${esc(s)}" aria-pressed="${s === seat}">${esc(s)}${s === me ? " (you)" : ""}</button>`).join("")
      : "";
    const cards = entries.map(([id, n]) => {
      const card = cardOf(id);
      if (!card || String(id).startsWith("hidden:")) return "";
      const art = artOf(card);
      const type = [card.type, card.cost != null ? `${card.cost} Mana` : ""].filter(Boolean).join(" · ");
      return `<button type="button" class="pm-card" data-pm-card="${esc(id)}">${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}<b>${n > 1 ? `${n}× ` : ""}${esc(card.name || id)}</b><span>${esc(type)}</span></button>`;
    }).join("");
    const note = kind === "deck"
      ? `${pile.length} card${pile.length === 1 ? "" : "s"} left, A to Z (not the order you will draw them). Click a card to read it.`
      : `${pile.length} card${pile.length === 1 ? "" : "s"}, newest first. Click a card to read it.`;
    let modal = document.getElementById("cgPileModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "cgPileModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      document.body.appendChild(modal);
    }
    modal.innerHTML = `<div class="pm-box"><div class="pm-head"><h3>${kind === "deck" ? "Your Deck" : "Graveyard"}</h3>${tabs}<button type="button" class="pm-close" aria-label="Close">×</button></div>` +
      `<div class="pm-note">${note}</div>${cards ? `<div class="pm-body"><div class="pm-grid">${cards}</div>${detailHtml(null)}</div>` : `<div class="pm-empty">No cards here yet.</div>`}</div>`;
    modal.querySelector(".pm-close")?.focus();
  }
  document.addEventListener("click", (event) => {
    const modal = document.getElementById("cgPileModal");
    if (!modal || !modal.contains(event.target)) return;
    event.stopPropagation();
    if (event.target === modal || event.target.closest(".pm-close")) { closePiles(); return; }
    const tab = event.target.closest("[data-pm-seat]");
    if (tab) { openPile("graveyard", tab.dataset.pmSeat); return; }
    const card = event.target.closest("[data-pm-card]");
    if (card) {
      showDetail(card.dataset.pmCard);
      // Also pin it in the side preview, so it is still there after the window closes.
      window.CornActionFeed?.showCard?.(card.dataset.pmCard, { label: pileView?.kind === "deck" ? "In your deck" : `${pileView?.seat || ""} Graveyard` });
    }
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.getElementById("cgPileModal")) closePiles();
  });
  if (typeof v050PilePreview === "function") {
    v050PilePreview = function (kind) { openPile(kind === "deck" ? "deck" : "graveyard"); };
  }

  // ---- Keep hand up: End Turn and the action buttons stay above the hand --------------------
  function liftDock() {
    const dock = document.getElementById("boardActionDockV084");
    if (!dock) return;
    // The stylesheet sets transform on the dock, so this uses the separate translate property.
    dock.style.removeProperty("translate");
    if (!document.body.classList.contains("bf-hand-pinned") || !document.body.classList.contains("bf-wide")) return;
    const handPanel = document.querySelector("#cg77Hand .board-hand-panel") || document.getElementById("cg77Hand");
    if (!handPanel) return;
    const handTop = handPanel.getBoundingClientRect().top;
    const box = dock.getBoundingClientRect();
    const over = box.bottom - handTop + 8;
    if (over > 0) dock.style.setProperty("translate", `0 ${-Math.round(over)}px`, "important");
  }
  const schedule = () => { requestAnimationFrame(liftDock); setTimeout(liftDock, 350); };
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", schedule);
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      schedule();
      return result;
    };
  }

  // ---- hosted site: no Server box ---------------------------------------------------------
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
  const serverParam = new URLSearchParams(location.search).get("server");
  if (!local && !serverParam) {
    const hideServer = () => {
      const input = document.getElementById("v111ServerUrl");
      const label = input?.closest("label");
      if (label) label.hidden = true;
      if (input) input.value = `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`;
      const status = document.getElementById("v111SetupRoomStatus");
      if (status && /server URL above/.test(status.textContent)) status.textContent = "Local play is ready. Create a room, or join one with its code.";
    };
    try { localStorage.removeItem("corn-game-v0.111-server-url"); } catch { /* private mode */ }
    hideServer();
    document.addEventListener("DOMContentLoaded", hideServer);
    setTimeout(hideServer, 500);
  }

  window.CornPlaytestV015812 = { version: "0.158.12", hasteCards: HASTE_CARDS, arriving, spotted, submerged, referencedKeywords, temporaryChips, openPile, closePiles, liftDock };
})();
