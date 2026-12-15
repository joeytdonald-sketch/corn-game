// v0.124 — Leader health banners in the board's top corners.
//
// A Leader at 0 Health loses the game, so each Leader's Health is shown large
// over the board: P1 top-left, P2 top-right (P3 and P4 stack under them).
// The banner of the player whose turn it is glows, a banner flashes red when
// its Leader takes damage, and it pulses once the Leader is at a third of its
// Health or less.
(function () {
  "use strict";

  const VERSION = "0.125.0";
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
      #leaderBanners .lb-col { position: absolute; display: flex; flex-direction: column; gap: 10px; width: var(--lb-w, 290px); }
      .lb-banner {
        --seat: #888; --gold: #e9c873; pointer-events: auto; position: relative; box-sizing: border-box;
        display: flex; align-items: center; gap: 12px; padding: 9px 14px 9px 9px;
        border-radius: 46px 14px 14px 46px; color: #f4e6c4;
        background:
          radial-gradient(120% 140% at 0% 50%, color-mix(in srgb, var(--seat) 22%, transparent), transparent 60%),
          linear-gradient(180deg, rgba(40, 31, 18, .96), rgba(15, 12, 8, .96));
        border: 1px solid rgba(233, 200, 115, .55);
        box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .6), inset 0 1px 0 rgba(255, 236, 180, .18), 0 8px 22px rgba(0, 0, 0, .6);
        transition: box-shadow .3s, opacity .3s, filter .3s;
      }
      .lb-banner.right { flex-direction: row-reverse; padding: 9px 9px 9px 14px; border-radius: 14px 46px 46px 14px; text-align: right;
        background:
          radial-gradient(120% 140% at 100% 50%, color-mix(in srgb, var(--seat) 22%, transparent), transparent 60%),
          linear-gradient(180deg, rgba(40, 31, 18, .96), rgba(15, 12, 8, .96)); }
      .lb-portrait { flex: none; position: relative; width: 70px; height: 70px; border-radius: 50%;
        background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--seat) 35%, #2a2015), #120e09 75%); border: 3px solid var(--seat);
        box-shadow: 0 0 0 2px rgba(233, 200, 115, .8), 0 3px 10px rgba(0, 0, 0, .7); }
      .lb-portrait img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; object-position: center 18%; }
      .lb-portrait .lb-initial { position: absolute; inset: 0; display: grid; place-items: center; font: 700 28px Georgia, serif; color: var(--gold); }
      .lb-seat { position: absolute; bottom: -4px; left: 50%; transform: translateX(-50%); font: 800 10px system-ui, sans-serif;
        padding: 1px 6px; border-radius: 6px; color: #fff; background: var(--seat); box-shadow: 0 1px 3px rgba(0,0,0,.6); }
      .lb-body { flex: 1; min-width: 0; }
      .lb-name { font: 600 15px/1.15 Georgia, "Times New Roman", serif; color: #f6dc97; letter-spacing: .01em;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: 0 1px 2px rgba(0, 0, 0, .8); }
      .lb-title { font: 11px/1.2 system-ui, sans-serif; color: #b9a983; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .lb-hp-row { display: flex; align-items: center; gap: 9px; margin-top: 6px; }
      .lb-banner.right .lb-hp-row { flex-direction: row-reverse; }
      .lb-hp-num { flex: none; font: 800 26px/1 Georgia, serif; color: #fff4d6; font-variant-numeric: tabular-nums; text-shadow: 0 2px 4px rgba(0, 0, 0, .8); }
      .lb-hp-num small { font-size: 14px; color: #bfae86; }
      .lb-bar { flex: 1; position: relative; height: 13px; border-radius: 7px; overflow: hidden;
        background: linear-gradient(180deg, #0a0806, #1d1710); box-shadow: inset 0 1px 3px rgba(0, 0, 0, .9), 0 0 0 1px rgba(233, 200, 115, .35); }
      .lb-bar > i { position: absolute; top: 0; bottom: 0; left: 0; border-radius: 7px; transition: width .4s ease;
        background: linear-gradient(180deg, #9be37f, #3f9a4c 55%, #2b7a3a); box-shadow: inset 0 1px 0 rgba(255,255,255,.35); }
      .lb-banner.right .lb-bar > i { left: auto; right: 0; }
      .lb-bar.mid > i { background: linear-gradient(180deg, #ffd978, #d39a26 55%, #a8731a); }
      .lb-bar.low > i { background: linear-gradient(180deg, #ff8a74, #d6392b 55%, #9e2118); }
      .lb-bar > b { position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 calc(var(--seg) - 1px), rgba(0, 0, 0, .55) calc(var(--seg) - 1px) var(--seg)); }
      .lb-turn { position: absolute; top: -9px; padding: 1px 9px; border-radius: 8px; font: 800 9.5px/1.5 system-ui, sans-serif; letter-spacing: .08em;
        text-transform: uppercase; color: #1b1308; background: linear-gradient(180deg, #ffe7a3, #d9a93e); box-shadow: 0 2px 6px rgba(0,0,0,.6); }
      .lb-banner.left .lb-turn { right: 14px; }
      .lb-banner.right .lb-turn { left: 14px; }
      .lb-banner.active { border-color: #f3d27e; box-shadow: inset 0 0 0 1px rgba(0,0,0,.6), 0 0 0 1px var(--seat), 0 0 24px color-mix(in srgb, var(--seat) 50%, transparent), 0 8px 22px rgba(0, 0, 0, .6); }
      .lb-banner.active .lb-portrait { box-shadow: 0 0 0 2px #ffe39a, 0 0 16px var(--seat); }
      .lb-banner.out { opacity: .55; filter: grayscale(.9); }
      .lb-banner.low .lb-portrait { animation: lb-pulse 1.4s ease-in-out infinite; }
      .lb-banner.hit { animation: lb-hit .55s ease-out; }
      @keyframes lb-pulse { 50% { box-shadow: 0 0 0 2px #ff6f5a, 0 0 20px rgba(240, 90, 69, .9); } }
      @keyframes lb-hit { 0% { transform: translateX(-4px); filter: brightness(1.8) saturate(1.6); } 40% { transform: translateX(4px); } 100% { transform: none; filter: none; } }
      @media (max-width: 1100px) { .lb-portrait { width: 54px; height: 54px; } .lb-hp-num { font-size: 21px; } .lb-name { font-size: 13px; } }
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

  // Square face crops cut from each Leader's full art (tools/crop_leader_portrait.py).
  // The list says which exist, so Leaders without one never request a missing file.
  const PORTRAIT_DIR = "assets/art/leaders/portraits/";
  let portraitIds = new Set();
  fetch(`${PORTRAIT_DIR}index.json`, { cache: "no-cache" })
    .then((response) => (response.ok ? response.json() : []))
    .then((ids) => { portraitIds = new Set(Array.isArray(ids) ? ids : []); update(); })
    .catch(() => {});

  function portraitUrl(leader) {
    if (leader?.cardId && portraitIds.has(leader.cardId)) return `${PORTRAIT_DIR}${leader.cardId}.png`;
    try {
      const card = CARD_DB?.[leader?.cardId] || globalThis.LEADER_DB?.[leader?.cardId];
      return (typeof v050CardImageSrc === "function" && card && v050CardImageSrc(card)) || "";
    } catch (error) {
      return "";
    }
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
    const active = seat === state.activePlayer && !out;
    const cls = ["lb-banner", SIDE[seat], active ? "active" : "", out ? "out" : band === "low" ? "low" : "", hit ? "hit" : ""].filter(Boolean).join(" ");
    const name = leader?.name || seat;
    const [short, ...rest] = String(name).split(/,\s*/);
    const title = out ? "Knocked out" : rest.join(", ") || `${state.players?.[seat]?.faction || ""} Leader`;
    const img = portraitUrl(leader);
    return `<div class="${cls}" data-seat="${seat}" style="--seat:${SEAT_COLORS[seat] || "#888"}"
        title="${esc(name)}: ${hp}/${max} Health. Reduce a Leader to 0 Health to win.">
      ${active ? `<span class="lb-turn">Their turn</span>` : ""}
      <div class="lb-portrait"><span class="lb-initial">${esc(short.charAt(0))}</span>${img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ""}<span class="lb-seat">${seat}</span></div>
      <div class="lb-body">
        <div class="lb-name">${esc(short)}</div>
        <div class="lb-title">${esc(title)}</div>
        <div class="lb-hp-row"><span class="lb-hp-num">${hp}<small>/${max}</small></span><div class="lb-bar ${band}" style="--seg:${(100 / Math.min(max, 30)).toFixed(3)}%"><i style="width:${pct.toFixed(1)}%"></i><b></b></div></div>
      </div>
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
    const width = Math.max(220, Math.min(310, rect.width * 0.26));
    node.style.setProperty("--lb-w", `${Math.round(width)}px`);
    const left = node.querySelector(".lb-left");
    const right = node.querySelector(".lb-right");
    const top = Math.max(8, rect.top + 10);
    left.style.top = right.style.top = `${top}px`;
    left.style.left = `${Math.round(rect.left + 12)}px`;
    // The Command Rail slides in over the board's right edge: keep P2/P4 clear of it.
    let rightEdge = rect.right;
    const rail = document.getElementById("cg77Rail");
    if (rail) {
      const r = rail.getBoundingClientRect();
      const style = getComputedStyle(rail);
      if (style.visibility !== "hidden" && style.display !== "none" && r.width > 0 && r.left < rightEdge && r.left > rect.left + width * 2) rightEdge = r.left;
    }
    right.style.left = `${Math.round(rightEdge - width - 12)}px`;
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
  document.addEventListener("transitionend", (event) => { if (event.target?.id === "cg77Rail") update(); });
  document.addEventListener("click", () => setTimeout(update, 350), true);
  update();
  window.CornLeaderBanners = { version: VERSION, update };
})();
