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
(function () {
  "use strict";

  const VERSION = "0.176.0";
  const KEY = "cornCutins";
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
    Duneborn: { col: "#e7b36a", glow: "rgba(230,170,90,.55)", bits: "sand" }
  };
  const fxOf = (u) => FX[factionOf(u)] || FX.Humanum;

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
      #bciLayer .bci-frame::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(8,5,2,.92)); }
      #bciLayer .bci-name { position: absolute; left: 14px; right: 70px; bottom: 34px; z-index: 2; font: 700 22px/1.1 Georgia, serif; color: #f6e6bd; text-shadow: 0 2px 4px #000; }
      #bciLayer .bci-name small { display: block; font: 600 12px/1.4 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--col); }
      #bciLayer .bci-hp { position: absolute; left: 14px; right: 14px; bottom: 14px; height: 10px; z-index: 2; border-radius: 5px; background: rgba(0,0,0,.7); border: 1px solid rgba(255,255,255,.18); overflow: hidden; }
      #bciLayer .bci-hp i { position: absolute; inset: 0; width: var(--from); background: linear-gradient(90deg, #b8281c, #f05a3a); transition: width calc(var(--t1) * .9) ease-out; }
      #bciLayer .bci-hpn { position: absolute; right: 14px; bottom: 28px; z-index: 3; font: 700 14px/1 system-ui, sans-serif; color: #f6e6bd; text-shadow: 0 1px 3px #000; }
      #bciLayer .bci-hp b { display: none; font: 700 13px/1 system-ui, sans-serif; color: #f6e6bd; text-shadow: 0 1px 3px #000; }
      #bciLayer .bci-num { position: absolute; z-index: 5; left: 50%; top: 38%; transform: translate(-50%,-50%); font: 900 64px/1 Georgia, serif; color: #ff5a3c;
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
      <div class="bci-frame"><img src="${esc(artOf(u))}" alt=""></div>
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

  async function play(ev) {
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
    const hit = async (from, to, toX, dmg, died, fx) => {
      from.classList.remove("lunge-r", "lunge-l", "hit"); void from.offsetWidth;
      from.classList.add(from === A ? "lunge-r" : "lunge-l");
      await wait(T(300));
      const flash = document.createElement("div"); flash.className = "bci-flash"; flash.style.setProperty("--x", toX); el.appendChild(flash);
      el.appendChild(burst(toX, fx, dmg > 0 ? 26 + Math.min(4, dmg) * 6 : 10));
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

  function update() {
    if (typeof state === "undefined" || !Array.isArray(state?.units) || window.CORN_TRIAL_RUN) return;
    const log = state.log || [];
    const reset = firstFrame || log.length < lastLogLength;
    const lines = reset ? [] : log.slice(lastLogLength);
    lastLogLength = log.length;
    if (reset) known.clear();
    const before = new Map(known);
    for (const u of state.units) known.set(u.id, { hp: Number(u.health) || 0, pos: { ...u.pos }, alive: !!u.alive });
    if (reset) { firstFrame = false; return; }
    if (!motionOn() || mode() === "off" || document.body.classList.contains("cg-menu-up") || state.winner) return;

    const used = new Set();
    for (const line of lines) {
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
      used.add(d.id);
      const ba = before.get(a.id), bd = before.get(d.id);
      const aAfter = a.alive ? Math.max(0, Number(a.health) || 0) : 0, dAfter = d.alive ? Math.max(0, Number(d.health) || 0) : 0;
      const ev = {
        a, d, aBefore: ba.hp, aAfter, dBefore: bd.hp, dAfter,
        aLost: Math.max(0, ba.hp - aAfter), dLost: Math.max(0, bd.hp - dAfter),
        aDied: ba.alive && !a.alive, dDied: bd.alive && !d.alive
      };
      const me = mySeat();
      ev.quick = !!me && a.owner !== me;
      if (wanted(ev)) queue.push(ev);
    }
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

  window.CornCutins = { version: VERSION, MODES, KEY, mode, update, skip, play: (ev) => { queue.push(ev); pump(); } };
})();
