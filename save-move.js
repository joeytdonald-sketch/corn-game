// v0.218.0 — Move your save.
//
// Decks, packs, Harvest Runs and settings live in this browser only. On an iPad the game opened from the Home Screen
// has a save of its own, so progress made in Safari seemed lost there. Settings > Move your save takes everything out
// as a piece of text to copy, or as a file, and brings one in: it first shows what is in it beside what is here now,
// nothing changes until "Use this save", and the save it replaced can be put back.
//
// The file is the desktop app's save file (desktop/saves.mjs: format 1, a checksum over the sorted data), so either
// can open the other's. The checksum finds damage, not cheating: nothing here may ever decide what a player owns
// once cards can be traded.
(function () {
  "use strict";

  const VERSION = "0.218.0";
  const FORMAT = 1;
  const MAX_CHARS = 8 * 1024 * 1024;
  const UNDO_KEY = "cornSaveBeforeMove";
  const DONE_KEY = "cornSaveMoved"; // sessionStorage: what to say after the reload

  // What a player has made or earned: bringing a save in replaces all of these, also the ones it lacks.
  const PROGRESS = ["corn_game_custom_decks_v0_26", "corn_game_uploaded_setup_decks_v0_66", "corn_game_working_decks_v0_26",
    "cornCollectionV1", "cornHarvestProfile.v1", "cornHarvestRun.v1", "cornPuzzlesSolved"];
  // How they like to play: replaced only where the save has an answer.
  const SETTINGS = ["cornSettingsV165", "cornSoundMotionV1", "cornMenuSounds", "cornCutins", "cornSpellCutins", "cornLeaderVideo", "cornStrikeArt",
    "cornEndTurnWarn", "cornBotIntents", "cornTurnTimer", "cornTurnTimerCustom", "cornEmotesMuted", "cornPlannerBotV153", "cornPlannerStandardV195",
    "cornOpRandom", "cornHowToSeen", "cornHintsSeenV166", "cornHintsOff", "cornFirstMatchDone", "cornFirstMatchHidden", "cornTitleFaction"];
  // Belongs to this device, this visit or the game's own tools. Every stored name must be in one of the three lists
  // (tests/rules.html checks), so a new one is never forgotten.
  const STAYS = ["cornAdvancedOptions", "cornBoard3d", "cornBoard3dView", "cornBoardFirstRailOpen", "cornBoardOverlayMode", "cornBoardShowCoords",
    "cornDecksPanelsV1583", "cornHandPinned", "cornLeaderPoseHold", "cornMatchUploadPending", "cornMatchUploadSent", "cornSetupAbilities", "cornTileStyle",
    "corn_game_card_db_v0_17", "corn-game-v0.111-server-url", "corn-game-v0.111-room-session", "corn-game-v0.111-client-id",
    "cornGameV052FirstPlayDismissed", "cornReloadedFor", UNDO_KEY, DONE_KEY];
  const MOVES = [...PROGRESS, ...SETTINGS].sort(); // the order the checksum is made in

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const parse = (text) => { try { return JSON.parse(text); } catch { return undefined; } };

  // ---- taking a save out ---------------------------------------------------------------------------
  function collect() {
    const data = {};
    for (const key of MOVES) { const value = read(key); if (value != null) data[key] = value; }
    return data;
  }
  async function sum(data) {
    if (!globalThis.crypto?.subtle) return null; // only on secure pages
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(data)));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function pack(data = collect()) {
    return JSON.stringify({ format: FORMAT, gameVersion: window.CORN_GAME_VERSION || VERSION, savedAt: new Date().toISOString(), checksum: await sum(data), data });
  }

  // The text to copy: "CORN1." and the file squeezed small. Browsers without compression get it whole ("CORN0.").
  const toB64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  async function toCode(text) {
    const bytes = new TextEncoder().encode(text);
    if (typeof CompressionStream !== "function") return `CORN0.${toB64(bytes)}`;
    return `CORN1.${toB64(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()))}`;
  }
  async function fromCode(code) {
    const bytes = fromB64(code.slice(6));
    if (code.startsWith("CORN0.")) return new TextDecoder().decode(bytes);
    if (typeof DecompressionStream !== "function") throw new Error("This browser can't open copied saves. Use a file instead.");
    // Read bit by bit: a small text can unpack into something enormous.
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_CHARS) { reader.cancel().catch(() => {}); throw new Error("That save is too large."); }
      parts.push(value);
    }
    return new Blob(parts).text();
  }

  // ---- reading one ---------------------------------------------------------------------------------
  // A save can come from anyone, and names in it are shown on the page: no markup gets through, and no names that
  // mean something to JavaScript itself.
  const TAG = /<(?=\s*[a-z!/?])/gi;
  function clean(value, depth = 0) {
    if (depth > 40) throw new Error("That isn't a Corn Game save.");
    if (typeof value === "string") return value.replace(TAG, "‹");
    if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
    if (!value || typeof value !== "object") return value;
    const out = {};
    for (const key of Object.keys(value)) if (!/^(__proto__|constructor|prototype)$/.test(key)) out[key.replace(TAG, "‹")] = clean(value[key], depth + 1);
    return out;
  }
  // Only a player's own decks, never one that takes the place of a deck of the game.
  const OWN_DECKS = { corn_game_custom_decks_v0_26: /^custom_deck_/, corn_game_uploaded_setup_decks_v0_66: /^uploaded_/ };

  async function open(input) {
    let text = String(input || "").trim();
    const broken = new Error("That copy is incomplete or damaged. Copy the save again and bring in all of it.");
    if (!text) throw new Error("There is nothing there yet.");
    if (text.length > MAX_CHARS) throw new Error("That save is too large.");
    if (/^CORN[01]\./.test(text)) {
      try { text = await fromCode(text.replace(/\s+/g, "")); } catch (error) { throw /too large|can't open/.test(error?.message) ? error : broken; }
    }
    const file = parse(text);
    if (file === undefined) throw /^CORN|^\{/.test(text) ? broken : new Error("That isn't a Corn Game save.");
    if (!file || !Number.isInteger(file.format) || !file.data || typeof file.data !== "object") throw new Error("That isn't a Corn Game save.");
    if (file.format > FORMAT) throw new Error("A newer version of the game made that save. Reload this page, then try again.");
    const sorted = {};
    for (const key of Object.keys(file.data).sort()) sorted[key] = file.data[key];
    const check = await sum(sorted);
    if (file.checksum && check && check !== file.checksum) throw broken;
    const data = {};
    for (const key of MOVES) {
      const value = sorted[key];
      if (typeof value !== "string") continue;
      const inner = parse(value);
      if (!inner || typeof inner !== "object") { if (value.length <= 200) data[key] = clean(value); continue; }
      const kept = clean(inner);
      if (OWN_DECKS[key]) for (const id of Object.keys(kept)) if (!OWN_DECKS[key].test(id) || !Array.isArray(kept[id]?.cards)) delete kept[id];
      data[key] = JSON.stringify(kept);
    }
    return { data, savedAt: typeof file.savedAt === "string" ? file.savedAt : null };
  }

  // ---- what is in a save ---------------------------------------------------------------------------
  function summary(data) {
    const get = (key) => parse(data[key] ?? "null") || {};
    const col = get("cornCollectionV1"), profile = get("cornHarvestProfile.v1"), run = get("cornHarvestRun.v1");
    const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
    const leader = window.LEADER_DB?.[run.leader]?.name;
    return {
      decks: Object.keys(get("corn_game_custom_decks_v0_26")).length + Object.keys(get("corn_game_uploaded_setup_decks_v0_66")).length,
      cards: Object.values(col.cards || {}).filter((e) => n(e?.[0]) > 0).length,
      packs: n(col.packs), seeds: n(col.seeds), runs: n(profile.runs), wins: n(profile.wins),
      run: run.v === 1 && Array.isArray(run.deck) ? `${leader ? leader.split(",")[0] : "A run"}, Act ${n(run.act) || 1}` : "",
      puzzles: Object.values(get("cornPuzzlesSolved")).filter(Boolean).length
    };
  }
  const ROWS = [["Your decks", (s) => s.decks], ["Different cards owned", (s) => s.cards], ["Packs to open", (s) => s.packs], ["Seeds", (s) => s.seeds],
    ["Harvest Runs started", (s) => `${s.runs}${s.wins ? ` (${s.wins} won)` : ""}`], ["Run under way", (s) => s.run || "None"], ["Puzzles solved", (s) => s.puzzles]];
  const isFresh = (data = collect()) => { const s = summary(data); return !s.decks && !s.cards && !s.packs && !s.seeds && !s.runs && !s.run && !s.puzzles; };

  // ---- putting one in ------------------------------------------------------------------------------
  // All or nothing: if it doesn't fit, what was here goes back.
  function write(data, exact = false) {
    const before = collect();
    const put = (from) => {
      for (const key of MOVES) {
        if (from[key] != null) localStorage.setItem(key, from[key]);
        else if (PROGRESS.includes(key) || exact || from === before) localStorage.removeItem(key);
      }
    };
    try { put(data); } catch { put(before); throw new Error("This browser has no room for that save, so nothing was changed."); }
    return before;
  }
  function use(data) {
    const before = write(data);
    // Without room for a copy of the old save there is no undo; say so rather than stop here.
    let undo = true;
    try { localStorage.setItem(UNDO_KEY, JSON.stringify({ at: new Date().toISOString(), data: before })); } catch { undo = false; try { localStorage.removeItem(UNDO_KEY); } catch {} }
    return { undo };
  }
  const undoable = () => { const u = parse(read(UNDO_KEY) || "null"); return u?.data && typeof u.data === "object" ? u : null; };
  function undo() {
    const u = undoable();
    if (!u) return false;
    write(u.data, true);
    localStorage.removeItem(UNDO_KEY);
    return true;
  }
  function restart(note) {
    try { sessionStorage.setItem(DONE_KEY, note); } catch {}
    location.reload();
  }

  // ---- the screen ----------------------------------------------------------------------------------
  const when = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
  const inRoom = () => !!window.CornOnline?.session?.active;
  const inMatch = () => { const title = document.getElementById("titleScreen"); return !!(title?.hidden && globalThis.state?.units?.length && !globalThis.state?.winner); };

  function installStyles() {
    if (document.getElementById("saveMoveStyles")) return;
    const style = document.createElement("style");
    style.id = "saveMoveStyles";
    style.textContent = `
      #stDialog.save-move .st-card { width: min(560px, 96vw); font-size: 15px; }
      #stDialog.save-move p { margin: 6px 0; }
      #stDialog.save-move .st-row { margin: 10px 0 4px; }
      #stDialog.save-move .st-row button { padding: 11px 16px; }
      #stDialog.save-move .st-row button.main { border-color: #f6dc95; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
      #stDialog.save-move .st-row button:focus-visible, #stDialog.save-move textarea:focus-visible { outline: 3px solid #fff3cf; outline-offset: 2px; }
      #stDialog.save-move .st-row button:disabled { opacity: .5; cursor: default; }
      #stDialog.save-move textarea { display: block; width: 100%; height: 64px; box-sizing: border-box; margin: 8px 0; padding: 9px 12px; resize: none; border-radius: 8px;
        border: 1px solid #8a6d33; background: rgba(0,0,0,.35); color: #f3e7c9; font: 16px/1.3 ui-monospace, Menlo, monospace; }
      #stDialog.save-move .sm-say { min-height: 1.4em; font-weight: 700; color: #bdf0c6; }
      #stDialog.save-move .sm-say.bad { color: #ffc2b5; }
      #stDialog.save-move table { width: 100%; border-collapse: collapse; margin: 10px 0; }
      #stDialog.save-move :is(th, td) { padding: 6px 8px; text-align: left; border-bottom: 1px solid rgba(214,172,84,.2); }
      #stDialog.save-move thead th { color: #f6d77a; font: 700 14px Georgia, serif; }
      #stDialog.save-move tbody th { font-weight: 400; color: #cdbb90; }
      #stDialog.save-move td.new { font-weight: 700; }
      #stDialog.save-move input[type=file] { display: none; }`;
    document.head.appendChild(style);
  }

  async function show(view = "main") {
    installStyles();
    document.getElementById("stDialog")?.remove();
    const el = document.createElement("div");
    el.id = "stDialog";
    el.className = "save-move";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Move your save");
    el.innerHTML = `<div class="st-card"><div class="st-pane"></div></div>`;
    const pane = el.querySelector(".st-pane");
    const $ = (sel) => pane.querySelector(sel);
    const say = (text, bad = false) => { const p = $(".sm-say"); if (p) { p.textContent = text; p.classList.toggle("bad", bad); } };
    let ready = null; // { code, file }: made ahead, because a browser only copies or shares straight from a tap

    async function prepare() {
      const text = await pack();
      const name = `corn-game-save-${new Date().toISOString().slice(0, 10)}.json`;
      ready = { code: await toCode(text), file: new File([text], name, { type: "application/json" }) };
      for (const b of pane.querySelectorAll("[data-sm=copy], [data-sm=file]")) b.disabled = false;
    }
    function main() {
      const u = undoable();
      pane.innerHTML = `<h3>Move your save</h3>
        <p>Your decks, packs, Harvest Runs and settings are kept in this browser only. Here you can take them to another device, or to the game on your Home Screen.</p>
        <h3>1. Where your progress is now</h3>
        <div class="st-row"><button type="button" class="main" data-sm="copy" disabled>Copy my save</button><button type="button" data-sm="file" disabled>Save as a file</button></div>
        <h3>2. Where you want it</h3>
        <p>Open the game there, come to this same screen, and bring it in:</p>
        <textarea data-sm-in placeholder="Paste a copied save here" aria-label="Paste a copied save here" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
        <div class="st-row">${navigator.clipboard?.readText ? '<button type="button" data-sm="paste">Paste</button>' : ""}<button type="button" data-sm="open">Open a file</button><input type="file" accept=".json,.txt,application/json,text/plain"></div>
        <p class="sm-say" role="status"></p>
        <div class="st-row">${u ? `<button type="button" data-sm="undo">Put back the save from ${esc(when(u.at) || "before")}</button>` : ""}<button type="button" data-sm="close">Close</button></div>`;
      prepare().catch((error) => { console.warn("save-move", error); say("This browser couldn't get your save ready.", true); });
    }
    let found = null;
    function preview() {
      const theirs = summary(found.data), mine = summary(collect());
      pane.innerHTML = `<h3>Use this save?</h3>
        ${found.savedAt && when(found.savedAt) ? `<p>Made ${esc(when(found.savedAt))}.</p>` : ""}
        <table><thead><tr><td></td><th scope="col">In this save</th><th scope="col">Here now</th></tr></thead>
        <tbody>${ROWS.map(([label, f]) => `<tr><th scope="row">${label}</th><td class="new">${esc(f(theirs))}</td><td>${esc(f(mine))}</td></tr>`).join("")}</tbody></table>
        <p>It takes the place of what is here now; the two are not added together. You can put the old one back from this screen.</p>
        ${inMatch() ? "<p><b>The match on the board will end.</b></p>" : ""}
        <p class="sm-say" role="status"></p>
        <div class="st-row"><button type="button" class="main" data-sm="use">Use this save</button><button type="button" data-sm="back">Cancel</button></div>`;
      $("[data-sm=use]").focus({ preventScroll: true });
    }
    function done(note) {
      const s = summary(collect());
      pane.innerHTML = `<h3>${note === "undone" ? "Your old save is back" : "Your save is here"}</h3>
        <table><tbody>${ROWS.map(([label, f]) => `<tr><th scope="row">${label}</th><td class="new">${esc(f(s))}</td></tr>`).join("")}</tbody></table>
        ${note === "moved-no-undo" ? "<p>This browser had no room to keep the save it replaced, so that one can't be put back.</p>" : ""}
        <p class="sm-say" role="status"></p>
        <div class="st-row"><button type="button" class="main" data-sm="close">Done</button>${note === "moved" && undoable() ? '<button type="button" data-sm="undo">Put the old save back</button>' : ""}</div>`;
      $("[data-sm=close]").focus({ preventScroll: true });
    }
    async function bring(text) {
      say("Reading it…");
      try { found = await open(text); } catch (error) { say(error.message || "That isn't a Corn Game save.", true); return; }
      preview();
    }

    el.addEventListener("click", async (event) => {
      if (event.target === el) return el.remove();
      const act = event.target.closest?.("[data-sm]")?.dataset.sm;
      if (act === "close") el.remove();
      if (act === "back") { found = null; main(); }
      if (act === "open") $("input[type=file]").click();
      if (act === "copy" && ready) {
        try { await navigator.clipboard.writeText(ready.code); } catch {
          const box = $("[data-sm-in]"); // the old way, for pages that may not use the clipboard
          box.value = ready.code; box.select();
          const ok = document.execCommand?.("copy");
          box.value = ""; box.blur();
          if (!ok) return say("This browser wouldn't copy it. Use Save as a file.", true);
        }
        say("Copied. Now open the game where you want it.");
      }
      if (act === "file" && ready) {
        // On a touch screen the share sheet offers Save to Files, AirDrop and so on.
        if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [ready.file] })) {
          try { await navigator.share({ files: [ready.file] }); say("Saved."); return; } catch (error) { if (error?.name === "AbortError") return; }
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(ready.file); a.download = ready.file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        say("Saved as a file.");
      }
      if (act === "paste") { try { await bring(await navigator.clipboard.readText()); } catch { say("Hold your finger on the box and choose Paste.", true); } }
      if (act === "use" || act === "undo") {
        if (inRoom()) return say("Leave the online room first.", true);
        try {
          if (act === "use") restart(use(found.data).undo ? "moved" : "moved-no-undo");
          else if (undo()) restart("undone");
        } catch (error) { say(error.message, true); }
      }
    });
    el.addEventListener("input", (event) => { if (event.target.matches("[data-sm-in]") && event.target.value.trim().length > 20) bring(event.target.value); });
    el.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > MAX_CHARS) say("That save is too large.", true); else await bring(await file.text());
      event.target.value = "";
    });
    el.addEventListener("keydown", (event) => { if (event.key === "Escape") el.remove(); event.stopPropagation(); });
    document.body.appendChild(el);
    if (view === "main") main(); else done(view);
  }

  // ---- where it is offered -------------------------------------------------------------------------
  // On the title of a Home Screen game that has nothing in it yet.
  const fromHomeScreen = () => navigator.standalone === true || !!window.matchMedia?.("(display-mode: standalone)").matches;
  function offer() {
    const foot = document.querySelector("#titleScreen .ts-foot");
    if (!foot || document.getElementById("smOffer") || !fromHomeScreen() || window.CORN_DESKTOP || !isFresh()) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "smOffer"; b.textContent = "Bring my save from the browser";
    b.addEventListener("click", () => show());
    foot.insertBefore(b, foot.firstChild);
  }
  function start() {
    offer();
    let note = null;
    try { note = sessionStorage.getItem(DONE_KEY); sessionStorage.removeItem(DONE_KEY); } catch {}
    if (note) show(note);
  }
  if (document.readyState === "complete") start(); else window.addEventListener("load", start, { once: true });

  window.CornSaveMove = { version: VERSION, show, open, pack, toCode, collect, summary, use, undo, undoable, isFresh, offer, KEYS: { PROGRESS, SETTINGS, STAYS } };
})();
