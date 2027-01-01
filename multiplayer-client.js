(function () {
  "use strict";

  const ACTION_PROTOCOL = "corn-game-action-v0.111";
  const SNAPSHOT_PROTOCOL = "corn-game-snapshot-v0.111";
  const SESSION_KEY = "corn-game-v0.111-room-session";
  const CLIENT_KEY = "corn-game-v0.111-client-id";
  const SERVER_KEY = "corn-game-v0.111-server-url";
  // v0.149.3: Resync in the turn box and card links in the Action Feed work off-turn too.
  const ONLINE_CONTROL_SELECTOR = "#v111SetupOnline, #v111OnlinePanel, #v111TopStatus, #firstPlayOverlay, #v112SkipTurnFloat, #boardOverlayBar, #boardOverlayLayers, #bfSide .bs-resync, #bfSide .bs-export, #actionFeed .af-card, #vicScreen, #seriesPanelV157, #sideboardV157, #closeRoomBtn, #handPinBtn, #smControls, #fullscreenBtn, #stDialog.ipad-full, #stDialog.save-move, #bfRailToggle, #referenceRailV074, #cgRotatePrompt, #hand .pile-slot, #cgPileModal, #backToRoomBtn, #xPickV180, #cardOptionsV156, .mp-hand-mana, #mpForecastPop, #hrOverlay";
  const DEV_CONTROL_SELECTOR = [
    "#drawBtn",
    "#addManaBtn",
    "#resetBtn",
    "#randomTerrainBtn",
    "#rerollTerrainSeedBtn",
    "#resetRandomTerrainBtn",
    "#restoreStarterTerrainBtn",
    "#setupBtn",
    "#setupP1DeckUpload",
    "#setupP2DeckUpload",
    "#setupP1DeckClearUpload",
    "#setupP2DeckClearUpload",
    "#v111ExportSnapshotBtn",
    "#v111ImportSnapshotInput",
    "#ccAddHandBtn",
    "#loadLocalDbBtn",
    "#importDbInput",
    "#enableBotNowV073",
    "#kickBotNowV073",
    "#pauseBotV073"
  ].join(", ");
  const SETUP_CONFIG_IDS = [
    "setupP1Faction",
    "setupP1Leader",
    "setupP1Deck",
    "setupP2Faction",
    "setupP2Leader",
    "setupP2Deck",
    "setupP3Faction",
    "setupP3Leader",
    "setupP3Deck",
    "setupP4Faction",
    "setupP4Leader",
    "setupP4Deck",
    "setupP5Faction",
    "setupP5Leader",
    "setupP5Deck",
    "setupP6Faction",
    "setupP6Leader",
    "setupP6Deck",
    "setupTerrainPreset",
    "setupTerrainSeed",
    "setupIncludeFlood",
    "setupNewTiles",
    "setupHandSize",
    "setupStartingMana",
    "setupDrawPerTurn",
    "setupRerollSeedBtn"
  ];

  const ALL_SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
  const SKIP_AFTER_MS = 90000; // v0.145: was 25 s; a phone screen lock was enough to lose a turn

  const online = {
    socket: null,
    socketGeneration: 0,
    connected: false,
    connecting: false,
    active: false,
    intentionalClose: false,
    roomCode: "",
    assignedPlayer: "",
    clientId: "",
    revision: 0,
    roomStarted: false,
    peerConnected: false,
    seatCount: 2,
    botSeats: [],
    seatStatus: {},
    seatDisconnectedAt: {},
    allSeatsReady: false,
    pendingCommand: null,
    pendingAction: null,
    canonicalSnapshot: null,
    applyingRemote: false,
    actionSequence: 0,
    reconnectAttempt: 0,
    reconnectTimer: null,
    privacyObserver: null,
    privacyRefreshQueued: false,
    notice: "",
    noticeState: "offline",
    lastServerMessageAt: 0
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function safeClone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function makeClientId() {
    const stored = sessionStorage.getItem(CLIENT_KEY);
    if (stored) return stored;
    const random = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    const id = "browser-" + random;
    sessionStorage.setItem(CLIENT_KEY, id);
    return id;
  }

  function defaultServerUrl() {
    const saved = localStorage.getItem(SERVER_KEY);
    if (saved) return saved;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return protocol + "//" + window.location.host + "/ws";
  }

  function normalizeServerUrl(raw) {
    let value = String(raw || "").trim();
    if (!value) value = defaultServerUrl();
    if (!/^[a-z]+:\/\//i.test(value)) value = "ws://" + value;
    const url = new URL(value, window.location.href);
    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";
    if (url.protocol !== "ws:" && url.protocol !== "wss:") throw new Error("Server URL must use ws:// or wss://.");
    if (!url.pathname || url.pathname === "/") url.pathname = "/ws";
    return url.toString();
  }

  function normalizeRoomCode(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 4);
  }

  function captureInteraction() {
    return {
      selectedUnitId: typeof selectedUnitId === "undefined" ? null : selectedUnitId,
      selectedCardIndex: typeof selectedCardIndex === "undefined" ? null : selectedCardIndex,
      selectedSpellSourceId: typeof selectedSpellSourceId === "undefined" ? null : selectedSpellSourceId,
      spellProgress: typeof spellProgress === "undefined" ? null : safeClone(spellProgress),
      mode: typeof mode === "undefined" ? "unit" : mode,
      legalCache: typeof legalCache === "undefined" ? null : safeClone(legalCache)
    };
  }

  // v0.181.1: the visible log is just the last 120 lines of fullLog, so it isn't sent; the
  // receiver rebuilds it. It was half of every move once a match got going.
  const VISIBLE_LOG = 120;
  function wireState(source) {
    if (!source || typeof source !== "object") return source;
    const out = { ...source };
    if (Array.isArray(out.fullLog)) delete out.log;
    return out;
  }
  function buildSnapshot(reason) {
    return {
      protocol: SNAPSHOT_PROTOCOL,
      version: "v0.111",
      reason: reason || "state-change",
      createdAt: new Date().toISOString(),
      revision: online.revision,
      state: safeClone(wireState(state)),
      interaction: captureInteraction()
    };
  }

  function validateSnapshot(snapshot) {
    if (!snapshot || snapshot.protocol !== SNAPSHOT_PROTOCOL) throw new Error("Unsupported multiplayer snapshot.");
    const next = snapshot.state;
    if (!next || typeof next !== "object") throw new Error("Snapshot is missing game state.");
    if (!next.players || !next.players.P1 || !next.players.P2) throw new Error("Snapshot is missing both players.");
    if (!ALL_SEATS.includes(next.activePlayer) || !next.players[next.activePlayer]) throw new Error("Snapshot has an invalid active player.");
    if (!Number.isInteger(next.turnNumber) || next.turnNumber < 1) throw new Error("Snapshot has an invalid turn number.");
    if (!Array.isArray(next.units) || !Array.isArray(next.buildings)) throw new Error("Snapshot has invalid board pieces.");
    if (!next.terrain || typeof next.terrain !== "object") throw new Error("Snapshot is missing terrain.");
    return true;
  }

  // v0.146: a burst of updates (a bot's turn in a 4-player room sends one per
  // step) redraws once per screen frame instead of once per update.
  let renderQueued = false;
  function renderSoon() {
    if (renderQueued) return;
    renderQueued = true;
    const run = function () { renderQueued = false; render(); };
    if (document.hidden || typeof window.requestAnimationFrame !== "function") window.setTimeout(run, 0);
    else window.requestAnimationFrame(run);
  }

  function applySnapshot(snapshot, reason) {
    validateSnapshot(snapshot);
    online.applyingRemote = true;
    try {
      state = safeClone(snapshot.state);
      if (!state.floodBaseTerrain) state.floodBaseTerrain = {};
      if (!state.reactiveMemory) state.reactiveMemory = {};
      if (!state.log && Array.isArray(state.fullLog)) state.log = state.fullLog.slice(-VISIBLE_LOG);
      if (!state.log) state.log = [];
      if (!state.fullLog) state.fullLog = safeClone(state.log);
      if (state.matchSetup && typeof v025CurrentMatchConfig !== "undefined") {
        v025CurrentMatchConfig = safeClone(state.matchSetup);
      }

      const interaction = snapshot.interaction || {};
      selectedUnitId = interaction.selectedUnitId || null;
      selectedCardIndex = Number.isInteger(interaction.selectedCardIndex) ? interaction.selectedCardIndex : null;
      selectedSpellSourceId = interaction.selectedSpellSourceId || null;
      spellProgress = interaction.spellProgress ? safeClone(interaction.spellProgress) : null;
      mode = interaction.mode || "unit";
      legalCache = interaction.legalCache ? safeClone(interaction.legalCache) : emptyLegalCache();

      configureOnlineBots();
      if (state.matchSetup && typeof showSetupScreen === "function") showSetupScreen(false);
      renderSoon();
      setMessage(reason || "Online room synchronized.");
    } finally {
      online.applyingRemote = false;
    }
  }

  function stateSignature() {
    try {
      return JSON.stringify(wireState(state));
    } catch (error) {
      console.warn("Unable to compare online state", error);
      return "";
    }
  }

  function snapshotStateSignature(snapshot) {
    try {
      return JSON.stringify(snapshot && snapshot.state);
    } catch {
      return "";
    }
  }

  function socketIsOpen() {
    return !!online.socket && online.socket.readyState === WebSocket.OPEN;
  }

  function send(message) {
    if (!socketIsOpen()) throw new Error("The multiplayer server is not connected.");
    // v0.150.5: the server turns away other versions when creating or joining a room.
    if (message && (message.type === "CREATE_ROOM" || message.type === "JOIN_ROOM")) {
      message = { ...message, version: window.CORN_GAME_VERSION || null };
    }
    online.socket.send(JSON.stringify(message));
  }

  function reloadToLatest() {
    const url = new URL(window.location.href);
    url.searchParams.set("v", String(Date.now()));
    window.location.replace(url.toString());
  }

  // v0.150.5: end the game and close the room for every player.
  function closeRoom() {
    if (!online.active || !online.roomCode) return;
    // v0.180: in a co-op Harvest Run the run lives in the room, so closing it ends the run.
    const coopRun = !!(window.CornHarvestRun && window.CornHarvestRun.run && window.CornHarvestRun.run.coop);
    const ok = window.confirm(coopRun
      ? "End this co-op Harvest Run and close room " + online.roomCode + "?\n\nThe run ends for both of you and you go back to the main menu."
      : "End this game and close room " + online.roomCode + " for everyone?\n\nEvery player is sent back to local play, and the room can't be rejoined.");
    if (!ok) return;
    if (socketIsOpen()) {
      try { send({ type: "CLOSE_ROOM", roomCode: online.roomCode, clientId: online.clientId }); return; } catch {}
    }
    // Not connected: just leave on this screen.
    leaveRoom();
  }

  // v0.158.12: when the match is over, the host brings every player back to this room's
  // lobby (same code, same seats) for the next match. In the lobby the host can also
  // change the number of seats and which are bots.
  function matchOver() {
    return online.active && online.roomStarted && !!(state && state.winner);
  }
  function resetLobby(options) {
    if (!online.active || !online.roomCode || online.assignedPlayer !== "P1") return false;
    if (!socketIsOpen()) { setNotice("Not connected to the room. Reconnect first.", "error"); return false; }
    const message = { type: "RESET_LOBBY", roomCode: online.roomCode, clientId: online.clientId };
    if (options && Number.isInteger(options.seatCount)) message.seatCount = options.seatCount;
    if (options && Array.isArray(options.botSeats)) message.botSeats = options.botSeats;
    if (options && options.rematch) message.rematch = true;
    try { send(message); return true; } catch (error) { setNotice(error.message || "Couldn't reach the room.", "error"); return false; }
  }
  function backToRoom() {
    if (!matchOver()) return;
    resetLobby(null);
  }
  // v0.165: Rematch = back to the room, then the host starts again with the same players,
  // Leaders and decks as soon as every seat is back and ready.
  function rematch() {
    if (!matchOver() || online.assignedPlayer !== "P1") return;
    online.rematchPending = true;
    if (!resetLobby({ rematch: true })) online.rematchPending = false;
  }
  function startRematchWhenReady(triesLeft) {
    if (!online.active || online.roomStarted || online.assignedPlayer !== "P1") { online.rematchPending = false; return; }
    if (online.allSeatsReady && online.connected && !online.pendingAction) {
      online.rematchPending = false;
      const start = byId("setupStartBtn");
      if (start) start.click();
      return;
    }
    if (triesLeft <= 0) {
      online.rematchPending = false;
      setNotice("Rematch: not every player is back yet. Start the match when they are.", "connected");
      return;
    }
    setTimeout(function () { startRematchWhenReady(triesLeft - 1); }, 500);
  }
  function handleLobbyReset(message) {
    online.pendingAction = null;
    online.queuedCommit = null;
    online.canonicalSnapshot = null;
    online.roomStarted = false;
    document.getElementById("vicScreen")?.remove();
    handleRoomAssignment(message);
    online.notice = online.assignedPlayer === "P1"
      ? (online.rematchPending ? "Rematch: starting as soon as everyone is back in room " + online.roomCode + "." : "Back in room " + online.roomCode + ". Change the players if you like, then start the next match.")
      : message.rematch
        ? (message.by || "The host") + " asked for a rematch: the same match starts again in a moment."
        : (message.by || "The host") + " brought everyone back to room " + online.roomCode + ". Pick your deck; the host starts the next match.";
    online.noticeState = "connected";
    refreshOnlineUi();
    if (online.rematchPending && online.assignedPlayer === "P1") setTimeout(function () { startRematchWhenReady(30); }, 600);
  }
  function decorateVictoryScreen() {
    const vic = document.getElementById("vicScreen");
    if (!vic || !matchOver() || vic.querySelector(".vic-room")) return;
    const series = state && state.seriesV157;
    if (series && series.phase !== "done") return; // a best-of-3 carries on with its own buttons
    const actions = vic.querySelector(".vic-actions");
    if (!actions) return;
    if (online.assignedPlayer === "P1") {
      const again = document.createElement("button");
      again.type = "button";
      again.className = "vic-room vic-rematch-online";
      again.textContent = "Rematch";
      again.title = "Play again in this room with the same players, Leaders and decks.";
      again.addEventListener("click", rematch);
      actions.prepend(again);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "vic-room ghost";
      button.textContent = "Back to room " + online.roomCode;
      button.title = "Bring every player back to this room for another match. You can change the number of players there.";
      button.addEventListener("click", backToRoom);
      again.after(button);
    } else {
      const note = document.createElement("span");
      note.className = "vic-room";
      note.style.cssText = "align-self:center;font:600 13px system-ui,sans-serif;color:#f6ecd2";
      note.textContent = "The host can bring everyone back to the room for another match.";
      actions.append(note);
    }
  }
  const watchVictory = function () { new MutationObserver(decorateVictoryScreen).observe(document.body, { childList: true }); };
  if (document.body) watchVictory(); else document.addEventListener("DOMContentLoaded", watchVictory);

  // Tucked at the bottom of the Command Rail's Turn Actions, online only.
  function ensureCloseRoomButton() {
    const section = document.getElementById("turnActionsRailV074");
    let button = document.getElementById("closeRoomBtn");
    if (!section) return;
    if (!button) {
      button = document.createElement("button");
      button.id = "closeRoomBtn";
      button.type = "button";
      button.className = "close-room-btn";
      button.title = "End this game and close the online room for every player.";
      button.addEventListener("click", closeRoom);
      const style = document.createElement("style");
      style.textContent = ".close-room-btn{display:block;width:calc(100% - 16px);margin:10px 8px 6px;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,107,107,.55);background:rgba(120,20,20,.35);color:#ffc9c9;font:600 12px system-ui,sans-serif;cursor:pointer}.close-room-btn:hover{background:rgba(160,30,30,.55)}body:not(.v111-online-active) .close-room-btn{display:none}";
      document.head.appendChild(style);
    }
    if (button.parentNode !== section) section.appendChild(button);
    button.textContent = online.roomStarted ? "End game & close room " + online.roomCode : "Close room " + online.roomCode;
    let back = document.getElementById("backToRoomBtn");
    if (!back) {
      back = document.createElement("button");
      back.id = "backToRoomBtn";
      back.type = "button";
      back.className = "close-room-btn back-room-btn";
      back.style.cssText = "border-color:rgba(233,196,106,.7);background:rgba(90,70,20,.45);color:#f6e2a8";
      back.title = "Bring every player back to this room for another match.";
      back.addEventListener("click", backToRoom);
    }
    if (back.parentNode !== section) section.insertBefore(back, button);
    back.textContent = "Back to room " + online.roomCode;
    back.hidden = !(matchOver() && online.assignedPlayer === "P1");
  }

  function onRoomClosed(message) {
    const code = online.roomCode || message.roomCode;
    const mine = message.by && message.by === online.assignedPlayer;
    online.roomCode = ""; // nothing left on the server to leave
    leaveRoom();
    // v0.180: let other parts of the game react (a co-op Harvest Run ends and goes to the menu).
    try { window.dispatchEvent(new CustomEvent("corn:room-closed", { detail: { code: code, by: message.by, mine: mine } })); } catch (e) {}
    setNotice((mine ? "You closed room " : message.by + " closed room ") + code + ". The game has ended; local play is ready.", "offline");
    if (!mine) window.alert?.(message.by + " ended the game and closed room " + code + ".");
  }

  function nextActionId() {
    online.actionSequence += 1;
    const random = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    return "action-" + random + "-" + String(online.actionSequence).padStart(4, "0");
  }

  function commitState(reason, priorActivePlayer, options) {
    const { skipDisconnectedPlayer, botPlayer } = options || {};
    if (!online.active || online.applyingRemote) return;
    if (!socketIsOpen()) {
      restoreCanonical("Connection lost before the action could be synchronized.");
      return;
    }
    if (online.pendingAction) {
      // v0.180.4: a move made while the last one is still on its way to the server waits its turn
      // and goes as soon as that one is confirmed (it used to be undone, and board clicks were
      // blocked until the server answered: playtest "lag on unit selection and move").
      online.queuedCommit = { reason: reason, priorActivePlayer: priorActivePlayer, options: options };
      return;
    }
    const initialHostCommit = !online.roomStarted
      && online.revision === 0
      && online.assignedPlayer === "P1"
      && !!state?.matchSetup;
    const hostBotTurn = online.assignedPlayer === "P1" && botPlayer === priorActivePlayer && online.botSeats.includes(botPlayer);
    if (!initialHostCommit && !skipDisconnectedPlayer && !hostBotTurn && priorActivePlayer !== online.assignedPlayer) {
      restoreCanonical("It is not your turn.");
      return;
    }

    const snapshot = buildSnapshot(reason);
    const actionId = nextActionId();
    const action = {
      protocol: ACTION_PROTOCOL,
      actionId: actionId,
      type: "STATE_COMMIT",
      player: online.assignedPlayer,
      turnNumber: state.turnNumber,
      createdAt: new Date().toISOString(),
      payload: {
        reason: reason,
        snapshot: snapshot
      }
    };
    if (skipDisconnectedPlayer) action.skipDisconnectedPlayer = skipDisconnectedPlayer;
    if (hostBotTurn) action.botPlayer = botPlayer;
    online.pendingAction = {
      actionId: actionId,
      baseRevision: online.revision,
      localSignature: snapshotStateSignature(snapshot)
    };
    send({
      type: "ACTION_REQUEST",
      roomCode: online.roomCode,
      baseRevision: online.revision,
      action: action
    });
    online.notice = "Synchronizing " + humanizeReason(reason) + "…";
    online.noticeState = "connecting";
    refreshOnlineUi();
  }

  function restoreCanonical(message) {
    online.pendingAction = null;
    online.queuedCommit = null;
    if (online.canonicalSnapshot) {
      try {
        applySnapshot(online.canonicalSnapshot, message || "Restored the server state.");
      } catch (error) {
        console.error(error);
      }
    }
    online.notice = message || "The action was not accepted.";
    online.noticeState = "error";
    refreshOnlineUi();
  }

  function humanizeReason(value) {
    return String(value || "action").replace(/^v111-/, "").replace(/[-_]+/g, " ").trim();
  }

  function dismissFirstPlayOverlay() {
    sessionStorage.setItem("cornGameV052FirstPlayDismissed", "1");
    byId("firstPlayOverlay")?.remove();
  }

  function isOnlineControl(target) {
    return !!(target && target.closest && target.closest(ONLINE_CONTROL_SELECTOR));
  }

  function isBroadGameInput(target) {
    if (!target || !target.closest) return false;
    return !!target.closest("#boardSvg, #hand, button, input[type='file']");
  }

  function shouldBlockInput(target) {
    if (!online.active || isOnlineControl(target)) return false;
    // Inspecting your own cards off-turn changes nothing (see installHandLock).
    if (target.closest && target.closest("#hand.v126-hand-off-turn [data-v126-index]")) return false;
    if (target.closest && target.closest(DEV_CONTROL_SELECTOR)) return true;
    if (target.closest && target.closest("#setupStartBtn")) {
      return online.roomStarted || online.assignedPlayer !== "P1" || !online.allSeatsReady || !!online.pendingAction || !online.connected;
    }
    if (target.closest && target.closest("#setupScreen") && !online.roomStarted) {
      // v0.145: your own seat's column (Faction, Leader, deck, Leader portraits)
      // is yours to pick; another human player's column is theirs.
      const column = target.closest("fieldset");
      const seatOf = column && ALL_SEATS.find(function (seat) { return column.querySelector("#setup" + seat + "Faction"); });
      if (seatOf) {
        if (seatOf === online.assignedPlayer) return false;
        if (online.assignedPlayer === "P1" && online.botSeats.includes(seatOf)) return false;
        return true;
      }
      return online.assignedPlayer !== "P1";
    }
    if (!isBroadGameInput(target)) return false;
    if (!online.connected) return true;
    if (!online.roomStarted) return true;
    if (state && state.activePlayer !== online.assignedPlayer) return true;
    return false;
  }

  function observePotentialMutation(event) {
    if (!online.active || online.applyingRemote || online.suppressAutoCommit || isOnlineControl(event.target)) return;
    if (shouldBlockInput(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      // v0.158.9: off-turn, a click on the board still inspects the Unit there (the game's own
      // click would select or move the active player's pieces, so it stays blocked).
      if (event.type === "click" && window.CornBoardSide && typeof window.CornBoardSide.inspectFromEvent === "function" &&
          window.CornBoardSide.inspectFromEvent(event)) return;
      const dev = event.target.closest && event.target.closest(DEV_CONTROL_SELECTOR);
      online.notice = dev
        ? "Developer state controls are disabled during online matches."
        : online.pendingAction
          ? "Waiting for the server to accept the previous action."
          : "Waiting for " + (state && state.activePlayer ? state.activePlayer : "the other player") + ".";
      online.noticeState = dev ? "error" : "connecting";
      refreshOnlineUi();
      return;
    }

    const before = stateSignature();
    const priorActivePlayer = state && state.activePlayer;
    const reason = event.target && event.target.id
      ? event.target.id
      : event.target && event.target.closest && event.target.closest("button")
        ? event.target.closest("button").id || "game-action"
        : "board-action";
    window.setTimeout(function () {
      if (!online.active || online.applyingRemote) return;
      const after = stateSignature();
      if (before && after && before !== after) commitState(reason, priorActivePlayer);
    }, 0);
  }

  function resetBotController(enabled) {
    if (typeof v058BotState === "undefined") return;
    v058BotState.takeover = !enabled;
    v058BotState.paused = !enabled;
    v058BotState.stepCount = 0;
    if (v058BotState.timer) window.clearTimeout(v058BotState.timer);
    v058BotState.timer = null;
  }

  function configureOnlineBots() {
    const checkbox = byId("setupBotOpponent");
    if (checkbox) {
      checkbox.checked = false;
      checkbox.disabled = online.active;
    }
    const modeInput = byId("setupOpponentMode");
    if (modeInput) modeInput.value = "local";
    resetBotController(online.assignedPlayer === "P1" && online.botSeats.length > 0);
    if (state?.matchSetup) {
      state.matchSetup.opponentMode = "local";
      state.matchSetup.botControls = null;
      state.matchSetup.botProfile = online.roomStarted && online.botSeats.length ? "Playtest Bot Alpha" : null;
      if (online.roomStarted && online.seatCount > 2) state.matchSetup.botSeats = [...online.botSeats];
    }
  }

  function canRunBotTurn() {
    const player = state?.activePlayer;
    return online.active && online.roomStarted && online.connected && !online.applyingRemote &&
      online.assignedPlayer === "P1" && !online.pendingAction && !state?.winner &&
      online.botSeats.includes(player) && online.canonicalSnapshot?.state.activePlayer === player;
  }

  function scheduleOnlineBot() {
    if (canRunBotTurn()) v058MaybeScheduleBot("online bot turn");
  }

  function wrapBotStep() {
    const previousStep = v058RunBotStep;
    v058RunBotStep = function () {
      if (!online.active) return previousStep();
      if (!canRunBotTurn()) {
        v058BotState.timer = null;
        return;
      }
      const botPlayer = state.activePlayer;
      const before = stateSignature();
      previousStep();
      if (stateSignature() !== before) commitState(botPlayer + " bot move", botPlayer, { botPlayer });
    };
  }

  function setNotice(message, stateName) {
    online.notice = message;
    online.noticeState = stateName || "connected";
    refreshOnlineUi();
  }

  function saveRoomSession() {
    if (!online.roomCode) return;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      roomCode: online.roomCode,
      serverUrl: byId("v111ServerUrl") ? byId("v111ServerUrl").value : defaultServerUrl(),
      clientId: online.clientId
    }));
  }

  function clearRoomSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function updateInviteUrl() {
    const url = new URL(window.location.href);
    if (online.roomCode) {
      url.searchParams.set("room", online.roomCode);
      const serverInput = byId("v111ServerUrl");
      if (serverInput && normalizeServerUrl(serverInput.value) !== normalizeServerUrl(defaultServerUrl())) {
        url.searchParams.set("server", serverInput.value);
      } else {
        url.searchParams.delete("server");
      }
    } else {
      url.searchParams.delete("room");
      url.searchParams.delete("server");
    }
    window.history.replaceState({}, "", url);
  }

  function handleRoomAssignment(message) {
    online.active = true;
    online.connected = true;
    online.connecting = false;
    online.roomCode = normalizeRoomCode(message.roomCode);
    online.assignedPlayer = message.assignedPlayer;
    online.revision = Number.isInteger(message.revision) ? message.revision : 0;
    online.roomStarted = !!message.snapshot;
    online.peerConnected = !!message.peerConnected || online.assignedPlayer !== "P1";
    online.seatCount = Number.isInteger(message.seatCount) ? message.seatCount : 2;
    online.botSeats = Array.isArray(message.botSeats)
      ? ALL_SEATS.slice(1, online.seatCount).filter(seat => message.botSeats.includes(seat))
      : [];
    lockSeatCount(online.seatCount);
    online.reconnectAttempt = 0;
    online.restoreTried = false;
    online.pendingAction = null;
    online.queuedCommit = null;
    online.noticeState = "connected";
    online.notice = online.botSeats.length === online.seatCount - 1
      ? "Room " + online.roomCode + " is ready with " + online.botSeats.length + " bots."
      : online.assignedPlayer === "P1"
      ? (online.peerConnected
        ? "Room " + online.roomCode + ": players are joining. Configure and start the match when everyone is in."
        : "Room " + online.roomCode + " created for " + online.seatCount + " players. Share the code.")
      : "Joined room " + online.roomCode + " as " + online.assignedPlayer + ". Waiting for the host to start.";
    configureOnlineBots();
    dismissFirstPlayOverlay();
    saveRoomSession();
    updateInviteUrl();
    if (message.snapshot) {
      online.canonicalSnapshot = safeClone(message.snapshot);
      applySnapshot(message.snapshot, "Rejoined room " + online.roomCode + ".");
      online.notice = (message.reconnected ? "Rejoined" : "Joined") + " room " + online.roomCode +
        " as " + online.assignedPlayer + ". Match synchronized at revision " + online.revision + ".";
      if (message.restored) {
        online.notice = Array.isArray(message.restoring) && message.restoring.length
          ? "The server restarted; room " + online.roomCode + " restored. Waiting for " + message.restoring.join(", ") + " to reconnect before play continues."
          : "The server restarted; room " + online.roomCode + " restored. Play on.";
      }
      online.noticeState = "connected";
    } else if (message.restored) {
      // v0.149.9: a lobby reopened after a restart: keep this screen's picks as they are.
      online.notice = "The server restarted; lobby " + online.roomCode + " reopened. Players rejoin automatically.";
    } else if (online.assignedPlayer === "P1" && typeof showNewMatchSetup === "function") {
      showNewMatchSetup();
    } else if (typeof showSetupScreen === "function") {
      showSetupScreen(true);
    }
    refreshOnlineUi();
    scheduleOnlineBot();
  }

  function handleStateUpdate(message) {
    validateSnapshot(message.snapshot);
    online.roomStarted = true;
    online.revision = Number.isInteger(message.revision) ? message.revision : online.revision;
    online.canonicalSnapshot = safeClone(message.snapshot);
    const isOwnAck = !!online.pendingAction && message.actionId === online.pendingAction.actionId;
    if (isOwnAck) {
      // The server hides other players' cards (and may reshuffle a fresh deal),
      // so its copy can differ from what was sent: keep the local state only if
      // it is exactly what the server stored for this seat.
      const serverSignature = snapshotStateSignature(message.snapshot);
      const queued = online.queuedCommit;
      online.queuedCommit = null;
      const sentMatches = serverSignature === online.pendingAction.localSignature;
      online.pendingAction = null;
      online.queuedCommit = null;
      if (queued && sentMatches) {
        // The server stored what was sent; the moves made since then go next.
        online.notice = "Action synchronized. Revision " + online.revision + ".";
        commitState(queued.reason, queued.priorActivePlayer, queued.options);
        return;
      }
      // Already drawn when the move was made; only redraw if the server's copy differs.
      if (stateSignature() !== serverSignature) applySnapshot(message.snapshot, "Server state reconciled.");
      online.notice = "Action synchronized. Revision " + online.revision + ".";
    } else {
      online.pendingAction = null;
      online.queuedCommit = null;
      applySnapshot(message.snapshot, "Opponent action received. Revision " + online.revision + ".");
      online.notice = "Room synchronized. Revision " + online.revision + ".";
    }
    online.noticeState = "connected";
    refreshOnlineUi();
    scheduleOnlineBot();
  }

  function handleServerMessage(event) {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      setNotice("The server sent an unreadable message.", "error");
      return;
    }
    online.lastServerMessageAt = Date.now();

    switch (message.type) {
      case "ROOM_CLOSED":
        onRoomClosed(message);
        return;
      case "ROOM_CREATED":
      case "ROOM_JOINED":
        handleRoomAssignment(message);
        break;
      case "LOBBY_RESET":
        handleLobbyReset(message);
        break;
      case "SPECTATORS":
        if (window.CornSpectate && typeof window.CornSpectate.count === "function") window.CornSpectate.count(message.count);
        break;
      case "EMOTE":
        if (window.CornOpponents && typeof window.CornOpponents.receiveEmote === "function") window.CornOpponents.receiveEmote(message.player, message.emote);
        break;
      case "ROOM_STATUS":
        if (typeof message.peerConnected === "boolean") online.peerConnected = message.peerConnected;
        if (Array.isArray(message.connectedPlayers)) {
          online.peerConnected = message.connectedPlayers.some(function (player) {
            return player !== online.assignedPlayer;
          });
        }
        if (message.players && online.assignedPlayer) {
          updateSeatStatus(message.players, message.seatCount);
        }
        if (window.CornOnlineLobby) window.CornOnlineLobby.onStatus(message);
        refreshOnlineUi();
        break;
      case "PEER_JOINED":
        online.peerConnected = true;
        setNotice(
          "Room " + online.roomCode + ": " + (message.player || "another player") + " connected." +
          (state && state.matchSetup ? " Match synchronized." : " The host can start the match."),
          "connected"
        );
        break;
      case "PEER_DISCONNECTED":
        if (online.seatCount <= 2) online.peerConnected = false;
        setNotice("Room " + online.roomCode + ": " + (message.player || "a player") + " disconnected. Their seat is reserved for reconnect.", "connecting");
        break;
      case "STATE_UPDATE":
        handleStateUpdate(message);
        break;
      case "ACTION_ACCEPTED":
        if (message.snapshot) handleStateUpdate({
          snapshot: message.snapshot,
          revision: message.revision,
          actionId: message.actionId
        });
        break;
      case "ERROR":
        online.connecting = false;
        if (message.code === "VERSION_MISMATCH") {
          setNotice(message.message || "This screen is out of date. Reloading…", "connecting");
          clearRoomSession();
          window.setTimeout(reloadToLatest, 900);
          break;
        }
        if (message.code === "ROOM_CLOSED") {
          online.roomCode = "";
          leaveRoom();
          setNotice("That room was closed. Start or join a new room.", "offline");
          break;
        }
        // v0.149.4: a server restart (a deploy) loses rooms. Mid-match, rebuild
        // the room from this seat's last confirmed copy instead of dropping to
        // local play, which let each screen carry on alone.
        if (message.code === "ROOM_NOT_FOUND" && online.active && online.roomStarted && !online.restoreTried
          && online.canonicalSnapshot && online.revision >= 1 && online.assignedPlayer && socketIsOpen()) {
          online.restoreTried = true;
          online.pendingAction = null;
          online.queuedCommit = null;
          try {
            send({
              type: "RESTORE_ROOM",
              roomCode: online.roomCode,
              clientId: online.clientId,
              seat: online.assignedPlayer,
              seatCount: online.seatCount,
              botSeats: online.botSeats.length ? online.botSeats : null,
              revision: online.revision,
              snapshot: online.canonicalSnapshot
            });
            setNotice("The server restarted. Restoring room " + online.roomCode + " from this screen's copy…", "connecting");
            break;
          } catch (error) { /* fall through to the normal error path */ }
        }
        // v0.149.9: same for a lobby that hadn't started: get this seat back in the same room code.
        if (message.code === "ROOM_NOT_FOUND" && online.active && !online.roomStarted && !online.restoreTried
          && online.assignedPlayer && online.roomCode && socketIsOpen()) {
          online.restoreTried = true;
          try {
            send({
              type: "RESTORE_ROOM",
              roomCode: online.roomCode,
              clientId: online.clientId,
              seat: online.assignedPlayer,
              seatCount: online.seatCount,
              botSeats: online.botSeats?.length ? online.botSeats : null,
              revision: 0,
              snapshot: null
            });
            setNotice("The server restarted. Reopening lobby " + online.roomCode + "…", "connecting");
            break;
          } catch (error) { /* fall through */ }
        }
        if (message.code === "ROOM_RESTORING") {
          if (online.pendingAction) restoreCanonical(message.message);
          else setNotice(message.message, "connecting");
          break;
        }
        if (online.pendingAction) restoreCanonical(message.message || "The server rejected that action.");
        else setNotice(message.message || "The multiplayer server returned an error.", "error");
        if (["ROOM_NOT_FOUND", "ROOM_FULL", "INVALID_CLIENT", "INVALID_CLIENT_ID", "SEAT_TAKEN", "INVALID_SNAPSHOT", "INVALID_SEAT"].includes(message.code)) {
          if (online.roomStarted) {
            setNotice("Lost the online room (" + (message.message || message.code) + "). This screen is now offline: moves here no longer reach the other player. Export the match log, or start a new room.", "error");
            window.alert?.("The online room was lost (" + (message.message || message.code) + ").\n\nThis screen is now offline: moves made here will not reach the other player.");
          }
          online.active = false;
          online.connected = false;
          clearRoomSession();
        }
        break;
      case "RUN_MSG":
        // v0.169 co-op Harvest Run: messages between the players' run screens.
        if (window.CornHarvestRun && typeof window.CornHarvestRun.onCoopMessage === "function") {
          try { window.CornHarvestRun.onCoopMessage(message.player, message.msg); } catch (error) { console.error("Co-op run message failed", error); }
        }
        break;
      case "PONG":
        break;
      default:
        console.debug("Unhandled multiplayer message", message);
    }
  }

  function scheduleReconnect() {
    if (!online.active || online.intentionalClose || !online.roomCode || online.reconnectTimer) return;
    const delay = Math.min(8000, 600 * Math.pow(2, online.reconnectAttempt));
    online.reconnectAttempt += 1;
    online.reconnectTimer = window.setTimeout(function () {
      online.reconnectTimer = null;
      connect({
        type: "JOIN_ROOM",
        roomCode: online.roomCode,
        clientId: online.clientId
      });
    }, delay);
    setNotice("Connection lost. Reconnecting…", "connecting");
  }

  function connect(command) {
    let serverUrl;
    try {
      serverUrl = normalizeServerUrl(byId("v111ServerUrl") && byId("v111ServerUrl").value);
    } catch (error) {
      setNotice(error.message, "error");
      return;
    }
    localStorage.setItem(SERVER_KEY, serverUrl);
    if (byId("v111ServerUrl")) byId("v111ServerUrl").value = serverUrl;

    online.socketGeneration += 1;
    const generation = online.socketGeneration;
    if (online.socket) {
      try { online.socket.close(); } catch {}
    }
    online.pendingCommand = command;
    online.intentionalClose = false;
    online.connecting = true;
    online.connected = false;
    setNotice("Connecting to the multiplayer server…", "connecting");

    let socket;
    try {
      socket = new WebSocket(serverUrl);
    } catch (error) {
      online.connecting = false;
      setNotice("Could not open the server connection: " + error.message, "error");
      return;
    }
    online.socket = socket;
    socket.addEventListener("open", function () {
      if (generation !== online.socketGeneration) return;
      online.connecting = false;
      online.connected = true;
      try {
        send(online.pendingCommand);
      } catch (error) {
        setNotice(error.message, "error");
      }
      refreshOnlineUi();
    });
    socket.addEventListener("message", function (event) {
      if (generation === online.socketGeneration) handleServerMessage(event);
    });
    socket.addEventListener("error", function () {
      if (generation === online.socketGeneration) setNotice("The multiplayer server connection failed.", "error");
    });
    socket.addEventListener("close", function () {
      if (generation !== online.socketGeneration) return;
      online.connected = false;
      online.connecting = false;
      refreshOnlineUi();
      scheduleReconnect();
    });
  }

  function createRoom(options) {
    // v0.169: co-op Harvest Run opens its own room (3 seats, the enemy bot in P2).
    if (options && Number.isInteger(options.seatCount)) {
      online.clientId = makeClientId();
      online.coop = false;
      const command = { type: "CREATE_ROOM", clientId: online.clientId, seatCount: options.seatCount };
      if (Array.isArray(options.botSeats) && options.botSeats.length) command.botSeats = options.botSeats.slice();
      connect(command);
      return;
    }
    online.clientId = makeClientId();
    const seatSelect = byId("v111RoomSeatCount");
    // v0.168: "Co-op" is a 4-seat room with bots in seats 3 and 4, played as 2 v 2.
    const coop = seatSelect && seatSelect.value === "coop";
    const picked = coop ? 4 : parseInt(seatSelect ? seatSelect.value : "2", 10) || 2;
    const seatCount = [2, 3, 4, 6].includes(picked) ? picked : 2;
    const command = { type: "CREATE_ROOM", clientId: online.clientId };
    online.coop = coop;
    if (window.CornMultiSeat && window.CornMultiSeat.setTeams) window.CornMultiSeat.setTeams(coop);
    if (seatCount > 2) {
      command.seatCount = seatCount;
      const botSeats = coop ? ["P3", "P4"] : [...document.querySelectorAll("#v112OnlineBotSeats input:checked")]
        .map(input => input.value).filter(seat => ALL_SEATS.slice(1, seatCount).includes(seat));
      if (botSeats.length) command.botSeats = botSeats;
    }
    connect(command);
  }

  function joinRoom(roomCode) {
    const code = normalizeRoomCode(typeof roomCode === "string" ? roomCode : byId("v111RoomCodeInput") && byId("v111RoomCodeInput").value);
    if (code.length !== 4) {
      setNotice("Enter the four-letter room code.", "error");
      return;
    }
    if (byId("v111RoomCodeInput")) byId("v111RoomCodeInput").value = code;
    online.clientId = makeClientId();
    connect({ type: "JOIN_ROOM", roomCode: code, clientId: online.clientId });
  }

  // v0.186.4: co-op Harvest Run "Rejoin room": the run saves the room code and this browser's
  // seat id, so a closed tab (which loses sessionStorage) can still take its seat back. If the
  // server restarted and lost the room, the lobby path below reopens it with the same code.
  function rejoinRoom(opts) {
    const code = normalizeRoomCode(opts && opts.roomCode);
    const clientId = opts && opts.clientId;
    if (code.length !== 4 || !clientId) return false;
    if (online.reconnectTimer) window.clearTimeout(online.reconnectTimer);
    online.reconnectTimer = null;
    online.clientId = clientId;
    sessionStorage.setItem(CLIENT_KEY, clientId);
    online.roomCode = code;
    online.active = true;
    online.roomStarted = false;
    online.restoreTried = false;
    if (opts.seat) online.assignedPlayer = opts.seat;
    if (opts.seatCount) online.seatCount = opts.seatCount;
    if (Array.isArray(opts.botSeats)) online.botSeats = opts.botSeats.slice();
    if (byId("v111RoomCodeInput")) byId("v111RoomCodeInput").value = code;
    connect({ type: "JOIN_ROOM", roomCode: code, clientId: clientId });
    return true;
  }

  function leaveRoom() {
    online.intentionalClose = true;
    resetBotController(false);
    if (state?.matchSetup?.botSeats?.length) {
      state.matchSetup.botSeats = [];
      state.matchSetup.botProfile = null;
    }
    if (typeof v025CurrentMatchConfig !== "undefined" && v025CurrentMatchConfig?.botSeats?.length) {
      v025CurrentMatchConfig.botSeats = [];
    }
    if (online.reconnectTimer) window.clearTimeout(online.reconnectTimer);
    online.reconnectTimer = null;
    if (socketIsOpen() && online.roomCode) {
      try { send({ type: "LEAVE_ROOM", roomCode: online.roomCode, clientId: online.clientId }); } catch {}
    }
    online.socketGeneration += 1;
    if (online.socket) {
      try { online.socket.close(); } catch {}
    }
    online.socket = null;
    online.connected = false;
    online.connecting = false;
    online.active = false;
    online.roomCode = "";
    online.assignedPlayer = "";
    online.peerConnected = false;
    online.seatCount = 2;
    online.botSeats = [];
    online.seatStatus = {};
    online.seatDisconnectedAt = {};
    online.allSeatsReady = false;
    lockSeatCount(null);
    online.pendingAction = null;
    online.queuedCommit = null;
    online.canonicalSnapshot = null;
    online.revision = 0;
    online.roomStarted = false;
    online.notice = "Left the online room. Local play is ready.";
    online.noticeState = "offline";
    clearRoomSession();
    updateInviteUrl();
    const checkbox = byId("setupBotOpponent");
    if (checkbox) checkbox.disabled = false;
    render();
    document.querySelectorAll(DEV_CONTROL_SELECTOR).forEach(function (element) {
      if (!element.closest(".terrain-toolbar")) element.disabled = false;
    });
    if (typeof setTerrainToolbarLocked === "function") {
      setTerrainToolbarLocked(!!state?.matchSetup && !state.matchSetup.devTerrain);
    }
    refreshOnlineUi();
  }

  function copyInvite() {
    if (!online.roomCode) return;
    const invite = new URL(window.location.href);
    invite.searchParams.set("room", online.roomCode);
    const server = byId("v111ServerUrl") && byId("v111ServerUrl").value;
    if (server) invite.searchParams.set("server", server);
    const text = invite.toString();
    const completed = function () {
      setNotice("Invite copied for room " + online.roomCode + ".", "connected");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(completed).catch(function () {
        window.prompt("Copy this invite link:", text);
      });
    } else {
      window.prompt("Copy this invite link:", text);
    }
  }

  function reconnectNow() {
    if (!online.roomCode) return;
    if (online.reconnectTimer) window.clearTimeout(online.reconnectTimer);
    online.reconnectTimer = null;
    connect({
      type: "JOIN_ROOM",
      roomCode: online.roomCode,
      clientId: online.clientId
    });
  }

  function connectionStateName() {
    if (online.noticeState === "error") return "error";
    if (online.connecting || (online.active && !online.connected) || online.pendingAction) return "connecting";
    if (online.active && online.connected) return "connected";
    return "offline";
  }

  function derivedStatus() {
    if (online.notice) return online.notice;
    if (!online.active) return "Local play is ready. Create or join a private online room.";
    if (!online.connected) return "Reconnecting to room " + online.roomCode + "…";
    const seat = "Room " + online.roomCode + " · You are " + online.assignedPlayer + ".";
    if (!online.roomStarted) {
      return online.assignedPlayer === "P1"
        ? seat + (online.allSeatsReady
          ? (online.seatCount > 2 ? " All " + online.seatCount + " players are ready; configure and start." : " Player 2 is ready; configure and start.")
          : (online.seatCount > 2 ? " Waiting for players (" + seatsJoinedText() + ")." : " Waiting for Player 2."))
        : seat + " Waiting for the host to start.";
    }
    const active = state.activePlayer;
    return seat + (active === online.assignedPlayer ? " Your turn."
      : online.botSeats.includes(active) ? " " + active + " (bot) is playing."
      : " Waiting for " + active + ".");
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch];
    });
  }

  function lockSeatCount(seatCount) {
    if (window.CornMultiSeat && typeof window.CornMultiSeat.lockSetupSeatCount === "function") {
      window.CornMultiSeat.lockSetupSeatCount(seatCount);
    }
  }

  function updateSeatStatus(players, seatCount) {
    if (Number.isInteger(seatCount)) online.seatCount = seatCount;
    online.seatStatus = players || {};
    const now = Date.now();
    let allReady = true;
    let othersConnected = false;
    Object.keys(online.seatStatus).forEach(function (seatId) {
      const seat = online.seatStatus[seatId] || {};
      if (seat.bot) {
        delete online.seatDisconnectedAt[seatId];
        return;
      }
      if (!seat.occupied || !seat.connected) allReady = false;
      if (seatId !== online.assignedPlayer && seat.connected) othersConnected = true;
      if (seat.occupied && !seat.connected) {
        if (!online.seatDisconnectedAt[seatId]) online.seatDisconnectedAt[seatId] = now;
      } else {
        delete online.seatDisconnectedAt[seatId];
      }
    });
    online.allSeatsReady = allReady && Object.keys(online.seatStatus).length === online.seatCount;
    online.peerConnected = othersConnected;
  }

  function seatsJoinedText() {
    const ready = Object.values(online.seatStatus).filter(seat => seat.bot || (seat.occupied && seat.connected)).length;
    return ready + "/" + online.seatCount + (online.botSeats.length ? " ready" : " joined");
  }

  function skippableSeat() {
    if (!online.active || !online.connected || !online.roomStarted || online.seatCount <= 2 || !state || state.winner) return null;
    if (online.pendingAction) return null;
    const activeSeat = state.activePlayer;
    if (!activeSeat || activeSeat === online.assignedPlayer || online.botSeats.includes(activeSeat)) return null;
    const since = online.seatDisconnectedAt[activeSeat];
    if (!since || Date.now() - since < SKIP_AFTER_MS) return null;
    return activeSeat;
  }

  function ensureFloatingSkipButton() {
    let button = byId("v112SkipTurnFloat");
    if (button) return button;
    button = document.createElement("button");
    button.type = "button";
    button.id = "v112SkipTurnFloat";
    button.className = "danger v112-skip-float";
    button.hidden = true;
    button.addEventListener("click", skipDisconnectedTurn);
    document.body.appendChild(button);
    return button;
  }

  function refreshSkipButton() {
    const seat = skippableSeat();
    [byId("v112SkipTurnBtn"), ensureFloatingSkipButton()].forEach(function (button) {
      if (!button) return;
      button.hidden = !seat;
      if (seat) button.textContent = "Skip " + seat + "'s Turn (disconnected)";
    });
  }

  function skipDisconnectedTurn() {
    const seat = skippableSeat();
    if (!seat || typeof endTurn !== "function") return;
    if (!window.confirm(seat + " has been disconnected for a while. End their turn so the match can continue?")) return;
    const before = stateSignature();
    endTurn();
    if (stateSignature() === before || state.activePlayer === seat) {
      restoreCanonical("Could not skip " + seat + "'s turn.");
      return;
    }
    commitState("skip-disconnected-" + seat, seat, { skipDisconnectedPlayer: seat });
  }

  function refreshPrivacy() {
    if (!online.active || !online.roomStarted || !online.assignedPlayer || !state) return;
    const deckSummary = byId("deckSummary");
    if (deckSummary && state.players) {
      const seatIds = ALL_SEATS.filter(function (playerId) { return !!state.players[playerId]; });
      const countsKey = seatIds.map(function (playerId) {
        const player = state.players[playerId] || {};
        return [playerId, player.deck?.length || 0, player.hand?.length || 0, player.graveyard?.length || 0].join(":");
      }).join("|");
      if (deckSummary.dataset.v111PrivacyKey !== countsKey || !deckSummary.querySelector(".v111-deck-counts")) {
        deckSummary.dataset.v111PrivacyKey = countsKey;
        deckSummary.innerHTML = "<div class=\"v111-deck-counts\">" + seatIds.map(function (playerId) {
        const player = state.players[playerId] || {};
        return "<div><strong>" + playerId + "</strong> · Deck " + (player.deck?.length || 0) +
          " · Hand " + (player.hand?.length || 0) + " · Graveyard " + (player.graveyard?.length || 0) + "</div>";
        }).join("<hr>") + "</div>";
      }
    }
    const opponents = ALL_SEATS.filter(function (playerId) {
      return playerId !== online.assignedPlayer && !!state.players[playerId];
    });
    const drawPattern = new RegExp("(" + opponents.join("|") + ") draws [^.\\n]+\\.", "g");
    const actionFeed = byId("actionFeed");
    if (actionFeed) {
      const walker = document.createTreeWalker(actionFeed, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const current = node.nodeValue || "";
        const redacted = current.replace(drawPattern, "$1 draws a card.");
        if (redacted !== current) node.nodeValue = redacted;
        drawPattern.lastIndex = 0;
      }
    }

    if (state.activePlayer === online.assignedPlayer) return;
    // Off-turn the hand bar shows your own cards, locked (see wrapRenderHand).
    // Redraw it if something drew another seat's hand there instead.
    const mine = state.players && state.players[online.assignedPlayer];
    const ownHand = mine && Array.isArray(mine.hand) ? mine.hand : [];
    const handKey = state.activePlayer + ":" + online.assignedPlayer + ":" + ownHand.join(",");
    if (handEl && typeof renderHand === "function" &&
        (!handEl.classList.contains("v126-hand-off-turn") || handEl.dataset.v126HandKey !== handKey)) {
      handEl.dataset.v126HandKey = handKey;
      renderHand();
    }
    const preview = byId("selectedShowcase");
    const ownCard = preview && preview.dataset.v126Own;
    // v0.149.6: a card pinned from your hand or the action feed is yours to look at.
    const pinnedId = typeof window.CornActionFeedPinned === "function" ? window.CornActionFeedPinned() : null;
    const pinnedName = pinnedId && window.CARD_DB?.[pinnedId]?.name;
    const showingOwn = (ownCard && window.CARD_DB && window.CARD_DB[ownCard] &&
      ownHand.indexOf(ownCard) !== -1 && (preview.textContent || "").indexOf(window.CARD_DB[ownCard].name) !== -1) ||
      (pinnedName && (preview.textContent || "").indexOf(pinnedName) !== -1);
    if (preview && !showingOwn && !preview.querySelector(".v111-hand-private")) {
      delete preview.dataset.v126Own;
      preview.innerHTML = "<div class=\"v111-hand-private\"><div><strong>Opponent card preview hidden</strong><br><span>Public units and played cards remain visible on the board.</span></div></div>";
    }
  }

  function queuePrivacyRefresh() {
    if (!online.active || online.privacyRefreshQueued) return;
    online.privacyRefreshQueued = true;
    window.queueMicrotask(function () {
      online.privacyRefreshQueued = false;
      if (!online.active) return;
      dismissFirstPlayOverlay();
      refreshPrivacy();
    });
  }

  function installOnlineGuards() {
    if (online.privacyObserver || typeof MutationObserver !== "function") return;
    online.privacyObserver = new MutationObserver(queuePrivacyRefresh);
    online.privacyObserver.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  function refreshSetupControls() {
    const guest = online.active && (online.assignedPlayer !== "P1" || online.roomStarted);
    // v0.145: every player picks their own Faction, Leader and deck; the host
    // can't change another human player's picks (see online-lobby.js).
    const seatPick = /^setup(P[1-6])(Faction|Leader|Deck)$/;
    SETUP_CONFIG_IDS.forEach(function (id) {
      const element = byId(id);
      if (!element) return;
      const match = id.match(seatPick);
      if (online.active && !online.roomStarted && match) {
        const seat = match[1];
        const humanOther = seat !== online.assignedPlayer && !online.botSeats.includes(seat);
        element.disabled = seat === online.assignedPlayer ? false : (guest || humanOther);
        // A drafted deck's Leader comes from the draft (draft.js).
        if (match[2] === "Leader" && window.CornDraft?.leaderLocked?.(seat)) element.disabled = true;
        return;
      }
      element.disabled = guest;
    });
    const devTerrain = byId("setupDevTerrain");
    if (devTerrain) {
      if (online.active) devTerrain.checked = false;
      devTerrain.disabled = online.active;
    }
    const bot = byId("setupBotOpponent");
    if (bot) {
      if (online.active) bot.checked = false;
      bot.disabled = online.active;
    }
    const start = byId("setupStartBtn");
    if (start) {
      if (online.active) {
        start.disabled = online.roomStarted || online.assignedPlayer !== "P1" || !online.allSeatsReady || !online.connected || !!online.pendingAction;
        start.textContent = online.roomStarted
          ? "Online Match In Progress"
          : online.assignedPlayer === "P1"
          ? (online.allSeatsReady
            ? "Start Online Match"
            : online.seatCount > 2 ? "Waiting for Players (" + seatsJoinedText() + ")" : "Waiting for Player 2")
          : "Host Starts Match";
      } else {
        start.disabled = false;
        start.textContent = "Start Match";
      }
    }
    const hide = byId("setupHideBtn");
    if (hide) hide.disabled = online.active && !online.roomStarted;
  }

  function refreshOnlineBotOptions(roomSeatCount) {
    const group = byId("v112OnlineBotSeats");
    if (!group) return;
    const coop = roomSeatCount?.value === "coop";
    const count = coop ? 4 : Number(roomSeatCount?.value || "2");
    const activeSeats = ALL_SEATS.slice(1, count);
    group.hidden = count < 3 || coop;
    group.disabled = (online.active || online.connecting) &&
      !(online.active && online.assignedPlayer === "P1" && !online.roomStarted && !online.connecting);
    group.querySelectorAll("input").forEach(function (input) {
      input.closest("label").hidden = !activeSeats.includes(input.value);
      if (online.active) input.checked = online.botSeats.includes(input.value);
    });
  }

  function refreshOnlineUi() {
    const stateName = connectionStateName();
    const status = derivedStatus();
    const badge = byId("v111SetupConnectionBadge");
    if (badge) {
      badge.dataset.state = stateName;
      badge.textContent = stateName === "connected" ? "Connected" : stateName === "connecting" ? "Connecting" : stateName === "error" ? "Error" : "Offline";
    }
    const setupStatus = byId("v111SetupRoomStatus");
    if (setupStatus) setupStatus.textContent = status;
    const compactStatus = byId("v111CompactStatus");
    if (compactStatus) compactStatus.textContent = status;
    const roomValue = byId("v111CompactRoom");
    if (roomValue) roomValue.textContent = online.roomCode || "—";
    const seatValue = byId("v111CompactSeat");
    if (seatValue) seatValue.textContent = online.assignedPlayer || "—";
    const revisionValue = byId("v111CompactRevision");
    if (revisionValue) revisionValue.textContent = String(online.revision || 0);
    const top = byId("v111TopStatus");
    if (top) {
      top.hidden = !online.active && !online.connecting;
      top.dataset.state = stateName;
      top.textContent = online.active
        ? online.roomCode + " · " + online.assignedPlayer + (online.roomStarted && state ? " · " + state.activePlayer + " turn" : "")
        : "Connecting";
    }

    const create = byId("v111CreateRoomBtn");
    const join = byId("v111JoinRoomBtn");
    const roomInput = byId("v111RoomCodeInput");
    const serverInput = byId("v111ServerUrl");
    if (create) create.disabled = online.active || online.connecting;
    const roomSeatCount = byId("v111RoomSeatCount");
    // v0.158.12: in the lobby (no match running) the host may still change the seats.
    const hostLobby = online.active && online.assignedPlayer === "P1" && !online.roomStarted && !online.connecting;
    if (roomSeatCount) {
      roomSeatCount.disabled = (online.active || online.connecting) && !hostLobby;
      if (online.active && document.activeElement !== roomSeatCount && !(online.coop && online.seatCount === 4)) roomSeatCount.value = String(online.seatCount);
    }
    refreshOnlineBotOptions(roomSeatCount);
    refreshSkipButton();
    if (join) join.disabled = online.active || online.connecting;
    if (roomInput) roomInput.disabled = online.active || online.connecting;
    if (serverInput) serverInput.disabled = online.active || online.connecting;
    ["v111CopyInviteBtn", "v111CompactCopyBtn"].forEach(function (id) {
      const element = byId(id);
      if (element) element.hidden = !online.active;
    });
    ["v111LeaveRoomBtn", "v111CompactLeaveBtn"].forEach(function (id) {
      const element = byId(id);
      if (element) element.hidden = !online.active;
    });
    // v0.145: always offered in a room. Connected, it's "Resync": rejoin the
    // room and reload the server's copy of the match (fixes a desynced screen).
    ["v111ReconnectBtn", "v111CompactReconnectBtn"].forEach(function (id) {
      const button = byId(id);
      if (!button) return;
      button.hidden = !online.active;
      button.textContent = online.connected ? "Resync" : "Reconnect";
      button.title = online.connected
        ? "Reload the match from the server. Use this if your board looks different from the other player's."
        : "Reconnect to the room.";
    });

    const locked = online.active && (
      !online.connected ||
      !!online.pendingAction ||
      !online.roomStarted ||
      !state ||
      state.activePlayer !== online.assignedPlayer
    );
    document.body.classList.toggle("v111-online-active", online.active);
    ensureCloseRoomButton();
    document.body.classList.toggle("v111-input-locked", locked);
    // v0.150.2: on another player's turn, End Turn isn't yours to press: hide it.
    document.body.classList.toggle("online-off-turn", !!(online.active && online.roomStarted && state && state.activePlayer !== online.assignedPlayer));
    if (online.active) {
      dismissFirstPlayOverlay();
      document.querySelectorAll(DEV_CONTROL_SELECTOR).forEach(function (element) {
        element.disabled = true;
      });
    }
    const openSetup = byId("v111OpenSetupBtn");
    if (openSetup) openSetup.disabled = online.active && online.roomStarted;
    refreshSetupControls();
    refreshPrivacy();
  }

  function installCompactPanel() {
    const prep = byId("v110OnlinePrepPanel");
    if (!prep) return;
    prep.id = "v111OnlinePanel";
    prep.className = "v110-online-prep-panel v111-online-panel utility-panel";
    prep.open = true;
    prep.innerHTML =
      "<summary>Online Room <span id=\"v111TopInline\"></span></summary>" +
      "<div class=\"v111-online-panel-body\">" +
        "<p id=\"v111CompactStatus\" class=\"kv\">Local play is ready.</p>" +
        "<dl class=\"v111-online-meta\">" +
          "<dt>Room</dt><dd id=\"v111CompactRoom\">—</dd>" +
          "<dt>Seat</dt><dd id=\"v111CompactSeat\">—</dd>" +
          "<dt>Revision</dt><dd id=\"v111CompactRevision\">0</dd>" +
        "</dl>" +
        "<div class=\"v111-online-panel-grid\">" +
          "<button type=\"button\" id=\"v111CompactCopyBtn\" hidden>Copy Invite</button>" +
          "<button type=\"button\" id=\"v111CompactReconnectBtn\" hidden>Reconnect</button>" +
          "<button type=\"button\" id=\"v111CompactLeaveBtn\" class=\"danger\" hidden>Leave Room</button>" +
          "<button type=\"button\" id=\"v112SkipTurnBtn\" class=\"danger\" hidden>Skip Turn</button>" +
          "<button type=\"button\" id=\"v111OpenSetupBtn\">Open Match Setup</button>" +
          "<button type=\"button\" id=\"v111ExportSnapshotBtn\">Export Snapshot</button>" +
          "<label class=\"v110-import-label\">Import Snapshot<input type=\"file\" id=\"v111ImportSnapshotInput\" accept=\".json,application/json\"></label>" +
        "</div>" +
      "</div>";
    byId("v111CompactCopyBtn").addEventListener("click", copyInvite);
    byId("v111CompactReconnectBtn").addEventListener("click", reconnectNow);
    byId("v111CompactLeaveBtn").addEventListener("click", leaveRoom);
    byId("v112SkipTurnBtn").addEventListener("click", skipDisconnectedTurn);
    byId("v111ExportSnapshotBtn").addEventListener("click", function () {
      if (typeof v110RecordPrepAction === "function") {
        v110RecordPrepAction("EXPORT_SNAPSHOT", { source: "v0.111-online-panel" });
      }
      if (typeof v110ExportMatchSnapshot === "function") v110ExportMatchSnapshot();
    });
    byId("v111ImportSnapshotInput").addEventListener("change", function (event) {
      const file = event.target.files && event.target.files[0];
      if (file && typeof v110ImportSnapshotFromFile === "function") v110ImportSnapshotFromFile(file);
      event.target.value = "";
    });
    byId("v111OpenSetupBtn").addEventListener("click", function () {
      if (typeof showNewMatchSetup === "function") showNewMatchSetup();
    });
  }

  function installTopStatus() {
    const turnBox = document.querySelector(".topbar .turn-box");
    if (!turnBox || byId("v111TopStatus")) return;
    const status = document.createElement("span");
    status.id = "v111TopStatus";
    status.className = "v111-status-pill";
    status.hidden = true;
    turnBox.appendChild(status);
  }

  function bindControls() {
    byId("v111CreateRoomBtn").addEventListener("click", createRoom);
    byId("v111JoinRoomBtn").addEventListener("click", joinRoom);
    byId("v111CopyInviteBtn").addEventListener("click", copyInvite);
    byId("v111ReconnectBtn").addEventListener("click", reconnectNow);
    byId("v111LeaveRoomBtn").addEventListener("click", leaveRoom);
    byId("v111RoomSeatCount").addEventListener("change", function () {
      if (online.active && online.assignedPlayer === "P1" && !online.roomStarted) {
        const coop = byId("v111RoomSeatCount").value === "coop";
        const seatCount = coop ? 4 : parseInt(byId("v111RoomSeatCount").value, 10) || 2;
        online.coop = coop;
        if (window.CornMultiSeat && window.CornMultiSeat.setTeams) window.CornMultiSeat.setTeams(coop);
        resetLobby({ seatCount: seatCount, botSeats: coop ? ["P3", "P4"] : seatCount > 2 ? online.botSeats.filter(function (seat) { return ALL_SEATS.slice(1, seatCount).includes(seat); }) : [] });
      }
      refreshOnlineUi();
    });
    const botGroup = byId("v112OnlineBotSeats");
    if (botGroup) botGroup.addEventListener("change", function () {
      if (!(online.active && online.assignedPlayer === "P1" && !online.roomStarted)) return;
      const botSeats = [...botGroup.querySelectorAll("input:checked")].map(function (input) { return input.value; })
        .filter(function (seat) { return ALL_SEATS.slice(1, online.seatCount).includes(seat); });
      resetLobby({ seatCount: online.seatCount, botSeats: botSeats });
    });
    byId("v111RoomCodeInput").addEventListener("input", function (event) {
      event.target.value = normalizeRoomCode(event.target.value);
    });
    byId("v111RoomCodeInput").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        joinRoom();
      }
    });
    document.addEventListener("click", observePotentialMutation, true);
    document.addEventListener("change", observePotentialMutation, true);
  }

  function isHiddenCard(cardId) {
    return typeof cardId === "string" && cardId.indexOf("hidden:") === 0;
  }

  // Whose hand the hand bar shows. The game draws the active player's hand,
  // which is right for pass-and-play on one screen. Online it would be another
  // player's hidden placeholders, and against the bot it would be the bot's
  // cards, so there the bar shows the viewer's own seat instead.
  function handViewerSeat() {
    if (!state || !state.players) return null;
    if (online.active && online.roomStarted && online.assignedPlayer) return online.assignedPlayer;
    const botSeats = typeof v058BotSeats === "function" && typeof v058BotEnabled === "function" && v058BotEnabled()
      ? v058BotSeats() : [];
    if (botSeats.includes(state.activePlayer)) {
      const human = ALL_SEATS.find(function (seat) { return state.players[seat] && botSeats.indexOf(seat) === -1; });
      return human || state.activePlayer;
    }
    return state.activePlayer;
  }

  function installHandLock() {
    if (!handEl || handEl.dataset.v126HandLock) return;
    handEl.dataset.v126HandLock = "1";
    // Off-turn the cards are for looking at: block clicks before they reach
    // the card buttons, which would select a card for the active player.
    // Clicking or hovering a card instead shows it in the Card Preview.
    handEl.addEventListener("click", function (event) {
      if (!handEl.classList.contains("v126-hand-off-turn")) return;
      event.preventDefault();
      event.stopPropagation();
      inspectOwnCard(event.target.closest && event.target.closest("[data-v126-index]"), true);
    }, true);
    handEl.addEventListener("mouseover", function (event) {
      if (!handEl.classList.contains("v126-hand-off-turn")) return;
      inspectOwnCard(event.target.closest && event.target.closest("[data-v126-index]"), false);
    });
    const style = document.createElement("style");
    style.textContent =
      "#hand.v126-hand-off-turn .v062-hand-card { cursor: zoom-in; filter: saturate(.85) brightness(.88); }" +
      "#hand.v126-hand-off-turn .v062-hand-card:hover, #hand.v126-hand-off-turn .v062-hand-card.v126-inspected { filter: none; }" +
      "#hand.v126-hand-off-turn .v062-hand-card.v126-inspected { outline: 2px solid #ffd98b; outline-offset: 2px; }" +
      "#hand .v126-off-turn-note { color: #ffd98b; font-weight: 700; }";
    document.head.appendChild(style);
  }

  // Show one of the viewer's own cards in the Card Preview while another seat
  // is active. Online the preview is otherwise kept hidden off-turn (it would
  // show the active player's choices), so this marks it as the viewer's own.
  function inspectOwnCard(button, pinned) {
    if (!button || !state) return;
    const viewer = handViewerSeat();
    const mine = viewer && state.players[viewer];
    const cardId = mine && Array.isArray(mine.hand) ? mine.hand[Number(button.dataset.v126Index)] : null;
    if (!cardId || isHiddenCard(cardId) || !window.CARD_DB || !window.CARD_DB[cardId]) return;
    const preview = byId("selectedShowcase");
    if (pinned && handEl) {
      handEl.querySelectorAll(".v126-inspected").forEach(function (el) { el.classList.remove("v126-inspected"); });
      button.classList.add("v126-inspected");
    }
    online.inspectingOwn = true;
    try {
      if (typeof v103RenderCardPreview === "function" && typeof v103InfoFromCardId === "function") {
        v103RenderCardPreview(v103InfoFromCardId(cardId, "hand-hover"));
      } else if (typeof v052ShowCardPreview === "function") {
        v052ShowCardPreview(cardId);
      }
    } finally {
      online.inspectingOwn = false;
    }
    if (preview) preview.dataset.v126Own = cardId;
  }

  // While another seat is active, draw the viewer's own hand with the normal
  // renderer (so cards keep their art, cost and name), then lock it.
  function wrapRenderHand() {
    if (window.v115RenderHandWrapped || typeof renderHand !== "function") return;
    window.v115RenderHandWrapped = true;
    const previousRenderHand = renderHand;
    renderHand = function () {
      installHandLock();
      const viewer = handViewerSeat();
      const active = state && state.activePlayer;
      const offTurn = !!(viewer && active && viewer !== active && state.players[viewer]);
      if (handEl) handEl.classList.toggle("v126-hand-off-turn", offTurn);
      if (!offTurn) {
        const hand = state && state.players && state.players[active] && state.players[active].hand;
        // Also after leaving a room mid-match: the other seats' cards are still
        // placeholders, which the game can't draw.
        if (Array.isArray(hand) && hand.some(isHiddenCard)) {
          if (handEl) handEl.innerHTML = "";
          return;
        }
        return previousRenderHand.apply(this, arguments);
      }
      let result;
      state.activePlayer = viewer;
      try {
        result = previousRenderHand.apply(this, arguments);
      } finally {
        state.activePlayer = active;
      }
      const label = handEl && handEl.querySelector(".hand-status-strip > span");
      if (label) {
        label.textContent = active + "'s turn · your hand (" + viewer + ")";
        label.classList.add("v126-off-turn-note");
      }
      if (handEl) {
        handEl.querySelectorAll(".hand-card-state").forEach(function (el) { el.textContent = "Click to inspect"; });
        // Fresh copies of the card buttons without the game's own listeners
        // (select for play, hover preview of the active player's hand).
        handEl.querySelectorAll("[data-hand-index]").forEach(function (btn) {
          const copy = btn.cloneNode(true);
          copy.dataset.v126Index = btn.dataset.handIndex;
          copy.removeAttribute("data-hand-index");
          copy.classList.remove("selected", "unaffordable", "unplayable");
          btn.replaceWith(copy);
        });
      }
      return result;
    };
  }

  function wrapRender() {
    if (window.v111RenderWrapped || typeof render !== "function") return;
    window.v111RenderWrapped = true;
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      window.queueMicrotask(refreshOnlineUi);
      return result;
    };
  }

  function resumeSavedSession() {
    const query = new URL(window.location.href);
    const queryRoom = normalizeRoomCode(query.searchParams.get("room"));
    const queryServer = query.searchParams.get("server");
    const serverInput = byId("v111ServerUrl");
    if (serverInput) serverInput.value = queryServer || defaultServerUrl();
    if (queryRoom && byId("v111RoomCodeInput")) byId("v111RoomCodeInput").value = queryRoom;

    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    } catch {}
    if (!saved || !saved.roomCode || !saved.clientId) return;
    online.clientId = saved.clientId;
    sessionStorage.setItem(CLIENT_KEY, saved.clientId);
    online.roomCode = normalizeRoomCode(saved.roomCode);
    online.active = true;
    dismissFirstPlayOverlay();
    if (serverInput) serverInput.value = saved.serverUrl || serverInput.value;
    connect({
      type: "JOIN_ROOM",
      roomCode: online.roomCode,
      clientId: online.clientId
    });
  }

  function init() {
    document.title = `The Corn Game v${window.CORN_GAME_VERSION || "0.128.0"}`;
    online.clientId = makeClientId();
    installCompactPanel();
    installTopStatus();
    bindControls();
    installOnlineGuards();
    wrapBotStep();
    wrapRenderHand();
    wrapRender();
    refreshOnlineUi();
    resumeSavedSession();
    window.setInterval(refreshSkipButton, 2000);
    window.setInterval(function () {
      if (socketIsOpen()) {
        try { send({ type: "PING", sentAt: Date.now() }); } catch {}
      }
    }, 20000);
  }

  window.CornOnline = {
    protocol: ACTION_PROTOCOL,
    snapshotProtocol: SNAPSHOT_PROTOCOL,
    session: online,
    buildSnapshot: buildSnapshot,
    applySnapshot: applySnapshot,
    canRunBotTurn: canRunBotTurn,
    createRoom: createRoom,
    joinRoom: joinRoom,
    rejoinRoom: rejoinRoom,
    leaveRoom: leaveRoom,
    closeRoom: closeRoom,
    resetLobby: resetLobby,
    rematch: rematch,
    backToRoom: backToRoom,
    reconnect: reconnectNow,
    // v0.145: send a state change made outside a click (the host's match start
    // after an online draft, which finishes asynchronously).
    commitNow: function (reason) { commitState(reason || "setupStartBtn", state && state.activePlayer); },
    send: function (message) { return send(message); },
    // v0.157: the host starts the next game of a best-of-3 after a win, whoever's turn it was.
    commitSeries: function () { commitState("series-next", online.assignedPlayer); },
    // v0.165: the turn timer ran out on this player's own turn (match-screens.js ended it).
    commitTimedOut: function () { commitState("turn-timer", online.assignedPlayer); },
    // v0.169 co-op Harvest Run: the host commits the next fight; run messages go to the partner.
    commitAs: function (reason) { commitState(reason || "coop-fight", online.assignedPlayer); },
    // Builds a new match without the automatic commit (setup code fires change events on the
    // way); the caller commits once at the end.
    withoutAutoCommit: function (fn) {
      online.suppressAutoCommit = true;
      try { return fn(); } finally { online.suppressAutoCommit = false; }
    },
    sendRun: function (msg) {
      if (!online.active || !online.roomCode || !socketIsOpen()) return false;
      try { send({ type: "RUN_MSG", roomCode: online.roomCode, msg: msg }); return true; } catch (error) { return false; }
    },
    // Whose screen this is: online, the assigned seat; against the bot, the
    // human seat; in pass-and-play, whoever is active (personal: false).
    turnView: function () {
      const viewer = handViewerSeat();
      const bots = typeof v058BotEnabled === "function" && v058BotEnabled();
      return { viewer: viewer, personal: !!((online.active && online.roomStarted && online.assignedPlayer) || bots) };
    }
  };

  init();
})();
