// v0.136 — Hits that feel like hits.
//
// After every redraw this compares each Unit with how it was before:
//   - An attacker lunges at its target and springs back.
//   - Damage pops up as a red "-N" over the Unit, which flashes; healing
//     pops up as a green "+N".
//   - A Unit that dies bursts into a puff of dust and sparks.
//   - A Leader that takes damage shakes the board, with a red flash at its edges.
// It reads the game state, so it works the same for local play, the bot and
// online moves. Effects sit in a layer over the page, so board redraws don't
// cut them short. With motion turned off (sound button, or the system's reduced
// motion setting) only the numbers show: no lunges, shakes or bursts.
(function () {
  "use strict";

  const VERSION = "0.136.0";
  const known = new Map(); // unit id -> { hp, pos, alive, leader, owner }
  let lastLogLength = 0;
  let firstFrame = true;
  let layer = null;

  function motionOn() {
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return window.CornSoundMotion?.settings?.motion !== false;
    } catch { return true; }
  }

  function installStyles() {
    if (document.getElementById("cfxStyles")) return;
    const style = document.createElement("style");
    style.id = "cfxStyles";
    style.textContent = `
      #cfxLayer { position: fixed; inset: 0; pointer-events: none; z-index: 125; overflow: hidden; }
      #cfxLayer .cfx-num {
        position: absolute; transform: translate(-50%, -50%); font: 900 22px/1 system-ui, sans-serif;
        letter-spacing: -.02em; paint-order: stroke; -webkit-text-stroke: 4px rgba(20, 6, 2, .9);
        animation: cfx-rise 1.05s cubic-bezier(.2, .8, .3, 1) forwards; white-space: nowrap;
      }
      #cfxLayer .cfx-num.dmg { color: #ff5a3c; }
      #cfxLayer .cfx-num.big { font-size: 30px; }
      #cfxLayer .cfx-num.heal { color: #7dff8a; -webkit-text-stroke-color: rgba(4, 30, 8, .9); }
      @keyframes cfx-rise {
        0% { opacity: 0; transform: translate(-50%, -20%) scale(.6); }
        15% { opacity: 1; transform: translate(-50%, -70%) scale(1.25); }
        30% { transform: translate(-50%, -85%) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -190%) scale(.95); }
      }
      #cfxLayer .cfx-puff { position: absolute; width: 0; height: 0; }
      #cfxLayer .cfx-puff i {
        position: absolute; left: 0; top: 0; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%;
        background: radial-gradient(circle, #fff3c8 0, #f0a040 45%, rgba(120, 60, 20, 0) 70%);
        animation: cfx-spark .6s ease-out forwards;
      }
      #cfxLayer .cfx-puff b {
        position: absolute; left: 0; top: 0; width: 46px; height: 46px; margin: -23px; border-radius: 50%;
        background: radial-gradient(circle, rgba(200, 190, 170, .55) 0, rgba(120, 110, 95, .35) 45%, rgba(80, 70, 60, 0) 70%);
        animation: cfx-smoke .75s ease-out forwards;
      }
      @keyframes cfx-spark { from { transform: translate(0, 0) scale(1); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) scale(.3); opacity: 0; } }
      @keyframes cfx-smoke { from { transform: scale(.4); opacity: .95; } to { transform: scale(1.7) translateY(-10px); opacity: 0; } }
      #cfxLayer .cfx-vignette {
        position: absolute; border-radius: 18px; box-shadow: inset 0 0 70px 18px rgba(220, 30, 20, .55);
        animation: cfx-vig .5s ease-out forwards;
      }
      @keyframes cfx-vig { from { opacity: 1; } to { opacity: 0; } }
    `;
    document.head.appendChild(style);
  }

  function ensureLayer() {
    if (layer?.isConnected) return layer;
    layer = document.createElement("div");
    layer.id = "cfxLayer";
    document.body.appendChild(layer);
    return layer;
  }

  // Where a hex's centre is on the screen right now.
  function screenAt(board, pos) {
    const group = board.querySelector("#tlLayer")?.parentNode || board.querySelector("polygon.hex")?.parentNode || board;
    const ctm = group.getScreenCTM?.();
    if (!ctm) return null;
    const c = axialToPixel(pos);
    const pt = board.createSVGPoint();
    pt.x = c.x; pt.y = c.y;
    const p = pt.matrixTransform(ctm);
    return { x: p.x, y: p.y };
  }

  function spawn(el, ms) {
    ensureLayer().appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function number(board, pos, text, cls, delay) {
    setTimeout(() => {
      const at = screenAt(board, pos);
      if (!at) return;
      const el = document.createElement("div");
      el.className = `cfx-num ${cls}`;
      el.textContent = text;
      el.style.left = `${at.x}px`;
      el.style.top = `${at.y - 18}px`;
      spawn(el, 1150);
    }, delay);
  }

  function puff(board, pos, delay) {
    setTimeout(() => {
      const at = screenAt(board, pos);
      if (!at) return;
      const el = document.createElement("div");
      el.className = "cfx-puff";
      el.style.left = `${at.x}px`;
      el.style.top = `${at.y}px`;
      el.appendChild(document.createElement("b"));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const d = 26 + Math.random() * 18;
        const s = document.createElement("i");
        s.style.setProperty("--dx", `${(Math.cos(a) * d).toFixed(1)}px`);
        s.style.setProperty("--dy", `${(Math.sin(a) * d - 8).toFixed(1)}px`);
        s.style.animationDelay = `${Math.random() * 60}ms`;
        el.appendChild(s);
      }
      spawn(el, 900);
    }, delay);
  }

  function tokenOf(board, id) {
    return board.querySelector(`g.unit-token[data-v067-unit-id="${CSS.escape(id)}"]`);
  }

  function flash(board, id, delay) {
    setTimeout(() => {
      const token = tokenOf(board, id);
      token?.animate([
        { filter: "brightness(2.4) saturate(.3) drop-shadow(0 0 6px #ff3a20)" },
        { filter: "none" }
      ], { duration: 320, easing: "ease-out" });
    }, delay);
  }

  function lunge(board, attacker, target) {
    const token = tokenOf(board, attacker.id);
    if (!token) return;
    const a = axialToPixel(attacker.pos);
    const b = axialToPixel(target);
    const dx = (b.x - a.x) * 0.32;
    const dy = (b.y - a.y) * 0.32;
    // Move a wrapper, not the token: the token's own transform places it on its tile.
    let wrap = token.parentNode;
    if (!wrap?.classList?.contains("cfx-wrap")) {
      wrap = document.createElementNS("http://www.w3.org/2000/svg", "g");
      wrap.setAttribute("class", "cfx-wrap");
      token.replaceWith(wrap);
      wrap.appendChild(token);
    }
    wrap.animate([
      { transform: "translate(0px, 0px)" },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`, offset: 0.45 },
      { transform: "translate(0px, 0px)" }
    ], { duration: 260, easing: "cubic-bezier(.3, 0, .2, 1)" });
  }

  function shake(board, delay) {
    setTimeout(() => {
      board.animate([
        { transform: "translate(0, 0)" }, { transform: "translate(-6px, 3px)" }, { transform: "translate(5px, -4px)" },
        { transform: "translate(-4px, -2px)" }, { transform: "translate(3px, 3px)" }, { transform: "translate(0, 0)" }
      ], { duration: 340, easing: "ease-out" });
      const r = board.getBoundingClientRect();
      const vig = document.createElement("div");
      vig.className = "cfx-vignette";
      Object.assign(vig.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      spawn(vig, 520);
    }, delay);
  }

  // "X attacks Y." lines since the last frame, to pair attackers with targets.
  function attacksIn(lines) {
    const out = [];
    for (const line of lines) {
      const m = /^(.+?) attacks (.+?)\.$/.exec(String(line));
      if (!m) continue;
      // "Reactive X attacks Y." is a reactive attack by X, unless a card is itself named "Reactive X".
      let who = m[1];
      if (who.startsWith("Reactive ") && !state.units.some((u) => u.name === who)) who = who.slice(9);
      out.push({ attacker: who, target: m[2] });
    }
    return out;
  }

  const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(-a.q - a.r + b.q + b.r)) / 2;

  function update() {
    const board = document.getElementById("boardSvg");
    if (!board || typeof state === "undefined" || !Array.isArray(state?.units)) return;
    const log = state.log || [];
    const reset = firstFrame || log.length < lastLogLength;
    const lines = reset ? [] : log.slice(lastLogLength);
    lastLogLength = log.length;
    if (reset) known.clear();
    const motion = motionOn();

    const hurt = [];
    for (const u of state.units) {
      const before = known.get(u.id);
      const hp = Number(u.health) || 0;
      if (before && !reset) {
        const change = hp - before.hp;
        if (before.alive && !u.alive) hurt.push({ u, before, lost: Math.max(0, before.hp - Math.max(0, hp)), died: true });
        else if (u.alive && change < 0) hurt.push({ u, before, lost: -change, died: false });
        else if (u.alive && change > 0) number(board, u.pos, `+${change}`, "heal", 0);
      }
      known.set(u.id, { hp, pos: { ...u.pos }, alive: !!u.alive, leader: u.type === "Leader" });
    }
    if (reset) { firstFrame = false; return; }

    // Lunges: match each logged attack to an attacker next to (or in range of) a Unit that got hurt.
    let lungeDelay = 0;
    if (motion) {
      for (const atk of attacksIn(lines)) {
        const victims = hurt.filter((h) => h.u.name === atk.target);
        const attackers = state.units.filter((u) => u.alive && u.name === atk.attacker);
        let best = null;
        for (const a of attackers) for (const v of victims) {
          const d = dist(a.pos, v.before.pos);
          if (!best || d < best.d) best = { a, v, d };
        }
        if (best) { lunge(board, best.a, best.v.before.pos); lungeDelay = 120; }
      }
    }

    for (const h of hurt) {
      const pos = h.died ? h.before.pos : h.u.pos;
      if (h.lost > 0) number(board, pos, `-${h.lost}`, `dmg${h.lost >= 4 ? " big" : ""}`, lungeDelay);
      if (!motion) continue;
      if (h.died) puff(board, pos, lungeDelay + 60);
      else flash(board, h.u.id, lungeDelay);
      if (h.before.leader && h.lost > 0) shake(board, lungeDelay);
    }
  }

  installStyles();
  if (typeof render === "function" && !render.__cfxWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Combat effects:", error); }
      return result;
    };
    render.__cfxWrapped = true;
  }

  window.CornCombatFx = { version: VERSION, update };
})();
