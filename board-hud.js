// v0.118 Phase 2 — information where you're looking.
//
// In the board-first layout (body.bf-wide, see layout-board-first.js):
//   - the two 236x232 unit panels and the corner Combat Forecast are hidden;
//   - hovering (or tapping) a unit shows a compact card beside it, and when
//     you have a unit selected and hover an enemy, the card adds the combat
//     forecast for that exact attack (damage, kill, retaliation, Thorns);
//   - the End Turn / Card Ability dock moves to the bottom-right corner, above
//     the resting hand strip.
// The card never takes pointer events, so it can't block a click on the board.
(function () {
  "use strict";

  const VERSION = "0.118.0";
  const GAP = 14;

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    if (typeof escapeHtml === "function") return escapeHtml(String(value ?? ""));
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function wide() {
    return document.body.classList.contains("bf-wide");
  }

  function installStyles() {
    if (byId("bhStyles")) return;
    const style = document.createElement("style");
    style.id = "bhStyles";
    style.textContent = `
      html body.bf-wide #cg80FriendlyInfo#cg80FriendlyInfo,
      html body.bf-wide #cg80EnemyInfo#cg80EnemyInfo,
      html body.bf-wide #cg80CombatInfo#cg80CombatInfo { display: none !important; }

      /* End Turn dock: bottom-right, in a row, above the hand strip. */
      html body.bf-wide #boardActionDockV084#boardActionDockV084 {
        left: auto !important; top: auto !important; right: 14px !important;
        bottom: calc(var(--bf-hand-peek, 92px) + 14px) !important; width: auto !important; height: auto !important;
        display: flex !important; flex-direction: row-reverse !important; align-items: center !important; gap: 8px !important;
        padding: 8px !important; z-index: 60 !important;
      }
      html body.bf-wide #boardActionDockV084 #cardAbilityHintV084 { display: none !important; }
      html body.bf-wide #boardActionDockV084 #boardEndTurnV072 {
        min-width: 150px !important; height: 46px !important; font-size: 15px !important; margin: 0 !important;
      }
      html body.bf-wide #boardActionDockV084 #cardAbilityBtnV084 { height: 46px !important; margin: 0 !important; }
      html body.bf-wide #boardActionDockV084 #cardAbilityBtnV084:disabled { display: none !important; }
      /* v0.186.13: on narrow screens too: a greyed-out "Card Ability" was squeezed to "CARD AB..." beside End Turn */
      html body #boardActionDockV084 #cardAbilityBtnV084:disabled { display: none !important; }

      #bhUnitCard {
        position: fixed; z-index: 140; width: 252px; pointer-events: none; display: none;
        background: linear-gradient(180deg, rgba(30, 24, 14, .97), rgba(14, 11, 7, .97));
        border: 1px solid rgba(240, 209, 130, .5); border-radius: 10px; color: #efe3c2;
        box-shadow: 0 12px 30px rgba(0, 0, 0, .6); font: 12px/1.35 system-ui, sans-serif; overflow: hidden;
      }
      #bhUnitCard.on { display: block; }
      #bhUnitCard .bh-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px 6px; border-bottom: 1px solid rgba(240, 209, 130, .18); }
      #bhUnitCard .bh-seat { flex: 0 0 auto; font-weight: 800; font-size: 11px; padding: 2px 6px; border-radius: 5px; background: #555; color: #fff; }
      #bhUnitCard .bh-seat.P1 { background: #3d6fb8; } #bhUnitCard .bh-seat.P2 { background: #b8453d; }
      #bhUnitCard .bh-seat.P3 { background: #3f8f4e; } #bhUnitCard .bh-seat.P4 { background: #8a5bb5; } #bhUnitCard .bh-seat.P5 { background: #b8702c; } #bhUnitCard .bh-seat.P6 { background: #2a8f98; }
      #bhUnitCard .bh-name { font-weight: 800; font-size: 13px; color: #f6e7b8; line-height: 1.15; }
      #bhUnitCard .bh-sub { font-size: 10.5px; color: #bfae86; text-transform: uppercase; letter-spacing: .04em; }
      #bhUnitCard .bh-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 7px 10px; }
      #bhUnitCard .bh-stat { text-align: center; background: rgba(255, 255, 255, .05); border-radius: 6px; padding: 3px 0; }
      #bhUnitCard .bh-stat b { display: block; font-size: 14px; color: #fff3cf; }
      #bhUnitCard .bh-stat span { font-size: 9.5px; color: #bfae86; text-transform: uppercase; }
      #bhUnitCard .bh-stat.hurt b { color: #ff9c8a; }
      #bhUnitCard .bh-chips { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 10px 7px; }
      #bhUnitCard .bh-chip { font-size: 10.5px; padding: 1px 6px; border-radius: 9px; background: rgba(240, 209, 130, .14); border: 1px solid rgba(240, 209, 130, .25); }
      #bhUnitCard .bh-chip.status { background: rgba(200, 90, 70, .2); border-color: rgba(230, 120, 100, .45); }
      #bhUnitCard .bh-chip.cover { background: rgba(70, 160, 90, .25); border-color: rgba(110, 210, 130, .55); }
      #bhUnitCard .bh-chip.cover.sand { background: rgba(200, 150, 70, .25); border-color: rgba(232, 184, 92, .6); }
      #bhUnitCard .bh-chip.mirage { background: rgba(60, 170, 170, .25); border-color: rgba(127, 230, 224, .6); }
      #bhUnitCard .bh-chip.buff { background: rgba(50, 150, 80, .28); border-color: rgba(111, 224, 138, .6); }
      #bhUnitCard .bh-text { padding: 0 10px 8px; color: #d8caa6; font-size: 11px;
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      #bhUnitCard .bh-fc { padding: 8px 10px; border-top: 1px solid rgba(240, 209, 130, .25); background: rgba(0, 0, 0, .28); }
      #bhUnitCard .bh-fc-title { font-weight: 800; font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: #f0d182; margin-bottom: 4px; }
      #bhUnitCard .bh-fc-row { display: flex; justify-content: space-between; gap: 8px; }
      #bhUnitCard .bh-fc-row b { color: #fff3cf; }
      #bhUnitCard .bh-fc-row .kill { color: #ffb070; }
      #bhUnitCard .bh-fc-row .dies { color: #ff8a7a; }
      #bhUnitCard .bh-fc-note { margin-top: 4px; font-size: 10.5px; color: #bfae86; }
      #bhUnitCard .bh-fc.blocked .bh-fc-title { color: #d0a090; }
    `;
    document.head.appendChild(style);
  }

  function ensureCard() {
    let card = byId("bhUnitCard");
    if (!card) {
      card = document.createElement("div");
      card.id = "bhUnitCard";
      card.setAttribute("role", "tooltip");
    }
    // The layout shell is its own stacking context (fixed, z-index 100), so the card lives inside it.
    const host = byId("cg77Shell") || document.body;
    if (card.parentNode !== host) host.appendChild(card);
    return card;
  }

  function viewerSeat() {
    const assigned = window.CornOnline?.session?.assignedPlayer;
    return assigned || state?.activePlayer || "P1";
  }

  function unitById(id) {
    return (state?.units || []).find((u) => u.id === id && u.alive) || null;
  }

  function cardFor(unit) {
    if (!unit?.cardId) return null;
    return (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
  }

  function keywordsOf(unit) {
    try { if (typeof v080Keywords === "function") return v080Keywords(unit); } catch {}
    return Object.entries(unit?.keywords || {}).filter(([, v]) => !!v).map(([k, v]) => `${(window.cornKeywordName || String)(k)}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}`);
  }

  function statusesOf(unit) {
    try { if (typeof v080Statuses === "function") return v080Statuses(unit); } catch {}
    return Object.entries(unit?.statuses || {}).filter(([, v]) => !!v).map(([k, v]) => `${k}${typeof v === "number" ? ` (${v})` : ""}`);
  }

  function forecastHtml(attacker, target) {
    if (!attacker || !target || attacker.id === target.id || attacker.owner === target.owner) return "";
    if (attacker.owner !== state.activePlayer) return "";
    const legal = (typeof legalCache !== "undefined" && Array.isArray(legalCache?.attacks)) ? legalCache.attacks : [];
    const inRange = legal.some((t) => t && t.id === target.id);
    if (!inRange) {
      let why = "Not attackable from where it stands.";
      if (window.CornForestCover?.inForestCover?.(target) && distance(attacker.pos, target.pos) > 1) why = window.CornForestCover.coverText(target).why;
      else if (attacker.remainingAP < 1) why = `${attacker.name} has no AP left.`;
      else if (attacker.attacksMade >= 1) why = `${attacker.name} has already attacked this turn.`;
      else if (distance(attacker.pos, target.pos) > attacker.range) why = `Out of range (${distance(attacker.pos, target.pos)} > ${attacker.range}).`;
      return `<div class="bh-fc blocked"><div class="bh-fc-title">${esc(attacker.name)} can't attack</div><div class="bh-fc-note">${esc(why)}</div></div>`;
    }
    let f = null;
    try { f = typeof v065CombatForecast === "function" ? v065CombatForecast(attacker, target) : null; } catch {}
    if (!f) return "";
    const after = Math.max(0, target.health - (f.worn ? f.worn.share : f.damage) + (f.targetHeals || 0));
    const selfAfter = Math.max(0, attacker.health - (f.wornBack ? f.wornBack.share : f.attackerDamageTaken) + (f.attackerHeals || 0));
    const raw = typeof attackValue === "function" ? attackValue(attacker) : attacker.attack;
    let reduction = 0;
    try { reduction = (shieldReductionDetail(target, attacker)?.amount || 0) + armourReduction(target, attacker); } catch {}
    const floored = raw > 0 && raw - reduction < Math.ceil(raw / 2);
    const rows = [
      `<div class="bh-fc-row"><span>Deals</span><b>${f.damage}${floored ? " (half gets through)" : ""}</b></div>`,
      `<div class="bh-fc-row"><span>${esc(target.name)}</span><b class="${f.targetDies ? "kill" : ""}">${f.targetDies ? "Destroyed" : `${target.health} → ${after}${f.targetHeals ? " (grows a Head)" : ""}`}</b></div>`
    ];
    if (f.attackerDamageTaken > 0) {
      const parts = [];
      if (f.retaliation) parts.push(`retaliation ${f.retaliation}`);
      if (f.thorns) parts.push(`Thorns ${f.thorns}`);
      rows.push(`<div class="bh-fc-row"><span>You take ${parts.join(" + ")}</span><b class="${f.attackerDies ? "dies" : ""}">${f.attackerDies ? "Dies" : `${attacker.health} → ${selfAfter}${f.attackerHeals ? " (grows a Head)" : ""}`}</b></div>`);
    } else {
      rows.push(`<div class="bh-fc-row"><span>You take</span><b>0</b></div>`);
    }
    return `<div class="bh-fc"><div class="bh-fc-title">Attack with ${esc(attacker.name)}</div>${rows.join("")}</div>`;
  }

  function cardHtml(unit) {
    const card = cardFor(unit) || {};
    const atk = typeof attackValue === "function" ? attackValue(unit) : unit.attack;
    const viewer = viewerSeat();
    // v0.180.4: a co-op or 2 v 2 teammate's Unit is an Ally, not an Enemy.
    const relation = unit.owner === viewer ? "Yours"
      : (typeof isFoe === "function" && !isFoe(unit.owner, viewer)) ? "Ally" : "Enemy";
    const hurt = unit.health < unit.maxHealth ? " hurt" : "";
    const kws = keywordsOf(unit);
    const sts = statusesOf(unit);
    const chips = [];
    if (window.CornForestCover?.inForestCover?.(unit)) chips.push(`<span class="bh-chip cover${window.CornForestCover.coverText(unit).sand ? " sand" : ""}">${esc(window.CornForestCover.coverText(unit).chip)}</span>`);
    // v0.199.1: buffs that end by themselves, and whether its Mirage is still up.
    const mirage = window.CornDuneborn?.mirageOf?.(unit);
    if (mirage?.veil) chips.push(`<span class="bh-chip mirage" title="${esc(mirage.text)}">${esc(mirage.from)}: ignores a hit</span>`);
    if (mirage?.own && !mirage.ready) chips.push(`<span class="bh-chip" title="${esc(mirage.text)}">Mirage used</span>`);
    const surge = (Number(unit.surgeV194) || 0) + (Number(unit.frenzyV161) || 0);
    if (surge) chips.push(`<span class="bh-chip buff">+${surge} Attack this turn</span>`);
    kws.forEach((k) => chips.push(`<span class="bh-chip">${esc(k)}</span>`));
    sts.forEach((s) => chips.push(`<span class="bh-chip status">${esc(s)}</span>`));
    const text = card.text ? `<div class="bh-text">${esc(card.text)}</div>` : "";
    const selected = typeof selectedUnit === "function" ? selectedUnit() : null;
    return `
      <div class="bh-head">
        <span class="bh-seat ${esc(unit.owner)}">${esc(unit.owner)}</span>
        <div><div class="bh-name">${esc(unit.name)}</div><div class="bh-sub">${esc(relation)} · ${esc(unit.type || card.type || "Unit")}</div></div>
      </div>
      <div class="bh-stats">
        <div class="bh-stat${hurt}"><b>${Math.max(0, unit.health)}/${unit.maxHealth}</b><span>Health</span></div>
        <div class="bh-stat"><b>${atk}</b><span>Attack</span></div>
        <div class="bh-stat"><b>${unit.range || 1}</b><span>Range</span></div>
        <div class="bh-stat"><b>${unit.remainingAP}/${unit.move}</b><span>AP</span></div>
      </div>
      ${chips.length ? `<div class="bh-chips">${chips.join("")}</div>` : ""}
      ${text}
      ${selected ? forecastHtml(selected, unit) : ""}`;
  }

  let hoverId = null;
  let hideTimer = null;

  function place(card, token) {
    const t = token.getBoundingClientRect();
    const board = byId("boardSvg")?.getBoundingClientRect();
    const minTop = (board?.top ?? 0) + 6;
    const maxBottom = (board?.bottom ?? window.innerHeight) - 6;
    const centreX = board ? board.left + board.width / 2 : window.innerWidth / 2;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    let left = (t.left + t.width / 2 < centreX) ? t.right + GAP : t.left - GAP - w;
    left = Math.max(6, Math.min(window.innerWidth - w - 6, left));
    let top = t.top + t.height / 2 - h / 2;
    top = Math.max(minTop, Math.min(maxBottom - h, top));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  }

  function show(token) {
    if (!wide()) return hide();
    const unit = unitById(token?.dataset?.v067UnitId);
    if (!unit) return hide();
    window.clearTimeout(hideTimer);
    hoverId = unit.id;
    const card = ensureCard();
    card.innerHTML = cardHtml(unit);
    card.classList.add("on");
    place(card, token);
  }

  function hide() {
    hoverId = null;
    byId("bhUnitCard")?.classList.remove("on");
  }

  function tokenFor(id) {
    if (!id) return null;
    return [...document.querySelectorAll("#boardSvg g.unit-token")].find((g) => g.dataset.v067UnitId === id) || null;
  }

  function bind() {
    // Delegated on the document so it survives the board being redrawn.
    document.addEventListener("mouseover", (event) => {
      const token = event.target?.closest?.("#boardSvg g.unit-token");
      if (token) show(token);
    });
    document.addEventListener("mouseout", (event) => {
      const token = event.target?.closest?.("#boardSvg g.unit-token");
      if (!token) return;
      const to = event.relatedTarget?.closest?.("#boardSvg g.unit-token");
      if (to === token) return;
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hide, 60);
    });
    window.addEventListener("resize", hide);
    document.addEventListener("scroll", hide, true);
  }

  function wrapRender() {
    if (typeof render !== "function" || render.__bhWrapped) return;
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      // Selection or AP may have changed: refresh the card in place, or drop it if the unit is gone.
      if (hoverId) {
        const token = tokenFor(hoverId);
        if (token && token.matches(":hover")) show(token);
        else hide();
      }
      return result;
    };
    render.__bhWrapped = true;
  }

  installStyles();
  ensureCard();
  bind();
  wrapRender();
  window.CornBoardHud = { version: VERSION, show, hide, forecastHtml, cardHtml };
})();
