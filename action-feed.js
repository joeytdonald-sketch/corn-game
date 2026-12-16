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

  const VERSION = "0.135.0";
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
      #actionFeed .feed-line { display: block !important; font-size: 12.5px; line-height: 1.35; padding-top: 3px; padding-bottom: 3px; }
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
    `;
    document.head.appendChild(style);
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function shorten(line) {
    try { if (typeof v031ShortenAction === "function") return v031ShortenAction(line); } catch {}
    return { text: String(line), kind: "muted" };
  }

  function atBottom(feed) {
    return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 24;
  }

  function draw() {
    const feed = document.getElementById("actionFeed");
    if (!feed || typeof state === "undefined" || !Array.isArray(state?.log)) return;
    const log = state.log.slice(-MAX_LINES);
    const html = log.length
      ? log.map((line) => {
          const item = shorten(line);
          const full = String(line);
          const title = full !== item.text ? ` title="${esc(full)}"` : "";
          return `<div class="feed-line ${esc(item.kind)}"${title}>${esc(item.text)}</div>`;
        }).join("") + `<button type="button" id="afJump">Jump to latest ↓</button>`
      : '<div class="feed-line muted">Match actions will appear here.</div>';
    drawing = true;
    // Older code may have rewritten the feed since: then our button is gone.
    if (feed.dataset.afHtml !== html || (log.length && !feed.querySelector("#afJump"))) {
      feed.innerHTML = html;
      feed.dataset.afHtml = html;
    }
    feed.dataset.afDrawn = "1";
    feed.scrollTop = readingBack ? readTop : feed.scrollHeight;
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

  window.CornActionFeed = { version: VERSION, redraw: draw };
})();
