// Screen tests for The Corn Game (v0.179 Phase 0 of the render clean-up).
//
// The game runs in the 1280x800 iframe on tests/screen.html. Math.random is
// seeded just before each match starts, so the board, decks and hands are the
// same on every run. Each scene drives the game the way a player would
// (onHexClick, selectCard, endTurn, ...), then:
//   - takes a layout snapshot: every visible element with an id (position and
//     size to the nearest 4 px, and its text), the board's element counts by
//     class, the body classes and the Command Rail order. It is compared with
//     tests/fixtures/screen-baseline.json.
//   - times render() plus a forced layout, repeated, and reports the median.
// Results also land in window.__screenResults for scripted runs.
(function () {
  "use strict";

  const SCENES = [];
  const scene = (name, fn, opts = {}) => SCENES.push({ name, fn, ...opts });

  let W = null;
  const G = (expr) => W.eval(expr);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const REPEAT = 12;

  // ---- seeded random -------------------------------------------------------------------
  function seedRandom(seed) {
    let a = seed >>> 0;
    W.Math.random = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- harness -------------------------------------------------------------------------
  function loadGame() {
    const frame = document.getElementById("game");
    return new Promise((resolve) => {
      frame.onload = async () => {
        W = frame.contentWindow;
        try {
          W.localStorage.setItem("cornSoundMotionV1", JSON.stringify({ muted: true, volume: 0, motion: false }));
          W.localStorage.setItem("cornCutins", "off");
          W.localStorage.setItem("cornSpellCutins", "off");
          W.localStorage.setItem("cornBoard3d", "off");      // 2D board (the 3D test view is a saved setting)
          W.localStorage.setItem("cornBoard3dView", "side");
        } catch {}
        await wait(1200);
        resolve();
      };
      frame.src = `../index.html?screen-test=${Date.now()}`;
    });
  }

  function clearOverlays() {
    const d = W.document;
    d.getElementById("titleScreen")?.remove();
    d.querySelectorAll("dialog[open]").forEach((x) => x.close());
    d.querySelectorAll("[role=dialog]").forEach((x) => x.remove());
    d.getElementById("msHowTo")?.remove();
  }

  async function startMatch(extra = {}, seed = 1) {
    clearOverlays();
    const cfg = {
      ...W.readSetupConfig(),
      p1Faction: "Humanum", p1Leader: "humanum_darius", p1Deck: "leader_humanum_darius",
      p2Faction: "Nereids", p2Leader: "nereid_leader", p2Deck: "leader_nereid_leader",
      terrainPreset: "balanced", terrainSeed: "screen-test", includeFlood: false,
      startingHandSize: 5, startingMana: 3, devTerrain: false, opponentMode: "local",
      botControls: null, botProfile: null, setupDeckUpload: { p1: null, p2: null },
      newTiles: false, heartland: true, drawPerTurn: 1, catchUpV156: false, bestOfV157: 1, turnTimer: 0,
      botSeats: [], seatCount: 2,
      ...extra
    };
    seedRandom(seed);
    W.startConfiguredMatch(cfg);
    await wait(2500);
    clearOverlays();
    W.render();
    await settle();
  }

  async function settle() {
    await wait(350);
    const imgs = [...W.document.images].filter((i) => !i.complete);
    if (imgs.length) await Promise.race([Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), wait(2500)]);
    await wait(100);
  }

  const leader = (owner) => G("state").units.find((u) => u.owner === owner && u.type === "Leader" && u.alive);
  const cellKey = (c) => `${c.q},${c.r}`;
  function emptyNeighbour(u) {
    const state = G("state");
    const taken = new Set(state.units.filter((x) => x.alive).map((x) => cellKey(x.pos)));
    return W.allCells().filter((c) => W.distance(c, u.pos) === 1 && !taken.has(cellKey(c)))
      .sort((a, b) => a.q - b.q || a.r - b.r)[0];
  }

  // ---- layout snapshot -----------------------------------------------------------------
  const R = (n) => Math.round(n / 4) * 4;
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  function visible(el) {
    if (!el.getClientRects().length) return false;
    const cs = W.getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function textPieces(el) {
    const parts = [];
    const walk = W.document.createTreeWalker(el, 4 /* text */);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = norm(n.nodeValue); if (t) parts.push(t); }
    return parts.sort().join(" ");
  }
  // Short-lived overlays (shown for a couple of seconds after an event): whether
  // the snapshot catches them depends on image-loading time, so they are skipped.
  const TRANSIENT = new Set(["lbTurnCall"]);
  const TRANSIENT_SEL = "#lbTurnCall";
  function snapshot() {
    const d = W.document;
    const out = { ids: {}, board: {}, body: [...d.body.classList].sort().join(" "), rail: "" };
    const board = d.getElementById("boardSvg");
    for (const el of d.querySelectorAll("[id]")) {
      if (TRANSIENT.has(el.id) || el.closest(TRANSIENT_SEL)) continue;
      if (board && board.contains(el) && el !== board) continue;
      if (el.closest("svg") && el.closest("svg") !== board) continue;
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      // Big containers (the whole app, the rail) only record where they are:
      // their text is every child's text, so their children report changes.
      const small = el.getElementsByTagName("*").length <= 60;
      // Text pieces are sorted, so two buttons added in a different order (load
      // timing) don't count as a change; positions still catch real moves.
      const t = small ? textPieces(el) : "";
      out.ids[el.id] = `${R(r.left)},${R(r.top)} ${R(r.width)}x${R(r.height)}` + (small ? ` | ${t.slice(0, 70)}${t.length > 70 ? "…" + t.length : ""}` : " | (container)");
    }
    if (board) {
      for (const el of board.querySelectorAll("*")) {
        const cls = el.getAttribute("class");
        const keys = cls ? cls.split(/\s+/).filter(Boolean) : [el.tagName.toLowerCase()];
        for (const k of keys) out.board[k] = (out.board[k] || 0) + 1;
      }
    }
    out.rail = [...(d.getElementById("cg77Rail")?.children || [])].map((c) => c.id || c.className).join(" > ");
    return out;
  }
  function diff(base, now) {
    const lines = [];
    const cmp = (label, a = {}, b = {}) => {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (a[k] === b[k]) continue;
        if (a[k] === undefined) lines.push(`+ ${label} ${k}: ${b[k]}`);
        else if (b[k] === undefined) lines.push(`- ${label} ${k}: ${a[k]}`);
        else lines.push(`~ ${label} ${k}:\n    was ${a[k]}\n    now ${b[k]}`);
      }
    };
    cmp("panel", base.ids, now.ids);
    cmp("board", base.board, now.board);
    if (base.body !== now.body) lines.push(`~ body classes:\n    was ${base.body}\n    now ${now.body}`);
    if (base.rail !== now.rail) lines.push(`~ rail order:\n    was ${base.rail}\n    now ${now.rail}`);
    return lines;
  }

  // ---- timing --------------------------------------------------------------------------
  function median(xs) { const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
  function timeRender() {
    const xs = [];
    W.render(); W.document.body.offsetHeight;
    for (let i = 0; i < REPEAT; i++) {
      const t = performance.now();
      W.render();
      W.document.body.offsetHeight;
      xs.push(performance.now() - t);
    }
    return median(xs);
  }
  function timeClick(fn) {
    const t = performance.now();
    fn();
    W.document.body.offsetHeight;
    return performance.now() - t;
  }
  const counts = () => ({ board: W.document.getElementById("boardSvg")?.querySelectorAll("*").length || 0, page: W.document.querySelectorAll("*").length });

  // ---- scenes --------------------------------------------------------------------------
  // Each scene leaves the game in the state to snapshot; `click` (optional) is a
  // single player action whose redraw is timed on its own.
  scene("2 players: match start", async () => { await startMatch(); });
  scene("Leader selected", async (r) => {
    const L = leader("P1");
    r.click = timeClick(() => W.onHexClick(L.pos));
  });
  scene("Leader moved one tile", async (r) => {
    const L = leader("P1");
    const to = emptyNeighbour(L);
    r.click = timeClick(() => W.onHexClick(to));
  });
  scene("Hand card selected", async (r) => {
    W.onHexClick(leader("P1").pos); // deselect the Leader (second click)
    W.render();
    r.click = timeClick(() => W.selectCard(0));
  });
  scene("Hand card deselected", async (r) => { r.click = timeClick(() => W.selectCard(0)); });
  scene("P2's turn (hotseat)", async (r) => { r.click = timeClick(() => W.endTurn()); });
  scene("Back to P1, turn 2", async (r) => { r.click = timeClick(() => W.endTurn()); });
  // Other layouts: below 1000x600 the board-first layout switches off, and a
  // narrow, tall window gets the upright phone layout.
  async function frameSize(w, h) {
    const f = document.getElementById("game");
    f.style.width = w + "px"; f.style.height = h + "px";
    await wait(400);
    W.dispatchEvent(new W.Event("resize"));
    await wait(400);
    W.render();
  }
  scene("Narrow window (960x700)", async () => { await frameSize(960, 700); });
  scene("Narrow window: Leader selected", async (r) => {
    const L = leader(G("state").activePlayer);
    r.click = timeClick(() => W.onHexClick(L.pos));
  });
  scene("Upright window (480x820)", async () => {
    W.onHexClick(leader(G("state").activePlayer).pos);
    await frameSize(480, 820);
  });
  scene("4 players: match start", async () => {
    await frameSize(1280, 800);
    await startMatch({ seatCount: 4, p3Faction: "Elphin", p4Faction: "Daemons" }, 4);
  });
  scene("4 players: Leader selected", async (r) => {
    const L = leader(G("state").activePlayer);
    r.click = timeClick(() => W.onHexClick(L.pos));
  });

  // A bot turn is timed but not snapshotted (its timers make the exact end state
  // depend on timing).
  async function botTurn() {
    await startMatch({ botSeats: ["P2"] }, 7);
    let n = 0, ms = 0;
    const real = W.render;
    W.render = function () { const t = performance.now(); try { return real.apply(this, arguments); } finally { n++; ms += performance.now() - t; } };
    const t0 = performance.now();
    W.endTurn();
    const deadline = performance.now() + 60000;
    while (G("state").activePlayer !== "P1" && performance.now() < deadline) await wait(100);
    const wall = performance.now() - t0;
    W.render = real;
    return { renders: n, renderMs: ms, wall, done: G("state").activePlayer === "P1" };
  }

  // ---- runner --------------------------------------------------------------------------
  let lastRun = null;
  async function run() {
    const summary = document.getElementById("summary");
    const layoutBody = document.getElementById("layout");
    const speedBody = document.getElementById("speed");
    layoutBody.innerHTML = ""; speedBody.innerHTML = "";
    summary.className = ""; summary.textContent = "Loading the game…";
    let baseline = null;
    try { baseline = await (await fetch(`fixtures/screen-baseline.json?t=${Date.now()}`, { cache: "no-store" })).json(); } catch {}
    await loadGame();
    const errors = [];
    W.addEventListener("error", (e) => errors.push(e.message));
    const results = { version: W.CORN_GAME_VERSION, scenes: [], bot: null, errors };
    let failed = 0;
    for (const sc of SCENES) {
      summary.textContent = `Running: ${sc.name}…`;
      const r = { name: sc.name };
      try {
        await sc.fn(r);
        await settle();
        r.snap = snapshot();
        r.render = timeRender();
        Object.assign(r, counts());
      } catch (e) { r.error = String(e && e.stack || e); }
      const base = baseline?.scenes?.[sc.name];
      r.diff = r.error ? [r.error] : base ? diff(base, r.snap) : ["(no baseline yet)"];
      r.pass = !r.error && !!base && r.diff.length === 0;
      if (!r.pass) failed++;
      results.scenes.push(r);
      const tr = document.createElement("tr");
      if (!r.pass) tr.className = "fail";
      tr.innerHTML = `<td>${sc.name}</td><td class="${r.pass ? "ok" : "bad"}">${r.pass ? "same" : "different"}</td><td class="detail"></td>`;
      tr.lastChild.textContent = r.diff.slice(0, 30).join("\n") + (r.diff.length > 30 ? `\n… ${r.diff.length - 30} more` : "");
      layoutBody.appendChild(tr);
      const sr = document.createElement("tr");
      sr.innerHTML = `<td>${sc.name}</td><td>${r.render?.toFixed(1) ?? "–"} ms</td><td>${r.click != null ? r.click.toFixed(1) + " ms" : "–"}</td><td>${r.board ?? "–"}</td><td>${r.page ?? "–"}</td>`;
      speedBody.appendChild(sr);
    }
    summary.textContent = "Running: bot turn…";
    try { results.bot = await botTurn(); } catch (e) { results.bot = { error: String(e) }; }
    const b = results.bot;
    const br = document.createElement("tr");
    br.innerHTML = b.error ? `<td>Bot turn</td><td colspan="4" class="bad">${b.error}</td>`
      : `<td>Bot turn (P2, whole turn)</td><td>${b.renders} redraws, ${b.renderMs.toFixed(0)} ms in redraws</td><td>${(b.wall / 1000).toFixed(1)} s wall${b.done ? "" : " (did not finish)"}</td><td></td><td></td>`;
    speedBody.appendChild(br);
    if (errors.length) failed++;
    const total = results.scenes.reduce((s, r) => s + (r.render || 0), 0);
    results.totalRender = total;
    summary.className = failed ? "fail" : "pass";
    summary.textContent = `${failed ? "Screen tests: " + failed + " different" : "Screen tests passed"} · ${results.scenes.length} scenes · redraw total ${total.toFixed(0)} ms` +
      (errors.length ? ` · ${errors.length} page errors: ${errors.slice(0, 3).join(" | ")}` : "");
    document.title = `Screen tests: ${failed ? failed + " different" : "pass"} (${total.toFixed(0)} ms)`;
    lastRun = results;
    window.__screenResults = results;
  }
  function newBaseline() {
    if (!lastRun) return null;
    const scenes = {};
    for (const r of lastRun.scenes) if (r.snap) scenes[r.name] = r.snap;
    return JSON.stringify({ version: lastRun.version, scenes }, null, 1);
  }
  window.__screenBaseline = newBaseline;
  document.getElementById("rerun").addEventListener("click", run);
  document.getElementById("copyBaseline").addEventListener("click", async () => {
    const text = newBaseline();
    if (!text) return;
    try { await navigator.clipboard.writeText(text); alert("New baseline copied. Save it as tests/fixtures/screen-baseline.json."); }
    catch { const w = window.open(); w.document.body.innerText = text; }
  });
  run();
})();
