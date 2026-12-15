// v0.124 — Leader health banners in the board's top corners.
//
// A Leader at 0 Health loses the game, so each Leader's Health is shown large
// over the board: P1 top-left, P2 top-right (P3 and P4 stack under them).
// The banner of the player whose turn it is glows, a banner flashes red when
// its Leader takes damage, and it pulses once the Leader is at a third of its
// Health or less.
(function () {
  "use strict";

  const VERSION = "0.124.0";
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff" };
  const SIDE = { P1: "left", P2: "right", P3: "left", P4: "right" };
  const lastHp = {};

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function installStyles() {
    if (document.getElementById("lbStyles")) return;
    const style = document.createElement("style");
    style.id = "lbStyles";
    style.textContent = `
      #leaderBanners { position: fixed; inset: 0; pointer-events: none; z-index: 110; }
      #leaderBanners .lb-col { position: absolute; display: flex; flex-direction: column; gap: 8px; width: var(--lb-w, 270px); }
      .lb-banner {
        --seat: #888; pointer-events: auto; position: relative; box-sizing: border-box;
        padding: 9px 12px 10px; border-radius: 12px; color: #f6ead0; font: 13px/1.2 system-ui, sans-serif;
        background: linear-gradient(180deg, rgba(28, 22, 13, .94), rgba(12, 10, 7, .94));
        border: 2px solid color-mix(in srgb, var(--seat) 55%, transparent);
        box-shadow: 0 6px 18px rgba(0, 0, 0, .55);
        transition: box-shadow .25s, border-color .25s, opacity .25s;
      }
      .lb-banner.right { text-align: right; }
      .lb-banner.active { border-color: var(--seat); box-shadow: 0 0 0 1px var(--seat), 0 0 22px color-mix(in srgb, var(--seat) 55%, transparent), 0 6px 18px rgba(0, 0, 0, .55); }
      .lb-banner.out { opacity: .5; filter: grayscale(.8); }
      .lb-top { display: flex; align-items: center; gap: 8px; }
      .lb-banner.right .lb-top { flex-direction: row-reverse; }
      .lb-chip { flex: none; font-weight: 900; font-size: 11px; padding: 2px 7px; border-radius: 6px; color: #fff; background: var(--seat); }
      .lb-name { flex: 1; min-width: 0; font-weight: 750; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .lb-hp-row { display: flex; align-items: center; gap: 10px; margin-top: 7px; }
      .lb-banner.right .lb-hp-row { flex-direction: row-reverse; }
      .lb-heart { flex: none; font-size: 22px; line-height: 1; color: #ef5a46; filter: drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
      .lb-hp-num { flex: none; font-weight: 900; font-size: 30px; line-height: 1; color: #fff3cf; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0, 0, 0, .7); }
      .lb-hp-num small { font-size: 16px; font-weight: 700; color: #cdbd95; }
      .lb-bar { flex: 1; height: 16px; border-radius: 8px; background: rgba(0, 0, 0, .6); border: 1px solid rgba(255, 255, 255, .12); overflow: hidden; }
      .lb-bar > i { display: block; height: 100%; border-radius: 8px; background: linear-gradient(90deg, #2f8f48, #7ed66f); transition: width .35s ease; }
      .lb-banner.right .lb-bar > i { margin-left: auto; background: linear-gradient(270deg, #2f8f48, #7ed66f); }
      .lb-bar.mid > i { background: linear-gradient(90deg, #c98a1f, #f2c450) !important; }
      .lb-bar.low > i { background: linear-gradient(90deg, #a8221b, #f05a45) !important; }
      .lb-sub { margin-top: 5px; font-size: 11px; color: #cdbd95; letter-spacing: .02em; }
      .lb-banner.low { animation: lb-pulse 1.4s ease-in-out infinite; }
      .lb-banner.hit { animation: lb-hit .6s ease-out; }
      @keyframes lb-pulse { 50% { box-shadow: 0 0 0 2px #f05a45, 0 0 26px rgba(240, 90, 69, .6), 0 6px 18px rgba(0, 0, 0, .55); } }
      @keyframes lb-hit { 0% { background: rgba(170, 30, 20, .95); transform: scale(1.04); } 100% { transform: scale(1); } }
      @media (max-width: 900px) { #leaderBanners { --lb-w: 200px; } .lb-hp-num { font-size: 22px; } .lb-sub { display: none; } }
    `;
    document.head.appendChild(style);
  }

  function root() {
    let node = document.getElementById("leaderBanners");
    if (!node) {
      node = document.createElement("div");
      node.id = "leaderBanners";
      node.innerHTML = `<div class="lb-col lb-left"></div><div class="lb-col lb-right"></div>`;
      document.body.appendChild(node);
    }
    return node;
  }

  function seats() {
    return Object.keys(globalThis.state?.players || {}).filter((seat) => /^P[1-4]$/.test(seat));
  }

  function bannerHtml(seat) {
    const leader = state.units.find((u) => u.owner === seat && u.type === "Leader");
    const hp = Math.max(0, leader?.health ?? 0);
    const max = leader?.maxHealth || 1;
    const pct = Math.max(0, Math.min(100, (100 * hp) / max));
    const band = pct <= 33 ? "low" : pct <= 60 ? "mid" : "";
    const out = (typeof msIsEliminated === "function" && msIsEliminated(seat)) || !leader?.alive;
    const hit = lastHp[seat] != null && hp < lastHp[seat];
    lastHp[seat] = hp;
    const cls = ["lb-banner", SIDE[seat], seat === state.activePlayer && !out ? "active" : "", out ? "out" : band === "low" ? "low" : "", hit ? "hit" : ""].filter(Boolean).join(" ");
    const sub = out ? "Knocked out" : seat === state.activePlayer ? "Their turn · at 0 Health they lose" : "At 0 Health they lose";
    return `<div class="${cls}" data-seat="${seat}" style="--seat:${SEAT_COLORS[seat] || "#888"}"
        title="${esc(leader?.name || seat)}: ${hp}/${max} Health. Reduce a Leader to 0 to knock that player out.">
      <div class="lb-top"><span class="lb-chip">${seat}</span><span class="lb-name">${esc(leader?.name || seat)}</span></div>
      <div class="lb-hp-row"><span class="lb-heart">♥</span><span class="lb-hp-num">${hp}<small>/${max}</small></span><div class="lb-bar ${band}"><i style="width:${pct.toFixed(1)}%"></i></div></div>
      <div class="lb-sub">${sub}</div>
    </div>`;
  }

  function place(node) {
    const board = document.getElementById("boardSvg");
    const rect = board?.getBoundingClientRect();
    // Stay out of the way of the Start Match and draft screens.
    const shown = (id) => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0; };
    const visible = rect && rect.width > 200 && rect.height > 200 && globalThis.state?.units?.length && !shown("setupScreen") && !shown("draftOverlay");
    node.style.display = visible ? "" : "none";
    if (!visible) return false;
    const width = Math.max(180, Math.min(290, rect.width * 0.24));
    node.style.setProperty("--lb-w", `${Math.round(width)}px`);
    const left = node.querySelector(".lb-left");
    const right = node.querySelector(".lb-right");
    const top = Math.max(8, rect.top + 10);
    left.style.top = right.style.top = `${top}px`;
    left.style.left = `${Math.round(rect.left + 12)}px`;
    right.style.left = `${Math.round(rect.right - width - 12)}px`;
    return true;
  }

  function update() {
    try {
      installStyles();
      const node = root();
      if (!place(node)) return;
      const html = { left: "", right: "" };
      for (const seat of seats()) html[SIDE[seat]] += bannerHtml(seat);
      for (const side of ["left", "right"]) {
        const col = node.querySelector(`.lb-${side}`);
        if (col.dataset.html !== html[side]) {
          col.innerHTML = html[side];
          col.dataset.html = html[side];
        }
      }
    } catch (error) {
      console.warn("Leader banners:", error);
    }
  }

  if (typeof render === "function" && !render.__lbWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      update();
      return result;
    };
    render.__lbWrapped = true;
  }
  window.addEventListener("resize", () => window.requestAnimationFrame(update));
  update();
  window.CornLeaderBanners = { version: VERSION, update };
})();
