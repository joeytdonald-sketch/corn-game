// v0.157 Best-of-3 series and sideboards.
//
// - Setup › Rules › Match length: Single game or Best of 3 (first to 2 wins, any number of
//   players). The series score shows on the victory screen.
// - Between games each human player sideboards: swap cards between the 50-card main deck and
//   the deck's sideboard (up to 10, saved with the deck in My Decks), one for one.
// - Hotseat and against the bot: each human seat sideboards in turn, then game 2 starts.
// - Online: each player sideboards their own seat and sends the main deck to the room (as a
//   seat choice); the host checks it with the deck rules and starts the next game. The server
//   lets the host start the next game of a series after a win, whoever's turn it was.
// - Each game uses a fresh board (the terrain seed changes per game). P1 starts every game.
// - Deck lists stay on each player's screen (and with the host for the main decks), not in
//   the shared match state.
(function () {
  "use strict";
  const VERSION = "0.157.1";
  const SIDE_MAX = 10;
  const db = window.CARD_DB;
  if (!db || !window.DECK_DB || !window.CornDecks) return;
  const esc = (v) => (typeof escapeHtml === "function" ? escapeHtml(String(v ?? "")) : String(v ?? ""));
  const seats = () => Object.keys(state?.players || {}).filter((s) => /^P[1-6]$/.test(s)).sort();
  const online = () => window.CornOnline?.session?.active ? window.CornOnline.session : null;
  const isBot = (seat) => { try { return typeof v058BotSeats === "function" && v058BotSeats().includes(seat); } catch { return false; } };
  const need = (s) => Math.floor((s?.bestOf || 3) / 2) + 1;

  // What this screen knows about the series: the host keeps every seat's main deck; a guest
  // keeps its own. { id, cfg, mains: {seat: []}, sides: {seat: []}, ready: {seat: game} }
  let memory = null;
  let lastStatus = null;

  // ---- Setup › Rules › Match length ------------------------------------------------------------
  function ensureRuleInput() {
    if (document.getElementById("setupBestOfV157")) return;
    const anchor = document.getElementById("setupCatchUpV156")?.closest("label") || document.getElementById("setupDrawPerTurn")?.closest("label");
    if (!anchor) return;
    const label = document.createElement("label");
    label.innerHTML = 'Match length <select id="setupBestOfV157"><option value="1" selected>Single game</option><option value="3">Best of 3 (with sideboards)</option></select>';
    anchor.after(label);
  }
  ensureRuleInput();
  document.addEventListener("DOMContentLoaded", ensureRuleInput);
  if (typeof readSetupConfig === "function") {
    const previousRead = readSetupConfig;
    readSetupConfig = function () {
      const cfg = previousRead.apply(this, arguments) || {};
      cfg.bestOfV157 = document.getElementById("setupBestOfV157")?.value === "3" ? 3 : 1;
      return cfg;
    };
  }

  function deckOf(id) { return window.DECK_DB[id] || null; }
  function startMemory(config) {
    const id = `series-${Date.now().toString(36)}`;
    memory = { id, cfg: JSON.parse(JSON.stringify(config)), mains: {}, sides: {}, ready: {} };
    for (const seat of seats()) {
      const deck = deckOf(config[`p${seat.slice(1)}Deck`]);
      memory.mains[seat] = [...(deck?.cardIds || state.players[seat]?.deck || [])];
      memory.sides[seat] = [...(deck?.sideboard || [])];
    }
    return id;
  }
  // A guest learns about the series from the host's state; its own deck comes from its picks.
  function guestMemory() {
    const s = state?.seriesV157;
    const me = online()?.assignedPlayer;
    if (!s || !me || memory?.id === s.id) return;
    const deck = deckOf(document.getElementById(`setup${me}Deck`)?.value);
    memory = { id: s.id, cfg: null, mains: { [me]: [...(deck?.cardIds || [])] }, sides: { [me]: [...(deck?.sideboard || [])] }, ready: {} };
  }

  // ---- starting games ---------------------------------------------------------------------------
  if (typeof startConfiguredMatch === "function") {
    const previousStart = startConfiguredMatch;
    startConfiguredMatch = function (config) {
      const next = config?.__seriesV157 || null;
      const result = previousStart.apply(this, arguments);
      try {
        if (!state?.players) return result;
        if (next) {
          state.seriesV157 = { ...next, phase: "play" };
        } else if (config?.bestOfV157 === 3) {
          state.seriesV157 = { id: startMemory(config), bestOf: 3, game: 1, wins: {}, phase: "play" };
        } else {
          state.seriesV157 = null;
          memory = null;
        }
        if (state.seriesV157) {
          state.matchSetup = state.matchSetup || {};
          state.matchSetup.seriesV157 = { bestOf: 3, game: state.seriesV157.game };
          log(`Best of 3 — game ${state.seriesV157.game}. ${scoreText(state.seriesV157)}`);
        }
      } catch (error) { console.warn("series:", error); }
      return result;
    };
  }
  function scoreText(s) {
    return seats().map((seat) => `${seat} ${s.wins?.[seat] || 0}`).join(" · ");
  }
  function record() {
    const s = state?.seriesV157;
    if (!s || !state.winner || s.recorded === s.game) return;
    s.wins = { ...(s.wins || {}), [state.winner]: (s.wins?.[state.winner] || 0) + 1 };
    s.recorded = s.game;
    s.phase = (s.wins[state.winner] >= need(s)) ? "done" : "sideboard";
  }

  function startNext(mainsBySeat) {
    const s = state.seriesV157;
    if (!s || !memory?.cfg) return false;
    const cfg = JSON.parse(JSON.stringify(memory.cfg));
    for (const seat of seats()) {
      const n = seat.slice(1);
      const faction = cfg[`p${n}Faction`] || state.players[seat]?.faction;
      const ids = mainsBySeat[seat] || memory.mains[seat];
      const problems = window.CornDecks.problems(ids, faction);
      if (problems.length) { setMessage(`${seat}'s deck for game ${s.game + 1} can't be used: ${problems.join(" ")}`); return false; }
      const id = `__series_${seat}`;
      window.DECK_DB[id] = { id, name: `Series deck (${seat})`, faction, leader: cfg[`p${n}Leader`], targetSize: ids.length, cardIds: [...ids], seriesV157: true };
      cfg[`p${n}Deck`] = id;
    }
    cfg.terrainSeed = `${memory.cfg.terrainSeed || "series"}|game${s.game + 1}`;
    cfg.bestOfV157 = 3;
    cfg.__seriesV157 = { id: s.id, bestOf: s.bestOf, game: s.game + 1, wins: { ...s.wins } };
    document.getElementById("vicScreen")?.remove();
    closeSideboard();
    // Starting a match changes setup selects, and the online client would read those change
    // events as a move and send a second commit; this start is sent once, below.
    const o = online();
    if (o) o.applyingRemote = true;
    try { startConfiguredMatch(cfg); try { render(); } catch {} }
    finally { if (o) o.applyingRemote = false; }
    if (online()) { try { window.CornOnline.commitSeries(); } catch (error) { console.warn("series commit:", error); } }
    return true;
  }

  // ---- online: guests send their main deck; the host waits for everyone ----------------------------
  if (window.CornOnlineLobby?.onStatus) {
    const previousStatus = window.CornOnlineLobby.onStatus;
    window.CornOnlineLobby.onStatus = function (message) {
      lastStatus = message;
      const result = previousStatus.apply(this, arguments);
      try { hostCheck(); drawPanel(); } catch (error) { console.warn("series status:", error); }
      return result;
    };
  }
  const readyTag = (game) => `__series_g${game}`;
  function sendMain(seat) {
    const s = state.seriesV157;
    const o = online();
    window.CornOnline.send({ type: "SEAT_CHOICE", roomCode: o.roomCode, choice: {
      faction: state.players[seat]?.faction || "", leader: state.players[seat]?.leaderId || "",
      deck: readyTag(s.game + 1), drafting: false, cardIds: [...memory.mains[seat]], custom: { name: "Series deck" } } });
  }
  function hostCheck() {
    const s = state?.seriesV157;
    const o = online();
    if (!s || s.phase !== "sideboard" || !o || o.assignedPlayer !== "P1" || memory?.ready?.P1 !== s.game + 1) return;
    const players = lastStatus?.players || {};
    const mains = { P1: memory.mains.P1 };
    for (const seat of seats()) {
      if (seat === "P1") continue;
      if (isBot(seat)) { mains[seat] = memory.mains[seat]; continue; }
      const choice = players[seat]?.choice;
      if (choice?.deck !== readyTag(s.game + 1) || !Array.isArray(choice.cardIds)) return;
      mains[seat] = choice.cardIds;
    }
    startNext(mains);
  }
  function waitingFor() {
    const s = state?.seriesV157;
    if (!s) return [];
    if (!online()) return seats().filter((seat) => !isBot(seat) && memory?.ready?.[seat] !== s.game + 1);
    const players = lastStatus?.players || {};
    return seats().filter((seat) => !isBot(seat) && (seat === online().assignedPlayer
      ? memory?.ready?.[seat] !== s.game + 1
      : players[seat]?.choice?.deck !== readyTag(s.game + 1)));
  }

  // ---- the series panel on the victory screen ---------------------------------------------------
  function drawPanel() {
    const s = state?.seriesV157;
    const vic = document.getElementById("vicScreen");
    const old = document.getElementById("seriesPanelV157");
    if (!s || !vic || !state.winner) { old?.remove(); return; }
    record();
    guestMemory();
    const panel = old || document.createElement("div");
    panel.id = "seriesPanelV157";
    const me = online()?.assignedPlayer;
    const mine = online() ? [me] : seats().filter((seat) => !isBot(seat));
    const todo = mine.filter((seat) => memory?.mains?.[seat] && memory?.ready?.[seat] !== s.game + 1);
    const waiting = waitingFor();
    let body;
    if (s.phase === "done") body = `<b>${esc(state.winner)} wins the best of 3.</b>`;
    else if (todo.length) body = `<button type="button" data-series="side" data-seat="${esc(todo[0])}">Sideboard ${todo.length > 1 || !online() ? `${esc(todo[0])} ` : ""}for game ${s.game + 1}</button>
      <button type="button" data-series="keep" data-seat="${esc(todo[0])}" class="ghost">Keep the same deck</button>`;
    else body = `<span>Waiting for ${esc(waiting.join(", ") || "the host")} — game ${s.game + 1} starts when everyone is ready.</span>`;
    panel.innerHTML = `<div class="sr-score">Best of 3 · ${esc(scoreText(s))}</div>${body}`;
    if (!old) {
      (vic.querySelector(".vic-actions") || vic.querySelector(".vic-card") || vic).before(panel);
      panel.addEventListener("click", onPanelClick);
    }
  }
  function onPanelClick(e) {
    const b = e.target.closest("[data-series]");
    if (!b) return;
    if (b.dataset.series === "side") openSideboard(b.dataset.seat);
    if (b.dataset.series === "keep") ready(b.dataset.seat);
  }
  function ready(seat) {
    const s = state.seriesV157;
    record();
    guestMemory();
    if (!s || !memory?.mains?.[seat]) return;
    memory.ready[seat] = s.game + 1;
    closeSideboard();
    if (online()) {
      if (seat !== "P1") sendMain(seat);
      hostCheck();
    } else if (!waitingFor().length) {
      startNext({});
      return;
    }
    drawPanel();
  }

  // ---- sideboarding --------------------------------------------------------------------------------------
  let work = null; // { seat, main, side }
  function openSideboard(seat) {
    work = { seat, main: [...memory.mains[seat]], side: [...memory.sides[seat]] };
    let box = document.getElementById("sideboardV157");
    if (!box) {
      box = document.createElement("div");
      box.id = "sideboardV157";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", "Sideboard");
      document.body.appendChild(box);
      box.addEventListener("click", onSideClick);
    }
    box.hidden = false;
    drawSideboard();
  }
  function closeSideboard() { const box = document.getElementById("sideboardV157"); if (box) box.hidden = true; work = null; }
  function grouped(ids) {
    const counts = {};
    ids.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    return Object.keys(counts).map((id) => ({ id, n: counts[id], c: db[id] || { name: id, cost: "?" } }))
      .sort((a, b) => (Number(a.c.cost) || 0) - (Number(b.c.cost) || 0) || String(a.c.name).localeCompare(b.c.name));
  }
  function drawSideboard() {
    const box = document.getElementById("sideboardV157");
    if (!box || !work) return;
    const s = state.seriesV157;
    const row = (g, where) => `<button type="button" data-move="${where}" data-id="${esc(g.id)}"><span class="sb-c">${esc(g.c.cost)}</span>${esc(g.c.name)}<span class="sb-n">×${g.n}</span></button>`;
    const okSize = work.main.length === memory.mains[work.seat].length;
    box.innerHTML = `<div class="sb-card">
      <h2>${esc(work.seat)} — sideboard for game ${s.game + 1}</h2>
      <p>Click a main-deck card to take it out, and a sideboard card to put it in. Swaps are one for one: the main deck stays at ${memory.mains[work.seat].length}.</p>
      <div class="sb-cols">
        <div><h3>Main deck <b class="${okSize ? "ok" : "bad"}">${work.main.length}</b></h3><div class="sb-list">${grouped(work.main).map((g) => row(g, "out")).join("")}</div></div>
        <div><h3>Sideboard <b>${work.side.length}</b></h3><div class="sb-list">${grouped(work.side).map((g) => row(g, "in")).join("") || `<p class="sb-empty">This deck has no sideboard. Add one in My Decks (up to ${SIDE_MAX} cards).</p>`}</div></div>
      </div>
      <div class="sb-actions"><button type="button" data-sb="ready" ${okSize ? "" : "disabled"}>Ready for game ${s.game + 1}</button><button type="button" data-sb="reset" class="ghost">Undo swaps</button><button type="button" data-sb="close" class="ghost">Back</button></div>
    </div>`;
  }
  function onSideClick(e) {
    const b = e.target.closest("button");
    if (!b || !work) return;
    if (b.dataset.move === "out") {
      const at = work.main.lastIndexOf(b.dataset.id);
      if (at >= 0) { work.main.splice(at, 1); work.side.push(b.dataset.id); }
    } else if (b.dataset.move === "in") {
      const at = work.side.lastIndexOf(b.dataset.id);
      if (at >= 0) { work.side.splice(at, 1); work.main.push(b.dataset.id); }
    } else if (b.dataset.sb === "reset") {
      work.main = [...memory.mains[work.seat]]; work.side = [...memory.sides[work.seat]];
    } else if (b.dataset.sb === "close") { closeSideboard(); return; }
    else if (b.dataset.sb === "ready") {
      const faction = state.players[work.seat]?.faction;
      const problems = window.CornDecks.problems(work.main, faction);
      if (problems.length) { setMessage(problems.join(" ")); return; }
      memory.mains[work.seat] = [...work.main];
      memory.sides[work.seat] = [...work.side];
      ready(work.seat);
      return;
    }
    drawSideboard();
  }

  // Keep the panel on the victory screen (it is drawn a moment after the winning blow).
  new MutationObserver(() => { if (document.getElementById("vicScreen") && !document.getElementById("seriesPanelV157")) { try { drawPanel(); } catch {} } })
    .observe(document.body, { childList: true });
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try {
        if (state?.seriesV157 && !state.winner) document.getElementById("vicScreen")?.remove(); // a new game arrived
        drawPanel();
      } catch {}
      return result;
    };
  }

  const style = document.createElement("style");
  style.textContent = `
    #seriesPanelV157 { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center; margin: 10px 0 4px; padding: 10px; border: 1px solid var(--vic, #f2c14e); border-radius: 10px; background: rgba(0,0,0,.35); }
    #seriesPanelV157 .sr-score { flex-basis: 100%; text-align: center; font-weight: 700; font-size: 16px; }
    #seriesPanelV157 button { background: #8a6a1e; color: #fff6dc; border: 1px solid #f2c14e; border-radius: 8px; padding: 6px 12px; cursor: pointer; }
    #seriesPanelV157 button.ghost { background: transparent; }
    #sideboardV157 { position: fixed; inset: 0; z-index: 9700; background: rgba(0,0,0,.78); display: grid; place-items: center; }
    #sideboardV157[hidden] { display: none; }
    #sideboardV157 .sb-card { background: #1b150c; color: #f1e6cc; border: 1px solid #f2c14e; border-radius: 12px; padding: 16px; width: min(94vw, 820px); max-height: 90vh; display: flex; flex-direction: column; gap: 8px; }
    #sideboardV157 h2 { margin: 0; font-size: 18px; } #sideboardV157 p { margin: 0; color: #d8c08a; font-size: 13px; }
    #sideboardV157 .sb-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; min-height: 0; flex: 1; }
    #sideboardV157 .sb-cols > div { display: flex; flex-direction: column; min-height: 0; }
    #sideboardV157 h3 { margin: 0 0 6px; font-size: 14px; } #sideboardV157 h3 .ok { color: #8ad08a; } #sideboardV157 h3 .bad { color: #e08a6a; }
    #sideboardV157 .sb-list { overflow: auto; display: flex; flex-direction: column; gap: 3px; max-height: 56vh; }
    #sideboardV157 .sb-list button { display: grid; grid-template-columns: 24px 1fr auto; gap: 6px; align-items: center; text-align: left; background: #2a2114; color: #f1e6cc; border: 1px solid #4d3f24; border-radius: 6px; padding: 4px 8px; cursor: pointer; }
    #sideboardV157 .sb-list button:hover { border-color: #f2c14e; }
    #sideboardV157 .sb-c { background: #1f4f8a; border-radius: 50%; width: 20px; height: 20px; display: grid; place-items: center; font-size: 11px; }
    #sideboardV157 .sb-actions { display: flex; gap: 8px; justify-content: flex-end; }
    #sideboardV157 .sb-actions button { background: #8a6a1e; color: #fff6dc; border: 1px solid #f2c14e; border-radius: 8px; padding: 6px 12px; cursor: pointer; }
    #sideboardV157 .sb-actions button.ghost { background: transparent; } #sideboardV157 .sb-actions button[disabled] { opacity: .5; cursor: default; }
    @media (max-width: 640px) { #sideboardV157 .sb-cols { grid-template-columns: 1fr; } }
  `;
  document.head.appendChild(style);

  window.CornSeries = { version: VERSION, SIDE_MAX, memory: () => memory, startNext, openSideboard, ready, record };
})();
