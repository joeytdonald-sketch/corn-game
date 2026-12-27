// v0.124 — Leader health banners in the board's top corners.
//
// A Leader at 0 Health loses the game, so each Leader's Health is shown large
// over the board: P1 top-left, P2 top-right (P3 and P4 stack under them).
// The banner of the player whose turn it is glows, a banner flashes red when
// its Leader takes damage, and it pulses once the Leader is at a third of its
// Health or less.
(function () {
  "use strict";

  const VERSION = "0.128.0";
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const SIDE = { P1: "left", P2: "right", P3: "left", P4: "right", P5: "left", P6: "right" };
  const lastHp = {};

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function installStyles() {
    if (document.getElementById("lbStyles")) return;
    const style = document.createElement("style");
    style.id = "lbStyles";
    style.textContent = `
      #leaderBanners { position: fixed; inset: 0; pointer-events: none; z-index: 110; }
      #leaderBanners.lb-multi .lb-banner { flex-direction: column !important; align-items: center !important; text-align: center; padding: 8px 6px 7px !important; gap: 4px !important; }
      #leaderBanners.lb-multi .lb-portrait { width: 52px; height: 52px; }
      #leaderBanners.lb-multi .lb-body { width: 100%; min-width: 0; }
      #leaderBanners.lb-multi .lb-name { font-size: 14px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #leaderBanners.lb-multi .lb-title { font-size: 10px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #leaderBanners.lb-multi .lb-hp-row { flex-direction: column; gap: 2px; margin-top: 3px; }
      #leaderBanners.lb-multi .lb-bar { width: 100%; flex: none; }
      #leaderBanners.lb-multi .lb-stand { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; margin-top: 4px; font-size: 9.5px; }
      #leaderBanners.lb-multi .lb-stand > * { min-width: 0; padding: 1px 3px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; }
      #leaderBanners.lb-multi.lb-band .lb-banner { flex-direction: row !important; align-items: center !important; text-align: left; padding: 6px 9px !important; gap: 8px !important; }
      #leaderBanners.lb-multi.lb-band .lb-banner.right { flex-direction: row-reverse !important; text-align: right; }
      #leaderBanners.lb-multi.lb-band .lb-portrait { width: 44px; height: 44px; flex: none; }
      #leaderBanners.lb-multi.lb-band .lb-title { display: none; }
      #leaderBanners.lb-multi.lb-band .lb-name { font-size: 13px !important; }
      #leaderBanners.lb-multi.lb-band .lb-hp-row { flex-direction: row; gap: 6px; margin-top: 2px; }
      #leaderBanners.lb-multi.lb-band .lb-banner.right .lb-hp-row { flex-direction: row-reverse; }
      #leaderBanners.lb-multi.lb-band .lb-hp-num { font-size: 15px; }
      #leaderBanners.lb-multi.lb-band .lb-bar { flex: 1; height: 9px; }
      #leaderBanners.lb-multi.lb-band .lb-stand { grid-template-columns: 1fr 1fr; margin-top: 3px; font-size: 9.5px; }
      #leaderBanners.lb-multi .lb-turn { top: -12px; left: 50% !important; right: auto !important; transform: translateX(-50%); font-size: 10px; padding: 1px 8px; }
      /* v0.159: six Leaders, three compact cards down each side of the board. */
      #leaderBanners.lb-multi.lb-six .lb-banner { padding: 6px 5px 5px !important; gap: 2px !important; }
      #leaderBanners.lb-multi.lb-six .lb-portrait { width: 38px; height: 38px; }
      #leaderBanners.lb-multi.lb-six .lb-title { display: none; }
      #leaderBanners.lb-multi.lb-six .lb-name { font-size: 12px !important; }
      #leaderBanners.lb-multi.lb-six .lb-hp-num { font-size: 17px; }
      #leaderBanners.lb-multi.lb-six .lb-hp-num small { font-size: 11px; }
      #leaderBanners.lb-multi.lb-six .lb-bar { height: 8px; }
      #leaderBanners.lb-multi.lb-six .lb-stand { margin-top: 2px; font-size: 9px; }
      #leaderBanners.lb-six .lb-col { gap: 14px; }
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
      /* v0.186.13: long names (Harvest Run bosses such as "The Harvest Mother") were cut off */
      .lb-name.lb-long { font-size: 12.5px; }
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
      .lb-stand { display: flex; gap: 5px; margin-top: 6px; flex-wrap: wrap; }
      .lb-banner.right .lb-stand { justify-content: flex-end; }
      .lb-stand span { font: 700 11px/1 system-ui, sans-serif; color: #d9c9a0; padding: 3px 6px; border-radius: 6px;
        background: rgba(0, 0, 0, .38); box-shadow: inset 0 0 0 1px rgba(233, 200, 115, .22); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .lb-stand span b { color: #fff1c9; }
      .lb-stand span.lead { color: #1f1405; background: linear-gradient(180deg, #f6d27a, #c9962e); box-shadow: 0 0 6px rgba(246, 210, 122, .55); }
      .lb-stand span.lead b { color: #1f1405; }
      .lb-bar.mid > i { background: linear-gradient(180deg, #ffd978, #d39a26 55%, #a8731a); }
      .lb-bar.low > i { background: linear-gradient(180deg, #ff8a74, #d6392b 55%, #9e2118); }
      .lb-bar > b { position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 calc(var(--seg) - 1px), rgba(0, 0, 0, .55) calc(var(--seg) - 1px) var(--seg)); }
      .lb-turn { position: absolute; top: -13px; padding: 2px 12px; border-radius: 9px; font: 800 12px/1.5 system-ui, sans-serif; letter-spacing: .08em;
        text-transform: uppercase; color: #1b1308; background: linear-gradient(180deg, #ffe7a3, #d9a93e); box-shadow: 0 2px 8px rgba(0,0,0,.7); }
      .lb-turn.mine { background: linear-gradient(180deg, #fff3c4, #f2c14e); animation: lb-tag 1.6s ease-in-out infinite; }
      .lb-turn.theirs { color: #f4e6c4; background: linear-gradient(180deg, color-mix(in srgb, var(--seat) 75%, #222), color-mix(in srgb, var(--seat) 45%, #000)); }
      @keyframes lb-tag { 50% { box-shadow: 0 0 0 2px rgba(255, 231, 163, .55), 0 0 18px rgba(255, 210, 110, .9); } }

      /* Turn announcement over the board when the turn passes. */
      #lbTurnCall { position: fixed; z-index: 120; pointer-events: none; display: flex; align-items: center; gap: 18px;
        padding: 16px 30px 16px 16px; border-radius: 70px 22px 22px 70px; color: #fbeccb; opacity: 0;
        transform: translate(-50%, -50%) scale(.92); transition: opacity .28s ease, transform .28s ease;
        background: radial-gradient(130% 160% at 0% 50%, color-mix(in srgb, var(--seat) 30%, transparent), transparent 62%),
          linear-gradient(180deg, rgba(42, 32, 18, .97), rgba(14, 11, 7, .97));
        border: 2px solid #e9c873; box-shadow: 0 0 0 1px var(--seat), 0 0 40px color-mix(in srgb, var(--seat) 55%, transparent), 0 18px 50px rgba(0,0,0,.7); }
      #lbTurnCall.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
      #lbTurnCall .lbt-portrait { width: 92px; height: 92px; border-radius: 50%; overflow: hidden; flex: none; background: #0c0906;
        box-shadow: 0 0 0 3px #ffe39a, 0 0 22px var(--seat); }
      #lbTurnCall .lbt-portrait img { width: 100%; height: 100%; object-fit: cover; object-position: center 18%; display: block; }
      #lbTurnCall .lbt-big { font: 700 40px/1.05 Georgia, "Times New Roman", serif; letter-spacing: .01em; text-shadow: 0 2px 8px rgba(0,0,0,.8); }
      #lbTurnCall.mine .lbt-big { color: #ffe39a; }
      #lbTurnCall .lbt-sub { margin-top: 4px; font: 600 14px/1.3 system-ui, sans-serif; color: #d8c79c; letter-spacing: .04em; text-transform: uppercase; }
      body.lb-my-turn button[id*="endTurn" i], body.lb-my-turn .bf-end-turn, body.lb-my-turn #v084EndTurn { animation: lb-end 1.8s ease-in-out infinite; }
      @keyframes lb-end { 50% { box-shadow: 0 0 0 2px #ffe39a, 0 0 22px rgba(255, 205, 100, .85); } }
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
      /* v0.166 phones: portrait, name and Health only. */
      #leaderBanners.lb-compact .lb-banner { padding: 5px 8px 5px 5px; gap: 6px; }
      #leaderBanners.lb-compact .lb-portrait { width: 36px; height: 36px; }
      #leaderBanners.lb-compact .lb-portrait img, #leaderBanners.lb-compact .lb-initial { width: 32px; height: 32px; }
      #leaderBanners.lb-compact :is(.lb-title, .lb-stand, .lb-bar, .lb-seat) { display: none; }
      #leaderBanners.lb-compact .lb-turn { font-size: 9px; padding: 1px 6px; top: -9px; }
      #leaderBanners.lb-compact .lb-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #leaderBanners.lb-compact .lb-hp-num { font-size: 17px; }
    `;
    document.head.appendChild(style);
  }

  function root() {
    let node = document.getElementById("leaderBanners");
    if (!node) {
      node = document.createElement("div");
      node.id = "leaderBanners";
      node.innerHTML = `<div class="lb-col lb-left"></div><div class="lb-col lb-right"></div><div class="lb-col lb-left-bottom"></div><div class="lb-col lb-right-bottom"></div>`;
      document.body.appendChild(node);
    }
    return node;
  }

  function seats() {
    return Object.keys(globalThis.state?.players || {}).filter((seat) => /^P[1-6]$/.test(seat));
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
    if (leader?.hrArt) return leader.hrArt; // Harvest Run bosses (harvest-run.js)
    if (leader?.cardId && portraitIds.has(leader.cardId)) return `${PORTRAIT_DIR}${leader.cardId}.png`;
    try {
      const card = CARD_DB?.[leader?.cardId] || globalThis.LEADER_DB?.[leader?.cardId];
      return (typeof v050CardImageSrc === "function" && card && v050CardImageSrc(card)) || "";
    } catch (error) {
      return "";
    }
  }

  function turnView() {
    try {
      const view = window.CornOnline?.turnView?.();
      if (view?.viewer) return view;
    } catch (error) { /* fall through */ }
    return { viewer: state?.activePlayer, personal: false };
  }

  function turnTag(seat) {
    const { viewer, personal } = turnView();
    if (!personal) return `<span class="lb-turn mine">To play</span>`;
    return seat === viewer ? `<span class="lb-turn mine">Your turn</span>` : `<span class="lb-turn theirs">Their turn</span>`;
  }

  // Announce each new turn over the board, on every screen: online the other
  // players never run startTurn, so this watches the shared state instead.
  let lastTurnKey = null;
  function announceTurn(visible) {
    const seat = state?.activePlayer;
    if (!visible || !seat || state.winner) return;
    const key = `${state.turnNumber}:${seat}`;
    const { viewer, personal } = turnView();
    const mine = !personal || seat === viewer;
    document.body.classList.toggle("lb-my-turn", mine);
    if (key === lastTurnKey) return;
    lastTurnKey = key;
    const leader = state.units.find((u) => u.owner === seat && u.type === "Leader");
    const [short] = String(leader?.name || seat).split(/,\s*/);
    const big = personal ? (mine ? "Your turn" : `${short}'s turn`) : `Player ${seat.slice(1)} to play`;
    const sub = `Round ${state.turnNumber ?? 1} · Player ${seat.slice(1)}${personal && mine ? "" : ` · ${short}`}`;
    let call = document.getElementById("lbTurnCall");
    if (!call) {
      call = document.createElement("div");
      call.id = "lbTurnCall";
      call.setAttribute("role", "status");
      call.setAttribute("aria-live", "polite");
      document.body.appendChild(call);
    }
    const img = portraitUrl(leader);
    call.style.setProperty("--seat", SEAT_COLORS[seat] || "#888");
    call.classList.toggle("mine", personal && mine);
    const callFaction = leader?.faction || state.players?.[seat]?.faction || "";
    call.dataset.faction = callFaction;
    const callEmb = window.CornEmblem?.svg(callFaction) || "";
    call.innerHTML = `${img ? `<div class="lbt-portrait"><img src="${esc(img)}" alt="" onerror="this.parentNode.remove()"></div>` : ""}
      <div><div class="lbt-big">${esc(big)}</div><div class="lbt-sub">${callEmb ? `<span class="lbt-emb">${callEmb}</span>` : ""}${esc(sub)}</div></div>`;
    const rect = document.getElementById("boardSvg")?.getBoundingClientRect();
    call.style.left = `${Math.round(rect ? rect.left + rect.width / 2 : innerWidth / 2)}px`;
    call.style.top = `${Math.round(rect ? rect.top + rect.height * 0.42 : innerHeight / 2)}px`;
    // v0.151: the hide timer starts when the banner is actually shown. Before, a tab in the
    // background could run the timer first and then show the banner for good.
    const token = (call._token || 0) + 1;
    call._token = token;
    clearTimeout(call._hide);
    requestAnimationFrame(() => {
      if (call._token !== token) return;
      call.classList.add("show");
      call._hide = setTimeout(() => { if (call._token === token) call.classList.remove("show"); }, 2200);
    });
    try { if (personal ? mine : true) window.CornTurnAlert?.(seat, mine); } catch {}
  }

  // Public standing for each seat: mana, Mana Wells held, units on the board and
  // cards in hand. The single highest value in each (if any) is lit gold, so a
  // runaway player stands out in 3-4 player games.
  function standings() {
    const rows = {};
    for (const seat of seats()) {
      const p = state.players?.[seat] || {};
      let wells = 0;
      try { wells = typeof v061ManaWellsControlledBy === "function" ? v061ManaWellsControlledBy(seat).length : 0; } catch { wells = 0; }
      const units = (state.units || []).filter((u) => u.alive && u.owner === seat && (u.type !== "Leader" || u.wornV197)).length;
      rows[seat] = { mana: p.manaMax || 0, manaNow: p.manaCurrent ?? 0, wells, units, hand: (p.hand || []).length };
    }
    const lead = {};
    const live = seats().filter((s) => !((typeof msIsEliminated === "function" && msIsEliminated(s))));
    for (const key of ["mana", "wells", "units"]) {
      const values = live.map((s) => rows[s][key]);
      const top = Math.max(...values, 0);
      if (top > 0 && values.filter((v) => v === top).length === 1) lead[key] = live.find((s) => rows[s][key] === top);
    }
    return { rows, lead, multi: seats().length > 2 };
  }

  // v0.197: Skidbladnir's second way to win, for both players to see.
  function legendHtml(seat) {
    const l = state.units.find((u) => u.owner === seat && u.type === "Leader" && u.keywords?.LivingLegend);
    if (!l) return "";
    const n = Number(l.keywords.Legend) || 0, all = window.CornDwarfLeaders?.tuning.legend || 15;
    return `<span${n >= all - 4 ? ' class="lead"' : ""} title="Legend Tokens: with ${all}, ${seat} wins the game"><b>${n}/${all}</b> legend</span>`;
  }
  function standHtml(seat, table) {
    const r = table.rows[seat];
    if (!r) return "";
    const cls = (key) => (table.lead[key] === seat ? ` class="lead"` : "");
    return `<div class="lb-stand">
      <span${cls("mana")} title="Mana: ${r.manaNow} left of ${r.mana} this turn"><b>${r.manaNow}/${r.mana}</b> mana</span>
      <span${cls("wells")} title="Mana Wells held (+1 mana each at the start of the turn)"><b>${r.wells}</b> well${r.wells === 1 ? "" : "s"}</span>
      <span${cls("units")} title="Units on the board"><b>${r.units}</b> unit${r.units === 1 ? "" : "s"}</span>
      <span title="Cards in hand"><b>${r.hand}</b> in hand</span>
      ${legendHtml(seat)}
    </div>`;
  }

  function bannerHtml(seat, table) {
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
    const worn = leader?.wornV197, legend = Number(leader?.keywords?.Legend) || 0; // v0.197: Skidbladnir keeps his own name here
    const name = worn?.base.name || leader?.name || seat;
    const [short, ...rest] = String(name).split(/,\s*/);
    // v0.188.0: a Harvest Run boss shows its mood ("☾ Dormant", "↯ Fleeing") where a Leader shows its title.
    const title = out ? "Knocked out" : leader?.hrMood || (worn ? `Worn by ${worn.unit.name}` : rest.join(", ")) || `${state.players?.[seat]?.faction || ""} Leader`;
    const img = portraitUrl(leader);
    const faction = leader?.faction || state.players?.[seat]?.faction || "";
    const emb = window.CornEmblem?.svg(faction) || "";
    return `<div class="${cls}" data-seat="${seat}" data-faction="${esc(faction)}" style="--seat:${SEAT_COLORS[seat] || "#888"}"
        title="${esc(name)}: ${hp}/${max} Health. Reduce a Leader to 0 Health to win.${leader?.keywords?.LivingLegend ? ` ${legend} of ${window.CornDwarfLeaders?.tuning.legend || 15} Legend Tokens: with all of them ${seat} wins.` : ""}">
      ${active ? turnTag(seat) : ""}
      <div class="lb-portrait"><span class="lb-initial">${esc(short.charAt(0))}</span>${img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ""}<span class="lb-seat">${seat}</span></div>
      <div class="lb-body">
        <div class="lb-name${short.length > 15 ? " lb-long" : ""}">${emb ? `<span class="lb-emb">${emb}</span>` : ""}${esc(short)}</div>
        <div class="lb-title">${esc(title)}</div>
        <div class="lb-hp-row"><span class="lb-hp-num">${hp}<small>/${max}</small></span><div class="lb-bar ${band}" style="--seg:${(100 / Math.min(max, 30)).toFixed(3)}%"><i style="width:${pct.toFixed(1)}%"></i><b></b></div></div>
        ${out || !table ? "" : standHtml(seat, table)}
      </div>
    </div>`;
  }

  // v0.151: each portrait sits on the side of the board where its seat's zone is, top or
  // bottom by where that zone is on screen. Two seats on one corner: the later one moves
  // to the other end of the same side.
  // Where each seat's zone is on screen (the middle of its tiles).
  function zoneCentres() {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    const ctm = group?.getScreenCTM?.();
    const rect = board?.getBoundingClientRect();
    if (!ctm || !rect || typeof allCells !== "function") return null;
    const out = {};
    for (const seat of seats()) {
      const cells = allCells().filter((h) => { try { return isPlayerZone(h, seat) && !(globalThis.CornZoneGrowth?.grown?.(h, seat)); } catch { return false; } });
      if (!cells.length) continue;
      let x = 0, y = 0;
      for (const h of cells) { const p = new DOMPoint(axialToPixel(h).x, axialToPixel(h).y).matrixTransform(ctm); x += p.x; y += p.y; }
      out[seat] = { x: x / cells.length, y: y / cells.length };
    }
    return { rect, out };
  }

  // v0.159: with six seats, the three zones on each half of the board go down that side, top to bottom.
  function sixColumns() {
    const found = zoneCentres();
    if (!found) return { P1: "left", P2: "left", P3: "left", P4: "right", P5: "right", P6: "right" };
    const order = Object.entries(found.out).sort((a, b) => a[1].x - b[1].x);
    const half = Math.ceil(order.length / 2);
    const out = {};
    order.forEach(([seat], i) => { out[seat] = i < half ? "left" : "right"; });
    // Within a column, top to bottom by where the zone is on screen.
    out.__order = Object.entries(found.out).sort((a, b) => a[1].y - b[1].y).map(([seat]) => seat);
    return out;
  }

  function seatCorners() {
    const found = zoneCentres();
    if (!found) return { P1: "left", P2: "right", P3: "left-bottom", P4: "right-bottom" };
    const { rect } = found;
    const out = {};
    const midX = (rect.left + rect.right) / 2, midY = (rect.top + rect.bottom) / 2;
    const used = new Set();
    for (const seat of seats()) {
      if (!found.out[seat]) continue;
      const { x, y } = found.out[seat];
      const side = x < midX ? "left" : "right";
      let corner = y < midY ? side : `${side}-bottom`;
      if (used.has(corner)) corner = corner.endsWith("-bottom") ? side : `${side}-bottom`;
      used.add(corner);
      out[seat] = corner;
    }
    return out;
  }

  function place(node) {
    const board = document.getElementById("boardSvg");
    const rect = board?.getBoundingClientRect();
    // Stay out of the way of the Start Match and draft screens.
    const shown = (id) => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0; };
    const visible = rect && rect.width > 200 && rect.height > 200 && globalThis.state?.units?.length && !shown("setupScreen") && !shown("draftOverlay");
    node.style.display = visible ? "" : "none";
    if (!visible) return false;
    const multi = seats().length > 2;
    node.classList.toggle("lb-multi", multi);
    const bandMode = multi && window.msBannerLayout?.mode === "band";
    node.classList.toggle("lb-band", bandMode);
    // v0.166 phones: on a narrow board the two banners shrink to the board's empty top corners.
    const compact = !multi && (rect.width < 600 || document.documentElement.classList.contains("cg-phone")); // v0.168.1: phones held sideways too
    node.classList.toggle("lb-compact", compact);
    const width = bandMode ? Math.round(Math.max(190, Math.min(230, rect.width * 0.28)))
      : multi ? (window.msBannerWidth?.(rect) || 128) : compact ? Math.round(Math.min(150, rect.width * 0.36)) : Math.max(220, Math.min(310, rect.width * 0.26));
    node.style.setProperty("--lb-w", `${Math.round(width)}px`);
    const left = node.querySelector(".lb-left");
    const right = node.querySelector(".lb-right");
    const top = Math.max(bandMode ? 14 : 8, rect.top + (bandMode ? 14 : 10));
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
    const leftBottom = node.querySelector(".lb-left-bottom");
    const rightBottom = node.querySelector(".lb-right-bottom");
    const bottom = Math.max(8, innerHeight - Math.min(rect.bottom, innerHeight) + (bandMode ? 6 : 10));
    leftBottom.style.bottom = rightBottom.style.bottom = `${bottom}px`;
    leftBottom.style.left = left.style.left;
    rightBottom.style.left = right.style.left;
    // v0.152.3: keep the bottom-right portrait off the End Turn and Mulligan buttons: to their
    // left in the band layout, above them in the side layout.
    rightBottom.style.transform = "";
    if (multi) {
      const buttons = ["boardEndTurnV072", "mulliganBtn"].map((id) => document.getElementById(id)?.getBoundingClientRect()).filter((r) => r && r.width > 0);
      const col = rightBottom.getBoundingClientRect();
      const hits = buttons.filter((r) => col.height > 0 && r.left < col.right && r.right > col.left && r.top < col.bottom && r.bottom > col.top);
      if (hits.length) {
        if (bandMode) rightBottom.style.transform = `translateX(${Math.round(Math.min(...hits.map((r) => r.left)) - 10 - col.right)}px)`;
        else rightBottom.style.transform = `translateY(${Math.round(Math.min(...buttons.map((r) => r.top)) - 10 - col.bottom)}px)`;
      }
    }
    // v0.151: the hand goes above the portraits: hide any portrait the raised hand would cover.
    const hand = document.getElementById("cg77Hand")?.getBoundingClientRect();
    for (const col of [left, right, leftBottom, rightBottom]) {
      const r = col.getBoundingClientRect();
      col.style.visibility = hand && r.height > 0 && hand.top < r.bottom - 4 && hand.bottom > r.top && hand.right > r.left && hand.left < r.right ? "hidden" : "";
    }
    return true;
  }

  // v0.151: the hand slides up without a re-render, so check it on a short timer too.
  setInterval(() => { try { const node = document.getElementById("leaderBanners"); if (node && node.style.display !== "none") place(node); } catch {} }, 250);

  let placeQueued = false;
  function schedulePlace(node) {
    if (placeQueued) return;
    placeQueued = true;
    requestAnimationFrame(() => { placeQueued = false; try { place(node); } catch {} });
  }

  function update() {
    try {
      installStyles();
      const node = root();
      // v0.179.1: while the banners are showing, a redraw doesn't measure the page
      // (that forced a full layout mid-redraw); they are placed on the next frame.
      const setup = document.getElementById("setupScreen");
      const quick = node.style.display !== "none" && globalThis.state?.units?.length && !(setup && !setup.classList.contains("hidden"));
      const visible = quick ? true : place(node);
      if (quick) schedulePlace(node);
      announceTurn(visible);
      if (!visible) return;
      const html = { left: "", right: "" };
      let table = null;
      try { table = standings(); } catch { table = null; }
      // v0.150.6: with 3-4 players each Leader takes its own corner of the board, where a
      // hex board leaves room, instead of stacking two down one side over the tiles.
      const multi = seats().length > 2;
      const six = seats().length >= 6;
      node.classList.toggle("lb-six", six);
      const CORNER = six ? sixColumns() : multi ? seatCorners() : {};
      const html2 = { left: "", right: "", "left-bottom": "", "right-bottom": "" };
      const ordered = six && CORNER.__order ? CORNER.__order : seats();
      for (const seat of ordered) html2[multi ? CORNER[seat] : SIDE[seat]] += bannerHtml(seat, table);
      Object.assign(html, html2);
      for (const side of ["left", "right", "left-bottom", "right-bottom"]) {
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
