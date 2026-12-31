// v0.153 — make it obvious when a Unit ability is waiting for its target.
//
// Pressing Call Tide, Absorb or an Expend ability puts the game in a
// targeting mode that used to look much like plain selection. While one is
// active: a banner on the board names the Unit and ability and says what to
// click, with a Cancel button (Esc also cancels); the legal tiles pulse while
// the rest of the board dims; the acting Unit glows.
(function () {
  "use strict";

  const PLAIN = new Set([null, undefined, "", "unit", "card", "spell_source", "spell_target"]);
  const NAMES = {
    absorb_target: "Absorb",
    call_tide_target_v065: "Call Tide",
    raise_armoury_v196: "Raise the Armoury",
    castellan_v197: "Raise, Sunder or Shift",
    castellan_choice_v197: "Raise, Sunder or Shift",
    castellan_shift_v217: "Shift",
    hero_blessing_v197: "Hero's Blessing",
    breath_v198: "Breath",
    breath_sure_v198: "Breath",
    sun_glass_v200: "Sun-Glass",
    sun_glass_sure_v200: "Sun-Glass"
  };
  let lastMessage = "";
  let aimMode = null;

  if (typeof setMessage === "function") {
    const previous = setMessage;
    setMessage = function (msg) {
      // Keep only what the ability said when it started aiming, not later unrelated notices.
      if (!window.CORN_TRIAL_RUN && typeof mode !== "undefined" && !PLAIN.has(mode) && mode !== aimMode) { lastMessage = String(msg || ""); aimMode = mode; }
      if (typeof mode !== "undefined" && PLAIN.has(mode)) aimMode = null;
      return previous.apply(this, arguments);
    };
  }

  function aiming() {
    if (typeof mode === "undefined" || PLAIN.has(mode)) return null;
    const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
    if (!unit) return null;
    const name = NAMES[mode] || (/expend/i.test(mode) ? "Expend" : "Ability");
    const tiles = (legalCache?.spellTileTargets?.length || 0) + (legalCache?.absorbTargets?.length || 0)
      + (legalCache?.cardTargets?.length || 0) + (legalCache?.moves?.length || 0);
    return { unit, name, tiles };
  }

  function cancel() {
    const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
    if (unit && typeof selectUnit === "function") selectUnit(unit.id);
    else { mode = "unit"; legalCache = emptyLegalCache(); }
    render();
  }

  function banner() {
    let el = document.getElementById("abilityAimBannerV153");
    if (el) return el;
    const board = document.getElementById("boardSvg");
    const host = board && board.parentElement;
    if (!host) return null;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    el = document.createElement("div");
    el.id = "abilityAimBannerV153";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="aim-text"></span><button type="button" class="aim-cancel">Cancel <kbd>Esc</kbd></button>`;
    el.querySelector(".aim-cancel").addEventListener("click", (e) => { e.stopPropagation(); cancel(); });
    host.appendChild(el);
    return el;
  }

  // v0.200.0: on wide screens the Leader banners covered the start of the line, so it sits in the gap between them
  // (and beside the Turn timer, when there is one).
  function place(el) {
    const host = (el.offsetParent || el.parentElement)?.getBoundingClientRect();
    const tops = document.body.classList.contains("bf-wide") && host ? [...document.querySelectorAll("#leaderBanners .lb-banner")].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.top + r.height / 2 < window.innerHeight * 0.45;
    }) : [];
    let from = Math.max(host?.left || 0, ...tops.filter((b) => !b.classList.contains("right")).map((b) => b.getBoundingClientRect().right));
    let to = Math.min(host?.right || 0, ...tops.filter((b) => b.classList.contains("right")).map((b) => b.getBoundingClientRect().left));
    const clock = document.getElementById("stTimer"), c = clock && !clock.hidden && clock.classList.contains("beside") ? clock.getBoundingClientRect() : null;
    if (c && c.width && c.top < 80) { if (clock.classList.contains("right")) to = Math.min(to, c.left); else from = Math.max(from, c.right); }
    const fits = tops.length > 0 && to - from > 240;
    el.style.left = fits ? `${Math.round((from + to) / 2 - host.left)}px` : "";
    el.style.width = fits ? "max-content" : "";
    el.style.maxWidth = fits ? `${Math.round(to - from - 16)}px` : "";
  }

  function update() {
    if (window.CORN_TRIAL_RUN) return;
    const a = aiming();
    document.body.classList.toggle("ability-aiming-v153", !!a);
    const el = a ? banner() : document.getElementById("abilityAimBannerV153");
    if (!el) return;
    el.hidden = !a;
    if (!a) return;
    const hint = lastMessage && !/selected\.$/.test(lastMessage) ? lastMessage.replace(/^[^:]*:\s*/, "") : "Click a highlighted target.";
    el.querySelector(".aim-text").innerHTML = `<b>${escape(a.unit.name)} — ${escape(a.name)}</b> <span>${escape(a.tiles ? hint : "No legal target. Cancel to go back.")}</span>`;
    place(el);
    const svg = document.getElementById("boardSvg");
    svg?.querySelectorAll("polygon.hex.aim-actor-v153").forEach((p) => p.classList.remove("aim-actor-v153"));
    svg?.querySelectorAll("polygon.hex.selected").forEach((p) => p.classList.add("aim-actor-v153"));
  }
  function escape(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { update(); } catch {}
      return result;
    };
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !aiming()) return;
    const t = e.target;
    if (t && /input|textarea|select/i.test(t.tagName)) return;
    cancel();
  });

  const style = document.createElement("style");
  style.textContent = `
    #abilityAimBannerV153 { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); z-index: 30;
      display: flex; gap: 10px; align-items: center; max-width: calc(100% - 16px);
      padding: 7px 10px 7px 14px; border-radius: 10px; background: rgba(28, 16, 4, .94);
      border: 2px solid #ffb347; box-shadow: 0 0 18px rgba(255, 150, 40, .55); color: #fff1d6; font-size: 13px; }
    /* v0.186.13: display:flex above beat the hidden attribute, so once shown the banner never went away */
    #abilityAimBannerV153[hidden] { display: none; }
    #abilityAimBannerV153 b { color: #ffcf7a; margin-right: 4px; }
    #abilityAimBannerV153 .aim-cancel { flex: none; background: #3b2410; color: #fff1d6; border: 1px solid #ffb347; border-radius: 7px; padding: 3px 8px; cursor: pointer; }
    #abilityAimBannerV153 kbd { font: 10px system-ui; opacity: .75; margin-left: 2px; }
    body.ability-aiming-v153 #boardSvg polygon.hex { opacity: .55; transition: opacity .15s; }
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-tile-target,
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-absorb-target,
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-card-target,
    body.ability-aiming-v153 #boardSvg polygon.hex.aim-actor-v153 { opacity: 1; }
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-tile-target,
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-absorb-target,
    body.ability-aiming-v153 #boardSvg polygon.hex.legal-card-target {
      stroke: #ffb347 !important; stroke-width: 4px !important; animation: aimPulseV153 1.1s ease-in-out infinite; }
    body.ability-aiming-v153 #boardSvg polygon.hex.aim-actor-v153 { stroke: #fff1a8 !important; stroke-width: 4px !important;
      filter: drop-shadow(0 0 8px rgba(255, 220, 120, .9)); }
    @keyframes aimPulseV153 { 0%, 100% { stroke-opacity: .55; } 50% { stroke-opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { body.ability-aiming-v153 #boardSvg polygon.hex { animation: none !important; } }`;
  document.head.appendChild(style);
})();
