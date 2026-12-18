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
    host.addEventListener("click", event => event.preventDefault());
    parent.appendChild(host);
  }
  return host;
}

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
  host.title = mpLabel(seat, mana);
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
  refresh: mpRefresh
};
