// v0.176 — Battle close-ups.
//
// When an attack lands, the screen dims for a moment: the attacker's painting slides in from the
// left and the defender's from the right, the attacker lunges, and the hit lands with the attacker's
// faction effect (embers, spray, leaves, feathers, sand or gold sparks), the damage and the defender's
// Health draining. A kill burns the loser's painting away; a counter-attack plays back the other way.
//
// Like combat-fx.js it reads each redraw ("X attacks Y." log lines plus Health changes), so it works
// the same for local play, the bot and online moves. Click, or press Space or Escape, to skip.
// Settings → Board → Battle close-ups: All attacks / My attacks and my Leader / Kills and Leaders / Off.
// It stays off when movement animation is off, and never plays under a full-screen menu.
//
// v0.177: spells get close-ups too. The caster's painting comes in on the left, the spell's card art
// flips up in the middle with its text, and the targets come in on the right (up to four, smaller
// when there are several). A beam in the caster's colour lands on them: damage, healing, kills, new
// keywords and statuses, Attack gained and Units summoned all show. Spells costing 5 or more, and any
// spell that kills or hits a Leader, always play; others follow the Battle close-ups choice.
// Settings → Board → Spell close-ups turns them on or off on their own (stored in cornSpellCutins).
(function () {
  "use strict";

  const VERSION = "0.216.1";
  const KEY = "cornCutins";
  const SPELL_KEY = "cornSpellCutins";
  const BIG_SPELL = 5; // Mana cost from which a spell always gets its close-up
  const spellsOn = () => localStorage.getItem(SPELL_KEY) !== "off";
  const MODES = [["all", "All attacks"], ["mine", "My attacks and my Leader"], ["big", "Kills and Leader hits"], ["off", "Off"]];
  const known = new Map();
  let lastLogLength = 0, firstFrame = true, layer = null, queue = [], playing = null;

  const mode = () => { const m = localStorage.getItem(KEY); return MODES.some(([k]) => k === m) ? m : "big"; }; // default: kills and Leader hits
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(-a.q - a.r + b.q + b.r)) / 2;
  const speed = () => Math.max(0.3, Number(window.CornSoundMotion?.settings?.speed) || 1);

  function motionOn() {
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return window.CornSoundMotion?.settings?.motion !== false;
    } catch { return true; }
  }
  function mySeat() { try { return window.CornMatchScreens?.mySeat?.() || null; } catch { return null; } }
  function cardOf(u) { return (window.CARD_DB && CARD_DB[u.cardId]) || (window.LEADER_DB && (LEADER_DB[u.cardId] || LEADER_DB[u.leaderId])) || null; }
  function factionOf(u) {
    const c = cardOf(u);
    return c?.faction || state?.players?.[u.owner]?.faction || "";
  }
  function artOf(u) {
    let src = "";
    try { src = window.CornArtLookup?.painting?.(u.cardId, cardOf(u)) || ""; } catch {}
    if (!src) try { src = typeof v067ArtPathForUnit === "function" ? v067ArtPathForUnit(u) : ""; } catch {}
    return src;
  }

  // Each faction's colour and what flies off a hit.
  const FX = {
    Humanum: { col: "#e9c25a", glow: "rgba(233,194,90,.55)", bits: "spark" },
    Nereids: { col: "#5fd0e6", glow: "rgba(80,190,230,.55)", bits: "drop" },
    Elphin: { col: "#7fcf62", glow: "rgba(110,200,90,.5)", bits: "leaf" },
    Daemons: { col: "#ff6a2a", glow: "rgba(255,90,30,.6)", bits: "ember" },
    Sylphs: { col: "#c9a8ff", glow: "rgba(190,160,255,.55)", bits: "feather" },
    Duneborn: { col: "#e7b36a", glow: "rgba(230,170,90,.55)", bits: "sand" },
    Dwarves: { col: "#f0a060", glow: "rgba(240,150,80,.55)", bits: "spark" }
  };
  const fxOf = (u) => FX[factionOf(u)] || FX.Humanum;

  // ---- v0.182: Leader poses and signature strikes ------------------------------------------------
  // The Leaders in use each have two painted poses (assets/art/leaders/poses/<id>_attack|cast),
  // facing right. A Leader's panel opens on their usual painting and switches to the pose as they
  // strike or cast (mirrored when they stand on the right), and their own effect lands on the target.
  const POSED = new Set(["humanum_darius", "humanum_seraphine", "elphin_oakheart", "elphin_nyxa", "nereid_leader", "nereid_ondine",
    "daemon_malgrith", "daemon_karzul", "sylph_zephyra", "sylph_voltaris", "dune_sehkara", "dune_yusef", "dwarf_motsognir", "dwarf_magda", "dwarf_skidbladnir"]);
  const leaderIdOf = (u) => (u && u.type === "Leader" ? u.leaderId || u.cardId || "" : "");
  // Poses repainted after release get a query so the Cloudflare art cache (7 days) serves the new one.
  const REDONE = { elphin_nyxa_attack: "210", elphin_nyxa_windup: "210", humanum_darius_attack: "210", humanum_darius_windup: "210", elphin_oakheart_cast: "183",
    dwarf_magda_windup: "216", dwarf_magda_attack: "216", dwarf_magda_cast: "216" };
  const poseOf = (u, kind) => { const id = leaderIdOf(u); if (!POSED.has(id)) return ""; const v = REDONE[`${id}_${kind}`]; return `assets/art/leaders/poses/${id}_${kind}.webp${v ? `?v=${v}` : ""}`; };
  // v0.183 test: a wind-up frame (weapon drawn back) shown for a beat before the attack pose, so the
  // strike reads as a movement. Darius only for now; other Leaders strike straight away.
  const WINDUP = POSED; // v0.184: all 12 Leaders have a wind-up frame
  const windupOf = (u) => (WINDUP.has(leaderIdOf(u)) ? poseOf(u, "windup") : "");
  const preload = (u) => {
    for (const src of [windupOf(u), poseOf(u, "attack"), poseOf(u, "cast")]) if (src) new Image().src = src;
    for (const k of ["attack", "cast"]) { const c = window.CornLeaderVideo?.src?.(leaderIdOf(u), k); if (c) fetch(c).catch(() => {}); }
  };
  // v0.184: Leaders with their own move (leader-strikes.js) play it instead of the strokes below.
  const strikeOf = (u) => { const id = leaderIdOf(u); return id && window.CornLeaderStrikes?.has(id) ? id : ""; };
  const centre = (box) => { const r = (box?.querySelector(".bci-frame") || box)?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height * .45 } : { x: innerWidth / 2, y: innerHeight / 2 }; };
  // Each signature is a few strokes drawn on a 200 x 200 box over the target.
  const SIG = {
    humanum_darius: ["#ffd75a", ["M24 34 Q118 52 176 172", "M40 30 Q130 60 170 150"]],
    humanum_seraphine: ["#fff0b0", Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `M${100 + Math.cos(a) * 26} ${100 + Math.sin(a) * 26} L${(100 + Math.cos(a) * 92).toFixed(1)} ${(100 + Math.sin(a) * 92).toFixed(1)}`; }).concat(["M100 62 A38 38 0 1 1 99.9 62"])],
    elphin_oakheart: ["#8fe070", 14, ["M30 200 L44 150 L36 110 L52 60", "M80 200 L92 140 L80 96 L98 40", "M130 200 L118 150 L132 100 L120 50", "M172 200 L160 160 L170 120 L156 80"]],
    elphin_nyxa: ["#7dff6a", ["M36 36 L164 164", "M164 36 L36 164", "M60 30 Q100 110 140 30"]],
    nereid_leader: ["#7fe3ff", ["M6 160 C50 60 130 30 192 92 C150 70 118 100 132 140", "M10 180 C70 120 140 120 196 160"]],
    nereid_ondine: ["#5fd0e6", ["M100 100 m0 -8 a8 8 0 1 1 -1 0 m1 -20 a28 28 0 1 1 -1 0 m1 -22 a50 50 0 1 1 -1 0 m1 -24 a74 74 0 1 1 -1 0"]],
    daemon_malgrith: ["#ff8a2a", ["M14 168 Q100 -10 186 168", "M40 170 Q100 40 160 170"]],
    daemon_karzul: ["#ff5a1a", Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (1.1 + i * 0.13); return `M100 190 Q${(100 + Math.cos(a) * 60).toFixed(1)} ${(190 + Math.sin(a) * 110).toFixed(1)} ${(100 + Math.cos(a) * 120).toFixed(1)} ${(190 + Math.sin(a) * 150).toFixed(1)}`; }), 18],
    sylph_zephyra: ["#ece4ff", ["M4 70 C60 40 120 100 196 60", "M4 110 C60 80 120 140 196 100", "M4 150 C60 120 120 180 196 140"]],
    sylph_voltaris: ["#e2d4ff", ["M118 0 L84 76 L122 86 L70 200", "M150 10 L130 60 L152 66 L124 130"]],
    dune_sehkara: ["#f0c060", ["M10 40 Q110 40 150 90", "M10 100 Q110 100 160 110", "M10 160 Q110 160 150 130"]],
    dune_yusef: ["#ffd27a", ["M100 20 A80 80 0 1 1 99.9 20", "M100 30 L160 135 L40 135 Z", "M100 170 L40 65 L160 65 Z"]],
    dwarf_motsognir: ["#ff9a3c", ["M40 40 L160 40 L160 100 L40 100 Z", "M100 100 L100 190"], 12],
    dwarf_magda: ["#ffc27a", ["M72 188 L80 92 L74 74 L102 12 L122 66 L117 96 L128 188", "M66 188 L50 128 L56 112 L34 66 L68 108", "M134 188 L148 136 L143 118 L168 78 L160 142 L170 188", "M102 12 L98 84 L108 120 L100 188"], 10],
    dwarf_skidbladnir: ["#ffd75a", ["M14 120 Q50 172 110 160 Q168 150 172 60 Q174 34 150 40", "M96 156 L96 34", "M96 42 Q140 66 100 118"], 10]
  };
  function signature(u, x, mirror) {
    const sig0 = SIG[leaderIdOf(u)];
    if (!sig0) return null;
    const paths = sig0.find(Array.isArray), width = sig0.find((v) => typeof v === "number") || 9, sig = [sig0[0], paths];
    const el = document.createElement("div");
    el.className = "bci-sig";
    el.style.left = x; el.style.setProperty("--col", sig[0]); el.style.setProperty("--w", width);
    el.innerHTML = `<svg viewBox="0 0 200 200" style="${mirror ? "transform:scaleX(-1)" : ""}">${sig[1].map((d, i) => `<path pathLength="1" d="${d}" style="animation-delay:${i * 40}ms"/><path class="core" pathLength="1" d="${d}" style="animation-delay:${i * 40}ms"/>`).join("")}</svg>`;
    return el;
  }
  function strikePose(panel, u, kind) {
    const src = kind === "windup" ? windupOf(u) : poseOf(u, kind), img = panel?.querySelector(".bci-pose");
    if (!src || !img) return;
    // v0.188.4 test (leader-video.js): the pose comes alive with its Midjourney Animate clip.
    const clip = kind === "windup" ? "" : window.CornLeaderVideo?.src?.(leaderIdOf(u), kind);
    // v0.210: Nyx'a's clip starts at full draw, so her drawn bow stays up until it plays; the picture
    // of the loosed arrow is for when it can't.
    const held = clip && kind === "attack" && leaderIdOf(u) === "elphin_nyxa";
    img.src = held ? windupOf(u) : src;
    panel.classList.add("posed");
    panel.querySelector(".bci-pose-v")?.remove();
    if (clip) {
      const v = document.createElement("video");
      v.className = "bci-pose-v"; v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = clip;
      v.playbackRate = Math.min(2, 1.25 * speed());
      v.addEventListener("playing", () => v.classList.add("live"), { once: true });
      const drop = () => { v.remove(); if (held) img.src = src; };
      v.addEventListener("error", drop, { once: true });
      img.after(v);
      v.play?.().catch(drop);
    }
  }

  function installStyles() {
    if (document.getElementById("bciStyles")) return;
    const s = document.createElement("style");
    s.id = "bciStyles";
    s.textContent = `
      #bciLayer { position: fixed; inset: 0; z-index: 9000; display: none; cursor: pointer; overflow: hidden; }
      #bciLayer.on { display: block; }
      #bciLayer .bci-dim { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(10,6,3,.72), rgba(5,3,1,.93)); animation: bci-fade var(--t1) ease-out both; }
      #bciLayer .bci-band { position: absolute; left: -4%; right: -4%; top: 50%; height: min(62vh, 520px); transform: translateY(-50%) skewY(-4deg);
        background: linear-gradient(180deg, rgba(0,0,0,0), rgba(18,12,7,.92) 9%, rgba(26,18,10,.96) 50%, rgba(18,12,7,.92) 91%, rgba(0,0,0,0));
        border-top: 2px solid rgba(217,169,62,.55); border-bottom: 2px solid rgba(217,169,62,.55); animation: bci-band var(--t1) cubic-bezier(.2,.8,.3,1) both; }
      #bciLayer .bci-side { position: absolute; top: 50%; width: min(34vw, 420px); height: min(56vh, 470px); transform: translateY(-50%); }
      #bciLayer .bci-a { left: 9vw; animation: bci-in-l var(--t1) cubic-bezier(.15,.85,.3,1) both; }
      #bciLayer .bci-d { right: 9vw; animation: bci-in-r var(--t1) cubic-bezier(.15,.85,.3,1) both; }
      #bciLayer .bci-frame { position: absolute; inset: 0; border-radius: 10px; overflow: hidden; background: #120c07;
        border: 3px solid var(--col); box-shadow: 0 0 0 2px rgba(0,0,0,.8), 0 0 38px var(--glow), 0 18px 40px rgba(0,0,0,.7); }
      #bciLayer .bci-frame img { width: 100%; height: 100%; object-fit: cover; object-position: center 22%; display: block; }
      #bciLayer .bci-frame img.bci-pose { position: absolute; inset: 0; opacity: 0; object-position: center 18%; transition: opacity .12s ease-out; }
      #bciLayer .bci-d .bci-frame img.bci-pose { transform: scaleX(-1); }
      #bciLayer .posed .bci-frame img.bci-pose { opacity: 1; }
      #bciLayer .bci-frame video.bci-pose-v { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 18%; opacity: 0; transition: opacity .1s ease-out; }
      #bciLayer .bci-d .bci-frame video.bci-pose-v { transform: scaleX(-1); }
      #bciLayer .bci-frame video.bci-pose-v.live { opacity: 1; }
      #bciLayer .windup .bci-frame { transform: translateX(var(--back, -10px)) scale(.985); transition: transform .2s ease-out; }
      #bciLayer .bci-d.windup .bci-frame { --back: 10px; }
      #bciLayer .bci-sig { position: absolute; z-index: 6; top: 50%; width: min(30vw, 380px); aspect-ratio: 1; transform: translate(-50%, -50%); pointer-events: none; }
      #bciLayer .bci-sig svg { width: 100%; height: 100%; overflow: visible; }
      #bciLayer .bci-sig path { fill: none; stroke: var(--col); stroke-width: var(--w, 9); stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1;
        filter: drop-shadow(0 0 10px var(--col)); animation: bci-draw .3s cubic-bezier(.3,.7,.3,1) forwards, bci-sigout .5s ease-in .55s forwards; }
      #bciLayer .bci-sig path.core { stroke: #fff; stroke-width: 3; filter: none; }
      @keyframes bci-draw { to { stroke-dashoffset: 0; } }
      @keyframes bci-sigout { to { opacity: 0; stroke-width: 1; } }
      #bciLayer .bci-frame::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(8,5,2,.92)); }
      #bciLayer .bci-name { position: absolute; left: 14px; right: 70px; bottom: 34px; z-index: 2; font: 700 22px/1.1 Georgia, serif; color: #f6e6bd; text-shadow: 0 2px 4px #000; }
      #bciLayer .bci-name small { display: block; font: 600 12px/1.4 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--col); }
      #bciLayer .bci-hp { position: absolute; left: 14px; right: 14px; bottom: 14px; height: 10px; z-index: 2; border-radius: 5px; background: rgba(0,0,0,.7); border: 1px solid rgba(255,255,255,.18); overflow: hidden; }
      #bciLayer .bci-hp i { position: absolute; inset: 0; width: var(--from); background: linear-gradient(90deg, #b8281c, #f05a3a); transition: width calc(var(--t1) * .9) ease-out; }
      #bciLayer .bci-hpn { position: absolute; right: 14px; bottom: 28px; z-index: 3; font: 700 14px/1 system-ui, sans-serif; color: #f6e6bd; text-shadow: 0 1px 3px #000; }
      #bciLayer .bci-hp b { display: none; font: 700 13px/1 system-ui, sans-serif; color: #f6e6bd; text-shadow: 0 1px 3px #000; }
      #bciLayer .bci-num { position: absolute; z-index: 8; left: 50%; top: 38%; transform: translate(-50%,-50%); font: 900 64px/1 Georgia, serif; color: #ff5a3c;
        paint-order: stroke; -webkit-text-stroke: 6px rgba(20,6,2,.95); animation: bci-num calc(var(--t1) * 2.4) cubic-bezier(.2,.8,.3,1) both; white-space: nowrap; }
      #bciLayer .bci-num.zero { color: #d8d2c4; font-size: 44px; }
      #bciLayer .bci-num.ko { color: #ffd36a; font-size: 46px; letter-spacing: .08em; }
      #bciLayer .bci-flash { position: absolute; inset: 0; z-index: 4; background: radial-gradient(circle at var(--x) 50%, rgba(255,250,235,.95), rgba(255,220,160,.25) 30%, rgba(0,0,0,0) 60%); animation: bci-flash .32s ease-out both; pointer-events: none; }
      #bciLayer .bci-burst { position: absolute; z-index: 6; top: 50%; width: 0; height: 0; }
      #bciLayer .bci-burst i { position: absolute; left: 0; top: 0; animation: bci-bit var(--d) cubic-bezier(.15,.7,.35,1) both; }
      #bciLayer .bit-spark { width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: radial-gradient(circle, #fffbe6, #f0c040 50%, rgba(200,140,20,0) 72%); }
      #bciLayer .bit-ember { width: 9px; height: 9px; margin: -4px; border-radius: 50%; background: radial-gradient(circle, #fff1c0, #ff7a20 45%, rgba(200,40,0,0) 72%); }
      #bciLayer .bit-drop { width: 7px; height: 12px; margin: -6px -3px; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; background: linear-gradient(#e8fbff, #49b8de); opacity: .9; }
      #bciLayer .bit-leaf { width: 12px; height: 7px; margin: -3px -6px; border-radius: 0 100% 0 100%; background: linear-gradient(135deg, #b6ef7a, #3d8a2c); }
      #bciLayer .bit-feather { width: 18px; height: 5px; margin: -2px -9px; border-radius: 50%; background: linear-gradient(90deg, rgba(255,255,255,0), #f4efff 40%, #c9b4ff); }
      #bciLayer .bit-sand { width: 5px; height: 5px; margin: -2px; border-radius: 50%; background: #e9be7a; box-shadow: 0 0 4px rgba(233,190,122,.7); }
      #bciLayer .bci-skip { position: absolute; right: 18px; bottom: 14px; font: 600 12px/1 system-ui, sans-serif; color: rgba(246,230,189,.55); letter-spacing: .06em; }
      #bciLayer .lunge-r { animation: bci-lunge-r var(--t2) cubic-bezier(.3,0,.2,1) both; }
      #bciLayer .lunge-l { animation: bci-lunge-l var(--t2) cubic-bezier(.3,0,.2,1) both; }
      #bciLayer .hit { animation: bci-hit .38s ease-out both; }
      #bciLayer .ko .bci-frame { animation: bci-ko calc(var(--t1) * 2.6) ease-in forwards; }
      #bciLayer.out { animation: bci-fade var(--t1) ease-in reverse both; }
      @keyframes bci-fade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes bci-band { from { transform: translateY(-50%) skewY(-4deg) scaleY(0); } to { transform: translateY(-50%) skewY(-4deg) scaleY(1); } }
      @keyframes bci-in-l { from { opacity: 0; transform: translate(-70vw, -50%) rotate(-6deg); } to { opacity: 1; transform: translate(0, -50%); } }
      @keyframes bci-in-r { from { opacity: 0; transform: translate(70vw, -50%) rotate(6deg); } to { opacity: 1; transform: translate(0, -50%); } }
      @keyframes bci-lunge-r { 0% { transform: translate(0,-50%); } 45% { transform: translate(-3vw,-50%) scale(.97); } 70% { transform: translate(14vw,-50%) scale(1.06); } 100% { transform: translate(0,-50%); } }
      @keyframes bci-lunge-l { 0% { transform: translate(0,-50%); } 45% { transform: translate(3vw,-50%) scale(.97); } 70% { transform: translate(-14vw,-50%) scale(1.06); } 100% { transform: translate(0,-50%); } }
      @keyframes bci-hit { 0%,100% { transform: translate(0,-50%); } 20% { transform: translate(18px,-50%) rotate(1.5deg); } 45% { transform: translate(-12px,-50%) rotate(-1deg); } 70% { transform: translate(6px,-50%); } }
      @keyframes bci-flash { from { opacity: 1; } to { opacity: 0; } }
      @keyframes bci-num { 0% { opacity: 0; transform: translate(-50%,-30%) scale(.5); } 14% { opacity: 1; transform: translate(-50%,-60%) scale(1.25); } 30% { transform: translate(-50%,-65%) scale(1); } 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%,-110%) scale(.95); } }
      @keyframes bci-bit { from { transform: translate(0,0) rotate(0); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) rotate(var(--rot)); opacity: 0; } }
      @keyframes bci-ko { 0% { filter: none; clip-path: inset(0 0 0 0); } 35% { filter: grayscale(1) brightness(.7) sepia(.4); clip-path: inset(0 0 0 0); }
        100% { filter: grayscale(1) brightness(.25); clip-path: inset(0 0 100% 0); opacity: .2; } }
      /* v0.177 spell close-ups */
      #bciLayer.spell .bci-a { left: 4vw; width: min(27vw, 340px); }
      #bciLayer .bci-card { position: absolute; left: 50%; top: 50%; width: min(24vw, 300px); z-index: 3; transform: translate(-50%, -50%);
        animation: bci-flip calc(var(--t1) * 1.6) cubic-bezier(.2,.8,.3,1) both; animation-delay: calc(var(--t1) * .6); }
      #bciLayer .bci-card .bci-art { height: min(32vh, 290px); border-radius: 10px; overflow: hidden; border: 3px solid var(--col);
        box-shadow: 0 0 0 2px rgba(0,0,0,.8), 0 0 46px var(--glow), 0 14px 34px rgba(0,0,0,.7); background: #120c07; }
      #bciLayer .bci-card .bci-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
      #bciLayer .bci-card h3 { margin: 10px 0 2px; font: 700 21px/1.15 Georgia, serif; color: #f6e6bd; text-align: center; text-shadow: 0 2px 4px #000; }
      #bciLayer .bci-card h3 i { display: inline-grid; place-items: center; width: 24px; height: 24px; margin-right: 8px; border-radius: 50%; font: 800 13px/1 system-ui, sans-serif;
        font-style: normal; color: #1a1208; background: radial-gradient(circle at 35% 30%, #fff1b8, #d9a93e 60%, #8a6420); vertical-align: 2px; }
      #bciLayer .bci-card p { margin: 0; font: 14px/1.4 Georgia, serif; color: #e8dcc0; text-align: center; text-shadow: 0 1px 3px #000;
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      #bciLayer .bci-card small { display: block; text-align: center; margin-top: 2px; font: 700 11px/1.3 system-ui, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--col); }
      #bciLayer .bci-tg { position: absolute; right: 4vw; top: 50%; width: min(27vw, 340px); height: min(56vh, 470px); transform: translateY(-50%);
        display: flex; flex-direction: column; gap: 10px; animation: bci-in-r var(--t1) cubic-bezier(.15,.85,.3,1) both; }
      #bciLayer .bci-tg .bci-side { position: relative; top: auto; right: auto; left: auto; width: 100%; height: auto; flex: 1; transform: none; animation: none; min-height: 0; }
      #bciLayer .bci-tg.n2 .bci-name, #bciLayer .bci-tg.n3 .bci-name, #bciLayer .bci-tg.n4 .bci-name { font-size: 15px; bottom: 24px; }
      #bciLayer .bci-tg.n3 .bci-name small, #bciLayer .bci-tg.n4 .bci-name small { display: none; }
      #bciLayer .bci-tg.n3 .bci-hpn, #bciLayer .bci-tg.n4 .bci-hpn { bottom: 20px; font-size: 12px; }
      #bciLayer .bci-tg.n3 .bci-hp, #bciLayer .bci-tg.n4 .bci-hp { bottom: 8px; height: 7px; }
      #bciLayer .bci-tg .hit { animation: bci-hit2 .38s ease-out both; }
      #bciLayer .bci-tnum { position: absolute; left: 50%; top: 34%; z-index: 4; transform: translate(-50%,-50%); font: 900 44px/1 Georgia, serif; color: #ff5a3c; white-space: nowrap;
        paint-order: stroke; -webkit-text-stroke: 5px rgba(20,6,2,.95); animation: bci-num calc(var(--t1) * 2.6) cubic-bezier(.2,.8,.3,1) both; }
      #bciLayer .bci-tnum.heal { color: #7dff8a; -webkit-text-stroke-color: rgba(4,30,8,.95); }
      #bciLayer .bci-tnum.ko { color: #ffd36a; font-size: 30px; letter-spacing: .06em; top: 58%; }
      #bciLayer .bci-tg.n3 .bci-tnum, #bciLayer .bci-tg.n4 .bci-tnum { font-size: 30px; top: 40%; }
      #bciLayer .bci-chips { position: absolute; left: 8px; right: 8px; top: 8px; z-index: 4; display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }
      #bciLayer .bci-chips b { font: 700 12px/1 system-ui, sans-serif; padding: 5px 9px; border-radius: 999px; color: #1a1208; background: linear-gradient(#fff1b8, #d9a93e);
        box-shadow: 0 2px 8px rgba(0,0,0,.6); animation: bci-chip .45s cubic-bezier(.2,.8,.3,1.4) both; }
      #bciLayer .bci-chips b.bad { color: #fff; background: linear-gradient(#b0503a, #6e2416); }
      #bciLayer .bci-beam { position: absolute; z-index: 2; left: 50%; right: 10vw; top: 50%; height: 16px; margin-top: -8px; border-radius: 8px; transform-origin: left center;
        background: linear-gradient(90deg, rgba(255,255,255,0), var(--col) 30%, #fff 70%, var(--col)); box-shadow: 0 0 30px var(--glow); animation: bci-beam calc(var(--t1) * 1.5) ease-out both; }
      #bciLayer .bci-sweep { position: absolute; inset: 0; z-index: 2; background: linear-gradient(100deg, rgba(0,0,0,0) 30%, var(--glow) 50%, rgba(0,0,0,0) 70%);
        animation: bci-sweep calc(var(--t1) * 2.2) ease-in-out both; }
      @keyframes bci-flip { from { opacity: 0; transform: translate(-50%, -38%) perspective(900px) rotateY(85deg) scale(.8); } to { opacity: 1; transform: translate(-50%, -50%) perspective(900px) rotateY(0) scale(1); } }
      @keyframes bci-beam { 0% { transform: scaleX(0); opacity: 1; } 55% { transform: scaleX(1); opacity: 1; } 100% { transform: scaleX(1); opacity: 0; } }
      @keyframes bci-sweep { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
      @keyframes bci-chip { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }
      @keyframes bci-hit2 { 0%,100% { transform: none; } 20% { transform: translateX(14px) rotate(1deg); } 45% { transform: translateX(-9px); } 70% { transform: translateX(4px); } }
    `;
    document.head.appendChild(s);
  }

  function ensureLayer() {
    if (layer && document.body.contains(layer)) return layer;
    layer = document.createElement("div");
    layer.id = "bciLayer";
    layer.setAttribute("role", "presentation");
    layer.addEventListener("click", skip);
    document.body.appendChild(layer);
    return layer;
  }
  addEventListener("keydown", (e) => {
    if (!playing || !["Escape", " ", "Enter"].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); skip();
  }, true);

  function side(u, cls, hpBefore, hpAfter) {
    const fx = fxOf(u);
    const max = Math.max(1, Number(u.maxHealth) || hpBefore || 1);
    const from = Math.max(0, Math.min(100, 100 * hpBefore / max)), to = Math.max(0, Math.min(100, 100 * hpAfter / max));
    const kind = u.type === "Leader" ? `${esc(factionOf(u))} Leader` : esc(factionOf(u));
    return `<div class="bci-side ${cls}" style="--col:${fx.col};--glow:${fx.glow}" data-to="${to}%">
      <div class="bci-frame"><img src="${esc(artOf(u))}" alt="">${poseOf(u, "attack") ? `<img class="bci-pose" alt="">` : ""}</div>
      <div class="bci-name"><small>${kind}</small>${esc(u.name)}</div>
      <div class="bci-hp" style="--from:${from}%"><i></i></div><div class="bci-hpn">${Math.max(0, hpBefore)} / ${max}</div>
    </div>`;
  }

  function burst(x, fx, n) {
    const el = document.createElement("div");
    el.className = "bci-burst";
    el.style.left = x;
    let html = "";
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 260;
      const up = fx.bits === "ember" || fx.bits === "feather" ? -120 : fx.bits === "drop" || fx.bits === "sand" ? 90 : 0;
      html += `<i class="bit-${fx.bits}" style="--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r * 0.7 + up}px;--rot:${Math.random() * 540 - 270}deg;--d:${(0.55 + Math.random() * 0.6).toFixed(2)}s"></i>`;
    }
    el.innerHTML = html;
    return el;
  }

  function wait(ms) { return new Promise((r) => { playing.timers.push(setTimeout(r, ms)); }); }

  // ---- spells -------------------------------------------------------------------------------
  const KW = (k) => String(k).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/V\d+$/, "").trim();
  function chipsOf(t) {
    const out = [];
    if (t.summoned) out.push(["Summoned", ""]);
    if (t.atk) out.push([`${t.atk > 0 ? "+" : ""}${t.atk} Attack`, t.atk < 0 ? "bad" : ""]);
    if (t.maxHp > 0) out.push([`+${t.maxHp} max Health`, ""]);
    for (const k of t.kw) out.push([KW(k), ""]);
    for (const k of t.st) out.push([KW(k), /stun|poison|burn|root|slow|frozen|freeze|silence|weak|curse|mark|taunted|doom|bleed/i.test(k) ? "bad" : ""]);
    return out.slice(0, 4);
  }
  async function playSpell(ev) {
    const el = ensureLayer();
    const k = speed() * (ev.quick ? 0.75 : 1);
    const T = (ms) => Math.round(ms * k);
    const fx = fxOf(ev.caster);
    const card = ev.card || {};
    const n = Math.min(4, ev.targets.length);
    el.className = "on spell";
    el.style.setProperty("--t1", `${T(340)}ms`);
    el.style.setProperty("--t2", `${T(420)}ms`);
    const shown = ev.targets.slice(0, 4);
    const tgHtml = n ? `<div class="bci-tg n${n}" style="--col:${fx.col};--glow:${fx.glow}">${shown.map((t) => side(t.u, "", t.hpBefore, t.hpAfter)).join("")}</div>` : "";
    let art = "";
    try { art = window.CornArtLookup?.painting?.(card.id || ev.cardId, card) || ""; } catch {}
    el.innerHTML = `<div class="bci-dim"></div><div class="bci-band"></div>
      ${side(ev.caster, "bci-a", ev.casterHp, ev.casterHp)}
      <div class="bci-card" style="--col:${fx.col};--glow:${fx.glow}">
        <div class="bci-art"><img src="${esc(art)}" alt=""></div>
        <h3><i>${esc(card.cost ?? "")}</i>${esc(card.name || ev.name)}</h3>
        <small>${esc(card.faction || factionOf(ev.caster))} spell${ev.targets.length > 4 ? ` · ${ev.targets.length} targets` : ""}</small>
        <p>${esc(card.text || "")}</p>
      </div>${tgHtml}
      <div class="bci-skip">Click to skip</div>`;
    await wait(T(380 + 560));
    strikePose(el.querySelector(".bci-a"), ev.caster, "cast");
    const own = strikeOf(ev.caster);
    if (n) {
      if (own) await wait(window.CornLeaderStrikes.play(el, own, centre(el.querySelector(".bci-a")), centre(el.querySelector(".bci-tg")), k));
      else {
        const beam = document.createElement("div"); beam.className = "bci-beam"; beam.style.setProperty("--col", fx.col); beam.style.setProperty("--glow", fx.glow); el.appendChild(beam);
        await wait(T(260));
      }
      const panels = [...el.querySelectorAll(".bci-tg .bci-side")];
      const flash = document.createElement("div"); flash.className = "bci-flash"; flash.style.setProperty("--x", "80%"); el.appendChild(flash);
      el.appendChild(burst("80%", fx, 22 + n * 6));
      if (!own) { const sig = signature(ev.caster, "80%", false); if (sig) el.appendChild(sig); }
      shown.forEach((t, i) => {
        const p = panels[i]; if (!p) return;
        if (t.dmg > 0) { p.classList.remove("hit"); void p.offsetWidth; p.classList.add("hit"); }
        const bar = p.querySelector(".bci-hp i"); if (bar) bar.style.width = p.dataset.to;
        const lbl = p.querySelector(".bci-hpn"); if (lbl) lbl.textContent = lbl.textContent.replace(/^-?\d+/, String(Math.max(0, t.hpAfter)));
        const num = t.dmg > 0 ? `-${t.dmg}` : t.heal > 0 ? `+${t.heal}` : "";
        if (num) { const d = document.createElement("div"); d.className = `bci-tnum${t.heal > 0 && !t.dmg ? " heal" : ""}`; d.textContent = num; p.appendChild(d); }
        const chips = chipsOf(t);
        if (chips.length) { const c = document.createElement("div"); c.className = "bci-chips"; c.innerHTML = chips.map(([txt, cls]) => `<b class="${cls}">${esc(txt)}</b>`).join(""); p.appendChild(c); }
      });
      if (shown.some((t) => t.died)) {
        await wait(T(420));
        shown.forEach((t, i) => { if (!t.died || !panels[i]) return; panels[i].classList.add("ko"); const d = document.createElement("div"); d.className = "bci-tnum ko"; d.textContent = "Defeated"; panels[i].appendChild(d); });
        el.appendChild(burst("80%", FX.Daemons, 24));
        await wait(T(760));
      } else await wait(T(900));
    } else {
      // A spell on the land (terrain, a trap, a ward): a wash of its colour sweeps across.
      const sw = document.createElement("div"); sw.className = "bci-sweep"; sw.style.setProperty("--glow", fx.glow); el.appendChild(sw);
      // (no Leader move here: with no target it would cover the spell card)
      el.appendChild(burst("50%", fx, 30));
      { const sig = signature(ev.caster, "50%", false); if (sig) el.appendChild(sig); }
      await wait(T(1100));
    }
    await wait(T(260));
    el.classList.add("out");
    await wait(T(340));
  }

  async function play(ev) {
    if (ev.kind === "spell") return playSpell(ev);
    const el = ensureLayer();
    const k = speed() * (ev.quick ? 0.7 : 1);
    const T = (ms) => Math.round(ms * k);
    el.className = "on";
    el.style.setProperty("--t1", `${T(340)}ms`);
    el.style.setProperty("--t2", `${T(420)}ms`);
    el.innerHTML = `<div class="bci-dim"></div><div class="bci-band"></div>
      ${side(ev.a, "bci-a", ev.aBefore, ev.aAfter)}${side(ev.d, "bci-d", ev.dBefore, ev.dAfter)}
      <div class="bci-skip">Click to skip</div>`;
    const A = el.querySelector(".bci-a"), D = el.querySelector(".bci-d");
    preload(ev.a); preload(ev.d);
    const hit = async (from, to, toX, dmg, died, fx) => {
      from.classList.remove("lunge-r", "lunge-l", "hit"); void from.offsetWidth;
      const striker = from === A ? ev.a : ev.d;
      if (windupOf(striker)) { strikePose(from, striker, "windup"); from.classList.add("windup"); await wait(T(230)); from.classList.remove("windup"); }
      strikePose(from, striker, "attack");
      // v0.184: a Leader with their own move plays it; the blow lands when the move says so.
      const own = strikeOf(striker);
      const lead = own ? window.CornLeaderStrikes.play(el, own, centre(from), centre(to), k) : 0;
      from.classList.add(from === A ? "lunge-r" : "lunge-l");
      await wait(own ? Math.max(T(200), lead) : T(300));
      const flash = document.createElement("div"); flash.className = "bci-flash"; flash.style.setProperty("--x", toX); el.appendChild(flash);
      el.appendChild(burst(toX, fx, dmg > 0 ? 26 + Math.min(4, dmg) * 6 : 10));
      if (!own) { const sig = signature(striker, toX, from !== A); if (sig) el.appendChild(sig); }
      to.classList.remove("hit"); void to.offsetWidth; to.classList.add("hit");
      const num = document.createElement("div");
      num.className = `bci-num${dmg > 0 ? "" : " zero"}`;
      num.style.left = toX;
      num.textContent = dmg > 0 ? `-${dmg}` : "Blocked";
      el.appendChild(num);
      const bar = to.querySelector(".bci-hp i"); if (bar) bar.style.width = to.dataset.to;
      const lbl = to.querySelector(".bci-hpn"); if (lbl) lbl.textContent = lbl.textContent.replace(/^-?\d+/, String(Math.max(0, to === D ? ev.dAfter : ev.aAfter)));
      if (died) {
        await wait(T(260));
        to.classList.add("ko");
        el.appendChild(burst(toX, FX.Daemons, 30));
        const ko = document.createElement("div"); ko.className = "bci-num ko"; ko.style.left = toX; ko.style.top = "62%"; ko.textContent = to === D ? "Defeated" : "Fallen";
        el.appendChild(ko);
      }
    };
    await wait(T(420));
    await hit(A, D, "74%", ev.dLost, ev.dDied, fxOf(ev.a));
    await wait(T(ev.dDied ? 760 : 420));
    if (ev.aLost > 0 && !ev.dDied) {
      await hit(D, A, "26%", ev.aLost, ev.aDied, fxOf(ev.d));
      await wait(T(ev.aDied ? 760 : 420));
    }
    await wait(T(260));
    el.classList.add("out");
    await wait(T(340));
  }

  function finish() {
    if (playing) playing.timers.forEach(clearTimeout);
    playing = null;
    if (layer) { layer.className = ""; layer.innerHTML = ""; }
  }
  function skip() {
    // A click skips the one on screen and anything already waiting (a whole bot turn, say).
    queue = [];
    finish();
  }
  async function pump() {
    if (playing || !queue.length) return;
    const ev = queue.shift();
    playing = { timers: [] };
    const mine = playing;
    try { await play(ev); } catch (e) { if (mine === playing) console.warn("Battle close-up:", e); }
    if (mine !== playing) return; // skipped
    finish();
    pump();
  }

  function wanted(ev) {
    const m = mode();
    if (m === "off") return false;
    const me = mySeat();
    const leader = ev.a.type === "Leader" || ev.d.type === "Leader";
    if (m === "big") return ev.dDied || ev.aDied || leader;
    if (m === "mine") return !me || ev.a.owner === me || (ev.d.owner === me && ev.d.type === "Leader");
    return true;
  }

  function wantedSpell(ev) {
    if (!spellsOn()) return false;
    const big = (Number(ev.card?.cost) || 0) >= BIG_SPELL || ev.targets.some((t) => t.died || (t.u.type === "Leader" && t.dmg > 0));
    if (big) return true;
    const m = mode(), me = mySeat();
    if (m === "all") return true;
    if (m === "mine") return !me || ev.caster.owner === me || ev.targets.some((t) => t.u.owner === me && t.u.type === "Leader" && t.dmg > 0);
    return false;
  }

  function snap(u) {
    return {
      hp: Number(u.health) || 0, pos: { ...u.pos }, alive: !!u.alive, atk: Number(u.attack) || 0, max: Number(u.maxHealth) || 0, grown: Number(u.headHealedV193) || 0,
      kw: { ...(u.keywords || {}) }, st: Object.keys(u.statuses || {}).filter((k) => u.statuses[k])
    };
  }
  function changeOf(u, b) {
    const hpAfter = u.alive ? Math.max(0, Number(u.health) || 0) : 0;
    if (!b) return { u, summoned: true, hpBefore: hpAfter, hpAfter, dmg: 0, heal: 0, died: false, atk: 0, maxHp: 0, kw: [], st: [] };
    const kwNow = u.keywords || {};
    const kw = Object.keys(kwNow).filter((k) => kwNow[k] && (!b.kw[k] || (typeof kwNow[k] === "number" && kwNow[k] > (Number(b.kw[k]) || 0))));
    const st = Object.keys(u.statuses || {}).filter((k) => u.statuses[k] && !b.st.includes(k));
    const t = {
      u, summoned: false, hpBefore: b.hp, hpAfter, dmg: Math.max(0, b.hp - hpAfter), heal: Math.max(0, hpAfter - b.hp),
      died: b.alive && !u.alive, atk: (Number(u.attack) || 0) - b.atk, maxHp: (Number(u.maxHealth) || 0) - b.max, kw, st
    };
    t.any = t.dmg || t.heal || t.died || t.atk || t.maxHp > 0 || kw.length || st.length;
    return t;
  }

  function update() {
    if (typeof state === "undefined" || !Array.isArray(state?.units) || window.CORN_TRIAL_RUN) return;
    const log = state.log || [];
    const reset = firstFrame || log.length < lastLogLength;
    const lines = reset ? [] : log.slice(lastLogLength);
    lastLogLength = log.length;
    if (reset) known.clear();
    const before = new Map(known);
    for (const u of state.units) known.set(u.id, snap(u));
    if (reset) { firstFrame = false; return; }
    const attacksOn = mode() !== "off";
    if (!motionOn() || (!attacksOn && !spellsOn()) || document.body.classList.contains("cg-menu-up")) return;

    const used = new Set();
    const touched = new Set(); // units an attack this frame accounts for
    for (const line of attacksOn && !state.winner ? lines : []) {
      const m = /^(.+?) attacks (.+?)\.$/.exec(String(line));
      if (!m) continue;
      // "Reactive X attacks Y." is a reactive attack by X, unless a card is itself named "Reactive X".
      let who = m[1];
      if (who.startsWith("Reactive ") && !state.units.some((u) => u.name === who)) who = who.slice(9);
      const attackers = state.units.filter((u) => u.name === who && before.has(u.id));
      const defenders = state.units.filter((u) => u.name === m[2] && before.has(u.id) && !used.has(u.id));
      let best = null;
      for (const a of attackers) for (const d of defenders) {
        if (a.owner === d.owner) continue;
        const bd = before.get(d.id), ba = before.get(a.id);
        const lost = bd.hp - Math.max(0, Number(d.health) || 0);
        const score = dist(ba.pos, bd.pos) - (lost > 0 ? 10 : 0);
        if (!best || score < best.score) best = { a, d, score };
      }
      if (!best) continue;
      const { a, d } = best;
      used.add(d.id); touched.add(d.id); touched.add(a.id);
      const ba = before.get(a.id), bd = before.get(d.id);
      const aAfter = a.alive ? Math.max(0, Number(a.health) || 0) : 0, dAfter = d.alive ? Math.max(0, Number(d.health) || 0) : 0;
      const ev = {
        a, d, aBefore: ba.hp, aAfter, dBefore: bd.hp, dAfter,
        aLost: Math.max(0, ba.hp - aAfter + (Number(a.headHealedV193) || 0) - ba.grown), dLost: Math.max(0, bd.hp - dAfter + (Number(d.headHealedV193) || 0) - bd.grown),
        aDied: ba.alive && !a.alive, dDied: bd.alive && !d.alive
      };
      const me = mySeat();
      ev.quick = !!me && a.owner !== me;
      if (wanted(ev)) queue.push(ev);
    }

    // Spells: "P1 casts X from Y for N Mana." and "X resolves on Z." lines, plus what changed.
    const casts = [];
    for (const line of spellsOn() ? lines : []) {
      let m = /^(P\d) casts (.+?) from (.+?) for (\d+) Mana\./.exec(String(line));
      if (m) { casts.push({ seat: m[1], name: m[2], from: m[3], named: [] }); continue; }
      m = /^(.+?) resolves on (.+?)\.$/.exec(String(line));
      if (m) {
        // A second or later target of a spell cast earlier ("Heal (2) twice") gets no second close-up.
        const c = casts.find((x) => x.name === m[1]);
        if (c) c.named.push(m[2]);
      }
    }
    casts.forEach((c, i) => {
      const card = Object.values(window.CARD_DB || {}).find((x) => x.name === c.name && x.type === "Spell") || null;
      const caster = state.units.find((u) => u.name === c.from && u.owner === c.seat) || state.units.find((u) => u.owner === c.seat && u.type === "Leader");
      if (!caster) return;
      // Everything that changed goes to the last spell of the frame (frames almost always hold one).
      let targets = [];
      if (i === casts.length - 1) {
        for (const u of state.units) {
          if (touched.has(u.id)) continue;
          const b = before.get(u.id);
          if (!b && !u.alive) continue;
          if (!b && (u.owner !== c.seat || u.type === "Leader")) continue;
          if (b && !b.alive) continue;
          const t = changeOf(u, b);
          if (t.summoned || t.any) targets.push(t);
        }
      }
      for (const name of c.named) {
        if (targets.some((t) => t.u.name === name)) continue;
        const u = state.units.find((x) => x.name === name && before.has(x.id));
        if (u) targets.push(changeOf(u, before.get(u.id)));
      }
      targets.sort((a, b) => (b.died - a.died) || (b.dmg - a.dmg) || ((b.u.type === "Leader") - (a.u.type === "Leader")));
      const ev = { kind: "spell", name: c.name, card, cardId: card?.id, caster, casterHp: Math.max(0, Number(caster.health) || 0), targets };
      const me = mySeat();
      ev.quick = !!me && caster.owner !== me;
      if (wantedSpell(ev)) queue.push(ev);
    });
    if (queue.length > 6) queue = queue.slice(-6);
    pump();
  }

  installStyles();
  if (typeof render === "function" && !render.__bciWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Battle close-ups:", error); }
      return result;
    };
    render.__bciWrapped = true;
  }

  window.CornCutins = { version: VERSION, MODES, KEY, SPELL_KEY, BIG_SPELL, mode, spellsOn, update, skip, busy: () => !!playing || queue.length > 0, play: (ev) => { queue.push(ev); pump(); } };
})();
