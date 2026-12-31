// v0.184.0 Leader strikes: each Leader's own move in the battle close-ups, drawn on a canvas over
// the close-up. The user described each one (2026-12-23):
//   Darius: a golden arc sword strike.            Seraphine: staff raised, a beam of light.
//   Thalassa: a trident thrust with water.        Ondine: a blade of slicing water.
//   Nyx'a: an arrow that bubbles purple poison.   Oakheart: roots crawl across, vines stab up.
//   Zephyra: "a thousand cuts", white slashes.    Voltaris: staff raised, lightning strikes.
//   Malgrith: flame creeps in, then explodes.     Sehkara: hydra heads reach out and bite.
//   Karzul: fist slam, a crack to the target, magma geysers.
//   Yusef: sand glyphs circle the target and collapse into a sun-disc flash.
// v0.208.0, the Dwarves: Motsognir's great square hammer falls and molten iron bursts from the blow;
// Magda cracks the ground open to the target and spires of raw rock burst up under it (v0.216); Skidbladnir, who was a ship
// once, rams it with the golden ghost of that longship.
// "More impactful as befitting of the Leader": every move charges up, lands with a shockwave
// burst, and shakes the screen on each hit (not with reduced motion).
//
// CornLeaderStrikes.play(layer, leaderId, S, T, k) draws the move from point S (the striker) to
// point T (the target), both in screen pixels, at speed k (1 = normal), and returns the time in ms
// until the first blow lands, so the close-up can show the damage on impact.
(function () {
  "use strict";

  const VERSION = "0.217.1";
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const easeIn = (t) => t * t * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a)); // 0→1 over [a, b]
  const rnd = (a, b) => a + Math.random() * (b - a);
  const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  function canvasOn(layer) {
    const cv = document.createElement("canvas");
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:7;pointer-events:none";
    layer.appendChild(cv);
    return { cv, g: cv.getContext("2d") };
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
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0;
      if (t < dur) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }
  // A screen shake on the close-up, stronger for a bigger blow.
  function shake(layer, power) {
    if (calm() || !layer.isConnected || !layer.animate) return;
    const a = 7 * power, frames = [];
    for (let i = 0; i <= 8; i++) { const f = 1 - i / 8; frames.push({ transform: i === 8 ? "none" : `translate(${rnd(-a, a) * f}px, ${rnd(-a, a) * f}px)` }); }
    layer.animate(frames, { duration: 260 + 120 * power, easing: "ease-out" });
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
    const grav = o.gravity ?? 0, drag = o.drag ?? 0;
    for (const p of ps) {
      const age = t - p.born;
      if (age < 0 || age > p.life) continue;
      const s = age / 1000, f = 1 - age / p.life, d = drag ? (1 - Math.exp(-drag * s)) / drag : s;
      const x = p.x + p.vx * d, y = p.y + p.vy * d + 0.5 * grav * s * s;
      g.globalAlpha = f * (o.alpha ?? 1);
      g.fillStyle = p.col;
      if (o.shape === "drop") { g.beginPath(); g.ellipse(x, y, p.r * .7, p.r * 1.3, Math.atan2(p.vy + grav * s, p.vx) + Math.PI / 2, 0, TAU); g.fill(); }
      else if (o.shape === "leaf") { g.save(); g.translate(x, y); g.rotate(age / 120 + p.r); g.beginPath(); g.ellipse(0, 0, p.r * 1.6, p.r * .6, 0, 0, TAU); g.fill(); g.restore(); }
      else if (o.shape === "bubble") { g.strokeStyle = p.col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, p.r * (1 + (1 - f) * .5), 0, TAU); g.stroke(); g.globalAlpha *= .35; g.fill(); }
      else if (o.shape === "streak") { const vx = p.vx, vy = p.vy + grav * s, L = Math.hypot(vx, vy) * .03; g.strokeStyle = p.col; g.lineWidth = p.r; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); g.lineTo(x - vx / Math.hypot(vx, vy || 1) * L, y - vy / Math.hypot(vx, vy || 1) * L); g.stroke(); }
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
    if (a <= 0 || w <= 0) return;
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); }
  // A jagged lightning path from a to b.
  function bolt(a, b, rough, n = 9) {
    const pts = [a];
    for (let i = 1; i < n; i++) { const f = i / n; pts.push({ x: lerp(a.x, b.x, f) + rnd(-rough, rough), y: lerp(a.y, b.y, f) + rnd(-rough * .3, rough * .3) }); }
    pts.push(b);
    return pts;
  }
  // The blow landing: a hot core, a soft shockwave and torn streaks of light, no two alike. c = [core, ring, streak].
  // v0.208: was two thin circles with evenly spaced ticks, which read as a clock face.
  const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  function impact(g, t, at, x, y, U, c, size = 1) {
    const p = seg(t, at, at + 560); if (p <= 0 || p >= 1) return;
    const e = easeOut(p), left = 1 - p, A = (a) => c[0].replace("A", String(a));
    g.globalCompositeOperation = "lighter";
    radial(g, x, y, U * .5 * size * (.4 + .6 * e), [[0, `rgba(255,255,255,${left})`], [.35, A(.85 * left)], [1, A(0)]]);
    // the shockwave: bright at its front, trailing off behind it
    radial(g, x, y, U * .85 * size * e, [[0, A(0)], [.62, A(0)], [.86, A(.4 * left ** 3)], [.96, `rgba(255,255,255,${.38 * left ** 3})`], [1, A(0)]]);
    // streaks: long and short, thick and thin, pointed at both ends
    g.fillStyle = c[2];
    for (let i = 0; i < 30; i++) {
      const h = hash(at + i * 3.3), h2 = hash(at * 1.7 + i * 7.9), a = (i + h * .9) * TAU / 30, far = .35 + .65 * h2;
      const r0 = U * size * far * (.1 + .52 * e), len = U * size * (.08 + .34 * h * far) * left * left, w = U * size * (.0025 + .0055 * h2) * left, ca = Math.cos(a), sa = Math.sin(a);
      const P = (d, o) => [x + ca * d - sa * o, y + sa * d + ca * o];
      g.globalAlpha = left * left * (.5 + .5 * h); g.beginPath(); g.moveTo(...P(r0, 0)); g.lineTo(...P(r0 + len * .35, w)); g.lineTo(...P(r0 + len, 0)); g.lineTo(...P(r0 + len * .35, -w)); g.closePath(); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  // A whole-screen flash for a beat.
  function flash(g, t, at, col, a = .45, len = 110) {
    const p = seg(t, at, at + len); if (p <= 0 || p >= 1) return;
    g.fillStyle = col; g.globalAlpha = a * (1 - p); g.fillRect(0, 0, innerWidth, innerHeight); g.globalAlpha = 1;
  }
  // Power gathering at a point: motes spiral in and a glow swells, from t0 to t1.
  function charge(g, t, x, y, U, col, t0, t1, size = 1) {
    const p = seg(t, t0, t1), out = 1 - seg(t, t1, t1 + 120); if (p <= 0 || out <= 0) return;
    g.globalCompositeOperation = "lighter";
    radial(g, x, y, U * .2 * size * p * out, [[0, `rgba(255,255,255,${.9 * out})`], [.4, col.replace("A", String(.7 * out))], [1, col.replace("A", "0")]]);
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16 + t / 180, r = U * .45 * size * (1 - p) + U * .03;
      g.fillStyle = col.replace("A", String(.9 * p * out));
      g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 3.5 * size, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }
  // A blade trail along a circle: from fraction tail to head of the arc a0→a1.
  function slashArc(g, cx, cy, R, a0, a1, head, tail, fade, w, rgb) {
    if (head <= tail || fade <= 0) return;
    const at = (f) => a0 + (a1 - a0) * f, ccw = a1 < a0, steps = 40;
    g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    for (let i = 0; i < steps; i++) {
      const f0 = lerp(tail, head, i / steps), f1 = lerp(tail, head, (i + 1) / steps), q = i / steps;
      g.strokeStyle = `rgba(${rgb},${fade * (.15 + .85 * q)})`; g.lineWidth = 4 + q * w;
      g.beginPath(); g.arc(cx, cy, R, at(f0), at(f1), ccw); g.stroke();
    }
    g.strokeStyle = `rgba(255,255,255,${fade})`; g.lineWidth = Math.max(3, w * .25);
    g.beginPath(); g.arc(cx, cy, R, at(lerp(tail, head, .3)), at(head), ccw); g.stroke();
    g.globalCompositeOperation = "source-over";
  }

  // ---- the moves. Each gets (layer, S, T, U, dir, k), U the panel height, dir ±1 toward T ----------
  // hits: [ms, power] for each blow (screen shake); the first is when the damage shows.
  const GOLD = ["rgba(255,214,110,A)", "#ffd75a", "#fff2c0"];
  // A value moving through key frames [ms, value, ease].
  function keyed(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const f = seg(t, keys[i - 1][0], keys[i][0]); return lerp(keys[i - 1][1], keys[i][1], keys[i][2] ? keys[i][2](f) : f); }
    return keys[keys.length - 1][1];
  }
  const MOVES = {
    // Darius: gold gathers on the blade, then two great arcs cut an X through the target.
    humanum_darius: { hits: [[300, 1.3], [470, 1]], play(layer, S, T, U, dir, k) {
      const tip = { x: S.x + dir * U * .15, y: S.y - U * .4 };
      // two cuts forming an X through the target: each arc's centre sits off below the target so the
      // blade sweeps through it.
      const R = U * .85, mir = (a) => (dir > 0 ? a : Math.PI - a);
      const c1 = { x: T.x - dir * R * .7, y: T.y + R * .7 }, c2 = { x: T.x + dir * R * .7, y: T.y + R * .7 };
      const A = [mir(-1.95), mir(.3)], B = [mir(-1.2), mir(-3.45)];
      const cx = c1.x, cy = c1.y;
      const sparks = [];
      for (let i = 0; i < 30; i++) { const f = i / 30, a = A[0] + (A[1] - A[0]) * f; sparks.push(...burstOf(2, { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, at: 180 + f * 120, angle: a + (dir > 0 ? 1 : -1) * Math.PI / 2, spread: .5, speed: [120, 380], life: [350, 750], size: [2, 4.5], col: ["#fff6c8", "#ffd75a", "#f0a830"] })); }
      const burst = burstOf(70, { x: T.x, y: T.y, at: 300, speed: [200, 640], life: [300, 700], size: [2, 4], col: ["#fff6c8", "#ffd75a", "#ffb030"] });
      run(layer, 1300, k, (g, t) => {
        charge(g, t, tip.x, tip.y, U, "rgba(255,214,110,A)", 0, 180);
        slashArc(g, cx, cy, R, A[0], A[1], easeOut(seg(t, 170, 300)), easeIn(seg(t, 330, 720)), 1 - seg(t, 560, 900), U * .16, "255,215,100");
        slashArc(g, c2.x, c2.y, R, B[0], B[1], easeOut(seg(t, 360, 470)), easeIn(seg(t, 500, 860)), 1 - seg(t, 700, 1050), U * .12, "255,235,170");
        impact(g, t, 300, T.x, T.y, U, GOLD, 1.2);
        impact(g, t, 470, T.x, T.y, U, GOLD, .8);
        flash(g, t, 300, "#fff3c8", .35);
        // light rays from the wound
        const r = seg(t, 320, 1100);
        if (r > 0 && r < 1) { g.globalCompositeOperation = "lighter"; for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + .3; g.strokeStyle = `rgba(255,225,140,${.5 * (1 - r)})`; g.lineWidth = 10; g.beginPath(); g.moveTo(T.x, T.y); g.lineTo(T.x + Math.cos(a) * U * (.3 + .8 * easeOut(r)), T.y + Math.sin(a) * U * (.3 + .8 * easeOut(r))); g.stroke(); } g.globalCompositeOperation = "source-over"; }
        g.globalCompositeOperation = "lighter"; drawParts(g, t, sparks, { gravity: 700, shrink: true }); drawParts(g, t, burst, { gravity: 400, shape: "streak", drag: 2 }); g.globalCompositeOperation = "source-over";
      });
    } },

    // Seraphine: her staff gathers light, a beam lances out, and a pillar of judgement falls on the target.
    // v0.185.4 "holy chant then beam": she chants first: a halo of light crowns her, golden runes circle and rise,
    // and light gathers in her raised staff; then the beam comes down.
    humanum_seraphine: { hits: [[420, 1.1], [560, 1.3]], lead: 760, leadIn(layer, S, T, U, dir, k, lead) {
      const hx = S.x, hy = S.y - U * .42;
      const motes = burstOf(70, { x: S.x, y: S.y + U * .3, jitter: U * .3, at: 0, stagger: lead, angle: -Math.PI / 2, spread: .3, speed: [60, 160], life: [600, 1000], size: [1.5, 3.5], col: ["#fff6d0", "#ffe9a0", "#ffffff"] });
      const runes = Array.from({ length: 10 }, (_, i) => ({ a: i * TAU / 10, kind: i % 3 }));
      run(layer, lead + 260, k, (g, t) => {
        const on = easeOut(seg(t, 0, 300)), off = 1 - seg(t, lead, lead + 240), a = on * off; if (a <= 0) return;
        g.globalCompositeOperation = "lighter";
        // soft rays from above her
        for (let i = 0; i < 7; i++) { const x = S.x + (i - 3) * U * .07; g.globalAlpha = .12 * a * (.6 + .4 * Math.sin(t / 120 + i)); g.fillStyle = "#fff2c0"; g.beginPath(); g.moveTo(x - U * .02, 0); g.lineTo(x + U * .02, 0); g.lineTo(x + U * .09, S.y + U * .5); g.lineTo(x - U * .09, S.y + U * .5); g.closePath(); g.fill(); }
        g.globalAlpha = 1;
        // the halo, pulsing with the chant
        const pulse = 1 + .05 * Math.sin(t / 70);
        radial(g, hx, hy, U * .3 * on * pulse, [[0, `rgba(255,250,220,${.5 * a})`], [.5, `rgba(255,230,150,${.25 * a})`], [1, "rgba(255,220,130,0)"]]);
        g.save(); g.translate(hx, hy); g.scale(1, .32);
        ring(g, 0, 0, U * .22 * on * pulse, 6, "#fff2c0", .9 * a); ring(g, 0, 0, U * .27 * on, 2, "#ffffff", .6 * a);
        g.restore();
        // golden runes circling her and rising
        for (const r of runes) {
          const ang = r.a + t / 400, rr = U * .32, x = S.x + Math.cos(ang) * rr, y = S.y + U * .1 - seg(t, 0, lead) * U * .25 + Math.sin(ang) * rr * .3;
          g.save(); g.translate(x, y); g.globalAlpha = a * (.55 + .45 * Math.sin(ang)); g.strokeStyle = "#ffe9a0"; g.lineWidth = 3; glow(g, "#ffd870", 12); g.beginPath();
          const z = U * .035;
          if (r.kind === 0) { g.moveTo(0, -z); g.lineTo(0, z); g.moveTo(-z * .7, -z * .2); g.lineTo(z * .7, -z * .2); }
          else if (r.kind === 1) { g.arc(0, 0, z * .7, 0, TAU); g.moveTo(0, -z); g.lineTo(0, z); }
          else { g.moveTo(-z, z); g.lineTo(0, -z); g.lineTo(z, z); }
          g.stroke(); g.restore(); g.shadowBlur = 0;
        }
        g.globalAlpha = 1;
        drawParts(g, t, motes, { gravity: -30, shrink: true });
        // light gathers at the end of the chant
        charge(g, t, hx, hy + U * .1, U, "rgba(255,236,160,A)", lead - 360, lead - 40, 1.2);
        g.globalCompositeOperation = "source-over";
      });
    }, play(layer, S, T, U, dir, k) {
      const O = { x: S.x + dir * U * .2, y: S.y - U * .45 };
      const motes = burstOf(60, { x: T.x, y: T.y, at: 560, speed: [80, 320], life: [500, 1100], size: [1.5, 3.5], col: ["#fffbe6", "#fff0b0", "#ffe08a"], stagger: 300 });
      run(layer, 1500, k, (g, t) => {
        charge(g, t, O.x, O.y, U, "rgba(255,236,160,A)", 0, 330, 1.3);
        g.globalCompositeOperation = "lighter";
        // beam
        const shoot = easeIn(seg(t, 320, 420)), hold = 1 - seg(t, 650, 950);
        if (shoot > 0 && hold > 0) {
          const ex = lerp(O.x, T.x, shoot), ey = lerp(O.y, T.y, shoot), w = U * (.09 + .03 * Math.sin(t / 25)) * hold;
          g.lineCap = "round";
          g.strokeStyle = `rgba(255,220,130,${.45 * hold})`; g.lineWidth = w * 3; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,250,220,${.8 * hold})`; g.lineWidth = w * 1.2; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${hold})`; g.lineWidth = w * .4; g.beginPath(); g.moveTo(O.x, O.y); g.lineTo(ex, ey); g.stroke();
        }
        // pillar of light from the heavens
        const pl = seg(t, 520, 1300);
        if (pl > 0 && pl < 1) {
          const drop = easeIn(seg(t, 520, 570)), w = U * .42 * (1 - pl * .5), a = 1 - pl;
          const gr = g.createLinearGradient(T.x - w, 0, T.x + w, 0);
          gr.addColorStop(0, "rgba(255,230,150,0)"); gr.addColorStop(.5, `rgba(255,250,225,${.9 * a})`); gr.addColorStop(1, "rgba(255,230,150,0)");
          g.fillStyle = gr; g.fillRect(T.x - w, 0, w * 2, (T.y + U * .5) * drop);
          for (let i = 0; i < 3; i++) { const yy = T.y + U * .45 - ((t - 520) / 3 + i * U * .25) % (U * .9); g.save(); g.translate(T.x, yy); g.scale(1, .28); ring(g, 0, 0, U * .32, 6, "#fff3c0", .7 * a); g.restore(); }
        }
        g.globalCompositeOperation = "source-over";
        impact(g, t, 420, T.x, T.y, U, ["rgba(255,236,160,A)", "#fff0b0", "#fffbe6"], .8);
        impact(g, t, 560, T.x, T.y, U, ["rgba(255,236,160,A)", "#fff0b0", "#fffbe6"], 1.3);
        flash(g, t, 560, "#fffbe6", .5, 150);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, motes, { gravity: -90, shrink: true }); g.globalCompositeOperation = "source-over";
      });
    } },

    // Thalassa: a wall of water rises and rolls with her trident; it drives into the target and crashes.
    nereid_leader: { hits: [[320, 1.6]], play(layer, S, T, U, dir, k) {
      const start = { x: S.x + dir * U * .25, y: T.y }, stop = { x: T.x - dir * U * .1, y: T.y };
      const spray = burstOf(150, { x: stop.x, y: stop.y, at: 320, angle: -Math.PI / 2 + dir * .5, spread: 1.6, speed: [200, 720], life: [500, 1100], size: [2, 6], col: ["#e8fbff", "#9fe6ff", "#49b8de", "#ffffff"] });
      run(layer, 1350, k, (g, t) => {
        charge(g, t, start.x, start.y, U, "rgba(127,227,255,A)", 0, 120);
        const go = easeIn(seg(t, 100, 320)), back = easeOut(seg(t, 620, 900)), fade = 1 - seg(t, 700, 950);
        const hx = lerp(lerp(start.x, stop.x, go), start.x, back), hy = start.y, L = U * 1.2;
        // the wave rolling behind the thrust
        const wv = seg(t, 60, 420), wf = 1 - seg(t, 380, 700);
        if (wv > 0 && wf > 0) {
          const crest = lerp(start.x, stop.x, easeIn(wv)), base = hy + U * .5, H = U * (.5 + .45 * wv);
          const gr = g.createLinearGradient(0, base - H, 0, base);
          gr.addColorStop(0, `rgba(235,252,255,${wf})`); gr.addColorStop(.3, `rgba(90,190,230,${.9 * wf})`); gr.addColorStop(1, `rgba(20,80,130,${.8 * wf})`);
          g.fillStyle = gr; g.beginPath(); g.moveTo(crest - dir * U * 1.3, base);
          g.quadraticCurveTo(crest - dir * U * .6, base - H * .9, crest - dir * U * .05, base - H);
          g.quadraticCurveTo(crest + dir * U * .15, base - H * .95, crest + dir * U * .05, base - H * .7);
          g.quadraticCurveTo(crest - dir * U * .1, base - H * .55, crest + dir * U * .1, base); g.closePath(); g.fill();
          g.strokeStyle = `rgba(255,255,255,${.8 * wf})`; g.lineWidth = 4; g.beginPath(); g.moveTo(crest - dir * U * .6, base - H * .9); g.quadraticCurveTo(crest - dir * U * .2, base - H * 1.02, crest + dir * U * .05, base - H * .7); g.stroke();
        }
        if (fade > 0 && go > 0) {
          // a great golden trident: heavy shaft, crossguard, three broad barbed tines
          const tl = U * .34, sp = U * .15, back = hx - dir * tl;
          g.save(); g.globalAlpha = fade; g.lineCap = "round"; g.lineJoin = "round";
          g.globalCompositeOperation = "lighter";
          g.strokeStyle = "rgba(127,227,255,.45)"; g.lineWidth = U * .16; g.beginPath(); g.moveTo(hx - dir * L * 1.2, hy + 10); g.lineTo(hx, hy); g.stroke();
          g.globalCompositeOperation = "source-over";
          glow(g, "#7fe3ff", 30);
          const shaft = g.createLinearGradient(0, hy - 10, 0, hy + 10); shaft.addColorStop(0, "#fff2b0"); shaft.addColorStop(.5, "#d9a73a"); shaft.addColorStop(1, "#7a5418");
          g.strokeStyle = shaft; g.lineWidth = U * .045; g.beginPath(); g.moveTo(hx - dir * L * 1.25, hy); g.lineTo(back, hy); g.stroke();
          // crossguard
          g.strokeStyle = "#e8b84a"; g.lineWidth = U * .04; g.beginPath(); g.moveTo(back, hy - sp * 1.15); g.quadraticCurveTo(back - dir * U * .07, hy, back, hy + sp * 1.15); g.stroke();
          g.fillStyle = "#2aa3c4"; g.beginPath(); g.arc(back - dir * U * .03, hy, U * .028, 0, TAU); g.fill();
          for (const off of [-1, 0, 1]) {
            const y = hy + off * sp, tipx = hx + dir * (off ? -U * .04 : U * .04), len = off ? tl * .85 : tl;
            g.strokeStyle = "#f0c860"; g.lineWidth = U * .03; g.beginPath(); g.moveTo(back, y); g.lineTo(tipx - dir * U * .08, y); g.stroke();
            g.fillStyle = "#fff4c8"; g.beginPath(); g.moveTo(tipx + dir * U * .06, y); g.lineTo(tipx - dir * U * .1, y - U * .045); g.lineTo(tipx - dir * U * .07, y); g.lineTo(tipx - dir * U * .1, y + U * .045); g.closePath(); g.fill();
            g.fillStyle = "#e8b84a"; g.beginPath(); g.moveTo(tipx - dir * U * .1, y - off * U * .01); g.lineTo(tipx - dir * U * .16, y + (off || 1) * U * .05); g.lineTo(tipx - dir * U * .13, y); g.fill();
            void len;
          }
          g.restore(); g.shadowBlur = 0;
          // streaming water and a bow-wave off the tines
          g.globalCompositeOperation = "lighter";
          for (let i = 0; i < 6; i++) { const yy = hy + (i - 2.5) * U * .07, ln = U * (.4 + .1 * Math.sin(t / 50 + i)); g.strokeStyle = `rgba(200,245,255,${.5 * fade})`; g.lineWidth = 3; g.beginPath(); g.moveTo(hx - dir * U * .1, yy); g.quadraticCurveTo(hx - dir * ln * .6, yy + (i - 2.5) * 6, hx - dir * ln, yy + (i - 2.5) * 14); g.stroke(); }
          g.globalCompositeOperation = "source-over";
        }
        impact(g, t, 320, stop.x, stop.y, U, ["rgba(140,230,255,A)", "#bff0ff", "#e8fbff"], 1.3);
        const r = seg(t, 320, 1100);
        if (r > 0 && r < 1) for (let i = 0; i < 3; i++) { g.save(); g.translate(stop.x, T.y + U * .45); g.scale(1, .25); ring(g, 0, 0, U * (.3 + i * .25) * easeOut(r), 5, "#bff0ff", (1 - r) * .8); g.restore(); }
        drawParts(g, t, spray, { gravity: 1100, shape: "drop" });
      });
    } },

    // Ondine: three crescent blades of water, one after another, cut the target to ribbons.
    nereid_ondine: { hits: [[300, .9], [410, .9], [540, 1.3]], play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .3, y: S.y - U * .05 };
      const blades = [[100, -.55], [210, .55], [330, 0]].map(([at, tilt]) => ({ at, tilt, hit: at + 200 + (at === 330 ? 10 : 0) }));
      const drops = [];
      for (const b of blades) drops.push(...burstOf(45, { x: T.x, y: T.y, jitter: U * .15, at: b.hit, angle: -Math.PI / 2, spread: 1.8, speed: [100, 420], life: [400, 900], size: [2, 5], col: ["#e8fbff", "#5fd0e6", "#2aa3c4"] }));
      run(layer, 1400, k, (g, t) => {
        charge(g, t, from.x, from.y, U, "rgba(95,208,230,A)", 0, 100);
        for (const b of blades) {
          const fly = seg(t, b.at, b.hit);
          if (fly > 0 && fly < 1) {
            const x = lerp(from.x, T.x, easeIn(fly)), y = lerp(from.y, T.y, fly) - Math.sin(fly * Math.PI) * U * .12 * (b.tilt || 1);
            g.save(); g.translate(x, y); g.rotate((dir > 0 ? 0 : Math.PI) + b.tilt + fly * 6);
            glow(g, "#5fd0e6", 26); const s = U * .36;
            g.fillStyle = "rgba(230,252,255,.95)"; g.beginPath(); g.arc(0, 0, s, -1.3, 1.3); g.arc(-s * .35, 0, s * .92, 1.25, -1.25, true); g.closePath(); g.fill();
            g.fillStyle = "rgba(95,208,230,.7)"; g.beginPath(); g.arc(-s * .1, 0, s, -1.25, 1.25); g.arc(-s * .45, 0, s * .92, 1.2, -1.2, true); g.closePath(); g.fill();
            g.restore(); g.shadowBlur = 0;
          }
          // the cut it leaves across the target
          const cut = easeOut(seg(t, b.hit - 20, b.hit + 70)), cf = 1 - seg(t, b.hit + 120, b.hit + 520);
          if (cut > 0 && cf > 0) {
            const a = (b.tilt ? b.tilt * 1.4 : 0) + Math.PI * .5 * (b.tilt ? 1 : 0) + (b.tilt ? 0 : .15), L = U * .62;
            const x0 = T.x - Math.cos(a) * L, y0 = T.y - Math.sin(a) * L, ex = lerp(x0, T.x + Math.cos(a) * L, cut), ey = lerp(y0, T.y + Math.sin(a) * L, cut);
            g.lineCap = "round"; glow(g, "#5fd0e6", 20); g.globalCompositeOperation = "lighter";
            g.strokeStyle = `rgba(95,208,230,${.8 * cf})`; g.lineWidth = 26 * cf; g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke();
            g.strokeStyle = `rgba(255,255,255,${cf})`; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke();
            g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
          }
          impact(g, t, b.hit, T.x, T.y, U, ["rgba(120,220,240,A)", "#9fe6ff", "#e8fbff"], b.tilt ? .7 : 1.2);
        }
        drawParts(g, t, drops, { gravity: 800, shape: "drop" });
      });
    } },

    // Nyx'a (v0.185.1, "more oomph, the arrow sticks in the portrait, then poison"): she draws the bow back
    // as power gathers, looses a heavy arrow that lands with a thunk and sticks quivering in the target's
    // portrait, then the poison takes hold: green veins creep out from the wound, the painted poison
    // blooms from it, bubbles boil up and venom drips off the shaft, with a second sting as it bites.
    elphin_nyxa: { hits: [[330, 1.6], [760, .9, "poison"], [1120, .55, "poison"]], play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .3, y: S.y - U * .07 }; // her bow hand in the painting
      const hitP = { x: T.x - dir * U * .06, y: T.y - U * .08 };
      const ang = Math.atan2(hitP.y - from.y, hitP.x - from.x), ca = Math.cos(ang), sa = Math.sin(ang);
      const L = U * .62, sink = U * .07; // shaft length, how deep the head goes in
      const bloom = sprites.elphin_nyxa?.ready ? sprites.elphin_nyxa.cv : null;
      const splinters = burstOf(46, { x: hitP.x, y: hitP.y, at: 330, angle: ang + Math.PI, spread: 1.1, speed: [260, 760], life: [220, 520], size: [2, 4], col: ["#fff", "#e6d3ff", "#d7c49a"] });
      const splat = burstOf(50, { x: hitP.x, y: hitP.y, at: 340, speed: [120, 420], life: [300, 700], size: [3, 7], col: ["#b86bff", "#7a2bd6", "#7dff6a"] });
      const bubbles = burstOf(110, { x: hitP.x, y: hitP.y, jitter: U * .2, at: 700, stagger: 1000, angle: -Math.PI / 2, spread: .6, speed: [40, 170], life: [450, 900], size: [4, 14], col: ["#b86bff", "#d29bff", "#7dff6a", "#9a4cff"] });
      const drips = burstOf(22, { x: hitP.x - ca * L * .45, y: hitP.y - sa * L * .45 + 4, jitter: U * .1, at: 760, stagger: 900, angle: Math.PI / 2, spread: .15, speed: [10, 40], life: [500, 900], size: [3, 5], col: ["#7dff6a", "#b86bff"] });
      // veins: crooked lines that grow out from the wound
      const veins = Array.from({ length: 9 }, (_, i) => {
        let a = (i / 9) * TAU + rnd(-.3, .3), x = 0, y = 0; const pts = [{ x, y }];
        for (let j = 0; j < 6; j++) { a += rnd(-.6, .6); const r = U * rnd(.04, .07); x += Math.cos(a) * r; y += Math.sin(a) * r * .85; pts.push({ x, y }); }
        return { pts, at: 640 + i * 25, w: rnd(2.5, 5) };
      });
      const ghosts = [0, 1, 2, 3];
      const arrow = (g, x, y, a, alpha, scale = 1) => {
        g.save(); g.translate(x, y); g.rotate(a); g.scale(scale, scale); g.globalAlpha = alpha;
        const im = artOf("elphin_nyxa_arrow");
        if (im) { const w = U * 1.2, h = w * im.height / im.width * 1.35; if (dir < 0) g.scale(1, -1); g.drawImage(im, U * .1 - w, -h * .6, w, h); g.restore(); g.globalAlpha = 1; return; }
        glow(g, "#b86bff", 22);
        g.strokeStyle = "#e2cf9e"; g.lineWidth = 7; g.lineCap = "butt"; g.beginPath(); g.moveTo(-L, 0); g.lineTo(-8, 0); g.stroke();
        g.strokeStyle = "#7a5a2a"; g.lineWidth = 2; g.beginPath(); g.moveTo(-L, 2); g.lineTo(-8, 2); g.stroke();
        g.fillStyle = "#efe4ff"; g.beginPath(); g.moveTo(26, 0); g.lineTo(-12, -16); g.lineTo(-5, 0); g.lineTo(-12, 16); g.closePath(); g.fill();
        g.fillStyle = "#b86bff"; g.beginPath(); g.moveTo(18, 0); g.lineTo(-6, -8); g.lineTo(-2, 0); g.lineTo(-6, 8); g.closePath(); g.fill();
        g.fillStyle = "#7dff6a"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-L + 22, 0); g.lineTo(-L - 20, s * 20); g.lineTo(-L - 6, 0); g.closePath(); g.fill(); }
        g.restore(); g.globalAlpha = 1; g.shadowBlur = 0;
      };
      run(layer, 2150, k, (g, t) => {
        // v0.210: her painting draws and looses the bow itself, so nothing is drawn over it until the
        // arrow leaves her hand (the bow of light and the arrow sliding back past her head are gone).
        charge(g, t, from.x, from.y, U, "rgba(184,107,255,A)", 0, 200, .7);
        flash(g, t, 200, "#e6d3ff", .18, 80);
        // the flight: fast and heavy, with afterimages and a torn trail
        const fly = seg(t, 200, 330);
        const tip = (f) => ({ x: lerp(from.x, hitP.x + ca * sink, f), y: lerp(from.y, hitP.y + sa * sink, f) });
        if (fly > 0 && fly < 1) {
          const p = tip(easeIn(fly) * .3 + fly * .7), size = lerp(.5, .8, fly); // as long as the one on her bow, then nearer to us
          g.globalCompositeOperation = "lighter"; g.lineCap = "round";
          g.strokeStyle = "rgba(170,90,255,.5)"; g.lineWidth = 26; g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(p.x, p.y); g.stroke();
          g.strokeStyle = "rgba(125,255,106,.45)"; g.lineWidth = 9; g.stroke();
          g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 3; g.stroke();
          g.globalCompositeOperation = "source-over";
          for (const i of ghosts) { const q = tip(Math.max(0, easeIn(fly) * .3 + fly * .7 - (i + 1) * .07)); arrow(g, q.x, q.y, ang, .18 * (4 - i) / 4, size); }
          arrow(g, p.x, p.y, ang, 1, size);
        }
        // the painted poison blooms out of the wound (the drawn cloud if the painting has not loaded)
        if (bloom && t > 700) {
          const p = seg(t, 700, 980), out = 1 - seg(t, 1450, 2000), w = U * 1.25 * (.3 + .7 * easeOut(p)) * (1 + .06 * Math.sin(t / 70)), h = w * bloom.height / bloom.width;
          if (out > 0) {
            g.save(); g.globalAlpha = .9 * out * seg(t, 700, 780); g.translate(hitP.x, hitP.y); g.drawImage(bloom, -w / 2, -h / 2, w, h);
            for (const ms of [760, 1120]) { const q = seg(t, ms, ms + 180); if (q > 0 && q < 1) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .5 * (1 - q) * out; g.drawImage(bloom, -w / 2, -h / 2, w, h); } }
            g.restore();
          }
        } else if (t > 700) {
          for (let i = 0; i < 20; i++) { const p = seg(t, 700 + i * 12, 1700 + i * 12); if (p <= 0 || p >= 1) continue; const a = i * 2.4, d = U * (.1 + .35 * easeOut(p));
            radial(g, hitP.x + Math.cos(a) * d, hitP.y + Math.sin(a) * d * .8 - p * U * .1, U * (.1 + .12 * p), [[0, `rgba(160,80,240,${.45 * (1 - p)})`], [.6, `rgba(90,200,80,${.2 * (1 - p)})`], [1, "rgba(60,20,120,0)"]]); }
        }
        // stuck: a jolt on impact, then it quivers and stays in the portrait
        if (t >= 330) {
          const age = t - 330, quiver = Math.sin(age / 22) * .13 * Math.exp(-age / 260), push = U * .025 * Math.exp(-age / 60);
          const fade = 1 - seg(t, 1700, 2100);
          const x = hitP.x + ca * (sink + push), y = hitP.y + sa * (sink + push);
          // the wound: dark, then glowing poison
          const tox = seg(t, 600, 900) * fade;
          radial(g, hitP.x, hitP.y, U * (.07 + .09 * tox), [[0, `rgba(20,0,30,${.85 * fade})`], [.5, `rgba(120,40,200,${.55 * tox})`], [1, "rgba(60,20,120,0)"]]);
          // veins of poison spreading out under the skin
          g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
          for (const v of veins) {
            const p = seg(t, v.at, v.at + 380); if (p <= 0) continue;
            const n = Math.max(1, Math.floor(p * (v.pts.length - 1))), a = .85 * fade * (.6 + .4 * Math.sin(t / 90 + v.w));
            g.strokeStyle = `rgba(125,255,106,${a})`; g.lineWidth = v.w; glow(g, "#7dff6a", 10);
            g.beginPath(); g.moveTo(hitP.x, hitP.y); for (let j = 1; j <= n; j++) g.lineTo(hitP.x + v.pts[j].x, hitP.y + v.pts[j].y); g.stroke();
            g.strokeStyle = `rgba(210,155,255,${a * .7})`; g.lineWidth = v.w * .4; g.stroke();
          }
          g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
          if (fade > 0) {
            arrow(g, x, y, ang + quiver, fade, .8);
            // the head is inside: cover it with the wound so the arrow reads as sunk in
            radial(g, hitP.x + ca * sink * .6, hitP.y + sa * sink * .6, U * .05, [[0, `rgba(30,5,45,${.9 * fade})`], [1, "rgba(30,5,45,0)"]]);
          }
        }
        impact(g, t, 330, hitP.x, hitP.y, U, ["rgba(225,200,255,A)", "#ffffff", "#c98bff"], 1.3);
        flash(g, t, 330, "#f0e4ff", .35, 120);
        impact(g, t, 760, hitP.x, hitP.y, U, ["rgba(125,255,106,A)", "#b86bff", "#7dff6a"], .75);
        impact(g, t, 1120, hitP.x, hitP.y, U, ["rgba(184,107,255,A)", "#7dff6a", "#d29bff"], .5);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, splinters, { gravity: 300, shape: "streak" }); g.globalCompositeOperation = "source-over";
        drawParts(g, t, splat, { gravity: 600 });
        drawParts(g, t, drips, { gravity: 700, shape: "drop" });
        drawParts(g, t, bubbles, { gravity: -60, shape: "bubble" });
      });
    } },

    // Oakheart: the ground shakes as roots tear along it to the other portrait, then a forest of
    // thorned vines and one great thorn spear up through the target.
    elphin_oakheart: { hits: [[200, .35], [420, .45], [640, 1.6]], play(layer, S, T, U, dir, k) {
      const gy = S.y + U * .6; // just below the portraits
      const roots = [0, 1, 2, 3].map((i) => ({ off: (i - 1.5) * U * .045, ph: rnd(0, TAU), amp: U * rnd(.02, .05), w: 16 - i * 3 }));
      const spikes = [-.42, -.28, -.14, .14, .28, .42].map((o, i) => ({ x: T.x + o * U, h: U * rnd(.55, .85), w: U * rnd(.05, .08), at: 620 + Math.abs(o) * 200 + i * 8, lean: o * .5 }));
      spikes.push({ x: T.x, h: U * 1.25, w: U * .13, at: 620, lean: 0 });
      const leaves = burstOf(60, { x: T.x, y: T.y + U * .1, jitter: U * .3, at: 660, angle: -Math.PI / 2, spread: 1.3, speed: [120, 380], life: [600, 1200], size: [3, 7], col: ["#8fe070", "#4e8a3c", "#b6ef7a"] });
      const dirt = burstOf(60, { x: T.x, y: gy, jitter: U * .3, at: 620, angle: -Math.PI / 2, spread: 1, speed: [150, 480], life: [400, 900], size: [2.5, 6], col: ["#6a4a2a", "#8a6a3a", "#4a3320"] });
      const x0 = S.x + dir * U * .1;
      run(layer, 1750, k, (g, t) => {
        const grow = easeOut(seg(t, 40, 640)), fade = 1 - seg(t, 1350, 1750);
        g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = fade;
        for (const r of roots) {
          const xe = lerp(x0, T.x, grow);
          g.strokeStyle = "#3a2616"; g.lineWidth = r.w + 5; g.beginPath();
          for (let x = x0; dir > 0 ? x <= xe : x >= xe; x += dir * 6) { const y = gy + r.off + Math.sin((x - x0) / (U * .12) + r.ph) * r.amp; x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); }
          g.stroke(); g.strokeStyle = "#8a6a3a"; g.lineWidth = r.w * .4; g.stroke();
          for (let x = x0 + dir * U * .2; dir > 0 ? x < xe : x > xe; x += dir * U * .22) {
            const y = gy + r.off + Math.sin((x - x0) / (U * .12) + r.ph) * r.amp;
            g.strokeStyle = "#5a4028"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dir * U * .08, y - U * .09); g.stroke();
          }
        }
        if (grow < 1 && grow > 0) { const hx = lerp(x0, T.x, grow); radial(g, hx, gy, U * .16, [[0, "rgba(160,240,120,.85)"], [1, "rgba(143,224,112,0)"]]); }
        // the ground bulges and cracks under the target just before
        const swell = seg(t, 520, 620) * (1 - seg(t, 640, 700));
        if (swell > 0) radial(g, T.x, gy, U * .5, [[0, `rgba(170,250,120,${.7 * swell})`], [1, "rgba(90,160,60,0)"]]);
        for (const s of spikes) {
          const up = easeOut(seg(t, s.at, s.at + 120)) * (1 - easeIn(seg(t, 1250, 1600)));
          if (up <= 0) continue;
          const top = gy - s.h * up, tx = s.x + s.lean * s.h * up;
          const gr = g.createLinearGradient(0, gy, 0, top); gr.addColorStop(0, "#2d1e10"); gr.addColorStop(.45, "#4e8a3c"); gr.addColorStop(1, "#c6f78a");
          g.fillStyle = gr; glow(g, "rgba(143,224,112,.9)", 16);
          g.beginPath(); g.moveTo(s.x - s.w, gy); g.quadraticCurveTo(s.x - s.w * .2 + s.lean * s.h * .3, gy - s.h * up * .6, tx, top); g.quadraticCurveTo(s.x + s.w * .2 + s.lean * s.h * .3, gy - s.h * up * .6, s.x + s.w, gy); g.closePath(); g.fill();
          g.shadowBlur = 0; g.fillStyle = "#d8f5b0";
          for (let j = 1; j < 6; j++) { const f = j / 6, yy = gy - s.h * up * f, xx = lerp(s.x, tx, f), ww = s.w * (1 - f); g.beginPath(); g.moveTo(xx + ww * .6, yy); g.lineTo(xx + ww * .6 + s.w * .55, yy - s.w * .5); g.lineTo(xx + ww * .6, yy - s.w * .3); g.fill(); g.beginPath(); g.moveTo(xx - ww * .6, yy - s.w * .4); g.lineTo(xx - ww * .6 - s.w * .55, yy - s.w * .9); g.lineTo(xx - ww * .6, yy - s.w * .7); g.fill(); }
        }
        g.globalAlpha = 1;
        impact(g, t, 640, T.x, T.y, U, ["rgba(150,230,110,A)", "#b6ef7a", "#e6ffc0"], 1.2);
        drawParts(g, t, dirt, { gravity: 1100 });
        drawParts(g, t, leaves, { gravity: 140, shape: "leaf" });
      });
    } },

    // Zephyra: "a thousand cuts". A gale wraps the target and blades of wind slash it over and
    // over, ending in one great cross-cut.
    sylph_zephyra: { hits: [[230, .5], [480, .6], [720, .6], [960, 1.5]], play(layer, S, T, U, dir, k) {
      const cuts = Array.from({ length: 32 }, (_, i) => { const a = rnd(0, Math.PI), Lc = U * rnd(.6, 1.05), cx = T.x + rnd(-.15, .15) * U, cy = T.y + rnd(-.2, .2) * U;
        return { at: 200 + i * 22, x0: cx - Math.cos(a) * Lc / 2, y0: cy - Math.sin(a) * Lc / 2, x1: cx + Math.cos(a) * Lc / 2, y1: cy + Math.sin(a) * Lc / 2, w: rnd(6, 14) }; });
      for (const [i, a] of [[0, .75], [1, -.75]].map(([i, a]) => [i, a])) { const Lc = U * 1.5; cuts.push({ at: 900 + i * 50, x0: T.x - Math.cos(a) * Lc / 2, y0: T.y - Math.sin(a) * Lc / 2, x1: T.x + Math.cos(a) * Lc / 2, y1: T.y + Math.sin(a) * Lc / 2, w: 30, big: true }); }
      const feathers = burstOf(50, { x: T.x, y: T.y, jitter: U * .3, at: 220, stagger: 900, speed: [60, 240], life: [500, 900], size: [3, 6], col: ["#f4efff", "#c9b4ff"] });
      run(layer, 1600, k, (g, t) => {
        charge(g, t, S.x + dir * U * .2, S.y - U * .1, U, "rgba(220,205,255,A)", 0, 200);
        // the gale wrapped round the target
        const v = seg(t, 120, 260) * (1 - seg(t, 1000, 1300));
        if (v > 0) {
          g.lineCap = "round";
          for (let i = 0; i < 9; i++) { const r = U * (.25 + i * .06), a0 = t / (110 + i * 12) + i; g.strokeStyle = `rgba(236,228,255,${.4 * v})`; g.lineWidth = 3; g.beginPath(); g.ellipse(T.x, T.y, r, r * .45, -.2, a0, a0 + 2.2); g.stroke(); }
          // wind rushing in from Zephyra
          for (let i = 0; i < 6; i++) { const y = T.y + (i - 2.5) * U * .1, p = ((t / 300) + i * .17) % 1, x0 = lerp(S.x, T.x, p * .8), x1 = lerp(S.x, T.x, Math.min(1, p * .8 + .25)); g.strokeStyle = `rgba(236,228,255,${.35 * v})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y - U * .05, x1, y); g.stroke(); }
        }
        g.globalCompositeOperation = "lighter";
        for (const c of cuts) {
          const d = easeOut(seg(t, c.at, c.at + (c.big ? 90 : 50))), f = 1 - seg(t, c.at + 70, c.at + (c.big ? 600 : 300));
          if (d <= 0 || f <= 0) continue;
          const ex = lerp(c.x0, c.x1, d), ey = lerp(c.y0, c.y1, d), mx = (c.x0 + ex) / 2 - (ey - c.y0) * .12, my = (c.y0 + ey) / 2 + (ex - c.x0) * .12;
          glow(g, "#c9a8ff", c.big ? 30 : 14);
          g.strokeStyle = `rgba(201,168,255,${.75 * f})`; g.lineWidth = c.w * f; g.beginPath(); g.moveTo(c.x0, c.y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${f})`; g.lineWidth = c.big ? 7 : 3; g.beginPath(); g.moveTo(c.x0, c.y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
          g.shadowBlur = 0;
        }
        g.globalCompositeOperation = "source-over";
        impact(g, t, 960, T.x, T.y, U, ["rgba(220,205,255,A)", "#e6dcff", "#ffffff"], 1.4);
        flash(g, t, 960, "#f2ecff", .45);
        drawParts(g, t, feathers, { gravity: 80, shape: "leaf" });
      });
    } },

    // Voltaris: his staff crackles, the sky goes black, and lightning hammers the target again and again.
    sylph_voltaris: { hits: [[320, 1.4], [400, .7], [480, .7], [600, .9], [760, 1.1]], play(layer, S, T, U, dir, k) {
      const tip = { x: S.x + dir * U * .18, y: S.y - U * .45 };
      const strikes = [320, 400, 480, 600, 760].map((at, i) => ({ at, big: i === 0 || i === 4, pts: bolt({ x: T.x + rnd(-.25, .25) * U, y: -20 }, { x: T.x + rnd(-.06, .06) * U, y: T.y }, U * .16, 14),
        br: [0, 1, 2].map(() => { const y0 = T.y * rnd(.25, .7); return bolt({ x: T.x + rnd(-.1, .1) * U, y: y0 }, { x: T.x + rnd(-.5, .5) * U, y: y0 + U * rnd(.2, .45) }, U * .07, 6); }) }));
      const sparks = burstOf(90, { x: T.x, y: T.y, at: 320, stagger: 450, speed: [160, 560], life: [250, 600], size: [1.5, 3.5], col: ["#ffffff", "#e2d4ff", "#a98cff"] });
      run(layer, 1350, k, (g, t) => {
        const c = seg(t, 0, 280) * (1 - seg(t, 900, 1300));
        g.fillStyle = `rgba(10,8,25,${.55 * c})`; g.fillRect(0, 0, innerWidth, innerHeight);
        radial(g, T.x, 0, U * 1.2, [[0, `rgba(40,30,70,${.8 * c})`], [1, "rgba(20,16,40,0)"]]);
        charge(g, t, tip.x, tip.y, U, "rgba(200,180,255,A)", 0, 320, 1.2);
        if (t < 340) { g.strokeStyle = `rgba(226,212,255,${.9 * seg(t, 0, 150)})`; g.lineWidth = 2.5; glow(g, "#c9a8ff", 12); for (let i = 0; i < 4; i++) { poly(g, bolt(tip, { x: tip.x + rnd(-1, 1) * U * .18, y: tip.y + rnd(-1, 1) * U * .18 }, 10, 4)); g.stroke(); } g.shadowBlur = 0; }
        for (const s of strikes) {
          const f = 1 - seg(t, s.at, s.at + (s.big ? 220 : 150));
          if (t < s.at || f <= 0) continue;
          g.lineJoin = "miter"; glow(g, "#a98cff", 34);
          g.strokeStyle = `rgba(190,160,255,${.8 * f})`; g.lineWidth = s.big ? 26 : 16; poly(g, s.pts); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${f})`; g.lineWidth = s.big ? 8 : 5; poly(g, s.pts); g.stroke();
          g.lineWidth = 2.5; for (const b of s.br) { poly(g, b); g.stroke(); } g.shadowBlur = 0;
          flash(g, t, s.at, "#ebe1ff", s.big ? .6 : .3, 80);
        }
        // scorch and crawling arcs on the target
        const sc = seg(t, 320, 1200);
        if (sc > 0 && sc < 1) {
          g.save(); g.translate(T.x, T.y + U * .45); g.scale(1, .3); radial(g, 0, 0, U * .5, [[0, `rgba(30,20,50,${.6 * (1 - sc)})`], [1, "rgba(30,20,50,0)"]]); g.restore();
          g.strokeStyle = `rgba(226,212,255,${.8 * (1 - sc)})`; g.lineWidth = 2; glow(g, "#c9a8ff", 10);
          for (let i = 0; i < 3; i++) { const a = rnd(0, TAU), b = a + rnd(1, 2.5); poly(g, bolt({ x: T.x + Math.cos(a) * U * .25, y: T.y + Math.sin(a) * U * .3 }, { x: T.x + Math.cos(b) * U * .25, y: T.y + Math.sin(b) * U * .3 }, 12, 5)); g.stroke(); }
          g.shadowBlur = 0;
        }
        impact(g, t, 320, T.x, T.y, U, ["rgba(200,180,255,A)", "#c9b4ff", "#ffffff"], 1.3);
        impact(g, t, 760, T.x, T.y, U, ["rgba(200,180,255,A)", "#c9b4ff", "#ffffff"], 1.1);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, sparks, { gravity: 800, shape: "streak", drag: 1.5 }); g.globalCompositeOperation = "source-over";
      });
    } },

    // Malgrith: a tide of hellfire creeps from him to the target, swirls in, and explodes in a fireball.
    daemon_malgrith: { hits: [[200, .3], [420, .4], [640, 1.8]], play(layer, S, T, U, dir, k) {
      const tongues = [];
      for (let i = 0; i < 220; i++) { const f = Math.random(); tongues.push({ f, at: f * 560, y: T.y + rnd(-.42, .45) * U, life: rnd(300, 600), h: U * rnd(.12, .32) }); }
      const swirl = Array.from({ length: 60 }, () => ({ a: rnd(0, TAU), r: U * rnd(.4, .8), at: rnd(500, 640) }));
      const embers = burstOf(170, { x: T.x, y: T.y, at: 640, speed: [200, 900], life: [500, 1200], size: [2, 6], col: ["#fff1c0", "#ffb040", "#ff6a2a", "#ff3a10"] });
      run(layer, 1750, k, (g, t) => {
        g.globalCompositeOperation = "lighter";
        const front = easeIn(seg(t, 0, 600)), fx = lerp(S.x + dir * U * .2, T.x, front);
        if (t < 660) radial(g, fx, T.y, U * .45, [[0, "rgba(255,200,90,.6)"], [1, "rgba(255,80,20,0)"]]);
        for (const q of tongues) {
          const age = t - q.at; if (age < 0 || age > q.life) continue;
          const a = 1 - age / q.life, x = lerp(S.x + dir * U * .2, T.x, q.f) + Math.sin(age / 70 + q.f * 20) * q.h * .15;
          const y = q.y - (1 - a) * q.h * 1.6, r = q.h * (.45 + (1 - a) * .6);
          radial(g, x, y, r, [[0, `rgba(255,${150 + 90 * a | 0},${60 + 80 * a | 0},${.5 * a})`], [.5, `rgba(255,${70 + 60 * a | 0},20,${.28 * a})`], [1, "rgba(160,20,0,0)"]]);
        }
        for (const s of swirl) {
          const p = seg(t, s.at - 160, s.at); if (p <= 0 || p >= 1) continue;
          const a = s.a + p * 4, r = s.r * (1 - p);
          g.fillStyle = `rgba(255,170,60,${p})`; g.beginPath(); g.arc(T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, 5, 0, TAU); g.fill();
        }
        // the fireball: a blast, then a cloud of fire rolling upward
        const ex = seg(t, 640, 1400);
        if (ex > 0 && ex < 1) {
          const e = easeOut(ex);
          radial(g, T.x, T.y, U * 1.1 * e, [[0, `rgba(255,255,235,${1 - ex})`], [.2, `rgba(255,210,100,${.95 * (1 - ex)})`], [.55, `rgba(255,90,20,${.6 * (1 - ex)})`], [1, "rgba(120,20,0,0)"]]);
          for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .4, d = U * .35 * e; radial(g, T.x + Math.cos(a) * d, T.y + Math.sin(a) * d * .7 - ex * U * .3, U * .3 * (.6 + e * .6), [[0, `rgba(255,170,60,${.55 * (1 - ex)})`], [1, "rgba(200,40,0,0)"]]); }
          radial(g, T.x, T.y - U * .55 * e, U * .45 * e, [[0, `rgba(255,190,80,${.6 * (1 - ex)})`], [1, "rgba(160,30,0,0)"]]);
        }
        g.globalCompositeOperation = "source-over";
        impact(g, t, 640, T.x, T.y, U, ["rgba(255,150,50,A)", "#ffb040", "#fff1c0"], 1.6);
        flash(g, t, 640, "#ffc878", .55, 160);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, embers, { gravity: 250, shrink: true, drag: 1.2 }); g.globalCompositeOperation = "source-over";
      });
    } },

    // Karzul: he slams his fist down, a molten crack races along the ground to the target,
    // and magma geysers burst up beneath it.
    // v0.185.5 Karzul, "a flaming fist, then after a moment it explodes in big flame pyres": a fist of fire
    // flies from him and slams into the target's portrait, where it stays burning, a fist-shaped brand glowing
    // hotter and hotter with cracks of light spreading from it; then it bursts and great pyres of flame erupt
    // from the ground under the target (his painted magma geysers among them).
    daemon_karzul: { hits: [[300, 1.2], [960, 1.8, "boom"]], play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .25, y: S.y - U * .05 }, hit = { x: T.x - dir * U * .02, y: T.y - U * .04 };
      const F = U * .24, gy = T.y + U * .6, BOOM = 960;
      const pyreArt = sprites.daemon_karzul?.ready ? sprites.daemon_karzul.cv : null;
      const FIRE = ["#fff1a0", "#ffd060", "#ffb030", "#ff7a20", "#ff4a10"];
      // the fist, seen knuckles-on: four fingers curled, the thumb across them
      const fist = (g, x, y, sc, heat, flip) => {
        const im = artOf("daemon_karzul_fist");
        if (im) { // v0.208 the painted fist, side on: its knuckles are what lands
          const w = U * 1.12 * sc, h = w * im.height / im.width;
          g.save(); g.translate(x, y); g.scale(flip, 1); g.drawImage(im, U * .2 - w, -h / 2, w, h); g.restore(); return;
        }
        g.save(); g.translate(x, y); g.scale(sc * flip, sc);
        const body = new Path2D(), seams = new Path2D();
        for (let i = 0; i < 4; i++) { const fx = -F * .62 + i * F * .42, top = -F * (.55 - (i === 1 || i === 2 ? .06 : 0)); body.roundRect(fx - F * .21, top, F * .42, F * .64, F * .18); if (i) { seams.moveTo(fx - F * .21, top + F * .1); seams.lineTo(fx - F * .21, F * .1); } }
        body.roundRect(-F * .8, -F * .1, F * 1.6, F * .92, F * .26);
        const thumb = new Path2D(); thumb.roundRect(-F * .8, F * .12, F * 1.08, F * .3, F * .15);
        // a glowing aura, then the charred fist with lava in its seams
        g.globalCompositeOperation = "lighter"; g.shadowColor = "#ff5a10"; g.shadowBlur = 40 * heat; g.fillStyle = `rgba(255,120,30,${.55 * heat})`; g.fill(body); g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
        const gr = g.createLinearGradient(0, -F * .6, 0, F * .8); gr.addColorStop(0, "#5a1a08"); gr.addColorStop(.6, "#2a0a04"); gr.addColorStop(1, "#140402");
        g.fillStyle = gr; g.fill(body); g.fill(thumb);
        g.globalCompositeOperation = "lighter"; glow(g, "#ff7a20", 12);
        g.strokeStyle = `rgba(255,150,40,${heat})`; g.lineWidth = 4; g.stroke(body); g.stroke(thumb);
        g.strokeStyle = `rgba(255,220,120,${heat})`; g.lineWidth = 3; g.stroke(seams);
        g.strokeStyle = `rgba(255,240,180,${.8 * heat})`; g.lineWidth = 1.5; g.stroke(body);
        g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
        g.restore();
      };
      const flames = Array.from({ length: 320 }, () => ({ at: rnd(0, 1500), x: rnd(-.9, .9), y: rnd(-.6, .7), vy: rnd(-340, -150), vx: rnd(-40, 40), life: rnd(250, 520), r: rnd(6, 16), col: FIRE[Math.floor(Math.random() * FIRE.length)] }));
      const cracks = Array.from({ length: 10 }, (_, i) => { let a = i * TAU / 10 + rnd(-.25, .25), x = 0, y = 0; const pts = [{ x, y }]; for (let j = 0; j < 5; j++) { a += rnd(-.5, .5); const r = U * rnd(.04, .07); x += Math.cos(a) * r; y += Math.sin(a) * r; pts.push({ x, y }); } return pts; });
      const pyres = [-.42, -.24, -.08, .08, .24, .42].map((o, i) => ({ x: T.x + o * U, h: U * (Math.abs(o) < .1 ? rnd(1.2, 1.45) : rnd(.75, 1.05)), w: U * (Math.abs(o) < .1 ? .12 : .085), at: BOOM + 20 + Math.abs(o) * 220 + i * 6 }));
      for (const q of pyres) q.fire = Array.from({ length: 90 }, () => ({ born: q.at + rnd(-20, 700), life: rnd(380, 620), reach: rnd(.7, 1.05), dx: rnd(-.6, .6), r: rnd(.55, 1), ph: rnd(0, TAU) }));
      const embers = burstOf(220, { x: hit.x, y: hit.y, jitter: U * .1, at: BOOM, stagger: 300, angle: -Math.PI / 2, spread: Math.PI * .85, speed: [250, 900], life: [600, 1300], size: [2, 5.5], col: FIRE });
      const slamBits = burstOf(70, { x: hit.x, y: hit.y, at: 300, speed: [200, 650], life: [250, 550], size: [2, 5], col: FIRE });
      run(layer, BOOM + 1500, k, (g, t) => {
        const flip = dir > 0 ? 1 : -1;
        charge(g, t, from.x, from.y, U, "rgba(255,120,30,A)", 0, 180, 1.3);
        // the punch: the fist flies, swelling as it comes, with a trail of fire
        const fly = seg(t, 150, 300);
        if (fly > 0 && fly < 1) {
          const e = easeIn(fly), x = lerp(from.x, hit.x, e), y = lerp(from.y, hit.y, e);
          g.globalCompositeOperation = "lighter"; g.lineCap = "round";
          g.strokeStyle = "rgba(255,110,20,.55)"; g.lineWidth = F * 1.2; g.beginPath(); g.moveTo(lerp(from.x, x, .3), lerp(from.y, y, .3)); g.lineTo(x, y); g.stroke();
          g.strokeStyle = "rgba(255,230,140,.7)"; g.lineWidth = F * .4; g.stroke();
          g.globalCompositeOperation = "source-over";
          fist(g, x, y, lerp(.55, 1.15, e), 1, flip);
        }
        // the brand: the fist stays in the portrait, burning hotter until it bursts
        if (t >= 300 && t < BOOM + 60) {
          const age = t - 300, build = seg(t, 380, BOOM), jolt = 1 + .2 * Math.exp(-age / 70);
          const throb = 1 + .04 * Math.sin(t / (60 - 35 * build)) + .06 * build;
          // cracks of light spreading from it
          g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
          for (const c of cracks) { const n = Math.max(1, Math.floor(seg(t, 420, BOOM - 80) * (c.length - 1))); if (t < 420) break; glow(g, "#ff6a10", 14); g.strokeStyle = `rgba(255,${150 + 90 * build | 0},60,${.5 + .5 * build})`; g.lineWidth = 3 + 3 * build; g.beginPath(); g.moveTo(hit.x, hit.y); for (let j = 1; j <= n; j++) g.lineTo(hit.x + c[j].x, hit.y + c[j].y); g.stroke(); }
          g.shadowBlur = 0;
          radial(g, hit.x, hit.y, U * (.25 + .25 * build), [[0, `rgba(255,220,120,${.35 + .45 * build})`], [1, "rgba(255,80,10,0)"]]);
          g.globalCompositeOperation = "source-over";
          fist(g, hit.x, hit.y, 1.15 * jolt * throb, 1, flip);
          if (build > .6) { g.globalCompositeOperation = "lighter"; g.globalAlpha = (build - .6) * 2.2 * (.6 + .4 * Math.sin(t / 25)); fist(g, hit.x, hit.y, 1.15 * throb, 1, flip); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
          // flames licking up off it
          g.globalCompositeOperation = "lighter";
          for (const q of flames) {
            const a2 = t - 300 - q.at * (BOOM - 300) / 1500; if (a2 < 0 || a2 > q.life) continue;
            const s = a2 / 1000, f = 1 - a2 / q.life;
            flame(g, hit.x + q.x * F + q.vx * s, hit.y + q.y * F + q.vy * s + q.r, q.r * (.5 + .5 * f) * (1 + build * .5) * (pyreArt ? .8 : 1), pyreArt ? .32 + .68 * (1 - f) : 1 - f, f * (pyreArt ? .5 : .8));
          }
          g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
        }
        impact(g, t, 300, hit.x, hit.y, U, ["rgba(255,130,40,A)", "#ff8a2a", "#fff0a0"], 1.1);
        flash(g, t, 300, "#ffb060", .3, 110);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, slamBits, { gravity: 500, shrink: true }); g.globalCompositeOperation = "source-over";
        // the explosion and the pyres
        flash(g, t, BOOM, "#ffd090", .6, 180);
        impact(g, t, BOOM, hit.x, hit.y, U, ["rgba(255,150,50,A)", "#ff8a2a", "#fff0a0"], 1.7);
        if (pyreArt && t > BOOM - 40) {
          const im = pyreArt, w = U * 1.8, h = w * im.height / im.width, reveal = easeOut(seg(t, BOOM - 40, BOOM + 160)), a = 1 - seg(t, BOOM + 700, BOOM + 1300);
          if (a > 0 && reveal > 0) { g.save(); g.globalAlpha = a; const sh = h * reveal; g.drawImage(im, 0, im.height * (1 - reveal), im.width, im.height * reveal, T.x - w / 2, gy - sh, w, sh); g.restore(); }
        }
        g.globalCompositeOperation = "lighter";
        for (const q of pyres) {
          const up = easeOut(seg(t, q.at, q.at + 170)) * (1 - easeIn(seg(t, q.at + 650, q.at + 1050)));
          if (up > 0) radial(g, q.x, gy - q.h * .15, q.w * 2.6, [[0, `rgba(255,200,90,${.55 * up})`], [1, "rgba(255,70,10,0)"]]);
          for (const f of q.fire) {
            const age = t - f.born; if (age < 0 || age > f.life) continue;
            const p = age / f.life, y = gy - q.h * p * f.reach, x = q.x + f.dx * q.w * (1 - p * .7) + Math.sin(age / 60 + f.ph) * q.w * .25 * p;
            const r = q.w * f.r * 1.3 * (1 - p * .6);
            flame(g, x, y + r * 1.6, r, pyreArt ? .32 + .68 * p : p, (p < .15 ? p / .15 : 1) * (1 - p) * (pyreArt ? .5 : .95));
          }
          g.globalAlpha = 1;
        }
        drawParts(g, t, embers, { gravity: 700, shrink: true });
        g.globalCompositeOperation = "source-over";
      });
    } },

    // Sehkara: three hydra heads burst out from beside her and strike one after another.
    dune_sehkara: { hits: [[420, 1], [540, 1], [680, 1.4]], play(layer, S, T, U, dir, k) {
      const base = { x: S.x + dir * U * .3, y: S.y + U * .2 };
      const heads = [
        { start: 60, bite: 420, dx: -.05, dy: -.3, wave: 1, from: -.12 },
        { start: 180, bite: 540, dx: .02, dy: .26, wave: -1, from: .12 },
        { start: 280, bite: 680, dx: .06, dy: -.02, wave: 1, from: 0, big: true }
      ].map((h) => ({ ...h, x0: base.x, y0: base.y + h.from * U, bx: T.x - dir * U * (.1 - h.dx), by: T.y + h.dy * U }));
      const sand = [];
      for (const h of heads) sand.push(...burstOf(40, { x: h.bx, y: h.by, at: h.bite, speed: [120, 420], life: [300, 750], size: [2, 5], col: ["#e9be7a", "#f0c060", "#c89a50", "#7dff6a"] }));
      const dust = burstOf(40, { x: base.x, y: base.y + U * .2, jitter: U * .1, at: 40, angle: -Math.PI / 2, spread: 1.4, speed: [80, 260], life: [500, 900], size: [3, 8], col: ["rgba(230,190,120,.6)", "rgba(200,160,90,.5)"] });
      function head(g, x, y, ang, H, open) {
        g.save(); g.translate(x, y); g.rotate(ang);
        // cobra hood flaring behind the skull
        const hood = g.createRadialGradient(-H * .35, 0, 0, -H * .35, 0, H * .8);
        hood.addColorStop(0, "#c89a40"); hood.addColorStop(.7, "#7a5418"); hood.addColorStop(1, "#4a3410");
        g.fillStyle = hood; g.strokeStyle = "#3a2608"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(-H * .1, -H * .2); g.bezierCurveTo(-H * .3, -H * .9, -H * .95, -H * .7, -H * .85, 0); g.bezierCurveTo(-H * .95, H * .7, -H * .3, H * .9, -H * .1, H * .2); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = "rgba(60,30,8,.7)"; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.arc(-H * .5, s * H * .32, H * .12, 0, TAU); g.stroke(); }
        // mouth interior
        if (open > .05) { g.fillStyle = "#5a0c0a"; g.beginPath(); g.moveTo(-H * .2, 0); g.lineTo(H * .85, -H * .5 * open); g.lineTo(H * .75, H * .55 * open); g.closePath(); g.fill(); g.fillStyle = "#c0384a"; g.beginPath(); g.ellipse(H * .2, H * .05, H * .25, H * .05, open * .4, 0, TAU); g.fill(); }
        // lower jaw
        g.save(); g.translate(-H * .2, H * .04); g.rotate(open * .7);
        g.fillStyle = "#8a6420"; g.strokeStyle = "#3a2608"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(H * .3, H * .22, H * .7, H * .16, H * .95, H * .02); g.lineTo(H * .9, -H * .03); g.bezierCurveTo(H * .6, H * .02, H * .3, H * .02, 0, -H * .05); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#fff5d8"; for (const fx of [.55, .78]) { g.beginPath(); g.moveTo(H * fx, -H * .02); g.lineTo(H * (fx + .03), -H * .12); g.lineTo(H * (fx + .06), -H * .02); g.fill(); }
        g.restore();
        // upper skull
        g.save(); g.translate(-H * .2, -H * .02); g.rotate(-open * .45);
        const sk = g.createLinearGradient(0, -H * .4, 0, H * .1); sk.addColorStop(0, "#e6c070"); sk.addColorStop(.55, "#a07428"); sk.addColorStop(1, "#5a3e12");
        g.fillStyle = sk; g.strokeStyle = "#3a2608"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(-H * .15, H * .06); g.bezierCurveTo(-H * .1, -H * .42, H * .55, -H * .38, H * 1.15, -H * .04); g.lineTo(H * 1.12, H * .04); g.bezierCurveTo(H * .7, H * .08, H * .3, H * .1, -H * .15, H * .06); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = "rgba(90,55,15,.8)"; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(H * (.05 + i * .17), -H * .16, H * .1, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
        // two great fangs
        g.fillStyle = "#fffbe8"; g.strokeStyle = "#8a7a58"; g.lineWidth = 1.2;
        for (const fx of [.72, .92]) { g.beginPath(); g.moveTo(H * fx, H * .05); g.quadraticCurveTo(H * (fx + .02), H * .22, H * (fx - .04), H * (fx > .8 ? .26 : .32)); g.quadraticCurveTo(H * (fx + .07), H * .18, H * (fx + .07), H * .05); g.closePath(); g.fill(); g.stroke(); }
        // brow ridge and slit eye
        g.fillStyle = "#6a4a14"; g.beginPath(); g.ellipse(H * .42, -H * .22, H * .16, H * .05, -.15, 0, TAU); g.fill();
        glow(g, "#9dff4a", 16); g.fillStyle = "#d6ff5a"; g.beginPath(); g.ellipse(H * .46, -H * .15, H * .085, H * .055, -.2, 0, TAU); g.fill(); g.shadowBlur = 0;
        g.fillStyle = "#140a02"; g.beginPath(); g.ellipse(H * .47, -H * .15, H * .015, H * .05, -.2, 0, TAU); g.fill();
        g.restore();
        g.restore();
      }
      run(layer, 1500, k, (g, t) => {
        drawParts(g, t, dust, {});
        // bodies first, then heads on top
        const drawn = [];
        for (const h of heads) {
          const r0 = seg(t, h.start, h.bite), coil = -.08 * Math.sin(seg(t, h.start, h.start + 120) * Math.PI);
          const reach = (r0 < 1 ? easeOut(clamp((r0 - .3) / .7)) + coil : 1) * (1 - easeIn(seg(t, h.bite + 380, h.bite + 720)));
          if (reach <= .12 || t < h.start) continue;
          const hx = lerp(h.x0, h.bx, reach), hy = lerp(h.y0, h.by, reach), N = 36, pts = [];
          for (let i = 0; i <= N; i++) { const f = i / N; pts.push({ x: lerp(h.x0, hx, f), y: lerp(h.y0, hy, f) + h.wave * Math.sin(f * Math.PI * 2.4 - t / 80) * U * .11 * Math.sin(f * Math.PI) * (1 - reach * .25) }); }
          g.lineCap = "round"; g.lineJoin = "round";
          for (let i = 0; i < N; i++) {
            const w = U * (h.big ? 1.2 : 1) * (.11 - .04 * (i / N));
            g.strokeStyle = "#4a3410"; g.lineWidth = w + 6; g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
          }
          for (let i = 0; i < N; i++) {
            const w = U * (h.big ? 1.2 : 1) * (.11 - .04 * (i / N));
            g.strokeStyle = i % 3 === 0 ? "#5e4416" : "#7e5c1e"; g.lineWidth = w; g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
            g.strokeStyle = "#e6c77e"; g.lineWidth = w * .32; g.beginPath(); g.moveTo(pts[i].x, pts[i].y + w * .26); g.lineTo(pts[i + 1].x, pts[i + 1].y + w * .26); g.stroke();
            g.strokeStyle = "rgba(255,225,140,.55)"; g.lineWidth = w * .14; g.beginPath(); g.moveTo(pts[i].x, pts[i].y - w * .28); g.lineTo(pts[i + 1].x, pts[i + 1].y - w * .28); g.stroke();
            if (i % 2 === 0) { g.fillStyle = "rgba(30,20,6,.55)"; g.beginPath(); g.ellipse(pts[i].x, pts[i].y - w * .05, w * .16, w * .11, 0, 0, TAU); g.fill(); }
          }
          const open = t < h.bite ? .9 * seg(t, h.start + 120, h.bite - 60) : .9 * (1 - seg(t, h.bite, h.bite + 50));
          drawn.push([hx, hy, Math.atan2(pts[N].y - pts[N - 3].y, pts[N].x - pts[N - 3].x), U * (h.big ? .34 : .27), open]);
        }
        for (const d of drawn) head(g, ...d);
        for (const h of heads) {
          impact(g, t, h.bite, h.bx, h.by, U, ["rgba(240,190,90,A)", "#f0c060", "#c6ff5a"], h.big ? 1.2 : .75);
          const b = seg(t, h.bite, h.bite + 500);
          if (b > 0 && b < 1) for (const s of [-1, 1]) { g.fillStyle = `rgba(150,20,10,${1 - b})`; g.beginPath(); g.ellipse(h.bx + dir * U * .06, h.by + s * U * .06, 6, 9, 0, 0, TAU); g.fill(); }
        }
        flash(g, t, 680, "#ffe0a0", .3);
        drawParts(g, t, sand, { gravity: 700 });
      });
    } },

    // Yusef: a sandstorm swirls round the target, glowing glyphs circle in it, then they collapse
    // and a sun disc blazes down on it.
    dune_yusef: { hits: [[640, 1.5]], play(layer, S, T, U, dir, k) {
      const from = { x: S.x + dir * U * .25, y: S.y - U * .15 };
      const grains = Array.from({ length: 140 }, () => ({ at: rnd(0, 300), off: rnd(-1, 1), sp: rnd(.8, 1.2), r: rnd(1.4, 3), col: Math.random() < .7 ? "#e9c27a" : "#fff0b8" }));
      const storm = Array.from({ length: 120 }, () => ({ a: rnd(0, TAU), r: rnd(.25, .6), sp: rnd(.7, 1.4), y: rnd(-.4, .4), s: rnd(1.5, 3.5) }));
      const R = U * .4, N = 8;
      const glyphs = Array.from({ length: N }, (_, i) => ({ a0: i * TAU / N, kind: i % 4, at: 220 + i * 25 }));
      const motes = burstOf(90, { x: T.x, y: T.y, at: 640, speed: [160, 560], life: [500, 1000], size: [1.5, 4], col: ["#fff6d0", "#ffd870", "#5fe0d0"] });
      const drawGlyph = (g, kind, s) => {
        g.beginPath();
        if (kind === 0) { g.arc(0, 0, s, 0, TAU); g.moveTo(0, -s * 1.5); g.lineTo(0, s * 1.5); }
        else if (kind === 1) { g.moveTo(0, -s * 1.3); g.lineTo(s * 1.1, s); g.lineTo(-s * 1.1, s); g.closePath(); g.moveTo(0, -s * .2); g.lineTo(0, s * .5); }
        else if (kind === 2) { g.ellipse(0, 0, s * 1.3, s * .6, 0, 0, TAU); g.moveTo(s * .35, 0); g.arc(0, 0, s * .35, 0, TAU); }
        else { g.moveTo(-s, -s); g.lineTo(s, -s); g.moveTo(0, -s); g.lineTo(0, s * 1.3); g.moveTo(-s * .7, s * .3); g.lineTo(s * .7, s * .3); }
        g.stroke();
      };
      run(layer, 1650, k, (g, t) => {
        charge(g, t, from.x, from.y, U, "rgba(255,220,130,A)", 0, 160);
        const sv = seg(t, 150, 350) * (1 - seg(t, 620, 760));
        if (sv > 0) { g.fillStyle = `rgba(120,85,40,${.25 * sv})`; g.fillRect(0, 0, innerWidth, innerHeight); }
        g.globalCompositeOperation = "lighter";
        for (const q of grains) {
          const f = seg(t, q.at, q.at + 300 / q.sp); if (f <= 0 || f >= 1) continue;
          const e = easeOut(f), cx = lerp(from.x, T.x, .5), cy = Math.min(from.y, T.y) - U * .45;
          const x = (1 - e) ** 2 * from.x + 2 * (1 - e) * e * cx + e * e * T.x + Math.sin(f * 9 + q.off * 5) * U * .04;
          const y = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * cy + e * e * T.y + q.off * U * .07;
          g.globalAlpha = .85 * (1 - f * .4); g.fillStyle = q.col; g.beginPath(); g.arc(x, y, q.r, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
        const shut = easeIn(seg(t, 480, 640));
        // the sandstorm round the target
        if (sv > 0) for (const q of storm) { const a = q.a + t / 1000 * 5 * q.sp, r = U * q.r * (1 - shut * .8); g.globalAlpha = .6 * sv; g.fillStyle = "#e9c27a"; g.beginPath(); g.arc(T.x + Math.cos(a) * r, T.y + q.y * U * (1 - shut) + Math.sin(a) * r * .3, q.s, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
        for (const q of glyphs) {
          const on = seg(t, q.at, q.at + 120); if (on <= 0 || shut >= 1) continue;
          const a = q.a0 + t / 230, r = R * (1 - shut) * (.6 + .4 * on);
          g.save(); g.translate(T.x + Math.cos(a) * r, T.y + Math.sin(a) * r * .8); g.globalAlpha = on * (1 - shut * .4);
          glow(g, "#ffd060", 20); g.strokeStyle = "#ffeeb0"; g.lineWidth = 4; g.lineCap = "round";
          drawGlyph(g, q.kind, U * .06); g.restore(); g.shadowBlur = 0; g.globalAlpha = 1;
        }
        if (t > 220 && t < 640) ring(g, T.x, T.y, R * (1 - shut) + 6, 3, "#5fe0d0", .7 * seg(t, 220, 340) * (1 - shut));
        // the sun disc and its shaft of light
        const b = seg(t, 620, 1400);
        if (b > 0 && b < 1) {
          const sh = U * .25 * (1 - b), gr = g.createLinearGradient(T.x - sh, 0, T.x + sh, 0);
          gr.addColorStop(0, "rgba(255,220,130,0)"); gr.addColorStop(.5, `rgba(255,245,210,${.85 * (1 - b)})`); gr.addColorStop(1, "rgba(255,220,130,0)");
          g.fillStyle = gr; g.fillRect(T.x - sh, 0, sh * 2, T.y);
          radial(g, T.x, T.y, U * .85 * easeOut(b), [[0, `rgba(255,255,240,${1 - b})`], [.3, `rgba(255,220,120,${.9 * (1 - b)})`], [1, "rgba(255,170,40,0)"]]);
          ring(g, T.x, T.y, U * .3, 7, "#ffeeb0", 1 - b); ring(g, T.x, T.y, U * .36, 3, "#5fe0d0", 1 - b);
          for (let i = 0; i < 20; i++) { const a = i * TAU / 20 + b * .5, r0 = U * .38, r1 = U * (.45 + .55 * easeOut(b)); g.strokeStyle = `rgba(255,230,150,${1 - b})`; g.lineWidth = i % 2 ? 3 : 7; g.beginPath(); g.moveTo(T.x + Math.cos(a) * r0, T.y + Math.sin(a) * r0); g.lineTo(T.x + Math.cos(a) * r1, T.y + Math.sin(a) * r1); g.stroke(); }
        }
        g.globalCompositeOperation = "source-over";
        impact(g, t, 640, T.x, T.y, U, ["rgba(255,220,130,A)", "#ffeeb0", "#5fe0d0"], 1.3);
        flash(g, t, 640, "#fff0c8", .55, 160);
        g.globalCompositeOperation = "lighter"; drawParts(g, t, motes, { gravity: -40, shrink: true, drag: 1.5 }); g.globalCompositeOperation = "source-over";
      });
    } },

    // v0.208 the Dwarves. The whole move is in forgeFX, quakeFX and shipFX below; the painting goes on top of it once it has loaded.
    dwarf_motsognir: { hits: [[430, 1.5]], play: plainly((...a) => forgeFX(...a), "rgba(255,160,60,A)") },
    dwarf_magda: { hits: [[330, .45], [430, .55], [640, 1.4]], play: plainly((...a) => quakeFX(...a), "rgba(255,190,110,A)") },
    dwarf_skidbladnir: { hits: [[520, 1.5]], play: plainly((...a) => shipFX(...a), "rgba(255,215,110,A)") }
  };
  // A move without its painting: the same effects, with the usual charge-up, shockwave and flash.
  function plainly(effect, col) {
    return function (layer, S, T, U, dir, k) {
      const hits = this.hits, H = hits[hits.length - 1][0], fx = effect(S, T, U, dir, H, hits);
      run(layer, H + 1500, k, (g, t) => {
        g.save(); fx(g, t, false); g.restore();
        charge(g, t, S.x + dir * U * .2, S.y - U * .2, U, col, Math.max(0, H - 320), H - 120, 1.2);
        for (const [ms, pw] of hits) impact(g, t, ms, T.x, T.y, U, [col, "#ffffff", "#ffffff"], pw);
        flash(g, t, H, "#ffffff", .25);
        g.save(); fx(g, t, true); g.restore();
      });
    };
  }

  // Soft teardrop flames, drawn once per colour and stamped (much cheaper than a gradient per particle).
  const flameSprites = {};
  function flameSprite(col) {
    if (flameSprites[col]) return flameSprites[col];
    const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.translate(32, 84); g.scale(1, 2.2);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, col.replace("A", "1")); gr.addColorStop(.45, col.replace("A", ".55")); gr.addColorStop(1, col.replace("A", "0"));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
    return (flameSprites[col] = c);
  }
  const FLAME_COLS = ["rgba(255,248,200,A)", "rgba(255,170,50,A)", "rgba(235,70,12,A)"];
  // a flame tongue at x,y (its base), r its width, p its age 0→1 (white-hot young, red old)
  function flame(g, x, y, r, p, a = 1) {
    const im = flameSprite(FLAME_COLS[p < .3 ? 0 : p < .62 ? 1 : 2]);
    g.globalAlpha = a; g.drawImage(im, x - r, y - r * 2.6, r * 2, r * 4);
  }

  // ---- Painted effects (Midjourney art on black): the default since v0.184.2, picked in an A/B over the drawn ones ----
  // Same timing, charge-up, shockwaves, shake and sound as the drawn moves; only the effect art changes.
  // The black of each painting is keyed out on load (keyOut below).
  // kind: travel (flies from striker to target), fall (drops from above), rise (erupts from the ground),
  // burst (blooms on the target), cuts (a slash for every hit). size is the sprite's width in panel heights; gain lifts dark paintings.
  const PAINT = {
    humanum_darius: { kind: "burst", size: 1.7, col: "rgba(255,214,110,A)", spin: -.25, extra: cutFX },
    humanum_seraphine: { kind: "fall", size: 1.0, col: "rgba(255,236,160,A)" },
    nereid_leader: { kind: "travel", size: 1.9, col: "rgba(127,227,255,A)", extra: waterFX },
    nereid_ondine: { kind: "travel", size: 1.0, col: "rgba(95,208,230,A)", spin: 9 },
    elphin_nyxa: { kind: "own", size: 1.5, col: "rgba(184,107,255,A)" }, // used inside her drawn move (arrow, then this poison)
    elphin_oakheart: { kind: "rise", size: .98, col: "rgba(150,230,110,A)", solid: true, at: 640, extra: rootFX }, // roots crawl first, the painted vines burst up on the big hit
    sylph_zephyra: { kind: "cuts", size: 1.6, col: "rgba(220,205,255,A)" },
    sylph_voltaris: { kind: "fall", size: 1.0, col: "rgba(200,180,255,A)" },
    daemon_malgrith: { kind: "burst", size: 1.9, col: "rgba(255,150,50,A)", gain: 1.4 },
    daemon_karzul: { kind: "own", size: 1.15, col: "rgba(255,130,40,A)" }, // his painted geysers rise inside his own move as the pyres
    dune_sehkara: { kind: "travel", size: 1.8, col: "rgba(240,190,90,A)", gain: 2.4 },
    dune_yusef: { kind: "burst", size: 1.6, col: "rgba(255,220,130,A)", spin: .3, extra: sandFX },
    dwarf_motsognir: { kind: "burst", size: 1.7, col: "rgba(255,160,60,A)", at: 500, extra: forgeFX },
    dwarf_magda: { kind: "rise", size: 1.0, col: "rgba(255,190,110,A)", solid: true, at: 640, extra: quakeFX },
    dwarf_skidbladnir: { kind: "travel", size: 1.8, col: "rgba(255,215,110,A)", extra: shipFX },
    // cut-out paintings of the things they strike with, cropped to the object, pointing right: the moves swing, throw and grow them
    dwarf_motsognir_hammer: { solid: true }, humanum_darius_sword: { solid: true }, daemon_karzul_fist: { solid: true },
    elphin_nyxa_arrow: { solid: true }, elphin_oakheart_root: { solid: true }, dwarf_magda_shard: { solid: true }
  };
  // v0.208 Motsognir: a great square hammer falls on the target. Molten iron splashes up, and plates of
  // hot iron are thrown out of the blow, cooling from white to black as they drop.
  function forgeFX(S, T, U, dir, H, hits) {
    H = hits[hits.length - 1][0]; // the painting waits for the hammer (its own `at`); the hammer keeps the blow's time
    const HOT = ["#fffbe0", "#ffd870", "#ff9a30", "#ff5a18"], y1 = T.y - U * .16;
    const drops = burstOf(240, { x: T.x, y: T.y + U * .08, jitter: U * .08, at: H, stagger: 60, angle: -Math.PI / 2, spread: Math.PI * .8, speed: [260, 1050], life: [600, 1300], size: [2, 6], col: HOT });
    const sparks = burstOf(90, { x: T.x, y: T.y, at: H, speed: [500, 1300], life: [250, 600], size: [2, 4], col: ["#ffffff", "#ffe9a0", "#ffb040"] });
    const plates = Array.from({ length: 9 }, () => ({ at: H + rnd(0, 60), vx: rnd(-420, 420), vy: rnd(-900, -480), w: U * rnd(.05, .1), h: U * rnd(.035, .07), a: rnd(0, TAU), sp: rnd(-9, 9) }));
    const embers = burstOf(60, { x: T.x, y: T.y + U * .3, jitter: U * .4, at: H + 80, stagger: 700, angle: -Math.PI / 2, spread: .5, speed: [40, 150], life: [600, 1100], size: [1.2, 2.8], col: HOT });
    return (g, t, over) => {
      if (!over) {
        const im = artOf("dwarf_motsognir_hammer");
        if (im) { // the painted hammer swings over from his side: its shaft points back to him, its glowing face lands flat
          const f = seg(t, H - 300, H), off = 1 - seg(t, H + 170, H + 480); if (f <= 0 || off <= 0) return;
          const L = U * .8, w = U * 1.15, a = -1.45 * (1 - easeIn(f)) - (t > H ? .07 * Math.sin(Math.min(Math.PI, (t - H) / 60)) : 0);
          g.translate(T.x, y1); g.scale(dir, 1); g.translate(-L + L * Math.cos(a), L * Math.sin(a)); g.rotate(a - 1);
          g.globalAlpha = off * Math.min(1, f * 6); g.drawImage(im, -w * .61, -w * .66, w, w * im.height / im.width);
          return;
        }
        const f = seg(t, H - 280, H) ** .75, off = 1 - seg(t, H + 160, H + 480); if (f <= 0 || off <= 0) return;
        const w = U * .5, h = U * .34, shake = t > H ? Math.sin((t - H) / 14) * 4 * off : 0;
        g.translate(T.x + shake, lerp(T.y - U * 1.35, y1, easeIn(f))); g.rotate(-dir * .55 * (1 - easeIn(f))); g.globalAlpha = off;
        // the shaft, back towards the striker
        g.strokeStyle = "#2b1c12"; g.lineWidth = U * .055; g.lineCap = "round"; g.beginPath(); g.moveTo(0, 0); g.lineTo(-dir * U * .75, -U * .28); g.stroke();
        g.strokeStyle = "rgba(255,150,60,.5)"; g.lineWidth = 2; g.stroke();
        const gr = g.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, "#6a625c"); gr.addColorStop(.55, "#2e2926"); gr.addColorStop(.85, "#a23c10"); gr.addColorStop(1, "#ffd070");
        glow(g, "#ff8a2a", 40 * f); g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h); g.shadowBlur = 0;
        g.strokeStyle = "#17110d"; g.lineWidth = 5; g.strokeRect(-w / 2, -h / 2, w, h);
        g.strokeStyle = "#8a7f76"; g.lineWidth = 3; g.strokeRect(-w / 2 + U * .03, -h / 2 + U * .03, w - U * .06, h - U * .06);
        return;
      }
      for (const q of plates) {
        const age = t - q.at; if (age < 0 || age > 1200) continue;
        const s = age / 1000, c = seg(age, 0, 900), hot = 1 - c;
        g.save(); g.translate(T.x + q.vx * s, T.y + q.vy * s + 1100 * s * s); g.rotate(q.a + q.sp * s); g.globalAlpha = 1 - seg(age, 900, 1200);
        glow(g, `rgba(255,120,30,${hot})`, 24); g.fillStyle = `rgb(${Math.round(60 + 195 * Math.min(1, hot * 1.6))},${Math.round(48 + 180 * hot)},${Math.round(42 + 140 * hot * hot)})`; g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); g.restore();
      }
      g.shadowBlur = 0; g.globalCompositeOperation = "lighter";
      drawParts(g, t, drops, { gravity: 1500, shrink: true }); drawParts(g, t, sparks, { gravity: 500, shape: "streak", drag: 2 }); drawParts(g, t, embers, { gravity: -30, shrink: true });
      g.globalCompositeOperation = "source-over";
    };
  }
  // v0.216 Magda, Stonecaller: the ground answers her. A crack full of glowing ore tears along the ground from her feet to the
  // target, with shards of raw rock stabbing up behind its head; two spires burst up beside the target, then the great one
  // under it (the painting, or drawn spires until it has loaded). Nothing here is cut or built: every edge is broken.
  function quakeFX(S, T, U, dir, H, hits) {
    const ROCK = [["#7d766d", "#46413c", "#221f1c"], ["#6c6863", "#3b3835", "#1d1b19"], ["#8a7f70", "#514a41", "#29241f"]];
    const gy0 = S.y + U * .55, gy1 = T.y + U * .5, x0 = S.x + dir * U * .12, x1 = T.x, t0 = 60, t1 = hits[0][0];
    const at = (f) => ({ x: lerp(x0, x1, f), y: lerp(gy0, gy1, f) });
    // the crack: a broken line, with short branches
    const N = 22, line = Array.from({ length: N + 1 }, (_, i) => { const p = at(i / N), k = i === 0 || i === N ? .25 : 1; return { x: p.x, y: p.y + rnd(-.045, .045) * U * k }; });
    const twigs = Array.from({ length: 13 }, () => { const n = 2 + Math.floor(rnd(0, N - 3)), a = rnd(-.7, .7) + (Math.random() < .5 ? 0 : Math.PI), l = U * rnd(.06, .17), p = line[n], m = { x: p.x + Math.cos(a) * l * .5, y: p.y + Math.sin(a) * l * .22 + rnd(-5, 5) }; return { f: n / N, pts: [p, m, { x: p.x + Math.cos(a) * l, y: p.y + Math.sin(a) * l * .5 }] }; });
    // one shard of rock: a broken blade with a lit face, a dark face and a vein of ore. h grows out of the ground (y = 0).
    const shard = (o) => ({ lean: 0, w: U * .08, h: U * .3, c: ROCK[Math.floor(rnd(0, 3))], j: [rnd(.55, .75), rnd(.3, .5), rnd(-.12, .12), rnd(.35, .6)], ...o });
    const drawShard = (g, q, up, warm) => {
      if (up <= 0) return;
      const im = artOf(q.big ? "dwarf_magda" : "dwarf_magda_shard") || artOf("dwarf_magda");
      if (im) { // the painted rock, in its own size, turned either way
        const ih = q.h * 1.3, iw = ih * im.width / im.height;
        g.save(); g.translate(q.x, q.y); g.beginPath(); g.rect(-U, -U * 2, U * 2, U * 2 + ih * .05); g.clip(); g.rotate(q.lean * .55); g.scale(q.j[2] < 0 ? -1 : 1, 1);
        g.drawImage(im, -iw / 2, -ih * .95 + ih * (1 - up), iw, ih);
        if (warm > .3) { g.globalCompositeOperation = "lighter"; g.globalAlpha = (warm - .3) * .45; g.drawImage(im, -iw / 2, -ih * .95 + ih * (1 - up), iw, ih); }
        g.restore(); return;
      }
      const h = q.h, w = q.w, tip = [q.j[2] * w, -h], L = [[-w / 2, 0], [-w * .46, -h * q.j[1]], [-w * .3, -h * q.j[0]]], R = [[w * .26, -h * (q.j[0] + .1)], [w * .44, -h * q.j[3]], [w / 2, 0]], mid = [[w * .06, -h * .62], [-w * .04, -h * .3], [w * .08, 0]];
      const path = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
      g.save(); g.translate(q.x, q.y); g.beginPath(); g.rect(-U, -U * 2, U * 2, U * 2 + 3); g.clip(); // the ground hides what has not risen yet
      g.rotate(q.lean); g.translate(0, h * (1 - up));
      path([...L, tip, ...R]); g.fillStyle = q.c[1]; g.fill();
      path([...L, tip, ...mid]); g.fillStyle = q.c[0]; g.fill();
      path([tip, R[0], R[1], [w * .2, -h * .34], mid[0]]); g.fillStyle = q.c[2]; g.fill();
      path([...L, tip, ...R]); g.strokeStyle = "rgba(16,12,9,.8)"; g.lineWidth = 2; g.lineJoin = "round"; g.stroke();
      g.globalCompositeOperation = "lighter"; g.strokeStyle = `rgba(255,170,70,${.35 + .65 * warm})`; g.lineWidth = Math.max(1.5, w * .045); glow(g, "#ff9a30", 14 * warm);
      g.beginPath(); g.moveTo(mid[2][0], 0); g.lineTo(mid[1][0], mid[1][1]); g.lineTo(mid[0][0] + w * .1, -h * .55); g.lineTo(mid[0][0], -h * .78); g.stroke();
      g.restore();
    };
    const trail = Array.from({ length: 11 }, (_, i) => { const f = .1 + i * .075 + rnd(-.015, .015), p = at(f); return shard({ f, x: p.x + rnd(-6, 6), y: p.y + rnd(-.02, .05) * U, lean: dir * rnd(.15, .5), w: U * rnd(.05, .085), h: U * rnd(.12, .22) * (.75 + f * .5) }); });
    const flank = [[-.36, -.34, hits[0][0]], [.36, .32, hits[1][0]], [-.2, -.16, hits[1][0] + 40], [.2, .14, hits[1][0] + 70]].map(([dx, lean, ms], i) => shard({ at: ms, big: i % 2 === 1, x: x1 + dx * U, y: gy1 + U * (i < 2 ? .03 : -.02), lean, w: U * (i < 2 ? .17 : .12), h: U * (i < 2 ? .62 : .46) }));
    const great = [[0, 0, .3, 1.15], [-.13, -.12, .2, .82], [.14, .13, .2, .88]].map(([dx, lean, w, h], i) => shard({ at: H - 50 + i * 20, x: x1 + dx * U, y: gy1 + U * .05, lean, w: U * w, h: U * h }));
    const rubble = Array.from({ length: 52 }, (_, i) => { const big = i >= 20, ms = big ? H + rnd(-20, 60) : hits[i % 2][0] + rnd(-10, 40); return { at: ms, x: x1 + (big ? rnd(-.25, .25) : (i % 2 ? .36 : -.36)) * U, y: gy1 - U * .05, vx: rnd(-520, 520) * (big ? 1 : .6), vy: big ? rnd(-1200, -480) : rnd(-650, -220), z: U * rnd(.018, big ? .075 : .045), a: rnd(0, TAU), sp: rnd(-9, 9), c: ROCK[i % 3], e: [rnd(.7, 1), rnd(.7, 1), rnd(.7, 1), rnd(.7, 1), rnd(.7, 1)] }; });
    const chips = Array.from({ length: 90 }, () => { const f = rnd(0, 1), p = at(f); return { born: lerp(t0, t1, f), life: rnd(320, 640), x: p.x, y: p.y, vx: rnd(-130, 130), vy: rnd(-460, -140), r: rnd(1.5, 4.5), col: ["#8c8379", "#5d554c", "#b0a594", "#ffb050"][Math.floor(rnd(0, 4))] }; });
    const dust = Array.from({ length: 34 }, (_, i) => { const run = i < 12, f = rnd(.05, .95), p = run ? at(f) : { x: x1, y: gy1 }; return { at: run ? lerp(t0, t1, f) : H + rnd(-30, 170), x: p.x, y: p.y, a: rnd(-Math.PI, 0), d: run ? rnd(.05, .16) : rnd(.2, .85), r: run ? rnd(.07, .14) : rnd(.16, .34) }; });
    const ore = burstOf(110, { x: x1, y: gy1, jitter: U * .22, at: H, stagger: 90, angle: -Math.PI / 2, spread: .9, speed: [260, 980], life: [450, 1000], size: [1.4, 3.6], col: ["#ffe2a0", "#ffb040", "#ff8a2a", "#d8d0c0"] });
    const rise = (t, ms, len = 110) => { const p = seg(t, ms - 40, ms + len); return p <= 0 ? 0 : p < 1 ? easeOut(p) * 1.05 : 1.05 - .05 * seg(t, ms + len, ms + len + 70); };
    return (g, t, over) => {
      const sink = seg(t, H + 650, H + 1250), left = 1 - sink; if (left <= 0) return;
      const head = seg(t, t0, t1), warm = Math.max(.25, 1 - seg(t, H + 60, H + 800));
      if (!over) {
        // her blow on the ground: a low ring of dust and light under her
        const slam = seg(t, 0, 320); if (slam > 0 && slam < 1) { g.save(); g.translate(S.x, gy0); g.scale(1, .28); g.globalCompositeOperation = "lighter"; radial(g, 0, 0, U * .75 * easeOut(slam), [[0, "rgba(255,180,90,0)"], [.7, `rgba(255,180,90,${.3 * (1 - slam)})`], [.92, `rgba(255,220,160,${.7 * (1 - slam)})`], [1, "rgba(255,180,90,0)"]]); g.restore(); }
        // the crack, dark at its lips with light far down in it
        const upto = head * N, pts = line.slice(0, Math.floor(upto) + 1);
        if (pts.length && upto < N) { const a = line[Math.floor(upto)], b = line[Math.min(N, Math.floor(upto) + 1)], f = upto % 1; pts.push({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) }); }
        if (pts.length > 1) {
          g.lineJoin = "miter"; g.lineCap = "round"; g.globalAlpha = left;
          const strokes = (w, col) => { g.strokeStyle = col; g.lineWidth = w; poly(g, pts); g.stroke(); g.lineWidth = w * .55; for (const b of twigs) if (head > b.f) { poly(g, b.pts); g.stroke(); } };
          strokes(U * .05, "rgba(18,13,10,.92)");
          g.globalCompositeOperation = "lighter"; glow(g, "#ff8a2a", 22 * warm); strokes(U * .02, `rgba(255,150,50,${.9 * warm})`); g.shadowBlur = 0; strokes(U * .007, `rgba(255,240,200,${warm})`);
          if (head < 1) { const p = pts[pts.length - 1]; radial(g, p.x, p.y, U * .2, [[0, "rgba(255,240,200,.95)"], [.4, "rgba(255,160,60,.5)"], [1, "rgba(255,120,30,0)"]]); }
          g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
        }
        // the ground under the target swells with light before the great spire
        const w = seg(t, H - 170, H) * (1 - seg(t, H + 90, H + 520)); if (w > 0) { g.save(); g.translate(x1, gy1); g.scale(1, .3); g.globalCompositeOperation = "lighter"; radial(g, 0, 0, U * .7, [[0, `rgba(255,215,140,${.9 * w})`], [.5, `rgba(255,150,60,${.45 * w})`], [1, "rgba(255,120,30,0)"]]); g.restore(); }
        for (const q of trail) { const ms = lerp(t0, t1, q.f); drawShard(g, q, rise(t, ms, 80) * (1 - seg(t, ms + 420 + q.f * 260, ms + 800 + q.f * 260)), 1 - seg(t, ms, ms + 500)); }
        for (const q of flank) drawShard(g, q, rise(t, q.at) * (1 - easeIn(sink)), warm);
        if (!artOf("dwarf_magda")) for (const q of [great[1], great[2], great[0]]) drawShard(g, q, rise(t, q.at, 130) * (1 - easeIn(sink)), warm);
        return;
      }
      drawParts(g, t, chips, { gravity: 1300 });
      for (const q of dust) { const p = seg(t, q.at, q.at + 1150); if (p <= 0 || p >= 1) continue; const d = U * q.d * easeOut(p); radial(g, q.x + Math.cos(q.a) * d, q.y + Math.sin(q.a) * d * .35, U * q.r * (.6 + p), [[0, `rgba(178,166,150,${.5 * (1 - p)})`], [1, "rgba(140,130,115,0)"]]); }
      for (const q of rubble) { // broken lumps, no two alike
        const age = t - q.at; if (age < 0 || age > 1250) continue;
        const s = age / 1000; g.save(); g.translate(q.x + q.vx * s, q.y + q.vy * s + 1350 * s * s); g.rotate(q.a + q.sp * s); g.globalAlpha = 1 - seg(age, 900, 1250);
        const P = q.e.map((e, i) => [Math.cos(i * TAU / 5) * q.z * e, Math.sin(i * TAU / 5) * q.z * e]);
        g.fillStyle = q.c[1]; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.strokeStyle = "rgba(16,12,9,.7)"; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = q.c[0]; g.beginPath(); g.moveTo(...P[3]); g.lineTo(...P[4]); g.lineTo(...P[0]); g.lineTo(0, 0); g.closePath(); g.fill(); g.restore();
      }
      g.globalCompositeOperation = "lighter"; drawParts(g, t, ore, { gravity: 1200 }); g.globalCompositeOperation = "source-over";
    };
  }
  // v0.208 Skidbladnir: he was a ship, once. A golden sea opens under the path, the ghost of the longship rams
  // the target, and gold spray and old runes are thrown off the bow.
  function shipFX(S, T, U, dir, H) {
    const GOLD_SEA = ["#fffbe0", "#ffe9a0", "#ffd75a", "#f0a830"], x0 = S.x + dir * U * .1, sea = (f) => lerp(S.y, T.y, f) + U * .36;
    const wake = Array.from({ length: 240 }, () => { const f = rnd(0, 1); return { f, t0: H - 300 + 300 * Math.cbrt(f), vx: -dir * rnd(30, 220), vy: rnd(-330, -40), life: rnd(350, 750), r: rnd(1.5, 4.5), col: GOLD_SEA[Math.floor(Math.random() * 4)] }; });
    const spray = burstOf(260, { x: T.x, y: T.y + U * .15, jitter: U * .1, at: H, stagger: 60, angle: -Math.PI / 2 + dir * .4, spread: Math.PI * .75, speed: [300, 1100], life: [600, 1200], size: [2, 5.5], col: GOLD_SEA });
    const runes = Array.from({ length: 16 }, (_, i) => ({ kind: i % 5, a: rnd(-Math.PI, 0), d: rnd(.35, .95), at: H + rnd(0, 160), z: U * rnd(.03, .055), sp: rnd(-1.2, 1.2) }));
    const LINES = [[[0, -1, 0, 1], [0, -1, .7, -.4], [0, -.2, .7, .4]], [[-.5, 1, -.5, -1], [-.5, -1, .5, 0], [.5, 0, .5, 1]], [[0, -1, 0, 1], [-.6, -.3, .6, .3]], [[-.6, -1, .6, 1], [.6, -1, -.6, 1]], [[0, 1, 0, -1], [0, -1, -.7, -.3], [0, -1, .7, -.3]]];
    return (g, t, over) => {
      if (!over) { // the golden sea
        const on = seg(t, 60, H - 160) * (1 - seg(t, H + 250, H + 900)); if (on <= 0) return;
        const head = easeOut(seg(t, 60, H - 120)); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
        for (let r = 0; r < 4; r++) { g.strokeStyle = `rgba(255,${215 - r * 12},${120 - r * 15},${on * (.7 - r * .14)})`; g.lineWidth = 5 - r; g.beginPath(); for (let i = 0; i <= 40; i++) { const f = i / 40 * head * 1.12, x = lerp(x0, T.x, f), y = sea(f) + r * U * .035 + Math.sin(f * 16 - t / 70 + r * 1.3) * U * .016; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
        g.globalCompositeOperation = "source-over"; return;
      }
      g.globalCompositeOperation = "lighter";
      for (const q of wake) { const age = t - q.t0; if (age < 0 || age > q.life) continue; const s = age / 1000; g.globalAlpha = .85 * (1 - age / q.life); g.fillStyle = q.col; g.beginPath(); g.arc(lerp(x0, T.x, easeIn(q.f)) + q.vx * s, sea(q.f) + q.vy * s + 700 * s * s, q.r, 0, TAU); g.fill(); }
      g.globalAlpha = 1; drawParts(g, t, spray, { gravity: 1200, shrink: true });
      for (const q of runes) {
        const p = seg(t, q.at, q.at + 1200); if (p <= 0 || p >= 1) continue;
        const d = U * q.d * easeOut(p); g.save(); g.translate(T.x + Math.cos(q.a) * d, T.y + Math.sin(q.a) * d * .8 - U * .1 * p); g.rotate(q.sp * p); g.globalAlpha = Math.min(1, p * 6) * (1 - p); glow(g, "#ffd060", 16); g.strokeStyle = "#fff2c0"; g.lineWidth = 3.5; g.lineCap = "round";
        g.beginPath(); for (const [a, b, c, e] of LINES[q.kind]) { g.moveTo(a * q.z, b * q.z); g.lineTo(c * q.z, e * q.z); } g.stroke(); g.restore();
      }
      g.shadowBlur = 0; g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    };
  }
  // v0.185.4 Darius, "a sword slicing air, then a lingering cut": each blow leaves a glowing golden cut across
  // the target that hangs in the air after the arc has faded, burning white-hot at its heart, shedding embers,
  // then narrowing and fading out.
  function cutFX(S, T, U, dir, H, hits) {
    const cuts = hits.map(([ms], i) => { const a = (i % 2 ? -.95 : .95) * (dir > 0 ? 1 : -1), L = U * (i ? .72 : .86); return { at: ms, a, L, ox: (i ? .06 : -.04) * U, oy: (i ? .05 : -.03) * U }; });
    const embers = cuts.flatMap((c) => Array.from({ length: 40 }, () => { const f = rnd(-.5, .5); return { c, f, t0: c.at + rnd(60, 1100), vx: rnd(-30, 30), vy: rnd(20, 90), life: rnd(400, 800), r: rnd(1.2, 2.6) }; }));
    // a cut is widest at its middle and comes to a point at both ends
    const sliver = (g, p, q, w) => { const L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / L * w, ny = (q.x - p.x) / L * w, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2; g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(mx + nx, my + ny, q.x, q.y); g.quadraticCurveTo(mx - nx, my - ny, p.x, p.y); g.fill(); };
    const end = (c, f) => ({ x: T.x + c.ox + Math.cos(c.a) * c.L * f, y: T.y + c.oy + Math.sin(c.a) * c.L * f });
    // v0.208 his sword itself: it comes down through the target on the first blow and back up through it on the second
    const h1 = hits[0][0], h2 = hits[1][0], quad = (f) => f * f;
    const swing = (t) => ({ a: keyed(t, [[h1 - 210, -1.9], [h1, -.4, quad], [h1 + 75, .8, easeOut], [h2 - 70, .85], [h2, .4, quad], [h2 + 100, -.95, easeOut], [h2 + 450, -1.1]]), y: keyed(t, [[h1 + 40, .33], [h2 - 30, -.33]]) * U });
    const blade = (g, im, t, alpha) => { const q = swing(t), w = U * 1.75; g.save(); g.translate(T.x - dir * U * .8, T.y + q.y); g.scale(dir, 1); g.rotate(q.a); g.globalAlpha = alpha; g.drawImage(im, -w * .12, -w * im.height / im.width / 2, w, w * im.height / im.width); g.restore(); };
    return (g, t, over) => {
      if (!over) {
        const im = artOf("humanum_darius_sword"), on = seg(t, h1 - 210, h1 - 130) * (1 - seg(t, h2 + 130, h2 + 420)); if (!im || on <= 0) return;
        g.globalCompositeOperation = "lighter"; for (let i = 6; i > 0; i--) blade(g, im, t - i * 11, on * .28 * (1 - i / 7));
        g.globalCompositeOperation = "source-over"; blade(g, im, t, on); return;
      }
      g.globalCompositeOperation = "lighter"; g.lineCap = "round";
      for (const c of cuts) {
        const draw = easeOut(seg(t, c.at - 40, c.at + 30)); if (draw <= 0) continue;
        const life = seg(t, c.at + 250, c.at + 1500), a = 1 - easeIn(life); if (a <= 0) continue;
        const p0 = end(c, -.5), p1 = end(c, -.5 + draw);
        const wide = 1 - life * .7;
        for (const [w, col, al] of [[U * .035 * wide, "rgba(255,190,70,1)", .35], [U * .013 * wide, "rgba(255,230,150,1)", .8], [U * .005, "rgba(255,255,255,1)", 1]]) {
          g.globalAlpha = a * al; g.fillStyle = col; glow(g, "#ffc850", 18); sliver(g, p0, p1, w);
        }
        // the cut flickers like a heat shimmer as it lingers
        g.globalAlpha = a * .25 * (.5 + .5 * Math.sin(t / 30 + c.at)); g.fillStyle = "#fff6d0"; sliver(g, p0, p1, U * .04 * wide);
        g.shadowBlur = 0;
      }
      for (const e of embers) {
        const age = t - e.t0; if (age < 0 || age > e.life) continue;
        const p = end(e.c, e.f), s = age / 1000;
        g.globalAlpha = (1 - age / e.life) * .9; g.fillStyle = Math.random() < .5 ? "#ffd870" : "#fff0b8";
        g.beginPath(); g.arc(p.x + e.vx * s, p.y + e.vy * s + 200 * s * s, e.r, 0, TAU); g.fill();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    };
  }
  // v0.185.4 Oakheart, "root crawl then the current sound": before the painted vines burst up, gnarled roots
  // tear along the ground from Oakheart to the target, cracking the earth and throwing up dirt as they go,
  // lurching on each of the small hits; the ground swells under the target just before the vines.
  function rootFX(S, T, U, dir, H) {
    const gy = S.y + U * .55, x0 = S.x + dir * U * .1, t0 = 40, t1 = H - 60;
    const roots = [0, 1, 2, 3, 4].map((i) => ({ off: (i - 2) * U * .045, ph: rnd(0, TAU), amp: U * rnd(.02, .05), w: 26 - i * 4, lag: i * 18 }));
    const DIRT = ["#6a4a2a", "#8a6a3a", "#4a3320", "#a07a48"];
    const clods = Array.from({ length: 140 }, () => { const f = rnd(0, 1); return { f, t: lerp(t0, t1, f), vx: rnd(-120, 120), vy: rnd(-420, -140), life: rnd(350, 650), r: rnd(2, 5), col: DIRT[Math.floor(Math.random() * DIRT.length)] }; });
    const cracks = Array.from({ length: 14 }, (_, i) => { const f = (i + .5) / 14; return { f, a: rnd(-.6, .6) - Math.PI / 2, len: U * rnd(.05, .12) }; });
    const grow = (t, lag = 0) => { const p = seg(t, t0 + lag, t1); return easeOut(p) * .25 + p * .75; };
    const ry = (r, x) => gy + r.off + Math.sin((x - x0) / (U * .12) + r.ph) * r.amp;
    return (g, t, over) => {
      const fade = 1 - seg(t, H + 600, H + 1100); if (fade <= 0) return;
      if (!over) {
        const im = artOf("elphin_oakheart_root");
        g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = fade;
        // the earth cracks open behind the head
        for (const c of cracks) { if (grow(t) < c.f) continue; const x = lerp(x0, T.x, c.f); g.strokeStyle = "rgba(20,12,6,.8)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, gy + U * .03); g.lineTo(x + Math.cos(c.a) * c.len, gy + U * .03 + Math.sin(c.a) * c.len * .4); g.stroke(); }
        if (im) { // v0.208 painted roots push out of the ground by him, tips first, writhing as they come
          const span = Math.abs(T.x - x0) + U * .1, n = 36;
          for (const [lag, size, oy, ph] of [[60, .8, -.07, 2], [30, .9, .06, 4], [0, 1, 0, 0]]) {
            const w = span * 1.05 * size, h = Math.min(U * .5, w * im.height / im.width), head = span * grow(t, lag); if (head < 2) continue;
            for (let i = 0; i < n; i++) {
              const x = head - w + w * i / n; if (x + w / n < 0) continue;
              const edge = Math.min(1, Math.max(0, x + w / n) / (U * .14)), dy = Math.sin(x / (U * .16) + ph + t / 130) * U * .018 * (1 - seg(t, H, H + 200));
              g.globalAlpha = fade * edge; g.save(); g.translate(x0, gy + oy * U + dy); g.scale(dir, 1); g.drawImage(im, im.width * i / n, 0, im.width / n, im.height, x, -h / 2, w / n + .8, h); g.restore();
            }
          }
          g.globalAlpha = fade;
        } else for (const r of roots) {
          const xe = lerp(x0, T.x, grow(t, r.lag)); if (Math.abs(xe - x0) < 2) continue;
          g.strokeStyle = "#2e1d10"; g.lineWidth = r.w + 6; g.beginPath(); g.moveTo(x0, ry(r, x0));
          for (let x = x0; dir > 0 ? x <= xe : x >= xe; x += dir * 6) g.lineTo(x, ry(r, x));
          g.stroke(); g.strokeStyle = "#7a5a32"; g.lineWidth = r.w * .45; g.stroke();
          // thorns and rootlets along the way
          for (let x = x0 + dir * U * .15; dir > 0 ? x < xe : x > xe; x += dir * U * .18) { const y = ry(r, x); g.strokeStyle = "#4e3820"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dir * U * .07, y - U * .08); g.stroke(); }
        }
        // a green glow at the crawling tip
        const p = grow(t); if (p > 0 && p < 1) radial(g, lerp(x0, T.x, p), gy, U * .18, [[0, "rgba(170,250,120,.8)"], [1, "rgba(143,224,112,0)"]]);
        // the ground swells under the target
        const sw = seg(t, H - 140, H) * (1 - seg(t, H, H + 120)); if (sw > 0) radial(g, T.x, gy, U * .55, [[0, `rgba(170,250,120,${.7 * sw})`], [1, "rgba(90,160,60,0)"]]);
        g.globalAlpha = 1;
        return;
      }
      // dirt thrown up by the head of the roots
      for (const c of clods) {
        const age = t - c.t; if (age < 0 || age > c.life) continue;
        const s = age / 1000, x = lerp(x0, T.x, c.f) + c.vx * s, y = gy + c.vy * s + 1100 * s * s;
        g.globalAlpha = fade * (1 - age / c.life); g.fillStyle = c.col; g.beginPath(); g.arc(x, y, c.r, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    };
  }
  // v0.185.3 Thalassa, "more watery": the painted wave sheds a wake of drops as it flies; as it lands a curtain
  // of spray is thrown up and crashes down in a great splash, foam rings spread, and water runs down the portrait.
  function waterFX(S, T, U, dir, H) {
    const from = { x: S.x + dir * U * .2, y: S.y }, WATER = ["#e8fbff", "#9fe6ff", "#49b8de", "#2a8fc0", "#c8f4ff"];
    const at = (f) => ({ x: lerp(from.x, T.x, easeIn(f)), y: lerp(from.y, T.y, f) });
    const wake = Array.from({ length: 260 }, () => { const f = rnd(0, 1); return { f, t0: H - 300 + 300 * (f ** (1 / 3)), vx: -dir * rnd(40, 200), vy: rnd(-260, 40), life: rnd(350, 700), r: rnd(2, 5.5), col: WATER[Math.floor(Math.random() * WATER.length)] }; });
    const splash = burstOf(320, { x: T.x, y: T.y, jitter: U * .08, at: H, stagger: 50, angle: -Math.PI / 2 + dir * .35, spread: Math.PI * .8, speed: [280, 1050], life: [700, 1300], size: [2.5, 7], col: WATER });
    const curtain = burstOf(200, { x: T.x, y: T.y + U * .4, jitter: U * .35, at: H - 20, stagger: 120, angle: -Math.PI / 2, spread: .35, speed: [500, 1100], life: [600, 1000], size: [2, 5], col: ["#ffffff", "#e8fbff", "#c8f4ff"] });
    const runs = Array.from({ length: 16 }, () => ({ x: T.x + rnd(-.32, .32) * U, y0: T.y + rnd(-.35, .1) * U, at: H + rnd(150, 500), len: rnd(.2, .55) * U, w: rnd(2, 5) }));
    return (g, t, over) => {
      if (!over) { const sv = seg(t, 0, 200) * (1 - seg(t, H + 200, H + 900)); if (sv > 0) { g.fillStyle = `rgba(20,80,120,${.22 * sv})`; g.fillRect(0, 0, innerWidth, innerHeight); } return; }
      // the wake: drops shed from the trident as it flies, falling back
      for (const q of wake) {
        const age = t - q.t0; if (age < 0 || age > q.life) continue;
        const p = at(q.f), s = age / 1000, fl = 1 - age / q.life;
        const x = p.x + q.vx * s, y = p.y + q.vy * s + 700 * s * s;
        g.globalAlpha = .85 * fl; g.fillStyle = q.col; g.beginPath(); g.ellipse(x, y, q.r * .7, q.r * 1.3, Math.atan2(q.vy + 1400 * s, q.vx) + Math.PI / 2, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      // a curtain of spray thrown up over the target as the wave crashes
      drawParts(g, t, curtain, { gravity: 1100, drag: 1.2, shape: "drop" });
      // foam rings spreading on the impact
      for (const [d, sz] of [[0, 1], [90, .8], [200, .6]]) { const p = seg(t, H + d, H + d + 700); if (p > 0 && p < 1) { g.globalAlpha = .7 * (1 - p); g.strokeStyle = "#e8fbff"; g.lineWidth = 5 * sz * (1 - p) + 1; g.beginPath(); g.ellipse(T.x, T.y + U * .3, U * .7 * sz * easeOut(p), U * .16 * sz * easeOut(p), 0, 0, TAU); g.stroke(); } }
      g.globalAlpha = 1;
      // water running down the portrait
      for (const q of runs) {
        const p = seg(t, q.at, q.at + 700); if (p <= 0 || p >= 1) continue;
        const y1 = q.y0 + q.len * easeOut(p), y0 = Math.max(q.y0, y1 - U * .18);
        g.globalAlpha = .6 * (1 - p); g.strokeStyle = "#bfefff"; g.lineWidth = q.w; g.lineCap = "round"; g.beginPath(); g.moveTo(q.x, y0); g.lineTo(q.x, y1); g.stroke();
        g.fillStyle = "#e8fbff"; g.beginPath(); g.arc(q.x, y1, q.w * .9, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      drawParts(g, t, splash, { gravity: 1500, shape: "drop" });
    };
  }
  // v0.185.1 Yusef, "more of a sandy feel and splash": a stream of sand pours from him to the target, a
  // sandstorm whirls round the glyphs, and when they collapse the sand bursts out in a heavy splash:
  // grains thrown up and raining down, a fan of spray along the ground and a cloud of dust that drifts off.
  function sandFX(S, T, U, dir, H) {
    const from = { x: S.x + dir * U * .25, y: S.y - U * .15 }, SAND = ["#e9c27a", "#d9a85a", "#f3d79a", "#b98a45", "#fff0b8"];
    const stream = Array.from({ length: 380 }, () => ({ at: rnd(0, H - 180), off: rnd(-1, 1), sp: rnd(.7, 1.3), r: rnd(2, 4.6), col: SAND[Math.floor(Math.random() * SAND.length)] }));
    const storm = Array.from({ length: 320 }, () => ({ a: rnd(0, TAU), r: rnd(.22, .75), sp: rnd(.6, 1.5), y: rnd(-.45, .45), s: rnd(2, 5), col: SAND[Math.floor(Math.random() * SAND.length)] }));
    const splash = burstOf(420, { x: T.x, y: T.y, jitter: U * .1, at: H, stagger: 60, angle: -Math.PI / 2, spread: Math.PI * .9, speed: [300, 1100], life: [800, 1400], size: [2.5, 6.5], col: SAND });
    const spray = burstOf(160, { x: T.x, y: T.y + U * .42, jitter: U * .2, at: H + 20, angle: -Math.PI / 2, spread: 1.5, speed: [400, 900], life: [500, 1000], size: [3, 6], col: SAND });
    const dust = Array.from({ length: 30 }, (_, i) => ({ a: rnd(0, TAU), d: rnd(.15, .75), r: rnd(.18, .36), at: H + rnd(0, 140), drift: rnd(-.15, .15) }));
    return (g, t, over) => {
      const shut = easeIn(seg(t, H - 160, H)), sv = seg(t, 120, 320) * (1 - seg(t, H - 20, H + 120));
      if (!over) { if (sv > 0) { g.fillStyle = `rgba(120,85,40,${.28 * sv})`; g.fillRect(0, 0, innerWidth, innerHeight); } return; }
      // the stream of sand, in an arc from Yusef to the target
      for (const q of stream) {
        const f = seg(t, q.at, q.at + 320 / q.sp); if (f <= 0 || f >= 1) continue;
        const e = easeOut(f), cx = lerp(from.x, T.x, .5), cy = Math.min(from.y, T.y) - U * .4;
        const x = (1 - e) ** 2 * from.x + 2 * (1 - e) * e * cx + e * e * T.x + Math.sin(f * 9 + q.off * 5) * U * .05;
        const y = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * cy + e * e * T.y + q.off * U * .08;
        g.globalAlpha = .9 * (1 - f * .3); g.fillStyle = q.col; g.beginPath(); g.arc(x, y, q.r, 0, TAU); g.fill();
      }
      // the sandstorm round the glyphs, closing in as they collapse
      if (sv > 0) for (const q of storm) {
        const a = q.a + t / 1000 * 5.5 * q.sp, r = U * q.r * (1 - shut * .85);
        const x = T.x + Math.cos(a) * r, y = T.y + q.y * U * (1 - shut) + Math.sin(a) * r * .32;
        g.globalAlpha = .75 * sv; g.strokeStyle = q.col; g.lineWidth = q.s; g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.sin(a) * q.s * 4, y + Math.cos(a) * q.s * 1.3); g.stroke();
      }
      g.globalAlpha = 1;
      // the dust cloud after the splash
      for (const q of dust) {
        const p = seg(t, q.at, q.at + 1200); if (p <= 0 || p >= 1) continue;
        const d = U * q.d * easeOut(p);
        radial(g, T.x + Math.cos(q.a) * d + q.drift * U * p, T.y + Math.sin(q.a) * d * .5 + U * (.15 - .25 * p), U * q.r * (.6 + p), [[0, `rgba(214,170,100,${.75 * (1 - p)})`], [.6, `rgba(170,125,65,${.4 * (1 - p)})`], [1, "rgba(150,110,60,0)"]]);
      }
      drawParts(g, t, splash, { gravity: 1300, drag: .8 });
      drawParts(g, t, spray, { gravity: 1600, shape: "streak" });
    };
  }
  const sprites = {};
  // The paintings are glow on black. Once loaded, black becomes see-through (alpha = brightest channel,
  // colour divided back out) so the effect sits over the close-up like light, not a dark box.
  function keyOut(im, gain = 1) {
    const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    try {
      const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const m = Math.max(p[i], p[i + 1], p[i + 2]), a = Math.max(0, Math.min(255, (m - 14) * 1.12 * gain));
        if (a <= 0) { p[i + 3] = 0; continue; }
        const f = 255 / m; p[i] = Math.min(255, p[i] * f); p[i + 1] = Math.min(255, p[i + 1] * f); p[i + 2] = Math.min(255, p[i + 2] * f); p[i + 3] = a;
      }
      g.putImageData(d, 0, 0);
    } catch {}
    return cv;
  }
  // v0.208 `solid`: a painting already cut out (stone, iron), so it isn't see-through like the glows on black.
  const copyOf = (im) => { const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext("2d").drawImage(im, 0, 0); return cv; };
  const spriteOf = (id) => {
    if (!PAINT[id]) return null;
    if (!sprites[id]) {
      const im = new Image(), s = { ready: false, cv: null };
      im.onload = () => { s.cv = PAINT[id].solid ? copyOf(im) : keyOut(im, PAINT[id].gain); s.ready = true; };
      im.src = `assets/art/fx/strikes/${id}.webp${id.startsWith("dwarf_magda") ? "?v=216" : ""}`; sprites[id] = s;
    }
    return sprites[id];
  };
  // The cut-out painting of a thing a Leader strikes with (sword, fist, arrow, root), or null: then it is drawn.
  const artOf = (id) => (artMode() === "painted" && spriteOf(id)?.cv) || null;
  const artMode = () => { try { return new URLSearchParams(location.search).get("strikeart") || localStorage.getItem("cornStrikeArt") || "painted"; } catch { return "painted"; } };
  function playPainted(layer, id, S, T, U, dir, k, hits) {
    const P = PAINT[id], im = sprites[id].cv, H = P.at || hits[0][0];
    const W0 = im.width, H0 = im.height, w = U * P.size, h = w * H0 / W0;
    const last = hits[hits.length - 1][0];
    const extra = P.extra ? P.extra(S, T, U, dir, H, hits) : null;
    run(layer, last + (extra ? 1500 : 1000), k, (g, t) => {
      if (extra) { g.save(); extra(g, t, false); g.restore(); }
      g.save(); paint(g, t); g.restore();
      if (extra) { g.save(); extra(g, t, true); g.restore(); }
    });
    function paint(g, t) {
      charge(g, t, S.x + dir * U * .2, S.y - U * .2, U, P.col, Math.max(0, H - 320), H - 120, 1.2);
      if (P.kind === "cuts") { // v0.208: every hit is its own slash, from its own side, each bigger than the last; the last one hangs
        hits.forEach(([ms, pw], i) => {
          const end = i === hits.length - 1, p = seg(t, ms - 45, ms + 70), out = 1 - seg(t, ms + 90, ms + (end ? 900 : 330)); if (p <= 0 || out <= 0) return;
          const q = easeOut(p), z = (.62 + .13 * i) * (.8 + .2 * q) * (1 + .1 * seg(t, ms, ms + 900)), across = lerp(-.55, 0, q) * U;
          g.save(); g.translate(T.x + (end ? 0 : [-.1, .12, .02][i % 3]) * U, T.y + (end ? 0 : [.08, -.1, .1][i % 3]) * U); g.rotate(end ? 0 : [.5, -.75, 1.2][i % 3]); g.scale((i % 2 ? -1 : 1) * z, z);
          g.beginPath(); g.rect(-w / 2, -h / 2, w * q, h); g.clip(); g.translate(across * .3, 0);
          g.globalAlpha = out; g.drawImage(im, -w / 2, -h / 2, w, h); if (p < 1) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .6 * out; g.drawImage(im, -w / 2, -h / 2, w, h); }
          g.restore(); impact(g, t, ms, T.x, T.y, U, [P.col, "#ffffff", "#ffffff"], (end ? .8 : .55) * pw);
        });
        flash(g, t, hits[hits.length - 1][0], "#ffffff", .25); return;
      }
      let x = T.x, y = T.y, sc = 1, a = 1, rot = 0, clipTop = 0, clipBottom = 1;
      if (P.kind === "travel") {
        const f = seg(t, H - 300, H);
        if (t < H - 300) return;
        x = lerp(S.x + dir * U * .2, T.x, easeIn(f)); y = lerp(S.y, T.y, f);
        sc = t < H ? lerp(.55, 1, f) : 1 + .3 * easeOut(seg(t, H, last + 500));
        a = 1 - seg(t, last + 150, last + 700);
        rot = (P.spin || 0) * (t - H + 300) / 1000;
      } else if (P.kind === "fall") {
        y = T.y + U * .45 - h / 2; clipBottom = easeIn(seg(t, H - 110, H));
        a = 1 - seg(t, last + 200, last + 800);
        for (const [ms] of hits) if (t > ms) a = Math.min(1, a + .6 * (1 - seg(t, ms, ms + 140)));
        if (t < H - 110) return;
      } else if (P.kind === "rise") {
        y = T.y + U * .6 - h / 2; clipTop = 1 - easeOut(seg(t, H - 90, H + 60));
        sc = 1 + .05 * Math.sin(t / 40);
        a = 1 - seg(t, last + 300, last + 900);
        if (t < H - 90) return;
      } else {
        const f = seg(t, H - 70, H + 140);
        if (t < H - 70) return;
        sc = lerp(.35, 1.05, easeOut(f)) + .2 * seg(t, H + 140, last + 800);
        a = 1 - seg(t, last + 250, last + 850);
        rot = (P.spin || 0) * seg(t, H - 70, last + 800);
      }
      if (a <= 0) return;
      g.save(); g.translate(x, y); g.rotate(rot * (dir > 0 ? 1 : -1)); g.scale(sc * (dir > 0 ? 1 : -1), sc);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = a;
      const sy = h * clipTop, sh = h * (clipBottom - clipTop);
      if (sh > 1) g.drawImage(im, 0, H0 * clipTop, W0, H0 * (clipBottom - clipTop), -w / 2, -h / 2 + sy, w, sh);
      // each blow brightens the painting for a beat
      for (const [ms] of hits) { const p = seg(t, ms, ms + 160); if (p > 0 && p < 1 && sh > 1) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .45 * (1 - p) * a; g.drawImage(im, 0, H0 * clipTop, W0, H0 * (clipBottom - clipTop), -w / 2, -h / 2 + sy, w, sh); } }
      g.restore();
      for (const [ms, pw] of hits) if (pw >= .8) impact(g, t, ms, T.x, T.y, U, [P.col, "#ffffff", "#ffffff"], .8 * pw);
      flash(g, t, H, "#ffffff", .25);
    }
  }
  // v0.214.0: only the paintings of the Leaders in this match are fetched, when its board is first drawn. All 21 of them
  // (about 700 KB) used to come down with the title screen.
  let warmed = "";
  function warmMatch() {
    const ids = [...new Set([...Object.values(state?.players || {}).map((p) => p?.leaderId), ...(state?.units || []).filter((u) => u.type === "Leader").map((u) => u.leaderId || u.cardId)])].filter(Boolean), key = ids.join();
    if (key === warmed) return;
    warmed = key;
    if (artMode() === "painted") for (const p of Object.keys(PAINT)) if (ids.some((id) => p === id || p.startsWith(`${id}_`))) spriteOf(p);
  }
  if (typeof render === "function") {
    const draw = render;
    render = function () {
      const result = draw.apply(this, arguments);
      if (!matchDrawHeld()) try { warmMatch(); } catch {}
      return result;
    };
  }


  window.CornLeaderStrikes = {
    version: VERSION,
    has: (id) => !!MOVES[id],
    // "painted" (Midjourney art, the default) or "drawn" (canvas shapes, also the fallback while the art loads); ?strikeart= in the address.
    art: artMode,
    setArt(mode) { try { localStorage.setItem("cornStrikeArt", mode); } catch {} warmed = ""; warmMatch(); },
    // Plays the move; returns ms (at speed k) until the first blow lands.
    play(layer, id, S, T, k = 1) {
      const m = MOVES[id];
      if (!m || !layer) return 0;
      const U = Math.min(innerHeight * .56, 470);
      const dir = T.x >= S.x ? 1 : -1;
      const im = artMode() === "painted" ? spriteOf(id) : null;
      // a lead-in before the move itself (Seraphine's holy chant), drawn first; the move and its hits wait for it
      const lead = m.lead || 0;
      const go = () => {
        if (!layer.isConnected) return;
        try {
          if (im && im.ready && im.cv && PAINT[id].kind !== "own") playPainted(layer, id, S, T, U, dir, k, m.hits);
          else m.play(layer, S, T, U, dir, k);
        } catch (e) { console.warn("Leader strike:", e); }
      };
      if (lead) { try { m.leadIn(layer, S, T, U, dir, k, lead); } catch (e) { console.warn("Leader strike:", e); } setTimeout(go, lead * k); }
      else go();
      const snd = window.CornSoundMotion;
      snd?.play?.(`ls_${id}_start`, 0, 1);
      for (const [ms, power, sound] of m.hits) {
        setTimeout(() => shake(layer, power), (ms + lead) * k);
        snd?.play?.(`ls_${id}_${sound || "hit"}`, ((ms + lead) * k) / 1000, Math.min(1.4, power));
      }
      const first = m.hits.find(([, p]) => p >= .8) || m.hits[0];
      return Math.round((first[0] + lead) * k);
    }
  };
})();
