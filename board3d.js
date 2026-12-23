// v0.170.0 — 3D board (test).
//
// A 3D view of the same board, drawn with Three.js (vendor/three.module.min.js, MIT). Off by
// default: Settings → "3D board (test)", the 3D button by the board, or ?board3d=1.
//
// - The rules don't change. The 2D board is still drawn underneath (invisible); the 3D view
//   reads the same state, copies each tile's highlight from the 2D tile, and passes clicks to
//   the 2D tile or unit token, so every click rule keeps working.
// - Humanum Units are built as armoured miniatures on one shared skeleton: helmet, tabard in
//   the owner's colour, a shield painted with the card's art, a sword (melee) or bow (ranged).
//   Leaders are bigger, crowned and caped. Other factions get a plain robed stand-in for now.
// - Animations: idle, move (a march with a hop per tile), attack (a swing, or a shot for
//   ranged Units), hit (flash, knockback, damage number), heal, death (topple and fade),
//   spawn (rise from the ground) and cast (the caster raises its arms, light falls on the target).
// - The camera sits behind your own zone. Drag to turn the board, scroll to zoom.
(function () {
  "use strict";
  const VERSION = "0.170.0";
  const KEY = "cornBoard3d";
  const FIG_SCALE = 1.55; // miniatures are drawn big enough to read from across the table
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const FACTION_COLORS = { Nereids: "#2f9e9a", Elphin: "#4f8a3a", Daemons: "#8a2430", Sylphs: "#a9c8e8", Duneborn: "#c9a15a", Humanum: "#9aa3ad" };
  const TERRAIN = {
    plains: { h: 0.22, color: "#7c8f45", tex: "plains" },
    forest: { h: 0.26, color: "#3f6b34", tex: "forest" },
    water: { h: 0.10, color: "#2f6e9c", tex: "water" },
    flood: { h: 0.14, color: "#4d7f95", tex: "flood" },
    mountain: { h: 0.5, color: "#7b7468", tex: "mountain" },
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
    ["preview-spell-range", "#b27bff", 0.22],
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
    loading ||= import(new URL("vendor/three.module.min.js", document.baseURI).href).then((m) => (THREE = m));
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
    scene.add(ground);

    new ResizeObserver(placeCanvas).observe(svgEl);
    addEventListener("resize", placeCanvas);
    new MutationObserver(() => { if (enabled) queueSync(); }).observe(svgEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    bindInput();
  }

  function placeCanvas() {
    if (!enabled || !host || !svgEl) return;
    const parent = host.parentElement;
    const a = svgEl.getBoundingClientRect(), b = parent.getBoundingClientRect();
    Object.assign(host.style, { left: `${a.left - b.left + parent.scrollLeft}px`, top: `${a.top - b.top + parent.scrollTop}px`, width: `${a.width}px`, height: `${a.height}px` });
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
    let extent = 4;
    for (const h of cells) {
      const poly = svgEl.querySelector(`polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`);
      const tk = terrainKey(h, poly);
      const T = TERRAIN[tk];
      const geo = hexGeoCache[tk] ||= new THREE.CylinderGeometry(0.97, 0.99, T.h, 6);
      const top = new THREE.MeshStandardMaterial({ color: T.tex ? "#ffffff" : T.color, map: T.tex ? texture(`${BOARD_TERRAIN_ART_ROOT}tile_terrain_${T.tex}.png`) : null, roughness: tk === "water" ? 0.35 : 0.9, metalness: 0 });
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
      const props = terrainProps(tk, w, T.h, h);
      if (props) scene.add(props);
      tiles.set(`${h.q},${h.r}`, { mesh, overlay, terrain: tk, top: T.h, props, hex: h });
      extent = Math.max(extent, Math.hypot(w.x, w.z) + 1);
    }
    view.extent = extent;
    // Camera behind your own zone.
    const seat = mySeat();
    const zone = cells.filter((h) => { try { return isPlayerZone(h, seat); } catch { return false; } }).map(world);
    if (zone.length) {
      const cx = zone.reduce((s, p) => s + p.x, 0) / zone.length, cz = zone.reduce((s, p) => s + p.z, 0) / zone.length;
      view.baseYaw = Math.atan2(cx, cz);
    }
    view.yaw = 0;
    placeCamera();
  }
  function terrainProps(tk, w, top, h) {
    const grp = new THREE.Group();
    const rnd = (n) => { const s = Math.sin((h.q * 12.9898 + h.r * 78.233 + n) * 43758.5453); return s - Math.floor(s); };
    if (tk === "forest") {
      for (let i = 0; i < 3; i++) {
        const a = rnd(i) * Math.PI * 2, r = 0.62 + rnd(i + 9) * 0.18;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.16, 5), new THREE.MeshStandardMaterial({ color: "#5a3d22" }));
        trunk.position.y = 0.08;
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), new THREE.MeshStandardMaterial({ color: "#2f5a2a", roughness: 0.9 }));
        crown.position.y = 0.36;
        tree.add(trunk, crown);
        tree.scale.setScalar(0.8 + rnd(i + 3) * 0.5);
        tree.position.set(w.x + Math.cos(a) * r, top, w.z + Math.sin(a) * r);
        tree.traverse((m) => { if (m.isMesh) m.castShadow = true; });
        grp.add(tree);
      }
    } else if (tk === "mountain") {
      for (let i = 0; i < 2; i++) {
        const a = rnd(i) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + rnd(i + 4) * 0.12, 0), new THREE.MeshStandardMaterial({ color: "#8a8378", roughness: 1, flatShading: true }));
        rock.position.set(w.x + Math.cos(a) * 0.62, top + 0.08, w.z + Math.sin(a) * 0.62);
        rock.castShadow = true;
        grp.add(rock);
      }
    }
    let well = false;
    try { well = typeof v061IsManaWell === "function" && v061IsManaWell(h); } catch {}
    if (well) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: "#7fd3ff", emissive: "#2f8fd8", emissiveIntensity: 1.2, roughness: 0.2 }));
      crystal.position.set(w.x + 0.55, top + 0.32, w.z - 0.32);
      crystal.userData.spin = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.035, 6, 24), new THREE.MeshStandardMaterial({ color: "#7fd3ff", emissive: "#2f8fd8", emissiveIntensity: 0.8 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(w.x, top + 0.02, w.z);
      ring.userData.wellRing = h;
      grp.add(crystal, ring);
    }
    return grp.children.length ? grp : null;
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

    if (kind === "banner") {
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
    const scale = FIG_SCALE * (kind === "leader" ? 1.2 : 1);
    body.scale.setScalar(scale);
    fig.height *= scale;
    root.traverse((m) => { if (m.isMesh && m !== ring) { m.castShadow = true; } });
    root.userData.unitId = u.id;
    // Stats plate.
    fig.plate = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
    fig.plate.renderOrder = 10;
    fig.plate.scale.set(1.3, 0.65, 1);
    fig.plate.position.y = fig.height + (fig.flying ? 0.75 : 0.45);
    root.add(fig.plate);
    drawPlate(fig, u);
    scene.add(root);
    return fig;
  }
  function drawPlate(fig, u) {
    const sig = `${u.attack}|${u.health}|${u.maxHealth}|${u.kind}|${shieldOf(u)}`;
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
    if (fig.kind === "banner" || u.type === "Leader") pill(96, hurt ? "#c0392b" : "#a23b2d", String(Math.max(0, u.health)));
    else { pill(54, "#d1802a", String(u.attack ?? 0)); pill(138, hurt ? "#c0392b" : "#a23b2d", String(Math.max(0, u.health))); }
    const sh = shieldOf(u);
    if (sh) { x.fillStyle = "#3d7fd0"; x.fillRect(80, 2, 32, 24); x.fillStyle = "#fff"; x.font = "700 20px system-ui"; x.textAlign = "center"; x.fillText(String(sh), 96, 15); }
    const old = fig.plate.material.map;
    fig.plate.material.map = new THREE.CanvasTexture(c);
    fig.plate.material.map.colorSpace = THREE.SRGBColorSpace;
    fig.plate.material.needsUpdate = true;
    old?.dispose();
  }
  function shieldOf(u) { const v = u.keywords?.Shield; return typeof v === "number" ? v : v ? 1 : 0; }
  function standAt(h) {
    const t = tiles.get(`${h.q},${h.r}`);
    const w = world(h);
    return new THREE.Vector3(w.x, t ? t.top : 0.22, w.z);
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
    const sig = `${cells.length}|${cells.map((h) => terrainKey(h)).join("")}|${mySeat()}`;
    if (sig !== boardSig) { boardSig = sig; buildBoard(); }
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
          const c = new THREE.Color(owner ? SEAT_COLORS[owner] : "#7fd3ff");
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
      const at = standAt(u.pos);
      if (!fig) {
        fig = makeFigure(u);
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
        animMove(fig, from, at);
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
      if (firstSync) { disposeFigure(fig); continue; }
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
    if (document.hidden || testClock != null) return;
    draw();
  }
  function draw() {
    const t = now();
    for (const fig of [...figures.values(), ...dying]) pose(fig, t);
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
      if (tl.props) tl.props.traverse((m) => { if (m.userData.spin) { m.rotation.y = t * 1.2; m.position.y = tl.top + 0.32 + Math.sin(t * 2) * 0.04; } });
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
    fig.body.scale.setScalar(FIG_SCALE * (fig.kind === "leader" ? 1.2 : 1) * p.scale);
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
        if (Math.abs(v.x) > 0.96 || v.y > 0.9 || v.y < -0.97) return false;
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
    if (b) { b.textContent = enabled ? "2D board" : "3D board (test)"; b.setAttribute("aria-pressed", enabled ? "true" : "false"); }
    const box = document.querySelector('input[data-st="board3d"]');
    if (box) box.checked = enabled;
  }
  function addButton() {
    const svg = document.getElementById("boardSvg");
    if (!svg || document.getElementById("b3dToggle")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "b3dToggle";
    b.title = "Show the board in 3D (a test: the rules are the same). Drag to turn it, scroll to zoom, double-click to reset.";
    b.addEventListener("click", () => setEnabled(!enabled));
    const parent = svg.parentElement;
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    parent.appendChild(b);
    refreshButton();
    placeButton();
    new ResizeObserver(placeButton).observe(svg);
    addEventListener("resize", placeButton);
  }
  // Bottom-left corner of the board itself, above anything that slides over the board's box.
  function placeButton() {
    const b = document.getElementById("b3dToggle"), svg = document.getElementById("boardSvg");
    if (!b || !svg) return;
    const parent = b.parentElement;
    const a = svg.getBoundingClientRect(), p = parent.getBoundingClientRect();
    let bottom = a.bottom;
    const hand = document.querySelector(".board-hand-panel");
    const hr = hand?.getBoundingClientRect();
    if (hr && hr.height && hr.top < bottom && hr.bottom > a.top + 40) bottom = Math.min(bottom, hr.top);
    b.style.left = `${a.left - p.left + parent.scrollLeft + 12}px`;
    b.style.top = `${bottom - p.top + parent.scrollTop - 38}px`;
  }
  // The Settings panel: one more checkbox under the look settings.
  new MutationObserver(() => {
    const anchor = document.querySelector('input[data-st="largeText"]')?.closest("label");
    if (anchor && !document.querySelector('input[data-st="board3d"]')) {
      anchor.insertAdjacentHTML("afterend", `<label><input type="checkbox" data-st="board3d" ${enabled ? "checked" : ""}> 3D board (test): miniatures with battle animations. Drag to turn the board, scroll to zoom.</label>`);
      document.querySelector('input[data-st="board3d"]').addEventListener("change", (e) => setEnabled(e.target.checked));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const style = document.createElement("style");
  style.textContent = `
    #b3dHost { position: absolute; z-index: 6; border-radius: 14px; overflow: hidden; box-shadow: inset 0 0 0 1px #4a3a1c; }
    #b3dHost[hidden] { display: none; }
    #b3dCanvas { width: 100%; height: 100%; display: block; touch-action: none; }
    body.b3d-on #boardSvg { opacity: 0 !important; }
    #b3dToggle { position: absolute; z-index: 7; padding: 5px 10px; font: 600 12px system-ui, sans-serif; border-radius: 999px;
      background: rgba(27,19,10,.82); color: #f6d77a; border: 1px solid #8a6a2c; cursor: pointer; }
    #b3dToggle:hover { background: rgba(60,42,18,.92); }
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
  window.CornBoard3D = { version: VERSION, setEnabled, get enabled() { return enabled; }, get figures() { return figures; }, get dying() { return dying; }, sync, screenOf, setClock, drawAt, get view() { return view; }, placeCamera: () => placeCamera() };
})();
