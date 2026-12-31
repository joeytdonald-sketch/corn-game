// v0.130.2 — Never point at a card image that doesn't exist.
//
// The game builds image paths from a card's id and faction: a thumbnail in
// assets/thumbnails/<folder>/ and a full card render in assets/cards/<folder>/.
// Many cards have only their painting (assets/art/<folder>/), so those paths
// were missing files: broken images and 404s in the hand, deck and card views.
// art-manifest.js (tools/build_art_manifest.py) lists the thumbnails and
// card renders that exist; any path not on that list falls back to the
// card's painting.
// v0.131: a painting that isn't saved yet (new cards) counts as missing too,
// and falls back to the card's drawn placeholder.
(function () {
  const files = window.CORN_ART_FILES;
  if (!files) return;
  const thumbs = new Set(files.thumbnails || []);
  const renders = new Set(files.cards || []);
  const clean = (u) => String(u || "").split(/[?#]/)[0].replace(/^\.?\//, "");

  function lookup(id) {
    return (window.CARD_DB && CARD_DB[id]) || (window.LEADER_DB && LEADER_DB[id]) || null;
  }
  let paintSet = null;
  const paintings = () => (paintSet ||= new Set([...(files.art || []), ...Object.values(window.CORN_ART || {})].map(clean)));
  function painting(id, card) {
    card = card || lookup(id);
    let src = "";
    try { if (typeof v073FallbackArtForCard === "function") src = v073FallbackArtForCard(id, card); } catch {}
    if (src && !missing(src)) return src;
    if (window.CORN_ART?.[id]) return window.CORN_ART[id];
    if (card?.artOnlySrc && !missing(card.artOnlySrc)) return card.artOnlySrc;
    try { if (card && window.CornNewCards?.placeholderArt) return window.CornNewCards.placeholderArt(card); } catch {}
    return "";
  }
  // A path into assets/thumbnails or assets/cards that isn't on the list.
  function missing(src) {
    const path = clean(src);
    if (path.startsWith("assets/thumbnails/")) return !thumbs.has(path);
    if (path.startsWith("assets/cards/")) return !renders.has(path);
    if (path.startsWith("assets/runtime_previews/")) return true; // a folder from before v0.130, never shipped
    if (files.art && path.startsWith("assets/art/") && !path.startsWith("assets/art/leaders/portraits/")) return !paintings().has(path);
    return false;
  }
  function guard(name, idOf) {
    const previous = window[name];
    if (typeof previous !== "function" || previous.__artGuard) return;
    const wrapped = function () {
      const src = previous.apply(this, arguments);
      if (!src || !missing(src)) return src;
      const id = idOf(arguments);
      return painting(id, typeof arguments[1] === "object" ? arguments[1] : null) || src;
    };
    wrapped.__artGuard = true;
    window[name] = wrapped;
  }
  const idFrom = (args) => (typeof args[0] === "string" ? args[0] : args[0]?.cardId || args[0]?.id);

  guard("v072ThumbSrc", idFrom);
  guard("v073ThumbForCard", idFrom);
  guard("v070FullCardRenderSrc", idFrom);
  guard("v072FullCardSrc", idFrom);
  guard("v050CardImageSrc", idFrom);
  // Board tokens: a Unit whose painting isn't saved yet shows its placeholder.
  guard("v067ArtPathForUnit", idFrom);

  // v0.199: the card previews try a list of pictures in turn. Drop the ones known to be missing, so the
  // browser doesn't ask for assets/cards/<folder>/<id>.png and get a 404 before it reaches the painting.
  for (const name of ["v091FullCardCandidates", "v092CardCandidates", "v097CardCandidates", "v100PreviewCandidates", "v101PreviewCandidates", "v103PreviewCandidates"]) {
    const previous = window[name];
    if (typeof previous !== "function") continue;
    window[name] = function (info) {
      const list = previous.apply(this, arguments);
      const real = list.filter((src) => !missing(src));
      if (real.length || !list.length) return real;
      const art = painting(idFrom(arguments), info?.card);
      return art ? [art] : list;
    };
  }

  // Cards were given render and thumbnail paths when the game loaded.
  function fixCard(id, card) {
    if (!card) return;
    const art = painting(id, card);
    if (!art) return;
    const set = (obj, prop) => {
      try { if (obj && missing(obj[prop])) obj[prop] = art; } catch { /* locked picture */ }
    };
    set(card, "cardRenderSrc");
    set(card, "thumbnailSrc");
    set(card, "image");
    set(card, "artOnlySrc");
    set(card.vanity?.art, "src");
    set(card.vanity?.cardRender, "src");
    set(card.vanity?.thumbnail, "src");
  }
  for (const db of [window.CARD_DB, window.LEADER_DB]) {
    for (const [id, card] of Object.entries(db || {})) fixCard(id, card);
  }

  // v0.158.4: thumbnail addresses carry ?v=<tag from art-manifest.js>, so a remade
  // thumbnail is fetched fresh instead of Cloudflare's cached copy (cached for 7 days).
  const tag = files.thumbTag || "";
  // v0.216: a Leader's painting or banner face repainted after release needs a tag too (same 7 days).
  const REPAINTED = { "assets/art/leaders/dwarf_magda.": "2161", "assets/art/leaders/portraits/dwarf_magda.": "2161" };
  const REPAINTED_IMG = Object.keys(REPAINTED).map((p) => `img[src*="${p}"]`).join(",");
  function bust(src) {
    if (typeof src === "string" && src.includes("/leaders/")) {
      const hit = Object.keys(REPAINTED).find((p) => src.includes(p));
      if (hit) return /[?&]r=/.test(src) ? src : `${src}${src.includes("?") ? "&" : "?"}r=${REPAINTED[hit]}`;
    }
    if (!tag || typeof src !== "string" || src.includes("?")) return src;
    return clean(src).startsWith("assets/thumbnails/") ? `${src}?v=${tag}` : src;
  }
  function bustCard(card) {
    if (!card || typeof card !== "object") return;
    try { card.thumbnailSrc = bust(card.thumbnailSrc); } catch {}
    try { card.image = bust(card.image); } catch {}
    try { if (card.vanity?.thumbnail) card.vanity.thumbnail.src = bust(card.vanity.thumbnail.src); } catch {}
  }
  function bustAll() {
    for (const db of [window.CARD_DB, window.LEADER_DB, window.BUILDING_ART_DB]) Object.values(db || {}).forEach(bustCard);
  }
  if (tag) {
    for (const name of ["v072ThumbSrc", "v073ThumbForCard", "v050CardImageSrc", "v067ArtPathForUnit"]) {
      const previous = window[name];
      if (typeof previous !== "function" || previous.__thumbTag) continue;
      const wrapped = function () { return bust(previous.apply(this, arguments)); };
      wrapped.__thumbTag = true;
      wrapped.__artGuard = previous.__artGuard;
      window[name] = wrapped;
    }
    bustAll();
    document.addEventListener("DOMContentLoaded", bustAll);
    window.addEventListener("load", bustAll);
    // Anything built from an old string: fix <img> tags as they appear.
    const fixImg = (img) => { const raw = img.getAttribute("src"); const next = bust(raw); if (next !== raw) img.setAttribute("src", next); };
    const scan = (node) => {
      if (node.nodeType !== 1 || node.ownerSVGElement) return; // v0.214.0 (speed): nothing drawn on the board is an <img>
      if (node.tagName === "IMG") fixImg(node);
      else if (node.firstElementChild) node.querySelectorAll?.(`img[src*="assets/thumbnails/"],${REPAINTED_IMG}`).forEach(fixImg);
    };
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") fixImg(r.target);
        else r.addedNodes.forEach(scan);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
    if (document.body) scan(document.body);
  }

  window.CornArtLookup = { missing, painting, thumbs: thumbs.size, renders: renders.size, thumbTag: tag, bust };
})();
