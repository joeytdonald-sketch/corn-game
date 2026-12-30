// v0.213.0 — the Hydras that evolve, on screen (rules: evolve.js).
//
// 1. The Changing Hydra's Heads. Click a tile for it and this screen asks what its next two Heads bring. A click on a Head only shows
//    what it does (the user: "make sure you can click a head to inspect without the click locking in the choice"); a button puts it
//    in a place, the two can be swapped, and nothing is played or paid before "Play it". Back keeps the card in hand.
// 2. block(unit): the Heads a Hydra has grown and the ones still to come, for the card previews. Both players see it.
(function () {
  "use strict";
  const E = window.CornEvolve, db = window.CARD_DB;
  if (!E || typeof document === "undefined" || typeof onHexClick !== "function") return;
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const nth = (n) => ({ 1: "1st", 2: "2nd", 3: "3rd" })[n] || `${n}th`;
  const picture = (kind) => `assets/art/duneborn/heads/${kind}.webp`;
  const rules = (kind) => Object.keys(E.HEADS[kind].keywords).map((k) => [(window.cornKeywordName || String)(k), window.KEYWORD_DB?.[k]?.text || ""]).filter((r) => r[1]);

  // ---- in the card previews -----------------------------------------------------------------------
  function block(unit) {
    const plan = unit?.evolvesV213;
    if (!plan?.length) return "";
    const done = unit.evolvedV213 || 0, first = (Number(db[unit.cardId]?.keywords?.Heads) || 1) + 1;
    return `<div class="ev-block"><div class="ev-block-head">Evolves</div>${plan.map((kind, i) => {
      const k = E.HEADS[kind], when = i < done ? "grown" : i === done ? "next" : "later";
      return k ? `<div class="ev-row ${when}" title="${esc(k.why)}"><img src="${picture(kind)}" alt=""><span><b>${nth(first + i)} Head: ${esc(k.name)}</b><em>${when}</em><small>${esc(k.says)}</small></span></div>` : "";
    }).join("")}</div>`;
  }

  // ---- choosing -----------------------------------------------------------------------------------
  let ask = null, going = false; // ask: { seat, turn, index, id, pos, heads: [2nd, 3rd], look }
  const isPerson = (seat) => {
    if (window.CORN_TRIAL_RUN || v058IsBotTurn()) return false;
    const online = window.CornOnline?.session;
    return !online?.active || online.assignedPlayer === seat;
  };
  const stands = () => !!ask && !state.winner && state.activePlayer === ask.seat && state.turnNumber === ask.turn && selectedCardIndex === ask.index && state.players[ask.seat]?.hand?.[ask.index] === ask.id;
  const previousHex = onHexClick;
  onHexClick = function (h) {
    if (!going && mode === "card" && selectedCardIndex != null) {
      const seat = state.activePlayer, id = state.players[seat]?.hand?.[selectedCardIndex];
      if (db[id]?.evolves === "choose" && isPerson(seat) && legalSpawns(id, seat).some((t) => sameHex(t, h))) {
        ask = { seat, turn: state.turnNumber, index: selectedCardIndex, id, pos: { q: h.q, r: h.r }, heads: [null, null], look: E.ORDER[0] };
        draw();
        return undefined;
      }
    }
    return previousHex.apply(this, arguments);
  };
  function close() { ask = null; draw(); }
  function put(place, kind) {
    const other = 1 - place;
    if (ask.heads[other] === kind) ask.heads[other] = ask.heads[place]; // it was in the other place: they swap
    ask.heads[place] = kind;
    draw();
  }
  function play() {
    if (!stands() || !E.okPick(ask.heads)) return;
    const { pos, index, heads } = ask;
    ask = null;
    going = true;
    try { E.choose(index, heads); previousHex(pos); } finally { going = false; E.choose(null); }
    draw();
  }

  function draw() {
    let box = document.getElementById("hydraHeadsV213");
    if (ask && !stands()) ask = null; // the turn ended, or the card is gone
    if (!ask) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement("div");
      box.id = "hydraHeadsV213";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", "Choose the Heads");
      document.body.appendChild(box);
      box.addEventListener("click", (e) => {
        if (!ask) return;
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.look) { ask.look = b.dataset.look; draw(); }
        else if (b.dataset.put) put(Number(b.dataset.put), ask.look);
        else if (b.dataset.act === "swap") { ask.heads.reverse(); draw(); }
        else if (b.dataset.act === "back") close();
        else if (b.dataset.act === "play") play();
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ask) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
    }
    const card = db[ask.id], young = window.CornMoult?.hostAt(ask.pos, ask.seat), first = (Number(card.keywords.Heads) || 1) + 1;
    const had = young ? Math.max(0, (Number(young.keywords?.Heads) || 1) - 1) : 0; // Heads the Hatchling has grown: their abilities are there at once
    const place = (i) => { const kind = ask.heads[i], k = E.HEADS[kind]; return `<div class="hh-place${k ? "" : " empty"}">${k ? `<img src="${picture(kind)}" alt="">` : `<i>?</i>`}<span><b>${nth(first + i)} Head</b><small>${k ? `${esc(k.name)}: ${esc(k.says)}` : "not chosen yet"}</small>${k && i < had ? "<em>at once: the Hatchling has grown this Head</em>" : ""}</span></div>`; };
    // All five texts share one place, so it is always as tall as the longest and the buttons under it never move.
    const says = (kind) => `<div${kind === ask.look ? "" : ' class="off" aria-hidden="true"'}><h3>${esc(E.HEADS[kind].name)}</h3><p>${esc(E.HEADS[kind].why)}</p><ul>${rules(kind).map(([k, t]) => `<li><b>${esc(k)}</b> ${esc(t)}</li>`).join("")}</ul></div>`;
    const ready = E.okPick(ask.heads);
    box.hidden = false;
    box.innerHTML = `<div class="hh-card"><h2>${esc(card.name)}: choose its Heads</h2>
      <p>Click a Head to see what it does. Choose what its ${nth(first)} and ${nth(first + 1)} Heads bring. It grows one each time it is hurt and survives, and your opponent can see your choice.</p>
      <div class="hh-row">${E.ORDER.map((kind) => { const at = ask.heads.indexOf(kind); return `<button type="button" data-look="${kind}" class="${kind === ask.look ? "on" : ""}" aria-pressed="${kind === ask.look}"><img src="${picture(kind)}" alt="">${at >= 0 ? `<i class="hh-tag">${nth(first + at)}</i>` : ""}<b>${esc(E.HEADS[kind].name)}</b><small>${esc(E.HEADS[kind].says)}</small></button>`; }).join("")}</div>
      <section class="hh-look"><img src="${picture(ask.look)}" alt=""><div><div class="hh-says">${E.ORDER.map(says).join("")}</div>
        <div class="hh-put">${[0, 1].map((i) => `<button type="button" data-put="${i}"${ask.heads[i] === ask.look ? " disabled" : ""}>${ask.heads[i] === ask.look ? `It is the ${nth(first + i)} Head` : `Make it the ${nth(first + i)} Head`}</button>`).join("")}</div></div></section>
      <div class="hh-plan">${place(0)}<button type="button" data-act="swap" title="Swap the two" aria-label="Swap the two Heads"${ask.heads.some(Boolean) ? "" : " disabled"}>⇄</button>${place(1)}</div>
      <div class="hh-go"><button type="button" class="hh-play" data-act="play"${ready ? "" : " disabled"}>${ready ? `Play it${young ? " on the Hatchling" : " here"}` : "Choose both Heads to play it"}</button><button type="button" data-act="back">Back</button></div></div>`;
  }
  if (typeof render === "function") {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      if (!window.CORN_TRIAL_RUN) try { draw(); } catch (error) { console.warn("evolve-screen:", error); }
      return result;
    };
  }

  const style = document.createElement("style");
  style.textContent = `
    .ev-block { margin: 6px 0; border: 1px solid rgba(232, 178, 84, .6); border-radius: 8px; background: rgba(70, 45, 10, .45); padding: 5px 7px; }
    .ev-block-head { font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #f2c678; margin-bottom: 3px; }
    .ev-row { display: flex; gap: 7px; align-items: center; padding: 3px 0; } .ev-row + .ev-row { border-top: 1px solid rgba(232, 178, 84, .2); }
    .ev-row img { flex: 0 0 26px; width: 26px; height: 26px; object-fit: cover; border-radius: 50%; border: 1.5px solid #e8b254; }
    .ev-row span { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 6px; min-width: 0; } .ev-row b { color: #fff4dd; font-size: 13px; }
    .ev-row em { font-style: normal; font-size: 10.5px; font-weight: 800; color: #241503; background: #e8b254; border-radius: 8px; padding: 0 6px; }
    .ev-row small { flex-basis: 100%; color: #f0dcb4; font-size: 11px; line-height: 1.3; }
    .ev-row.later { opacity: .65; } .ev-row.later em { background: #a58c5e; } .ev-row.grown em { background: #6fe08a; }
    #hydraHeadsV213 { position: fixed; inset: 0; z-index: 9600; background: rgba(0, 0, 0, .74); display: grid; place-items: center; padding: 10px; }
    #hydraHeadsV213[hidden] { display: none; }
    #hydraHeadsV213 .hh-card { background: #1b150c; border: 1px solid #e8b254; border-radius: 14px; padding: 16px 18px; color: #f1e6cc; width: min(96vw, 780px); max-height: 94vh; overflow: auto; box-sizing: border-box; }
    #hydraHeadsV213 h2 { margin: 0 0 4px; font: 700 20px Georgia, serif; color: #f6d77a; } #hydraHeadsV213 h3 { margin: 0 0 4px; font: 700 18px Georgia, serif; }
    #hydraHeadsV213 p { margin: 0 0 12px; color: #e0cfa4; font-size: 14px; line-height: 1.4; }
    #hydraHeadsV213 button { font: inherit; color: #f1e6cc; background: #3a2f1c; border: 1px solid #7d6839; border-radius: 8px; cursor: pointer; }
    #hydraHeadsV213 button:hover:not(:disabled) { border-color: #f2c14e; } #hydraHeadsV213 button:focus-visible { outline: 3px solid #9fd8ff; outline-offset: 2px; }
    #hydraHeadsV213 .hh-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    #hydraHeadsV213 .hh-row button { position: relative; display: flex; flex-direction: column; gap: 2px; padding: 6px; text-align: center; background: #2a2114; min-width: 0; }
    #hydraHeadsV213 .hh-row img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 6px; }
    #hydraHeadsV213 .hh-says { display: grid; } #hydraHeadsV213 .hh-says > div { grid-area: 1 / 1; } #hydraHeadsV213 .hh-says > .off { visibility: hidden; }
    #hydraHeadsV213 .hh-row button.on { background: #4a3813 !important; color: #fff4dd !important; border-color: #f6d77a; outline: 3px solid #f6d77a; outline-offset: 0; }
    #hydraHeadsV213 .hh-row b { font-size: 13px; line-height: 1.2; } #hydraHeadsV213 .hh-row small { color: #d8c08a; font-size: 12px; line-height: 1.2; }
    #hydraHeadsV213 .hh-tag { position: absolute; top: 10px; left: 10px; font: 800 12px system-ui; background: #e8b254; color: #241503; border-radius: 9px; padding: 1px 7px; }
    #hydraHeadsV213 .hh-look { display: flex; gap: 14px; margin: 12px 0; padding: 10px; background: #120d07; border: 1px solid #5d4c29; border-radius: 10px; }
    #hydraHeadsV213 .hh-look > img { width: 132px; height: 132px; object-fit: cover; border-radius: 8px; flex: none; }
    #hydraHeadsV213 .hh-look > div { min-width: 0; flex: 1; } #hydraHeadsV213 .hh-look p { margin: 0 0 6px; } #hydraHeadsV213 ul { margin: 0 0 10px; padding: 0; list-style: none; font-size: 12.5px; line-height: 1.4; color: #cbb98d; } #hydraHeadsV213 li b { color: #f1e6cc; }
    #hydraHeadsV213 .hh-put { display: flex; flex-wrap: wrap; gap: 8px; } #hydraHeadsV213 .hh-put button { padding: 8px 12px; min-height: 40px; background: #55441c; border-color: #b8913f; } #hydraHeadsV213 .hh-put button:disabled { opacity: .55; cursor: default; }
    #hydraHeadsV213 .hh-plan { display: flex; align-items: center; gap: 10px; } #hydraHeadsV213 .hh-plan > button { flex: none; width: 44px; height: 44px; font-size: 20px; } #hydraHeadsV213 .hh-plan > button:disabled { opacity: .35; cursor: default; }
    #hydraHeadsV213 .hh-place { flex: 1; min-width: 0; display: flex; gap: 10px; align-items: center; padding: 8px; border: 1px solid #b8913f; border-radius: 10px; background: #2a2114; } #hydraHeadsV213 .hh-place.empty { border-style: dashed; border-color: #6b5a36; }
    #hydraHeadsV213 .hh-place img, #hydraHeadsV213 .hh-place > i { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; flex: none; display: grid; place-items: center; font: 700 20px Georgia, serif; background: #120d07; color: #8f7a4a; }
    #hydraHeadsV213 .hh-place span { min-width: 0; } #hydraHeadsV213 .hh-place b { display: block; font-size: 14px; } #hydraHeadsV213 .hh-place small { display: block; color: #d8c08a; font-size: 12.5px; } #hydraHeadsV213 .hh-place em { font-size: 11.5px; color: #8ff0a5; font-style: normal; }
    #hydraHeadsV213 .hh-go { display: flex; gap: 10px; margin-top: 14px; } #hydraHeadsV213 .hh-go button { padding: 11px 18px; min-height: 44px; font-weight: 700; }
    #hydraHeadsV213 .hh-play { flex: 1; background: linear-gradient(#d9a63f, #a8741d) !important; color: #1f1303 !important; border-color: #f6d77a !important; } #hydraHeadsV213 .hh-play:disabled { background: #3a2f1c !important; color: #a5946c !important; border-color: #6b5a36 !important; cursor: default; }
    @media (max-width: 620px), (max-height: 560px) { /* phones: no second picture, and Play stays in sight while the rest scrolls */
      #hydraHeadsV213 { padding: 6px; } #hydraHeadsV213 .hh-card { padding: 10px 10px 0; max-height: 98vh; max-height: 98dvh; } #hydraHeadsV213 h2 { font-size: 17px; } #hydraHeadsV213 h3 { font-size: 15px; }
      #hydraHeadsV213 p { font-size: 12.5px; margin-bottom: 8px; line-height: 1.3; } #hydraHeadsV213 ul { font-size: 11.5px; line-height: 1.3; margin-bottom: 8px; }
      #hydraHeadsV213 .hh-row { gap: 5px; } #hydraHeadsV213 .hh-row button { padding: 3px; } #hydraHeadsV213 .hh-row b { font-size: 11px; } #hydraHeadsV213 .hh-row small { font-size: 10.5px; } #hydraHeadsV213 .hh-tag { top: 5px; left: 5px; font-size: 11px; padding: 0 5px; }
      #hydraHeadsV213 .hh-look { margin: 8px 0; padding: 8px; } #hydraHeadsV213 .hh-look > img { display: none; } #hydraHeadsV213 .hh-put { flex-wrap: nowrap; } #hydraHeadsV213 .hh-put button { flex: 1; padding: 6px; font-size: 13px; }
      #hydraHeadsV213 .hh-place { padding: 5px; gap: 7px; } #hydraHeadsV213 .hh-place img, #hydraHeadsV213 .hh-place > i { width: 34px; height: 34px; } #hydraHeadsV213 .hh-place b { font-size: 12.5px; } #hydraHeadsV213 .hh-place small { font-size: 11px; } #hydraHeadsV213 .hh-plan { gap: 6px; }
      #hydraHeadsV213 .hh-go { position: sticky; bottom: 0; margin-top: 8px; padding: 8px 0 10px; background: #1b150c; }
    }
    @media (max-height: 560px) { /* a phone held sideways: the two buttons come straight under the Heads */
      #hydraHeadsV213 .hh-card > p { display: none; } #hydraHeadsV213 .hh-card > h2 { margin-bottom: 8px; } #hydraHeadsV213 .hh-look > div { display: flex; flex-direction: column-reverse; gap: 8px; } #hydraHeadsV213 .hh-go { padding-top: 6px; } #hydraHeadsV213 .hh-go button { min-height: 38px; padding: 7px 16px; }
      #hydraHeadsV213 .hh-row img { aspect-ratio: 2.4; object-position: 50% 35%; } #hydraHeadsV213 .hh-row button { min-height: 0; }
    }`;
  document.head.appendChild(style);

  window.CornEvolveScreen = { version: "0.213.0", block, open: () => !!ask };
})();
