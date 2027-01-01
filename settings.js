// v0.165 — Settings, music and the keyword glossary. (v0.189.6: Harvest Run music follows the act's boss.)
//
// - Settings (title screen, Match Setup, and the sound button in a match): sound effects,
//   music, movement animation and its speed, the End Turn reminder, How to play and the
//   glossary. Everything is remembered.
// - Music is made in code like the sound effects (no files): a slow pad and a few notes,
//   in a mode for each faction (the faction you play, or the title screen's faction).
// - Art backdrops behind Match Setup, the online waiting room and My Decks.
// - Keyword glossary: every keyword, status and terrain rule, searchable, from anywhere.
//   Press ? to open it.
(function () {
  "use strict";
  const KEY = "cornSettingsV165";
  const settings = Object.assign({ music: true, musicVolume: 0.35, symbols: false, largeText: false }, read());
  // v0.166 accessibility: terrain symbols (Forest, Water, Flood, Sand and Mountain told apart by
  // shape, not only colour) and larger text in the panels around the board.
  function applyLook() {
    document.body?.classList.toggle("st-terrain-symbols", !!settings.symbols);
    document.body?.classList.toggle("st-large-text", !!settings.largeText);
  }
  if (document.body) applyLook(); else document.addEventListener("DOMContentLoaded", applyLook);
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} }
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const sm = () => window.CornSoundMotion;

  // ---- music --------------------------------------------------------------------------------
  // Semitones from the root; `root` in Hz; `wave` for the pad; `bell` for the notes.
  const MODES = {
    title: { root: 130.81, scale: [0, 2, 4, 7, 9], wave: "triangle", bell: "triangle", bar: 4.2, cut: 1400 },        // C major pentatonic: country fair
    Humanum: { root: 146.83, scale: [0, 2, 4, 5, 7, 9, 11], wave: "sawtooth", bell: "triangle", bar: 4.0, cut: 900 },   // D major: banners
    Nereids: { root: 110.0, scale: [0, 3, 5, 7, 10], wave: "sine", bell: "sine", bar: 5.2, cut: 1100, echo: 0.55 },     // A minor pentatonic: tide
    Elphin: { root: 196.0, scale: [0, 2, 4, 6, 7, 9, 11], wave: "triangle", bell: "sine", bar: 4.6, cut: 1800 },       // G lydian: sunlit wood
    Daemons: { root: 65.41, scale: [0, 1, 3, 5, 7, 8, 10], wave: "sawtooth", bell: "square", bar: 4.8, cut: 600 },     // C phrygian: smoke
    Sylphs: { root: 164.81, scale: [0, 2, 4, 6, 8, 10], wave: "sine", bell: "sine", bar: 3.6, cut: 2400, echo: 0.45 },  // E whole-tone: wind
    Duneborn: { root: 146.83, scale: [0, 1, 4, 5, 7, 8, 10], wave: "triangle", bell: "triangle", bar: 4.4, cut: 1200 }, // D Hijaz: desert
    Dwarves: { root: 82.41, scale: [0, 2, 3, 5, 7, 9, 10], wave: "sawtooth", bell: "triangle", bar: 5.0, cut: 700, echo: 0.35 }, // E dorian: a deep stone hall
    // v0.189.6: Harvest Run plays its act's boss theme (on the map and in every fight of that act).
    scarecrow: { root: 146.83, scale: [0, 2, 3, 5, 7, 9, 10], wave: "triangle", bell: "triangle", bar: 5.0, cut: 1000, creak: true },   // D dorian: hollow fields, a creaking pole
    bell: { root: 98.0, scale: [0, 2, 3, 5, 7, 8, 10], wave: "sine", bell: "sine", bar: 6.0, cut: 900, echo: 0.6, toll: true },        // G minor: drowned, a bell tolls
    tyrant: { root: 73.42, scale: [0, 2, 3, 5, 7, 8, 11], wave: "sawtooth", bell: "square", bar: 3.8, cut: 700, drum: true },          // D harmonic minor: ash and war drums
    mother: { root: 130.81, scale: [0, 1, 4, 5, 7, 8, 11], wave: "triangle", bell: "sine", bar: 5.4, cut: 1500, echo: 0.5, choir: true } // C double harmonic: masks and a choir
  };
  let ac = null, out = null, echo = null, timer = null, mode = null, barNo = 0;
  function ensure() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    out = ac.createGain();
    const delay = ac.createDelay(2);
    delay.delayTime.value = 0.42;
    echo = ac.createGain();
    echo.gain.value = 0.35;
    delay.connect(echo); echo.connect(delay); echo.connect(out);
    out.connect(ac.destination);
    out.__delay = delay;
    volume();
    return ac;
  }
  function volume() {
    if (!out) return;
    const off = !settings.music || sm()?.settings?.muted;
    out.gain.setTargetAtTime(off ? 0 : Math.pow(settings.musicVolume, 1.6) * 0.55, ac.currentTime, 0.4);
  }
  const hz = (m, step, octave = 0) => m.root * Math.pow(2, (m.scale[((step % m.scale.length) + m.scale.length) % m.scale.length] + 12 * (octave + Math.floor(step / m.scale.length))) / 12);
  function voice(t, freq, dur, type, gain, cut, toEcho) {
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = type; o.frequency.value = freq;
    f.type = "lowpass"; f.frequency.value = cut;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(1.2, dur * 0.35));
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(out);
    if (toEcho) g.connect(out.__delay);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bar() {
    if (!ac || !mode || !settings.music || sm()?.settings?.muted || document.hidden) return;
    const m = MODES[mode] || MODES.title;
    const t = ac.currentTime + 0.05;
    const chord = [0, 2, 4, 1, 3][barNo % 5];
    // The pad: three soft notes held for the bar.
    for (const step of [chord, chord + 2, chord + 4]) voice(t, hz(m, step), m.bar + 0.6, m.wave, 0.045, m.cut, false);
    voice(t, hz(m, chord, -1), m.bar + 0.6, "sine", 0.06, 400, false);
    // A few notes on top, never the same twice running.
    let prev = -1;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      let step = chord + Math.floor(Math.random() * 6);
      if (step === prev) step += 1;
      prev = step;
      voice(t + (m.bar / n) * i + Math.random() * 0.3, hz(m, step, 1), 1.6, m.bell, 0.05, m.cut * 2, !!m.echo);
    }
    // Boss themes add one voice of their own; in the boss fight itself it comes every bar.
    const every = bossFight ? 1 : 2;
    if (m.toll && barNo % every === 0) for (const [mul, g] of [[1, 0.09], [2.76, 0.03], [5.4, 0.015]]) voice(t, m.root / 2 * mul, m.bar * 0.9, "sine", g, 3000, true);
    if (m.drum) for (let i = 0; i < (bossFight ? 4 : 2); i++) { const d = t + (m.bar / (bossFight ? 4 : 2)) * i; voice(d, 55, 0.35, "sine", 0.12, 200, false); }
    if (m.creak && barNo % 3 === 1) voice(t + m.bar * 0.6, hz(m, chord + 1, 0) * 1.03, 1.1, "sawtooth", 0.012, 700, true);
    if (m.choir) for (const det of [-6, 6]) { const v = hz(m, chord + 4, 0) * Math.pow(2, det / 1200); voice(t, v, m.bar + 0.6, "sawtooth", 0.014, 1100, true); }
    if (bossFight) voice(t, hz(m, chord, -2), m.bar + 0.4, "triangle", 0.05, 260, false);
    barNo++;
  }
  let bossFight = false;
  function runMode(inFight) {
    const H = window.CornHarvestRun, run = H?.run;
    if (!run) return null;
    const cfg = inFight ? H.fightCfg?.() : null;
    const ov = document.getElementById("hrOverlay");
    if (inFight ? !cfg || state?.winner : !(ov && !ov.hidden)) return null;
    const rows = run.map?.[(run.act || 1) - 1];
    const boss = rows?.[rows.length - 1]?.[0]?.boss;
    bossFight = !!cfg && cfg.kind === "boss";
    return MODES[boss] ? boss : run.faction;
  }
  function currentMode() {
    try {
      bossFight = false;
      const hr = runMode(false);
      if (hr) return hr;
      const title = document.getElementById("titleScreen");
      if (title && !title.hidden && getComputedStyle(title).display !== "none") return window.CornTitleFactions?.[window.CornTitleFaction]?.id || window.CornTitleFaction || "title";
      const fight = typeof state !== "undefined" ? runMode(true) : null;
      if (fight) return fight;
      if (typeof state !== "undefined" && state?.players && state.matchSetup) {
        const seat = window.CornMatchScreens?.mySeat?.() || "P1";
        return state.players[seat]?.faction || "title";
      }
    } catch {}
    return "title";
  }
  function tick() {
    const next = currentMode();
    if (!MODES[next]) mode = "title"; else mode = next;
    bar();
    const m = MODES[mode] || MODES.title;
    timer = setTimeout(tick, m.bar * (bossFight ? 0.85 : 1) * 1000);
  }
  function start() {
    if (!ensure()) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    volume();
    if (!timer) timer = setTimeout(tick, 600);
  }
  // Audio may only start after the player clicks or presses a key.
  const unlock = () => { start(); window.removeEventListener("pointerdown", unlock, true); window.removeEventListener("keydown", unlock, true); };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
  if (window.top !== window) settings.music = false; // tests and embeds stay quiet

  // ---- glossary -----------------------------------------------------------------------------
  function entries() {
    const out = new Map();
    const add = (name, group, text) => {
      if (!name || !text) return;
      const k = name.toLowerCase(), had = out.get(k);
      // One name, two meanings (Flood is a Spell keyword and a terrain): show both.
      if (had) { if (!had.text.includes(text)) { had.text += ` ${group}: ${text}`; } return; }
      out.set(k, { name: name.replace(/([a-z])([A-Z])/g, "$1 $2"), group, text });
    };
    for (const [name, k] of Object.entries(window.KEYWORD_DB || {})) add(k.label || name, k.group || "Keyword", k.text);
    try { for (const [name, text] of Object.entries(STATUS_RULES || {})) if (!/Suppressed$/.test(name)) add(name, "Status", text); } catch {}
    for (const [name, t] of Object.entries(window.CornTileLanguage?.tiles || {})) if (!t.preview && t.rule) add(name, "Terrain", `${t.rule}${t.cost ? ` Movement: ${t.cost}.` : ""}`);
    add("AP (Action Points)", "Basics", AP_TEXT);
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // ---- AP on hover (v0.167.4) ----------------------------------------------------------------
  // "AP" stays short on the board and in card text; hovering any AP label explains it.
  const AP_TEXT = "Action Points: what a Unit or Leader can spend this turn. Each tile moved costs 1 (Water costs 2), and an attack costs 1. They refill at the start of your turn. Shown as left / most, such as 1/2.";
  const AP_LABEL = /^(?:[−-]?\d+(?:\s*\/\s*\d+)?\s*)?AP$/;
  document.addEventListener("mouseover", (e) => {
    let el = e.target;
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      if (el.dataset?.apTip) return;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length > 14) return;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && /\bAP\b/.test(n.textContent)) || /^AP$/.test(text);
      if (!own || !AP_LABEL.test(text.replace(/^[≋\s]+/, ""))) continue;
      if (el.dataset) el.dataset.apTip = "1";
      if (el instanceof SVGElement) {
        if (!el.querySelector("title")) { const t = document.createElementNS("http://www.w3.org/2000/svg", "title"); t.textContent = AP_TEXT; el.appendChild(t); }
      } else {
        const host = el.parentElement && (el.parentElement.textContent || "").trim().length <= 14 ? el.parentElement : el;
        if (!host.title) host.title = AP_TEXT;
        host.style.cursor = host.style.cursor || "help";
      }
      return;
    }
  }, true);
  function glossaryHtml() {
    return `<input type="search" class="st-search" placeholder="Search keywords, statuses and terrain…" aria-label="Search the glossary">
      <div class="st-gloss">${entries().map((e) => `<div class="st-entry" data-q="${esc((e.name + " " + e.group + " " + e.text).toLowerCase())}"><b>${esc(e.name)}</b><small>${esc(e.group)}</small><p>${esc(e.text)}</p></div>`).join("")}</div>`;
  }

  // ---- the dialog ---------------------------------------------------------------------------
  function open(tab = "settings") {
    document.getElementById("stDialog")?.remove();
    const s = sm()?.settings || {};
    const warnOn = localStorage.getItem("cornEndTurnWarn") !== "off";
    const el = document.createElement("div");
    el.id = "stDialog";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Settings");
    el.innerHTML = `<div class="st-card">
      <div class="st-tabs"><button type="button" data-st-tab="settings">Settings</button><button type="button" data-st-tab="glossary">Keyword glossary</button><button type="button" class="st-x" data-st="close" aria-label="Close">✕</button></div>
      <div class="st-pane" data-pane="settings">
        <h3>Sound</h3>
        <label><input type="checkbox" data-st="sound" ${s.muted ? "" : "checked"}> Sound effects</label>
        <label><input type="checkbox" data-st="menuSounds" ${window.CornUiSounds?.isOn() === false ? "" : "checked"}> Menu sounds (clicks on buttons and cards)</label>
        <label>Effects volume <input type="range" min="0" max="1" step="0.05" data-st="volume" value="${s.volume ?? 0.6}"></label>
        <label><input type="checkbox" data-st="music" ${settings.music ? "checked" : ""}> Music</label>
        <label>Music volume <input type="range" min="0" max="1" step="0.05" data-st="musicVolume" value="${settings.musicVolume}"></label>
        <h3>Board</h3>
        <label><input type="checkbox" data-st="motion" ${s.motion === false ? "" : "checked"}> Movement animation</label>
        <label>Animation speed <select data-st="speed">${[["1", "Normal"], ["0.6", "Fast"], ["0.3", "Very fast"]].map(([v, l]) => `<option value="${v}" ${String(s.speed || 1) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label>Battle close-ups <select data-st="cutins">${(window.CornCutins?.MODES || []).map(([v, l]) => `<option value="${v}" ${window.CornCutins.mode() === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label><input type="checkbox" data-st="spellCutins" ${window.CornCutins?.spellsOn?.() === false ? "" : "checked"}> Spell close-ups (spells costing 5 or more, kills and Leader hits always show)</label>
        <label><input type="checkbox" data-st="leaderVideo" ${localStorage.getItem("cornLeaderVideo") === "off" ? "" : "checked"}> Animated Leaders (video in close-ups and on Legendary cards)</label>
        <label><input type="checkbox" data-st="warn" ${warnOn ? "checked" : ""}> Remind me before ending a turn with Mana or attacks left</label>
        <label><input type="checkbox" data-st="intents" ${localStorage.getItem("cornBotIntents") === "on" ? "checked" : ""}> Show the bot's likely attacks on your turn (red arrows)</label>
        <label><input type="checkbox" data-st="tips" ${localStorage.getItem("cornHintsOff") === "1" ? "" : "checked"}> Show tips the first time something new comes up</label>
        <h3>Easier to read</h3>
        <label><input type="checkbox" data-st="symbols" ${settings.symbols ? "checked" : ""}> Terrain symbols, so tiles don't rely on colour (♣ Forest, ≈ Water, ≋ Flood, ▲ Mountain, ∴ Sand)</label>
        <label><input type="checkbox" data-st="largeText" ${settings.largeText ? "checked" : ""}> Larger text in the panels, cards and menus</label>
        <h3>Your save</h3>
        <p>Decks, packs, Harvest Runs and settings are kept in this browser only.</p>
        <div class="st-row"><button type="button" data-st="save">Move your save</button></div>
        <h3>Help</h3>
        <div class="st-row"><button type="button" data-st="howto">How to play</button><button type="button" data-st-tab="glossary">Keyword glossary</button><button type="button" data-st="replay">Replay a match log</button><button type="button" data-st="puzzles">Puzzles</button></div>
      </div>
      <div class="st-pane" data-pane="glossary" hidden>${glossaryHtml()}</div>
    </div>`;
    const show = (name) => {
      for (const p of el.querySelectorAll(".st-pane")) p.hidden = p.dataset.pane !== name;
      for (const b of el.querySelectorAll(".st-tabs [data-st-tab]")) b.classList.toggle("on", b.dataset.stTab === name);
      if (name === "glossary") el.querySelector(".st-search")?.focus();
    };
    el.addEventListener("click", (e) => {
      const t = e.target;
      if (t === el || t.closest('[data-st="close"]')) return el.remove();
      const tabBtn = t.closest("[data-st-tab]");
      if (tabBtn) return show(tabBtn.dataset.stTab);
      if (t.closest('[data-st="save"]')) window.CornSaveMove?.show(); // takes this dialog's place
      if (t.closest('[data-st="howto"]')) { el.remove(); window.CornMatchScreens?.showHowTo(); }
      if (t.closest('[data-st="replay"]')) { el.remove(); window.CornReplay?.openFile(); }
      if (t.closest('[data-st="puzzles"]')) { el.remove(); window.CornPuzzles?.menu(); }
    });
    el.addEventListener("input", (e) => {
      const t = e.target, k = t.dataset.st, S = sm()?.settings;
      if (t.classList.contains("st-search")) {
        const q = t.value.trim().toLowerCase();
        for (const row of el.querySelectorAll(".st-entry")) row.hidden = q && !row.dataset.q.includes(q);
        return;
      }
      if (k === "sound" && S) S.muted = !t.checked;
      if (k === "volume" && S) { S.volume = +t.value; S.muted = false; el.querySelector('[data-st="sound"]').checked = true; }
      if (k === "motion" && S) S.motion = t.checked;
      if (k === "speed" && S) S.speed = +t.value;
      if (["sound", "volume", "motion", "speed"].includes(k)) sm()?.apply?.();
      if (k === "music") { settings.music = t.checked; if (t.checked) start(); }
      if (k === "musicVolume") { settings.musicVolume = +t.value; settings.music = true; el.querySelector('[data-st="music"]').checked = true; start(); }
      if (k === "cutins") localStorage.setItem("cornCutins", t.value);
      if (k === "spellCutins") localStorage.setItem("cornSpellCutins", t.checked ? "on" : "off");
      if (k === "leaderVideo") localStorage.setItem("cornLeaderVideo", t.checked ? "on" : "off");
      if (k === "menuSounds") { window.CornUiSounds?.setOn(t.checked); window.CornUiSounds?.play("on"); }
      if (k === "warn") localStorage.setItem("cornEndTurnWarn", t.checked ? "on" : "off");
      if (k === "intents") { localStorage.setItem("cornBotIntents", t.checked ? "on" : "off"); try { render(); } catch {} }
      if (k === "tips") { if (t.checked) window.CornMatchScreens?.resetHints?.(); else localStorage.setItem("cornHintsOff", "1"); }
      if (k === "symbols" || k === "largeText") { settings[k] = t.checked; applyLook(); try { if (typeof render === "function") render(); } catch {} }
      save();
      volume();
    });
    el.addEventListener("change", (e) => { if (e.target.dataset.st === "volume") sm()?.play?.("thud"); });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") el.remove(); });
    document.body.appendChild(el);
    show(tab);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "?" || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (document.getElementById("stDialog")) document.getElementById("stDialog").remove(); else open("glossary");
  });

  // ---- optional turn timer ------------------------------------------------------------------
  // Chosen in Match Setup's Rules box and kept in the match setup, so online guests, Rematch and
  // the next game of a series use it too. When it runs out, the player whose screen it is (online,
  // the active player's own client) ends the turn. Bots are never timed.
  // v0.190.2: first in the Rules box, with 30 s, 5 min and a custom length (10 s to 10 min).
  const TIMER_PRESETS = [0, 30, 60, 90, 120, 180, 300];
  const timerLabel = (s) => (s === 0 ? "Off" : s < 120 ? `${s} seconds` : `${s / 60} minutes`);
  function timerSeconds() {
    const sel = document.getElementById("setupTurnTimer");
    if (!sel) return 0;
    if (sel.value !== "custom") return Number(sel.value) || 0;
    const n = Math.round(Number(document.getElementById("setupTurnTimerCustom")?.value) || 0);
    return n > 0 ? Math.max(10, Math.min(600, n)) : 0;
  }
  function addTimerOption() {
    const rules = document.getElementById("setupStartingMana")?.closest("fieldset");
    if (!rules) return;
    let label = document.getElementById("setupTurnTimer")?.closest("label");
    if (!label) {
      label = document.createElement("label");
      label.className = "st-timer-field";
      label.innerHTML = `Turn timer <span class="st-timer-row"><select id="setupTurnTimer">${TIMER_PRESETS.map((s) => `<option value="${s}">${timerLabel(s)}</option>`).join("")}<option value="custom">Custom…</option></select>` +
        `<span class="st-timer-custom" hidden><input id="setupTurnTimerCustom" type="number" min="10" max="600" step="5" inputmode="numeric" aria-label="Custom turn length in seconds"> seconds</span></span>`;
      const sel = label.querySelector("select"), custom = label.querySelector("#setupTurnTimerCustom"), wrap = label.querySelector(".st-timer-custom");
      const saved = localStorage.getItem("cornTurnTimer") || "0";
      sel.value = TIMER_PRESETS.includes(Number(saved)) && saved !== "custom" ? String(Number(saved)) : "custom";
      custom.value = localStorage.getItem("cornTurnTimerCustom") || (sel.value === "custom" && Number(saved) ? saved : "45");
      const sync = () => { wrap.hidden = sel.value !== "custom"; };
      sync();
      sel.addEventListener("change", () => { localStorage.setItem("cornTurnTimer", sel.value); sync(); if (sel.value === "custom") custom.focus(); });
      custom.addEventListener("change", () => {
        const n = Math.max(10, Math.min(600, Math.round(Number(custom.value) || 45)));
        custom.value = n; localStorage.setItem("cornTurnTimerCustom", String(n));
      });
    }
    // Keep it first in Rules, right under the heading, even after other modules add their own rows.
    const legend = rules.querySelector(":scope > legend");
    const first = legend ? legend.nextElementSibling : rules.firstElementChild;
    if (first !== label) (legend ? legend.after(label) : rules.prepend(label));
  }
  if (typeof readSetupConfig === "function" && !readSetupConfig.__timer) {
    const prev = readSetupConfig;
    window.readSetupConfig = function () {
      const cfg = prev.apply(this, arguments);
      const sec = timerSeconds();
      if (cfg && typeof cfg === "object") cfg.turnTimer = sec > 0 ? sec : 0;
      return cfg;
    };
    window.readSetupConfig.__timer = true;
  }
  // v0.199.1: on wide screens the board (z-index 100) covered the clock, so it ran without being seen.
  // It now sits above the board, beside the banner of the player whose turn it is.
  function placeTimer(el) {
    const wide = document.body.classList.contains("bf-wide");
    const banner = wide ? document.querySelector("#leaderBanners .lb-banner.active") : null;
    const r = banner?.getBoundingClientRect();
    const beside = !!r && r.width > 0;
    el.classList.toggle("beside", beside);
    const right = beside && banner.classList.contains("right");
    const left = !beside ? "" : right ? `${Math.round(r.left - 8)}px` : `${Math.round(r.right + 8)}px`;
    // Bottom banners (3 or more players) stand next to their Leader's tile: there the clock goes by the lower edge.
    const low = beside && r.top + r.height / 2 > window.innerHeight * 0.45;
    const top = beside ? `${Math.round(low ? r.bottom - 40 : Math.max(4, r.top + 4))}px` : "";
    el.classList.toggle("right", right);
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== top) el.style.top = top;
  }
  const turnClock = { key: null, endsAt: 0 };
  function botSeats() { return String(state?.matchSetup?.botControls || "").split(/[,\s]+/).filter(Boolean); }
  function timerTick() {
    let el = document.getElementById("stTimer");
    let sec = 0;
    try { sec = Number(state?.matchSetup?.turnTimer) || 0; } catch {}
    const seat = typeof state !== "undefined" ? state?.activePlayer : null;
    const setupOpen = document.getElementById("setupScreen") && !document.getElementById("setupScreen").classList.contains("hidden");
    const titleOpen = document.getElementById("titleScreen") && !document.getElementById("titleScreen").hidden && getComputedStyle(document.getElementById("titleScreen")).display !== "none";
    const live = sec > 0 && seat && !state.winner && !setupOpen && !titleOpen;
    const isBot = botSeats().includes(seat) || window.CornPlanner?.seatOverride?.[seat] === "bot";
    const online = window.CornOnline?.session;
    if (!live || isBot || window.__CORN_SIM__ || state.harvestRun) {
      if (el) el.hidden = true;
      turnClock.key = null;
      return;
    }
    const key = `${state.turnNumber}|${seat}`;
    if (turnClock.key !== key) { turnClock.key = key; turnClock.endsAt = Date.now() + sec * 1000; }
    // The clock waits while the match-start splash, How to play or this dialog is open.
    if (document.getElementById("msVs") || document.getElementById("msHowTo") || document.getElementById("stDialog")) turnClock.endsAt = Math.min(turnClock.endsAt + 500, Date.now() + sec * 1000);
    const left = Math.max(0, Math.ceil((turnClock.endsAt - Date.now()) / 1000));
    if (!el) {
      el = document.createElement("div");
      el.id = "stTimer";
      el.setAttribute("aria-live", "off");
      document.body.appendChild(el);
    }
    el.hidden = false;
    placeTimer(el);
    el.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    // Red for the last 10 seconds (or the last third of a short turn), with one warning bell.
    const lowAt = Math.min(10, Math.max(5, Math.floor(sec / 3)));
    const low = left <= lowAt && left > 0;
    el.classList.toggle("low", left <= lowAt);
    const hears = online?.active ? online.assignedPlayer === seat : true;
    if (low && turnClock.warned !== key && hears) { turnClock.warned = key; try { window.CornSoundMotion?.play?.("timerWarn"); } catch {} }
    if (left > 0) return;
    // Time's up. Online, only the active player's own client ends the turn (and sends it).
    const mine = online?.active ? online.roomStarted && online.assignedPlayer === seat && !online.pendingAction : true;
    if (!mine || turnClock.fired === key) return;
    turnClock.fired = key;
    try {
      if (typeof setMessage === "function") setMessage("Time's up: the turn ends.");
      endTurn();
      if (online?.active) window.CornOnline.commitTimedOut?.();
      else if (typeof render === "function") render();
    } catch (error) { console.error(error); }
  }
  setInterval(timerTick, 500);

  // A Settings button next to How to play on the title screen and on Match Setup.
  function addButtons() {
    addTimerOption();
    const foot = document.querySelector("#titleScreen .ts-foot");
    if (foot && !foot.querySelector('[data-st-open]')) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.stOpen = "1"; b.textContent = "Settings";
      b.addEventListener("click", () => open());
      foot.insertBefore(b, foot.children[1] || null);
    }
    const how = document.getElementById("tsHowBtn");
    if (how && !document.getElementById("stSetupBtn")) {
      const b = document.createElement("button");
      b.type = "button"; b.id = "stSetupBtn"; b.textContent = "Settings";
      b.addEventListener("click", () => open());
      how.insertAdjacentElement("afterend", b);
    }
  }
  addButtons();
  document.addEventListener("DOMContentLoaded", addButtons);
  setTimeout(addButtons, 1500);

  const style = document.createElement("style");
  style.textContent = `
    #stDialog { position: fixed; inset: 0; z-index: 9900; display: grid; place-items: center; padding: 14px; background: rgba(8,6,3,.72); backdrop-filter: blur(3px); }
    #stDialog .st-card { width: min(620px, 96vw); max-height: 90vh; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden; color: #f3e7c9; font: 14px/1.45 system-ui, sans-serif;
      background: linear-gradient(rgba(22,15,7,.97), rgba(12,9,5,.98)); border: 1px solid #c99a3a; box-shadow: 0 14px 50px rgba(0,0,0,.7); }
    #stDialog .st-tabs { display: flex; gap: 4px; padding: 10px 12px 0; border-bottom: 1px solid rgba(214,172,84,.3); }
    #stDialog .st-tabs button { all: unset; cursor: pointer; padding: 8px 14px; border-radius: 8px 8px 0 0; font: 700 15px Georgia, serif; color: #cdbb90 !important; background: none !important; }
    #stDialog .st-tabs button.on { color: #f6d77a !important; background: rgba(214,172,84,.15) !important; }
    #stDialog .st-tabs .st-x { margin-left: auto; font-size: 16px; }
    #stDialog .st-pane { padding: 6px 18px 18px; overflow: auto; }
    #stDialog .st-pane[hidden] { display: none; }
    #stDialog h3 { margin: 14px 0 6px; font: 700 16px Georgia, serif; color: #f6d77a; }
    #stDialog label { display: flex; align-items: center; gap: 10px; margin: 6px 0; }
    #stDialog input[type=range] { flex: 1; max-width: 260px; accent-color: #d9a93e; }
    #stDialog input[type=checkbox] { accent-color: #d9a93e; }
    #stDialog .st-row { display: flex; gap: 8px; flex-wrap: wrap; }
    #stDialog .st-row button { all: unset; cursor: pointer; padding: 7px 14px; border-radius: 8px; font-weight: 700; border: 1px solid #8a6d33; background: rgba(16,11,5,.8) !important; color: #f3e7c9 !important; }
    #stDialog .st-search { width: 100%; box-sizing: border-box; margin: 12px 0 8px; padding: 9px 12px; border-radius: 8px; border: 1px solid #8a6d33; background: rgba(0,0,0,.35); color: #f3e7c9; font-size: 14px; }
    #stDialog .st-entry { padding: 7px 0; border-bottom: 1px solid rgba(214,172,84,.15); }
    #stDialog .st-entry[hidden] { display: none; }
    #stDialog .st-entry b { color: #f6d77a; font: 700 14.5px Georgia, serif; }
    #stDialog .st-entry small { margin-left: 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; opacity: .6; }
    #stDialog .st-entry p { margin: 2px 0 0; }
    body.st-terrain-symbols #boardSvg .terrain-icon:not(.plains) { display: block !important; opacity: 1 !important; font: 900 22px/1 system-ui, sans-serif !important;
      fill: #fff !important; stroke: #000 !important; stroke-width: 3px !important; paint-order: stroke !important; pointer-events: none; }
    body.st-large-text :is(#cg77Rail, aside.side-panel, #message, #stDialog .st-card, #msHowTo > *, #vicScreen .vic-card, #hrOverlay .hr-panel, #setupScreen .setup-card, #decksScreenV154 > *, .op-bubble, #opGallery) { zoom: 1.15; }
    body.st-large-text #hand { zoom: 1.08; }
    #stTimer { --st-x: -50%; position: fixed; top: 64px; left: 50%; transform: translateX(var(--st-x)); z-index: 115; padding: 4px 12px; border-radius: 14px; pointer-events: none;
      font: 700 15px/1.2 system-ui, sans-serif; color: #f6d77a; background: rgba(16,11,5,.85); border: 1px solid #8a6d33; }
    #stTimer.beside { --st-x: 0%; font-size: 20px; padding: 5px 14px; border-radius: 18px; font-variant-numeric: tabular-nums; box-shadow: 0 4px 14px rgba(0,0,0,.6); }
    #stTimer.beside.right { --st-x: -100%; }
    #stTimer[hidden] { display: none; }
    .st-timer-row { display: flex; gap: 8px; align-items: center; } .st-timer-row select { flex: 1; } .st-timer-custom { display: flex; gap: 6px; align-items: center; white-space: nowrap; } .st-timer-custom[hidden] { display: none; } .st-timer-custom input { width: 78px; }
    #stTimer.low { color: #fff; background: #9b2b1d; border-color: #e0664f; animation: stPulse .8s ease-in-out infinite alternate; }
    @keyframes stPulse { to { transform: translateX(var(--st-x)) scale(1.08); } }
    /* v0.165 backdrops: Match Setup (a gathering when you're in an online room) and My Decks (a library). */
    #setupScreen { background: linear-gradient(rgba(10,8,4,.55), rgba(10,8,4,.8)), url("assets/harvest/hr_scene_camp.webp") center / cover no-repeat fixed !important; }
    body.v111-online-active #setupScreen { background: linear-gradient(rgba(10,8,4,.66), rgba(10,8,4,.84)), url("assets/harvest/hr_event_festival.webp") center / cover no-repeat fixed !important; }
    #decksScreenV154 { background: linear-gradient(rgba(12,9,5,.55), rgba(12,9,5,.8)), url("assets/harvest/hr_event_library.webp") center / cover no-repeat fixed !important; }
  `;
  document.head.appendChild(style);

  window.CornSettings = { open, settings, turnClock, entries, start, MODES, musicMode: () => ({ mode: currentMode(), bossFight }), glossary: () => open("glossary") };
})();
