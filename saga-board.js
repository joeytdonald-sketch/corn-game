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
//   The Dwarves' three (v0.211.0): a hammer made of broken Plate, stone doors and chains, falling Mountains.
// It reads the game log and compares the board before and after, so it works for local play, the bot and
// online moves alike, in the 2D board and the 3D view. Movement animation off (or the system's reduced
// motion setting) skips the effects; the World Tree's canopy still shows.
(function () {
  "use strict";

  const VERSION = "0.212.0";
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
    "The Burning Pact": "pact", "Heaven's Wrath": "wrath", "The Desert Reclaims": "desert",
    // v0.186.9 the other big spells (6 Mana) get board effects too
    "Storm Front": "wrath", "Conflagration": "blast", "Wrath of the Wildwood": "blast", "Judgement of Dawn": "blast", "Great Sandstorm": "blast",
    // v0.211.0 the three Dwarf Sagas
    "Every Hammer at Once": "hammers", "The Hold Is Sealed": "hold", "Bring Down the Mountain": "collapse"
  };
  const BLAST = {
    "Conflagration": { look: "fire", col: "255,120,40", hot: "255,220,140", sounds: [[0, "whoosh", 1], [520, "spellFire", 1.4], [560, "fire", 1.2]] },
    "Wrath of the Wildwood": { look: "wild", col: "110,200,70", hot: "220,255,170", sounds: [[0, "rustle", 1.2], [380, "spellRoots", 1.4], [560, "thud", 1.2]] },
    "Judgement of Dawn": { look: "dawn", col: "255,210,110", hot: "255,252,225", sounds: [[0, "spellChant", 1], [540, "spellLightning", .6], [560, "hit", 1.2]] },
    "Great Sandstorm": { look: "sand", col: "230,180,100", hot: "255,240,200", sounds: [[0, "whoosh", 1.2], [200, "rustle", 1.4], [520, "spellGust", 1.3], [620, "thud", 1]] }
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
    // the Harvest Mother's Mask waits for the "her turn" banner to clear first
    // (the banner shows a moment after the turn starts, so give it time to appear, then wait for it to go; 4 s at most)
    const head = queue[0];
    if (head?.holdBot) {
      head.t0 = head.t0 || Date.now();
      const call = document.querySelector("#lbTurnCall.show"), age = Date.now() - head.t0;
      if (call) head.sawCall = true;
      if (age < 4000 && (call || (!head.sawCall && age < 700))) { setTimeout(pump, 100); return; }
    }
    const ev = queue.shift();
    let fx = null;
    try { fx = BUILD[ev.kind]?.(ev); } catch (e) { console.warn("Saga board:", e); }
    if (!fx) { pump(); return; }
    if (ev.holdBot) fx.holdBot = true;
    canvasUp(); playing = fx;
    try { fx.start?.(); } catch {}
    const t0 = performance.now();
    const step = (now) => {
      if (!cv.isConnected) { try { fx.end?.(); } catch {} playing = null; return; }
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
            g.globalCompositeOperation = "lighter"; g.lineCap = "butt"; g.lineJoin = "miter";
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
              g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = on * fade * (.55 + .45 * Math.sin(t / 90 - s)); g.strokeStyle = "#ffd870"; g.lineWidth = R * .12; g.lineCap = "butt"; g.lineJoin = "miter"; g.shadowColor = "#ffb030"; g.shadowBlur = 10;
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

    // The Burning Pact: fire runs from Elder to Elder, along the line two of them make or round the shape of three or more. Everything
    // on it and inside it ignites, then it spreads to every tile next to it (v0.212.0).
    pact(ev) {
      const elders = ev.units.filter((u) => u.owner === ev.seat && u.alive && u.elder);
      const lit = Object.keys(state.flames || {}).filter((k) => !ev.flamesBefore.has(k)).map(keyPos);
      if (elders.length < 2 && !lit.length) return null;
      const R = hexR((elders[0] || { pos: lit[0] }).pos);
      const cq = elders.reduce((s, u) => s + u.pos.q, 0) / Math.max(1, elders.length), cr = elders.reduce((s, u) => s + u.pos.r, 0) / Math.max(1, elders.length);
      const centre = { q: cq, r: cr };
      // The corners of the shape, in order; an Elder inside it flares, but the line doesn't turn in to it.
      const corners = window.CornFinishers.cornersOf(elders.map((u) => u.pos)).map((p) => elders.find((u) => u.pos === p));
      const ring_ = corners.concat(elders.filter((u) => !corners.includes(u))), sidesN = corners.length === 2 ? 1 : corners.length > 2 ? corners.length : 0;
      const inside = new Set(window.CornFinishers.pactTiles(elders.map((u) => u.pos)).inside.map((h) => `${h.q},${h.r}`)), within = lit.filter((p) => inside.has(`${p.q},${p.r}`));
      const TRACE = 260 + Math.max(2, sidesN) * 260, IGNITE = TRACE + 150;
      const mid = { q: Math.round(cq), r: Math.round(cr) }, catches = new Map(within.map((p) => [p, IGNITE + hexDist(p, mid) * 120 + rnd(0, 80)]));
      const tiles = lit.map((p) => {
        // Outside the shape: it catches from the nearest burning tile, later and lower.
        const from = catches.has(p) ? null : (within.length ? within : elders.map((u) => u.pos)).reduce((a, b) => (hexDist(b, p) < hexDist(a, p) ? b : a));
        return { p, from, at: from ? (catches.get(from) ?? IGNITE) + 420 + rnd(0, 160) : catches.get(p), fl: Array.from({ length: from ? 6 : 9 }, () => ({ x: rnd(-.6, .6), y: rnd(-.35, .5), ph: rnd(0, 1000), s: from ? rnd(.22, .36) : rnd(.3, .5) })) };
      });
      const last = tiles.reduce((m, x) => Math.max(m, x.at), IGNITE);
      return {
        dur: last + 1500,
        sounds: [[0, "fire", .8], ...ring_.map((_, i) => [260 + i * 260, "fire", .7]), [IGNITE, "thud", 1.3], [IGNITE + 100, "fire", 1.4], [IGNITE + 520, "fire", 1.2]],
        shakes: [[IGNITE, 1.3]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 600, this.dur);
          const pts = ring_.map((u) => at(u.pos));
          if (pts.some((p) => !p)) return;
          // each Elder flares as the pact reaches it
          pts.forEach((p, i) => { const on = seg(t, i * 260, i * 260 + 200); if (on <= 0) return; g.globalCompositeOperation = "lighter"; radial(g, p.x, p.y, R * (1 + .15 * Math.sin(t / 80 + i)), [[0, `rgba(255,200,90,${.7 * on * fade})`], [1, "rgba(255,70,10,0)"]]); g.globalCompositeOperation = "source-over"; });
          // the fire line: along the two Elders' line, or round the shape
          if (sidesN) {
            const n = sidesN, m = corners.length, prog = seg(t, 260, TRACE) * n;
            g.lineCap = "butt"; g.lineJoin = "miter"; g.globalCompositeOperation = "lighter";
            for (const [w, c] of [[R * .35, "rgba(255,90,20,.35)"], [R * .14, "rgba(255,170,50,.9)"], [R * .05, "rgba(255,245,200,1)"]]) {
              g.globalAlpha = fade; g.strokeStyle = c; g.lineWidth = w; g.shadowColor = "#ff5a10"; g.shadowBlur = 16; g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
              for (let i = 0; i < Math.min(n, Math.ceil(prog)); i++) { const a = pts[i], b = pts[(i + 1) % m], f = Math.min(1, prog - i); g.lineTo(lerp(a.x, b.x, f), lerp(a.y, b.y, f)); }
              g.stroke();
            }
            g.shadowBlur = 0;
            // flames along the line
            for (let i = 0; i < Math.min(n, Math.ceil(prog)); i++) { const a = pts[i], b = pts[(i + 1) % m], f = Math.min(1, prog - i); for (let j = 0; j < 8; j++) { const q = (j + .5) / 8; if (q > f) break; flame(g, lerp(a.x, b.x, q), lerp(a.y, b.y, q), R * (.22 + .08 * Math.sin(t / 60 + j * 2 + i)), ((t / 400 + j * .37) % 1), .8 * fade); } }
            g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
          }
          // the tiles inside catch fire, the centre first; then the ones next to them, from a tongue of flame that leaps across
          for (const x of tiles) {
            const e = at(x.p); if (!e) continue;
            const leap = x.from ? seg(t, x.at - 260, x.at + 60) : 0;
            if (leap > 0 && leap < 1) {
              const s = at(x.from);
              if (s) { g.globalCompositeOperation = "lighter"; for (let k = 0; k < 4; k++) { const f = clamp(leap - k * .1); flame(g, lerp(s.x, e.x, f), lerp(s.y, e.y, f) - Math.sin(f * Math.PI) * R * .35, R * (.42 - k * .07), ((t + k * 130) / 420) % 1, .8 * fade); } g.globalCompositeOperation = "source-over"; }
            }
            const on = seg(t, x.at, x.at + 250); if (on <= 0) continue;
            const burst = seg(t, x.at, x.at + 450);
            g.globalAlpha = (x.from ? .24 : .35) * on * fade; g.fillStyle = "#ff4a10"; hexPath(g, e.x, e.y, R * .95); g.fill(); g.globalAlpha = 1;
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
          g.globalCompositeOperation = "lighter"; g.lineCap = "butt"; g.lineJoin = "miter";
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
    known = new Map((state.units || []).map((u) => [u.id, { pos: u.pos ? { ...u.pos } : null, alive: !!u.alive, hp: Number(u.health) || 0, plate: Number(u.keywords?.Plate) || 0 }]));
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
      const pacted = kind === "pact" ? window.CornFinishers.elders(m[1]).map((u) => u.id) : []; // a Daemon Leader counts as one
      const units = state.units.map((u) => {
        const b = before.get(u.id);
        return { id: u.id, name: u.name, cardId: u.cardId, type: u.type, owner: u.owner, pos: u.pos ? { ...u.pos } : null, alive: !!u.alive,
          before: b?.pos || null, wasAlive: !!b?.alive, lost: b ? Math.max(0, b.hp - (u.alive ? Math.max(0, Number(u.health) || 0) : 0)) : 0,
          elder: kind === "pact" ? pacted.includes(u.id) : !!u.keywords?.Elder, construct: !!u.keywords?.DwarvenConstruct, rooted: !!u.alive && !!u.statuses?.Root,
          plateLost: Math.max(0, (b?.plate || 0) - (Number(u.keywords?.Plate) || 0)) };
      }).filter((u) => u.pos);
      const said = lines.map((l) => String(l)).filter((l) => l.startsWith(`${m[2]} resolves on `)).pop();
      if (m[2] in { "Every Hammer at Once": 1, "The Hold Is Sealed": 1, "Bring Down the Mountain": 1 }) rockArt(); // the painting is ready by the time the close-up ends
      queue.push({ kind, seat: m[1], name: m[2], units, flamesBefore, terrainBefore, target: said ? said.slice(m[2].length + 13).replace(/\.$/, "") : "" });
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

  // ---- v0.186.5 the Harvest Mother's Masks ----
  // The user (2026-12-24): "Harvest Mother needs to announce at the start of her turn what Mask she is wearing,
  // and have an effect on the board for what happens, and an animation to start her turn with that mask and
  // noise. Right now it's like, what is she doing?" At the start of her turn: a banner names the Mask and what
  // it does, the Mask rises over her and settles on her face with a shockwave in its colour, then every tile and
  // Unit it touched lights up: flames, floods, sand, healing, Shields, the gale's cuts, a Scarab rising.
  const MASK_LOOK = {
    Daemons: { col: "#ff6a2a", rgb: "255,110,40", face: ["#ffb070", "#c8401a", "#3a0e08"], sound: "mask_Daemons" },
    Nereids: { col: "#4fb4f0", rgb: "80,180,240", face: ["#c8f0ff", "#3d8fc8", "#0c2a40"], sound: "mask_Nereids" },
    Elphin: { col: "#7ad85a", rgb: "120,215,90", face: ["#d8f5b0", "#5aa040", "#14300e"], sound: "mask_Elphin" },
    Humanum: { col: "#f5cc50", rgb: "250,205,90", face: ["#fff2c0", "#d8a030", "#4a2c08"], sound: "mask_Humanum" },
    Sylphs: { col: "#bba8ff", rgb: "190,170,255", face: ["#f0ecff", "#9080e0", "#221a50"], sound: "mask_Sylphs" },
    Duneborn: { col: "#ecb46a", rgb: "236,180,106", face: ["#fff0d0", "#d09048", "#4a2a10"], sound: "mask_Duneborn" }
  };
  function drawMask(g, x, y, s, m, a = 1, t = 0) {
    const L = MASK_LOOK[m]; if (!L || a <= 0 || s <= 0) return;
    g.save(); g.translate(x, y); g.globalAlpha = a;
    // what is behind the face: rays, horns, fins, antlers, feathers, a crest
    g.lineCap = "round";
    if (m === "Duneborn") { g.fillStyle = L.col; for (let i = 0; i < 14; i++) { const an = i / 14 * TAU + t * .0004; g.beginPath(); g.moveTo(Math.cos(an - .12) * s * .8, Math.sin(an - .12) * s * .9); g.lineTo(Math.cos(an) * s * 1.45, Math.sin(an) * s * 1.5); g.lineTo(Math.cos(an + .12) * s * .8, Math.sin(an + .12) * s * .9); g.fill(); } }
    if (m === "Daemons") { g.fillStyle = "#2a0a06"; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * s * .45, -s * .7); g.quadraticCurveTo(sx * s * 1.25, -s * 1.0, sx * s * .95, -s * 1.7); g.quadraticCurveTo(sx * s * .95, -s * 1.05, sx * s * .2, -s * .85); g.fill(); }
      for (let i = 0; i < 5; i++) flame(g, (i - 2) * s * .22, -s * .72 + Math.abs(i - 2) * s * .08, s * (.22 - Math.abs(i - 2) * .03), (t * .002 + i * .3) % 1, a * .9); }
    if (m === "Nereids") { g.fillStyle = L.face[1]; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * s * .7, -s * .3); g.quadraticCurveTo(sx * s * 1.4, -s * .55, sx * s * 1.3, s * .25); g.quadraticCurveTo(sx * s * 1.05, 0, sx * s * .72, s * .35); g.fill(); } }
    if (m === "Elphin") { g.strokeStyle = "#4a3018"; g.lineWidth = s * .09; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * s * .3, -s * .85); g.lineTo(sx * s * .65, -s * 1.5); g.moveTo(sx * s * .5, -s * 1.2); g.lineTo(sx * s * .95, -s * 1.35); g.moveTo(sx * s * .58, -s * 1.38); g.lineTo(sx * s * .45, -s * 1.75); g.stroke();
      g.fillStyle = L.col; for (const [lx, ly] of [[.95, -1.35], [.45, -1.75], [.7, -1.55]]) { g.beginPath(); g.ellipse(sx * s * lx, s * ly, s * .14, s * .07, sx * .6, 0, TAU); g.fill(); } } }
    if (m === "Sylphs") { for (let i = 0; i < 7; i++) { const an = -Math.PI / 2 + (i - 3) * .32; g.save(); g.rotate(an + Math.PI / 2); g.fillStyle = i % 2 ? L.face[0] : L.col; g.beginPath(); g.ellipse(0, -s * 1.25, s * .13, s * .5, 0, 0, TAU); g.fill(); g.restore(); } }
    if (m === "Humanum") { g.fillStyle = "#b01818"; g.beginPath(); g.moveTo(-s * .12, -s * .85); g.quadraticCurveTo(0, -s * 1.9, s * .5, -s * 1.55); g.quadraticCurveTo(s * .15, -s * 1.3, s * .12, -s * .85); g.fill(); }
    // the face
    const gr = g.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, L.face[0]); gr.addColorStop(.55, L.face[1]); gr.addColorStop(1, L.face[2]);
    g.shadowColor = L.col; g.shadowBlur = s * .6; g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * .82, -s, s * .86, -s * .1, s * .62, s * .5); g.quadraticCurveTo(s * .35, s * 1.02, 0, s * 1.05); g.quadraticCurveTo(-s * .35, s * 1.02, -s * .62, s * .5); g.bezierCurveTo(-s * .86, -s * .1, -s * .82, -s, 0, -s); g.closePath(); g.fill();
    g.shadowBlur = 0; g.strokeStyle = L.face[2]; g.lineWidth = Math.max(1.5, s * .05); g.stroke();
    if (m === "Humanum") { g.fillStyle = "rgba(90,55,10,.55)"; g.fillRect(-s * .7, -s * .5, s * 1.4, s * .14); g.fillStyle = "#fff2c0"; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(i * s * .28, -s * .43, s * .04, 0, TAU); g.fill(); } }
    if (m === "Nereids") { g.strokeStyle = "rgba(230,250,255,.75)"; g.lineWidth = s * .04; for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 12; i++) { const xx = -s * .55 + i / 12 * s * 1.1; g.lineTo(xx, s * (.32 + k * .14) + Math.sin(i * 1.2 + t * .006) * s * .04); } g.stroke(); } }
    if (m === "Daemons") { g.strokeStyle = "rgba(40,6,2,.7)"; g.lineWidth = s * .05; g.beginPath(); g.moveTo(-s * .2, -s * .8); g.lineTo(-s * .05, -s * .45); g.lineTo(-s * .18, -s * .2); g.stroke(); }
    if (m === "Elphin") { g.strokeStyle = "rgba(30,70,20,.7)"; g.lineWidth = s * .035; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * s * .15, s * .2); g.quadraticCurveTo(sx * s * .5, s * .35, sx * s * .45, s * .7); g.stroke(); } }
    // eyes, glowing in the Mask's colour, and a thin mouth
    for (const sx of [-1, 1]) {
      g.fillStyle = "#0e0604"; g.beginPath(); g.ellipse(sx * s * .3, -s * .12, s * .19, s * .1, sx * -.25, 0, TAU); g.fill();
      g.globalCompositeOperation = "lighter"; radial(g, sx * s * .3, -s * .12, s * .2, [[0, `rgba(255,255,240,${a})`], [.35, `rgba(${L.rgb},${a})`], [1, `rgba(${L.rgb},0)`]]); g.globalCompositeOperation = "source-over"; g.globalAlpha = a;
    }
    g.strokeStyle = "#0e0604"; g.lineWidth = s * .05; g.beginPath(); g.moveTo(-s * .2, s * .55); g.quadraticCurveTo(0, s * .62, s * .2, s * .55); g.stroke();
    g.restore();
  }
  function tag(g, x, y, text, col, size, a) {
    if (a <= 0) return;
    g.globalAlpha = a; g.font = `900 ${Math.round(size)}px Georgia, serif`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "rgba(20,10,5,.9)";
    g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y); g.globalAlpha = 1;
  }
  function wrapText(g, text, maxW) {
    const words = String(text || "").split(" "), lines = []; let line = "";
    for (const w of words) { const tt = line ? line + " " + w : w; if (g.measureText(tt).width > maxW && line) { lines.push(line); line = w; } else line = tt; }
    if (line) lines.push(line); return lines;
  }
  // ---- v0.186.7 the close-up before her Mask lands ----
  // The user (2026-12-24): "how we have Leaders appear for kills, I want her to appear and display her with her
  // new Mask and some effects. Make it feel impactful." Like the battle close-ups: the screen goes dark, her
  // painting sweeps in, the Mask falls out of the sky and slams onto her face (flash, shockwave, shake, a burst in
  // the Mask's faction: embers, spray, leaves, gold sparks, feathers, sand), and its name is stamped beside her.
  // Then it cuts back to the board, where the Mask has landed and its effects play.
  const CUT = 2700, SLAM = 1100; // the close-up's length; when the Mask hits her face (the drone's boom is at 1.1 s)
  const FACE = { x: .5, y: .264, w: .088 }; // her eye line and face width in hr_boss_mother (share of the painting)
  // The six painted Masks (Midjourney, in her portrait's style; assets/art/harvest/masks): where the eyes are
  // and how wide the face is in each, as a share of the image. The drawn Mask stands in until they load.
  const PAINTED = { Daemons: [.576, .538, .35], Nereids: [.5, .612, .4], Elphin: [.496, .522, .30], Humanum: [.501, .538, .373], Sylphs: [.65, .586, .27], Duneborn: [.501, .442, .394] };
  const pImg = {};
  function paintedMask(m) {
    if (!PAINTED[m]) return null;
    if (!pImg[m]) { pImg[m] = new Image(); pImg[m].src = `assets/art/harvest/masks/mask_${m}.webp`; }
    return pImg[m].complete && pImg[m].naturalWidth ? pImg[m] : null;
  }
  // a Mask with its eyes at (x, y); s as drawMask's size (the face is about 2 s wide)
  function paintMask(g, m, x, y, s, a, t) {
    const img = paintedMask(m);
    if (!img) { drawMask(g, x, y + s * .12, s, m, a, t); return; }
    const [ex, ey, fw] = PAINTED[m], D = (s * 2) / fw;
    g.save(); g.globalAlpha = a; g.shadowColor = MASK_LOOK[m].col; g.shadowBlur = s * .5;
    g.drawImage(img, x - ex * D, y - ey * D, D, D); g.restore();
  }
  const eyeGap = (m, s) => (paintedMask(m) ? s * .42 : s * .3);
  const BITS = {
    Daemons: { cols: ["rgba(255,200,90,A)", "rgba(255,110,30,A)", "rgba(230,50,10,A)"], grav: -.00045, drag: .985, kind: "ember" },
    Nereids: { cols: ["rgba(220,248,255,A)", "rgba(110,200,245,A)", "rgba(60,140,220,A)"], grav: .0011, drag: .99, kind: "drop" },
    Elphin: { cols: ["rgba(190,240,120,A)", "rgba(110,200,70,A)", "rgba(60,140,40,A)"], grav: .00025, drag: .975, kind: "leaf" },
    Humanum: { cols: ["rgba(255,250,215,A)", "rgba(255,215,100,A)", "rgba(230,170,50,A)"], grav: .0004, drag: .98, kind: "spark" },
    Sylphs: { cols: ["rgba(245,240,255,A)", "rgba(200,185,255,A)", "rgba(150,130,240,A)"], grav: -.0001, drag: .985, kind: "feather" },
    Duneborn: { cols: ["rgba(255,235,190,A)", "rgba(236,190,120,A)", "rgba(190,130,70,A)"], grav: .0002, drag: .97, kind: "sand" }
  };
  const mImg = {};
  function motherArt(src) {
    if (!src) return null;
    if (!mImg[src]) { mImg[src] = new Image(); mImg[src].src = String(src).replace(/\.png$/, ".webp"); mImg[src].onerror = () => { mImg[src].onerror = null; mImg[src].src = src; }; }
    return mImg[src].complete && mImg[src].naturalWidth ? mImg[src] : null;
  }
  function burst(masks, n) {
    const out = [];
    masks.forEach((m) => { const B = BITS[m]; for (let i = 0; i < n; i++) { const an = rnd(0, TAU), sp = rnd(.25, 1.25); out.push({ m, B, an, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * .8 - .12, rot: rnd(0, TAU), vr: rnd(-.012, .012), r: rnd(.5, 1.4), col: B.cols[i % 3], life: rnd(900, 1500), dl: rnd(0, 120) }); } });
    return out;
  }
  function drawBit(g, b, x, y, r, a) {
    const k = b.B.kind;
    if (k === "ember" || k === "sand") { stamp(g, b.col, x, y, r * (k === "sand" ? .7 : 1.1), a); return; }
    g.save(); g.translate(x, y); g.rotate(b.rot); g.globalAlpha = a; g.fillStyle = b.col.replace("A", "1");
    if (k === "drop") { g.beginPath(); g.ellipse(0, 0, r * .45, r * 1.1, 0, 0, TAU); g.fill(); }
    else if (k === "leaf") { g.beginPath(); g.ellipse(0, 0, r * 1.3, r * .55, 0, 0, TAU); g.fill(); g.strokeStyle = "rgba(30,70,20,.6)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * 1.2, 0); g.lineTo(r * 1.2, 0); g.stroke(); }
    else if (k === "feather") { g.beginPath(); g.ellipse(0, 0, r * .5, r * 1.8, 0, 0, TAU); g.fill(); }
    else { g.strokeStyle = b.col.replace("A", "1"); g.lineWidth = Math.max(1, r * .35); g.beginPath(); g.moveTo(-r * 1.6, 0); g.lineTo(r * 1.6, 0); g.stroke(); }
    g.restore();
  }
  // t: ms into the close-up; cx: its state (painting, particles)
  function drawCut(g, t, cx) {
    const W = innerWidth, H = innerHeight, { masks, main, all } = cx;
    const inA = seg(t, 0, 260), out = seg(t, CUT - 380, CUT), vis = inA * (1 - out);
    if (vis <= 0) return;
    // shake after the slam
    const sh = 1 - seg(t, SLAM, SLAM + 420);
    g.save();
    if (sh > 0 && sh < 1) g.translate(rnd(-1, 1) * 14 * sh, rnd(-1, 1) * 10 * sh);
    // darkness, tinted with the Mask's colour behind her
    g.globalAlpha = .9 * vis; g.fillStyle = "#050307"; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1;
    // the window she stands in: a slanted panel that sweeps in from the right
    const sweep = easeOut(seg(t, 0, 420)), leave = easeIn(out), port = W < H * 1.05;
    // wide screens: she stands on the right, the name on the left; tall ones: she's on top, the name below
    const x0 = port ? (1 - sweep) * W * 1.1 - 40 + leave * W * .1 : W * .34 + (1 - sweep) * W * .7 + leave * W * .1, x1 = W + 40, sl = port ? W * .12 : H * .18;
    const top = H * (port ? .04 : .07), bot = H * (port ? .62 : .93);
    g.save(); g.beginPath(); g.moveTo(x0 + sl, top); g.lineTo(x1, top); g.lineTo(x1, bot); g.lineTo(x0, bot); g.closePath(); g.clip();
    const fx = port ? W * .5 : W * .64, fy = port ? H * .3 : H * .42;
    const glow = g.createRadialGradient(fx, fy, 0, fx, fy, Math.max(W, H) * .7);
    glow.addColorStop(0, `rgba(${main.rgb},${.55 + .35 * seg(t, SLAM, SLAM + 200) * (1 - seg(t, SLAM + 200, SLAM + 1200))})`); glow.addColorStop(1, "rgba(10,6,8,1)");
    g.globalAlpha = vis; g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const img = motherArt(cx.art);
    const push = 1 + .07 * seg(t, 0, CUT) + .05 * easeOut(seg(t, SLAM, SLAM + 260)) * (1 - seg(t, SLAM + 260, SLAM + 900));
    const faceW = (port ? Math.min(W * .2, H * .09) : Math.min(H * .13, W * .1)) * push, Dw = faceW / FACE.w, Dh = img ? Dw * img.naturalHeight / img.naturalWidth : Dw * 1.5;
    if (img) { g.globalAlpha = vis; g.drawImage(img, fx - FACE.x * Dw, fy - FACE.y * Dh, Dw, Dh); }
    // a wash of the Mask's colour over the painting once it's on
    const wash = seg(t, SLAM, SLAM + 120) * (1 - .6 * seg(t, SLAM + 120, SLAM + 900));
    if (wash > 0) { g.globalCompositeOperation = "overlay"; g.globalAlpha = .55 * wash * vis; g.fillStyle = main.col; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }
    g.restore();
    // the panel's edge, in the Mask's colour
    g.globalAlpha = vis; g.strokeStyle = main.col; g.lineWidth = 3; g.shadowColor = main.col; g.shadowBlur = 14;
    g.beginPath(); g.moveTo(x0 + sl, top); g.lineTo(x0, bot); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = main.col; g.fillRect(x0 + sl, top - 2, W, 2); g.fillRect(x0, bot, W, 2);
    // the Mask (or all six) falls out of the dark and slams onto her face
    const faceS = faceW * .62;
    if (t < SLAM) {
      const q = easeIn(seg(t, 260, SLAM)), hang = seg(t, 120, 420);
      masks.forEach((m, i) => {
        const an = all ? i / masks.length * TAU + t * .0035 : 0, rr = all ? faceS * 3.2 * (1 - q) : 0;
        const mx = fx + Math.cos(an) * rr, my = fy + (all ? Math.sin(an) * rr * .7 : 0) - (1 - q) * H * .26, ms = faceS * (all ? 1.3 - .3 * q : 1.75 - .75 * q);
        g.globalCompositeOperation = "lighter"; radial(g, mx, my, ms * 2.4, [[0, `rgba(${MASK_LOOK[m].rgb},${.5 * hang * vis})`], [1, `rgba(${MASK_LOOK[m].rgb},0)`]]); g.globalCompositeOperation = "source-over";
        paintMask(g, m, mx, my, ms, hang * vis, t);
      });
    } else {
      // all six: they stack, the last one on top
      masks.forEach((m, i) => paintMask(g, m, fx + (all ? (i - 2.5) * faceS * .05 : 0), fy, faceS * (all ? .98 + i * .004 : 1), vis, t));
      // her eyes burn through it
      const eye = seg(t, SLAM, SLAM + 160) * vis, top = masks[masks.length - 1], gap = eyeGap(top, faceS);
      g.globalCompositeOperation = "lighter";
      for (const sx of [-1, 1]) radial(g, fx + sx * gap, fy, faceS * (.42 + .18 * Math.sin(t * .012)), [[0, `rgba(255,255,240,${.9 * eye})`], [.35, `rgba(${main.rgb},${.8 * eye})`], [1, `rgba(${main.rgb},0)`]]);
      g.globalCompositeOperation = "source-over";
    }
    // the slam: flash, shockwaves, the burst
    const f = seg(t, SLAM, SLAM + 260);
    if (f > 0 && f < 1) { g.globalAlpha = .85 * (1 - f) * vis; g.fillStyle = "#fffaf0"; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1; }
    for (let j = 0; j < 3; j++) {
      const rq = seg(t, SLAM + j * 110, SLAM + 700 + j * 110);
      if (rq > 0 && rq < 1) masks.forEach((m, i) => ring(g, fx, fy, faceS * (1 + 9 * easeOut(rq)) * (1 - i * .05), faceS * .35 * (1 - rq), MASK_LOOK[m].col, (1 - rq) * .9 * vis, .8));
    }
    if (t >= SLAM) {
      g.globalCompositeOperation = cx.parts[0]?.B.kind === "drop" || cx.parts[0]?.B.kind === "leaf" ? "source-over" : "lighter";
      for (const b of cx.parts) {
        const lt = t - SLAM - b.dl; if (lt <= 0 || lt > b.life) continue;
        const life = lt / b.life, d = faceW * 4.2 * (1 - Math.pow(b.B.drag, lt / 6)) / (1 - b.B.drag) * .02;
        const x = fx + b.vx * d, y = fy + b.vy * d + b.B.grav * lt * lt * .5 * (H / 800);
        b.rot += b.vr * 16;
        drawBit(g, b, x, y, faceW * .09 * b.r * (b.B.kind === "ember" ? 1.4 : 1), (1 - life) * vis);
      }
      g.globalCompositeOperation = "source-over";
    }
    // the stamp: her name, the Mask's name, what it does
    const st = seg(t, SLAM, SLAM + 200), big = Math.round(Math.min(66, port ? W / 10 : W / 15, H / 9));
    // wide: centred in the dark space left of her panel
    const room = x0 + sl * .5, tx = port ? W / 2 : room / 2, ty = port ? H * .76 : H * .44, tw = port ? W * .9 : Math.max(160, room - 50);
    if (!cx.nl) { g.font = `900 ${big}px Georgia, serif`; cx.nl = wrapText(g, cx.name.toUpperCase(), tw).length; }
    g.textAlign = "center"; g.globalAlpha = vis * seg(t, 200, 520);
    g.font = `700 ${Math.round(big * .3)}px system-ui, sans-serif`; g.fillStyle = "rgba(240,225,200,.85)";
    g.fillText(all ? "THE HARVEST MOTHER WEARS" : "THE HARVEST MOTHER WEARS THE", tx, ty - big * (.62 + (cx.nl || 1) * .5), tw);
    if (st > 0) {
      const sc = 1 + .7 * (1 - easeOut(st));
      g.save(); g.translate(tx, ty); g.scale(sc, sc); g.globalAlpha = vis * st;
      g.font = `900 ${big}px Georgia, serif`;
      { const longest = Math.max(...cx.name.toUpperCase().split(" ").map((w) => g.measureText(w).width)); if (longest > tw) { const k = tw / longest; g.scale(k, k); } }
      g.lineWidth = 6; g.strokeStyle = "rgba(10,5,3,.9)"; g.shadowColor = main.col; g.shadowBlur = 26;
      const name = cx.name.toUpperCase(), lines = wrapText(g, name, tw); cx.nl = lines.length;
      lines.forEach((ln, i) => { const y = (i - (lines.length - 1) / 2) * big * 1.02; g.strokeText(ln, 0, y); g.fillStyle = main.col; g.fillText(ln, 0, y); });
      g.restore(); g.shadowBlur = 0;
      g.globalAlpha = vis * seg(t, SLAM + 250, SLAM + 550); g.font = `600 ${Math.round(big * .34)}px system-ui, sans-serif`; g.fillStyle = "#f3e7c9";
      wrapText(g, cx.what, tw).slice(0, 2).forEach((ln, i) => g.fillText(ln, tx, ty + big * (.95 + ((cx.nl || 1) - 1) * .51) + i * big * .42));
    }
    g.globalAlpha = 1; g.restore();
  }
  Object.assign(BUILD, {
    mask(ev) {
      const masks = (ev.masks || []).filter((m) => MASK_LOOK[m]);
      if (!masks.length || !ev.boss) return null;
      const all = masks.length > 1, main = MASK_LOOK[masks[0]], fx = ev.fx || {};
      const has = (m) => masks.includes(m);
      // v0.186.7: with motion on, the close-up plays first and the board picks up as the Mask lands
      const C = motionOn() ? CUT : 0, LAND = C ? SLAM : ON;
      const sounds = [[0, "mask_on", 1], ...masks.map((m, i) => [LAND + 120 + i * (all ? 140 : 0), MASK_LOOK[m].sound, all ? .65 : 1])];
      if (!motionOn()) { for (const [ms, n, v] of sounds) sound(n, ms / 1000, v); return null; }
      const R = hexR(ev.boss);
      const items = [];
      let k = 0;
      const add = (kind, list) => { for (const it of list || []) items.push({ kind, pos: it.pos || it, n: it.n, died: it.died, at: ON + 150 + (k++ % 10) * 90 }); };
      add("flame", fx.flames); add("flood", fx.flood); add("sand", fx.sand); add("heal", fx.healed); add("shield", fx.shielded); add("hurt", fx.hurt); add("spawn", fx.spawned);
      const gale = has("Sylphs") && (fx.hurt || []).length;
      const streaks = Array.from({ length: gale ? 26 : 0 }, () => ({ y: rnd(.12, .9), dl: rnd(0, 700), len: rnd(.08, .22), sp: rnd(.9, 1.6) }));
      const motes = Array.from({ length: 18 }, () => ({ a: rnd(0, TAU), d: rnd(.3, 1.1), s: rnd(.04, .09), dl: rnd(0, 400) }));
      // v0.186.6: the Harvest Run info panel sits over her corner of the board and hid the Mask
      // coming down onto her; it fades out while the Mask plays.
      hideHud();
      const cut = { masks, main, all, art: ev.art, name: all ? "All six Masks" : String(ev.title || "").replace(/^The Harvest Mother wears the /, ""), what: all ? ev.what || "" : ev.what || "", parts: burst(masks, all ? 14 : 70) };
      motherArt(ev.art); masks.forEach(paintedMask);
      let skip = 0;
      const onSkip = (e) => { if (e.type === "keydown" && ![" ", "Escape", "Enter"].includes(e.key)) return; skip = 1; };
      return {
        dur: C ? C + 2500 : ON + 2500,
        sounds,
        start() { if (C) { addEventListener("pointerdown", onSkip, true); addEventListener("keydown", onSkip, true); } },
        end() { document.body.classList.remove("saga-mask-on"); removeEventListener("pointerdown", onSkip, true); removeEventListener("keydown", onSkip, true); },
        shakes: [[C ? C : ON, 1.2]],
        draw(g, t0) {
          // skipping (a click, Space, Escape) jumps past the close-up
          if (skip === 1 && C && t0 < C) { this.shift = C - t0; skip = 2; }
          const t = t0 + (this.shift || 0);
          // the board part: with the close-up, it starts as the Mask lands, under the close-up as it fades
          if (!C || t >= C - 380) { g.save(); this.board(g, C ? t - C + ON : t); g.restore(); }
          if (C && t < C) drawCut(g, t, cut);
        },
        board(g, t) {
          const W = innerWidth, H = innerHeight, fade = 1 - seg(t, ON + 2500 - 450, ON + 2500);
          const c = at(ev.boss); if (!c) return;
          // the board dims a little as she lifts the Mask
          const dim = seg(t, 0, 300) * (1 - seg(t, ON + 400, ON + 1400));
          if (dim > 0) { g.globalAlpha = .38 * dim; g.fillStyle = "#08060a"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
          // the Mask rises over her, then comes down onto her face
          const up = easeOut(seg(t, 80, 650)), down = easeIn(seg(t, ON - 260, ON));
          const my = c.y - R * (2.4 * up - 2.0 * down) - R * .2, ms = R * (.55 + .35 * up - .25 * down);
          if (t < ON + 120) {
            g.globalCompositeOperation = "lighter"; radial(g, c.x, my, ms * 2.2, [[0, `rgba(${main.rgb},${.55 * up})`], [1, `rgba(${main.rgb},0)`]]); g.globalCompositeOperation = "source-over";
            if (all) masks.forEach((m, i) => { const an = i / masks.length * TAU + t * .002; drawMask(g, c.x + Math.cos(an) * ms * 1.6 * (1 - down), my + Math.sin(an) * ms * .9 * (1 - down), ms * .55, m, up, t); });
            else drawMask(g, c.x, my, ms, masks[0], up, t);
          }
          // a shockwave in the Mask's colour when it settles
          const sh = seg(t, ON, ON + 900);
          if (sh > 0 && sh < 1) {
            masks.forEach((m, i) => ring(g, c.x, c.y, R * (.6 + 4.2 * easeOut(sh)) * (1 - i * .06), R * .18 * (1 - sh), MASK_LOOK[m].col, (1 - sh) * .9, .55));
            g.globalCompositeOperation = "lighter"; radial(g, c.x, c.y, R * 1.6 * (1 - sh * .3), [[0, `rgba(${main.rgb},${.7 * (1 - sh)})`], [1, `rgba(${main.rgb},0)`]]); g.globalCompositeOperation = "source-over";
          }
          // her eyes keep burning in the Mask's colour for a while
          const eye = seg(t, ON, ON + 200) * fade;
          if (eye > 0) { g.globalCompositeOperation = "lighter"; for (const sx of [-1, 1]) radial(g, c.x + sx * R * .22, c.y - R * .45, R * .28, [[0, `rgba(255,255,240,${eye})`], [.4, `rgba(${main.rgb},${.8 * eye})`], [1, `rgba(${main.rgb},0)`]]); g.globalCompositeOperation = "source-over"; }
          // the gale: streaks race across the board
          for (const st of streaks) {
            const q = (t - ON - st.dl) / (700 / st.sp); if (q < 0 || q > 1) continue;
            const x0 = -W * .2 + q * W * 1.4, y0 = H * st.y + Math.sin(q * 6 + st.y * 9) * 14;
            const gr = g.createLinearGradient(x0 - W * st.len, y0, x0, y0); gr.addColorStop(0, "rgba(190,170,255,0)"); gr.addColorStop(1, `rgba(235,228,255,${.7 * fade})`);
            g.strokeStyle = gr; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0 - W * st.len, y0 + 8); g.quadraticCurveTo(x0 - W * st.len * .5, y0 - 6, x0, y0); g.stroke();
          }
          // every tile and Unit the Mask touched
          for (const it of items) {
            const p = at(it.pos); if (!p) continue;
            const q = seg(t, it.at, it.at + 1100); if (q <= 0) continue;
            const a = (1 - seg(q, .75, 1)) * fade, pop = easeOut(seg(q, 0, .25));
            if (it.kind === "flame") {
              g.globalCompositeOperation = "lighter"; radial(g, p.x, p.y, R * (.5 + .7 * pop), [[0, `rgba(255,180,60,${.75 * a})`], [1, "rgba(255,80,10,0)"]]); g.globalCompositeOperation = "source-over";
              for (let i = 0; i < 4; i++) flame(g, p.x + (i - 1.5) * R * .28, p.y + R * .25, R * (.2 + .25 * pop) * (1 - Math.abs(i - 1.5) * .15), (q * 2 + i * .27) % 1, a);
            } else if (it.kind === "flood" || it.kind === "sand") {
              const wet = it.kind === "flood";
              g.globalAlpha = .55 * a; g.fillStyle = wet ? "#3d8fd0" : "#e2b56a"; hexPath(g, p.x, p.y, R * .95 * pop); g.fill(); g.globalAlpha = 1;
              for (let j = 0; j < 3; j++) { const rq = clamp(q * 1.5 - j * .22); if (rq > 0 && rq < 1) ring(g, p.x, p.y, R * (.2 + .8 * rq), R * .05 * (1 - rq), wet ? "#e6f8ff" : "#fff0c8", (1 - rq) * a, .5); }
              if (!wet) for (let j = 0; j < 8; j++) { const an = j / 8 * TAU + q * 4; stamp(g, "rgba(240,205,140,A)", p.x + Math.cos(an) * R * .55 * q, p.y + Math.sin(an) * R * .3 * q - q * R * .3, R * .12, .7 * a); }
            } else if (it.kind === "heal") {
              g.globalCompositeOperation = "lighter"; radial(g, p.x, p.y, R * .9, [[0, `rgba(150,240,110,${.6 * a})`], [1, "rgba(90,200,60,0)"]]); g.globalCompositeOperation = "source-over";
              for (const m of motes) { const mq = clamp((t - it.at - m.dl) / 900); if (mq <= 0 || mq >= 1) continue; stamp(g, "rgba(170,250,120,A)", p.x + Math.cos(m.a) * R * m.d * .5, p.y + R * .3 - mq * R * 1.3, R * m.s * 2, (1 - mq) * a); }
              tag(g, p.x, p.y - R * (.75 + .3 * q), `+${it.n || 1}`, "#a8f080", R * .6, a);
            } else if (it.kind === "shield") {
              shield(g, p.x, p.y - R * .15, R * .42 * (pop * 1.15 - seg(q, .25, .4) * .15), a);
            } else if (it.kind === "hurt") {
              const sl = seg(q, 0, .2);
              g.strokeStyle = `rgba(240,235,255,${a})`; g.lineWidth = R * .08 * (1 - seg(q, .2, .6)) + 1; g.beginPath(); g.moveTo(p.x - R * .6, p.y - R * .45); g.lineTo(p.x - R * .6 + R * 1.2 * sl, p.y - R * .45 + R * .9 * sl); g.stroke();
              tag(g, p.x, p.y - R * (.75 + .3 * q), it.died ? "Falls" : `-${it.n || 1}`, "#ff8070", R * .6, a);
            } else if (it.kind === "spawn") {
              for (let j = 0; j < 12; j++) { const an = j / 12 * TAU; stamp(g, "rgba(236,190,120,A)", p.x + Math.cos(an) * R * .7 * pop, p.y + Math.sin(an) * R * .35 * pop - R * .2, R * .22, .8 * a); }
              tag(g, p.x, p.y - R * (.8 + .2 * q), "Scarab", "#ffe0a0", R * .45, a);
            }
          }
          // the banner: which Mask, what it does, what it did
          const bIn = easeOut(seg(t, 150, 500)), bOut = seg(t, ON + 1500, ON + 1900), ba = bIn * (1 - bOut);
          if (ba > 0) {
            const cy = H * .2 + (1 - bIn) * -20, bh = Math.min(190, H * .26);
            const band = g.createLinearGradient(0, cy - bh / 2, 0, cy + bh / 2); band.addColorStop(0, "rgba(8,6,10,0)"); band.addColorStop(.2, "rgba(8,6,10,.82)"); band.addColorStop(.8, "rgba(8,6,10,.82)"); band.addColorStop(1, "rgba(8,6,10,0)");
            g.globalAlpha = ba; g.fillStyle = band; g.fillRect(0, cy - bh / 2, W, bh);
            g.fillStyle = main.col; g.fillRect(W * .2, cy - bh * .36, W * .6, 1.5); g.fillRect(W * .2, cy + bh * .4, W * .6, 1.5);
            const ms2 = Math.min(42, bh * .24);
            if (all) masks.forEach((m, i) => paintMask(g, m, W / 2 + (i - 2.5) * ms2 * 1.9, cy - bh * .27 - ms2 * .06, ms2 * .36, ba, t));
            else { const ps = paintedMask(masks[0]) ? ms2 * .58 : ms2; for (const sx of [-1, 1]) paintMask(g, masks[0], W / 2 + sx * Math.min(W * .3, 330), cy, ps, ba, t); }
            g.textAlign = "center"; g.globalAlpha = ba;
            const big = Math.round(Math.min(34, W / 26));
            g.font = `700 ${Math.round(big * .45)}px system-ui, sans-serif`; g.fillStyle = "rgba(240,225,200,.85)";
            if (!all) g.fillText("THE HARVEST MOTHER WEARS THE", W / 2, cy - bh * .2);
            g.font = `900 ${big}px Georgia, serif`; g.fillStyle = main.col; g.shadowColor = main.col; g.shadowBlur = 16;
            g.fillText(all ? "All six Masks" : ev.title.replace(/^The Harvest Mother wears the /, ""), W / 2, all ? cy + bh * .06 : cy + bh * .04); g.shadowBlur = 0;
            g.font = `600 ${Math.round(big * .5)}px system-ui, sans-serif`; g.fillStyle = "#f3e7c9";
            // (all six: the result alone, it's long; one Mask: what it does, then what it did)
            const shown = seg(t, ON + 200, ON + 500) > 0;
            const sub = all ? (shown ? ev.result : ev.what) : [ev.what, shown ? ev.result : ""].filter(Boolean).join(" ");
            g.font = `600 ${Math.round(big * (all ? .44 : .5))}px system-ui, sans-serif`;
            wrapText(g, sub, all ? Math.min(W * .5, 600) : Math.max(220, Math.min(W * .62, 2 * Math.min(W * .3, 330) - ms2 * 3.4))).slice(0, all ? 3 : 2).forEach((ln, i) => g.fillText(ln, W / 2, cy + bh * (all ? .2 : .2) + i * big * (all ? .52 : .62)));
            if (ev.foot) { g.font = `italic 500 ${Math.round(big * .42)}px system-ui, sans-serif`; g.fillStyle = "rgba(240,225,200,.7)"; g.fillText(ev.foot, W / 2, cy + bh * .36); }
            g.globalAlpha = 1;
          }
        }
      };
    }
  });
  // ---- v0.186.8 her defeat: the Mask cracks, but holds ----
  // The user (2026-12-24): "When you beat her the mask should crack but not fully come off to reveal identity.
  // Make a big deal like you won." Her painting fills the screen; three blows crack the Mask, light leaks
  // through the cracks, a shard breaks away (only light behind it, never her face), then "VICTORY".
  const CRACKS = [700, 1300, 1900], BREAK2 = 2650, FALLS = 3050, VIC = 3850, CRACK_MS = 6300;
  // v0.197.0: the scene waits for the player to read it: from HOLD on it stays up until a click (30 s at most).
  const HOLD = VIC + 900, HOLD_MAX = 30000, CLOSE = 500;
  // a crack: branches that wander out from a point on the Mask, in face units (the face is 2 wide, eyes at 0,0)
  function crackPaths(ox, oy, n) {
    const out = [];
    for (let b = 0; b < n; b++) {
      let x = ox, y = oy, an = b / n * TAU + rnd(-.4, .4); const pts = [[x, y]];
      for (let i = 0; i < 7; i++) {
        an += rnd(-.9, .9); const st = rnd(.06, .15); x += Math.cos(an) * st; y += Math.sin(an) * st;
        if (((x) / .92) ** 2 + ((y - .25) / 1.25) ** 2 > 1) break;
        pts.push([x, y]);
        if (Math.random() < .25 && out.length < 40) { const sub = [[x, y]]; let sx = x, sy = y, sa = an + rnd(-1.2, 1.2); for (let j = 0; j < 3; j++) { sx += Math.cos(sa) * .08; sy += Math.sin(sa) * .08; sub.push([sx, sy]); } out.push({ pts: sub, w: .5 }); }
      }
      out.push({ pts, w: 1 });
    }
    return out;
  }
  const SHARD = [[.1, -.3], [.62, -.42], [.8, .18], [.5, .58], [.16, .34], [.22, .02]];
  const cImg = {};
  function crackArt(n) {
    if (!cImg[n]) { cImg[n] = new Image(); cImg[n].src = `assets/art/harvest/hr_mother_crack_${n}.webp`; }
    return cImg[n].complete && cImg[n].naturalWidth ? cImg[n] : null;
  }
  // v0.186.9: the defeat as a Midjourney video (the crack painting animated into the shard painting), kept as 45
  // stills at 12 a second (every other one after 3 s) and crossfaded, so it follows the close-up's own clock
  const VF = [...Array(35).keys(), 36, 38, 40, 42, 44, 46, 48, 52, 56, 60];
  const vImg = [];
  function loadVideo() { if (!vImg.length) for (const n of VF) { const im = new Image(); im.src = `assets/art/harvest/crack_video/f${String(n).padStart(2, "0")}.webp`; vImg.push(im); } }
  const videoReady = () => vImg.length && vImg.every((im) => im.complete && im.naturalWidth);
  // the close-up's clock → video time: the first second (the cracks glowing) stretched over the three blows, so the
  // light bursts out on the final break; the rest at about real speed
  function videoTime(t) {
    if (t <= CRACKS[0]) return 0;
    if (t <= BREAK2) return (t - CRACKS[0]) / (BREAK2 - CRACKS[0]) * 1.0;
    return Math.min(5.0, 1.0 + (t - BREAK2) / (CRACK_MS - 300 - BREAK2) * 4.0);
  }
  function drawVideoCrack(g, t, cx, vis) {
    const W = innerWidth, H = innerHeight, f = videoTime(t) * 12;
    let j = 0; while (j < VF.length - 1 && VF[j + 1] <= f) j++;
    const a = vImg[j], b = vImg[Math.min(VF.length - 1, j + 1)], span = (VF[j + 1] ?? VF[j]) - VF[j], mix = span ? Math.min(1, (f - VF[j]) / span) : 0;
    const s0 = Math.max(W / 832, H / 464), jolt = [...CRACKS, BREAK2].reduce((acc, c) => acc + .03 * (1 - seg(t, c, c + 260)) * (t >= c ? 1 : 0), 0), k = 1.02 + jolt;
    const dw = 832 * s0 * k, dh = 464 * s0 * k, x = (W - dw) / 2, y = (H - dh) / 2;
    const fade = seg(t, CRACKS[0], CRACKS[0] + 90) * vis;
    g.globalAlpha = fade; g.drawImage(a, x, y, dw, dh);
    if (mix > 0) { g.globalAlpha = fade * mix; g.drawImage(b, x, y, dw, dh); }
    // the light swells with each blow, and flares as it breaks (where the light is in the video)
    g.globalCompositeOperation = "lighter";
    const lx = x + .53 * dw, ly = y + .34 * dh;
    const pulse = CRACKS.reduce((acc, c) => acc + (t >= c ? 1 - seg(t, c, c + 500) : 0), 0);
    if (pulse > 0) radial(g, lx, ly, Math.min(W, H) * .3, [[0, `rgba(255,214,130,${.35 * pulse * vis})`], [1, "rgba(255,160,60,0)"]]);
    const q = seg(t, BREAK2, BREAK2 + 500), hold = 1 - seg(t, BREAK2 + 500, BREAK2 + 2200);
    if (t >= BREAK2 && hold > 0) radial(g, lx, ly, Math.min(W, H) * (.15 + .45 * easeOut(q)), [[0, `rgba(255,250,230,${.75 * vis * hold})`], [.3, `rgba(255,220,140,${.45 * vis * hold})`], [1, "rgba(255,170,60,0)"]]);
    g.globalCompositeOperation = "source-over";
    for (const c of [...CRACKS, BREAK2]) { const fl = seg(t, c, c + (c === BREAK2 ? 360 : 160)); if (fl > 0 && fl < 1) { g.globalAlpha = (c === BREAK2 ? .85 : .4) * (1 - fl) * vis; g.fillStyle = "#fffbea"; g.fillRect(-30, -30, W + 60, H + 60); } }
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
    vg.addColorStop(0, "rgba(4,3,5,0)"); vg.addColorStop(1, `rgba(4,3,5,${.75 * vis})`); g.globalAlpha = 1; g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  // where the light is in each painting (share of the image)
  const CRACK_AT = { 1: [.55, .44], 2: [.574, .356] };
  function drawPaintedCrack(g, t, cx, A, B, vis) {
    const W = innerWidth, H = innerHeight, second = t >= BREAK2, img = second ? B : A, [ax, ay] = CRACK_AT[second ? 2 : 1];
    const t0 = second ? BREAK2 : CRACKS[0];
    const s0 = Math.max(W / img.naturalWidth, H / img.naturalHeight), dw0 = img.naturalWidth * s0, dh0 = img.naturalHeight * s0;
    const x0 = (W - dw0) / 2, y0 = (H - dh0) / 2, px = x0 + ax * dw0, py = y0 + ay * dh0;
    // a slow push in on the light, with a jolt on each blow
    const jolt = [...CRACKS, BREAK2].reduce((a, c) => a + .035 * (1 - seg(t, c, c + 260)) * (t >= c ? 1 : 0), 0);
    const k = 1.03 + .07 * easeOut(seg(t, t0, t0 + 3200)) + jolt;
    g.globalAlpha = vis * seg(t, t0, t0 + 90); g.drawImage(img, px - (px - x0) * k, py - (py - y0) * k, dw0 * k, dh0 * k);
    const lx = px, ly = py;
    g.globalCompositeOperation = "lighter";
    if (!second) {
      // the light in the seams swells with each blow
      const n = CRACKS.filter((c) => t >= c).length, pulse = CRACKS.reduce((a, c) => a + (t >= c ? 1 - seg(t, c, c + 550) : 0), 0);
      radial(g, lx, ly, Math.min(W, H) * (.22 + .06 * n), [[0, `rgba(255,214,130,${(.12 * n + .45 * pulse) * vis})`], [1, "rgba(255,160,60,0)"]]);
    } else {
      const q = seg(t, BREAK2, BREAK2 + 600), hold = 1 - seg(t, BREAK2 + 600, BREAK2 + 2600) * .55;
      radial(g, lx, ly, Math.min(W, H) * (.12 + .5 * easeOut(q)), [[0, `rgba(255,252,235,${.95 * vis * hold})`], [.25, `rgba(255,225,150,${.7 * vis * hold})`], [1, "rgba(255,170,60,0)"]]);
      for (const r of cx.rays) { const a = seg(t, BREAK2, BREAK2 + 250) * (1 - seg(t, BREAK2 + 1200, BREAK2 + 3000)) * vis * r.a; if (a <= 0) continue;
        const L = Math.max(W, H) * r.l * (.6 + .4 * q), an = r.an + Math.PI / 2 * .35, gr = g.createLinearGradient(lx, ly, lx + Math.cos(an) * L, ly + Math.sin(an) * L);
        gr.addColorStop(0, `rgba(255,240,190,${a})`); gr.addColorStop(1, "rgba(255,200,100,0)"); g.fillStyle = gr;
        g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + Math.cos(an - r.w) * L, ly + Math.sin(an - r.w) * L); g.lineTo(lx + Math.cos(an + r.w) * L, ly + Math.sin(an + r.w) * L); g.closePath(); g.fill(); }
      for (let j = 0; j < 3; j++) { const rq = seg(t, BREAK2 + j * 130, BREAK2 + 900 + j * 130); if (rq > 0 && rq < 1) ring(g, lx, ly, Math.min(W, H) * (.05 + .7 * easeOut(rq)), 6 * (1 - rq) + 1, "#ffe7a8", (1 - rq) * .7 * vis, .8); }
    }
    g.globalCompositeOperation = "source-over";
    // porcelain chips fly off each blow
    const u = Math.min(W, H) * .06;
    for (const b of cx.chips) {
      const lt = t - b.at; if (lt <= 0 || lt > 1000) continue;
      const q = lt / 1000, x = lx + b.vx * q * u * 5, y = ly + (b.vy * q + 1.6 * q * q) * u * 5;
      g.save(); g.translate(x, y); g.rotate(b.r + q * 5); g.globalAlpha = (1 - q) * vis; g.fillStyle = b.col === MASK_LOOK.Daemons.col ? "#e8d8b0" : b.col;
      g.beginPath(); g.moveTo(-b.z * u * 2, -b.z * u); g.lineTo(b.z * u * 2, -b.z * u * .3); g.lineTo(0, b.z * u * 1.6); g.closePath(); g.fill(); g.restore();
    }
    // a white flash on each blow, a big one as it breaks
    for (const c of [...CRACKS, BREAK2]) { const f = seg(t, c, c + (c === BREAK2 ? 360 : 160)); if (f > 0 && f < 1) { g.globalAlpha = (c === BREAK2 ? .9 : .45) * (1 - f) * vis; g.fillStyle = "#fffbea"; g.fillRect(-30, -30, W + 60, H + 60); } }
    // the edges into the dark
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
    vg.addColorStop(0, "rgba(4,3,5,0)"); vg.addColorStop(1, `rgba(4,3,5,${.8 * vis})`); g.globalAlpha = 1; g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  function drawCrack(g, t, cx) {
    const W = innerWidth, H = innerHeight, { masks, main } = cx, top = masks[masks.length - 1];
    const vis = seg(t, 0, 300) * (1 - (cx.close || 0));
    if (vis <= 0) return;
    const hitAt = [...CRACKS, BREAK2].filter((c) => t >= c).pop();
    const sh = hitAt != null ? 1 - seg(t, hitAt, hitAt + (hitAt === BREAK2 ? 600 : 300)) : 0;
    g.save();
    if (sh > 0 && sh < 1) g.translate(rnd(-1, 1) * (hitAt === BREAK2 ? 22 : 9) * sh, rnd(-1, 1) * (hitAt === BREAK2 ? 16 : 7) * sh);
    g.globalAlpha = .94 * vis; g.fillStyle = "#040305"; g.fillRect(-30, -30, W + 60, H + 60);
    const port = W < H * 1.05, fx = W / 2, fy = H * (port ? .3 : .36);
    // v0.186.9: from the first blow on, two Midjourney paintings take over (the Mask cracking with light in the
    // seams, then the shard bursting away); the drawn version stays as the fallback until they load
    const PA = crackArt(1), PB = crackArt(2), painted = PA && PB && t >= CRACKS[0];
    if (painted && videoReady() && !/crack=paint/.test(location.search)) drawVideoCrack(g, t, cx, vis);
    else if (painted) drawPaintedCrack(g, t, cx, PA, PB, vis);
    else {
    // the camera pushes in on her face as it cracks
    const push = 1 + .25 * easeOut(seg(t, 0, BREAK2)) + .06 * (1 - seg(t, BREAK2, BREAK2 + 500)) * seg(t, BREAK2 - 1, BREAK2);
    const faceW = (port ? Math.min(W * .26, H * .12) : Math.min(H * .16, W * .13)) * push, s = faceW * .62;
    const img = motherArt(cx.art);
    const glowA = .35 + .5 * seg(t, BREAK2, BREAK2 + 200) * (1 - .6 * seg(t, BREAK2 + 200, BREAK2 + 1600));
    radial(g, fx, fy, Math.max(W, H) * .6, [[0, `rgba(${main.rgb},${glowA * vis})`], [1, "rgba(4,3,5,0)"]]);
    if (img) {
      const Dw = faceW / FACE.w, Dh = Dw * img.naturalHeight / img.naturalWidth;
      g.globalAlpha = vis; g.drawImage(img, fx - FACE.x * Dw, fy - FACE.y * Dh, Dw, Dh);
      // the edges fall away into the dark
      const vg = g.createRadialGradient(fx, fy + H * .1, Math.min(W, H) * .25, fx, fy + H * .1, Math.max(W, H) * .65);
      vg.addColorStop(0, "rgba(4,3,5,0)"); vg.addColorStop(1, "rgba(4,3,5,.96)"); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    // her Mask(s), then the cracks over the top one
    masks.forEach((m, i) => paintMask(g, m, fx + (masks.length > 1 ? (i - 2.5) * s * .05 : 0), fy, s * (masks.length > 1 ? .98 + i * .004 : 1), vis, t));
    const done = CRACKS.filter((c) => t >= c).length + (t >= BREAK2 ? 1 : 0);
    const leak = seg(t, CRACKS[0], BREAK2) * .6 + seg(t, BREAK2, BREAK2 + 300) * .4;
    g.save(); g.translate(fx, fy); g.scale(s, s); g.lineCap = "butt"; g.lineJoin = "miter";
    for (let k = 0; k < Math.min(done, cx.cracks.length); k++) {
      const grow = easeOut(seg(t, k < 3 ? CRACKS[k] : BREAK2, (k < 3 ? CRACKS[k] : BREAK2) + 160));
      for (const c of cx.cracks[k]) {
        const n = Math.max(2, Math.ceil(c.pts.length * grow)); if (c.pts.length < 2) continue;
        const path = () => { g.beginPath(); g.moveTo(c.pts[0][0], c.pts[0][1]); for (let i = 1; i < Math.min(n, c.pts.length); i++) g.lineTo(c.pts[i][0], c.pts[i][1]); };
        g.globalAlpha = .9 * vis; g.strokeStyle = "rgba(8,4,2,1)"; g.lineWidth = .06 * c.w; path(); g.stroke();
        g.globalCompositeOperation = "lighter"; g.globalAlpha = vis * (.35 + .65 * leak); g.strokeStyle = "rgba(255,236,170,1)"; g.lineWidth = (.025 + .012 * leak) * c.w; g.shadowColor = "rgba(255,220,140,1)"; g.shadowBlur = s * .18 * (.4 + leak); path(); g.stroke();
        g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
      }
    }
    // the shard: behind it only light, never her face
    if (t >= BREAK2) {
      g.beginPath(); SHARD.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      g.globalAlpha = vis; g.fillStyle = "#0a0604"; g.fill();
      const inner = g.createRadialGradient(.45, .1, 0, .45, .1, .55); inner.addColorStop(0, `rgba(255,250,225,${.95 * vis})`); inner.addColorStop(.5, `rgba(255,210,120,${.6 * vis})`); inner.addColorStop(1, "rgba(120,70,20,0)");
      g.globalCompositeOperation = "lighter"; g.fillStyle = inner; g.fill(); g.globalCompositeOperation = "source-over";
    }
    g.restore();
    // her eyes dim with each blow, and go out when the shard breaks
    const eye = vis * (1 - .25 * Math.min(3, CRACKS.filter((c) => t >= c).length)) * (1 - seg(t, BREAK2, BREAK2 + 500));
    if (eye > 0) { g.globalCompositeOperation = "lighter"; for (const sx of [-1, 1]) radial(g, fx + sx * eyeGap(top, s), fy, s * .4, [[0, `rgba(255,255,240,${.85 * eye})`], [.35, `rgba(${main.rgb},${.7 * eye})`], [1, `rgba(${main.rgb},0)`]]); g.globalCompositeOperation = "source-over"; }
    // the shard falls away, turning; chips fly off each blow
    if (t >= BREAK2) {
      const q = (t - BREAK2) / 1000, dx = s * (.55 * q + .1), dy = s * (2.6 * q * q + .2 * q), rot = q * 1.6;
      g.save(); g.translate(fx + dx + s * .45, fy + dy + s * .1); g.rotate(rot); g.translate(-(fx + s * .45), -(fy + s * .1));
      g.beginPath(); SHARD.forEach(([x, y], i) => (i ? g.lineTo(fx + x * s, fy + y * s) : g.moveTo(fx + x * s, fy + y * s))); g.closePath(); g.clip();
      paintMask(g, top, fx, fy, s, vis * (1 - seg(q, 1.2, 1.8)), t); g.restore();
    }
    for (const b of cx.chips) {
      const lt = t - b.at; if (lt <= 0 || lt > 900) continue;
      const q = lt / 900, x = fx + (b.ox + b.vx * q) * s, y = fy + (b.oy + b.vy * q + 1.4 * q * q) * s;
      g.save(); g.translate(x, y); g.rotate(b.r + q * 5); g.globalAlpha = (1 - q) * vis; g.fillStyle = b.col;
      g.beginPath(); g.moveTo(-b.z * s, -b.z * s * .6); g.lineTo(b.z * s, -b.z * s * .2); g.lineTo(0, b.z * s * .8); g.closePath(); g.fill(); g.restore();
    }
    // the break: a flash and light pouring out
    const f = seg(t, BREAK2, BREAK2 + 320);
    if (f > 0 && f < 1) { g.globalAlpha = .9 * (1 - f) * vis; g.fillStyle = "#fffbea"; g.fillRect(-30, -30, W + 60, H + 60); g.globalAlpha = 1; }
    for (let j = 0; j < 3; j++) { const rq = seg(t, BREAK2 + j * 130, BREAK2 + 900 + j * 130); if (rq > 0 && rq < 1) ring(g, fx, fy, s * (1 + 11 * easeOut(rq)), s * .16 * (1 - rq), "#ffe7a8", (1 - rq) * .6 * vis, .8); }
    if (t >= BREAK2) {
      g.globalCompositeOperation = "lighter";
      for (const r of cx.rays) { const a = seg(t, BREAK2, BREAK2 + 250) * (1 - seg(t, BREAK2 + 900, BREAK2 + 2400)) * vis * r.a; if (a <= 0) continue;
        const L = Math.max(W, H) * r.l, gr = g.createLinearGradient(fx + s * .45, fy, fx + s * .45 + Math.cos(r.an) * L, fy + Math.sin(r.an) * L);
        gr.addColorStop(0, `rgba(255,240,190,${a})`); gr.addColorStop(1, "rgba(255,200,100,0)"); g.fillStyle = gr;
        g.beginPath(); g.moveTo(fx + s * .45, fy + s * .08); g.lineTo(fx + s * .45 + Math.cos(r.an - r.w) * L, fy + Math.sin(r.an - r.w) * L); g.lineTo(fx + s * .45 + Math.cos(r.an + r.w) * L, fy + Math.sin(r.an + r.w) * L); g.closePath(); g.fill(); }
      g.globalCompositeOperation = "source-over";
    }
    }
    // kernels and the six factions' bits rain down for the victory
    if (t >= VIC) {
      for (const k of cx.confetti) { const lt = t - VIC - k.dl; if (lt <= 0) continue; const q = lt / 2400; if (q > 1) continue;
        const x = k.x * W + Math.sin(q * 7 + k.ph) * 24, y = -20 + q * (H + 60) * k.sp;
        g.save(); g.translate(x, y); g.rotate(k.r + q * k.vr); g.globalAlpha = vis * (1 - seg(q, .8, 1)); g.fillStyle = k.col;
        g.beginPath(); g.ellipse(0, 0, k.z * .55, k.z, 0, 0, TAU); g.fill(); g.restore(); }
    }
    // the words
    const big = Math.round(Math.min(port ? W / 7 : W / 9, H / 6.5, 120)), ty = H * (port ? .7 : .74);
    g.textAlign = "center";
    const fa = seg(t, FALLS, FALLS + 300) * vis;
    if (fa > 0) {
      const band = g.createLinearGradient(0, ty - big * 1.5, 0, ty + big * 1.6);
      band.addColorStop(0, "rgba(4,3,5,0)"); band.addColorStop(.3, "rgba(4,3,5,.72)"); band.addColorStop(.85, "rgba(4,3,5,.72)"); band.addColorStop(1, "rgba(4,3,5,0)");
      g.globalAlpha = fa; g.fillStyle = band; g.fillRect(0, ty - big * 1.5, W, big * 3.1);
      g.globalAlpha = fa * (1 - .35 * seg(t, VIC, VIC + 300)); g.font = `700 ${Math.round(big * .26)}px system-ui, sans-serif`; g.fillStyle = "#f0e2c4";
      g.fillText("THE HARVEST MOTHER FALLS", W / 2, ty - big * .95, W * .92);
      // the lore, large enough to read at a glance; two lines on a narrow screen
      const lf = Math.round(Math.max(18, big * .24)); g.globalAlpha = fa; g.font = `italic 600 ${lf}px Georgia, serif`; g.fillStyle = "#f6e9cb";
      g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 8;
      const lore = ["Her Mask cracked, but it held.", "No one has seen what lies beneath."], one = lore.join(" ");
      (g.measureText(one).width > W * .88 ? lore : [one]).forEach((l, i) => g.fillText(l, W / 2, ty + big * .68 + i * lf * 1.35, W * .92));
      g.shadowBlur = 0;
    }
    const va = seg(t, VIC, VIC + 220) * vis;
    if (va > 0) {
      const sc = 1 + .9 * (1 - easeOut(seg(t, VIC, VIC + 260)));
      g.save(); g.translate(W / 2, ty); g.scale(sc, sc); g.globalAlpha = va; g.font = `900 ${big}px Georgia, serif`; g.textBaseline = "middle";
      const gr = g.createLinearGradient(0, -big * .5, 0, big * .5); gr.addColorStop(0, "#fff6c8"); gr.addColorStop(.5, "#f5c84a"); gr.addColorStop(1, "#b07818");
      g.lineWidth = 8; g.strokeStyle = "rgba(20,10,2,.92)"; g.shadowColor = "rgba(255,210,100,.9)"; g.shadowBlur = 40;
      g.strokeText("VICTORY", 0, 0, W * .9); g.fillStyle = gr; g.fillText("VICTORY", 0, 0, W * .9); g.restore();
      g.textBaseline = "alphabetic";
    }
    if (t > 900 && t < VIC) { g.globalAlpha = .5 * vis; g.font = "500 12px system-ui, sans-serif"; g.fillStyle = "#e8dcc0"; g.fillText("Click to skip", W / 2, H - 18); }
    if (t > HOLD) { g.globalAlpha = vis * seg(t, HOLD, HOLD + 500) * (.7 + .3 * Math.sin(t / 420)); g.font = "600 15px system-ui, sans-serif"; g.fillStyle = "#f6e3b0"; g.fillText("Click to continue", W / 2, H - 24); }
    g.globalAlpha = 1; g.restore();
  }
  function hideHud() {
    if (!document.getElementById("sagaMaskCss")) document.head.insertAdjacentHTML("beforeend", '<style id="sagaMaskCss">#hrHud,#cg77TurnMini,#winnerBanner{transition:opacity .25s}body.saga-mask-on :is(#hrHud,#cg77TurnMini,#winnerBanner){opacity:0!important;pointer-events:none}</style>');
    document.body.classList.add("saga-mask-on");
  }
  Object.assign(BUILD, {
    crack(ev) {
      const masks = (ev.masks || []).filter((m) => MASK_LOOK[m]);
      if (!masks.length) masks.push("Daemons");
      const main = MASK_LOOK[masks[masks.length - 1]];
      const sounds = [[0, "mask_groan", 1], ...CRACKS.map((c) => [c, "mask_crack", 1]), [BREAK2, "mask_shatter", 1], [VIC - 60, "hr_victory", 1]];
      if (!motionOn()) { for (const [ms, n, v] of sounds) if (n === "hr_victory" || n === "mask_shatter") sound(n, n === "hr_victory" ? .5 : 0, v); return null; }
      const pts = [[-.38, -.55], [.42, .55], [.05, .2]];
      const cx = {
        masks, main, art: ev.art,
        cracks: [...pts.map(([x, y], i) => crackPaths(x, y, 4 + i)), crackPaths(.35, .05, 7)],
        chips: [...CRACKS, BREAK2].flatMap((at, k) => Array.from({ length: k === 3 ? 22 : 7 }, () => ({ at: at + rnd(0, 60), ox: (pts[k] || [.4, .1])[0], oy: (pts[k] || [.4, .1])[1], vx: rnd(-1.2, 1.2), vy: rnd(-1.3, .2), r: rnd(0, TAU), z: rnd(.03, .08), col: pick(["#c9b48a", "#8a7350", "#e8d8b0", main.col]) }))),
        rays: Array.from({ length: 9 }, (_, i) => ({ an: -Math.PI / 2 + (i - 4) * .32 + rnd(-.1, .1), w: rnd(.03, .07), l: rnd(.5, .9), a: rnd(.35, .7) })),
        confetti: Array.from({ length: 90 }, (_, i) => ({ x: rnd(0, 1), dl: rnd(0, 900), sp: rnd(.8, 1.25), ph: rnd(0, TAU), r: rnd(0, TAU), vr: rnd(-8, 8), z: rnd(4, 8), col: i % 3 ? pick(["#f5c84a", "#ffe08a", "#e8b030"]) : pick(Object.values(MASK_LOOK)).col }))
      };
      motherArt(ev.art); masks.forEach(paintedMask); crackArt(1); crackArt(2); loadVideo();
      // A click before the words are up jumps to them; a click once they are up closes the scene.
      let click = false, out = null;
      const onClick = (e) => { if (e.type === "keydown" && (e.repeat || ![" ", "Escape", "Enter"].includes(e.key))) return; click = true; };
      return {
        dur: HOLD_MAX + CLOSE, sounds, shift: 0,
        start() { addEventListener("pointerdown", onClick, true); addEventListener("keydown", onClick, true); hideHud(); },
        end() { document.body.classList.remove("saga-mask-on"); removeEventListener("pointerdown", onClick, true); removeEventListener("keydown", onClick, true); try { ev.done?.(); } catch (e) { console.warn(e); } },
        draw(g, t0) {
          const t = t0 + this.shift;
          if (click) { click = false; if (t < HOLD) this.shift += HOLD - t; else if (out === null) out = t0; }
          if (out === null && t0 >= HOLD_MAX) out = t0;
          if (out !== null) { cx.close = seg(t0, out, out + CLOSE); this.dur = out + CLOSE; }
          drawCrack(g, t0 + this.shift, cx);
        }
      };
    }
  });
  // ---- v0.186.9 the big area spells: the blow lands on the target, then every enemy around it ----
  // Conflagration (a pillar of fire), Wrath of the Wildwood (thorned roots burst up and bind),
  // Judgement of Dawn (a sunbeam from the sky), Great Sandstorm (a whirling storm that turns the ground to Sand).
  Object.assign(BUILD, {
    blast(ev) {
      const L = BLAST[ev.name]; if (!L) return null;
      const hits = ev.units.filter((u) => u.owner !== ev.seat && u.lost > 0).sort((a, b) => b.lost - a.lost);
      const sanded = L.look === "sand" ? Object.entries(state.terrain || {}).filter(([k, v]) => v === "Sand" && ev.terrainBefore?.[k] !== "Sand").map(([k]) => keyPos(k)) : [];
      let centre = hits[0]?.pos;
      if (L.look === "sand" && sanded.length) { const q = sanded.reduce((a, p) => a + p.q, 0) / sanded.length, r = sanded.reduce((a, p) => a + p.r, 0) / sanded.length; centre = sanded.slice().sort((a, b) => Math.hypot(a.q - q, a.r - r) - Math.hypot(b.q - q, b.r - r))[0]; }
      if (!centre) return null;
      const R = hexR(centre), IMPACT = 560;
      const tiles = (L.look === "sand" ? sanded : hits.map((u) => u.pos)).map((p, i) => ({ p, at: IMPACT + 80 + hexDist(p, centre) * 110 + (i % 3) * 30 }));
      const hitAt = hits.map((u) => ({ u, at: IMPACT + 120 + hexDist(u.pos, centre) * 110 }));
      const parts = Array.from({ length: 60 }, () => ({ a: rnd(0, TAU), d: rnd(.3, 1), s: rnd(.5, 1.3), dl: rnd(0, 300), sp: rnd(.6, 1.4) }));
      const vines = hits.map((u) => Array.from({ length: 5 }, (_, i) => ({ a: i / 5 * TAU + rnd(-.3, .3), bend: rnd(-.6, .6), len: rnd(.7, 1.1) })));
      const last = Math.max(IMPACT, ...tiles.map((x) => x.at), ...hitAt.map((h) => h.at));
      return {
        dur: last + 1500, sounds: [...L.sounds, ...hitAt.slice(0, 6).map((h, i) => [h.at, "hit", i ? .7 : 1])],
        shakes: [[IMPACT, 1.4]],
        draw(g, t) {
          const W = innerWidth, H = innerHeight, c = at(centre); if (!c) return;
          const fade = 1 - seg(t, this.dur - 500, this.dur), dark = seg(t, 0, 400) * fade;
          g.fillStyle = L.look === "dawn" ? `rgba(30,20,0,${.35 * dark})` : `rgba(8,6,10,${.42 * dark})`; g.fillRect(0, 0, W, H);
          const pre = seg(t, 0, IMPACT), imp = seg(t, IMPACT, IMPACT + 700);
          g.globalCompositeOperation = "lighter";
          // the gathering
          if (L.look === "fire") for (const q of parts) { const k = clamp((t - q.dl) / IMPACT); if (k <= 0 || k >= 1) continue; const d = R * 3.2 * q.d * (1 - k); stamp(g, `rgba(${L.col},A)`, c.x + Math.cos(q.a) * d, c.y + Math.sin(q.a) * d * .6, R * .16 * q.s, .9 * k); }
          if (L.look === "dawn") { const w = R * (.25 + 1.1 * easeOut(seg(t, IMPACT - 200, IMPACT + 150))) * (1 - .6 * imp); const a = (.25 + .75 * pre) * (1 - seg(t, IMPACT + 300, IMPACT + 1400)) * fade;
            const gr = g.createLinearGradient(0, 0, 0, c.y); gr.addColorStop(0, `rgba(${L.hot},0)`); gr.addColorStop(1, `rgba(${L.hot},${a})`); g.fillStyle = gr; g.beginPath(); g.moveTo(c.x - w * .35, 0); g.lineTo(c.x + w * .35, 0); g.lineTo(c.x + w, c.y); g.lineTo(c.x - w, c.y); g.closePath(); g.fill(); }
          if (L.look === "sand") { g.globalCompositeOperation = "source-over"; for (const q of parts) { const k = (t - q.dl) / 1000; if (k <= 0) continue; const an = q.a + k * 7 * q.sp, rr = R * (.4 + 2.4 * q.d) * (.4 + .6 * seg(t, 0, IMPACT)); stamp(g, q.s > 1 ? "rgba(150,100,45,A)" : "rgba(225,180,110,A)", c.x + Math.cos(an) * rr, c.y + Math.sin(an) * rr * .55 - R * .3 * q.d, R * .3 * q.s, .75 * fade * (1 - seg(t, last + 400, last + 1300))); } g.globalCompositeOperation = "lighter"; }
          if (L.look === "wild") { const sh = pre * (1 - imp); for (let i = 0; i < 10; i++) { const an = i / 10 * TAU + t * .003; stamp(g, "rgba(120,200,70,A)", c.x + Math.cos(an) * R * 1.4 * (1 - pre * .6), c.y + Math.sin(an) * R * .7 * (1 - pre * .6), R * .14, .7 * sh); } }
          // the impact: a flash and a shockwave
          if (imp > 0 && imp < 1) {
            radial(g, c.x, c.y, R * (1.2 + 2.6 * easeOut(imp)), [[0, `rgba(${L.hot},${1 - imp})`], [.35, `rgba(${L.col},${.75 * (1 - imp)})`], [1, `rgba(${L.col},0)`]]);
            ring(g, c.x, c.y, R * (.6 + 4.5 * easeOut(imp)), R * .2 * (1 - imp), `rgb(${L.hot})`, (1 - imp) * .9, .55);
          }
          if (L.look === "fire") { const col = seg(t, IMPACT - 80, IMPACT + 120) * (1 - seg(t, IMPACT + 500, IMPACT + 1400)); for (let i = 0; i < 7; i++) flame(g, c.x + (i - 3) * R * .18, c.y + R * .2, R * (.5 + .5 * col) * (1 - Math.abs(i - 3) * .12), (t / 500 + i * .21) % 1, col * fade); }
          g.globalCompositeOperation = "source-over";
          // each tile and enemy it reaches
          for (const x of tiles) {
            const e = at(x.p); if (!e) continue; const q = seg(t, x.at, x.at + 1100); if (q <= 0) continue;
            const a = (1 - seg(q, .7, 1)) * fade, pop = easeOut(seg(q, 0, .25));
            if (L.look === "fire") { g.globalCompositeOperation = "lighter"; radial(g, e.x, e.y, R * (.5 + .6 * pop), [[0, `rgba(255,180,60,${.75 * a})`], [1, "rgba(255,80,10,0)"]]); g.globalCompositeOperation = "source-over"; for (let i = 0; i < 4; i++) flame(g, e.x + (i - 1.5) * R * .28, e.y + R * .25, R * (.22 + .25 * pop), (q * 2 + i * .27) % 1, a); }
            else if (L.look === "sand") { g.globalAlpha = .5 * a; g.fillStyle = "#e2b56a"; hexPath(g, e.x, e.y, R * .95 * pop); g.fill(); g.globalAlpha = 1; for (let j = 0; j < 8; j++) { const an = j / 8 * TAU + q * 5; stamp(g, "rgba(240,205,140,A)", e.x + Math.cos(an) * R * .6 * q, e.y + Math.sin(an) * R * .3 * q - q * R * .3, R * .12, .7 * a); } }
            else if (L.look === "dawn") { g.globalCompositeOperation = "lighter"; const gr = g.createLinearGradient(e.x, e.y - R * 4, e.x, e.y); gr.addColorStop(0, `rgba(${L.hot},0)`); gr.addColorStop(1, `rgba(${L.hot},${.8 * a})`); g.fillStyle = gr; g.fillRect(e.x - R * .28 * (1 - q * .5), e.y - R * 4, R * .56 * (1 - q * .5), R * 4); radial(g, e.x, e.y, R * .9 * pop, [[0, `rgba(${L.hot},${.8 * a})`], [1, `rgba(${L.col},0)`]]); g.globalCompositeOperation = "source-over"; }
          }
          // Wildwood: thorned roots burst up around each enemy and close in
          if (L.look === "wild") hitAt.forEach((h, i) => {
            const e = at(h.u.pos); if (!e) return; const q = seg(t, h.at - 80, h.at + 260), a = fade * (1 - seg(t, h.at + 900, h.at + 1500)); if (q <= 0) return;
            g.lineCap = "round";
            for (const v of vines[i]) {
              const L2 = R * v.len * easeOut(q), bx = e.x + Math.cos(v.a) * R * .95, by = e.y + Math.sin(v.a) * R * .5 + R * .25;
              const tx = e.x + Math.cos(v.a) * R * .1, ty = e.y - R * .45 - L2 * .6, mx = (bx + tx) / 2 + v.bend * R * .5, my = (by + ty) / 2;
              for (const [w, col] of [[R * .3, "rgba(40,28,12,.95)"], [R * .2, "rgba(78,120,42,1)"], [R * .07, "rgba(150,200,90,1)"]]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * (1 - .3 * q); g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(mx, my, lerp(bx, tx, q), lerp(by, ty, q)); g.stroke(); }
              // thorns along it, and a leaf at the tip
              for (let k = 1; k < 4; k++) { const f = k / 4 * q, px = (1 - f) * (1 - f) * bx + 2 * (1 - f) * f * mx + f * f * lerp(bx, tx, q), py = (1 - f) * (1 - f) * by + 2 * (1 - f) * f * my + f * f * lerp(by, ty, q); g.globalAlpha = a; g.fillStyle = "rgba(30,20,8,1)"; g.beginPath(); g.moveTo(px - R * .06, py); g.lineTo(px + R * .06, py); g.lineTo(px + (k % 2 ? R * .16 : -R * .16), py - R * .12); g.closePath(); g.fill(); }
              if (q > .6) { g.save(); g.translate(lerp(bx, tx, q), lerp(by, ty, q)); g.rotate(v.a); g.globalAlpha = a; g.fillStyle = "rgba(120,200,70,1)"; g.beginPath(); g.ellipse(0, 0, R * .16, R * .07, 0, 0, TAU); g.fill(); g.restore(); }
            }
            g.globalAlpha = 1; g.lineCap = "butt";
          });
          // the damage on each enemy
          for (const h of hitAt) { const e = at(h.u.pos); if (!e) continue; const q = seg(t, h.at, h.at + 1000); if (q <= 0 || q >= 1) continue;
            tag(g, e.x, e.y - R * (.8 + .4 * q), h.u.alive ? `-${h.u.lost}` : "Falls", L.look === "dawn" ? "#fff0a8" : L.look === "wild" ? "#b8f090" : "#ffb070", R * .6, (1 - seg(q, .6, 1)) * fade); }
          // a big flash as it lands
          const f = seg(t, IMPACT, IMPACT + 160); if (f > 0 && f < 1) { g.fillStyle = `rgba(${L.hot},${.32 * (1 - f)})`; g.fillRect(0, 0, W, H); }
        }
      };
    }
  });
  // ---- v0.211.0 the three Dwarf Sagas ----
  // The user (2026-12-29), approving all three:
  //   Every Hammer at Once     the Plate breaks off your Units, flies together into one giant hammer, and slams the target.
  //   The Hold Is Sealed       stone doors slam shut around your Constructs, and chains root the enemies next to them.
  //   Bring Down the Mountain  each Mountain cracks and topples onto the enemies beside it.
  // Drawn in code; the stone wears the board's own Mountain painting.
  const ROCKS = [2, 3].map((n) => ({ src: `assets/tiles/tile_mountain_${n}.webp`, im: null }));
  function rockArt() { for (const r of ROCKS) if (!r.im) { r.im = new Image(); r.im.src = r.src; } }
  const art = {};
  // A picture drawn once and kept (again once the painting has loaded).
  function made(id, w, h, paint) {
    const ready = ROCKS.every((r) => r.im?.complete && r.im.naturalWidth), have = art[id];
    if (have && (have.ready || !ready)) return have.c;
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h, ready); art[id] = { c, ready }; return c;
  }
  function stone(g, w, h, i, ready, tint = "rgba(0,0,0,0)") {
    if (ready) g.drawImage(ROCKS[i % ROCKS.length].im, (i * 71) % 200, (i * 113) % 200, 300, 300, 0, 0, w, h); else { g.fillStyle = "#7d776c"; g.fillRect(0, 0, w, h); }
    g.fillStyle = tint; g.fillRect(0, 0, w, h);
  }
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const seeded = (n) => { let s = n * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
  // a Mountain, 300 wide: three peaks, the light from the left, snow on top
  function mountainArt(i) {
    return made(`mountain${i}`, 300, 300, (g, w, h, ready) => {
      const r = seeded(i + 3), base = 262;
      for (const [px, ph, pw, dy] of [[-62, 150, 78, -6], [66, 132, 74, -2], [0, 232, 104, 12]]) {
        const x = 150 + px + (r() - .5) * 18, b = base + dy, t = [x + (r() - .5) * 20, b - ph * (.92 + r() * .16)], L = [x - pw, b], Rt = [x + pw, b];
        const side = (a, z, n) => Array.from({ length: n }, (_, k) => { const f = (k + 1) / (n + 1); return [lerp(a[0], z[0], f) + (r() - .5) * 13, lerp(a[1], z[1], f) + (r() - .5) * 11]; });
        const left = side(L, t, 4), right = side(t, Rt, 4), ridge = side(t, [x + pw * .12, b], 3);
        g.save(); poly(g, [L, ...left, t, ...right, Rt]); g.clip(); stone(g, w, h, i, ready, "rgba(120,110,95,.18)");
        poly(g, [t, ...right, Rt, [x + pw * .12, b], ...ridge.slice().reverse()]); g.fillStyle = "rgba(14,12,18,.5)"; g.fill();
        poly(g, [L, ...left, t, ...ridge, [x + pw * .12, b]]); g.fillStyle = "rgba(255,240,215,.14)"; g.fill();
        poly(g, [[t[0] - 60, t[1] - 20], [t[0] + 60, t[1] - 20], [t[0] + 26, t[1] + 50], [t[0] + 12, t[1] + 34], [t[0] + 2, t[1] + 58], [t[0] - 12, t[1] + 36], [t[0] - 30, t[1] + 56]]); g.fillStyle = "rgba(248,248,244,.9)"; g.fill();
        g.restore(); poly(g, [L, ...left, t, ...right, Rt]); g.strokeStyle = "rgba(24,18,12,.8)"; g.lineWidth = 3; g.lineJoin = "round"; g.stroke();
      }
    });
  }
  function boulderArt(i) {
    return made(`boulder${i}`, 90, 90, (g, w, h, ready) => {
      const r = seeded(i + 11), pts = Array.from({ length: 9 }, (_, k) => { const a = k / 9 * TAU, d = 30 + r() * 11; return [45 + Math.cos(a) * d, 45 + Math.sin(a) * d]; });
      g.save(); poly(g, pts); g.clip(); stone(g, w, h, i, ready, "rgba(125,115,100,.25)");
      const gr = g.createRadialGradient(32, 28, 4, 45, 45, 46); gr.addColorStop(0, "rgba(255,244,220,.4)"); gr.addColorStop(.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.6)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore();
      poly(g, pts); g.strokeStyle = "rgba(24,18,12,.85)"; g.lineWidth = 3; g.lineJoin = "round"; g.stroke();
    });
  }
  // one leaf of a stone door (the left one; the right one is its mirror image)
  function doorArt() {
    return made("door", 130, 300, (g, w, h, ready) => {
      const edge = [[4, h - 2], [4, 74], [40, 34], [w, 6], [w, h - 2]];
      g.save(); poly(g, edge); g.clip(); stone(g, w, h, 1, ready, "rgba(135,122,104,.42)");
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "rgba(0,0,0,.45)"); gr.addColorStop(.35, "rgba(255,240,210,.12)"); gr.addColorStop(1, "rgba(0,0,0,.3)"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (const y of [96, 186, 262]) { const b = g.createLinearGradient(0, y, 0, y + 22); b.addColorStop(0, "#8d95a0"); b.addColorStop(.5, "#4b525c"); b.addColorStop(1, "#23272e"); g.fillStyle = b; g.fillRect(0, y, w, 22); g.fillStyle = "#c9a25a"; for (const x of [18, 58, 98]) { g.beginPath(); g.arc(x, y + 11, 5, 0, TAU); g.fill(); } }
      g.restore(); poly(g, edge); g.strokeStyle = "#17120c"; g.lineWidth = 5; g.lineJoin = "round"; g.stroke();
    });
  }
  // the great hammer, standing on its grip: head 320 wide, its middle 430 above the grip
  const HAMMER = { w: 380, h: 600, grip: 560, head: 130, half: 160, reach: 430 };
  function hammerArt() {
    return made("hammer", HAMMER.w, HAMMER.h, (g) => {
      const x = HAMMER.w / 2, y = HAMMER.head, H = 86;
      const wood = g.createLinearGradient(x - 18, 0, x + 18, 0); wood.addColorStop(0, "#2b1a0d"); wood.addColorStop(.4, "#8a5a30"); wood.addColorStop(1, "#2b1a0d");
      g.fillStyle = wood; g.fillRect(x - 17, y, 34, HAMMER.grip - y + 18); g.strokeStyle = "#160d06"; g.lineWidth = 4; g.strokeRect(x - 17, y, 34, HAMMER.grip - y + 18);
      g.fillStyle = "#3b2414"; for (let k = 0; k < 7; k++) { g.save(); g.translate(x, 420 + k * 22); g.rotate(-.35); g.fillRect(-21, -5, 42, 10); g.restore(); }
      const gold = (a, b, w, h) => { const gr = g.createLinearGradient(0, b, 0, b + h); gr.addColorStop(0, "#ffe9a8"); gr.addColorStop(.45, "#c98f35"); gr.addColorStop(1, "#6b4212"); g.fillStyle = gr; g.fillRect(a, b, w, h); g.strokeStyle = "#241505"; g.lineWidth = 3; g.strokeRect(a, b, w, h); };
      gold(x - 24, HAMMER.grip, 48, 26);
      const head = [[x - 160, y - H + 16], [x - 140, y - H], [x + 140, y - H], [x + 160, y - H + 16], [x + 160, y + H - 16], [x + 140, y + H], [x - 140, y + H], [x - 160, y + H - 16]];
      const steel = g.createLinearGradient(0, y - H, 0, y + H); steel.addColorStop(0, "#f2f6fa"); steel.addColorStop(.18, "#aeb9c5"); steel.addColorStop(.55, "#68737f"); steel.addColorStop(1, "#272d35");
      poly(g, head); g.fillStyle = steel; g.fill(); g.save(); g.clip();
      // it is made of their Plate: the seams and rivets of every piece still show
      g.strokeStyle = "rgba(12,15,20,.6)"; g.lineWidth = 3; const r = seeded(5);
      for (let k = 0; k < 9; k++) { const a = x - 150 + k * 36; g.beginPath(); g.moveTo(a + r() * 20, y - H); g.lineTo(a - 14 + r() * 30, y - 10 + r() * 24); g.lineTo(a + 6 + r() * 24, y + H); g.stroke(); }
      for (const yy of [y - 34, y + 30]) { g.beginPath(); g.moveTo(x - 160, yy + r() * 10); for (let k = 1; k <= 8; k++) g.lineTo(x - 160 + k * 40, yy + r() * 16 - 8); g.stroke(); }
      g.fillStyle = "rgba(235,240,245,.85)"; for (let k = 0; k < 20; k++) { g.beginPath(); g.arc(x - 146 + (k % 10) * 32, y + (k < 10 ? -56 : 56), 3.6, 0, TAU); g.fill(); }
      g.restore(); poly(g, head); g.strokeStyle = "#10141a"; g.lineWidth = 6; g.lineJoin = "round"; g.stroke();
      gold(x - 128, y - H - 4, 22, H * 2 + 8); gold(x + 106, y - H - 4, 22, H * 2 + 8); gold(x - 30, y - H - 10, 60, H * 2 + 20);
      g.save(); g.shadowColor = "#ff8a20"; g.shadowBlur = 16; g.strokeStyle = "#ffcf7a"; g.lineWidth = 8; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(x - 16, y + 46); g.lineTo(x - 16, y - 46); g.lineTo(x + 16, y - 14); g.lineTo(x - 14, y + 8); g.lineTo(x + 16, y + 46); g.stroke(); g.restore();
    });
  }
  function shardArt(i) {
    return made(`shard${i}`, 60, 60, (g) => {
      const r = seeded(i + 21), pts = Array.from({ length: 5 + (i % 2) }, (_, k, n = 5 + (i % 2)) => { const a = k / n * TAU + r() * .4, d = 17 + r() * 10; return [30 + Math.cos(a) * d, 30 + Math.sin(a) * d]; });
      const s = g.createLinearGradient(8, 6, 50, 54); s.addColorStop(0, "#f8fbff"); s.addColorStop(.45, "#9aa7b5"); s.addColorStop(1, "#3a434e");
      poly(g, pts); g.fillStyle = s; g.fill(); g.strokeStyle = "#12161c"; g.lineWidth = 3; g.lineJoin = "round"; g.stroke();
      g.fillStyle = "#d9a94e"; g.beginPath(); g.arc(30, 30, 4, 0, TAU); g.fill();
    });
  }
  const spin = (g, im, x, y, size, ang, a) => { if (a <= 0 || size <= 0) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(ang); g.drawImage(im, -size / 2, -size / 2, size, size * im.height / im.width); g.restore(); };
  const DUST = "rgba(196,178,148,A)";
  // dust thrown outwards along the ground, p from 0 to 1
  function dustRing(g, x, y, R, p, bits, a = 1) { if (p <= 0 || p >= 1) return; for (const b of bits) stamp(g, DUST, x + Math.cos(b.a) * R * b.d * easeOut(p), y + Math.sin(b.a) * R * .5 * b.d * easeOut(p) - R * .25 * p, R * b.s * (.6 + p), .6 * (1 - p) * a); g.globalAlpha = 1; }
  const dustBits = (n, far = 1.5) => Array.from({ length: n }, () => ({ a: rnd(0, TAU), d: rnd(.4, far), s: rnd(.22, .42) }));
  // the six corners of a tile on screen (each is the middle of three tiles, so it is right in the 3D view too)
  function corners(pos) {
    const c = at(pos), n = DIRECTIONS.map((d) => at({ q: pos.q + d.q, r: pos.r + d.r })); if (!c || n.some((p) => !p)) return null;
    return n.map((p, i) => ({ x: (c.x + p.x + n[(i + 1) % 6].x) / 3, y: (c.y + p.y + n[(i + 1) % 6].y) / 3 }));
  }
  const took = (u) => (!u.alive && u.wasAlive ? "Falls" : u.lost > 0 ? `-${u.lost}` : "No damage");
  // the word over a Unit when it is struck
  function verdict(g, e, R, t, t0, text, col, fade, size = .62, up = .8) { const q = seg(t, t0, t0 + 1300); if (q <= 0 || q >= 1) return; tag(g, e.x, e.y - R * (up + .35 * easeOut(q)), text, col, R * size * (1 + .5 * (1 - seg(q, 0, .12))), (1 - seg(q, .7, 1)) * fade); }

  Object.assign(BUILD, {
    // Every Hammer at Once
    hammers(ev) {
      const mine = ev.units.filter((u) => u.owner === ev.seat && u.plateLost > 0), foes = ev.units.filter((u) => u.owner !== ev.seat);
      const target = foes.filter((u) => u.name === ev.target).sort((a, b) => b.lost - a.lost)[0] || foes.filter((u) => u.lost > 0).sort((a, b) => b.lost - a.lost)[0];
      if (!mine.length || !target) return null;
      const sum = mine.reduce((n, u) => n + u.plateLost, 0), R = hexR(target.pos), T = at(target.pos); if (!T) return null;
      // it swings in from the side its bearers are on, or from where there is room for it
      const mean = mine.reduce((n, u) => n + (at(u.pos)?.x || 0), 0) / mine.length;
      let side = mean > T.x ? -1 : 1; if (side > 0 && T.x < R * 5) side = -1; else if (side < 0 && T.x > innerWidth - R * 5) side = 1;
      const BREAK = 450, FLY = 650, SWING = 1900, HIT = 2080, per = Math.max(3, Math.min(8, Math.floor(70 / mine.length)));
      const bits = mine.flatMap((u, j) => Array.from({ length: per }, (_, i) => ({ u, i: (i + j) % 6, a: i / per * TAU + rnd(-.3, .3), out: rnd(.7, 1.25), t0: FLY + j * 45 + i * 40, life: rnd(560, 700), hx: rnd(-150, 150), hy: rnd(-70, 70), turn: rnd(-7, 7), s: rnd(.42, .7), bend: rnd(-1.4, 1.4) })));
      const sparks = Array.from({ length: 46 }, () => ({ a: rnd(-Math.PI, 0) + rnd(-.3, .3), d: rnd(1, 3.6), life: rnd(350, 900) })), dust = dustBits(20, 2.6);
      const cracks = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU + rnd(-.2, .2), len = rnd(1.1, 2.1); return Array.from({ length: 5 }, (_, k) => ({ a: a + (k ? rnd(-.16, .16) : 0), d: len * k / 4 })); });
      return {
        dur: HIT + 1700,
        sounds: [[60, "clank", 1.1], [BREAK, "ls_dwarf_motsognir_start", 1], [FLY + 350, "clank", .8], [FLY + 700, "clank", 1], [SWING - 120, "swing", 1.6], [HIT, "ls_dwarf_motsognir_hit", 1.35]],
        shakes: [[HIT, 2.4], [HIT + 200, 1]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 450, this.dur), c = at(target.pos); if (!c) return;
          g.fillStyle = `rgba(8,8,14,${.42 * seg(t, 0, 400) * fade})`; g.fillRect(0, 0, innerWidth, innerHeight);
          const k = R * 3 / (HAMMER.half * 2), L = HAMMER.reach * k, px = c.x - side * L, py = c.y - HAMMER.half * k * .8;
          // raised, drawn back, then down
          const back = easeOut(seg(t, SWING - 420, SWING)), down = easeIn(seg(t, SWING, HIT)), bounce = Math.sin(seg(t, HIT, HIT + 260) * Math.PI) * .1;
          const ang = lerp(lerp(-.12, -.62, back), Math.PI / 2, down) - bounce, hang = { x: px + side * Math.sin(-.12) * L, y: py - Math.cos(-.12) * L };
          // the Plate cracks and comes away
          for (const u of mine) {
            const e = at(u.pos); if (!e) continue; const p = seg(t, 0, BREAK), gone = seg(t, BREAK, BREAK + 220);
            g.globalCompositeOperation = "lighter"; radial(g, e.x, e.y, R * 1.1, [[0, `rgba(200,225,255,${.55 * p * (1 - gone)})`], [1, "rgba(120,160,220,0)"]]); ring(g, e.x, e.y, R * (.85 + .9 * easeOut(gone)), R * .1 * (1 - gone), "#e8f2ff", p * (1 - gone)); g.globalCompositeOperation = "source-over";
          }
          // the pieces: they crack off, hang a moment, then stream into the hammer
          for (const b of bits) {
            const e = at(b.u.pos); if (!e) continue; const o = easeOut(seg(t, 80, BREAK + 160)), f = seg(t, b.t0, b.t0 + b.life); if (f >= 1) continue;
            const sx = e.x + Math.cos(b.a) * R * (.55 + .75 * b.out * o), sy = e.y + Math.sin(b.a) * R * (.5 + .6 * b.out * o) - R * .35 * o, tx = hang.x + side * b.hx * k, ty = hang.y + b.hy * k, m = easeIn(f) * .5 + f * .5;
            const nx = -(ty - sy), ny = tx - sx, D = Math.hypot(nx, ny) || 1, w = Math.sin(m * Math.PI) * R * b.bend;
            const x = lerp(sx, tx, m) + nx / D * w, y = lerp(sy, ty, m) + ny / D * w;
            if (f > 0) { g.globalCompositeOperation = "lighter"; stamp(g, "rgba(255,190,110,A)", x, y, R * .3, .55 * f); g.globalCompositeOperation = "source-over"; }
            spin(g, shardArt(b.i), x, y, R * b.s * (.7 + .3 * o), b.turn * t / 1000, seg(t, 40, 160));
          }
          g.globalAlpha = 1;
          for (const u of mine) {
            const e = at(u.pos); if (!e) continue;
            if (t > BREAK) { verdict(g, { x: e.x - R * .16, y: e.y }, R, t, BREAK, `-${u.plateLost}`, "#d5e4f5", fade, .6); const q = seg(t, BREAK, BREAK + 1300); if (q < 1) spin(g, shardArt(1), e.x + R * .4, e.y - R * (1 + .35 * easeOut(q)), R * .55, 0, (1 - seg(q, .7, 1)) * fade); }
          }
          // the hammer they make, white-hot at first
          const form = seg(t, FLY + 420, FLY + 900), a = form * (1 - seg(t, HIT + 700, HIT + 1150));
          if (a > 0) {
            const hx = px + side * Math.sin(ang) * L, hy = py - Math.cos(ang) * L, heat = 1 - seg(t, FLY + 900, SWING);
            if (down > 0 && down < 1) for (let i = 5; i > 0; i--) { const q = ang - i * .13 * down; g.globalCompositeOperation = "lighter"; stamp(g, "rgba(255,200,130,A)", px + side * Math.sin(q) * L, py - Math.cos(q) * L, R * 1.5, .22 * (1 - i / 6)); }
            g.globalCompositeOperation = "lighter"; radial(g, hx, hy, R * 2.7, [[0, `rgba(255,205,130,${.7 * a * (.35 + .65 * heat)})`], [1, "rgba(255,130,40,0)"]]); g.globalCompositeOperation = "source-over";
            g.save(); g.globalAlpha = a; g.translate(px, py); g.scale(side, 1); g.rotate(ang); g.scale(k, k); g.drawImage(hammerArt(), -HAMMER.w / 2, -HAMMER.grip);
            if (heat > 0) { g.globalCompositeOperation = "lighter"; g.globalAlpha = a * heat * .75; g.fillStyle = "rgba(255,190,110,1)"; g.fillRect(-HAMMER.half, -HAMMER.reach - 86, HAMMER.half * 2, 172); }
            g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
            const n = Math.round(sum * seg(t, FLY + 200, FLY + 1000)); if (t < SWING && n) tag(g, hang.x, hang.y - R * 1.35, `${n} Plate`, "#ffe2a4", R * .55, form * fade);
          }
          // the blow
          const imp = seg(t, HIT, HIT + 800);
          if (imp > 0) {
            g.lineCap = "round"; g.lineJoin = "round";
            for (const cr of cracks) { const n = easeOut(seg(t, HIT, HIT + 220)); for (const [w, col] of [[.17, `rgba(16,10,6,${.85 * fade})`], [.06, `rgba(255,170,70,${(1 - seg(t, HIT + 250, HIT + 1100)) * fade})`]]) { g.strokeStyle = col; g.lineWidth = R * w; g.beginPath(); cr.forEach((p, i) => { const x = c.x + Math.cos(p.a) * p.d * R * n, y = c.y + R * .15 + Math.sin(p.a) * p.d * R * .6 * n; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } }
            dustRing(g, c.x, c.y + R * .2, R, seg(t, HIT, HIT + 1000), dust, fade);
            if (imp < 1) { g.globalCompositeOperation = "lighter"; radial(g, c.x, c.y, R * (1 + 2.6 * easeOut(imp)), [[0, `rgba(255,250,225,${1 - imp})`], [.35, `rgba(255,180,80,${.75 * (1 - imp)})`], [1, "rgba(255,110,20,0)"]]); ring(g, c.x, c.y, R * (.6 + 4.6 * easeOut(imp)), R * .22 * (1 - imp), "#ffe6b0", .9 * (1 - imp), .55); }
            g.globalCompositeOperation = "lighter"; g.strokeStyle = "#ffd890"; g.lineWidth = R * .05;
            for (const s of sparks) { const p = (t - HIT) / s.life; if (p >= 1) continue; const d0 = R * s.d * easeOut(p), d1 = R * s.d * easeOut(Math.max(0, p - .12)), fall = R * 1.6 * p * p; g.globalAlpha = 1 - p; g.beginPath(); g.moveTo(c.x + Math.cos(s.a) * d1, c.y + Math.sin(s.a) * d1 + fall * .8); g.lineTo(c.x + Math.cos(s.a) * d0, c.y + Math.sin(s.a) * d0 + fall); g.stroke(); }
            g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.lineCap = "butt";
            const f = seg(t, HIT, HIT + 150); if (f < 1) { g.fillStyle = `rgba(255,240,210,${.4 * (1 - f)})`; g.fillRect(0, 0, innerWidth, innerHeight); }
            verdict(g, c, R, t, HIT + 80, took(target), "#ffb070", fade, 1, 2.75);
          }
        }
      };
    },

    // The Hold Is Sealed
    hold(ev) {
      const works = ev.units.filter((u) => u.owner === ev.seat && u.construct && u.alive), lord = ev.units.find((u) => u.owner === ev.seat && u.type === "Leader");
      const foes = ev.units.filter((u) => u.owner !== ev.seat && u.wasAlive && (u.lost > 0 || works.some((w) => hexDist(w.pos, u.pos) === 1)));
      if (!works.length && !foes.length) return null;
      const from = works.length ? works : lord ? [lord] : [], R = hexR((works[0] || lord || foes[0]).pos), SHUT = 780;
      const doors = works.map((u, i) => ({ u, shut: SHUT + Math.min(i, 6) * 90, dust: dustBits(12, 1.7) }));
      const caught = [], shaken = [];
      for (const u of foes) { const by = doors.filter((d) => hexDist(d.u.pos, u.pos) === 1); if (by.length) caught.push({ u, by, at: Math.max(...by.map((d) => d.shut)) + 380 }); else shaken.push({ u, at: SHUT + 160 + Math.min(...from.map((w) => hexDist(w.pos, u.pos)), 9) * 110, dust: dustBits(7, .9), rocks: Array.from({ length: 4 }, (_, i) => ({ i, a: rnd(-2.4, -.7), d: rnd(.5, 1.1), s: rnd(.2, .32) })) }); }
      const last = Math.max(SHUT, ...doors.map((d) => d.shut), ...caught.map((x) => x.at), ...shaken.map((x) => x.at)), OPEN = last + 750;
      // a chain from a to b: links in turn face on and edge on
      const links = (g, x0, y0, x1, y1, r) => { const D = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(D / (r * 1.35))), an = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i <= n; i++) link(g, lerp(x0, x1, i / n), lerp(y0, y1, i / n), an, r, i); };
      const link = (g, x, y, an, r, i) => { g.save(); g.translate(x, y); g.rotate(an); for (const [w, col] of [[r * .62, "#14171c"], [r * .36, i % 2 ? "#8c97a5" : "#c6d0dc"]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); if (i % 2) { g.moveTo(-r * .7, 0); g.lineTo(r * .7, 0); } else g.ellipse(0, 0, r * .95, r * .55, 0, 0, TAU); g.stroke(); } g.restore(); };
      return {
        dur: OPEN + 550,
        sounds: [[60, "ls_dwarf_magda_start", 1], ...doors.slice(0, 5).map((d, i) => [d.shut, "ls_dwarf_magda_hit", i ? .7 : 1.2]), ...caught.slice(0, 4).flatMap((x) => [[x.at - 200, "clank", .8], [x.at, "clank", 1.1]]), ...shaken.slice(0, 4).map((x) => [x.at, "thud", .7]), ...(doors.length ? [] : [[SHUT, "thud", 1.2]])],
        shakes: [[SHUT, 1.8], [SHUT + 260, .8]],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 350, this.dur);
          g.fillStyle = `rgba(8,8,14,${.36 * seg(t, 0, 400) * fade})`; g.fillRect(0, 0, innerWidth, innerHeight);
          // the ground shakes outwards from the doors (or from the Leader, with nothing to shut)
          for (const w of from) { const e = at(w.pos), t0 = doors.find((d) => d.u === w)?.shut ?? SHUT, p = seg(t, t0, t0 + 900); if (!e || p <= 0 || p >= 1) continue; ring(g, e.x, e.y + R * .3, R * (.8 + 7 * easeOut(p)), R * .2 * (1 - p), "#e6cfa4", .55 * (1 - p), .6); }
          for (const d of doors.slice().sort((a, b) => (at(a.u.pos)?.y || 0) - (at(b.u.pos)?.y || 0))) {
            const e = at(d.u.pos); if (!e) continue;
            const rise = easeOut(seg(t, 40, 420)) * (1 - easeIn(seg(t, OPEN, OPEN + 450))), swing = easeIn(seg(t, d.shut - 260, d.shut)); if (rise <= 0) continue;
            const w = R * .86, h = R * 2.05, base = e.y + R * .78, jolt = t > d.shut ? Math.sin((t - d.shut) / 18) * R * .05 * (1 - seg(t, d.shut, d.shut + 220)) : 0;
            g.save(); g.beginPath(); g.rect(e.x - R * 2, base - h * 1.5, R * 4, h * 1.5); g.clip(); g.translate(e.x + jolt, base + h * 1.15 * (1 - rise));
            // the frame, then the two leaves swinging on their hinges
            const frame = () => { g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h * .74); g.lineTo(-w * .62, -h * .92); g.lineTo(0, -h * 1.04); g.lineTo(w * .62, -h * .92); g.lineTo(w, -h * .74); g.lineTo(w, 0); };
            g.lineJoin = "round"; frame(); g.fillStyle = `rgba(4,4,8,${.25 + .5 * swing})`; g.fill();
            const near = lerp(.2, 1, swing);
            for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.translate(-w, 0); g.transform(near, (1 - near) * .3, 0, 1, 0, 0); g.drawImage(doorArt(), 0, -h, w, h); g.fillStyle = `rgba(0,0,0,${.45 * (1 - swing)})`; g.fillRect(0, -h * .75, w, h * .75); g.restore(); }
            for (const [lw, col] of [[R * .3, "#15110b"], [R * .21, "#8f8573"], [R * .06, "#cbbfa5"]]) { frame(); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
            // it is sealed: the seam glows
            const seal = seg(t, d.shut, d.shut + 120) * (1 - .55 * seg(t, d.shut + 300, d.shut + 900));
            if (seal > 0) { g.globalCompositeOperation = "lighter"; g.strokeStyle = `rgba(255,190,90,${seal})`; g.lineWidth = R * .07; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * .98); g.stroke(); radial(g, 0, -h * .5, R * .75, [[0, `rgba(255,220,140,${.75 * seal})`], [1, "rgba(255,150,40,0)"]]); g.globalCompositeOperation = "source-over"; }
            g.restore(); dustRing(g, e.x, base - R * .1, R, seg(t, d.shut, d.shut + 850), d.dust, fade); dustRing(g, e.x, base, R, seg(t, 40, 700), d.dust, .7 * fade);
          }
          // chains fly from the doors and bind whoever stands next to them
          for (const x of caught) {
            const e = at(x.u.pos); if (!e) continue; const a = 1 - seg(t, OPEN - 50, OPEN + 350), r = R * .13;
            for (const d of x.by) { const s = at(d.u.pos), p = easeOut(seg(t, d.shut + 60, x.at - 80)); if (!s || p <= 0) continue; g.globalAlpha = a * fade; links(g, s.x, s.y - R * .2, lerp(s.x, e.x, p), lerp(s.y - R * .2, e.y, p), r); }
            const wind = easeOut(seg(t, x.at - 120, x.at + 200)); if (wind > 0 && x.u.rooted) for (const [dy, rx, tilt] of [[-.28, .72, .16], [.05, .8, -.14], [.36, .7, .1]]) { const n = 13; for (let i = 0; i <= n * wind; i++) { const q = Math.PI - i / n * Math.PI, cx = Math.cos(q) * R * rx, cy = Math.sin(q) * R * .2; g.globalAlpha = a * fade; link(g, e.x + cx, e.y + dy * R + cy + cx * tilt, Math.atan2(Math.cos(q) * .28, Math.sin(q)) * -1 + tilt, r, i); } }
            g.globalAlpha = 1; const hit = seg(t, x.at, x.at + 350); if (hit > 0 && hit < 1) { g.globalCompositeOperation = "lighter"; radial(g, e.x, e.y, R * (.6 + .8 * easeOut(hit)), [[0, `rgba(230,240,255,${.8 * (1 - hit)})`], [1, "rgba(130,170,230,0)"]]); g.globalCompositeOperation = "source-over"; }
            verdict(g, e, R, t, x.at, took(x.u), "#ffb070", fade, .7, .95); if (x.u.rooted) verdict(g, e, R, t, x.at + 120, "Rooted", "#cfe0f0", fade, .46, -1.15);
          }
          // everyone else feels it in the ground
          for (const x of shaken) {
            const e = at(x.u.pos), p = seg(t, x.at, x.at + 700); if (!e || p <= 0) continue;
            dustRing(g, e.x, e.y + R * .4, R, p, x.dust, fade); if (p < 1) for (const b of x.rocks) spin(g, boulderArt(b.i), e.x + Math.cos(b.a) * R * b.d * p * 1.6, e.y + R * .4 + Math.sin(b.a) * R * b.d * 1.8 * Math.sin(p * Math.PI), R * b.s, p * 6, 1 - seg(p, .7, 1));
            g.globalAlpha = 1; verdict(g, e, R, t, x.at, took(x.u), "#ffd0a0", fade, .52);
          }
        }
      };
    },

    // Bring Down the Mountain
    collapse(ev) {
      const lord = ev.units.find((u) => u.owner === ev.seat && u.type === "Leader");
      const foes = ev.units.filter((u) => u.owner !== ev.seat && u.wasAlive);
      const gone = Object.entries(ev.terrainBefore || {}).filter(([k, v]) => v === "Mountain" && state.terrain?.[k] !== "Mountain").map(([k]) => keyPos(k)).filter((p) => foes.some((f) => hexDist(p, f.pos) <= 1));
      if (!gone.length && !foes.some((u) => u.lost > 0)) return null;
      const from = lord?.pos || gone[0] || foes[0].pos, R = hexR(gone[0] || from), CRACK = 700, TIP = 640;
      gone.sort((a, b) => hexDist(a, from) - hexDist(b, from));
      const falls = gone.map((p, i) => {
        const onto = foes.filter((f) => hexDist(f.pos, p) <= 1).sort((a, b) => hexDist(b.pos, p) - hexDist(a.pos, p)), t0 = CRACK + Math.min(i * 130, 1000);
        const rocks = onto.flatMap((f) => Array.from({ length: onto.length > 2 ? 4 : 6 }, (_, k) => ({ f, i: k % 6, sx: rnd(-.55, .55), sy: rnd(-1.7, -.4), ex: rnd(-.6, .6), ey: rnd(-.25, .45), dl: 330 + k * 40 + rnd(0, 50), s: rnd(.42, .85), turn: rnd(-9, 9), hop: rnd(.5, 1.3) })));
        const zig = Array.from({ length: 3 }, (_, k) => Array.from({ length: 6 }, (_, j) => ({ x: (k - 1) * .3 + rnd(-.13, .13) * (j ? 1 : .4), y: -.05 - j * (k === 1 ? .29 : .19) })));
        return { p, i: i % 4, t0, land: t0 + TIP, main: onto[0], rocks, zig, dust: dustBits(18, 2.1) };
      });
      const under = foes.map((u) => { const by = falls.filter((f) => hexDist(f.p, u.pos) <= 1); return { u, by, at: by.length ? Math.max(...by.map((f) => f.land)) : 0, dust: dustBits(9, 1.2), rocks: Array.from({ length: 4 }, (_, i) => ({ i, x: rnd(-.5, .5), dl: i * 70, s: rnd(.3, .5), turn: rnd(-6, 6) })) }; }).filter((x) => x.by.length || x.u.lost > 0);
      const lastFall = falls.length ? falls[falls.length - 1].land : CRACK;
      under.filter((x) => !x.by.length).forEach((x, i) => { x.at = CRACK + 420 + Math.min(i * 120, 900); });
      const last = Math.max(lastFall, ...under.map((x) => x.at));
      return {
        dur: last + 1700,
        sounds: [[0, "ls_dwarf_magda_start", 1.2], [380, "ls_dwarf_magda_start", 1], ...falls.slice(0, 6).map((f, i) => [f.land, "ls_dwarf_magda_hit", i ? .8 : 1.35]), ...under.filter((x) => !x.by.length).slice(0, 4).map((x) => [x.at, "thud", .9])],
        shakes: [[120, .5], [420, .7], ...falls.slice(0, 6).map((f) => [f.land, 1.8])],
        draw(g, t) {
          const fade = 1 - seg(t, this.dur - 450, this.dur);
          g.fillStyle = `rgba(8,8,14,${.34 * seg(t, 0, 400) * fade})`; g.fillRect(0, 0, innerWidth, innerHeight);
          for (const f of falls.slice().sort((a, b) => (at(a.p)?.y || 0) - (at(b.p)?.y || 0))) {
            const e = at(f.p), m = f.main && at(f.main.pos); if (!e) continue;
            const tip = easeIn(seg(t, f.t0, f.land)), a = seg(t, 0, 120), bare = 1 - seg(t, f.land + 300, f.land + 1100), way = m && Math.abs(m.x - e.x) > R * .2 ? Math.sign(m.x - e.x) : f.i % 2 ? 1 : -1;
            const quake = Math.sin(t / 17 + f.i) * R * .05 * seg(t, 200, f.t0) * (1 - tip), size = R * 2.5, base = e.y + R * .72;
            // bare rock where it stood, until the dust settles on the plain
            const co = corners(f.p); if (co && bare > 0) { g.save(); g.globalAlpha = a * bare * fade; poly(g, co.map((p) => [p.x, p.y])); g.clip(); g.drawImage(boulderArt(f.i), 20, 20, 50, 50, e.x - R * 1.1, e.y - R * 1.1, R * 2.2, R * 2.2); g.fillStyle = "rgba(20,15,10,.35)"; g.fillRect(e.x - R * 1.2, e.y - R * 1.2, R * 2.4, R * 2.4); g.restore(); }
            const im = mountainArt(f.i), cut = .56; // the peak goes over; the foot sinks
            if (tip < 1) {
              const sink = tip * .75; g.save(); g.globalAlpha = a * fade; g.beginPath(); g.rect(e.x - size, base - size * 2, size * 2, size * 2 + R * .2); g.clip();
              g.drawImage(im, 0, 300 * cut, 300, 300 * (1 - cut), e.x - size / 2 + quake, base - size * (1 - cut) * (1 - sink) + size * .12, size, size * (1 - cut) * (1 - sink)); g.restore();
              const dx = m ? (m.x - e.x) * tip : 0, dy = m ? (m.y - e.y) * tip : R * .6 * tip;
              g.save(); g.globalAlpha = a * (1 - seg(tip, .82, 1)) * fade; g.translate(e.x + quake * 1.6 + way * size * .1 * tip + dx * .75, base - size * (1 - cut) + size * .12 + dy * .75 + size * .2 * tip * tip); g.rotate(way * tip * 1.5); g.drawImage(im, 0, 0, 300, 300 * cut, -size / 2, -size * cut, size, size * cut); g.restore();
            }
            // it cracks from the foot up, and light shows through
            const cr = seg(t, 160, f.t0 - 60); if (cr > 0 && tip < .35) { g.lineCap = "round"; g.lineJoin = "round"; for (const z of f.zig) for (const [w, col] of [[.12, "rgba(8,5,3,.95)"], [.04, "rgba(255,190,100,.95)"]]) { g.globalAlpha = (1 - tip / .35) * fade; g.strokeStyle = col; g.lineWidth = R * w; g.beginPath(); const n = (z.length - 1) * cr; for (let j = 0; j <= Math.ceil(n); j++) { const jj = Math.min(j, n), A = z[Math.floor(jj)], B = z[Math.min(z.length - 1, Math.floor(jj) + 1)], q = jj - Math.floor(jj), x = e.x + quake + lerp(A.x, B.x, q) * R, y = base + lerp(A.y, B.y, q) * R; j ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } g.globalAlpha = 1; g.lineCap = "butt"; }
            dustRing(g, e.x, base, R * .8, seg(t, 200, f.t0 + 200), f.dust, .5 * fade); dustRing(g, e.x, base - R * .3, R * 1.2, seg(t, f.t0 + 200, f.land + 900), f.dust, 1.2 * fade);
          }
          // the rocks come down on whoever stood beside it
          for (const f of falls) { const e = at(f.p); if (!e) continue; for (const b of f.rocks) {
            const o = at(b.f.pos); if (!o) continue; const t0 = f.t0 + b.dl, p = seg(t, t0, f.land + b.dl * .4); if (p <= 0) continue;
            const x = lerp(e.x + b.sx * R, o.x + b.ex * R, p), y = lerp(e.y + b.sy * R, o.y + b.ey * R, easeIn(p) * .6 + p * .4) - Math.sin(p * Math.PI) * R * b.hop, a = 1 - seg(t, f.land + 650, f.land + 1150);
            spin(g, boulderArt(b.i), x, y, R * b.s, b.turn * Math.min(p, 1) * .8, a * fade);
          } }
          for (const x of under) {
            const e = at(x.u.pos); if (!e) continue;
            if (!x.by.length) for (const b of x.rocks) { const p = seg(t, x.at - 380 + b.dl, x.at + b.dl); if (p <= 0) continue; spin(g, boulderArt(b.i), e.x + b.x * R, lerp(e.y - R * 6, e.y + R * .1, easeIn(p) * .5 + p * .5), R * b.s, b.turn * p, seg(p, 0, .2) * (1 - seg(t, x.at + 450, x.at + 850)) * fade); }
            for (const T0 of x.by.length ? x.by.map((f) => f.land) : [x.at]) { const p = seg(t, T0, T0 + 420); if (p > 0 && p < 1) { g.globalCompositeOperation = "lighter"; radial(g, e.x, e.y, R * (.6 + 1.2 * easeOut(p)), [[0, `rgba(255,235,200,${.8 * (1 - p)})`], [.5, `rgba(220,160,90,${.4 * (1 - p)})`], [1, "rgba(160,110,60,0)"]]); g.globalCompositeOperation = "source-over"; ring(g, e.x, e.y + R * .2, R * (.5 + 2 * easeOut(p)), R * .14 * (1 - p), "#f0d8b0", .8 * (1 - p), .55); } dustRing(g, e.x, e.y + R * .3, R, seg(t, T0, T0 + 900), x.dust, fade); }
            g.globalAlpha = 1; verdict(g, e, R, t, x.at + 60, took(x.u), "#ffb070", fade, x.by.length ? .75 : .55, .95);
          }
        }
      };
    }
  });
  const ON = 1100; // when the Mask comes down onto her face
  // The bot waits while she announces her Mask, so her Units don't move before you've seen it.
  let botWrapped = false;
  function holdBot() {
    if (botWrapped || typeof v058RunBotStep !== "function") return;
    botWrapped = true;
    const inner = v058RunBotStep;
    // eslint-disable-next-line no-global-assign
    let heldSince = 0;
    v058RunBotStep = function () {
      const holding = (playing && playing.holdBot) || queue.some((q) => q.holdBot);
      // v0.186.13: never hold her turn for more than 12 s (a close-up that never clears, or a page
      // whose animation frames are paused, used to keep the bot waiting for good).
      if (holding && !heldSince) heldSince = Date.now();
      if (!holding) heldSince = 0;
      if (holding && Date.now() - heldSince < 12000 && typeof v058BotState !== "undefined") { v058BotState.timer = setTimeout(v058RunBotStep, 250); return; }
      return inner.apply(this, arguments);
    };
  }

  // CornSagaBoard.play(kind, ev) plays one directly (tests); ev as update() builds it.
  window.CornSagaBoard = { version: VERSION, FINISHERS, preloadMasks(art) { motherArt(art); Object.keys(PAINTED).forEach(paintedMask); crackArt(1); crackArt(2); loadVideo(); }, crackMs: () => (motionOn() ? HOLD_MAX + CLOSE : 0), busy: () => !!playing || queue.length > 0, playing: () => !!playing, play(kind, ev) { if (ev?.holdBot) holdBot(); queue.push({ kind, seat: "P1", units: [], flamesBefore: new Set(), ...ev }); pump(); }, update };
})();
