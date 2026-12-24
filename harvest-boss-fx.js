// v0.188.3 — Harvest Run boss moments.
//
// The bosses' big beats get a short painted moment over the board: the Scarecrow King's field
// growing and his flight into the corn, the Drowned Bell ringing and its tide rising, the Ash Tyrant
// caging your Leader and the cage breaking. A wide painting slides in across the middle of the screen
// with a slow push-in, a sound and a caption, then fades (about 2 seconds; click or Escape skips).
// Beats that come back every turn (corn growing, the tide rising) play in full the first time in a
// fight, then only as a small caption, so the boss feels alive without slowing every turn.
// harvest-run.js calls CornBossFx.play(kind, unit, label, boss). Off when movement animation is off.
(function () {
  "use strict";

  const VERSION = "0.188.3";
  const ART = (n) => `assets/harvest/${n}.webp`;
  // Moments with a Midjourney Animate clip (re-encoded to small WebM). Missing or unplayable: the painting.
  const VIDEO = (n) => `assets/harvest/fx/${n}.webm`;
  const HAS_VIDEO = new Set(["fx_scarecrow_flee", "fx_scarecrow_grow", "fx_bell_ring", "fx_bell_tide", "fx_tyrant_cage", "fx_cage_break"]);
  const MOMENTS = {
    grow: { art: "fx_scarecrow_grow", sound: ["rustle", "spellRoots"], tint: "#c9a227", repeat: "caption", shake: 0 },
    flee: { art: "fx_scarecrow_flee", sound: ["whoosh", "rustle"], tint: "#d8b35a", shake: 0 },
    ring: { art: "fx_bell_ring", sound: ["clink", "spellDeep"], tint: "#7fd6b0", shake: 10 },
    tide: { art: "fx_bell_tide", sound: ["splash", "spellWater"], tint: "#5fb3c9", repeat: "caption", shake: 0 },
    drown: { art: "fx_bell_tide", sound: ["spellDeep", "splash"], tint: "#3f8fb0", repeat: "caption", shake: 4 },
    cage: { art: "fx_tyrant_cage", sound: ["spellFire", "clank"], tint: "#ff7a2a", shake: 8 },
    free: { art: "fx_cage_break", sound: ["clank", "fire"], tint: "#ffb347", shake: 6 }
  };
  const seen = new Set();
  let fightKey = null, layer = null, queue = [], busy = false;

  function motionOn() {
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return window.CornSoundMotion?.settings?.motion !== false;
    } catch { return true; }
  }
  const speed = () => Math.max(0.3, Number(window.CornSoundMotion?.settings?.speed) || 1);
  const sound = (names) => { try { (names || []).forEach((n, i) => window.CornSoundMotion?.play?.(n, i * 0.12)); } catch {} };
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function css() {
    if (document.getElementById("hbfxCss")) return;
    const s = document.createElement("style");
    s.id = "hbfxCss";
    s.textContent = `
#hbfx{position:fixed;inset:0;z-index:8800;pointer-events:none}
#hbfx.on{pointer-events:auto;cursor:pointer}
#hbfx .dim{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,.35),rgba(0,0,0,.7));opacity:0;transition:opacity .25s}
#hbfx.on .dim{opacity:1}
#hbfx .strip{position:absolute;left:0;right:0;top:50%;height:min(46vh,46vw);transform:translate(-110%,-50%);overflow:hidden;
  box-shadow:0 0 0 2px var(--t),0 0 40px var(--t);border-top:2px solid var(--t);border-bottom:2px solid var(--t);
  transition:transform .38s cubic-bezier(.2,.9,.3,1.1)}
#hbfx.on .strip{transform:translate(0,-50%)}
#hbfx.out .strip{transform:translate(110%,-50%);transition:transform .35s ease-in}
#hbfx .strip img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.02);transition:transform 2.6s ease-out}
#hbfx.on .strip img{transform:scale(1.14)}
#hbfx .strip video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .2s}
#hbfx .strip video.live{opacity:1}
#hbfx .cap{position:absolute;left:50%;bottom:8%;transform:translateX(-50%);font:700 clamp(18px,3.4vw,34px)/1.1 Georgia,serif;color:#fff3d6;
  text-shadow:0 2px 6px #000,0 0 18px var(--t);white-space:nowrap;letter-spacing:.02em}
#hbfx .flash{position:absolute;inset:0;background:var(--t);mix-blend-mode:screen;opacity:0}
#hbfx.on .flash{animation:hbfxFlash .5s ease-out .3s}
@keyframes hbfxFlash{0%{opacity:.55}100%{opacity:0}}
body.hbfx-shake #cg77Board,body.hbfx-shake svg#board{animation:hbfxShake .45s ease-in-out}
@keyframes hbfxShake{0%,100%{transform:none}20%{transform:translate(calc(var(--s)*-1px),calc(var(--s)*.5px))}40%{transform:translate(calc(var(--s)*1px),calc(var(--s)*-.6px))}60%{transform:translate(calc(var(--s)*-.6px),calc(var(--s)*.4px))}80%{transform:translate(calc(var(--s)*.4px),0)}}
#hbfxToast{position:fixed;left:50%;top:14%;transform:translate(-50%,-8px);z-index:8790;pointer-events:none;padding:6px 14px;border-radius:8px;
  background:rgba(20,14,8,.82);border:1px solid var(--t);color:#fff3d6;font:600 15px/1.2 Georgia,serif;box-shadow:0 0 16px var(--t);opacity:0;transition:opacity .25s,transform .25s}
#hbfxToast.on{opacity:1;transform:translate(-50%,0)}`;
    document.head.appendChild(s);
  }

  function toast(m, label) {
    css();
    let t = document.getElementById("hbfxToast");
    if (!t) { t = document.createElement("div"); t.id = "hbfxToast"; document.body.appendChild(t); }
    t.style.setProperty("--t", m.tint);
    t.textContent = label;
    t.classList.add("on");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("on"), 1900 / speed());
  }

  function shake(px) {
    if (!px) return;
    document.body.style.setProperty("--s", px);
    document.body.classList.remove("hbfx-shake"); void document.body.offsetWidth;
    document.body.classList.add("hbfx-shake");
    setTimeout(() => document.body.classList.remove("hbfx-shake"), 500);
  }

  function show(m, label) {
    return new Promise((done) => {
      css();
      layer?.remove();
      layer = document.createElement("div");
      layer.id = "hbfx";
      layer.style.setProperty("--t", m.tint);
      const vid = HAS_VIDEO.has(m.art) && document.createElement("video").canPlayType?.("video/webm") ? VIDEO(m.art) : null;
      layer.innerHTML = `<div class="dim"></div><div class="strip"><img alt="" src="${ART(m.art)}">${vid ? `<video muted playsinline preload="auto" src="${vid}"></video>` : ""}<div class="flash"></div><div class="cap">${esc(label)}</div></div>`;
      document.body.appendChild(layer);
      let ended = false;
      const end = () => {
        if (ended) return; ended = true;
        layer?.classList.add("out");
        const l = layer;
        setTimeout(() => { l?.remove(); if (layer === l) layer = null; done(); }, 360);
        document.removeEventListener("keydown", key, true);
      };
      const key = (e) => { if (e.key === "Escape" || e.key === " ") { e.preventDefault(); e.stopPropagation(); end(); } };
      layer.addEventListener("click", end);
      document.addEventListener("keydown", key, true);
      const img = layer.querySelector("img");
      const video = layer.querySelector("video");
      if (video) {
        video.playbackRate = speed();
        video.addEventListener("playing", () => video.classList.add("live"), { once: true });
        video.addEventListener("error", () => video.remove(), { once: true });
      }
      const go = () => requestAnimationFrame(() => { layer?.classList.add("on"); sound(m.sound); setTimeout(() => shake(m.shake), 300); video?.play?.().catch(() => video.remove()); });
      if (img.complete) go(); else { img.onload = go; img.onerror = () => { ended = true; layer?.remove(); layer = null; toast(m, label); done(); }; }
      setTimeout(end, (video ? 3200 : 2100) / speed());
    });
  }

  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) { const [m, label] = queue.shift(); await show(m, label); }
    busy = false;
  }

  function play(kind, unit, label, boss) {
    const m = MOMENTS[kind];
    if (!m) return;
    const key = (typeof state !== "undefined" && state?.matchSetup?.harvestRun?.seed) || "x";
    if (key !== fightKey) { fightKey = key; seen.clear(); }
    const caption = label || "";
    if (!motionOn()) { toast(m, caption); return; }
    if (m.repeat === "caption" && seen.has(kind)) { toast(m, caption); sound(m.sound.slice(0, 1)); return; }
    seen.add(kind);
    queue.push([m, caption]);
    pump();
  }

  // Fetch a boss's clips and paintings when its fight starts, so its first moment doesn't wait on them.
  const OWN = { scarecrow: ["grow", "flee"], bell: ["ring", "tide"], tyrant: ["cage", "free"] };
  function prime(boss) {
    for (const kind of OWN[boss] || []) {
      const m = MOMENTS[kind];
      try { new Image().src = ART(m.art); if (HAS_VIDEO.has(m.art)) fetch(VIDEO(m.art)).catch(() => {}); } catch {}
    }
  }

  window.CornBossFx = { version: VERSION, play, prime, MOMENTS };
})();
