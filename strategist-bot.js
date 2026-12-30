// v0.193 — Strategist: a stronger single-player opponent.
//
// Runs beside the Planner (planner-bot.js) as one more difficulty level, "strategist". The old
// levels are unchanged and can still be picked. Like the Planner it tries everything against the real
// rules on throw-away copies of the match, so new cards need no bot code. What is different:
//
//   1. Whole walks. The Planner moves one hex per choice and looks two choices ahead, so it can't
//      see "walk three hexes, then attack". Here a walk, with or without an attack at the end, is one
//      choice, and the search strings choices together to the end of the turn.
//   2. True threats. Attacking costs 1 AP, and Mountains, Water and other Units block the way. Reach
//      is walked out on the real board, and hits count Armour and Shield.
//   3. Leader kills. When enough damage is in reach, it searches only for a kill this turn, Spells
//      included, and plays the whole line it finds.
//   4. No walking into a kill. Before it settles on a turn it looks for your kill on its Leader, and
//      drops any line that allows one if there is another.
//   5. A plan for the turn: race, siege, defend or develop. How many turns each side needs to bring
//      the other's Leader down points to one, but up to three compete: each finds its best lines, and
//      those are played on into your reply before one is picked. The plan carries over between turns.
//      (The idea is from Prismata's bot, which lets small rule sets propose and a search decide.)
//   6. Your reply: the best attacks your Units on the board can make, not the cards in your hand.
//   7. The march (v0.202): with clearly the bigger army it brings all of it forward, as one choice, to where it can win.
//   8. Trap sense: it can't see hidden Glass Traps. It knows how many are out (the log says so) and
//      avoids walking over Sand that could hide one.
//
// Like the Planner, it plays with full knowledge of both hands, and the reply check draws your real
// next card. No network, no AI calls.
//
// It is the standard opponent since v0.195: "Strategist" in the setup screen's Bot difficulty, or CornPlanner.setSetting({ level: "strategist" }).
// Bot against bot: CornPlanner.seatOverride = { P1: { level: "strategist" }, P2: { level: "normal" } }
(function () {
  "use strict";
  const P = window.CornPlanner;
  if (!P || !P.internals || !P.planners) return;
  const { sandbox, runStep, pending, clickTargets, attackOf, terrainScore, harvestScore, weightsFor } = P.internals;

  const LEVEL = "strategist";
  // depth, beam, reply...: only used if the old Planner has to finish a turn for this level.
  P.LEVELS[LEVEL] = { label: "Strategist", depth: 3, beam: 5, reply: true, replyCandidates: 4, noise: 0, budgetMs: 600 };

  const tuning = {
    mind: 1,          // how much the learned judgement counts against the hand-made score (0 to 1)
    peek: 1,          // 1: it knows the cards you hold, and what each side draws next, like the old Planner. 0: it guesses
    think: 1,         // thinking time, as a multiple of the level's budget
    beam: 5,          // lines kept at each step
    maxDepth: 14,     // choices in one turn's line
    widest: 4,        // with time left it looks again, each time at more hexes and targets: at most this often
    reuse: 26,        // how many of the best first choices are tried again later in the line
    killShare: 0.6,   // extra thinking time for a Leader kill, as a share of the budget
    replyShare: 1,  // and for checking your reply
    replyLines: 10,   // lines checked against your kill at most
    sureLines: 3,     // of these, how many get a full check however slow the computer is
    sureTrials: 90,   // and how many tries a full check has at least
    plans: 3,         // plans that compete at the start of a turn
    finalists: 2,     // lines of each plan that are played on into your reply
    deepen: 24,       // with time left, up to this many more lines are played on into your reply as well
    turnCap: 4000,    // a long turn thinks less about its later choices: once half of this many ms is spent it slows down, to a quarter each at this many (0: never)
    slice: 16,        // in play it thinks for this many ms at a time and lets the page draw in between (0: all in one go)
    early: 1,         // and starts on its next choice while the last one is still being shown
    look: 0.5,        // how much the position after your reply counts against the one before it
    replyTries: 6,    // attacks tried for each step of your reply
    replySteps: 5,    // and how many of them you get to make
    replyCards: 5,    // cards from a guessed hand tried at each step (0: attacks only)
    trust: 4,         // head start of the plan the clocks point to
    exposure: 0.8,    // how much of a Unit that can be killed next turn is counted as lost
    menace: 0.3,      // how much of a kill threatened for next turn is counted as won
    race: 70,         // worth of being one turn from killing the Leader
    press: 0,         // how hard it goes for the Leader once its army is the bigger one
    stir: 0.1,        // and how much of that it does anyway, so Units don't stand about
    siege: 0,         // the same push, only for a side that is clearly ahead, growing from round 12 (a lead that never marches wins nothing)
    march: 1.5,       // v0.202: what each hex nearer to their Leader is worth to each of my Units, once my army is clearly the bigger one
    legend: 0,        // what Skidbladnir's Legend Tokens are worth before the 15th wins. Off: at 1 he won 2 of 12 test games, at 0 he won 4 of the same 12 (his half was still rounded up)
    alarm: 1,       // thinking time when you can kill its Leader next turn, as a multiple
    corner: 0,        // how much a Leader counts that can't get away: theirs next turn, or mine the turn after
    ahead: 1,         // 1: your reply also moves Units and your Leader about, and then I get to strike back. 0: attacks and cards only
    replyMoves: 6,    // moves tried for each step of your reply
    follow: 3,        // and how many attacks of mine after it are played out
    together: 0,      // Units within reach of yours count as less lost with friends near enough to hit back, and as more lost alone
    rear: 0,          // what it costs to leave Units standing far behind the fighting
    sureKill: 0,      // tries it always spends looking for a Leader kill when one looks possible, however slow the device
    sight: 0,         // 1: knows what changes a Unit's reach next turn: Sandbound, Tailwind, a ranged Unit's free step, cover, Fused, a Perch it must leave
    setup: 0,         // how much it counts that the ground is ready for my Leader: Sand under Sehkara, Flame for Karzul's Units…
    kingHit: 1,       // v0.205: how much he wants to have struck somebody this turn
    kingFar: 1,       // v0.205: how much he marches towards enemies that are still far away
    king: 5,          // v0.205: how much Karzul wants to be where he can fight
    muster: 1,        // v0.207: how much Darius wants to stand ahead of his player zone, to call Units to his side
    moult: 1,         // v0.205: what a Hatchling is worth while a Hydra in hand waits for it
    plate: 1.1,       // v0.206: what each Plate on a Unit is worth (a point of Health is 1.4)
    wearing: 1,       // v0.206: 1: it knows that Plate wears off with every fight. 0: it takes it for Armour that lasts
    plateWears: 0.5,  // v0.206: how much less than Armour it counts for in the learned judgement, which knows only Armour that lasts
    forge: 13,        // v0.206: the most a Construct may be worth (Attack x 2.2 + Health x 1.4) to be melted into an Armoury
    draw: 0,          // what drawing cards is worth (the learned judgement knows nothing of cards in hand)
    wander: 0         // practice games only: how often to play another good line, to see more kinds of position
  };
  const PLANS = {
    race: { label: "Race", aggr: 1.6, guard: 0.8, exposure: 0.65, wells: 0.6, myLeader: 0.9 },
    siege: { label: "Siege", aggr: 1.25, guard: 1, exposure: 0.95, wells: 0.9, myLeader: 1 },
    defend: { label: "Defend", aggr: 0.6, guard: 1.6, exposure: 0.9, wells: 0.7, myLeader: 1.3 },
    develop: { label: "Develop", aggr: 0.8, guard: 1, exposure: 1.1, wells: 1.3, myLeader: 1 },
    learned: { label: "Experience", mind: true } // whatever its own games say wins (strategist-mind.js)
  };
  // What lines of different plans are compared by: no plan's own taste. After your reply it is my move, so less of my army is in danger.
  const JUDGE = { aggr: 1, guard: 1, exposure: 1, wells: 1, myLeader: 1 };
  const JUDGE_AFTER = { ...JUDGE, exposure: 0.5 };
  const BAD_STATUS = /stun|root|poison|silence|burn|slow|weak|mark|freez|chill|blind|emerg|exhaust|aflame|bleed|curse|doom|fear|fused|dragged|melted/i;

  // ---- copies of the match ---------------------------------------------------------------------

  // The match is plain data, and this is many times faster than structuredClone. (Spreading an object
  // first, rather than filling an empty one, also keeps the copies quick to read for the rules.)
  function copy(o) {
    if (o === null || typeof o !== "object") return o;
    if (Array.isArray(o)) {
      const out = o.slice();
      for (let i = 0; i < out.length; i++) if (typeof out[i] === "object") out[i] = copy(out[i]);
      return out;
    }
    if (o instanceof Map || o instanceof Set) return structuredClone(o);
    const out = { ...o };
    for (const k in out) { const v = out[k]; if (v !== null && typeof v === "object") out[k] = copy(v); }
    return out;
  }
  // The match log is by far the longest part late in a game and no rule needs its history, so copies
  // start with an empty one. It also made "A then B" and "B then A" look like different positions.
  const HISTORY = ["log", "fullLog", "logRefs", "logRefsDead", "botWarnings", "combatForecasts"];
  function trim(s) {
    for (const k of HISTORY) if (s[k]) s[k] = Array.isArray(s[k]) ? [] : typeof s[k] === "object" ? {} : s[k];
    return s;
  }
  const SHARED = ["matchSetup", "playtestClarity", "matchLiveV015812"];
  function fork(node) {
    const out = { ...node };
    for (const k in out) { const v = out[k]; if (v !== null && typeof v === "object" && !SHARED.includes(k)) out[k] = copy(v); }
    return out;
  }
  function rootCopy() {
    const light = {};
    for (const k in state) light[k] = HISTORY.includes(k) ? (Array.isArray(state[k]) ? [] : state[k] && typeof state[k] === "object" ? {} : state[k]) : state[k];
    return fork(light);
  }
  const NOT_IN_KEY = new Set([...HISTORY, ...SHARED, "reactiveMemory", "nextId"]);
  function keyOf(s) {
    let key = "";
    for (const k in s) if (!NOT_IN_KEY.has(k)) key += k + JSON.stringify(s[k]);
    return key;
  }

  // Questions about the board that can't change while the bot thinks (its size, whose zone a hex is in), and
  // about keywords, are asked hundreds of thousands of times, through several layers of rules each. While it thinks they
  // are answered from a table; the real functions are put back afterwards.
  function quickly(fn) {
    const real = { allCells, isMainBoard, isPlayerZone, unitAt, keywordValue, hasKeyword, v103RenderCardPreview };
    const size = boardRadius(), cells = allCells();
    const zones = new Map();
    v103RenderCardPreview = () => {}; // drawing
    allCells = () => cells.map((c) => ({ q: c.q, r: c.r }));
    isMainBoard = (h) => Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(-h.q - h.r)) <= size;
    isPlayerZone = (h, owner) => {
      if (!h) return false;
      const table = owner + state.turnNumber; // zones grow as the rounds go by
      let z = zones.get(table);
      if (!z) zones.set(table, (z = new Map()));
      const i = (h.q + 64) * 128 + h.r + 64;
      let v = z.get(i);
      if (v === undefined) z.set(i, (v = real.isPlayerZone(h, owner)));
      return v;
    };
    unitAt = (h) => {
      if (!h) return undefined;
      for (const u of state.units) if (u.alive && u.pos && u.pos.q === h.q && u.pos.r === h.r) return u;
      return undefined;
    };
    // Only these three keywords can come from anything but the Unit itself (auras, statuses, terrain).
    const special = (name) => name === "Shield" || name === "Cloak" || name === "AttackAura";
    keywordValue = (unit, name, fallback = 1) => {
      if (special(name)) return real.keywordValue(unit, name, fallback);
      if (!unit || unit.statuses.Silence || unit.statuses.Nullify) return 0;
      const own = unit.keywords && unit.keywords[name];
      return (own ? Math.max(own, 0) : 0) || fallback;
    };
    hasKeyword = (unit, name) => keywordValue(unit, name, 0) > 0;
    try { return fn(); } finally { ({ allCells, isMainBoard, isPlayerZone, unitAt, keywordValue, hasKeyword, v103RenderCardPreview } = real); }
  }

  function clearUi() {
    mode = "unit";
    selectedUnitId = null;
    selectedCardIndex = null;
    selectedSpellSourceId = null;
    spellProgress = null;
    legalCache = emptyLegalCache();
  }

  // ---- the clock ---------------------------------------------------------------------------------
  // The same clock as the Planner: milliseconds in play, a fixed number of trials in sims.
  let trials = 0;
  let away = 0; // ms spent between slices of thinking, which don't count
  const clock = () => (P.trialsPerMs > 0 ? trials / P.trialsPerMs : performance.now() - away);
  // The searches below are generators: they stop at every `yield`, so that thinking can be spread over many frames.
  // drain() runs one to its end in one go.
  function drain(steps) { for (;;) { const r = steps.next(); if (r.done) return r.value; } }

  // ---- the board as numbers -----------------------------------------------------------------------

  let B = null; // cells, neighbours and distances of this board
  let costCache = new Map();
  const K = (h) => h.q + "," + h.r;
  // Read once when the bot starts to think (fresh), not for every position it looks at.
  function board(fresh) {
    if (B && !fresh) return B;
    const cells = allCells();
    const sig = cells.length + ":" + K(cells[0]) + ":" + K(cells[cells.length - 1]);
    if (B && B.sig === sig) return B;
    const at = new Map(cells.map((c, i) => [K(c), i]));
    const near = cells.map((c) => neighbors(c).map((n) => at.get(K(n))).filter((i) => i !== undefined));
    const n = cells.length;
    const gap = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) gap[i * n + j] = distance(cells[i], cells[j]);
    costCache = new Map();
    return (B = { sig, cells, at, near, n, gap });
  }
  const cellOf = (h) => { const i = B.at.get(K(h)); return i === undefined ? -1 : i; };

  // What each hex costs this Unit to enter (99 = can't). Free steps (Tailwind, Skirmish) count as 1 here.
  function costsFor(u, ground) {
    const key = `${u.cardId}|${hasKeyword(u, "Flying") ? 1 : 0}${hasKeyword(u, "Waterwalk") ? 1 : 0}${hasKeyword(u, "Floodwalk") ? 1 : 0}${hasKeyword(u, "Stonewalk") || window.CornDwarfLeaders?.climbs(u) ? 1 : 0}|${ground}`;
    let c = costCache.get(key);
    if (c) return c;
    if (costCache.size > 400) costCache.clear();
    c = new Uint8Array(B.n);
    for (let i = 0; i < B.n; i++) {
      let v = 99;
      try { v = movementCost(u, B.cells[i]); } catch {}
      c[i] = Number.isFinite(v) ? Math.max(1, Math.min(99, Math.ceil(v))) : 99;
    }
    costCache.set(key, c);
    return c;
  }
  const groundKey = () => JSON.stringify(state.terrain) + (state.towersV197 ? JSON.stringify(state.towersV197) : "") + (state.hrCorn ? JSON.stringify(state.hrCorn) : "");
  const stuck = (u) => !!(u.statuses?.Root || u.statuses?.Fused);

  // Every hex a Unit can stand on with `budget` AP: Map-like arrays { list, cost, prev }.
  const walkCost = new Int16Array(1024);
  function reach(u, budget, taken, ground, hazard) {
    const from = cellOf(u.pos);
    if (from < 0) return { list: [], cost: null, prev: null };
    const list = [from];
    const cost = walkCost.fill(9999, 0, B.n);
    const prev = hazard ? new Int16Array(B.n).fill(-1) : null;
    const risk = hazard ? new Float32Array(B.n) : null;
    cost[from] = 0;
    if (budget > 0 && !stuck(u)) {
      const enter = costsFor(u, ground);
      const queue = [from];
      const seen = new Uint8Array(B.n);
      seen[from] = 1;
      // v0.201.0: a Burrowed Unit can go under the Sand first (Tunnel): 1 AP to any empty Sand within 3.
      const T = window.CornTunnel, later = u.owner !== state.activePlayer;
      if (T && u.keywords?.Tunnel && T.ready(u, later)) for (let c = 0; c < B.n; c++) {
        if (B.gap[from * B.n + c] > T.tuning.travel || taken[c] || enter[c] > budget || !T.hop(u, B.cells[c], later)) continue;
        cost[c] = enter[c]; seen[c] = 1; list.push(c); queue.push(c);
        if (hazard) { prev[c] = from; risk[c] = hazard[c]; }
      }
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i];
        for (const nx of B.near[c]) {
          if (taken[nx] || enter[nx] >= 99) continue;
          const t = cost[c] + enter[nx];
          if (t > budget) continue;
          const r = hazard ? risk[c] + hazard[nx] : 0;
          if (t > cost[nx] || (t === cost[nx] && (!hazard || r >= risk[nx]))) continue;
          cost[nx] = t;
          if (hazard) { prev[nx] = c; risk[nx] = r; }
          if (!seen[nx]) { seen[nx] = 1; list.push(nx); }
          queue.push(nx);
        }
      }
    }
    return { list, cost: hazard ? Int16Array.from(cost.subarray(0, B.n)) : cost, prev, risk };
  }
  function takenCells() {
    const taken = new Uint8Array(B.n);
    for (const u of state.units) if (u.alive) { const i = cellOf(u.pos); if (i >= 0) taken[i] = 1; }
    return taken;
  }

  // ---- reading a position ------------------------------------------------------------------------

  // v0.198: turns a sleeping Unit (a Dragon, the Old God) still has to sleep through; -1: awake.
  const sleepOf = (u) => (u.statuses?.Slumber ? Math.max(0, Number(u.statuses.Slumber.value) || 0) : -1);
  // Can it do nothing on its owner's next turn? A sleeper with 0 turns left wakes at the start of it.
  const idle = (u) => !!u.statuses?.Stun || sleepOf(u) > 0;

  const plateOn = (u) => Number(u.keywords?.Plate) || 0;
  function worth(u) {
    let v = attackOf(u) * 2.2 + (u.health || 0) * 1.4 + (u.move || 0) * 0.6 + Math.max(0, (u.range || 1) - 1) * 1.2 + 1.5;
    for (const k in u.keywords || {}) if (u.keywords[k]) v += 0.6;
    for (const s in u.statuses || {}) if (s !== "Slumber" && s !== "Dragged") v += BAD_STATUS.test(s) ? -1.8 : 0.8;
    // v0.196: a wall or an Armoury, which can't move or strike, is worth less than a body that can. (Counting the Attack a
    // Dwarf has from its Plate for half was tried too: same wins, more stand-offs.)
    if (!u.move && !u.attack && u.keywords?.DwarvenConstruct) v -= (u.health || 0) * 0.8;
    // v0.206: Plate soaks up damage like Health does, until it is worn off. Left out, Motsognir never thought his army the
    // bigger one, and it stood at home.
    v += plateOn(u) * tuning.plate;
    // v0.197: what a Mountain or a Watchtower gives stays behind when the Unit steps down, so it is not worth living on.
    if (u.peakV197) v -= u.peakV197 * 3.6;
    if (u.towerV197) v -= u.towerV197 * 1.2;
    const poison = Number(u.statuses?.Poison?.value) || 0;
    if (poison) v -= Math.min(poison / Math.max(1, u.health || 1), 1) * 4;
    const sleep = sleepOf(u); // asleep it is a promise: worth more with each turn it comes closer to waking
    if (sleep >= 0) v *= 0.94 - 0.13 * Math.min(4, sleep);
    return Math.max(0.5, v);
  }
  // Damage a hit deals, before anyone has moved: Armour in full, Shield half the time (it only faces one way).
  function guardOf(u) {
    if (u.statuses?.Melted) return 0; // v0.212
    let g = 0;
    try { g = armourReduction(u) || 0; } catch {}
    try { if (hasKeyword(u, "Shield")) g += keywordValue(u, "Shield", 1); } catch {}
    const king = u.keywords?.MoltenShield && window.CornMoltenKing; // v0.205: Karzul is covered on the sides that burn
    if (king) g += king.blocks() * king.fires(u.pos) / 6;
    return g;
  }
  // Hydras strike once per Head. Each strike costs 1 AP, unless the rules make the extra Heads free (Duneborn freeHeads).
  function strikesOf(u) {
    try { return hasKeyword(u, "Heads") ? Math.max(1, keywordValue(u, "Heads", 1)) : 1; } catch { return 1; }
  }
  // Hits a Unit lands with this much AP left to attack with. Double Strike: each attack hits twice.
  function bitesOf(u, ap) {
    const n = strikesOf(u);
    let twice = 1;
    try { if (hasKeyword(u, "DoubleStrike")) twice = 2; } catch {}
    return twice * (window.CornDuneborn?.tuning?.freeHeads ? n : Math.max(1, Math.min(n, ap)));
  }
  // AP a Unit starts its next turn with, standing on hex i. Sandbound: 1 less off the Sand and outside the zones.
  // A friend with Tailwind next to it: 1 more.
  function paceOf(u, i, winds) {
    let n = Math.max(0, u.move || 0);
    if (u.statuses?.Dragged && n > 1) n -= 1; // v0.209: Ondine dragged it
    if (!tuning.sight || i < 0) return n;
    if (winds && winds.length && winds.some((w) => w !== u && w.owner === u.owner && B.gap[cellOf(w.pos) * B.n + i] === 1)) n += 1;
    if (n > 1 && hasKeyword(u, "Sandbound") && !hasKeyword(u, "Watered") && isMainBoard(B.cells[i]) && terrainAt(B.cells[i]) !== Terrain.SAND) n -= 1;
    return n;
  }
  // Hidden in the Forest or under the Sand: only an enemy next to it can attack it.
  const hidden = (u) => { try { return !!window.CornForestCover?.inForestCover(u); } catch { return false; } };
  const hit = (attack, guard) => (attack <= 0 ? 0 : Math.max(Math.ceil(attack / 2), attack - guard));
  // v0.205: Karzul's Molten Blade meets no Armour, Shield or Plate.
  const bladed = (u) => !!u.keywords?.MoltenBlade && !!window.CornMoltenKing?.bladed(u);
  const guardVs = (striker, guard) => (striker.blade ? 0 : guard);
  // v0.212.0 Ondine the duelist (duelist.js), and nobody else.
  const Duel = window.CornDuelist || { isDuelist: () => false };
  // The way she faces once a Unit has walked to hex c (she turns to it on the first hex of its walk inside her reach).
  function turnedBy(duel, c, from, prev, facing) {
    let first = -1;
    for (let x = c; x !== from && x >= 0; x = prev[x]) if (B.gap[x * B.n + duel.i] <= duel.range) first = x;
    return first < 0 ? facing : Duel.sideTowards(duel.u, { pos: B.cells[first] }, facing);
  }
  // Is her Shield in the way of a hit from there? Her own covers one side, one lent to her the usual front.
  const shieldsHer = (u, from, facing = u.facing) => Duel.straightAhead(u, from, facing) || (inFrontOf(u, from) && auraGrantedValue(u, "Shield") > 0);

  // Damage already waiting at the start of its next turn: Poison, and Flame under it.
  function pendingDamage(u) {
    let n = Number(u.statuses?.Poison?.value) || 0;
    if (n && u.type === "Leader" && u.statuses.Poison.fromSpell) n = Math.ceil(n / 2);
    if (state.flames?.[K(u.pos)] && !hasKeyword(u, "Flameborn") && !hasKeyword(u, "Flying")) n += 1;
    return n;
  }

  // Damage a card can throw at a Leader, read from its effects.
  const burnCache = new Map();
  // v0.206: Every Hammer at Once does what Plate is there to break, and all of it to a Leader.
  function hammersOf(card, seat) {
    if (card.effect?.kind !== "dwarf_hammers") return 0;
    const D = window.CornDwarves; let sum = 0;
    for (const u of state.units) if (u.alive && u.owner === seat) sum += Number(D?.plateOf?.(u)) || 0;
    return Math.min(D?.tuning?.hammersMost ?? 10, sum);
  }
  const hammering = (seat) => { const p = state.players[seat]; return (p?.hand || []).some((id) => CARD_DB[id]?.effect?.kind === "dwarf_hammers" && (CARD_DB[id].cost || 0) <= (p.manaCurrent || 0)); };
  function burnOf(card) {
    if (burnCache.has(card.id)) return burnCache.get(card.id);
    let n = 0;
    if (card.type === "Spell" && card.target !== "enemy_unit") {
      try {
        for (const e of normalizedSpellEffects(card)) {
          const target = e.target || card.target || "";
          if (target === "ally" || target === "enemy_unit") continue;
          if (/damage|area|chain|scorch|gale_shear|heavens|sunfall|swallow|storm|oasis/.test(e.kind || "")) n += Number(e.amount ?? e.value) || 0;
        }
      } catch {}
      if (!n) { const m = /deals?\s+(\d+)/i.exec(card.text || ""); if (m && !/ally/.test(card.target || "")) n = Number(m[1]); }
    }
    burnCache.set(card.id, n);
    return n;
  }
  // The most Spell damage `seat` can put on a Leader with this Mana (Spell Ward halves each one).
  function burn(seat, mana) {
    const list = [];
    for (const id of state.players[seat]?.hand || []) {
      const card = CARD_DB[id];
      if (!card || card.type !== "Spell" || (card.cost || 0) > mana) continue;
      const b = burnOf(card), whole = hammersOf(card, seat);
      if (b || whole) list.push([whole || Math.ceil(b / 2), Math.max(0, card.cost || 0)]);
    }
    list.sort((a, b) => b[0] / (b[1] + 0.5) - a[0] / (a[1] + 0.5));
    let total = 0;
    for (const [d, c] of list) if (c <= mana) { total += d; mana -= c; }
    return total;
  }
  function manaNext(seat) {
    try { const f = mpForecast(seat); if (f) return f.next; } catch {}
    const p = state.players[seat] || {};
    return Math.min(8, (p.manaCurrent || 0) + (p.turnsTaken || 1));
  }

  // Everything the score needs to know about who can hit whom next turn.
  function survey(me) {
    board();
    const units = state.units.filter((u) => u.alive);
    const mine = [], foes = [];
    for (const u of units) {
      const isMine = u.owner === me, isEnemy = isFoe(u.owner, me);
      if (!isMine && !isEnemy) continue;
      const row = { u, i: cellOf(u.pos), atk: attackOf(u), blade: bladed(u), guard: guardOf(u), plate: plateOn(u), hp: Math.max(1, u.health || 1), leader: u.type === "Leader", stun: idle(u), range: Math.max(1, u.range || 1), strikes: bitesOf(u, 9), hits: null };
      row.worth = worth(u);
      if (u.wornV197) { // a worn Leader fights like a Unit and takes half: what it can stand, and what its wearer is worth
        row.hp = Math.max(1, (u.health || 1) * 2);
        row.worn = Math.max(1, row.worth * Math.min(1, 0.4 + u.wornV197.hp / 10));
      }
      try { row.cloak = hasKeyword(u, "Cloak"); } catch { row.cloak = false; }
      (isMine ? mine : foes).push(row);
    }
    const taken = takenCells();
    const ground = groundKey();
    const winds = tuning.sight ? units.filter((u) => u.keywords?.Tailwind && hasKeyword(u, "Tailwind")) : null;
    for (const side of [mine, foes]) for (const a of side) {
      a.pace = paceOf(a.u, a.i, winds);
      a.free = 0; a.off = 0; a.hidden = false; a.fused = 0;
      if (!tuning.sight || a.i < 0) continue;
      a.hidden = hidden(a.u);
      if (a.u.statuses?.Fused) a.fused = 1; // takes 1 more from every attack
      if (a.range > 1 && !a.leader && (side === mine ? foes : mine).some((e) => e.i >= 0 && B.gap[a.i * B.n + e.i] === 1)) a.free = 1; // steps away from an enemy next to it for free
      if (a.u.keywords?.Perch && hasKeyword(a.u, "Perch") && terrainAt(a.u.pos) === Terrain.MOUNTAIN) a.off = 1; // the +1 Attack stays on the Mountain
      if (a.u.peakV197) a.off += a.u.peakV197; // and so does Magda's +2
    }
    const strike = (from, to) => {
      // v0.212: the duelist. Whoever steps into her reach is struck and loses 1 AP there; her Shield covers the side she faces.
      const duel = to.find((r) => r.leader && r.i >= 0 && Duel.isDuelist(r.u));
      // The sides each of them could turn her to by walking into her reach: another can then hit the side she left open.
      const baits = duel && duel.u.keywords.Shield && duel.u.keywords.Reactive ? from.map((a) => {
        const sides = new Set();
        if (!a.stun && a.i >= 0 && a.pace > 0 && B.gap[a.i * B.n + duel.i] <= a.pace + duel.range) for (const c of reach(a.u, a.pace, taken, ground).list.slice()) if (c !== a.i && B.gap[c * B.n + duel.i] <= duel.range) sides.add(Duel.sideTowards(duel.u, { pos: B.cells[c] }));
        return sides;
      }) : null;
      for (const a of from) {
        a.hits = new Array(to.length).fill(0);
        if (a.stun || a.atk <= 0 || a.i < 0) continue;
        const move = Math.max(0, a.pace - 1) + a.free;
        let tiles = null, spent = null;
        for (let j = 0; j < to.length; j++) {
          const t = to[j];
          if (t.cloak || t.i < 0) continue;
          const gap = B.gap[a.i * B.n + t.i];
          const far = t.hidden ? 1 : a.range;
          if (gap > move + far) continue;
          let ok = gap <= far, walked = 0;
          const still = ok, shut = duel && duel === t && t.u.keywords.Shield;
          let open = shut && still && !shieldsHer(t.u, a.u);
          if (!ok) {
            if (!tiles) { const r = reach(a.u, move, taken, ground, baits ? new Float32Array(B.n) : undefined); tiles = r.list.slice(); if (a.strikes > 1 || duel) spent = r.cost.slice(0, B.n); if (baits) a.prev = r.prev; }
            for (const c of tiles) if (B.gap[c * B.n + t.i] <= far) {
              if (duel && !a.leader && c !== a.i && spent[c] > move - 1 && B.gap[c * B.n + duel.i] <= duel.range) continue; // it would have no AP left to strike with
              ok = true; if (shut && !shieldsHer(t.u, { pos: B.cells[c] }, baits ? turnedBy(duel, c, a.i, a.prev, t.u.facing) : t.u.facing)) open = true;
              if (!spent) break; walked = walked ? Math.min(walked, spent[c]) : spent[c];
            }
          }
          if (!ok) continue;
          let times = a.strikes > 1 ? bitesOf(a.u, a.pace - walked) : 1;
          if (times > 1 && tuning.sight && t.atk > 0 && !t.stun) { // each strike it isn't dead from is answered: no more of them than it lives through
            if (!a.u.keywords?.FirstStrike) times = Math.min(times, Math.ceil(a.hp / hit(t.atk, guardVs(t, a.guard))));
          }
          const cover = shut ? t.guard - keywordValue(t.u, "Shield", 1) + (open ? 0 : (baits && baits.some((s, b) => from[b] !== a && [...s].some((d) => !shieldsHer(t.u, a.u, d))) ? 1 : 2) * keywordValue(t.u, "Shield", 1)) : t.guard;
          a.hits[j] = (hit(a.atk - (still ? 0 : a.off), guardVs(a, cover)) + t.fused) * times;
          if (t.plate) (a.times ||= {})[j] = times;
        }
      }
    };
    strike(foes, mine);
    strike(mine, foes);
    return { units, mine, foes, taken, ground };
  }
  // The dear parts of a reading, worked out once and used by both the hand-made score and the learned one.
  function weigh(v) {
    if (v.weighed) return v;
    v.weighed = true;
    const { mine, foes, taken } = v;
    v.myLeader = mine.find((r) => r.leader);
    v.foeLeader = foes.filter((r) => r.leader).sort((a, b) => a.hp - b.hp)[0];
    v.army = 0; v.foeArmy = 0;
    for (const r of mine) if (!r.leader || r.worn) v.army += r.worn || r.worth;
    for (const r of foes) if (!r.leader || r.worn) v.foeArmy += r.worn || r.worth;
    v.lose = harvestOf(foes, mine);
    v.take = harvestOf(mine, foes);
    v.steel = v.myLeader ? leaderDamage(foes, v.myLeader, mine.indexOf(v.myLeader), taken) : 0;
    v.pressure = v.foeLeader ? leaderDamage(mine, v.foeLeader, foes.indexOf(v.foeLeader), taken, (r) => !r.leader || r.worn) : 0;
    v.mineClock = v.foeLeader ? killClock(mine, v.foeLeader, balance(v.army, v.foeArmy)) : 9;
    v.foeClock = v.myLeader ? killClock(foes, v.myLeader, balance(v.foeArmy, v.army)) : 9;
    return v;
  }

  // v0.206: every fight wears 2 Plate off, so the second and third to strike a Dwarf hit it harder. Counted as Armour that
  // lasts, a Unit with 3 Plate looked safe among enemies that could kill it, to its own side and to theirs.
  // k: how many have struck it before `a` does.
  function hitAfter(a, j, t, k) {
    const d = a.hits[j];
    if (!k || !t.plate || !d || a.blade || !tuning.wearing) return d;
    return d + (hit(a.atk, t.guard - Math.min(t.plate, k * 2)) - hit(a.atk, t.guard)) * (a.times?.[j] || 1);
  }

  // The most damage `from` can put on the Leader at index j next turn: melee attackers need a hex each.
  function leaderDamage(from, target, j, taken, count) {
    const spots = target.i < 0 ? [] : B.near[target.i];
    const beside = from.filter((a) => a.range === 1 && a.i >= 0 && B.gap[a.i * B.n + target.i] === 1).length;
    let melee = Math.min(6, spots.filter((c) => !taken[c]).length + beside);
    const hits = [];
    for (const a of from) if (a.hits[j] > 0 && !(count && !count(a))) hits.push([a.hits[j], a.range, a]);
    hits.sort((a, b) => b[0] - a[0]);
    let total = 0, struck = 0;
    for (const [, range, a] of hits) {
      if (range === 1) { if (melee <= 0) continue; melee -= 1; }
      total += hitAfter(a, j, target, struck);
      struck += 1;
    }
    return total;
  }

  // What one side can kill next turn when every attacker strikes once: the best kills first.
  function harvestOf(from, to) {
    const used = new Set();
    let value = 0;
    for (let round = 0; round < to.length; round++) {
      let best = null;
      for (let j = 0; j < to.length; j++) {
        const t = to[j];
        if (t.leader || t.done === round || t.fallen) continue;
        const list = [];
        for (let a = 0; a < from.length; a++) if (!used.has(a) && from[a].hits[j] > 0) list.push(a);
        if (!list.length) continue;
        list.sort((x, y) => from[y].hits[j] - from[x].hits[j]);
        let sum = 0;
        const team = [];
        for (const a of list) { if (team.length >= 5) break; sum += hitAfter(from[a], j, t, team.length); team.push(a); if (sum >= t.hp) break; }
        if (sum < t.hp) continue;
        const rate = t.worth / team.length;
        if (!best || rate > best.rate) best = { rate, j, team };
      }
      if (!best) break;
      to[best.j].fallen = true;
      value += to[best.j].worth;
      best.team.forEach((a) => used.add(a));
    }
    // Attackers left over still chip something.
    for (let a = 0; a < from.length; a++) {
      if (used.has(a)) continue;
      let top = 0;
      for (let j = 0; j < to.length; j++) if (!to[j].leader && !to[j].fallen && from[a].hits[j] > 0) top = Math.max(top, to[j].worth * 0.3 * Math.min(1, from[a].hits[j] / to[j].hp));
      value += top;
    }
    for (const t of to) t.fallen = false;
    return value;
  }

  // Turns until `from` brings this Leader down if nobody stops them (part turns, up to 9).
  function killClock(from, target, power) {
    if (!target || target.i < 0) return 9;
    const turns = [];
    for (const a of from) {
      if ((a.leader && !a.worn) || a.atk <= 0 || a.i < 0) continue;
      const move = Math.max(1, a.pace || 1);
      const t = Math.max(1, Math.ceil((B.gap[a.i * B.n + target.i] - a.range + 1) / move)) + Math.max(a.stun ? 1 : 0, sleepOf(a.u));
      const bites = bitesOf(a.u, Math.max(1, a.pace || 1)), soft = target.plate && tuning.wearing ? target.plate : 0;
      turns.push([t, hit(a.atk, guardVs(a, target.guard)) * bites, soft ? (k) => hit(a.atk, guardVs(a, target.guard - Math.min(soft, k * 2))) * bites : null]);
    }
    turns.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    let done = 0;
    for (let t = 1; t <= 8; t++) {
      const now = turns.filter((x) => x[0] <= t).slice(0, 6).reduce((n, x, k) => n + (x[2] ? x[2](k) : x[1]), 0) * power;
      if (done + now >= target.hp) return t - 1 + (target.hp - done) / Math.max(0.01, now);
      done += now;
    }
    return 8 + Math.max(0, 1 - done / target.hp);
  }

  // ---- the plan for the turn -----------------------------------------------------------------------

  const memory = new Map(); // seat → { match, plan, clocks, turn }
  const matchId = () => `${state.matchSetup?.terrainSeed || ""}|${state.matchSetup?.createdAt || ""}`;
  function choosePlan(me) {
    const v = survey(me);
    const myLeader = v.mine.find((r) => r.leader), foeLeader = v.foes.filter((r) => r.leader).sort((a, b) => a.hp - b.hp)[0];
    const army = (rows) => rows.filter((r) => !r.leader).reduce((n, r) => n + r.worth, 0);
    const a = army(v.mine), b = army(v.foes);
    const mineClock = foeLeader ? killClock(v.mine, foeLeader, balance(a, b)) : 9;
    const foeClock = myLeader ? killClock(v.foes, myLeader, balance(b, a)) : 9;
    const old = memory.get(me);
    const last = old && old.match === matchId() ? old.plan : null;
    let plan = "develop";
    // A change of plan needs a clear reason, so the bot doesn't turn round every turn.
    const stay = (name) => (last === name ? 0.6 : 0);
    if (!foeLeader) plan = "siege";
    else if (foeClock <= 2 + stay("defend") && mineClock > foeClock - 0.3) plan = "defend";
    else if (mineClock <= 2.5 + stay("race") && mineClock <= foeClock + stay("race")) plan = "race";
    else if ((a > 20 && a >= b * (1.15 - stay("siege") * 0.3)) || (state.turnNumber || 1) >= 12) plan = "siege";
    const out = { match: matchId(), plan, turn: `${state.turnNumber}:${me}`, mineClock: Math.round(mineClock * 10) / 10, foeClock: Math.round(foeClock * 10) / 10, army: Math.round(a), foeArmy: Math.round(b) };
    memory.set(me, out);
    return out;
  }
  // The plans worth trying this turn: the one the clocks point to, then others that could be right.
  function contenders(c) {
    const out = [c.plan], round = state.turnNumber || 1;
    const also = (name, ok) => { if (ok && !out.includes(name)) out.push(name); };
    if (learnt()) out.unshift("learned");
    also("defend", c.foeClock <= 3.5);
    also("race", c.mineClock <= 4);
    also("siege", c.army >= c.foeArmy * 0.9 || round >= 8);
    also("develop", round <= 12);
    return out.slice(0, Math.max(1, tuning.plans));
  }
  // Part of an army is spent on the other side's Units; a bigger one gets more hits through.
  function balance(a, b) { return Math.min(1, Math.max(0.35, (a + 4) / (a + b + 8) * 1.4)); }

  // ---- scoring a position ----------------------------------------------------------------------------

  // Early Health is worth less than the last few points.
  const life = (h) => h + 5 * (1 - Math.exp(-h / 3));

  // Higher is better for `me`. Reads `state`. A plan only changes five weights, so one look at a position
  // (features) gives its score under every plan (scoreOf). facts (optional) gets the danger to my Leader.
  const evaluate = (me, w, plan, facts) => scoreOf(features(me, w, facts), plan);
  const scoreOf = (f, plan) => f.end || (plan.mind && f.mind !== undefined) ? f.end || f.mind + f.push : f.flat + f.aggr * plan.aggr + f.guard * plan.guard + f.exposure * plan.exposure + f.wells * plan.wells + f.myLeader * plan.myLeader;
  // Only bringing the Leader down wins. A bigger army is worth nothing until it does, so the further ahead the army is,
  // the more it counts to be close to the Leader, to threaten it, and to need fewer turns to finish it. (In games that
  // ended without a kill, one side nearly always had far more Units, and kept them out of reach.)
  // A Leader walks out of danger, so what stands in reach of it now is only half the story. This is the share of its
  // Health it would lose next turn on the best hex it can get to: 1 or more means it is cornered.
  // approach: the attackers may walk first, then the Leader, then they strike (what I have to fear). Without it the
  // Leader goes first (what I am threatening).
  function cornered(from, lead, v, approach) {
    if (!lead || lead.i < 0) return 0;
    const n = B.n, near = from.filter((a) => (!a.leader || a.worn) && !a.stun && a.atk > 0 && a.i >= 0 && B.gap[a.i * n + lead.i] <= (a.u.move || 0) * (approach ? 2 : 1) + a.range + (approach ? 0 : (lead.u.move || 0)));
    if (!near.length) return 0;
    let power = 0;
    for (const a of near) power += hit(a.atk, guardVs(a, lead.guard)) * a.strikes;
    if (power < lead.hp * 0.5) return 0; // not enough to matter
    const flee = lead.stun ? [lead.i] : reach(lead.u, Math.max(0, lead.u.move || 0), v.taken, v.ground).list.slice();
    const pain = new Float32Array(flee.length);
    for (const a of near) {
      const step = Math.max(0, (a.u.move || 0) - 1), d = hit(a.atk, guardVs(a, lead.guard)) * (a.strikes > 1 ? bitesOf(a.u, a.u.move || 1) : 1);
      let on = null;
      if (approach) { // the hex from which it covers most of the ways out
        let most = 0;
        for (const p of reach(a.u, a.u.move || 0, v.taken, v.ground).list) {
          let k = 0;
          for (const h of flee) if (B.gap[p * n + h] <= step + a.range) k += 1;
          if (k > most) { most = k; on = p; }
        }
        if (on === null) continue;
        for (let j = 0; j < flee.length; j++) if (B.gap[on * n + flee[j]] <= step + a.range) pain[j] += d;
      } else {
        const tiles = reach(a.u, step, v.taken, v.ground).list;
        for (let j = 0; j < flee.length; j++) if (tiles.some((c) => B.gap[c * n + flee[j]] <= a.range)) pain[j] += d;
      }
    }
    let least = Infinity;
    for (const x of pain) least = Math.min(least, x);
    return Math.min(1.2, least / lead.hp);
  }
  function cornerOf(v) {
    if (!tuning.corner || !v.foeLeader || !v.myLeader) return 0;
    const net = cornered(v.mine, v.foeLeader, v, false), trap = cornered(v.foes, v.myLeader, v, true);
    return tuning.corner * ((net >= 1 ? 0.8 : 0.35 * net * net) - (trap >= 1 ? 0.6 : 0.2 * trap * trap));
  }
  // Units five or more hexes from every enemy are out of the match: bring them up to where the others are. Not the one on a Well.
  function rearOf(v) {
    if (!tuning.rear || !v.foes.length) return 0;
    let sum = 0, wells = null;
    for (const r of v.mine) {
      if (r.leader || r.i < 0 || r.stun) continue;
      let g = 99;
      for (const f of v.foes) if (f.i >= 0) g = Math.min(g, B.gap[r.i * B.n + f.i]);
      if (g <= 4 || g === 99) continue;
      try { wells ||= v061ManaWells().map((x) => cellOf(x.pos)); } catch { wells = []; }
      if (!wells.includes(r.i)) sum += Math.min(6, g - 4);
    }
    return -0.012 * tuning.rear * sum;
  }
  // Is the ground ready for my Leader, if it stood on cell `at`? Two kinds of tile matter:
  //   doors   where my Units can come into play away from home: empty Flame (Karzul), Flood (Ondine), and Forest beside
  //           Oakheart or my Tailwind beside Voltaris. Worth more the further forward they are, and with Units in hand to use them.
  //   footing Sand under Sehkara while she can still hatch, water under Thalassa while she is hurt.
  let homeRows = null;
  function homeGap(seat, target) { // how far my own Player Zone is from the enemy Leader
    if (homeRows?.sig !== B.sig) homeRows = { sig: B.sig };
    const rows = (homeRows[seat] ||= B.cells.map((c, i) => i).filter((i) => { try { return isPlayerZone(B.cells[i], seat); } catch { return false; } }));
    let g = 99;
    for (const i of rows) g = Math.min(g, B.gap[i * B.n + target]);
    return g === 99 ? 10 : g;
  }
  const GROUND = { MoltenCrown: 1, Tidegate: 1, Rootcall: 1, Stormgate: 1, Brood: 1, TideSovereign: 1 };
  const needsGround = (u) => { for (const k in GROUND) if (hasKeyword(u, k)) return true; return false; };
  function groundAt(me, lead, foeLead, taken, at) {
    const u = lead.u, n = B.n, terrain = (i) => terrainAt(B.cells[i]);
    let sum = 0;
    // Footing.
    const stand = (good, on, step) => {
      if (good(at)) { sum += on; return; }
      let g = 9;
      for (let i = 0; i < n; i++) if ((!taken[i] || i === lead.i) && good(i)) g = Math.min(g, B.gap[at * n + i]);
      sum += step * Math.max(0, 1 - g / 5);
    };
    if (hasKeyword(u, "Brood")) {
      let young = 0;
      for (const x of state.units) if (x.alive && x.owner === me && x.cardId === "dune_hydra_hatchling") young += 1;
      const egg = young >= 2 ? 0.01 : tuning.ahead ? 0.03 : 0.07; // looking ahead already sees the next one hatch
      stand((i) => terrain(i) === Terrain.SAND, egg, egg / 2);
    }
    if (hasKeyword(u, "TideSovereign") && u.health < (u.maxHealth || u.health)) stand((i) => { const t = terrain(i); return t === Terrain.WATER || t === Terrain.FLOOD; }, tuning.ahead ? 0.015 : 0.04, 0.015);
    // Doors.
    const doors = [], free = (i) => i >= 0 && i !== at && (!taken[i] || i === lead.i);
    const crown = hasKeyword(u, "MoltenCrown");
    if (crown) for (const k in state.flames || {}) { const i = B.at.get(k); if (i !== undefined && free(i)) doors.push(i); }
    if (hasKeyword(u, "Tidegate")) for (let i = 0; i < n; i++) if (free(i) && terrain(i) === Terrain.FLOOD) doors.push(i);
    if (hasKeyword(u, "Rootcall")) for (let i = 0; i < n; i++) if (B.gap[at * n + i] <= 2 && free(i) && terrain(i) === Terrain.FOREST) doors.push(i);
    if (hasKeyword(u, "Stormgate")) for (const t of Array.isArray(state.tailwindTiles) ? state.tailwindTiles : []) { const i = cellOf(t); if (t.owner === me && free(i) && B.gap[i * n + at] === 1) doors.push(i); }
    if (doors.length) {
      const mana = manaNext(me), fits = [];
      for (const id of state.players[me]?.hand || []) { const c = CARD_DB[id]; if (c?.type === "Unit" && (c.cost || 0) <= mana && (!crown || doors.length >= (c.cost >= 7 ? 3 : c.cost >= 4 ? 2 : 1))) fits.push(id); }
      const home = homeGap(me, foeLead.i);
      const gain = doors.map((i) => Math.max(0, Math.min(1, (home - B.gap[i * n + foeLead.i]) / 8))).sort((a, b) => b - a);
      const use = fits.length ? 1 : 0.3; // no Unit to send through it yet
      sum += use * (0.015 + 0.07 * gain[0]) + (gain.length > 1 ? (fits.length > 1 || crown ? 0.5 : 0.2) * use * (0.015 + 0.07 * gain[1]) : 0);
    }
    return sum;
  }
  function groundOf(me, v) {
    if (!tuning.setup || !v.myLeader || !v.foeLeader || v.myLeader.i < 0 || v.foeLeader.i < 0 || !needsGround(v.myLeader.u)) return 0;
    return tuning.setup * groundAt(me, v.myLeader, v.foeLeader, v.taken || takenCells(), v.myLeader.i);
  }
  // v0.205 Moult: a Hatchling that is still there next turn is a door for a Hydra in hand: cheaper, further forward, and it attacks at once.
  function moultOf(me, v) {
    const moult = window.CornMoult;
    if (!tuning.moult || !moult || !v.foeLeader || v.foeLeader.i < 0) return 0;
    const young = v.mine.filter((r) => r.i >= 0 && r.u.keywords?.Moult);
    if (!young.length) return 0;
    const mana = manaNext(me), hydras = (state.players[me]?.hand || []).filter((id) => { const c = CARD_DB[id]; return moult.hydra(c) && moult.costOf(c) <= mana; }).length;
    if (!hydras) return 0;
    const home = homeGap(me, v.foeLeader.i);
    let sum = 0;
    young.map((r) => Math.max(0, Math.min(1, (home - B.gap[r.i * B.n + v.foeLeader.i]) / 8))).sort((a, b) => b - a).slice(0, Math.min(hydras, 3)).forEach((gain, k) => { sum += tuning.moult * (0.03 + 0.05 * gain) / (k + 1); });
    return sum;
  }
  // v0.205 Karzul is made to fight: he belongs within reach of an enemy, with fire about him, while they can't kill him there.
  // (Left to the rest of the judgement he paced about in his own corner with 6 Attack and never used it.)
  function kingOf(v) {
    if (!tuning.king) return 0;
    const k = v.mine.find((r) => r.leader);
    if (!k || k.i < 0 || !k.u.keywords?.KingsHeat || !v.foes.length) return 0;
    weigh(v);
    // Forward, and next to someone he can strike, for as long as he would live there. (Told to wait for his army he never left home.)
    const safe = Math.max(0, 1 - (v.steel || 0) / Math.max(1, k.hp - 1));
    // Measured to where they stood when I began to think: otherwise killing the one beside him, by him or by his Units, would
    // cost him his place in the fight, and he stood next to enemies he could kill without striking.
    let near = 99;
    for (const i of metAt && metAt.me === k.u.owner ? metAt.cells : v.foes.map((f) => f.i)) if (i >= 0) near = Math.min(near, B.gap[k.i * B.n + i]);
    const struck = k.u.attacksMade > 0 ? 0.02 * tuning.kingHit : 0;
    // From across the board too: with nobody within 8 hexes there was nothing to walk towards, and he stood at home all game.
    const march = 0.008 * tuning.kingFar * (8 - Math.min(8, Math.max(0, near - 8)));
    return tuning.king * safe * (struck + march + 0.012 * (6 - Math.min(6, Math.max(0, near - 2))) + (near <= 2 ? 0.05 * Math.min(1, k.atk / 8) : 0));
  }
  // v0.207 Darius: whoever he Musters starts next to him, not back at home. So he belongs ahead of his player zone while they
  // can't kill him there; and a Unit he did call counts for the steps it was spared.
  // (He had never been told: in 91 of 111 bot games he Mustered nobody.)
  function musterOf(me, v) {
    if (!tuning.muster || !v.foeLeader || v.foeLeader.i < 0) return 0;
    const d = v.mine.find((r) => r.leader);
    if (!d || d.i < 0 || !d.u.keywords?.Muster) return 0;
    weigh(v);
    const to = (i) => B.gap[i * B.n + v.foeLeader.i], home = homeGap(me, v.foeLeader.i), safe = Math.max(0, 1 - (v.steel || 0) / Math.max(1, d.hp - 1));
    let sum = safe * Math.max(0, Math.min(8, home - to(d.i) + 3)) * 0.03; // from his first step on; and not by what is in hand: that would make playing it look like a loss
    if (metAt?.me === me && metAt.mine) for (const r of v.mine) if (!r.leader && r.i >= 0 && !metAt.mine.has(r.u.id)) sum += 0.02 * Math.max(0, Math.min(6, home - to(r.i)));
    return tuning.muster * sum;
  }
  // A Unit in reach of yours is bait if my others can hit back at whoever comes for it, and a gift if it stands alone.
  function togetherOf(v) {
    if (!tuning.together) return 0;
    let sum = 0;
    for (let j = 0; j < v.mine.length; j++) {
      const r = v.mine[j];
      if (r.leader || r.i < 0) continue;
      let hurt = 0;
      for (const f of v.foes) hurt += f.hits[j];
      if (!hurt) continue;
      let back = 0; // damage my others could deal to an attacker beside it
      for (const a of v.mine) if (a !== r && !a.leader && !a.stun && a.atk > 0 && a.i >= 0 && B.gap[a.i * B.n + r.i] <= Math.max(0, a.pace - 1) + a.range) back += a.atk * Math.min(a.strikes, 2);
      const help = Math.min(1, back / 8), lost = r.worth / 20 * Math.min(1, hurt / r.hp);
      sum += lost * (0.12 * help - 0.1 * (1 - help));
    }
    return tuning.together * Math.max(-0.6, Math.min(0.6, sum));
  }
  // Cards: every card drawn is worth something, whether it stays in hand or is played, so it is counted by how far my deck
  // has gone down, never by how full my hand is (that taught it to hoard). With the trial rule, two Wells draw a card.
  const CARD = 0.09;
  function cardsOf(me, v) {
    if (!tuning.draw) return 0;
    const deck = state.players[me]?.deck?.length || 0;
    let due = 0; // Bloom: cards on their way at the start of my next turn, some only if the Unit lives
    for (const b of state.bloomsV156 || []) if (b.seat === me) due += !b.unitId ? b.n : v.mine.some((r) => r.u.id === b.unitId) ? b.n * 0.7 : 0;
    let sum = -Math.max(5, deck - due) * CARD;
    if (state.wellDraw) {
      try {
        const held = (seat) => v061ManaWellsControlledBy(seat).length, you = v.foeLeader?.u.owner, mine = held(me), yours = you ? held(you) : 0;
        sum += (mine >= 2 ? CARD * 1.3 : mine === 1 ? CARD * 0.35 : 0) - (yours >= 2 ? CARD * 1.3 : 0);
      } catch {}
    }
    return tuning.draw * sum;
  }
  function pushOf(v) {
    // siege: the longer the game drags on, the more a clear lead is told to march. Without it a lead on round 12 and the
    // same lead on round 35 look equally good, and an army twice as big can stand still until the game runs out.
    const force = tuning.press + tuning.siege * Math.max(0, Math.min(1.5, ((state.turnNumber || 1) - 12) / 10));
    if (!v.foeLeader || !force) return 0;
    const edge = Math.max(tuning.press ? tuning.stir : 0, Math.min(1, (v.army - v.foeArmy) / (v.foeArmy + 12) - 0.1));
    let near = 0, n = 0;
    for (const r of v.mine) if (!r.leader && r.i >= 0) { near += Math.max(0, 1 - B.gap[r.i * B.n + v.foeLeader.i] / 14); n += 1; }
    return force * edge * (0.8 * Math.exp(-(v.mineClock - 1) / 3.5) + 0.6 * Math.min(1, v.pressure / v.foeLeader.hp) + (n ? 0.6 * near / n : 0));
  }
  // v0.202: the march. (In 23 bot games as Magda 21 had no result: in one she stood at home with 31 Units against 4. The
  // experience above counts an army, hardly where it stands, and siege shares its reward out over the army, so the more
  // Units, the less each step was worth.) Here every hex a Unit comes nearer to their Leader counts by itself, measured
  // from where it stood when I began to think: playing or losing a Unit changes nothing, only walking does.
  // Not in a Harvest Run fight about something else than a Leader: there the goal says where to stand.
  const ELSEWHERE = new Set(["heartland", "seize", "hunt", "escort", "breach", "rout"]);
  let metAt = null; // { me, cells: where the enemies stood when I began to think }
  let marching = null; // { me, force, from: Unit id → { way: hexes to walk from each cell, reach, at: how many when I began } }
  function marchFrom(me) {
    marching = null;
    metAt = { me, cells: state.units.filter((u) => u.alive && isFoe(u.owner, me)).map((u) => cellOf(u.pos)), mine: new Set(state.units.filter((u) => u.alive && u.owner === me).map((u) => u.id)) };
    if (!tuning.march || ELSEWHERE.has(state.matchSetup?.harvestRun?.objective)) return;
    const v = weigh(survey(me)), round = state.turnNumber || 1;
    if (!v.foeLeader || v.foeLeader.i < 0) return;
    const edge = Math.min(1, (v.army - v.foeArmy) / (v.foeArmy + 12) - 0.1), force = tuning.march * Math.max(0, edge) * Math.max(0, Math.min(1, (round - 5) / 5));
    if (force <= 0) return;
    let wells = [];
    try { wells = v061ManaWells().map((x) => cellOf(x.pos)); } catch {}
    const from = new Map(), ways = new Map();
    for (const r of v.mine) {
      if ((r.leader && !r.worn) || r.i < 0 || r.atk <= 0 || !r.u.move || wells.includes(r.i)) continue; // walls, smiths without a hammer, and whoever holds a Well stay
      const enter = costsFor(r.u, v.ground);
      if (!ways.has(enter)) ways.set(enter, wayTo(v.foeLeader.i, enter));
      const way = ways.get(enter);
      from.set(r.u.id, { way, reach: r.range, at: Math.max(r.range, way[r.i]) });
    }
    marching = { me, force, from };
  }
  // AP it takes to walk from each hex to this one, round Mountains and through Water, whoever stands in the way.
  function wayTo(target, enter) {
    const d = new Int16Array(B.n).fill(99), queue = [target];
    d[target] = 0;
    for (let k = 0; k < queue.length; k++) {
      const c = queue[k], step = d[c] + (c === target ? 1 : enter[c]);
      if (step >= 99) continue;
      for (const nx of B.near[c]) if (step < d[nx]) { d[nx] = step; queue.push(nx); }
    }
    return d;
  }
  function marchOf(me, v) {
    if (!marching || marching.me !== me) return 0;
    let sum = 0;
    for (const r of v.mine) {
      const m = r.i >= 0 && marching.from.get(r.u.id);
      if (m) sum += m.at - Math.max(m.reach, m.way[r.i]);
    }
    return 0.01 * marching.force * sum;
  }
  // The whole army goes forward as one choice. Step by step a big army runs the clock out before half of it has been looked
  // at, and the first one down from its hill looks like a mistake until the others come too. Twice: as far as they can, and
  // only where little can hit them. Whoever has somebody to hit is left out: the search has attacks for that.
  function advances(v, danger, trap) {
    const out = [], n = B.n;
    const rows = v.mine.filter((r) => marching.from.has(r.u.id) && !r.stun && (Number(r.u.remainingAP) || 0) >= 1 && (r.u.attacksMade >= 1 || !r.hits.some((d) => d > 0)))
      .map((r) => ({ r, m: marching.from.get(r.u.id) })).filter((x) => x.m.way[x.r.i] > x.m.reach).sort((a, b) => a.m.way[a.r.i] - b.m.way[b.r.i]);
    if (rows.length < 2) return out;
    for (const [name, fear] of [["all", 0.5], ["careful", 5]]) {
      const taken = v.taken.slice(), parts = [], uids = [];
      for (const { r, m } of rows) {
        const u = r.u;
        try { if (canActWith(u)) continue; } catch { continue; }
        const flying = hasKeyword(u, "Flying");
        const far = reach(u, Number(u.remainingAP) || 0, taken, v.ground, flying ? new Float32Array(n) : trap);
        const price = (c) => Math.max(m.reach, m.way[c]) + Math.min(1.3, danger[c] / r.hp) * fear + (flying ? 0 : far.risk[c] * 6);
        let best = r.i, low = price(r.i) - 0.01;
        for (const c of far.list) { const x = price(c) + far.cost[c] * 0.01; if (x < low) { low = x; best = c; } }
        if (best === r.i) continue;
        const cells = [];
        for (let c = best; c !== r.i && c >= 0; c = far.prev[c]) cells.unshift(c);
        let at = u.pos;
        for (const c of cells) { parts.push(walkPart(u, at, B.cells[c])); at = B.cells[c]; }
        taken[r.i] = 0; taken[best] = 1;
        uids.push(u.id);
      }
      if (uids.length >= 2 && !out.some((x) => x.parts.length === parts.length && x.parts.every((q, i) => q.uid === parts[i].uid && q.from === parts[i].from))) out.push({ id: `march:${name}`, kind: "march", why: name, cost: 0, parts });
    }
    return out;
  }
  // v0.197: Skidbladnir also wins with enough Legend Tokens (tuning.legend). The experience above has never seen them, so they count here: from
  // nothing to a won game, the first ones a little and the last ones a lot. Both sides look at it, so the other one tries to stop him.
  function legendOf(v) {
    const of = (r) => {
      if (!r.leader || !r.u.keywords?.LivingLegend) return 0;
      const part = Math.min(1, (Number(r.u.keywords.Legend) || 0) / (window.CornDwarfLeaders?.tuning.legend || 15));
      return part * (0.3 + 0.7 * part);
    };
    let sum = 0;
    for (const r of v.mine) sum += of(r);
    for (const r of v.foes) sum -= of(r);
    return tuning.legend * sum;
  }
  // What lines are compared by: experience if there is any, else (or mixed with) the hand-made score.
  const judge = (f, plan) => (f.end ? f.end : f.push + (f.mind === undefined ? scoreOf(f, plan) : f.mind * tuning.mind + scoreOf(f, plan) * (1 - tuning.mind)));
  function features(me, w, facts) {
    const s = state;
    if (s.winner) return { end: !isFoe(s.winner, me) ? 1e6 : -1e6 };
    const v = survey(me);
    const { mine, foes } = v;
    const myLeader = mine.find((r) => r.leader);
    if (!myLeader && s.units.some((u) => u.owner === me && u.type === "Leader")) return { end: -1e6 };
    const leaders = foes.filter((r) => r.leader);
    const seats = Object.keys(s.players || {}).filter((p) => isFoe(p, me));
    const late = Math.min(1.2, Math.max(0, ((s.turnNumber || 1) - 7) * 0.06));
    const f = { flat: 0, aggr: 0, guard: 0, exposure: 0, wells: 0, myLeader: 0 };
    let score = 0;

    if (myLeader) f.myLeader += life(myLeader.u.health) * w.myLeader;
    for (const l of leaders) {
      const left = life(Math.max(0, l.u.health - pendingDamage(l.u) * (l.worn ? 0.4 : 0.8))) * w.enemyLeader / Math.max(1, leaders.length);
      score -= left * 0.8;
      f.aggr -= left * 0.3;
    }
    score += (seats.length - leaders.length) * w.kill * 6;

    const { army, foeArmy } = weigh(v);
    for (const r of foes) if (!r.leader) score += Math.max(0, (r.u.maxHealth || r.hp) - r.hp) * (w.trade ?? 0.5);
    score += (army - foeArmy) * w.material;

    // Units they can kill next turn are mostly gone; Units I threaten are worth a little.
    f.exposure -= v.lose * w.material * tuning.exposure * (myLeader ? 1 : 0.5);
    score += v.take * w.material * tuning.menace;

    // Danger to my Leader next turn.
    if (myLeader) {
      const steel = v.steel;
      let fire = 0;
      for (const p of seats) {
        if (!s.players[p]) continue;
        const near = foes.some((r) => r.u.owner === p && !r.stun && B.gap[r.i * B.n + myLeader.i] <= (r.u.move || 0) + 3);
        if (near) fire += burn(p, manaNext(p));
      }
      const danger = steel + fire + pendingDamage(myLeader.u);
      if (facts) { facts.danger = danger; facts.health = myLeader.hp; }
      f.guard -= danger * w.threat * 0.7;
      if (danger >= myLeader.hp) score -= w.lethalRisk * (1 + Math.min(1, (danger - myLeader.hp) / myLeader.hp));
      else score -= w.lethalRisk * 0.5 * Math.pow(danger / myLeader.hp, 3);
      if (steel > 0) {
        let guards = 0;
        for (const r of mine) if (!r.leader && B.gap[r.i * B.n + myLeader.i] <= 1) guards += 1;
        f.guard += Math.min(3, guards) * w.threat * 0.6;
      }
    }

    // How close each side is to bringing the other's Leader down.
    const target = v.foeLeader;
    if (target) {
      const pressure = v.pressure;
      const spells = mine.some((r) => B.gap[r.i * B.n + target.i] <= (r.u.move || 0) + 3) ? burn(me, manaNext(me)) : 0;
      f.aggr += Math.min(pressure, target.hp + 4) * w.pressure;
      if (pressure + spells >= target.hp) f.aggr += w.kill;
      f.aggr += tuning.race * Math.exp(-(v.mineClock - 1) / 2.4);
      for (const r of mine) if (!r.leader || r.worn) f.aggr += Math.max(0, 14 - B.gap[r.i * B.n + target.i]) * w.advance;
    }
    if (myLeader) {
      f.guard -= tuning.race * Math.exp(-(v.foeClock - 1) / 2.4);
    }

    // Mana Wells and the Heartland.
    let wells = [];
    try { wells = v061ManaWells(); } catch {}
    const well = w.wells * 3 * ((s.turnNumber || 1) <= 10 ? 1.3 : 0.8);
    const all = [...mine, ...foes];
    for (const x of wells) {
      const i = cellOf(x.pos);
      if (i < 0) continue;
      const on = s.units.find((u) => u.alive && u.pos.q === x.pos.q && u.pos.r === x.pos.r);
      if (on) { f.wells += (on.owner === me ? 1.6 : isFoe(on.owner, me) ? -1 : 0.8) * well; continue; }
      let near = 99;
      for (const r of mine) if (!r.leader && r.i >= 0) near = Math.min(near, B.gap[r.i * B.n + i]);
      if (near < 9) f.wells += (1 - near / 9) * well * 1.2;
    }
    for (const r of all) if (distance(r.u.pos, { q: 0, r: 0 }) <= 2) score += (r.u.owner === me ? 1 : -1 / Math.max(1, seats.length)) * w.heart;

    const myUnits = mine.map((r) => r.u), foeUnits = foes.map((r) => r.u);
    score += terrainScore(s, me, myUnits, foeUnits);
    score += harvestScore(s, me, myUnits, foeUnits);

    const player = s.players[me];
    score += (player.hand || []).length * w.hand;
    let keep = player.manaCurrent || 0;
    try { const f = mpForecast(me); if (f) keep = f.kept; } catch {}
    score += keep * w.mana;
    f.flat = score + f.aggr * late;
    if (learnt() && myLeader && v.foeLeader) f.mind = odds(sense(me, v), scoreOf(f, JUDGE)) * MIND.points;
    f.push = (pushOf(v) + marchOf(me, v) + cornerOf(v) + togetherOf(v) + cardsOf(me, v) + groundOf(me, v) + moultOf(me, v) + kingOf(v) + musterOf(me, v) + rearOf(v) + legendOf(v)) * (f.mind === undefined ? 100 : MIND.points);
    return f;
  }

  // ---- what the learned judgement looks at --------------------------------------------------------------
  // The same numbers for both sides, first whoever has just played (me), then the other, who moves next.
  // Only what a player can see: the board, and how many cards and how much Mana each side has.

  const TRAITS = ["Ranged", "Taunt", "Flying", "Armour", "Shield", "Poison", "FirstStrike", "Static", "Heads", "Cloak", "Elder", "Flameborn", "Waterwalk", "Sandbound", "Forestwalk", "Erode", "Gust", "Conduit", "Burrow", "Perch"];
  const SIDE = ["units", "attack", "health", "move", "range", "worth", "guard", "best", "bad", "stunned", "poison", "hp", "hpLow", "hpMid", "danger", "deadly", "clock", "guards", "lose", "wells", "nearWell", "heart", "advance", "near", "front", "hand", "mana", "ground", "tough", "wide"];
  const SENSES = [...SIDE.map((x) => "my " + x), ...SIDE.map((x) => "your " + x), ...TRAITS.map((x) => "more " + x), "late"];
  function sense(me, v) {
    weigh(v);
    const s = state, out = new Array(SENSES.length).fill(0);
    let wells = [];
    try { wells = v061ManaWells().map((x) => cellOf(x.pos)); } catch {}
    const you = (v.foeLeader || v.foes[0])?.u.owner;
    const side = (at, own, other, seat, lead, target, hurt, clock, lose, army) => {
      const units = own.filter((r) => !r.leader);
      let attack = 0, health = 0, move = 0, range = 0, guard = 0, best = 0, bad = 0, stunned = 0, poison = 0, heart = 0, advance = 0, near = 0, front = 14, tough = 0, wide = 0, held = 0, close = 0;
      for (const r of units) {
        // v0.202: Magda's +2/+2 on a Mountain and a Watchtower's +3 Range stay behind when the Unit goes. Counted as the Unit's
        // own they kept her whole army on its towers: stepping down looked like losing 160 of 200 points.
        const peak = r.u.peakV197 || 0, own = Math.max(1, r.hp - peak);
        attack += Math.max(0, r.atk - peak) * r.strikes; health += own; move += r.u.move || 0; range += Math.max(0, r.range - 1 - (r.u.towerV197 || 0)); guard += r.guard - plateOn(r.u) * tuning.plateWears; best = Math.max(best, r.worth);
        for (const k in r.u.statuses || {}) if (BAD_STATUS.test(k)) bad += 1;
        if (r.stun) stunned += 1;
        poison += Number(r.u.statuses?.Poison?.value) || 0;
        if (own >= 5) tough += 1;
        if (distance(r.u.pos, { q: 0, r: 0 }) <= 2) heart += 1;
        if (target && r.i >= 0) { const g = B.gap[r.i * B.n + target.i]; advance += Math.max(0, 14 - g); if (g <= 4) near += 1; front = Math.min(front, g); }
        if (r.hits.some((d) => d > 0)) wide += 1;
      }
      for (const i of wells) {
        if (i < 0) continue;
        if (own.some((r) => r.i === i)) { held += 1; continue; }
        let g = 9;
        for (const r of units) if (r.i >= 0) g = Math.min(g, B.gap[r.i * B.n + i]);
        close += (1 - g / 9);
      }
      const hp = lead ? lead.hp : 0;
      let guards = 0;
      if (lead && hurt > 0) for (const r of units) if (B.gap[r.i * B.n + lead.i] <= 1) guards += 1; // guarding a Leader nobody can reach is standing around
      const x = [units.length / 5, attack / 15, health / 20, move / 15, range / 4, army / 60, guard / 4, best / 20, bad / 3, stunned, poison / 4, hp / 10, Math.exp(-hp / 3), Math.exp(-hp / 7),
        Math.min(1.5, hurt / Math.max(1, hp)), hurt >= hp ? 1 : 0, Math.exp(-(clock - 1) / 2.4), Math.min(3, guards) / 3, lose / 20, held, close, heart / 3, advance / 40, near / 3, (14 - front) / 10,
        (s.players[seat]?.hand || []).length / 6, manaNext(seat) / 8, terrainScore(s, seat, own.map((r) => r.u), other.map((r) => r.u)) / 10, tough / 3, wide / 4];
      for (let i = 0; i < x.length; i++) out[at + i] = x[i];
    };
    side(0, v.mine, v.foes, me, v.myLeader, v.foeLeader, v.steel, v.foeClock, v.lose, v.army);
    side(SIDE.length, v.foes, v.mine, you, v.foeLeader, v.myLeader, v.pressure, v.mineClock, v.take, v.foeArmy);
    TRAITS.forEach((k, i) => {
      let n = 0;
      for (const r of v.mine) if (!r.leader && r.u.keywords?.[k]) n += 1;
      for (const r of v.foes) if (!r.leader && r.u.keywords?.[k]) n -= 1;
      out[SIDE.length * 2 + i] = n / 3;
    });
    out[SENSES.length - 1] = Math.min(1.5, (s.turnNumber || 1) / 20);
    return out;
  }

  // The learned judgement: the chance of winning from here, as log odds (0 = even), from tests/bot/learn.
  // The hand-made score, corrected by a weighted sum of the senses, with separate weights for early and late in
  // the match.
  let MIND = window.CORN_STRATEGIST_MIND || null;
  function odds(x, hand) {
    const p = Math.min(1, (x[SENSES.length - 1] * 20) / 24), q = 1 - p, m = MIND;
    x.push(hand / 100);
    let u = m.base + m.b0 * q + m.b1 * p;
    for (let i = 0; i < x.length; i++) u += x[i] * (m.early[i] * q + m.late[i] * p);
    return u;
  }
  // It has only seen matches of two Leaders with whole decks. Anything else is left to the hand-made score.
  const learnt = () => !!MIND && tuning.mind > 0 && Object.keys(state.players || {}).length === 2 && !state.matchSetup?.harvestRun && !state.matchSetup?.puzzle;

  // ---- choices --------------------------------------------------------------------------------------
  // A choice is { parts, id }: each part is one visible action (a step of a walk, an attack, a card),
  // written as the clicks a player would make. Cards are named by id because hand positions shift.

  function resolve(step) {
    if (step.t !== "card" && step.t !== "recycle") return step;
    if (step.index !== undefined) return step;
    const index = (state.players[state.activePlayer]?.hand || []).indexOf(step.card);
    if (index < 0) throw new Error("card not in hand");
    return { t: step.t, index };
  }
  // Is this part still what was planned? (A trap or a Reactive hit can stop a walk.)
  function ready(part) {
    if (!part.uid) return true;
    const u = state.units.find((x) => x.id === part.uid);
    if (!u?.alive || (part.from && K(u.pos) !== part.from)) return false;
    if (part.foe) {
      const f = state.units.find((x) => x.id === part.foe);
      if (!f?.alive || K(f.pos) !== part.at) return false;
    }
    return true;
  }
  const walkPart = (u, from, to) => ({ uid: u.id, from: K(from), steps: [{ t: "unit", id: u.id }, { t: "click", q: to.q, r: to.r }] });
  const hitPart = (u, from, foe) => ({ uid: u.id, from: K(from), foe: foe.id, at: K(foe.pos), steps: [{ t: "unit", id: u.id }, { t: "click", q: foe.pos.q, r: foe.pos.r }] });

  // Plays a choice on a copy of `node`. Returns the position it leaves, or null if it can't be done.
  function attempt(node, choice, me) {
    trials += 1;
    state = fork(node);
    clearUi();
    try {
      for (const part of choice.parts) {
        if (!ready(part)) {
          if (part.foe) return null;
          if (choice.kind === "march") continue; // the others go on without it
          break;
        }
        for (const step of part.steps) {
          if (part.foe && step.t === "click" && !(legalCache?.attacks || []).some((t) => t.id === part.foe)) return null; // not a legal attack
          runStep(resolve(step));
        }
        if (state.winner) break;
      }
    } catch { return null; }
    if (state.activePlayer !== me && !state.winner) return null;
    if (pending()) return { more: clickTargets() };
    clearUi();
    return { node: trim(state) };
  }

  // Hidden Glass Traps: the chance that one of them is under each hex.
  function trapRisk(me) {
    const risk = new Float32Array(B.n);
    let hidden = 0;
    const seen = new Set();
    for (const k in state.glassV160 || {}) {
      const g = state.glassV160[k];
      if (g?.trap && isFoe(g.by, me)) hidden += 1; // how many is public (the log), where is not
      else if (g) seen.add(k);
    }
    if (!hidden) return risk;
    const taken = takenCells();
    const spots = [];
    for (let i = 0; i < B.n; i++) if (terrainAt(B.cells[i]) === Terrain.SAND && !taken[i] && !seen.has(K(B.cells[i]))) spots.push(i);
    const p = Math.min(0.5, hidden / Math.max(1, spots.length));
    for (const i of spots) risk[i] = p;
    return risk;
  }

  // Every sensible choice from the position in `node`. focus: a Unit (the Leader to kill) or null.
  // wide: 1 looks at the best few hexes for each idea, 2 and up at more of them.
  function choices(node, me, w, focus, wide = 1) {
    state = fork(node);
    clearUi();
    const out = [];
    const v = survey(me);
    const { mine, foes, taken, ground } = v;
    const trap = trapRisk(me);
    const n = B.n;
    // Damage that can land on each hex next turn.
    const danger = new Float32Array(n);
    for (const f of foes) {
      if (f.stun || f.atk <= 0 || f.i < 0) continue;
      const tiles = reach(f.u, Math.max(0, f.pace - 1) + f.free, taken, ground).list.slice();
      const lit = new Uint8Array(n);
      for (const c of tiles) for (let j = 0; j < n; j++) if (!lit[j] && B.gap[c * n + j] <= f.range) { lit[j] = 1; danger[j] += f.atk * bitesOf(f.u, Math.max(1, (f.pace || 1) - 1)); }
    }
    let wells = [];
    try { wells = v061ManaWells().map((x) => cellOf(x.pos)).filter((i) => i >= 0 && !taken[i]); } catch {}
    const foeLeader = focus ? foes.find((r) => r.u.id === focus) : foes.filter((r) => r.leader).sort((a, b) => a.hp - b.hp)[0];
    const goal = foeLeader || foes[0] || null;

    const myLead = mine.find((r) => r.leader);
    const trapped = !focus && tuning.corner > 0 && !!myLead && cornered(foes, myLead, v, true) >= 1;
    for (const m of mine) {
      const u = m.u;
      const ap = Number(u.remainingAP) || 0;
      if (m.stun || m.i < 0) continue;
      let blocked = null;
      try { blocked = canActWith(u); } catch {}
      if (blocked) continue;
      const flying = hasKeyword(u, "Flying");
      const far = reach(u, ap, taken, ground, flying ? new Float32Array(n) : trap);
      const pathTo = (i) => {
        const cells = [];
        for (let c = i; c !== m.i && c >= 0; c = far.prev[c]) cells.unshift(c);
        let at = u.pos;
        return cells.map((c) => { const p = walkPart(u, at, B.cells[c]); at = B.cells[c]; return p; });
      };
      const cost = (i) => (flying ? 0 : far.risk[i] * (8 + m.worth * 0.5)); // a trap costs Health and two turns of movement
      // v0.205 Karzul: his steps light the tiles behind him, so he hits harder where he arrives than the board says now.
      const lava = !!window.CornMoltenKing && !!u.keywords?.LavaStride;
      const trailed = (i, fn) => {
        const lit = [];
        for (let c = far.prev[i]; c !== undefined && c >= 0; c = far.prev[c]) { const k = K(B.cells[c]), t = terrainAt(B.cells[c]); if (!state.flames?.[k] && CornMoltenKing.lights(B.cells[c]) && t !== Terrain.WATER && t !== Terrain.MOUNTAIN && t !== Terrain.SAND) lit.push(k); if (c === m.i) break; }
        state.flames = state.flames || {};
        for (const k of lit) state.flames[k] = { until: state.turnNumber + 2, by: me };
        try { return fn(); } finally { for (const k of lit) delete state.flames[k]; }
      };

      // Attacks: the best two hexes to hit each enemy from (one more for the Leader being hunted).
      if (ap >= 1 && !(u.attacksMade >= 1) && m.atk > 0) {
        const old = { pos: u.pos, ap: u.remainingAP };
        const byFoe = new Map();
        // v0.212: stepping into the duelist's reach costs 1 AP more, so it may have none left to strike with.
        const duelist = foes.find((r) => r.leader && r.i >= 0 && Duel.isDuelist(r.u)), duel = duelist && !state.reactiveMemory?.[`${state.turnNumber}:${state.activePlayer}:${duelist.u.id}:${u.id}`] ? duelist : null;
        const faced = duel ? duel.u.facing : 0;
        for (const c of far.list) {
          if (far.cost[c] > ap - 1) continue;
          if (duel && u.type !== "Leader" && c !== m.i && far.cost[c] > ap - 2 && B.gap[c * n + duel.i] <= duel.range) continue;
          if (duel) duel.u.facing = duel.u.keywords.Reactive ? turnedBy(duel, c, m.i, far.prev, faced) : faced;
          if (!foes.some((f) => f.i >= 0 && B.gap[c * n + f.i] <= m.range) && !hasKeyword(u, "AbyssalReach")) continue;
          u.pos = { ...B.cells[c] };
          u.remainingAP = ap - far.cost[c];
          let targets = [];
          try { targets = legalAttacks(u); } catch {}
          for (const t of targets) {
            let f = null;
            try { f = lava && c !== m.i ? trailed(c, () => v065CombatForecast(u, t)) : v065CombatForecast(u, t); } catch {}
            const dealt = f ? f.damage : m.atk;
            const pain = f ? (f.attackerDies ? m.worth : m.worth * 0.5 * Math.min(1, (f.attackerDamageTaken || 0) / m.hp)) : 0;
            const rank = dealt * 3 - pain - m.worth * 0.6 * Math.min(1, danger[c] / m.hp) - cost(c) - far.cost[c] * 0.1;
            if (!byFoe.has(t.id)) byFoe.set(t.id, { t, list: [] });
            byFoe.get(t.id).list.push([rank, c]);
          }
        }
        u.pos = old.pos;
        u.remainingAP = old.ap;
        if (duel) duel.u.facing = faced;
        for (const { t, list } of byFoe.values()) {
          list.sort((a, b) => b[0] - a[0]);
          const top = focus ? (t.id === focus ? 5 : 1) : 2 * wide;
          for (const [, c] of list.slice(0, top)) {
            out.push({ id: `a:${u.id}:${c}:${t.id}`, uid: u.id, kind: "attack", foe: t.id, rank: list[0][0] + (t.type === "Leader" ? 4 : 0), cost: cost(c), parts: [...pathTo(c), hitPart(u, B.cells[c], t)] });
          }
        }
      }

      // Walks: forward, to a Well, to safety, and next to what it could hit next turn.
      if (ap >= 1 && !focus) {
        const picks = new Map();
        const consider = (name, value) => {
          let best = null;
          const all = wide > 1 ? [] : null;
          for (const c of far.list) {
            if (c === m.i) continue;
            const x = value(c) - cost(c);
            if (all) all.push([x, c]);
            else if (best === null || x > best[0]) best = [x, c];
          }
          if (all) for (const [, c] of all.sort((a, b) => b[0] - a[0]).slice(0, wide)) { if (!picks.has(c)) picks.set(c, name); }
          else if (best) picks.set(best[1], name);
        };
        const hurt = (c) => Math.min(1.3, danger[c] / m.hp);
        const togo = (c) => (goal ? B.gap[c * n + goal.i] : 0);
        if (u.type === "Leader" && !u.wornV197) {
          consider("safe", (c) => -danger[c] * 3 + togo(c) * 0.2);
          consider("heart", (c) => -distance(B.cells[c], { q: 0, r: 0 }) - danger[c]);
          consider("away", (c) => togo(c) - danger[c] * 0.5);
          consider("forward", (c) => -togo(c) - danger[c] * 0.7);
          if (Duel.isDuelist(u) && u.keywords.Shield) consider("cover", (c) => { // where her small Shield ends up towards the most danger
            const face = directionToAdjacent(B.cells[far.prev[c]] || u.pos, B.cells[c]), at = { pos: B.cells[c] };
            let s = -danger[c];
            for (const f of foes) if (f.i >= 0 && !f.stun && B.gap[f.i * n + c] <= f.pace + f.range && Duel.straightAhead(at, f.u, face)) s += Math.min(2, Math.floor(f.atk / 2)) * 3;
            return s;
          });
          if (tuning.setup && goal && needsGround(u)) { // onto the Sand, beside the trees…
            const was = groundAt(me, m, goal, taken, m.i), worth = (c) => 100 * tuning.setup * (groundAt(me, m, goal, taken, c) - was);
            if (far.list.some((c) => c !== m.i && worth(c) > 0.5)) consider("ground", (c) => worth(c) - danger[c] * 2);
          }
          if (lava) consider("forge", (c) => { // fire on every side, and an enemy to use it on next turn
            const at = u.pos;
            u.pos = { ...B.cells[c] };
            const hot = trailed(c, () => CornMoltenKing.heatOf(u));
            u.pos = at;
            return hot * 2 - Math.max(0, togo(c) - 2) * 0.7 - danger[c] * (1 - hot / 12) * 0.8;
          });
          if (trapped) consider("open", (c) => { let ways = 0; for (let j = 0; j < n; j++) if (B.gap[c * n + j] <= 2) ways += 1; return ways - danger[c] * 5; }); // out of a corner
        } else {
          consider("forward", (c) => -togo(c));
          consider("careful", (c) => -togo(c) - hurt(c) * 6);
          consider("safe", (c) => -hurt(c) * 12 - togo(c) * 0.3);
          if (wells.length) consider("well", (c) => -Math.min(...wells.map((x) => B.gap[c * n + x])) - hurt(c) * 1.5);
          if (danger[m.i] > 0 || v.mine.some((r) => r.leader)) {
            const lead = myLead;
            if (lead && lead.i >= 0 && (danger[lead.i] > 0 || trapped)) {
              consider("guard", (c) => -B.gap[c * n + lead.i] * 2 - togo(c) * 0.2);
              // In the way: on the hexes next to the Leader that the strongest attacker comes through.
              const worst = foes.filter((f) => f.i >= 0 && f.atk > 0 && B.gap[f.i * n + lead.i] <= f.pace * (trapped ? 2 : 1) + f.range).sort((a, b) => b.atk - a.atk)[0];
              if (worst) consider("block", (c) => -Math.abs(B.gap[c * n + lead.i] - 1) * 4 - B.gap[c * n + worst.i]);
            }
          }
          consider("poise", (c) => { // in reach of as many Units as possible next turn, out of theirs
            let s = 0;
            const step = Math.max(0, paceOf(u, c) - 1) + m.range;
            for (const f of foes) if (f.i >= 0 && B.gap[c * n + f.i] <= step) s += hit(m.atk, guardVs(m, f.guard)) >= f.hp ? 3 : 1.2;
            return s - hurt(c) * 7;
          });
        }
        for (const [c, name] of picks) out.push({ id: `m:${u.id}:${c}`, uid: u.id, kind: "move", why: name, cost: cost(c), parts: pathTo(c) });
        if (Duel.isDuelist(u) && u.keywords.Shield && ap >= 2 && !flying && danger[m.i] > 0) for (const c of B.near[m.i]) {
          if (far.prev[c] !== m.i || far.cost[c] !== 1) continue;
          const face = directionToAdjacent(B.cells[c], u.pos); if (face === u.facing) continue;
          if (!foes.some((f) => f.i >= 0 && B.gap[f.i * n + m.i] <= f.pace + f.range && !shieldsHer(u, f.u) && Duel.straightAhead(u, f.u, face))) continue;
          out.push({ id: `m:${u.id}:turn${face}`, uid: u.id, kind: "move", why: "turn", cost: cost(c), parts: [walkPart(u, u.pos, B.cells[c]), walkPart(u, B.cells[c], u.pos)] });
        }
        // Free or special steps the walk above doesn't know (Moonpath, Tailwind, Skirmish).
        try {
          let extra = 0;
          for (const h of legalMoves(u)) {
            const c = cellOf(h);
            if (c < 0 || picks.has(c) || window.CornTunnel?.hop(u, h)) continue; // Tunnel is part of the walk above
            const special = distance(h, u.pos) > 1 || movementCost(u, h) === 0;
            if (!special || extra >= 4) continue;
            extra += 1;
            out.push({ id: `m:${u.id}:${c}`, uid: u.id, kind: "move", why: "special", cost: flying ? 0 : trap[c] * 6, parts: [walkPart(u, u.pos, h)] });
          }
        } catch {}
      }
      if (focus && ap >= 1 && u.attacksMade >= 1 && foeLeader && B.gap[m.i * n + foeLeader.i] <= 2) {
        const aside = far.list.filter((c) => c !== m.i && B.gap[c * n + foeLeader.i] > 1).sort((a, b) => far.cost[a] - far.cost[b] || danger[a] - danger[b])[0];
        if (aside !== undefined) out.push({ id: `m:${u.id}:${aside}`, uid: u.id, kind: "move", why: "aside", cost: cost(aside), parts: pathTo(aside) });
      }
      // v0.206: Every Hammer at Once lands within 2 tiles of the Leader or of a Unit with Plate: one of them steps up for it when it can finish theirs.
      if (focus && ap >= 1 && hammering(me)) {
        const aim = foes.find((f) => f.u.id === focus), long = Number(window.CornDwarves?.tuning?.hammersReach) || 0;
        const need = u.type === "Leader" ? 2 : long && CornDwarves.plateOf(u) > 0 ? long : 0;
        if (aim && aim.i >= 0 && need && B.gap[m.i * n + aim.i] > need) {
          const at = far.list.filter((c) => c !== m.i && B.gap[c * n + aim.i] <= need).sort((a, b) => far.cost[a] - far.cost[b] || danger[a] - danger[b])[0];
          if (at !== undefined) out.push({ id: `m:${u.id}:${at}`, uid: u.id, kind: "move", why: "cast", cost: cost(at), parts: pathTo(at) });
        }
      }
      if (ap >= 1 || u.keywords?.HeroBlessing) {
        try {
          clearUi();
          selectUnit(u.id);
          if (v084AbilityInfo()?.enabled) out.push({ id: `b:${u.id}`, uid: u.id, kind: "ability", open: true, cost: 0, parts: [{ uid: u.id, steps: [{ t: "unit", id: u.id }, { t: "ability" }] }] });
        } catch {}
        clearUi();
      }
    }

    if (!focus && marching?.me === me) for (const c of advances(v, danger, trap)) out.push(c);

    // Cards.
    const player = state.players[me];
    const mana = player.manaCurrent || 0;
    const seen = new Set();
    for (const id of player.hand || []) {
      const card = CARD_DB[id];
      if (!card || seen.has(id)) continue;
      seen.add(id);
      const moults = card.type === "Unit" && !!window.CornMoult?.fits(card, me); // v0.205: onto a Hatchling, for less, and it attacks at once
      if (focus && card.type === "Unit" && !hasCardKeyword(card, "Haste") && !(moults && CornMoult.hosts(me).some((u) => !CornMoult.isNew(u)))) continue;
      const opts = window.CornMechanics156?.optionsOf(card) || [];
      const strain = opts.some((o) => o.id === "strain");
      if (moults || (card.cost || 0) - (strain ? 2 : 0) <= mana) {
        out.push({ id: `c:${id}`, kind: "card", card: id, open: true, cost: 0, parts: [{ steps: [{ t: "card", card: id }] }] });
        for (const o of opts) if (o.id !== "strain" || (card.cost || 0) <= mana) out.push({ id: `c:${id}:${o.id}`, kind: "card", card: id, open: true, cost: 0, parts: [{ steps: [{ t: "card", card: id }, { t: "opt", id: o.id }] }] });
      }
      if (!focus && card.recycleV156 && mana >= card.recycleV156) out.push({ id: `r:${id}`, kind: "card", card: id, cost: tuning.draw ? tuning.draw * CARD * 0.7 * (MIND ? MIND.points : 100) : 0, parts: [{ steps: [{ t: "recycle", card: id }] }] }); // a card goes for the one that comes
    }
    return { wide, list: out, needsGround: !!(tuning.setup && myLead && needsGround(myLead.u)), danger, goal: goal ? goal.i : -1, wells, foes: foes.map((f) => [f.i, f.u.id, f.leader]), mine: mine.map((m) => [m.i, m.u.id, m.leader, m.worth]) };
  }
  const hasCardKeyword = (card, k) => !!(card.keywords && card.keywords[k]);

  // The clicks worth trying next for a card or ability, best first.
  function shortlist(clicks, choice, info, depth, focus) {
    const n = B.n, more = info.wide || 1;
    const foeAt = new Map(info.foes.map((f) => [f[0], f])), myAt = new Map(info.mine.map((m) => [m[0], m]));
    const card = choice.card ? CARD_DB[choice.card] : null;
    const rows = clicks.map((c) => ({ c, i: cellOf(c) })).filter((x) => x.i >= 0);
    const toFoe = (i) => (info.foes.length ? Math.min(...info.foes.filter((f) => f[0] >= 0).map((f) => B.gap[i * n + f[0]])) : 0);
    if (card?.type === "Unit") {
      const lead = info.mine.find((m) => m[2]);
      const pick = new Set();
      const best = (f) => {
        if (more > 1) { for (const [, x] of rows.map((x) => [f(x.i), x]).sort((a, b) => b[0] - a[0]).slice(0, more)) pick.add(x); return; }
        let b = null;
        for (const x of rows) { const s = f(x.i); if (!b || s > b[0]) b = [s, x]; }
        if (b) pick.add(b[1]);
      };
      best((i) => -(info.goal >= 0 ? B.gap[i * n + info.goal] : toFoe(i)));
      best((i) => -(info.goal >= 0 ? B.gap[i * n + info.goal] : 0) - info.danger[i]);
      if (info.wells.length) best((i) => -Math.min(...info.wells.map((x) => B.gap[i * n + x])));
      if (lead && info.danger[lead[0]] > 0) best((i) => -B.gap[i * n + lead[0]]);
      // v0.205 Moult: growing a Hatchling is a different play from an empty tile. The one nearest the enemy, and the one with most to keep.
      const young = window.CornMoult?.fits(card, state.activePlayer) ? rows.filter((x) => myAt.has(x.i)) : [];
      if (young.length) {
        const kept = (x) => { const u = state.units.find((k) => k.id === myAt.get(x.i)[1]); return u ? (u.remainingAP || 0) * 2 + (u.attack || 0) + (u.maxHealth || 0) + (u.keywords?.Heads || 0) * 2 - Object.keys(u.statuses || {}).length * 4 - (CornMoult.isNew(u) ? 3 : 0) : 0; }; // debuffs come along
        const spare = more > 1 ? more : 1;
        for (const f of [(x) => -toFoe(x.i), kept]) for (const x of young.slice().sort((a, b) => f(b) - f(a)).slice(0, spare)) pick.add(x);
      }
      return [...pick].map((x) => x.c);
    }
    const onUnits = rows.filter((x) => foeAt.has(x.i) || myAt.has(x.i));
    if (card?.type === "Spell" && depth === 0) { // who casts it: whoever stands closest to the target side
      const aim = focus ? info.foes.find((f) => f[1] === focus)?.[0] : null;
      return rows.sort((a, b) => (aim != null ? B.gap[a.i * n + aim] - B.gap[b.i * n + aim] : toFoe(a.i) - toFoe(b.i))).slice(0, 3 + more).map((x) => x.c);
    }
    // v0.206 Raise the Armoury: this one is a sacrifice, so the poorest Construct first, and never a good one. (Best first, as for
    // a gift, it fed The Iron Ancestor to the forge.)
    if (choice.kind === "ability" && state.units.some((u) => u.id === choice.uid && u.keywords?.RaiseArmoury)) {
      const price = (x) => { const u = state.units.find((k) => k.id === myAt.get(x.i)?.[1]); return u ? (u.attack || 0) * 2.2 + (u.health || 0) * 1.4 : 99; };
      return rows.map((x) => [price(x), x]).filter((x) => x[0] <= tuning.forge).sort((a, b) => a[0] - b[0]).slice(0, 3 + more).map((x) => x[1].c);
    }
    if (onUnits.length === rows.length) {
      const value = (x) => (foeAt.has(x.i) ? (foeAt.get(x.i)[2] ? 30 : 10) - toFoe(x.i) : myAt.get(x.i)[3] - toFoe(x.i));
      return rows.sort((a, b) => value(b) - value(a)).slice(0, 5 + 3 * more).map((x) => x.c);
    }
    // Hexes: near someone.
    const crowd = (i) => { let s = 0; for (const f of info.foes) if (f[0] >= 0) { const d = B.gap[i * n + f[0]]; s += d === 0 ? 3 : d === 1 ? 2 : d === 2 ? 0.7 : 0; } for (const m of info.mine) if (m[0] >= 0) { const d = B.gap[i * n + m[0]]; s += d === 0 ? 1.4 : d === 1 ? 0.7 : 0; } return s; };
    // And the tiles my Leader has a use for: its own, and those beside it.
    const lead = tuning.setup ? info.mine.find((m) => m[2]) : null, wants = lead && lead[0] >= 0 && info.needsGround;
    const mineToo = (i) => (wants ? [3.5, 2.5][B.gap[i * n + lead[0]]] || 0 : 0);
    return rows.map((x) => [crowd(x.i) + mineToo(x.i), x]).sort((a, b) => b[0] - a[0]).slice(0, 2 + 5 * more).map((x) => x[1].c);
  }

  // Tries a choice; one that needs targets is opened up into one choice per target. each(choice, node).
  // done (optional): the choices already tried from this position, so a second look only tries new targets.
  function tryOut(node, choice, info, me, focus, late, each, done) {
    const covered = new Set(); // targets already reached from another caster
    const go = (c, depth) => {
      if (late() || (done && depth && done.has(c.id))) return;
      const r = attempt(node, c, me);
      if (!r || r.node) { if (done && depth) done.add(c.id); }
      if (!r) return;
      if (r.node) { each(c, r.node); return; }
      if (depth >= 4) return;
      const isSpell = c.card && CARD_DB[c.card]?.type === "Spell";
      for (const click of shortlist(r.more, c, info, depth, focus)) {
        if (isSpell && depth === 1) { const k = `${c.id0 || c.id}|${click.q},${click.r}`; if (covered.has(k)) continue; covered.add(k); }
        const last = c.parts[c.parts.length - 1];
        go({ ...c, id0: c.id0 || c.id, id: `${c.id}>${click.q},${click.r}`, open: false, parts: [...c.parts.slice(0, -1), { ...last, steps: [...last.steps, click] }] }, depth + 1);
      }
    };
    go(choice, 0);
  }

  // ---- the Leader-kill finder ------------------------------------------------------------------------

  // The most damage `me` could still do to this Leader this turn, optimistically.
  function killRoom(me, target) {
    board();
    const taken = takenCells();
    const ground = groundKey();
    const ti = cellOf(target.pos);
    if (ti < 0) return 0;
    const guard = Math.max(0, (() => { try { return armourReduction(target) || 0; } catch { return 0; } })());
    let total = 0, near = false, slack = 0;
    for (const u of state.units) {
      if (!u.alive || u.owner !== me || u.statuses?.Stun || u.statuses?.Slumber) continue;
      const i = cellOf(u.pos);
      if (i < 0) continue;
      const ap = Number(u.remainingAP) || 0;
      if (B.gap[i * B.n + ti] <= ap + 4) near = true;
      if (ap < 1 || u.attacksMade >= 1) continue;
      const range = Math.max(1, u.range || 1);
      if (B.gap[i * B.n + ti] > ap - 1 + range + 1) continue; // +1: a push, a pull or a kill can open the way
      const list = reach(u, ap - 1, taken, ground).list;
      const direct = list.some((c) => B.gap[c * B.n + ti] <= range);
      const heat = u.keywords?.LavaStride ? Math.max(0, ap - 1) : 0; // v0.205: each step Karzul takes lights a tile behind him
      total += hit(attackOf(u) + heat, bladed(u) ? 0 : guard) * bitesOf(u, ap) * (direct ? 1 : 0.6);
    }
    const mana = state.players[me]?.manaCurrent || 0;
    if (near) {
      total += burn(me, mana);
      let left = mana;
      for (const id of state.players[me]?.hand || []) { // buffs, extra AP, Haste Units
        const card = CARD_DB[id];
        if (card?.type === "Unit" && window.CornMoult?.fits(card, me)) { // a Hydra grown out of a Hatchling hits this turn
          const cost = CornMoult.costOf(card), near = CornMoult.hosts(me).filter((u) => u.remainingAP > 0 && !CornMoult.isNew(u) && !u.statuses?.Stun && !u.statuses?.Fused && B.gap[cellOf(u.pos) * B.n + ti] <= u.remainingAP - 1 + Math.max(1, card.range || 1) + 1);
          if (cost <= left && near.length) { total += Math.max(...near.map((u) => { const p = CornMoult.preview(card, u); return hit(p.attack, guard) * p.heads; })); left -= cost; }
          continue;
        }
        if (!card || (card.cost || 0) > left || (card.type === "Spell" && burnOf(card))) continue;
        if (card.type === "Unit" && !hasCardKeyword(card, "Haste")) continue;
        slack += 1.5; left -= card.cost || 0;
      }
    }
    return total + slack + pendingDamage(target) + 2; // fire set this turn burns at the start of theirs
  }

  // Would ending the turn here win? (Poison or fire finishes the Leader at the start of its turn.)
  function endWins(node, me) {
    const hold = state;
    try {
      trials += 1;
      state = fork(node);
      clearUi();
      try { runStep({ t: "end" }); } catch { return false; }
      return !!state.winner && !isFoe(state.winner, me);
    } finally { state = hold; }
  }

  // A line of choices that wins this turn, or as the next one starts; [] if ending the turn now wins; or null. Reads and leaves `state` alone (it works on copies).
  // until: a time on the clock, or a function that says when to stop. cut tells whether it stopped before it had looked at everything.
  let cut = false;
  const findKill = (node, me, w, until) => drain(killSteps(node, me, w, until));
  function* killSteps(node, me, w, until) {
    const hold = state;
    const late = typeof until === "function" ? until : () => clock() > until;
    cut = false;
    try {
      state = node;
      const target = state.units.filter((u) => u.alive && u.type === "Leader" && isFoe(u.owner, me)).sort((a, b) => a.health - b.health)[0];
      if (!target || killRoom(me, target) < target.health) return null;
      if (target.health <= 3 + pendingDamage(target) && endWins(node, me)) return []; // nothing more to do
      const seen = new Set();
      let beam = [{ node, line: [] }];
      for (let depth = 0; depth < 12 && beam.length; depth++) {
        const next = [];
        for (const b of beam) {
          if (late()) { cut = true; return null; }
          const info = choices(b.node, me, w, target.id);
          // Attacks on the Leader first, then what clears the way or adds damage.
          const order = (c) => (c.foe === target.id ? 0 : c.kind === "card" ? 1 : c.kind === "ability" ? 2 : 3);
          info.list.sort((x, y) => order(x) - order(y));
          let win = null;
          for (const c of info.list) {
            if (win || late()) break;
            tryOut(b.node, c, info, me, target.id, () => !!win || late(), (choice, after) => {
              state = after;
              const line = [...b.line, choice];
              if (after.winner) { if (!isFoe(after.winner, me)) win = line; return; }
              const t = after.units.find((u) => u.id === target.id);
              if (!t?.alive) { win = line; return; }
              const key = keyOf(after);
              if (seen.has(key)) return;
              seen.add(key);
              if (t.health <= 2 + pendingDamage(t) && endWins(after, me)) { win = line; return; }
              const room = killRoom(me, t);
              if (room < t.health) return;
              next.push({ node: after, line, rank: room - t.health - t.health * 0.6 });
            });
            yield;
          }
          if (win) return win;
        }
        next.sort((a, b) => b.rank - a.rank);
        beam = next.slice(0, 7);
      }
      return null;
    } finally { state = hold; }
  }

  // Ends my turn on a copy: can they kill my Leader? true / false.
  function* theyKill(node, me, w, until) {
    const hold = state;
    cut = false;
    try {
      trials += 1;
      state = fork(node);
      clearUi();
      try { runStep({ t: "end" }); } catch { return false; }
      if (state.winner) return isFoe(state.winner, me);
      const lead = state.units.find((u) => u.owner === me && u.type === "Leader");
      if (lead && !lead.alive) return true;
      const foe = state.activePlayer;
      if (!isFoe(foe, me)) return false;
      const there = trim(state);
      clearUi();
      yield;
      return !!(yield* killSteps(there, foe, w, until));
    } finally { state = hold; }
  }

  // The cards you might hold: as many as you do, dealt from your hand and deck shuffled together, so the bot
  // never uses what you really have. The same guess for every line it compares in a turn.
  // own: only the order of the deck is unknown.
  function guessHand(seat, own) {
    const p = state.players[seat];
    if (!p?.hand || !p.deck) return;
    const pool = [...(own ? [] : p.hand), ...p.deck].sort();
    let x = 17;
    for (const c of `${state.matchSetup?.terrainSeed || ""}${state.turnNumber}${seat}`) x = (x * 31 + c.charCodeAt(0)) % 2147483647;
    for (let i = pool.length - 1; i > 0; i--) { x = (x * 48271) % 2147483647; const j = x % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    if (own) { p.deck = pool; return; }
    p.deck = pool.splice(p.hand.length);
    p.hand = pool;
  }

  // The walks worth trying in your reply: your Leader out of danger, and your strongest Units forward or into position.
  function replyWalks(info, moved) {
    const rank = { safe: 3, open: 3, away: 2, block: 2, forward: 2, poise: 1.8, guard: 1.5, careful: 1.2 };
    const worthOf = new Map(info.mine.map((m) => [m[1], m[2] ? (info.danger[m[0]] > 0 ? 60 : 0) : m[3]]));
    return info.list.filter((c) => c.kind === "move" && rank[c.why] && !moved.has(c.uid) && worthOf.get(c.uid) > 0)
      .map((c) => [worthOf.get(c.uid) * rank[c.why], c]).sort((a, b) => b[0] - a[0]).slice(0, tuning.replyMoves).map((x) => x[1]);
  }
  // My next turn has begun: my best few attacks, and then how do I stand?
  function strikeBack(me, w) {
    const read = () => { const f = features(me, w); return f.end > 0 ? null : judge(f, JUDGE); }; // null: I win
    let at = trim(state), now = read();
    const sure = (x) => (x === null ? (now ?? 0) + 150 : x); // your best defence may be one I didn't think of, so a win from here is only worth so much
    if (now === null) return 150;
    for (let i = 0; i < tuning.follow; i++) {
      const info = choices(at, me, w, null);
      let best = null;
      for (const c of info.list.filter((c) => c.kind === "attack").sort((a, b) => b.rank - a.rank).slice(0, 5)) {
        const r = attempt(at, c, me);
        if (!r?.node) continue;
        state = r.node;
        const x = read();
        if (x === null) return sure(null);
        if (x > now + 0.5 && (!best || x > best.x)) best = { node: r.node, x };
      }
      if (!best) break;
      at = best.node;
      now = best.x;
    }
    return now;
  }

  // Your likely reply, played on a copy, one step after another: at each step the attack or card that does most for
  // you, judged from your side. (replyCards 0: attacks only.) Then: how do I stand?
  let foreseen = null; // for tests: the match after the last reply it played out
  const afterReply = (node, me, w) => drain(replySteps(node, me, w));
  function* replySteps(node, me, w) {
    const hold = state;
    try {
      trials += 1;
      state = fork(node);
      clearUi();
      const rival = Object.keys(state.players).find((p) => isFoe(p, me));
      if (tuning.replyCards && rival) guessHand(rival);
      runStep({ t: "end" });
      const foe = state.activePlayer;
      let mind; // what experience says once you have played, before my turn starts
      if (!state.winner && isFoe(foe, me)) {
        clearUi();
        const theirs = () => { const f = features(foe, w); return f.mind === undefined ? scoreOf(f, PLANS.siege) : judge(f, PLANS.siege); };
        let at = trim(state), now = theirs();
        const moved = new Set(); // each Unit walks once
        for (let i = 0; i < tuning.replySteps + (tuning.ahead ? 3 : 0); i++) {
          const info = choices(at, foe, w, null);
          const hits = info.list.filter((c) => c.kind === "attack").sort((a, b) => b.rank - a.rank).slice(0, tuning.replyTries);
          const cards = tuning.replyCards ? info.list.filter((c) => c.kind === "card" && c.open && !c.id.includes(":", 2)).slice(0, tuning.replyCards) : [];
          let best = null;
          const weighUp = (after, uid) => {
            state = after;
            const score = theirs();
            if (score > now + 0.5 && (!best || score > best.score)) best = { node: after, score, uid };
          };
          for (const c of hits) {
            const r = attempt(at, c, foe);
            if (r?.node) weighUp(r.node);
            yield;
          }
          for (const c of cards) {
            const count = trials;
            tryOut(at, c, info, foe, null, () => trials - count >= 7, (choice, after) => weighUp(after));
            yield;
          }
          // Moves too: a Unit that steps up beside my Leader has done nothing yet, and wins next turn. So does a Leader that gets away.
          if (tuning.ahead) for (const c of replyWalks(info, moved)) {
            const r = attempt(at, c, foe);
            if (r?.node) weighUp(r.node, c.uid);
            yield;
          }
          if (!best) break;
          if (best.uid) moved.add(best.uid);
          at = best.node;
          now = best.score;
          if (at.winner) break;
        }
        state = foreseen = at;
        if (!state.winner) {
          const f = features(foe, w);
          if (f.mind !== undefined && !f.end) mind = -f.mind;
          trials += 1;
          state = fork(at);
          clearUi();
          runStep({ t: "end" });
        }
      }
      clearUi();
      if (tuning.ahead && !state.winner && state.activePlayer === me) return strikeBack(me, w);
      const f = features(me, w);
      if (mind !== undefined && !f.end) f.mind = mind;
      return judge(f, JUDGE_AFTER);
    } catch { return null; } finally { state = hold; }
  }

  // ---- the turn ---------------------------------------------------------------------------------------

  let queue = null; // { turn, seat, parts, whole }: the rest of what was decided
  let spent = { turn: "", ms: 0 }; // how long I have thought about this turn so far
  let carried = null; // { turn, line }: the line found last time, tried first next time
  const turnId = () => `${matchId()}|${state.turnNumber}|${state.activePlayer}`;

  function nextQueued() {
    if (!queue || queue.turn !== turnId() || !queue.parts.length) { queue = null; return null; }
    const part = queue.parts[0];
    let ok = ready(part);
    if (ok && part.uid) {
      const u = state.units.find((x) => x.id === part.uid);
      ok = !u.statuses?.Stun && !u.statuses?.Slumber && (part.foe ? u.remainingAP >= 1 : !stuck(u));
    }
    let steps = null;
    try { steps = ok ? part.steps.map(resolve) : null; } catch {}
    if (!steps) { queue = null; return null; }
    queue.parts.shift();
    return steps;
  }

  // One decision. begin() starts it, work() goes on with it until it is done or `stop` says it is time for a break.
  function begin(cfg) {
    const me = state.activePlayer, w = weightsFor(cfg), scale = P.budgetScale || 1, turn = turnId(), report = { seat: me, bot: LEVEL };
    trials = 0;
    if (spent.turn !== turn) spent = { turn, ms: 0 };
    const online = !!window.CornOnline?.session?.active; // there it thinks in one go and holds up the page, so it thinks half as long
    const think = tuning.think * (Number(cfg.think) || 1) * (online ? 0.5 : 1), cap = tuning.turnCap * scale * think; // cfg.think: Harvest Run's difficulty
    const budget = (P.LEVELS[LEVEL].budgetMs || 600) * scale * think * (cap ? Math.max(0.25, Math.min(1, 2 - 2 * spent.ms / cap)) : 1);
    return { turn, me, report, match: state, from: clock(), steps: thinking(me, w, budget, report, turn), node: null, left: 0, ms: 0, used: 0, done: false, line: null };
  }
  function work(job, stop) {
    const now = performance.now();
    if (job.left) away += now - job.left;
    sandbox(() => quickly(() => {
      if (job.node) { state = job.node; clearUi(); }
      for (;;) {
        const r = job.steps.next();
        if (r.done) { job.done = true; job.line = r.value; job.used = clock() - job.from; job.trials = trials; return; }
        if (stop && stop()) { job.node = state; return; }
      }
    }));
    job.left = performance.now();
    job.ms += job.left - now;
  }
  function* thinking(me, w, budget, report, turn) {
    board(true);
    const root = rootCopy();
    state = root;
    if (!tuning.peek) for (const seat in state.players) guessHand(seat, seat === me); // from here on it only knows the guess
    clearUi();
    const mem = memory.get(me);
    const chosen = mem && mem.match === matchId() && mem.turn === `${state.turnNumber}:${me}` ? mem : choosePlan(me);
    // The plans compete once, for the first choice of the turn. The winner is kept for the rest of it.
    const plans = chosen.settled ? [chosen.plan] : contenders(chosen);
    Object.assign(report, { plan: chosen.plan, plans, mineClock: chosen.mineClock, foeClock: chosen.foeClock });
    yield;
    const by = clock() + budget * tuning.killShare, from = trials;
    const kill = yield* killSteps(root, me, w, () => clock() > by && trials - from >= tuning.sureKill);
    if (kill) { report.kill = true; return { choices: kill, kill: true, score: 1e6 }; } // no choices left: end the turn and it falls
    const best = yield* search(root, me, w, plans, budget * (1 + 0.25 * (plans.length - 1)), report, turn);
    chosen.plan = report.plan;
    chosen.settled = true;
    return best;
  }

  function strategistPlan(cfg) {
    const queued = nextQueued();
    if (queued) { thought = null; return { steps: queued, queued: true }; }
    const job = thought?.done && thought.key === keyOf(state) && thought.turn === turnId() ? thought : begin(cfg);
    thought = null;
    if (!job.done) work(job);
    const { line, turn, ms } = job;
    spent.ms += job.used;
    P.stats.decisions += 1;
    P.stats.trials += job.trials;
    P.stats.ms += ms;
    P.stats.lastMs = Math.round(ms);
    P.stats.lastTrials = job.trials;
    P.lastPlan = { ...job.report, trials: job.trials, ms: Math.round(ms) };

    if (!line || !line.choices.length) { carried = null; return { end: true, ms }; }
    carried = { turn, line: line.choices.slice(1) };
    // A kill is played to the end; otherwise finish this walk or card, then think again.
    queue = { turn, seat: job.me, parts: (line.kill ? line.choices : line.choices.slice(0, 1)).flatMap((c) => c.parts) };
    if (!line.kill && line.choices[0].kind === "march") queue.steps = queue.parts.length;
    const steps = nextQueued();
    if (!steps) { queue = null; return { end: true, ms }; }
    return { steps, score: line.score, ms };
  }

  // ---- thinking without holding up the page ------------------------------------------------------------
  // In a match on this device the bot's step is called again and again: each call thinks for a few ms and hands the page back,
  // and the one after the last of them makes the move. Sims, online rooms and hidden tabs (whose timers hardly run) think in one go.
  let thought = null; // the decision being worked on
  let actAt = 0;      // it may not move before this: the last move is still being shown
  let straight = "";  // this turn it doesn't think in slices any more (Classic has taken over, or the match changed under it)
  const sliced = () => tuning.slice > 0 && !(P.trialsPerMs > 0) && !document.hidden && !window.CORN_TRIAL_RUN && !window.CornOnline?.session?.active && !!state && !state.winner
    && typeof v058IsBotTurn === "function" && v058IsBotTurn() && !v058BotState.paused && P.seatConfig(state.activePlayer).level === LEVEL && straight !== turnId();
  const decided = () => !!queue && queue.turn === turnId() && queue.parts.length > 0; // the rest of a walk or a card
  const again = (ms) => { clearTimeout(v058BotState.timer); v058BotState.timer = setTimeout(() => v058RunBotStep(), ms); };
  const step = v058RunBotStep, schedule = v058MaybeScheduleBot;
  v058RunBotStep = function () {
    if (!sliced() || decided()) { thought = null; return step.apply(this, arguments); }
    const turn = turnId();
    if (thought && (thought.turn !== turn || thought.match !== state)) thought = null;
    try {
      if (!thought) { thought = begin(P.seatConfig(state.activePlayer)); thought.key = keyOf(state); }
      if (!thought.done) {
        const until = performance.now() + tuning.slice;
        work(thought, () => performance.now() >= until);
        if (!thought.done) return void again(0);
      }
    } catch { thought = null; straight = turn; return step.apply(this, arguments); } // thinks once more in one go; if that fails too, Classic takes over
    const wait = actAt - performance.now();
    if (wait > 1) return void again(wait);
    if (thought.key !== keyOf(state)) { thought = null; straight = turn; } // something changed while it was thinking
    const result = step.apply(this, arguments);
    if (thought) { thought = null; straight = turn; } // nobody asked for it: Classic is playing this turn
    return result;
  };
  v058MaybeScheduleBot = function () {
    const had = v058BotState.timer, result = schedule.apply(this, arguments), beat = V058_PLAYTEST_BOT.delayMs;
    if (!had && v058BotState.timer && queue?.steps && decided() && beat < 5000) again(Math.min(beat, Math.max(beat * 0.18, beat * 5 / queue.steps))); // an army on the march: all of it in the time of about five moves
    if (tuning.early && !had && v058BotState.timer && sliced() && !decided()) { // think while the last move is being shown
      actAt = performance.now() + V058_PLAYTEST_BOT.delayMs;
      again(Math.min(60, V058_PLAYTEST_BOT.delayMs));
    }
    return result;
  };

  // One search for all plans: every position is scored for each of them, and each keeps its own best lines going.
  function* search(root, me, w, plans, budget, report, turn) {
    let deadline = clock() + budget;
    const rate = (leaf) => {
      state = leaf.node;
      const f = features(me, w, leaf.facts);
      leaf.lost = f.end < 0;
      leaf.fair = judge(f, JUDGE) - leaf.cost;
      leaf.by = plans.map((p) => scoreOf(f, PLANS[p]) - leaf.cost);
      leaf.gain = Math.max(...leaf.by.map((x, i) => x - (leaves.length ? endNow.by[i] : x)));
      return leaf;
    };
    const leaves = [];
    state = root;
    marchFrom(me);
    const endNow = rate({ node: root, choices: [], cost: 0, facts: {} });
    leaves.push(endNow);
    // In check: if you can kill my Leader as things stand, this turn decides the match, so it gets more thought.
    const alarm = tuning.alarm > 1 && endNow.facts.health !== undefined && endNow.facts.danger >= endNow.facts.health * 0.8 && (yield* theyKill(root, me, w, clock() + budget * 0.3));
    if (alarm) { endNow.dies = true; deadline += budget * (tuning.alarm - 1); report.alarm = true; }
    const seen = new Set([keyOf(root)]);
    const add = (from, choice, after, into) => {
      const key = keyOf(after);
      if (seen.has(key)) return null;
      seen.add(key);
      const leaf = rate({ node: after, choices: [...from.choices, choice], cost: from.cost + (choice.cost || 0), facts: {} });
      leaves.push(leaf);
      into.push(leaf);
      return leaf;
    };

    // The line found last time, first.
    let ahead = [];
    if (carried && carried.turn === turn && carried.line.length) {
      let at = endNow;
      for (const c of carried.line) {
        const r = attempt(at.node, c, me);
        if (!r || !r.node) break;
        const leaf = add(at, c, r.node, ahead);
        if (!leaf) break;
        at = leaf;
      }
    }

    // layers[n]: the lines of n choices. Each pass goes down the layers, taking the best few lines of each and trying
    // more on them. If that leaves time (a quiet turn), the next pass looks wider, and skips what it tried before.
    const layers = [[endNow], ...Array.from({ length: tuning.maxDepth }, () => [])];
    for (const l of ahead) layers[l.choices.length]?.push(l);
    let repeat = [];
    const tried = new Set(), firsts = []; // the first choices: all of them, and the ones that worked
    let depth = 0, wide = 1, deepest = 0;
    for (; wide <= tuning.widest; wide++) {
      let fresh = 0;
      for (depth = 0; depth < tuning.maxDepth; depth++) {
        // The best line of each plan, then the second best of each...: whoever comes first gets the most time.
        let frontier = layers[0];
        if (depth) {
          const ranked = plans.map((p, i) => layers[depth].slice().sort((a, b) => b.by[i] - a.by[i]));
          const keep = new Set(), beam = tuning.beam + wide - 1;
          for (let k = 0; k < beam; k++) ranked.forEach((list, i) => { if (list[k] && (i === 0 ? k < beam - (plans.length > 1 ? 1 : 0) : k < 2)) keep.add(list[k]); });
          frontier = [...keep];
        }
        if (!frontier.length || clock() > deadline) break;
        const next = layers[depth + 1];
        for (const from of frontier) {
          if (clock() > deadline) break;
          const done = (from.done ||= new Set()); // what has been tried on this line
          const info = choices(from.node, me, w, null, wide);
          let list = info.list;
          // Each starting choice gets a share of the time; attacks and cards go first.
          const order = { march: 0, attack: 0, card: 1, ability: 2, move: 3 };
          if (depth === 0) list.sort((a, b) => order[a.kind] - order[b.kind]);
          else {
            // Later in the line: the choices that looked good at first, and new attacks for whoever just moved.
            const good = new Set(repeat.map((c) => c.id0 || c.id));
            const last = from.choices[from.choices.length - 1];
            const direct = repeat.filter((c) => c.id0); // cards with their targets already picked
            list = [...list.filter((c) => c.kind === "march" && last?.kind !== "march"), ...direct, ...list.filter((c) => !c.open && c.kind !== "march" && (good.has(c.id) || (c.kind === "attack" && !tried.has(c.id)) || (last && c.uid === last.uid)))];
          }
          list = list.filter((c) => !done.has(c.open ? c.id + "*" + wide : c.id)); // a card is opened again for more targets
          const share = depth === 0 ? Math.max(1, (deadline - clock()) * 0.6) : Math.max(1, (deadline - clock()) / 2);
          const stopAt = Math.min(deadline, clock() + share);
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (clock() > deadline || (depth > 0 && clock() > stopAt)) break;
            const slot = depth === 0 ? clock() + Math.max(budget * 0.02, (stopAt - clock()) / (list.length - i) * 3) : stopAt;
            const count = trials;
            fresh += 1;
            done.add(c.open ? c.id + "*" + wide : c.id);
            tryOut(from.node, c, info, me, null, () => clock() > deadline || (clock() > slot && trials - count >= 6), (choice, after) => {
              const leaf = add(from, choice, after, next);
              if (depth === 0) { tried.add(choice.id); if (leaf) firsts.push(leaf); }
            }, c.open ? done : null);
            yield;
          }
        }
        if (depth === 0) {
          firsts.sort((a, b) => b.gain - a.gain);
          repeat = firsts.filter((l) => l.gain > -6).slice(0, tuning.reuse * wide).map((l) => l.choices[0]);
        }
        deepest = Math.max(deepest, depth + 1);
      }
      if (!fresh || clock() > deadline - budget * 0.1) break;
    }

    // Your reply. First the safety check, always made (a pull or a push can bring a Leader that looks safe into reach):
    // a line after which you can kill my Leader is dropped as long as another is left. Then the best safe lines of each
    // plan are played on into your best attacks, and the one that leaves me best off wins.
    const replyLines = tuning.replyLines * (alarm ? 3 : 1);
    const replyBy = Math.max(clock(), deadline) + budget * tuning.replyShare * (alarm ? tuning.alarm : 1);
    let checked = 0;
    const safe = function* (l) {
      if (l.dies !== undefined) return !l.dies;
      if (l.facts.health === undefined) return !(l.dies = false); // no Leader to lose (a Skirmish)
      checked += 1;
      const start = trials, sure = checked <= tuning.sureLines ? tuning.sureTrials : 0;
      const by = clock() + Math.max(1, (replyBy - clock()) / Math.max(1, Math.min(4, replyLines - checked + 1)));
      l.dies = yield* theyKill(l.node, me, w, () => clock() > by && trials - start >= sure);
      l.unsure = cut;
      return !l.dies;
    };
    const more = () => checked < replyLines && (checked < tuning.sureLines || clock() <= replyBy);
    const lines = leaves.filter((l) => !l.lost);
    const finalists = [];
    for (let i = 0; i < plans.length; i++) {
      let got = 0;
      for (const l of lines.slice().sort((a, b) => b.by[i] - a.by[i])) {
        if (got >= tuning.finalists || (l.dies === undefined && !more())) break;
        if (l !== endNow && l.by[i] <= endNow.by[i] + 0.25 && !endNow.dies) { if (got) break; continue; } // no better than ending the turn now
        if (!(yield* safe(l))) continue;
        got += 1;
        if (!finalists.some((x) => x.l === l)) finalists.push({ l, i });
      }
    }
    // Nothing safe among the best: look at the lines with the least damage in reach before giving up.
    if (!finalists.length) {
      const spare = (l) => (l.facts.danger ?? 0) - (l.facts.health ?? 99);
      const calm = lines.filter((l) => !l.dies).sort((a, b) => spare(a) - spare(b) || b.by[0] - a.by[0]);
      checked = 0;
      let found = null;
      for (const c of calm.slice(0, tuning.sureLines * (alarm ? 4 : 1))) if (yield* safe(c)) { found = c; break; }
      const l = found || calm.find((x) => x.dies === undefined) || lines[0] || endNow;
      finalists.push({ l, i: 0 });
    }
    if (finalists.length > 1) {
      const after = [];
      for (const x of finalists) after.push(tuning.look > 0 ? yield* replySteps(x.l.node, me, w) : null);
      // What looks best before your reply isn't always best after it. While there is time: the next best lines, and in
      // between the best one that starts in a way none of these does.
      if (tuning.deepen && tuning.look > 0 && !after.includes(null)) {
        const order = plans.map((p, i) => lines.slice().sort((a, b) => b.by[i] - a.by[i])), used = new Set(finalists.map((x) => x.l)), begun = new Set(finalists.map((x) => x.l.choices[0]?.id));
        for (let k = 0; k < tuning.deepen && clock() < replyBy; k++) {
          const i = (k >> 1) % plans.length, fits = (l) => !used.has(l) && !l.dies && (k % 2 === 0 || !begun.has(l.choices[0]?.id)) && l.by[i] > finalists[0].l.by[i] - 60;
          const l = order[i].find(fits);
          if (!l) continue;
          used.add(l);
          if (l.dies === undefined) { checked = 0; if (!(yield* safe(l))) continue; }
          const v = yield* replySteps(l.node, me, w);
          if (v === null) continue;
          begun.add(l.choices[0]?.id);
          finalists.push({ l, i }); after.push(v); report.deepened = (report.deepened || 0) + 1;
        }
      }
      const look = after.includes(null) ? 0 : tuning.look; // one reply couldn't be played out: compare them all without it
      report.look = look;
      finalists.forEach((x, k) => {
        x.value = x.l.fair * (1 - look) + (look ? (after[k] - x.l.cost) * look : 0) + (x.i === 0 ? tuning.trust : 0);
        if (x.l.unsure) x.value -= w.lethalRisk * 0.1 * Math.min(1, (x.l.facts.danger || 0) / Math.max(1, x.l.facts.health || 1));
      });
      finalists.sort((a, b) => b.value - a.value);
    }
    if (tuning.wander && plans.length > 1 && Math.random() < tuning.wander) { // practice: one of the finalists, or any line at all, even doing nothing
      const from = Math.random() < 0.5 ? finalists : lines.map((l) => ({ l, i: 0 }));
      finalists.unshift(from[Math.floor(Math.random() * from.length)]);
    }
    const { l: best, i: won } = finalists[0];
    best.score = best.by[won];
    const r1 = (x) => Math.round(x * 10) / 10;
    if (marching) report.march = { force: r1(marching.force), units: marching.from.size, all: leaves.filter((l) => l.choices.length === 1 && l.choices[0].kind === "march").map((l) => [l.choices[0].why, r1(l.fair - endNow.fair), !!l.dies]), took: best.choices.findIndex((c) => c.kind === "march") };
    Object.assign(report, { plan: plans[won], lines: leaves.length, depth: deepest, wide: Math.min(wide, tuning.widest), checked, score: r1(best.score), endScore: r1(endNow.by[won]), first: best.choices[0]?.id, length: best.choices.length,
      finalists: finalists.map((x) => ({ plan: plans[x.i], first: x.l.choices[0]?.id || "end", value: x.value === undefined ? null : r1(x.value) })) });
    return best;
  }

  P.planners[LEVEL] = strategistPlan;
  P.internals.levelAdded(); // puts it in the setup menu and reads the saved choice again
  window.CornStrategist = {
    LEVEL, PLANS, tuning, memory,
    plan: strategistPlan,
    reset() { queue = null; carried = null; thought = null; straight = ""; actAt = 0; spent = { turn: "", ms: 0 }; marching = null; metAt = null; memory.clear(); },
    // For tests: each reads a copy of the match and changes nothing.
    evaluate: (seat, planName = "siege", facts) => sandbox(() => { board(true); state = rootCopy(); return evaluate(seat, weightsFor({ personality: "tactician" }), PLANS[planName], facts); }),
    findKill: (seat, trialsMax = 3000) => sandbox(() => { board(true); state = rootCopy(); const until = P.trialsPerMs > 0 ? trials / P.trialsPerMs + trialsMax / P.trialsPerMs : clock() + trialsMax; return findKill(state, seat, weightsFor({ personality: "tactician" }), until); }),
    choices: (seat, focus) => sandbox(() => { board(true); state = rootCopy(); const n = state; const info = choices(n, seat, weightsFor({ personality: "tactician" }), focus); return info.list.map((c) => ({ id: c.id, works: !!attempt(n, c, seat)?.node })); }),
    afterReply: (seat) => sandbox(() => { board(true); state = rootCopy(); return afterReply(state, seat, weightsFor({ personality: "tactician" })); }),
    // The match it expects after your turn, if `seat` ended its turn now: the Health of every Unit still alive.
    foresee: (seat) => sandbox(() => quickly(() => { board(true); state = rootCopy(); foreseen = null; const value = afterReply(state, seat, weightsFor({ personality: "tactician" })); return foreseen && { value, winner: foreseen.winner || null, health: Object.fromEntries(foreseen.units.filter((u) => u.alive).map((u) => [u.id, u.health])) }; })),
    SENSES, quickly,
    learn(mind) { MIND = mind; },
    get mind() { return MIND; },
    // For the learner: what it saw, and the hand-made score, of the match as it stands.
    sense: (seat) => sandbox(() => quickly(() => { board(true); state = rootCopy(); const v = survey(seat); return { x: sense(seat, v), hand: evaluate(seat, weightsFor({ personality: "tactician" }), JUDGE) }; })),
    // How cornered each Leader is: { mine: by the turn after next, theirs: next turn }.
    corner: (seat) => sandbox(() => { board(true); state = rootCopy(); const v = weigh(survey(seat)); return { mine: cornered(v.foes, v.myLeader, v, true), theirs: cornered(v.mine, v.foeLeader, v, false) }; }),
    rear: (seat) => sandbox(() => { board(true); state = rootCopy(); const v = weigh(survey(seat)); return rearOf(v); }),
    choosePlan: (seat) => sandbox(() => { board(true); state = rootCopy(); return choosePlan(seat); }),
    survey: (seat) => sandbox(() => { board(true); state = rootCopy(); const v = survey(seat); return { mine: v.mine.map((r) => ({ id: r.u.id, hits: r.hits.map((d, j) => (d ? v.foes[j].u.id : null)).filter(Boolean), deals: Object.fromEntries(r.hits.map((d, j) => [v.foes[j].u.id, d]).filter((x) => x[1])) })), foes: v.foes.map((r) => ({ id: r.u.id, hits: r.hits.map((d, j) => (d ? v.mine[j].u.id : null)).filter(Boolean) })) }; })
  };
})();
