// v0.138 — New tiles: Portals, Ruins and Sanctuaries in the random board.
//
// Tick "New tiles" under Board in the match setup and the terrain seed adds
// two of the three kinds to the board, each as a mirrored pair, so neither
// side gets a better tile. The same seed always gives the same tiles.
//
//   Portal     A linked pair. A Unit that moves onto one steps out of the
//              other, if it is empty.
//   Ruins      At the start of your turn, your Unit standing on one searches it
//              and draws a card. Each Ruins holds 2 cards, then it is picked clean.
//   Sanctuary  At the start of your turn, your Unit or Leader standing on one
//              heals 2.
//
// The tiles live in the match state (state.newTiles), so online matches and
// saved games carry them. The bot heads for them the way it heads for Mana Wells.
//
// Testing: ?trial=portal, ?trial=ruins or ?trial=sanctuary in the address uses
// the fixed layouts from the v0.137 A/B trial instead (see
// docs/ab_trial_tiles_v0_137.md).
(function () {
  "use strict";

  const VERSION = "0.138.0";
  const RUINS_CARDS = 2;
  const SANCTUARY_HEAL = 2;
  const KINDS = ["portal", "ruins", "sanctuary"];
  const INFO = {
    portal: { name: "Portal", icon: "◉", color: "#b99cff", text: "Move onto it to step out of the linked Portal, if that one is empty." },
    ruins: { name: "Ruins", icon: "▥", color: "#d8bf92", text: "Start your turn with a Unit here to draw a card. 2 cards, then it is picked clean." },
    sanctuary: { name: "Sanctuary", icon: "✚", color: "#f4e7a6", text: "Start your turn with a Unit or Leader here to heal 2." }
  };
  const TRIAL_LAYOUTS = {
    portal: [{ q: -3, r: 3, kind: "portal", link: 0 }, { q: 3, r: -3, kind: "portal", link: 0 }],
    ruins: [{ q: -4, r: 0, kind: "ruins" }, { q: 4, r: 0, kind: "ruins" }],
    sanctuary: [{ q: -4, r: 0, kind: "sanctuary" }, { q: 4, r: 0, kind: "sanctuary" }]
  };

  const forced = new URLSearchParams(location.search).get("trial");
  const api = { version: VERSION, forced: TRIAL_LAYOUTS[forced] ? forced : null, generate, stats: null };
  window.CornNewTiles = api;

  const key2 = (h) => `${h.q},${h.r}`;
  const list = () => (Array.isArray(state?.newTiles) ? state.newTiles : []);
  const tileAt = (h) => list().find((t) => t.q === h.q && t.r === h.r) || null;

  // ---------------------------------------------------------------- generation
  function rng(seedText) {
    let h = 2166136261;
    for (const ch of String(seedText)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5;
      let t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Two of the three kinds, each a pair mirrored through the centre (q,r) → (-q,-r).
  function generate(seed, leaders) {
    const rand = rng(`${seed}|new-tiles`);
    const shuffled = [...KINDS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const kinds = shuffled.slice(0, 2);
    const wells = typeof v061ManaWells === "function" ? v061ManaWells().map((w) => w.pos) : [];
    const spots = [];
    const R = typeof boardRadius === "function" ? boardRadius() : BOARD_RADIUS;
    for (let q = -R; q <= R; q++) {
      for (let r = -R; r <= R; r++) {
        const h = { q, r };
        if (!isMainBoard(h) || (q === 0 && r === 0)) continue;
        spots.push(h);
      }
    }
    const taken = [...wells];
    const tiles = [];
    let link = 0;
    for (const kind of kinds) {
      // Portals stay further from the Leaders, so a jump can't land on a Leader's doorstep.
      const fromLeader = kind === "portal" ? 4 : 3;
      const ok = spots.filter((h) => {
        const m = { q: -h.q, r: -h.r };
        return [h, m].every((p) => taken.every((t) => distance(t, p) >= 2) && leaders.every((l) => distance(l, p) >= fromLeader))
          && distance(h, m) >= 3;
      });
      if (!ok.length) continue;
      const h = ok[Math.floor(rand() * ok.length)];
      const m = { q: -h.q, r: -h.r };
      for (const p of [h, m]) {
        const tile = { q: p.q, r: p.r, kind };
        if (kind === "portal") tile.link = link;
        if (kind === "ruins") tile.cards = RUINS_CARDS;
        tiles.push(tile);
        taken.push(p);
      }
      if (kind === "portal") link += 1;
    }
    return tiles;
  }

  // Tiles are open ground: clear any terrain setup put under them.
  function clearGround() {
    for (const t of list()) {
      delete state.terrain[key2(t)];
      if (state.floodBaseTerrain) delete state.floodBaseTerrain[key2(t)];
    }
  }

  const previousStart = startConfiguredMatch;
  startConfiguredMatch = function (config) {
    const result = previousStart.apply(this, arguments);
    if (!state) return result;
    api.stats = { heals: 0, healed: 0, searches: 0, teleports: 0 };
    state.newTiles = null;
    if (api.forced) {
      state.newTiles = TRIAL_LAYOUTS[api.forced].map((t) => ({ ...t, ...(t.kind === "ruins" ? { cards: RUINS_CARDS } : {}) }));
    } else if (config?.newTiles) {
      const leaders = state.units.filter((u) => u.type === "Leader").map((u) => u.pos);
      state.newTiles = generate(config.terrainSeed || "corn", leaders);
    }
    if (list().length) {
      clearGround();
      const names = [...new Set(list().map((t) => INFO[t.kind].name))];
      log(`New tiles: ${names.join(" and ")} at ${list().map((t) => `(${t.q},${t.r})`).join(", ")}.`);
      for (const n of names) {
        const kind = KINDS.find((k) => INFO[k].name === n);
        log(`${n}: ${INFO[kind].text}`);
      }
      try { render(); } catch (error) { /* drawing is off during simulations */ }
    }
    return result;
  };

  const previousRead = readSetupConfig;
  readSetupConfig = function () {
    const config = previousRead.apply(this, arguments);
    config.newTiles = !!document.getElementById("setupNewTiles")?.checked;
    return config;
  };

  // ---------------------------------------------------------------- rules
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    if (!list().length || !state?.units) return result;
    const stats = api.stats || (api.stats = { heals: 0, healed: 0, searches: 0, teleports: 0 });
    for (const t of list()) {
      const unit = unitAt(t);
      if (!unit || unit.owner !== playerId) continue;
      if (t.kind === "sanctuary" && unit.health < unit.maxHealth) {
        const before = unit.health;
        log(`${unit.name} rests in the Sanctuary.`);
        healUnit(unit, SANCTUARY_HEAL);
        stats.heals += 1;
        stats.healed += unit.health - before;
      } else if (t.kind === "ruins" && unit.type !== "Leader" && (t.cards || 0) > 0) {
        t.cards -= 1;
        log(`${unit.name} searches the Ruins (${t.cards} ${t.cards === 1 ? "card" : "cards"} left).`);
        drawCard(playerId);
        stats.searches += 1;
      }
    }
    return result;
  };

  const previousMove = moveUnit;
  moveUnit = function (unit) {
    const result = previousMove.apply(this, arguments);
    const here = unit?.alive ? tileAt(unit.pos) : null;
    if (here?.kind === "portal") {
      const other = list().find((t) => t.kind === "portal" && t.link === here.link && t !== here);
      if (other && !unitAt(other)) {
        const from = { ...unit.pos };
        unit.pos = { q: other.q, r: other.r };
        log(`${unit.name} steps through the Portal from (${from.q},${from.r}) to (${other.q},${other.r}).`);
        if (api.stats) api.stats.teleports += 1;
      }
    }
    return result;
  };

  // ---------------------------------------------------------------- bot
  // Offer the bot a new tile as a goal when it is nearer than the best Mana Well.
  const previousTarget = v061BotTargetManaWell;
  v061BotTargetManaWell = function (owner, unit) {
    const well = previousTarget.apply(this, arguments);
    if (!list().length || !unit || unit.type === "Leader") return well;
    let best = null;
    const offer = (t) => {
      const dist = distance(unit.pos, t);
      if (!best || dist < best.dist) best = { name: INFO[t.kind].name, q: t.q, r: t.r, pos: { q: t.q, r: t.r }, dist };
    };
    const enemy = v058Leader(v058Other(owner));
    for (const t of list()) {
      const there = unitAt(t);
      if (there && there.owner === owner) continue;
      if (t.kind === "sanctuary" && unit.health < unit.maxHealth) offer(t);
      if (t.kind === "ruins" && (t.cards || 0) > 0) offer(t);
      if (t.kind === "portal" && enemy && !there) {
        const other = list().find((o) => o.kind === "portal" && o.link === t.link && o !== t);
        if (other && !unitAt(other) && distance(unit.pos, t) + distance(other, enemy.pos) < distance(unit.pos, enemy.pos) - 1) offer(t);
      }
    }
    if (!best) return well;
    if (well && well.dist <= best.dist) return well;
    return best;
  };

  // ---------------------------------------------------------------- setup and drawing
  function installSetupBox() {
    if (document.getElementById("setupNewTiles")) return;
    const flood = document.getElementById("setupIncludeFlood")?.closest("label");
    if (!flood) return;
    const label = document.createElement("label");
    label.className = "checkbox-line";
    label.title = "Adds two of Portal, Ruins and Sanctuary to the board, each as a mirrored pair, chosen by the seed.";
    label.innerHTML = '<input type="checkbox" id="setupNewTiles" /> New tiles (Portal, Ruins, Sanctuary)';
    flood.after(label);
  }

  function drawMarkers() {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#tlLayer")?.parentNode || board?.querySelector("polygon.hex")?.parentNode;
    if (!group) return;
    group.querySelectorAll(".new-tile-marker").forEach((n) => n.remove());
    if (!list().length || typeof axialToPixel !== "function") return;
    const ns = "http://www.w3.org/2000/svg";
    const firstToken = [...group.children].find((n) => n.matches?.("g.unit-token, .sm-wrap, .cfx-wrap"));
    for (const t of list()) {
      const info = INFO[t.kind];
      const c = axialToPixel(t);
      const spent = t.kind === "ruins" && (t.cards || 0) <= 0;
      const g = document.createElementNS(ns, "g");
      g.setAttribute("class", `new-tile-marker new-tile-${t.kind}`);
      g.setAttribute("pointer-events", "none");
      g.setAttribute("opacity", spent ? "0.35" : "1");
      g.innerHTML = `<title>${info.name}: ${info.text}</title>`
        + `<circle cx="${c.x}" cy="${c.y}" r="18" fill="rgba(20,14,6,.55)" stroke="${info.color}" stroke-width="2.5"/>`
        + `<text x="${c.x}" y="${c.y + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="${info.color}">${info.icon}</text>`;
      if (firstToken) group.insertBefore(g, firstToken);
      else group.appendChild(g);
    }
  }

  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    try { drawMarkers(); } catch (error) { console.warn("New tiles:", error); }
    return result;
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installSetupBox);
  else installSetupBox();
})();
