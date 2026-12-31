// v0.171.1 — 3D board (test).
//
// A 3D view of the same board, drawn with Three.js (vendor/three.module.min.js, MIT). Off by
// default: Settings → "3D board (test)", the 3D button by the board, or ?board3d=1.
//
// - The rules don't change. The 2D board is still drawn underneath (invisible); the 3D view
//   reads the same state, copies each tile's highlight from the 2D tile, and passes clicks to
//   the 2D tile or unit token, so every click rule keeps working.
// - Terrain: painted tiles (tile-art.js), corn tufts, trees, mountain massifs, light-blue
//   floodwater with reeds, fire with embers and smoke, and a stone Mana Well with a purple pool
//   and a floating gem.
// - The board sits on an old stone tablet: stone hexes carry the grid out to a carved band of
//   runes with the six faction emblems, inside a lip of laid blocks, in a cornfield.
// - Units are painted standees (the card's painting in a frame). 3D figures are on hold.
// - Camera: side-on with your Leader on the left (like the 2D board), or from behind your
//   Leader; the "View" button switches. Drag to turn the board, scroll to zoom.
(function () {
  "use strict";
  const VERSION = "0.217.1";
  const KEY = "cornBoard3d";
  const STANDEE = true; // painted standees; the built figures are kept for later
  const FIG_SCALE = 1.55; // miniatures are drawn big enough to read from across the table
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const FACTION_COLORS = { Nereids: "#2f9e9a", Elphin: "#4f8a3a", Daemons: "#8a2430", Sylphs: "#a9c8e8", Duneborn: "#c9a15a", Dwarves: "#a86a42", Humanum: "#9aa3ad" };
  const TERRAIN = {
    plains: { h: 0.22, color: "#7c8f45", tex: "plains" },
    forest: { h: 0.26, color: "#3f6b34", tex: "forest" },
    water: { h: 0.10, color: "#2f6e9c", tex: "water" },
    flood: { h: 0.14, color: "#4d7f95", tex: "flood" },
    mountain: { h: 0.3, color: "#7b7468", tex: "mountain" },
    sand: { h: 0.2, color: "#c9a96a", tex: null }
  };
  const HIGHLIGHTS = [
    ["selected", "#ffd54a", 0.75],
    ["legal-attack", "#ff4a3d", 0.65],
    ["legal-card-target", "#c05cff", 0.6],
    ["legal-absorb-target", "#c05cff", 0.6],
    ["legal-tile-target", "#c05cff", 0.55],
    ["legal-spawn", "#4aa3ff", 0.55],
    ["legal-move", "#58d26a", 0.5],
    ["legal-card-source", "#f6d77a", 0.5],
    ["spell-source", "#f6d77a", 0.6],
    ["preview-attack-range", "#ff6b5b", 0.22],
    ["preview-spell-range", "#a45cff", 0.42],
    ["preview-aura-range", "#f6d77a", 0.18],
    ["preview-taunt-range", "#ff9b3d", 0.2],
    ["preview-reactive-range", "#ff9b3d", 0.2],
    ["preview-shield-arc", "#7fc7ff", 0.2]
  ];

  let THREE = null, loading = null;
  let enabled = false;
  let renderer, scene, camera, raycaster, canvas, host, svgEl, clock, loopOn = false;
  let tiles = new Map();     // "q,r" -> { mesh, overlay, terrain, top }
  let figures = new Map();   // unit id -> figure
  let dying = [];            // figures playing their death
  let effects = [];          // projectiles, numbers, rings, columns
  let firstSync = true;
  let boardSig = "";
  const SIDE_TURN = Math.PI / 2;
  const VIEW_KEY = "cornBoard3dView";
  function sideOn() {
    const q = new URLSearchParams(location.search).get("sideon");
    if (q === "0") return false; if (q === "1") return true;
    try { return localStorage.getItem(VIEW_KEY) !== "behind"; } catch { return true; }
  }
  function setSideOn(on) {
    try { localStorage.setItem(VIEW_KEY, on ? "side" : "behind"); } catch {}
    view.baseYaw += on ? SIDE_TURN : -SIDE_TURN;
    view.yaw = 0; placeCamera(); refreshButton();
  }
  let view = { yaw: 0, dist: 1, zoom: 1, baseYaw: 0, extent: 8 };
  let pendingAttacks = [], pendingCasts = [];
  const texCache = new Map();

  let testClock = null; // tests step animations with a fixed clock
  const now = () => testClock ?? performance.now() / 1000;
  const S = () => { try { return state; } catch { return null; } };

  // ---- setting --------------------------------------------------------------------------------
  function wanted() {
    const q = new URLSearchParams(location.search).get("board3d");
    if (q === "1") return true;
    if (q === "0") return false;
    return localStorage.getItem(KEY) === "on";
  }
  function setEnabled(on) {
    try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
    on ? start() : stop();
    refreshButton();
  }

  // ---- startup --------------------------------------------------------------------------------
  function loadThree() {
    if (THREE) return Promise.resolve(THREE);
    loading ||= import(new URL(`vendor/three.module.min.js?v=r170`, document.baseURI).href).then((m) => (THREE = m));
    return loading;
  }
  async function start() {
    svgEl = document.getElementById("boardSvg");
    if (!svgEl) return;
    enabled = true;
    try { await loadThree(); } catch (error) { console.warn("3D board: Three.js didn't load", error); enabled = false; refreshButton(); return; }
    if (!enabled) return;
    if (!renderer) build();
    host.hidden = false;
    document.body.classList.add("b3d-on");
    refreshButton();
    firstSync = true;
    sync();
    placeCanvas();
    if (!loopOn) { loopOn = true; requestAnimationFrame(frame); }
  }
  function stop() {
    enabled = false;
    if (host) host.hidden = true;
    document.body.classList.remove("b3d-on");
    refreshButton();
  }

  function build() {
    host = document.createElement("div");
    host.id = "b3dHost";
    canvas = document.createElement("canvas");
    canvas.id = "b3dCanvas";
    host.appendChild(canvas);
    const parent = svgEl.parentElement;
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    parent.appendChild(host);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia("(max-width: 900px)").matches ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a130b");
    scene.fog = new THREE.Fog("#1a130b", 28, 60);
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    raycaster = new THREE.Raycaster();
    clock = now();

    scene.add(new THREE.HemisphereLight("#fff1d6", "#4a3a22", 1.5));
    const sun = new THREE.DirectionalLight("#ffe2b0", 2.2);
    sun.position.set(-9, 18, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    const rim = new THREE.DirectionalLight("#9fc4ff", 0.5);
    rim.position.set(10, 8, -10);
    scene.add(rim);

    const ground = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 0.2, 48), new THREE.MeshStandardMaterial({ color: "#2b2114", roughness: 1 }));
    ground.position.y = -0.12;
    ground.receiveShadow = true;
    ground.visible = false; // test: replaced by buildEnv()
    scene.add(ground);

    new ResizeObserver(placeCanvas).observe(svgEl);
    addEventListener("resize", placeCanvas);
    new MutationObserver(() => { if (enabled) queueSync(); }).observe(svgEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    bindInput();
  }

  function placeCanvas() {
    if (!enabled || !host || !svgEl) return;
    // v0.207: measured from the box the browser places it in, which isn't always its parent: the page's
    // layout can make that one "static" again, and the picture then sat above or below the board.
    const parent = host.offsetParent || host.parentElement;
    const a = svgEl.getBoundingClientRect(), b = parent.getBoundingClientRect();
    Object.assign(host.style, { left: `${a.left - b.left - parent.clientLeft + parent.scrollLeft}px`, top: `${a.top - b.top - parent.clientTop + parent.scrollTop}px`, width: `${a.width}px`, height: `${a.height}px` });
    const w = Math.max(1, Math.round(a.width)), h = Math.max(1, Math.round(a.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeCamera();
    placeButton();
  }

  // ---- coordinates ----------------------------------------------------------------------------
  function world(h) {
    const p = axialToPixel(h);
    return { x: (p.x - 520) / HEX_SIZE, z: (p.y - 570) / HEX_SIZE };
  }
  function terrainKey(h, poly) {
    const t = String((typeof terrainAt === "function" && terrainAt(h)) || "");
    if (/sand|dune/i.test(t) || poly?.classList.contains("sand")) return "sand";
    const c = (typeof terrainClass === "function" && terrainClass(t)) || "plains";
    return TERRAIN[c] ? c : "plains";
  }
  function mySeat() {
    try { const s = window.CornOnline?.session; if (s?.active && s.assignedPlayer) return s.assignedPlayer; } catch {}
    return "P1";
  }

  // ---- textures -------------------------------------------------------------------------------
  const glbCache = new Map();
  function loadGLB(url) {
    if (glbCache.has(url)) return glbCache.get(url);
    const p = import(new URL("vendor/GLTFLoader.js", document.baseURI).href)
      .then(({ GLTFLoader }) => new Promise((res, rej) => new GLTFLoader().load(url, (g) => res(g.scene), undefined, rej)));
    glbCache.set(url, p);
    return p;
  }
  function texture(url) {
    if (!url) return null;
    if (texCache.has(url)) return texCache.get(url);
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(url, t);
    return t;
  }
  function unitArt(u) {
    try { if (typeof v067ArtPathForUnit === "function") { const s = v067ArtPathForUnit(u); if (s) return s; } } catch {}
    try { return window.CornArtLookup?.painting(u.cardId || u.leaderId, null) || ""; } catch { return ""; }
  }

  // ---- board ----------------------------------------------------------------------------------
  function buildBoard() {
    for (const t of tiles.values()) { scene.remove(t.mesh); scene.remove(t.overlay); t.props && scene.remove(t.props); }
    tiles.clear();
    const hexGeoCache = {};
    const cells = allCells();
    const cornTiles = [];
    let extent = 4;
    for (const h of cells) {
      const poly = svgEl.querySelector(`polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`);
      const tk = terrainKey(h, poly);
      const T = TERRAIN[tk];
      const under = tk === "flood" ? (TERRAIN[floodBase(h)] && floodBase(h) !== "water" ? floodBase(h) : "plains") : tk;
      const geo = hexGeoCache[tk] ||= new THREE.CylinderGeometry(0.97, 0.99, T.h, 6);
      const w0 = world(h);
      const t3 = window.CornTilesTest?.tex3d?.(THREE, under, w0);
      const top = new THREE.MeshStandardMaterial({ color: (T.tex || t3) ? "#ffffff" : T.color, map: t3 || (window.CornTilesTest && texture(window.CornTilesTest.urlFor(tk, h))) || (T.tex ? texture(`${BOARD_TERRAIN_ART_ROOT}tile_terrain_${T.tex}.png`) : null), roughness: tk === "water" ? 0.35 : 0.9, metalness: 0 });
      if (tk === "flood") top.color.set("#a29c80");
      if (under === "plains" && t3 && QS.get("cornfine") !== "0") {
        // denser, mirror-tiled painting so close-ups don't show giant brushstrokes
        const f = 2.4;
        t3.wrapS = t3.wrapT = THREE.MirroredRepeatWrapping;
        t3.repeat.multiplyScalar(f); t3.offset.multiplyScalar(f); t3.needsUpdate = true;
      }
      const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.color).multiplyScalar(0.55), roughness: 1 });
      const mesh = new THREE.Mesh(geo, [side, top, side]);
      const w = world(h);
      mesh.position.set(w.x, T.h / 2, w.z);
      mesh.receiveShadow = true;
      mesh.userData.hex = h;
      scene.add(mesh);
      const overlay = new THREE.Mesh(new THREE.CircleGeometry(0.9, 6), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
      overlay.rotation.x = -Math.PI / 2;
      overlay.rotation.z = Math.PI / 2; // circle segment 0 points +X; turn so corners match the pointy-top hex
      overlay.position.set(w.x, T.h + 0.012, w.z);
      overlay.userData.hex = h;
      scene.add(overlay);
      let props = terrainProps(tk === "flood" ? under : tk, w, T.h, h, tk === "flood");
      let floodWater = null, stand = T.h;
      if (tk === "flood") {
        floodWater = makeFloodWater(w0, T.h);
        props ||= new THREE.Group();
        props.add(floodWater);
        if (under === "plains") props.add(floodReeds(w, T.h, h));
        stand = T.h + 0.05;
      }
      if (props) scene.add(props);
      if (tk === "plains") cornTiles.push({ w, top: T.h, h });
      const massif = props?.userData.massif;
      if (massif) stand = T.h + massif.userData.centreH;
      tiles.set(`${h.q},${h.r}`, { mesh, overlay, terrain: tk, top: T.h, stand, surface: tk === "flood" ? T.h + 0.05 : T.h, props, floodWater, hex: h });
      extent = Math.max(extent, Math.hypot(w.x, w.z) + 1);
    }
    view.extent = extent;
    buildEnv(extent, cells);
    buildHeartland(cells);
    buildCamps();
    buildCornTufts(cornTiles.filter(({ h }) => { try { return !v061IsManaWell(h) && !(window.CornTilesTest?.camps?.() || []).some((c) => c.q === h.q && c.r === h.r); } catch { return true; } }));
    fireSig = ""; 
    // Camera behind your own zone.
    const seat = mySeat();
    const zone = cells.filter((h) => { try { return isPlayerZone(h, seat); } catch { return false; } }).map(world);
    if (zone.length) {
      const cx = zone.reduce((s, p) => s + p.x, 0) / zone.length, cz = zone.reduce((s, p) => s + p.z, 0) / zone.length;
      // side-on: your zone on the left, like the 2D board, so the long board fills a wide screen
      view.baseYaw = Math.atan2(cx, cz) + (sideOn() ? SIDE_TURN : 0);
    }
    view.yaw = 0;
    placeCamera();
  }
  function terrainProps(tk, w, top, h, flooded) {
    const grp = new THREE.Group();
    const rnd = (n) => { const s = Math.sin((h.q * 12.9898 + h.r * 78.233 + n) * 43758.5453); return s - Math.floor(s); };
    if (tk === "forest") {
      const n = 9 + Math.floor(rnd(1) * 3);
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + rnd(i) * 0.6, r = 0.16 + 0.62 * Math.sqrt((i + 0.5) / n);
        const tree = makeTree(0.78 + rnd(i + 3) * 0.42, rnd, i + h.q * 7 + h.r * 13);
        tree.position.set(w.x + Math.cos(a) * r, top, w.z + Math.sin(a) * r);
        tree.rotation.y = rnd(i + 31) * 6.28;
        grp.add(tree);
      }
    } else if (tk === "mountain") {
      const m = isTower(h) ? makeWatchtower(h) : makeMassif(h);
      m.position.set(w.x, top - 0.005, w.z);
      grp.add(m); grp.userData.massif = m;
    }
    let well = false;
    try { well = typeof v061IsManaWell === "function" && v061IsManaWell(h); } catch {}
    if (well) grp.add(makeWell(w, top, h));
    return grp.children.length ? grp : null;
  }


  // ---- test: painted trees, craggy peaks, surroundings, Heartland ---------------------------
  const propCache = {};
  function bakedMap(k, rep) {
    const b = window.CornTilesTest?.bakeTex?.(THREE, k);
    if (!b) return null;
    // Its own source, not a clone: textures that share a source but differ in wrapping get
    // separate GPU copies, and only the first one drawn after the painting loads is refreshed.
    const t = new THREE.CanvasTexture(b.image);
    t.colorSpace = b.colorSpace; t.wrapS = b.wrapS; t.wrapT = b.wrapT; t.anisotropy = b.anisotropy;
    t.repeat.set(rep, rep); t.needsUpdate = true;
    window.CornTilesTest.track?.(k, t);
    return t;
  }
  function jitterGeo(geo, amt, seed) {
    const p = geo.attributes.position, v = new THREE.Vector3();
    const key = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const id = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!key.has(id)) {
        const n = Math.sin(v.x * 12.9 + seed) * 0.5 + Math.sin(v.y * 9.7 + seed * 1.7) * 0.3 + Math.sin(v.z * 15.1 + seed * 0.3) * 0.4;
        key.set(id, 1 + n * amt);
      }
      const f = key.get(id);
      p.setXYZ(i, v.x * f, v.y * (1 + (f - 1) * 0.5), v.z * f);
    }
    geo.computeVertexNormals();
    return geo;
  }
  function treeParts() {
    if (propCache.tree) return propCache.tree;
    const leafMap = bakedMap("forest", 0.35);
    const leaf = ["#ffffff", "#cfe3b4", "#a9c98f", "#e6dca0"].map((c) => new THREE.MeshStandardMaterial({ color: c, map: leafMap, roughness: 0.95 }));
    const blobs = [0, 1, 2].map((i) => jitterGeo(new THREE.IcosahedronGeometry(0.14, 2), 0.16, i * 3.1));
    const cones = [0, 1].map((i) => jitterGeo(new THREE.ConeGeometry(0.17, 0.3, 10, 3), 0.1, i * 5.3));
    const trunkGeo = new THREE.CylinderGeometry(0.022, 0.038, 0.24, 7);
    const trunk = new THREE.MeshStandardMaterial({ color: "#4e3520", roughness: 1 });
    return (propCache.tree = { leaf, blobs, cones, trunkGeo, trunk });
  }
  function makeTree(s, rnd, seed) {
    const P = treeParts();
    const t = new THREE.Group();
    const tr = new THREE.Mesh(P.trunkGeo, P.trunk); tr.position.y = 0.12; t.add(tr);
    const m = P.leaf[Math.floor(rnd(seed + 2) * P.leaf.length)];
    if (rnd(seed + 9) < 0.55) {
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(P.cones[k % 2], m);
        c.scale.set(1.1 - k * 0.28, 1 - k * 0.12, 1.1 - k * 0.28);
        c.position.y = 0.27 + k * 0.14; c.rotation.y = k * 1.3; t.add(c);
      }
    } else {
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(P.blobs[k % 3], m);
        const a = k * 1.9 + seed;
        b.position.set(k ? Math.cos(a) * 0.09 : 0, 0.34 + (k ? -0.04 : 0.06) + rnd(seed + k) * 0.05, k ? Math.sin(a) * 0.09 : 0);
        b.scale.setScalar((k ? 0.72 : 1) + rnd(seed + k + 4) * 0.25);
        t.add(b);
      }
    }
    t.scale.setScalar(s);
    t.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return t;
  }
  function makePeak(k, seed) {
    propCache.rock ||= new THREE.MeshStandardMaterial({ map: bakedMap("mountain", 1.3), vertexColors: true, roughness: 0.95 });
    const H = 1.35 * k, R = 0.56 * k;
    const geo = jitterGeo(new THREE.ConeGeometry(R, H, 14, 7), 0.22, seed);
    geo.translate(0, H / 2, 0);
    const p = geo.attributes.position, col = [];
    const rock = new THREE.Color("#d8d2c6"), dark = new THREE.Color("#8a8378"), snow = new THREE.Color("#ffffff");
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / H;
      const c = dark.clone().lerp(rock, Math.min(1, y * 1.6));
      if (y > 0.58) c.lerp(snow, Math.min(1, (y - 0.58) / 0.1));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, propCache.rock);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  let envGroup = null;
  function buildEnv(extent, cells) {
    if (envGroup) scene.remove(envGroup);
    envGroup = new THREE.Group();
    const haze = "#c7a978";
    const cv = document.createElement("canvas"); cv.width = 4; cv.height = 512;
    const g = cv.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#22304a"); gr.addColorStop(0.45, "#6f6f73"); gr.addColorStop(0.75, "#d0a971"); gr.addColorStop(1, haze);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
    const sky = new THREE.CanvasTexture(cv); sky.colorSpace = THREE.SRGBColorSpace;
    scene.background = sky;
    scene.fog = new THREE.Fog(haze, extent * 2.4, extent * 6);
    // Cornfields all around.
    const fieldMap = bakedMap("plains", 26);
    const field = new THREE.Mesh(new THREE.CircleGeometry(90, 64), new THREE.MeshBasicMaterial({ color: "#b39a6c", map: fieldMap }));
    field.rotation.x = -Math.PI / 2; field.position.y = -0.42; field.receiveShadow = true;
    envGroup.add(field);
    // Stone plinth the board sits on, sized to the playable hexes.
    const boardR = Math.max(...cells.map((h) => { const w = world(h); return Math.hypot(w.x, w.z); })) + 0.95;
    envGroup.add(makeTablet(boardR + 1.35, cells));
    // Distant trees and hills.
    const rnd = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < 140; i++) {
      const a = rnd(i) * 6.28, r = extent + 2.5 + rnd(i + 500) * 16;
      const t = makeTree(1.6 + rnd(i + 900) * 1.6, rnd, i * 3.3);
      t.position.set(Math.cos(a) * r, -0.42, Math.sin(a) * r);
      envGroup.add(t);
    }
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.28 + rnd(i + 77), r = extent + 20 + rnd(i + 88) * 8;
      const pk = makePeak(5 + rnd(i + 99) * 4, i * 11);
      pk.position.set(Math.cos(a) * r, -0.5, Math.sin(a) * r);
      envGroup.add(pk);
    }
    scene.add(envGroup);
  }
  let campGroup = null, campTex = null;
  function buildCamps() {
    if (campGroup) scene.remove(campGroup);
    campGroup = new THREE.Group();
    const list = window.CornTilesTest?.camps?.() || [];
    if (!campTex) {
      const cv = document.createElement("canvas"); cv.width = cv.height = 512;
      campTex = new THREE.CanvasTexture(cv); campTex.colorSpace = THREE.SRGBColorSpace;
      const img = new Image();
      img.onload = () => {
        const g = cv.getContext("2d");
        g.drawImage(img, 0, -10, 512, 512);
        g.globalCompositeOperation = "destination-in";
        const rg = g.createRadialGradient(256, 256, 150, 256, 256, 200);
        rg.addColorStop(0, "rgba(0,0,0,1)"); rg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
        campTex.needsUpdate = true;
      };
      img.src = `assets/tiles/tile_encampment_2.webp?v=0.171.0`;
    }
    const tentM = new THREE.MeshStandardMaterial({ color: "#d9cbb0", roughness: 0.9 });
    const poleM = new THREE.MeshStandardMaterial({ color: "#5a3d22" });
    const flagM = new THREE.MeshStandardMaterial({ color: "#8a2a2a", side: THREE.DoubleSide });
    for (const h of list) {
      const t = tiles.get(`${h.q},${h.r}`); if (!t) continue;
      const c = t.mesh.position, top = t.top;
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshStandardMaterial({ map: campTex, transparent: true, roughness: 0.95, depthWrite: false }));
      d.rotation.x = -Math.PI / 2; d.position.set(c.x, top + 0.006, c.z); d.receiveShadow = true;
      campGroup.add(d);
      [[-0.3, 0.12, 0.6], [0.25, -0.2, 2.1], [0.15, 0.35, 4]].forEach(([x, z, r]) => {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 4), tentM);
        tent.position.set(c.x + x, top + 0.13, c.z + z); tent.rotation.y = r; tent.castShadow = true; campGroup.add(tent);
      });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), poleM); pole.position.set(c.x, top + 0.3, c.z - 0.05); campGroup.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13), flagM); flag.position.set(c.x + 0.1, top + 0.52, c.z - 0.05); campGroup.add(flag);
    }
    scene.add(campGroup);
  }
  let heartGroup = null;
  function buildHeartland(cells) {
    if (heartGroup) scene.remove(heartGroup);
    heartGroup = new THREE.Group();
    const inH = (h) => { try { return !!window.CornLeaderPresence?.inHeartland?.(h); } catch { return false; } };
    const glow = new THREE.MeshStandardMaterial({ color: "#fff2c8", emissive: "#ffd27a", emissiveIntensity: 1.4, roughness: 0.4 });
    const wash = new THREE.MeshBasicMaterial({ color: "#d2475f", transparent: true, opacity: 0.26, depthWrite: false });
    const washGeo = new THREE.CircleGeometry(0.985, 6);
    for (const h of cells) {
      if (!inH(h)) continue;
      const t = tiles.get(`${h.q},${h.r}`); if (!t) continue;
      const c = t.mesh.position, top = t.top;
      const wm = new THREE.Mesh(washGeo, wash); wm.rotation.x = -Math.PI / 2; wm.rotation.z = Math.PI / 2; wm.position.set(c.x, top + 0.008, c.z); heartGroup.add(wm);
      DIRECTIONS.forEach((d) => {
        const n = { q: h.q + d.q, r: h.r + d.r };
        if (inH(n) && tiles.has(`${n.q},${n.r}`)) return;
        const nw = world(n), mx = (c.x + nw.x) / 2, mz = (c.z + nw.z) / 2;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.06), glow);
        bar.position.set(c.x + (mx - c.x) * 0.98, top + 0.04, c.z + (mz - c.z) * 0.98);
        bar.rotation.y = -Math.atan2(mz - c.z, mx - c.x) + Math.PI / 2;
        heartGroup.add(bar);
      });
    }
    scene.add(heartGroup);
  }

  // ---- stone tablet the board sits on: old grey stone, a lip of laid blocks, a band of carved
  // runes with the six faction emblems, and stone hexes carrying the board's grid out to the lip.
  function stoneCanvas(S2, seed, base = "#8a8d91", opts = {}) {
    const cv = document.createElement("canvas"); cv.width = cv.height = S2;
    const g = cv.getContext("2d");
    let sd = seed; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = base; g.fillRect(0, 0, S2, S2);
    const k = S2 / 1024;
    // mottling
    for (let i = 0; i < 140; i++) {
      const x = r() * S2, y = r() * S2, rad = S2 * (0.03 + r() * 0.14), light = r() < 0.5;
      const rg = g.createRadialGradient(x, y, 1, x, y, rad);
      rg.addColorStop(0, light ? "rgba(225,228,232,.2)" : "rgba(30,32,36,.2)"); rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg; g.fillRect(0, 0, S2, S2);
    }
    // lichen and moss: pale grey-green and ochre blooms
    for (let i = 0; i < (opts.lichen ?? 26); i++) {
      const x = r() * S2, y = r() * S2, n = 6 + r() * 14, col = r() < 0.6 ? "150,160,120" : "190,170,110";
      for (let j = 0; j < n; j++) { g.fillStyle = `rgba(${col},${0.08 + r() * 0.16})`; g.beginPath(); g.arc(x + (r() - 0.5) * 40 * k, y + (r() - 0.5) * 40 * k, (2 + r() * 9) * k, 0, 6.283); g.fill(); }
    }
    // grit and pits
    for (let i = 0; i < S2 * 18; i++) { const v = r(); g.fillStyle = v < 0.55 ? `rgba(25,26,28,${0.05 + r() * 0.16})` : `rgba(240,242,245,${0.04 + r() * 0.1})`; g.fillRect(r() * S2, r() * S2, 1 + r() * 2.2 * k, 1 + r() * 2.2 * k); }
    // cracks
    g.lineCap = "round";
    for (let i = 0; i < (opts.cracks ?? 9); i++) {
      let x = r() * S2, y = r() * S2, a = r() * 6.28;
      g.strokeStyle = "rgba(28,29,31,.5)"; g.lineWidth = (1 + r() * 1.6) * k; g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 12; j++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * S2 * 0.025; y += Math.sin(a) * S2 * 0.025; g.lineTo(x, y); }
      g.stroke();
    }
    // block courses for wall faces
    if (opts.courses) {
      const rows = opts.courses;
      for (let i = 0; i < rows; i++) {
        const y = (i / rows) * S2;
        g.fillStyle = "rgba(25,26,28,.55)"; g.fillRect(0, y - 2 * k, S2, 4 * k);
        g.fillStyle = "rgba(235,238,240,.18)"; g.fillRect(0, y + 2 * k, S2, 2 * k);
        let x = (i % 2) * S2 * 0.11;
        while (x < S2) { g.fillStyle = "rgba(25,26,28,.5)"; g.fillRect(x - 2 * k, y, 4 * k, S2 / rows); x += S2 * (0.16 + r() * 0.1); }
      }
    }
    return { cv, g, r };
  }
  const EMBLEMS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  const EMBLEM_INLAY = { Humanum: "#d8c27a", Nereids: "#69d4e8", Elphin: "#8ee08f", Daemons: "#d96855", Sylphs: "#b9a8ff", Duneborn: "#e8b85c", Dwarves: "#d8925c" };
  // The six faction symbols (♛ ≋ ♣ ♦ ᛋ ᛞ), drawn as carvings. R is the emblem's radius.
  function emblemPath(g, f, R) {
    const P = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R)); };
    if (f === "Humanum") {
      P([[-0.55, 0.3], [-0.62, -0.32], [-0.3, -0.02], [0, -0.5], [0.3, -0.02], [0.62, -0.32], [0.55, 0.3]]); g.closePath(); g.stroke();
      P([[-0.55, 0.42], [0.55, 0.42]]); g.stroke();
      [[-0.62, -0.32], [0, -0.5], [0.62, -0.32]].forEach(([x, y]) => { g.beginPath(); g.arc(x * R, (y - 0.1) * R, 0.08 * R, 0, 6.283); g.fill(); });
    } else if (f === "Nereids") {
      for (const yy of [-0.32, 0, 0.32]) { g.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24, x = -0.62 + t * 1.24, y = yy + Math.sin(t * Math.PI * 4) * 0.1; i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R); } g.stroke(); }
    } else if (f === "Elphin") {
      [[0, -0.3], [-0.27, 0.04], [0.27, 0.04]].forEach(([x, y]) => { g.beginPath(); g.arc(x * R, y * R, 0.22 * R, 0, 6.283); g.stroke(); });
      P([[0, 0.05], [0, 0.55]]); g.stroke(); P([[-0.18, 0.58], [0.18, 0.58]]); g.stroke();
    } else if (f === "Daemons") {
      P([[0, -0.62], [0.44, 0], [0, 0.62], [-0.44, 0]]); g.closePath(); g.stroke();
      P([[0, -0.28], [0.2, 0], [0, 0.28], [-0.2, 0]]); g.closePath(); g.fill();
    } else if (f === "Sylphs") {
      P([[0.22, -0.6], [-0.3, -0.12], [0.3, 0.12], [-0.22, 0.6]]); g.stroke();
    } else if (f === "Duneborn") {
      P([[-0.45, -0.5], [-0.45, 0.5], [0.45, -0.5], [0.45, 0.5], [-0.45, -0.5]]); g.stroke();
    } else if (f === "Dwarves") { // an anvil
      P([[-0.62, -0.3], [0.5, -0.3], [0.62, -0.12], [0.2, 0.02], [0.2, 0.22], [0.42, 0.45], [-0.42, 0.45], [-0.2, 0.22], [-0.2, 0.02], [-0.45, -0.06]]); g.closePath(); g.stroke();
    }
  }
  function hexInside(x, z, R, pad) { // pointy hex along z, circumradius R
    const a = R * Math.cos(Math.PI / 6) - pad;
    for (let k = 0; k < 6; k++) { const th = Math.PI / 6 + k * Math.PI / 3; if (x * Math.sin(th) - z * Math.cos(th) > a) return false; }
    return true;
  }
  function runeGlyph(g, seed, sz) {
    let sd = seed * 9301 + 49297; const q = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const h = sz / 2, parts = [];
    if (q() < 0.8) parts.push(() => { g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h); g.stroke(); });
    const n = 1 + Math.floor(q() * 3);
    for (let i = 0; i < n; i++) {
      const t = q(), y0 = (q() - 0.5) * sz * 0.8, side = q() < 0.5 ? -1 : 1;
      if (t < 0.25) parts.push(() => { g.beginPath(); g.moveTo(0, y0); g.lineTo(side * h * 0.8, y0 - h * 0.6); g.stroke(); });
      else if (t < 0.45) parts.push(() => { g.beginPath(); g.moveTo(-h * 0.6, y0); g.lineTo(h * 0.6, y0); g.stroke(); });
      else if (t < 0.6) parts.push(() => { g.beginPath(); g.arc(side * h * 0.35, y0, h * 0.3, 0, 6.283); g.stroke(); });
      else if (t < 0.72) parts.push(() => { g.beginPath(); g.arc(side * h * 0.5, y0, h * 0.09, 0, 6.283); g.fill(); });
      else if (t < 0.86) parts.push(() => { g.beginPath(); g.moveTo(-h * 0.55, y0 - h * 0.3); g.lineTo(0, y0 + h * 0.2); g.lineTo(h * 0.55, y0 - h * 0.3); g.stroke(); });
      else parts.push(() => { g.beginPath(); g.arc(0, y0, h * 0.55, Math.PI * (side < 0 ? 0.1 : 1.1), Math.PI * (side < 0 ? 0.9 : 1.9)); g.stroke(); });
    }
    return () => parts.forEach((f) => f());
}
  // v0.181.3: the unused stones around the field: very old, cracked, chipped and dusty, carved
  // with worn runes, some with a faded faction emblem in a ring of runes. 16 faces, drawn once:
  // 0-5 carry the six emblems (EMBLEMS order), 6-15 are runes or bare cracked stone. The hex in
  // each face is pointy at the top, circumradius ANCIENT_R of the face's size; outside it is clear.
  const ANCIENT_R = 0.46;
  let ancientFaces = null, ancientAtlasCv = null;
  function ancientFace(i, S = 256) {
    const { cv: base } = stoneCanvas(S, 101 + i * 7, i % 3 ? "#80838a" : "#888a8d", { cracks: 3, lichen: 5 });
    const cv = document.createElement("canvas"); cv.width = cv.height = S;
    const g = cv.getContext("2d");
    let sd = 977 + i * 131; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const c = S / 2, Rh = ANCIENT_R * S;
    const hexAt = (rad) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const x = c + Math.sin(a) * rad, y = c - Math.cos(a) * rad; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    g.save(); hexAt(Rh); g.clip();
    g.drawImage(base, 0, 0);
    // dust settled over everything, heavier in one corner
    g.fillStyle = "rgba(190,172,136,.2)"; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 7; k++) {
      const x = c + (r() - 0.5) * S * 0.9, y = c + (r() - 0.3) * S * 0.8, rad = S * (0.12 + r() * 0.25);
      const rg = g.createRadialGradient(x, y, 1, x, y, rad); rg.addColorStop(0, `rgba(205,188,150,${0.12 + r() * 0.16})`); rg.addColorStop(1, "rgba(205,188,150,0)");
      g.fillStyle = rg; g.fillRect(0, 0, S, S);
    }
    // worn, darkened rim
    const rim = g.createRadialGradient(c, c, Rh * 0.55, c, c, Rh * 1.05); rim.addColorStop(0, "rgba(20,20,22,0)"); rim.addColorStop(1, "rgba(20,20,22,.42)");
    g.fillStyle = rim; g.fillRect(0, 0, S, S);
    const carve = (draw, w, inlay, wear) => {
      g.lineCap = "round"; g.lineJoin = "round";
      g.save(); g.translate(2.2, 2.8); g.strokeStyle = g.fillStyle = "rgba(232,232,230,.5)"; g.lineWidth = w; draw(); g.restore();
      g.strokeStyle = g.fillStyle = "rgba(16,16,18,.95)"; g.lineWidth = w; draw();
      g.save(); g.strokeStyle = g.fillStyle = "rgba(214,194,150,.6)"; g.lineWidth = w * 0.35; draw(); g.restore(); // dust in the groove
      if (inlay) { g.save(); g.globalAlpha = 0.5; g.strokeStyle = g.fillStyle = inlay; g.lineWidth = w * 0.5; draw(); g.restore(); }
      for (let k = 0; k < wear; k++) { // erosion: blobs of stone and dust over the carving
        const x = c + (r() - 0.5) * S * 0.5, y = c + (r() - 0.5) * S * 0.5, rad = S * (0.03 + r() * 0.06);
        const rg = g.createRadialGradient(x, y, 1, x, y, rad); rg.addColorStop(0, "rgba(150,148,142,.75)"); rg.addColorStop(1, "rgba(150,148,142,0)");
        g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    };
    if (i < 6) {
      const f = EMBLEMS[i];
      g.save(); g.translate(c, c); carve(() => emblemPath(g, f, S * 0.27), S * 0.05, EMBLEM_INLAY[f], 2); g.restore();
      carve(() => { g.beginPath(); g.arc(c, c, S * 0.31, 0, 6.283); g.stroke(); }, S * 0.02, null, 0);
      carve(() => { g.beginPath(); g.arc(c, c, S * 0.36, 0, 6.283); g.stroke(); }, S * 0.014, null, 0);
      for (let k = 0; k < 10; k++) { // a ring of small runes
        const a = k / 10 * 6.283, x = c + Math.cos(a) * S * 0.335, y = c + Math.sin(a) * S * 0.335;
        if (r() < 0.25) continue; // some worn away entirely
        g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); carve(runeGlyph(g, i * 40 + k, S * 0.06), S * 0.012, null, 0); g.restore();
      }
    } else if (i < 13) {
      const n = i % 2 ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const x = n === 1 ? c : c + (k - 1) * S * 0.2, y = c + (n === 1 ? 0 : (r() - 0.5) * S * 0.08);
        g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.3); carve(runeGlyph(g, 500 + i * 9 + k, S * (n === 1 ? 0.42 : 0.24)), S * (n === 1 ? 0.045 : 0.032), r() < 0.3 ? "#d8c27a" : null, 1 + Math.floor(r() * 2)); g.restore();
      }
    }
    // cracks from the edges, with dust caught in them
    const nc = 2 + Math.floor(r() * 3) + (i >= 13 ? 2 : 0);
    for (let k = 0; k < nc; k++) {
      const a = r() * 6.283; let x = c + Math.cos(a) * Rh, y = c + Math.sin(a) * Rh, dir = a + Math.PI + (r() - 0.5) * 0.9;
      const pts = [[x, y]], steps = 5 + Math.floor(r() * 7);
      for (let j = 0; j < steps; j++) { dir += (r() - 0.5) * 0.9; x += Math.cos(dir) * S * 0.05; y += Math.sin(dir) * S * 0.05; pts.push([x, y]); }
      const line = (w, col, dx = 0, dy = 0) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], j) => j ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)); g.stroke(); };
      line(S * 0.026, "rgba(230,230,228,.3)", 1.5, 2);
      line(S * 0.022, "rgba(14,14,16,.95)");
      line(S * 0.008, "rgba(214,194,150,.65)");
      if (r() < 0.6) { // a branch
        const [bx, by] = pts[Math.floor(pts.length / 2)]; let x2 = bx, y2 = by, d2 = dir + (r() < 0.5 ? 1 : -1);
        g.strokeStyle = "rgba(18,18,20,.8)"; g.lineWidth = S * 0.014; g.beginPath(); g.moveTo(x2, y2);
        for (let j = 0; j < 4; j++) { d2 += (r() - 0.5) * 0.8; x2 += Math.cos(d2) * S * 0.04; y2 += Math.sin(d2) * S * 0.04; g.lineTo(x2, y2); }
        g.stroke();
      }
    }
    // pitting and grit
    for (let k = 0; k < 160; k++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(20,20,22,${0.15 + r() * 0.3})` : `rgba(215,200,165,${0.1 + r() * 0.25})`; const w = 1 + r() * 2.4; g.fillRect(r() * S, r() * S, w, w); }
    g.restore();
    // chipped corners: a bite out of one or two corners
    const chips = 1 + Math.floor(r() * 2);
    for (let k = 0; k < chips; k++) {
      const ck = Math.floor(r() * 6), a = ck * Math.PI / 3, x = c + Math.sin(a) * Rh, y = c - Math.cos(a) * Rh;
      const sz = S * (0.06 + r() * 0.07);
      g.save(); g.globalCompositeOperation = "destination-out"; g.beginPath();
      for (let j = 0; j < 7; j++) { const aa = j / 7 * 6.283, rr = sz * (0.6 + r() * 0.6); j ? g.lineTo(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr) : g.moveTo(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr); }
      g.closePath(); g.fill(); g.restore();
    }
    // a lit top bevel and a dark lower edge
    g.save(); hexAt(Rh - S * 0.012); g.lineWidth = S * 0.02; g.strokeStyle = "rgba(235,236,238,.16)"; g.stroke(); g.restore();
    return cv;
  }
  function ancientStones() {
    if (!ancientFaces) ancientFaces = Array.from({ length: 16 }, (_, i) => ancientFace(i));
    return ancientFaces;
  }
  // which face a stone at world (x, z) gets: an emblem of the faction whose band emblem it sits
  // nearest (now and then), otherwise a rune or bare stone
  function ancientPick(x, z, q, r) {
    let h = (q * 73856093) ^ (r * 19349663); h = Math.abs(h) % 1000 / 1000;
    const ang = Math.atan2(x, -z), k = ((Math.round((ang - Math.PI / 6) / (Math.PI / 3)) % 6) + 6) % 6;
    if (h < 0.16) return k;
    return 6 + Math.floor(((h - 0.16) / 0.84) * 10);
  }
  function ancientAtlas() {
    if (ancientAtlasCv) return ancientAtlasCv;
    const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S * 4;
    const g = cv.getContext("2d"); g.fillStyle = "#6f7276"; g.fillRect(0, 0, S * 4, S * 4);
    ancientStones().forEach((f, i) => g.drawImage(f, (i % 4) * S, Math.floor(i / 4) * S));
    return (ancientAtlasCv = cv);
  }
  // v0.181.2: the tablet's carved face (runes, emblems, band) is plain canvas work, shared with
  // the 2D board (tile-art.js draws the same tablet under the flat tiles).
  function tabletFace(Ro) {
    const S2 = 2048, px = S2 / (2 * Ro);
    const { cv, g } = stoneCanvas(S2, 7, "#868a8f", { cracks: 22, lichen: 40 });
    const P = (x, y) => [(x / (2 * Ro) + 0.5) * S2, (0.5 - y / (2 * Ro)) * S2];
    const hexPt = (rad, th) => [rad * Math.sin(th), rad * Math.cos(th)];
    const carve = (draw, w, inlay) => {
      g.save(); g.translate(1.8, 2); g.strokeStyle = g.fillStyle = "rgba(230,233,236,.5)"; g.lineWidth = w; draw(); g.restore();
      g.strokeStyle = g.fillStyle = "rgba(30,31,34,.92)"; g.lineWidth = w; draw();
      if (inlay) { g.save(); g.globalAlpha = 0.42; g.strokeStyle = g.fillStyle = inlay; g.lineWidth = Math.max(1, w * 0.55); draw(); g.restore(); }
    };
    const hexPath = (rad) => { g.beginPath(); for (let k = 0; k <= 6; k++) { const [x, y] = hexPt(rad, k * Math.PI / 3); const [u, v] = P(x, y); k ? g.lineTo(u, v) : g.moveTo(u, v); } };
    g.lineCap = "round"; g.lineJoin = "round";
    const lipIn = Ro - 0.36, r1 = lipIn - 0.1, r0 = r1 - 0.7, rm = (r0 + r1) / 2;
    // a sunken, darker channel for the band, with worn edges
    hexPath(r1); g.fillStyle = "rgba(40,42,46,.12)"; g.fill();
    [r1, r1 - 0.06, r0 + 0.06, r0].forEach((rad, i) => carve(() => { hexPath(rad); g.stroke(); }, i % 3 ? 2 : 4));
    const glyph = (seed, sz) => runeGlyph(g, seed, sz);
    let gi = 0;
    for (let k = 0; k < 6; k++) {
      const a0 = k * Math.PI / 3, a1 = (k + 1) * Math.PI / 3;
      const [x0, y0] = hexPt(rm, a0), [x1, y1] = hexPt(rm, a1);
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / 0.42);
      const ang = Math.atan2(-(y1 - y0), x1 - x0);
      for (let i = 1; i < n; i++) {
        const t = i / n; if (Math.abs(t - 0.5) < 0.1) continue;
        const [u, v] = P(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        const draw = glyph(++gi, 0.36 * px);
        g.save(); g.translate(u, v); g.rotate(ang + Math.PI); carve(draw, 3.4); g.restore();
      }
      // the faction emblem in a roundel, centre of each side
      const f = EMBLEMS[k], [mu, mv] = P((x0 + x1) / 2, (y0 + y1) / 2), R2 = 0.31 * px;
      g.save(); g.translate(mu, mv); g.rotate(ang + Math.PI);
      g.beginPath(); g.arc(0, 0, R2 * 1.08, 0, 6.283); g.fillStyle = "rgba(120,124,130,.9)"; g.fill(); // raised boss
      carve(() => { g.beginPath(); g.arc(0, 0, R2 * 1.08, 0, 6.283); g.stroke(); g.beginPath(); g.arc(0, 0, R2 * 0.92, 0, 6.283); g.stroke(); }, 3.5);
      carve(() => { for (let j = 0; j < 16; j++) { const aa = j * Math.PI / 8; g.beginPath(); g.arc(Math.cos(aa) * R2 * 1.0, Math.sin(aa) * R2 * 1.0, R2 * 0.025, 0, 6.283); g.fill(); } }, 1);
      carve(() => emblemPath(g, f, R2 * 0.8), 6, EMBLEM_INLAY[f]);
      g.restore();
      // corner seal
      const [cu, cv2] = P(...hexPt(rm, a0));
      carve(() => { g.beginPath(); g.arc(cu, cv2, 0.21 * px, 0, 6.283); g.stroke(); g.beginPath(); for (let j = 0; j <= 3; j++) { const aa = a0 + j * 2.094; const xx = cu + Math.sin(aa) * 0.14 * px, yy = cv2 - Math.cos(aa) * 0.14 * px; j ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }, 3.4);
    }
    // grime collects against the lip
    const [cx0, cy0] = P(0, 0), rg = g.createRadialGradient(cx0, cy0, (lipIn - 0.5) * px, cx0, cy0, lipIn * px * 1.08);
    rg.addColorStop(0, "rgba(20,22,24,0)"); rg.addColorStop(1, "rgba(20,22,24,.35)"); g.fillStyle = rg; g.fillRect(0, 0, S2, S2);
    return { cv, lipIn, r0, r1 };
  }
  function makeTablet(Ro, cells) {
    const grp = new THREE.Group();
    const { cv, lipIn, r0 } = tabletFace(Ro);
    const hexPt = (rad, th) => [rad * Math.sin(th), rad * Math.cos(th)];
    const topMap = new THREE.CanvasTexture(cv); topMap.colorSpace = THREE.SRGBColorSpace; topMap.anisotropy = 8;
    topMap.repeat.set(1 / (2 * Ro), 1 / (2 * Ro)); topMap.offset.set(0.5, 0.5);
    const bump = new THREE.CanvasTexture(cv); bump.repeat.copy(topMap.repeat); bump.offset.copy(topMap.offset);
    const hexShape = (rad) => { const sh = new THREE.Shape(); for (let k = 0; k < 6; k++) { const [x, y] = hexPt(rad, k * Math.PI / 3); k ? sh.lineTo(x, y) : sh.moveTo(x, y); } sh.closePath(); return sh; };
    const top = new THREE.Mesh(new THREE.ShapeGeometry(hexShape(lipIn + 0.02)), new THREE.MeshStandardMaterial({ map: topMap, bumpMap: bump, bumpScale: 1.6, roughness: 0.97, color: "#c9ced6" }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.015; top.receiveShadow = true;
    grp.add(top);
    // the lip: laid stone blocks with worn, uneven tops and taller corner stones
    let sd = 11; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const blockTex = stoneCanvas(512, 5, "#7d8187", { cracks: 6, lichen: 18 });
    const blockMap = new THREE.CanvasTexture(blockTex.cv); blockMap.colorSpace = THREE.SRGBColorSpace;
    const lipMats = [0, 1, 2].map((i) => new THREE.MeshStandardMaterial({ map: blockMap, bumpMap: blockMap, bumpScale: 1.2, color: new THREE.Color("#c4c9d1").multiplyScalar(0.9 + i * 0.06), roughness: 0.95 }));
    const lipW = Ro - lipIn, lipMid = (Ro + lipIn) / 2;
    for (let k = 0; k < 6; k++) {
      const a0 = k * Math.PI / 3, a1 = (k + 1) * Math.PI / 3;
      const [x0, y0] = hexPt(lipMid, a0), [x1, y1] = hexPt(lipMid, a1);
      const len = Math.hypot(x1 - x0, y1 - y0), nb = Math.max(3, Math.round(len / 1.3)), cornerGap = 0.32;
      const usable = len - 2 * cornerGap, bl = usable / nb;
      const dx = (x1 - x0) / len, dy = (y1 - y0) / len, rotY = Math.atan2(dy, dx);
      for (let i = 0; i < nb; i++) {
        const t = cornerGap + bl * (i + 0.5), hgt = 0.17 + rr() * 0.05;
        const box = new THREE.Mesh(new THREE.BoxGeometry(bl - 0.012, hgt, lipW * (0.94 + rr() * 0.08)), lipMats[i % 3]);
        box.position.set(x0 + dx * t, 0.015 + hgt / 2, -(y0 + dy * t));
        box.rotation.y = rotY + (rr() - 0.5) * 0.03; box.rotation.z = (rr() - 0.5) * 0.025;
        box.castShadow = true; box.receiveShadow = true; grp.add(box);
      }
      // corner stone
      const [cx, cy] = hexPt(lipMid, a0);
      const cs = new THREE.Mesh(new THREE.CylinderGeometry(lipW * 0.95, lipW * 1.05, 0.3, 6), lipMats[(k + 1) % 3]);
      cs.position.set(cx, 0.015 + 0.15, -cy); cs.castShadow = true; cs.receiveShadow = true; grp.add(cs);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(lipW * 0.62, lipW * 0.8, 0.09, 6), lipMats[k % 3]);
      cap.position.set(cx, 0.015 + 0.345, -cy); cap.castShadow = true; grp.add(cap);
    }
    // body down to the field: coursed masonry
    const side = stoneCanvas(512, 3, "#73777d", { courses: 3, cracks: 4, lichen: 10 });
    const sideMap = new THREE.CanvasTexture(side.cv); sideMap.colorSpace = THREE.SRGBColorSpace; sideMap.wrapS = sideMap.wrapT = THREE.RepeatWrapping;
    sideMap.repeat.set(9, 1);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(Ro + 0.02, Ro + 0.22, 0.56, 6, 1, true), new THREE.MeshStandardMaterial({ map: sideMap, bumpMap: sideMap, bumpScale: 1, color: "#b4b9c1", roughness: 1 }));
    body.position.y = 0.015 - 0.28; body.castShadow = true; body.receiveShadow = true;
    grp.add(body);
    // stone hexes: the board's grid carried out to the rune band
    const have = new Set(cells.map((h) => `${h.q},${h.r}`)), spots = [];
    for (let q = -18; q <= 18; q++) for (let r = -18; r <= 18; r++) {
      if (have.has(`${q},${r}`)) continue;
      const w = world({ q, r });
      // any stone that reaches into the field is laid, then sliced off at the band
      if (hexInside(w.x, -w.z, r0 + 1.0, 0)) spots.push({ w, q, r });
    }
    if (spots.length) {
      // Each stone is its hex cut to the band (a real cut, so edge stones are solid), with a
      // worn bevel, its own patch of a big stone texture and its own tint; all merged into one mesh.
      const stoneMap = new THREE.CanvasTexture(ancientAtlas()); stoneMap.colorSpace = THREE.SRGBColorSpace; stoneMap.anisotropy = 4;
      const aEdge = (r0 - 0.03) * Math.cos(Math.PI / 6);
      const cutPoly = (pts) => {
        let out = pts;
        for (let k = 0; k < 6 && out.length; k++) {
          const th = Math.PI / 6 + k * Math.PI / 3, nx = Math.sin(th), ny = Math.cos(th);
          const d = (p) => p[0] * nx + p[1] * ny - aEdge, src = out; out = [];
          for (let i = 0; i < src.length; i++) {
            const A = src[i], B = src[(i + 1) % src.length], da = d(A), db = d(B);
            if (da <= 0) out.push(A);
            if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
          }
        }
        return out;
      };
      const area = (pts) => { let s2 = 0; for (let i = 0; i < pts.length; i++) { const A = pts[i], B = pts[(i + 1) % pts.length]; s2 += A[0] * B[1] - B[0] * A[1]; } return s2 / 2; };
      const P = [], N = [], U = [], C = [];
      const col = new THREE.Color();
      for (const sp of spots) {
        const R = 0.955, hex = [];
        for (let k = 0; k < 6; k++) { const th = k * Math.PI / 3; hex.push([sp.w.x + Math.sin(th) * R, -(sp.w.z + Math.cos(th) * R)]); }
        let poly = cutPoly(hex);
        if (poly.length < 3) continue;
        if (area(poly) < 0) poly = poly.reverse();
        if (Math.abs(area(poly)) < 0.05) continue;
        const sh = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
        const hgt = 0.07 + rr() * 0.05;
        const g2 = new THREE.ExtrudeGeometry(sh, { depth: hgt, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
        g2.rotateX(-Math.PI / 2); g2.translate(0, 0.015, 0);
        const pos = g2.attributes.position, nor = g2.attributes.normal;
        const face = ancientPick(sp.w.x, sp.w.z, sp.q, sp.r), fc = face % 4, fr = Math.floor(face / 4), sc2 = ANCIENT_R / R;
        const v = 0.68 + rr() * 0.12, warm = (rr() - 0.5) * 0.06; col.setRGB(v * (0.98 + warm), v * 0.99, v * (1.02 - warm));
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          P.push(x, y, z); N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
          const lx = x - sp.w.x, lz = z - sp.w.z;
          U.push((fc + 0.5 + lx * sc2) / 4, 1 - (fr + 0.5 + lz * sc2) / 4);
          C.push(col.r, col.g, col.b);
        }
        g2.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      const mat = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneMap, bumpScale: 1.4, vertexColors: true, roughness: 0.95 });
      const stones = new THREE.Mesh(geo, mat);
      stones.castShadow = true; stones.receiveShadow = true;
      grp.add(stones);
    }
    return grp;
  }
  // Mana Well: the purple well from the 2D board, built in 3D.
  function wellGroundTex() {
    if (propCache.wellGround) return propCache.wellGround;
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const g = cv.getContext("2d");
    const rg = g.createRadialGradient(128, 128, 4, 128, 128, 150);
    rg.addColorStop(0, "#fff3b0"); rg.addColorStop(0.2, "#a688ff"); rg.addColorStop(0.6, "#3f2380"); rg.addColorStop(1, "#1b0f38");
    g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(255,227,154,.35)"; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120); g.stroke(); }
    g.setLineDash([6, 6]); g.strokeStyle = "rgba(242,201,76,.6)"; g.beginPath();
    for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; const x = 128 + Math.cos(a) * 96, y = 128 + Math.sin(a) * 96; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (propCache.wellGround = t);
  }
  function makeWell(w, top, h) {
    const grp = new THREE.Group();
    grp.position.set(w.x, top, w.z);
    propCache.wellStone ||= new THREE.MeshStandardMaterial({ color: "#c2b59b", roughness: 0.95, flatShading: true });
    // purple ground
    const ground = new THREE.Mesh(new THREE.CircleGeometry(0.96, 6), new THREE.MeshStandardMaterial({ map: wellGroundTex(), emissive: "#3a1f73", emissiveIntensity: 0.35, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.rotation.z = Math.PI / 2; ground.position.y = 0.006; ground.receiveShadow = true;
    grp.add(ground);
    // stone well wall
    const prof = [[0.34, 0], [0.5, 0], [0.53, 0.05], [0.52, 0.17], [0.55, 0.2], [0.53, 0.24], [0.36, 0.24], [0.34, 0.2], [0.34, 0.08]].map(([x, y]) => new THREE.Vector2(x, y));
    const wall = new THREE.Mesh(jitterGeo(new THREE.LatheGeometry(prof, 18), 0.03, h.q * 3 + h.r), propCache.wellStone);
    wall.castShadow = true; wall.receiveShadow = true;
    grp.add(wall);
    // glowing pool
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.35, 32), new THREE.MeshStandardMaterial({ color: "#8a5cf0", emissive: "#7a46ff", emissiveIntensity: 1.4, roughness: 0.15 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.17;
    grp.add(pool);
    // standing stones at the hex corners, each with a glowing rune cap
    const runeM = new THREE.MeshStandardMaterial({ color: "#c9a8ff", emissive: "#8f5cff", emissiveIntensity: 1.3 });
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, r = 0.76;
      const st = new THREE.Mesh(jitterGeo(new THREE.BoxGeometry(0.1, 0.34, 0.08, 1, 2, 1), 0.08, i + h.q), propCache.wellStone);
      st.position.set(Math.sin(a) * r, 0.17, Math.cos(a) * r); st.rotation.y = a; st.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.085), runeM);
      cap.position.set(Math.sin(a) * r, 0.25, Math.cos(a) * r); cap.rotation.y = a;
      grp.add(st, cap);
    }
    // light beam
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.3, 0.9, 20, 1, true), new THREE.MeshBasicMaterial({ color: "#c9a8ff", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 0.62; beam.userData.beam = true;
    grp.add(beam);
    // floating gem
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ color: "#9fe8ff", emissive: "#3fb8ff", emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1, flatShading: true }));
    gem.scale.set(1, 1.55, 1);
    gem.userData.spin = true; gem.userData.baseY = 0.78; gem.position.y = 0.78;
    grp.add(gem);
    // the rim shows who holds the well (gold when nobody does)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.028, 6, 6), new THREE.MeshStandardMaterial({ color: "#f2c94c", emissive: "#f2c94c", emissiveIntensity: 0.8 }));
    ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 2; ring.position.y = 0.02;
    ring.userData.wellRing = h;
    grp.add(ring);
    return grp;
  }
  // ---- test round 4: sculpted mountains, corn detail, flood and fire -------------------------
  const QS = new URLSearchParams(location.search);
  function hash2(x, y, s) { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function ridged(x, y, s) {
    let sum = 0, amp = 0.5, f = 1;
    for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(vnoise(x * f, y * f, s + o) * 2 - 1); sum += n * n * amp; amp *= 0.5; f *= 2.03; }
    return sum;
  }
  // Hex "radius" of a point for the tile shape (corners on +Z, like the tile cylinders): 1 = edge.
  const HEX_N = [30, 90, 150].map((d) => [Math.sin(d * Math.PI / 180), Math.cos(d * Math.PI / 180)]);
  const hexNorm = (x, z, R = 0.97) => Math.max(...HEX_N.map(([a, b]) => Math.abs(x * a + z * b))) / (R * Math.cos(Math.PI / 6));
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  // v0.216: Magda's Stone Spire stands where a massif would: a broken crag ringed with shards, flat enough on top to stand on.
  const isTower = (h) => { try { return !!window.CornDwarfLeaders?.isTower(h); } catch { return false; } };
  function makeWatchtower(h) {
    const grp = new THREE.Group(), H = 0.78, chance = (n) => hash2(h.q + n * 0.37, h.r - n * 0.71, 5);
    propCache.spireRock ||= new THREE.MeshStandardMaterial({ color: "#9a938a", roughness: 0.9, flatShading: true });
    propCache.spireDark ||= new THREE.MeshStandardMaterial({ color: "#5d5750", roughness: 1, flatShading: true });
    propCache.spireOre ||= new THREE.MeshStandardMaterial({ color: "#ff9a3c", emissive: "#ff7a1c", emissiveIntensity: 0.9, roughness: 0.5 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; grp.add(m); return m; };
    add(new THREE.CylinderGeometry(0.6, 0.88, H, 7), propCache.spireRock, 0, H / 2, 0).rotation.y = chance(1) * 6;
    add(new THREE.CylinderGeometry(0.6, 0.62, 0.03, 7), propCache.spireDark, 0, H + 0.005, 0).rotation.y = chance(1) * 6;
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.4 * chance(i + 2)) / 9) * 6.2832, back = Math.cos(a) < 0.2, tall = (back ? 1.15 : 0.72) + (back ? 0.55 : 0.3) * chance(i + 12), out = 0.7 + 0.08 * chance(i + 22); // tall behind, low in front, so the piece on it shows
      const m = add(new THREE.ConeGeometry(0.17 + 0.07 * chance(i + 32), tall, 5), propCache.spireRock, Math.sin(a) * out, tall / 2, Math.cos(a) * out);
      m.rotation.set(Math.cos(a) * 0.16, a, -Math.sin(a) * 0.16);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + chance(i + 42); add(new THREE.OctahedronGeometry(0.07 + 0.04 * chance(i + 52)), propCache.spireOre, Math.sin(a) * 0.74, 0.18 + 0.4 * chance(i + 62), Math.cos(a) * 0.74); }
    grp.userData.centreH = H + 0.02;
    return grp;
  }
  // One sculpted massif per Mountain hex: ridged peaks, rock by slope, a ragged snow line.
  function makeMassif(h) {
    const seed = ((h.q * 31 + h.r * 17) % 97 + 97) % 97;
    const rnd = (n) => hash2(h.q + n * 0.37, h.r - n * 0.71, 9);
    const N = 96, R = 0.97;
    const geo = new THREE.PlaneGeometry(2 * R, 2 * R, N, N);
    geo.rotateX(-Math.PI / 2);
    const peaks = [];
    const np = 3 + (rnd(1) < 0.5 ? 1 : 0);
    const a0 = rnd(2) * 6.28;
    for (let i = 0; i < np; i++) {
      const a = a0 + i * (6.28 / (np - 1)) + (rnd(i + 20) - 0.5) * 0.8;
      const d = i === 0 ? rnd(5) * 0.12 : 0.36 + rnd(i + 7) * 0.18;
      peaks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, hgt: i === 0 ? 0.85 + rnd(3) * 0.2 : 0.42 + rnd(i + 11) * 0.28, s: i === 0 ? 0.72 : 0.42 + rnd(i + 13) * 0.14 });
    }
    const p = geo.attributes.position, rid = new Float32Array(p.count), spk = new Float32Array(p.count);
    let maxH = 0.01;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), z = p.getZ(i), k = hexNorm(x, z, R);
      if (k > 1) { x /= k; z /= k; k = 1; }
      let base = 0;
      for (const pk of peaks) { const c = Math.max(0, 1 - Math.hypot(x - pk.x, z - pk.z) / pk.s); base = Math.max(base, pk.hgt * Math.pow(c, 1.45)); }
      const r = ridged(x * 3.1 + seed, z * 3.1 - seed, seed % 7);
      const g2 = ridged(x * 7.5 - seed, z * 7.5 + seed, (seed + 3) % 7);
      rid[i] = r; spk[i] = vnoise(x * 40, z * 40, 5);
      // ridges carve the flanks; a fine layer roughens the rock
      let hh = base * (0.58 + 0.62 * r) + base * 0.12 * (g2 - 0.5) + 0.05 * r;
      hh *= smooth(0, 0.22, 1 - k);
      p.setXYZ(i, x, hh, z);
      maxH = Math.max(maxH, hh);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal, col = [];
    const C = (c) => new THREE.Color(c);
    const foot = C("#66683f"), mid = C("#7f776b"), light = C("#ada596"), dark = C("#3f3a35"), warm = C("#8f7656"), snow = C("#f4f6f9");
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), hr = y / maxH, ny = nrm.getY(i), slope = 1 - ny;
      const c = mid.clone().lerp(warm, 0.25 * rid[i]);
      c.lerp(light, smooth(0.55, 0.95, ny) * 0.75);
      c.lerp(dark, smooth(0.35, 0.8, slope) * 0.85);
      c.lerp(foot, smooth(0.2, 0.02, hr) * 0.85 * smooth(0.5, 0.2, slope));
      c.multiplyScalar(0.9 + spk[i] * 0.2 + Math.sin(y * 46 + rid[i] * 6) * 0.04);
      const sl = 0.62 + (rid[i] - 0.5) * 0.22;
      c.lerp(snow, smooth(sl, sl + 0.07, hr) * smooth(0.12, 0.42, ny));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    propCache.massifMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
    const m = new THREE.Mesh(geo, propCache.massifMat);
    m.castShadow = true; m.receiveShadow = true;
    m.userData.centreH = (() => { let best = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.08) best = Math.max(best, p.getY(i)); return best; })();
    return m;
  }

  // Fine corn rows laid over the big painting, in world space, so close-ups have detail.
  function cornDetailTex() {
    if (propCache.cornDetail) return propCache.cornDetail;
    const S2 = 512, cv = document.createElement("canvas"); cv.width = cv.height = S2;
    const g = cv.getContext("2d");
    g.fillStyle = "#808080"; g.fillRect(0, 0, S2, S2);
    let seed = 1; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wrap = (fn) => { for (const dx of [-S2, 0, S2]) for (const dy of [-S2, 0, S2]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
    for (let row = 0; row < S2; row += 16) {
      // furrow shadow between rows
      g.fillStyle = "rgba(30,18,0,.28)"; g.fillRect(0, row + 12, S2, 3);
      for (let x = 0; x < S2; x += 5 + r() * 4) {
        const y = row + 10 + r() * 3, lean = (r() - 0.5) * 6, len = 7 + r() * 6;
        wrap(() => {
          g.lineCap = "round";
          g.strokeStyle = "rgba(40,24,0,.42)"; g.lineWidth = 2.2;
          g.beginPath(); g.moveTo(x + 1, y + 1); g.quadraticCurveTo(x + lean * 0.4 + 1, y - len * 0.6, x + lean + 1, y - len + 1); g.stroke();
          g.strokeStyle = r() < 0.5 ? "rgba(255,238,170,.55)" : "rgba(225,205,120,.5)"; g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.4, y - len * 0.6, x + lean, y - len); g.stroke();
          if (r() < 0.5) { g.strokeStyle = "rgba(255,245,200,.45)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - len * 0.5); g.lineTo(x + (r() < 0.5 ? -5 : 5), y - len * 0.75); g.stroke(); }
        });
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return (propCache.cornDetail = t);
  }
  function addCornDetail(material, strength = 0.6) {
    const dt = cornDetailTex();
    material.customProgramCacheKey = () => "corn-detail";
    material.onBeforeCompile = (sh) => {
      sh.uniforms.cornDetail = { value: dt };
      sh.uniforms.cornStrength = { value: strength };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vCornW;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvCornW = (modelMatrix * vec4(transformed, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D cornDetail; uniform float cornStrength; varying vec2 vCornW;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec2 cu = mat2(0.866, 0.5, -0.5, 0.866) * vCornW * 0.9;
          vec3 cd = texture2D(cornDetail, cu).rgb;
          vec3 cd2 = texture2D(cornDetail, vCornW * vec2(0.61, 0.83) + 0.37).rgb;
          diffuseColor.rgb *= mix(vec3(1.0), cd * 2.0, cornStrength) * mix(vec3(1.0), cd2 * 2.0, cornStrength * 0.35);`);
    };
  }

  // Low corn tufts round the rim of each corn hex (centre left clear for the figure).
  function cornTuftTex() {
    if (propCache.tuftTex) return propCache.tuftTex;
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const g = cv.getContext("2d"); g.lineCap = "round";
    const leaf = (x0, ang, len, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, 128); g.quadraticCurveTo(x0 + Math.sin(ang) * len * 0.4, 128 - len * 0.7, x0 + Math.sin(ang) * len, 128 - len * Math.cos(ang)); g.stroke(); };
    [[-0.7, 70], [0.6, 76], [-0.25, 104], [0.2, 112], [-1.0, 52], [0.95, 56], [0.05, 120]].forEach(([a, l], i) => {
      const x0 = 64 + (i % 3 - 1) * 6;
      leaf(x0, a, l, 9, "#6d5a1c"); leaf(x0, a, l, 5.5, i % 2 ? "#e3c45e" : "#cfae45");
    });
    g.fillStyle = "#f2dc8a"; g.beginPath(); g.ellipse(66, 10, 4, 9, 0.2, 0, 6.28); g.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (propCache.tuftTex = t);
  }
  let cornGroup = null, lastCorn = [];
  function buildCornTufts(list) {
    lastCorn = list;
    const burning = (h) => { try { return !!state.flames?.[`${h.q},${h.r}`]; } catch { return false; } };
    if (cornGroup) { scene.remove(cornGroup); cornGroup.traverse((o) => o.isInstancedMesh && o.dispose()); }
    cornGroup = new THREE.Group();
    if (QS.get("corn3d") === "0" || !list.length) { scene.add(cornGroup); return; }
    const pts = [];
    for (const { w, top, h } of list) {
      for (let row = -0.9; row <= 0.9; row += 0.15) {
        for (let col = -0.9; col <= 0.9; col += 0.12) {
          const jx = (hash2(h.q * 13 + row * 7, h.r * 5 + col * 11, 3) - 0.5) * 0.07, jz = (hash2(h.q * 3 + col * 5, h.r * 17 + row * 3, 4) - 0.5) * 0.05;
          const lx = col + jx + (Math.round(row / 0.15) % 2) * 0.06, lz = row + jz;
          // rows run at 30 degrees, like the 2D corn
          const x = lx * 0.866 - lz * 0.5, z = lx * 0.5 + lz * 0.866;
          const k = hexNorm(x, z, 0.97);
          if (k > 0.9 || Math.hypot(x, z) < 0.5) continue;
          if (hash2(x * 9 + h.q, z * 9 + h.r, 6) < 0.18) continue;
          const burnt = burning(h);
          pts.push({ x: w.x + x, y: top, z: w.z + z, s: (burnt ? 0.6 : 0.75) + hash2(x + h.q, z - h.r, 8) * 0.5, a: hash2(x, z, 9) * 6.28, c: hash2(z, x, 10), burnt });
        }
      }
    }
    const mat2 = new THREE.MeshStandardMaterial({ map: cornTuftTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
    const geoA = new THREE.PlaneGeometry(0.16, 0.2); geoA.translate(0, 0.1, 0);
    const geoB = geoA.clone(); geoB.rotateY(Math.PI / 2);
    const o = new THREE.Object3D(), col = new THREE.Color();
    for (const geo of [geoA, geoB]) {
      const im = new THREE.InstancedMesh(geo, mat2, pts.length);
      pts.forEach((p, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.a, (p.c - 0.5) * 0.25); o.scale.setScalar(p.s); o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
        im.setColorAt(i, p.burnt ? col.setHSL(0.06, 0.25, 0.12 + p.c * 0.08) : col.setHSL(0.12 + p.c * 0.03, 0.35, 0.78 + p.c * 0.22));
      });
      im.castShadow = true; im.receiveShadow = true;
      cornGroup.add(im);
    }
    scene.add(cornGroup);
  }

  // Flood: the land it drowned shows under shallow, moving water.
  function floodBase(h) {
    try { const b = state.floodBaseTerrain?.[`${h.q},${h.r}`]; if (b) return String(b).toLowerCase(); } catch {}
    return "plains";
  }
  function makeFloodWater(w0, top) {
    const t = window.CornTilesTest?.tex3d?.(THREE, "water", w0);
    const m = new THREE.MeshStandardMaterial({ map: t, color: "#dff6fc", emissive: "#3c9fcc", emissiveIntensity: 0.38, transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.05, depthWrite: false });
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.975, 6), m);
    water.rotation.x = -Math.PI / 2; water.rotation.z = Math.PI / 2;
    water.position.set(w0.x, top + 0.05, w0.z);
    water.receiveShadow = true;
    water.userData.floodWater = t ? { t, ox: t.offset.x, oy: t.offset.y } : null;
    return water;
  }
  function floodReeds(w, top, h) {
    const grp = new THREE.Group();
    propCache.reed ||= new THREE.MeshStandardMaterial({ color: "#a08a3c", roughness: 1 });
    propCache.reedGeo ||= new THREE.ConeGeometry(0.012, 0.16, 4);
    for (let i = 0; i < 26; i++) {
      const a = hash2(h.q + i, h.r, 11) * 6.28, r = 0.45 + hash2(h.q, h.r + i, 12) * 0.45;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (hexNorm(x, z) > 0.92) continue;
      const m = new THREE.Mesh(propCache.reedGeo, propCache.reed);
      m.position.set(w.x + x, top + 0.08, w.z + z); m.rotation.z = (hash2(i, h.q, 13) - 0.5) * 0.5;
      grp.add(m);
    }
    return grp;
  }

  // Fire: glowing embers, flickering flames and rising smoke on each burning tile.
  function flameTex() {
    if (propCache.flameTex) return propCache.flameTex;
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 256;
    const g = cv.getContext("2d");
    // tongue(cx, width, height, lean): a flame lick that narrows and curls at the tip
    const tongue = (cx, wd, ht, lean, fill) => {
      const by = 250, ty = by - ht;
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(cx - wd, by);
      g.bezierCurveTo(cx - wd * 1.1, by - ht * 0.45, cx - wd * 0.2 + lean * 0.5, by - ht * 0.7, cx + lean, ty);
      g.bezierCurveTo(cx + wd * 0.3 + lean * 0.3, by - ht * 0.62, cx + wd * 1.15, by - ht * 0.42, cx + wd, by);
      g.closePath(); g.fill();
    };
    const grad = (a, b2, c) => { const lg = g.createLinearGradient(0, 250, 0, 20); lg.addColorStop(0, a); lg.addColorStop(0.45, b2); lg.addColorStop(1, c); return lg; };
    g.filter = "blur(3px)";
    const outer = grad("rgba(255,120,20,.95)", "rgba(240,70,10,.8)", "rgba(160,20,0,0)");
    tongue(64, 40, 225, -6, outer); tongue(38, 22, 150, -18, outer); tongue(92, 22, 165, 16, outer);
    const mid = grad("rgba(255,200,70,1)", "rgba(255,140,30,.9)", "rgba(255,90,10,0)");
    tongue(64, 28, 175, -4, mid); tongue(44, 14, 105, -12, mid); tongue(86, 14, 115, 10, mid);
    const core = grad("rgba(255,255,225,1)", "rgba(255,235,150,.9)", "rgba(255,200,90,0)");
    tongue(64, 16, 110, -2, core);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (propCache.flameTex = t);
  }
  function smokeTex() {
    if (propCache.smokeTex) return propCache.smokeTex;
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const g = cv.getContext("2d");
    for (let i = 0; i < 6; i++) {
      const x = 40 + Math.random() * 48, y = 40 + Math.random() * 48, r = 26 + Math.random() * 18;
      const rg = g.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, "rgba(70,62,58,.45)"); rg.addColorStop(1, "rgba(70,62,58,0)");
      g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (propCache.smokeTex = t);
  }
  function emberTex() {
    if (propCache.emberTex) return propCache.emberTex;
    const S2 = 256, cv = document.createElement("canvas"); cv.width = cv.height = S2;
    const g = cv.getContext("2d");
    g.fillStyle = "#1d130d"; g.fillRect(0, 0, S2, S2);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${40 + Math.random() * 30},${25 + Math.random() * 15},${15},.5)`; g.fillRect(Math.random() * S2, Math.random() * S2, 3, 3); }
    g.lineCap = "round"; g.shadowColor = "#ff7a1a"; g.shadowBlur = 8;
    for (let i = 0; i < 70; i++) {
      let x = Math.random() * S2, y = Math.random() * S2;
      g.strokeStyle = Math.random() < 0.4 ? "#ffd27a" : "#ff6a12"; g.lineWidth = 1 + Math.random() * 2;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += (Math.random() - 0.5) * 30; y += (Math.random() - 0.5) * 30; g.lineTo(x, y); }
      g.stroke();
    }
    g.shadowBlur = 0;
    g.globalCompositeOperation = "destination-in";
    const rg = g.createRadialGradient(128, 128, 70, 128, 128, 128);
    rg.addColorStop(0, "rgba(0,0,0,1)"); rg.addColorStop(1, "rgba(0,0,0,.15)");
    g.fillStyle = rg; g.fillRect(0, 0, S2, S2);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (propCache.emberTex = t);
  }
  let fireGroup = null, fireSig = "", fireLight = null;
  const fireSprites = [];
  function buildFire() {
    if (fireGroup) scene.remove(fireGroup);
    if (lastCorn.length) buildCornTufts(lastCorn);
    fireSprites.length = 0;
    fireGroup = new THREE.Group();
    let flames = {}, turn = 0;
    try { flames = state.flames || {}; turn = state.turnNumber || 0; } catch {}
    const lit = [];
    for (const [k, f] of Object.entries(flames)) {
      const [q, r] = k.split(",").map(Number);
      const t = tiles.get(k); if (!t) continue;
      const w = world({ q, r }), top = t.surface ?? t.top;
      const dyingNow = f.until <= turn; // last round before it burns out
      lit.push(w);
      const ember = new THREE.Mesh(new THREE.CircleGeometry(0.95, 6), new THREE.MeshBasicMaterial({ map: emberTex(), transparent: true, opacity: dyingNow ? 0.55 : 0.88, depthWrite: false }));
      ember.rotation.x = -Math.PI / 2; ember.rotation.z = Math.PI / 2 + q * 0.7 + r;
      ember.position.set(w.x, top + 0.02, w.z);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 6), new THREE.MeshBasicMaterial({ color: "#ff5a10", transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.copy(ember.rotation); glow.position.set(w.x, top + 0.025, w.z);
      glow.userData.glow = Math.random() * 6;
      fireGroup.add(ember, glow);
      const n = dyingNow ? 4 : 8;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + hash2(q, r, i) * 1.2, rad = 0.12 + 0.55 * Math.sqrt((i + 0.5) / n);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        const s = (dyingNow ? 0.6 : 1) * (0.7 + hash2(r, q, i + 3) * 0.6);
        sp.position.set(w.x + Math.cos(a) * rad, top, w.z + Math.sin(a) * rad);
        sp.center.set(0.5, 0.05);
        sp.userData.fire = { s, ph: Math.random() * 6.28, sp: 6 + Math.random() * 5, y: top };
        fireGroup.add(sp); fireSprites.push(sp);
      }
      for (let i = 0; i < (dyingNow ? 4 : 3); i++) {
        const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, depthWrite: false, opacity: 0.5 }));
        sm.position.set(w.x + (Math.random() - 0.5) * 0.6, top + 0.4, w.z + (Math.random() - 0.5) * 0.6);
        sm.userData.smoke = { x: sm.position.x, z: sm.position.z, y: top + 0.3, ph: Math.random(), sp: 0.12 + Math.random() * 0.08 };
        fireGroup.add(sm); fireSprites.push(sm);
      }
    }
    if (lit.length) {
      const cx = lit.reduce((s, p) => s + p.x, 0) / lit.length, cz = lit.reduce((s, p) => s + p.z, 0) / lit.length;
      fireLight = new THREE.PointLight("#ff8a3a", 2.2 + lit.length * 0.6, 6, 1.6);
      fireLight.position.set(cx, 1.1, cz);
      fireLight.userData.base = fireLight.intensity;
      fireGroup.add(fireLight);
    } else fireLight = null;
    scene.add(fireGroup);
  }
  function animateFireAndWater(t) {
    for (const sp of fireSprites) {
      const f = sp.userData.fire;
      if (f) {
        const fl = 0.82 + 0.18 * Math.sin(t * f.sp + f.ph) + 0.08 * Math.sin(t * f.sp * 2.3 + f.ph * 2);
        sp.scale.set(0.34 * f.s * (1.1 - fl * 0.2), 0.62 * f.s * fl, 1);
        sp.material.rotation = Math.sin(t * 3 + f.ph) * 0.08;
        continue;
      }
      const s = sp.userData.smoke;
      if (s) {
        const k = (t * s.sp + s.ph) % 1;
        sp.position.set(s.x + Math.sin(t + s.ph * 6) * 0.06 + k * 0.15, s.y + k * 1.3, s.z);
        sp.scale.setScalar(0.35 + k * 0.7);
        sp.material.opacity = 0.45 * Math.sin(k * Math.PI);
      }
    }
    if (fireLight) fireLight.intensity = fireLight.userData.base * (0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3));
    if (fireGroup) fireGroup.children.forEach((m) => { if (m.userData.glow != null) m.material.opacity = 0.18 + 0.12 * Math.sin(t * 3 + m.userData.glow); });
    for (const tl of tiles.values()) {
      const fw = tl.floodWater?.userData.floodWater;
      if (fw) { fw.t.offset.x = fw.ox + Math.sin(t * 0.35) * 0.012; fw.t.offset.y = fw.oy + t * 0.006; }
    }
  }

  // ---- figures --------------------------------------------------------------------------------
  function mat(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra }); }
  function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
  function kindOf(u) {
    if (u.type === "Leader") return "leader";
    if (u.rlStandard || u.type === "Structure" || (u.move === 0 && !u.attack)) return "banner";
    return "soldier";
  }
  function factionOf(u) {
    try { return (window.CARD_DB?.[u.cardId]?.faction) || S()?.players?.[u.owner]?.faction || ""; } catch { return ""; }
  }
  function makeFigure(u) {
    const seat = new THREE.Color(SEAT_COLORS[u.owner] || "#dddddd");
    const faction = factionOf(u);
    const human = faction === "Humanum";
    const kind = kindOf(u);
    const root = new THREE.Group();     // board position + facing
    const body = new THREE.Group();     // lean, topple, lift
    root.add(body);
    const mats = [];
    const M = (c, e) => { const m = mat(c, e); mats.push(m); return m; };

    // Base: a round stand with the owner's rim.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.08, 28), M("#2a2218"));
    base.position.y = 0.04;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 6, 28), M(seat, { emissive: seat, emissiveIntensity: 0.35 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.08;
    root.add(base, rim);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.66, 32), new THREE.MeshBasicMaterial({ color: "#ffd54a", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    root.add(ring);

    const art = texture(unitArt(u));
    const fig = { id: u.id, unit: u, root, body, mats, ring, kind, human, anims: [], parts: {}, phase: Math.random() * 6.28, lastFacing: u.facing };

    if (STANDEE && kind !== "banner") {
      // Painted standee: the card's painting in a gold frame on a stand, turned to the camera.
      const pivot = new THREE.Group(); body.add(pivot);
      const W = kind === "leader" ? 1.0 : 0.86, H = kind === "leader" ? 1.34 : 1.14;
      const goldM = M("#c9a14a", { metalness: 0.45, roughness: 0.35, emissive: "#2a1d00", emissiveIntensity: 0.5 });
      const y0 = 0.14;
      const frame = box(W + 0.08, H + 0.08, 0.05, goldM); frame.position.y = y0 + (H + 0.08) / 2; pivot.add(frame);
      const tex = art ? art.clone() : null;
      if (tex) {
        const fit = () => {
          const img = tex.image; if (!img || !img.width) return false;
          const ia = img.width / img.height, ca = W / H;
          if (ia > ca) { tex.repeat.set(ca / ia, 1); tex.offset.set((1 - ca / ia) / 2, 0); }
          else { tex.repeat.set(1, ia / ca); tex.offset.set(0, 1 - ia / ca); }
          tex.needsUpdate = true; return true;
        };
        if (!fit()) { const iv = setInterval(() => { if (fit()) clearInterval(iv); }, 150); }
      }
      const artMat = M("#ffffff", { map: tex, roughness: 0.8, metalness: 0 });
      const backMat = M("#3a2a18", { roughness: 0.9 });
      const card = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.06), [goldM, goldM, goldM, goldM, artMat, backMat]);
      card.position.set(0, frame.position.y, 0.008); pivot.add(card);
      const stripe = box(W + 0.1, 0.09, 0.08, M(seat, { emissive: seat, emissiveIntensity: 0.45 })); stripe.position.set(0, y0 + 0.02, 0.01); pivot.add(stripe);
      const foot = box(0.46, 0.08, 0.34, M("#2a2218")); foot.position.y = 0.1; pivot.add(foot);
      if (kind === "leader") {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), goldM); crest.position.y = y0 + H + 0.16; pivot.add(crest);
      }
      const wedge = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 3), M(seat, { emissive: seat, emissiveIntensity: 0.6 }));
      wedge.rotation.x = Math.PI / 2; wedge.position.set(0, 0.1, 0.56); root.add(wedge);
      fig.parts.cardPivot = pivot;
      fig.height = y0 + H + 0.1;
      const glb = (window.CornModelTest || {})[u.cardId] || (window.CornModelTest || {})[u.leaderId];
      if (glb) {
        const wantH = H + 0.2;
        loadGLB(glb).then((src) => {
          const model = src.clone(true);
          const box3 = new THREE.Box3().setFromObject(model), size = new THREE.Vector3(), mid = new THREE.Vector3();
          box3.getSize(size); box3.getCenter(mid);
          const k = wantH / Math.max(0.001, size.y);
          model.scale.setScalar(k);
          model.position.set(-mid.x * k, 0.08 - box3.min.y * k, -mid.z * k);
          model.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material) { m.material.side = THREE.FrontSide; } } });
          pivot.visible = false;
          const holder = new THREE.Group(); holder.add(model); body.add(holder);
          fig.parts.model = holder;
        }).catch((e) => console.warn("[b3d] model failed", glb, e));
      }
    } else if (kind === "banner") {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8), M("#6b4a2a"));
      pole.position.y = 0.73;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), M("#ffffff", { map: art, side: THREE.DoubleSide, roughness: 0.8 }));
      flag.position.set(0.33, 1.0, 0);
      const trim = box(0.66, 0.06, 0.02, M(seat));
      trim.position.set(0.33, 1.42, 0);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 8), M("#e2bd4a", { metalness: 0.4, roughness: 0.35 }));
      finial.position.y = 1.44;
      body.add(pole, flag, trim, finial);
      fig.parts.flag = flag;
      fig.height = 1.55;
    } else {
      // Shared skeleton: hips, two legs, torso, head, two arms (shoulder pivots).
      const steel = M(human ? "#c9d0d8" : FACTION_COLORS[faction] || "#8a8a8a", { metalness: human ? 0.3 : 0.05, roughness: human ? 0.4 : 0.8 });
      const cloth = M(seat.clone().multiplyScalar(0.75), { roughness: 0.85 });
      const skin = M("#e0b48c", { roughness: 0.8 });
      const gold = M("#e2bd4a", { metalness: 0.4, roughness: 0.35, emissive: "#3a2a00", emissiveIntensity: 0.4 });
      const dark = M("#3a2f25", { roughness: 0.9 });
      const hips = new THREE.Group(); hips.position.y = 0.48; body.add(hips);
      const legs = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.set(0.09 * side, 0, 0);
        const leg = box(0.12, 0.36, 0.13, human ? steel : cloth); leg.position.y = -0.2;
        const boot = box(0.13, 0.08, 0.18, dark); boot.position.set(0, -0.37, 0.025);
        pivot.add(leg, boot); hips.add(pivot); legs.push(pivot);
      }
      if (!human) { // robe over the legs
        const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.27, 0.42, 10), cloth);
        robe.position.y = -0.17; hips.add(robe);
      }
      const torso = new THREE.Group(); torso.position.y = 0.02; hips.add(torso);
      const chest = box(0.38, 0.38, 0.24, human ? steel : cloth); chest.position.y = 0.2; torso.add(chest);
      const tabard = box(0.26, 0.44, 0.02, cloth); tabard.position.set(0, 0.12, 0.13); torso.add(tabard);
      const back = box(0.3, 0.4, 0.02, cloth); back.position.set(0, 0.16, -0.13); torso.add(back);
      const belt = box(0.4, 0.05, 0.26, dark); belt.position.y = 0.03; torso.add(belt);
      const head = new THREE.Group(); head.position.y = 0.5; torso.add(head);
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), skin); head.add(face);
      if (human) {
        const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.13, 14, 1, true), steel); helm.position.y = 0.04; head.add(helm);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel); dome.position.y = 0.1; head.add(dome);
        const nasal = box(0.025, 0.09, 0.03, steel); nasal.position.set(0, 0.0, 0.12); head.add(nasal);
        const plume = box(0.03, 0.08, 0.2, cloth); plume.position.set(0, 0.24, -0.02); head.add(plume);
      } else {
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 10), cloth); hood.position.y = 0.12; head.add(hood);
      }
      const arms = [];
      for (const side of [-1, 1]) {
        const sh = new THREE.Group(); sh.position.set(0.25 * side, 0.36, 0);
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), human ? steel : cloth); sh.add(pauldron);
        const arm = box(0.09, 0.32, 0.1, human ? steel : cloth); arm.position.y = -0.17; sh.add(arm);
        const hand = new THREE.Group(); hand.position.y = -0.34; sh.add(hand);
        torso.add(sh); arms.push({ sh, hand });
      }
      // Right hand: sword or bow. Left arm: shield with the card's art.
      const ranged = (u.range || 1) > 1;
      if (ranged) {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 16, Math.PI), M("#6b4a2a"));
        bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
        bow.position.set(0, 0, 0.06);
        arms[1].hand.add(bow);
        fig.parts.weapon = bow;
      } else {
        const sword = new THREE.Group();
        const blade = box(0.04, 0.5, 0.012, M("#eef2f6", { metalness: 0.3, roughness: 0.25 })); blade.position.y = 0.3;
        const guard = box(0.18, 0.03, 0.04, gold); guard.position.y = 0.05;
        const grip = box(0.03, 0.1, 0.03, dark);
        sword.add(blade, guard, grip);
        sword.rotation.x = Math.PI / 2 - 0.3;
        sword.position.z = 0.04;
        arms[1].hand.add(sword);
        fig.parts.weapon = sword;
      }
      const shieldMats = [M(human ? "#7a5a2e" : "#555"), M(human ? "#7a5a2e" : "#555"), M("#7a5a2e"), M("#7a5a2e"), M("#ffffff", { map: art, roughness: 0.7 }), M("#5a4122")];
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.04), shieldMats);
      shield.position.set(-0.04, 0.1, 0.11);
      const boss = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.015, 4, 4), gold);
      boss.rotation.z = Math.PI / 4; boss.scale.set(0.85, 1.1, 1); boss.position.z = 0.024; shield.add(boss);
      arms[0].hand.add(shield);
      arms[0].sh.rotation.set(-0.9, 0, 0.25); // shield carried in front
      fig.parts.shield = shield;
      if (kind === "leader") {
        const crown = new THREE.Group();
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 16, 1, true), gold); crown.add(band);
        for (let i = 0; i < 6; i++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 4), gold);
          const a = i / 6 * Math.PI * 2; spike.position.set(Math.cos(a) * 0.13, 0.05, Math.sin(a) * 0.13); crown.add(spike);
        }
        crown.position.y = human ? 0.19 : 0.17;
        head.add(crown);
        const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.7), M(seat.clone().multiplyScalar(0.7), { side: THREE.DoubleSide, roughness: 0.9 }));
        cape.position.set(0, 0.0, -0.14); cape.rotation.x = 0.12; torso.add(cape);
        fig.parts.cape = cape;
      }
      if (u.keywords?.Flying) fig.flying = true;
      fig.parts = { ...fig.parts, hips, legs, torso, head, arms };
      fig.height = 1.2;
    }
    const scale = STANDEE && kind !== "banner" ? 1.08 : FIG_SCALE * (kind === "leader" ? 1.2 : 1);
    fig.baseScale = scale;
    body.scale.setScalar(scale);
    fig.height *= scale;
    root.traverse((m) => { if (m.isMesh && m !== ring) { m.castShadow = true; } });
    root.userData.unitId = u.id;
    // Stats plate.
    fig.plate = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
    fig.plate.renderOrder = 10;
    fig.plate.scale.set(STANDEE ? 0.78 : 1.3, STANDEE ? 0.39 : 0.65, 1);
    fig.plate.position.y = fig.height + (STANDEE ? 0.26 : fig.flying ? 0.75 : 0.45);
    root.add(fig.plate);
    drawPlate(fig, u);
    scene.add(root);
    return fig;
  }
  function drawPlate(fig, u) {
    const atk = (() => { try { return attackValue(u); } catch { return u.attack ?? 0; } })(), worn = u.wornV197 ? Math.max(0, u.wornV197.hp) : null, sleep = u.statuses?.Slumber ? (Number(u.statuses.Slumber.value) || 0) + 1 : 0; // v0.198: turns until it wakes
    const sig = `${atk}|${u.health}|${u.maxHealth}|${u.kind}|${shieldOf(u)}|${u.keywords?.Plate || 0}|${worn}|${sleep}|${window.CornDuneborn?.mirageOf?.(u)?.blocks ?? "-"}`;
    if (fig.plateSig === sig) return;
    fig.plateSig = sig;
    const c = document.createElement("canvas"); c.width = 192; c.height = 96;
    const x = c.getContext("2d");
    const pill = (cx, color, text) => {
      x.fillStyle = color; x.beginPath(); x.arc(cx, 48, 34, 0, Math.PI * 2); x.fill();
      x.lineWidth = 5; x.strokeStyle = "#1b130a"; x.stroke();
      x.fillStyle = "#fff"; x.font = "700 40px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, cx, 50);
    };
    const hurt = u.health < u.maxHealth;
    if (worn != null) { pill(38, "#d1802a", String(atk)); pill(96, hurt ? "#c0392b" : "#a23b2d", String(Math.max(0, u.health))); pill(154, "#8a5a34", String(worn)); } // Attack, his Health, his wearer's
    else if (fig.kind === "banner" || u.type === "Leader") pill(96, hurt ? "#c0392b" : "#a23b2d", String(Math.max(0, u.health)));
    else { if (sleep) pill(96, "#3a5796", `z${sleep}`); pill(54, "#d1802a", String(atk)); pill(138, hurt ? "#c0392b" : "#a23b2d", String(Math.max(0, u.health))); }
    const sh = shieldOf(u);
    if (sh) { x.fillStyle = "#3d7fd0"; x.fillRect(80, 2, 32, 24); x.fillStyle = "#fff"; x.font = "700 20px system-ui"; x.textAlign = "center"; x.fillText(String(sh), 96, 15); }
    const pl = u.keywords?.Plate || 0; // v0.196: a Dwarf's Plate, in copper
    if (pl) { x.fillStyle = "#a35a2b"; x.fillRect(80, 70, 32, 24); x.fillStyle = "#fff"; x.font = "700 20px system-ui"; x.textAlign = "center"; x.fillText(String(pl), 96, 83); }
    const mir = window.CornDuneborn?.mirageOf?.(u); // v0.199.1: Mirage, two heat-haze waves; grey once used
    if (mir) {
      x.fillStyle = mir.blocks ? "#0f5a63" : "#4a4a4a"; x.fillRect(162, 0, 30, 24);
      x.strokeStyle = mir.blocks ? "#c9fffb" : "#a5a5a5"; x.lineWidth = 3; x.lineCap = "round";
      for (const y of [9, 17]) { x.beginPath(); x.moveTo(167, y); x.quadraticCurveTo(172, y - 6, 177, y); x.quadraticCurveTo(182, y + 6, 187, y); x.stroke(); }
    }
    const old = fig.plate.material.map;
    fig.plate.material.map = new THREE.CanvasTexture(c);
    fig.plate.material.map.colorSpace = THREE.SRGBColorSpace;
    fig.plate.material.needsUpdate = true;
    old?.dispose();
  }
  function shieldOf(u) {
    const sides = u.keywords?.MoltenShield && !u.statuses?.Melted && u.pos ? window.CornMoltenKing?.fires(u.pos) || 0 : 0; // v0.205 Karzul: how many of his six sides are covered
    if (sides) return `${sides}/6`;
    if (u.pos && window.CornDuelist?.narrow(u)) return "1/6"; // v0.212 Ondine: only the side she faces
    const v = u.keywords?.Shield; return typeof v === "number" ? v : v ? 1 : 0;
  }
  function standAt(h) {
    const t = tiles.get(`${h.q},${h.r}`);
    const w = world(h);
    return new THREE.Vector3(w.x, t ? (t.stand ?? t.top) : 0.22, w.z);
  }
  function facingYaw(u) {
    const d = DIRECTIONS[((u.facing ?? 0) % 6 + 6) % 6];
    const a = world(u.pos), b = world({ q: u.pos.q + d.q, r: u.pos.r + d.r });
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  function disposeFigure(fig) {
    scene.remove(fig.root);
    fig.root.traverse((m) => { if (m.isMesh || m.isSprite) { m.geometry?.dispose?.(); } });
    for (const m of fig.mats) m.dispose();
  }

  // ---- animations -----------------------------------------------------------------------------
  // Each animation: { at (start time), dur, run(k, fig, pose), end?(fig) }. The pose starts from
  // the idle pose each frame and animations add to it.
  function anim(fig, a) { a.at ??= now(); fig.anims.push(a); return a; }
  const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };

  // v0.217 Shift (dwarf-leaders.js): the rock slides in from its old tile; a piece on it glides along, feet still.
  let slideSeen = null;
  function slideRock(s) {
    const n = s?.n || 0, fresh = slideSeen !== null && n === slideSeen + 1 && !firstSync;
    slideSeen = n;
    const t = fresh && tiles.get(`${s.to.q},${s.to.r}`), rock = t?.props?.userData.massif, dur = (window.CornDwarfLeaders?.slideMs?.(s?.from, s?.to) || 0) / 1000;
    if (!rock || !dur) return;
    const a = world(s.from), b = world(s.to), home = rock.position.clone(), obj = new THREE.Group();
    const dust = Array.from({ length: 14 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09 + 0.04 * (i % 3), 6, 5), new THREE.MeshLambertMaterial({ color: i % 4 ? "#a89a86" : "#d8954a", transparent: true, opacity: 0 }));
      m.userData = { k: i / 13, side: (i % 2 ? 1 : -1) * (0.45 + 0.1 * (i % 4)) }; obj.add(m); return m;
    });
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, run = (k) => {
      const e = Math.min(1, k * 1.35); // the last part is only the dust settling
      rock.position.set(home.x - dx * (1 - e) + (e < 1 ? Math.sin(k * 90) * 0.02 : 0), home.y, home.z - dz * (1 - e));
      for (const m of dust) {
        const age = (e - m.userData.k) * 2 + Math.max(0, k * 1.35 - 1) * 3, on = age > 0 && age < 1;
        m.material.opacity = on ? 0.6 * (1 - age) : 0; m.scale.setScalar(0.6 + Math.max(0, age) * 1.8);
        m.position.set(a.x + dx * m.userData.k - (dz / len) * m.userData.side, t.top + 0.08 + Math.max(0, age) * 0.3, a.z + dz * m.userData.k + (dx / len) * m.userData.side);
      }
    };
    run(0); scene.add(obj);
    effects.push({ at: now(), dur: dur * 1.35, obj, run });
  }
  function animRide(fig, from, to, dur) {
    anim(fig, { dur, run(k, f, p) { p.pos.lerpVectors(from, to, k); } });
    return dur;
  }
  function animMove(fig, from, to) {
    const dist = Math.max(1, from.distanceTo(to) / 1.732);
    const dur = 0.28 * dist + 0.12;
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    fig.moveYaw = yaw;
    anim(fig, { dur, run(k, f, p) {
      const e = ease(k);
      p.pos.lerpVectors(from, to, e);
      p.lift += Math.abs(Math.sin(e * Math.PI * dist)) * 0.14;
      p.legSwing = Math.sin(e * Math.PI * dist * 2) * 0.7;
      p.yaw = yaw; p.yawLock = true;
    }, end(f) { f.turnFrom = yaw; f.turnAt = now(); } });
    return dur;
  }
  function animAttack(fig, targetPos, ranged, delay) {
    const dur = ranged ? 0.55 : 0.5;
    const at = now() + delay;
    anim(fig, { at, dur, run(k, f, p) {
      const dir = targetPos.clone().sub(p.pos); dir.y = 0;
      const yaw = Math.atan2(dir.x, dir.z);
      p.yaw = lerpAngle(p.yaw, yaw, Math.min(1, k * 4)); p.yawLock = true;
      if (ranged) {
        const draw = k < 0.45 ? ease(k / 0.45) : 1 - ease((k - 0.45) / 0.55);
        p.armR = -1.45 * draw - 0.1; p.armL = -1.3 * draw; p.lean -= 0.12 * draw;
      } else {
        const wind = k < 0.35 ? ease(k / 0.35) : 0;
        const strike = k >= 0.35 && k < 0.6 ? ease((k - 0.35) / 0.25) : k >= 0.6 ? 1 - ease((k - 0.6) / 0.4) : 0;
        p.armR = -2.6 * wind + (-2.6 + 2.9 * Math.min(1, strike * 1.4)) * (k >= 0.35 ? (k < 0.6 ? 1 : 1 - ease((k - 0.6) / 0.4)) : 0);
        p.lean += -0.15 * wind + 0.3 * strike;
        dir.normalize().multiplyScalar(0.42 * strike);
        p.offset.add(dir);
      }
    } });
    const impact = ranged ? 0.25 + 0.3 : 0.35 + 0.12;
    if (ranged) setTimeout(() => shoot(fig, targetPos), (delay + 0.25) * 1000);
    return delay + impact;
  }
  function animHit(fig, amount, fromPos, delay) {
    anim(fig, { at: now() + delay, dur: 0.42, run(k, f, p) {
      p.flash = Math.max(p.flash, 1 - k);
      if (fromPos) { const d = p.pos.clone().sub(fromPos); d.y = 0; d.normalize().multiplyScalar(0.18 * Math.sin(Math.PI * Math.min(1, k * 1.6))); p.offset.add(d); }
      p.lean -= 0.25 * Math.sin(Math.PI * k);
      p.shake = 0.03 * (1 - k);
    } });
    if (amount) setTimeout(() => floatText(fig, `-${amount}`, "#ff5a4a"), delay * 1000);
  }
  function animHeal(fig, amount, delay = 0) {
    anim(fig, { at: now() + delay, dur: 0.6, run(k, f, p) { p.glow = Math.max(p.glow, Math.sin(Math.PI * k)); } });
    setTimeout(() => { floatText(fig, `+${amount}`, "#6fe07a"); ringEffect(fig.root.position, "#6fe07a"); }, delay * 1000);
  }
  function animDeath(fig, delay, fromPos) {
    const dir = fromPos ? fig.root.position.clone().sub(fromPos) : new THREE.Vector3(0, 0, -1);
    const yaw = Math.atan2(dir.x, dir.z) - fig.root.rotation.y;
    for (const m of fig.mats) { m.transparent = true; }
    fig.plate.visible = false;
    anim(fig, { at: now() + delay, dur: 1.1, run(k, f, p) {
      const e = ease(Math.min(1, k / 0.55));
      p.topple = e * 1.45; p.toppleYaw = yaw;
      p.flash = Math.max(p.flash, k < 0.2 ? 1 - k * 5 : 0);
      p.sink = k > 0.5 ? (k - 0.5) * 0.5 : 0;
      p.alpha = k > 0.45 ? 1 - (k - 0.45) / 0.55 : 1;
    }, end(f) { f.dead = true; } });
    fig.dying = true;
  }
  function animSpawn(fig) {
    anim(fig, { dur: 0.55, run(k, f, p) {
      const s = k < 0.7 ? ease(k / 0.7) * 1.08 : 1.08 - 0.08 * ease((k - 0.7) / 0.3);
      p.scale = Math.max(0.05, s); p.sink += (1 - Math.min(1, k * 1.5)) * 0.3; p.glow = Math.max(p.glow, 1 - k);
    } });
    ringEffect(fig.root.position, SEAT_COLORS[fig.unit.owner] || "#fff");
  }
  function animCast(fig, targetPos) {
    anim(fig, { dur: 0.9, run(k, f, p) {
      const up = Math.sin(Math.PI * Math.min(1, k * 1.15));
      p.armR = -2.7 * up; p.armL = -2.7 * up; p.lean -= 0.12 * up; p.glow = Math.max(p.glow, up * 0.8); p.lift += up * 0.05;
    } });
    orbEffect(fig);
    if (targetPos) setTimeout(() => columnEffect(targetPos), 420);
  }

  // ---- effects --------------------------------------------------------------------------------
  function effect(e) { e.at = now(); effects.push(e); scene.add(e.obj); return e; }
  function floatText(fig, text, color) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64;
    const x = c.getContext("2d");
    x.font = "800 46px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 8; x.strokeStyle = "#1b0d05"; x.strokeText(text, 64, 34); x.fillStyle = color; x.fillText(text, 64, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.renderOrder = 12; s.scale.set(1.3, 0.65, 1);
    const p0 = fig.root.position.clone(); p0.y += fig.height + 0.2;
    s.position.copy(p0);
    effect({ obj: s, dur: 1.0, run(k) { s.position.y = p0.y + k * 0.7; s.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; } });
  }
  function ringEffect(pos, color) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += 0.05;
    effect({ obj: m, dur: 0.6, run(k) { m.scale.setScalar(1 + k * 1.8); m.material.opacity = 1 - k; } });
  }
  function orbEffect(fig) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshBasicMaterial({ color: "#ffe9a8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const p0 = fig.root.position.clone(); p0.y += fig.height + 0.15;
    m.position.copy(p0);
    effect({ obj: m, dur: 0.8, run(k) { m.scale.setScalar(0.6 + Math.sin(Math.PI * k) * 1.4); m.material.opacity = Math.sin(Math.PI * k); m.position.y = p0.y + k * 0.2; } });
  }
  function columnEffect(pos) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 4, 24, 1, true), new THREE.MeshBasicMaterial({ color: "#c9a2ff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); m.position.y += 2;
    effect({ obj: m, dur: 0.7, run(k) { m.material.opacity = Math.sin(Math.PI * k) * 0.55; m.scale.set(1 - k * 0.4, 1, 1 - k * 0.4); } });
    ringEffect(pos, "#c9a2ff");
  }
  function shoot(fig, targetPos) {
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), new THREE.MeshStandardMaterial({ color: "#d8c49a" }));
    shaft.rotation.x = Math.PI / 2; arrow.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), new THREE.MeshStandardMaterial({ color: "#ccc", metalness: 0.8 }));
    tip.rotation.x = Math.PI / 2; tip.position.z = 0.22; arrow.add(tip);
    const from = fig.root.position.clone(); from.y += 0.75;
    const to = targetPos.clone(); to.y += 0.6;
    const dist = from.distanceTo(to);
    effect({ obj: arrow, dur: Math.min(0.45, 0.12 + dist * 0.05), run(k) {
      arrow.position.lerpVectors(from, to, k); arrow.position.y += Math.sin(Math.PI * k) * dist * 0.12;
      arrow.lookAt(to.x, to.y + Math.cos(Math.PI * k) * dist * 0.12, to.z);
    } });
  }

  // ---- sync with the game ---------------------------------------------------------------------
  let syncQueued = false;
  function queueSync() { if (syncQueued) return; syncQueued = true; requestAnimationFrame(() => { syncQueued = false; sync(); }); }
  function sync() {
    const st = S();
    if (!enabled || !THREE || !st?.units) return;
    const cells = allCells();
    const sig = `${cells.length}|${cells.map((h) => terrainKey(h) + (isTower(h) ? "^" : "")).join("")}|${mySeat()}`;
    if (sig !== boardSig) { boardSig = sig; buildBoard(); }
    slideRock(st.shiftV217);
    const fs = (() => { try { return JSON.stringify(st.flames || {}) + "|" + st.turnNumber; } catch { return ""; } })();
    if (fs !== fireSig) { fireSig = fs; buildFire(); }
    // Highlights copied from the 2D tiles.
    const selected = (() => { try { return selectedUnitId; } catch { return null; } })();
    for (const t of tiles.values()) {
      const poly = svgEl.querySelector(`polygon.hex[data-q="${t.hex.q}"][data-r="${t.hex.r}"]`);
      let hit = null;
      if (poly) for (const hl of HIGHLIGHTS) if (poly.classList.contains(hl[0])) { hit = hl; break; }
      t.hl = hit;
      t.overlay.material.color.set(hit ? hit[1] : "#ffffff");
      t.baseOpacity = hit ? hit[2] : 0;
      if (t.props) t.props.traverse((m) => {
        if (m.userData.wellRing) {
          let owner = null; try { owner = v061ManaWellController({ pos: m.userData.wellRing }); } catch {}
          const c = new THREE.Color(owner ? SEAT_COLORS[owner] : "#f2c94c");
          m.material.color.copy(c); m.material.emissive.copy(c);
        }
      });
    }
    const alive = new Map(st.units.filter((u) => u.alive !== false && u.health > 0).map((u) => [u.id, u]));
    const hitDelay = new Map(), hitFrom = new Map();
    // Attacks recorded since the last sync: the attacker swings, the defender reacts on impact.
    let stagger = 0;
    for (const a of pendingAttacks.splice(0)) {
      const fig = figures.get(a.attacker);
      const target = figures.get(a.defender);
      if (!fig || firstSync) continue;
      const tpos = target ? target.root.position.clone() : standAt(a.dPos);
      const impact = animAttack(fig, tpos, a.ranged, stagger);
      if (!hitDelay.has(a.defender)) { hitDelay.set(a.defender, impact); hitFrom.set(a.defender, fig.root.position.clone()); }
      // Retaliation: the defender swings back just after the blow, and the attacker feels it then.
      const atk = alive.get(a.attacker) || st.units.find((u) => u.id === a.attacker);
      const def = alive.get(a.defender);
      if (atk && fig.prev && atk.health < fig.prev.health && target && def) {
        animAttack(target, fig.root.position.clone(), !isAdjacent(def.pos, atk.pos), impact + 0.05);
        hitDelay.set(a.attacker, impact + 0.45);
        hitFrom.set(a.attacker, target.root.position.clone());
        stagger += 0.45;
      }
      stagger += 0.45;
    }
    for (const c of pendingCasts.splice(0)) {
      if (firstSync) continue;
      const caster = (c.sourceId && figures.get(c.sourceId)) || [...figures.values()].find((f) => f.unit.owner === c.owner && f.kind === "leader" && !f.dying);
      const tpos = c.targetId && figures.get(c.targetId) ? figures.get(c.targetId).root.position.clone() : c.tile ? standAt(c.tile) : null;
      if (caster) animCast(caster, tpos);
      else if (tpos) columnEffect(tpos);
      if (c.targetId) { hitDelay.set(c.targetId, Math.max(hitDelay.get(c.targetId) || 0, 0.55)); }
    }
    for (const [id, u] of alive) {
      let fig = figures.get(id);
      const at = standAt(u.pos), look = u.wornV197?.unit.id || "";
      if (fig && fig.look !== look) { figures.delete(id); disposeFigure(fig); fig = null; } // another hero wears Skidbladnir
      if (!fig) {
        fig = makeFigure(u);
        fig.look = look;
        figures.set(id, fig);
        fig.root.position.copy(at);
        fig.root.rotation.y = facingYaw(u);
        fig.yaw = fig.root.rotation.y;
        fig.prev = { q: u.pos.q, r: u.pos.r, health: u.health, facing: u.facing };
        if (!firstSync) animSpawn(fig);
        continue;
      }
      fig.unit = u;
      const prev = fig.prev;
      if (prev.q !== u.pos.q || prev.r !== u.pos.r) {
        const from = fig.basePos ? fig.basePos.clone() : fig.root.position.clone();
        fig.basePos = at.clone();
        const ride = window.CornDwarfLeaders?.slideMs?.(prev, u.pos) || 0;
        if (ride) animRide(fig, from, at, ride / 1000); else animMove(fig, from, at);
      }
      if (u.health < prev.health) animHit(fig, prev.health - u.health, hitFrom.get(id), hitDelay.get(id) || 0);
      else if (u.health > prev.health) animHeal(fig, u.health - prev.health, hitDelay.get(id) || 0);
      if (prev.facing !== u.facing) { fig.turnFrom = fig.yaw; fig.turnAt = now(); }
      fig.prev = { q: u.pos.q, r: u.pos.r, health: u.health, facing: u.facing };
      drawPlate(fig, u);
      fig.ring.material.opacity = selected === id ? 0.9 : 0;
    }
    for (const [id, fig] of figures) {
      if (alive.has(id)) continue;
      figures.delete(id);
      if (firstSync || st.units.some((u) => u.wornV197?.unit.id === id)) { disposeFigure(fig); continue; }
      const lost = fig.prev.health > 0 ? fig.prev.health : 0;
      if (lost) setTimeout(() => floatText(fig, `-${lost}`, "#ff5a4a"), (hitDelay.get(id) || 0) * 1000);
      animDeath(fig, hitDelay.get(id) || 0, hitFrom.get(id));
      dying.push(fig);
    }
    firstSync = false;
  }

  // ---- frame ----------------------------------------------------------------------------------
  function frame() {
    if (!enabled) { loopOn = false; return; }
    requestAnimationFrame(frame);
    // v0.174: nothing to draw while a full-screen menu covers the board (ui-polish.js sets the class).
    if (document.hidden || testClock != null || document.body.classList.contains("cg-menu-up")) return;
    draw();
  }
  function draw() {
    const t = now();
    for (const fig of [...figures.values(), ...dying]) pose(fig, t);
    animateFireAndWater(t);
    dying = dying.filter((f) => { if (f.dead) { disposeFigure(f); return false; } return true; });
    effects = effects.filter((e) => {
      const k = Math.min(1, (t - e.at) / e.dur);
      e.run(k);
      if (k >= 1) { scene.remove(e.obj); e.obj.traverse?.((m) => { m.geometry?.dispose?.(); m.material?.map?.dispose?.(); m.material?.dispose?.(); }); return false; }
      return true;
    });
    const pulse = 0.75 + 0.25 * Math.sin(t * 4);
    for (const tl of tiles.values()) {
      const hov = hover && hover.q === tl.hex.q && hover.r === tl.hex.r;
      const legal = tl.hl && /^legal|spell-source|selected/.test(tl.hl[0]);
      tl.overlay.material.opacity = Math.min(0.95, (tl.baseOpacity || 0) * (legal ? pulse : 1) + (hov ? 0.18 : 0));
      if (tl.props) tl.props.traverse((m) => { if (m.userData.spin) { m.rotation.y = t * 1.2; m.position.y = (m.userData.baseY ?? tl.top + 0.32) + Math.sin(t * 2) * 0.04; } if (m.userData.beam) m.material.opacity = 0.16 + 0.08 * Math.sin(t * 2.4); });
    }
    renderer.render(scene, camera);
  }
  function pose(fig, t) {
    const P = fig.parts;
    const home = fig.basePos || fig.root.position;
    fig.basePos ||= fig.root.position.clone();
    const p = { pos: fig.basePos.clone(), offset: new THREE.Vector3(), lift: 0, lean: 0, armR: 0, armL: 0, legSwing: 0, yaw: facingYaw(fig.unit), yawLock: false, flash: 0, glow: 0, topple: 0, toppleYaw: 0, sink: 0, alpha: 1, scale: 1, shake: 0 };
    void home;
    // Idle: breathing, a little sway.
    const breath = Math.sin(t * 2 + fig.phase);
    p.lean += breath * 0.015;
    p.armR += -0.15 + breath * 0.04;
    if (fig.flying) p.lift += 0.45 + Math.sin(t * 2.4 + fig.phase) * 0.06;
    // A turn eases from the old facing.
    if (fig.turnAt != null) {
      const k = Math.min(1, (t - fig.turnAt) / 0.25);
      p.yaw = lerpAngle(fig.turnFrom ?? p.yaw, p.yaw, ease(k));
      if (k >= 1) fig.turnAt = null;
    }
    fig.anims = fig.anims.filter((a) => {
      if (t < a.at) return true;
      const k = Math.min(1, (t - a.at) / a.dur);
      a.run(k, fig, p);
      if (k >= 1) { a.end?.(fig); return false; }
      return true;
    });
    fig.yaw = p.yaw;
    fig.root.position.copy(p.pos).add(p.offset);
    if (p.shake) { fig.root.position.x += (Math.random() - 0.5) * p.shake; fig.root.position.z += (Math.random() - 0.5) * p.shake; }
    fig.root.position.y += -p.sink;
    fig.root.rotation.y = p.yaw;
    fig.body.position.y = p.lift;
    fig.body.rotation.set(p.lean, 0, 0);
    if (p.topple) { fig.body.rotation.set(0, 0, 0); fig.body.rotateY(p.toppleYaw); fig.body.rotateX(-p.topple); fig.body.rotateY(-p.toppleYaw); }
    fig.body.scale.setScalar(fig.baseScale * p.scale);
    if (P.cardPivot) P.cardPivot.rotation.y = Math.atan2(camera.position.x - fig.root.position.x, camera.position.z - fig.root.position.z) - fig.root.rotation.y;
    if (P.arms) {
      P.arms[1].sh.rotation.set(p.armR, 0, -0.12);
      P.arms[0].sh.rotation.set(-0.9 + p.armL, 0, 0.25);
      P.legs[0].rotation.x = p.legSwing; P.legs[1].rotation.x = -p.legSwing;
      P.torso.rotation.x = p.lean * 0.6;
      if (P.cape) P.cape.rotation.x = 0.12 + Math.abs(p.legSwing) * 0.25 + breath * 0.02;
    }
    if (P.flag) P.flag.rotation.y = Math.sin(t * 1.6 + fig.phase) * 0.18;
    const flash = p.flash, glow = p.glow;
    if (flash !== fig.lastFlash || glow !== fig.lastGlow || p.alpha !== fig.lastAlpha) {
      for (const m of fig.mats) {
        if (!m.emissive) continue;
        m.userData.e0 ||= m.emissive.clone();
        m.userData.i0 ??= m.emissiveIntensity;
        if (flash > 0.01) { m.emissive.set("#ff2a1a"); m.emissiveIntensity = flash * 1.6; }
        else if (glow > 0.01) { m.emissive.set("#fff0b0"); m.emissiveIntensity = glow * 0.9; }
        else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.i0; }
        if (p.alpha < 1) m.opacity = p.alpha;
      }
      fig.lastFlash = flash; fig.lastGlow = glow; fig.lastAlpha = p.alpha;
    }
  }

  // ---- camera and input -----------------------------------------------------------------------
  // The camera sits behind your zone, tilted ~50°, and backs off until every tile fits.
  function placeCamera() {
    if (!camera) return;
    if (view.focus) { // test-only close-up: { x, y, z, d, tilt, yaw }
      const f = view.focus, t = f.tilt ?? 0.5, yw = view.baseYaw + (f.yaw ?? 0);
      camera.position.set(f.x + Math.sin(yw) * Math.cos(t) * f.d, (f.y ?? 0) + Math.sin(t) * f.d, f.z + Math.cos(yw) * Math.cos(t) * f.d);
      camera.lookAt(f.x, f.y ?? 0, f.z); camera.updateMatrixWorld(); return;
    }
    const yaw = view.baseYaw + view.yaw;
    const pts = [...tiles.values()].map((t) => t.mesh.position);
    if (!pts.length) return;
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    const tilt = view.tilt ?? 0.82; // radians above the table: low enough that the far rows recede
    const set = (d) => {
      camera.position.set(cx + Math.sin(yaw) * Math.cos(tilt) * d, Math.sin(tilt) * d, cz + Math.cos(yaw) * Math.cos(tilt) * d);
      camera.lookAt(cx, 0, cz);
      camera.updateMatrixWorld();
    };
    const v = new THREE.Vector3();
    const fits = (d) => {
      set(d);
      for (const p of pts) for (const y of [0, 1.4]) {
        v.set(p.x, y, p.z).project(camera);
        if (Math.abs(v.x) > 0.9 || v.y > 0.93 || v.y < -0.95) return false;
      }
      return true;
    };
    let lo = 3, hi = 80;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    view.fitDist = hi;
    set(hi * view.zoom);
  }
  let hover = null, hoverEl = null;
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(v, camera);
    const roots = [...figures.values()].map((f) => f.root);
    const hitU = raycaster.intersectObjects(roots, true).find((i) => !i.object.isSprite);
    if (hitU) {
      let o = hitU.object; while (o && !o.userData.unitId) o = o.parent;
      const u = o && S()?.units.find((x) => x.id === o.userData.unitId);
      if (u) return { hex: u.pos, unit: u };
    }
    const hitT = raycaster.intersectObjects([...tiles.values()].map((t) => t.mesh), false)[0];
    return hitT ? { hex: hitT.object.userData.hex, unit: null } : null;
  }
  function targetEl(p) {
    if (!p) return null;
    const unit = p.unit || (S()?.units || []).find((u) => u.alive !== false && u.pos.q === p.hex.q && u.pos.r === p.hex.r);
    if (unit) { const tok = svgEl.querySelector(`g.unit-token[data-v067-unit-id="${CSS.escape(unit.id)}"]`); if (tok) return tok; }
    return svgEl.querySelector(`polygon.hex[data-q="${p.hex.q}"][data-r="${p.hex.r}"]`);
  }
  function fire(el, type, ev) {
    if (!el) return;
    const init = { bubbles: true, cancelable: true, clientX: ev?.clientX, clientY: ev?.clientY, view: window };
    el.dispatchEvent(new MouseEvent(type, init));
  }
  function bindInput() {
    let down = null;
    canvas.addEventListener("pointerdown", (ev) => { down = { x: ev.clientX, y: ev.clientY, yaw: view.yaw, drag: false, button: ev.button }; canvas.setPointerCapture(ev.pointerId); });
    canvas.addEventListener("pointermove", (ev) => {
      if (down) {
        const dx = ev.clientX - down.x;
        if (Math.abs(dx) > 6 || Math.abs(ev.clientY - down.y) > 6) down.drag = true;
        if (down.drag) { view.yaw = down.yaw - dx * 0.006; placeCamera(); }
        return;
      }
      const p = pick(ev);
      const h = p?.hex || null;
      if ((h?.q !== hover?.q) || (h?.r !== hover?.r)) {
        hover = h;
        const el = targetEl(p);
        if (el !== hoverEl) { fire(hoverEl, "mouseout", ev); fire(hoverEl, "mouseleave", ev); hoverEl = el; fire(el, "mouseover", ev); fire(el, "mouseenter", ev); }
      }
      if (hoverEl) fire(hoverEl, "mousemove", ev);
      canvas.style.cursor = p ? "pointer" : "default";
    });
    canvas.addEventListener("pointerup", (ev) => {
      const d = down; down = null;
      if (!d || d.drag) return;
      const p = pick(ev);
      const el = targetEl(p);
      if (!el) return;
      if (d.button === 2) fire(el, "contextmenu", ev);
      else fire(el, "click", ev);
    });
    canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
    canvas.addEventListener("pointerleave", (ev) => { hover = null; fire(hoverEl, "mouseout", ev); fire(hoverEl, "mouseleave", ev); hoverEl = null; });
    canvas.addEventListener("wheel", (ev) => { ev.preventDefault(); view.zoom = Math.min(1.5, Math.max(0.55, view.zoom * (ev.deltaY > 0 ? 1.08 : 0.93))); placeCamera(); }, { passive: false });
    canvas.addEventListener("dblclick", () => { view.yaw = 0; view.zoom = 1; placeCamera(); });
  }

  // ---- hooks: who attacked whom, who cast what ------------------------------------------------
  function hook(name, wrap) {
    const prev = window[name];
    if (typeof prev !== "function" || prev.__b3d) return;
    const fn = wrap(prev);
    fn.__b3d = true;
    window[name] = fn;
  }
  // Only the real match: the planner bot tries moves out on copies (CORN_TRIAL_RUN).
  const live = (u) => { const st = S(); return !window.CORN_TRIAL_RUN && !!(u && st?.units?.includes(u)); };
  hook("resolveAttack", (prev) => function (attacker, defender) {
    if (enabled && live(attacker) && defender) pendingAttacks.push({ attacker: attacker.id, defender: defender.id, dPos: { ...defender.pos }, ranged: (attacker.range || 1) > 1 && !isAdjacent(attacker.pos, defender.pos) });
    return prev.apply(this, arguments);
  });
  hook("resolveSpell", (prev) => function (card, target, times, source) {
    const st = S();
    if (enabled && st && !window.CORN_TRIAL_RUN && (!source || live(source))) {
      const unitT = target && target.id && st.units.includes(target) ? target : null;
      const tile = !unitT && target && typeof target.q === "number" ? { q: target.q, r: target.r } : null;
      if (!pendingCasts.some((c) => c.card === card?.id && c.at === st.turnNumber && c.targetId === unitT?.id && c.tile?.q === tile?.q && c.tile?.r === tile?.r)) {
        pendingCasts.push({ card: card?.id, at: st.turnNumber, owner: source?.owner || st.activePlayer, sourceId: source?.id, targetId: unitT?.id, tile });
      }
    }
    return prev.apply(this, arguments);
  });
  function isAdjacent(a, b) { return DIRECTIONS.some((d) => a.q + d.q === b.q && a.r + d.r === b.r); }

  // ---- toggle button and settings -------------------------------------------------------------
  function refreshButton() {
    const b = document.getElementById("b3dToggle");
    if (b) { b.textContent = enabled ? "2D view" : "3D view (beta)"; b.setAttribute("aria-pressed", enabled ? "true" : "false"); }
    const v = document.getElementById("b3dView");
    if (v) { v.hidden = !enabled; v.textContent = sideOn() ? "View: side-on" : "View: behind Leader"; v.title = sideOn() ? "Switch to the view from behind your Leader" : "Switch to the side-on view (your Leader on the left)"; }
    const box = document.querySelector('input[data-st="board3d"]');
    if (box) box.checked = enabled;
  }
  function addButton() {
    const svg = document.getElementById("boardSvg");
    if (!svg || document.getElementById("b3dToggle")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "b3dToggle";
    b.title = "Show the board in 3D (beta: the rules are the same). Drag to turn it, scroll to zoom, double-click to reset.";
    b.addEventListener("click", () => setEnabled(!enabled));
    const parent = svg.parentElement;
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    const v = document.createElement("button");
    v.type = "button"; v.id = "b3dView"; v.hidden = true;
    v.addEventListener("click", () => setSideOn(!sideOn()));
    const row = document.createElement("span"); row.id = "b3dRow";
    row.append(b, v);
    parent.appendChild(row);
    refreshButton();
    placeButton();
    new ResizeObserver(placeButton).observe(svg);
    addEventListener("resize", placeButton);
  }
  // v0.172: on the wide layout the buttons sit in the End Turn dock; elsewhere they keep to the
  // bottom-left corner of the board itself, above anything that slides over the board's box.
  function dockButtons() {
    // v0.191.1: on the wide layout they join the view buttons (Show ranges, Arrows) instead of
    // sitting next to End Turn, so End Turn is the only big button in its corner.
    const row = document.getElementById("b3dRow"), bar = document.getElementById("boardOverlayBar"), dock = document.getElementById("boardActionDockV084");
    if (!row) return false;
    const wide = document.body.classList.contains("bf-wide") && (bar || dock);
    const home = bar || dock;
    if (wide && row.parentElement !== home) home.appendChild(row);
    if (!wide && (row.parentElement === dock || row.parentElement === bar)) document.getElementById("boardSvg")?.parentElement.appendChild(row);
    row.classList.toggle("docked", !!wide);
    row.classList.toggle("in-bar", !!(wide && bar));
    return !!wide;
  }
  function placeButton() {
    const b = document.getElementById("b3dToggle"), svg = document.getElementById("boardSvg");
    if (!b || !svg) return;
    if (dockButtons()) { b.style.left = b.style.top = ""; const v0 = document.getElementById("b3dView"); if (v0) v0.style.left = v0.style.top = ""; return; }
    const parent = b.offsetParent || b.parentElement; // v0.207: as in placeCanvas; its row is an empty box further down
    const a = svg.getBoundingClientRect(), p = parent.getBoundingClientRect();
    let bottom = a.bottom;
    const hand = document.querySelector(".board-hand-panel");
    const hr = hand?.getBoundingClientRect();
    if (hr && hr.height && hr.top < bottom && hr.bottom > a.top + 40) bottom = Math.min(bottom, hr.top);
    b.style.left = `${a.left - p.left + parent.scrollLeft + 12}px`;
    b.style.top = `${bottom - p.top + parent.scrollTop - 38}px`;
    const v = document.getElementById("b3dView");
    if (v) { v.style.left = `${a.left - p.left + parent.scrollLeft + 12 + b.offsetWidth + 8}px`; v.style.top = b.style.top; }
  }
  // The Settings panel: one more checkbox under the look settings.
  new MutationObserver(() => {
    const row = document.getElementById("b3dRow");
    if (row && document.body.classList.contains("bf-wide") !== row.classList.contains("docked")) placeButton();
    else if (row?.classList.contains("docked") && row.parentElement?.id !== "boardActionDockV084") placeButton();
    const anchor = document.querySelector('input[data-st="largeText"]')?.closest("label");
    if (anchor && !document.querySelector('input[data-st="board3d"]')) {
      anchor.insertAdjacentHTML("afterend", `<label><input type="checkbox" data-st="board3d" ${enabled ? "checked" : ""}> 3D view (beta): the board on a stone tablet, with painted standees. Drag to turn the board, scroll to zoom.</label>`);
      document.querySelector('input[data-st="board3d"]').addEventListener("change", (e) => setEnabled(e.target.checked));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const style = document.createElement("style");
  style.textContent = `
    #b3dHost { position: absolute; z-index: 6; border-radius: 14px; overflow: hidden; box-shadow: inset 0 0 0 1px #4a3a1c; }
    #b3dHost[hidden] { display: none; }
    #b3dCanvas { width: 100%; height: 100%; display: block; touch-action: none; }
    body.b3d-on #boardSvg { opacity: 0 !important; }
    #b3dToggle, #b3dView { position: absolute; z-index: 7; padding: 5px 10px; font: 600 12px system-ui, sans-serif; border-radius: 999px;
      background: rgba(27,19,10,.82); color: #f6d77a; border: 1px solid #8a6a2c; cursor: pointer; }
    #b3dView[hidden] { display: none; }
    #b3dToggle:hover, #b3dView:hover { background: rgba(60,42,18,.92); }
    #b3dRow.docked { display: flex; flex-direction: column; gap: 4px; align-self: center; }
    #b3dRow.docked #b3dToggle, #b3dRow.docked #b3dView { position: static; white-space: nowrap; }
    #b3dRow.in-bar { display: inline-flex; gap: 4px; margin-left: 4px; vertical-align: middle; }
    #b3dRow.in-bar #b3dToggle, #b3dRow.in-bar #b3dView { position: static; white-space: nowrap; min-height: 24px; padding: 3px 10px; font-size: 12px; box-sizing: border-box; }
  `;
  document.head.appendChild(style);

  function boot() {
    addButton();
    if (wanted()) start();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else setTimeout(boot, 0);

  // Where a unit or tile is on screen (page pixels), for tests and tips.
  function screenOf(target) {
    if (!camera) return null;
    const fig = typeof target === "string" ? figures.get(target) : null;
    const v = fig ? fig.root.position.clone() : standAt(target);
    if (fig) v.y += 0.6;
    v.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }
  // Tests: setClock(seconds) freezes time, drawAt(seconds) draws that moment; setClock(null) resumes.
  function setClock(t) { testClock = t; }
  function drawAt(t) { testClock = t; draw(); }
  window.CornBoard3D = { tabletFace, stoneCanvas, ancientStones, ancientPick, version: VERSION, setEnabled, get enabled() { return enabled; }, get figures() { return figures; }, get dying() { return dying; }, sync, screenOf, setClock, drawAt, get view() { return view; }, placeCamera: () => placeCamera(), get scene() { return scene; }, get envGroup() { return envGroup; } };
})();
