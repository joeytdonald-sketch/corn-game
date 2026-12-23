// v0.184.0 Leader strikes: each Leader's own move in the battle close-ups, drawn on a canvas over
// the close-up. The user described each one (2026-12-23):
//   Darius: a golden arc sword strike.            Seraphine: staff raised, a beam of light.
//   Thalassa: a trident thrust with water.        Ondine: a blade of slicing water.
//   Nyx'a: an arrow that bubbles purple poison.   Oakheart: roots crawl across, vines stab up.
//   Zephyra: "a thousand cuts", white slashes.    Voltaris: staff raised, lightning strikes.
//   Malgrith: flame creeps in, then explodes.     Sehkara: a snake head reaches out and bites.
// Karzul and Yusef keep their v0.182 strokes until their moves are chosen.
//
// CornLeaderStrikes.play(layer, leaderId, S, T, k) draws the move from point S (the striker) to
// point T (the target), both in screen pixels, at speed k (1 = normal), and returns the time in ms
// until the blow lands, so the close-up can show the damage on impact.
(function () {
  "use strict";

  const VERSION = "0.184.0";
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const easeIn = (t) => t * t * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a)); // 0→1 over [a, b]
  const rnd = (a, b) => a + Math.random() * (b - a);

  function canvasOn(layer) {
    const cv = document.createElement("canvas");
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:7;pointer-events:none";
    layer.appendChild(cv);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    return { cv, g };
  }
  // Runs draw(g, t) every frame for dur ms of game time (t is already divided by the speed k).
  function run(layer, dur, k, draw) {
    const { cv, g } = canvasOn(layer);
    const t0 = performance.now();
    const step = (now) => {
      if (!cv.isConnected) return;
      const t = (now - t0) / k;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      const dpr = cv.width / innerWidth; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.save(); draw(g, t); g.restore();
      if (t < dur) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  // ---- particles: born at a time, flying with a velocity and gravity, fading over their life ----
  function burstOf(n, o) {
    return Array.from({ length: n }, () => {
      const a = (o.angle ?? 0) + rnd(-(o.spread ?? Math.PI), o.spread ?? Math.PI), sp = rnd(o.speed[0], o.speed[1]);
      return { x: o.x + rnd(-(o.jitter || 0), o.jitter || 0), y: o.y + rnd(-(o.jitter || 0), o.jitter || 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        born: o.at + rnd(0, o.stagger || 0), life: rnd(o.life[0], o.life[1]), r: rnd(o.size[0], o.size[1]), col: Array.isArray(o.col) ? o.col[Math.floor(Math.random() * o.col.length)] : o.col };
    });
  }
  function drawParts(g, t, ps, o = {}) {
    const grav = o.gravity ?? 0;
    for (const p of ps) {
      const age = t - p.born;
      if (age < 0 || age > p.life) continue;
      const s = age / 1000, f = 1 - age / p.life;
      const x = p.x + p.vx * s, y = p.y + p.vy * s + 0.5 * grav * s * s;
      g.globalAlpha = f * (o.alpha ?? 1);
      g.fillStyle = p.col;
      if (o.shape === "drop") { g.beginPath(); g.ellipse(x, y, p.r * .7, p.r * 1.2, Math.atan2(p.vy + grav * s, p.vx) + Math.PI / 2, 0, TAU); g.fill(); }
      else if (o.shape === "leaf") { g.save(); g.translate(x, y); g.rotate(age / 120 + p.r); g.beginPath(); g.ellipse(0, 0, p.r * 1.6, p.r * .6, 0, 0, TAU); g.fill(); g.restore(); }
      else if (o.shape === "bubble") { g.strokeStyle = p.col; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, p.r * (1 + (1 - f) * .4), 0, TAU); g.stroke(); g.globalAlpha *= .35; g.fill(); }
      else { g.beginPath(); g.arc(x, y, p.r * (o.shrink ? f : 1), 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  }
  function glow(g, col, blur) { g.shadowColor = col; g.shadowBlur = blur; }
  function radial(g, x, y, r, stops) {
    const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.fill();
  }
  function ring(g, x, y, r, w, col, a) {
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
  // A jagged lightning path from a to b.
  function bolt(a, b, rough, n = 9) {
    const pts = [a];
    for (let i = 1; i < n; i++) { const f = i / n; pts.push({ x: lerp(a.x, b.x, f) + rnd(-rough, rough), y: lerp(a.y, b.y, f) + rnd(-rough * .3, rough * .3) }); }
    pts.push(b);
    return pts;
  }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); }

  // ---- the moves. Each gets (layer, S, T, U, dir, k), U the panel height, dir ±1 toward T ----------
  const MOVES = {
    // Darius: a great golden arc cut down across the target, sparks trailing off the blade.
    humanum_darius: { lead: 260, play(layer, S, T, U, dir, k) {
      const R = U * .5, cx = T.x - dir * U * .08, cy = T.y + U * .05;
      const a0 = dir > 0 ? -2.3 : -0.84, a1 = dir > 0 ? 0.75 : 2.39, sgn = dir > 0 ? 1 : -1;
      const at = (f) => a0 + (a1 - a0) * f;
      const sparks = [];
      for (let i = 0; i < 26; i++) { const f = i / 26, a = at(f); sparks.push(...burstOf(2, { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, at: 140 + f * 180, angle: a + sgn * Math.PI / 2, spread: .5, speed: [80, 260], life: [300, 650], size: [1.5, 3.5], col: ["#fff6c8", "#ffd75a", "#f0a830"] })); }
      run(layer, 950, k, (g, t) => {
        const head = easeOut(seg(t, 140, 320)), tail = easeOut(seg(t, 210, 420)), fade = 1 - seg(t, 420, 800);
        if (head > tail && fade > 0) {
          g.globalCompositeOperation = "lighter";
          const steps = 40;
          for (let i = 0; i < steps; i++) {
            const f0 = lerp(tail, head, i / steps), f1 = lerp(tail, head, (i + 1) / steps), w = (i / steps);
            g.strokeStyle = `rgba(255,${200 + w * 50 | 0},${90 + w * 120 | 0},${fade * (.25 + .75 * w)})`;
            g.lineWidth = 4 + w * U * .07; g.lineCap = "round";
            g.beginPath(); g.arc(cx, cy, R, at(f0), at(f1), a1 < a0); g.stroke();
          }
          g.strokeStyle = `rgba(255,255,255,${fade})`; g.lineWidth = 3;
          g.beginPath(); g.arc(cx, cy, R, at(tail), at(head), a1 < a0); g.stroke();
          g.globalCompositeOperation = "source-over";
        }
        g.globalCompositeOperation = "lighter"; drawParts(g, t, sparks, { gravity: 600, shrink: true }); g.globalCompositeOperation = "source-over";
      });
    } },

    // Seraphine: her staff tip gathers light, a beam lances to the target, and a sunburst blooms there.
    humanum_seraphine: { lead: 380, play(layer, S, T, U, dir, k) {
      const O = { x: S.x + dir * U * .2, y: S.y - U * .42 };
      const motes = burstOf(30, { x: T.x, y: T.y, at: 380, speed: [60, 220], life: [400, 900], size: [1.5, 3], col: ["#fffbe6", "#fff0b0", "#ffe08a"], stagger: 200 });
      run(layer, 1150, k, (g, t) => {
        g.globalCompositeOperation = "lighter";
        const grow = easeOut(seg(t, 0, 300)), out = 1 - seg(t, 820, 1100);
        radial(g, O.x, O.y, U * .14 * grow * out, [[0, `rgba(255,255,255,${out})`], [.3, `rgba(255,240,180,${.8 * out})`], [1, "rgba(255,220,120,0)"]]);
        for (let i = 0; i < 8; i++) { const a = t / 300 + i * TAU / 8; g.strokeStyle = `rgba(255,244,200,${.5 * grow * out})`; g.lineWidth = 2; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(O.x + Math.cos(a) * U * .2 * grow, O.y + Math.sin(a) * U * .2 * grow); g.stroke(); }
        const shoot = easeIn(seg(t, 290, 380)), hold = 1 - seg(t, 700, 1000);
        if (shoot > 0 && hold > 0) {
          const ex = lerp(O.x, T.x, shoot), ey = lerp(O.y, T.y, shoot), w = U * (.05 + .03 * Math.sin(t / 25)) * hold;
          g.lineCap = "round";
          g.strokeStyle = `rgba(255,226,140,${.55 * hold})`; g.lineWidth = w * 2.4; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${hold})`; g.lineWidth = w * .7; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(ex, ey); g.stroke();
        }
        const b = seg(t, 380, 900);
        if (b > 0 && b < 1) {
          radial(g, T.x, T.y, U * .35 * easeOut(b), [[0, `rgba(255,255,255,${1 - b})`], [.4, `rgba(255,236,160,${.6 * (1 - b)})`], [1, "rgba(255,220,120,0)"]]);
          for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.strokeStyle = `rgba(255,245,200,${1 - b})`; g.lineWidth = 3; g.beginPath(); g.moveTo(T.x + Math.cos(a) * U * .1, T.y + Math.sin(a) * U * .1); g.lineTo(T.x + Math.cos(a) * U * (.15 + .3 * easeOut(b)), T.y + Math.sin(a) * U * (.15 + .3 * easeOut(b))); g.stroke(); }
          ring(g, T.x, T.y, U * .45 * easeOut(b), 3, "#fff0b0", 1 - b);
        }
        drawParts(g, t, motes, { gravity: -60, shrink: true });
        g.globalCompositeOperation = "source-over";
      });
    } },

    // Thalassa: the trident drives forward; the three tines strike and the water bursts out.
    nereid_leader: { lead: 280, play(layer, S, T, U, dir, k) {
      const start = { x: S.x + dir * U * .25, y: T.y }, stop = { x: T.x - dir * U * .12, y: T.y };
      const spray = burstOf(70, { x: stop.x, y: stop.y, at: 280, angle: dir > 0 ? 0 : Math.PI, spread: 1.4, speed: [150, 520], life: [400, 900], size: [2, 5], col: ["#e8fbff", "#9fe6ff", "#49b8de"] });
      run(layer, 1000, k, (g, t) => {
        const go = easeIn(seg(t, 80, 280)), back = easeOut(seg(t, 520, 760)), fade = 1 - seg(t, 600, 800);
        const hx = lerp(lerp(start.x, stop.x, go), start.x, back), hy = start.y, L = U * .95;
        if (fade > 0 && go > 0) {
          g.globalAlpha = fade; g.lineCap = "round";
          // water streaming off the shaft
          g.strokeStyle = "rgba(127,227,255,.35)"; g.lineWidth = 16; g.beginPath(); g.moveTo(hx - dir * L * 1.1, hy + 6); g.lineTo(hx, hy); g.stroke();
          glow(g, "#7fe3ff", 14);
          g.strokeStyle = "#d9f6ff"; g.lineWidth = 7; g.beginPath(); g.moveTo(hx - dir * L, hy); g.lineTo(hx - dir * U * .12, hy); g.stroke();
          g.lineWidth = 5; g.beginPath();
          for (const off of [-1, 0, 1]) { g.moveTo(hx - dir * U * .12, hy + off * U * .07); g.lineTo(hx, hy + off * U * .07); }
          g.moveTo(hx - dir * U * .12, hy - U * .07); g.lineTo(hx - dir * U * .12, hy + U * .07);
          g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1;
        }
        const s = seg(t, 280, 700);
        if (s > 0 && s < 1) { ring(g, stop.x, stop.y, U * .35 * easeOut(s), 6 * (1 - s), "#bff0ff", 1 - s); ring(g, stop.x, stop.y, U * .2 * easeOut(s), 3, "#ffffff", 1 - s); }
        drawParts(g, t, spray, { gravity: 900, shape: "drop" });
      });
    } },

    // Ondine: a crescent blade of water flies across and slices the target.
    nereid_ondine: { lead: 380, play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .3, y: S.y - U * .05 };
      const sl0 = { x: T.x - U * .3, y: T.y - U * .32 }, sl1 = { x: T.x + U * .3, y: T.y + U * .32 };
      const drops = [];
      for (let i = 0; i < 18; i++) { const f = i / 18; drops.push(...burstOf(3, { x: lerp(sl0.x, sl1.x, f), y: lerp(sl0.y, sl1.y, f), at: 380 + f * 80, angle: -Math.PI / 2, spread: 1.6, speed: [60, 280], life: [400, 800], size: [1.5, 4], col: ["#e8fbff", "#5fd0e6", "#2aa3c4"] })); }
      const trail = [];
      run(layer, 1050, k, (g, t) => {
        const fly = seg(t, 100, 380);
        if (fly > 0 && fly < 1) {
          const x = lerp(from.x, T.x, easeIn(fly)), y = lerp(from.y, T.y, fly) - Math.sin(fly * Math.PI) * U * .08;
          trail.push({ x, y, t });
          g.save(); g.translate(x, y); g.rotate(dir > 0 ? -.35 + fly * .5 : Math.PI + .35 - fly * .5); g.scale(1, 1);
          glow(g, "#5fd0e6", 18); g.fillStyle = "rgba(220,250,255,.95)";
          g.beginPath(); g.arc(0, 0, U * .26, -1.25, 1.25); g.arc(-U * .09, 0, U * .24, 1.2, -1.2, true); g.closePath(); g.fill();
          g.fillStyle = "rgba(95,208,230,.6)"; g.beginPath(); g.arc(-U * .03, 0, U * .26, -1.2, 1.2); g.arc(-U * .12, 0, U * .24, 1.15, -1.15, true); g.closePath(); g.fill();
          g.restore(); g.shadowBlur = 0;
        }
        for (const p of trail) { const a = 1 - (t - p.t) / 260; if (a <= 0) continue; g.globalAlpha = a * .5; g.fillStyle = "#9fe6ff"; g.beginPath(); g.arc(p.x - dir * 8, p.y, U * .03 * a, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
        const cut = easeOut(seg(t, 370, 450)), cf = 1 - seg(t, 520, 900);
        if (cut > 0 && cf > 0) {
          const ex = lerp(sl0.x, sl1.x, cut), ey = lerp(sl0.y, sl1.y, cut);
          g.lineCap = "round"; glow(g, "#5fd0e6", 16);
          g.strokeStyle = `rgba(95,208,230,${.7 * cf})`; g.lineWidth = 14 * cf; g.beginPath(); g.moveTo(sl0.x, sl0.y); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${cf})`; g.lineWidth = 4; g.beginPath(); g.moveTo(sl0.x, sl0.y); g.lineTo(ex, ey); g.stroke();
          g.shadowBlur = 0;
        }
        drawParts(g, t, drops, { gravity: 700, shape: "drop" });
      });
    } },

    // Nyx'a: an arrow streaks across, sticks, and the wound bubbles with purple poison.
    elphin_nyxa: { lead: 380, play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .3, y: S.y - U * .1 }, hitP = { x: T.x - dir * U * .04, y: T.y - U * .02 };
      const bubbles = burstOf(34, { x: hitP.x, y: hitP.y + U * .05, jitter: U * .12, at: 400, stagger: 700, angle: -Math.PI / 2, spread: .5, speed: [30, 110], life: [380, 700], size: [3, 9], col: ["#b86bff", "#d29bff", "#7dff6a", "#9a4cff"] });
      const splat = burstOf(26, { x: hitP.x, y: hitP.y, at: 380, speed: [80, 300], life: [300, 600], size: [2, 5], col: ["#b86bff", "#7a2bd6", "#7dff6a"] });
      run(layer, 1400, k, (g, t) => {
        const fly = seg(t, 160, 380);
        const ax = fly < 1 ? lerp(from.x, hitP.x, easeIn(fly)) : hitP.x, ay = fly < 1 ? lerp(from.y, hitP.y, fly) : hitP.y;
        const stuck = 1 - seg(t, 700, 1000);
        if (fly > 0 && stuck > 0) {
          if (fly < 1) { g.strokeStyle = "rgba(160,90,255,.45)"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.moveTo(lerp(from.x, ax, .4), lerp(from.y, ay, .4)); g.lineTo(ax, ay); g.stroke(); }
          const L = U * .28, ang = Math.atan2(hitP.y - from.y, hitP.x - from.x);
          g.save(); g.translate(ax, ay); g.rotate(ang); g.globalAlpha = stuck;
          g.strokeStyle = "#d7c49a"; g.lineWidth = 3; g.beginPath(); g.moveTo(-L, 0); g.lineTo(0, 0); g.stroke();
          g.fillStyle = "#c9d6c0"; g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -6); g.lineTo(-6, 6); g.closePath(); g.fill();
          g.fillStyle = "#7dff6a"; g.beginPath(); g.moveTo(-L, 0); g.lineTo(-L - 12, -7); g.lineTo(-L + 6, 0); g.lineTo(-L - 12, 7); g.closePath(); g.fill();
          g.restore(); g.globalAlpha = 1;
        }
        const p = seg(t, 380, 1300);
        if (p > 0 && p < 1) {
          radial(g, hitP.x, hitP.y, U * (.12 + .2 * easeOut(p)), [[0, `rgba(184,107,255,${.75 * (1 - p)})`], [.6, `rgba(122,43,214,${.35 * (1 - p)})`], [1, "rgba(80,20,160,0)"]]);
        }
        drawParts(g, t, splat, { gravity: 500 });
        drawParts(g, t, bubbles, { gravity: -40, shape: "bubble" });
      });
    } },

    // Oakheart: roots crawl along the ground to the other portrait, then vines stab up through it.
    elphin_oakheart: { lead: 650, play(layer, S, T, U, dir, k) {
      const gy = S.y + U * .6; // just below the portraits
      const roots = [0, 1, 2].map((i) => ({ off: (i - 1) * U * .05, ph: rnd(0, TAU), amp: U * rnd(.02, .045), w: 9 - i * 2 }));
      const spikes = [-.24, -.08, .08, .24].map((o, i) => ({ x: T.x + o * U, h: U * rnd(.55, .9), w: U * rnd(.05, .075), at: 600 + i * 40 }));
      const leaves = burstOf(30, { x: T.x, y: T.y + U * .1, jitter: U * .2, at: 640, angle: -Math.PI / 2, spread: 1.2, speed: [80, 260], life: [500, 1000], size: [3, 6], col: ["#8fe070", "#4e8a3c", "#b6ef7a"] });
      const dirt = burstOf(26, { x: T.x, y: gy, jitter: U * .2, at: 600, angle: -Math.PI / 2, spread: .9, speed: [100, 300], life: [300, 700], size: [2, 4], col: ["#6a4a2a", "#8a6a3a"] });
      const x0 = S.x + dir * U * .1;
      run(layer, 1450, k, (g, t) => {
        const grow = easeOut(seg(t, 40, 620)), fade = 1 - seg(t, 1100, 1450);
        g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = fade;
        for (const r of roots) {
          const xe = lerp(x0, T.x, grow);
          g.strokeStyle = "#4a3320"; g.lineWidth = r.w + 3; g.beginPath();
          for (let x = x0; dir > 0 ? x <= xe : x >= xe; x += dir * 6) { const y = gy + r.off + Math.sin((x - x0) / (U * .12) + r.ph) * r.amp; x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); }
          g.stroke();
          g.strokeStyle = "#8a6a3a"; g.lineWidth = r.w * .45; g.stroke();
          // small rootlets along the way
          for (let x = x0 + dir * U * .25; dir > 0 ? x < xe : x > xe; x += dir * U * .3) {
            const y = gy + r.off + Math.sin((x - x0) / (U * .12) + r.ph) * r.amp;
            g.strokeStyle = "#5a4028"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dir * U * .06, y - U * .06); g.stroke();
          }
        }
        // glow where the roots are pushing
        if (grow < 1 && grow > 0) radial(g, lerp(x0, T.x, grow), gy, U * .08, [[0, "rgba(143,224,112,.7)"], [1, "rgba(143,224,112,0)"]]);
        for (const s of spikes) {
          const up = easeOut(seg(t, s.at, s.at + 110)) * (1 - easeIn(seg(t, 1050, 1350)));
          if (up <= 0) continue;
          const top = gy - s.h * up;
          const gr = g.createLinearGradient(0, gy, 0, top); gr.addColorStop(0, "#3d2a18"); gr.addColorStop(.5, "#4e8a3c"); gr.addColorStop(1, "#b6ef7a");
          g.fillStyle = gr; glow(g, "rgba(143,224,112,.8)", 10);
          g.beginPath(); g.moveTo(s.x - s.w, gy); g.quadraticCurveTo(s.x - s.w * .2, gy - s.h * up * .6, s.x, top); g.quadraticCurveTo(s.x + s.w * .2, gy - s.h * up * .6, s.x + s.w, gy); g.closePath(); g.fill();
          g.shadowBlur = 0; g.fillStyle = "#d8f5b0";
          for (let j = 1; j < 5; j++) { const yy = gy - s.h * up * j / 5, ww = s.w * (1 - j / 5); g.beginPath(); g.moveTo(s.x + ww * .6, yy); g.lineTo(s.x + ww * .6 + s.w * .5, yy - s.w * .5); g.lineTo(s.x + ww * .6, yy - s.w * .3); g.fill(); g.beginPath(); g.moveTo(s.x - ww * .6, yy - s.w * .4); g.lineTo(s.x - ww * .6 - s.w * .5, yy - s.w * .9); g.lineTo(s.x - ww * .6, yy - s.w * .7); g.fill(); }
        }
        g.globalAlpha = 1;
        drawParts(g, t, dirt, { gravity: 900 });
        drawParts(g, t, leaves, { gravity: 120, shape: "leaf" });
      });
    } },

    // Zephyra: "a thousand cuts" — the wind slashes the target over and over.
    sylph_zephyra: { lead: 200, play(layer, S, T, U, dir, k) {
      const cuts = Array.from({ length: 18 }, (_, i) => { const a = rnd(0, Math.PI), L = U * rnd(.5, .85), cx = T.x + rnd(-.12, .12) * U, cy = T.y + rnd(-.18, .18) * U;
        return { at: 190 + i * 38, x0: cx - Math.cos(a) * L / 2, y0: cy - Math.sin(a) * L / 2, x1: cx + Math.cos(a) * L / 2, y1: cy + Math.sin(a) * L / 2, bow: rnd(-.12, .12) * U }; });
      const streaks = Array.from({ length: 9 }, (_, i) => ({ y: T.y + (i - 4) * U * .07, ph: rnd(0, 1) }));
      const feathers = burstOf(24, { x: T.x, y: T.y, jitter: U * .2, at: 220, stagger: 600, speed: [40, 160], life: [400, 800], size: [3, 5], col: ["#f4efff", "#c9b4ff"] });
      run(layer, 1250, k, (g, t) => {
        // wind rushing from Zephyra to the target
        const w = seg(t, 0, 260), wf = 1 - seg(t, 700, 1000);
        g.lineCap = "round";
        for (const s of streaks) {
          const p = (w + s.ph * .4) % 1.2;
          const x0 = lerp(S.x, T.x, clamp(p - .35)), x1 = lerp(S.x, T.x, clamp(p));
          g.strokeStyle = `rgba(236,228,255,${.45 * wf})`; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x0, s.y); g.quadraticCurveTo((x0 + x1) / 2, s.y - U * .04, x1, s.y); g.stroke();
        }
        g.globalCompositeOperation = "lighter";
        for (const c of cuts) {
          const d = easeOut(seg(t, c.at, c.at + 55)), f = 1 - seg(t, c.at + 70, c.at + 300);
          if (d <= 0 || f <= 0) continue;
          const ex = lerp(c.x0, c.x1, d), ey = lerp(c.y0, c.y1, d), mx = (c.x0 + ex) / 2 - (ey - c.y0) * .15, my = (c.y0 + ey) / 2 + (ex - c.x0) * .15;
          glow(g, "#c9a8ff", 12);
          g.strokeStyle = `rgba(201,168,255,${.7 * f})`; g.lineWidth = 9 * f; g.beginPath(); g.moveTo(c.x0, c.y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${f})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(c.x0, c.y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
          g.shadowBlur = 0;
        }
        g.globalCompositeOperation = "source-over";
        drawParts(g, t, feathers, { gravity: 80, shape: "leaf" });
      });
    } },

    // Voltaris: his staff crackles, storm clouds gather, and lightning strikes the target.
    sylph_voltaris: { lead: 300, play(layer, S, T, U, dir, k) {
      const tip = { x: S.x + dir * U * .18, y: S.y - U * .45 };
      const strikes = [300, 390, 500].map((at) => ({ at, pts: bolt({ x: T.x + rnd(-.15, .15) * U, y: -20 }, { x: T.x + rnd(-.05, .05) * U, y: T.y }, U * .12, 12), br: bolt({ x: T.x, y: T.y * .45 }, { x: T.x + rnd(-.35, .35) * U, y: T.y * .8 }, U * .06, 5) }));
      const sparks = burstOf(40, { x: T.x, y: T.y, at: 300, stagger: 200, speed: [120, 420], life: [250, 600], size: [1.5, 3], col: ["#ffffff", "#e2d4ff", "#a98cff"] });
      run(layer, 1050, k, (g, t) => {
        const c = seg(t, 0, 260) * (1 - seg(t, 650, 1000));
        radial(g, T.x, 0, U * .9, [[0, `rgba(30,22,50,${.75 * c})`], [1, "rgba(20,16,40,0)"]]);
        if (t < 420) {
          g.strokeStyle = `rgba(226,212,255,${.8 * seg(t, 0, 150)})`; g.lineWidth = 2; glow(g, "#c9a8ff", 10);
          for (let i = 0; i < 3; i++) poly(g, bolt(tip, { x: tip.x + rnd(-1, 1) * U * .12, y: tip.y + rnd(-1, 1) * U * .12 }, 8, 4)), g.stroke();
          g.shadowBlur = 0;
          radial(g, tip.x, tip.y, U * .06, [[0, "rgba(255,255,255,.9)"], [1, "rgba(200,170,255,0)"]]);
        }
        for (const s of strikes) {
          const f = 1 - seg(t, s.at, s.at + 160);
          if (t < s.at || f <= 0) continue;
          g.lineJoin = "miter"; glow(g, "#a98cff", 24);
          g.strokeStyle = `rgba(190,160,255,${.8 * f})`; g.lineWidth = 12; poly(g, s.pts); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${f})`; g.lineWidth = 4; poly(g, s.pts); g.stroke();
          g.lineWidth = 2; poly(g, s.br); g.stroke(); g.shadowBlur = 0;
          if (t - s.at < 70) { g.fillStyle = `rgba(235,225,255,${.35 * (1 - (t - s.at) / 70)})`; g.fillRect(0, 0, innerWidth, innerHeight); }
          radial(g, T.x, T.y, U * .3 * f, [[0, `rgba(255,255,255,${f})`], [1, "rgba(180,150,255,0)"]]);
        }
        drawParts(g, t, sparks, { gravity: 700, shrink: true });
      });
    } },

    // Malgrith: a tide of flame creeps from him to the target, swirls in, and explodes.
    daemon_malgrith: { lead: 600, play(layer, S, T, U, dir, k) {
      const tongues = [];
      for (let i = 0; i < 140; i++) { const f = Math.random(); tongues.push({ f, at: f * 520, y: T.y + rnd(-.3, .32) * U, life: rnd(260, 520), h: U * rnd(.08, .2) }); }
      const swirl = Array.from({ length: 40 }, () => ({ a: rnd(0, TAU), r: U * rnd(.3, .6), at: rnd(480, 600) }));
      const embers = burstOf(90, { x: T.x, y: T.y, at: 600, speed: [150, 650], life: [400, 1000], size: [2, 5], col: ["#fff1c0", "#ffb040", "#ff6a2a", "#ff3a10"] });
      run(layer, 1400, k, (g, t) => {
        g.globalCompositeOperation = "lighter";
        const front = easeIn(seg(t, 0, 560));
        const fx = lerp(S.x + dir * U * .2, T.x, front);
        if (t < 640) radial(g, fx, T.y, U * .25, [[0, "rgba(255,200,90,.55)"], [1, "rgba(255,80,20,0)"]]);
        for (const q of tongues) {
          const age = t - q.at; if (age < 0 || age > q.life) continue;
          // a soft flame puff: rises, swells, cools from yellow-white to deep red as it fades
          const a = 1 - age / q.life, x = lerp(S.x + dir * U * .2, T.x, q.f) + Math.sin(age / 70 + q.f * 20) * q.h * .15;
          const y = q.y - (1 - a) * q.h * 1.4, r = q.h * (.45 + (1 - a) * .55);
          radial(g, x, y, r, [[0, `rgba(255,${150 + 90 * a | 0},${60 + 80 * a | 0},${.5 * a})`], [.5, `rgba(255,${70 + 60 * a | 0},20,${.28 * a})`], [1, "rgba(160,20,0,0)"]]);
        }
        for (const s of swirl) {
          const p = seg(t, s.at - 120, s.at); if (p <= 0 || p >= 1) continue;
          const a = s.a + p * 3, r = s.r * (1 - p);
          g.fillStyle = `rgba(255,170,60,${p})`; g.beginPath(); g.arc(T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, 4, 0, TAU); g.fill();
        }
        const ex = seg(t, 600, 1100);
        if (ex > 0 && ex < 1) {
          radial(g, T.x, T.y, U * .7 * easeOut(ex), [[0, `rgba(255,255,235,${1 - ex})`], [.25, `rgba(255,200,90,${.9 * (1 - ex)})`], [.6, `rgba(255,90,20,${.5 * (1 - ex)})`], [1, "rgba(120,20,0,0)"]]);
          ring(g, T.x, T.y, U * .8 * easeOut(ex), 8 * (1 - ex), "#ffb040", 1 - ex);
          if (ex < .12) { g.fillStyle = `rgba(255,200,120,${.4 * (1 - ex / .12)})`; g.fillRect(0, 0, innerWidth, innerHeight); }
        }
        drawParts(g, t, embers, { gravity: 300, shrink: true });
        g.globalCompositeOperation = "source-over";
      });
    } },

    // Sehkara: a sand-gold serpent lunges out from her, jaws wide, and bites.
    dune_sehkara: { lead: 450, play(layer, S, T, U, dir, k) {
      const x0 = S.x + dir * U * .32, y0 = S.y + U * .12, bite = { x: T.x - dir * U * .06, y: T.y - U * .02 };
      const sand = burstOf(40, { x: bite.x, y: bite.y, at: 450, speed: [100, 340], life: [300, 700], size: [2, 4], col: ["#e9be7a", "#f0c060", "#c89a50"] });
      run(layer, 1250, k, (g, t) => {
        const reach = easeOut(seg(t, 90, 450)) * (1 - easeIn(seg(t, 760, 1100)));
        if (reach <= 0) { drawParts(g, t, sand, { gravity: 600 }); return; }
        const hx = lerp(x0, bite.x, reach), hy = lerp(y0, bite.y, reach);
        const pts = [];
        const N = 30;
        for (let i = 0; i <= N; i++) { const f = i / N, x = lerp(x0, hx, f), y = lerp(y0, hy, f) + Math.sin(f * Math.PI * 2.2 - t / 90) * U * .09 * Math.sin(f * Math.PI) * (1 - reach * .3); pts.push({ x, y }); }
        g.lineCap = "round"; g.lineJoin = "round";
        for (let i = 0; i < N; i++) {
          const w = U * (.04 + .045 * (i / N));
          g.strokeStyle = i % 3 === 0 ? "#8a6a30" : "#d9a94a"; g.lineWidth = w + 4;
          g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
          g.strokeStyle = "#f3d27a"; g.lineWidth = w * .45;
          g.beginPath(); g.moveTo(pts[i].x, pts[i].y - w * .15); g.lineTo(pts[i + 1].x, pts[i + 1].y - w * .15); g.stroke();
        }
        // the head: open jaws while it lunges, snapping shut on the bite
        const open = t < 450 ? .55 * seg(t, 150, 380) : .55 * (1 - seg(t, 450, 500));
        const ang = Math.atan2(pts[N].y - pts[N - 2].y, pts[N].x - pts[N - 2].x), H = U * .16;
        g.save(); g.translate(hx, hy); g.rotate(ang);
        for (const s of [-1, 1]) {
          g.save(); g.rotate(s * open);
          g.fillStyle = "#c8952e"; g.strokeStyle = "#6e4e1c"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(-H * .3, 0); g.quadraticCurveTo(H * .3, s * H * .5, H, s * H * .12); g.lineTo(-H * .3, s * H * .1); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = "#fffbe6"; g.beginPath(); g.moveTo(H * .78, s * H * .1); g.lineTo(H * .7, -s * H * .12); g.lineTo(H * .62, s * H * .1); g.fill();
          g.restore();
        }
        g.fillStyle = "#ffcf3a"; g.beginPath(); g.arc(H * .25, -H * .18, H * .07, 0, TAU); g.fill();
        g.fillStyle = "#1a0e04"; g.fillRect(H * .23, -H * .24, H * .03, H * .12);
        g.restore();
        const b = seg(t, 450, 800);
        if (b > 0 && b < 1) { ring(g, bite.x, bite.y, U * .3 * easeOut(b), 5 * (1 - b), "#f0c060", 1 - b); for (const s of [-1, 1]) { g.fillStyle = `rgba(140,20,10,${1 - b})`; g.beginPath(); g.arc(bite.x + dir * U * .05, bite.y + s * U * .05, 4, 0, TAU); g.fill(); } }
        drawParts(g, t, sand, { gravity: 600 });
      });
    } }
  };

  window.CornLeaderStrikes = {
    version: VERSION,
    has: (id) => !!MOVES[id],
    // Plays the move; returns ms (at speed k) until the blow lands.
    play(layer, id, S, T, k = 1) {
      const m = MOVES[id];
      if (!m || !layer) return 0;
      const U = Math.min(innerHeight * .56, 470);
      const dir = T.x >= S.x ? 1 : -1;
      try { m.play(layer, S, T, U, dir, k); } catch (e) { console.warn("Leader strike:", e); }
      return Math.round(m.lead * k);
    }
  };
})();
