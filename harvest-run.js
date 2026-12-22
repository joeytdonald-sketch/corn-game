// v0.162 — Harvest Run: a single-player roguelike mode (phase 1).
//
// Design: docs/harvest_run_design.md. A run is a branching map of short fights
// against the bot. You draft a 12-card deck from your Leader's deck, your Leader's
// Health carries from fight to fight, and you add a card after each win.
//
// Phase 1 has: run setup (board size, acts, fights per act, difficulty), the starting
// draft, the act map, Rout and Hold the Heartland fights against enemy forces led by a
// War Standard, Elites, Camps, three events, placeholder act bosses (a real enemy
// Leader), card rewards and saving in the browser.
//
// Everything here only acts while a run fight is in progress (state.matchSetup.harvestRun),
// so normal, online and simulated matches are untouched.
(function () {
  "use strict";

  const VERSION = "0.162.0";
  const STORE = "cornHarvestRun.v1";
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn"];
  const SIZES = { 3: "Small", 4: "Medium", 5: "Large" };
  const LEVELS = { easy: "Easy", normal: "Normal", hard: "Hard" };
  const DRAFT_PICKS = 12;
  const MAX_COPIES = 2;
  const START_RESOLVE = 6;
  if (!window.CARD_DB || !window.DECK_DB || !window.LEADER_DB) return;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const $ = (id) => document.getElementById(id);
  const trial = () => !!window.CORN_TRIAL_RUN;

  // ---- seeded randomness ------------------------------------------------------------
  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function rng(seedText) {
    let a = hashString(String(seedText)) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickOne = (list, rand) => list[Math.floor(rand() * list.length)];
  function shuffle(list, rand) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // ---- card pools -----------------------------------------------------------------------
  const isSaga = (c) => !!(c && (c.finisher || c.finisherV160));
  function playable(c) {
    return !!c && ["Unit", "Spell", "Artifact"].includes(c.type) && !c.token && !c.draftHidden && !c.forgedFrom && !c.leaderOnlyV161 && !isSaga(c);
  }
  function factionCards(faction) {
    return Object.values(CARD_DB).filter((c) => c.faction === faction && playable(c));
  }
  function leaderDeckPool(leaderId, faction) {
    const ids = [...new Set(DECK_DB[`leader_${leaderId}`]?.cardIds || [])].filter((id) => playable(CARD_DB[id]));
    return ids.length >= 12 ? ids : factionCards(faction).map((c) => c.id);
  }
  const copies = (deck, id) => deck.filter((x) => x === id).length;
  const sagaOf = (faction) => Object.values(CARD_DB).find((c) => c.faction === faction && isSaga(c))?.id || null;
  // Offer `n` distinct cards from `ids` that the deck can still take.
  function offerFrom(ids, deck, n, rand) {
    const open = shuffle(ids.filter((id) => copies(deck, id) < MAX_COPIES), rand);
    return open.slice(0, n);
  }

  // ---- run state and saving ----------------------------------------------------------------
  let run = load();
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      return saved && saved.v === 1 ? saved : null;
    } catch { return null; }
  }
  function save() {
    try {
      if (run) localStorage.setItem(STORE, JSON.stringify(run));
      else localStorage.removeItem(STORE);
    } catch {}
    syncEntryButton();
  }
  const rand = (tag) => rng(`${run.seed}|${tag}`);
  const leaderMaxHealth = (leaderId) => Number(LEADER_DB[leaderId]?.health ?? 12);

  function newRun(opts) {
    const seed = `run-${Math.random().toString(36).slice(2, 8)}`;
    const maxHp = leaderMaxHealth(opts.leader);
    run = {
      v: 1, version: VERSION, seed, startedAt: new Date().toISOString(),
      faction: opts.faction, leader: opts.leader,
      radius: opts.radius, acts: opts.acts, perAct: opts.perAct, level: opts.level,
      deck: [], hp: maxHp, maxHp,
      act: 1, pos: null, map: [], screen: "draft",
      draft: { pick: 0, offer: null },
      reward: null, event: null, fight: null,
      stats: { fights: 0, elites: 0, bosses: 0, cardsAdded: 0 },
      history: []
    };
    for (let a = 1; a <= run.acts; a++) run.map.push(buildAct(a));
    nextDraftOffer();
    save();
  }

  // ---- the map ----------------------------------------------------------------------------------
  // Each act: `perAct` rows of 2–3 mixed stops, then one Camp, then the Boss.
  function buildAct(act) {
    const r = rand(`map|${act}`);
    const rows = [];
    for (let i = 0; i < run.perAct; i++) {
      const count = i === 0 ? 3 : (r() < 0.5 ? 2 : 3);
      const row = [];
      for (let j = 0; j < count; j++) row.push(makeStop(act, i, j, r));
      // Every row offers at least one plain fight.
      if (!row.some((s) => s.type === "fight")) row[0] = makeStop(act, i, 0, r, "fight");
      rows.push(row);
    }
    rows.push([{ type: "camp" }]);
    rows.push([{ type: "boss", enemy: pickOne(FACTIONS.filter((f) => f !== run.faction), r) }]);
    // Links: each stop leads to the nearest 1–2 stops in the next row; every stop is reachable.
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      const x = (j, n) => (j + 0.5) / n;
      a.forEach((s, j) => {
        const order = b.map((_, k) => k).sort((p, q) => Math.abs(x(p, b.length) - x(j, a.length)) - Math.abs(x(q, b.length) - x(j, a.length)));
        s.next = [order[0]];
        if (order.length > 1 && r() < 0.45 && Math.abs(x(order[1], b.length) - x(j, a.length)) < 0.5) s.next.push(order[1]);
      });
      b.forEach((_, k) => {
        if (a.some((s) => s.next.includes(k))) return;
        let best = 0;
        a.forEach((s, j) => { if (Math.abs(x(j, a.length) - x(k, b.length)) < Math.abs(x(best, a.length) - x(k, b.length))) best = j; });
        a[best].next.push(k);
      });
      a.forEach((s) => s.next.sort((p, q) => p - q));
    }
    rows[rows.length - 1][0].next = [];
    return rows;
  }
  function makeStop(act, row, col, r, force) {
    let type = force || "fight";
    if (!force && row > 0) {
      const roll = r();
      if (row >= 2 && roll < 0.18) type = "elite";
      else if (roll < 0.33) type = "event";
      else if (row < run.perAct - 1 && roll < 0.43) type = "camp";
    }
    const stop = { type };
    if (type === "fight" || type === "elite") {
      stop.enemy = pickOne(FACTIONS.filter((f) => f !== run.faction), r);
      stop.objective = type === "fight" && row > 0 && r() < 0.35 ? "heartland" : "rout";
    }
    if (type === "event") stop.event = pickOne(Object.keys(EVENTS), r);
    return stop;
  }
  const actRows = () => run.map[run.act - 1];
  function reachable() {
    const rows = actRows();
    if (!run.pos) return rows[0].map((_, j) => ({ row: 0, col: j }));
    const here = rows[run.pos.row][run.pos.col];
    return (here.next || []).map((k) => ({ row: run.pos.row + 1, col: k }));
  }

  // ---- starting draft --------------------------------------------------------------------------
  function nextDraftOffer() {
    const pool = leaderDeckPool(run.leader, run.faction);
    const cheap = run.draft.pick < 6;
    const ids = pool.filter((id) => !cheap || (Number(CARD_DB[id].cost) || 0) <= 3);
    run.draft.offer = offerFrom(ids.length >= 3 ? ids : pool, run.deck, 3, rand(`draft|${run.draft.pick}`));
  }
  function draftPick(id) {
    if (!run.draft.offer?.includes(id)) return;
    run.deck.push(id);
    run.draft.pick += 1;
    if (run.draft.pick >= DRAFT_PICKS) {
      run.draft = null;
      run.screen = "map";
    } else nextDraftOffer();
    save();
    view();
  }

  // ---- stops ------------------------------------------------------------------------------------------
  function enterStop(row, col) {
    if (!reachable().some((p) => p.row === row && p.col === col)) return;
    run.pos = { row, col };
    const stop = actRows()[row][col];
    run.history.push(`${run.act}.${row + 1} ${stop.type}`);
    if (stop.type === "camp") run.screen = "camp";
    else if (stop.type === "event") { run.screen = "event"; run.event = { id: stop.event, step: 0 }; }
    else { save(); startFight(stop); return; }
    save();
    view();
  }
  function afterStop() {
    run.reward = null;
    run.event = null;
    run.screen = "map";
    save();
    view();
  }
  function heal(amount) {
    const before = run.hp;
    run.hp = Math.min(run.maxHp, run.hp + Math.max(0, Math.round(amount)));
    return run.hp - before;
  }

  // Rewards: 1 of 3 cards, or skip.
  function offerReward(kind) {
    const r = rand(`reward|${run.act}|${run.pos?.row}|${run.pos?.col}|${kind}`);
    let ids = factionCards(run.faction).map((c) => c.id);
    if (kind === "elite" || kind === "boss") {
      const big = ids.filter((id) => (Number(CARD_DB[id].cost) || 0) >= 4);
      if (big.length >= 3) ids = big;
    }
    let offer = offerFrom(ids, run.deck, 3, r);
    // A boss can offer your faction's Saga.
    const saga = sagaOf(run.faction);
    if (kind === "boss" && saga && !run.deck.includes(saga)) offer = [saga, ...offer.slice(0, 2)];
    run.reward = { kind, offer };
    run.screen = "reward";
  }
  function takeReward(id) {
    if (id && run.reward?.offer?.includes(id)) { run.deck.push(id); run.stats.cardsAdded += 1; }
    afterStop();
  }

  // ---- events (phase 1: three) ---------------------------------------------------------------
  const EVENTS = {
    trader: {
      title: "The Wandering Trader",
      text: "A cart creaks out of the rows, hung with charms from distant lands. \"Something foreign for your deck, friend? First one's free.\"",
      options: () => [
        { label: "Look at the wares", note: "Pick 1 of 3 cards from another faction.", go: () => {
          const r = rand(`trader|${run.act}|${run.pos.row}`);
          const faction = pickOne(FACTIONS.filter((f) => f !== run.faction), r);
          run.reward = { kind: "trader", faction, offer: offerFrom(factionCards(faction).filter((c) => (Number(c.cost) || 0) <= 5).map((c) => c.id), run.deck, 3, r) };
          run.screen = "reward";
        } },
        { label: "Wave it on", note: "Nothing happens.", go: afterStop }
      ]
    },
    well: {
      title: "The Old Well",
      text: "A stone well stands alone in a stubble field. The water is cold and tastes of iron.",
      options: () => [
        { label: "Drink deeply", note: "Heal 4.", go: () => { heal(4); afterStop(); } },
        { label: "Drop a coin and make a wish", note: "Gain 1 maximum Health.", go: () => { run.maxHp += 1; run.hp += 1; afterStop(); } }
      ]
    },
    bargain: {
      title: "The Scarecrow's Bargain",
      text: "The scarecrow's head turns to follow you. \"Leave something behind,\" it rasps, \"or bleed a little and take something better.\"",
      options: () => [
        { label: "Leave something behind", note: "Remove a card from your deck.", go: () => { run.screen = "remove"; } },
        { label: "Bleed a little", note: "Lose 3 Health. Pick 1 of 3 cards costing 4 or more.", disabled: run.hp <= 3, go: () => {
          run.hp -= 3;
          const r = rand(`bargain|${run.act}|${run.pos.row}`);
          const big = factionCards(run.faction).filter((c) => (Number(c.cost) || 0) >= 4).map((c) => c.id);
          run.reward = { kind: "bargain", offer: offerFrom(big, run.deck, 3, r) };
          run.screen = "reward";
        } },
        { label: "Walk on", note: "Nothing happens.", go: afterStop }
      ]
    }
  };
  function removeCard(index) {
    if (run.deck.length <= 8) return;
    run.deck.splice(index, 1);
    afterStop();
  }

  // ---- fights -------------------------------------------------------------------------------------
  function enemyLeaderFor(faction) {
    const ids = Object.values(LEADER_DB).filter((l) => l.faction === faction).map((l) => l.id);
    return ids[0];
  }
  function enemyDeck(faction, act, size, r) {
    const cap = 3 + act;
    const cards = factionCards(faction).filter((c) => (Number(c.cost) || 0) <= cap && c.type !== "Artifact");
    const units = shuffle(cards.filter((c) => c.type === "Unit"), r);
    const spells = shuffle(cards.filter((c) => c.type === "Spell"), r);
    const deck = [];
    const take = (list, n) => { for (const c of list) { if (n <= 0) break; if (copies(deck, c.id) < MAX_COPIES) { deck.push(c.id); n--; } } };
    take(units, Math.ceil(size * 0.65));
    take(spells, size - deck.length);
    take(units, size - deck.length);
    return shuffle(deck, r);
  }
  function startFight(stop) {
    const act = run.act;
    const kind = stop.type;
    const tag = `fight|${act}|${run.pos.row}|${run.pos.col}`;
    const r = rand(tag);
    const enemy = stop.enemy;
    let enemyLeader = enemyLeaderFor(enemy);
    let p2Deck;
    if (kind === "boss") {
      enemyLeader = pickOne(Object.values(LEADER_DB).filter((l) => l.faction === enemy).map((l) => l.id), r);
      const ids = (DECK_DB[`leader_${enemyLeader}`]?.cardIds || []).filter((id) => CARD_DB[id] && !CARD_DB[id].leaderOnlyV161);
      p2Deck = shuffle(ids, r).slice(0, 16 + 4 * act);
    } else {
      p2Deck = enemyDeck(enemy, act, (stop.objective === "heartland" ? 4 : 10) + 2 * (act - 1) + (kind === "elite" ? 2 : 0), r);
    }
    DECK_DB.__run_P1 = { id: "__run_P1", name: "Harvest Run deck", faction: run.faction, targetSize: run.deck.length, cardIds: [...run.deck], drafted: true, harvestRun: true };
    DECK_DB.__run_P2 = { id: "__run_P2", name: kind === "boss" ? `${LEADER_DB[enemyLeader]?.name} (boss)` : `${enemy} warband`, faction: enemy, targetSize: p2Deck.length, cardIds: p2Deck, drafted: true, harvestRun: true };
    const objective = kind === "boss" ? "boss" : (stop.objective || "rout");
    const heartRadius = 1; // the centre and the ring around it: 7 tiles you can physically hold
    const hr = {
      version: VERSION, kind, objective, act, enemy, radius: run.radius, heartRadius,
      resolve: START_RESOLVE, turns: 5 + run.radius - 2 /* 6 / 7 / 8 */,
      standardHealth: 5 + 2 * act + (kind === "elite" ? 3 : 0),
      preplaced: kind === "boss" ? 1 : objective === "heartland" ? 0 : 2 + (act - 1) + (kind === "elite" ? 1 : 0),
      seed: tag, hpAtStart: run.hp
    };
    run.fight = { stop: { ...stop }, hr };
    run.screen = "fight";
    save();
    const cfg = {
      version: `harvest-${VERSION}`, createdAt: new Date().toISOString(),
      p1Faction: run.faction, p1Leader: run.leader, p2Faction: enemy, p2Leader: enemyLeader,
      terrainPreset: "balanced", terrainSeed: `${run.seed}|${tag}`, includeFlood: false,
      startingHandSize: 5, startingMana: 3, devTerrain: false,
      p1Deck: "__run_P1", p2Deck: "__run_P2",
      opponentMode: "bot", botControls: "P2", botSeats: ["P2"], botProfile: "Harvest Run",
      seatCount: 2, harvestRun: hr
    };
    const box = $("setupBotOpponent");
    const was = box ? box.checked : null;
    if (box) box.checked = true;
    if (window.CornPlanner) window.CornPlanner.seatOverride = { P2: { level: run.level } };
    hideOverlay();
    try {
      startConfiguredMatch(cfg);
    } finally {
      if (box && was !== null) box.checked = was;
    }
    if (!state?.matchSetup?.harvestRun) { showOverlay(); run.screen = "map"; save(); view(); return; }
    setUpForces();
    fitCamera();
    try { render(); } catch {}
    hud();
  }

  // The fight's extra rules, all keyed on the match's own setup.
  const fightCfg = () => (typeof state !== "undefined" && state?.matchSetup?.harvestRun) || null;
  function leaderOf(owner) { return state.units.find((u) => u.alive && u.owner === owner && u.type === "Leader") || null; }
  function enemyUnits() { return state.units.filter((u) => u.alive && u.owner === "P2" && u.type !== "Leader"); }
  function freeCell(h) {
    return isPlayableCell(h) && !unitAt(h) && !buildingAt(h) && isPassableTerrain(terrainAt(h)) && terrainAt(h) !== Terrain.WATER;
  }
  function spawnEnemy(cardId, cells) {
    const card = CARD_DB[cardId];
    const cell = cells.find(freeCell);
    if (!card || !cell) return null;
    const unit = makeUnitFromCard(card, "P2", cell);
    unit.remainingAP = unit.move;
    unit.attacksMade = 0;
    state.units.push(unit);
    return unit;
  }
  function enemyUnitIds(faction, cap) {
    return factionCards(faction).filter((c) => c.type === "Unit" && (Number(c.cost) || 0) <= cap).map((c) => c.id);
  }
  function enemyHalfCells(r) {
    const R = boardRadius();
    const cells = mainBoardCells().filter((h) => h.r <= -Math.max(1, Math.floor(R / 2)));
    return shuffle(cells, r);
  }
  function setUpForces() {
    const hr = fightCfg();
    if (!hr) return;
    const r = rng(`${hr.seed}|forces`);
    const me = leaderOf("P1");
    if (me) {
      me.maxHealth = run.maxHp;
      me.health = Math.max(1, Math.min(run.hp, run.maxHp));
    }
    const std = leaderOf("P2");
    if (std && hr.objective !== "boss") {
      // Its own id, so Leader-specific rules (e.g. Thalassa's, matched by id or card id) leave it alone.
      std.id = "p2_war_standard";
      delete std.cardId;
      std.name = "War Standard";
      std.rlStandard = true;
      std.attack = 0; std.move = 0; std.remainingAP = 0; std.range = 0;
      std.health = std.maxHealth = hr.objective === "heartland" ? 99 : hr.standardHealth;
      std.keywords = hr.objective === "heartland" ? { Cloak: 1 } : {};
    }
    if (std && hr.objective === "boss") {
      std.maxHealth += 2 * (hr.act - 1);
      std.health = std.maxHealth;
    }
    const cap = 2 + hr.act;
    const unitIds = enemyUnitIds(hr.enemy, cap);
    const cells = enemyHalfCells(r);
    for (let i = 0; i < hr.preplaced; i++) spawnEnemy(pickOne(unitIds, r), cells);
    if (hr.kind === "elite") {
      const top = factionCards(hr.enemy).filter((c) => c.type === "Unit").sort((a, b) => (Number(b.cost) || 0) - (Number(a.cost) || 0)).slice(0, 4);
      const champion = spawnEnemy(pickOne(top, r).id, cells);
      if (champion) { champion.maxHealth += 2; champion.health += 2; champion.name = `${champion.name} (Elite)`; }
    }
    const goal = {
      rout: "Rout: destroy the War Standard, or leave no enemy Units on the board.",
      heartland: `Hold the Heartland: survive ${hr.turns} turns. Each enemy Unit in the Heartland at the end of an enemy turn costs 1 Resolve (${hr.resolve} left).`,
      boss: `Boss: defeat ${state.units.find((u) => u.owner === "P2" && u.type === "Leader")?.name || "the enemy Leader"}.`
    }[hr.objective];
    log(`Harvest Run — Act ${hr.act}, ${hr.kind}. ${goal}`);
    setMessage(goal);
  }

  function winFight(text) {
    if (state.winner) return;
    state.winner = "P1";
    log(text);
    setMessage(text);
  }
  function loseFight(text) {
    if (state.winner) return;
    state.winner = "P2";
    log(text);
    setMessage(text);
  }

  // Waves for Hold the Heartland: at the start of every enemy turn.
  function spawnWave() {
    const hr = fightCfg();
    const turns = Number(state.players.P2.turnsTaken) || 1;
    // 2, 1, 2, 1, … Units, plus 1 per act after the first.
    const count = (turns % 2 === 1 ? 2 : 1) + (hr.act - 1);
    const r = rng(`${hr.seed}|wave|${turns}`);
    const ids = enemyUnitIds(hr.enemy, 2 + hr.act);
    const tip = v025TipCell("P2");
    const cells = shuffle(allCells().filter((h) => distance(h, tip) <= 3), r).sort((a, b) => distance(a, tip) - distance(b, tip));
    let made = 0;
    for (let i = 0; i < count; i++) if (spawnEnemy(pickOne(ids, r), cells)) made++;
    if (made) log(`A wave of ${made} enemy Unit${made === 1 ? "" : "s"} enters the field.`);
  }
  function inHeart(h, hr) { return distance(h, { q: 0, r: 0 }) <= hr.heartRadius; }
  // Waves march: at the end of each enemy turn, every enemy Unit that didn't attack steps
  // 1 hex toward the centre (the bot doesn't know the objective; this keeps the pressure on).
  function march() {
    const hr = fightCfg();
    const centre = { q: 0, r: 0 };
    let moved = 0;
    const order = enemyUnits().sort((a, b) => distance(a.pos, centre) - distance(b.pos, centre));
    for (const u of order) {
      if (u.attacksMade > 0 || inHeart(u.pos, hr)) continue;
      if (u.statuses?.Root || u.statuses?.Stun || u.statuses?.Freeze) continue;
      const here = distance(u.pos, centre);
      const step = neighbors(u.pos).filter((h) => isMainBoard(h) && freeCell(h) && distance(h, centre) < here)[0];
      if (step) { u.pos = { ...step }; moved++; }
    }
    if (moved) log(`The enemy marches on the Heartland (${moved} Unit${moved === 1 ? "" : "s"} advance 1 hex).`);
  }
  function checkResolve() {
    const hr = fightCfg();
    march();
    const inside = enemyUnits().filter((u) => inHeart(u.pos, hr));
    if (!inside.length) return;
    hr.resolve = Math.max(0, hr.resolve - inside.length);
    log(`${inside.length} enemy Unit${inside.length === 1 ? "" : "s"} in the Heartland: Resolve ${hr.resolve}.`);
    if (hr.resolve <= 0) loseFight("The Heartland is overrun. The fight is lost.");
  }

  const baseStartTurn = startTurn;
  startTurn = function (playerId, first) {
    const hr = fightCfg();
    if (hr && !trial() && !state.winner && playerId === "P1" && hr.objective === "heartland" && (Number(state.players.P1.turnsTaken) || 0) >= hr.turns) {
      winFight(`The Heartland held for ${hr.turns} turns. Victory!`);
      return;
    }
    const result = baseStartTurn.apply(this, arguments);
    if (hr && !trial() && !state.winner && playerId === "P2" && hr.objective === "heartland") spawnWave();
    return result;
  };
  const baseEndTurn = endTurn;
  endTurn = function () {
    const hr = fightCfg();
    if (hr && !trial() && !state.winner) {
      if (state.activePlayer === "P2" && hr.objective === "heartland") checkResolve();
      if (!state.winner && hr.objective === "rout" && state.turnNumber >= 3 && !enemyUnits().length) winFight("The enemy warband is routed. Victory!");
      if (state.winner) { try { bootRender(); } catch {} return; }
    }
    return baseEndTurn.apply(this, arguments);
  };
  // The Heartland's War Standard can't be harmed.
  const baseDealDamage = dealDamage;
  dealDamage = function (source, target, amount, sourceText) {
    if (target?.rlStandard && fightCfg()?.objective === "heartland") return baseDealDamage.call(this, source, target, 0, sourceText);
    return baseDealDamage.apply(this, arguments);
  };

  // ---- board size --------------------------------------------------------------------------------
  // The main board shrinks to the run's radius; player zones move in with the edge and the
  // Mana Wells sit one hex in from the left and right edges.
  let pendingRadius = null;
  const fightRadius = () => {
    const r = pendingRadius || fightCfg()?.radius || null;
    return r && r !== 5 ? r : null;
  };
  const baseBoardRadius = boardRadius;
  boardRadius = function () { return fightRadius() || baseBoardRadius(); };
  if (typeof msZoneCells === "function") {
    const baseZoneCells = msZoneCells;
    msZoneCells = function (owner, n) {
      const cells = baseZoneCells.apply(this, arguments);
      const R = fightRadius();
      if (!R || (n ?? msSeatCount()) !== 2) return cells;
      const d = 5 - R;
      return cells.map((h) => (owner === "P1" ? { q: h.q + d, r: h.r - d } : owner === "P2" ? { q: h.q - d, r: h.r + d } : h));
    };
  }
  function clearZoneCache() {
    try { for (const k of Object.keys(msZoneKeyCache)) delete msZoneKeyCache[k]; } catch {}
  }
  if (typeof v061ManaWells === "function") {
    const baseWells = v061ManaWells;
    v061ManaWells = function () {
      const R = fightRadius();
      if (!R) return baseWells.apply(this, arguments);
      return [
        { id: "left_mana_well", name: "Left Mana Well", q: -(R - 1), r: 0 },
        { id: "right_mana_well", name: "Right Mana Well", q: R - 1, r: 0 }
      ].map((w) => ({ ...w, pos: { q: w.q, r: w.r } }));
    };
  }
  if (typeof v053ViewBoxFor === "function") {
    const baseView = v053ViewBoxFor;
    v053ViewBoxFor = function () {
      const box = baseView.apply(this, arguments);
      const R = fightRadius();
      if (!R) return box;
      const [x, y, w, h] = String(box).split(/\s+/).map(Number);
      const k = (R + 3.8) / 8.8;
      const cx = x + w / 2, cy = y + h / 2;
      return [cx - (w * k) / 2, cy - (h * k) / 2, w * k, h * k].map(Math.round).join(" ");
    };
  }
  function fitCamera() {
    try { const board = $("boardSvg"); if (board && typeof v053ViewBoxFor === "function") board.setAttribute("viewBox", v053ViewBoxFor()); } catch {}
  }
  let presenceRadius = null;
  const baseStart = startConfiguredMatch;
  startConfiguredMatch = function (config) {
    const R = config?.harvestRun?.radius;
    pendingRadius = R && R !== 5 ? R : null;
    clearZoneCache();
    if (!config?.harvestRun && window.CornPlanner) window.CornPlanner.seatOverride = null;
    // In a run the Heartland is the centre and its ring (7 tiles), drawn and scored as usual.
    const presence = window.CornLeaderPresence?.tuning;
    if (presence) {
      if (presenceRadius == null) presenceRadius = presence.radius;
      presence.radius = config?.harvestRun ? 1 : presenceRadius;
    }
    try {
      return baseStart.apply(this, arguments);
    } finally {
      pendingRadius = null;
      clearZoneCache();
      if (!config?.harvestRun) { fitCamera(); hud(); }
    }
  };

  // ---- end of a fight -----------------------------------------------------------------------------
  const baseRender = render;
  render = function () {
    const result = baseRender.apply(this, arguments);
    const hr = fightCfg();
    if (hr && !trial()) {
      hud();
      if (state.winner && !state.rlHandled && run?.screen === "fight") {
        state.rlHandled = true;
        setTimeout(finishFight, 1600);
      }
    }
    return result;
  };
  function finishFight() {
    const hr = fightCfg();
    if (!run || run.screen !== "fight" || !hr) return;
    if (window.CornPlanner) window.CornPlanner.seatOverride = null;
    const me = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    const won = state.winner === "P1" && me && me.alive;
    run.fight = null;
    if (!won) {
      run.hp = 0;
      run.screen = "over";
      run.endedAt = new Date().toISOString();
      save();
      showOverlay();
      view();
      return;
    }
    run.hp = Math.max(1, Math.min(run.maxHp, me.health));
    run.stats.fights += 1;
    if (hr.kind === "elite") run.stats.elites += 1;
    if (hr.kind === "boss") {
      run.stats.bosses += 1;
      heal((run.maxHp - run.hp) / 2);
    }
    offerReward(hr.kind);
    save();
    showOverlay();
    view();
  }
  function claimReward(id) {
    const wasBoss = run.reward?.kind === "boss";
    takeReward(id);
    if (wasBoss) {
      if (run.act >= run.acts) { run.screen = "won"; run.endedAt = new Date().toISOString(); }
      else { run.act += 1; run.pos = null; run.screen = "map"; }
      save();
      view();
    }
  }
  function abandonFight() {
    if (!fightCfg() || state.winner) return;
    if (!confirm("Abandon this fight? It counts as a loss and ends the run.")) return;
    loseFight("You abandon the fight.");
    try { bootRender(); } catch {}
  }

  // ---- in-fight HUD ---------------------------------------------------------------------------------
  function hud() {
    let el = $("hrHud");
    const hr = fightCfg();
    if (!hr || !run) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "hrHud";
      document.body.appendChild(el);
      el.addEventListener("click", (e) => { if (e.target.closest("[data-hr-abandon]")) abandonFight(); });
    }
    el.hidden = false;
    const title = { fight: "Fight", elite: "Elite", boss: "Boss" }[hr.kind] || "Fight";
    let goal = "";
    if (hr.objective === "rout") goal = `<b>Rout:</b> destroy the War Standard (${leaderOf("P2")?.health ?? 0} Health) or every enemy Unit (${enemyUnits().length} left).`;
    if (hr.objective === "heartland") goal = `<b>Hold the Heartland:</b> survive to the end of turn ${hr.turns} (now ${Math.min(hr.turns, Number(state.players.P1.turnsTaken) || 0)}). Resolve <b>${hr.resolve}</b>: each enemy Unit in the Heartland at the end of an enemy turn costs 1.`;
    if (hr.objective === "boss") goal = `<b>Boss:</b> defeat ${esc(leaderOf("P2")?.name || "the enemy Leader")}.`;
    el.innerHTML = `<div><b>Harvest Run</b> · Act ${hr.act} · ${title}</div><div class="hr-goal">${goal}</div><div>Leader Health carries to the next fight.</div><button type="button" data-hr-abandon>Abandon fight</button>`;
  }

  // ---- overlay UI ----------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    #hrOverlay { position: fixed; inset: 0; z-index: 9500; overflow: auto; color: #f3e7c9;
      background: radial-gradient(ellipse at top, #3a2c14 0%, #17110a 60%, #0c0905 100%); font: 14px/1.4 system-ui, sans-serif; }
    #hrOverlay[hidden] { display: none; }
    #hrOverlay .hr-wrap { max-width: 1040px; margin: 0 auto; padding: 22px 18px 60px; }
    #hrOverlay h2 { font: 700 30px/1.1 Georgia, serif; margin: 0 0 4px; color: #f6d77a; }
    #hrOverlay h3 { font: 700 19px Georgia, serif; margin: 18px 0 8px; color: #f6d77a; }
    #hrOverlay .hr-sub { opacity: .8; margin: 0 0 14px; }
    #hrOverlay .hr-bar { display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center; padding: 8px 12px; border: 1px solid #6b5426; border-radius: 8px; background: rgba(0,0,0,.35); margin-bottom: 14px; }
    #hrOverlay .hr-bar b { color: #f6d77a; }
    #hrOverlay button { font: 600 14px system-ui, sans-serif; color: #1b1308; background: #e9c25e; border: 0; border-radius: 6px; padding: 8px 14px; cursor: pointer; }
    #hrOverlay button.ghost { background: transparent; color: #f3e7c9; border: 1px solid #8a6d33; }
    #hrOverlay button:disabled { opacity: .45; cursor: default; }
    #hrOverlay .hr-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    #hrOverlay .hr-setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
    #hrOverlay .hr-setup label { display: grid; gap: 4px; font-weight: 600; }
    #hrOverlay .hr-setup select, #hrOverlay .hr-setup input { font: 14px system-ui; }
    #hrOverlay .hr-setup output { font-weight: 400; opacity: .85; }
    #hrOverlay .hr-leaders { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    #hrOverlay .hr-leader { width: 132px; padding: 6px; border-radius: 8px; border: 2px solid transparent; background: rgba(0,0,0,.35); color: inherit; text-align: center; font-weight: 600; }
    #hrOverlay .hr-leader img { width: 100%; aspect-ratio: 2/3; object-fit: cover; border-radius: 5px; display: block; margin-bottom: 4px; }
    #hrOverlay .hr-leader.on { border-color: #f6d77a; }
    #hrOverlay .hr-cards { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; margin: 10px 0; }
    #hrOverlay .hr-card { width: 232px; border-radius: 10px; overflow: hidden; background: #241a0d; border: 2px solid #6b5426; color: inherit; padding: 0; text-align: left; font-weight: 400; cursor: pointer; }
    #hrOverlay .hr-card:hover { border-color: #f6d77a; transform: translateY(-2px); }
    #hrOverlay .hr-card img { width: 100%; height: 180px; object-fit: cover; display: block; background: #000; }
    #hrOverlay .hr-card .hr-c-body { padding: 8px 10px 10px; }
    #hrOverlay .hr-card .hr-c-name { font: 700 15px Georgia, serif; color: #f6d77a; display: flex; justify-content: space-between; gap: 6px; }
    #hrOverlay .hr-card .hr-c-cost { background: #2f6fb8; color: #fff; border-radius: 50%; min-width: 24px; height: 24px; display: inline-grid; place-items: center; font: 700 13px system-ui; }
    #hrOverlay .hr-card .hr-c-type { font-size: 12px; opacity: .75; margin: 2px 0 4px; }
    #hrOverlay .hr-card .hr-c-text { font-size: 13.5px; }
    #hrOverlay .hr-deck { display: flex; flex-wrap: wrap; gap: 6px; }
    #hrOverlay .hr-chip { padding: 3px 8px; border-radius: 12px; background: rgba(0,0,0,.4); border: 1px solid #6b5426; font-size: 12.5px; color: inherit; font-weight: 400; }
    #hrOverlay button.hr-chip:hover { border-color: #ff8a6b; }
    #hrOverlay .hr-map { display: block; margin: 0 auto; max-width: 100%; }
    #hrOverlay .hr-map .node { cursor: default; }
    #hrOverlay .hr-map .node.open { cursor: pointer; }
    #hrOverlay .hr-map .node.open circle { stroke: #f6d77a; stroke-width: 3; animation: hrPulse 1.4s ease-in-out infinite; }
    #hrOverlay .hr-map .node.past circle { opacity: .45; }
    #hrOverlay .hr-map .node.here circle { stroke: #fff; stroke-width: 4; }
    @keyframes hrPulse { 50% { stroke-width: 6; } }
    #hrOverlay .hr-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; justify-content: center; font-size: 13px; opacity: .85; margin: 6px 0 0; }
    #hrOverlay .hr-panel { border: 1px solid #6b5426; border-radius: 10px; background: rgba(0,0,0,.35); padding: 16px 18px; max-width: 640px; margin: 18px auto; }
    #hrOverlay .hr-panel p { margin: 0 0 12px; }
    #hrOverlay .hr-opt { display: grid; gap: 8px; }
    #hrOverlay .hr-opt button { text-align: left; }
    #hrOverlay .hr-opt small { display: block; font-weight: 400; opacity: .8; }
    /* The game's own button styles are strong; the run screens keep their own look. */
    #hrOverlay button { background-image: none !important; background-color: #e9c25e !important; color: #1b1308 !important; box-shadow: none !important; text-shadow: none !important; }
    #hrOverlay button.ghost, #hrOverlay button.hr-chip { background-color: transparent !important; color: #f3e7c9 !important; }
    #hrOverlay button.hr-leader { background-color: rgba(0,0,0,.35) !important; color: #f3e7c9 !important; }
    #hrOverlay button.hr-card { background-color: #241a0d !important; color: #f3e7c9 !important; }
    #hrHud button { background-image: none !important; background-color: transparent !important; color: #f3e7c9 !important; }
    #hrHud { position: fixed; right: 64px; top: 96px; z-index: 1000; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; max-width: 250px;
      padding: 10px 12px; border-radius: 10px; background: rgba(20, 14, 6, .9); border: 1px solid #8a6d33; color: #f3e7c9; font: 13px/1.35 system-ui, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,.4); }
    #hrHud .hr-goal { font-size: 13px; }
    @media (max-width: 900px) { #hrHud { right: auto; left: 50%; top: 4px; transform: translateX(-50%); flex-direction: row; flex-wrap: wrap; max-width: 96vw; padding: 5px 10px; font-size: 12px; } }
    #hrHud[hidden] { display: none; }
    #hrHud b { color: #f6d77a; }
    #hrHud button { font: 600 12px system-ui; padding: 3px 9px; border-radius: 10px; border: 1px solid #8a6d33; background: transparent; color: #f3e7c9; cursor: pointer; }
    #hrEntry { background: linear-gradient(#e9c25e, #b98b2c); color: #1b1308; font-weight: 700; }
  `;
  document.head.appendChild(style);

  let overlay = null;
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "hrOverlay";
    overlay.hidden = true;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", onClick);
    overlay.addEventListener("input", onInput);
    return overlay;
  }
  function showOverlay() { ensureOverlay().hidden = false; }
  function hideOverlay() { ensureOverlay().hidden = true; }

  function cardHtml(id, attrs) {
    const c = CARD_DB[id];
    if (!c) return "";
    let art = "";
    try { art = window.CornArtLookup?.painting(id, c) || c.artOnlySrc || ""; } catch {}
    const stats = c.type === "Unit" ? ` · ${c.attack}/${c.health}${c.range > 1 ? ` · Range ${c.range}` : ""}` : "";
    const saga = isSaga(c) ? " · Saga" : "";
    return `<button type="button" class="hr-card" ${attrs}>
      ${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}
      <div class="hr-c-body"><div class="hr-c-name"><span>${esc(c.name)}</span><span class="hr-c-cost">${esc(c.cost ?? 0)}</span></div>
      <div class="hr-c-type">${esc(c.faction)} ${esc(c.type)}${stats}${saga}</div>
      <div class="hr-c-text">${esc(c.text || "")}</div></div></button>`;
  }
  function deckChips(clickable) {
    const counts = new Map();
    run.deck.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    const sorted = [...counts.entries()].sort((a, b) => (CARD_DB[a[0]]?.cost || 0) - (CARD_DB[b[0]]?.cost || 0) || String(CARD_DB[a[0]]?.name).localeCompare(CARD_DB[b[0]]?.name));
    return `<div class="hr-deck">${sorted.map(([id, n]) => {
      const c = CARD_DB[id];
      const label = `${esc(c?.cost ?? "")} · ${esc(c?.name || id)}${n > 1 ? ` ×${n}` : ""}`;
      return clickable ? `<button type="button" class="hr-chip" data-hr-remove="${esc(id)}">${label}</button>` : `<span class="hr-chip" title="${esc(c?.text || "")}">${label}</span>`;
    }).join("")}</div>`;
  }
  function statusBar() {
    const L = LEADER_DB[run.leader];
    return `<div class="hr-bar"><span><b>${esc(L?.name || run.leader)}</b> · ${esc(run.faction)}</span>
      <span>Health <b>${run.hp}/${run.maxHp}</b></span><span>Act <b>${run.act}/${run.acts}</b></span>
      <span>Deck <b>${run.deck.length}</b></span><span>Board ${SIZES[run.radius]}</span><span>${LEVELS[run.level]} bot</span>
      <span>Fights won <b>${run.stats.fights}</b></span></div>`;
  }

  // Setup screen state (not saved until the run starts).
  const setupState = { faction: "Humanum", leader: null, radius: 4, acts: 2, perAct: 5, level: "normal" };
  function leadersFor(faction) { return Object.values(LEADER_DB).filter((l) => l.faction === faction); }
  function viewSetup() {
    const s = setupState;
    const leaders = leadersFor(s.faction);
    if (!leaders.some((l) => l.id === s.leader)) s.leader = leaders[0]?.id || null;
    // About 70% of stops are fights; a fight is ~4 / 5 / 6.5 minutes by board size, plus the Boss.
    const perFight = s.radius === 3 ? 4 : s.radius === 4 ? 5 : 6.5;
    const minutes = Math.round(s.acts * ((s.perAct * 0.7 + 1.5) * perFight + 2));
    return `<div class="hr-wrap"><h2>Harvest Run</h2>
      <p class="hr-sub">A run of short fights against the bot. Draft a small deck, choose your path, and keep your Leader alive: wounds carry from fight to fight.</p>
      <div class="hr-setup">
        <label>Faction<select data-hr-set="faction">${FACTIONS.map((f) => `<option ${f === s.faction ? "selected" : ""}>${f}</option>`).join("")}</select></label>
        <label>Difficulty<select data-hr-set="level">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}" ${k === s.level ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Board size <output>${SIZES[s.radius]} (radius ${s.radius})</output><input type="range" min="3" max="5" step="1" value="${s.radius}" data-hr-set="radius"></label>
        <label>Run length <output>${s.acts} act${s.acts === 1 ? "" : "s"}</output><input type="range" min="1" max="3" step="1" value="${s.acts}" data-hr-set="acts"></label>
        <label>Stops per act <output>${s.perAct} before the Camp and Boss</output><input type="range" min="4" max="6" step="1" value="${s.perAct}" data-hr-set="perAct"></label>
        <label>Estimated length <output>about ${minutes} minutes</output></label>
      </div>
      <h3>Leader</h3>
      <div class="hr-leaders">${leaders.map((l) => {
        let art = "";
        try { art = window.CornArtLookup?.painting(l.id, l) || ""; } catch {}
        return `<button type="button" class="hr-leader ${l.id === s.leader ? "on" : ""}" data-hr-leader="${esc(l.id)}">${art ? `<img src="${esc(art)}" alt="">` : ""}${esc(l.name)}<br><small>Health ${esc(l.health ?? 12)}</small></button>`;
      }).join("")}</div>
      <div class="hr-row" style="margin-top:20px"><button type="button" data-hr-go="begin">Begin the run</button><button type="button" class="ghost" data-hr-go="close">Back to Match Setup</button></div>
    </div>`;
  }
  function viewDraft() {
    return `<div class="hr-wrap">${statusBar()}<h2>Starting draft</h2>
      <p class="hr-sub">Pick ${run.draft.pick + 1} of ${DRAFT_PICKS}. Cards come from ${esc(LEADER_DB[run.leader]?.name)}'s deck${run.draft.pick < 6 ? "; the first six picks cost 3 or less" : ""}.</p>
      <div class="hr-cards">${run.draft.offer.map((id) => cardHtml(id, `data-hr-draft="${esc(id)}"`)).join("")}</div>
      ${run.deck.length ? `<h3>Your deck so far</h3>${deckChips(false)}` : ""}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="abandon">Abandon run</button></div></div>`;
  }
  const ICON = { fight: "⚔", elite: "☠", camp: "🔥", event: "?", boss: "♛" };
  const COLOR = { fight: "#7a5a2a", elite: "#8b2a2a", camp: "#2f6b3a", event: "#3c4f8a", boss: "#6b2a7a" };
  function stopLabel(s) {
    if (s.type === "fight") return `Fight: ${s.objective === "heartland" ? "Hold the Heartland" : "Rout"} vs ${s.enemy}`;
    if (s.type === "elite") return `Elite vs ${s.enemy}`;
    if (s.type === "boss") return `Boss: ${s.enemy} Leader`;
    if (s.type === "camp") return "Camp";
    return "Event";
  }
  function viewMap() {
    const rows = actRows();
    const W = 640, rowH = 74, H = rows.length * rowH + 30;
    const pos = (i, j) => ({ x: ((j + 0.5) / rows[i].length) * W, y: H - 30 - i * rowH });
    const open = reachable();
    const isOpen = (i, j) => open.some((p) => p.row === i && p.col === j);
    let lines = "", nodes = "";
    rows.forEach((row, i) => row.forEach((s, j) => {
      const a = pos(i, j);
      for (const k of s.next || []) {
        const b = pos(i + 1, k);
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#8a6d33" stroke-width="2" stroke-dasharray="5 5" opacity=".7"/>`;
      }
    }));
    rows.forEach((row, i) => row.forEach((s, j) => {
      const a = pos(i, j);
      const here = run.pos && run.pos.row === i && run.pos.col === j;
      const past = run.pos && i <= run.pos.row && !here;
      const cls = `node ${isOpen(i, j) ? "open" : ""} ${here ? "here" : ""} ${past ? "past" : ""}`;
      const r = s.type === "boss" ? 26 : 20;
      nodes += `<g class="${cls}" ${isOpen(i, j) ? `data-hr-stop="${i},${j}"` : ""}><title>${esc(stopLabel(s))}</title>
        <circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${COLOR[s.type]}" stroke="#2a1f0e" stroke-width="2"/>
        <text x="${a.x}" y="${a.y + 6}" text-anchor="middle" font-size="${s.type === "boss" ? 22 : 17}" fill="#fff" style="pointer-events:none">${ICON[s.type]}</text>
        ${s.objective === "heartland" ? `<text x="${a.x}" y="${a.y + r + 13}" text-anchor="middle" font-size="11" fill="#f3e7c9" style="pointer-events:none">Heartland</text>` : ""}</g>`;
    }));
    return `<div class="hr-wrap">${statusBar()}<h2>Act ${run.act}</h2>
      <p class="hr-sub">Choose your next stop (the glowing ones). Hover a stop to see what it is.</p>
      <svg class="hr-map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${lines}${nodes}</svg>
      <div class="hr-legend"><span>⚔ Fight</span><span>☠ Elite</span><span>🔥 Camp</span><span>? Event</span><span>♛ Boss</span><span>"Heartland" = Hold the Heartland</span></div>
      <div class="hr-row" style="justify-content:center;margin:14px 0">${open.map((p) => `<button type="button" class="ghost" data-hr-stop="${p.row},${p.col}">${esc(stopLabel(rows[p.row][p.col]))}</button>`).join("")}</div>
      <h3>Your deck (${run.deck.length})</h3>${deckChips(false)}
      <div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="close">Back to Match Setup</button><button type="button" class="ghost" data-hr-go="abandon">Abandon run</button></div></div>`;
  }
  function viewReward() {
    const rw = run.reward;
    const head = { fight: "Victory!", elite: "Elite defeated!", boss: "Boss defeated!", trader: "The Trader's wares", bargain: "The Scarecrow's price" }[rw.kind] || "Reward";
    const note = rw.kind === "boss" ? `Your Leader heals half of its wounds (Health ${run.hp}/${run.maxHp}).` : rw.kind === "trader" ? `${esc(rw.faction)} cards. Off-faction cards only reach a run this way.` : `Health ${run.hp}/${run.maxHp}.`;
    return `<div class="hr-wrap">${statusBar()}<h2>${head}</h2><p class="hr-sub">${note} Add 1 card to your deck, or skip.</p>
      <div class="hr-cards">${rw.offer.map((id) => cardHtml(id, `data-hr-reward="${esc(id)}"`)).join("")}</div>
      <div class="hr-row" style="justify-content:center"><button type="button" class="ghost" data-hr-reward="">Skip</button></div></div>`;
  }
  function viewCamp() {
    const amount = Math.ceil(run.maxHp * 0.3);
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><h2>Camp</h2>
      <p>A fire in the lee of the corn. You can rest, or thin out your deck.</p>
      <div class="hr-opt">
        <button type="button" data-hr-camp="rest" ${run.hp >= run.maxHp ? "disabled" : ""}>Rest<small>Heal ${amount} (to ${Math.min(run.maxHp, run.hp + amount)}/${run.maxHp}).</small></button>
        <button type="button" data-hr-camp="trim" ${run.deck.length <= 8 ? "disabled" : ""}>Trim the deck<small>Remove 1 card.</small></button>
        <button type="button" class="ghost" data-hr-camp="enchant" disabled>Enchant a card<small>Coming in the next update.</small></button>
      </div></div></div>`;
  }
  function viewEvent() {
    const ev = EVENTS[run.event.id];
    const opts = ev.options();
    return `<div class="hr-wrap">${statusBar()}<div class="hr-panel"><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p>
      <div class="hr-opt">${opts.map((o, i) => `<button type="button" data-hr-event="${i}" ${o.disabled ? "disabled" : ""}>${esc(o.label)}<small>${esc(o.note)}</small></button>`).join("")}</div></div></div>`;
  }
  function viewRemove() {
    return `<div class="hr-wrap">${statusBar()}<h2>Remove a card</h2><p class="hr-sub">Click a card to remove one copy. Your deck can't go below 8 cards.</p>
      ${deckChips(true)}<div class="hr-row" style="margin-top:16px"><button type="button" class="ghost" data-hr-go="map">Keep them all</button></div></div>`;
  }
  function viewEnd(won) {
    return `<div class="hr-wrap"><div class="hr-panel" style="max-width:720px"><h2>${won ? "The harvest is in!" : "The run is over"}</h2>
      <p>${won ? `You cleared all ${run.acts} act${run.acts === 1 ? "" : "s"} with ${esc(LEADER_DB[run.leader]?.name)}.` : `${esc(LEADER_DB[run.leader]?.name)} fell in Act ${run.act}.`}
      Fights won: <b>${run.stats.fights}</b> (elites ${run.stats.elites}, bosses ${run.stats.bosses}). Cards added: ${run.stats.cardsAdded}.</p>
      <h3>Final deck (${run.deck.length})</h3>${deckChips(false)}
      <div class="hr-row" style="margin-top:18px"><button type="button" data-hr-go="new">New run</button><button type="button" class="ghost" data-hr-go="finish">Back to Match Setup</button></div></div></div>`;
  }
  function view() {
    const el = ensureOverlay();
    if (!run) { el.innerHTML = viewSetup(); return; }
    const screen = run.screen;
    if (screen === "draft") el.innerHTML = viewDraft();
    else if (screen === "map") el.innerHTML = viewMap();
    else if (screen === "reward") el.innerHTML = viewReward();
    else if (screen === "camp") el.innerHTML = viewCamp();
    else if (screen === "event") el.innerHTML = viewEvent();
    else if (screen === "remove") el.innerHTML = viewRemove();
    else if (screen === "over") el.innerHTML = viewEnd(false);
    else if (screen === "won") el.innerHTML = viewEnd(true);
    else if (screen === "fight") {
      // A fight in progress can't be restored after a reload: replay it from its start.
      if (!fightCfg()) {
        run.hp = run.fight?.hr?.hpAtStart ?? run.hp;
        const stop = run.fight?.stop;
        run.fight = null;
        if (stop && run.pos) { run.history.push("fight restarted"); save(); startFight(stop); return; }
        run.screen = "map"; save(); view();
        return;
      }
      hideOverlay();
    }
  }

  function onInput(e) {
    const key = e.target.dataset.hrSet;
    if (!key) return;
    const v = e.target.value;
    setupState[key] = ["radius", "acts", "perAct"].includes(key) ? Number(v) : v;
    view();
  }
  function onClick(e) {
    const t = e.target.closest("button, [data-hr-stop]");
    if (!t) return;
    const d = t.dataset;
    if (d.hrLeader) { setupState.leader = d.hrLeader; view(); return; }
    if (d.hrDraft) return draftPick(d.hrDraft);
    if (d.hrStop) { const [i, j] = d.hrStop.split(",").map(Number); return enterStop(i, j); }
    if (d.hrReward !== undefined) return claimReward(d.hrReward || null);
    if (d.hrEvent !== undefined) { const o = EVENTS[run.event.id].options()[Number(d.hrEvent)]; if (o && !o.disabled) { o.go(); if (run.screen !== "fight") { save(); view(); } } return; }
    if (d.hrRemove) { const i = run.deck.indexOf(d.hrRemove); if (i >= 0) removeCard(i); return; }
    if (d.hrCamp === "rest") { heal(run.maxHp * 0.3); return afterStop(); }
    if (d.hrCamp === "trim") { run.screen = "remove"; save(); return view(); }
    const go = d.hrGo;
    if (go === "begin") {
      if (!setupState.leader) return;
      newRun({ ...setupState });
      return view();
    }
    if (go === "close") { hideOverlay(); return; }
    if (go === "map") { afterStop(); return; }
    if (go === "abandon") {
      if (!confirm("Abandon this run? It can't be resumed.")) return;
      run = null; save(); view(); return;
    }
    if (go === "new") { run = null; save(); view(); return; }
    if (go === "finish") { run = null; save(); hideOverlay(); try { showSetupScreen(true); } catch {} return; }
  }

  // ---- entry point on the Match Setup screen --------------------------------------------------
  function syncEntryButton() {
    const btn = $("hrEntry");
    if (btn) btn.textContent = run && !["over", "won"].includes(run.screen) ? "Resume Harvest Run" : "Harvest Run";
  }
  function openRun() {
    if (run && run.screen === "fight" && fightCfg()) { try { showSetupScreen(false); } catch {} hideOverlay(); return; }
    showOverlay();
    view();
  }
  function installEntry() {
    if ($("hrEntry")) return;
    const start = $("setupStartBtn");
    if (!start) return;
    const btn = document.createElement("button");
    btn.id = "hrEntry";
    btn.type = "button";
    btn.title = "Single-player roguelike: a run of short fights against the bot";
    btn.addEventListener("click", openRun);
    start.insertAdjacentElement("afterend", btn);
    syncEntryButton();
  }
  installEntry();
  document.addEventListener("DOMContentLoaded", installEntry);

  window.CornHarvestRun = {
    version: VERSION,
    get run() { return run; },
    open: openRun,
    newRun: (opts) => { newRun({ ...setupState, ...opts }); view(); return run; },
    draftPick, enterStop, claimReward, reachable,
    finishFight, fightCfg, factionCards, buildAct, EVENTS
  };
})();
