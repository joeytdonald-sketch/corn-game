// v0.118 — side panel for the board-first layout (body.bf-wide).
//
// The board's size is limited by the window's height, which leaves empty
// space beside it. This panel uses that space on the left for:
//   - the turn: whose turn it is, and the game's current prompt;
//   - every Leader's health (2-4 players), with mana, hand, deck and Wells;
//   - a card preview that is always visible. It shows the hand card you are
//     hovering, else the hand card you selected, else your selected unit,
//     else the last thing it showed, else your Leader. Text comes from the live card data, so
//     it always matches the current rules.
(function () {
  "use strict";

  const VERSION = "0.118.0";
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };

  let hoverHandIndex = null;
  // Your turn: data-hand-index. Off-turn (online or vs the bot) the hand bar
  // shows inert copies of your own cards marked data-v126-index instead.
  const HAND_CARD = "#hand [data-hand-index], #hand [data-v126-index]";
  const handIndexOf = (button) => Number(button.dataset.handIndex ?? button.dataset.v126Index);
  let lastPreview = null;
  // The last unit clicked on the board, of either side, so any card on the board
  // can be looked at (selecting only works for your own units).
  let clickedUnit = null; // { id, t }
  let selectionSeen = { id: null, t: 0 };
  let turnSeen = "";

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function wide() {
    return document.body.classList.contains("bf-wide");
  }

  function installStyles() {
    if (byId("bsStyles")) return;
    const style = document.createElement("style");
    style.id = "bsStyles";
    style.textContent = `
      #bfSide { display: none; }
      body.bf-wide #bfSide {
        display: flex; flex-direction: column; gap: 8px; position: fixed; z-index: 65;
        left: 0; top: 0; bottom: var(--bf-hand-peek, 58px); width: var(--bf-side-w, 260px);
        padding: 10px 10px 8px; box-sizing: border-box; overflow: hidden;
        background: linear-gradient(180deg, rgba(24, 19, 11, .96), rgba(12, 10, 7, .96));
        border-right: 1px solid rgba(240, 209, 130, .28); color: #efe3c2; font: 12px/1.35 system-ui, sans-serif;
      }
      #bfSide .bs-turn { padding: 7px 9px; border-radius: 8px; background: rgba(255, 255, 255, .05); border: 1px solid rgba(240, 209, 130, .22); }
      #bfSide .bs-turn-line { display: flex; align-items: center; gap: 6px; font-weight: 800; font-size: 13px; color: #f6e7b8; }
      #bfSide .bs-round { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; min-width: 40px; padding: 1px 6px;
        border-radius: 8px; background: linear-gradient(#f2c94c, #b8862a); color: #1d1405; line-height: 1; box-shadow: 0 0 8px rgba(242, 201, 76, .45); }
      #bfSide .bs-round small { font-size: 8.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
      #bfSide .bs-round b { font-size: 20px; font-weight: 900; }
      #bfSide .bs-tools { display: flex; align-items: center; gap: 6px; flex: none; margin-left: auto; }
      #bfSide .bs-tools > button.bs-export, #bfSide .bs-tools > button.bs-resync { float: none; margin-left: 0; }
      /* Online there is a third button (Resync), which the panel's edge cut off: the buttons get a row of their own. */
      #bfSide .bs-turn-line.bs-online { flex-wrap: wrap; }
      #bfSide .bs-online .bs-who { white-space: nowrap; }
      #bfSide .bs-online .bs-tools { flex: 1 0 100%; }
      #bfSide .bs-tools > button { white-space: nowrap; }
      /* Fingers (tablets): the same row of its own, with bigger buttons, further apart. */
      @media (pointer: coarse) {
        html:not(.cg-phone) #bfSide .bs-turn-line { flex-wrap: wrap; }
        html:not(.cg-phone) #bfSide .bs-who { white-space: nowrap; }
        html:not(.cg-phone) #bfSide .bs-tools { flex: 1 0 100%; gap: 10px; }
        html:not(.cg-phone) #bfSide .bs-tools > button { flex: 1 1 auto; min-height: 38px !important; }
      }
      #bfSide .bs-phase { margin-top: 3px; color: #d8caa6; font-size: 11.5px; }
      #bfSide .bs-chip { font-weight: 800; font-size: 10.5px; padding: 1px 6px; border-radius: 5px; color: #fff; }

      /* Leader mana, hand and units are on the portrait banners; not repeated here. */
      #bfSide .bs-leaders { display: none; }
      #bfSide .bs-leader { padding: 5px 8px 6px; border-radius: 8px; background: rgba(255, 255, 255, .04); border: 1px solid rgba(255, 255, 255, .08); }
      #bfSide .bs-leader.active { border-color: var(--seat); box-shadow: 0 0 0 1px var(--seat) inset, 0 0 12px rgba(0, 0, 0, .4); }
      #bfSide .bs-leader.out { opacity: .45; }
      #bfSide .bs-leader-head { display: flex; align-items: center; gap: 6px; }
      #bfSide .bs-leader-name { flex: 1; min-width: 0; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #bfSide .bs-hp-text { font-weight: 800; color: #fff3cf; font-variant-numeric: tabular-nums; }
      #bfSide .bs-hp { height: 7px; margin: 4px 0 3px; border-radius: 4px; background: rgba(0, 0, 0, .55); overflow: hidden; }
      #bfSide .bs-hp > i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #3fa357, #79d36b); }
      #bfSide .bs-hp.mid > i { background: linear-gradient(90deg, #c98a1f, #f0c04a); }
      #bfSide .bs-hp.low > i { background: linear-gradient(90deg, #b3271f, #ef5a46); }
      #bfSide .bs-meta { font-size: 10.5px; color: #bfae86; }

      #bfSide .bs-preview { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; border-radius: 10px; overflow: hidden;
        background: rgba(0, 0, 0, .3); border: 1px solid rgba(240, 209, 130, .3); }
      #bfSide .bs-preview-label { padding: 5px 9px; font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #f0d182;
        border-bottom: 1px solid rgba(240, 209, 130, .18); display: flex; justify-content: space-between; }
      #bfSide .bs-art { position: relative; flex: 0 1 auto; min-height: 60px; aspect-ratio: 4 / 3; max-height: 42%; background: #1a140c; }
      #bfSide .bs-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
      #bfSide .bs-cost { position: absolute; left: 7px; top: 7px; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center;
        background: radial-gradient(circle at 35% 30%, #9ad1ff, #2763b8); border: 2px solid #e8f3ff; color: #fff; font-weight: 900; font-size: 14px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, .6); }
      #bfSide .bs-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 6px; }
      #bfSide .bs-name { font-weight: 900; font-size: 15px; color: #f6e7b8; line-height: 1.15; }
      #bfSide .bs-type { font-size: 10.5px; color: #bfae86; text-transform: uppercase; letter-spacing: .05em; }
      #bfSide .bs-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
      #bfSide .bs-stat { text-align: center; background: rgba(255, 255, 255, .05); border-radius: 6px; padding: 3px 0; }
      #bfSide .bs-stat b { display: block; font-size: 14px; color: #fff3cf; }
      #bfSide .bs-stat span { font-size: 9px; color: #bfae86; text-transform: uppercase; }
      #bfSide .bs-chips { display: flex; flex-wrap: wrap; gap: 4px; }
      #bfSide .bs-resync { margin-left: auto; float: right; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 9px; cursor: pointer;
        color: #1d1405; background: #e9c46a; border: 1px solid #f6dc95; }
      #bfSide .bs-resync:hover { background: #ffd98a; }
      #bfSide .bs-export { float: right; margin-left: 4px; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 9px; cursor: pointer;
        color: #f3e6c4; background: rgba(255,255,255,0.08); border: 1px solid rgba(233,196,106,0.55); }
      #bfSide .bs-export:hover { background: rgba(233,196,106,0.25); }
      #bfSide .bs-kw { font-size: 10.5px; padding: 1px 6px; border-radius: 9px; background: rgba(240, 209, 130, .14); border: 1px solid rgba(240, 209, 130, .25); }
      #bfSide .bs-kw.status { background: rgba(200, 90, 70, .2); border-color: rgba(230, 120, 100, .45); }
      /* v0.158.12: keywords the rules text names (a lighter chip), temporary effects (blue, dashed),
         and stat boxes that are buffed (green) or debuffed (red). */
      #bfSide .bs-kw.ref { background: rgba(240, 209, 130, .05); border-style: dashed; color: #d9c79c; }
      #bfSide .bs-kw.temp { background: rgba(90, 160, 230, .22); border: 1px dashed rgba(140, 200, 255, .7); color: #dcefff; }
      #bfSide .bs-stat.buff { background: rgba(70, 170, 90, .28); box-shadow: inset 0 0 0 1px rgba(120, 220, 140, .6); }
      #bfSide .bs-stat.debuff { background: rgba(190, 60, 50, .3); box-shadow: inset 0 0 0 1px rgba(240, 120, 110, .65); }
      #bfSide .bs-stat i { display: block; font-style: normal; font-size: 8.5px; font-weight: 700; letter-spacing: .04em; line-height: 1.1; }
      #bfSide .bs-stat.buff i { color: #9be3a9; }
      #bfSide .bs-stat.debuff i { color: #ffaaa0; }
      #bfSide .bs-text { color: #e6d9b6; font-size: 12px; line-height: 1.4; }
      #bfSide .bs-flavour { color: #a8987a; font-size: 11px; font-style: italic; }
      #bfSide .bs-linked { border-top: 1px solid rgba(214,190,140,.25); margin-top: 6px; padding-top: 6px; }
      #bfSide .bs-linked-head { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #c9b27c; margin-bottom: 4px; }
      #bfSide .bs-linked-card { background: rgba(255,255,255,.04); border-radius: 6px; padding: 5px 7px; margin-bottom: 4px; }
      #bfSide .bs-linked-card .bs-type { margin-left: 4px; font-weight: normal; }
      #bfSide .bs-play { font-size: 11px; font-weight: 700; padding: 4px 7px; border-radius: 6px; background: rgba(255, 255, 255, .06); color: #d8caa6; }
      #bfSide .bs-play.ok { background: rgba(70, 160, 90, .22); color: #bdf0c6; }
      #bfSide .bs-play.no { background: rgba(200, 90, 70, .2); color: #ffc2b5; }
      #bfSide .bs-empty { padding: 14px 12px; color: #bfae86; font-size: 12px; }
    `;
    document.head.appendChild(style);
  }

  function ensurePanel() {
    let panel = byId("bfSide");
    if (!panel) {
      panel = document.createElement("aside");
      panel.id = "bfSide";
      panel.setAttribute("aria-label", "Turn, Leaders and card preview");
      panel.innerHTML = `<div class="bs-turn" aria-live="polite"></div><div class="bs-leaders"></div><section class="bs-preview" aria-label="Card preview"></section>`;
    }
    // The layout shell is its own stacking context, so the panel lives inside it.
    const host = byId("cg77Shell") || document.body;
    if (panel.parentNode !== host) host.appendChild(panel);
    return panel;
  }

  function setHtml(node, html) {
    if (node && node.dataset.html !== html) {
      node.innerHTML = html;
      node.dataset.html = html;
    }
  }

  function seats() {
    return Object.keys(state?.players || {}).filter((seat) => /^P[1-6]$/.test(seat));
  }

  function chip(seat) {
    return `<span class="bs-chip" style="background:${SEAT_COLORS[seat] || "#666"}">${esc(seat)}</span>`;
  }

  function turnHtml() {
    const seat = state.activePlayer;
    // v0.191.1: "P1 Action Phase — Turn 4. Mana 6/6." repeats the round box, the banner and the
    // Mana bar, so it isn't shown; other messages in the turn banner still are.
    const rawBanner = byId("turnBanner")?.textContent?.trim() || "";
    const banner = /Action Phase\b/.test(rawBanner) ? "" : rawBanner;
    const mine = window.CornOnline?.session?.assignedPlayer;
    const who = mine === seat ? "to play (you)" : "to play";
    const winner = state.winner ? `<div class="bs-phase"><b>${esc(state.winner)} wins.</b></div>` : "";
    // v0.149.3: the Online Room panel (with Resync) is hidden in this layout, so
    // online matches get the button here, in the turn box.
    const online = window.CornOnline?.session;
    const resync = online?.active
      ? `<button type="button" class="bs-resync" title="${online.connected ? "Reload the match from the server. Use this if your board looks different from the other player's." : "Reconnect to the room."}">⟳ ${online.connected ? "Resync" : "Reconnect"}</button>`
      : "";
    // v0.149.5: Export Match Log lives in Developer Tools, which this layout
    // hides; keep a copy here so a log can be saved any time, not only at the end.
    const exportBtn = `<button type="button" class="bs-export" title="Download this match's log (JSON). Works any time, including after the match ends.">⤓ Log</button>`;
    // v0.149.6: a big round counter, so the turn number can't be missed.
    return `<div class="bs-turn-line${online?.active ? " bs-online" : ""}"><span class="bs-round" title="Round ${esc(state.turnNumber)}: every player takes one turn per round. Mana: 3 on your first turn. Your maximum grows by 1 each turn, up to 8. You refill 1 on your 2nd turn, 2 on your 3rd, and so on, and unspent Mana carries over. Mana Wells and the Heartland add more, up to 11 a turn."><small>Round</small><b>${esc(state.turnNumber)}</b></span>${chip(seat)} <span class="bs-who">${esc(who)}</span><span class="bs-tools">${exportBtn}${resync}</span></div>${winner}${banner ? `<div class="bs-phase">${esc(banner)}</div>` : ""}`;
  }

  function leadersHtml() {
    return seats().map((seat) => {
      const player = state.players[seat];
      const leader = state.units.find((u) => u.owner === seat && u.type === "Leader");
      const hp = Math.max(0, leader?.health ?? 0);
      const max = leader?.maxHealth || 1;
      // Health is shown by the Leader banners over the board (leader-banners.js).
      const out = (typeof msIsEliminated === "function" && msIsEliminated(seat)) || !leader?.alive;
      const wells = (state.manaWells || []).filter((w) => w.controller === seat).length;
      const meta = `Mana ${player.manaCurrent ?? 0}/${player.manaMax ?? 0} · Hand ${(player.hand || []).length} · Deck ${(player.deck || []).length} · Wells ${wells}`;
      return `<div class="bs-leader${seat === state.activePlayer ? " active" : ""}${out ? " out" : ""}" style="--seat:${SEAT_COLORS[seat] || "#888"}"
          title="${esc(leader?.name || seat)}: ${hp}/${max} Health. Reduce a Leader to 0 to knock that player out.">
        <div class="bs-leader-head">${chip(seat)}<span class="bs-leader-name">${esc(leader?.name || player.name || seat)}</span></div>
        <div class="bs-meta">${out ? "Knocked out" : esc(meta)}</div>
      </div>`;
    }).join("");
  }

  function cardFor(id) {
    if (!id || String(id).startsWith("hidden:")) return null;
    return (window.CARD_DB && CARD_DB[id]) || (window.LEADER_DB && LEADER_DB[id]) || null;
  }
  // v0.186.5: a Unit with no card (a Harvest Run boss or War Standard): a mode can describe it.
  function unitCard(unit) {
    if (!unit) return null;
    const card = cardFor(unit.cardId);
    if (card) return card;
    try { return window.CornUnitCards?.(unit) || null; } catch { return null; }
  }

  function activeHand() {
    return state?.players?.[state.activePlayer]?.hand || [];
  }
  // The hand bar shows the viewer's own cards: online, your seat even on the
  // other player's turn; against the bot, the human's. Hovering indexes that hand.
  // (v0.145: before, it read the active player's hand, so off-turn your own
  // cards never reached the preview.)
  function viewerHand() {
    const seat = window.CornOnline?.turnView?.().viewer || state?.activePlayer;
    return state?.players?.[seat]?.hand || activeHand();
  }

  function selectedHandIndex() {
    try {
      if (typeof selectedCardIndex === "undefined" || selectedCardIndex == null) return null;
      if (typeof mode !== "undefined" && !["card", "spell_source", "spell_target"].includes(mode)) return null;
      return selectedCardIndex;
    } catch {
      return null;
    }
  }

  function keywordChips(keywords, cls = "") {
    return Object.entries(keywords || {}).filter(([, v]) => !!v)
      .map(([k, v]) => {
        // v0.149.6: a keyword whose rule uses X always shows its number.
        const usesX = /\bX\b/.test(window.KEYWORD_DB?.[k]?.text || "");
        return `<span class="bs-kw ${cls}" data-kt-name="${esc(k)}">${esc((window.cornKeywordName || String)(k))}${typeof v === "number" && (v !== 1 || usesX) ? ` (${v})` : ""}</span>`;
      }).join("");
  }

  // What the preview should show right now, or null to keep the last one.
  // v0.149.2: a card clicked in the action feed (cleared by any other click).
  let feedCard = null;
  let feedLabel = null;
  function previewSource() {
    if (hoverHandIndex != null) {
      const card = cardFor(viewerHand()[hoverHandIndex]);
      if (card) return { kind: "hand", card, seat: state.activePlayer, label: "In hand" };
    }
    if (feedCard) {
      const card = cardFor(feedCard);
      const mySeat = window.CornOnline?.session?.active ? window.CornOnline.session.assignedPlayer : state.activePlayer;
      if (card) return { kind: feedLabel === "In hand" ? "hand" : "feed", card, seat: mySeat || state.activePlayer, label: feedLabel || "From the action feed" };
    }
    // v0.149.6: online, the other player's selections don't pull your preview around.
    const onlineSession = window.CornOnline?.session;
    if (onlineSession?.active && onlineSession.roomStarted && onlineSession.assignedPlayer !== state.activePlayer) {
      const clickedOff = clickedUnit && state.units.find((u) => u.id === clickedUnit.id && u.alive);
      const cardOff = clickedOff && unitCard(clickedOff);
      return cardOff ? { kind: "unit", card: cardOff, unit: clickedOff, label: `Viewing · ${clickedOff.owner}` } : null;
    }
    const sel = selectedHandIndex();
    if (sel != null) {
      const card = cardFor(activeHand()[sel]);
      if (card) return { kind: "hand", card, seat: state.activePlayer, label: "Selected card" };
    }
    const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
    const turn = `${state.turnNumber}:${state.activePlayer}`;
    if (turn !== turnSeen) { turnSeen = turn; clickedUnit = null; }
    const selId = unit?.id || null;
    if (selId !== selectionSeen.id) selectionSeen = { id: selId, t: Date.now() };
    const clicked = clickedUnit && state.units.find((u) => u.id === clickedUnit.id && u.alive);
    // A selection made after the click (not by the click itself) takes over.
    const selectionNewer = unit && (!clicked || selectionSeen.t > clickedUnit.t + 300);
    if (clicked && !selectionNewer && clicked.id !== selId) {
      const card = unitCard(clicked);
      if (card) return { kind: "unit", card, unit: clicked, label: `Viewing · ${clicked.owner}` };
    }
    if (unit) {
      const card = unitCard(unit);
      if (card) return { kind: "unit", card, unit, label: `Selected · ${unit.owner}` };
    }
    return null;
  }

  // With nothing hovered or selected yet: your Leader (online), or the active player's.
  function defaultSource() {
    const seat = window.CornOnline?.session?.assignedPlayer || state.activePlayer;
    const unit = state.units.find((u) => u.owner === seat && u.type === "Leader" && u.alive);
    const card = unit && unitCard(unit);
    return card ? { kind: "unit", card, unit, label: `${seat} Leader` } : null;
  }

  // v0.143: cards this card creates (Cinder Imps, summoned Units), so the
  // preview can show them too. Found from summon effects, Broodborn-style
  // keywords, and other cards' names in the rules text.
  const TOKEN_KEYWORDS = { Broodborn: "daemon_cinder_imp", Broodmother: "daemon_cinder_imp" };
  const namedIn = new Map();
  function linkedCards(card) {
    const db = window.CARD_DB || {};
    const ids = new Set();
    const effects = [card.effect, ...(Array.isArray(card.effects) ? card.effects : [])].filter(Boolean);
    for (const e of effects) for (const id of [e.card, e.cardId, ...(Array.isArray(e.cards) ? e.cards : [])]) if (id && db[id]) ids.add(id);
    for (const [kw, id] of Object.entries(TOKEN_KEYWORDS)) if (card.keywords?.[kw] && db[id]) ids.add(id);
    const text = String(card.text || "");
    if (text) {
      // v0.214.0 (speed): this went through every card on every redraw; the names found in a text are remembered.
      const asked = `${Object.keys(db).length}|${text}`;
      if (!namedIn.has(asked)) {
        if (namedIn.size > 300) namedIn.clear();
        namedIn.set(asked, Object.values(db).filter((other) => other?.name && other.type === "Unit" && other.name.length >= 5 && text.includes(other.name)).map((other) => other.id));
      }
      for (const id of namedIn.get(asked)) if (id !== card.id) ids.add(id);
    }
    ids.delete(card.id);
    return [...ids].map((id) => db[id]).filter(Boolean);
  }
  function linkedHtml(card) {
    const linked = linkedCards(card);
    if (!linked.length) return "";
    return `<div class="bs-linked"><div class="bs-linked-head">Creates</div>${linked.map((c) => {
      const stats = c.type === "Unit" ? ` · ${esc(c.attack ?? 0)}/${esc(c.health ?? 0)}${c.move ? `, Move ${esc(c.move)}` : ""}` : "";
      const chips = keywordChips(c.keywords);
      return `<div class="bs-linked-card"><div class="bs-name">${esc(c.name)}<span class="bs-type">${stats}</span></div>${chips ? `<div class="bs-chips">${chips}</div>` : ""}${c.text ? `<div class="bs-text">${esc(c.text)}</div>` : ""}</div>`;
    }).join("")}</div>`;
  }

  function previewHtml(src) {
    if (!src) return `<div class="bs-preview-label"><span>Card preview</span></div><div class="bs-empty">Hover a card in your hand, or select a card or unit, to see it here.</div>`;
    const { card, unit } = src;
    const isUnit = card.type === "Unit" || card.type === "Leader";
    const art = card.artOnlySrc || card.vanity?.art?.src || card.thumbnailSrc || "";
    const fallback = card.thumbnailSrc && card.thumbnailSrc !== art ? ` onerror="this.onerror=null;this.src='${esc(card.thumbnailSrc)}'"` : "";
    let stats = "";
    if (unit) {
      const atk = typeof attackValue === "function" ? attackValue(unit) : unit.attack;
      // v0.158.12: each box compares the Unit now with its printed card: green if raised, red if lowered.
      const shift = (now, printed) => (Number.isFinite(Number(now)) && Number.isFinite(Number(printed)) ? Number(now) - Number(printed) : 0);
      stats = [
        [atk, "Attack", shift(atk, card.attack), card.attack],
        [`${Math.max(0, unit.health)}/${unit.maxHealth}`, "Health", shift(unit.maxHealth, card.health), card.health],
        [`${unit.remainingAP}/${unit.move}`, "AP", shift(unit.move, card.move), card.move],
        [unit.range || 1, "Range", shift(unit.range || 1, card.range || 1), card.range || 1]
      ];
    } else if (isUnit) {
      stats = [[card.attack ?? "—", "Attack"], [card.health ?? "—", "Health"], [card.move ?? "—", "Move"], [card.range || 1, "Range"]];
    } else if (card.type === "Spell") {
      // v0.158.12: Spells show their range too (2 unless the card says otherwise; Conduit adds to it).
      let reach = null;
      try { reach = typeof spellRangeFor === "function" ? spellRangeFor(card, null) : 2; } catch { reach = 2; }
      const noTarget = window.CornPlaytestV01587?.needsNoTarget?.(card);
      stats = [[noTarget ? "—" : reach, noTarget ? "Range (none)" : "Range"]];
    }
    const sources = unit && window.CornBuffs?.summary ? (() => { try { return window.CornBuffs.summary(unit).list.map((b) => `${b.from}: ${window.CornBuffs.describe(b)}`).join("\n"); } catch { return ""; } })() : "";
    const statBox = ([v, l, delta, printed]) => {
      if (!delta) return `<div class="bs-stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
      const up = delta > 0;
      const tip = `${l}: printed ${printed}, now ${Number(printed) + delta} (${up ? "+" : ""}${delta}).${sources ? `\n${sources}` : ""}`;
      return `<div class="bs-stat ${up ? "buff" : "debuff"}" title="${esc(tip)}"><b>${esc(v)}</b><span>${esc(l)}</span><i>${up ? "buff" : "debuff"} ${up ? "+" : ""}${delta}</i></div>`;
    };
    const statsHtml = stats ? `<div class="bs-stats"${stats.length === 1 ? ' style="grid-template-columns: repeat(4, 1fr)"' : ""}>${stats.map(statBox).join("")}</div>` : "";
    // v0.149.1: debuffs get their own red block; other statuses stay as chips.
    const debuffs = unit && window.CornBoardPieces?.debuffBlock ? (window.CornBoardPieces.buffBlock?.(unit) || "") + window.CornBoardPieces.debuffBlock(unit) : "";
    const DEBUFF_NAMES = ["Poison", "Stun", "Root", "Fused", "Dragged", "Melted", "Silence", "Nullify", "CloakSuppressed", "Slumber"];
    const otherStatuses = unit ? Object.fromEntries(Object.entries(unit.statuses || {}).filter(([k]) => !DEBUFF_NAMES.includes(k))) : null;
    // v0.149.6: spells show what they inflict (Nullify, Stun, ...) as chips too, so it can be hovered.
    let spellStatuses = {};
    if (!unit && card.type === "Spell") {
      try {
        const effects = typeof normalizedSpellEffects === "function" ? normalizedSpellEffects(card) : [card.effect].filter(Boolean);
        for (const effect of effects) if (effect?.status) spellStatuses[effect.status] = 1;
      } catch { /* chips are optional */ }
    }
    // v0.158.12: temporary effects get their own colour: statuses that wear off, Armour from Perch,
    // Phalanx or Legion's March, and a Unit that arrived this turn.
    const temp = unit && window.CornPlaytestV015812 ? window.CornPlaytestV015812.temporaryChips(unit) : {};
    const ownKeywords = { ...(unit ? unit.keywords : card.keywords) };
    if (unit?.legionArmourV01589) {
      ownKeywords.Armour = (Number(ownKeywords.Armour) || 0) - Number(unit.legionArmourV01589);
      if (ownKeywords.Armour <= 0) delete ownKeywords.Armour;
    }
    const timedStatuses = unit ? Object.fromEntries(Object.entries(otherStatuses).filter(([, st]) => st && st.duration != null)) : {};
    const lastingStatuses = unit ? Object.fromEntries(Object.entries(otherStatuses).filter(([, st]) => !(st && st.duration != null))) : {};
    let chips = keywordChips(ownKeywords) + keywordChips(spellStatuses, "status") + (unit ? keywordChips(lastingStatuses, "status") : "") +
      keywordChips(timedStatuses, "temp") + keywordChips(temp, "temp");
    // v0.158.12: keywords the card's text (or another chip's rule) names but doesn't carry, e.g. Chain on
    // Arc Bolt or Armour in Perch, get a lighter chip so their rule can be hovered too.
    const named = window.CornPlaytestV015812 ? window.CornPlaytestV015812.referencedKeywords(card, { ...ownKeywords, ...spellStatuses, ...otherStatuses, ...temp }) : [];
    chips += named.map((k) => `<span class="bs-kw ref" data-kt-name="${esc(k)}">${esc((window.cornKeywordName || String)(k))}</span>`).join("");
    let play = "";
    if (src.kind === "hand" && src.seat !== state.activePlayer) {
      // A card remembered from your own turn: mana is only checked while it is that player's turn.
      play = `<div class="bs-play">Costs ${esc(card.cost ?? 0)} mana. Playable on ${esc(src.seat)}'s turn.</div>`;
    } else if (src.kind === "hand") {
      const player = state.players[src.seat];
      const have = player?.manaCurrent ?? 0;
      const cost = Number(card.cost) || 0;
      play = cost <= have
        ? `<div class="bs-play ok">Playable: costs ${card.xCost ? `X (at least ${cost})` : cost}, you have ${have} mana.</div>`
        : `<div class="bs-play no">Needs ${cost} mana; you have ${have}.</div>`;
      if (src.seat === state.activePlayer && window.CornMoult?.fits(card, src.seat)) play = `<div class="bs-play ok">Playable: costs ${card.xCost ? `X (at least ${cost <= have ? `${cost}, or ` : ""}${CornMoult.costOf(card)}` : cost <= have ? `${cost}, or ${CornMoult.costOf(card)}` : CornMoult.costOf(card)} on a Hydra Hatchling${card.xCost ? ")" : " (Moult)"}, you have ${have} mana.</div>`;
      const muster = src.seat === state.activePlayer && cost <= have ? window.CornSpawnPaths?.musterHint(card, src.seat) : ""; // v0.207
      if (muster) play += `<div class="bs-play ok">${esc(muster)}</div>`;
    }
    const flavour = card.flavour || card.flavor;
    return `<div class="bs-preview-label"><span>Card preview</span><span>${esc(src.label)}</span></div>
      <div class="bs-art">${art ? `<img src="${esc(art)}" alt=""${fallback}>` : ""}${card.cost != null ? `<div class="bs-cost" title="Mana cost">${esc(card.cost)}</div>` : ""}</div>
      <div class="bs-body">
        <div><div class="bs-name">${esc(card.name)}</div><div class="bs-type">${esc([card.faction, card.type].filter(Boolean).join(" "))}${card.rarity ? ` · <span class="rar-label ${esc(card.rarity)}">${esc(window.CornRarity?.NAMES?.[card.rarity] || card.rarity)}</span>` : ""}</div></div>
        ${statsHtml}
        ${debuffs}
        ${chips ? `<div class="bs-chips">${chips}</div>` : ""}
        ${play}
        ${card.text ? `<div class="bs-text">${esc(card.text)}</div>` : (unit ? "" : `<div class="bs-text">No rules text.</div>`)}
        ${linkedHtml(card)}
        ${flavour ? `<div class="bs-flavour">“${esc(flavour)}”</div>` : ""}
      </div>`;
  }

  function update() {
    if (!wide() || typeof state === "undefined" || !state?.players || !state?.units) return;
    const panel = ensurePanel();
    window.CornBoardFirst?.placeFeed?.(); // held upright, the action feed lives in this panel
    try {
      setHtml(panel.querySelector(".bs-turn"), turnHtml());
      const src = previewSource();
      if (src) lastPreview = src;
      // A remembered unit that has since died, or a card from a past turn's hand, is dropped.
      if (!src && lastPreview?.unit && !lastPreview.unit.alive) lastPreview = null;
      const shown = src || lastPreview || defaultSource();
      const previewNode = panel.querySelector(".bs-preview");
      // The card frame (art-pass.js) takes its colours from the card's faction and type.
      previewNode.dataset.faction = shown?.card?.faction || "";
      previewNode.dataset.type = shown?.card?.type || "";
      setHtml(previewNode, previewHtml(shown));
    } catch (error) {
      console.warn("board-side-panel: update failed", error);
    }
  }

  function bind() {
    document.addEventListener("mouseover", (event) => {
      const button = event.target?.closest?.(HAND_CARD);
      if (!button) return;
      const index = handIndexOf(button);
      if (index !== hoverHandIndex) {
        hoverHandIndex = index;
        update();
      }
    });
    document.addEventListener("mouseout", (event) => {
      const from = event.target?.closest?.(HAND_CARD);
      if (!from) return;
      const to = event.relatedTarget?.closest?.(HAND_CARD);
      if (to) return;
      hoverHandIndex = null;
      update();
    });
    document.addEventListener("focusin", (event) => {
      const button = event.target?.closest?.(HAND_CARD);
      if (!button) return;
      hoverHandIndex = handIndexOf(button);
      update();
    });
    window.addEventListener("resize", () => window.requestAnimationFrame(update));
    document.addEventListener("click", (event) => {
      // The full screen button sits beside Log and shares its look, but isn't a Log button (it downloaded the log too).
      if (event.target?.closest?.("#bfSide .bs-export:not(#fullscreenBtn)")) {
        (window.CornMatchLog?.export || window.exportMatchLog)?.();
        return;
      }
      if (!event.target?.closest?.("#bfSide .bs-resync")) return;
      window.CornOnline?.reconnect?.();
      setTimeout(update, 300);
    });
    // v0.149.3: clicking a hand card keeps it in both previews (even with no
    // Mana to play it) until something else is clicked.
    document.addEventListener("click", (event) => {
      const button = event.target?.closest?.(HAND_CARD);
      if (!button) return;
      const id = viewerHand()[handIndexOf(button)];
      if (!id || String(id).startsWith("hidden:")) return;
      setTimeout(() => window.CornActionFeed?.showCard?.(id, { fromHand: true, label: "In hand" }), 0);
    }, true); // capture: the hand is redrawn by the click itself
    document.addEventListener("click", inspectFromEvent, true);
  }

  // A click on a Unit on the board shows it in the preview. Also called by the online client
  // for off-turn clicks it blocks (v0.158.9), so the other player's turn can still be inspected.
  function inspectFromEvent(event) {
    const board = document.getElementById("boardSvg");
    if (!board || !board.contains(event.target) || typeof state === "undefined" || !state?.units) return false;
    let id = event.target.closest?.("[data-v067-unit-id]")?.dataset.v067UnitId || null;
    if (!id) {
      const hex = event.target.closest?.("polygon.hex");
      if (hex && typeof unitAt === "function") id = unitAt({ q: Number(hex.dataset.q), r: Number(hex.dataset.r) })?.id || null;
    }
    if (!id) return false;
    clickedUnit = { id, t: Date.now() };
    setTimeout(update, 0);
    return true;
  }

  function wrapRender() {
    if (typeof render !== "function" || render.__bsWrapped) return;
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      // The hand is redrawn on render, so a hovered card may no longer be under the pointer.
      if (hoverHandIndex != null && !document.querySelector(`#hand [data-hand-index="${hoverHandIndex}"]:hover, #hand [data-v126-index="${hoverHandIndex}"]:hover`)) hoverHandIndex = null;
      update();
      return result;
    };
    render.__bsWrapped = true;
  }

  installStyles();
  ensurePanel();
  bind();
  wrapRender();
  update();
  window.CornBoardSide = { version: VERSION, update, inspectFromEvent, showCard(id, label) { feedCard = id || null; feedLabel = feedCard ? label || null : null; if (!feedCard && ["feed", "hand"].includes(lastPreview?.kind)) lastPreview = null; update(); } };
})();
