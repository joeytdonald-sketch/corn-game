// v0.171.1 — painted board tiles (2D and 3D).
//
// Each terrain has a clear palette colour with a painting laid over it for detail (four
// variants per terrain, picked per hex), soft blends where terrain changes, embers and flames
// on burning tiles, light-blue water on flooded tiles, a raised purple Mana Well with a
// floating gem, and an encampment picture on buildings. The 3D board bakes the same look into
// its textures (window.CornTilesTest). Looks only: no rule reads anything here.
// ?tilemode=a|b|c picks the older test looks; ?demo=1 adds sample sand patches and camps.
(function () {
  const ROOT = "assets/tiles/";
  const TILE_V = "0.171.0"; // new asset URLs carry the version so a CDN never keeps a stale 404
  const KEY = { Plains: "plains", Forest: "forest", Water: "water", Flood: "flood", Mountain: "mountain", Sand: "sand" };
  const NS = "http://www.w3.org/2000/svg";
  const hash = (q, r) => { let x = (q * 73856093) ^ (r * 19349663); x = (x ^ (x >>> 13)) * 1274126177; return Math.abs(x ^ (x >>> 16)); };
  const keyOf = (t) => KEY[t] || "plains";
  const urlFor = (key, h) => `${ROOT}tile_${key}_${hash(h.q, h.r) % 4}.webp?v=${TILE_V}`;
  const isWell = (h) => { try { return typeof v061IsManaWell === "function" && v061IsManaWell(h); } catch { return false; } };
  const inHeart = (h) => { try { return !!window.CornLeaderPresence?.inHeartland?.(h); } catch { return false; } };

  // Demo content for the test: a few sand patches and two encampments.
  const Q = new URLSearchParams(location.search);
  const DEMO = Q.get("demo") === "1"; // sample sand and camps, for screenshots only
  const key2 = (h) => `${h.q},${h.r}`;
  const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  const SAND_SEEDS = [{ q: 3, r: 1 }, { q: -3, r: -1 }, { q: 5, r: -6 }, { q: -5, r: 6 }];
  const CAMP_AT = [{ q: -2, r: 5 }, { q: 2, r: -5 }];
  if (DEMO && typeof terrainAt === "function") {
    const base = terrainAt;
    terrainAt = function (h) {
      const t = base.apply(this, arguments);
      if (h && t === "Plains" && SAND_SEEDS.some((s0) => dist(h, s0) <= 1)) return "Sand";
      return t;
    };
  }
  const camps = () => {
    try { const b = state?.buildings; if (b && Object.keys(b).length) return Object.values(b).map((x) => x.pos).filter(Boolean); } catch {}
    if (!DEMO) return [];
    return CAMP_AT.map((c0) => {
      const ring = [c0, ...DIRECTIONS.map((d) => ({ q: c0.q + d.q, r: c0.r + d.r })), ...DIRECTIONS.map((d) => ({ q: c0.q + 2 * d.q, r: c0.r + 2 * d.r }))];
      return ring.find((h) => { try { return isPlayableCell(h) && terrainAt(h) === "Plains" && !isWell(h); } catch { return false; } }) || c0;
    });
  };
  function corners(c) {
    const pts = [];
    for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); pts.push({ x: c.x + HEX_SIZE * Math.cos(a), y: c.y + HEX_SIZE * Math.sin(a) }); }
    return pts;
  }
  const TONE = {
    plains: "saturate(.85) contrast(.95) brightness(1.08)",
    forest: "saturate(.8) contrast(.92) brightness(1.05)",
    water: "hue-rotate(-12deg) saturate(.55) contrast(.9) brightness(.82)",
    flood: "saturate(.7) contrast(.9) brightness(.92)",
    mountain: "saturate(.75) contrast(.92)",
    sand: "saturate(.78) contrast(.92)",
  };
  const MODE = (new URLSearchParams(location.search).get("tilemode") || "c").toLowerCase();
  // v0.180.5 tile style test (?tilestyle= or localStorage cornTileStyle): "soft" is the v0.171 look
  // (blended edges); "crisp" keeps the paintings with hard hex edges and stronger colour; "framed"
  // gives every hex its own whole painting; "flat" is clear colour with a terrain symbol.
  // v0.180.7: crisp is the default (playtest pick), with the original raised tiles: the tile-language
  // walls, trees and mountains stand on it again.
  const STYLE = (Q.get("tilestyle") || localStorage.getItem("cornTileStyle") || "crisp").toLowerCase();
  const SOFT = STYLE === "soft";
  const TSIZE = () => HEX_SIZE * (MODE === "a" ? 2.2 : 4.4);
  // Option C palette: clear, distinct colour per terrain; texture supplies detail only.
  const PALETTE = { plains: "#c9a54a", forest: "#4e8a3c", water: "#3b8ab5", flood: "#4f8a8c", mountain: "#9a9488", sand: "#d8b77a" };
  const seedVariant = (k) => hash(k.length * 7, k.charCodeAt(0)) % 4;
  function ensurePatterns(defs) {
    for (const k of Object.values(KEY)) {
      const id = `ttp_${k}`;
      if (defs.querySelector(`#${id}`)) continue;
      const T = TSIZE();
      const p = MODE === "a"
        ? el("pattern", { id, patternUnits: "objectBoundingBox", patternContentUnits: "objectBoundingBox", width: 1, height: 1 })
        : el("pattern", { id, patternUnits: "userSpaceOnUse", width: T, height: T });
      const sz = MODE === "a" ? 1 : T;
      const tone = MODE === "c" ? "contrast(.85) brightness(1.15) saturate(1.05)" : (TONE[k] || "none");
      const href = `${ROOT}tile_${k}_${seedVariant(k)}.webp?v=${TILE_V}`;
      p.appendChild(el("image", { href, x: 0, y: 0, width: sz, height: sz, preserveAspectRatio: "xMidYMid slice", style: `filter:${tone}` }));
      defs.appendChild(p);
    }
  }
  // Flat style: one clear symbol per terrain, kept upright when the board turns.
  function symbol(k, c, h) {
    const s0 = HEX_SIZE, g = el("g", { transform: upRot(c), "pointer-events": "none" });
    const x = c.x, y = c.y, ink = "#2b1f10";
    const path = (d, attrs) => g.appendChild(el("path", Object.assign({ d, fill: "none", stroke: ink, "stroke-width": s0 * 0.07, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-opacity": "0.55" }, attrs || {})));
    if (k === "forest") {
      for (const [dx, dy, sc] of [[-0.3, 0.12, 0.85], [0.3, 0.12, 0.85], [0, -0.08, 1.05]]) {
        const bx = x + dx * s0, by = y + dy * s0 + 0.3 * s0 * sc, w = 0.24 * s0 * sc, ht = 0.6 * s0 * sc;
        g.appendChild(el("polygon", { points: `${bx - w},${by} ${bx},${by - ht} ${bx + w},${by}`, fill: "#244d1d", stroke: "#173512", "stroke-width": s0 * 0.03 }));
        g.appendChild(el("line", { x1: bx, y1: by, x2: bx, y2: by + 0.1 * s0, stroke: "#4a2e14", "stroke-width": s0 * 0.06 }));
      }
    } else if (k === "mountain") {
      const p = (bx, base, w, ht) => {
        g.appendChild(el("polygon", { points: `${bx - w},${base} ${bx},${base - ht} ${bx + w},${base}`, fill: "#6d665a", stroke: "#3a342b", "stroke-width": s0 * 0.03 }));
        g.appendChild(el("polygon", { points: `${bx - w * 0.32},${base - ht * 0.68} ${bx},${base - ht} ${bx + w * 0.32},${base - ht * 0.68}`, fill: "#f4f1ea" }));
      };
      p(x - 0.25 * s0, y + 0.38 * s0, 0.36 * s0, 0.6 * s0); p(x + 0.18 * s0, y + 0.38 * s0, 0.44 * s0, 0.82 * s0);
    } else if (k === "water" || k === "flood") {
      const wave = (yy) => path(`M${x - 0.45 * s0},${yy} q${0.11 * s0},${-0.13 * s0} ${0.225 * s0},0 t${0.225 * s0},0 t${0.225 * s0},0 t${0.225 * s0},0`, { stroke: "#e8f6ff", "stroke-opacity": "0.85" });
      wave(y - 0.15 * s0); wave(y + 0.15 * s0);
      if (k === "flood") for (const dx of [-0.3, 0, 0.3]) path(`M${x + dx * s0},${y + 0.45 * s0} l0,${-0.18 * s0}`, { stroke: "#d8b84a", "stroke-opacity": "0.9" });
    } else if (k === "sand") {
      path(`M${x - 0.45 * s0},${y + 0.1 * s0} q${0.22 * s0},${-0.22 * s0} ${0.45 * s0},0 q${0.22 * s0},${-0.18 * s0} ${0.45 * s0},0`);
      path(`M${x - 0.3 * s0},${y + 0.32 * s0} q${0.3 * s0},${-0.2 * s0} ${0.6 * s0},0`);
    } else {
      for (const dx of [-0.22, 0, 0.22]) {
        const bx = x + dx * s0, by = y + 0.3 * s0;
        path(`M${bx},${by} l0,${-0.48 * s0}`, { stroke: "#7a5a1c", "stroke-opacity": "0.6", "stroke-width": s0 * 0.04 });
        g.appendChild(el("ellipse", { cx: bx, cy: by - 0.5 * s0, rx: 0.05 * s0, ry: 0.13 * s0, fill: "#8a6418", "fill-opacity": "0.6" }));
      }
    }
    return g;
  }
  function hexPoly(c, extra) { return el("polygon", Object.assign({ points: corners(c).map((p) => `${p.x},${p.y}`).join(" ") }, extra || {})); }
  function upRot(c) {
    const g = document.querySelector("#boardOrientationGroupV053");
    const m = /rotate\(\s*(-?[\d.]+)/.exec(g?.getAttribute("transform") || "");
    const a = m ? parseFloat(m[1]) : 0;
    return a ? `rotate(${-a} ${c.x} ${c.y})` : "";
  }
  function el(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function tileImage(href, c, clipId, extra) {
    return el("image", Object.assign({ href, x: c.x - HEX_SIZE * 1.1, y: c.y - HEX_SIZE * 1.1, width: HEX_SIZE * 2.2, height: HEX_SIZE * 2.2, preserveAspectRatio: "xMidYMid slice", "clip-path": `url(#${clipId})` }, extra || {}));
  }

  // v0.214.0: in the default look these per-tile pictures are only marks for the painting below (hidden), so they name the
  // picture that is painted and nothing extra is fetched (plains_0 and mountain_0, 164 KB, came down for nothing).
  v055TileImageForTerrain = function (t) { const k = keyOf(t); return `${ROOT}tile_${k}_${MODE === "c" ? seedVariant(k) : 0}.webp?v=${TILE_V}`; };
  const base = v055EnsureSyncedTileArt;
  v055EnsureSyncedTileArt = function () {
    base.apply(this, arguments);
    const art = svg.querySelector("#v055SyncedTileArt");
    const defs = svg.querySelector("#v055SyncedTileClipDefs");
    if (!art || !defs) return;
    ensurePatterns(defs);
    const fills = el("g", { id: "tileTestFills", style: "isolation:isolate" });
    const blend = el("g", { id: "tileTestBlend" });
    const marks = el("g", { id: "tileTestMarks" });
    for (const img of art.querySelectorAll("image[data-hex]")) {
      const [q, r] = img.getAttribute("data-hex").split(",").map(Number);
      const h = { q, r };
      const t = terrainAt(h);
      img.style.setProperty("display", "none", "important");
      const c = axialToPixel(h);
      // Flood: the land it drowned, under painted shallow water.
      let drawKey = keyOf(t);
      const flooded = MODE === "c" && drawKey === "flood";
      if (flooded) {
        let b = "plains";
        try { const fb = state.floodBaseTerrain?.[`${q},${r}`]; if (fb && PALETTE[keyOf(fb)] && keyOf(fb) !== "water") b = keyOf(fb); } catch {}
        drawKey = b;
      }
      if (STYLE === "framed") {
        fills.appendChild(el("image", { href: urlFor(keyOf(t), h), x: c.x - HEX_SIZE * 1.02, y: c.y - HEX_SIZE * 1.02, width: HEX_SIZE * 2.04, height: HEX_SIZE * 2.04, preserveAspectRatio: "xMidYMid slice", "clip-path": `url(#${v055ClipIdForHex(h)})`, style: "filter:saturate(1.15) contrast(1.1)" }));
      } else {
        if (MODE === "c") fills.appendChild(hexPoly(c, { fill: PALETTE[drawKey] }));
        if (STYLE !== "flat") fills.appendChild(hexPoly(c, { fill: `url(#ttp_${drawKey})`, style: MODE === "c" ? `mix-blend-mode:luminosity;opacity:${STYLE === "crisp" ? .42 : .72}` : "" }));
      }
      if (STYLE === "flat") fills.appendChild(symbol(keyOf(t), c, h));
      if (flooded) {
        fills.appendChild(hexPoly(c, { fill: "#5fb8e0", "fill-opacity": "0.62" }));
        fills.appendChild(hexPoly(c, { fill: "#8fd3ee", "fill-opacity": "0.25", style: "mix-blend-mode:screen" }));
        fills.appendChild(hexPoly(c, { fill: "url(#ttp_water)", style: "mix-blend-mode:overlay;opacity:.45" }));
        fills.appendChild(hexPoly(c, { fill: "none", stroke: "#bfe9f2", "stroke-width": HEX_SIZE * 0.06, "stroke-opacity": "0.55", transform: `translate(${c.x} ${c.y}) scale(.86) translate(${-c.x} ${-c.y})` }));
        const k = HEX_SIZE;
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4 + q, rr2 = (0.35 + ((i * 37 + q * 11 + r * 7) % 10) / 20) * k;
          const x = c.x + Math.cos(a) * rr2, y = c.y + Math.sin(a) * rr2;
          fills.appendChild(el("line", { x1: x, y1: y, x2: x + k * 0.03, y2: y - k * 0.16, stroke: "#cdb56a", "stroke-width": k * 0.025, "stroke-linecap": "round", opacity: "0.85", transform: upRot({ x, y }) }));
        }
      }
      const clipId = v055ClipIdForHex(h);
      const cs = corners(c);
      if (!SOFT) {
        // Hard edges: a dark outline with a light inner bevel, no blending into neighbours.
        marks.appendChild(hexPoly(c, { fill: "none", stroke: "#1d150b", "stroke-opacity": "0.7", "stroke-width": HEX_SIZE * 0.06 }));
        marks.appendChild(hexPoly(c, { fill: "none", stroke: "#fff6dc", "stroke-opacity": "0.28", "stroke-width": HEX_SIZE * 0.03, transform: `translate(${c.x} ${c.y}) scale(.92) translate(${-c.x} ${-c.y})` }));
      }
      DIRECTIONS.forEach((d, i) => {
        const n = { q: q + d.q, r: r + d.r };
        if (typeof isPlayableCell === "function" && !isPlayableCell(n)) return;
        const nt = terrainAt(n);
        if (!nt || keyOf(nt) === keyOf(t)) return;
        const nc = axialToPixel(n);
        const mid = { x: (c.x + nc.x) / 2, y: (c.y + nc.y) / 2 };
        const to = { x: mid.x + (c.x - mid.x) * 0.62, y: mid.y + (c.y - mid.y) * 0.62 };
        const gid = `tt_g_${q}_${r}_${i}`.replace(/-/g, "m"), mid_ = `tt_m_${q}_${r}_${i}`.replace(/-/g, "m");
        const g = el("linearGradient", { id: gid, gradientUnits: "userSpaceOnUse", x1: mid.x, y1: mid.y, x2: to.x, y2: to.y });
        g.appendChild(el("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": "1" }));
        g.appendChild(el("stop", { offset: "0.55", "stop-color": "#fff", "stop-opacity": "0.5" }));
        g.appendChild(el("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": "0" }));
        const m = el("mask", { id: mid_, maskUnits: "userSpaceOnUse", x: c.x - 2 * HEX_SIZE, y: c.y - 2 * HEX_SIZE, width: 4 * HEX_SIZE, height: 4 * HEX_SIZE });
        const a = cs.reduce((best, p, k) => (Math.hypot(p.x - mid.x, p.y - mid.y) < Math.hypot(cs[best].x - mid.x, cs[best].y - mid.y) ? k : best), 0);
        const p1 = cs[a], p2 = [cs[(a + 1) % 6], cs[(a + 5) % 6]].sort((u, v) => Math.hypot(u.x - mid.x, u.y - mid.y) - Math.hypot(v.x - mid.x, v.y - mid.y))[0];
        m.appendChild(el("polygon", { points: `${c.x},${c.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`, fill: `url(#${gid})` }));
        defs.appendChild(g); defs.appendChild(m);
        if (!SOFT) return;
        if (MODE === "c") blend.appendChild(hexPoly(c, { fill: PALETTE[keyOf(nt)], mask: `url(#${mid_})`, opacity: ".45" }));
        else blend.appendChild(hexPoly(c, { fill: `url(#ttp_${keyOf(nt)})`, mask: `url(#${mid_})` }));
      });
      if (inHeart(h)) marks.appendChild(hexPoly(c, { fill: "#d2475f", "fill-opacity": "0.26", style: "mix-blend-mode:normal" }));
      if (MODE === "c" && STYLE === "soft" && (keyOf(t) === "mountain" || keyOf(t) === "forest")) {
        const gid2 = `tt_r_${keyOf(t)}`;
        if (!defs.querySelector(`#${gid2}`)) {
          const rg = el("radialGradient", { id: gid2, cx: "0.38", cy: "0.34", r: "0.75" });
          const mtn = keyOf(t) === "mountain";
          rg.appendChild(el("stop", { offset: "0", "stop-color": mtn ? "#ffffff" : "#e8f5c8", "stop-opacity": mtn ? "0.55" : "0.18" }));
          rg.appendChild(el("stop", { offset: "0.45", "stop-color": "#ffffff", "stop-opacity": "0" }));
          rg.appendChild(el("stop", { offset: "1", "stop-color": "#000000", "stop-opacity": mtn ? "0.4" : "0.15" }));
          defs.appendChild(rg);
        }
        fills.appendChild(hexPoly(c, { fill: `url(#${gid2})` }));
        const k = HEX_SIZE, rr = (n) => (hash(q * 7 + n, r * 13 - n) % 1000) / 1000;
        if (keyOf(t) === "mountain") {
          // Two or three painted peaks: lit left face, shaded right face, snow cap.
          const peaks = [[-0.28, 0.42, 0.78, 0.5], [0.3, 0.46, 0.62, 0.42], [0.02, 0.5, 0.95, 0.56]];
          const mg = el("g", { transform: upRot(c) }); fills.appendChild(mg);
          const order = rr(1) < 0.5 ? [0, 1, 2] : [1, 0, 2];
          for (const i of order) {
            const [px, by, ph, pw] = peaks[i];
            const bx = c.x + (px + (rr(i + 3) - 0.5) * 0.12) * k, base = c.y + by * k, top = { x: bx + (rr(i + 5) - 0.5) * 0.1 * k, y: base - ph * k };
            const L = { x: bx - pw * k, y: base }, R = { x: bx + pw * k, y: base }, M = { x: bx + 0.05 * k, y: base };
            mg.appendChild(el("polygon", { points: `${L.x},${L.y} ${top.x},${top.y} ${R.x},${R.y}`, fill: "url(#ttp_mountain)" }));
            mg.appendChild(el("polygon", { points: `${L.x},${L.y} ${top.x},${top.y} ${R.x},${R.y}`, fill: "#bdb6aa", "fill-opacity": "0.55", style: "mix-blend-mode:multiply" }));
            mg.appendChild(el("polygon", { points: `${top.x},${top.y} ${R.x},${R.y} ${M.x},${M.y}`, fill: "#2c2822", "fill-opacity": "0.42" }));
            const sl = 0.3;
            const s1 = { x: top.x + (L.x - top.x) * sl, y: top.y + (L.y - top.y) * sl }, s2 = { x: top.x + (R.x - top.x) * sl, y: top.y + (R.y - top.y) * sl };
            const mid = { x: top.x + (M.x - top.x) * (sl * 1.25), y: top.y + (M.y - top.y) * (sl * 1.25) };
            mg.appendChild(el("polygon", { points: `${s1.x},${s1.y} ${top.x},${top.y} ${s2.x},${s2.y} ${mid.x + 0.06 * k},${mid.y - 0.02 * k} ${mid.x - 0.05 * k},${mid.y + 0.04 * k}`, fill: "#f6f4ee", "fill-opacity": "0.92" }));
            mg.appendChild(el("polygon", { points: `${L.x},${L.y} ${top.x},${top.y} ${R.x},${R.y}`, fill: "none", stroke: "#2a241c", "stroke-opacity": "0.45", "stroke-width": k * 0.025, "stroke-linejoin": "round" }));
          }
        } else {
          // Treetops: clusters of painted canopies with a soft shadow.
          if (!defs.querySelector("#tt_canopy")) {
            const cg = el("radialGradient", { id: "tt_canopy", cx: "0.38", cy: "0.35", r: "0.7" });
            cg.appendChild(el("stop", { offset: "0", "stop-color": "#b3dc86" }));
            cg.appendChild(el("stop", { offset: "0.55", "stop-color": "#62a04a" }));
            cg.appendChild(el("stop", { offset: "1", "stop-color": "#356a2c" }));
            defs.appendChild(cg);
          }
          const n = 7;
          for (let i = 0; i < n; i++) {
            const a = i * 2.39996 + rr(i) * 0.8, rad = 0.12 + 0.52 * Math.sqrt((i + 0.5) / n);
            const x = c.x + Math.cos(a) * rad * k, y = c.y + Math.sin(a) * rad * k, R = (0.2 + rr(i + 9) * 0.08) * k;
            fills.appendChild(el("circle", { cx: x + R * 0.25, cy: y + R * 0.3, r: R, fill: "#10200c", "fill-opacity": "0.28" }));
            fills.appendChild(el("circle", { cx: x, cy: y, r: R, fill: "url(#tt_canopy)" }));
            fills.appendChild(el("circle", { cx: x, cy: y, r: R, fill: "url(#ttp_forest)", "fill-opacity": "0.45", style: "mix-blend-mode:overlay" }));
          }
        }
      }
      let aflame = false;
      try { aflame = !!window.CornDaemons?.isAflame?.(h); } catch {}
      if (MODE === "c" && aflame) {
        if (!defs.querySelector("#tt_ember")) {
          const eg = el("radialGradient", { id: "tt_ember" });
          eg.appendChild(el("stop", { offset: "0", "stop-color": "#2a140a", "stop-opacity": "0.9" }));
          eg.appendChild(el("stop", { offset: "0.7", "stop-color": "#3a1a0a", "stop-opacity": "0.75" }));
          eg.appendChild(el("stop", { offset: "1", "stop-color": "#ff6a1a", "stop-opacity": "0.55" }));
          const fg = el("linearGradient", { id: "tt_flame", x1: "0", y1: "1", x2: "0", y2: "0" });
          fg.appendChild(el("stop", { offset: "0", "stop-color": "#fff3b0" }));
          fg.appendChild(el("stop", { offset: "0.35", "stop-color": "#ffb02e" }));
          fg.appendChild(el("stop", { offset: "0.75", "stop-color": "#f0521a" }));
          fg.appendChild(el("stop", { offset: "1", "stop-color": "#b81e08", "stop-opacity": "0" }));
          defs.appendChild(eg); defs.appendChild(fg);
        }
        marks.appendChild(hexPoly(c, { fill: "url(#tt_ember)" }));
        const k = HEX_SIZE, fgp = el("g", { transform: upRot(c), class: "tt-fire" });
        // glowing cracks
        for (let i = 0; i < 5; i++) {
          const a = i * 1.3 + q * 0.7, x0 = c.x + Math.cos(a) * k * 0.2, y0 = c.y + Math.sin(a) * k * 0.2;
          fgp.appendChild(el("polyline", { points: `${x0},${y0} ${x0 + Math.cos(a) * k * 0.25},${y0 + Math.sin(a + 0.6) * k * 0.2} ${x0 + Math.cos(a - 0.4) * k * 0.5},${y0 + Math.sin(a) * k * 0.45}`, fill: "none", stroke: "#ff8a2a", "stroke-width": k * 0.03, opacity: "0.8" }));
        }
        const spots = [[-0.35, 0.25, 0.9], [0.05, 0.05, 1.25], [0.38, 0.3, 0.8], [-0.1, 0.45, 0.7], [0.28, -0.25, 0.65]];
        spots.forEach(([dx, dy, sc], i) => {
          const bx = c.x + dx * k, by = c.y + dy * k, wd = 0.17 * k * sc, ht = 0.6 * k * sc;
          const d = `M${bx - wd},${by} C${bx - wd * 1.1},${by - ht * 0.45} ${bx - wd * 0.1},${by - ht * 0.7} ${bx - wd * 0.1},${by - ht} C${bx + wd * 0.4},${by - ht * 0.62} ${bx + wd * 1.15},${by - ht * 0.42} ${bx + wd},${by} Z`;
          fgp.appendChild(el("path", { d, fill: "url(#tt_flame)", class: `tt-fl tt-fl${i % 3}`, style: `transform-origin:${bx}px ${by}px` }));
        });
        marks.appendChild(fgp);
      }
      if (camps().some((p0) => p0.q === q && p0.r === r)) {
        const cid = `tt_c_${q}_${r}`.replace(/-/g, "m"), mk = `tt_cm_${q}_${r}`.replace(/-/g, "m");
        const rg = el("radialGradient", { id: mk + "g" });
        rg.appendChild(el("stop", { offset: "0.5", "stop-color": "#fff", "stop-opacity": "1" }));
        rg.appendChild(el("stop", { offset: "0.64", "stop-color": "#fff", "stop-opacity": "0" }));
        const m = el("mask", { id: mk, maskUnits: "userSpaceOnUse", x: c.x - 2 * HEX_SIZE, y: c.y - 2 * HEX_SIZE, width: 4 * HEX_SIZE, height: 4 * HEX_SIZE });
        m.appendChild(el("circle", { cx: c.x, cy: c.y, r: HEX_SIZE * 1.35, fill: `url(#${mk}g)` }));
        const cp = el("clipPath", { id: cid, clipPathUnits: "userSpaceOnUse" }); cp.appendChild(hexPoly(c));
        defs.appendChild(rg); defs.appendChild(m); defs.appendChild(cp);
        const gimg = el("g", { "clip-path": `url(#${cid})` });
        const gr2 = el("g", { transform: upRot(c) }); gimg.appendChild(gr2);
        gr2.appendChild(el("image", { href: `${ROOT}tile_encampment_2.webp?v=${TILE_V}`, x: c.x - HEX_SIZE * 1.35, y: c.y - HEX_SIZE * 1.42, width: HEX_SIZE * 2.7, height: HEX_SIZE * 2.7, mask: `url(#${mk})` }));
        marks.appendChild(gimg);
      }
      if (isWell(h)) {
        // The purple Mana Well, drawn with depth: a stone well, a glowing pool, a floating gem.
        let holder = null;
        try { const w = v061ManaWellAt(h); holder = w ? v061ManaWellController(w) : null; } catch {}
        const SEAT = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
        const rim = holder ? SEAT[holder] || "#f2c94c" : "#f2c94c";
        if (!defs.querySelector("#tt_wg")) {
          const mk = (tag, id, attrs, stops) => { const g = el(tag, Object.assign({ id }, attrs)); stops.forEach(([o, c2, op]) => g.appendChild(el("stop", { offset: o, "stop-color": c2, "stop-opacity": op ?? 1 }))); defs.appendChild(g); };
          mk("radialGradient", "tt_wg", { cx: "50%", cy: "50%", r: "62%" }, [["0", "#fff3b0"], ["0.2", "#a688ff"], ["0.6", "#3f2380"], ["1", "#1b0f38"]]);
          mk("linearGradient", "tt_wstone", { x1: "0", y1: "0", x2: "0", y2: "1" }, [["0", "#e6dcc4"], ["1", "#8a7d66"]]);
          mk("linearGradient", "tt_wside", { x1: "0", y1: "0", x2: "1", y2: "0" }, [["0", "#4d4436"], ["0.35", "#8f826b"], ["0.7", "#6a5f4d"], ["1", "#3b3329"]]);
          mk("radialGradient", "tt_wpool", { cx: "45%", cy: "40%", r: "60%" }, [["0", "#f6ecff"], ["0.3", "#c2a0ff"], ["0.75", "#6a3fd0"], ["1", "#2a1460"]]);
          mk("linearGradient", "tt_wbeam", { x1: "0", y1: "1", x2: "0", y2: "0" }, [["0", "#d8c2ff", "0.75"], ["1", "#d8c2ff", "0"]]);
        }
        const k = HEX_SIZE;
        if (!defs.querySelector("#tt_whalo")) {
          const hg = el("radialGradient", { id: "tt_whalo" });
          [["0", "#ffffff", 0.95], ["0.25", "#c9f3ff", 0.7], ["1", "#8f6bff", 0]].forEach(([o, c2, op]) => hg.appendChild(el("stop", { offset: o, "stop-color": c2, "stop-opacity": op })));
          defs.appendChild(hg);
        }
        marks.appendChild(hexPoly(c, { fill: "url(#tt_wg)", class: "tt-wground" }));
        marks.appendChild(el("polygon", { points: corners(c).map((p) => `${c.x + (p.x - c.x) * 0.84},${c.y + (p.y - c.y) * 0.84}`).join(" "), fill: "none", stroke: "#f2c94c", "stroke-width": 1.4, "stroke-opacity": 0.7, "stroke-dasharray": "4 3" }));
        const g = el("g", { transform: upRot(c), class: "tt-well" });
        const cx = c.x, cy = c.y + 0.04 * k, rx = 0.6 * k, ry = 0.24 * k, hgt = 0.22 * k; // high enough that the +1 Mana label sits below it
        // standing stones behind the well, with glowing rune caps
        const stone = (sx, sy, sh) => {
          g.appendChild(el("path", { d: `M${sx - 0.06 * k},${sy} L${sx - 0.05 * k},${sy - sh} L${sx + 0.05 * k},${sy - sh - 0.02 * k} L${sx + 0.06 * k},${sy} Z`, fill: "url(#tt_wside)", stroke: "#2e271e", "stroke-width": 0.7 }));
          g.appendChild(el("rect", { x: sx - 0.025 * k, y: sy - sh + 0.05 * k, width: 0.05 * k, height: 0.07 * k, rx: 0.01 * k, fill: "#d9c2ff", class: "tt-rune" }));
        };
        stone(cx - 0.62 * k, cy - 0.02 * k, 0.4 * k); stone(cx + 0.62 * k, cy - 0.02 * k, 0.4 * k);
        stone(cx - 0.36 * k, cy - 0.2 * k, 0.36 * k); stone(cx + 0.36 * k, cy - 0.2 * k, 0.36 * k);
        g.appendChild(el("ellipse", { cx: cx + 0.06 * k, cy: cy + hgt + 0.06 * k, rx: rx * 1.08, ry: ry * 1.08, fill: "#000", "fill-opacity": "0.45" }));
        g.appendChild(el("path", { d: `M${cx - rx},${cy} L${cx - rx},${cy + hgt} A${rx},${ry} 0 0 0 ${cx + rx},${cy + hgt} L${cx + rx},${cy} Z`, fill: "url(#tt_wside)" }));
        for (let i = 1; i < 7; i++) { const x = cx - rx + (2 * rx * i) / 7; const yy = ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2)); g.appendChild(el("line", { x1: x + (i % 2 ? 0 : 0), y1: cy + yy + (i % 2 ? hgt * 0.5 : 0), x2: x, y2: cy + yy + (i % 2 ? hgt : hgt * 0.5), stroke: "#2e271e", "stroke-opacity": "0.55", "stroke-width": 0.9 })); }
        g.appendChild(el("path", { d: `M${cx - rx},${cy + hgt * 0.5} A${rx},${ry} 0 0 0 ${cx + rx},${cy + hgt * 0.5}`, fill: "none", stroke: "#2e271e", "stroke-opacity": "0.5", "stroke-width": 0.9 }));
        g.appendChild(el("ellipse", { cx, cy, rx, ry, fill: "url(#tt_wstone)", stroke: "#4a4033", "stroke-width": 1 }));
        g.appendChild(el("ellipse", { cx, cy: cy + 0.012 * k, rx: rx * 0.78, ry: ry * 0.72, fill: "url(#tt_wpool)", class: "tt-pool" }));
        g.appendChild(el("path", { d: `M${cx - rx * 0.55},${cy} L${cx - 0.1 * k},${cy - 0.8 * k} L${cx + 0.1 * k},${cy - 0.8 * k} L${cx + rx * 0.55},${cy} Z`, fill: "url(#tt_wbeam)", style: "mix-blend-mode:screen", class: "tt-beam" }));
        const gy = cy - 0.5 * k;
        g.appendChild(el("circle", { cx, cy: gy, r: 0.34 * k, fill: "url(#tt_whalo)", style: "mix-blend-mode:screen", class: "tt-beam" }));
        const gem = el("g", { class: "tt-gem" });
        const gs = 1.3;
        const T = { x: cx, y: gy - 0.24 * k * gs }, R = { x: cx + 0.14 * k * gs, y: gy - 0.06 * k * gs }, B = { x: cx, y: gy + 0.22 * k * gs }, L = { x: cx - 0.14 * k * gs, y: gy - 0.06 * k * gs }, M = { x: cx + 0.02 * k * gs, y: gy - 0.06 * k * gs };
        const tri = (a2, b2, c2, f) => gem.appendChild(el("polygon", { points: `${a2.x},${a2.y} ${b2.x},${b2.y} ${c2.x},${c2.y}`, fill: f }));
        tri(T, L, M, "#e6fbff"); tri(T, M, R, "#8fe4ff"); tri(L, B, M, "#5cc8f0"); tri(M, B, R, "#2f8fc4");
        gem.appendChild(el("polygon", { points: `${T.x},${T.y} ${R.x},${R.y} ${B.x},${B.y} ${L.x},${L.y}`, fill: "none", stroke: "#fff6c8", "stroke-width": 1.5 }));
        g.appendChild(gem);
        marks.appendChild(g);
        marks.appendChild(hexPoly(c, { fill: "none", stroke: rim, "stroke-width": 4.2, class: holder ? "tt-wrim held" : "tt-wrim" }));
      }
    }
    art.appendChild(fills);
    art.appendChild(blend);
    art.appendChild(marks);
  };
  // 3D: bake option-C textures (palette + painted luminosity) on a canvas, world-aligned per hex.
  const baked = {}, clones = {};
  function bake(THREE, k) {
    if (baked[k]) return baked[k];
    const cv = document.createElement("canvas"); cv.width = cv.height = 1024;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    const img = new Image();
    img.onload = () => {
      const g = cv.getContext("2d");
      g.fillStyle = PALETTE[k] || "#888"; g.fillRect(0, 0, 1024, 1024);
      g.globalCompositeOperation = "luminosity"; g.globalAlpha = 0.85; g.filter = "contrast(.8)";
      g.drawImage(img, 0, 0, 1024, 1024);
      tex.needsUpdate = true;
      for (const c of clones[k] || []) c.needsUpdate = true;
    };
    img.src = `${ROOT}tile_${k}_${seedVariant(k)}.webp?v=${TILE_V}`;
    clones[k] = [];
    return (baked[k] = tex);
  }
  function tex3d(THREE, k, w) {
    if (MODE !== "c" || !PALETTE[k]) return null;
    const b = bake(THREE, k), T = 4.4, R = 0.99;
    const t = b.clone(); clones[k].push(t);
    t.repeat.set((2 * R) / T, (2 * R) / T);
    t.offset.set((w.x - R) / T, (-w.z - R) / T);
    t.needsUpdate = true;
    return t;
  }
  // v0.177.1: the painted tiles (about 3,300 SVG nodes with their clip paths, masks and gradients) were
  // rebuilt on every redraw, a quarter of each render. They only change with the terrain, flood, fire,
  // Encampments, Mana Well holders, the Heartland or the board's turn, so they are built once per
  // look and the saved layer is put back on other redraws.
  const buildTiles = v055EnsureSyncedTileArt;
  let tileCache = null;
  function tileSignature(og) {
    let sig = `${MODE}|${STYLE}|${HEX_SIZE}|${og?.getAttribute("transform") || ""}|`;
    const campKeys = new Set(camps().map((c0) => `${c0.q},${c0.r}`));
    let floods = null;
    try { floods = state?.floodBaseTerrain || null; } catch {}
    for (const h of allCells()) {
      const k = `${h.q},${h.r}`;
      let fire = false, holder = "";
      try { fire = !!window.CornDaemons?.isAflame?.(h); } catch {}
      if (isWell(h)) { try { const w = v061ManaWellAt(h); holder = (w && v061ManaWellController(w)) || "-"; } catch { holder = "?"; } }
      sig += `${k}:${terrainAt(h)}${floods?.[k] ? "/" + floods[k] : ""}${fire ? "!" : ""}${campKeys.has(k) ? "c" : ""}${holder ? "w" + holder : ""}${inHeart(h) ? "h" : ""};`;
    }
    return sig;
  }
  v055EnsureSyncedTileArt = function () {
    if (typeof svg === "undefined" || !svg) return;
    const og = svg.querySelector("#boardOrientationGroupV053") || svg;
    let sig = null;
    try { sig = tileSignature(og); } catch { sig = null; }
    if (sig && tileCache && tileCache.sig === sig && tileCache.art && tileCache.defs) {
      const curArt = svg.querySelector("#v055SyncedTileArt"), curDefs = svg.querySelector("#v055SyncedTileClipDefs");
      if (curArt && curArt !== tileCache.art) curArt.remove();
      if (curDefs && curDefs !== tileCache.defs) curDefs.remove();
      let defs = svg.querySelector("defs");
      if (!defs) { defs = document.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
      if (tileCache.defs.parentNode !== defs) defs.appendChild(tileCache.defs);
      if (tileCache.art.parentNode !== og) {
        const first = Array.from(og.childNodes).find((n) => n.nodeType === 1 && n.id !== "v055SyncedTileArt" && String(n.tagName).toLowerCase() !== "defs");
        og.insertBefore(tileCache.art, first || og.firstChild);
      }
      if (typeof v053ApplyBoardOrientation === "function") v053ApplyBoardOrientation();
      return;
    }
    const result = buildTiles.apply(this, arguments);
    tileCache = sig ? { sig, art: svg.querySelector("#v055SyncedTileArt"), defs: svg.querySelector("#v055SyncedTileClipDefs") } : null;
    return result;
  };
  // ---- v0.181.2: the 3D board's stone tablet, under the flat 2D board ---------------------------
  // The same carved face (rune band, six faction emblems, lichen and cracks, from board3d.js), a
  // lip of laid stone, and plain stone hexes carrying the grid out to the band, sliced off there.
  // Built once per board shape; it never changes during a match.
  let tablet = null;
  function ensureTablet(og) {
    const face = window.CornBoard3D?.tabletFace, stoneCv = window.CornBoard3D?.stoneCanvas;
    if (!face || !stoneCv || !og) return;
    let cells;
    try { cells = allCells(); } catch { return; }
    if (!cells?.length) return;
    const C = axialToPixel({ q: 0, r: 0 }), U = HEX_SIZE;
    const world = (h) => { const p = axialToPixel(h); return { x: (p.x - C.x) / U, z: (p.y - C.y) / U }; };
    const boardR = Math.max(...cells.map((h) => { const w = world(h); return Math.hypot(w.x, w.z); })) + 0.95;
    const Ro = boardR + 1.35;
    const key = `${cells.length}|${Ro.toFixed(3)}|${U}|${C.x},${C.y}`;
    if (!tablet || tablet.key !== key) {
      // v0.186.13: the board keeps these between redraws now, so take the old shape's away
      if (tablet) { try { tablet.node.remove(); tablet.sunk?.remove(); } catch {} }
      const { cv, lipIn, r0 } = face(Ro);
      const g = el("g", { id: "stoneTabletV181", "pointer-events": "none" });
      const defs = el("defs", {});
      // a big hexagon, pointy at the top, centred on the board (radius in hex units)
      const bigHex = (rad) => Array.from({ length: 6 }, (_, k) => { const th = k * Math.PI / 3; return `${C.x + rad * Math.sin(th) * U},${C.y - rad * Math.cos(th) * U}`; }).join(" ");
      defs.appendChild(el("clipPath", { id: "stTabClip" })).appendChild(el("polygon", { points: bigHex(lipIn + 0.02) }));
      defs.appendChild(el("clipPath", { id: "stBandClip" })).appendChild(el("polygon", { points: bigHex(r0 - 0.03) }));
      const blocks = stoneCv(512, 5, "#7d8187", { cracks: 6, lichen: 18 }).cv;
      const pat = el("pattern", { id: "stBlockPat", patternUnits: "userSpaceOnUse", width: U * 6, height: U * 6 });
      pat.appendChild(el("image", { href: blocks.toDataURL("image/jpeg", 0.82), width: U * 6, height: U * 6 }));
      defs.appendChild(pat);
      const big = stoneCv(1024, 19, "#8b8f95", { cracks: 26, lichen: 36 }).cv;
      const pat2 = el("pattern", { id: "stHexPat", patternUnits: "userSpaceOnUse", width: U * 9, height: U * 9 });
      pat2.appendChild(el("image", { href: big.toDataURL("image/jpeg", 0.82), width: U * 9, height: U * 9 }));
      defs.appendChild(pat2);
      g.appendChild(defs);
      // the lip, with a shadow under it, then the carved face inside it
      g.appendChild(el("polygon", { points: bigHex(Ro + 0.12), fill: "rgba(0,0,0,.45)", style: "filter:blur(6px)" }));
      g.appendChild(el("polygon", { points: bigHex(Ro), fill: "url(#stBlockPat)", stroke: "#2c2e31", "stroke-width": 3 }));
      g.appendChild(el("polygon", { points: bigHex(Ro), fill: "#c4c9d1", "fill-opacity": ".18" }));
      for (let k = 0; k < 6; k++) { // joints between the lip's blocks and the corner stones
        const th = k * Math.PI / 3, th2 = (k + 1) * Math.PI / 3;
        const n = Math.max(3, Math.round((Ro * 1.0) / 1.3));
        for (let i = 1; i < n; i++) {
          const t = i / n, ix = (rad) => [Math.sin(th) * rad * (1 - t) + Math.sin(th2) * rad * t, Math.cos(th) * rad * (1 - t) + Math.cos(th2) * rad * t];
          const [ax, ay] = ix(Ro), [bx, by] = ix(lipIn);
          g.appendChild(el("line", { x1: C.x + ax * U, y1: C.y - ay * U, x2: C.x + bx * U, y2: C.y - by * U, stroke: "rgba(25,26,28,.7)", "stroke-width": 2 }));
        }
        const cx = C.x + Math.sin(th) * (Ro + lipIn) / 2 * U, cy = C.y - Math.cos(th) * (Ro + lipIn) / 2 * U, rr = (Ro - lipIn) * 0.62 * U;
        g.appendChild(el("polygon", { points: Array.from({ length: 6 }, (_, j) => { const a = j * Math.PI / 3 + Math.PI / 6; return `${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`; }).join(" "), fill: "url(#stBlockPat)", stroke: "#2c2e31", "stroke-width": 2.5 }));
      }
      g.appendChild(el("image", { href: cv.toDataURL("image/jpeg", 0.86), x: C.x - Ro * U, y: C.y - Ro * U, width: 2 * Ro * U, height: 2 * Ro * U, "clip-path": "url(#stTabClip)", preserveAspectRatio: "none", style: "filter:brightness(.92) contrast(1.05)" }));
      g.appendChild(el("polygon", { points: bigHex(lipIn + 0.02), fill: "none", stroke: "rgba(20,21,23,.55)", "stroke-width": 5 }));
      // stone hexes out to the band (as in 3D: anything reaching into the field is laid, then cut)
      const have = new Set(cells.map((h) => `${h.q},${h.r}`));
      const inside = (x, z, R) => { const a2 = R * Math.cos(Math.PI / 6); for (let k = 0; k < 6; k++) { const th = Math.PI / 6 + k * Math.PI / 3; if (x * Math.sin(th) - z * Math.cos(th) > a2) return false; } return true; };
      const stones = el("g", { "clip-path": "url(#stBandClip)" });
      const faceUrls = window.CornBoard3D.ancientStones().map((f) => f.toDataURL("image/png"));
      let sd = 23; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let q = -20; q <= 20; q++) for (let r = -20; r <= 20; r++) {
        if (have.has(`${q},${r}`)) continue;
        const w = world({ q, r });
        if (!inside(w.x, -w.z, r0 + 1.0)) continue;
        const c = axialToPixel({ q, r });
        const tf = `translate(${c.x} ${c.y}) scale(.955) translate(${-c.x} ${-c.y})`;
        // an ancient stone face (cracked, dusty, carved), a shade darker than the field
        const v = Math.round(38 + rnd() * 22), face = window.CornBoard3D.ancientPick(w.x, w.z, q, r), sz = 0.955 * U / 0.46;
        stones.appendChild(hexPoly(c, { fill: "#2a2b2e", transform: tf }));
        stones.appendChild(el("image", { href: faceUrls[face], x: c.x - sz / 2, y: c.y - sz / 2, width: sz, height: sz }));
        stones.appendChild(hexPoly(c, { fill: `rgb(${v},${v + 1},${v + 4})`, "fill-opacity": (0.1 + rnd() * 0.1).toFixed(2), stroke: "#1f2022", "stroke-width": 2.4, transform: tf }));
        stones.appendChild(hexPoly(c, { fill: "none", stroke: "rgba(235,238,242,.22)", "stroke-width": 1.6, transform: `translate(${c.x} ${c.y}) scale(.86) translate(${-c.x} ${-c.y})` }));
      }
      g.appendChild(stones);
      tablet = { key, node: g, sunk: sunkenEdge(cells) };
    }
    if (tablet.node.parentNode !== og || og.firstChild !== tablet.node) og.insertBefore(tablet.node, og.firstChild);
    // the sunken edge goes just above the tiles (and under everything drawn on them)
    const art = og.querySelector(":scope > #v055SyncedTileArt");
    if (art && tablet.sunk && art.nextSibling !== tablet.sunk) og.insertBefore(tablet.sunk, art.nextSibling);
  }
  // v0.181.3: the field is sunk into the tablet. Along the outline of the playable hexes, the stone
  // has a dark cut face and a lit rim, and casts a soft shadow inward onto the tiles (more from
  // the top-left, where the light comes from).
  function sunkenEdge(cells) {
    const U = HEX_SIZE, at = new Map();
    for (const h of cells) { const c = axialToPixel(h); at.set(`${Math.round(c.x)},${Math.round(c.y)}`, h); }
    let d = "";
    for (const h of cells) {
      const c = axialToPixel(h), cs = corners(c);
      for (let i = 0; i < 6; i++) {
        const a = cs[i], b = cs[(i + 1) % 6];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const nx = Math.round(2 * mx - c.x), ny = Math.round(2 * my - c.y);
        let open = true;
        for (let dx = -1; dx <= 1 && open; dx++) for (let dy = -1; dy <= 1 && open; dy++) if (at.has(`${nx + dx},${ny + dy}`)) open = false;
        if (open) d += `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
      }
    }
    const g = el("g", { id: "sunkenEdgeV181", "pointer-events": "none" });
    const defs = el("defs", {});
    const field = el("clipPath", { id: "sunkFieldClip" });
    const mask = el("mask", { id: "sunkStoneMask", maskUnits: "userSpaceOnUse", x: -2000, y: -2000, width: 6000, height: 6000 });
    mask.appendChild(el("rect", { x: -2000, y: -2000, width: 6000, height: 6000, fill: "#fff" }));
    for (const h of cells) {
      const c = axialToPixel(h);
      field.appendChild(hexPoly(c, { transform: `translate(${c.x} ${c.y}) scale(1.02) translate(${-c.x} ${-c.y})` }));
      mask.appendChild(hexPoly(c, { fill: "#000" }));
    }
    defs.appendChild(field); defs.appendChild(mask);
    const blur = el("filter", { id: "sunkBlur", x: "-20%", y: "-20%", width: "140%", height: "140%" });
    blur.appendChild(el("feGaussianBlur", { stdDeviation: (U * 0.2).toFixed(1) }));
    defs.appendChild(blur);
    g.appendChild(defs);
    // shadow on the tiles: an even band all round, and a deeper one thrown from the top-left wall
    const inner = el("g", { "clip-path": "url(#sunkFieldClip)" });
    inner.appendChild(el("path", { d, fill: "none", stroke: "rgba(8,6,4,.7)", "stroke-width": U * 0.6, filter: "url(#sunkBlur)", "stroke-linecap": "round" }));
    inner.appendChild(el("path", { d, fill: "none", stroke: "rgba(8,6,4,.6)", "stroke-width": U * 0.75, filter: "url(#sunkBlur)", transform: `translate(${U * 0.22} ${U * 0.28})`, "stroke-linecap": "round" }));
    inner.appendChild(el("path", { d, fill: "none", stroke: "rgba(0,0,0,.75)", "stroke-width": U * 0.12, "stroke-linecap": "round" }));
    g.appendChild(inner);
    // the stone's lip: a dark cut face, then a lit rim on the stone side
    const rim = el("g", { mask: "url(#sunkStoneMask)" });
    rim.appendChild(el("path", { d, fill: "none", stroke: "#141517", "stroke-width": U * 0.3, "stroke-linecap": "round" }));
    rim.appendChild(el("path", { d, fill: "none", stroke: "rgba(236,240,246,.6)", "stroke-width": U * 0.42, transform: `translate(${-U * 0.04} ${-U * 0.05})`, "stroke-linecap": "round", style: "mix-blend-mode:screen" }));
    rim.appendChild(el("path", { d, fill: "none", stroke: "#1a1b1d", "stroke-width": U * 0.12, "stroke-linecap": "round" }));
    g.appendChild(rim);
    return g;
  }
  const ensureTiles = v055EnsureSyncedTileArt;
  v055EnsureSyncedTileArt = function () {
    const result = ensureTiles.apply(this, arguments);
    try { if (typeof svg !== "undefined" && svg) ensureTablet(svg.querySelector("#boardOrientationGroupV053") || svg); } catch (error) { console.warn("Stone tablet:", error); }
    return result;
  };
  // v0.214.0: the pictures every match board shows are fetched while the player is still in the menus before it.
  let warm = null;
  function warmTiles() {
    if (warm) return;
    const paths = MODE === "c" ? Object.values(KEY).map((k) => `${ROOT}tile_${k}_${seedVariant(k)}.webp?v=${TILE_V}`) : [];
    warm = paths.map((src) => { const im = new Image(); im.src = src; return im; });
  }
  window.CornTileCache = { clear: () => { tileCache = null; }, warm: warmTiles };
  const refresh = () => { for (const k in baked) { baked[k].needsUpdate = true; for (const c of clones[k] || []) c.needsUpdate = true; } };
  window.CornTilesTest = { tex3d, refresh, mode: MODE, style: STYLE, bakeTex: (T3, k) => (PALETTE[k] ? bake(T3, k) : null), track: (k, t) => { (clones[k] ||= []).push(t); }, camps, inHeart, urlFor: (tk, h) => (KEY[tk[0].toUpperCase() + tk.slice(1)] || tk === "sand" ? urlFor(tk, h) : null) };
  const st = document.createElement("style");
  st.textContent = "body.tiles-test #tlGround .tl-fills,body.tiles-test #tlGround .tl-shores,body.tiles-test #tlGround .tl-stand,body.tiles-test #tlLayer .tl-well-tile,body.tiles-test .heartland-tint{display:none!important} body.tiles-test .heartland-edge *{stroke:#fff3cf!important;stroke-width:3.2px!important;stroke-opacity:1!important;animation:none!important;filter:drop-shadow(0 0 2px #e0405c) drop-shadow(0 0 4px #e0405c)} @keyframes tt-flick{0%,100%{transform:scale(1,1)}30%{transform:scale(1.08,.86)}60%{transform:scale(.94,1.12)}} body.tiles-test #tlLayer .tl-fire .tl-scorch,body.tiles-test #tlLayer .tl-fire .tl-heat,body.tiles-test #tlLayer .tl-fire .tl-tongue,body.tiles-test #tlLayer .tl-fire .tl-spark{display:none!important} body.tiles-test .tt-fl{animation:tt-flick .9s ease-in-out infinite;mix-blend-mode:screen} body.tiles-test .tt-fl1{animation-duration:.7s;animation-delay:-.3s} body.tiles-test .tt-fl2{animation-duration:1.1s;animation-delay:-.6s} @keyframes tt-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}} @keyframes tt-wpulse{0%,100%{opacity:1}50%{opacity:.55}} body.tiles-test .tt-gem{animation:tt-bob 2.6s ease-in-out infinite;filter:drop-shadow(0 0 5px rgba(127,224,255,.9))} body.tiles-test .tt-pool{filter:drop-shadow(0 0 6px #a57bff)} body.tiles-test .tt-beam{animation:tt-wpulse 2.6s ease-in-out infinite} body.tiles-test .tt-wrim{filter:drop-shadow(0 0 6px rgba(242,201,76,.8))} body.tiles-test .tt-wrim:not(.held){animation:tt-wpulse 2.4s ease-in-out infinite} body.tiles-test polygon.hex{fill:transparent!important;fill-opacity:0!important;stroke:rgba(30,20,8,.35)!important;stroke-width:1px!important} body.tiles-test .mana-well-marker-v061{display:none!important} body.tiles-test .tt-wground{filter:drop-shadow(0 0 7px rgba(165,123,255,.85))} body.tiles-test .tt-rune{filter:drop-shadow(0 0 3px #b48cff);animation:tt-wpulse 2.2s ease-in-out infinite}";
  // Crisp: the original heights (walls between levels, standing trees and mountains) over the paintings.
  st.textContent += " body.tiles-test.tt-style-crisp #tlGround .tl-stand{display:inline!important}";
  document.head.appendChild(st);
  document.body.classList.add("tiles-test", `tt-style-${STYLE}`);
})();
