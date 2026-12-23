// v0.156 Faction mechanics (approved 2026-12-20).
//
//   Bloom (Elphin)      draw later: at the start of your next turn.
//   Foresight (Sylphs)  look at the top N cards, put 1 in your hand and the rest on the bottom.
//   Costs that fit a faction, each an option you choose when you play the card:
//     Tailwind (Sylphs) Gale Shear · Forest (Elphin) Sap Harvest · Rally (Humanum) Shieldmaster
//     · own fire (Daemons) Cinderbound Zealot.
//   Strain   play for 2 less Mana; start your next turn with 2 less (Grand Paladin, Elder
//            Ironbark, Ancient Kraken, Pit Fiend, Storm Titan). On automatically when you
//            can't pay the full cost.
//   Empower (3)  pay 3 more: the Unit enters with +2/+2 (Shield Bearer, Rootling Guard,
//            Reef Scout, Gibbering Imp, Zephyr Sprite).
//   Recycle (1)  any card costing 7 or more: pay 1, discard it from your hand, draw 1.
//   Catch-up draw (Setup › Rules, off by default): start your turn with no cards, draw 1 extra.
//
// Options live on the selected card (state.cardOptV156) so they sync online and the Planner
// bot can try each one (steps { t: "opt", id } and { t: "recycle", index }).
(function () {
  "use strict";
  const VERSION = "0.156.0";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB) return;

  // ---- options on existing cards --------------------------------------------------------------
  const EMPOWER = { id: "empower", label: "Empower (3): +2/+2", extra: 3 };
  const STRAIN = { id: "strain", label: "Strain: 2 less now, 2 less next turn", extra: -2 };
  const addOption = (id, option, textAdd) => {
    const card = db[id];
    if (!card || (card.optionsV156 || []).some((o) => o.id === option.id)) return;
    card.optionsV156 = [...(card.optionsV156 || []), option];
    if (textAdd && !String(card.text || "").includes(textAdd.split(":")[0])) card.text = `${card.text || ""} ${textAdd}`.trim();
  };
  ["humanum_shield_bearer", "elphin_rootling_guard", "nereid_reef_scout", "daemon_gibbering_imp", "sylph_zephyr_sprite"]
    .forEach((id) => addOption(id, EMPOWER, "Empower (3): pay 3 more to enter with +2/+2."));
  ["humanum_grand_paladin", "elphin_elder_ironbark", "nereid_ancient_kraken", "daemon_pit_fiend", "sylph_storm_titan"]
    .forEach((id) => addOption(id, STRAIN, "Strain: you may pay 2 less; then start your next turn with 2 less Mana."));
  for (const card of Object.values(db)) {
    if (["Unit", "Spell", "Artifact"].includes(card.type) && (Number(card.cost) || 0) >= 7 && !card.recycleV156) {
      card.recycleV156 = 1;
      if (!/Recycle/.test(card.text || "")) card.text = `${card.text || ""} Recycle (1).`.trim();
    }
  }

  // ---- new cards -------------------------------------------------------------------------------
  const CONSUME_TAILWIND = { id: "consume", label: "Use up a Tailwind next to it: 4 damage" };
  const CONSUME_FOREST = { id: "consume", label: "Use up a Forest next to it: draw 2" };
  const CARDS = [
    { id: "elphin_seedling_rite", name: "Seedling Rite", faction: "Elphin", type: "Spell", cost: 1, target: "ally",
      effects: [{ kind: "bloom", amount: 2 }],
      text: "Bloom: at the start of your next turn, draw 2.", flavour: "Plant today. Harvest tomorrow." },
    { id: "elphin_bloomtender", name: "Bloomtender", faction: "Elphin", type: "Unit", cost: 3, attack: 2, health: 4, move: 2, range: 1,
      keywords: {}, bloomV156: 1,
      text: "Bloom: at the start of your next turn, if Bloomtender is still alive, draw 1.", flavour: "She waits, and the grove answers." },
    { id: "sylph_skyreading", name: "Skyreading", faction: "Sylphs", type: "Spell", cost: 1, target: "ally",
      effects: [{ kind: "foresight", amount: 3 }],
      text: "Foresight (3): look at the top 3 cards of your deck, put 1 in your hand and the rest on the bottom.", flavour: "The clouds spell it out, for those who look up." },
    { id: "sylph_gale_shear", name: "Gale Shear", faction: "Sylphs", type: "Spell", cost: 2, target: "enemy",
      effects: [{ kind: "gale_shear", amount: 2, boosted: 4 }], optionsV156: [CONSUME_TAILWIND],
      text: "Deal 2 damage to target enemy Unit. If you use up a Tailwind next to it, deal 4 instead.", flavour: "The wind remembers every blade it carried." },
    { id: "elphin_sap_harvest", name: "Sap Harvest", faction: "Elphin", type: "Spell", cost: 1, target: "ally",
      effects: [{ kind: "sap_harvest" }], optionsV156: [CONSUME_FOREST],
      text: "Draw 1. If you use up a Forest next to the target ally (it becomes Plains), draw 2 instead.", flavour: "The old trees give, if you ask them properly." },
    { id: "humanum_shieldmaster", name: "Shieldmaster", faction: "Humanum", type: "Unit", cost: 3, attack: 3, health: 4, move: 2, range: 1,
      keywords: { Taunt: 1 }, optionsV156: [{ id: "rally", label: "Rally: an adjacent ally gives up its AP — Armour (2)" }],
      text: "Taunt. Rally: when played, an adjacent ally may give up its AP this turn. If one does, Shieldmaster gains Armour (2).", flavour: "Hold. Hold. Now lock shields." },
    { id: "daemon_cinderbound_zealot", name: "Cinderbound Zealot", faction: "Daemons", type: "Unit", cost: 2, attack: 2, health: 3, move: 2, range: 1,
      keywords: {}, optionsV156: [{ id: "burn", label: "Set its own tile aflame: +2 Attack" }],
      text: "When played, you may set its own tile aflame (it burns as normal). If you do, it gains +2 Attack.", flavour: "Faith, measured in blisters." }
  ];
  for (const card of CARDS) {
    if (db[card.id]) continue;
    const entry = { ...card, cardId: card.id, archetype: "core" };
    if (helpers?.placeholderArt) {
      const art = helpers.placeholderArt(card);
      const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
      const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
      helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
      Object.assign(entry, { artist: "Placeholder", placeholderArt: true });
      helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
      helpers.lockPicture(entry, ["vanity"], vanity);
    }
    db[card.id] = entry;
  }
  // Wind Scout gets the real choice (approved): Foresight (2).
  if (db.sylph_wind_scout) {
    db.sylph_wind_scout.drawRule = "foresight";
    db.sylph_wind_scout.text = "Flying. When played, Foresight (2): look at the top 2 cards of your deck, put 1 in your hand and the other on the bottom.";
  }

  // ---- deck places for the new cards ----------------------------------------------------------
  const SWAPS = {
    elphin_oakheart: { out: { elphin_moonbow_adept: 2, elphin_moonlit_volley: 2 }, in: { elphin_seedling_rite: 2, elphin_bloomtender: 2 } },
    elphin_nyxa: { out: { elphin_canopy_strike: 2 }, in: { elphin_sap_harvest: 2 } },
    sylph_voltaris: { out: { sylph_kite_rider: 2 }, in: { sylph_skyreading: 2 } },
    sylph_zephyra: { out: { sylph_windshear: 2 }, in: { sylph_gale_shear: 2 } },
    humanum_darius: { out: { humanum_line_hoplite: 2 }, in: { humanum_shieldmaster: 2 } },
    daemon_karzul: { out: { daemon_firebrand_cultist: 2 }, in: { daemon_cinderbound_zealot: 2 } }
  };
  for (const [leaderId, swap] of Object.entries(SWAPS)) {
    const deck = window.DECK_DB[`leader_${leaderId}`];
    if (!deck) continue;
    const ids = [...deck.cardIds];
    for (const [id, n] of Object.entries(swap.out)) {
      for (let i = 0; i < n; i++) {
        const at = ids.lastIndexOf(id);
        if (at < 0) { console.warn(`mechanics-v0156: ${deck.id} has no ${id}`); break; }
        ids.splice(at, 1);
      }
    }
    for (const [id, n] of Object.entries(swap.in)) for (let i = 0; i < n; i++) ids.push(id);
    deck.cardIds = ids;
  }

  // ---- helpers -------------------------------------------------------------------------------------
  const optionsOf = (card) => card?.optionsV156 || [];
  const isBot = (seat) => { try { return typeof v058BotSeats === "function" && v058BotSeats().includes(seat); } catch { return false; } };
  const mana = (seat) => state.players?.[seat]?.manaCurrent || 0;
  function selectedOpts() {
    const o = state.cardOptV156;
    if (!o || o.index !== selectedCardIndex || o.player !== state.activePlayer) return {};
    return o.on || {};
  }
  function costWith(card, on, seat) {
    let cost = Number(card.cost) || 0;
    if (on.empower) cost += 3;
    if (strainActive(card, on, seat)) cost -= 2;
    return Math.max(0, cost);
  }
  function strainActive(card, on, seat) {
    if (!optionsOf(card).some((o) => o.id === "strain")) return false;
    return !!on.strain || (Number(card.cost) || 0) > mana(seat);
  }

  function toggle(id) {
    if (selectedCardIndex == null) return false;
    const seat = state.activePlayer;
    const card = db[state.players[seat]?.hand?.[selectedCardIndex]];
    if (!optionsOf(card).some((o) => o.id === id)) return false;
    const on = { ...selectedOpts() };
    on[id] = !on[id];
    if (on[id] && costWith(card, on, seat) > mana(seat)) {
      setMessage(`Not enough Mana for that: ${card.name} would cost ${costWith(card, on, seat)}.`);
      return false;
    }
    state.cardOptV156 = { index: selectedCardIndex, player: seat, on };
    return true;
  }

  // ---- costs ---------------------------------------------------------------------------------------------
  if (typeof v027CardCannotPlayReason === "function") {
    const previousReason = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId = state.activePlayer) {
      if (card && optionsOf(card).some((o) => o.id === "strain") && (Number(card.cost) || 0) > mana(playerId)) {
        return previousReason.call(this, { ...card, cost: Math.max(0, card.cost - 2) }, playerId);
      }
      return previousReason.apply(this, arguments);
    };
  }
  let lastPaid = null;
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    const seat = state.activePlayer;
    const on = card && selectedCardIndex != null && state.players[seat]?.hand?.[selectedCardIndex] === card.id ? selectedOpts() : {};
    const strained = card ? strainActive(card, on, seat) : false;
    lastPaid = card ? { cardId: card.id, seat, on: { ...on, strain: strained } } : null;
    if (!card || (!on.empower && !strained)) return previousSpend.apply(this, arguments);
    const result = previousSpend.call(this, { ...card, cost: costWith(card, on, seat) });
    if (strained) {
      state.strainV156 = { ...(state.strainV156 || {}), [seat]: 2 };
      log(`${card.name} is played with Strain: ${seat} starts next turn with 2 less Mana.`);
    }
    return result;
  };
  const paidFor = (cardId) => (lastPaid && lastPaid.cardId === cardId ? lastPaid.on : {});

  // ---- Units: Empower, Rally, own fire, Bloom, Foresight ------------------------------------------
  const previousPlay = playUnitCardAt;
  playUnitCardAt = function () {
    const before = new Set(state.units.map((u) => u.id));
    const result = previousPlay.apply(this, arguments);
    for (const unit of state.units) {
      if (before.has(unit.id) || !unit.alive) continue;
      try { afterUnit(unit, paidFor(unit.cardId)); } catch (error) { console.warn("mechanics-v0156:", error); }
    }
    state.cardOptV156 = null;
    return result;
  };
  function afterUnit(unit, on) {
    const card = db[unit.cardId];
    if (on.empower) {
      unit.attack += 2; unit.health += 2; unit.maxHealth = (unit.maxHealth || 0) + 2;
      log(`${unit.name} is Empowered: +2/+2.`);
    }
    if (on.rally) {
      const ally = state.units
        .filter((u) => u.alive && u !== unit && u.owner === unit.owner && u.type === "Unit" && distance(u.pos, unit.pos) === 1 && (u.remainingAP > 0 || (u.attacksMade || 0) < 1))
        .sort((a, b) => (a.remainingAP || 0) - (b.remainingAP || 0))[0];
      if (ally) {
        ally.remainingAP = 0;
        ally.attacksMade = Math.max(1, ally.attacksMade || 0);
        unit.keywords = { ...(unit.keywords || {}), Armour: (unit.keywords?.Armour || 0) + 2 };
        log(`${unit.name} Rallies: ${ally.name} gives up its AP and ${unit.name} gains Armour (2).`);
      } else log(`${unit.name}: no adjacent ally can Rally.`);
    }
    if (on.burn && window.CornDaemons) {
      // Lit in the opponent's name, so it burns its own Unit as normal.
      const enemy = Object.keys(state.players).find((p) => p !== unit.owner) || "P2";
      if (window.CornDaemons.ignite(unit.pos, `${unit.name}`, enemy)) {
        unit.attack += 2;
        log(`${unit.name} burns for its faith: +2 Attack.`);
      }
    }
    if (card?.bloomV156) addBloom(unit.owner, card.bloomV156, unit.id, unit.name);
    if (card?.drawRule === "foresight") foresight(unit.owner, 2, unit.name);
  }
  // Wind Scout now uses Foresight; turn off its v0.154 bottom-the-priciest rule.
  if (window.CornDrawUnits?.onPlayed) {
    const ruleOnPlayed = window.CornDrawUnits.onPlayed;
    window.CornDrawUnits.onPlayed = function (unit) { if (db[unit?.cardId]?.drawRule === "foresight") return; return ruleOnPlayed.apply(this, arguments); };
  }

  // ---- Spells: Bloom, Foresight, Gale Shear, Sap Harvest -------------------------------------------
  if (typeof resolveSingleSpellEffect === "function") {
    const previousResolve = resolveSingleSpellEffect;
    resolveSingleSpellEffect = function (card, effect, target) {
      const kind = effect?.kind;
      const owner = state.activePlayer;
      if (kind === "bloom") { addBloom(owner, effect.amount || 1, null, card.name); return undefined; }
      if (kind === "foresight") { foresight(owner, effect.amount || 2, card.name); return undefined; }
      if (kind === "gale_shear") {
        let amount = effect.amount || 2;
        if (paidFor(card.id).consume && target?.pos) {
          const wind = (state.tailwindTiles || []).find((t) => t.owner === owner && distance(t, target.pos) <= 1);
          if (wind) {
            state.tailwindTiles = state.tailwindTiles.filter((t) => t !== wind);
            amount = effect.boosted || 4;
            log(`${card.name} uses up the Tailwind at (${wind.q},${wind.r}).`);
          }
        }
        dealDamage(null, target, amount, `${card.name} damage`);
        cleanupDead();
        return undefined;
      }
      if (kind === "sap_harvest") {
        let n = 1;
        if (paidFor(card.id).consume && target?.pos) {
          const forest = [target.pos, ...neighbors(target.pos)].find((h) => terrainAt(h) === Terrain.FOREST);
          if (forest) {
            delete state.terrain[key(forest.q, forest.r)];
            n = 2;
            log(`${card.name} uses up the Forest at (${forest.q},${forest.r}).`);
          }
        }
        for (let i = 0; i < n; i++) drawCard(owner);
        return undefined;
      }
      return previousResolve.apply(this, arguments);
    };
  }
  if (typeof removeCardFromHand === "function") {
    const previousRemove = removeCardFromHand;
    removeCardFromHand = function () {
      const result = previousRemove.apply(this, arguments);
      if (state.cardOptV156 && !state.players[state.activePlayer]?.hand?.[state.cardOptV156.index]) state.cardOptV156 = null;
      return result;
    };
  }

  // ---- Bloom ------------------------------------------------------------------------------------------
  function addBloom(seat, n, unitId, from) {
    state.bloomsV156 = [...(state.bloomsV156 || []), { seat, n, unitId, from, turn: state.turnNumber }];
    log(`${from} Blooms: ${seat} draws ${n} at the start of their next turn${unitId ? " if it lives" : ""}.`);
  }

  // ---- Foresight ----------------------------------------------------------------------------------
  function foresight(seat, n, from) {
    const deck = state.players[seat]?.deck || [];
    if (!deck.length) return;
    const look = Math.min(n, deck.length);
    if (look === 1) { drawCard(seat); return; }
    state.foresightV156 = { seat, n: look, from };
    log(`${from}: Foresight (${look}).`);
    if (window.CORN_TRIAL_RUN || isBot(seat)) pickForesight(autoPick(seat, look));
  }
  function autoPick(seat, n) {
    const p = state.players[seat];
    const top = p.deck.slice(0, n);
    const cap = (p.manaMax || 0) + 1;
    let best = 0;
    let bestScore = -Infinity;
    top.forEach((id, i) => {
      const cost = Number(db[id]?.cost) || 0;
      const score = cost <= cap ? cost : -cost;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return best;
  }
  function pickForesight(index) {
    const f = state.foresightV156;
    if (!f) return;
    const p = state.players[f.seat];
    const top = p.deck.splice(0, f.n);
    const [chosen] = top.splice(Math.max(0, Math.min(top.length - 1, index)), 1);
    p.hand.push(chosen);
    p.deck.push(...top);
    state.foresightV156 = null;
    log(`${f.seat} takes a card with Foresight; ${top.length} go${top.length === 1 ? "es" : ""} to the bottom.`);
  }
  function localSeat() { return window.CornOnline?.session?.active ? window.CornOnline.session.assignedPlayer : null; }
  let fsSel = null, fsKey = "";
  function drawForesight() {
    let box = document.getElementById("foresightV156");
    const f = state?.foresightV156;
    const mine = f && !window.CORN_TRIAL_RUN && (!localSeat() || localSeat() === f.seat) && !isBot(f.seat);
    if (!mine) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement("div");
      box.id = "foresightV156";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", "Foresight");
      document.body.appendChild(box);
      // v0.177: the first click shows the card large (and in the Card Preview); "Take this card" confirms.
      const take = (i) => {
        fsSel = null;
        pickForesight(i);
        try { window.CornOnline?.commitNow?.("foresight"); } catch {}
        render();
      };
      box.addEventListener("click", (e) => {
        const t = e.target.closest("[data-take]");
        if (t) return take(Number(t.dataset.take));
        if (e.target.closest("[data-unpick]")) { fsSel = null; return drawForesight(); }
        const b = e.target.closest("[data-pick]");
        if (!b) return;
        const i = Number(b.dataset.pick);
        if (fsSel === i) return take(i); // a second click on the same card takes it too
        fsSel = i;
        const live = state.foresightV156;
        const id = live && state.players[live.seat].deck[i];
        try { if (id) window.CornActionFeed?.showCard?.(id, { label: "Foresight" }); } catch {}
        drawForesight();
      });
      document.addEventListener("keydown", (e) => {
        if (box.hidden || fsSel == null) return;
        if (e.key === "Enter") { e.preventDefault(); take(fsSel); }
        else if (e.key === "Escape") { e.preventDefault(); fsSel = null; drawForesight(); }
      });
    }
    const key = `${f.seat}|${f.from}|${state.turnNumber}|${state.players[f.seat].deck.slice(0, f.n).join(",")}`;
    if (fsKey !== key) { fsKey = key; fsSel = null; }
    const top = state.players[f.seat].deck.slice(0, f.n);
    box.hidden = false;
    const sel = fsSel != null && top[fsSel] ? fsSel : null;
    const big = (id) => {
      const c = db[id] || { name: id };
      let art = "";
      try { art = window.CornArtLookup?.painting?.(id, c) || ""; } catch {}
      art = art || c.artOnlySrc || c.thumbnailSrc || "";
      const stats = c.type === "Unit" ? `<div class="fs-stats"><span><b>${esc(c.attack)}</b> Attack</span><span><b>${esc(c.health)}</b> Health</span><span><b>${esc(c.move ?? 1)}</b> Move</span>${(c.range || 1) > 1 ? `<span><b>${esc(c.range)}</b> Range</span>` : ""}</div>` : "";
      const kws = Object.keys(c.keywords || {}).filter((k) => c.keywords[k]);
      const kwText = window.CornTileLanguage?.keywordRows ? window.CornTileLanguage.keywordRows(c) : kws.map((k) => {
        let tip = "";
        try { tip = typeof v062KeywordText === "function" ? v062KeywordText(k) : ""; } catch {}
        if (tip === "Keyword / ability.") tip = "";
        return tip ? `<li><b>${esc(k.replace(/([a-z])([A-Z])/g, "$1 $2"))}</b> ${esc(tip)}</li>` : "";
      }).join("");
      return `<section class="fs-pv">${art ? `<img src="${esc(art)}" alt="">` : ""}<div class="fs-pv-body">
        <h3><span class="fs-cost">${esc(c.cost ?? "")}</span>${esc(c.name)}</h3><div class="fs-type">${esc(c.faction || "")} ${esc(c.type || "")}</div>
        ${stats}<p class="fs-text">${esc(c.text || "")}</p>${kwText ? `<ul>${kwText}</ul>` : ""}${c.flavour ? `<p class="fs-flav">“${esc(c.flavour)}”</p>` : ""}
        <div class="fs-actions"><button type="button" class="fs-take" data-take="${sel}">Take this card</button><button type="button" class="fs-back" data-unpick>Back</button></div></div></section>`;
    };
    box.innerHTML = `<div class="fs-card${sel != null ? " fs-open" : ""}"><h2>${esc(f.from)} — Foresight (${f.n})</h2><p>${sel != null ? "Take this card into your hand, or pick another to compare." : "Click a card to read it, then take one into your hand."} The others go to the bottom of your deck.</p>
      <div class="fs-main"><div class="fs-row">${top.map((id, i) => {
        const c = db[id] || { name: id };
        const art = c.vanity?.thumbnail?.src || c.thumbnailSrc || c.artOnlySrc || "";
        return `<button type="button" data-pick="${i}" class="${i === sel ? "fs-sel" : ""}"><span class="fs-cost">${esc(c.cost ?? "")}</span>${art ? `<img src="${esc(art)}" alt="">` : ""}<b>${esc(c.name)}</b><small>${esc(c.text || "")}</small></button>`;
      }).join("")}</div>${sel != null ? big(top[sel]) : ""}</div></div>`;
    box.querySelector(".fs-take")?.focus({ preventScroll: true });
  }
  const esc = (v) => (typeof escapeHtml === "function" ? escapeHtml(String(v ?? "")) : String(v ?? ""));
  // Never leave a choice hanging when the turn ends.
  if (typeof endTurn === "function") {
    const previousEnd = endTurn;
    endTurn = function () {
      if (state.foresightV156) pickForesight(autoPick(state.foresightV156.seat, state.foresightV156.n));
      return previousEnd.apply(this, arguments);
    };
  }

  // ---- start of turn: Strain, Bloom, catch-up ----------------------------------------------------------
  const previousStart = startTurn;
  startTurn = function (playerId, first) {
    const empty = !first && (state.players?.[playerId]?.hand?.length === 0);
    const result = previousStart.apply(this, arguments);
    try {
      const p = state.players[playerId];
      if (state.catchUpV156 && empty) { log(`Catch-up draw: ${playerId} had no cards.`); drawCard(playerId); }
      const strain = state.strainV156?.[playerId];
      if (strain) {
        p.manaCurrent = Math.max(0, (p.manaCurrent || 0) - strain);
        delete state.strainV156[playerId];
        log(`Strain: ${playerId} starts with ${strain} less Mana.`);
      }
      const due = (state.bloomsV156 || []).filter((b) => b.seat === playerId && b.turn < state.turnNumber);
      if (due.length) {
        state.bloomsV156 = state.bloomsV156.filter((b) => !due.includes(b));
        for (const b of due) {
          const unit = b.unitId ? state.units.find((u) => u.id === b.unitId) : null;
          if (b.unitId && !unit?.alive) { log(`${b.from}'s Bloom withers.`); continue; }
          log(`${b.from}'s Bloom: ${playerId} draws ${b.n}.`);
          for (let i = 0; i < b.n; i++) drawCard(playerId);
        }
      }
    } catch (error) { console.warn("mechanics-v0156 startTurn:", error); }
    return result;
  };

  // ---- Recycle ---------------------------------------------------------------------------------------
  function recycle(index) {
    const seat = state.activePlayer;
    const p = state.players[seat];
    const id = p?.hand?.[index];
    const card = db[id];
    if (!card?.recycleV156) return false;
    if ((p.manaCurrent || 0) < card.recycleV156) { setMessage(`Recycle needs ${card.recycleV156} Mana.`); return false; }
    p.manaCurrent -= card.recycleV156;
    p.hand.splice(index, 1);
    (p.graveyard = p.graveyard || []).push(id);
    log(`${seat} Recycles ${card.name} (1 Mana) and draws.`);
    drawCard(seat);
    selectedCardIndex = null;
    mode = "unit";
    state.cardOptV156 = null;
    return true;
  }

  // ---- the option bar on the selected card ---------------------------------------------------------
  function drawBar() {
    let bar = document.getElementById("cardOptionsV156");
    const seat = state?.activePlayer;
    const card = selectedCardIndex != null ? db[state?.players?.[seat]?.hand?.[selectedCardIndex]] : null;
    const opts = optionsOf(card);
    const show = card && !window.CORN_TRIAL_RUN && !isBot(seat) && (!localSeat() || localSeat() === seat) && (opts.length || card.recycleV156);
    if (!show) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "cardOptionsV156";
      document.body.appendChild(bar);
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.opt) toggle(b.dataset.opt);
        if (b.dataset.recycle != null) recycle(selectedCardIndex);
        try { window.CornOnline?.commitNow?.("card-option"); } catch {}
        render();
      });
    }
    const on = selectedOpts();
    bar.hidden = false;
    bar.innerHTML = `<span class="co-title">${esc(card.name)} — cost ${costWith(card, on, seat)}</span>` +
      opts.map((o) => {
        const forced = o.id === "strain" && (Number(card.cost) || 0) > mana(seat);
        return `<button type="button" data-opt="${o.id}" class="${on[o.id] || forced ? "on" : ""}"${forced ? " disabled title=\"On: you can't pay the full cost\"" : ""}>${on[o.id] || forced ? "✓ " : ""}${esc(o.label)}</button>`;
      }).join("") +
      (card.recycleV156 ? `<button type="button" data-recycle>Recycle (1): discard, draw 1</button>` : "");
  }
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { drawBar(); drawForesight(); } catch (error) { console.warn("mechanics-v0156 ui:", error); }
      return result;
    };
  }

  // ---- Setup › Rules: catch-up draw --------------------------------------------------------------
  function ensureRuleInput() {
    if (document.getElementById("setupCatchUpV156")) return;
    const anchor = document.getElementById("setupDrawPerTurn")?.closest("label");
    if (!anchor) return;
    const label = document.createElement("label");
    label.innerHTML = 'Catch-up draw <select id="setupCatchUpV156"><option value="0" selected>Off (standard)</option><option value="1">On: empty hand draws 1 extra (A/B test)</option></select>';
    anchor.after(label);
  }
  ensureRuleInput();
  document.addEventListener("DOMContentLoaded", ensureRuleInput);
  if (typeof readSetupConfig === "function") {
    const previousRead = readSetupConfig;
    readSetupConfig = function () {
      const cfg = previousRead.apply(this, arguments) || {};
      cfg.catchUpV156 = document.getElementById("setupCatchUpV156")?.value === "1";
      return cfg;
    };
  }
  if (typeof startConfiguredMatch === "function") {
    const previousStartMatch = startConfiguredMatch;
    startConfiguredMatch = function (config) {
      const result = previousStartMatch.apply(this, arguments);
      try {
        if (state && config) {
          state.catchUpV156 = !!config.catchUpV156;
          state.matchSetup = state.matchSetup || {};
          state.matchSetup.catchUpV156 = state.catchUpV156;
          if (state.catchUpV156) log("Rule: catch-up draw is on (start your turn with no cards, draw 1 extra).");
        }
      } catch {}
      return result;
    };
  }

  const style = document.createElement("style");
  style.textContent = `
    #cardOptionsV156 { position: fixed; left: 50%; bottom: 190px; transform: translateX(-50%); z-index: 900; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: center;
      background: rgba(28, 22, 12, .96); border: 1px solid #f2c14e; border-radius: 10px; padding: 7px 10px; max-width: min(92vw, 720px); box-shadow: 0 6px 24px rgba(0,0,0,.5); }
    #cardOptionsV156[hidden], #foresightV156[hidden] { display: none; }
    #cardOptionsV156 .co-title { color: #f2c14e; font-weight: 600; margin-right: 4px; }
    #cardOptionsV156 button { background: #3a2f1c; color: #f1e6cc; border: 1px solid #6b5a36; border-radius: 6px; padding: 5px 10px; cursor: pointer; }
    #cardOptionsV156 button.on { background: #8a6a1e; border-color: #f2c14e; }
    #foresightV156 { position: fixed; inset: 0; z-index: 9600; background: rgba(0,0,0,.72); display: grid; place-items: center; }
    #foresightV156 .fs-card { background: #1b150c; border: 1px solid #f2c14e; border-radius: 12px; padding: 16px 18px; color: #f1e6cc; max-width: min(94vw, 760px); }
    #foresightV156 h2 { margin: 0 0 4px; font-size: 18px; } #foresightV156 p { margin: 0 0 10px; color: #d8c08a; }
    #foresightV156 .fs-row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
    #foresightV156 .fs-row button { position: relative; width: 170px; display: flex; flex-direction: column; gap: 4px; text-align: left; background: #2a2114; color: #f1e6cc; border: 1px solid #6b5a36; border-radius: 8px; padding: 8px; cursor: pointer; }
    #foresightV156 .fs-row button:hover { border-color: #f2c14e; }
    #foresightV156 img { width: 100%; height: 96px; object-fit: cover; border-radius: 6px; }
    #foresightV156 .fs-cost { position: absolute; top: 6px; left: 6px; background: #1f4f8a; border-radius: 50%; width: 22px; height: 22px; display: grid; place-items: center; font-weight: 700; }
    #foresightV156 small { color: #bfae86; font-size: 11px; }
    #foresightV156 .fs-card.fs-open { max-width: min(96vw, 1060px); }
    #foresightV156 .fs-main { display: flex; gap: 16px; align-items: flex-start; }
    #foresightV156 .fs-open .fs-row { flex: 1; align-content: flex-start; }
    #foresightV156 .fs-row button.fs-sel { border-color: #f6d77a; outline: 3px solid #f6d77a; outline-offset: 1px; box-shadow: 0 0 18px rgba(246,215,122,.45); }
    #foresightV156 .fs-pv { width: 300px; flex: none; background: #120d07; border: 1px solid #f2c14e; border-radius: 10px; overflow: hidden; max-height: 78vh; display: flex; flex-direction: column; }
    #foresightV156 .fs-pv img { width: 100%; height: 190px; object-fit: cover; border-radius: 0; flex: none; }
    #foresightV156 .fs-pv-body { padding: 10px 12px 12px; overflow: auto; }
    #foresightV156 .fs-pv h3 { margin: 0; font: 700 18px Georgia, serif; display: flex; align-items: center; gap: 8px; }
    #foresightV156 .fs-pv h3 .fs-cost { position: static; flex: none; }
    #foresightV156 .fs-type { color: #d8c08a; font-size: 12px; margin: 2px 0 6px; }
    #foresightV156 .fs-stats { display: flex; gap: 10px; font-size: 12px; color: #d8c08a; margin-bottom: 6px; } #foresightV156 .fs-stats b { color: #fff; font-size: 15px; }
    #foresightV156 .fs-text { margin: 0 0 6px; color: #f1e6cc; font-size: 14px; line-height: 1.4; }
    #foresightV156 .fs-pv ul { margin: 0 0 6px; padding-left: 16px; font-size: 12px; color: #d8c8a4; } #foresightV156 .fs-pv li b { color: #f6d77a; }
    #foresightV156 .fs-flav { font-style: italic; color: #a8977a; font-size: 12px; }
    #foresightV156 .fs-actions { display: flex; gap: 8px; margin-top: 8px; }
    #foresightV156 .fs-take { flex: 1; padding: 9px 12px; border-radius: 8px; border: 0; font-weight: 700; cursor: pointer; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; text-shadow: none !important; }
    #foresightV156 .fs-back { padding: 9px 12px; border-radius: 8px; cursor: pointer; background: transparent !important; color: #f1e6cc !important; border: 1px solid #6b5a36; }
    @media (max-width: 760px) { #foresightV156 .fs-main { flex-direction: column; } #foresightV156 .fs-pv { width: 100%; } }
  `;
  document.head.appendChild(style);

  window.CornMechanics156 = { version: VERSION, cards: CARDS.map((c) => c.id), toggle, recycle, pickForesight, autoPick, costWith, optionsOf, selectedOpts };
})();
