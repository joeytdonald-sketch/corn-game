// v0.137 — Trial tiles for the A/B test of planned board objectives.
//
// Off unless switched on: open the game with ?trial=sanctuary, ?trial=ruins or
// ?trial=portal, or set CornTrial.mode before a simulator run. With it off,
// nothing here changes the game.
//
//   Sanctuary  Two on the middle row, at (-4,0) and (4,0). At the start of
//              your turn, your Unit or Leader standing on one heals 2.
//   Ruins      Same two tiles. At the start of your turn, your Unit standing
//              on one searches it: draw a card. Each Ruins holds 2 cards, then
//              it is picked clean.
//   Portal     A linked pair, one on each side, at (-3,3) and (3,-3). A Unit
//              that moves onto one steps out of the other, if it is empty.
//
// The bot is taught to go for them the same way it goes for Mana Wells, so
// bot-vs-bot runs show what the tiles do when both sides use them.
(function () {
  "use strict";

  const VERSION = "0.137.0";
  const PLACES = {
    sanctuary: [{ q: -4, r: 0 }, { q: 4, r: 0 }],
    ruins: [{ q: -4, r: 0 }, { q: 4, r: 0 }],
    portal: [{ q: -3, r: 3 }, { q: 3, r: -3 }]
  };
  const NAMES = { sanctuary: "Sanctuary", ruins: "Ruins", portal: "Portal" };
  const RUINS_CARDS = 2;
  const SANCTUARY_HEAL = 2;

  const fromUrl = new URLSearchParams(location.search).get("trial");
  const Trial = {
    version: VERSION,
    mode: PLACES[fromUrl] ? fromUrl : null,
    stats: null
  };
  window.CornTrial = Trial;

  const k = (h) => `${h.q},${h.r}`;
  const tiles = () => (Trial.mode ? PLACES[Trial.mode] : []);
  const tileAt = (h) => tiles().find((t) => t.q === h.q && t.r === h.r) || null;
  const label = () => NAMES[Trial.mode] || "";

  function resetStats() {
    Trial.stats = { heals: 0, healed: 0, searches: 0, teleports: 0 };
    if (state) state.trialTiles = { mode: Trial.mode, ruinsLeft: Object.fromEntries(tiles().map((t) => [k(t), RUINS_CARDS])) };
  }

  // Trial tiles are open ground: clear any terrain setup put there.
  function clearGround() {
    if (!Trial.mode || !state?.terrain) return;
    for (const t of tiles()) {
      delete state.terrain[k(t)];
      if (state.floodBaseTerrain) delete state.floodBaseTerrain[k(t)];
    }
  }

  // ---------------------------------------------------------------- rules
  const previousStart = startConfiguredMatch;
  startConfiguredMatch = function () {
    const result = previousStart.apply(this, arguments);
    if (Trial.mode && state) {
      clearGround();
      resetStats();
      log(`Trial board: ${label()} tiles at ${tiles().map((t) => `(${t.q},${t.r})`).join(" and ")}.`);
    }
    return result;
  };

  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (!Trial.mode || !state?.units) return result;
    if (!state.trialTiles || state.trialTiles.mode !== Trial.mode) resetStats();
    for (const t of tiles()) {
      const unit = unitAt(t);
      if (!unit || unit.owner !== playerId) continue;
      if (Trial.mode === "sanctuary" && unit.health < unit.maxHealth) {
        const before = unit.health;
        log(`${unit.name} rests in the Sanctuary.`);
        healUnit(unit, SANCTUARY_HEAL);
        Trial.stats.heals += 1;
        Trial.stats.healed += unit.health - before;
      } else if (Trial.mode === "ruins" && unit.type !== "Leader") {
        const left = state.trialTiles.ruinsLeft[k(t)] || 0;
        if (left <= 0) continue;
        state.trialTiles.ruinsLeft[k(t)] = left - 1;
        log(`${unit.name} searches the Ruins (${left - 1} left).`);
        drawCard(playerId);
        Trial.stats.searches += 1;
      }
    }
    return result;
  };

  const previousMove = moveUnit;
  moveUnit = function (unit, dest) {
    const result = previousMove.apply(this, arguments);
    if (Trial.mode === "portal" && unit?.alive && tileAt(unit.pos)) {
      const other = tiles().find((t) => !(t.q === unit.pos.q && t.r === unit.pos.r));
      if (other && !unitAt(other)) {
        const from = { ...unit.pos };
        unit.pos = { q: other.q, r: other.r };
        log(`${unit.name} steps through the Portal from (${from.q},${from.r}) to (${other.q},${other.r}).`);
        Trial.stats.teleports += 1;
      }
    }
    return result;
  };

  // ---------------------------------------------------------------- bot
  // Offer the bot a trial tile as a goal when it beats the nearest Mana Well.
  const previousTarget = v061BotTargetManaWell;
  v061BotTargetManaWell = function (owner, unit) {
    const well = previousTarget.apply(this, arguments);
    if (!Trial.mode || !unit || unit.type === "Leader") return well;
    let best = null;
    const offer = (t, extra = {}) => {
      const dist = distance(unit.pos, t);
      if (!best || dist < best.dist) best = { name: label(), q: t.q, r: t.r, pos: { q: t.q, r: t.r }, dist, ...extra };
    };
    for (const t of tiles()) {
      const there = unitAt(t);
      if (there && there.owner === owner) continue;
      if (Trial.mode === "sanctuary" && unit.health < unit.maxHealth) offer(t);
      if (Trial.mode === "ruins" && (state.trialTiles?.ruinsLeft?.[k(t)] || 0) > 0) offer(t);
    }
    if (Trial.mode === "portal") {
      const enemy = v058Leader(v058Other(owner));
      const [a, b] = tiles();
      const near = distance(unit.pos, a) <= distance(unit.pos, b) ? a : b;
      const far = near === a ? b : a;
      if (enemy && !unitAt(far) && !unitAt(near)) {
        const via = distance(unit.pos, near) + distance(far, enemy.pos);
        if (via < distance(unit.pos, enemy.pos) - 1) offer(near);
      }
    }
    if (!best) return well;
    if (well && well.dist <= best.dist) return well;
    return best;
  };

  // ---------------------------------------------------------------- markers
  const ICON = { sanctuary: "✚", ruins: "▥", portal: "◉" };
  const COLOR = { sanctuary: "#f4e7a6", ruins: "#c9b08a", portal: "#b99cff" };
  function drawMarkers() {
    if (!Trial.mode) return;
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#tlLayer")?.parentNode || board?.querySelector("polygon.hex")?.parentNode;
    if (!group || typeof axialToPixel !== "function") return;
    group.querySelectorAll(".trial-marker").forEach((n) => n.remove());
    const ns = "http://www.w3.org/2000/svg";
    for (const t of tiles()) {
      const c = axialToPixel(t);
      const g = document.createElementNS(ns, "g");
      g.setAttribute("class", "trial-marker");
      g.setAttribute("pointer-events", "none");
      const spent = Trial.mode === "ruins" && (state.trialTiles?.ruinsLeft?.[k(t)] || 0) <= 0;
      g.innerHTML = `<circle cx="${c.x}" cy="${c.y}" r="17" fill="rgba(20,14,6,.55)" stroke="${COLOR[Trial.mode]}" stroke-width="2.5" opacity="${spent ? 0.35 : 0.95}"/>`
        + `<text x="${c.x}" y="${c.y + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${COLOR[Trial.mode]}" opacity="${spent ? 0.35 : 1}">${ICON[Trial.mode]}</text>`;
      // Under the units: before the first token's layer, if there is one.
      const firstToken = group.querySelector("g.unit-token, .sm-wrap, .cfx-wrap");
      if (firstToken && firstToken.parentNode === group) group.insertBefore(g, firstToken);
      else group.appendChild(g);
    }
  }
  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { drawMarkers(); } catch (error) { console.warn("Trial tiles:", error); }
    return result;
  };
})();
