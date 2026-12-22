// v0.167 — Watch an online match. A spectator connects with the room code and gets the
// board as the server sees it with every hand and deck hidden. Nothing a spectator does
// reaches the room: clicks on the board are blocked and nothing is ever sent but SPECTATE.
// Open with the "Watch" button next to Join Room, or ?watch=ABCD in the address.
(function () {
  "use strict";
  if (typeof state === "undefined") return;
  const SERVER_KEY = "corn-game-v0.111-server-url";
  const sp = { socket: null, code: null, tries: 0, closed: false, count: 0, lastRevision: -1, waiting: false };
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const clone = (v) => (typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

  function serverUrl() {
    let value = localStorage.getItem(SERVER_KEY) || "";
    if (!value) value = (location.protocol === "https:" ? "wss:" : "ws:") + "//" + location.host + "/ws";
    if (!/^[a-z]+:\/\//i.test(value)) value = "ws://" + value;
    const url = new URL(value, location.href);
    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";
    if (!url.pathname || url.pathname === "/") url.pathname = "/ws";
    return url.toString();
  }

  function watch(code) {
    code = String(code || "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 4);
    if (code.length !== 4) { bar("Enter the four-letter room code to watch."); return; }
    if (window.CornOnline?.session?.active) { bar("Leave your own room first to watch another."); return; }
    sp.code = code;
    sp.closed = false;
    sp.waiting = true;
    window.CornSpectating = true;
    document.body.classList.add("spectating-v167");
    window.CornTitle?.hide?.();
    bar(`Connecting to room ${code}…`);
    open();
  }
  function open() {
    try { sp.socket?.close(); } catch {}
    let socket;
    try { socket = new WebSocket(serverUrl()); } catch (error) { bar("Could not reach the server: " + error.message); return; }
    sp.socket = socket;
    socket.addEventListener("open", () => {
      sp.tries = 0;
      socket.send(JSON.stringify({ type: "SPECTATE", roomCode: sp.code, version: window.CORN_GAME_VERSION || null }));
    });
    socket.addEventListener("message", (event) => {
      let m;
      try { m = JSON.parse(event.data); } catch { return; }
      if (m.type === "SPECTATE_UPDATE") onUpdate(m);
      else if (m.type === "SPECTATORS") { sp.count = m.count || 0; bar(); }
      else if (m.type === "ROOM_CLOSED") { sp.closed = true; bar("The room was closed. Thanks for watching."); try { socket.close(); } catch {} }
      else if (m.type === "ERROR") {
        sp.closed = true;
        if (m.code === "VERSION_MISMATCH") { bar("That room's server is on a newer version. Reloading…"); setTimeout(() => { const u = new URL(location.href); u.searchParams.set("watch", sp.code); u.searchParams.set("v", Date.now()); location.replace(u); }, 1200); }
        else bar(m.code === "ROOM_NOT_FOUND" ? `There's no room ${sp.code}. Check the code.` : (m.message || "The server refused."));
        try { socket.close(); } catch {}
      }
    });
    socket.addEventListener("close", () => {
      if (sp.socket !== socket || sp.closed) return;
      if (sp.tries++ > 6) { bar("Lost the connection to the room."); return; }
      bar("Reconnecting…");
      setTimeout(open, 1500 * sp.tries);
    });
  }

  function onUpdate(m) {
    sp.count = Math.max(sp.count, 1);
    if (!m.snapshot?.state) { sp.waiting = true; bar(m.lobby ? "The match ended. Waiting for the next one…" : "Waiting for the match to start…"); return; }
    if (m.revision === sp.lastRevision) return;
    sp.lastRevision = m.revision;
    sp.waiting = false;
    const next = clone(m.snapshot.state);
    // This screen plays nothing: no bots, no turn timer.
    if (next.matchSetup) {
      next.matchSetup = { ...next.matchSetup, botSeats: [], turnTimer: null, opponentMode: "local", spectating: true };
    }
    if (!next.floodBaseTerrain) next.floodBaseTerrain = {};
    if (!next.reactiveMemory) next.reactiveMemory = {};
    if (!next.log) next.log = [];
    if (!next.fullLog) next.fullLog = clone(next.log);
    state = next;
    try {
      if (state.matchSetup && typeof v025CurrentMatchConfig !== "undefined") v025CurrentMatchConfig = clone(state.matchSetup);
    } catch {}
    try { selectedUnitId = null; selectedCardIndex = null; selectedSpellSourceId = null; spellProgress = null; mode = "unit"; } catch {}
    try { if (typeof emptyLegalCache === "function") legalCache = emptyLegalCache(); } catch {}
    const box = document.getElementById("setupBotOpponent");
    if (box) box.checked = false;
    try { if (typeof showSetupScreen === "function") showSetupScreen(false); } catch {}
    for (const id of ["msVs", "msHowTo", "msHint", "titleScreen", "abilityAimBannerV153"]) document.getElementById(id)?.remove();
    try { render(); } catch (error) { console.warn("Spectate render:", error); }
    bar();
  }

  function seatName(seat) {
    const leader = state?.units?.find((u) => u.type === "Leader" && u.owner === seat);
    return leader ? `${leader.name.split(",")[0]} (${seat})` : seat;
  }
  function bar(note) {
    let el = document.getElementById("spBar");
    if (!sp.code) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "spBar"; document.body.appendChild(el); }
    if (note != null) sp.note = note;
    const live = !sp.waiting && !sp.closed && state?.players;
    const what = live
      ? (state.winner ? `${esc(seatName(state.winner))} won` : `Turn ${state.turnNumber} · ${esc(seatName(state.activePlayer))} to play`)
      : esc(sp.note || "");
    el.innerHTML = `<span class="sp-eye">👁</span><b>Watching room ${esc(sp.code)}</b><span>${what}</span>${sp.count > 1 ? `<small>${sp.count} watching</small>` : ""}<button type="button" data-sp-leave>Stop watching</button>`;
  }
  function leave() {
    sp.closed = true;
    try { sp.socket?.send(JSON.stringify({ type: "STOP_SPECTATING" })); } catch {}
    try { sp.socket?.close(); } catch {}
    const u = new URL(location.href);
    u.searchParams.delete("watch");
    location.replace(u.toString());
  }

  // Nothing on the board or in the hand reacts to a spectator. The top bar, settings,
  // glossary, replay and card zoom stay usable.
  const ALLOWED = "#spBar, #stDialog, #rpScreen, #vicScreen .vic-replay, #actionFeed, #bfSide, .st-open, #fullscreenBtn, #referenceRailV074, #cgPileModal";
  for (const type of ["click", "pointerdown", "mousedown", "dblclick", "contextmenu"]) {
    document.addEventListener(type, (e) => {
      if (!window.CornSpectating || sp.closed && !sp.code) return;
      const t = e.target;
      if (t.closest?.("[data-sp-leave]")) { if (type === "click") leave(); return; }
      if (t.closest?.(ALLOWED)) return;
      if (t.closest?.("#boardSvg, #hand, #cg80ActionDock, #boardActionDockV084, .action-dock, #endTurnBtn, button, select, input")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }
  if (typeof endTurn === "function" && !endTurn.__spectate) {
    const prev = endTurn;
    endTurn = function () { if (window.CornSpectating) return; return prev.apply(this, arguments); };
    endTurn.__spectate = true;
  }

  // For players: how many people are watching their room.
  function count(n) {
    let el = document.getElementById("spCount");
    if (!n) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "spCount"; document.body.appendChild(el); }
    el.textContent = `👁 ${n} watching`;
    el.title = "Spectators see the board and the log, but no one's hand.";
  }

  // A "Watch" button next to Join Room.
  function addButton() {
    const join = document.getElementById("v111JoinRoomBtn");
    if (!join || document.getElementById("spWatchBtn")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.id = "spWatchBtn";
    b.textContent = "Watch";
    b.title = "Watch this room's match without playing";
    b.addEventListener("click", () => watch(document.getElementById("v111RoomCodeInput")?.value));
    join.after(b);
  }
  addButton();
  setTimeout(addButton, 1500);
  const param = new URLSearchParams(location.search).get("watch");
  if (param) setTimeout(() => watch(param), 700);

  const style = document.createElement("style");
  style.textContent = `
    #spBar { position: fixed; top: 6px; left: 50%; transform: translateX(-50%); z-index: 9950; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
      max-width: calc(100vw - 20px); box-sizing: border-box; padding: 7px 10px 7px 14px; border-radius: 14px; background: rgb(22,16,8); border: 1px solid #c99a3a;
      color: #f3e7c9; font: 13px/1.3 system-ui, sans-serif; box-shadow: 0 6px 20px rgba(0,0,0,.55); }
    #spBar b { color: #f6d77a; } #spBar small { opacity: .7; } #spBar .sp-eye { font-size: 16px; }
    @media (max-width: 620px) { #spBar { top: auto; bottom: 8px; gap: 4px 8px; font-size: 12px; } }
    #spBar button { all: unset; cursor: pointer; padding: 4px 12px; border-radius: 999px; font-weight: 700; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
    body.spectating-v167 #hand, body.spectating-v167 #cg80ActionDock, body.spectating-v167 #boardActionDockV084, body.spectating-v167 #abilityAimBannerV153, body.spectating-v167 #cg80HandDock, body.spectating-v167 #endTurnBtn, body.spectating-v167 #opEmotes, body.spectating-v167 #stTimer,
    body.spectating-v167 #v111TopStatus, body.spectating-v167 #lbTurnCall, body.spectating-v167 #vicScreen .vic-actions button:not(.vic-replay) { display: none !important; }
    body.spectating-v167 #boardSvg { cursor: default; }
    #spCount { position: fixed; right: 12px; bottom: 12px; z-index: 70; padding: 4px 10px; border-radius: 999px; background: rgba(22,16,8,.9); border: 1px solid rgba(214,172,84,.6); color: #f3e7c9; font: 600 12px system-ui, sans-serif; }
    #spWatchBtn { margin-left: 6px; }
  `;
  document.head.appendChild(style);
  window.CornSpectate = { watch, leave, count, get session() { return { ...sp }; } };
})();
