// v0.143 X-cost Spells (playtest request).
//
// An X Spell spends X Mana (at least its printed minimum). X is the Mana spent, and effects
// marked `perX` grow with it:
// amount = amount + perX × X. Each new card goes into one starter deck in
// place of a card that does a similar job, and into the draft pool.
//
// v0.180.2: the player chooses X (playtest: "X spells should have player choose X, especially as
// Mana can roll over"). While an X Spell is selected, a picker above the hand sets X from the
// minimum to all your Mana; it starts at all your Mana, as before. The bot still spends all.
(function () {
  "use strict";

  const VERSION = "0.216.0";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || !helpers) return;

  // ---- the rule ------------------------------------------------------------------
  let currentX = 0;
  // The X the player picked, for one card in hand on one turn: { key, x }.
  let chosen = null;
  const selectionKey = () => {
    try {
      if (typeof state === "undefined" || !state || selectedCardIndex == null) return null;
      const id = activePlayer()?.hand?.[selectedCardIndex];
      return id ? `${state.turnNumber}|${state.activePlayer}|${selectedCardIndex}|${id}` : null;
    } catch { return null; }
  };
  // v0.213.0: a bot's X for a Hydra stops at a step when that leaves Mana for another card.
  const botThinks = () => { try { return !!window.CORN_TRIAL_RUN || v058IsBotTurn(); } catch { return false; } };
  const minOf = (card) => Number(card?.cost) || 0;
  function xFor(card, mana) {
    const key = selectionKey();
    const want = chosen && key && chosen.key === key ? chosen.x : card?.xHydra && botThinks() ? window.CornEvolve.autoX(mana, state.activePlayer, minOf(card) < 3 ? 1 : 0) : mana;
    return Math.max(minOf(card), Math.min(mana, want));
  }
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    if (!card?.xCost) return previousSpend.apply(this, arguments);
    const player = activePlayer();
    const min = minOf(card);
    if (player.manaCurrent < min) throw new Error(`Not enough Mana. ${card.name} needs at least ${min}.`);
    currentX = xFor(card, player.manaCurrent);
    player.manaCurrent -= currentX;
    chosen = null;
    if (state) state.lastSpellX = currentX;
    if (card.type === "Spell") { // a Hydra's own lines say it (evolve.js)
      castFix = { name: card.name, min, x: currentX };
      log(`${card.name}: X = ${currentX}.`);
    }
    // Let other wrappers (Static, mulligan) see a Spell was cast, at no extra cost.
    return previousSpend.call(this, { ...card, cost: 0, xCost: false });
  };

  // The game logs "casts <Spell> … for <printed cost> Mana"; for an X Spell, say what was spent.
  let castFix = null;
  if (typeof log === "function") {
    const previousLog = log;
    log = function (message) {
      if (castFix && typeof message === "string" && message.includes(`casts ${castFix.name}`)) {
        const fix = castFix;
        castFix = null;
        message = message.replace(new RegExp(`for ${fix.min} Mana\\.$`), `for ${fix.x} Mana (X = ${fix.x}).`);
        return previousLog.call(this, message, ...Array.from(arguments).slice(1));
      }
      return previousLog.apply(this, arguments);
    };
  }

  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source) {
    if (card?.xCost && effect?.perX) {
      const x = Number(state?.lastSpellX ?? currentX) || 0;
      const scaled = { ...effect, amount: (Number(effect.amount) || 0) + Number(effect.perX) * x };
      const args = Array.from(arguments);
      args[1] = scaled;
      return previousResolve.apply(this, args);
    }
    return previousResolve.apply(this, arguments);
  };

  // ---- choosing X ------------------------------------------------------------------
  // What the Spell does at a given X, for the picker ("Deal 4 damage", "Draw 3").
  function effectText(card, x) {
    if (card.xHydra) return hydraText(card, x);
    const parts = [];
    for (const e of card.effects || []) {
      const n = (Number(e.amount) || 0) + (Number(e.perX) || 0) * x;
      if (e.kind === "damage") parts.push(`Deal ${n} damage`);
      else if (e.kind === "draw") parts.push(`Draw ${n}`);
      else if (e.kind === "heal") parts.push(`Heal ${n}`);
    }
    return parts.join(", then ");
  }
  // v0.213.0 Hydra Without End: what would stand there. On a Hydra Hatchling it costs 1 less and X counts as 1 more, so with one out X can be 2.
  const young = () => window.CornMoult?.hosts(state.activePlayer).length || 0;
  const lowOf = (card) => (card.xHydra && young() ? window.CornMoult.costOf(card) : minOf(card));
  const xNow = (card, min = lowOf(card)) => xFor({ ...card, cost: min }, activePlayer().manaCurrent);
  const below = (card) => !!(chosen && card?.xHydra && chosen.key === selectionKey() && chosen.x < minOf(card)); // only a Hatchling will do
  function hydraText(card, x) {
    x += window.CornEvolve.cheaper(card);
    const E = window.CornEvolve, line = (head, what) => `<span class="xp-line"><b>${head}</b> ${what}</span>`, some = young();
    return line(some ? "In your zone:" : "It will be", x >= 3 ? E.describe(x) : "needs X = 3") + (some ? line("On a Hatchling:", `${E.describe(x + 1, 1)} (as X = ${x + 1})`) : "") + (E.next(Math.max(3, x)) ? `<span class="xp-line dim">${E.next(Math.max(3, x))}</span>` : "");
  }
  function pickerCard() {
    try {
      if (typeof state === "undefined" || !state || state.winner || selectedCardIndex == null) return null;
      if (!["card", "spell_source", "spell_target"].includes(mode)) return null;
      if (typeof spellProgress !== "undefined" && spellProgress?.paid) return null;
      if (typeof v058IsBotTurn === "function" && v058IsBotTurn()) return null;
      const online = window.CornOnline?.session;
      if (online?.active && online.assignedPlayer && online.assignedPlayer !== state.activePlayer) return null;
      const card = db[activePlayer()?.hand?.[selectedCardIndex]];
      return card?.xCost ? card : null;
    } catch { return null; }
  }
  function installStyles() {
    if (document.getElementById("xPickStyleV180")) return;
    const style = document.createElement("style");
    style.id = "xPickStyleV180";
    style.textContent = `
      #xPickV180 { position: fixed; left: 50%; bottom: 150px; transform: translateX(-50%); z-index: 140; display: flex; align-items: center; gap: 10px;
        padding: 8px 12px; border-radius: 12px; background: rgba(22, 16, 9, .94); border: 1px solid #b8913f; box-shadow: 0 8px 24px rgba(0,0,0,.55);
        color: #f3e7c9; font: 600 13px system-ui, sans-serif; }
      #xPickV180[hidden] { display: none; }
      #xPickV180 .xp-name { color: #f6d77a; font: 700 14px Georgia, serif; }
      #xPickV180 button { min-width: 32px; height: 32px; border-radius: 8px; border: 1px solid #8a6a2c; background: #2a1f10; color: #f6d77a; font: 700 16px system-ui; cursor: pointer; }
      #xPickV180 button:disabled { opacity: .35; cursor: default; }
      #xPickV180 button.xp-edge { min-width: 0; padding: 0 8px; font-size: 11px; }
      #xPickV180 .xp-x { min-width: 52px; text-align: center; font: 800 20px system-ui; color: #fff; }
      #xPickV180 .xp-what { color: #e8d8b0; }
      #xPickV180 .xp-left { color: #b9a77f; font-weight: 500; }
      #xPickV180.xp-unit { flex-wrap: wrap; justify-content: center; gap: 6px 10px; width: max-content; max-width: min(94vw, 480px); box-sizing: border-box; }
      #xPickV180.xp-unit .xp-what { order: 1; flex-basis: 100%; border-top: 1px solid rgba(184, 145, 63, .4); padding-top: 6px; }
      #xPickV180 .xp-line { display: block; line-height: 1.45; } #xPickV180 .xp-line b { color: #fff; } #xPickV180 .xp-line.dim { color: #b9a77f; font-weight: 500; }
      @media (max-height: 560px) { /* a phone held sideways */
        #xPickV180.xp-unit { bottom: auto; top: 4px; max-width: 62vw; gap: 3px 6px; padding: 5px 8px; font-size: 11px; } #xPickV180.xp-unit .xp-what { padding-top: 3px; } #xPickV180.xp-unit .xp-line { line-height: 1.3; } #xPickV180.xp-unit .xp-line.dim, #xPickV180.xp-unit .xp-name { display: none; }
        body:has(#xPickV180.xp-unit:not([hidden])) #cg77TurnMini { visibility: hidden; } /* the turn pill sits in the same place */
      }`;
    document.head.appendChild(style);
  }
  function pickerNode() {
    let el = document.getElementById("xPickV180");
    if (el) return el;
    installStyles();
    el = document.createElement("div");
    el.id = "xPickV180";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Choose X");
    el.hidden = true;
    el.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-xp]");
      if (!btn) return;
      event.stopPropagation();
      const card = pickerCard();
      const key = selectionKey();
      if (!card || !key) return;
      const mana = activePlayer().manaCurrent;
      const now = xNow(card), least = lowOf(card);
      const step = btn.dataset.xp;
      const next = step === "min" ? least : step === "max" ? mana : now + Number(step);
      chosen = { key, x: Math.max(least, Math.min(mana, next)) };
      if (card.type === "Unit") { // the tiles and the tags on the Hatchlings change with X
        if (legalCache && mode === "card") legalCache.spawns = legalSpawns(card.id, state.activePlayer);
        render();
      } else updatePicker();
    });
    document.body.appendChild(el);
    return el;
  }
  function updatePicker() {
    const card = pickerCard();
    const el = document.getElementById("xPickV180") || (card ? pickerNode() : null);
    if (!el) return;
    if (!card) { el.hidden = true; return; }
    const mana = activePlayer().manaCurrent;
    const x = xNow(card), min = lowOf(card);
    const left = mana - x;
    el.classList.toggle("xp-unit", !!card.xHydra);
    el.innerHTML = `<span class="xp-name">${card.name}</span>
      <button type="button" class="xp-edge" data-xp="min" ${x <= min ? "disabled" : ""} title="Spend the least (${min})">Min</button>
      <button type="button" data-xp="-1" ${x <= min ? "disabled" : ""} aria-label="Lower X">−</button>
      <span class="xp-x" aria-live="polite">X = ${x}</span>
      <button type="button" data-xp="1" ${x >= mana ? "disabled" : ""} aria-label="Raise X">+</button>
      <button type="button" class="xp-edge" data-xp="max" ${x >= mana ? "disabled" : ""} title="Spend all your Mana (${mana})">All</button>
      <span class="xp-what">${effectText(card, x)}</span>
      <span class="xp-left">${card.xHydra ? "" : "· "}${left ? `keeps ${left} Mana` : "spends all your Mana"}</span>`;
    el.hidden = false;
  }
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { updatePicker(); } catch {}
      return result;
    };
  }

  // ---- the cards -----------------------------------------------------------------
  const CARDS = [
    {
      id: "humanum_war_council", name: "War Council", faction: "Humanum", type: "Spell", cost: 2, xCost: true,
      target: "ally", effects: [{ kind: "draw", amount: -1, perX: 1 }],
      text: "X (at least 2): spend X Mana. Draw X − 1 cards.",
      flavour: "Every captain speaks. The Emperor listens, then decides."
    },
    {
      id: "nereid_crushing_tide", name: "Crushing Tide", faction: "Nereids", type: "Spell", cost: 2, xCost: true,
      target: "enemy", effects: [{ kind: "damage", amount: 0, perX: 1 }],
      text: "X (at least 2): spend X Mana. Deal X damage to target enemy.",
      flavour: "The sea is patient until it isn't."
    },
    {
      id: "elphin_lifebloom", name: "Lifebloom", faction: "Elphin", type: "Spell", cost: 2, xCost: true,
      target: "ally", effects: [{ kind: "draw", amount: 1 }, { kind: "heal", amount: 0, perX: 1 }],
      text: "X (at least 2): spend X Mana. Draw 1, then heal target ally X.",
      flavour: "The grove gives back everything you give it."
    }
  ];
  for (const card of CARDS) {
    if (db[card.id]) continue;
    const art = helpers.placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    db[card.id] = entry;
  }

  // One copy into each starter, replacing a card with a similar job.
  const SWAPS = [
    ["humanum_starter", "humanum_call_to_arms", "humanum_war_council"],
    ["nereids_starter", "nereid_tidal_bolt", "nereid_crushing_tide"],
    ["elphin_starter", "elphin_moonwell_ward", "elphin_lifebloom"]
  ];
  for (const [deckId, out, add] of SWAPS) {
    const deck = window.DECK_DB[deckId];
    if (!deck || deck.cardIds.includes(add)) continue;
    const at = deck.cardIds.indexOf(out);
    if (at >= 0) deck.cardIds.splice(at, 1, add);
  }

  if (window.KEYWORD_DB) window.KEYWORD_DB.XCost = { group: "Spell", text: "X Spell: when you cast it, choose X, from its printed minimum up to all your Mana. It spends X Mana; Mana you keep carries over as usual." };

  window.CornXCost = { version: VERSION, xNow, below, cards: CARDS.map((c) => c.id), update: updatePicker, setX: (x) => { const key = selectionKey(); if (key) chosen = { key, x }; updatePicker(); } };
})();
