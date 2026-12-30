// v0.200.0 Yusef's Sun-Glass is a choice (user, after a live game: "a lot of the glass he makes is near the start as he
// moves and he puts himself at risk pushing up to spread glass"; "yusef should get to choose where to place the glass").
//
// Once each turn, for no AP, one of:
//   an enemy within 3 of Yusef        its tile turns to Glass and it is Fused
//   an empty tile within 3, or any    a hidden Glass Trap (it turns to Sand first)
//   empty Sand, however far away
// v0.202.1: Fusing needs him within 3 (user: "we do not want to encourage playing from the player zone"). In v0.200 an enemy
// on Sand could be Fused from anywhere: 21 times a game in trials, and his traps hardly mattered.
// People see what will happen and say yes before anything does. Bots, which used to get it at the start of their turn,
// choose by themselves: an enemy worth Fusing at the start of the turn, else a trap at the end, in somebody's way.
(function () {
  "use strict";

  const VERSION = "0.213.0";
  const D = window.CornDuneborn;
  if (!D?.leaderGlass || typeof onHexClick !== "function") return;
  const { tuning, isSand, isGlass } = D;
  const G = D.leaderGlass; // { canBeSand, makeSand, fuseUnder, placeTrap, trapsOf, glassAt }
  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  const guard = (what, fn) => { try { return fn(); } catch (error) { console.warn(`Sun-Glass ${what}:`, error); return undefined; } };
  const holder = (u) => !!u?.alive && !!u.keywords?.SunGlass;
  const holderOf = (seat) => (state?.units || []).find((u) => holder(u) && u.owner === seat) || null;
  const unitAt = (h) => state.units.find((u) => u.alive && sameHex(u.pos, h)) || null;
  const botSeats = () => (typeof v058BotSeats === "function" ? v058BotSeats() : []);
  const people = () => !window.CORN_TRIAL_RUN && !(typeof v058IsBotTurn === "function" && v058IsBotTurn());

  // ---- the rule ---------------------------------------------------------------------------------------------------------
  // What choosing this tile would do: { fuse: unit }, { trap: true }, or null when it can't be chosen.
  function choiceAt(unit, h) {
    if (!isPlayableCell(h) || (distance(unit.pos, h) > tuning.sunGlassReach && !isSand(h))) return null;
    const on = unitAt(h);
    if (on) return isFoe(on.owner, unit.owner) && (isSand(h) || G.canBeSand(h)) && distance(unit.pos, h) <= tuning.sunGlassReach ? { fuse: on } : null;
    let zone = true;
    try { zone = !isMainBoard(h); } catch {}
    if (zone || (!isSand(h) && terrainAt(h) === Terrain.MOUNTAIN) || !(isSand(h) || G.canBeSand(h))) return null; // no traps in anybody's zone
    if (isGlass(h) || G.glassAt(h)?.trap && G.glassAt(h).by === unit.owner) return null; // already Glass, or his own trap
    return { trap: true };
  }
  function whyNot(unit, h) {
    const on = isPlayableCell(h) ? unitAt(h) : null;
    if (on && !isFoe(on.owner, unit.owner)) return "Your own Unit stands there. Choose an enemy or an empty tile.";
    if (on && distance(unit.pos, h) > tuning.sunGlassReach) return `Too far: he can only Fuse an enemy within ${tuning.sunGlassReach}.`;
    if (isGlass(h)) return "That tile is Glass already.";
    if (G.glassAt(h)?.trap && G.glassAt(h).by === unit.owner) return "You already have a Glass Trap there.";
    if (distance(unit.pos, h) > tuning.sunGlassReach && !isSand(h)) return `Too far: only Sand can be chosen more than ${tuning.sunGlassReach} tiles away.`;
    if (terrainAt(h) === Terrain.MOUNTAIN) return "Not on a Mountain.";
    return "Not in a starting zone.";
  }
  const choices = (unit) => allCells().filter((h) => choiceAt(unit, h));
  function blocker(unit) {
    if (!holder(unit) || unit.owner !== state.activePlayer) return "no";
    if (state.winner) return "The match is over.";
    if (isSilenced(unit)) return `${unit.name} is Silenced and can't use Sun-Glass.`;
    if (unit.sunGlassV200 === turnNow()) return "Sun-Glass has already been used this turn.";
    if (!choices(unit).length) return "No tile to turn to Glass.";
    return "";
  }
  function use(unit, h) {
    const what = choiceAt(unit, h), why = `${unit.name}'s Sun-Glass`;
    if (!what || blocker(unit)) return false;
    if (what.fuse) {
      if (!isSand(h)) G.makeSand(h);
      if (!isSand(h)) return false;
      G.fuseUnder(what.fuse, unit.owner, why);
    } else if (!G.placeTrap(unit.owner, { q: h.q, r: h.r }, why)) return false;
    unit.sunGlassV200 = turnNow();
    return true;
  }

  // ---- bots -------------------------------------------------------------------------------------------------------------
  const reachOf = (u) => (u.statuses?.Fused ? 0 : Math.max(0, Number(u.move) || 0)) + Math.max(1, Number(u.range) || 1);
  function bestFuse(unit) {
    const seat = unit.owner, mine = state.units.filter((u) => u.alive && u.owner === seat), lead = unit;
    const rows = choices(unit).map((h) => ({ h, foe: unitAt(h) })).filter((x) => x.foe).map(({ h, foe }) => {
      const hits = mine.filter((u) => (u.attack || 0) > 0 && (u.remainingAP || 0) > 0 && distance(u.pos, foe.pos) <= reachOf(u));
      const blow = hits.reduce((n, u) => n + (u.attack || 0) + tuning.fusedBonus, 0), dies = blow >= foe.health;
      let s = (foe.attack || 0) + foe.health * 0.2 + hits.length;
      if (dies) s += foe.type === "Leader" ? 100 : 3 + (foe.attack || 0);
      if (foe.type === "Leader") s += 2;
      const gap = distance(foe.pos, lead.pos), arm = Math.max(1, Number(foe.range) || 1);
      if (gap > arm && gap <= reachOf(foe)) s += 4 + (foe.attack || 0); // it would have walked up to him
      if (foe.statuses?.Fused) s -= dies ? 6 : 3; // it already takes +1 this turn; Fusing it again only holds it longer
      return { h, s };
    }).sort((a, b) => b.s - a.s || a.h.q - b.h.q || a.h.r - b.h.r);
    return rows[0]?.h || null;
  }
  function bestTrap(unit) {
    const mine = state.units.filter((u) => u.alive && u.owner === unit.owner);
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, unit.owner) && !hasKeyword(u, "Flying") && (u.attack || 0) > 0);
    const goals = (f) => [unit, mine.filter((u) => u !== unit).sort((a, b) => distance(a.pos, f.pos) - distance(b.pos, f.pos))[0]].filter(Boolean);
    const rows = choices(unit).filter((h) => !unitAt(h)).map((h) => {
      let s = isSand(h) ? 0.6 : 0; // fresh Sand gives the trap away
      for (const f of foes) {
        const step = distance(f.pos, h);
        if (step > 4) { s += 0.2 / step; continue; }
        for (const g of goals(f)) {
          const extra = step + distance(h, g.pos) - distance(f.pos, g.pos);
          if (extra <= 1) s += ((g === unit ? 2 : 1.4) * (extra ? 0.5 : 1) * (1 + (f.attack || 0) * 0.15)) / Math.max(1, step * 0.6);
        }
      }
      return { h, s };
    }).sort((a, b) => b.s - a.s || a.h.q - b.h.q || a.h.r - b.h.r);
    return rows[0]?.h || null;
  }
  // A bot's turn, and every turn a bot plays through in its head.
  const byItself = (seat) => window.CORN_TRIAL_RUN || botSeats().includes(seat);
  function auto(seat, last) {
    if (!byItself(seat)) return false;
    const unit = holderOf(seat);
    if (!unit || blocker(unit)) return false;
    const h = bestFuse(unit) || (last ? bestTrap(unit) : null);
    return h ? use(unit, h) : false;
  }
  const previousStartTurn = startTurn;
  startTurn = function (seat) {
    const result = previousStartTurn.apply(this, arguments);
    guard("start", () => { if (state?.units && !state.winner) auto(seat, false); });
    return result;
  };
  const previousEndTurn = endTurn;
  endTurn = function () {
    guard("end", () => { if (state?.units && !state.winner) auto(state.activePlayer, true); });
    return previousEndTurn.apply(this, arguments);
  };

  // ---- people: choose, see, say yes ---------------------------------------------------------------------------------------
  const AIM_MODE = "sun_glass_v200", SURE_MODE = "sun_glass_sure_v200";
  let aimCache = null, aimed = null;
  const light = (tiles) => { aimCache = { ...emptyLegalCache(), spellRange: tiles, spellTileTargets: tiles }; legalCache = aimCache; };
  const stop = () => { mode = "unit"; aimCache = null; aimed = null; };
  function begin(unit) {
    const why = blocker(unit);
    if (why) { setMessage(why); return render(); }
    mode = AIM_MODE;
    aimed = null;
    light(choices(unit));
    setMessage(`Choose an enemy within ${tuning.sunGlassReach} to Fuse it, or an empty tile within ${tuning.sunGlassReach} or any empty Sand for a trap.`); // no colon: the banner drops what's before one
    render();
  }
  const previousOnHexClick = onHexClick;
  onHexClick = function (h) {
    if (mode !== AIM_MODE && mode !== SURE_MODE) return previousOnHexClick.apply(this, arguments);
    const unit = selectedUnit(), was = aimed, able = holder(unit) && !blocker(unit), what = able ? choiceAt(unit, h) : null;
    if (what && !(was && sameHex(was, h))) { // another tile is another question, never a yes
      mode = SURE_MODE;
      aimed = { q: h.q, r: h.r };
      light(choices(unit));
      setMessage(what.fuse ? `Fuse ${what.fuse.name}? Click it again to go ahead.` : "Hide a Glass Trap here? Click it again to go ahead.");
      return render();
    }
    if (!what && able && !sameHex(h, unit.pos)) { // stay here: dropping out would turn the next press on an enemy into an attack
      setMessage(whyNot(unit, h));
      return render();
    }
    stop();
    if (!what) setMessage("Sun-Glass not used yet."); // pressing Yusef himself backs out
    else guard("use", () => use(unit, h));
    if (unit?.alive && typeof selectUnit === "function") guard("select", () => selectUnit(unit.id));
    render();
  };
  const previousExpendSelected = expendSelected;
  expendSelected = function () {
    const unit = selectedUnit();
    if (holder(unit)) return begin(unit);
    return previousExpendSelected.apply(this, arguments);
  };
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      if (!holder(unit)) return previousAbilityInfo.apply(this, arguments);
      const why = people() ? blocker(unit) : "The bot uses it by itself."; // so its search doesn't spend time on it
      return { label: "Sun-Glass", enabled: !why, hint: why || "Once a turn, no AP: Fuse an enemy within 3 of him, or hide a Glass Trap on an empty tile within 3 or on any empty Sand.", kind: "expend" };
    };
  }

  // Your turn and it's still there to use? The seat of the person playing here, or null.
  function waiting() {
    if (!state?.units || state.winner || !people()) return null;
    const seat = state.activePlayer, online = window.CornOnline?.session;
    if (online?.active && online.assignedPlayer !== seat) return null;
    if (botSeats().includes(seat)) return null;
    const unit = holderOf(seat);
    return unit && !blocker(unit) ? unit : null;
  }

  const NS = "http://www.w3.org/2000/svg";
  const polygonAt = (h) => document.querySelector(`#boardSvg polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`);
  function overlay(cls, tiles) {
    const svg = document.getElementById("boardSvg");
    if (!svg || !tiles.length) return;
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `sun-glass ${cls}`);
    g.setAttribute("pointer-events", "none");
    for (const h of tiles) {
      const points = polygonAt(h)?.getAttribute("points");
      if (!points) continue;
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("points", points);
      g.appendChild(p);
    }
    svg.appendChild(g);
  }
  function button(cls, title, text, act) {
    const b = document.createElement("button"), head = document.createElement("strong");
    b.type = "button";
    b.className = cls;
    head.textContent = title;
    b.append(head);
    if (text) { const line = document.createElement("span"); line.textContent = text; b.append(line); }
    b.addEventListener("click", act);
    return b;
  }
  function draw() {
    if (window.CORN_TRIAL_RUN) return;
    document.querySelectorAll("#boardSvg .sun-glass").forEach((n) => n.remove());
    const aiming = (mode === AIM_MODE || mode === SURE_MODE) && people(), unit = aiming ? selectedUnit() : null;
    document.body.classList.toggle("sun-glass-asking", !!unit && mode === SURE_MODE);
    drawPill(unit);
    let box = document.getElementById("sunGlassChoiceV200");
    if (!holder(unit)) { box?.remove(); return; }
    const all = choices(unit);
    overlay("empty", all.filter((h) => !unitAt(h)));
    overlay("foe", all.filter((h) => unitAt(h)));
    const at = mode === SURE_MODE ? aimed : null, what = at && choiceAt(unit, at);
    if (!what) { box?.remove(); return; }
    overlay("picked", [at]);
    const lines = [];
    if (what.fuse) lines.push(`${what.fuse.name} can't move and takes +${tuning.fusedBonus} damage from attacks and Spells until the end of your next turn.`);
    else {
      lines.push(`An enemy that steps here takes ${tuning.trapDamage} damage, stops and is Fused.`);
      const out = G.trapsOf(unit.owner);
      if (out.length >= tuning.trapCap) { lines.push(`You have ${out.length} traps out, the most you can: the oldest one goes.`); overlay("goes", [parse(out[0][0])]); }
      if (!isSand(at)) lines.push("This tile turns to Sand, which your opponent can see.");
    }
    if (!box) {
      box = document.createElement("div");
      box.id = "sunGlassChoiceV200";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", "Sun-Glass");
      document.body.appendChild(box);
    }
    box.replaceChildren(
      button("sg-go", what.fuse ? `Fuse ${what.fuse.name}` : "Hide a Glass Trap here", lines.join(" "), () => onHexClick(at)),
      button("sg-back", "Another tile", "", () => begin(unit))
    );
    let r = polygonAt(at)?.getBoundingClientRect();
    if (window.CornBoard3D?.enabled) { // the flat board is hidden behind the 3D one: ask that where the tile is
      const p = guard("3D", () => window.CornBoard3D.screenOf(at));
      if (p) r = { left: p.x - 40, right: p.x + 40, top: p.y - 34, bottom: p.y + 34 };
    }
    if (!r) return;
    const w = box.offsetWidth, tall = box.offsetHeight, y = r.bottom + 10 + tall < window.innerHeight ? r.bottom + 10 : Math.max(8, r.top - tall - 10);
    box.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, (r.left + r.right) / 2 - w / 2)))}px`;
    box.style.top = `${Math.round(y)}px`;
  }
  const parse = (kk) => { const [q, r] = String(kk).split(",").map(Number); return { q, r }; };
  // It used to happen by itself, so nobody would think to look for a button: a small tag on Yusef says it's ready.
  function drawPill(aiming) {
    const unit = aiming ? null : waiting(), svg = document.getElementById("boardSvg");
    if (!unit || !svg || (mode && mode !== "unit")) return;
    const c = axialToPixel(unit.pos), g = document.createElementNS(NS, "g"), rect = document.createElementNS(NS, "rect"), text = document.createElementNS(NS, "text"), title = document.createElementNS(NS, "title");
    g.setAttribute("class", "sun-glass sun-glass-pill");
    const m = polygonAt(unit.pos)?.getScreenCTM(), angle = m ? (Math.atan2(m.b, m.a) * 180) / Math.PI : 0; // the board can be turned; the tag stays upright
    g.setAttribute("transform", `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${(-angle).toFixed(1)})`);
    for (const [a, v] of Object.entries({ x: -42, y: -52, width: 84, height: 18, rx: 9 })) rect.setAttribute(a, v);
    text.setAttribute("x", 0); text.setAttribute("y", -39.5); text.setAttribute("text-anchor", "middle");
    text.textContent = "◆ Sun-Glass";
    title.textContent = "Yusef's Sun-Glass is ready: choose where the Glass goes (once a turn, no AP).";
    g.append(title, rect, text);
    g.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); guard("tag", () => { selectUnit(unit.id); begin(unit); }); });
    svg.appendChild(g);
  }
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    if ((mode === AIM_MODE || mode === SURE_MODE) && aimCache) legalCache = aimCache;
    const result = previousRenderBoard.apply(this, arguments);
    guard("draw", draw);
    return result;
  };

  const style = document.createElement("style");
  style.textContent = `
    #boardSvg .sun-glass.empty polygon { fill: rgba(150, 226, 255, .20); stroke: #a9e6ff; stroke-width: 1.6; stroke-dasharray: 5 4; }
    #boardSvg .sun-glass.foe polygon { fill: rgba(255, 176, 64, .30); stroke: #ffd08a; stroke-width: 3.5; }
    #boardSvg .sun-glass.picked polygon { fill: rgba(205, 240, 255, .28); stroke: #ffffff; stroke-width: 4; }
    #boardSvg .sun-glass.goes polygon { fill: rgba(200, 60, 40, .28); stroke: #ff9c86; stroke-width: 2.5; stroke-dasharray: 6 4; }
    #boardSvg .sun-glass-pill { cursor: pointer; }
    #boardSvg .sun-glass-pill rect { fill: rgba(8, 40, 60, .94); stroke: #bff3ff; stroke-width: 1.5; }
    #boardSvg .sun-glass-pill text { fill: #e6fbff; font: 700 11px system-ui, sans-serif; }
    #boardSvg .sun-glass-pill:hover rect { fill: #135374; }
    body.sun-glass-asking #bhUnitCard { display: none !important; }
    #sunGlassChoiceV200 { position: fixed; left: 8px; top: 8px; z-index: 9000; display: flex; gap: 8px; padding: 10px; max-width: min(94vw, 480px);
      background: rgba(10, 24, 34, .97); border: 1px solid #8fd6f2; border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
    #sunGlassChoiceV200 button { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; justify-content: center; text-align: left; min-height: 44px; padding: 8px 12px;
      background: #1c3442; color: #e9f7ff; border: 1px solid #44738a; border-radius: 8px; cursor: pointer; font: inherit; }
    #sunGlassChoiceV200 .sg-back { flex: none; }
    #sunGlassChoiceV200 .sg-go { background: #14566f; border-color: #bff3ff; }
    #sunGlassChoiceV200 button strong { font-size: 15px; }
    #sunGlassChoiceV200 button span { font-size: 12.5px; line-height: 1.35; }
    #sunGlassChoiceV200 button:hover, #sunGlassChoiceV200 button:focus-visible { background: #28506a; border-color: #bff3ff; }
    #sunGlassChoiceV200 .sg-go:hover, #sunGlassChoiceV200 .sg-go:focus-visible { background: #1b6d8d; }
    @media (max-width: 640px) { #sunGlassChoiceV200 { flex-direction: column; width: 88vw; } }`;
  document.head.appendChild(style);

  window.CornSunGlass = { version: VERSION, choiceAt, whyNot, choices, blocker, use, begin, waiting, bestFuse, bestTrap, auto };
})();
