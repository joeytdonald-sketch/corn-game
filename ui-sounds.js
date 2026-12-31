// Menu sounds: one small family of clicks for every button outside the board.
//
// Made in code like the game's other sounds (no files to download), and tuned to look like they sound: carved stone,
// warm bronze and parchment. Every click is built from the same three layers, so the menus feel like one object:
//   a body (the weight of what you press), a contact (the first few thousandths of a second), and a little bronze ringing on.
// They share a small room (a short echo), and each click varies slightly in pitch so repeats don't sound like a machine.
// One listener on the page picks the sound from what was clicked, so new screens get sounds without asking for them.
// They follow the game's Sound effects switch and volume, and have a switch of their own in Settings.
(function () {
  "use strict";
  const SM = window.CornSoundMotion;
  if (!SM?.output) return;
  const KEY = "cornMenuSounds";
  const isOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
  const setOn = (on) => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {} };
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---- the instrument: works on a live or an offline audio context (the test page draws and measures the sounds) ----------
  function kit(ctx, out) {
    const bus = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver(), soft = ctx.createBiquadFilter();
    const n = Math.floor(ctx.sampleRate * 0.7), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; d[i] = low * Math.pow(1 - i / n, 5); } }
    room.buffer = ir;
    soft.type = "lowpass"; soft.frequency.value = 7800; soft.Q.value = 0.4;
    dry.gain.value = 1; wet.gain.value = 0.2; bus.gain.value = 0.85;
    bus.connect(soft); soft.connect(dry).connect(out); soft.connect(room); room.connect(wet).connect(out);
    const hissBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), h = hissBuf.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    const env = (g, t, peak, attack, dur) => { g.gain.setValueAtTime(0.00001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.00001, t + dur); };
    const pan = (x) => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = x; p.connect(bus); return p; };
    const sine = (to, t, f, end, dur, peak, attack = 0.002, type = "sine") => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (end) o.frequency.exponentialRampToValueAtTime(end, t + dur * 0.7); env(g, t, peak, attack, dur); o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02); };
    const air = (to, t, f, end, q, dur, peak, attack = 0.002, type = "bandpass") => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hissBuf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (end) b.frequency.exponentialRampToValueAtTime(end, t + dur); env(g, t, peak, attack, dur); s.connect(b).connect(g).connect(to); s.start(t, rand(0, 0.6)); s.stop(t + dur + 0.02); };
    // Bronze: the uneven overtones of a small struck bar, the high ones dying first.
    const bronze = (to, t, f, dur, peak) => [[1, 1, 1], [2.756, 0.42, 0.55], [5.404, 0.16, 0.28]].forEach(([r, a, d]) => { if (f * r < 9000) sine(to, t, f * r, null, dur * d, peak * a, 0.0015); });
    const stone = (to, t, f, peak, dur = 0.085) => { sine(to, t, f, f * 0.62, dur, peak, 0.0015); sine(to, t, f * 2.3, f * 1.7, dur * 0.45, peak * 0.3, 0.001, "triangle"); };
    const contact = (to, t, f, peak) => air(to, t, f, null, 1.1, 0.014, peak, 0.0008);
    return { pan, sine, air, bronze, stone, contact };
  }

  const FACTION_NOTE = { Humanum: 392, Nereids: 440, Elphin: 523.25, Daemons: 293.66, Sylphs: 587.33, Duneborn: 349.23, Dwarves: 261.63 };
  const SOUNDS = {
    // A fingertip on felt, for resting on a big tile. Barely there.
    hover: (k, o, t, p) => { k.air(o, t, 1500 * p, 1100, 1.2, 0.035, 0.045, 0.006); k.sine(o, t, 520 * p, 470, 0.05, 0.022, 0.006); },
    // The everyday button.
    tap: (k, o, t, p) => { k.stone(o, t, 330 * p, 0.3); k.contact(o, t, 2300 * p, 0.22); k.bronze(o, t + 0.003, 1175 * p, 0.2, 0.022); },
    // Gold buttons: Start, Save, New deck. More weight, and two bronze notes a fifth apart.
    gold: (k, o, t, p) => { k.stone(o, t, 215 * p, 0.42, 0.13); k.contact(o, t, 1700 * p, 0.24); k.bronze(o, t + 0.006, 587.3, 0.75, 0.07); k.bronze(o, t + 0.075, 880, 0.9, 0.055); },
    // The four big tiles on the title: a stone slab going home, then the hall behind it opening.
    slab: (k, o, t, p) => { k.sine(o, t, 118 * p, 52, 0.34, 0.55, 0.003); k.stone(o, t, 240 * p, 0.3, 0.1); k.contact(o, t, 1300, 0.3); k.air(o, t + 0.02, 420, 1500, 0.8, 0.42, 0.05, 0.13); k.bronze(o, t + 0.05, 293.7, 1.3, 0.075); k.bronze(o, t + 0.11, 440, 1.2, 0.05); },
    // Back, Close, Cancel: the same stone, lower, stepping down.
    back: (k, o, t, p) => { k.stone(o, t, 270 * p, 0.26); k.contact(o, t, 1500 * p, 0.14); k.stone(o, t + 0.055, 195 * p, 0.2, 0.1); },
    // Tabs and filters: a page corner turned.
    tab: (k, o, t, p) => { k.air(o, t, 2600 * p, 4200, 1, 0.05, 0.1, 0.012); k.stone(o, t + 0.016, 430 * p, 0.17, 0.06); },
    on: (k, o, t, p) => { k.stone(o, t, 330 * p, 0.22, 0.06); k.bronze(o, t + 0.045, 880, 0.3, 0.05); },
    off: (k, o, t, p) => { k.stone(o, t, 330 * p, 0.22, 0.06); k.bronze(o, t + 0.045, 587.3, 0.24, 0.045); },
    // A slider passing a notch.
    notch: (k, o, t, p) => { k.contact(o, t, 3000 * p, 0.09); k.sine(o, t, 900 * p, 700, 0.025, 0.05); },
    // Looking at a card: it lifts off the table.
    card: (k, o, t, p) => { k.air(o, t, 1500 * p, 5200, 0.9, 0.085, 0.17, 0.022); k.stone(o, t + 0.05, 480 * p, 0.12, 0.05); },
    // Into the deck: a card slides and lands on the pile. The pile answers a little higher as it fills.
    add: (k, o, t, p, fill = 0.5) => { k.air(o, t, 4200 * p, 1700, 0.9, 0.075, 0.2, 0.014); k.stone(o, t + 0.062, (250 + 110 * fill) * p, 0.36, 0.09); k.contact(o, t + 0.062, 1900, 0.18); k.bronze(o, t + 0.066, 659.3 + 329.7 * fill, 0.32, 0.03); },
    // Out of it: drawn off the pile, and gone.
    remove: (k, o, t, p) => { k.stone(o, t, 290 * p, 0.2, 0.06); k.air(o, t + 0.012, 1900 * p, 5000, 0.9, 0.11, 0.16, 0.03); },
    // An emblem on the title: struck metal, each faction with its own note.
    emblem: (k, o, t, p, f = 392) => { k.stone(o, t, 260 * p, 0.24, 0.07); k.contact(o, t, 2500, 0.14); k.bronze(o, t + 0.002, f, 1.1, 0.13); k.sine(o, t + 0.01, f / 2, null, 0.7, 0.05, 0.01); },
    // Delete and other things you can't take back.
    grave: (k, o, t, p) => { k.sine(o, t, 105 * p, 46, 0.3, 0.5, 0.003); k.air(o, t, 700, 220, 0.8, 0.2, 0.18, 0.003); k.stone(o, t + 0.05, 160, 0.2, 0.12); },
    // Not possible: two dull knocks. No buzzer.
    no: (k, o, t, p) => { k.stone(o, t, 165 * p, 0.32, 0.07); k.stone(o, t + 0.09, 146 * p, 0.3, 0.09); }
  };

  // ---- playing ----------------------------------------------------------------------------------------------------------
  let live = null, last = {};
  function play(name, { x = null, extra } = {}) {
    if (!SOUNDS[name] || !isOn() || SM.settings.muted || window.CornSim?.running || window.top !== window) return false;
    const now = performance.now();
    if (now - (last[name] || -1e9) < (name === "hover" ? 70 : 28)) return false;
    last[name] = now;
    history.push(name); if (history.length > 60) history.shift();
    const o = SM.output();
    if (!o) return false;
    const go = () => {
      if (o.ctx.state !== "running") return;
      if (!live || live.ctx !== o.ctx) live = { ctx: o.ctx, k: kit(o.ctx, o.out) };
      const side = x == null ? 0 : Math.max(-0.35, Math.min(0.35, (x / innerWidth - 0.5) * 0.7)); // heard a little from where it was clicked
      SOUNDS[name](live.k, live.k.pan(side), o.ctx.currentTime + 0.004, rand(0.97, 1.03), extra);
    };
    // The very first click also has to wake the browser's audio.
    if (o.ctx.state === "running") go(); else if (name !== "hover") o.ctx.resume().then(go).catch(() => {});
    return true;
  }
  const history = [];

  // ---- what was clicked, and what that sounds like ------------------------------------------------------------------------
  const PRESS = "button, [role=button], [role=tab], summary, a[href], label, input[type=checkbox], input[type=radio], select";
  const deckFill = () => { const m = /(\d+)\s*\/\s*(\d+)/.exec(document.querySelector("#decksScreenV154 .dk-unfold[data-fold=deck]")?.textContent || ""); return m ? Math.min(1, m[1] / (m[2] || 1)) : 0.5; };
  function soundFor(el) {
    const is = (s) => el.matches(s), text = (el.getAttribute("aria-label") || el.textContent || "").trim();
    if (is("#boardEndTurnV072, #endTurnBtn, #v062BigEndTurn")) return null;             // the turn has its own sound
    if (is("[data-leader-strike], [data-pk-act=open], [data-pk-act=test], [data-pk-again], .pk-pack")) return ["gold"];
    if (el.closest(".pk-stage, .pk-reveal") && !is("[data-pk-done], [data-pk-all]")) return null; // packs being opened have theirs
    if (is("#titleScreen .ts-mode")) return ["slab"];
    if (is("#titleScreen .ts-factions button")) return ["emblem", FACTION_NOTE[text.replace(/^Show /, "")] || FACTION_NOTE[el.title] || 392];
    if (el.closest("#setupScreen") && !el.closest("summary")) { const f = Object.keys(FACTION_NOTE).find((n) => text.includes(n)); if (f && el.querySelector("img")) return ["emblem", FACTION_NOTE[f]]; }
    if (is("label")) return null;                                                         // its checkbox is clicked too
    if (is("input[type=checkbox], input[type=radio]")) return [el.checked ? "on" : "off"];
    if (is("select")) return ["tab"];
    if (is("[data-add], [data-pv-add], [data-plus]")) return is(".full") ? ["no"] : ["add", deckFill()];
    if (is("[data-minus], [data-remove], [data-rm]") || /^[−–-]$/.test(text)) return ["remove"];
    if (/^\+$/.test(text)) return ["add", deckFill()];
    if (is(".dk-danger, .danger") || /^(delete|abandon|concede|give up)\b/i.test(text)) return ["grave"];
    if (is("[data-preview], [data-leader-view], .traditional-card, .dk-rn")) return ["card"];
    if (is("[data-dk=close], [data-dk=back], [data-pv-close], [data-pk-x], [data-pk-act=close], [data-st=close], .st-x, [data-fm=quit], [data-fm=hide]") || /^(✕|×|x|close|back|cancel|leave|done|skip|main menu|not now|← .*|‹ .*)$/i.test(text)) return ["back"];
    if (is("[role=tab], [data-cost], [data-addto], [data-fold], [data-tab-btn], [data-pk-tab], [data-st-tab], [aria-pressed], summary") || el.closest(".dk-chips, .pk-tabs, .st-tabs")) return ["tab"];
    if (is(".dk-primary, .primary, .primary-action, .go, [data-fm=start], [data-fm=bot], #setupStartBtn, #v111CreateRoomBtn") || /^(start|play|begin|fight|continue|new deck|save|create room|join)\b/i.test(text)) return ["gold"];
    return ["tap"];
  }
  addEventListener("click", (e) => {
    const el = e.target?.closest?.(PRESS);
    if (!el || el.closest("svg") || (!e.isTrusted && !window.CornUiSounds.testing)) return; // the board speaks for itself; scripts stay silent
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return;
    const s = soundFor(el);
    if (s) play(s[0], { x: e.clientX || null, extra: s[1] });
  }, true);
  // A press on a switched-off button says so. (Browsers send no click for these.)
  addEventListener("pointerdown", (e) => {
    const el = e.target?.closest?.("button");
    if (el?.disabled && !el.closest("svg")) play("no", { x: e.clientX });
  }, true);
  addEventListener("change", (e) => { if (e.isTrusted && e.target?.matches?.("select")) play("tab"); }, true);
  let notch = "";
  addEventListener("input", (e) => {
    const el = e.target;
    if (!el?.matches?.("input[type=range]")) return;
    const at = `${el.dataset.st || el.id}:${Math.round(((el.value - el.min) / ((el.max - el.min) || 1)) * 20)}`;
    if (at !== notch) { notch = at; play("notch"); }
  }, true);
  // Resting the mouse: only on the big things, only with a mouse.
  let over = null;
  addEventListener("pointerover", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const el = e.target?.closest?.("#titleScreen .ts-mode, #titleScreen .ts-factions button, #titleScreen .ts-foot button, #fmOffer button, #decksScreenV154 .dk-card") || null;
    if (el === over) return;
    over = el;
    if (el && !el.disabled) play("hover", { x: e.clientX });
  }, true);

  window.CornUiSounds = { play, kit, SOUNDS, soundFor, history, isOn, setOn, testing: false };
})();
