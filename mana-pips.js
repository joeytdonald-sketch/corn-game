// ---- v0.113 Mana Pips ----
// Shows mana as a row of hex pips beside the active hand instead of a line
// of text. Purely visual: it reads player state after each render and never
// changes game rules or state.
//
// Pip states:
//   full    - mana available this turn
//   spent   - a slot you have, already used this turn
//   bonus   - extra mana from Mana Wells this turn (teal, spent first)
//   locked  - slots up to the 8-mana base cap you have not reached yet (bonus
//             pips borrow these, then extend the row, up to 11)
// Hovering or selecting a card in hand lights up the pips it would spend,
// and marks any shortfall in red.

const MP_MANA_CAP = 8; // v0.150.2: base Mana stops at 8; bonus pips extend the row up to 11
const MP_ANIM_MS = 700;

let mpHoverIndex = null;
const mpLast = {};          // seat -> { cur, max, turn }
let mpAnim = null;          // { seat, refill: Set, unlock: Set, until }

function mpManaFor(player) {
  const max = Math.max(0, Number(player?.manaMax) || 0);
  const cur = Math.max(0, Number(player?.manaCurrent) || 0);
  const bonus = Math.max(0, Number(player?.manaWellBonusThisTurn) || 0);
  const slots = Math.max(max + bonus, cur);
  const locked = Math.max(0, MP_MANA_CAP - slots);
  return { max, cur, bonus: slots - max, slots, locked };
}

function mpCardCost(seat, index) {
  const player = state?.players?.[seat];
  const cardId = player?.hand?.[index];
  const card = cardId && window.CARD_DB ? CARD_DB[cardId] : null;
  const cost = Number(card?.cost);
  return Number.isFinite(cost) ? cost : null;
}

function mpPreviewIndex() {
  if (Number.isInteger(mpHoverIndex)) return mpHoverIndex;
  const selecting = typeof mode !== "undefined" && (mode === "card" || mode === "spell_source" || mode === "spell_target");
  if (selecting && typeof selectedCardIndex !== "undefined" && Number.isInteger(selectedCardIndex)) return selectedCardIndex;
  return null;
}

// Builds the pip classes for one seat. Slots fill from the left; spending
// empties from the right, so Mana Well bonus pips (at the end) go first.
function mpPipClasses(seat, mana, withPreview) {
  const pips = [];
  for (let i = 0; i < mana.slots; i++) {
    const cls = ["mp-pip", i < mana.cur ? "mp-full" : "mp-spent"];
    if (i >= mana.max) cls.push("mp-bonus");
    pips.push(cls);
  }
  for (let i = 0; i < mana.locked; i++) pips.push(["mp-pip", "mp-locked"]);

  if (withPreview) {
    const index = mpPreviewIndex();
    const cost = index === null ? null : mpCardCost(seat, index);
    if (cost !== null && cost > 0) {
      const spendFrom = Math.max(0, mana.cur - cost);
      for (let i = spendFrom; i < mana.cur; i++) pips[i].push("mp-preview");
      for (let i = mana.cur; i < Math.min(cost, pips.length); i++) pips[i].push("mp-short");
    }
  }

  if (mpAnim && mpAnim.seat === seat && Date.now() < mpAnim.until) {
    mpAnim.refill.forEach(i => pips[i] && pips[i].push("mp-refill"));
    mpAnim.unlock.forEach(i => pips[i] && pips[i].push("mp-unlock"));
  }
  return pips;
}

function mpLabel(seat, mana) {
  let text = `${seat} Mana: ${mana.cur} available, maximum ${mana.max}`;
  if (mana.bonus) text += `, plus ${mana.bonus} bonus from Mana Wells this turn`;
  return text + ".";
}

function mpTrackChanges(seat, mana) {
  const turn = state?.turnNumber;
  const prev = mpLast[seat] || { cur: 0, max: 0, turn: null };
  mpLast[seat] = { cur: mana.cur, max: mana.max, turn };
  const refill = new Set();
  const unlock = new Set();
  const newTurn = prev.turn !== turn || (state.activePlayer === seat && mpLast.activeSeat !== seat);
  if (mana.cur > prev.cur || (newTurn && mana.cur > 0 && mana.cur >= prev.cur)) {
    const from = newTurn ? 0 : prev.cur;
    for (let i = from; i < mana.cur; i++) refill.add(i);
  }
  if (mana.max > prev.max) unlock.add(mana.max - 1);
  if (refill.size || unlock.size) mpAnim = { seat, refill, unlock, until: Date.now() + MP_ANIM_MS };
}

// The pips live in the hand panel's title bar ("Active Hand"). The panel
// body clips the old status strip, and the title bar is not re-rendered,
// so it stays visible above the cards.
function mpHandHost() {
  const hand = document.getElementById("hand");
  if (!hand) return null;
  const summary = hand.closest("details")?.querySelector(":scope > summary");
  const parent = summary || hand.querySelector(".hand-status-strip");
  if (!parent) return null;
  let host = parent.querySelector(".mp-hand-mana");
  if (!host) {
    host = document.createElement("span");
    host.className = "mp-hand-mana";
    // Clicking the pips should not fold the hand panel away.
    host.addEventListener("click", mpToggleForecast);
    host.tabIndex = 0;
    host.setAttribute("role", "button");
    host.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") mpToggleForecast(event); });
    parent.appendChild(host);
  }
  return host;
}

// ---- v0.158.15 Mana forecast ----
// What you gained this turn and what you will have next turn if you end now:
// max +1 (base stops at 8), refill (1 on your 2nd turn, 2 on your 3rd, ...),
// unspent Mana carried over up to the new max, then +1 for each Mana Well you
// still hold and +1 if your Leader is in the Heartland (up to 11), less Strain.
const MP_TOTAL_CAP = 11;
function mpWellsHeld(seat) {
  if (typeof v061ManaWells !== "function") return [];
  return v061ManaWells().map((w) => ({ name: String(w.name || "Mana Well").replace(" Mana Well", ""), held: (typeof v061ManaWellController === "function" ? v061ManaWellController(w) : null) === seat }));
}
function mpHeartland(seat) {
  const presence = window.CornLeaderPresence;
  if (!presence || (presence.enabled && !presence.enabled())) return { on: false, inside: false, bonus: 0 };
  const leader = state.units.find((u) => u.alive && u.owner === seat && u.type === "Leader");
  const inside = !!leader && !!presence.inHeartland?.(leader.pos);
  return { on: true, inside, bonus: inside ? Number(presence.tuning?.mana || 1) : 0, leader: leader?.name };
}
function mpForecast(seat) {
  const p = state?.players?.[seat];
  if (!p) return null;
  const max = Math.max(0, Number(p.manaMax) || 0);
  const cur = Math.max(0, Number(p.manaCurrent) || 0);
  const taken = Math.max(0, Number(p.turnsTaken) || 0);
  const thisRefill = taken <= 1 ? max : taken - 1;
  const nextMax = Math.min(MP_MANA_CAP, max + 1);
  const refill = taken === 0 ? nextMax : taken; // next turn is turn taken+1, which refills taken
  const base = Math.min(nextMax, cur + refill);
  // Unspent Mana that won't fit under next turn's maximum once the refill lands.
  const kept = Math.min(cur, Math.max(0, nextMax - refill));
  const lost = cur - kept;
  const wells = mpWellsHeld(seat);
  const wellBonus = wells.filter((w) => w.held).length;
  const heart = mpHeartland(seat);
  const strain = Math.max(0, Number(state.strainV156?.[seat]) || 0);
  const beforeStrain = Math.min(MP_TOTAL_CAP, base + wellBonus + heart.bonus);
  return {
    seat, max, cur, thisRefill, firstTurn: taken <= 1,
    thisWells: Math.max(0, Number(p.manaWellBonusThisTurn) || 0),
    thisHeart: Math.max(0, Number(p.presenceBonusThisTurn) || 0),
    nextMax, refill, carry: cur, kept, base, lost, wells, wellBonus, heart, strain,
    next: Math.max(0, beforeStrain - strain), capped: base + wellBonus + heart.bonus > MP_TOTAL_CAP
  };
}
function mpForecastText(f) {
  return `${f.seat} Mana ${f.cur}/${f.max}. Next turn: ${f.next} (refill +${f.refill}, carry ${f.kept}${f.lost ? `, ${f.lost} unspent lost` : ""}, max ${f.nextMax}`
    + `${f.wellBonus ? `, Wells +${f.wellBonus}` : ""}${f.heart.bonus ? `, Heartland +${f.heart.bonus}` : ""}${f.strain ? `, Strain -${f.strain}` : ""}). Tap for details.`;
}
function mpForecastHtml(f) {
  const row = (label, value, cls = "") => `<div class="mp-fc-row ${cls}"><span>${label}</span><b>${value}</b></div>`;
  const wellList = f.wells.length ? f.wells.map((w) => `${escapeHtml(w.name)} ${w.held ? "✓" : "✗"}`).join(" · ") : "none on this board";
  return `<div class="mp-fc-head">${escapeHtml(f.seat)} Mana</div>`
    + `<div class="mp-fc-sec">Now</div>`
    + row("Available", `${f.cur}`)
    + row("Maximum", `${f.max}${f.max >= MP_MANA_CAP ? " (base cap)" : ""}`)
    + row(f.firstTurn ? "Refill this turn (first turn fills up)" : "Refill this turn", `+${f.thisRefill}`)
    + row("Mana Wells this turn", `+${f.thisWells}`, f.thisWells ? "mp-fc-bonus" : "mp-fc-dim")
    + row("Heartland this turn", f.heart.on ? `+${f.thisHeart}` : "off", f.thisHeart ? "mp-fc-bonus" : "mp-fc-dim")
    + `<div class="mp-fc-sec">Next turn, if you end now</div>`
    + row("Maximum", f.nextMax > f.max ? `${f.max} → ${f.nextMax}` : `${f.nextMax}`)
    + row("Refill", `+${f.refill}`)
    + row("Unspent now, carried over", `+${f.kept}`, f.kept ? "" : "mp-fc-dim")
    + (f.lost ? row(`Unspent but over maximum <small>(spend it or lose it)</small>`, `${f.lost} lost`, "mp-fc-loss") : "")
    + row("Up to your maximum", `${f.base}`, "mp-fc-dim")
    + row(`Mana Wells held <small>(${wellList})</small>`, `+${f.wellBonus}`, f.wellBonus ? "mp-fc-bonus" : "mp-fc-dim")
    + row(f.heart.on ? `Heartland <small>(${f.heart.inside ? "Leader is in it" : "Leader within 2 of the centre"})</small>` : "Heartland", f.heart.on ? `+${f.heart.bonus}` : "off", f.heart.bonus ? "mp-fc-bonus" : "mp-fc-dim")
    + (f.strain ? row("Strain", `−${f.strain}`, "mp-fc-loss") : "")
    + `<div class="mp-fc-row mp-fc-total"><span>Next turn</span><b>${f.next}</b></div>`
    + `<div class="mp-fc-note">Wells and the Heartland count if you still hold them at the start of your turn. Base Mana stops at ${MP_MANA_CAP}; bonuses go up to ${MP_TOTAL_CAP}${f.capped ? " (reached)" : ""}.</div>`;
}
let mpForecastOpen = false;
function mpRenderForecastPop() {
  let pop = document.getElementById("mpForecastPop");
  const host = document.querySelector(".mp-hand-mana");
  const f = state?.players ? mpForecast(state.activePlayer) : null;
  if (!mpForecastOpen || !host || !f) { if (pop) pop.hidden = true; return; }
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "mpForecastPop";
    pop.className = "mp-forecast-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Mana breakdown");
    document.body.appendChild(pop);
  }
  pop.innerHTML = `<button type="button" class="mp-fc-close" aria-label="Close">×</button>` + mpForecastHtml(f);
  pop.querySelector(".mp-fc-close").addEventListener("click", () => { mpForecastOpen = false; mpRenderForecastPop(); });
  pop.hidden = false;
  const r = host.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left))}px`;
  pop.style.top = `${r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8}px`;
}
function mpToggleForecast(event) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  mpForecastOpen = !mpForecastOpen;
  mpRenderForecastPop();
}
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && mpForecastOpen) { mpForecastOpen = false; mpRenderForecastPop(); } });
document.addEventListener("pointerdown", (event) => {
  if (!mpForecastOpen) return;
  if (event.target.closest?.("#mpForecastPop, .mp-hand-mana")) return;
  mpForecastOpen = false;
  mpRenderForecastPop();
});

function mpRenderHandPips() {
  if (!state?.players) return;
  const seat = state.activePlayer;
  const player = state.players[seat];
  const host = mpHandHost();
  if (!player || !host) return;
  const mana = mpManaFor(player);
  mpTrackChanges(seat, mana);
  mpLast.activeSeat = seat;

  const pips = mpPipClasses(seat, mana, true).map(cls => `<i class="${cls.join(" ")}"></i>`).join("");
  const bonusText = mana.bonus ? `<span class="mp-bonus-text" title="Bonus mana from Mana Wells this turn">+${mana.bonus} ✦</span>` : "";
  host.innerHTML = `<span class="mp-seat" aria-hidden="true">${escapeHtml(seat)} Mana</span>`
    + `<span class="mp-pips" role="img" aria-label="${escapeHtml(mpLabel(seat, mana))}">${pips}</span>`
    + `<b class="mp-count" aria-hidden="true">${mana.cur}/${mana.max}</b>${bonusText}`;
  const f = mpForecast(seat);
  if (f) {
    const extras = (f.wellBonus ? ` <i class="mp-nx-well">+${f.wellBonus}✦</i>` : "") + (f.heart.bonus ? ` <i class="mp-nx-heart">+${f.heart.bonus}♛</i>` : "");
    host.innerHTML += `<span class="mp-next" aria-hidden="true"><span class="mp-next-k">Next</span> <b>${f.next}</b>${extras}</span>`;
    // v0.191.1: no "N wasted" here: at the start of a turn it read like an error. End Turn already
    // warns when Mana would be lost on cards you can play; the hover text and forecast still say it.
  }
  host.title = f ? mpForecastText(f) : mpLabel(seat, mana);
  host.setAttribute("aria-label", host.title);
}

// Small pips on each seat in the 3-4 player status strip.
function mpRenderSeatStripPips() {
  const strip = document.getElementById("msSeatStrip");
  if (!strip || strip.hidden) return;
  strip.querySelectorAll(".ms-seat").forEach(pill => {
    const seatClass = [...pill.classList].find(c => /^ms-seat-p\d$/.test(c));
    if (!seatClass) return;
    const seat = seatClass.slice("ms-seat-".length).toUpperCase();
    const player = state?.players?.[seat];
    let mini = pill.querySelector(".mp-mini");
    if (!player || pill.classList.contains("ms-seat-out")) {
      if (mini) mini.remove();
      return;
    }
    // Off-turn seats show their maximum, which is what they refill to; the
    // active seat shows its live mana.
    const live = mpManaFor(player);
    const active = seat === state.activePlayer;
    const mana = active ? live : { max: live.max, cur: live.max, bonus: 0, slots: live.max, locked: 0 };
    const label = active ? mpLabel(seat, mana) : `${seat} Mana: maximum ${live.max}, refilled at the start of their turn.`;
    if (!mini) {
      mini = document.createElement("span");
      mini.className = "mp-mini";
      pill.appendChild(mini);
    }
    const pips = mpPipClasses(seat, { ...mana, locked: 0 }, false)
      .filter(cls => !cls.includes("mp-locked"))
      .map(cls => `<i class="${cls.filter(c => c !== "mp-refill" && c !== "mp-unlock").join(" ")}"></i>`).join("");
    mini.setAttribute("role", "img");
    mini.setAttribute("aria-label", label);
    mini.title = label;
    mini.innerHTML = `${pips}<span class="mp-mini-count">${active ? `${mana.cur}/${mana.max}` : `max ${mana.max}`}</span>`;
  });
}

function mpRefresh() {
  try { mpRenderHandPips(); } catch (error) { console.warn("Mana pips failed", error); }
  try { mpRenderForecastPop(); } catch (error) { console.warn("Mana forecast failed", error); }
  try { mpRenderSeatStripPips(); } catch (error) { console.warn("Seat strip mana pips failed", error); }
}

const mpPreviousRender = render;
render = function() {
  const result = mpPreviousRender.apply(this, arguments);
  mpRefresh();
  return result;
};

function mpHandCardFrom(target) {
  return target && target.closest ? target.closest("#hand [data-hand-index]") : null;
}

function mpSetHover(index) {
  if (mpHoverIndex === index) return;
  mpHoverIndex = index;
  try { mpRenderHandPips(); } catch (error) { console.warn("Mana pips failed", error); }
}

document.addEventListener("mouseover", event => {
  const card = mpHandCardFrom(event.target);
  if (card) mpSetHover(Number(card.dataset.handIndex));
});
document.addEventListener("mouseout", event => {
  const card = mpHandCardFrom(event.target);
  if (card && !card.contains(event.relatedTarget)) mpSetHover(null);
});
document.addEventListener("focusin", event => {
  const card = mpHandCardFrom(event.target);
  mpSetHover(card ? Number(card.dataset.handIndex) : null);
});

function mpInstallStyles() {
  if (document.getElementById("mpStyles")) return;
  const style = document.createElement("style");
  style.id = "mpStyles";
  style.textContent = `
    .mp-hand-mana { display: inline-flex; align-items: center; gap: 8px; margin-left: 18px; vertical-align: middle; text-transform: none; letter-spacing: normal; font-size: 13px; cursor: default; }
    /* v0.186.13: on phones the line ran off the screen ("5 wasted" was cut off); let it wrap */
    @media (max-width: 520px) { .mp-hand-mana { flex-wrap: wrap; row-gap: 2px; margin-left: 8px; max-width: 100%; } .mp-hand-mana .mp-pip { width: 14px; height: 16px; } }
    .mp-hand-mana .mp-seat { opacity: 0.8; font-weight: 600; }
    .mp-hand-mana .mp-pip { width: 18px; height: 20px; }
    .mp-hand-mana .mp-count { font-size: 15px; color: #ffe08a; }
    .mp-pips, .mp-mini { display: inline-flex; align-items: center; gap: 2px; }
    .mp-pip {
      --mp-hex: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
      position: relative; display: inline-block; width: 14px; height: 16px;
      clip-path: var(--mp-hex); background: #a8862f;
    }
    .mp-pip::after {
      content: ""; position: absolute; inset: 2px; clip-path: var(--mp-hex);
      background: #1d1a12;
    }
    .mp-pip.mp-full::after { background: radial-gradient(circle at 40% 30%, #fff4b0 0 18%, #ffd34d 45%, #d18a12 100%); }
    .mp-pip.mp-spent { background: #6f5a26; }
    .mp-pip.mp-locked { background: #4a4330; opacity: .35; }
    .mp-pip.mp-locked::after { background: #14130e; }
    .mp-pip.mp-bonus { background: #4fd6c8; }
    .mp-pip.mp-bonus.mp-full::after { background: radial-gradient(circle at 40% 30%, #eafffb 0 18%, #7ff0e3 45%, #1f9f95 100%); }
    .mp-pip.mp-bonus.mp-spent { background: #2b6f69; }
    .mp-pip.mp-preview { background: #ffffff; }
    .mp-pip.mp-preview::after { animation: mp-preview 0.9s ease-in-out infinite alternate; }
    .mp-pip.mp-short { background: #ff5a4f; opacity: 1; }
    .mp-pip.mp-short::after { background: #4a1210; }
    .mp-pip.mp-refill::after { animation: mp-refill 0.45s ease-out; }
    .mp-pip.mp-unlock { animation: mp-unlock 0.7s ease-out; }
    .mp-count { font-variant-numeric: tabular-nums; min-width: 2.6em; }
    .mp-bonus-text { color: #7ff0e3; font-weight: 700; }
    .mp-hand-mana { cursor: pointer; border-radius: 8px; padding: 1px 6px; }
    .mp-hand-mana:hover, .mp-hand-mana:focus-visible { background: rgba(255, 224, 138, .1); outline: none; }
    .mp-next { display: inline-flex; align-items: baseline; gap: 3px; padding: 1px 7px; border: 1px solid rgba(255, 224, 138, .35); border-radius: 999px; font-size: 12px; color: #e9dcb4; white-space: nowrap; }
    .mp-next b { color: #ffe08a; font-size: 14px; font-variant-numeric: tabular-nums; }
    .mp-next-k { opacity: .75; text-transform: uppercase; letter-spacing: .05em; font-size: 10px; }
    .mp-next i { font-style: normal; font-weight: 700; }
    .mp-nx-well { color: #7ff0e3; } .mp-nx-heart { color: #ffd34d; } .mp-nx-lost { color: #ff8a80; }
    .mp-forecast-pop { position: fixed; z-index: 9000; width: 300px; max-width: calc(100vw - 16px); padding: 12px 14px 10px; border-radius: 12px;
      background: linear-gradient(180deg, #2a2418, #17140d); border: 1px solid #a8862f; color: #efe4c4; font-size: 13px; box-shadow: 0 10px 30px rgba(0,0,0,.55); }
    .mp-forecast-pop[hidden] { display: none; }
    .mp-fc-close { position: absolute; top: 6px; right: 8px; background: none; border: 0; color: #e9dcb4; font-size: 18px; cursor: pointer; }
    .mp-fc-head { font-weight: 800; color: #ffe08a; font-size: 15px; margin-bottom: 4px; }
    .mp-fc-sec { margin: 8px 0 3px; font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: #c9b27a; border-bottom: 1px solid rgba(168,134,47,.35); padding-bottom: 2px; }
    .mp-fc-row { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; }
    .mp-fc-row b { font-variant-numeric: tabular-nums; }
    .mp-fc-row small { opacity: .7; font-size: 11px; }
    .mp-fc-dim { opacity: .55; }
    .mp-fc-bonus b { color: #7ff0e3; }
    .mp-fc-loss b { color: #ff8a80; }
    .mp-fc-total { margin-top: 4px; padding-top: 5px; border-top: 1px solid rgba(168,134,47,.5); font-weight: 800; font-size: 15px; }
    .mp-fc-total b { color: #ffe08a; }
    .mp-fc-note { margin-top: 6px; font-size: 11px; opacity: .7; line-height: 1.35; }
    .mp-mini { margin-left: 6px; vertical-align: middle; }
    .mp-mini .mp-pip { width: 8px; height: 9px; }
    .mp-mini .mp-pip::after { inset: 1.5px; }
    .mp-mini-count { margin-left: 3px; font-size: 0.9em; opacity: 0.85; font-variant-numeric: tabular-nums; }
    @keyframes mp-preview { from { filter: brightness(1); } to { filter: brightness(1.6); } }
    @keyframes mp-refill { from { transform: scale(0.2); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    @keyframes mp-unlock { 0% { filter: brightness(1); transform: scale(1); } 40% { filter: brightness(1.8); transform: scale(1.35); } 100% { filter: brightness(1); transform: scale(1); } }
    @media (prefers-reduced-motion: reduce) {
      .mp-pip, .mp-pip::after { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
}

mpInstallStyles();
if (window.state && typeof render === "function") mpRefresh();

window.CornManaPips = {
  version: "0.113.0",
  manaFor: mpManaFor,
  forecast: mpForecast,
  refresh: mpRefresh
};
