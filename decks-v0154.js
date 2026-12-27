// v0.154 Deck rules, custom decks online, and share codes.
//
// - A legal deck is 50 cards of one faction, at most 2 copies of a card (a card may
//   allow more: Wildwood Surge allows 3, which Oakheart's deck relies on).
// - Problems read as plain sentences ("Needs 3 more cards", "Max 2 copies of Storm Titan").
// - A deck a player made (built, uploaded, or sent by another player online) cannot start
//   a match until it is legal. Official decks are never blocked.
// - Online, a custom deck's card list goes to the room with the seat's picks; the host
//   checks it with these same rules before using it.
// - Share codes: CORN1:<faction>:<leader or ->:<card>*<n>,...  (card ids without the
//   faction prefix). Copy and paste them in the deck builder.
(function () {
  "use strict";
  const VERSION = "0.154.0";
  const DECK_SIZE = 50;
  const MAX_COPIES = 2;
  const db = window.CARD_DB;
  if (!db || !window.DECK_DB) return;
  if (db.elphin_wildwood_surge) db.elphin_wildwood_surge.maxCopies = 3;

  const PREFIX = { Humanum: "humanum_", Elphin: "elphin_", Nereids: "nereid_", Daemons: "daemon_", Sylphs: "sylph_", Duneborn: "dune_", Dwarves: "dwarf_" };
  const maxCopies = (id) => db[id]?.maxCopies || MAX_COPIES;
  const isPlayerMade = (id) => /^custom_deck_|^__custom_|^__series_/.test(id || "") || !!window.DECK_DB[id]?.uploaded || !!window.DECK_DB[id]?.remoteCustom;

  const SIDE_MAX = 10;
  function problems(cardIds, faction, sideboard) {
    const out = [];
    const ids = cardIds || [];
    const side = sideboard || [];
    const missing = ids.filter((id) => !db[id]);
    if (missing.length) out.push(`${missing.length} card${missing.length === 1 ? " isn't" : "s aren't"} in the game any more.`);
    if (ids.length < DECK_SIZE) out.push(`Needs ${DECK_SIZE - ids.length} more card${DECK_SIZE - ids.length === 1 ? "" : "s"} (${ids.length}/${DECK_SIZE}).`);
    if (ids.length > DECK_SIZE) out.push(`${ids.length - DECK_SIZE} card${ids.length - DECK_SIZE === 1 ? "" : "s"} too many (${ids.length}/${DECK_SIZE}).`);
    const counts = {};
    // v0.157: the copy limit counts the main deck and the sideboard together.
    [...ids, ...side].forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    for (const [id, n] of Object.entries(counts)) {
      if (db[id] && n > maxCopies(id)) out.push(`Max ${maxCopies(id)} copies of ${db[id].name} (has ${n}${side.includes(id) ? ", sideboard included" : ""}).`);
    }
    if (side.length > SIDE_MAX) out.push(`The sideboard has ${side.length} cards (max ${SIDE_MAX}).`);
    const offSide = side.filter((id) => db[id] && db[id].faction && db[id].faction !== faction && db[id].faction !== "Neutral");
    if (offSide.length) out.push(`${offSide.length} sideboard card${offSide.length === 1 ? " is" : "s are"} from another faction.`);
    const off = ids.filter((id) => db[id] && db[id].faction && db[id].faction !== faction && db[id].faction !== "Neutral");
    if (off.length) out.push(`${off.length} card${off.length === 1 ? " is" : "s are"} from another faction.`);
    if (db[ids.find((id) => db[id]?.type === "Leader")]) out.push("Leaders aren't deck cards.");
    return out;
  }
  if (typeof v026DeckLegality === "function") {
    v026DeckLegality = function (cardIds, faction) { return problems(cardIds, faction); };
  }

  // ---- the builder: no more than the copy limit -----------------------------------------
  if (typeof v026AddCardToWorkingDeck === "function") {
    const previousAdd = v026AddCardToWorkingDeck;
    v026AddCardToWorkingDeck = function (cardId, player) {
      const p = player || v026CurrentBuilderPlayer();
      const have = (v026WorkingDecks[p] || []).filter((id) => id === cardId).length;
      if (have >= maxCopies(cardId)) {
        setMessage(`Max ${maxCopies(cardId)} copies of ${db[cardId]?.name || cardId} in a deck.`);
        return;
      }
      return previousAdd.apply(this, arguments);
    };
  }

  // ---- matches: a player-made deck must be legal ------------------------------------------
  function blockers(config) {
    const out = [];
    for (let n = 1; n <= 4; n++) {
      const id = config?.[`p${n}Deck`];
      if (!id || !isPlayerMade(id)) continue;
      const deck = window.DECK_DB[id];
      const list = problems(deck?.cardIds || [], deck?.faction || config[`p${n}Faction`]);
      if (list.length) out.push(`P${n}'s deck "${deck?.name || id}": ${list.join(" ")}`);
    }
    return out;
  }
  if (typeof startConfiguredMatch === "function") {
    const previousStart = startConfiguredMatch;
    startConfiguredMatch = function (config) {
      const stop = blockers(config);
      if (stop.length) {
        const text = `Can't start: ${stop.join(" · ")}`;
        setMessage(text);
        if (!window.CORN_TRIAL_RUN) try { alert(text); } catch {}
        return undefined;
      }
      return previousStart.apply(this, arguments);
    };
  }

  // ---- online: another player's custom deck --------------------------------------------------
  function registerRemote(seat, choice) {
    const ids = Array.isArray(choice?.cardIds) ? choice.cardIds.filter((id) => typeof id === "string").slice(0, 80) : [];
    const list = problems(ids, choice.faction);
    if (list.length) {
      setMessage(`${seat}'s custom deck can't be used: ${list.join(" ")}`);
      return false;
    }
    const id = `__custom_${seat}`;
    const name = String(choice.custom?.name || "Custom deck").slice(0, 40);
    window.DECK_DB[id] = { id, name: `${name} (${seat})`, faction: choice.faction, targetSize: DECK_SIZE, cardIds: [...ids], remoteCustom: true };
    if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat);
    const deckEl = document.getElementById(`setup${seat}Deck`);
    if (deckEl && deckEl.value !== id) { deckEl.value = id; deckEl.dispatchEvent(new Event("change", { bubbles: true })); }
    return true;
  }

  // ---- share codes ---------------------------------------------------------------------------
  function encode(cardIds, faction, leader, sideboard) {
    const prefix = PREFIX[faction] || "";
    const part = (list) => {
      const counts = new Map();
      list.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
      return [...counts].map(([id, n]) => {
        const short = prefix && id.startsWith(prefix) ? id.slice(prefix.length) : `!${id}`;
        return n > 1 ? `${short}*${n}` : short;
      }).join(",");
    };
    // v0.157: "|" then the sideboard, when there is one.
    const side = sideboard && sideboard.length ? `|${part(sideboard)}` : "";
    return `CORN1:${faction}:${leader || "-"}:${part(cardIds)}${side}`;
  }
  function decode(code) {
    const m = /^CORN1:([A-Za-z]+):([a-z0-9_\-]+):(.+)$/.exec(String(code || "").trim());
    if (!m) throw new Error("That isn't a Corn Game deck code (it should start with CORN1:).");
    const [, faction, leader, body] = m;
    const prefix = PREFIX[faction];
    if (!prefix) throw new Error(`Unknown faction "${faction}" in the code.`);
    const read = (text) => {
      const ids = [];
      for (const part of String(text || "").split(",").filter(Boolean)) {
        const [short, nText] = part.split("*");
        const id = short.startsWith("!") ? short.slice(1) : prefix + short;
        if (!db[id]) throw new Error(`The code has a card this version doesn't know: ${short}.`);
        const n = Math.max(1, Math.min(9, parseInt(nText || "1", 10) || 1));
        for (let i = 0; i < n; i++) ids.push(id);
      }
      return ids;
    };
    const [mainText, sideText] = body.split("|");
    return { faction, leader: leader === "-" ? null : leader, cardIds: read(mainText), sideboard: read(sideText) };
  }

  function addBuilderButtons() {
    const save = document.getElementById("deckBuilderSaveBtn");
    if (!save || document.getElementById("deckCodeCopyBtnV154")) return;
    const copy = document.createElement("button");
    copy.type = "button"; copy.id = "deckCodeCopyBtnV154"; copy.textContent = "Copy share code";
    const paste = document.createElement("button");
    paste.type = "button"; paste.id = "deckCodePasteBtnV154"; paste.textContent = "Paste share code";
    save.after(copy, paste);
    copy.addEventListener("click", async () => {
      const p = v026CurrentBuilderPlayer();
      const ids = v026WorkingDecks[p] || [];
      if (!ids.length) { setMessage("The working deck is empty."); return; }
      const code = encode(ids, v026CurrentBuilderFaction(), document.getElementById(`setup${p}Leader`)?.value);
      try { await navigator.clipboard.writeText(code); setMessage(`Share code copied (${ids.length} cards).`); }
      catch { prompt("Copy this share code:", code); }
    });
    paste.addEventListener("click", () => {
      const code = prompt("Paste a deck share code:");
      if (!code) return;
      try {
        const deck = decode(code);
        const p = v026CurrentBuilderPlayer();
        const factionEl = document.getElementById(`setup${p}Faction`);
        if (factionEl && factionEl.value !== deck.faction) { factionEl.value = deck.faction; factionEl.dispatchEvent(new Event("change", { bubbles: true })); }
        v026WorkingDecks[p] = deck.cardIds;
        v026RenderDeckBuilder();
        const list = problems(deck.cardIds, deck.faction);
        setMessage(`Loaded ${deck.cardIds.length} ${deck.faction} cards into ${p}'s working deck.${list.length ? " " + list.join(" ") : " Legal — save it to play."}`);
      } catch (error) { setMessage(error.message); }
    });
  }
  addBuilderButtons();
  document.addEventListener("DOMContentLoaded", addBuilderButtons);
  // The builder was drawn before these rules loaded: draw it again with them.
  setTimeout(() => { try { if (document.getElementById("deckBuilderSummary")) v026RenderDeckBuilder(); } catch {} }, 0);

  window.CornDecks = { version: VERSION, DECK_SIZE, MAX_COPIES, SIDE_MAX, maxCopies, problems, isPlayerMade, registerRemote, encode, decode };
})();
