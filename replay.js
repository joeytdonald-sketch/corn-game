// v0.167 — Match replays.
//
// Recording: at the start of every turn the game keeps a small picture of the board (where each
// Unit stands, its Health, the terrain, each player's Mana and Health) and where the log was.
// It goes into the match log export (and the automatic upload) as `replay`.
//
// Viewer: Settings → "Replay a match log", the end-of-match screen's "Watch replay", or ?replay
// in the address. Load a match log file and step through it turn by turn, with that turn's log
// lines beside the board. Logs from before v0.167 have no turns recorded: they show the final
// board and the whole log.
(function () {
  "use strict";
  if (typeof state === "undefined" || typeof axialToPixel !== "function") return;
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const TERRAIN_COLORS = { Plains: "#c9b35c", Forest: "#3f7a3a", Water: "#3f73b5", Flood: "#5f97c9", Mountain: "#8a8580", Sand: "#e0c486", Flame: "#d9622b" };

  // ---- recording ------------------------------------------------------------------------------
  let frames = [], matchKey = null;
  const keyOf = () => `${state.matchSetup?.createdAt || ""}|${state.matchSetup?.terrainSeed || ""}`;
  function frame() {
    const log = Array.isArray(state.fullLog) ? state.fullLog : state.log || [];
    const players = {};
    for (const [seat, p] of Object.entries(state.players || {})) players[seat] = { mana: p.manaCurrent ?? p.mana ?? 0, hand: (p.hand || []).length, deck: (p.deck || []).length };
    return {
      turn: state.turnNumber, active: state.activePlayer, logAt: log.length,
      units: (state.units || []).filter((u) => u.alive && u.pos).map((u) => [u.id, u.owner, u.pos.q, u.pos.r, u.health, u.maxHealth, u.type === "Leader" ? 1 : 0, u.name, u.cardId || u.id]),
      terrain: Object.fromEntries(Object.entries(state.terrain || {}).filter(([, t]) => t && t !== "Plains")),
      players
    };
  }
  function record() {
    try {
      // v0.214.0: not the turns a bot only tries out while it thinks. They filled the replay (290 steps after one bot turn).
      if (!state?.players || !state.matchSetup || window.CornSim?.running || window.CORN_TRIAL_RUN) return;
      const k = keyOf();
      if (k !== matchKey) { matchKey = k; frames = []; }
      const last = frames[frames.length - 1];
      if (last && last.turn === state.turnNumber && last.active === state.activePlayer) return;
      frames.push(frame());
      if (frames.length > 400) frames.shift();
    } catch (error) { console.warn("Replay record:", error); }
  }
  function cells() {
    try { return allCells().map((h) => [h.q, h.r]); } catch { return []; }
  }
  // Hook the start of every turn: after endTurn() the next player is active.
  if (typeof endTurn === "function" && !endTurn.__replay) {
    const prev = endTurn;
    endTurn = function () { const out = prev.apply(this, arguments); record(); return out; };
    endTurn.__replay = true;
  }
  if (typeof startConfiguredMatch === "function" && !startConfiguredMatch.__replay) {
    const prev = startConfiguredMatch;
    startConfiguredMatch = function () { const out = prev.apply(this, arguments); matchKey = null; setTimeout(record, 0); return out; };
    startConfiguredMatch.__replay = true;
  }
  // Online, other players' turns arrive as snapshots: record whenever the turn changes on screen.
  setInterval(() => { if (state?.players && state.matchSetup && !state.winner) record(); }, 1500);
  // Into the match log.
  function current(final = true) {
    if (keyOf() !== matchKey) return null;
    const out = { version: 1, cells: cells(), frames: frames.slice() };
    if (final) out.frames.push({ ...frame(), final: true });
    return out;
  }
  if (window.CornMatchLog?.buildPayload && !window.CornMatchLog.buildPayload.__replay) {
    const prev = window.CornMatchLog.buildPayload;
    window.CornMatchLog.buildPayload = function () { const p = prev.apply(this, arguments); try { p.replay = current(); } catch {} return p; };
    window.CornMatchLog.buildPayload.__replay = true;
  }

  // ---- viewer ---------------------------------------------------------------------------------
  let view = null; // { log, replay, i, timer, title }
  function fromLog(json) {
    const log = Array.isArray(json.log) ? json.log : [];
    if (json.replay?.frames?.length) return { log, replay: json.replay, seats: json.seats || [] };
    // An older log: the final board only.
    const units = (json.units || []).filter((u) => u.alive && u.pos).map((u) => [u.id, u.owner, u.pos.q, u.pos.r, u.health, u.maxHealth, u.type === "Leader" ? 1 : 0, u.name, u.cardId || u.id]);
    const cellsList = Object.keys(json.terrain || {}).map((k) => k.split(",").map(Number));
    return {
      log, seats: json.seats || [], old: true,
      replay: { cells: cellsList, frames: [{ turn: json.result?.turnNumber, active: json.result?.activePlayer, logAt: log.length, units, terrain: json.terrain || {}, players: {}, final: true }] }
    };
  }
  function boardSvg(fr, cellsList) {
    const pts = (c, s = HEX_SIZE - 1) => { const a = []; for (let i = 0; i < 6; i++) { const ang = Math.PI / 180 * (60 * i - 30); a.push(`${(c.x + s * Math.cos(ang)).toFixed(1)},${(c.y + s * Math.sin(ang)).toFixed(1)}`); } return a.join(" "); };
    const all = cellsList.length ? cellsList : fr.units.map((u) => [u[2], u[3]]);
    const centres = all.map(([q, r]) => ({ q, r, ...axialToPixel({ q, r }) }));
    const xs = centres.map((c) => c.x), ys = centres.map((c) => c.y);
    const pad = HEX_SIZE + 6;
    const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
    const hexes = centres.map((c) => `<polygon points="${pts(c)}" fill="${TERRAIN_COLORS[fr.terrain[`${c.q},${c.r}`] || "Plains"] || "#c9b35c"}" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>`).join("");
    const units = fr.units.map(([id, owner, q, r, hp, max, leader, name]) => {
      const c = axialToPixel({ q, r });
      const col = SEAT_COLORS[owner] || "#aaa";
      const rad = leader ? 25 : 20;
      const initials = String(name || "?").replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
      return `<g><title>${esc(name)} (${esc(owner)}) ${hp}/${max}</title><circle cx="${c.x}" cy="${c.y}" r="${rad}" fill="#1a130a" stroke="${col}" stroke-width="${leader ? 5 : 3.5}"/>
        <text x="${c.x}" y="${c.y + 1}" text-anchor="middle" font-size="${leader ? 15 : 13}" font-weight="800" fill="#f3e7c9">${leader ? "♛" : esc(initials)}</text>
        <rect x="${c.x - 15}" y="${c.y + rad - 6}" width="30" height="14" rx="7" fill="${hp <= max / 3 ? "#9b2b1d" : "#2c2112"}" stroke="${col}"/><text x="${c.x}" y="${c.y + rad + 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${hp}</text></g>`;
    }).join("");
    return `<svg viewBox="${vb.map((v) => v.toFixed(0)).join(" ")}" class="rp-board" role="img" aria-label="Board on turn ${esc(fr.turn)}">${hexes}${units}</svg>`;
  }
  function seatName(seat) {
    const s = view.seats.find((x) => x.seat === seat);
    return s ? `${s.leader} (${seat})` : seat;
  }
  function paint() {
    const el = document.getElementById("rpScreen");
    if (!el || !view) return;
    const fr = view.replay.frames[view.i];
    const next = view.replay.frames[view.i + 1];
    const start = view.old ? 0 : fr.logAt;
    const end = view.old ? view.log.length : next ? next.logAt : view.log.length;
    const lines = view.log.slice(start, end);
    const total = view.replay.frames.length;
    el.querySelector(".rp-head b").textContent = fr.final ? `End of the match${fr.turn ? ` (turn ${fr.turn})` : ""}` : `Turn ${fr.turn}: ${seatName(fr.active)} to play`;
    el.querySelector(".rp-step").textContent = `${view.i + 1} / ${total}`;
    el.querySelector(".rp-slider").max = String(total - 1);
    el.querySelector(".rp-slider").value = String(view.i);
    el.querySelector(".rp-board-wrap").innerHTML = boardSvg(fr, view.replay.cells || []);
    const leaders = fr.units.filter((u) => u[6]).map((u) => `<span style="color:${SEAT_COLORS[u[1]]}">${esc(u[7])} ${u[4]}/${u[5]}</span>`).join(" · ");
    const mana = Object.entries(fr.players || {}).map(([seat, p]) => `${esc(seat)}: ${p.mana} Mana, ${p.hand} in hand`).join(" · ");
    el.querySelector(".rp-stats").innerHTML = `${leaders}${mana ? `<br><small>${mana}</small>` : ""}`;
    el.querySelector(".rp-log").innerHTML = (view.old ? `<p class="rp-note">This log is from before v0.167, so only the final board was saved. The whole match log is below.</p>` : "") +
      (lines.length ? lines.map((l) => `<div>${esc(typeof l === "string" ? l : l?.text || JSON.stringify(l))}</div>`).join("") : `<p class="rp-note">Nothing was logged this turn.</p>`);
  }
  function step(d) {
    if (!view) return;
    view.i = Math.max(0, Math.min(view.replay.frames.length - 1, view.i + d));
    paint();
  }
  function togglePlay(btn) {
    if (view.timer) { clearInterval(view.timer); view.timer = null; btn.textContent = "▶ Play"; return; }
    btn.textContent = "❚❚ Pause";
    view.timer = setInterval(() => { if (view.i >= view.replay.frames.length - 1) return togglePlay(btn); step(1); }, 1400);
  }
  function close() {
    if (view?.timer) clearInterval(view.timer);
    view = null;
    document.getElementById("rpScreen")?.remove();
  }
  function show(data) {
    close();
    view = { ...data, i: 0, timer: null };
    const el = document.createElement("div");
    el.id = "rpScreen";
    el.innerHTML = `<div class="rp-card">
      <div class="rp-head"><b></b><span class="rp-step"></span><button type="button" class="rp-x" data-rp="close" aria-label="Close">✕</button></div>
      <div class="rp-body"><div><div class="rp-board-wrap"></div><div class="rp-stats"></div></div><div class="rp-log" aria-live="polite"></div></div>
      <div class="rp-controls"><button type="button" data-rp="first">⏮</button><button type="button" data-rp="prev">◀ Back</button><button type="button" data-rp="play">▶ Play</button><button type="button" data-rp="next">Next ▶</button><button type="button" data-rp="last">⏭</button>
        <input type="range" class="rp-slider" min="0" value="0" aria-label="Turn"></div></div>`;
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-rp]");
      if (!b) return;
      const a = b.dataset.rp;
      if (a === "close") close();
      if (a === "first") { view.i = 0; paint(); }
      if (a === "last") { view.i = view.replay.frames.length - 1; paint(); }
      if (a === "prev") step(-1);
      if (a === "next") step(1);
      if (a === "play") togglePlay(b);
    });
    el.querySelector(".rp-slider").addEventListener("input", (e) => { view.i = Number(e.target.value); paint(); });
    el.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); if (e.key === "Escape") close(); });
    el.tabIndex = -1;
    document.body.appendChild(el);
    el.focus();
    paint();
  }
  function openFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const json = JSON.parse(await file.text());
        if (json.format !== "corn-game-match-log") throw new Error("not a match log");
        show(fromLog(json));
      } catch (error) {
        alert("That file isn't a Corn Game match log (the .json from the end screen's ⤓ Log button).");
      }
    });
    input.click();
  }
  // The match on screen, from its start to now.
  function showCurrent() {
    const data = current();
    if (!data) return alert("No turns of this match were recorded.");
    const log = Array.isArray(state.fullLog) ? state.fullLog : state.log || [];
    const seats = Object.entries(state.players || {}).map(([seat, p]) => ({ seat, leader: LEADER_DB?.[p.leaderId]?.name || p.leaderId }));
    show({ log: [...log], replay: data, seats });
  }
  // "Watch replay" on the end screen.
  new MutationObserver(() => {
    const vic = document.getElementById("vicScreen");
    const actions = vic?.querySelector(".vic-actions");
    if (!actions || actions.querySelector(".vic-replay") || keyOf() !== matchKey || frames.length < 2) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ghost vic-replay";
    b.textContent = "Watch replay";
    b.addEventListener("click", showCurrent);
    actions.append(b);
  }).observe(document.body, { childList: true, subtree: false });
  if (/[?&]replay\b/.test(location.search)) setTimeout(openFile, 800);

  const style = document.createElement("style");
  style.textContent = `
    #rpScreen { position: fixed; inset: 0; z-index: 9950; display: grid; place-items: center; padding: 10px; background: rgba(8,6,3,.85); outline: none; }
    #rpScreen .rp-card { width: min(1180px, 98vw); max-height: 96vh; display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; box-sizing: border-box; border-radius: 14px;
      color: #f3e7c9; font: 14px/1.4 system-ui, sans-serif; background: linear-gradient(rgba(22,15,7,.98), rgba(12,9,5,.99)); border: 1px solid #c99a3a; }
    #rpScreen .rp-head { display: flex; align-items: center; gap: 12px; } #rpScreen .rp-head b { font: 700 19px Georgia, serif; color: #f6d77a; flex: 1; }
    #rpScreen .rp-body { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(240px, 1fr); gap: 12px; min-height: 0; flex: 1; }
    @media (max-width: 760px) { #rpScreen .rp-body { grid-template-columns: 1fr; } }
    #rpScreen .rp-board { width: 100%; max-height: 64vh; display: block; }
    #rpScreen .rp-board text { font-family: system-ui, sans-serif; pointer-events: none; }
    #rpScreen .rp-stats { margin-top: 6px; font-weight: 700; } #rpScreen .rp-stats small { font-weight: 500; opacity: .75; }
    #rpScreen .rp-log { overflow: auto; max-height: 64vh; padding: 8px 10px; border-radius: 10px; background: rgba(0,0,0,.35); font-size: 13px; }
    #rpScreen .rp-log div { padding: 3px 0; border-bottom: 1px solid rgba(214,172,84,.12); }
    #rpScreen .rp-note { opacity: .7; font-style: italic; margin: 4px 0 8px; }
    #rpScreen .rp-controls { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    #rpScreen button { all: unset; cursor: pointer; padding: 7px 12px; border-radius: 8px; font-weight: 700; border: 1px solid #8a6d33; background: rgba(16,11,5,.8) !important; color: #f3e7c9 !important; }
    #rpScreen .rp-x { padding: 4px 10px; }
    #rpScreen .rp-slider { flex: 1; min-width: 160px; accent-color: #d9a93e; }
  `;
  document.head.appendChild(style);
  window.CornReplay = { openFile, show, showCurrent, fromLog, frames: () => frames, current };
})();
