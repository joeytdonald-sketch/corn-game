// v0.149.8 — Spells look and sound like their faction.
//
// Each cast is read from the action log ("P1 casts X from Unit", then
// "X resolves on Target"), so it plays the same for local play, the bot and
// online moves. The look and sound come from the spell's faction and what it
// does:
//   Humanum  attacks fly as arrows (a volley for area spells); healing,
//            blessings and edicts glow gold, with a holy chant.
//   Nereids  a wave of water flies and splashes.
//   Daemons  a fireball flies and bursts into flame, with a burning roar.
//   Sylphs   lightning cracks with static; wind spells blow a gust.
//   Elphin   arrows for shots and volleys, roots for snares, green bubbles
//            for poison, leaves and chimes for healing.
// With motion turned off only the sound plays.
(function () {
  "use strict";

  const COLORS = { Humanum: "#ffd76a", Nereids: "#4fc3ff", Daemons: "#ff6a1a", Sylphs: "#c9b8ff", Elphin: "#86e36b", Duneborn: "#e8b85c", Dwarves: "#f0a060" };
  let byName = null;
  let lastLogLength = 0;

  // v0.151: the game log is capped (it drops its oldest line once full), so its length
  // stops growing late in a match. Find the new lines by matching the old log's tail
  // against the new log's start, so sounds and effects keep playing all game.
  let lastLog = null;
  function newLogLines(log) {
    const prev = lastLog;
    lastLog = log.slice();
    if (!prev) return null;
    if (log.length >= prev.length && prev.every((l, i) => log[i] === l)) return log.slice(prev.length);
    for (let s = 1; s < prev.length; s++) {
      const n = prev.length - s;
      if (n > log.length) continue;
      let same = true;
      for (let i = 0; i < n; i++) if (prev[s + i] !== log[i]) { same = false; break; }
      if (same) return log.slice(n);
    }
    return null; // a new match or a resync: take things as they are
  }
  let firstFrame = true;
  let layer = null;

  function cardNamed(name) {
    if (!byName) {
      byName = new Map();
      for (const c of Object.values(window.CARD_DB || {})) if (c?.type === "Spell") byName.set(c.name, c);
    }
    return byName.get(name) || null;
  }

  function kindsOf(card) {
    let effects = [];
    try { effects = (typeof normalizedSpellEffects === "function" ? normalizedSpellEffects(card) : [card.effect]).filter(Boolean); } catch { /* ignore */ }
    return effects.map((e) => String(e.kind || "")).concat(effects.map((e) => String(e.status || "")));
  }

  // What a spell looks and sounds like: { look, sound }.
  function styleOf(card) {
    if (!card) return { look: "spark", sound: "whoosh" };
    const k = kindsOf(card);
    const has = (...names) => names.some((n) => k.some((x) => x === n || x.startsWith(n)));
    const hurts = has("damage", "area", "chain", "ignite", "heavens_wrath", "burning_pact");
    const mends = has("heal", "cleanse", "buff", "purge") && !hurts;
    const name = card.name;
    switch (card.faction) {
      case "Humanum":
        if (has("area") && hurts) return { look: "volley", sound: "spellVolley" };
        if (hurts) return { look: "arrow", sound: "spellArrow" };
        return { look: "holy", sound: "spellChant" };
      case "Nereids":
        if (has("summon_titan")) return { look: "wave", sound: "spellDeep" };
        if (mends) return { look: "bubbles", sound: "spellWaterHeal" };
        return { look: "wave", sound: "spellWater" };
      case "Daemons":
        if (has("sacrifice") && !hurts) return { look: "dark", sound: "spellDark" };
        return { look: "fire", sound: "spellFire" };
      case "Sylphs":
        if (has("crag") || /Avalanche/.test(name)) return { look: "quake", sound: "spellQuake" };
        if (/Wind|Gust|Gale|Shear/.test(name)) return { look: "gust", sound: "spellGust" };
        if (has("chain", "heavens_wrath", "area") || (hurts && !has("gust", "push"))) return { look: "lightning", sound: "spellLightning" };
        if (mends) return { look: "gust", sound: "spellBreeze" };
        return { look: "gust", sound: "spellGust" };
      case "Elphin":
        if (has("summon_titan")) return { look: "roots", sound: "spellQuake" };
        if (/Arrow|Volley|Shot|Moonshot|Strike|Ambush/.test(name)) return { look: has("area") ? "volley" : "arrow", sound: has("area") ? "spellVolley" : "spellArrow" };
        if (has("Poison", "poison") || /Toxic|Plague|Venom/.test(name)) return { look: "poison", sound: "spellPoison" };
        if (has("Root", "forest")) return { look: "roots", sound: "spellRoots" };
        if (mends || has("draw")) return { look: "leaves", sound: "spellNature" };
        return { look: "arrow", sound: "spellArrow" };
      case "Dwarves":
        if (/Cave|Sealed|Rampart/.test(name)) return { look: "quake", sound: "spellQuake" };
        if (has("draw") || /Book|Salvage/.test(name)) return { look: "spark", sound: "whoosh" };
        return { look: "fire", sound: "spellFire" };
      case "Duneborn":
        if (/Storm|Dunes|Desert|Sands|Entomb|Reclaim/.test(name)) return { look: "quake", sound: "spellQuake" };
        if (/Scorch|Sun|Oasis/.test(name)) return { look: "fire", sound: "spellFire" };
        if (mends || has("draw", "dune_read", "dune_veil")) return { look: "gust", sound: "spellBreeze" };
        return { look: "quake", sound: "spellQuake" };
      default:
        return { look: "spark", sound: "whoosh" };
    }
  }

  // ---------------------------------------------------------------- drawing
  function motionOn() {
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return window.CornSoundMotion?.settings?.motion !== false;
    } catch { return true; }
  }

  function installStyles() {
    if (document.getElementById("sfxStyles")) return;
    const style = document.createElement("style");
    style.id = "sfxStyles";
    style.textContent = `
      #sfxLayer { position: fixed; inset: 0; pointer-events: none; z-index: 140; overflow: hidden; }
      #sfxLayer svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .sfx-sprite { position: absolute; left: 0; top: 0; will-change: transform, opacity; }
    `;
    document.head.appendChild(style);
  }

  function ensureLayer() {
    if (layer?.isConnected) return layer;
    layer = document.createElement("div");
    layer.id = "sfxLayer";
    layer.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg"></svg>`;
    document.body.appendChild(layer);
    return layer;
  }

  function boardMetrics() {
    const board = document.getElementById("boardSvg");
    if (!board) return null;
    const group = board.querySelector("#tlLayer")?.parentNode || board.querySelector("polygon.hex")?.parentNode || board;
    const ctm = group.getScreenCTM?.();
    if (!ctm) return null;
    const a = axialToPixel({ q: 0, r: 0 });
    const b = axialToPixel({ q: 1, r: 0 });
    const hex = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(ctm.a, ctm.b);
    const at = (pos) => {
      const c = axialToPixel(pos);
      const pt = board.createSVGPoint();
      pt.x = c.x; pt.y = c.y;
      const p = pt.matrixTransform(ctm);
      return { x: p.x, y: p.y };
    };
    return { at, hex: Math.max(24, hex) };
  }

  const NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    ensureLayer().querySelector("svg").appendChild(el);
    return el;
  }
  function sprite(html, size) {
    const el = document.createElement("div");
    el.className = "sfx-sprite";
    el.style.width = el.style.height = `${size}px`;
    el.style.marginLeft = el.style.marginTop = `${-size / 2}px`;
    el.innerHTML = html;
    ensureLayer().appendChild(el);
    return el;
  }
  function run(el, frames, options) {
    const anim = el.animate(frames, Object.assign({ fill: "both" }, options));
    anim.onfinish = () => el.remove();
    return anim;
  }
  const move = (p, extra = "") => `translate(${p.x}px, ${p.y}px) ${extra}`;

  // A thing that flies from one hex to another along a low arc.
  function fly(html, size, from, to, { dur = 380, delay = 0, arc = 0.18, spin = false, scaleTo = 1 } = {}) {
    const el = sprite(html, size);
    const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    const frames = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const lift = Math.sin(Math.PI * t) * d * arc;
      const p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - lift };
      // Point along the arc: tilt up on the way out, down on the way in.
      const tilt = arc ? (0.5 - t) * -Math.atan(arc * 4) * 180 / Math.PI * Math.sign(to.x - from.x || 1) : 0;
      frames.push({ transform: move(p, `rotate(${spin ? angle + t * 540 : angle + tilt}deg) scale(${1 + (scaleTo - 1) * t})`), opacity: i === 8 ? 0.2 : 1 });
    }
    run(el, frames, { duration: dur, delay, easing: "linear" });
    return dur + delay;
  }

  function ring(at, color, r, { delay = 0, dur = 520, width = 4, from = 0.2 } = {}) {
    const c = svgEl("circle", { cx: at.x, cy: at.y, r, fill: "none", stroke: color, "stroke-width": width });
    c.style.transformOrigin = `${at.x}px ${at.y}px`;
    run(c, [{ transform: `scale(${from})`, opacity: 0.95 }, { transform: "scale(1)", opacity: 0 }], { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)" });
  }

  function particles(at, colors, count, spread, { delay = 0, dur = 650, size = 6, rise = 0, shape = "dot" } = {}) {
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      const s = size * (0.6 + Math.random() * 0.8);
      const html = shape === "leaf"
        ? `<svg viewBox="0 0 10 10" width="${s * 1.6}" height="${s * 1.6}"><path d="M5 0 C9 3 9 7 5 10 C1 7 1 3 5 0Z" fill="${color}"/></svg>`
        : `<div style="width:${s}px;height:${s}px;border-radius:50%;background:${color};box-shadow:0 0 ${s}px ${color}"></div>`;
      const el = sprite(html, s * 1.6);
      const a = Math.random() * Math.PI * 2;
      const dist = spread * (0.4 + Math.random() * 0.6);
      const end = { x: at.x + Math.cos(a) * dist, y: at.y + Math.sin(a) * dist * 0.75 - rise * (0.5 + Math.random()) };
      run(el, [
        { transform: move(at, "scale(0.4)"), opacity: 1 },
        { transform: move(end, `rotate(${Math.random() * 360}deg) scale(1)`), opacity: 0 }
      ], { duration: dur * (0.7 + Math.random() * 0.5), delay: delay + Math.random() * 80, easing: "cubic-bezier(.15,.7,.35,1)" });
    }
  }

  function glowAt(at, color, r, { delay = 0, dur = 900 } = {}) {
    const el = sprite(`<div style="width:100%;height:100%;border-radius:50%;background:radial-gradient(circle, ${color} 0%, ${color}88 35%, transparent 70%)"></div>`, r * 2);
    run(el, [
      { transform: move(at, "scale(0.3)"), opacity: 0 },
      { transform: move(at, "scale(1)"), opacity: 0.95, offset: 0.35 },
      { transform: move(at, "scale(1.15)"), opacity: 0 }
    ], { duration: dur, delay, easing: "ease-out" });
  }

  function lightning(from, to, { delay = 0, color = "#e8f4ff" } = {}) {
    const pts = [];
    const n = 9;
    const nx = -(to.y - from.y), ny = to.x - from.x;
    const len = Math.hypot(nx, ny) || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const jitter = i === 0 || i === n ? 0 : (Math.random() - 0.5) * Math.min(46, len * 0.22);
      pts.push(`${from.x + (to.x - from.x) * t + nx / len * jitter},${from.y + (to.y - from.y) * t + ny / len * jitter}`);
    }
    const glow = svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: "#9f7bff", "stroke-width": 9, "stroke-linejoin": "round", opacity: 0 });
    const core = svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: color, "stroke-width": 3, "stroke-linejoin": "round", opacity: 0 });
    for (const el of [glow, core]) {
      run(el, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.3, offset: 0.3 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: 420, delay });
    }
    glow.style.filter = "blur(3px)";
  }

  const ARROW = (color) => `<svg viewBox="0 0 60 14" width="60" height="14" style="margin-top:23px"><line x1="4" y1="7" x2="50" y2="7" stroke="#d9c39a" stroke-width="2.4"/><path d="M60 7 L48 2 L50 7 L48 12Z" fill="#e8e8ef" stroke="#555" stroke-width=".6"/><path d="M2 2 L12 7 L2 12 L6 7Z" fill="${color}"/></svg>`;
  const ORB = (inner, outer) => `<div style="width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 40% 40%, #fff 0%, ${inner} 30%, ${outer} 65%, transparent 72%);filter:drop-shadow(0 0 8px ${outer})"></div>`;

  function play(look, faction, from, to, hex, extraTargets) {
    const color = COLORS[faction] || "#fff";
    const same = !from || Math.hypot(to.x - from.x, to.y - from.y) < 4;
    const r = hex * 0.55;
    switch (look) {
      case "arrow": {
        const hit = same ? 0 : fly(ARROW(color), 60, from, to, { dur: 360, arc: 0.12 });
        particles(to, ["#e8d9b0", "#9a8460"], 6, r * 0.6, { delay: hit, size: 4 });
        break;
      }
      case "volley": {
        let hit = 0;
        for (let i = 0; i < 5; i++) {
          const spot = { x: to.x + (Math.random() - 0.5) * r * 1.6, y: to.y + (Math.random() - 0.5) * r * 1.2 };
          hit = same ? 0 : fly(ARROW(color), 60, { x: from.x + (Math.random() - 0.5) * 14, y: from.y }, spot, { dur: 460, delay: i * 70, arc: 0.3 });
          particles(spot, ["#e8d9b0", "#9a8460"], 3, r * 0.35, { delay: hit, size: 3 });
        }
        break;
      }
      case "holy":
        glowAt(to, "#fff3b8", r * 1.5, { dur: 1100 });
        for (let i = 0; i < 6; i++) {
          const ray = sprite(`<div style="width:4px;height:${r * 1.6}px;margin:0 auto;background:linear-gradient(to top, transparent, #ffe9a0, transparent)"></div>`, r * 1.6);
          run(ray, [{ transform: move(to, `rotate(${i * 30}deg) scaleY(0.2)`), opacity: 0 }, { transform: move(to, `rotate(${i * 30 + 15}deg) scaleY(1)`), opacity: 0.85, offset: 0.4 }, { transform: move(to, `rotate(${i * 30 + 25}deg) scaleY(1.1)`), opacity: 0 }], { duration: 1000, easing: "ease-out" });
        }
        particles(to, ["#fff6cf", "#ffd76a"], 10, r * 0.7, { rise: r * 0.9, dur: 1100, size: 4 });
        break;
      case "wave": {
        const hit = same ? 0 : fly(ORB("#bdf0ff", "#1a8fe0"), r * 0.9, from, to, { dur: 400, arc: 0.1, scaleTo: 1.3 });
        ring(to, "#7fd8ff", r * 1.3, { delay: hit, width: 5 });
        ring(to, "#e6fbff", r * 0.9, { delay: hit + 90, width: 3 });
        particles(to, ["#bdf0ff", "#4fc3ff", "#ffffff"], 14, r * 1.1, { delay: hit, rise: r * 0.5, size: 5 });
        break;
      }
      case "bubbles":
        glowAt(to, "#7fd8ff", r * 1.2);
        particles(to, ["#d6f6ff", "#7fd8ff"], 12, r * 0.5, { rise: r * 1.2, dur: 1100, size: 7 });
        break;
      case "fire": {
        const hit = same ? 0 : fly(ORB("#ffe27a", "#ff4d00"), r * 0.85, from, to, { dur: 380, arc: 0.08, scaleTo: 1.25 });
        glowAt(to, "#ff8a1a", r * 1.4, { delay: hit, dur: 700 });
        particles(to, ["#ffd25a", "#ff7a1a", "#ff3b00", "#5a1a00"], 18, r * 1.1, { delay: hit, rise: r * 0.9, size: 7 });
        break;
      }
      case "dark":
        glowAt(to, "#8a0f2a", r * 1.4, { dur: 900 });
        particles(to, ["#3a0012", "#a3122f", "#ff6a1a"], 12, r * 0.8, { rise: r * 0.8, dur: 900, size: 6 });
        break;
      case "lightning": {
        const chain = [from || to, to, ...extraTargets];
        const sky = { x: to.x + (Math.random() - 0.5) * 30, y: to.y - hex * 3 };
        if (same) lightning(sky, to);
        for (let i = 0; i < chain.length - 1; i++) if (chain[i] && chain[i + 1]) lightning(chain[i], chain[i + 1], { delay: i * 110 });
        chain.slice(1).forEach((p, i) => {
          glowAt(p, "#d9ccff", r, { delay: i * 110, dur: 500 });
          particles(p, ["#ffffff", "#c9b8ff", "#8fd3ff"], 8, r * 0.8, { delay: i * 110, size: 3, dur: 380 });
        });
        break;
      }
      case "gust": {
        if (!same) fly(`<svg viewBox="0 0 40 40" width="100%" height="100%"><path d="M6 20 C6 8 30 6 32 18 C34 28 18 30 18 22 C18 16 26 16 26 21" fill="none" stroke="#e8f6ff" stroke-width="3" stroke-linecap="round" opacity=".9"/></svg>`, r * 1.2, from, to, { dur: 450, arc: 0.05, spin: true });
        ring(to, "#e8f6ff", r * 1.2, { delay: same ? 0 : 450, width: 3, dur: 600 });
        particles(to, ["#ffffff", "#d7ecff"], 8, r, { delay: same ? 0 : 450, size: 4 });
        break;
      }
      case "quake":
        ring(to, "#b59a74", r * 1.6, { width: 7, dur: 700 });
        particles(to, ["#8a7356", "#b59a74", "#5e4e3a"], 16, r * 1.2, { rise: r * 0.4, size: 7 });
        break;
      case "roots":
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const tip = { x: to.x + Math.cos(a) * r, y: to.y + Math.sin(a) * r * 0.7 };
          const vine = svgEl("path", { d: `M${tip.x} ${tip.y} Q${(tip.x + to.x) / 2 + 8} ${(tip.y + to.y) / 2 - 8} ${to.x} ${to.y}`, fill: "none", stroke: i % 2 ? "#3f7a2a" : "#6bbf4a", "stroke-width": 4, "stroke-linecap": "round", "stroke-dasharray": 200, "stroke-dashoffset": 200 });
          run(vine, [{ strokeDashoffset: 200, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.5 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 1000, delay: i * 40, easing: "ease-out" });
        }
        particles(to, ["#86e36b", "#3f7a2a"], 8, r * 0.8, { shape: "leaf", size: 7 });
        break;
      case "poison": {
        const hit = same ? 0 : fly(ORB("#d9ff9a", "#5fae2a"), r * 0.6, from, to, { dur: 380, arc: 0.15 });
        glowAt(to, "#7acb2a", r * 1.1, { delay: hit, dur: 800 });
        particles(to, ["#b6f05a", "#5fae2a", "#2f5e14"], 12, r * 0.6, { delay: hit, rise: r * 0.9, size: 6, dur: 1000 });
        break;
      }
      case "leaves":
        glowAt(to, "#b8f59a", r * 1.2, { dur: 1000 });
        particles(to, ["#86e36b", "#c7f7a8", "#3f7a2a"], 12, r * 1.1, { shape: "leaf", rise: r * 0.6, size: 7, dur: 1100 });
        break;
      default:
        glowAt(to, color, r);
        particles(to, [color, "#fff"], 8, r * 0.8, { size: 4 });
    }
  }

  // ---------------------------------------------------------------- reading the log
  function unitPos(name, near, owner) {
    const units = (state.units || []).filter((u) => u.name === name);
    if (!units.length) return null;
    let best = units.find((u) => u.alive && (!owner || u.owner === owner)) || units[0];
    if (near && units.length > 1) {
      let bestD = Infinity;
      for (const u of units) {
        const d = Math.hypot(u.pos.q - near.q, u.pos.r - near.r);
        if (d < bestD) { bestD = d; best = u; }
      }
    }
    return best.pos;
  }

  function casts(lines) {
    const out = [];
    let current = null;
    for (const raw of lines) {
      const line = String(raw || "");
      let m;
      if ((m = /^(P[1-6]) casts (.+?) from (.+?) for \d+ Mana\./.exec(line))) {
        current = { seat: m[1], card: m[2], source: m[3], targets: [], hurt: [] };
        out.push(current);
      } else if (current && (m = /^(.+?) resolves on (.+?)\.$/.exec(line)) && m[1] === current.card) {
        current.targets.push(m[2]);
      } else if (current && (m = /^(.+?) takes \d+ .+? damage/.exec(line))) {
        if (!current.hurt.includes(m[1])) current.hurt.push(m[1]);
      } else if (/^(P[1-6]) (casts|plays|equips|ends|starts) /.test(line)) {
        current = null;
      }
    }
    return out;
  }

  function update() {
    if (typeof state === "undefined" || !Array.isArray(state?.log)) return;
    const log = state.log;
    const fresh = newLogLines(log);
    const reset = firstFrame || fresh === null;
    const lines = reset ? [] : fresh;
    lastLogLength = log.length;
    firstFrame = false;
    if (!lines.length || !motionOn()) return;
    const found = casts(lines);
    if (!found.length) return;
    const metrics = boardMetrics();
    if (!metrics) return;
    found.forEach((c, i) => {
      const card = cardNamed(c.card);
      if (!card) return;
      if (card.faction === "Dwarves" && card.finisher && window.CornSagaBoard) return; // v0.211.0 the Dwarf Sagas have their own board effect (saga-board.js)
      const { look } = styleOf(card);
      const sourcePos = unitPos(c.source, null, c.seat);
      const targetNames = c.targets.length ? c.targets : c.hurt.slice(0, 1);
      const targetPos = targetNames.length ? unitPos(targetNames[0], sourcePos) : sourcePos;
      if (!targetPos) return;
      const extra = c.hurt.filter((n) => n !== targetNames[0]).slice(0, 4).map((n) => unitPos(n, targetPos)).filter(Boolean).map(metrics.at);
      setTimeout(() => {
        try { play(look, card.faction, sourcePos ? metrics.at(sourcePos) : null, metrics.at(targetPos), metrics.hex, extra); } catch (error) { console.warn("Spell effects:", error); }
      }, i * 450);
    });
  }

  installStyles();
  if (typeof render === "function" && !render.__sfxWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Spell effects:", error); }
      return result;
    };
    render.__sfxWrapped = true;
  }

  window.CornSpellFx = {
    styleOf,
    soundFor: (name) => styleOf(cardNamed(name)).sound,
    play: (look, faction, from, to) => {
      const m = boardMetrics();
      if (m) play(look, faction, m.at(from), m.at(to), m.hex, []);
    }
  };
})();
