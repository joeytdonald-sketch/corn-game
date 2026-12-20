// v0.158.9 playtest fixes.
//
// Deck and Graveyard buttons:
//   - they show your own piles (online, your seat; against the bot, the human seat), so they
//     can be used on the other player's turn without showing that player's cards;
//   - the Deck lists what is left in it, grouped by card with counts, not the next 8 in draw
//     order (that showed a player their upcoming draws).
(function () {
  "use strict";

  function viewerSeat() {
    try {
      const view = window.CornOnline?.turnView?.();
      if (view?.personal && view.viewer) return view.viewer;
    } catch (error) { /* fall through */ }
    return state.activePlayer;
  }

  if (typeof v050PilePreview === "function") {
    v050PilePreview = function (kind) {
      const seat = viewerSeat();
      const player = state.players?.[seat];
      if (!player) return;
      const isDeck = kind === "deck";
      const pile = isDeck ? (player.deck || []) : (player.graveyard || []);
      const title = isDeck ? "Deck" : "Graveyard";
      const count = pile.length;
      const nameOf = (id) => (CARD_DB[id] || LEADER_DB?.[id] || {}).name || id;
      let entries;
      if (isDeck) {
        const tally = new Map();
        pile.forEach((id) => tally.set(id, (tally.get(id) || 0) + 1));
        entries = [...tally.entries()].sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0])));
      } else {
        entries = pile.slice(-8).reverse().map((id) => [id, 1]);
      }
      const rows = entries.map(([cardId, n]) => {
        const card = CARD_DB[cardId] || LEADER_DB?.[cardId] || {};
        const img = typeof v050CardImageSrc === "function" ? v050CardImageSrc(card) : "";
        const type = typeof v050CardTypeLine === "function" ? v050CardTypeLine(card) : (card.type || "");
        return `<div class="pile-preview-card">${img ? `<img src="${img}" alt="${escapeHtml(card.name || cardId)}" />` : `<div></div>`}` +
          `<div><strong>${n > 1 ? `${n}× ` : ""}${escapeHtml(card.name || cardId)}</strong><br><span class="kv">${escapeHtml(type)}</span></div></div>`;
      }).join("");
      const el = document.getElementById("selectedShowcase");
      if (el) {
        el.innerHTML = `<div class="showcase-card"><div class="showcase-title"><div><h3>${escapeHtml(seat)} ${title}</h3>` +
          `<span>${count} card${count === 1 ? "" : "s"}</span></div></div>` +
          `<p class="kv">${isDeck ? "What is left in your deck, A to Z (not the order you will draw it)." : "Most recent cards in your graveyard."}</p>` +
          `<div class="pile-preview-list">${rows || "<span class='kv'>No cards here yet.</span>"}</div></div>`;
      }
      if (typeof setMessage === "function") setMessage(`${seat} ${title}: ${count} card${count === 1 ? "" : "s"}.`);
    };
  }

  // ---- Legion's March: the player chooses the direction -------------------------------------
  // Picking the target by clicking no longer casts at once: arrows appear on the six hexes
  // around it, and the click on one casts the March that way. Casts not made by a click (the
  // bot, sims, tests) march toward the nearest enemy Leader as before.
  let pending = null; // { cardIndex, cardId, targetId }
  const isLegion = (cardId) => typeof CARD_DB !== "undefined" && CARD_DB[cardId]?.finisher === "legion";
  const unitById = (id) => (state.units || []).find((u) => u.id === id && u.alive);
  const addHex = (a, b) => ({ q: a.q + b.q, r: a.r + b.r });

  function cancel(note) {
    if (!pending) return;
    pending = null;
    if (note && typeof setMessage === "function") setMessage(note);
    if (typeof render === "function") render();
  }

  if (typeof playSpellOnTarget === "function") {
    const previousPlay = playSpellOnTarget;
    const choosing = function (cardIndex, target) {
      const player = state.players?.[state.activePlayer];
      const cardId = player?.hand?.[cardIndex];
      const ev = window.event;
      const byClick = !!(ev && ev.isTrusted && (ev.type === "click" || ev.type === "pointerup" || ev.type === "keydown"));
      if (isLegion(cardId) && byClick && target && !pending) {
        // Same test the March itself makes: the target stands in a group of 4+ of your Units.
        const group = window.CornFinishers?.legionOf ? window.CornFinishers.legionOf(target) : [];
        const min = window.CornFinishers?.tuning?.legionMin || 4;
        if (target.owner === state.activePlayer && group.length >= min) {
          pending = { cardIndex, cardId, targetId: target.id };
          if (typeof setMessage === "function") setMessage(`Legion's March: click an arrow around ${target.name} to choose which way the line marches (Escape to cancel).`);
          return;
        }
      }
      pending = null;
      return previousPlay.apply(this, arguments);
    };
    playSpellOnTarget = choosing;
    window.CornPlaytestV01589Cast = previousPlay;
  }

  function hexFromEvent(event) {
    const token = event.target.closest?.("[data-v067-unit-id]");
    if (token) { const u = unitById(token.dataset.v067UnitId); if (u) return u.pos; }
    const poly = event.target.closest?.("polygon.hex");
    if (poly && poly.dataset.q != null) return { q: Number(poly.dataset.q), r: Number(poly.dataset.r) };
    const arrow = event.target.closest?.(".lm-arrow");
    if (arrow) return { q: Number(arrow.dataset.q), r: Number(arrow.dataset.r) };
    return null;
  }

  document.addEventListener("click", (event) => {
    if (!pending) return;
    const board = document.getElementById("boardSvg");
    const target = unitById(pending.targetId);
    const player = state.players?.[state.activePlayer];
    if (!target || !player || player.hand[pending.cardIndex] !== pending.cardId || state.winner) { pending = null; return; }
    if (!board || !board.contains(event.target)) { cancel("Legion's March cancelled."); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    const h = hexFromEvent(event);
    const dir = h ? DIRECTIONS.findIndex((d) => addHex(target.pos, d).q === h.q && addHex(target.pos, d).r === h.r) : -1;
    if (dir < 0 || !isPlayableCell(addHex(target.pos, DIRECTIONS[dir]))) {
      if (typeof setMessage === "function") setMessage("Click one of the arrows next to the Unit to choose the march direction.");
      return;
    }
    const { cardIndex } = pending;
    pending = null;
    state.legionDirV01589 = dir;
    try {
      window.CornPlaytestV01589Cast(cardIndex, target);
    } catch (error) {
      delete state.legionDirV01589;
      if (typeof setMessage === "function") setMessage(error.message || String(error));
    }
    if (typeof render === "function") render();
  }, true);
  document.addEventListener("keydown", (event) => { if (pending && event.key === "Escape") cancel("Legion's March cancelled."); });

  function centreOf(poly) {
    const pts = (poly.getAttribute("points") || "").trim().split(/\s+/).map((p) => p.split(",").map(Number));
    if (!pts.length) return null;
    return { x: pts.reduce((n, p) => n + p[0], 0) / pts.length, y: pts.reduce((n, p) => n + p[1], 0) / pts.length };
  }
  function drawArrows() {
    const svg = document.getElementById("boardSvg");
    if (!svg) return;
    svg.querySelectorAll(".lm-arrow").forEach((n) => n.remove());
    if (!pending) return;
    const target = unitById(pending.targetId);
    if (!target) return;
    const polyAt = (h) => svg.querySelector(`polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`);
    const home = polyAt(target.pos);
    const c0 = home && centreOf(home);
    if (!c0) return;
    const NS = "http://www.w3.org/2000/svg";
    DIRECTIONS.forEach((d) => {
      const h = addHex(target.pos, d);
      if (!isPlayableCell(h)) return;
      const poly = polyAt(h);
      const c = poly && centreOf(poly);
      if (!c) return;
      const angle = Math.atan2(c.y - c0.y, c.x - c0.x) * 180 / Math.PI;
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "lm-arrow");
      g.dataset.q = h.q; g.dataset.r = h.r;
      g.setAttribute("transform", `translate(${c.x} ${c.y}) rotate(${angle})`);
      const ring = document.createElementNS(NS, "circle");
      ring.setAttribute("r", "15");
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", "M -9 -6 L 2 -6 L 2 -11 L 12 0 L 2 11 L 2 6 L -9 6 Z");
      g.appendChild(ring); g.appendChild(path);
      (home.parentNode || svg).appendChild(g);
    });
  }
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { drawArrows(); } catch (error) { console.warn("legion arrows:", error); }
      return result;
    };
  }
  const style = document.createElement("style");
  style.id = "v01589Styles";
  style.textContent = `
    #boardSvg .lm-arrow { pointer-events: none; }
    #boardSvg .lm-arrow circle { fill: rgba(40, 28, 6, .82); stroke: #f0d182; stroke-width: 2; }
    #boardSvg .lm-arrow path { fill: #f0d182; }
    #boardSvg .lm-arrow { animation: lmPulse 1s ease-in-out infinite alternate; }
    @keyframes lmPulse { from { opacity: .7; } to { opacity: 1; } }
  `;
  document.head.appendChild(style);

  window.CornPlaytestV01589 = { version: "0.158.9", viewerSeat, legionPending: () => pending };
})();
