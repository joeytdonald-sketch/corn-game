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
  const VERSION = "0.196.0";
  const TIERS = ["common", "renowned", "fabled", "legendary"];
  const NAMES = { common: "Common", renowned: "Renowned", fabled: "Fabled", legendary: "Legendary" };
  const map = Object.create(null);
  for (const [tier, ids] of Object.entries(window.CORN_RARITY_LISTS || {})) for (const id of ids) map[id] = tier;
  const of = (id) => map[id] || "common";
  const stamp = () => { try { for (const id of Object.keys(window.CARD_DB || {})) if (CARD_DB[id]) CARD_DB[id].rarity = of(id); } catch {} };
  stamp(); addEventListener("load", stamp); // cards added by later scripts get theirs too

  const FAC = { Humanum: "#e7c76a", Nereids: "#5fd6e0", Elphin: "#8fe36a", Sylphs: "#a9c8ff", Daemons: "#ff6a3a", Duneborn: "#e8b864", Dwarves: "#e0935a" };
  const METAL = {
    Humanum: ["#fff1b8", "#c9a13b", "#6b4c12"], Nereids: ["#d6fbff", "#4fb3c8", "#14505e"], Elphin: ["#e9ffd8", "#6fae4e", "#24461a"],
    Daemons: ["#ffd2c2", "#b8442c", "#4a120a"], Sylphs: ["#f1ebff", "#9c8ae0", "#3b2f70"], Duneborn: ["#ffe9c0", "#c98b3a", "#5a3610"], Dwarves: ["#ffe2c8", "#b8693a", "#4a2614"]
  };

  // Legendary frames carry an enamel line inside the metal band (Humanum royal blue, so its gold Legendary
  // reads apart from gold Fabled), a crest medallion with the faction emblem and a gem in each corner.
  const ENAMEL = { Humanum: "#2b55b8", Nereids: "#0f5f7a", Elphin: "#2f6a1f", Daemons: "#7a1a0c", Sylphs: "#4a3aa0", Duneborn: "#8a3a16", Dwarves: "#2e4a4a" };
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
    if (tier === "legendary") {
      el.style.setProperty("--ren", ENAMEL[f] || ENAMEL.Humanum);
      trim.innerHTML = `<i class="rar-medal" title="${NAMES[tier]}">${window.CornEmblem?.svg?.(f) || ""}</i>` +
        ["tl", "tr", "bl", "br"].map((k) => `<i class="rar-cg ${k}"></i>`).join("");
    } else trim.innerHTML = `<i class="rar-gem" title="${NAMES[tier]}"></i>`;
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
    .rar-legendary > .rar-trim::after { inset: var(--bw); border-radius: inherit; background: none;
      box-shadow: inset 0 0 0 1.5px var(--ren), inset 0 0 0 2.5px var(--rm0), inset 0 0 6px color-mix(in srgb, var(--rc) 40%, transparent); }
    .rar-medal { position: absolute; top: -3px; left: 50%; width: 20px; height: 20px; transform: translateX(-50%); border-radius: 50%;
      background: radial-gradient(circle at 40% 35%, color-mix(in srgb, var(--ren) 70%, #fff 10%), var(--ren) 60%, #000 140%);
      box-shadow: 0 0 0 2px var(--rm1), 0 0 0 3px var(--rm2), 0 0 8px var(--rc), 0 1px 3px rgba(0,0,0,.8); display: grid; place-items: center; }
    .rar-medal .cg-emb { width: 13px; height: 13px; filter: drop-shadow(0 0 2px var(--rc)); }
    .rar-cg { position: absolute; width: 7px; height: 7px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff, var(--rc) 55%, var(--rm2));
      box-shadow: 0 0 0 1.5px var(--rm1), 0 0 5px var(--rc); }
    .rar-cg.tl { top: 2px; left: 2px; } .rar-cg.tr { top: 2px; right: 2px; } .rar-cg.bl { bottom: 2px; left: 2px; } .rar-cg.br { bottom: 2px; right: 2px; }
    /* In the hand the cards already have a type border, so the band sits over it and is a little heavier. */
    #hand .traditional-card > .rar-trim { z-index: 9; }
    #hand .rar-renowned > .rar-trim { --bw: 2.5px; } #hand .rar-fabled > .rar-trim { --bw: 3px; } #hand .rar-legendary > .rar-trim { --bw: 3.5px; }
    #hand .rar-gem { top: 1px; width: 11px; height: 11px; } #hand .rar-medal { top: -1px; width: 22px; height: 22px; } #hand .rar-medal .cg-emb { width: 14px; height: 14px; }
    /* Harvest Run's big preview: a slightly heavier band. */
    .hr-preview.rar-fabled > .rar-trim, .hr-preview.rar-legendary > .rar-trim { --bw: 3.5px; }
    .rar-label { font: 600 10.5px system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; }
    .rar-label.renowned { color: #d7dde6; } .rar-label.fabled { color: #ffd870; } .rar-label.legendary { color: var(--rc, #ffd870); }`;
  document.head.appendChild(css);

  // v0.187.4: hovering a rarity name (or a frame's gem or crest) shows the ladder: all four tiers from most
  // common to rarest, the card's own marked, with how many cards hold each.
  const counts = () => {
    const n = { common: 0, renowned: 0, fabled: 0, legendary: 0 };
    for (const id of Object.keys(window.CARD_DB || {})) { const c = CARD_DB[id]; if (c && !c.token && c.type !== "Leader" && !id.startsWith("hr_")) n[of(id)] += 1; }
    return n;
  };
  const RANK_WORD = ["the most common", "2nd of 4", "3rd of 4", "the rarest"];
  function ladder(tier) {
    const n = counts(), i = TIERS.indexOf(tier);
    const rows = TIERS.slice().reverse().map((t) =>
      `<li class="${t === tier ? "on" : ""}"><span class="rar-label ${t}">${NAMES[t]}</span><b>${n[t]} cards</b></li>`).join("");
    return `<div class="rl-head">${NAMES[tier]}: ${RANK_WORD[i]} tier</div><ol>${rows}</ol><div class="rl-foot">Rarity is how hard a card is to find. It changes nothing in play.</div>`;
  }
  const tierOf = (el) => {
    const r = el.closest(".rar-label, .rar-gem, .rar-medal, .vc-rarity, [data-rar-tier]");
    if (!r) return null;
    if (r.dataset.rarTier) return { el: r, tier: r.dataset.rarTier };
    if (r.matches(".rar-gem, .rar-medal")) { const card = r.closest("[data-rar]"); return card ? { el: r, tier: card.dataset.rar.split(":")[0] } : null; }
    const t = TIERS.find((x) => r.classList.contains(x)) || TIERS.find((x) => r.textContent.trim().toLowerCase() === x);
    return t ? { el: r, tier: t } : null;
  };
  let tip = null, tipFor = null;
  const hideTip = () => { tip?.remove(); tip = null; tipFor = null; };
  addEventListener("pointerover", (e) => {
    const hit = e.target instanceof Element && !e.target.closest("#rarLadder") ? tierOf(e.target) : null;
    if (!hit) { if (tip && !(e.target instanceof Element && e.target.closest("#rarLadder"))) hideTip(); return; }
    if (tipFor === hit.el) return;
    hideTip();
    tipFor = hit.el;
    hit.el.removeAttribute("title");
    tip = document.createElement("div");
    tip.id = "rarLadder";
    tip.setAttribute("role", "tooltip");
    tip.innerHTML = ladder(hit.tier);
    document.body.appendChild(tip);
    const r = hit.el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.bottom + 6 + h < innerHeight ? r.bottom + 6 : Math.max(6, r.top - h - 6)}px`;
  }, true);
  addEventListener("scroll", hideTip, true);
  addEventListener("pointerdown", (e) => { if (!(e.target instanceof Element && tierOf(e.target))) hideTip(); }, true);
  const ladderCss = document.createElement("style");
  ladderCss.id = "rarLadderCss";
  ladderCss.textContent = `
    .rar-label, .vc-rarity { cursor: help; }
    .rar-trim .rar-gem, .rar-trim .rar-medal { pointer-events: auto; cursor: help; }
    #rarLadder { position: fixed; z-index: 99999; min-width: 200px; max-width: 260px; padding: 9px 11px 8px; border-radius: 10px; pointer-events: none;
      background: linear-gradient(#2a2216, #17120b); border: 1px solid #8a6d3b; box-shadow: 0 6px 18px rgba(0,0,0,.6); color: #efe3c4;
      font: 12px/1.35 system-ui, sans-serif; }
    #rarLadder .rl-head { font-weight: 700; margin-bottom: 6px; }
    #rarLadder ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
    #rarLadder li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 3px 7px; border-radius: 6px; opacity: .62; }
    #rarLadder li.on { opacity: 1; background: rgba(255,216,112,.14); box-shadow: inset 0 0 0 1px rgba(255,216,112,.45); }
    #rarLadder li.on::before { content: "▶"; font-size: 9px; color: #ffd870; margin-right: -4px; }
    #rarLadder li b { font-weight: 500; font-size: 11px; color: #cdbf9d; }
    #rarLadder .rar-label.common { color: #c9c1ad; }
    #rarLadder .rl-foot { margin-top: 6px; font-size: 10.5px; color: #b8aa88; }`;
  document.head.appendChild(ladderCss);

  window.CornRarity = { version: VERSION, TIERS, NAMES, of, name: (id) => NAMES[of(id)], scan: queue, ladder };
})();
