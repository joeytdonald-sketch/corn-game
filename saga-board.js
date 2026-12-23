// v0.186.0 Saga board effects. The user (2026-12-23): "give the saga cards effects on the board that give
// visual clarity, like we see the legion line up, then march; the World Tree leaves a big tree on its tile".
// After a Finisher's spell close-up, its effect plays out on the board itself, so everyone can see what
// happened and where:
//   Legion's March       the line locks shields in a golden formation, marches hex by hex, then strikes.
//   The World Tree       roots run out to every Forest, then a great tree grows on its tile and stays
//                        there (a canopy under its token) for as long as it lives.
//   Call of the Old God  the waters ripple and darken, and a vast shadow rises before the god breaks surface.
//   The Burning Pact     lines of fire join the Elders, tracing the shape, then everything inside ignites.
//   Heaven's Wrath       the sky darkens, then lightning strikes and leaps from enemy to enemy.
//   The Desert Reclaims  sand sweeps over the Sand tiles and swallows every enemy standing on it.
// It reads the game log and compares the board before and after, so it works for local play, the bot and
// online moves alike, in the 2D board and the 3D view. Movement animation off (or the system's reduced
// motion setting) skips the effects; the World Tree's canopy still shows.
(function () {
  "use strict";

  const VERSION = "0.186.3";
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const easeIn = (t) => t * t * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

  const FINISHERS = {
    "Legion's March": "legion", "The World Tree Awakens": "tree", "Call of the Old God": "god",
    "The Burning Pact": "pact", "Heaven's Wrath": "wrath", "The Desert Reclaims": "desert"
  };

  function motionOn() {
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return window.CornSoundMotion?.settings?.motion !== false;
    } catch { return true; }
  }
  const sound = (name, delay = 0, v = 1) => { try { window.CornSoundMotion?.play?.(name, delay, v); } catch {} };

  // ---- where things are on screen ----
  const board2d = () => document.getElementById("boardSvg");
  const in3d = () => !!window.CornBoard3D?.enabled;
  function at(pos) {
    if (!pos) return null;
    if (in3d()) { try { return window.CornBoard3D.screenOf(pos); } catch { return null; } }
    const board = board2d(); if (!board) return null;
    const group = board.querySelector("#tlLayer")?.parentNode || board.querySelector("polygon.hex")?.parentNode || board;
    const ctm = group.getScreenCTM?.(); if (!ctm) return null;
    const c = axialToPixel(pos), pt = board.createSVGPoint(); pt.x = c.x; pt.y = c.y;
    const p = pt.matrixTransform(ctm);
    return { x: p.x, y: p.y };
  }
  // the size of one hex on screen (centre to corner)
  function hexR(near) {
    const p = near || { q: 0, r: 0 }, a = at(p), b = at({ q: p.q + 1, r: p.r });
    return a && b ? Math.max(8, Math.hypot(a.x - b.x, a.y - b.y) / Math.sqrt(3)) : 30;
  }
  const keyPos = (k) => { const [q, r] = String(k).split(",").map(Number); return { q, r }; };
  const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  function shakeBoard(power = 1) {
    const el = in3d() ? document.querySelector("#b3dCanvas, canvas.b3d") || board2d() : board2d();
    if (!el?.animate || !motionOn()) return;
    const a = 4 * power, frames = [];
    for (let i = 0; i <= 6; i++) { const f = 1 - i / 6; frames.push({ transform: i === 6 ? "none" : `translate(${rnd(-a, a) * f}px, ${rnd(-a, a) * f}px)` }); }
    el.animate(frames, { duration: 240, easing: "ease-out" });
  }

  // ---- drawing helpers ----
  const sprites = {};
  // a soft blob, drawn once per colour and stretched (flames, leaves, dust, cloud)
  function blob(col, tall = 1) {
    const id = col + tall;
    if (sprites[id]) return sprites[id];
    const c = document.createElement("canvas"); c.width = 64; c.height = Math.round(64 * tall); const g = c.getContext("2d");
    g.translate(32, c.height / 2); g.scale(1, tall);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, col.replace("A", "1")); gr.addColorStop(.5, col.replace("A", ".5")); gr.addColorStop(1, col.replace("A", "0"));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
    return (sprites[id] = c);
  }
  function stamp(g, col, x, y, r, a = 1, tall = 1) { if (a <= 0 || r <= 0) return; g.globalAlpha = a; g.drawImage(blob(col, tall), x - r, y - r * tall, r * 2, r * 2 * tall); }
  const FIRE = ["rgba(255,248,200,A)", "rgba(255,170,50,A)", "rgba(235,70,12,A)"];
  function flame(g, x, y, r, p, a = 1) { stamp(g, FIRE[p < .3 ? 0 : p < .62 ? 1 : 2], x, y - r * 1.6, r, a, 2.2); }
  function radial(g, x, y, r, stops) {
    const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.fill();
  }
  function ring(g, x, y, r, w, col, a, squash = 1) {
    if (a <= 0 || w <= 0 || r <= 0) return;
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, r, r * squash, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
  function hexPath(g, x, y, R) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; i ? g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R) : g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); } g.closePath(); }
  function bolt(a, b, rough, n = 9) {
    const pts = [a];
    for (let i = 1; i < n; i++) { const f = i / n, nx = -(b.y - a.y), ny = b.x - a.x, L = Math.hypot(nx, ny) || 1, o = rnd(-rough, rough); pts.push({ x: lerp(a.x, b.x, f) + nx / L * o, y: lerp(a.y, b.y, f) + ny / L * o }); }
    pts.push(b); return pts;
  }
  function shield(g, x, y, s, a) {
    g.save(); g.translate(x, y); g.globalAlpha = a;
    g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .9, -s * .9, s * .85, -s * .2); g.quadraticCurveTo(s * .7, s * .7, 0, s * 1.05); g.quadraticCurveTo(-s * .7, s * .7, -s * .85, -s * .2); g.quadraticCurveTo(-s * .9, -s * .9, 0, -s); g.closePath();
    const gr = g.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, "#fff2b8"); gr.addColorStop(.5, "#e0a83a"); gr.addColorStop(1, "#8a5a12");
    g.shadowColor = "#ffd060"; g.shadowBlur = 18; g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
    g.strokeStyle = "#5a3608"; g.lineWidth = 2; g.stroke();
    g.strokeStyle = "rgba(255,250,220,.9)"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -s * .6); g.lineTo(0, s * .6); g.moveTo(-s * .45, -s * .15); g.lineTo(s * .45, -s * .15); g.stroke();
    g.restore();
  }

  // ---- the overlay ----
  let cv = null, g = null, playing = null, growing = false;
  const queue = [];
  function canvasUp() {
    if (cv?.isConnected) return;
    cv = document.createElement("canvas"); cv.id = "sagaBoardFx";
    cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:126";
    document.body.appendChild(cv); g = cv.getContext("2d");
  }
  function fit() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const closeupUp = () => !!window.CornCutins?.busy?.() || !!document.querySelector("#bciLayer.on");
  function pump() {
    if (playing || !queue.length) return;
    // wait for the spell close-up to finish (it always plays for a Finisher, unless turned off)
    if (closeupUp()) { setTimeout(pump, 120); return; }
    const ev = queue.shift();
    let fx = null;
    try { fx = BUILD[ev.kind]?.(ev); } catch (e) { console.warn("Saga board:", e); }
    if (!fx) { pump(); return; }
    canvasUp(); playing = fx;
    try { fx.start?.(); } catch {}
    const t0 = performance.now();
    const step = (now) => {
      if (!cv.isConnected) { playing = null; return; }
      const t = now - t0;
      fit(); g.clearRect(0, 0, innerWidth, innerHeight);
      g.save();
      try { fx.draw(g, t); } catch (e) { console.warn("Saga board:", e); t > 0 && (fx.dur = 0); }
      g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.shadowBlur = 0;
      if (t < fx.dur) requestAnimationFrame(step);
      else { g.clearRect(0, 0, innerWidth, innerHeight); try { fx.end?.(); } catch {} playing = null; setTimeout(pump, 80); }
    };
    requestAnimationFrame(step);
    for (const [ms, name, v] of fx.sounds || []) sound(name, ms / 1000, v);
    for (const [ms, power] of fx.shakes || []) setTimeout(() => shakeBoard(power), ms);
  }

  // ---- the effects (t in ms from the start) ----
  const BUILD = {
    // Legion's March: shields lock into a golden line, it marches hex by hex, then each Unit strikes.
    legion(ev) {
      const moved = ev.units.filter((u) => u.owner === ev.seat && u.before && u.alive && (u.before.q !== u.pos.q || u.before.r !== u.pos.r));
      if (!moved.length) return null;
      const hits = ev.units.filter((u) => u.owner !== ev.seat && u.lost > 0);
      const R = hexR(moved[0].pos);
      // order the line along itself (perpendicular to the march)
      const d = { x: moved[0].pos.q - moved[0].before.q, y: moved[0].pos.r - moved[0].before.r };
      moved.sort((a, b) => (a.before.q * d.y - a.before.r * d.x) - (b.before.q * d.y - b.before.r * d.x));
      const steps = Math.max(1, ...moved.map((u) => hexDist(u.before, u.pos)));
      const FORM = 750, STEP = 380, MARCH = FORM + steps * STEP, STRIKE = MARCH + 150;
      const dust = [];
      for (let s = 1; s <= steps; s++) for (const u of moved) for (let i = 0; i < 10; i++) dust.push({ u, s, t0: FORM + s * STEP - 60 + rnd(0, 60), a: rnd(0, TAU), sp: rnd(.6, 1.5), life: rnd(350, 650), r: rnd(.18, .35) });
      // the real tokens already stand at the end of the march: they wait, faded, until their shield arrives
      const tokens = () => moved.map((u) => board2d()?.querySelector(`g.unit-token[data-v067-unit-id="${CSS.escape(u.id)}"]`)).filter(Boolean);
      const show = (a) => { for (const el of tokens()) { el.style.transition = a === 1 ? "opacity .25s" : ""; el.style.opacity = a === 1 ? "" : String(a); } };
      return {
        start() { show(.12); },
        end() { show(1); },
        dur: STRIKE + hits.length * 140 + 900,
        sounds: [[0, "clank", .9], [250, "clank", .7], ...Array.from({ length: steps }, (_, s) => [FORM + (s + 1) * STEP, "thud", 1.1]), ...hits.map((_, i) => [STRIKE + i * 140, "hit", 1])],
        shakes: Array.from({ length: steps }, (_, s) => [FORM + (s + 1) * STEP, .8]),
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 400, this.dur);
          const posAt = (u) => {
            const n = hexDist(u.before, u.pos) || 1;
            const k = clamp((t - FORM) / STEP); const s = Math.min(n, Math.floor(clamp((t - FORM) / STEP, 0, steps)));
            const hop = easeOut(clamp((t - FORM) / STEP - s)), f = Math.min(1, (Math.min(s, n) + (s < n ? hop : 0)) / n);
            const a = at(u.before), b = at(u.pos); if (!a || !b) return null;
            const lift = s < n && t > FORM ? Math.sin(hop * Math.PI) * R * .25 : 0;
            return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) - lift, done: f >= 1, k };
          };
          const pts = moved.map(posAt).filter(Boolean);
          if (t > MARCH && !this.shown) { this.shown = true; show(1); }
          // the formation line: a golden chain from shield to shield
          const lock = easeOut(seg(t, 150, 650));
          if (lock > 0 && pts.length > 1) {
            g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
            for (const [w, c] of [[R * .28, "rgba(255,190,60,.35)"], [R * .1, "rgba(255,230,140,.85)"], [R * .035, "rgba(255,255,240,1)"]]) {
              g.globalAlpha = fade; g.strokeStyle = c; g.lineWidth = w; g.beginPath();
              const n = (pts.length - 1) * lock;
              for (let i = 0; i <= Math.ceil(n); i++) { const j = Math.min(i, n), a = pts[Math.floor(j)], b = pts[Math.min(pts.length - 1, Math.floor(j) + 1)], f = j - Math.floor(j); const x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f); i ? g.lineTo(x, y) : g.moveTo(x, y); }
              g.stroke();
            }
            g.globalCompositeOperation = "source-over";
          }
          // the ground lights ahead of the march: chevrons on every hex the line will cross
          const ahead = seg(t, 400, FORM) * (1 - seg(t, MARCH, MARCH + 300));
          if (ahead > 0) for (const u of moved) {
            const a = at(u.before), b = at(u.pos); if (!a || !b) continue;
            const n = hexDist(u.before, u.pos), ang = Math.atan2(b.y - a.y, b.x - a.x);
            for (let s = 1; s <= n; s++) {
              const x = lerp(a.x, b.x, s / n), y = lerp(a.y, b.y, s / n), on = ahead * (1 - seg(t, FORM + s * STEP - 80, FORM + s * STEP + 120));
              if (on <= 0) continue;
              g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = on * fade * (.55 + .45 * Math.sin(t / 90 - s)); g.strokeStyle = "#ffd870"; g.lineWidth = R * .12; g.lineCap = "round"; g.lineJoin = "round"; g.shadowColor = "#ffb030"; g.shadowBlur = 10;
              g.beginPath(); g.moveTo(-R * .25, -R * .35); g.lineTo(R * .15, 0); g.lineTo(-R * .25, R * .35); g.stroke(); g.restore(); g.shadowBlur = 0;
            }
          }
          // dust at each stamp of the march
          for (const p of dust) {
            const age = t - p.t0; if (age < 0 || age > p.life) continue;
            const n = hexDist(p.u.before, p.u.pos) || 1, a = at(p.u.before), b = at(p.u.pos); if (!a || !b || p.s > n) continue;
            const x = lerp(a.x, b.x, p.s / n), y = lerp(a.y, b.y, p.s / n) + R * .35, f = age / p.life;
            stamp(g, "rgba(200,170,120,A)", x + Math.cos(p.a) * R * p.sp * easeOut(f), y + Math.sin(p.a) * R * .35 * p.sp * easeOut(f), R * p.r * (1 + f), .55 * (1 - f) * fade);
          }
          g.globalAlpha = 1;
          // the shields, popping in down the line, then marching
          moved.forEach((u, i) => {
            const p = pts[i]; if (!p) return;
            const pop = easeOut(seg(t, 80 + i * 70, 280 + i * 70)), s = R * .68 * (pop < 1 ? .6 + .5 * pop : 1);
            if (pop <= 0) return;
            radial(g, p.x, p.y, R * .9, [[0, `rgba(255,220,120,${.45 * fade})`], [1, "rgba(255,200,80,0)"]]);
            shield(g, p.x, p.y - R * .15, s, pop * fade);
          });
          // the strikes at the end
          hits.forEach((u, i) => {
            const t0 = STRIKE + i * 140, p = seg(t, t0, t0 + 500); if (p <= 0 || p >= 1) return;
            const c = at(u.pos); if (!c) return;
            g.globalCompositeOperation = "lighter";
            radial(g, c.x, c.y, R * (.4 + .5 * easeOut(p)), [[0, `rgba(255,255,230,${1 - p})`], [.4, `rgba(255,190,70,${.7 * (1 - p)})`], [1, "rgba(255,120,20,0)"]]);
            g.strokeStyle = `rgba(255,240,190,${1 - p})`; g.lineWidth = R * .1; g.lineCap = "round";
            const L = R * .7 * easeOut(seg(t, t0, t0 + 120));
            g.beginPath(); g.moveTo(c.x - L, c.y - L); g.lineTo(c.x + L, c.y + L); g.moveTo(c.x + L, c.y - L); g.lineTo(c.x - L, c.y + L); g.stroke();
            g.globalCompositeOperation = "source-over";
          });
        }
      };
    },

    // The World Tree: roots run out to every Forest, then a great tree grows on its tile.
    tree(ev) {
      const tree = ev.units.find((u) => u.cardId === "elphin_the_world_tree" && !u.before && u.alive);
      if (!tree) return null;
      const R = hexR(tree.pos);
      const forests = Object.entries(state.terrain || {}).filter(([, v]) => v === "Forest").map(([k]) => keyPos(k)).filter((p) => !(p.q === tree.pos.q && p.r === tree.pos.r));
      forests.sort((a, b) => hexDist(a, tree.pos) - hexDist(b, tree.pos));
      // a few great roots, one in each direction, reaching the farthest Forest that way; every Forest glows as the wave passes
      const c0 = axialToPixel(tree.pos), band = new Map();
      for (const p of forests) { const q = axialToPixel(p), a = Math.atan2(q.y - c0.y, q.x - c0.x), k = Math.round((a + Math.PI) / (TAU / 9)) % 9, d = hexDist(p, tree.pos); if (!band.has(k) || band.get(k).d < d) band.set(k, { p, d }); }
      const roots = [...band.values()].map(({ p, d }) => ({ p, d, bend: rnd(-.22, .22), at: 150 + d * 120 }));
      const glows = forests.map((p) => ({ p, at: 150 + hexDist(p, tree.pos) * 120 }));
      const GROW = 700, leaves = [];
      for (let i = 0; i < 190; i++) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()); leaves.push({ x: Math.cos(a) * r * 2.1, y: -3.1 + Math.sin(a) * r * 1.25, at: GROW + 500 + r * 700 + rnd(0, 150), s: rnd(.28, .5), col: pick(["rgba(90,170,60,A)", "rgba(130,200,80,A)", "rgba(60,130,45,A)", "rgba(170,225,110,A)"]) }); }
      const motes = Array.from({ length: 60 }, () => ({ x: rnd(-1.6, 1.6), y: rnd(-3.2, 0), at: GROW + rnd(600, 1900), life: rnd(700, 1200) }));
      return {
        dur: GROW + 2600,
        // the standing tree waits hidden until this one has grown, then takes over
        start() { growing = true; document.querySelectorAll(".saga-canopy").forEach((n) => { n.style.opacity = "0"; }); },
        end() { growing = false; document.querySelectorAll(".saga-canopy").forEach((n) => { n.style.transition = "opacity .4s"; n.style.opacity = ""; }); },
        sounds: [[0, "rustle", 1], [GROW, "thud", 1.2], [GROW + 500, "rustle", 1.2], [GROW + 900, "heal", .8]],
        shakes: [[GROW, 1.2], [GROW + 300, .6]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 600, this.dur);
          const c = at(tree.pos); if (!c) return;
          // roots crawl out to the forests; each Forest glows as a root reaches it
          g.lineCap = "round";
          for (const r of roots) {
            const e = at(r.p); if (!e) continue;
            const grow = easeOut(seg(t, r.at - 150 - r.d * 60, r.at)); if (grow <= 0) continue;
            const mx = (c.x + e.x) / 2 - (e.y - c.y) * r.bend, my = (c.y + e.y) / 2 + (e.x - c.x) * r.bend;
            g.globalAlpha = .95 * fade; g.strokeStyle = "#2e1d10"; g.lineWidth = R * .26 * (1 - grow * .4); g.beginPath(); g.moveTo(c.x, c.y + R * .3);
            for (let i = 1; i <= 16; i++) { const f = (i / 16) * grow, x = (1 - f) ** 2 * c.x + 2 * (1 - f) * f * mx + f * f * e.x, y = (1 - f) ** 2 * (c.y + R * .3) + 2 * (1 - f) * f * my + f * f * e.y; g.lineTo(x, y); }
            g.stroke(); g.strokeStyle = "#6a4a2a"; g.lineWidth = R * .09; g.stroke(); g.strokeStyle = "rgba(170,240,110,.75)"; g.lineWidth = R * .03; g.stroke();
          }
          for (const w of glows) {
            const e = at(w.p); if (!e) continue;
            const glowA = seg(t, w.at, w.at + 200) * (1 - seg(t, w.at + 500, w.at + 1300));
            if (glowA > 0) { g.globalCompositeOperation = "lighter"; g.globalAlpha = glowA * .5 * fade; g.fillStyle = "#8fe070"; hexPath(g, e.x, e.y, R * .92); g.fill(); g.globalCompositeOperation = "source-over"; }
          }
          g.globalAlpha = 1;
          // the tree rises: a burst of light, the trunk, the boughs, then the crown fills out
          const rise = easeOut(seg(t, GROW, GROW + 650));
          if (t > GROW - 100) { g.globalCompositeOperation = "lighter"; const p = seg(t, GROW - 100, GROW + 500); radial(g, c.x, c.y, R * 2.2 * easeOut(p), [[0, `rgba(230,255,190,${.8 * (1 - p)})`], [1, "rgba(140,220,90,0)"]]); ring(g, c.x, c.y + R * .3, R * 2.6 * easeOut(p), R * .12 * (1 - p), "#d8ffb0", 1 - p, .45); g.globalCompositeOperation = "source-over"; }
          if (rise > 0) {
            const H = R * 3.1 * rise, base = c.y + R * .35;
            g.globalAlpha = fade;
            radial(g, c.x, base, R * 1.3, [[0, "rgba(20,30,10,.45)"], [1, "rgba(20,30,10,0)"]]);
            const gr = g.createLinearGradient(c.x - R * .3, 0, c.x + R * .3, 0); gr.addColorStop(0, "#2e1d10"); gr.addColorStop(.5, "#6a4a2a"); gr.addColorStop(1, "#2a1a0c");
            g.fillStyle = gr; g.beginPath(); g.moveTo(c.x - R * .55, base); g.quadraticCurveTo(c.x - R * .18, base - H * .5, c.x - R * .13, base - H); g.lineTo(c.x + R * .13, base - H); g.quadraticCurveTo(c.x + R * .18, base - H * .5, c.x + R * .55, base); g.closePath(); g.fill();
            g.strokeStyle = "#3a2614"; g.lineWidth = R * .1; g.lineCap = "round";
            for (const s of [-1, 1]) for (const [h, w] of [[.6, 1.3], [.8, 1]]) { const by = base - H * h; g.beginPath(); g.moveTo(c.x, by); g.quadraticCurveTo(c.x + s * R * w * .5, by - R * .25, c.x + s * R * w * rise, by - R * .55 * rise); g.stroke(); }
          }
          // the crown: leaves bloom from the centre out
          for (const l of leaves) {
            const p = easeOut(seg(t, l.at, l.at + 260)); if (p <= 0) continue;
            const sway = Math.sin(t / 500 + l.x * 2) * R * .04;
            stamp(g, l.col, c.x + l.x * R + sway, c.y + l.y * R, R * l.s * (.4 + .6 * p) * 1.4, .95 * fade);
          }
          g.globalAlpha = 1;
          g.globalCompositeOperation = "lighter";
          for (const m of motes) { const age = t - m.at; if (age < 0 || age > m.life) continue; const f = age / m.life; stamp(g, "rgba(240,255,190,A)", c.x + m.x * R, c.y + (m.y - f * .6) * R, R * .09, (1 - f) * fade); }
          g.globalCompositeOperation = "source-over";
        }
      };
    },

    // Call of the Old God: the waters ripple and darken; a vast shadow rises; the god breaks the surface.
    god(ev) {
      const god = ev.units.find((u) => u.cardId === "nereid_the_old_god" && !u.before && u.alive);
      if (!god) return null;
      const R = hexR(god.pos);
      const waters = Object.entries(state.terrain || {}).filter(([, v]) => v === "Water" || v === "Flood").map(([k]) => keyPos(k));
      const RISE = 1100, BREAK = 1900;
      const drops = Array.from({ length: 260 }, () => { const a = -Math.PI / 2 + rnd(-1.3, 1.3), sp = rnd(1, 4.2); return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(600, 1100), r: rnd(.05, .12), at: BREAK + rnd(0, 120) }; });
      const tentacles = Array.from({ length: 7 }, (_, i) => ({ a: -Math.PI + (i + .5) * Math.PI / 7 + rnd(-.15, .15), L: rnd(2, 3.2), curl: rnd(-1, 1), at: RISE + 200 + i * 70 }));
      return {
        dur: BREAK + 1700,
        sounds: [[0, "splash", .8], [500, "splash", .6], [RISE, "heartbeat", 1.2], [RISE + 600, "heartbeat", 1.4], [BREAK, "splash", 1.5], [BREAK, "thud", 1.4]],
        shakes: [[RISE, .5], [RISE + 600, .8], [BREAK, 1.6]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 500, this.dur);
          const c = at(god.pos); if (!c) return;
          // every water tile darkens and ripples, the nearest first
          for (const w of waters) {
            const e = at(w); if (!e) continue;
            const d = hexDist(w, god.pos), t0 = d * 90;
            const dark = seg(t, t0, t0 + 500) * fade;
            if (dark > 0) { g.globalAlpha = .45 * dark; g.fillStyle = "#04121e"; hexPath(g, e.x, e.y, R * .96); g.fill(); g.globalAlpha = 1; }
            for (let k = 0; k < 3; k++) { const p = seg(t, t0 + k * 260, t0 + k * 260 + 900); if (p > 0 && p < 1) ring(g, e.x, e.y, R * .85 * easeOut(p), 2.5 * (1 - p) + .5, "#bfefff", .7 * (1 - p) * fade, .55); }
          }
          // the shadow rising beneath
          const sh = easeOut(seg(t, RISE - 300, BREAK)) * (1 - seg(t, BREAK, BREAK + 500));
          if (sh > 0) {
            g.save(); g.translate(c.x, c.y); g.scale(1, .6);
            radial(g, 0, 0, R * 3.6 * sh, [[0, `rgba(0,8,14,${.85 * sh})`], [.6, `rgba(2,20,34,${.6 * sh})`], [1, "rgba(2,20,34,0)"]]);
            g.restore();
            g.strokeStyle = `rgba(0,10,18,${.8 * sh})`; g.lineCap = "round";
            for (const k of tentacles) {
              const p = easeOut(seg(t, k.at, k.at + 500)); if (p <= 0) continue;
              g.lineWidth = R * .34 * (1 - p * .3); g.beginPath();
              for (let i = 0; i <= 12; i++) { const f = i / 12 * p, a = k.a + k.curl * f * 1.6 + Math.sin(t / 200 + f * 5) * .12, r = R * (.6 + k.L * f); i ? g.lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * .6) : g.moveTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * .6); }
              g.stroke();
            }
            // its eyes open
            const eye = seg(t, RISE + 500, RISE + 700) * (1 - seg(t, BREAK, BREAK + 300));
            if (eye > 0) { g.globalCompositeOperation = "lighter"; for (const s of [-1, 1]) { stamp(g, "rgba(120,255,240,A)", c.x + s * R * .5, c.y - R * .05, R * .45, eye); stamp(g, "rgba(255,255,255,A)", c.x + s * R * .5, c.y - R * .05, R * .13, eye); } g.globalCompositeOperation = "source-over"; }
          }
          // it breaks the surface: a great burst of water
          if (t > BREAK - 40) {
            const p = seg(t, BREAK - 40, BREAK + 600);
            g.globalCompositeOperation = "lighter";
            radial(g, c.x, c.y, R * 3 * easeOut(p), [[0, `rgba(230,250,255,${.8 * (1 - p)})`], [1, "rgba(120,210,255,0)"]]);
            for (const [d, w] of [[0, 1], [150, .7]]) { const q = seg(t, BREAK + d, BREAK + d + 900); if (q > 0 && q < 1) ring(g, c.x, c.y + R * .3, R * 3.2 * easeOut(q), R * .15 * w * (1 - q), "#e8fbff", 1 - q, .5); }
            g.globalCompositeOperation = "source-over";
            for (const d of drops) {
              const age = t - d.at; if (age < 0 || age > d.life) continue;
              const s = age / 1000, f = age / d.life;
              g.globalAlpha = (1 - f) * .9; g.fillStyle = pick(["#e8fbff", "#9fe6ff", "#49b8de"]);
              g.beginPath(); g.arc(c.x + d.vx * R * s * 1.6, c.y + d.vy * R * s * 1.6 + 5 * R * s * s, R * d.r, 0, TAU); g.fill();
            }
            g.globalAlpha = 1;
          }
        }
      };
    },

    // The Burning Pact: fire runs from Elder to Elder round the shape, then everything inside ignites.
    pact(ev) {
      const elders = ev.units.filter((u) => u.owner === ev.seat && u.alive && u.elder);
      const lit = Object.keys(state.flames || {}).filter((k) => !ev.flamesBefore.has(k)).map(keyPos);
      if (elders.length < 2 && !lit.length) return null;
      const R = hexR((elders[0] || { pos: lit[0] }).pos);
      const cq = elders.reduce((s, u) => s + u.pos.q, 0) / Math.max(1, elders.length), cr = elders.reduce((s, u) => s + u.pos.r, 0) / Math.max(1, elders.length);
      const centre = { q: cq, r: cr };
      const ring_ = elders.slice().sort((a, b) => { const pa = axialToPixel(a.pos), pb = axialToPixel(b.pos), pc = axialToPixel(centre); return Math.atan2(pa.y - pc.y, pa.x - pc.x) - Math.atan2(pb.y - pc.y, pb.x - pc.x); });
      const TRACE = 260 + ring_.length * 260, IGNITE = TRACE + 150;
      const tiles = lit.map((p) => ({ p, at: IGNITE + hexDist(p, { q: Math.round(cq), r: Math.round(cr) }) * 120 + rnd(0, 80), fl: Array.from({ length: 9 }, () => ({ x: rnd(-.6, .6), y: rnd(-.35, .5), ph: rnd(0, 1000), s: rnd(.3, .5) })) }));
      const last = tiles.reduce((m, x) => Math.max(m, x.at), IGNITE);
      return {
        dur: last + 1500,
        sounds: [[0, "fire", .8], ...ring_.map((_, i) => [260 + i * 260, "fire", .7]), [IGNITE, "thud", 1.3], [IGNITE + 100, "fire", 1.4], [IGNITE + 400, "fire", 1.2]],
        shakes: [[IGNITE, 1.3]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 600, this.dur);
          const pts = ring_.map((u) => at(u.pos));
          if (pts.some((p) => !p)) return;
          // each Elder flares as the pact reaches it
          pts.forEach((p, i) => { const on = seg(t, i * 260, i * 260 + 200); if (on <= 0) return; g.globalCompositeOperation = "lighter"; radial(g, p.x, p.y, R * (1 + .15 * Math.sin(t / 80 + i)), [[0, `rgba(255,200,90,${.7 * on * fade})`], [1, "rgba(255,70,10,0)"]]); g.globalCompositeOperation = "source-over"; });
          // the fire line round the shape
          if (pts.length > 1) {
            const n = pts.length, prog = seg(t, 260, TRACE) * n;
            g.lineCap = "round"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
            for (const [w, c] of [[R * .35, "rgba(255,90,20,.35)"], [R * .14, "rgba(255,170,50,.9)"], [R * .05, "rgba(255,245,200,1)"]]) {
              g.globalAlpha = fade; g.strokeStyle = c; g.lineWidth = w; g.shadowColor = "#ff5a10"; g.shadowBlur = 16; g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
              for (let i = 0; i < Math.min(n, Math.ceil(prog)); i++) { const a = pts[i], b = pts[(i + 1) % n], f = Math.min(1, prog - i); g.lineTo(lerp(a.x, b.x, f), lerp(a.y, b.y, f)); }
              g.stroke();
            }
            g.shadowBlur = 0;
            // flames along the line
            for (let i = 0; i < Math.min(n, Math.ceil(prog)); i++) { const a = pts[i], b = pts[(i + 1) % n], f = Math.min(1, prog - i); for (let j = 0; j < 8; j++) { const q = (j + .5) / 8; if (q > f) break; flame(g, lerp(a.x, b.x, q), lerp(a.y, b.y, q), R * (.22 + .08 * Math.sin(t / 60 + j * 2 + i)), ((t / 400 + j * .37) % 1), .8 * fade); } }
            g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
          }
          // the tiles inside catch fire, the centre first
          for (const x of tiles) {
            const e = at(x.p); if (!e) continue;
            const on = seg(t, x.at, x.at + 250); if (on <= 0) continue;
            const burst = seg(t, x.at, x.at + 450);
            g.globalAlpha = .35 * on * fade; g.fillStyle = "#ff4a10"; hexPath(g, e.x, e.y, R * .95); g.fill(); g.globalAlpha = 1;
            g.globalCompositeOperation = "lighter";
            if (burst < 1) radial(g, e.x, e.y, R * 1.3 * easeOut(burst), [[0, `rgba(255,230,150,${.8 * (1 - burst)})`], [1, "rgba(255,80,10,0)"]]);
            for (const f of x.fl) flame(g, e.x + f.x * R, e.y + f.y * R, R * f.s * on, ((t + f.ph) / 500) % 1, .85 * fade * on);
            g.globalCompositeOperation = "source-over";
          }
          g.globalAlpha = 1;
        }
      };
    },

    // Heaven's Wrath: the sky darkens over the board, then lightning strikes and leaps enemy to enemy.
    wrath(ev) {
      const hits = ev.units.filter((u) => u.owner !== ev.seat && u.lost > 0).sort((a, b) => b.lost - a.lost);
      if (!hits.length) return null;
      const R = hexR(hits[0].pos), STRIKE = 900, JUMP = 200;
      const clouds = Array.from({ length: 26 }, () => ({ x: rnd(-.1, 1.1), y: rnd(-.05, .3), r: rnd(.08, .16), sp: rnd(-.02, .02) }));
      const bolts = hits.map((u, i) => ({ u, at: STRIKE + i * JUMP, seed: Array.from({ length: 3 }, () => Math.random()) }));
      return {
        dur: STRIKE + hits.length * JUMP + 1000,
        sounds: [[0, "whoosh", .8], [400, "heartbeat", .8], ...bolts.map((b, i) => [b.at, "zap", i ? 1 : 1.5])],
        shakes: bolts.map((b, i) => [b.at, i ? .7 : 1.4]),
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 500, this.dur), dark = seg(t, 0, 700) * fade;
          g.fillStyle = `rgba(10,8,40,${.5 * dark})`; g.fillRect(0, 0, innerWidth, innerHeight);
          for (const c of clouds) stamp(g, "rgba(40,36,70,A)", (c.x + c.sp * t / 1000) * innerWidth, c.y * innerHeight, c.r * innerWidth, .85 * dark);
          g.globalAlpha = 1;
          // flickers in the cloud before the strike
          if (t > 300 && t < STRIKE && Math.sin(t / 37) > .93) { g.fillStyle = "rgba(200,190,255,.18)"; g.fillRect(0, 0, innerWidth, innerHeight * .35); }
          g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
          bolts.forEach((b, i) => {
            const p = seg(t, b.at, b.at + 380); if (p <= 0 || p >= 1) return;
            const e = at(b.u.pos); if (!e) return;
            const from = i ? at(bolts[i - 1].u.pos) : { x: e.x + rnd(-30, 30), y: -20 };
            if (!from) return;
            const flick = p < .5 ? 1 : (Math.random() < .6 ? 1 : .3);
            for (let k = 0; k < 2; k++) {
              const pts = bolt(from, e, R * (i ? .5 : .9), i ? 8 : 12);
              for (const [w, c] of [[R * .3, "rgba(150,120,255,.35)"], [R * .12, "rgba(210,200,255,.9)"], [R * .04, "rgba(255,255,255,1)"]]) {
                g.globalAlpha = (1 - p) * flick * fade; g.strokeStyle = c; g.lineWidth = w * (k ? .6 : 1); g.beginPath(); pts.forEach((q, j) => j ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke();
              }
            }
            radial(g, e.x, e.y, R * 1.5 * easeOut(p), [[0, `rgba(255,255,255,${1 - p})`], [.4, `rgba(180,160,255,${.7 * (1 - p)})`], [1, "rgba(120,100,255,0)"]]);
            ring(g, e.x, e.y + R * .3, R * 2 * easeOut(p), R * .1 * (1 - p), "#d8d0ff", 1 - p, .5);
          });
          g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
          for (const b of bolts) { const p = seg(t, b.at, b.at + 90); if (p > 0 && p < 1) { g.fillStyle = `rgba(230,225,255,${.35 * (1 - p)})`; g.fillRect(0, 0, innerWidth, innerHeight); } }
        }
      };
    },

    // The Desert Reclaims: a wave of sand rolls out over the Sand tiles and swallows the enemies on them.
    desert(ev) {
      const lead = ev.units.find((u) => u.owner === ev.seat && u.type === "Leader" && u.alive) || ev.units.find((u) => u.owner === ev.seat);
      const sands = Object.entries(state.terrain || {}).filter(([, v]) => v === "Sand").map(([k]) => keyPos(k));
      const buried = ev.units.filter((u) => u.owner !== ev.seat && u.before && u.wasAlive && !u.alive);
      const struck = ev.units.filter((u) => u.owner !== ev.seat && u.alive && u.lost > 0);
      if (!lead || (!sands.length && !buried.length)) return null;
      const R = hexR(lead.pos), WAVE = 130, SWALLOW = 200 + Math.max(0, ...sands.map((p) => hexDist(p, lead.pos))) * WAVE * .6 + 300;
      const grains = sands.map((p) => ({ p, at: 100 + hexDist(p, lead.pos) * WAVE, g: Array.from({ length: 14 }, () => ({ a: rnd(0, TAU), r: rnd(.2, .85), sp: rnd(2, 5), s: rnd(1.5, 3) })) }));
      const holes = [...buried.map((u) => ({ u, big: false })), ...struck.map((u) => ({ u, big: true }))].map((h, i) => ({ ...h, at: SWALLOW + i * 140 }));
      return {
        dur: SWALLOW + holes.length * 140 + 1500,
        sounds: [[0, "whoosh", 1.1], [300, "rustle", 1.2], [700, "rustle", 1], ...holes.map((h) => [h.at, h.big ? "hit" : "thud", 1.2])],
        shakes: holes.map((h) => [h.at, h.big ? 1.2 : .8]),
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 500, this.dur);
          // a wave front of sand rolls out from the Leader across the board
          const src = at(lead.pos), maxD = Math.max(1, ...sands.map((p) => hexDist(p, lead.pos)));
          const wf = seg(t, 60, 260 + maxD * WAVE * 1.4);
          if (src && wf > 0 && wf < 1) {
            const rad = R * 1.73 * maxD * wf, a0 = 1 - wf * .5;
            for (let i = 0; i < 46; i++) { const a = i * TAU / 46 + Math.sin(i * 3.1) * .05, rr = rad + Math.sin(i * 7 + t / 60) * R * .15; stamp(g, "rgba(110,72,30,A)", src.x + Math.cos(a) * rr, src.y + Math.sin(a) * rr * .8, R * .75, .8 * a0 * fade); stamp(g, "rgba(250,225,165,A)", src.x + Math.cos(a) * (rr - R * .3), src.y + Math.sin(a) * (rr - R * .3) * .8, R * .4, .9 * a0 * fade); }
            g.globalAlpha = 1;
          }
          // the wave reaches each Sand tile in turn: a gold wash and a whirl of sand
          for (const x of grains) {
            const e = at(x.p); if (!e) continue;
            const on = seg(t, x.at, x.at + 300) * fade; if (on <= 0) continue;
            const crest = seg(t, x.at, x.at + 200) * (1 - seg(t, x.at + 200, x.at + 600));
            g.globalAlpha = .3 * on + .4 * crest; g.fillStyle = "#d9a85a"; hexPath(g, e.x, e.y, R * .96); g.fill();
            for (const q of x.g) { const a = q.a + (t - x.at) / 1000 * q.sp; g.globalAlpha = .8 * on; g.fillStyle = "#f3d79a"; g.beginPath(); g.arc(e.x + Math.cos(a) * R * q.r, e.y + Math.sin(a) * R * q.r * .55, q.s, 0, TAU); g.fill(); }
          }
          g.globalAlpha = 1;
          // swallowed: the sand spirals in and drags them down; a Leader is blasted instead
          for (const h of holes) {
            const e = at(h.u.pos); if (!e) continue;
            const p = seg(t, h.at - 300, h.at + 900); if (p <= 0 || p >= 1) continue;
            if (!h.big) {
              g.save(); g.translate(e.x, e.y); g.scale(1, .55);
              radial(g, 0, 0, R * 1.5 * easeOut(p), [[0, `rgba(15,8,2,${.95 * (1 - p * .4)})`], [.45, `rgba(70,42,14,${.8 * (1 - p * .6)})`], [.8, `rgba(150,105,45,${.5 * (1 - p)})`], [1, "rgba(200,150,80,0)"]]);
              for (let i = 0; i < 70; i++) { const a = i * 2.4 + t / 110, r = R * 1.6 * (1 - ((t / 650 + i * .05) % 1)) * (1 - p * .3); g.globalAlpha = .9 * (1 - p); g.fillStyle = i % 3 ? "#e9c27a" : "#8a6030"; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, TAU); g.fill(); }
              g.restore(); g.globalAlpha = 1;
              const pl = seg(t, h.at, h.at + 800);
              if (pl > 0 && pl < 1) for (let i = 0; i < 8; i++) stamp(g, "rgba(190,150,90,A)", e.x + (i - 3.5) * R * .18, e.y - R * (.2 + 1.1 * easeOut(pl) * (.6 + (i % 3) * .2)), R * (.35 + .3 * pl), .55 * (1 - pl) * fade);
              g.globalAlpha = 1;
            } else {
              g.globalCompositeOperation = "lighter";
              radial(g, e.x, e.y, R * 1.6 * easeOut(p), [[0, `rgba(255,230,160,${.8 * (1 - p)})`], [1, "rgba(220,160,80,0)"]]);
              g.globalCompositeOperation = "source-over";
              for (let i = 0; i < 50; i++) { const a = i * 2.4, r = R * 2 * easeOut(p) * (.4 + (i % 5) / 6); g.globalAlpha = (1 - p) * .9; g.fillStyle = i % 2 ? "#e9c27a" : "#d9a85a"; g.beginPath(); g.arc(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * .6 - R * .4 * Math.sin(p * Math.PI), 3, 0, TAU); g.fill(); }
              g.globalAlpha = 1;
            }
          }
        }
      };
    }
  };

  // ---- the World Tree's lasting canopy, under its token in the 2D board ----
  let treeURL = null;
  // the standing World Tree, drawn once: 256 wide, 320 tall, its foot at (128, 300); one hex = 40 px
  function treeSprite() {
    if (treeURL) return treeURL;
    const c = document.createElement("canvas"); c.width = 256; c.height = 320; const x = c.getContext("2d"), R = 40, cx = 128, base = 300, H = R * 3.1;
    const sh = x.createRadialGradient(cx, base, 0, cx, base, R * 1.4); sh.addColorStop(0, "rgba(20,30,10,.5)"); sh.addColorStop(1, "rgba(20,30,10,0)"); x.fillStyle = sh; x.beginPath(); x.ellipse(cx, base, R * 1.4, R * .5, 0, 0, TAU); x.fill();
    const gr = x.createLinearGradient(cx - R * .3, 0, cx + R * .3, 0); gr.addColorStop(0, "#2e1d10"); gr.addColorStop(.5, "#6a4a2a"); gr.addColorStop(1, "#2a1a0c");
    x.fillStyle = gr; x.beginPath(); x.moveTo(cx - R * .55, base); x.quadraticCurveTo(cx - R * .18, base - H * .5, cx - R * .13, base - H); x.lineTo(cx + R * .13, base - H); x.quadraticCurveTo(cx + R * .18, base - H * .5, cx + R * .55, base); x.closePath(); x.fill();
    x.strokeStyle = "#3a2614"; x.lineWidth = R * .1; x.lineCap = "round";
    for (const s of [-1, 1]) for (const [h, w] of [[.6, 1.3], [.8, 1]]) { const by = base - H * h; x.beginPath(); x.moveTo(cx, by); x.quadraticCurveTo(cx + s * R * w * .5, by - R * .25, cx + s * R * w, by - R * .55); x.stroke(); }
    for (let i = 0; i < 260; i++) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()); stamp(x, pick(["rgba(90,170,60,A)", "rgba(130,200,80,A)", "rgba(60,130,45,A)", "rgba(170,225,110,A)"]), cx + Math.cos(a) * r * 2.1 * R, base - R * .35 + (-3.1 + Math.sin(a) * r * 1.25) * R, R * rnd(.28, .5) * 1.4, .95); }
    x.globalAlpha = 1;
    treeURL = c.toDataURL();
    return treeURL;
  }
  function decorate() {
    const board = board2d(); if (!board || typeof state === "undefined") return;
    board.querySelectorAll(".saga-canopy").forEach((n) => n.remove());
    const trees = (state.units || []).filter((u) => u.alive && u.cardId === "elphin_the_world_tree" && u.pos);
    if (!trees.length) return;
    const tok = board.querySelector("g.unit-token"); const parent = tok?.parentNode; if (!parent) return;
    for (const u of trees) {
      // the sprite's hex is 40 px: scale it to this board's hexes, with its foot on the tile's centre
      const c = axialToPixel(u.pos), k = HEX_SIZE / 40, w = 256 * k, h = 320 * k;
      const im = document.createElementNS("http://www.w3.org/2000/svg", "image");
      im.setAttribute("class", "saga-canopy"); im.setAttribute("href", treeSprite());
      im.setAttribute("x", c.x - 128 * k); im.setAttribute("y", c.y + HEX_SIZE * .35 - 300 * k); im.setAttribute("width", w); im.setAttribute("height", h);
      im.setAttribute("pointer-events", "none");
      if (growing) im.style.opacity = "0";
      // the board group may be turned (Sideways/Vertical layouts): turn the tree back upright on its tile
      // (tokens may sit in an inner group: add up the turns of every group above it)
      let deg = 0;
      for (let n = parent; n && n !== board; n = n.parentNode) { const m = /rotate\(\s*(-?[\d.]+)/.exec(n.getAttribute?.("transform") || ""); if (m) deg += Number(m[1]); }
      if (deg % 360) im.setAttribute("transform", `rotate(${-deg} ${c.x} ${c.y})`);
      parent.insertBefore(im, tok);
    }
  }

  // ---- recurring effects of the summoned gods, each turn ----
  Object.assign(BUILD, {
    // The World Tree's Rootspread: roots creep out to the new Forest, saplings burst up; then poison spores drift to every enemy outside the Forest.
    rootspread(ev) {
      const tree = ev.units.find((u) => u.cardId === "elphin_the_world_tree" && u.alive);
      if (!tree) return null;
      const R = hexR(tree.pos);
      const grown = ev.grown.map((p) => ({ p, d: hexDist(p, tree.pos) })).sort((a, b) => a.d - b.d);
      const maxD = Math.max(1, ...grown.map((x) => x.d));
      const tiles = grown.map((x, i) => ({ ...x, at: 120 + (x.d / maxD) * 650 + (i % 3) * 25, bend: rnd(-.25, .25), sprouts: Array.from({ length: 6 }, () => ({ x: rnd(-.5, .5), y: rnd(-.35, .35), s: rnd(.16, .3), dl: rnd(0, 140) })) }));
      const SPORE = grown.length ? 1000 : 250;
      const foes = ev.poisoned.map((u, i) => ({ u, at: SPORE + i * 110, puffs: Array.from({ length: 7 }, () => ({ o: rnd(-.4, .4), dl: rnd(0, 160), s: rnd(.18, .32) })) }));
      const SPORE_T = 700, POP = 420;
      const end = Math.max(SPORE, ...foes.map((f) => f.at + SPORE_T + POP)) + 500;
      return {
        dur: end,
        sounds: [[0, "rustle", .9], ...(grown.length ? [[350, "spellNature", .8], [650, "rustle", .7]] : []), ...foes.slice(0, 4).map((f) => [f.at + SPORE_T, "spellPoison", .9])],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 450, this.dur);
          const c = at(tree.pos); if (!c) return;
          // the tree's glow as it stirs
          g.globalCompositeOperation = "lighter";
          const stir = seg(t, 0, 250) * (1 - seg(t, end - 900, end));
          radial(g, c.x, c.y - R * 1.9, R * 1.3, [[0, `rgba(190,255,150,${.25 * stir})`], [1, "rgba(120,220,90,0)"]]);
          g.globalCompositeOperation = "source-over";
          // roots creep to each new Forest tile, then saplings burst up there
          g.lineCap = "round";
          for (const x of tiles) {
            const e = at(x.p); if (!e) continue;
            const grow = easeOut(seg(t, x.at - 450, x.at)); if (grow <= 0) continue;
            const mx = (c.x + e.x) / 2 - (e.y - c.y) * x.bend, my = (c.y + e.y) / 2 + (e.x - c.x) * x.bend;
            const root = (w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(c.x, c.y + R * .3);
              for (let i = 1; i <= 14; i++) { const f = (i / 14) * grow; g.lineTo((1 - f) ** 2 * c.x + 2 * (1 - f) * f * mx + f * f * e.x, (1 - f) ** 2 * (c.y + R * .3) + 2 * (1 - f) * f * my + f * f * e.y); } g.stroke(); };
            g.globalAlpha = .8 * fade * (1 - seg(t, x.at + 500, x.at + 1100));
            root(R * .1, "#2e1d10"); root(R * .04, "#7a5a32"); root(R * .02, "rgba(170,240,110,.8)");
            const pop = seg(t, x.at, x.at + 500);
            if (pop > 0) {
              g.globalAlpha = 1;
              g.globalCompositeOperation = "lighter"; g.globalAlpha = (1 - pop) * .7 * fade; g.fillStyle = "#9cf07a"; hexPath(g, e.x, e.y, R * .92); g.fill(); g.globalCompositeOperation = "source-over";
              g.globalAlpha = (1 - pop * .8) * fade; g.strokeStyle = "#d8ffb0"; g.lineWidth = R * .07; hexPath(g, e.x, e.y, R * (.8 + .15 * easeOut(pop))); g.stroke(); g.globalAlpha = 1;
              for (const sp of x.sprouts) { const q = easeOut(seg(t, x.at + sp.dl, x.at + sp.dl + 300)); if (q <= 0) continue; const sx = e.x + sp.x * R, sy = e.y + sp.y * R, sa = fade * (1 - seg(t, x.at + 900, x.at + 1500)); g.globalAlpha = sa; g.fillStyle = "#24491c"; g.beginPath(); g.moveTo(sx, sy - R * sp.s * 2.2 * q); g.lineTo(sx + R * sp.s * .8, sy); g.lineTo(sx - R * sp.s * .8, sy); g.closePath(); g.fill(); g.fillStyle = "#5fa33e"; g.beginPath(); g.moveTo(sx, sy - R * sp.s * 2.2 * q); g.lineTo(sx + R * sp.s * .35, sy - R * sp.s * .3); g.lineTo(sx - R * sp.s * .5, sy - R * sp.s * .3); g.closePath(); g.fill(); g.globalAlpha = 1; }
            }
          }
          g.globalAlpha = 1;
          // spores drift from the crown to each enemy outside the Forest, then burst into poison
          const crown = { x: c.x, y: c.y - R * 2.6 };
          for (const f of foes) {
            const e = at(f.u.pos); if (!e) continue;
            const fly = seg(t, f.at, f.at + SPORE_T);
            if (fly > 0 && fly < 1) for (const pf of f.puffs) {
              const q = easeOut(clamp(fly - pf.dl / SPORE_T)); if (q <= 0) continue;
              const mx = (crown.x + e.x) / 2 + pf.o * R * 2, my = Math.min(crown.y, e.y) - R * 1.2;
              const x = (1 - q) ** 2 * crown.x + 2 * (1 - q) * q * mx + q * q * e.x, y = (1 - q) ** 2 * crown.y + 2 * (1 - q) * q * my + q * q * e.y;
              stamp(g, "rgba(170,90,210,A)", x, y, R * pf.s, .75 * fade); stamp(g, "rgba(150,230,90,A)", x, y, R * pf.s * .45, .8 * fade);
            }
            const hit = seg(t, f.at + SPORE_T, f.at + SPORE_T + POP + 500);
            if (hit > 0 && hit < 1) {
              g.globalCompositeOperation = "lighter";
              radial(g, e.x, e.y, R * (.5 + .6 * easeOut(hit)), [[0, `rgba(200,120,255,${.7 * (1 - hit)})`], [.5, `rgba(120,220,80,${.4 * (1 - hit)})`], [1, "rgba(90,40,140,0)"]]);
              g.globalCompositeOperation = "source-over";
              ring(g, e.x, e.y + R * .2, R * (.4 + .7 * easeOut(hit)), R * .07 * (1 - hit), "#b070e0", (1 - hit) * fade, .45);
              for (let i = 0; i < 9; i++) { const b = (hit * 1.4 + i * .11) % 1; stamp(g, i % 2 ? "rgba(180,110,230,A)" : "rgba(140,220,90,A)", e.x + Math.sin(i * 2.3) * R * .45, e.y + R * .2 - b * R * 1.1, R * (.08 + .05 * (i % 3)), (1 - b) * (1 - hit) * fade); }
              // the Poison number
              const a = seg(t, f.at + SPORE_T, f.at + SPORE_T + 150) * (1 - seg(t, f.at + SPORE_T + 700, f.at + SPORE_T + POP + 500));
              if (a > 0) { g.globalAlpha = a * fade; g.font = `900 ${Math.round(R * .55)}px Georgia, serif`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "#2a1038"; const ty = e.y - R * .7 - hit * R * .3; g.strokeText("Poison 2", e.x, ty); g.fillStyle = "#d7a8ff"; g.fillText("Poison 2", e.x, ty); g.globalAlpha = 1; }
            }
          }
          g.globalAlpha = 1;
        }
      };
    },

    // Tideflow (Deluge Priestess): a wave rolls from the unit onto the tile next to it, which floods.
    tideflow(ev) {
      const god = ev.units.find((u) => u.id === ev.source && u.alive);
      if (!god || !ev.tile) return null;
      const R = hexR(god.pos), WAVE = 520;
      const drops = Array.from({ length: 70 }, () => { const a = rnd(0, TAU), sp = rnd(.5, 2); return { vx: Math.cos(a) * sp, vy: -rnd(.8, 2.6), r: rnd(.04, .09), life: rnd(450, 800) }; });
      return {
        dur: WAVE + 1300,
        sounds: [[0, "splash", .8], [WAVE, "splash", 1.2]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 400, this.dur);
          const c = at(god.pos), e = at(ev.tile); if (!c || !e) return;
          // the wave crest rolls across
          const w = easeOut(seg(t, 0, WAVE));
          if (w < 1) {
            const x = lerp(c.x, e.x, w), y = lerp(c.y, e.y, w) - Math.sin(w * Math.PI) * R * .5;
            const ang = Math.atan2(e.y - c.y, e.x - c.x);
            for (let i = 0; i < 12; i++) { const o = (i - 5.5) / 5.5, px = x + Math.cos(ang + Math.PI / 2) * o * R * .8, py = y + Math.sin(ang + Math.PI / 2) * o * R * .8; stamp(g, "rgba(40,110,170,A)", px, py, R * .38, .7 * fade); stamp(g, "rgba(210,245,255,A)", px + Math.cos(ang) * R * .15, py + Math.sin(ang) * R * .15 - R * .1, R * .2, .85 * fade); }
          }
          // the tile floods: a blue wash and ripples, then a splash
          const fl = seg(t, WAVE - 80, WAVE + 900);
          if (fl > 0) {
            g.globalAlpha = .55 * (1 - fl * .6) * fade; g.fillStyle = "#3d8fd0"; hexPath(g, e.x, e.y, R * .95 * easeOut(Math.min(1, fl * 2.5))); g.fill(); g.globalAlpha = 1;
            for (let k = 0; k < 3; k++) { const q = clamp(fl * 1.4 - k * .2); if (q > 0 && q < 1) ring(g, e.x, e.y, R * (.2 + .8 * q), R * .05 * (1 - q), "#dff6ff", (1 - q) * fade, .5); }
            const age = t - WAVE;
            if (age > 0) for (const d of drops) { if (age > d.life) continue; const f = age / d.life; stamp(g, "rgba(220,245,255,A)", e.x + d.vx * R * f, e.y + (d.vy * f + 2.2 * f * f) * R, R * d.r * 2, (1 - f) * fade); }
          }
        }
      };
    },
    // The Old God strikes (Abyssal Reach): its eyes glow, the water under the target darkens and boils,
    // a great tentacle rises out of it and slams down, then sinks back. Off the water, it lashes out from the god.
    abyss(ev) {
      const god = ev.units.find((u) => u.id === ev.source), foe = ev.units.find((u) => u.id === ev.target);
      if (!god || !foe) return null;
      const R = hexR(foe.pos), RISE = 380, SLAM = 760, wet = !!ev.wet;
      const drops = Array.from({ length: 90 }, () => { const a = -Math.PI / 2 + rnd(-1.4, 1.4), sp = rnd(.8, 3); return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(.04, .1), life: rnd(500, 900) }; });
      const bubbles = Array.from({ length: 14 }, () => ({ x: rnd(-.6, .6), y: rnd(-.3, .3), dl: rnd(0, 300), s: rnd(.05, .11) }));
      const side = Math.random() < .5 ? -1 : 1;
      return {
        dur: SLAM + 1000,
        sounds: [[0, "heartbeat", 1], [RISE - 120, "splash", .9], [SLAM, "thud", 1.4], [SLAM, "splash", 1.3]],
        shakes: [[SLAM, 1.3]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 350, this.dur);
          const c = at(god.pos), e = at(foe.pos); if (!c || !e) return;
          // the god's eyes flare
          const glow = seg(t, 0, 200) * (1 - seg(t, SLAM + 200, SLAM + 700));
          g.globalCompositeOperation = "lighter";
          for (const sx of [-1, 1]) radial(g, c.x + sx * R * .35, c.y - R * .35, R * .6, [[0, `rgba(150,255,245,${glow})`], [.4, `rgba(80,230,230,${.6 * glow})`], [1, "rgba(60,200,220,0)"]]);
          g.globalCompositeOperation = "source-over";
          // a dark current runs from the god to the target before the strike, so it is clear who struck
          const run = seg(t, 60, RISE);
          if (run > 0 && t < SLAM + 300) {
            const trailA = 1 - seg(t, SLAM, SLAM + 300);
            for (let i = 0; i < 18; i++) { const f = i / 17; if (f > run) break; const x = lerp(c.x, e.x, f) + Math.sin(f * 9 + t / 120) * R * .18, y = lerp(c.y, e.y, f) + Math.cos(f * 7 + t / 140) * R * .12;
              stamp(g, "rgba(4,24,40,A)", x, y, R * .42, .55 * trailA); stamp(g, "rgba(120,230,240,A)", x, y, R * .12, .5 * trailA * (1 - Math.abs(f - run) * 2)); }
          }
          g.globalCompositeOperation = "lighter";
          g.globalCompositeOperation = "source-over";
          // base of the tentacle: under the target if it stands on water, else beside the god
          const base = wet ? { x: e.x + side * R * .55, y: e.y + R * .35 } : { x: c.x + side * R * .3, y: c.y + R * .3 };
          if (wet) {
            const dk = seg(t, 0, 300) * (1 - seg(t, SLAM + 400, SLAM + 1000));
            radial(g, base.x, base.y, R * 1.2, [[0, `rgba(2,14,26,${.75 * dk})`], [1, "rgba(2,14,26,0)"]]);
            for (const b of bubbles) { const q = ((t - b.dl) / 380) % 1; if (t < b.dl || t > SLAM + 200) continue; stamp(g, "rgba(200,240,255,A)", base.x + b.x * R, base.y + b.y * R - q * R * .3, R * b.s, (1 - q) * .8); }
            for (let k = 0; k < 2; k++) { const q = clamp(seg(t, 80 + k * 120, 600 + k * 120)); if (q > 0 && q < 1) ring(g, base.x, base.y, R * (.3 + .8 * q), R * .05 * (1 - q), "#bfeaff", 1 - q, .45); }
          }
          // the tentacle: rises and curls, then slams onto the target, then sinks back
          const up = easeOut(seg(t, RISE - 150, SLAM - 120)), slam = seg(t, SLAM - 120, SLAM), sink = seg(t, SLAM + 250, SLAM + 800);
          const H = R * (wet ? 3.3 : 2) * up * (1 - sink);
          if (H > 1) {
            const hi = { x: base.x + side * R * .8, y: base.y - H }, hit = { x: e.x, y: e.y - R * .15 };
            const tip = { x: lerp(hi.x, hit.x, slam * (1 - sink)), y: lerp(hi.y, hit.y, slam * (1 - sink)) + sink * R * .8 };
            const ctrl = { x: base.x - side * R * .7 * (1 - slam * .6), y: base.y - H * (.9 - slam * .3) };
            const N = 22, pts = [];
            for (let i = 0; i <= N; i++) { const f = i / N, w = Math.sin(t / 90 + f * 5) * R * .05 * (1 - slam);
              pts.push({ x: (1 - f) ** 2 * base.x + 2 * (1 - f) * f * ctrl.x + f * f * tip.x + w, y: (1 - f) ** 2 * base.y + 2 * (1 - f) * f * ctrl.y + f * f * tip.y }); }
            g.lineCap = "round"; g.globalAlpha = fade;
            for (let i = 0; i < N; i++) { const f = i / N, wdt = R * (.6 * (1 - f) + .07);
              g.strokeStyle = "#0b2a33"; g.lineWidth = wdt + R * .06; g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
              g.strokeStyle = f < .5 ? "#1f5a63" : "#2c727a"; g.lineWidth = wdt; g.stroke(); }
            // suckers along the inside of the curl
            g.fillStyle = "#c8a9b8";
            for (let i = 3; i < N - 2; i += 2) { const f = i / N, a = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) + side * Math.PI / 2, rr = R * .11 * (1 - f) + R * .03;
              g.beginPath(); g.arc(pts[i].x + Math.cos(a) * R * .14 * (1 - f), pts[i].y + Math.sin(a) * R * .14 * (1 - f), rr * .55, 0, TAU); g.fill(); }
            g.globalAlpha = 1;
          }
          // the slam: a burst of water and a dark flash on the target
          const age = t - SLAM;
          if (age > 0) {
            const q = clamp(age / 600);
            g.globalCompositeOperation = "lighter"; radial(g, e.x, e.y, R * (.5 + .9 * easeOut(q)), [[0, `rgba(190,250,255,${.8 * (1 - q)})`], [1, "rgba(60,160,200,0)"]]); g.globalCompositeOperation = "source-over";
            ring(g, e.x, e.y + R * .2, R * (.4 + 1.3 * easeOut(q)), R * .1 * (1 - q), "#e6fbff", (1 - q) * fade, .45);
            for (const d of drops) { if (age > d.life) continue; const f = age / d.life; stamp(g, "rgba(220,245,255,A)", e.x + d.vx * R * f, e.y + (d.vy * f + 2.5 * f * f) * R, R * d.r * 2, (1 - f) * fade); }
          }
        }
      };
    },

    // The Old God wakes from its Slumber: the water around it stills, two great eyes open, a ring of spray.
    wake(ev) {
      const god = ev.units.find((u) => u.id === ev.source && u.alive);
      if (!god) return null;
      const R = hexR(god.pos);
      return {
        dur: 1700,
        sounds: [[0, "heartbeat", 1.1], [600, "splash", 1]],
        shakes: [[600, .7]],
        draw(g, t) {
          const fade = 1 - seg(t, 1300, 1700);
          const c = at(god.pos); if (!c) return;
          const dark = seg(t, 0, 400);
          radial(g, c.x, c.y, R * 2.2, [[0, `rgba(5,20,35,${.6 * dark * fade})`], [1, "rgba(5,20,35,0)"]]);
          const open = easeOut(seg(t, 350, 700));
          for (const sx of [-1, 1]) {
            const ex = c.x + sx * R * .45, ey = c.y - R * .55;
            g.globalCompositeOperation = "lighter";
            radial(g, ex, ey, R * .6, [[0, `rgba(120,255,240,${.8 * open * fade})`], [1, "rgba(60,200,220,0)"]]);
            g.globalCompositeOperation = "source-over";
            g.globalAlpha = fade; g.fillStyle = "#c8fff6"; g.beginPath(); g.ellipse(ex, ey, R * .2, R * .16 * open + .5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
          }
          const sp = seg(t, 600, 1500);
          if (sp > 0) for (let k = 0; k < 3; k++) { const q = clamp(sp * 1.3 - k * .15); if (q > 0 && q < 1) ring(g, c.x, c.y + R * .2, R * (.5 + 1.6 * q), R * .08 * (1 - q), "#dff6ff", (1 - q) * fade, .5); }
          if (t > 700 && t < 1500) { g.globalAlpha = seg(t, 700, 850) * (1 - seg(t, 1200, 1500)); g.font = `900 ${Math.round(R * .5)}px Georgia, serif`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "#04202c"; g.strokeText("Awake", c.x, c.y - R * 1.3); g.fillStyle = "#bff6ff"; g.fillText("Awake", c.x, c.y - R * 1.3); g.globalAlpha = 1; }
        }
      };
    }
  });

  // ---- watching the game ----
  let known = new Map(), flames = new Set(), terrain = {}, lastLog = 0, first = true;
  function snap() {
    known = new Map((state.units || []).map((u) => [u.id, { pos: u.pos ? { ...u.pos } : null, alive: !!u.alive, hp: Number(u.health) || 0 }]));
    flames = new Set(Object.keys(state.flames || {}));
    terrain = { ...(state.terrain || {}) };
  }
  function update() {
    if (typeof state === "undefined" || !Array.isArray(state?.units) || window.CORN_TRIAL_RUN) return;
    // place the standing tree once the whole render has finished (the board's turn is set after this runs)
    if (!update.__deco) { update.__deco = true; queueMicrotask(() => { update.__deco = false; try { decorate(); } catch (e) { console.warn("Saga board:", e); } }); }
    const log = state.log || [];
    const reset = first || log.length < lastLog;
    const lines = reset ? [] : log.slice(lastLog);
    lastLog = log.length;
    const before = known, flamesBefore = flames, terrainBefore = terrain;
    snap();
    if (reset) { first = false; return; }
    if (!motionOn()) return;
    const snapUnits = () => state.units.filter((u) => u.pos).map((u) => ({ id: u.id, name: u.name, cardId: u.cardId, type: u.type, owner: u.owner, pos: { ...u.pos }, alive: !!u.alive }));
    for (const line of lines) {
      // recurring: the World Tree's Rootspread and the Old God's Tideflow, at the start of a turn
      const rs = /^(.+?): Forest spreads (\d+) tiles?; (\d+) enem/.exec(String(line));
      if (rs) {
        const tree = state.units.find((u) => u.alive && u.cardId === "elphin_the_world_tree" && u.name === rs[1]) || state.units.find((u) => u.alive && u.cardId === "elphin_the_world_tree");
        if (tree) {
          const grown = Object.entries(state.terrain || {}).filter(([k, v]) => v === "Forest" && terrainBefore[k] !== "Forest").map(([k]) => keyPos(k));
          const poisoned = enemies(tree.owner).filter((u) => u.pos && u.statuses?.Poison && state.terrain?.[`${u.pos.q},${u.pos.r}`] !== "Forest");
          queue.push({ kind: "rootspread", seat: tree.owner, units: snapUnits(), grown, poisoned: poisoned.map((u) => ({ id: u.id, pos: { ...u.pos } })) });
        }
        continue;
      }
      const tf = /^(.+?)'s Tideflow floods \((-?\d+),(-?\d+)\)\./.exec(String(line));
      if (tf) { const src = state.units.find((u) => u.alive && u.name === tf[1] && u.keywords?.Tideflow); if (src) queue.push({ kind: "tideflow", source: src.id, units: snapUnits(), tile: { q: Number(tf[2]), r: Number(tf[3]) } }); continue; }
      const ak = /^(?:Reactive )?(.+?) attacks (.+?)\.$/.exec(String(line));
      if (ak) {
        const src = state.units.find((u) => u.cardId === "nereid_the_old_god" && u.name === ak[1] && u.pos);
        const tgt = src && state.units.find((u) => u.name === ak[2] && u.pos && u.owner !== src.owner && (u.alive || before.get(u.id)?.alive));
        if (src && tgt) { const k = `${tgt.pos.q},${tgt.pos.r}`, tr = state.terrain?.[k]; queue.push({ kind: "abyss", source: src.id, target: tgt.id, wet: tr === "Water" || tr === "Flood", units: snapUnits() }); }
        continue;
      }
      const wk = /^(.+?) wakes from its Slumber\./.exec(String(line));
      if (wk) { const src = state.units.find((u) => u.alive && u.name === wk[1] && u.cardId === "nereid_the_old_god"); if (src) queue.push({ kind: "wake", source: src.id, units: snapUnits() }); continue; }
      const m = /^(P\d) casts (.+?) from (.+?) for (\d+) Mana\./.exec(String(line));
      const kind = m && FINISHERS[m[2]];
      if (!kind) continue;
      const units = state.units.map((u) => {
        const b = before.get(u.id);
        return { id: u.id, name: u.name, cardId: u.cardId, type: u.type, owner: u.owner, pos: u.pos ? { ...u.pos } : null, alive: !!u.alive,
          before: b?.pos || null, wasAlive: !!b?.alive, lost: b ? Math.max(0, b.hp - (u.alive ? Math.max(0, Number(u.health) || 0) : 0)) : 0,
          elder: !!u.keywords?.Elder };
      }).filter((u) => u.pos);
      queue.push({ kind, seat: m[1], name: m[2], units, flamesBefore });
    }
    if (queue.length > 4) queue.splice(0, queue.length - 4);
    pump();
  }

  if (typeof render === "function" && !render.__sagaWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Saga board:", error); }
      return result;
    };
    render.__sagaWrapped = true;
  }

  // CornSagaBoard.play(kind, ev) plays one directly (tests); ev as update() builds it.
  window.CornSagaBoard = { version: VERSION, FINISHERS, busy: () => !!playing || queue.length > 0, playing: () => !!playing, play(kind, ev) { queue.push({ kind, seat: "P1", units: [], flamesBefore: new Set(), ...ev }); pump(); }, update };
})();
