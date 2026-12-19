// v0.151 — changes from the 19 December 4-player playtest. Loaded last, so it wraps
// everything before it.
//
//   Taunted     Units an enemy Taunt forces are shown with a Taunted debuff. Cleanse and
//               Purge remove it (and every other debuff) for the rest of that turn; it
//               comes back next turn if the Taunt is still in range.
//   Seraphine   Grace: any healing on your Units gives them Shield, and healing past full
//               Health gives +1 Attack and +1 Health (once a turn per Unit).
//               Eclipse: 10 Mana, once a match: your healing Spells can target enemies and
//               deal double their healing as damage.
//   Holyfire    (Templar of the Dawn, Paladin) when this Unit is healed, it deals that much
//               damage to the weakest enemy within 2.
//   Skirmish    a Ranged Unit (not a Leader) that starts next to an enemy steps away for
//               0 AP, once a turn.
//   Zones       every seat's starting zone grows by a ring on round 6 and again on round 11.
//   Turn alert  a louder chime and a gold flash round the screen when your turn starts.
//   Fullscreen  a button in the bottom bar (or press F).
(function () {
  "use strict";
  if (typeof state === "undefined" || typeof render !== "function") return;
  const VERSION = "0.151.0";
  const NS = "http://www.w3.org/2000/svg";
  const turnKey = () => `${state?.turnNumber}:${state?.activePlayer}`;
  const leaderOf = (owner) => (state?.units || []).find((u) => u.alive && u.owner === owner && u.type === "Leader") || null;
  const living = () => (state?.units || []).filter((u) => u.alive);
  const kwText = (name, text) => {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = Object.assign({}, window.KEYWORD_DB[name] || {}, { text });
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  };

  // ---- rules text ----------------------------------------------------------------------
  kwText("Poison", "Poison (X): takes X damage at the start of each of its owner's turns. Poison from a Unit's attack lasts 3 of those turns; a Leader's Poison, and Poison from Spells with no duration, last until Cleansed or Purged. Poison doesn't stack: a second Poison keeps the higher damage and the longer duration.");
  kwText("SlayerHeal", "Slayer: Heal (X): heals 1 every time it deals combat damage, and X more when it kills.");
  kwText("SlayerAttack", "Slayer: Attack (X): +X Attack and +1 Health each time it kills.");
  kwText("Taunted", "Taunted: an enemy Taunt Unit is in range, so this Unit may only attack a Taunt Unit. Cleanse or Purge frees it for the rest of the turn.");
  kwText("Holyfire", "Holyfire: when this Unit is healed, it deals that much damage to the weakest enemy within 2.");
  kwText("Grace", "Grace (Seraphine): any healing on your Units gives them Shield; healing past full Health gives +1 Attack and +1 Health, once a turn per Unit.");
  kwText("Eclipse", "Eclipse (Seraphine, 10 Mana, once a match): your healing Spells can also target enemies, dealing double their healing as damage.");
  kwText("Skirmish", "Skirmish (every Ranged Unit except Leaders): once a turn, if it starts a step next to an enemy, that step costs 0 AP.");
  if (window.LEADER_DB?.humanum_seraphine) {
    const s = window.LEADER_DB.humanum_seraphine;
    s.keywords = Object.assign({}, s.keywords, { Grace: 1, Eclipse: 1 });
    delete s.keywords.Ranged;
    s.range = 1;
  }
  for (const id of ["humanum_templar", "humanum_paladin"]) {
    const c = window.CARD_DB?.[id];
    if (!c || c.keywords?.Holyfire) continue;
    c.keywords = Object.assign({}, c.keywords, { Holyfire: 1 });
    c.text = `${(c.text || "").trim()} Holyfire: when healed, deals that much damage to the weakest enemy within 2.`.trim();
  }

  // ---- Taunted as a debuff; Cleanse removes it -----------------------------------------
  const DEBUFFS = ["Poison", "Root", "Stun", "Silence", "Nullify", "CloakSuppressed", "Taunted"];
  if (typeof tauntPressure === "function") {
    const previousPressure = tauntPressure;
    tauntPressure = function (unit) {
      if (unit && unit.tauntFreeKey === turnKey()) return [];
      return previousPressure.apply(this, arguments);
    };
  }
  function markTaunted() {
    if (typeof tauntPressure !== "function") return;
    for (const u of living()) {
      const pressed = tauntPressure(u).length > 0;
      u.statuses = u.statuses || {};
      if (pressed && !u.statuses.Taunted) u.statuses.Taunted = { name: "Taunted", value: 1, duration: null };
      if (!pressed && u.statuses.Taunted) delete u.statuses.Taunted;
    }
  }
  if (typeof resolveSingleSpellEffect === "function") {
    const previousEffect = resolveSingleSpellEffect;
    resolveSingleSpellEffect = function (card, effect, target, source) {
      const kind = effect?.kind;
      // Eclipse: a heal aimed at an enemy hurts it for double.
      if (kind === "heal" && target && source && target.owner !== source.owner && eclipseOn(source.owner)) {
        const amount = 2 * Math.max(0, Number(effect.amount) || 0);
        log(`Eclipse turns ${card?.name || "the heal"} into ${amount} damage on ${target.name}.`);
        dealDamage(source, target, amount, `${card?.name || "Eclipse"} (Eclipse)`);
        cleanupDead();
        return;
      }
      const result = previousEffect.apply(this, arguments);
      if ((kind === "cleanse" || kind === "purge") && target) {
        const had = DEBUFFS.filter((n) => target.statuses?.[n]);
        for (const n of DEBUFFS) delete target.statuses?.[n];
        target.tauntFreeKey = turnKey();
        if (had.length) log(`${target.name} is freed of ${had.join(", ")} for this turn.`);
      }
      return result;
    };
  }

  // ---- Seraphine: Grace, Holyfire, Eclipse --------------------------------------------
  const graceOn = (owner) => { const l = leaderOf(owner); return !!l && (l.keywords?.Grace || l.cardId === "humanum_seraphine"); };
  const eclipseOn = (owner) => !!state?.players?.[owner]?.eclipse;
  if (typeof healUnit === "function") {
    const previousHeal = healUnit;
    let depth = 0;
    healUnit = function (unit, amount) {
      if (!unit) return previousHeal.apply(this, arguments);
      const before = unit.health;
      const missing = unit.maxHealth - unit.health;
      const result = previousHeal.apply(this, arguments);
      const healed = Math.max(0, unit.health - before);
      if (depth > 3 || !unit.alive) return result;
      depth += 1;
      try {
        if (graceOn(unit.owner) && Number(amount) > 0) {
          unit.keywords = unit.keywords || {};
          if (!unit.keywords.Shield) { unit.keywords.Shield = 1; log(`${unit.name} gains Shield from Seraphine's Grace.`); }
          if (Number(amount) > missing && unit.graceKey !== turnKey()) {
            unit.graceKey = turnKey();
            unit.attack += 1; unit.maxHealth += 1; unit.health += 1;
            log(`${unit.name} is overhealed: Grace gives +1 Attack and +1 Health (${unit.health}/${unit.maxHealth}).`);
          }
        }
        if (healed > 0 && unit.keywords?.Holyfire) {
          const foe = living().filter((e) => e.owner !== unit.owner && distance(e.pos, unit.pos) <= 2)
            .sort((a, b) => a.health - b.health || distance(a.pos, unit.pos) - distance(b.pos, unit.pos))[0];
          if (foe) {
            log(`${unit.name}'s Holyfire burns ${foe.name} for ${healed}.`);
            dealDamage(unit, foe, healed, `${unit.name}'s Holyfire`);
            cleanupDead();
          }
        }
      } finally { depth -= 1; }
      return result;
    };
  }
  const healSpell = (cardId) => {
    const c = window.CARD_DB?.[cardId];
    const effects = Array.isArray(c?.effects) ? c.effects : c?.effect ? [c.effect] : [];
    return c?.type === "Spell" && effects.some((e) => e?.kind === "heal");
  };
  if (typeof legalSpellTargets === "function") {
    const previousTargets = legalSpellTargets;
    legalSpellTargets = function (cardId, owner, source) {
      const list = previousTargets.apply(this, arguments) || [];
      if (!eclipseOn(owner) || !healSpell(cardId)) return list;
      const card = window.CARD_DB[cardId];
      const reach = Number(card.targetRange) || 2;
      const sources = source ? [source] : living().filter((u) => u.owner === owner);
      const extra = living().filter((e) => e.owner !== owner && !list.includes(e) && !e.keywords?.Cloak && sources.some((s) => distance(s.pos, e.pos) <= reach));
      return list.concat(extra);
    };
  }
  function castEclipse() {
    const owner = state.activePlayer;
    const p = state.players?.[owner];
    if (!p || !graceOn(owner) || p.eclipse || state.winner) return;
    if ((p.manaCurrent || 0) < 10) { if (typeof setMessage === "function") setMessage(`Eclipse needs 10 Mana; you have ${p.manaCurrent || 0}.`); return; }
    p.manaCurrent -= 10;
    p.eclipse = true;
    log(`${owner}'s Seraphine enters Eclipse: her healing Spells now strike enemies for double.`);
    try { window.CornSoundMotion?.play?.("zap"); } catch {}
    render();
  }
  function ensureEclipseButton() {
    const section = document.getElementById("turnActionsRailV074");
    const owner = state?.activePlayer;
    let btn = document.getElementById("eclipseBtn");
    const show = !!section && graceOn(owner) && !state.players?.[owner]?.eclipse && !state.winner;
    if (!show) { if (btn) btn.hidden = true; return; }
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "eclipseBtn";
      btn.type = "button";
      btn.className = "eclipse-btn";
      btn.addEventListener("click", castEclipse);
    }
    if (btn.parentNode !== section) section.appendChild(btn);
    btn.hidden = false;
    const mana = state.players[owner].manaCurrent || 0;
    btn.disabled = mana < 10;
    btn.textContent = `☾ Eclipse (10 Mana)${mana < 10 ? ` · you have ${mana}` : ""}`;
    btn.title = window.KEYWORD_DB?.Eclipse?.text || "";
  }

  // ---- Skirmish: Ranged Units step away for free ---------------------------------------
  const nextToEnemy = (unit) => living().some((e) => e.owner !== unit.owner && distance(e.pos, unit.pos) === 1);
  const skirmish = (unit, dest) => !!unit && !!dest && unit.type !== "Leader" && (unit.keywords?.Ranged || (unit.range || 1) >= 2)
    && unit.skirmishKey !== turnKey() && distance(unit.pos, dest) === 1 && nextToEnemy(unit);
  if (typeof movementCost === "function" && typeof moveUnit === "function") {
    const previousCost = movementCost;
    movementCost = function (unit, dest) {
      const cost = previousCost.apply(this, arguments);
      return Number.isFinite(cost) && cost > 0 && skirmish(unit, dest) ? 0 : cost;
    };
    const previousMove = moveUnit;
    moveUnit = function (unit, dest) {
      const free = skirmish(unit, dest) && Number.isFinite(previousCost(unit, dest)) && previousCost(unit, dest) > 0;
      const result = previousMove.apply(this, arguments);
      if (free && unit && sameHexSafe(unit.pos, dest)) {
        unit.skirmishKey = turnKey();
        log(`${unit.name} skirmishes back (0 AP).`);
      }
      return result;
    };
  }
  function sameHexSafe(a, b) { return !!a && !!b && a.q === b.q && a.r === b.r; }

  // ---- growing zones -------------------------------------------------------------------
  const GROW_EVERY = 5, GROW_MAX = 2;
  const growthLevel = () => Math.min(GROW_MAX, Math.floor(Math.max(0, (Number(state?.turnNumber) || 1) - 1) / GROW_EVERY));
  let zoneCache = { key: "", grown: {} };
  if (typeof isPlayerZone === "function") {
    const previousZone = isPlayerZone;
    const baseZone = (h, owner) => previousZone(h, owner);
    function grownSets() {
      const level = growthLevel();
      const seats = Object.keys(state?.players || {}).filter((s) => /^P[1-4]$/.test(s));
      const key = `${level}|${seats.join(",")}|${state?.seatCount || 2}`;
      if (zoneCache.key === key) return zoneCache.grown;
      const grown = {};
      if (level > 0 && typeof allCells === "function") {
        const cells = allCells();
        for (const seat of seats) {
          const base = cells.filter((h) => baseZone(h, seat));
          const set = new Set();
          for (const h of cells) {
            if (base.some((b) => b.q === h.q && b.r === h.r)) continue;
            if (seats.some((s) => s !== seat && baseZone(h, s))) continue;
            if (base.some((b) => distance(b, h) <= level)) set.add(`${h.q},${h.r}`);
          }
          grown[seat] = set;
        }
      }
      zoneCache = { key, grown };
      return grown;
    }
    isPlayerZone = function (h, owner) {
      if (previousZone.apply(this, arguments)) return true;
      if (!h || !owner || !state?.players) return false;
      return !!grownSets()[owner]?.has(`${h.q},${h.r}`);
    };
    window.CornZoneGrowth = {
      level: growthLevel,
      grown: (h, owner) => !!grownSets()[owner]?.has(`${h.q},${h.r}`),
      base: baseZone
    };
  }
  let lastGrowthLogged = -1;
  function announceGrowth() {
    const level = growthLevel();
    if (level > 0 && level !== lastGrowthLogged && state?.units?.length && !state.log?.some((l) => l.includes(`starting zones grow to ring ${level}`)))
      log(`Round ${state.turnNumber}: the starting zones grow to ring ${level} of ${GROW_MAX}.`);
    lastGrowthLogged = level;
  }
  function drawGrownZones() {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    group?.querySelector("#zgLayer")?.remove();
    if (!group || !window.CornZoneGrowth || growthLevel() === 0 || typeof allCells !== "function") return;
    const COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff" };
    const layer = document.createElementNS(NS, "g");
    layer.id = "zgLayer";
    layer.setAttribute("pointer-events", "none");
    const size = Math.hypot(axialToPixel({ q: 1, r: 0 }).x - axialToPixel({ q: 0, r: 0 }).x, 0) / Math.sqrt(3);
    for (const seat of Object.keys(state.players || {})) {
      for (const h of allCells()) {
        if (!window.CornZoneGrowth.grown(h, seat)) continue;
        const c = axialToPixel(h);
        const pts = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(c.x + size * 0.9 * Math.cos(a)).toFixed(1)},${(c.y + size * 0.9 * Math.sin(a)).toFixed(1)}`; }).join(" ");
        const p = document.createElementNS(NS, "polygon");
        p.setAttribute("points", pts);
        p.setAttribute("fill", COLORS[seat] || "#ccc");
        p.setAttribute("fill-opacity", "0.12");
        p.setAttribute("stroke", COLORS[seat] || "#ccc");
        p.setAttribute("stroke-width", "2");
        p.setAttribute("stroke-dasharray", "6 4");
        layer.appendChild(p);
      }
    }
    const hexes = group.querySelectorAll("polygon.hex");
    (hexes[hexes.length - 1] || group.lastChild)?.after?.(layer);
  }

  // ---- turn alert ----------------------------------------------------------------------
  window.CornTurnAlert = function (seat, mine) {
    if (!mine) return;
    try { const s = window.CornSoundMotion; s?.play?.("turnMine", 0, 1.4); s?.play?.("clink", 0.35, 1.2); } catch {}
    document.body.classList.remove("ta-flash");
    void document.body.offsetWidth;
    document.body.classList.add("ta-flash");
    clearTimeout(window.CornTurnAlert._t);
    window.CornTurnAlert._t = setTimeout(() => document.body.classList.remove("ta-flash"), 1800);
  };

  // ---- fullscreen ----------------------------------------------------------------------
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    } catch {}
  }
  function ensureFullscreenButton() {
    if (!document.documentElement.requestFullscreen) return;
    let btn = document.getElementById("fullscreenBtn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "fullscreenBtn";
      btn.type = "button";
      btn.addEventListener("click", toggleFullscreen);
    }
    // Sits beside the ⤓ Log button at the top of the left panel.
    const logBtn = document.querySelector(".bs-turn-line .bs-export");
    if (logBtn && btn.previousElementSibling !== logBtn) { btn.className = "bs-export"; logBtn.after(btn); }
    else if (!logBtn && !btn.parentNode) document.body.appendChild(btn);
    const on = !!document.fullscreenElement;
    btn.textContent = on ? "⤡" : "⤢";
    btn.title = on ? "Leave full screen (F or Esc)" : "Full screen (F)";
    btn.hidden = !state?.units?.length;
  }
  document.addEventListener("fullscreenchange", () => { ensureFullscreenButton(); try { render(); } catch {} });
  document.addEventListener("keydown", (event) => {
    if ((event.key === "f" || event.key === "F") && !event.metaKey && !event.ctrlKey && !event.altKey && !/input|textarea|select/i.test(event.target?.tagName || "")) toggleFullscreen();
  });

  // ---- styles --------------------------------------------------------------------------
  function installStyles() {
    if (document.getElementById("v0151Style")) return;
    const style = document.createElement("style");
    style.id = "v0151Style";
    style.textContent = `
      #fullscreenBtn { margin-left: 4px; }
      body > #fullscreenBtn { position: fixed; right: 12px; top: 8px; z-index: 115; }
      .eclipse-btn { display: block; width: calc(100% - 16px); margin: 8px 8px 4px; padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(190, 150, 255, .6);
        background: linear-gradient(180deg, rgba(60, 30, 100, .7), rgba(25, 10, 45, .85)); color: #eadcff; font: 700 12px system-ui, sans-serif; cursor: pointer; }
      .eclipse-btn:disabled { opacity: .55; cursor: not-allowed; }
      body::after { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 130; border-radius: 4px; box-shadow: inset 0 0 0 0 transparent; transition: box-shadow .4s ease; }
      body.lb-my-turn::after { box-shadow: inset 0 0 0 3px rgba(255, 215, 106, .55), inset 0 0 28px rgba(255, 200, 80, .25); }
      body.ta-flash::after { animation: taFlash 1.6s ease-out; }
      @keyframes taFlash { 0% { box-shadow: inset 0 0 0 10px rgba(255, 225, 120, .95), inset 0 0 90px rgba(255, 200, 80, .7); } 100% { box-shadow: inset 0 0 0 3px rgba(255, 215, 106, .55), inset 0 0 28px rgba(255, 200, 80, .25); } }
      @media (prefers-reduced-motion: reduce) { body.ta-flash::after { animation: none; } }
    `;
    document.head.appendChild(style);
  }

  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    try { markTaunted(); } catch (error) { console.warn("Taunted:", error); }
    const result = previousRenderBoard.apply(this, arguments);
    try { drawGrownZones(); } catch (error) { console.warn("Zone growth:", error); }
    return result;
  };
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { installStyles(); announceGrowth(); ensureEclipseButton(); ensureFullscreenButton(); } catch (error) { console.warn("v0.151:", error); }
    return result;
  };

  window.CornV0151 = { version: VERSION, castEclipse, growthLevel, skirmish, toggleFullscreen };
})();
