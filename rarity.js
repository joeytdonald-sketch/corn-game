// v0.185.0: card rarities in the game. Common, Renowned, Fabled, Legendary (data/rarity.js).
// Rarity is how rare a card is to find; it changes nothing in play.
// - CornRarity.of(id) gives a card's tier; CARD_DB cards also carry .rarity.
// - Card elements (data-rar-card, the hand, the deckbuilder grid, Harvest Run cards and its preview)
//   gets a static frame for its tier: Renowned a silver band with corner brackets, Fabled a gold band,
//   Legendary the faction's own metal with a faction glow, each with a gem at the top. Nothing moves, so a
//   full hand costs nothing to draw. The big card in the deckbuilder's card panel is the living one
//   (living-card.js), with the full ornamented frame.
(() => {
  "use strict";
  const VERSION = "0.185.0";
  const TIERS = ["common", "renowned", "fabled", "legendary"];
  const NAMES = { common: "Common", renowned: "Renowned", fabled: "Fabled", legendary: "Legendary" };
  const map = Object.create(null);
  for (const [tier, ids] of Object.entries(window.CORN_RARITY_LISTS || {})) for (const id of ids) map[id] = tier;
  const of = (id) => map[id] || "common";
  const stamp = () => { try { for (const id of Object.keys(window.CARD_DB || {})) if (CARD_DB[id]) CARD_DB[id].rarity = of(id); } catch {} };
  stamp(); addEventListener("load", stamp); // cards added by later scripts get theirs too

  const FAC = { Humanum: "#e7c76a", Nereids: "#5fd6e0", Elphin: "#8fe36a", Sylphs: "#a9c8ff", Daemons: "#ff6a3a", Duneborn: "#e8b864" };
  const METAL = {
    Humanum: ["#fff1b8", "#c9a13b", "#6b4c12"], Nereids: ["#d6fbff", "#4fb3c8", "#14505e"], Elphin: ["#e9ffd8", "#6fae4e", "#24461a"],
    Daemons: ["#ffd2c2", "#b8442c", "#4a120a"], Sylphs: ["#f1ebff", "#9c8ae0", "#3b2f70"], Duneborn: ["#ffe9c0", "#c98b3a", "#5a3610"]
  };

  // Where card elements are and how to read their card id.
  const handId = (el) => {
    const i = Number(el.dataset.handIndex);
    try { const p = typeof activePlayer === "function" ? activePlayer() : null; return p?.hand?.[i] || ""; } catch { return ""; }
  };
  const SITES = [
    ["[data-rar-card]", (el) => el.dataset.rarCard],
    [".dk-card[data-add]", (el) => el.dataset.add],
    ["#hand .traditional-card[data-hand-index]", (el) => el.dataset.cardId || handId(el)]
  ];
  function decorate(el, id) {
    const tier = of(id);
    if (el.dataset.rar === `${tier}:${id}`) return;
    el.dataset.rar = `${tier}:${id}`;
    TIERS.forEach((t) => el.classList.toggle(`rar-${t}`, t === tier));
    el.querySelectorAll(":scope > .rar-trim").forEach((x) => x.remove());
    if (tier === "common") return;
    const f = window.CARD_DB?.[id]?.faction, m = METAL[f] || METAL.Humanum;
    el.style.setProperty("--rc", FAC[f] || FAC.Humanum);
    el.style.setProperty("--rm0", m[0]); el.style.setProperty("--rm1", m[1]); el.style.setProperty("--rm2", m[2]);
    const trim = document.createElement("span");
    trim.className = "rar-trim";
    trim.setAttribute("aria-hidden", "true");
    trim.innerHTML = `<i class="rar-gem" title="${NAMES[tier]}"></i>`;
    el.appendChild(trim);
  }
  let queued = false;
  function scan() {
    queued = false;
    for (const [sel, idOf] of SITES) for (const el of document.querySelectorAll(sel)) { const id = idOf(el); if (id) decorate(el, id); }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
  new MutationObserver((ms) => { for (const m of ms) if (m.addedNodes.length) { queue(); return; } })
    .observe(document.documentElement, { childList: true, subtree: true });
  queue();

  const css = document.createElement("style");
  css.id = "cornRarityCss";
  // Corner brackets: two short bars in each corner, drawn with gradients in the band colour (--b).
  const br = (s, w) => ["top", "bottom"].flatMap((v) => ["left", "right"].flatMap((h) => [
    `linear-gradient(var(--b), var(--b)) ${v} 3px ${h} 3px / ${s}px ${w}px no-repeat`,
    `linear-gradient(var(--b), var(--b)) ${v} 3px ${h} 3px / ${w}px ${s}px no-repeat`])).join(", ");
  css.textContent = `
    /* No getComputedStyle here: hand cards are already positioned, these two are not. */
    .dk-card[data-rar], .hr-card[data-rar] { position: relative; }
    .rar-trim { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 4; }
    .rar-trim::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: var(--bw, 2px); background: var(--ring);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
    .rar-trim::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: ${br(13, 2)}; }
    .rar-gem { position: absolute; top: -1px; left: 50%; width: 9px; height: 9px; transform: translateX(-50%) rotate(45deg); border-radius: 1.5px;
      background: var(--gem); box-shadow: 0 0 0 1.5px var(--gemrim), 0 1px 3px rgba(0,0,0,.7); }
    .rar-renowned > .rar-trim { --bw: 2px; --b: #e9edf3; --ring: linear-gradient(135deg, #f4f6fa, #8c95a3 35%, #e6e9ef 55%, #79818e 78%, #dfe3ea);
      --gem: linear-gradient(135deg, #fff, #aab3c0); --gemrim: #3b414b; }
    .rar-fabled > .rar-trim { --bw: 2.5px; --b: #ffe08a; --ring: linear-gradient(135deg, #fff0b8, #b98a2c 28%, #ffe08a 52%, #8a6119 76%, #f7d77a);
      --gem: radial-gradient(circle at 35% 35%, #fff6c8, #ffd04a 55%, #9a6a10); --gemrim: #4a320a; }
    .rar-fabled > .rar-trim::after { background: ${br(16, 2.5)}; }
    .rar-legendary { box-shadow: 0 0 10px color-mix(in srgb, var(--rc) 55%, transparent) !important; }
    .rar-legendary > .rar-trim { --bw: 3px; --b: var(--rm0); --ring: linear-gradient(135deg, var(--rm0), #c8952e 22%, var(--rm1) 45%, #ffe08a 60%, var(--rm2) 80%, var(--rm0));
      --gem: radial-gradient(circle at 35% 35%, #fff, var(--rc) 50%, var(--rm2)); --gemrim: var(--rm2); }
    .rar-legendary > .rar-trim::after { background: ${br(18, 3)}; }
    .rar-legendary > .rar-trim .rar-gem { width: 11px; height: 11px; box-shadow: 0 0 0 2px var(--gemrim), 0 0 8px var(--rc); }
    /* In the hand the cards already have a type border, so the band sits over it and is a little heavier. */
    #hand .traditional-card > .rar-trim { z-index: 9; }
    #hand .rar-renowned > .rar-trim { --bw: 2.5px; } #hand .rar-fabled > .rar-trim { --bw: 3px; } #hand .rar-legendary > .rar-trim { --bw: 3.5px; }
    #hand .rar-gem { top: 1px; width: 11px; height: 11px; } #hand .rar-legendary > .rar-trim .rar-gem { width: 13px; height: 13px; }
    /* Harvest Run's big preview: a slightly heavier band. */
    .hr-preview.rar-fabled > .rar-trim, .hr-preview.rar-legendary > .rar-trim { --bw: 3.5px; }
    .rar-label { font: 600 10.5px system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; }
    .rar-label.renowned { color: #d7dde6; } .rar-label.fabled { color: #ffd870; } .rar-label.legendary { color: var(--rc, #ffd870); }`;
  document.head.appendChild(css);

  window.CornRarity = { version: VERSION, TIERS, NAMES, of, name: (id) => NAMES[of(id)], scan: queue };
})();
