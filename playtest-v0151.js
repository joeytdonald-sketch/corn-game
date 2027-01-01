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
//               damage to an enemy within 2 that its player chooses.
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
  kwText("Taunted", "Taunted: an enemy Taunt Unit is in range, so this Unit may only attack a Taunt Unit (it can still move and use abilities). Cleanse or Purge frees it for the rest of the turn.");
  kwText("Holyfire", "Holyfire: when this Unit is healed, it deals that much damage to an enemy within 2 that you choose.");
  kwText("Grace", "Grace (Seraphine): any healing on your Units gives them Shield; healing past full Health gives +1 Attack and +1 Health, once a turn and twice a match at most per Unit.");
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
    c.text = `${(c.text || "").trim()} Holyfire: when healed, deals that much damage to an enemy within 2 that you choose.`.trim();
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
      if (kind === "heal" && target && source && isFoe(target.owner, source.owner) && eclipseOn(source.owner)) {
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
  const GRACE_MOST = 2; // v0.195: a Unit grows this many times at most; Shield and Holyfire have no limit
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
          if (!unit.keywords.Shield) { unit.keywords.Shield = 1; window.CornBuffs?.note(unit, "Seraphine's Grace", { text: "Shield" }); log(`${unit.name} gains Shield from Seraphine's Grace.`); }
          if (Number(amount) > missing && unit.graceKey !== turnKey() && (unit.graceCount || 0) < GRACE_MOST) {
            unit.graceKey = turnKey(); unit.graceCount = (unit.graceCount || 0) + 1;
            unit.attack += 1; unit.maxHealth += 1; unit.health += 1;
            window.CornBuffs?.note(unit, "Seraphine's Grace", { attack: 1, health: 1 });
            log(`${unit.name} is overhealed: Grace gives +1 Attack and +1 Health (${unit.health}/${unit.maxHealth}; ${unit.graceCount} of ${GRACE_MOST}).`);
          }
        }
        // v0.180.5: under Grace, healing past full Health counts as healing, so it fires Holyfire too
        // (playtest: a full-Health Paladin's Slayer heal was overhealed by Grace but burned nothing).
        const holy = graceOn(unit.owner) && Number(amount) > 0 ? Math.max(healed, Number(amount)) : healed;
        if (holy > 0 && unit.keywords?.Holyfire) triggerHolyfire(unit, holy);
      } finally { depth -= 1; }
      return result;
    };
  }
  // Holyfire: the player picks the enemy. With one enemy in reach there is nothing to pick.
  // A bot's Unit, or one healed outside its owner's turn, burns the weakest enemy.
  const holyTargets = (unit) => living().filter((e) => isFoe(e.owner, unit.owner) && distance(e.pos, unit.pos) <= 2 && !e.keywords?.Cloak);
  const holyQueue = () => (Array.isArray(state.holyfireQueue) ? state.holyfireQueue : (state.holyfireQueue = []));
  const isBotSeat = (seat) => { try { return typeof v058BotEnabled === "function" && v058BotEnabled() && v058BotSeats().includes(seat); } catch { return false; } };
  function burn(unit, foe, amount, auto) {
    log(`${unit.name}'s Holyfire burns ${foe.name} for ${amount}${auto ? "" : " (chosen)"}.`);
    dealDamage(unit, foe, amount, `${unit.name}'s Holyfire`);
    cleanupDead();
  }
  function triggerHolyfire(unit, amount) {
    const targets = holyTargets(unit);
    if (!targets.length) return;
    if (targets.length === 1 || unit.owner !== state.activePlayer || isBotSeat(unit.owner)) {
      const foe = targets.sort((a, b) => a.health - b.health || distance(a.pos, unit.pos) - distance(b.pos, unit.pos))[0];
      return burn(unit, foe, amount, true);
    }
    holyQueue().push({ unitId: unit.id, amount });
    log(`${unit.name}'s Holyfire is ready: ${unit.owner}, choose an enemy within 2 to burn for ${amount}.`);
  }
  // The first pending Holyfire whose Unit and targets still exist (stale ones are dropped).
  function pendingHoly() {
    const q = holyQueue();
    while (q.length) {
      const unit = (state.units || []).find((u) => u.id === q[0].unitId && u.alive);
      if (unit && unit.owner === state.activePlayer && holyTargets(unit).length && !state.winner) return { entry: q[0], unit, targets: holyTargets(unit) };
      q.shift();
    }
    return null;
  }
  function resolveHoly(foeId) {
    const p = pendingHoly();
    if (!p) return false;
    const foe = p.targets.find((t) => t.id === foeId);
    if (!foe) return false;
    holyQueue().shift();
    burn(p.unit, foe, p.entry.amount, false);
    return true;
  }
  function skipHoly() {
    const p = pendingHoly();
    if (!p) return;
    holyQueue().shift();
    log(`${p.unit.name}'s Holyfire is not used.`);
    render();
  }
  const holyHint = (p) => `Holyfire: click a highlighted enemy within 2 of ${p.unit.name} to burn it for ${p.entry.amount}, or press Skip.`;
  if (typeof selectUnit === "function") {
    const previousSelect = selectUnit;
    selectUnit = function (id) {
      const p = pendingHoly();
      if (!p) return previousSelect.apply(this, arguments);
      if (resolveHoly(id)) { render(); return; }
      if (typeof setMessage === "function") setMessage(holyHint(p));
    };
  }
  if (typeof onHexClick === "function") {
    const previousHex = onHexClick;
    onHexClick = function (h) {
      const p = pendingHoly();
      if (!p) return previousHex.apply(this, arguments);
      const foe = p.targets.find((t) => t.pos.q === h?.q && t.pos.r === h?.r);
      if (foe && resolveHoly(foe.id)) { render(); return; }
      if (typeof setMessage === "function") setMessage(holyHint(p));
    };
  }
  if (typeof endTurn === "function") {
    const previousEnd = endTurn;
    endTurn = function () {
      const p = pendingHoly();
      if (p) { if (typeof setMessage === "function") setMessage(holyHint(p)); render(); return; }
      return previousEnd.apply(this, arguments);
    };
  }
  function drawHolyPrompt() {
    const p = pendingHoly();
    let bar = document.getElementById("holyfireBar");
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    group?.querySelector("#holyfireRings")?.remove();
    if (!p) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "holyfireBar";
      bar.innerHTML = '<span class="hf-text"></span><button type="button" class="hf-skip">Skip</button>';
      bar.querySelector(".hf-skip").addEventListener("click", skipHoly);
      document.body.appendChild(bar);
    }
    bar.hidden = false;
    bar.querySelector(".hf-text").textContent = `✦ ${holyHint(p)}`;
    if (!group) return;
    const layer = document.createElementNS(NS, "g");
    layer.id = "holyfireRings";
    layer.setAttribute("pointer-events", "none");
    const size = Math.abs(axialToPixel({ q: 1, r: 0 }).x - axialToPixel({ q: 0, r: 0 }).x) / Math.sqrt(3);
    for (const t of p.targets) {
      const c = axialToPixel(t.pos);
      const ring = document.createElementNS(NS, "circle");
      ring.setAttribute("cx", c.x); ring.setAttribute("cy", c.y); ring.setAttribute("r", (size * 0.92).toFixed(1));
      ring.setAttribute("class", "hf-ring");
      layer.appendChild(ring);
    }
    const src = axialToPixel(p.unit.pos);
    const halo = document.createElementNS(NS, "circle");
    halo.setAttribute("cx", src.x); halo.setAttribute("cy", src.y); halo.setAttribute("r", (size * 0.7).toFixed(1));
    halo.setAttribute("class", "hf-source");
    layer.appendChild(halo);
    group.appendChild(layer);
    // Token layers are drawn after this: lift the rings above them once they are in.
    requestAnimationFrame(() => { if (layer.isConnected) layer.parentNode.appendChild(layer); });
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
      const extra = living().filter((e) => isFoe(e.owner, owner) && !list.includes(e) && !e.keywords?.Cloak && sources.some((s) => distance(s.pos, e.pos) <= reach));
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
  const nextToEnemy = (unit) => living().some((e) => isFoe(e.owner, unit.owner) && distance(e.pos, unit.pos) === 1);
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
      const seats = Object.keys(state?.players || {}).filter((s) => /^P[1-6]$/.test(s));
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
    const COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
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
  // v0.217.1: on an iPad, Safari's own full screen puts a close button over the top left corner, and
  // reads quick taps across the board as typing on a fake keyboard: it stops the game with a warning,
  // and a page can't turn that off. So there the button explains the Home Screen icon first, which
  // fills the screen without either. Opened from that icon, the game needs no full screen button.
  const onIPad = () => /iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const canFullscreen = () => navigator.standalone !== true && (onIPad() || !!document.documentElement.requestFullscreen);
  function goFullscreen() {
    try { document.documentElement.requestFullscreen?.({ navigationUI: "hide" })?.catch?.(() => {}); } catch {}
  }
  function toggleFullscreen() {
    if (!canFullscreen()) return;
    if (document.fullscreenElement) { try { document.exitFullscreen?.(); } catch {} } else if (onIPad()) showIPadHelp();
    else goFullscreen();
  }
  // Shares the Settings dialog's look and id. It also works off-turn online (multiplayer-client.js) and while watching.
  function showIPadHelp() {
    document.getElementById("stDialog")?.remove();
    const el = document.createElement("div");
    el.id = "stDialog";
    el.className = "ipad-full";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Full screen on iPad");
    const share = `<svg viewBox="0 0 20 24" width="15" height="18" aria-hidden="true"><path d="M6 9H3v12h14V9h-3M10 15V2M6 6l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    el.innerHTML = `<div class="st-card"><div class="st-pane">
      <h3>Full screen on iPad</h3>
      <p>Open the game from your Home Screen and it fills the whole screen:</p>
      <ol><li>Tap <b>Share</b> ${share} in the browser's toolbar.</li><li>Choose <b>Add to Home Screen</b> (it may be under More).</li><li>Open <b>Corn Game</b> from its new icon.</li></ol>
      <p>It keeps its own save there. To take your decks, packs and runs along, copy your save here, then bring it in there (Settings, Move your save).</p>
      ${document.documentElement.requestFullscreen ? "<p>The browser's own full screen also works, but it puts a close button over the corner, and quick taps can bring up a warning about typing.</p>" : ""}
      <div class="st-row"><button type="button" data-ipad="close">Got it</button><button type="button" data-ipad="save">Copy my save</button>${document.documentElement.requestFullscreen ? '<button type="button" data-ipad="go">Use the browser\'s full screen</button>' : ""}</div>
    </div></div>`;
    el.addEventListener("click", (event) => {
      const go = event.target.closest?.('[data-ipad="go"]');
      if (go) goFullscreen();
      if (event.target.closest?.('[data-ipad="save"]')) { window.CornSaveMove?.show(); return; } // takes this dialog's place
      if (go || event.target === el || event.target.closest?.('[data-ipad="close"]')) el.remove();
    });
    el.addEventListener("keydown", (event) => { if (event.key === "Escape") el.remove(); });
    document.body.appendChild(el);
    el.querySelector("button").focus({ preventScroll: true });
  }
  function ensureFullscreenButton() {
    if (!canFullscreen()) return;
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
  document.addEventListener("fullscreenchange", () => {
    document.documentElement.classList.toggle("cg-ipad-full", !!document.fullscreenElement && onIPad());
    ensureFullscreenButton();
    try { render(); } catch {}
  });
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
      #bfSide .bs-turn #fullscreenBtn { font: 700 16px/1 system-ui, sans-serif !important; }
      /* Safari's close button sits here in its full screen: the side panel starts below it. */
      html.cg-ipad-full body.bf-wide #bfSide { padding-top: max(100px, env(fullscreen-inset-top, 0px)); }
      html.cg-ipad-full body.bf-wide.bf-tall { --bf-top-h: clamp(272px, calc(100dvh - var(--bf-hand-h) - 77vw), 360px); }
      html.cg-ipad-full body.bf-wide.bf-tall #bfSide { padding-top: max(62px, env(fullscreen-inset-top, 0px)); }
      #stDialog.ipad-full .st-card { width: min(460px, 96vw); font-size: 15px; }
      #stDialog.ipad-full ol { margin: 10px 0; padding-left: 22px; }
      #stDialog.ipad-full li { margin: 7px 0; }
      #stDialog.ipad-full li svg { vertical-align: -3px; }
      #stDialog.ipad-full .st-row { margin-top: 16px; }
      #stDialog.ipad-full .st-row button { padding: 11px 16px; }
      #holyfireBar { position: fixed; left: 50%; top: 12px; transform: translateX(-50%); z-index: 140; display: flex; gap: 10px; align-items: center; padding: 8px 14px;
        border-radius: 10px; border: 1px solid rgba(255, 215, 120, .8); background: rgba(40, 24, 4, .94); color: #ffe7a8; font: 700 13px system-ui, sans-serif; box-shadow: 0 4px 18px rgba(0,0,0,.6); }
      #holyfireBar[hidden] { display: none; }
      #holyfireBar .hf-skip { padding: 4px 12px; border-radius: 7px; border: 1px solid rgba(255, 215, 120, .6); background: rgba(90, 60, 10, .9); color: #fff3cf; font-weight: 700; cursor: pointer; }
      .hf-ring { fill: none; stroke: #ffd166; stroke-width: 4; stroke-dasharray: 8 4; animation: hfPulse 1s ease-in-out infinite alternate; }
      .hf-source { fill: none; stroke: #fff1b8; stroke-width: 2.5; }
      @keyframes hfPulse { from { stroke-opacity: .55; } to { stroke-opacity: 1; } }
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
    try { drawHolyPrompt(); } catch (error) { console.warn("Holyfire:", error); }
    return result;
  };
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { installStyles(); announceGrowth(); ensureEclipseButton(); ensureFullscreenButton(); } catch (error) { console.warn("v0.151:", error); }
    return result;
  };

  window.CornV0151 = { version: VERSION, castEclipse, growthLevel, skirmish, toggleFullscreen, canFullscreen };
})();
