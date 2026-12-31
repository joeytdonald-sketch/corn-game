// v0.135 — A bigger action feed that keeps the whole match.
//
// The feed in the Command Rail showed only the last 7 lines in a short box.
// It now lists every action of the match (newest at the bottom) in a taller box
// that scrolls. It follows new actions while you are at the bottom; scroll up to
// read back and it stays where you are. Hover a shortened line to see it in full.
//
// Older code still rewrites the feed after each action; this redraws it
// whenever that happens, so it is always the full list.
(function () {
  "use strict";

  const VERSION = "0.149.3";
  const MAX_LINES = 500;
  let observer = null;
  let drawing = false;
  // Whether the player has scrolled up to read back, and where they are.
  let readingBack = false;
  let readTop = 0;

  function installStyles() {
    if (document.getElementById("afStyles")) return;
    const style = document.createElement("style");
    style.id = "afStyles";
    style.textContent = `
      /* Three ids, to win over the older layout rules that cap the feed at 174px. */
      #cg77Rail #actionFeedPanel #actionFeed, #app #actionFeedPanel #actionFeed, #actionFeedPanel #actionFeed, #actionFeed {
        max-height: min(56vh, 540px) !important; height: auto !important;
        overflow-y: auto !important; overscroll-behavior: contain;
        padding-right: 6px; scrollbar-width: thin; scrollbar-color: rgba(216, 180, 93, .55) transparent;
      }
      /* v0.180.5: wrap long lines instead of cutting them off with "…" (playtest: you could miss what happened). */
      #actionFeed .feed-line { display: block !important; font-size: 12.5px; line-height: 1.35; padding-top: 3px; padding-bottom: 3px;
        white-space: normal !important; overflow: visible !important; text-overflow: clip !important; overflow-wrap: anywhere; }
      #actionFeed .feed-line.turn { margin-top: 6px; }
      #actionFeed .feed-line.turn:first-child { margin-top: 0; }
      /* The older rail layout fixed the panel at a few lines high and clipped the rest. */
      body #cg77Rail #actionFeedPanel#actionFeedPanel, #actionFeedPanel#actionFeedPanel {
        height: auto !important; max-height: none !important; overflow: visible !important;
      }
      #afJump {
        position: sticky; bottom: 0; display: none; width: 100%; margin-top: 4px; padding: 3px 8px;
        font-size: 11px; cursor: pointer;
      }
      #actionFeed.af-back #afJump { display: block; }
      /* v0.149.2: card names in the feed open that card in the previews. */
      #actionFeed .af-card { all: unset; cursor: pointer; color: #ffd98a; font-weight: 700;
        border-bottom: 1px dotted rgba(255, 217, 138, .7); }
      #actionFeed .af-card:hover, #actionFeed .af-card:focus-visible { color: #fff3cf; border-bottom-style: solid; }
    `;
    document.head.appendChild(style);
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function shorten(line) {
    try { if (typeof v031ShortenAction === "function") return v031ShortenAction(line); } catch {}
    return { text: String(line), kind: "muted" };
  }

  // ---- v0.149.2: clickable card names ----------------------------------------------------
  // Every card or Unit named in a line becomes a link; clicking it shows the card
  // in both card previews until you click something else.
  let nameIndex = null;
  // Leaders live in LEADER_DB; both previews can show those too.
  const lookup = (id) => (window.CARD_DB && CARD_DB[id]) || (window.LEADER_DB && LEADER_DB[id]) || null;
  // v0.187.0 (speed): this ran for every feed line on every redraw and copied the whole card
  // database each time just to see whether it had grown; now it counts the two tables, and each
  // line's linked text is remembered (the feed redraws the same lines over and over).
  let linkedLines = new Map();
  function names() {
    const count = Object.keys(window.LEADER_DB || {}).length + Object.keys(window.CARD_DB || {}).length;
    if (nameIndex && nameIndex.count === count) return nameIndex;
    linkedLines = new Map();
    const db = { ...(window.LEADER_DB || {}), ...(window.CARD_DB || {}) };
    const byName = new Map();
    for (const [id, card] of Object.entries(db)) {
      if (!card?.name || card.name.length < 3) continue;
      const key = esc(card.name);
      // Prefer a playable card over a hidden token or draft copy of the same name.
      if (!byName.has(key) || (byName.get(key).hidden && !card.draftHidden)) byName.set(key, { id, hidden: !!card.draftHidden });
    }
    const list = [...byName.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    nameIndex = { count, byName, re: list.length ? new RegExp(`(?<![\\w;])(${list.join("|")})(?![\\w])`, "g") : null };
    return nameIndex;
  }
  function linkNames(escaped) {
    const { byName, re } = names();
    if (!re) return escaped;
    const known = linkedLines.get(escaped);
    if (known !== undefined) return known;
    const linked = escaped.replace(re, (m) => {
      const hit = byName.get(m);
      return hit ? `<button type="button" class="af-card" data-card-id="${esc(hit.id)}" title="Show ${m} in the card preview">${m}</button>` : m;
    });
    if (linkedLines.size > 2000) linkedLines.clear();
    linkedLines.set(escaped, linked);
    return linked;
  }

  let pinned = null;
  let pinnedFromHand = false;
  // v0.149.3: also used by a click on a hand card (board-side-panel.js), so an
  // unaffordable card can be read, and a long card scrolled, without the
  // preview jumping back when the mouse leaves the hand.
  function showCard(cardId, opts = {}) {
    pinned = cardId && lookup(cardId) ? cardId : null;
    pinnedFromHand = !!(pinned && opts.fromHand);
    try { window.CornBoardSide?.showCard?.(pinned, opts.label); } catch (error) { console.warn("action-feed: side preview failed", error); }
    try { if (typeof v103RenderCardPreview === "function") v103RenderCardPreview(); } catch (error) { console.warn("action-feed: preview failed", error); }
  }
  window.CornActionFeedPinned = () => pinned;
  if (typeof v103CurrentPreviewInfo === "function") {
    const previousInfo = v103CurrentPreviewInfo;
    v103CurrentPreviewInfo = function () {
      const card = pinned && lookup(pinned);
      // A copy, so the preview doesn't treat it as a card in your hand.
      // A card from your hand keeps its real entry, so the preview says why it can't be played now.
      if (card) return { cardId: pinned, card: pinnedFromHand ? card : { ...card }, label: card.name, isLeader: card.type === "Leader", source: pinnedFromHand ? "hand-pin" : "action-feed" };
      return previousInfo.apply(this, arguments);
    };
  }
  // Clicking anywhere else (board, hand, buttons) goes back to the normal preview.
  document.addEventListener("click", (event) => {
    // Clicks inside the previews (scrolling, reading) keep the card shown.
    if (!pinned || event.target?.closest?.("#actionFeed, #bfSide .bs-preview, #selectedShowcase, #cgPileModal")) return;
    showCard(null);
  }, true);

  function atBottom(feed) {
    return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 24;
  }

  let built = null; // the lines last put together, and what came out
  function draw() {
    const feed = document.getElementById("actionFeed");
    if (!feed || typeof state === "undefined" || !Array.isArray(state?.log)) return;
    const log = state.log.slice(-MAX_LINES);
    // v0.214.0 (speed): up to 500 lines were put together again on every redraw, mostly the very same ones.
    const { count } = names();
    const same = !!built && built.count === count && built.log.length === log.length && built.log.every((line, i) => line === log[i]);
    const html = same ? built.html : log.length
      ? log.map((line) => {
          const item = shorten(line);
          const full = String(line);
          const title = full !== item.text ? ` title="${esc(full)}"` : "";
          return `<div class="feed-line ${esc(item.kind)}"${title}>${linkNames(esc(item.text))}</div>`;
        }).join("") + `<button type="button" id="afJump">Jump to latest ↓</button>`
      : '<div class="feed-line muted">Match actions will appear here.</div>';
    built = { count, log, html };
    drawing = true;
    // Older code may have rewritten the feed since: then our button is gone.
    // v0.186.13 (speed): only touch the feed when a line changed. Setting the scroll each redraw read
    // scrollHeight, which forced a full page layout in the middle of every redraw.
    let changed = false;
    if (feed.dataset.afHtml !== html || (log.length && !feed.querySelector("#afJump"))) {
      feed.innerHTML = html;
      feed.dataset.afHtml = html;
      changed = true;
    }
    feed.dataset.afDrawn = "1";
    if (changed || feed.__afBack !== readingBack) {
      feed.scrollTop = readingBack ? readTop : feed.scrollHeight;
      feed.__afBack = readingBack;
    }
    feed.classList.toggle("af-back", readingBack);
    // Let the observer see our own change before we listen again.
    queueMicrotask(() => { drawing = false; });
  }

  function watch() {
    const feed = document.getElementById("actionFeed");
    if (!feed || feed.dataset.afWatched) return;
    feed.dataset.afWatched = "1";
    observer?.disconnect();
    observer = new MutationObserver(() => { if (!drawing) draw(); });
    observer.observe(feed, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    feed.addEventListener("scroll", () => {
      if (drawing) return;
      readingBack = !atBottom(feed);
      readTop = feed.scrollTop;
      feed.classList.toggle("af-back", readingBack);
    }, { passive: true });
    feed.addEventListener("click", (event) => {
      const link = event.target?.closest?.(".af-card");
      if (link) { showCard(link.dataset.cardId); return; }
      if (event.target?.id !== "afJump") return;
      readingBack = false;
      feed.scrollTop = feed.scrollHeight;
      feed.classList.remove("af-back");
    });
    draw();
  }

  function init() {
    installStyles();
    watch();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  // The feed element can be created or moved by later layout code.
  setInterval(() => { if (!document.getElementById("actionFeed")?.dataset.afWatched) init(); }, 1500);

  // v0.186.13 (speed): the older feed (game.js v031RenderActionFeed) rewrote the feed on every redraw
  // and this file then rewrote it again; now a redraw goes straight here.
  if (typeof v031RenderActionFeed === "function") {
    // eslint-disable-next-line no-global-assign
    v031RenderActionFeed = function () { const feed = document.getElementById("actionFeed"); if (feed?.dataset.afWatched) draw(); else if (feed) init(); };
  }
  window.CornActionFeed = { version: VERSION, redraw: draw, showCard };
})();
