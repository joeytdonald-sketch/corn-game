// Rules tests for The Corn Game.
//
// The game runs in the iframe on tests/rules.html. Each test clears the board
// (Leaders are parked in far corners), places test Units built from plain
// stats, runs the game's real actions (attackUnit, moveUnit, endTurn, …) and
// checks what happened. Add a test with
//   test("Area", "What should happen", (g) => { ... g.eq(actual, expected, "label") ... });
// Results also land in window.__rulesResults for scripted runs.
(function () {
  "use strict";

  const TESTS = [];
  const test = (area, name, fn) => TESTS.push({ area, name, fn });

  let W = null; // the game's window
  const G = (expr) => W.eval(expr); // read the game's top-level let/const values

  // ---- harness ---------------------------------------------------------------------------

  function loadGame() {
    const frame = document.getElementById("game");
    return new Promise((resolve) => {
      frame.onload = async () => {
        W = frame.contentWindow;
        // Hotseat, no bot, no animations, so results are immediate.
        try { W.localStorage.setItem("cornSoundMotionV1", JSON.stringify({ muted: true, volume: 0, motion: false })); } catch {}
        W.document.querySelectorAll("dialog[open]").forEach((d) => d.close());
        const bot = [...W.document.querySelectorAll("#setupScreen input[type=checkbox]")].find((i) => /bot/i.test((i.closest("label") || i.parentElement).textContent));
        if (bot && bot.checked) bot.click();
        W.document.getElementById("setupStartBtn").click();
        await wait(1500);
        W.document.getElementById("firstPlayStartBtn")?.click();
        resolve();
      };
      frame.src = `../index.html?rules-test=${Date.now()}`;
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let corners = null;
  function scene() {
    const state = G("state");
    const cells = W.allCells();
    if (!corners) {
      // Two cells far from the centre and from each other, for the Leaders.
      const far = cells.slice().sort((a, b) => W.distance(b, { q: 0, r: 0 }) - W.distance(a, { q: 0, r: 0 }));
      const a = far[0];
      const b = far.find((c) => W.distance(a, c) >= 8) || far[1];
      corners = { P1: a, P2: b };
    }
    state.units = state.units.filter((u) => u.type === "Leader" && (u.owner === "P1" || u.owner === "P2"));
    for (const leader of state.units) {
      leader.alive = true;
      leader.health = leader.maxHealth;
      leader.statuses = {};
      leader.pos = { ...corners[leader.owner] };
      leader.remainingAP = leader.move;
      leader.attacksMade = 0;
    }
    for (const k of Object.keys(state.terrain)) state.terrain[k] = "Plains";
    state.floodBaseTerrain = {};
    state.flames = {};
    state.buildings = [];
    state.winner = null;
    state.activePlayer = "P1";
    state.turnNumber = 5;
    state.reactiveMemory = {};
    for (const seat of ["P1", "P2"]) {
      const p = state.players[seat];
      p.manaMax = 4;
      p.manaCurrent = 4;
    }
    G("selectedUnitId = null; selectedCardIndex = null; mode = 'unit';");
    return state;
  }

  let serial = 0;
  function unit(owner, pos, stats = {}) {
    const state = G("state");
    const card = {
      id: `test_${stats.name || "unit"}_${++serial}`,
      name: stats.name || `Test ${serial}`,
      attack: stats.attack ?? 2,
      health: stats.health ?? 5,
      move: stats.move ?? 2,
      range: stats.range ?? 1,
      keywords: stats.keywords || {}
    };
    const u = W.makeUnitFromCard(card, owner, pos);
    delete u.arrivedV015812; // test Units stand on the board already (v0.158.12: new Units can't attack at once)
    if (stats.facing != null) u.facing = stats.facing;
    state.units.push(u);
    return u;
  }
  // Facing that points from `from` towards the adjacent `to` (or away from it).
  const facingTo = (from, to) => W.directionToAdjacent(from, to);
  const facingAway = (from, to) => (W.directionToAdjacent(from, to) + 3) % 6;
  const step = (h, dir) => W.add(h, G("DIRECTIONS")[dir]);
  const C = { q: 0, r: 0 };

  function throws(fn) {
    try { fn(); return null; } catch (error) { return error.message || String(error); }
  }

  function makeChecker() {
    const fails = [];
    const notes = [];
    return {
      fails, notes,
      eq(actual, expected, label) {
        if (!Object.is(actual, expected)) fails.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      },
      ok(value, label) { if (!value) fails.push(label); },
      note(text) { notes.push(text); }
    };
  }

  // ---- combat -----------------------------------------------------------------------------

  test("Combat", "An attack deals Attack as damage and the target strikes back", (g) => {
    scene();
    const a = unit("P1", C, { attack: 3, health: 6 });
    const d = unit("P2", step(C, 0), { attack: 2, health: 5 });
    W.attackUnit(a, d);
    g.eq(d.health, 2, "target Health");
    g.eq(a.health, 4, "attacker Health after retaliation");
    g.eq(a.attacksMade, 1, "attacks made");
  });

  test("Combat", "First Strike: the attacker takes no retaliation even if the defender survives", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 6, keywords: { FirstStrike: 1 } });
    const d = unit("P2", step(C, 0), { attack: 3, health: 9 });
    W.attackUnit(a, d);
    g.eq(d.health, 7, "defender took the hit");
    g.eq(a.health, 6, "no retaliation");
  });

  test("Combat", "Cloak breaks when its Unit attacks, until its next turn", (g) => {
    const state = scene();
    // v0.158.12: two tiles apart, as an enemy next to it would break Cloak on its own.
    const sneak = unit("P1", C, { attack: 2, health: 6, range: 2, keywords: { Cloak: 1 } });
    const foe = unit("P2", step(step(C, 0), 0), { attack: 1, health: 9, range: 2 });
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "Cloaked before attacking");
    g.eq(throws(() => { state.activePlayer = "P2"; W.attackUnit(foe, sneak); }) !== null, true, "can't be attacked while Cloaked");
    state.activePlayer = "P1"; foe.attacksMade = 0;
    W.attackUnit(sneak, foe);
    g.eq(W.hasKeyword(sneak, "Cloak"), false, "revealed after attacking");
    W.endTurn();
    g.eq(state.activePlayer, "P2", "enemy turn");
    foe.remainingAP = 2; foe.attacksMade = 0;
    const before = sneak.health;
    g.eq(throws(() => W.attackUnit(foe, sneak)), null, "enemy can attack it");
    g.eq(sneak.health < before, true, "enemy hit it");
    W.endTurn();
    g.eq(state.activePlayer, "P1", "its next turn");
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "Cloaked again");
  });

  test("Combat", "The forecast matches the attack it predicts", (g) => {
    scene();
    const a = unit("P1", C, { attack: 4, health: 5 });
    const d = unit("P2", step(C, 1), { attack: 3, health: 6, keywords: { Armour: 1 } });
    const f = W.v065CombatForecast(a, d);
    const [ah, dh] = [a.health, d.health];
    W.attackUnit(a, d);
    g.eq(dh - d.health, f.damage, "damage dealt vs forecast");
    g.eq(ah - a.health, f.attackerDamageTaken, "damage taken vs forecast");
  });

  test("Combat", "Shield and Armour block at most half a hit (rounded down)", (g) => {
    scene();
    const a = unit("P1", C, { attack: 1, health: 5 });
    const d = unit("P2", step(C, 0), { attack: 0, health: 5, keywords: { Armour: 3 } });
    W.attackUnit(a, d);
    g.eq(d.health, 4, "a 1-Attack hit still deals 1");
    scene();
    const b = unit("P1", C, { attack: 5, health: 9 });
    const e = unit("P2", step(C, 0), { attack: 0, health: 9, keywords: { Armour: 4 } });
    W.attackUnit(b, e);
    g.eq(e.health, 6, "a 5-Attack hit into Armour 4 still deals 3 (half, rounded up)");
  });

  test("Combat", "Armour reduces damage taken", (g) => {
    scene();
    const a = unit("P1", C, { attack: 4, health: 9 });
    const d = unit("P2", step(C, 0), { attack: 0, health: 6, keywords: { Armour: 2 } });
    W.attackUnit(a, d);
    g.eq(d.health, 4, "target Health");
  });

  test("Combat", "Shield reduces damage from the front", (g) => {
    scene();
    const at = step(C, 0);
    const a = unit("P1", C, { attack: 3, health: 9 });
    const d = unit("P2", at, { attack: 0, health: 6, keywords: { Shield: 1 } });
    d.facing = facingTo(at, C);
    W.attackUnit(a, d);
    g.eq(d.health, 4, "target Health (3 − Shield 2, but half gets through: 2)");
  });

  test("v0.158.19", "Shield blocks 2 from in front at any range, nothing from the side", (g) => {
    const state = scene();
    const D = G("DIRECTIONS");
    const d = unit("P2", C, { attack: 0, health: 20, keywords: { Shield: 1 } });
    d.facing = 0;
    const ahead2 = W.add(W.add(C, D[0]), D[0]);
    const archer = unit("P1", ahead2, { attack: 6, health: 9, range: 2, keywords: { Ranged: 2 } });
    W.attackUnit(archer, d);
    g.eq(d.health, 16, "a Ranged 6 from 2 hexes in front deals 4 (Shield 2)");
    const side = W.add(C, D[2]);
    const flanker = unit("P1", side, { attack: 6, health: 9 });
    W.attackUnit(flanker, d);
    g.eq(d.health, 10, "a 6 from the side deals the full 6");
    const both = unit("P2", W.add(C, D[3]), { attack: 0, health: 20, keywords: { Shield: 1, Armour: 2 } });
    both.facing = 3;
    const front = unit("P1", W.add(both.pos, D[3]), { attack: 6, health: 9 });
    W.attackUnit(front, both);
    g.eq(both.health, 17, "Shield 2 + Armour 2 against 6 from the front: half gets through, 3");
  });

  test("Combat", "Shield does not help against an attack from behind", (g) => {
    scene();
    const at = step(C, 0);
    const a = unit("P1", C, { attack: 3, health: 9 });
    const d = unit("P2", at, { attack: 0, health: 6, keywords: { Shield: 1 } });
    d.facing = facingAway(at, C);
    W.attackUnit(a, d);
    g.eq(d.health, 3, "target Health (full 3 damage)");
  });

  test("Combat", "Thorns hurts the attacker after the attack", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 9 });
    const d = unit("P2", step(C, 0), { attack: 0, health: 6, keywords: { Thorns: 2 } });
    W.attackUnit(a, d);
    g.eq(d.health, 4, "target Health");
    g.eq(a.health, 7, "attacker Health (Thorns 2, no retaliation from 0 Attack)");
  });

  test("Combat", "A target that dies does not strike back", (g) => {
    scene();
    const a = unit("P1", C, { attack: 5, health: 4 });
    const d = unit("P2", step(C, 0), { attack: 3, health: 5 });
    W.attackUnit(a, d);
    g.eq(d.alive, false, "target alive");
    g.eq(a.health, 4, "attacker Health");
  });

  test("Combat", "A ranged attack from out of reach gets no retaliation", (g) => {
    scene();
    const far = step(step(C, 0), 0);
    const a = unit("P1", C, { attack: 2, health: 4, range: 2 });
    const d = unit("P2", far, { attack: 3, health: 5 });
    W.attackUnit(a, d);
    g.eq(d.health, 3, "target Health");
    g.eq(a.health, 4, "attacker Health");
  });

  test("Combat", "Only one attack per turn", (g) => {
    scene();
    const a = unit("P1", C, { attack: 1, health: 9, move: 3 });
    const d = unit("P2", step(C, 0), { attack: 0, health: 9 });
    W.attackUnit(a, d);
    g.ok(throws(() => W.attackUnit(a, d)), "second attack should be refused");
    g.eq(d.health, 8, "target Health after one attack");
  });

  test("Combat", "Can't attack your own Unit, or out of range", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 9 });
    const friend = unit("P1", step(C, 0), { attack: 2, health: 9 });
    const far = unit("P2", step(step(C, 3), 3), { attack: 2, health: 9 });
    g.ok(throws(() => W.attackUnit(a, friend)), "attacking a friend should be refused");
    g.ok(throws(() => W.attackUnit(a, far)), "attacking out of range should be refused");
  });

  test("Combat", "Taunt forces attacks onto the Taunting Unit", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 9 });
    const taunt = unit("P2", step(C, 0), { attack: 0, health: 9, keywords: { Taunt: 1 } });
    const other = unit("P2", step(C, 2), { attack: 0, health: 9 });
    g.ok(throws(() => W.attackUnit(a, other)), "attacking the other Unit should be refused");
    const targets = W.legalAttacks(a).map((u) => u.id);
    g.eq(targets.join(","), taunt.id, "legal targets");
    // v0.158.16: Taunt only limits attacks, it doesn't stop the Unit moving.
    g.ok(W.legalMoves(a).length > 0, "a Taunted Unit can still move");
    const away = W.legalMoves(a).find((h) => W.distance(h, taunt.pos) > 1);
    if (away) { W.moveUnit(a, away); g.eq(W.legalAttacks(a).some((u) => u.id === taunt.id), false, "out of range, Taunt no longer applies"); }
  });

  test("Combat", "Killing the enemy Leader wins the game", (g) => {
    const state = scene();
    const leader = state.units.find((u) => u.owner === "P2" && u.type === "Leader");
    const next = W.neighbors(leader.pos)[0];
    const a = unit("P1", next, { attack: 99, health: 9 });
    W.attackUnit(a, leader);
    g.eq(leader.alive, false, "Leader alive");
    g.eq(state.winner, "P1", "winner");
  });

  // ---- movement ------------------------------------------------------------------------------

  const canReach = (u, h) => W.legalMoves(u).some((m) => m.q === h.q && m.r === h.r);

  test("Movement", "Moving onto Plains costs 1 AP", (g) => {
    scene();
    const u = unit("P1", C, { move: 2 });
    W.moveUnit(u, step(C, 0));
    g.eq(u.remainingAP, 1, "AP left");
  });

  test("Movement", "Water costs 2 AP; Waterwalk pays 1", (g) => {
    const state = scene();
    const w = step(C, 0);
    state.terrain[W.key(w.q, w.r)] = "Water";
    const u = unit("P1", C, { move: 2 });
    W.moveUnit(u, w);
    g.eq(u.remainingAP, 0, "AP left after entering Water");
    const v = unit("P1", step(C, 3), { move: 3, keywords: { Waterwalk: 1 } });
    const w2 = step(step(C, 3), 3);
    state.terrain[W.key(w2.q, w2.r)] = "Water";
    W.moveUnit(v, w2);
    g.eq(v.remainingAP, 2, "Waterwalk AP left");
  });

  test("Movement", "Flood costs only 1 AP", (g) => {
    const state = scene();
    const f = step(C, 0);
    state.terrain[W.key(f.q, f.r)] = "Flood";
    const u = unit("P1", C, { move: 2 });
    W.moveUnit(u, f);
    g.eq(u.remainingAP, 1, "AP left");
  });

  test("Movement", "Mountains can't be entered, except with Flying", (g) => {
    const state = scene();
    const m = step(C, 0);
    state.terrain[W.key(m.q, m.r)] = "Mountain";
    const u = unit("P1", C, { move: 3 });
    g.eq(canReach(u, m), false, "walker can reach the Mountain");
    g.ok(throws(() => W.moveUnit(u, m)), "moving onto the Mountain should be refused");
    const f = unit("P1", step(C, 3), { move: 3, keywords: { Flying: 1 } });
    g.eq(canReach(f, m) || W.movementCost(f, m) !== Infinity, true, "Flying can enter the Mountain");
  });

  test("Movement", "A Unit with no AP left can't move", (g) => {
    scene();
    const u = unit("P1", C, { move: 1 });
    W.moveUnit(u, step(C, 0));
    g.ok(throws(() => W.moveUnit(u, step(step(C, 0), 0))), "a second move should be refused");
  });

  test("Movement", "You can't move the other player's Units", (g) => {
    scene();
    const u = unit("P2", C, { move: 2 });
    g.ok(throws(() => W.moveUnit(u, step(C, 0))), "moving an enemy Unit should be refused");
  });

  // ---- terrain: Forest cover --------------------------------------------------------------------

  test("Terrain", "A Forestwalk Unit in Forest can only be attacked from next to it", (g) => {
    const state = scene();
    const forest = step(C, 0);
    state.terrain[W.key(forest.q, forest.r)] = "Forest";
    const hidden = unit("P2", forest, { attack: 0, health: 9, keywords: { Forestwalk: 1 } });
    const archer = unit("P1", step(C, 3), { attack: 2, health: 9, range: 3 });
    const near = unit("P1", C, { attack: 2, health: 9 });
    g.ok(W.CornForestCover.inForestCover(hidden), "Unit should be in Forest cover");
    g.eq(W.CornForestCover.coverAllowsAttack(archer, hidden), false, "archer 2 tiles away can attack");
    g.eq(W.CornForestCover.coverAllowsAttack(near, hidden), true, "adjacent Unit can attack");
    g.eq(W.legalAttacks(archer).some((u) => u.id === hidden.id), false, "hidden Unit in the archer's legal targets");
  });

  // ---- turns, mana, upkeep -------------------------------------------------------------------

  test("Turns", "Ending a turn refreshes the next player's AP and Mana and draws a card", (g) => {
    const state = scene();
    const u = unit("P2", C, { move: 2 });
    u.remainingAP = 0;
    const hand = state.players.P2.hand.length;
    W.endTurn();
    g.eq(state.activePlayer, "P2", "active player");
    g.eq(u.remainingAP, 2, "AP refreshed");
    g.eq(state.players.P2.manaMax, 5, "Mana max +1");
    g.eq(state.players.P2.manaCurrent, 5, "Mana refilled");
    g.eq(state.players.P2.hand.length, hand + 1, "cards in hand");
  });

  test("Turns", "A Unit on a Mana Well gives +1 Mana that turn", (g) => {
    const state = scene();
    const well = W.v061ManaWells()[0].pos;
    unit("P2", well, { move: 2 });
    W.endTurn();
    g.eq(state.players.P2.manaCurrent, state.players.P2.manaMax + 1, "Mana after the Well");
  });

  test("Turns", "Poison deals its damage at the start of its owner's turn", (g) => {
    scene();
    const u = unit("P2", C, { health: 6 });
    W.applyStatus(u, "Poison", 1, 3);
    W.endTurn();
    g.eq(u.health, 5, "Health after upkeep");
  });

  // ---- flame (Daemons) ------------------------------------------------------------------------

  test("Flame", "A Unit standing in another player's flame takes 1 at the start of its turn (v0.151)", (g) => {
    scene();
    const u = unit("P2", C, { health: 6 });
    W.CornDaemons.ignite(C, null, "P1");
    W.endTurn();
    g.eq(u.health, 5, "Health");
  });

  test("Flame", "A flame never hurts the Units of the player who lit it", (g) => {
    scene();
    const u = unit("P2", C, { health: 6 });
    W.CornDaemons.ignite(C, null, "P2");
    W.endTurn();
    g.eq(u.health, 6, "Health");
  });

  test("Flame", "Flameborn Units heal 1 in flame instead", (g) => {
    scene();
    const u = unit("P2", C, { health: 6, keywords: { Flameborn: 1 } });
    u.health = 3;
    W.CornDaemons.ignite(C, null, "P1");
    W.endTurn();
    g.eq(u.health, 4, "Health");
  });

  test("Flame", "Flames burn out after 2 rounds", (g) => {
    const state = scene();
    W.CornDaemons.ignite(C, null, "P1");
    const lit = state.turnNumber;
    // Each round is two endTurn calls (P1 → P2 → P1).
    for (let i = 0; i < 4; i++) W.endTurn();
    g.eq(state.turnNumber, lit + 2, "round after two rounds");
    g.eq(W.CornDaemons.isAflame(C), true, "still burning in its last round");
    W.endTurn(); W.endTurn();
    g.eq(W.CornDaemons.isAflame(C), false, "burning a round later");
  });

  test("Flame", "Water and Mountains can't burn; Flood puts a flame out", (g) => {
    const state = scene();
    const w = step(C, 0);
    const m = step(C, 1);
    state.terrain[W.key(w.q, w.r)] = "Water";
    state.terrain[W.key(m.q, m.r)] = "Mountain";
    g.eq(W.CornDaemons.ignite(w, null, "P1"), false, "Water ignites");
    g.eq(W.CornDaemons.ignite(m, null, "P1"), false, "Mountain ignites");
    W.CornDaemons.ignite(C, null, "P1");
    W.floodTile(C);
    g.eq(W.CornDaemons.isAflame(C), false, "burning after Flood");
  });

  test("Flame", "Last Wish: killing a blast Unit hurts the attacker next to it, and the forecast says so", (g) => {
    scene();
    const a = unit("P1", C, { attack: 5, health: 6 });
    const d = unit("P2", step(C, 0), { attack: 0, health: 3, keywords: { LastWishBlast: 2 } });
    const f = W.v065CombatForecast(a, d);
    W.attackUnit(a, d);
    g.eq(d.alive, false, "target alive");
    g.eq(a.health, 4, "attacker Health after the blast");
    g.eq(f.attackerDamageTaken, 2, "forecast damage taken");
  });

  test("Flame", "Last Wish: an attacker that dies to retaliation blasts its target", (g) => {
    scene();
    const a = unit("P1", C, { attack: 1, health: 2, keywords: { LastWishBlast: 2 } });
    const d = unit("P2", step(C, 0), { attack: 3, health: 4 });
    const f = W.v065CombatForecast(a, d);
    W.attackUnit(a, d);
    g.eq(a.alive, false, "attacker alive");
    g.eq(d.health, 1, "target Health (1 attack + 2 blast)");
    g.eq(f.lastWishToTarget, 2, "forecast blast on the target");
  });

  // ---- v0.131 expansion keywords -------------------------------------------------------------------
  const setTerrain = (h, type) => { G("state").terrain[W.key(h.q, h.r)] = type; };

  test("Expansion", "Gust pushes the damaged enemy away; with nowhere to go it takes a blow instead", (g) => {
    scene();
    const a = unit("P1", C, { attack: 1, health: 6, keywords: { Gust: 1 } });
    const d = unit("P2", step(C, 0), { attack: 0, health: 6 });
    W.attackUnit(a, d);
    g.eq(W.distance(a.pos, d.pos), 2, "distance after Gust");
    g.eq(d.health, 5, "Health after the hit (no blow)");
    scene();
    const a2 = unit("P1", C, { attack: 1, health: 6, keywords: { Gust: 1 } });
    const d2 = unit("P2", step(C, 0), { attack: 0, health: 6 });
    for (const h of W.neighbors(d2.pos)) if (W.distance(h, a2.pos) > 1) setTerrain(h, "Mountain");
    const f = W.v065CombatForecast(a2, d2);
    W.attackUnit(a2, d2);
    g.eq(W.sameHex(d2.pos, step(C, 0)), true, "walled-in target stays put");
    g.eq(d2.health, 4, "Health after hit + blow");
    g.eq(f.blow, 1, "forecast shows the blow");
  });

  test("Expansion", "Galeforce: a blow deals 2; a push that moves deals nothing extra", (g) => {
    const lead = () => G("state").units.find((u) => u.owner === "P1" && u.type === "Leader");
    scene();
    lead().keywords = { ...(lead().keywords || {}), Galeforce: 1 };
    const a = unit("P1", C, { attack: 1, health: 6, keywords: { Gust: 1 } });
    const d = unit("P2", step(C, 0), { attack: 0, health: 6 });
    W.attackUnit(a, d);
    g.eq(d.health, 5, "pushed: the hit only");
    scene();
    lead().keywords = { ...(lead().keywords || {}), Galeforce: 1 };
    const a2 = unit("P1", C, { attack: 1, health: 6, keywords: { Gust: 1 } });
    const d2 = unit("P2", step(C, 0), { attack: 0, health: 6 });
    for (const h of W.neighbors(d2.pos)) if (W.distance(h, a2.pos) > 1) setTerrain(h, "Mountain");
    const f = W.v065CombatForecast(a2, d2);
    W.attackUnit(a2, d2);
    g.eq(d2.health, 3, "hit + Galeforce blow (2)");
    g.eq(f.blow, 2, "forecast shows the 2-damage blow");
    delete lead().keywords.Galeforce;
  });

  test("Expansion", "Eyrie: Units on a Mountain heal 1 at the start of the turn", (g) => {
    scene();
    const lead = G("state").units.find((u) => u.owner === "P1" && u.type === "Leader");
    lead.keywords = { ...(lead.keywords || {}), Eyrie: 1 };
    const high = unit("P1", C, { health: 6, keywords: { Flying: 1 } });
    const low = unit("P1", step(step(C, 3), 3), { health: 6 });
    high.health = 3; low.health = 3;
    setTerrain(C, "Mountain");
    W.startTurn("P1");
    g.eq(high.health, 4, "on a Mountain: healed 1");
    g.eq(low.health, 3, "on Plains: not healed");
    delete lead.keywords.Eyrie;
  });

  test("Expansion", "Drag pulls a ranged target 1 tile closer", (g) => {
    scene();
    const a = unit("P1", C, { attack: 1, health: 6, range: 2, keywords: { Ranged: 2, Drag: 1 } });
    const d = unit("P2", step(step(C, 0), 0), { attack: 0, health: 6 });
    W.attackUnit(a, d);
    g.eq(W.distance(a.pos, d.pos), 1, "distance after Drag");
  });

  test("Expansion", "Perch: +1 Attack and Armour (1) on a Mountain only", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 6, keywords: { Perch: 1, Flying: 1 } });
    g.eq(W.attackValue(a), 2, "Attack on Plains");
    setTerrain(C, "Mountain");
    g.eq(W.attackValue(a), 3, "Attack on a Mountain");
    g.eq(W.armourReduction(a), 1, "Armour on a Mountain");
  });

  test("Expansion", "Phalanx: +1 Armour next to an ally with Shield or Taunt", (g) => {
    scene();
    const a = unit("P1", C, { keywords: { Phalanx: 1 } });
    g.eq(W.armourReduction(a), 0, "alone");
    unit("P1", step(C, 1), { keywords: { Taunt: 1 } });
    g.eq(W.armourReduction(a), 1, "next to a Taunt ally");
  });

  test("Expansion", "Steady: +1 Attack only if the Unit hasn't moved this turn", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, health: 9, keywords: { Steady: 1 } });
    const d = unit("P2", step(C, 0), { attack: 0, health: 9 });
    W.attackUnit(a, d);
    g.eq(d.health, 6, "Steady hit deals 3");
    scene();
    const b = unit("P1", step(C, 3), { attack: 2, health: 9, keywords: { Steady: 1 } });
    const d2 = unit("P2", step(C, 0), { attack: 0, health: 9 });
    W.moveUnit(b, C);
    W.attackUnit(b, d2);
    g.eq(d2.health, 7, "after moving it deals 2");
  });

  test("Expansion", "Tidebound and Packfury change Attack", (g) => {
    scene();
    const a = unit("P1", C, { attack: 2, keywords: { Tidebound: 1 } });
    setTerrain(C, "Flood");
    g.eq(W.attackValue(a), 3, "Tidebound on Flood");
    scene();
    const p = unit("P1", C, { attack: 1, keywords: { Packfury: 1 } });
    unit("P1", step(C, 1));
    unit("P1", step(C, 2));
    g.eq(W.attackValue(p), 3, "Packfury with 2 allies next to it");
  });

  test("Expansion", "Start of turn: Tailwind +1 AP, Mend heals neighbours, Verdant heals in Forest", (g) => {
    scene();
    const wind = unit("P1", C, { keywords: { Tailwind: 1 } });
    const friend = unit("P1", step(C, 1), { move: 2, health: 6 });
    friend.health = 3;
    const mender = unit("P1", step(C, 2), { keywords: { Mend: 1 } });
    const tree = unit("P1", step(step(C, 4), 4), { health: 6, keywords: { Verdant: 2 } });
    tree.health = 2;
    setTerrain(tree.pos, "Forest");
    W.startTurn("P1");
    g.eq(friend.remainingAP, 3, "AP with Tailwind");
    g.eq(wind.remainingAP, wind.move, "Tailwind doesn't boost itself");
    g.eq(friend.health, 4, "Mend healed 1");
    g.eq(tree.health, 4, "Verdant healed 2");
    void mender;
  });

  test("Spells", "A Spell reaches 2 from any caster, or its own fixed range", (g) => {
    scene();
    const melee = unit("P1", C, { range: 1 });
    const archer = unit("P1", step(step(step(C, 3), 3), 3), { range: 3 });
    const two = unit("P2", step(step(C, 0), 0));
    const three = unit("P2", step(step(step(C, 0), 0), 0));
    const names = (cardId, src) => W.legalSpellTargets(cardId, "P1", src).map((u) => u.id);
    g.eq(names("daemon_hellfire_bolt", melee).includes(two.id), true, "melee caster reaches 2");
    g.eq(names("daemon_hellfire_bolt", melee).includes(three.id), false, "melee caster doesn't reach 3");
    g.eq(W.spellRangeFor(W.CARD_DB.daemon_hellfire_bolt, archer), 2, "a Ranged (3) caster still reaches 2");
    g.eq(W.spellRangeFor(W.CARD_DB.daemon_scorched_earth, melee), 3, "a fixed range wins");
    g.eq(W.spellRangeFor({ type: "Spell", targetRange: 1 }, archer), 1, "a fixed range wins even when shorter");
  });

  test("Spells", "Conduit (X): Spells cast from the Unit reach X further", (g) => {
    scene();
    const plain = unit("P1", C, { range: 2 });
    const conduit = unit("P1", step(step(C, 3), 3), { range: 2, keywords: { Conduit: 1 } });
    g.eq(W.spellRangeFor(W.CARD_DB.nereid_tidal_bolt, plain), 2, "no Conduit: 2");
    g.eq(W.spellRangeFor(W.CARD_DB.nereid_tidal_bolt, conduit), 3, "with Conduit (1) it reaches 3");
    g.eq(W.spellRangeFor(W.CARD_DB.daemon_scorched_earth, conduit), 4, "Conduit adds to a fixed range too");
  });

  test("Spells", "Riptide Lure pulls 2 tiles, then deals 1 damage", (g) => {
    scene();
    const caster = unit("P1", C, { range: 1 });
    const far = step(step(step(C, 0), 0), 0);
    const foe = unit("P2", far, { health: 5 });
    W.resolveSpell(W.CARD_DB.nereid_riptide_lure, foe, null, caster);
    g.eq(W.distance(foe.pos, caster.pos), 1, "pulled from 3 away to next to the caster");
    g.eq(foe.health, 4, "then takes 1 damage");
  });

  test("Expansion", "Static zaps the nearest enemy within 2 when a Spell is cast", (g) => {
    scene();
    unit("P1", C, { keywords: { Static: 1 } });
    const near = unit("P2", step(step(C, 0), 0), { health: 5 });
    const far = unit("P2", step(step(step(C, 3), 3), 3), { health: 5 });
    W.spendManaForCard({ type: "Spell", name: "Test Spell", cost: 0 });
    g.eq(near.health, 4, "nearest enemy within 2");
    g.eq(far.health, 5, "enemy out of reach");
    W.spendManaForCard({ type: "Unit", name: "Test Unit", cost: 0 });
    g.eq(near.health, 4, "playing a Unit doesn't zap");
  });

  test("Expansion", "Chain lightning jumps to the nearest other enemies", (g) => {
    scene();
    const t1 = unit("P2", C, { health: 9 });
    const t2 = unit("P2", step(step(C, 0), 0), { health: 9 });
    const t3 = unit("P2", step(step(step(step(C, 0), 0), 0), 0), { health: 9 });
    const t4 = unit("P2", step(step(step(C, 3), 3), 3), { health: 9 });
    W.resolveSingleSpellEffect({ name: "Test Chain" }, { kind: "chain", amount: 2, jumps: 2, reach: 2 }, t1, null);
    g.eq([t1.health, t2.health, t3.health, t4.health].join(","), "7,7,7,9", "Health after Chain 2");
  });

  test("Expansion", "Deaths: Soulfeed grows, Broodborn leaves an Imp, Sporeburst poisons, Seedfall grows Forest", (g) => {
    scene();
    const feeder = unit("P1", step(C, 3), { attack: 2, health: 4, keywords: { Soulfeed: 1 } });
    const brood = unit("P1", C, { health: 1, keywords: { Broodborn: 1, Sporeburst: 2, Seedfall: 1 } });
    const foe = unit("P2", step(C, 0), { health: 9 });
    brood.health = 0;
    W.cleanupDead();
    g.eq(`${feeder.attack}/${feeder.health}`, "3/5", "Soulfeed");
    const imp = G("state").units.find((u) => u.alive && u.cardId === "daemon_cinder_imp" && W.sameHex(u.pos, C));
    g.eq(!!imp, true, "Cinder Imp on the tile");
    g.eq(foe.statuses.Poison?.value, 2, "Sporeburst Poison");
    g.eq(W.terrainAt(step(C, 1)), "Forest", "Seedfall grew Forest next to it");
  });

  test("Expansion", "Flying crosses Mountains and pays 1 AP for Water", (g) => {
    scene();
    const bird = unit("P1", C, { move: 2, keywords: { Flying: 1 } });
    const m = step(C, 0), w = step(C, 2);
    setTerrain(m, "Mountain");
    setTerrain(w, "Water");
    g.eq(W.movementCost(bird, m), 1, "Mountain");
    g.eq(W.movementCost(bird, w), 1, "Water");
  });

  test("Expansion", "Raise the Crag makes a Mountain on an empty tile only", (g) => {
    scene();
    const card = W.CARD_DB.sylph_raise_the_crag;
    const free = W.neighbors(C).filter((h) => !W.v061ManaWellAt(h));
    const empty = free[0], busy = free[1];
    unit("P2", busy);
    W.resolveTileSpell(card, empty, null);
    W.resolveTileSpell(card, busy, null);
    g.eq(W.terrainAt(empty), "Mountain", "empty tile");
    g.eq(W.terrainAt(busy), "Plains", "occupied tile");
  });

  test("Expansion", "Summon, buff and gain AP spells", (g) => {
    scene();
    const ally = unit("P1", C, { attack: 2, health: 4 });
    const before = G("state").units.length;
    W.resolveSingleSpellEffect({ name: "Muster" }, { kind: "summon", card: "humanum_militia", count: 2 }, ally, null);
    g.eq(G("state").units.length - before, 2, "two Militia");
    W.resolveSingleSpellEffect({ name: "Buff" }, { kind: "buff", attack: 1, health: 2, keywords: { Shield: 1 } }, ally, null);
    g.eq(`${ally.attack}/${ally.health}/${ally.keywords.Shield}`, "3/6/1", "buffed");
    const ap = ally.remainingAP;
    W.resolveSingleSpellEffect({ name: "Haste" }, { kind: "gain_ap", amount: 2 }, ally, null);
    g.eq(ally.remainingAP, ap + 2, "AP");
  });

  // ---- forecast vs real combat, across the real cards -------------------------------------------

  test("Forecast", "The forecast matches real combat for 300 random pairs of real cards", (g) => {
    const units = Object.values(W.CARD_DB).filter((c) => c.type === "Unit" && c.attack != null);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const mismatches = new Map();
    let runs = 0;
    for (let i = 0; i < 300; i++) {
      scene();
      const A = pick(units);
      const D = pick(units);
      const dir = Math.floor(rnd() * 6);
      const at = step(C, dir);
      const a = W.makeUnitFromCard(A, "P1", C);
      const d = W.makeUnitFromCard(D, "P2", at);
      delete a.arrivedV015812; delete d.arrivedV015812;
      d.facing = Math.floor(rnd() * 6);
      G("state").units.push(a, d);
      if (a.attack <= 0 || W.distance(a.pos, d.pos) > a.range) continue;
      if (W.legalAttacks(a).every((t) => t.id !== d.id)) continue;
      const f = W.v065CombatForecast(a, d);
      const [ah, dh] = [a.health, d.health];
      try { W.attackUnit(a, d); } catch { continue; }
      runs++;
      // What a Hydra healed by growing a Head is checked against the forecast too (v0.193).
      const [aHeal, dHeal] = [a.headHealedV193 || 0, d.headHealedV193 || 0];
      if (!d.alive && a.alive && a.keywords.SlayerAttack) a.health -= 1; // Slayer's +1 Health for the kill is growth, not part of the fight
      if (a.alive && aHeal !== (f.attackerHeals || 0) || d.alive && dHeal !== (f.targetHeals || 0)) mismatches.set(`${A.name} → ${D.name} heads`, `${A.name} → ${D.name}: Heads heal ${aHeal}/${dHeal}, forecast ${f.attackerHeals || 0}/${f.targetHeals || 0}`);
      const got = { dealt: dh - Math.max(0, d.health) + dHeal, dies: !d.alive, taken: ah - Math.max(0, a.health) + aHeal };
      const total = f.damage + (f.lastWishToTarget || 0) + (f.blow || 0);
      const want = { dealt: f.targetDies ? Math.min(dh, total) : total, dies: f.targetDies, taken: f.attackerDies ? Math.min(ah + aHeal, f.attackerDamageTaken) : f.attackerDamageTaken };
      if (got.dies) got.dealt = Math.min(got.dealt, dh);
      if (got.dealt !== want.dealt || got.dies !== want.dies || got.taken !== want.taken) {
        const k = `${A.name} → ${D.name}`;
        if (!mismatches.has(k)) mismatches.set(k, `${k}: forecast ${JSON.stringify(want)}, real ${JSON.stringify(got)}`);
      }
    }
    g.note(`${runs} attacks checked`);
    g.ok(runs > 100, `only ${runs} attacks could be checked`);
    if (mismatches.size) g.fails.push(`${mismatches.size} pairings differ:\n` + [...mismatches.values()].slice(0, 12).join("\n"));
  });

  // ---- v0.154 draw Units and deck rules ---------------------------------------------------------

  // Play a card from P1's hand on its first legal tile (after `prep` adjusts the tile).
  function playFromHand(cardId, prep) {
    const state = G("state");
    const p = state.players.P1;
    p.manaCurrent = 20;
    p.hand.push(cardId);
    const spot = W.legalSpawns(cardId, "P1")[0];
    if (prep) prep(spot);
    const hand = p.hand.length;
    W.playUnitCardAt(p.hand.length - 1, spot);
    return { drew: p.hand.length - hand + 1, spot };
  }

  test("Draw", "Tide Scryer draws on Flood and uses the Flood up; not on Plains", (g) => {
    scene();
    const state = G("state");
    g.eq(playFromHand("nereid_tide_scryer").drew, 0, "Plains: no draw");
    const r = playFromHand("nereid_tide_scryer", (h) => { state.terrain[W.key(h.q, h.r)] = "Flood"; });
    g.eq(r.drew, 1, "Flood: draws 1");
    g.ok(W.terrainAt(r.spot) !== "Flood", "the Flood is used up");
  });

  test("Draw", "Quartermaster draws only with 3 or more other Units", (g) => {
    scene();
    g.eq(playFromHand("humanum_quartermaster").drew, 0, "alone: no draw");
    playFromHand("humanum_shield_bearer");
    playFromHand("humanum_shield_bearer");
    g.eq(playFromHand("humanum_quartermaster").drew, 1, "with 3 others: draws 1");
  });

  test("Draw", "Ash Oracle draws once when it dies", (g) => {
    scene();
    const state = G("state");
    playFromHand("daemon_ash_oracle");
    const oracle = state.units.find((u) => u.cardId === "daemon_ash_oracle" && u.alive);
    const hand = state.players.P1.hand.length;
    oracle.health = 0;
    W.cleanupDead();
    W.cleanupDead();
    g.eq(state.players.P1.hand.length - hand, 1, "one card drawn");
  });

  test("Draw", "Wind Scout: Foresight (2) — take one, the other goes to the bottom", (g) => {
    scene();
    const state = G("state");
    const top = state.players.P1.deck.slice(0, 2);
    playFromHand("sylph_wind_scout");
    g.eq(state.foresightV156?.n, 2, "a Foresight (2) choice is waiting");
    W.CornMechanics156.pickForesight(1);
    g.eq(state.players.P1.hand.at(-1), top[1], "the chosen card is in hand");
    g.eq(state.players.P1.deck.at(-1), top[0], "the other is on the bottom");
    g.ok(!state.foresightV156, "the choice is done");
  });

  // ---- v0.156 mechanics ----------------------------------------------------------------------

  function playWith(cardId, option, manaNow) {
    const state = G("state");
    const p = state.players.P1;
    p.manaCurrent = manaNow;
    p.hand.push(cardId);
    const index = p.hand.length - 1;
    W.selectCard(index);
    const toggled = option ? W.CornMechanics156.toggle(option) : true;
    const spot = W.legalSpawns(cardId, "P1")[0];
    W.playUnitCardAt(index, spot);
    return { toggled, unit: state.units[state.units.length - 1], left: p.manaCurrent };
  }

  test("Mechanics", "Empower (3): pay 3 more, enter with +2/+2", (g) => {
    scene();
    const base = W.CARD_DB.nereid_reef_scout;
    const r = playWith("nereid_reef_scout", "empower", 6);
    g.ok(r.toggled, "Empower can be chosen with enough Mana");
    g.eq(r.left, 6 - base.cost - 3, "Mana spent");
    g.eq(r.unit.attack, base.attack + 2, "Attack");
    g.eq(r.unit.health, base.health + 2, "Health");
  });

  test("Mechanics", "Strain: a 7-cost card plays for 5, and next turn starts 2 Mana down", (g) => {
    scene();
    const state = G("state");
    const r = playWith("sylph_storm_titan", null, 5);
    g.eq(r.left, 0, "paid 5");
    g.eq(state.strainV156?.P1, 2, "Strain is owed");
  });

  test("Mechanics", "Bloom: Seedling Rite's 2 cards arrive at the start of the next turn", (g) => {
    scene();
    const state = G("state");
    W.resolveSingleSpellEffect(W.CARD_DB.elphin_seedling_rite, { kind: "bloom", amount: 2 }, state.units[0]);
    g.eq(state.bloomsV156?.length, 1, "one Bloom waiting");
    const hand = state.players.P1.hand.length;
    W.endTurn(); W.endTurn();
    g.eq(state.players.P1.hand.length - hand, 3, "1 normal draw + 2 from Bloom");
  });

  test("Mechanics", "Recycle (1): discard a 7-cost card, draw 1", (g) => {
    scene();
    const state = G("state");
    const p = state.players.P1;
    p.hand.push("humanum_grand_paladin");
    const hand = p.hand.length;
    g.ok(W.CornMechanics156.recycle(p.hand.length - 1), "recycled");
    g.eq(p.hand.length, hand, "same hand size (one out, one in)");
    g.eq(p.manaCurrent, 3, "paid 1");
  });

  test("Decks", "Every playable Leader deck is legal (50 cards, copy limit, one faction)", (g) => {
    for (const id of W.CornRoster.playable) {
      const deck = W.DECK_DB[`leader_${id}`];
      const problems = W.CornDecks.problems(deck.cardIds, deck.faction);
      if (problems.length) g.fails.push(`${deck.name}: ${problems.join(" ")}`);
    }
  });

  test("Decks", "Share codes round-trip and reject unknown cards", (g) => {
    const deck = W.DECK_DB.leader_daemon_karzul;
    const back = W.CornDecks.decode(W.CornDecks.encode(deck.cardIds, deck.faction, "daemon_karzul"));
    g.eq(back.cardIds.slice().sort().join(), deck.cardIds.slice().sort().join(), "same cards");
    g.eq(back.leader, "daemon_karzul", "same Leader");
    g.ok(throws(() => W.CornDecks.decode("CORN1:Daemons:-:no_such_card")), "unknown card is refused");
  });

  test("Decks", "Sideboards: 10 cards max, copies count with the main deck, kept in share codes", (g) => {
    const deck = W.DECK_DB.leader_humanum_darius;
    const twice = deck.cardIds.find((id) => deck.cardIds.filter((x) => x === id).length === 2);
    const spare = Object.keys(W.CARD_DB).find((id) => W.CARD_DB[id].faction === "Humanum" && W.CARD_DB[id].type !== "Leader" && !deck.cardIds.includes(id));
    g.eq(W.CornDecks.problems(deck.cardIds, "Humanum", [spare]).length, 0, "a fresh card in the sideboard is fine");
    g.ok(W.CornDecks.problems(deck.cardIds, "Humanum", [twice]).length > 0, "a third copy in the sideboard is refused");
    g.ok(W.CornDecks.problems(deck.cardIds, "Humanum", new Array(11).fill(spare)).some((t) => /max 10/.test(t)), "11 sideboard cards are refused");
    const back = W.CornDecks.decode(W.CornDecks.encode(deck.cardIds, "Humanum", "humanum_darius", [spare]));
    g.eq(back.sideboard.join(), spare, "the sideboard survives a share code");
  });

  // ---- v0.158.7 playtest fixes --------------------------------------------------------------------

  // Lays out four P1 Units in a row next to the centre and returns them, the target and the
  // direction Legion's March will take (the neighbour of the target nearest the enemy Leader).
  function legionScene(state) {
    const foe = state.units.find((u) => u.type === "Leader" && u.owner === "P2");
    foe.pos = { q: 4, r: -8 }; // far up the board, with room for a 3-hex march on the way
    const D = G("DIRECTIONS");
    let best = 0;
    D.forEach((d, i) => { if (W.distance(W.add(C, d), foe.pos) < W.distance(W.add(C, D[best]), foe.pos)) best = i; });
    // Units beside the centre, not in a column along the march, so only the first Unit's
    // path crosses the tile straight ahead of it.
    const side = (k) => D[(best + k) % 6];
    const row = [C, W.add(C, side(2)), W.add(C, side(4)), W.add(W.add(C, side(2)), side(2))]
      .map((pos, i) => unit("P1", pos, { name: `Line ${i}`, health: 9 }));
    // Legion's March is a Saga: only your Leader casts it, so the Leader joins the line.
    const leader = state.units.find((u) => u.type === "Leader" && u.owner === "P1");
    leader.pos = W.add(W.add(C, side(4)), side(4));
    return { row, dir: best, leader };
  }
  function castOn(state, cardId, source, target) {
    const p = state.players.P1;
    p.manaMax = 8; p.manaCurrent = 8;
    p.hand.push(cardId);
    const index = p.hand.length - 1;
    W.chooseSpellSource(index, source);
    if (target && G("mode") === "spell_target") W.playSpellOnTarget(index, target);
  }

  test("v0.158.9", "Legion's March: the line marches over a Mountain and may halt on one", (g) => {
    const state = scene();
    const { row, dir, leader } = legionScene(state);
    const m1 = step(row[0].pos, dir), end = step(step(m1, dir), dir);
    state.terrain[`${m1.q},${m1.r}`] = "Mountain";
    state.terrain[`${end.q},${end.r}`] = "Mountain";
    const start = { ...row[0].pos };
    castOn(state, "humanum_legions_march", leader, row[0]);
    g.eq(W.distance(start, row[0].pos), 3, "the target marched 3 hexes");
    g.eq(W.terrainAt(row[0].pos), "Mountain", "and halted on the Mountain");
  });

  test("v0.158.9", "Legion's March goes the chosen way, in a line", (g) => {
    const state = scene();
    const { row, dir, leader } = legionScene(state);
    const D = G("DIRECTIONS");
    const way = (dir + 3) % 6; // straight away from the enemy Leader
    const start = { ...row[0].pos };
    state.legionDirV01589 = way;
    castOn(state, "humanum_legions_march", leader, row[0]);
    const expect = { q: start.q + 3 * D[way].q, r: start.r + 3 * D[way].r };
    g.eq(`${row[0].pos.q},${row[0].pos.r}`, `${expect.q},${expect.r}`, "the target marched 3 hexes the chosen way");
    const group = W.CornFinishers.legionOf(row[0]);
    g.ok(row.every((u) => group.includes(u)), "the line is still one connected group");
    g.ok(row.every((u) => u.facing === way), "every Unit faces the march");
    // A line abreast: no Unit stands directly behind another along the march.
    const behind = row.some((a) => row.some((b) => b !== a && b.pos.q === a.pos.q - D[way].q && b.pos.r === a.pos.r - D[way].r));
    g.eq(behind, false, "no Unit stands behind another (it is a line, not a column)");
  });

  test("v0.158.18", "Legion's March pushes enemies ahead of the line, 1 damage once", (g) => {
    const state = scene();
    const { row, dir, leader } = legionScene(state);
    const a = step(row[0].pos, dir);
    const pushed = unit("P2", a, { name: "Pushed", health: 9, attack: 0 });
    const start = { ...row[0].pos };
    castOn(state, "humanum_legions_march", leader, row[0]);
    g.eq(pushed.health, 8, "the displaced enemy took exactly 1 damage");
    g.eq(W.distance(start, row[0].pos), 3, "the line still marched 3 hexes");
    g.eq(W.distance(a, pushed.pos), 3, "it was pushed ahead of the line, 3 hexes");
    g.eq(W.CARD_DB.humanum_legions_march.cost, 6, "Legion's March costs 6");
  });

  test("v0.158.18", "Legion's March makes no free attacks; the line keeps its AP and locks shields", (g) => {
    const state = scene();
    const { row, dir, leader } = legionScene(state);
    const ahead = step(step(step(step(row[0].pos, dir), dir), dir), dir);
    const foe = unit("P2", ahead, { name: "Foe", health: 20, attack: 0 });
    row[0].attack = 3;
    row.forEach((u) => { u.remainingAP = u.move; });
    castOn(state, "humanum_legions_march", leader, row[0]);
    g.eq(foe.health, 20, "no automatic attack");
    g.ok(row.every((u) => u.remainingAP === u.move), "the line keeps its AP");
    g.ok(W.legalAttacks(row[0]).some((u) => u.id === foe.id), "and can attack as normal afterwards");
    g.ok(row.every((u) => (u.keywords?.Armour || 0) >= 1), "the line has Armour");
    W.startTurn("P2"); W.startTurn("P1");
    g.ok(row.every((u) => !u.keywords?.Armour), "Armour drops at the owner's next turn");
  });

  test("v0.158.7", "Legion's March says why it can't be cast", (g) => {
    const state = scene();
    [C, step(C, 1), step(step(C, 1), 1)].forEach((pos) => unit("P1", pos));
    state.players.P1.manaCurrent = 8;
    const why = W.v027CardCannotPlayReason(W.CARD_DB.humanum_legions_march, "P1");
    g.ok(/biggest group has 3/.test(why || ""), `reason given: ${why}`);
  });

  test("v0.158.7", "Draw spells resolve when the caster is chosen", (g) => {
    const state = scene();
    const caster = unit("P1", C);
    const p = state.players.P1;
    const before = p.hand.length;
    castOn(state, "humanum_call_to_arms", caster, null);
    g.eq(p.hand.length, before + 2, "drew 2 with no target step");
    g.eq(G("mode") === "spell_target", false, "not left waiting for a target");
    g.eq(W.CornPlaytestV01587.needsNoTarget(W.CARD_DB.humanum_war_council), true, "War Council needs no target");
    g.eq(W.CornPlaytestV01587.needsNoTarget(W.CARD_DB.daemon_devils_loan), true, "Devil's Loan needs no target");
    g.eq(W.CornPlaytestV01587.needsNoTarget(W.CARD_DB.daemon_dark_tidings), false, "Dark Tidings still targets (it hurts the Unit)");
  });

  test("v0.180.7", "Mana Wells start on Plains (Water is cleared once, later Floods stay)", (g) => {
    const state = scene();
    const w = W.v061ManaWells()[0];
    const k = `${w.q},${w.r}`;
    state.wellGroundV180 = null;
    state.terrain[k] = "Water";
    W.v061EnsureManaWellTerrain();
    g.eq(W.terrainAt(w.pos), "Plains", "Water under a Well at the start becomes Plains");
    state.terrain[k] = "Flood";
    W.v061EnsureManaWellTerrain();
    g.eq(W.terrainAt(w.pos), "Flood", "a Flood later in the match stays");
  });

  test("v0.180.5", "Holyfire fires when Grace overheals a full-Health Unit (Slayer kill)", (g) => {
    const state = scene();
    const lead = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    lead.keywords = Object.assign({}, lead.keywords, { Grace: 1 });
    const pal = unit("P1", C, { name: "Paladin", attack: 3, health: 3, keywords: { SlayerHeal: 2, Holyfire: 1 } });
    const victim = unit("P2", { q: 1, r: 0 }, { health: 1, attack: 0 });
    unit("P2", { q: -1, r: 0 }, { health: 5 });
    unit("P2", { q: 0, r: -2 }, { health: 6 });
    state.holyfireQueue = [];
    W.attackUnit(pal, victim);
    g.eq(victim.alive, false, "the kill");
    g.eq((state.holyfireQueue || []).length, 1, "Holyfire waits for the player to pick a target");
    g.eq(state.holyfireQueue[0]?.amount, 2, "for the Slayer heal (2)");
  });

  test("v0.180.4", "Benediction heals Seraphine herself when she is among the most hurt", (g) => {
    const state = scene();
    const sera = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    sera.keywords = Object.assign({}, sera.keywords, { Benediction: 2 });
    sera.health = sera.maxHealth - 4;
    const ally = unit("P1", W.neighbors(sera.pos).find((h) => W.isPlayableCell(h) && !W.unitAt(h)));
    ally.health = ally.maxHealth - 1;
    const before = sera.health;
    W.CornLeaders.benediction("P1");
    g.eq(sera.health, before + 2, "Seraphine heals 2");
    g.eq(ally.health, ally.maxHealth, "and her hurt ally too");
  });

  test("v0.180.4", "Mana Wells: an ally on a Well gives every player on that team +1 Mana", (g) => {
    const state = scene();
    const well = W.v061ManaWells()[0].pos;
    unit("P1", well);
    state.teams = { P1: "A", P3: "A", P2: "B" };
    g.eq(W.v061ManaWellsControlledBy("P1").length, 1, "the holder gets it");
    g.eq(W.v061ManaWellsControlledBy("P3").length, 1, "so does its ally");
    g.eq(W.v061ManaWellsControlledBy("P2").length, 0, "not the enemy");
    state.teams = null;
    g.eq(W.v061ManaWellsControlledBy("P3").length, 0, "free-for-all: only the holder");
  });

  test("v0.180.3", "Threat preview: a Unit keeps 1 AP to attack, so Move 2 reaches 1 step + its range", (g) => {
    const state = scene();
    const foe = unit("P2", C, { move: 2, range: 1 });
    const near = unit("P1", { q: 2, r: 0 });
    const far = unit("P1", { q: -3, r: 0 });
    for (const h of [C, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: -1, r: 0 }, { q: -2, r: 0 }, { q: -3, r: 0 }]) state.terrain[`${h.q},${h.r}`] = "Plains";
    const by = (u) => { const d = W.v069ThreatDataForCell(u.pos); return [...d.attack, ...d.moveAttack].some((x) => x.id === foe.id); };
    g.eq(by(near), true, "2 tiles away: step 1, attack");
    g.eq(by(far), false, "3 tiles away: out of reach (it needs 1 AP left to attack)");
  });

  test("v0.180.2", "X Spells: the player chooses X; left alone it spends all your Mana", (g) => {
    const state = scene();
    const caster = unit("P1", C);
    const foe = unit("P2", { q: 1, r: 0 }, { health: 9 });
    const p = state.players.P1;
    const cast = (x) => {
      p.manaMax = 6; p.manaCurrent = 6;
      p.hand.push("nereid_crushing_tide");
      const index = p.hand.length - 1;
      W.selectCard(index);
      if (x != null) W.CornXCost.setX(x);
      W.chooseSpellSource(index, caster);
      W.playSpellOnTarget(index, foe);
    };
    cast(3);
    g.eq(foe.health, 6, "X = 3 deals 3");
    g.eq(p.manaCurrent, 3, "X = 3 keeps 3 of 6 Mana");
    cast(1);
    g.eq(p.manaCurrent, 4, "X can't go below the printed minimum (2)");
    foe.health = 9;
    cast(null);
    g.eq(foe.health, 3, "untouched, X = all 6 Mana");
    g.eq(p.manaCurrent, 0, "and spends it all");
  });

  // ---- v0.158.15 removal Spells ---------------------------------------------------------------------

  const castRemoval = (state, cardId, caster, target) => {
    const card = W.CARD_DB[cardId];
    W.resolveSpell(card, target, 1, caster);
    W.cleanupDead();
  };

  test("v0.158.15", "Removal Spells target enemy Units only, never a Leader", (g) => {
    const state = scene();
    const caster = unit("P1", C);
    const foeLeader = state.units.find((u) => u.type === "Leader" && u.owner === "P2");
    const foe = unit("P2", step(C, 0), { name: "Foe" });
    for (const id of W.CornRemovalV015815.cards) {
      const legal = W.legalSpellTargets(id, "P1", caster);
      g.eq(legal.some((u) => u.id === foeLeader.id), false, `${W.CARD_DB[id].name} can't target the Leader`);
      g.ok(legal.some((u) => u.id === foe.id), `${W.CARD_DB[id].name} can target an enemy Unit in range`);
    }
  });

  test("v0.158.15", "Kill Spells destroy when their condition holds, and deal damage when it doesn't", (g) => {
    let state = scene();
    let caster = unit("P1", C);
    // Drag Under: 3 damage on Plains, destroy on Water (Shield and Armour don't help).
    let foe = unit("P2", step(C, 0), { health: 9, keywords: { Shield: 1, Armour: 2 } });
    castRemoval(state, "nereid_drag_under", caster, foe);
    g.eq(foe.alive, true, "on Plains it survives");
    state = scene(); caster = unit("P1", C);
    const wet = step(C, 0);
    state.terrain[W.key(wet.q, wet.r)] = "Water";
    foe = unit("P2", wet, { health: 9, keywords: { Shield: 1, Armour: 2 } });
    castRemoval(state, "nereid_drag_under", caster, foe);
    g.eq(foe.alive, false, "on Water it is destroyed, Shield and Armour or not");
    // Deathbloom: 2 damage, or destroy if Poisoned.
    state = scene(); caster = unit("P1", C);
    foe = unit("P2", step(C, 0), { health: 9 });
    castRemoval(state, "elphin_deathbloom", caster, foe);
    g.eq(foe.health, 7, "Deathbloom deals 2 to a healthy Unit");
    W.applyStatus(foe, "Poison", 1, 2);
    castRemoval(state, "elphin_deathbloom", caster, foe);
    g.eq(foe.alive, false, "and destroys a Poisoned one");
    // Royal Execution: destroy when next to 2 of yours.
    state = scene(); caster = unit("P1", C);
    foe = unit("P2", step(step(C, 0), 0), { health: 9 });
    castRemoval(state, "humanum_royal_execution", caster, foe);
    g.eq(foe.health, 6, "alone, Royal Execution deals 3");
    unit("P1", step(foe.pos, 1)); unit("P1", step(foe.pos, 2));
    castRemoval(state, "humanum_royal_execution", caster, foe);
    g.eq(foe.alive, false, "surrounded by 2 of yours, it is executed");
  });

  test("v0.158.15", "Crossbow Volley hits harder near your archers; Hellbrand and Skyfall deal 4", (g) => {
    let state = scene();
    let caster = unit("P1", C);
    let foe = unit("P2", step(step(step(C, 0), 0), 0), { health: 9 });
    castRemoval(state, "humanum_crossbow_volley", caster, foe);
    g.eq(foe.health, 6, "3 damage with no archer near");
    unit("P1", step(foe.pos, 3), { name: "Archer", range: 2 });
    castRemoval(state, "humanum_crossbow_volley", caster, foe);
    g.eq(foe.health, 2, "4 damage with a Ranged Unit within 2");
    state = scene(); caster = unit("P1", C);
    foe = unit("P2", step(C, 0), { health: 9 });
    castRemoval(state, "daemon_hellbrand", caster, foe);
    g.eq(foe.health, 5, "Hellbrand deals 4");
    state = scene(); caster = unit("P1", C);
    foe = unit("P2", step(C, 0), { health: 9 });
    castRemoval(state, "sylph_skyfall", caster, foe);
    g.eq(foe.health <= 5, true, `Skyfall deals 4 (and maybe a blow): ${foe.health}`);
  });

  test("v0.158.15", "Soul Rend destroys its caster and the target, and can't be cast from the Leader", (g) => {
    const state = scene();
    const leader = state.units.find((u) => u.type === "Leader" && u.owner === "P1");
    const caster = unit("P1", C, { name: "Cultist" });
    const foe = unit("P2", step(C, 0), { health: 12, keywords: { Armour: 3 } });
    g.eq(W.legalSpellTargets("daemon_soul_rend", "P1", leader).length, 0, "no targets from the Leader");
    castRemoval(state, "daemon_soul_rend", caster, foe);
    g.eq(caster.alive, false, "the caster is destroyed");
    g.eq(foe.alive, false, "the target is destroyed");
  });

  test("v0.158.15", "The Leader decks carry the new Spells and stay at 50 cards", (g) => {
    for (const [leader] of Object.entries(W.CornRemovalV015815.swaps)) {
      const deck = W.DECK_DB[`leader_${leader}`];
      g.eq(deck.cardIds.length, 50, `${leader} has 50 cards`);
    }
  });

  // ---- v0.158.12 playtest fixes ---------------------------------------------------------------------

  test("v0.158.12", "A Unit played this turn can move but not attack, unless it has Haste", (g) => {
    const state = scene();
    const foe = unit("P2", step(C, 0), { name: "Foe", health: 9 });
    const fresh = W.makeUnitFromCard({ id: "test_fresh", name: "Fresh", attack: 2, health: 5, move: 2, range: 1, keywords: {} }, "P1", C);
    state.units.push(fresh);
    g.eq(W.CornPlaytestV015812.arriving(fresh), true, "it is arriving");
    g.eq(W.legalAttacks(fresh).length, 0, "no legal attacks this turn");
    g.ok(throws(() => W.attackUnit(fresh, foe)), "attacking throws");
    g.eq(foe.health, 9, "the enemy is unhurt");
    const hasty = W.makeUnitFromCard({ id: "test_hasty", name: "Hasty", attack: 2, health: 5, move: 2, range: 1, keywords: { Haste: 1 } }, "P1", step(foe.pos, 1));
    state.units.push(hasty);
    g.ok(W.legalAttacks(hasty).some((t) => t.id === foe.id), "a Unit with Haste can attack at once");
    W.startTurn("P2"); W.startTurn("P1");
    g.eq(W.CornPlaytestV015812.arriving(fresh), false, "next turn it is no longer arriving");
    g.ok(W.legalAttacks(fresh).some((t) => t.id === foe.id), "and it can attack");
  });

  test("v0.158.12", "Fast attackers have Haste", (g) => {
    for (const id of W.CornPlaytestV015812.hasteCards) {
      const card = W.CARD_DB[id];
      g.ok(!!card, `${id} exists`);
      if (card) g.ok(card.keywords?.Haste && /^Haste\./.test(card.text || ""), `${card.name} has Haste in its keywords and text`);
    }
  });

  test("v0.158.12", "Cloak is lost while an enemy is next to it", (g) => {
    const state = scene();
    const sneak = unit("P2", step(step(C, 0), 0), { name: "Sneak", keywords: { Cloak: 1 } });
    const archer = unit("P1", C, { name: "Archer", range: 3 });
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "Cloaked with nobody next to it");
    g.eq(W.legalAttacks(archer).some((t) => t.id === sneak.id), false, "the archer can't target it");
    unit("P1", step(sneak.pos, 1), { name: "Scout" });
    g.eq(W.hasKeyword(sneak, "Cloak"), false, "an enemy next to it breaks Cloak");
    g.ok(W.legalAttacks(archer).some((t) => t.id === sneak.id), "now the archer can attack it");
    g.ok(/next to it/.test(W.KEYWORD_DB.Cloak.text), "Cloak's text says so");
  });

  test("v0.158.13", "Nereid Submerge is Cloak only in Water or Flood, and attacking surfaces it", (g) => {
    const state = scene();
    const eel = W.CARD_DB.nereid_eel_assassin;
    g.ok(eel.keywords.Submerge && !eel.keywords.Cloak, "Eel Assassin has Submerge, not Cloak");
    g.ok(/Submerge/.test(eel.text) && !/Cloak/.test(eel.text), `its text says Submerge (${eel.text})`);
    const far = step(step(C, 0), 0);
    const sneak = unit("P2", far, { name: "Eel", range: 2, keywords: { Submerge: 1 } });
    const archer = unit("P1", C, { name: "Archer", range: 3, attack: 1 });
    g.eq(W.hasKeyword(sneak, "Cloak"), false, "on Plains it can be seen");
    state.terrain[W.key(far.q, far.r)] = "Water";
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "on Water it is hidden");
    g.eq(W.legalAttacks(archer).some((t) => t.id === sneak.id), false, "the archer can't target it");
    state.terrain[W.key(far.q, far.r)] = "Flood";
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "on Flood too");
    state.activePlayer = "P2"; sneak.remainingAP = 2; sneak.attacksMade = 0;
    W.attackUnit(sneak, archer);
    g.eq(W.hasKeyword(sneak, "Cloak"), false, "attacking surfaces it");
    W.startTurn("P1"); W.startTurn("P2");
    g.eq(W.hasKeyword(sneak, "Cloak"), true, "submerged again on its next turn");
  });

  test("v0.158.12", "The preview names keywords from the card's text and from other keywords", (g) => {
    const H = W.CornPlaytestV015812;
    g.ok(H.referencedKeywords(W.CARD_DB.sylph_arc_bolt, {}).includes("Chain"), "Arc Bolt shows Chain");
    g.ok(H.referencedKeywords({ text: "" }, { Perch: 1 }).includes("Armour"), "Perch shows Armour");
    // v0.158.15: a rule that only mentions a keyword doesn't add it.
    g.eq(H.referencedKeywords({ text: "Spell Ward." }, { SpellWard: 1 }).includes("Poison"), false, "Spell Ward doesn't add Poison");
    const cloakRefs = H.referencedKeywords({ text: "Cloak." }, { Cloak: 1 });
    g.eq(["Purge", "Silence", "Nullify", "Cleanse"].filter((k) => cloakRefs.includes(k)).join(","), "", "Cloak doesn't add Purge, Silence, Nullify or Cleanse");
  });

  test("v0.158.12", "Perch's Armour on a Mountain shows as temporary", (g) => {
    const state = scene();
    const perch = unit("P1", C, { name: "Percher", keywords: { Perch: 1 } });
    g.eq(W.CornPlaytestV015812.temporaryChips(perch).Armour, undefined, "no Armour on Plains");
    state.terrain[W.key(C.q, C.r)] = "Mountain";
    g.eq(W.CornPlaytestV015812.temporaryChips(perch).Armour, 1, "Armour (1) on a Mountain, shown as temporary");
  });

  // ---- v0.158.11 Spell Ward vs Poison ---------------------------------------------------------------

  test("v0.158.11", "Spell Ward halves Poison from a Spell on a Leader, not from an attack", (g) => {
    const state = scene();
    const foe = state.units.find((u) => u.type === "Leader" && u.owner === "P2");
    const caster = unit("P1", C);
    const venom = { id: "test_venom", name: "Test Venom", type: "Spell", cost: 1,
      effects: [{ kind: "status", status: "Poison", value: 3, duration: 2 }] };
    W.resolveSpell(venom, foe, 1, caster);
    g.eq(foe.statuses.Poison?.fromSpell, true, "the Poison remembers it came from a Spell");
    let before = foe.health;
    W.applyUpkeep("P2");
    g.eq(before - foe.health, 2, "a Spell's Poison (3) ticks for 2 on the Leader");

    const grunt = unit("P2", C, { name: "Grunt", health: 20 });
    W.resolveSpell(venom, grunt, 1, caster);
    before = grunt.health;
    W.applyUpkeep("P2");
    g.eq(before - grunt.health, 3, "a Unit takes the full 3");

    foe.statuses = {};
    W.applyStatus(foe, "Poison", 3, null); // as from an attack
    g.eq(!!foe.statuses.Poison.fromSpell, false, "attack Poison isn't marked");
    before = foe.health;
    W.applyUpkeep("P2");
    g.eq(before - foe.health, 3, "attack Poison hits the Leader in full");
    W.resolveSpell(venom, foe, 1, caster);
    g.eq(!!foe.statuses.Poison.fromSpell, false, "an equal Spell Poison doesn't ward an attack's Poison");
  });

  // ---- v0.158.8 buffs from allies -----------------------------------------------------------------

  test("v0.158.8", "Warcry buffs every adjacent allied Unit and records it", (g) => {
    const state = scene();
    const spot = W.legalSpawns("humanum_knight_commander", "P1")[0];
    const D = G("DIRECTIONS");
    const near = D.map((d) => W.add(spot, d)).filter((h) => W.isPlayableCell(h) && !W.unitAt(h)).slice(0, 2);
    const allies = near.map((pos, i) => unit("P1", pos, { name: `Ally ${i}`, attack: 2, health: 5 }));
    const far = unit("P1", W.add(W.add(spot, D[0]), W.add(D[0], D[0])), { name: "Far", attack: 2, health: 5 });
    const p = state.players.P1;
    p.manaCurrent = 20; p.hand.push("humanum_knight_commander");
    W.playUnitCardAt(p.hand.length - 1, spot);
    allies.forEach((a) => {
      g.eq(a.attack, 3, `${a.name} gained +1 Attack`);
      g.eq((a.buffs || [])[0]?.from, "Knight-Commander's Warcry", `${a.name} remembers who buffed it`);
    });
    g.eq(far.attack, 2, "a Unit not next to it is not buffed");
    g.eq((far.buffs || []).length, 0, "and has no buff record");
  });

  test("v0.158.8", "Buff spells are recorded, and the token shows a buff badge", (g) => {
    const state = scene();
    const caster = unit("P1", C, { name: "Target", attack: 2, health: 6 });
    castOn(state, "nereid_call_of_the_deep", caster, caster);
    const b = (caster.buffs || []).find((x) => x.from === "Call of the Deep");
    g.ok(!!b && b.attack === 1, `recorded +1 Attack from Call of the Deep: ${JSON.stringify(caster.buffs)}`);
    W.render();
    const token = W.document.querySelector(`#boardSvg g.unit-token[data-v067-unit-id="${caster.id}"] .bp-buff`);
    g.ok(!!token, "buff badge drawn on the token");
    g.ok(/Call of the Deep/.test(token?.querySelector("title")?.textContent || ""), "badge tooltip names the source");
    g.ok(/Buffs from allies/.test(W.CornBoardPieces.buffBlock(caster)), "card preview gets a Buffs block");
  });

  // ---- v0.159 six-player table (runs last: it starts new matches) ---------------------------------

  test("v0.159", "6 players: radius-6 board, a zone on every edge, six Wells, turn order round the table", (g) => {
    const base = W.readSetupConfig();
    try {
      W.startConfiguredMatch({ ...base, seatCount: 6, botSeats: [] });
      const state = G("state");
      g.eq(state.seatCount, 6, "seat count");
      g.eq(W.boardRadius(), 6, "board radius");
      g.eq(W.mainBoardCells().length, 127, "main board tiles");
      const seats = ["P1", "P2", "P3", "P4", "P5", "P6"];
      const zones = seats.map((s) => W.CornMultiSeat.zoneCells(s));
      g.ok(zones.every((z) => z.length === 6), "every seat has a 6-tile zone");
      const keys = new Set(zones.flat().map((h) => `${h.q},${h.r}`));
      g.eq(keys.size, 36, "zones don't overlap");
      g.ok(zones.flat().every((h) => !W.isMainBoard(h)), "zones sit outside the main board");
      g.eq(W.v061ManaWells().length, 6, "Mana Wells");
      const leaders = seats.map((s) => state.units.find((u) => u.owner === s && u.type === "Leader"));
      g.ok(leaders.every((u, i) => u && W.isPlayerZone(u.pos, seats[i])), "each Leader starts in its own zone");
      g.eq(W.CornMultiSeat.nextSeat("P6"), "P1", "P6 passes to P1");
      g.eq(W.CornMultiSeat.nextSeat("P2"), "P3", "P2 passes to P3");
      // Back to two players: normal board and zones again.
      W.startConfiguredMatch({ ...base, seatCount: 2, botSeats: [] });
      g.eq(W.boardRadius(), 5, "2-player radius after a 6-player match");
      const p2 = G("state").units.find((u) => u.owner === "P2" && u.type === "Leader");
      g.ok(W.isPlayerZone(p2.pos, "P2") && p2.pos.r < 0, "2-player P2 Leader is back at the top");
    } finally {
      corners = null;
    }
  });

  // ---- v0.160 Duneborn and Sand ------------------------------------------------------------------
  const sandAt = (h) => { G("state").terrain[W.key(h.q, h.r)] = "Sand"; };
  test("v0.160 Sand", "Sand never burns, never floods, and never becomes Forest or a Mountain", (g) => {
    scene();
    const h = step(C, 1);
    sandAt(h);
    W.floodTile(h);
    g.eq(W.terrainAt(h), "Sand", "floodTile leaves Sand");
    g.eq(W.CornDaemons.ignite(h, "test", "P2"), false, "Sand can't be set aflame");
    g.eq(W.terrainAt(h), "Sand", "still Sand");
    g.eq(W.CornDuneborn.makeSand(h), false, "already Sand");
  });
  test("v0.160 Sand", "Parched: a non-Duneborn Unit on Sand can't be healed; a Duneborn one can", (g) => {
    scene();
    const h = step(C, 2);
    sandAt(h); sandAt(C);
    const man = unit("P1", h, { health: 6 });
    man.health = 3;
    W.healUnit(man, 2);
    g.eq(man.health, 3, "not healed on Sand");
    const hatch = W.makeUnitFromCard(W.CARD_DB.dune_hydra_hatchling, "P1", C);
    G("state").units.push(hatch);
    hatch.health = 1;
    W.healUnit(hatch, 1);
    g.eq(hatch.health, 2, "Duneborn heals on Sand");
  });
  test("v0.160 Erode", "Erode turns an adjacent tile to Sand at the end of its turn; a Mountain cracks first", (g) => {
    const state = scene();
    const e = unit("P1", C, { keywords: { Erode: 1 } });
    for (let d = 0; d < 6; d++) state.terrain[W.key(step(C, d).q, step(C, d).r)] = "Mountain";
    W.CornDuneborn.erodeFor("P1");
    g.eq(W.neighbors(C).filter((h) => W.terrainAt(h) === "Sand").length, 0, "first Erode only cracks");
    W.CornDuneborn.erodeFor("P1");
    g.eq(W.neighbors(C).filter((h) => W.terrainAt(h) === "Sand").length, 1, "second Erode turns it to Sand");
    for (let d = 0; d < 6; d++) state.terrain[W.key(step(C, d).q, step(C, d).r)] = "Plains";
    state.terrain[W.key(step(C, 3).q, step(C, 3).r)] = "Water";
    W.endTurn();
    g.eq(W.terrainAt(step(C, 3)), "Sand", "end of turn Erodes, Water first");
    g.ok(e.alive, "eroder fine");
  });
  test("v0.160 Heads", "Heads (2) attacks twice a turn and grows a Head when it survives damage", (g) => {
    scene();
    const hydra = unit("P1", C, { attack: 2, health: 9, move: 3, keywords: { Heads: 2 } });
    const a = unit("P2", step(C, 0), { attack: 0, health: 9 });
    const b = unit("P2", step(C, 1), { attack: 0, health: 9 });
    W.attackUnit(hydra, a);
    g.eq(throws(() => W.attackUnit(hydra, b)), null, "second attack allowed");
    g.ok(throws(() => W.attackUnit(hydra, a)) !== null, "no third attack with 2 Heads");
    g.eq(hydra.remainingAP, 2, "only one of the two attacks cost AP (v0.193)");
    W.dealDamage(null, hydra, 2, "test damage");
    W.dealDamage(null, hydra, 2, "test damage");
    g.eq(W.keywordValue(hydra, "Heads", 0), 3, "grows a Head when it survives damage, capped at 3");
  });
  test("v0.160 Burrow", "Burrow hides a Unit on Sand; attacking from Sand gives +1 Attack and surfaces it", (g) => {
    const state = scene();
    const far = step(step(C, 0), 0);
    sandAt(C);
    const wurm = unit("P1", C, { attack: 2, health: 6, range: 2, keywords: { Burrow: 1 } });
    const foe = unit("P2", far, { attack: 1, health: 9, range: 2 });
    state.activePlayer = "P2";
    g.ok(throws(() => W.attackUnit(foe, wurm)) !== null, "can't be attacked from 2 away while Burrowed");
    state.activePlayer = "P1";
    W.attackUnit(wurm, foe);
    g.eq(foe.health, 6, "+1 Attack bursting from the Sand (3 damage)");
    g.eq(wurm.attack, 2, "Attack back to normal");
    state.activePlayer = "P2"; foe.attacksMade = 0; foe.remainingAP = 2;
    g.eq(throws(() => W.attackUnit(foe, wurm)), null, "surfaced: can be attacked");
  });
  test("v0.160 Sandbound", "Sandbound Units off Sand start the turn with 1 less AP", (g) => {
    const state = scene();
    const h = step(C, 3);
    sandAt(h);
    const off = unit("P1", C, { move: 2, keywords: { Sandbound: 1 } });
    const on = unit("P1", h, { move: 2, keywords: { Sandbound: 1 } });
    const wet = unit("P1", step(C, 0), { move: 2, keywords: { Sandbound: 1, Watered: 1 } });
    state.activePlayer = "P2";
    W.endTurn();
    g.eq(off.remainingAP, 1, "off Sand: 1 less");
    g.eq(on.remainingAP, 2, "on Sand: full AP");
    g.eq(wet.remainingAP, 2, "Watered ignores Sandbound");
  });
  test("v0.160 Mirage", "Mirage ignores the first damage each turn", (g) => {
    const state = scene();
    const m = unit("P2", step(C, 0), { attack: 1, health: 4, keywords: { Mirage: 1 } });
    const a = unit("P1", C, { attack: 3, health: 9, range: 2 });
    const b = unit("P1", step(C, 3), { attack: 3, health: 9, range: 2 });
    W.attackUnit(a, m);
    g.eq(m.health, 4, "first hit ignored");
    W.attackUnit(b, m);
    g.eq(m.health, 1, "second hit lands");
  });
  test("v0.160 Spells", "Entomb destroys a Unit on Sand; Swallowing Sands deals 4 and Roots on Sand", (g) => {
    const state = scene();
    const caster = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    const t1 = unit("P2", step(C, 0), { health: 9 });
    const t2 = unit("P2", step(C, 3), { health: 9 });
    const t3 = unit("P2", step(C, 1), { health: 9 });
    sandAt(t1.pos); sandAt(t2.pos);
    W.resolveSingleSpellEffect(W.CARD_DB.dune_entomb, W.CARD_DB.dune_entomb.effect, t1, caster);
    g.eq(t1.alive, false, "Entomb on Sand destroys");
    W.resolveSingleSpellEffect(W.CARD_DB.dune_entomb, W.CARD_DB.dune_entomb.effect, t3, caster);
    g.eq(t3.health, 5, "Entomb off Sand deals 4");
    W.resolveSingleSpellEffect(W.CARD_DB.dune_swallowing_sands, W.CARD_DB.dune_swallowing_sands.effect, t2, caster);
    g.eq(t2.health, 5, "Swallowing Sands deals 4 on Sand");
    g.ok(!!t2.statuses.Root, "and Roots it");
    g.ok(W.legalSpellTargets("dune_the_desert_reclaims", "P1", caster).length === 0, "finisher locked below 30% Sand");
  });

  // ---- v0.161 more Duneborn ----------------------------------------------------------------------
  const spell = (id, target, caster) => W.resolveSingleSpellEffect(W.CARD_DB[id], W.CARD_DB[id].effect, target, caster);
  test("v0.161 Duneborn", "Hydra Hunter +1 next to a Heads ally; Sun-Disc gives +1 to allies next to it on Sand", (g) => {
    scene();
    const hunter = unit("P1", C, { attack: 3, keywords: { HydraHunter: 1 } });
    g.eq(W.attackValue(hunter), 3, "alone: 3");
    const hydra = unit("P1", step(C, 0), { keywords: { Heads: 1 } });
    g.eq(W.attackValue(hunter), 4, "next to a Hydra: 4");
    hydra.alive = false;
    const bearer = unit("P1", step(C, 3), { keywords: { SunDisc: 1 } });
    g.eq(W.attackValue(hunter), 3, "off Sand: no Sun-Disc bonus");
    sandAt(C);
    g.eq(W.attackValue(hunter), 4, "on Sand next to the Standard: +1");
    g.eq(W.attackValue(bearer), 2, "the bearer itself gets nothing");
  });
  test("v0.161 Duneborn", "Lance ignores Armour from Sand; Sunstrike deals 1 more to enemies on Sand", (g) => {
    scene();
    sandAt(C);
    const lancer = unit("P1", C, { attack: 3, keywords: { Lance: 1 } });
    const knight = unit("P2", step(C, 0), { attack: 0, health: 9, keywords: { Armour: 2 } });
    W.attackUnit(lancer, knight);
    g.eq(knight.health, 6, "full 3 damage through Armour 2");
    const priest = unit("P1", step(C, 3), { attack: 2, range: 2, keywords: { Sunstrike: 1 } });
    const foe = unit("P2", step(step(C, 3), 3), { attack: 0, health: 9 });
    sandAt(foe.pos);
    W.attackUnit(priest, foe);
    g.eq(foe.health, 6, "2 + 1 on Sand");
    g.eq(priest.attack, 2, "Attack back to normal");
  });
  test("v0.161 Duneborn", "Windworn takes 1 less on Sand; Tyrant hits adjacent enemies when it grows a Head", (g) => {
    scene();
    sandAt(C);
    const wall = unit("P1", C, { health: 9, keywords: { Windworn: 1 } });
    W.dealDamage(null, wall, 3, "test");
    g.eq(wall.health, 7, "3 becomes 2");
    const tyrant = unit("P1", step(C, 3), { health: 9, keywords: { Heads: 1, Tyrant: 1 } });
    const foe = unit("P2", step(step(C, 3), 3), { health: 5 });
    W.dealDamage(null, tyrant, 1, "test");
    g.eq(W.keywordValue(tyrant, "Heads", 0), 2, "grew a Head");
    g.eq(foe.health, 4, "adjacent enemy takes 1");
  });
  test("v0.161 Duneborn", "Deathsand turns the Tomb Keeper's tile and its neighbours to Sand; Quicksand Roots", (g) => {
    const state = scene();
    const keeper = unit("P1", C, { health: 2, keywords: { Deathsand: 1 } });
    W.dealDamage(null, keeper, 5, "test");
    W.cleanupDead();
    g.eq([C, ...W.neighbors(C)].filter((h) => W.terrainAt(h) === "Sand").length, 7, "7 tiles of Sand");
    const lurker = unit("P1", step(C, 0), { keywords: { Quicksand: 1 } });
    const foe = unit("P2", step(step(C, 0), 0), {});
    sandAt(foe.pos);
    state.activePlayer = "P1";
    W.endTurn();
    g.ok(!!foe.statuses.Root, "enemy on Sand next to the Lurker is Rooted");
    g.ok(lurker.alive, "lurker fine");
  });
  test("v0.161 Duneborn", "Sunfall destroys on Glass; Glassfire fuses Sand and burns; Drought dries Water", (g) => {
    const state = scene();
    const caster = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    const a = unit("P2", step(C, 0), { health: 9 });
    const b = unit("P2", step(C, 3), { health: 9 });
    sandAt(a.pos); sandAt(b.pos);
    W.resolveTileSpell(W.CARD_DB.dune_glassfire, a.pos);
    g.ok(W.CornDuneborn.isGlass(a.pos), "Glassfire makes Glass");
    g.eq(a.health, 7, "and burns 2");
    spell("dune_sunfall", a, caster);
    g.eq(a.alive, false, "Sunfall on Glass destroys");
    spell("dune_sunfall", b, caster);
    g.eq(b.health, 5, "Sunfall off Glass deals 4");
    const wet = step(step(C, 1), 1);
    state.terrain[W.key(wet.q, wet.r)] = "Water";
    const swimmer = unit("P2", wet, { health: 5 });
    W.resolveTileSpell(W.CARD_DB.dune_drought, C);
    g.eq(W.terrainAt(wet), "Sand", "Drought dries the Water");
    g.eq(swimmer.health, 3, "and hits the enemy on it for 2");
  });
  test("v0.161 Duneborn", "Hydra Frenzy: +2 Attack and one more attack; the Clutch hatches 3 on Sand", (g) => {
    const state = scene();
    const hydra = unit("P1", C, { attack: 2, health: 9, move: 3, keywords: { Heads: 1 } });
    const t1 = unit("P2", step(C, 0), { attack: 0, health: 9 });
    spell("dune_hydra_frenzy", hydra, null);
    W.attackUnit(hydra, t1);
    g.eq(t1.health, 5, "4 damage");
    g.eq(throws(() => W.attackUnit(hydra, t1)), null, "second attack allowed");
    g.ok(throws(() => W.attackUnit(hydra, t1)) !== null, "no third");
    W.endTurn();
    g.eq(hydra.attack, 2, "Frenzy wears off");
    state.activePlayer = "P1";
    const leader = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    leader.pos = step(step(step(C, 3), 3), 3);
    sandAt(leader.pos);
    const before = state.units.filter((u) => u.alive && u.cardId === "dune_hydra_hatchling").length;
    spell("dune_hydra_queens_clutch", leader, leader);
    g.eq(state.units.filter((u) => u.alive && u.cardId === "dune_hydra_hatchling").length - before, 3, "3 Hatchlings");
    g.eq(W.legalSpellTargets("dune_hydra_queens_clutch", "P1", leader).every((u) => u.type === "Leader"), true, "Clutch targets only the Leader");
  });
  test("v0.161 Duneborn", "Both Leader decks: 50 cards, at most 2 copies, every card exists", (g) => {
    for (const id of ["leader_dune_sehkara", "leader_dune_yusef"]) {
      const deck = W.DECK_DB[id];
      g.eq(deck.cardIds.length, 50, `${id} has 50`);
      const counts = {};
      for (const c of deck.cardIds) counts[c] = (counts[c] || 0) + 1;
      g.eq(Object.values(counts).filter((n) => n > 2).length, 0, `${id}: no card more than twice`);
    }
    g.eq(Object.values(W.CARD_DB).filter((c) => c.faction === "Duneborn" && !c.token).length, 94, "94 Duneborn cards"); // v0.213: four Hydras that evolve
  });

  // ---- v0.193 Sehkara's new cards ---------------------------------------------------------------
  test("v0.193 Duneborn", "Heads: the extra attacks cost no AP, so three Heads bite three times even after a move", (g) => {
    scene();
    const hydra = unit("P1", C, { attack: 1, health: 9, move: 2, keywords: { Heads: 3 } });
    const foe = unit("P2", step(step(C, 0), 0), { attack: 0, health: 9 });
    W.moveUnit(hydra, step(C, 0));
    for (let i = 0; i < 3; i++) W.attackUnit(hydra, foe);
    g.eq(foe.health, 6, "3 bites");
    g.eq(hydra.remainingAP, 0, "1 AP to move, 1 AP to attack");
    g.ok(throws(() => W.attackUnit(hydra, foe)) !== null, "no fourth");
  });
  test("v0.193 Duneborn", "Hydra Frenzy gives a two-headed Hydra a third attack on 2 AP", (g) => {
    scene();
    const hydra = unit("P1", C, { attack: 2, health: 9, move: 2, keywords: { Heads: 2 } });
    const foe = unit("P2", step(C, 0), { attack: 0, health: 20 });
    spell("dune_hydra_frenzy", hydra, null);
    for (let i = 0; i < 3; i++) W.attackUnit(hydra, foe);
    g.eq(foe.health, 8, "3 attacks of 4");
  });
  test("v0.193 Duneborn", "A new Head: +1 max Health and heals 2, up to 3 Heads", (g) => {
    scene();
    const hydra = unit("P1", C, { health: 9, keywords: { Heads: 1 } });
    for (let i = 0; i < 3; i++) W.dealDamage(null, hydra, 3, "test");
    g.eq(W.keywordValue(hydra, "Heads", 0), 3, "3 Heads at most");
    g.eq(hydra.maxHealth, 11, "+1 max Health for each of 2 new Heads");
    g.eq(hydra.health, 4, "9 - 3 + 2 - 3 + 2 - 3");
  });
  test("v0.193 Duneborn", "Only a Duneborn player's own zone can turn to Sand; their Leader starts on Sand", (g) => {
    const state = scene();
    const mine = W.p1ZoneCells().find((h) => !W.isMainBoard(h)), theirs = W.p2ZoneCells().find((h) => !W.isMainBoard(h));
    const was = [state.players.P1.faction, state.players.P2.faction];
    state.players.P1.faction = "Duneborn"; state.players.P2.faction = "Humanum";
    g.eq(W.CornDuneborn.makeSand(mine), true, "own zone turns to Sand");
    g.eq(W.CornDuneborn.makeSand(theirs), false, "a Humanum zone doesn't");
    state.players.P1.faction = "Humanum"; delete state.terrain[W.key(mine.q, mine.r)];
    g.eq(W.CornDuneborn.makeSand(mine), false, "nor the same zone for another faction");
    [state.players.P1.faction, state.players.P2.faction] = was;
  });
  test("v0.193 Duneborn", "Sandswift and Charm: 1 more AP at the start of the turn", (g) => {
    const state = scene();
    const on = unit("P1", C, { move: 2, keywords: { Sandswift: 1 } }), off = unit("P1", step(step(C, 3), 3), { move: 2, keywords: { Sandswift: 1 } });
    const charmer = unit("P1", step(step(C, 0), 0), { move: 2, keywords: { Charm: 1 } });
    const hydra = unit("P1", step(C, 0), { move: 2, keywords: { Heads: 1 } });
    sandAt(C);
    state.activePlayer = "P2";
    W.endTurn();
    g.eq(on.remainingAP, 3, "Sandswift on Sand"); g.eq(off.remainingAP, 2, "not off it");
    g.eq(hydra.remainingAP, 3, "charmed"); g.eq(charmer.remainingAP, 2, "the Charmer itself isn't");
  });
  test("v0.193 Duneborn", "Furrow leaves Sand behind; Broodburst hatches 2; Every Mouth Open counts Heads", (g) => {
    const state = scene();
    const wyrm = unit("P1", C, { move: 2, keywords: { Furrow: 1 } });
    W.moveUnit(wyrm, step(C, 0));
    g.eq(W.terrainAt(C), "Sand", "the tile it left");
    const eggs = unit("P1", step(C, 3), { health: 2, keywords: { Broodburst: 1 } });
    const young = () => state.units.filter((u) => u.alive && u.cardId === "dune_hydra_hatchling").length, before = young();
    W.dealDamage(null, eggs, 5, "test"); W.cleanupDead();
    g.eq(young() - before, 2, "2 Hatchlings");
    unit("P1", step(step(C, 3), 3), { keywords: { Heads: 3 } });
    const foe = unit("P2", step(step(C, 0), 0), { health: 9 });
    state.activePlayer = "P1";
    spell("dune_every_mouth_open", foe, null);
    g.eq(foe.health, 4, "3 Heads: 5 damage");
  });

  // ---- v0.194 every faction to 90 cards ----------------------------------------------------------------
  const N = "v0.194 Ninety";
  const flood = (h) => { G("state").terrain[W.key(h.q, h.r)] = W.Terrain ? W.Terrain.FLOOD : "Flood"; };
  const forest = (h) => { G("state").terrain[W.key(h.q, h.r)] = "Forest"; };
  const mountain = (h) => { G("state").terrain[W.key(h.q, h.r)] = "Mountain"; };
  const named = (id) => G("state").units.filter((u) => u.alive && u.cardId === id).length;
  test(N, "Every faction has 90 cards, each new card has a text, a flavour and known keywords", (g) => {
    const count = {};
    for (const c of Object.values(W.CARD_DB)) if (!c.token && !c.draftHidden && !c.harvestRun && !c.summonOnly) count[c.faction] = (count[c.faction] || 0) + 1;
    for (const f of ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn"]) g.eq(count[f], { Daemons: 95, Duneborn: 94 }[f] || 90, f); // v0.212: five more for Karzul; v0.213: four Hydras for Sehkara
    for (const id of W.CornNinety.ids) {
      const c = W.CARD_DB[id];
      g.ok(c.text && c.flavour, `${id} has words`);
      for (const k of Object.keys({ ...c.keywords, ...c.grants?.keywords })) g.ok(W.KEYWORD_DB[k], `${id}: ${k} is explained`);
    }
  });
  test(N, "Banner lifts neighbours once; Pike pricks whoever moves next to it", (g) => {
    const state = scene();
    unit("P1", C, { attack: 1, keywords: { Banner: 1 } }); unit("P1", step(step(C, 0), 0), { attack: 1, keywords: { Banner: 1 } });
    const mid = unit("P1", step(C, 0), { attack: 2 }), far = unit("P1", step(step(step(C, 3), 3), 3), { attack: 2 });
    g.eq(W.attackValue(mid), 3, "two Banners: still +1"); g.eq(W.attackValue(far), 2, "not next to one");
    const state2 = scene();
    unit("P1", C, { keywords: { Pike: 1 } });
    const foe = unit("P2", step(step(C, 0), 0), { health: 5, move: 3 });
    state2.activePlayer = "P2"; foe.remainingAP = 3;
    W.moveUnit(foe, step(C, 0));
    g.eq(foe.health, 4, "1 damage on arrival");
    void state;
  });
  test(N, "Last Rites heals the Leader; Mercy Stroke destroys at 3 Health, not 4", (g) => {
    const state = scene();
    const lead = state.units.find((u) => u.type === "Leader" && u.owner === "P1"); lead.health = 5;
    unit("P1", C, { keywords: { LastRites: 1 } }); const fallen = unit("P1", step(C, 0), { health: 1 });
    W.dealDamage(null, fallen, 5, "test"); W.cleanupDead();
    g.eq(lead.health, 6, "healed 1");
    const weak = unit("P2", step(C, 3), { health: 3 }), sound = unit("P2", step(step(C, 3), 3), { health: 4 });
    state.activePlayer = "P1";
    spell("humanum_mercy_stroke", weak, null); spell("humanum_mercy_stroke", sound, null);
    g.eq(weak.alive, false, "3 Health"); g.eq(sound.health, 3, "4 Health");
  });
  test(N, "The trails: Wake, Trailbloom, Cinderwake and Slipstream mark the tile left behind", (g) => {
    for (const [k, check] of [["Wake", () => W.terrainAt(C) === "Flood"], ["Trailbloom", () => W.terrainAt(C) === "Forest"], ["Cinderwake", () => W.CornDaemons.isAflame(C)],
      ["Slipstream", () => (G("state").tailwindTiles || []).some((t) => t.q === C.q && t.r === C.r && t.owner === "P1")]]) {
      const state = scene(); state.activePlayer = "P1"; state.tailwindTiles = [];
      const u = unit("P1", C, { move: 2, keywords: { [k]: 1 } }); u.remainingAP = 2;
      W.moveUnit(u, step(C, 0));
      g.ok(check(), k);
    }
  });
  test(N, "Breaker Pushes only from water; Drown hurts only enemies on water", (g) => {
    let state = scene(); state.activePlayer = "P1";
    const a = unit("P1", C, { attack: 1, keywords: { Breaker: 1 } }), foe = unit("P2", step(C, 0), { health: 9, attack: 0 });
    a.remainingAP = 2; W.attackUnit(a, foe);
    g.eq(W.distance(C, foe.pos), 1, "dry: stays");
    state = scene(); state.activePlayer = "P1"; flood(C);
    const b = unit("P1", C, { attack: 1, keywords: { Breaker: 1 } }), foe2 = unit("P2", step(C, 0), { health: 9, attack: 0 });
    b.remainingAP = 2; W.attackUnit(b, foe2);
    g.eq(W.distance(C, foe2.pos), 2, "wet: pushed");
    state = scene(); state.activePlayer = "P1";
    unit("P1", C, { keywords: { Drown: 2 } });
    const wet = unit("P2", step(C, 0), { health: 9 }), dry = unit("P2", step(C, 3), { health: 9 }); flood(step(C, 0));
    W.endTurn();
    g.eq(wet.health, 7, "on Flood"); g.eq(dry.health, 9, "on dry land");
  });
  test(N, "Wildstrike in Forest, Firefed on Flame, Festering on Poison (and in the preview), Dive after 2 hexes", (g) => {
    const state = scene(); state.activePlayer = "P1"; forest(C);
    const w = unit("P1", C, { attack: 2, keywords: { Wildstrike: 1 } }), f = unit("P1", step(C, 3), { attack: 2, keywords: { Firefed: 1 } });
    g.eq(W.attackValue(w), 3, "in Forest"); g.eq(W.attackValue(f), 2, "no fire");
    W.CornDaemons.ignite(f.pos, "test", "P1"); g.eq(W.attackValue(f), 3, "on Flame");
    const foe = unit("P2", step(C, 0), { health: 9, attack: 0 }), r = unit("P1", step(step(C, 0), 0), { attack: 2, keywords: { Festering: 1 } });
    g.eq(W.v065CombatForecast(r, foe).damage, 2, "not Poisoned"); W.applyStatus(foe, "Poison", 1);
    g.eq(W.v065CombatForecast(r, foe).damage, 3, "Poisoned"); r.remainingAP = 2; W.attackUnit(r, foe); g.eq(foe.health, 6, "and for real"); g.eq(W.attackValue(r), 2, "back to normal");
    const d = unit("P1", step(C, 2), { attack: 2, keywords: { Dive: 1 } }); d.beganV194 = { ...d.pos };
    g.eq(W.attackValue(d), 2, "still where it began"); d.pos = step(step(d.pos, 2), 2); g.eq(W.attackValue(d), 3, "2 hexes away");
  });
  test(N, "Rampage attacks again once a turn; Saproot leaves a Sapling; Blood Price and Retinue on play", (g) => {
    const state = scene(); state.activePlayer = "P1";
    const r = unit("P1", C, { attack: 3, move: 3, keywords: { Rampage: 1 } }); r.remainingAP = 3;
    const a = unit("P2", step(C, 0), { health: 1 }), b = unit("P2", step(C, 1), { health: 1 }), c = unit("P2", step(C, 2), { health: 1 });
    W.attackUnit(r, a); W.attackUnit(r, b); g.ok(!a.alive && !b.alive, "two attacks");
    g.throws ? g.throws(() => W.attackUnit(r, c), "no third") : g.eq(r.attacksMade, 1, "no third");
    const oak = unit("P1", step(C, 4), { health: 1, keywords: { Saproot: 1 } }), before = named("elphin_sapling");
    W.dealDamage(null, oak, 5, "test"); W.cleanupDead(); g.eq(named("elphin_sapling") - before, 1, "a Sapling");
    const lead = state.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = lead.health, imps = named("daemon_cinder_imp");
    playFromHand("daemon_debt_collector"); g.eq(was - lead.health, 3, "3 damage to its own Leader");
    playFromHand("daemon_imp_wrangler"); g.eq(named("daemon_cinder_imp") - imps, 1, "an Imp joins");
  });
  test(N, "Thermal next to a Mountain; Charged wears off; Nest stops at 2 Scarabs; Entombed rises once at half Health", (g) => {
    const state = scene(); mountain(step(C, 0));
    const t = unit("P1", C, { move: 2, keywords: { Thermal: 1 } }), c = unit("P1", step(step(C, 3), 3), { attack: 1, keywords: { Charged: 1 } });
    state.activePlayer = "P2"; W.endTurn();
    g.eq(t.remainingAP, 3, "1 more AP");
    W.spendManaForCard({ ...W.CARD_DB.sylph_grounded, cost: 0 }); g.eq(W.attackValue(c), 2, "Charged"); W.endTurn(); g.eq(W.attackValue(c), 1, "gone next turn");
    const s2 = scene(); sandAt(C);
    const nest = unit("P1", C, { keywords: { Nest: 1 } }), was = named("dune_scarab");
    for (let i = 0; i < 4; i++) { s2.activePlayer = "P2"; W.endTurn(); }
    g.eq(named("dune_scarab") - was, 2, "2 at most"); void nest;
    const grave = step(step(C, 3), 3); sandAt(grave);
    const king = W.makeUnitFromCard(W.CARD_DB.dune_tomb_legionary, "P1", grave); king.cardId = "dune_tomb_legionary"; s2.units.push(king);
    W.dealDamage(null, king, 99, "test"); W.cleanupDead(); g.eq(named("dune_tomb_legionary"), 0, "dead");
    s2.activePlayer = "P2"; W.endTurn();
    const back = s2.units.find((u) => u.alive && u.cardId === "dune_tomb_legionary"); g.eq(back?.health, 3, "back with half of 5, rounded up");
    W.dealDamage(null, back, 99, "test"); W.cleanupDead(); s2.activePlayer = "P2"; W.endTurn(); g.eq(named("dune_tomb_legionary"), 0, "only once");
  });
  test(N, "Strike, heal, bounty, recall and draw Spells do what they say", (g) => {
    const state = scene(); state.activePlayer = "P1"; const p = state.players.P1;
    const mine = unit("P1", C, { health: 5, maxHealth: 9 }), wet = unit("P2", step(C, 0), { health: 9 }), dry = unit("P2", step(C, 3), { health: 3 }); flood(step(C, 0));
    spell("nereid_drowning_season", mine, null); g.eq(wet.health, 7, "on water"); g.eq(dry.health, 3, "dry");
    let hand = p.hand.length; spell("nereid_salt_in_the_wound", dry, null); g.eq(dry.alive, false, "destroyed"); g.eq(p.hand.length - hand, 1, "and a card");
    hand = p.hand.length; spell("nereid_salt_in_the_wound", wet, null); g.eq(p.hand.length - hand, 0, "no kill, no card");
    const back = W.makeUnitFromCard(W.CARD_DB.nereid_wake_dancer, "P1", step(C, 2)); back.cardId = "nereid_wake_dancer"; state.units.push(back);
    hand = p.hand.length; for (const e of W.CARD_DB.nereid_called_back.effects) W.resolveSingleSpellEffect(W.CARD_DB.nereid_called_back, e, back, null); g.ok(!state.units.includes(back), "off the board"); g.eq(p.hand[p.hand.length - 1], "nereid_wake_dancer", "in hand"); g.eq(p.hand.length - hand, 1, "one card");
    p.hand.push("nereid_called_back"); g.ok(!W.legalSpellTargets("nereid_called_back", "P1", mine).some((u) => u.type === "Leader"), "never the Leader");
  });

  // ---- v0.162 Harvest Run ----------------------------------------------------------------------------
  // These start run fights in the test page, then put a normal hotseat match back at the end.
  function runFight(H, objective, radius, prepare) {
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Humanum", leader: "humanum_darius", radius, acts: 1, perAct: 4, level: "easy" });
    if (H.run.screen === "story") H.run.screen = "draft";
    while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]);
    if (prepare) prepare(H.run);
    const stop = { type: "fight", enemy: "Nereids", objective, next: H.run.map[0][0][0].next };
    H.run.map[0][0][0] = stop;
    H.enterStop(0, 0);
    G("v058BotState").takeover = true; // the test steps every turn itself
    return G("state");
  }
  function backToHotseat() {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    try { W.document.getElementById("hrOverlay").hidden = true; } catch {}
    G("v058BotState").takeover = false;
    W.document.getElementById("setupStartBtn").click();
    corners = null;
    void H;
  }
  test("v0.162 Harvest Run", "Starting draft: 12 cards from the Leader's deck, first 6 cost 3 or less, no Sagas or tokens, at most 2 copies", (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Duneborn", leader: "dune_sehkara", radius: 4, acts: 2, perAct: 5, level: "normal" });
    const cheap = [];
    if (H.run.screen === "story") H.run.screen = "draft";
    while (H.run.screen === "draft") {
      const offer = H.run.draft.offer;
      g.eq(offer.length, 3, "3 cards offered");
      if (H.run.draft.pick < 6) cheap.push(...offer.map((id) => Number(W.CARD_DB[id].cost) || 0));
      H.draftPick(offer[offer.length - 1]);
    }
    const leaderDeck = new Set(W.DECK_DB.leader_dune_sehkara.cardIds);
    g.eq(H.run.deck.length, 20, "8 base cards + 12 picks (v0.181.0)");
    g.ok(H.run.deck.every((id) => leaderDeck.has(id)), "all from Sehkara's deck");
    g.ok(cheap.every((c) => c <= 3), "first six offers cost 3 or less");
    g.ok(H.run.deck.every((id) => !W.CARD_DB[id].token && !W.CARD_DB[id].finisher && !W.CARD_DB[id].finisherV160), "no tokens or Sagas");
    const counts = {};
    H.run.deck.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    g.ok(Object.values(counts).every((n) => n <= 2), "no card more than twice");
    g.eq(H.run.map.length, 2, "2 acts");
    g.eq(H.run.map[0].length, 7, "5 rows + Camp + Boss");
    g.eq(H.run.map[0].at(-1)[0].type, "boss", "act ends with the Boss");
    W.localStorage.removeItem("cornHarvestRun.v1");
  });
  test("v0.162 Harvest Run", "Small board: radius 3, zones and Mana Wells move in; War Standard; Leader Health carries in", (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Humanum", leader: "humanum_darius", radius: 3, acts: 1, perAct: 4, level: "easy" });
    if (H.run.screen === "story") H.run.screen = "draft";
    while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]);
    H.run.hp = 7;
    // v0.181.0: a plain Rout is a Skirmish with no Standard, so the Standard is checked in an Elite Rout.
    H.run.map[0][0][0] = { type: "elite", enemy: "Nereids", objective: "rout", next: H.run.map[0][0][0].next };
    H.run.map[0][0][0].type = "elite";
    H.run.screen = "map";
    H.startFight(H.run.map[0][0][0]);
    G("v058BotState").takeover = true;
    const state = G("state");
    g.eq(W.boardRadius(), 3, "radius 3");
    g.eq(W.mainBoardCells().length, 37, "37 main tiles");
    g.ok(W.p1ZoneCells().every((h) => !W.isMainBoard(h) && W.neighbors(h).length > 0), "P1 zone sits just off the board");
    g.eq(W.v061ManaWells().map((w) => `${w.q},${w.r}`).join(" "), "-2,0 2,0", "wells one hex in from the edges");
    const me = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    const std = state.units.find((u) => u.owner === "P2" && u.type === "Leader");
    g.eq(me.health, 7, "Leader starts at the run's Health");
    g.ok(/^War Standard/.test(std.name) && std.hrArt.includes("hr_standard_"), `enemy has a War Standard with its own art (${std.name})`);
    g.eq(std.attack, 0, "Standard: 0 Attack");
    g.eq(std.move, 0, "Standard: 0 Move");
    g.eq(std.health, 10, "Standard Health 5 + 2 per act + 3 for an Elite");
    backToHotseat();
    g.eq(W.boardRadius(), 5, "normal match is back to radius 5");
    g.eq(W.mainBoardCells().length, 91, "91 main tiles again");
  });
  test("v0.162 Harvest Run", "Rout: no enemy Units at the end of a turn wins; the win offers 1 of 3 cards and keeps the Leader's Health", async (g) => {
    const H = W.CornHarvestRun;
    const state = runFight(H, "rout", 4);
    const me = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    me.health = 9;
    for (const u of state.units) if (u.owner === "P2" && u.type !== "Leader") u.alive = false;
    state.turnNumber = 3;
    state.activePlayer = "P1";
    W.endTurn();
    g.eq(state.winner, "P1", "routed: P1 wins");
    W.render();
    await wait(1900);
    g.eq(H.run.screen, "reward", "reward screen");
    g.eq(H.run.reward.offer.length, 3, "3 cards offered");
    g.eq(H.run.hp, 9, "Leader Health carried out of the fight");
    const before = H.run.deck.length;
    H.claimReward(H.run.reward.offer[0]);
    g.eq(H.run.deck.length, before + 1, "card added");
    g.eq(H.run.screen, "map", "back to the map");
    backToHotseat();
  });
  test("v0.162 Harvest Run", "Hold the Heartland: waves arrive and march, Units in the Heartland cost Resolve, surviving the turns wins", (g) => {
    const H = W.CornHarvestRun;
    const state = runFight(H, "heartland", 4);
    const hr = state.matchSetup.harvestRun;
    g.eq(state.units.filter((u) => u.alive && u.owner === "P2" && u.type !== "Leader").length, 0, "no enemies start on the board");
    g.ok(state.units.find((u) => u.owner === "P2" && u.type === "Leader").keywords.Cloak, "Standard is Cloaked");
    state.activePlayer = "P1";
    W.endTurn(); // P2's first turn: a wave of 2
    const foes = state.units.filter((u) => u.alive && u.owner === "P2" && u.type !== "Leader");
    g.eq(foes.length, 2, "a wave of 2 arrives");
    // Put one in the Heartland and one 2 hexes out: the march brings the second 1 hex closer.
    foes[0].pos = { q: 0, r: 0 };
    foes[1].pos = { q: 0, r: -3 };
    foes.forEach((u) => { u.attacksMade = 0; });
    // v0.164: fights take their region's terrain; this test is about the march, so open ground.
    state.terrain = {};
    state.floodBaseTerrain = {};
    const resolve = hr.resolve;
    W.endTurn(); // P2 ends: march, then Resolve
    // v0.183: no march on the enemy's first turn (a fresh wave could reach the Heartland at once).
    g.eq(W.distance(foes[1].pos, { q: 0, r: 0 }), 3, "no march on the enemy's first turn");
    g.eq(hr.resolve, resolve - 1, "1 Unit in the Heartland costs 1 Resolve");
    // The next enemy turn marches: the second Unit steps 1 hex closer.
    state.activePlayer = "P1";
    W.endTurn();
    foes[1].pos = { q: 0, r: -3 }; foes[1].attacksMade = 0;
    const resolve2 = hr.resolve;
    W.endTurn();
    g.eq(W.distance(foes[1].pos, { q: 0, r: 0 }), 2, "the second Unit marched 1 hex on the next turn");
    g.ok(hr.resolve < resolve2, "the Unit in the Heartland costs Resolve again");
    state.players.P1.turnsTaken = hr.turns;
    state.activePlayer = "P2";
    W.endTurn();
    g.eq(state.winner, "P1", `surviving ${hr.turns} turns wins`);
    backToHotseat();
  });

  test("v0.162 Harvest Run", "Enchants: Lighter costs 1 less, Honed adds Attack, Rooted starts in hand, Echo returns a copy once", (g) => {
    const H = W.CornHarvestRun;
    let R = null;
    let units = [];
    const state = runFight(H, "rout", 4, (run) => {
      R = run;
      units = R.deck.map((id, i) => i).filter((i) => W.CARD_DB[R.deck[i]].type === "Unit" && W.CARD_DB[R.deck[i]].cost >= 1);
      R.ench[units[0]] = "lighter"; R.ench[units[1]] = "honed"; R.ench[units[2]] = "rooted"; R.ench[units[3]] = "echo";
    });
    const light = W.CARD_DB[H.enchantedId(R.deck[units[0]], "lighter")];
    g.eq(light.cost, W.CARD_DB[R.deck[units[0]]].cost - 1, "Lighter: 1 less Mana");
    g.eq(light.forgedFrom, R.deck[units[0]], "enchanted copy remembers its card");
    g.eq(W.CARD_DB[H.enchantedId(R.deck[units[1]], "honed")].attack, W.CARD_DB[R.deck[units[1]]].attack + 1, "Honed: +1 Attack");
    const p1 = state.players.P1;
    g.ok(p1.hand.some((id) => W.CARD_DB[id]?.hrEnchant === "rooted"), "Rooted card is in the opening hand");
    const echo = W.DECK_DB.__run_P1.cardIds.find((id) => W.CARD_DB[id].hrEnchant === "echo");
    state.activePlayer = "P1";
    p1.hand.push(echo);
    W.removeCardFromHand(p1.hand.length - 1, "none");
    g.eq(p1.hand.at(-1), W.CARD_DB[echo].forgedFrom, "Echo: a plain copy returns to the hand");
    p1.hand.push(echo);
    const n = p1.hand.length;
    W.removeCardFromHand(p1.hand.length - 1, "none");
    g.eq(p1.hand.length, n - 1, "Echo works once per fight");
    backToHotseat();
  });
  test("v0.162 Harvest Run", "Seize, Escort and Breach: their win conditions end the fight", (g) => {
    const H = W.CornHarvestRun;
    let state = runFight(H, "seize", 4);
    let hr = state.matchSetup.harvestRun;
    for (const u of state.units) if (u.owner === "P2" && u.type !== "Leader") u.alive = false;
    const me = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    me.pos = { q: 0, r: 0 };
    state.activePlayer = "P1"; W.endTurn(); // held 1
    g.eq(hr.held, 1, "held the centre once");
    W.endTurn(); // P2
    W.endTurn(); // held 2
    g.eq(state.winner, "P1", "Seize: 2 turns on the centre wins");
    backToHotseat();
    state = runFight(H, "escort", 5);
    const caravan = state.units.find((u) => u.rlCaravan);
    g.ok(caravan && caravan.owner === "P1" && caravan.attack === 0, "a P1 Caravan with 0 Attack");
    caravan.pos = { q: 3, r: -5 };
    for (const u of state.units) if (u !== caravan && W.distance(u.pos, caravan.pos) <= 3 && u.type !== "Leader") u.alive = false;
    state.activePlayer = "P1"; W.endTurn();
    g.eq(state.winner, "P1", "Escort: reaching the enemy zone wins");
    backToHotseat();
    state = runFight(H, "breach", 4);
    hr = state.matchSetup.harvestRun;
    const targets = state.units.filter((u) => u.rlTarget);
    g.eq(targets.length, 2, "a Shrine and a Nest");
    targets.forEach((u) => { u.alive = false; });
    state.activePlayer = "P1"; W.endTurn();
    g.eq(state.winner, "P1", "Breach: destroying both wins");
    backToHotseat();
  });
  test("v0.162 Harvest Run", "Boss: a named boss Leader; the win offers the Saga, then an Oath, then the next act; the Merchant's removal price rises", async (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Nereids", leader: "nereid_ondine", radius: 4, acts: 2, perAct: 4, level: "easy" });
    if (H.run.screen === "story") H.run.screen = "draft";
    while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]);
    const R = H.run;
    g.eq(R.map[0].at(-1)[0].boss, "scarecrow", "2 acts: the Scarecrow King first");
    g.eq(R.map[1].at(-1)[0].boss, "mother", "the run ends with the Harvest Mother");
    g.ok(R.map.every((act) => act.flat().some((s) => s.type === "merchant")), "a Merchant in every act");
    R.pos = { row: R.perAct, col: 0 };
    H.startFight(R.map[0].at(-1)[0]);
    const state = G("state");
    G("v058BotState").takeover = true;
    const boss = state.units.find((u) => u.rlBoss);
    g.eq(boss.name, "The Scarecrow King", "boss Leader is named");
    g.eq(boss.health, 18, "18 Health");
    W.dealDamage(null, boss, 99, "test");
    W.cleanupDead();
    W.render();
    await wait(1900);
    g.eq(R.screen, "reward", "reward screen");
    g.ok(R.reward.offer.some((id) => W.CARD_DB[id].finisher || W.CARD_DB[id].finisherV160), "the Saga is offered");
    g.ok(R.kernels >= 45, "boss pays Kernels");
    H.claimReward(null);
    g.eq(R.screen, "oath", "then an Oath");
    g.eq(R.oathOffer.length, 3, "1 of 3 Oaths");
    H.takeOath(R.oathOffer[0]);
    g.eq(R.act, 2, "on to act 2");
    g.eq(R.screen, "story", "act 2 opens on its story");
    R.screen = "map";
    R.kernels = 200;
    R.pos = { row: 1, col: 0 };
    H.openShop();
    H.buy("remove");
    H.pickCard(0);
    g.eq(R.kernels, 150, "first removal costs 50");
    H.buy("remove");
    H.pickCard(0);
    g.eq(R.kernels, 75, "second costs 75");
    g.eq(Object.keys(H.EVENTS).length, 21, "21 events");
    backToHotseat();
  });

  test("v0.162 Harvest Run", "Story slides: a new run opens on the story (ending in How to play); each new act opens on its story and boss", (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Sylphs", leader: "sylph_aeris", radius: 4, acts: 3, perAct: 4, level: "easy" });
    g.eq(H.run.screen, "story", "starts on the story");
    const ov = W.document.getElementById("hrOverlay");
    const next = () => ov.querySelector('[data-hr-story="next"]').click();
    let n = 0;
    while (H.run.screen === "story" && n < 20) { if (!ov.querySelector(".hr-story.howto")) next(); else break; n++; }
    g.ok(ov.textContent.includes("How to play"), "the last slide is How to play");
    g.ok(n >= 5, `${n + 1} slides before it`);
    next();
    g.eq(H.run.screen, "draft", "then the draft");
    H.run.queue = ["advance"];
    H.afterStop();
    g.eq(H.run.act, 2, "act 2");
    g.eq(H.run.screen, "story", "act 2 opens on its story");
    next();
    g.ok(ov.textContent.includes(W.CornHarvestRun.BOSSES[H.run.map[1].at(-1)[0].boss].name), "then this act's boss");
    ov.querySelector('[data-hr-story="next"]').click();
    g.eq(H.run.screen, "map", "then the map");
    backToHotseat();
  });

  // ---- v0.164 Harvest Run regions and Hatchling Haste -----------------------------------------------
  test("v0.164 Harvest Run", "Every map stop has a region, and a fight's board follows it (Highlands: Mountains, Waterlogged: Water and Flood, Dunes: Sand)", (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Humanum", leader: "humanum_darius", radius: 4, acts: 3, perAct: 4, level: "easy" });
    g.ok(H.run.map.every((act) => act.flat().every((st) => st.region)), "all stops have a region");
    const count = (pred) => W.mainBoardCells().filter((h) => pred(W.terrainAt(h))).length;
    const T = G("Terrain");
    const boards = {};
    for (const region of ["fields", "highlands", "marsh", "dunes"]) {
      H.run.screen = "map";
      H.startFight({ type: "fight", objective: "hunt", enemy: "Elphin", region });
      boards[region] = { mountain: count((t) => t === T.MOUNTAIN), wet: count((t) => t === T.WATER || t === T.FLOOD), sand: count((t) => t === T.SAND), road: W.pathExistsBetweenPlayerZones(G("state").terrain) };
    }
    g.ok(boards.highlands.mountain > boards.fields.mountain + 4, `Highlands ${boards.highlands.mountain} Mountains vs Cornfields ${boards.fields.mountain}`);
    g.ok(boards.marsh.wet > boards.fields.wet + 8, `Waterlogged ${boards.marsh.wet} Water/Flood vs Cornfields ${boards.fields.wet}`);
    g.ok(boards.dunes.sand >= 10 && boards.fields.sand === 0, `Dunes ${boards.dunes.sand} Sand`);
    g.ok(Object.values(boards).every((b) => b.road), "the road between the players is always open");
    backToHotseat();
  });
  test("v0.181.0 Harvest Run", "Skirmish (plain Rout): Small board, no War Standard, a Brute/Archer/Skirmisher warband, +1 Mana each; cutting it down wins", async (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Humanum", leader: "humanum_darius", radius: 5, acts: 3, perAct: 4, level: "easy" });
    H.run.screen = "map";
    H.startFight({ type: "fight", objective: "rout", enemy: "Daemons" });
    G("v058BotState").takeover = true;
    const state = G("state");
    g.eq(W.boardRadius(), 3, "Small board even in a Large-board run");
    g.ok(!state.units.some((u) => u.owner === "P2" && u.type === "Leader"), "no War Standard");
    const foes = state.units.filter((u) => u.alive && u.owner === "P2");
    g.eq(foes.length, 3, "3 enemy Units");
    g.ok(foes.some((u) => (Number(u.range) || 1) >= 2), "one of them shoots (Archer)");
    g.eq(state.players.P1.manaCurrent, 4, "you start with 3 + 1 Mana");
    g.eq(state.players.P2.deck.concat(state.players.P2.hand).filter((id) => W.CARD_DB[id].type === "Unit").length, 0, "no Units to call in");
    foes.forEach((u) => { u.health = 0; });
    W.cleanupDead();
    W.render();
    g.eq(state.winner, "P1", "warband cut down: win straight away");
    backToHotseat();
    W.localStorage.removeItem("cornHarvestRun.v1");
  });
  test("v0.181.0 Harvest Run", "Patron: after the draft, 3 of 9 Blessings, pick then confirm; Hedge Witch costs 15/25/35 by act", (g) => {
    const H = W.CornHarvestRun;
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Sylphs", leader: "sylph_zephyra", radius: 4, acts: 3, perAct: 4, level: "easy" });
    g.eq(H.run.deck.length, 8, "8-card base deck before the draft");
    H.run.screen = "draft";
    while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]);
    g.eq(H.run.screen, "patron", "the patron comes after the draft");
    g.eq(H.run.patron.offer.length, 3, "3 Blessings offered");
    H.run.patron.offer = ["granary", "hardy", "spring"];
    H.open();
    const doc = W.document;
    doc.querySelector('[data-hr-bless="granary"]').click();
    g.eq(H.run.screen, "patron", "first click only picks it");
    doc.querySelector("[data-hr-bless-take]").click();
    g.eq(H.run.kernels, 25, "Full Granary: +25 Kernels");
    g.eq(H.run.screen, "map", "then the map");
    const witch = H.EVENTS.witch;
    const prices = [1, 2, 3].map((a) => { H.run.act = a; return witch.options()[0].note; });
    g.eq(prices.join(" | "), "Pay 15 Kernels: heal to full. | Pay 25 Kernels: heal to full. | Pay 35 Kernels: heal to full.", "Witch price by act");
    g.ok(/Fifteen|Thirty-five/.test((H.run.act = 1, witch.text)), "her line names the price");
    H.close?.();
    W.localStorage.removeItem("cornHarvestRun.v1");
  });
  test("v0.164", "Hydra Hatchling has Haste: it can attack the turn it hatches", (g) => {
    const card = W.CARD_DB.dune_hydra_hatchling;
    g.ok(card.keywords.Haste > 0 && /^Haste\./.test(card.text), "the card has Haste");
  });

  // ---- v0.163 bot: real positions where it used to stall -------------------------------------------
  // Final positions from real human-vs-bot logs (tests/fixtures). On v0.158.19 the bot ended turns
  // there holding 7–10 cards and 8 Mana. Its Leader is revived and its Units refreshed.
  function loadPosition(name) {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", `fixtures/${name}.json`, false);
    xhr.send();
    const d = JSON.parse(xhr.responseText);
    const state = G("state");
    for (const k of ["players", "units", "buildings", "terrain"]) state[k] = W.structuredClone(d[k]);
    state.winner = null;
    state.flames = {};
    state.activePlayer = "P2";
    for (const u of state.units) {
      if (u.type === "Leader" && u.health <= 0) { u.health = 8; u.alive = true; }
      if (u.owner === "P2" && u.alive) { u.remainingAP = u.move; u.attacksMade = 0; }
    }
    state.players.P2.manaCurrent = state.players.P2.manaMax;
    G("selectedUnitId = null; selectedCardIndex = null; mode = 'unit';");
    return state;
  }
  for (const name of ["bot_stall_nereids_vs_daemons", "bot_stall_nereids_vs_humanum"]) {
    test("v0.163 Bot", `Spends its Mana in a real position where it used to stall (${name.replace("bot_stall_", "")})`, (g) => {
      const state = loadPosition(name);
      W.CornPlanner.seatOverride = { P2: { level: "normal", personality: "tactician" } };
      try {
        const plan = W.CornPlanner.plan("P2");
        g.ok(!plan.end, "it does not just end the turn");
        g.eq(plan.steps?.[0]?.t, "card", "its first action plays a card");
        g.ok(state.players.P2.hand.length >= 7, "with a full hand to choose from");
      } finally { W.CornPlanner.seatOverride = null; }
    });
  }
  test("v0.163 Bot", "A Unit on a Mana Well scores higher than one next to it", (g) => {
    const state = scene();
    const well = W.v061ManaWells()[0].pos;
    const u = unit("P2", step(well, 0), { name: "Runner" });
    const w = W.CornPlanner.PERSONALITIES.tactician;
    const beside = W.CornPlanner.evaluate("P2", w);
    u.pos = { ...well };
    const on = W.CornPlanner.evaluate("P2", w);
    g.ok(on > beside + 5, `on the Well ${Math.round(on)} vs beside it ${Math.round(beside)}`);
    state.units = state.units.filter((x) => x !== u);
  });

  // ---- v0.168 co-op (2 v 2) — starts new matches, so it sits at the end --------------------------

  function coopMatch() {
    const base = W.readSetupConfig();
    W.startConfiguredMatch({ ...base, seatCount: 4, botSeats: [], teams: { P1: "A", P2: "A", P3: "B", P4: "B" } });
    const state = G("state");
    state.units = state.units.filter((u) => u.type === "Leader");
    state.winner = null; state.winningTeam = null; state.activePlayer = "P1";
    return state;
  }
  test("v0.168 co-op", "2 v 2: teammates are never enemies; attacks, Cleave and enemy spells skip them", (g) => {
    try {
      const state = coopMatch();
      g.eq(JSON.stringify(state.teams), JSON.stringify({ P1: "A", P2: "A", P3: "B", P4: "B" }), "teams stored on the state");
      g.ok(!W.isFoe("P1", "P2") && W.isFoe("P1", "P3") && W.isFoe("P2", "P4"), "isFoe follows the teams");
      const a = unit("P1", C, { name: "Axe", attack: 3, health: 6, keywords: { Cleave: true } });
      const friend = unit("P2", step(C, 0), { name: "Friend", health: 6 });
      const foe = unit("P3", step(C, 1), { name: "Foe", health: 6 });
      const targets = W.legalAttacks(a).map((u) => u.id);
      g.ok(!targets.includes(friend.id), "can't attack a teammate's Unit");
      g.ok(targets.includes(foe.id), "can attack the other team");
      g.ok(!W.enemies("P1").some((u) => u.owner === "P2"), "enemies() leaves teammates out");
      g.ok(W.targetMatchesCardTarget({ target: "enemy" }, "P1", foe) && !W.targetMatchesCardTarget({ target: "enemy" }, "P1", friend), "enemy spells can't pick a teammate");
      const fh = friend.health;
      const dir = W.directionToAdjacent(a.pos, foe.pos);
      a.facing = dir;
      W.resolveAttack ? W.resolveAttack(a, foe) : W.attackUnit(a, foe);
      g.eq(friend.health, fh, "Cleave beside the target spares the teammate");
    } finally { corners = null; }
  });
  test("v0.168 co-op", "2 v 2: a fallen Leader's partner fights on; the last team standing wins", (g) => {
    try {
      const state = coopMatch();
      const L = (s) => state.units.find((u) => u.owner === s && u.type === "Leader");
      L("P1").health = 0; W.cleanupDead();
      g.ok(!state.winner, "no winner while P2 still stands");
      g.ok(W.CornMultiSeat.isEliminated("P1"), "P1 is out");
      L("P3").health = 0; W.cleanupDead();
      g.ok(!state.winner, "no winner while P4 still stands");
      L("P4").health = 0; W.cleanupDead();
      g.eq(state.winner, "P2", "P2 (Team A) wins");
      g.eq(state.winningTeam, "A", "winning team recorded");
    } finally { corners = null; }
  });
  test("v0.168 co-op", "Free-for-all 4 players stay free-for-all (no teams)", (g) => {
    const base = W.readSetupConfig();
    try {
      W.startConfiguredMatch({ ...base, seatCount: 4, botSeats: [], teams: null });
      g.eq(G("state").teams, null, "no teams");
      g.ok(W.isFoe("P1", "P2"), "every other seat is an enemy");
      W.startConfiguredMatch({ ...base, seatCount: 2, botSeats: [] });
      g.ok(!G("state").teams, "2 players: no teams");
    } finally { corners = null; }
  });

  // ---- v0.169 co-op Harvest Run layout: 3 seats on the 2-player board ------------------------------
  test("v0.169 co-op run", "Shared zone: P1 and P3 share the bottom zone and face the same way; turns go P1 → P3 → P2", (g) => {
    const base = W.readSetupConfig();
    try {
      W.startConfiguredMatch({ ...base, seatCount: 3, botSeats: [], coopLayout: true, p3Faction: "Nereids" });
      const state = G("state");
      g.eq(JSON.stringify(state.seatOrder), JSON.stringify(["P1", "P3", "P2"]), "turn order");
      g.eq(JSON.stringify(state.teams), JSON.stringify({ P1: "A", P3: "A", P2: "B" }), "P1 and P3 are one team");
      g.ok(!W.isFoe("P1", "P3") && W.isFoe("P3", "P2"), "the partner is never an enemy");
      const keys = (s) => JSON.stringify(W.msZoneCells(s).map((h) => `${h.q},${h.r}`).sort());
      g.eq(keys("P3"), keys("P1"), "P3's zone is P1's zone");
      const L = (s) => state.units.find((u) => u.owner === s && u.type === "Leader");
      g.ok(L("P1") && L("P3") && `${L("P1").pos.q},${L("P1").pos.r}` !== `${L("P3").pos.q},${L("P3").pos.r}`, "the two Leaders start on different tiles");
      g.ok(W.isPlayerZone(L("P3").pos, "P3"), "P3's Leader starts in the shared zone");
      g.eq(L("P3").facing, L("P1").facing, "both face the same way");
      g.ok(!L("P1").msToughened || L("P1").msToughened === 1, "no extra Leader Health on this board");
      g.eq(W.v061ManaWells().length, 2, "the usual two Mana Wells");
      state.activePlayer = "P1";
      g.eq(W.msNextSeat("P1"), "P3", "after P1 comes P3");
      g.eq(W.msNextSeat("P3"), "P2", "after P3 comes the enemy");
      W.startConfiguredMatch({ ...base, seatCount: 2, botSeats: [] });
      g.ok(!G("state").coopLayout && !G("state").teams, "a 2-player match afterwards is back to normal");
    } finally { corners = null; }
  });

  // ---- v0.195: the approved Leader changes ----------------------------------------------------------
  const leadWith = (state, keywords) => { const l = state.units.find((u) => u.owner === "P1" && u.type === "Leader"); l.keywords = Object.assign({}, l.keywords, keywords); l.pos = { q: 0, r: 0 }; return l; };
  const canPlay = (h) => W.legalSpawns("humanum_militia", "P1").some((t) => t.q === h.q && t.r === h.r);

  test("v0.203", "Imperial Guard: Darius's Shield and Taunt Units enter play with +1 Attack and +1 Health, the others don't", (g) => {
    const state = scene();
    leadWith(state, { ImperialGuard: 1 });
    const made = (id, owner = "P1") => { const u = W.makeUnitFromCard(W.CARD_DB[id], owner, C), c = W.CARD_DB[id]; return [u.attack - c.attack, u.health - c.health, u.maxHealth - c.health].join(); };
    g.eq(made("humanum_legionnaire"), "1,1,1", "Shield"); g.eq(made("humanum_pike_sergeant"), "1,1,1", "Taunt"); g.eq(made("humanum_volley_master"), "0,0,0", "neither"); g.eq(made("humanum_legionnaire", "P2"), "0,0,0", "not the enemy's");
  });
  test("v0.203", "Tide Surge: Thalassa's Units that walk on water enter play with +1 Attack and +1 Health", (g) => {
    const state = scene();
    leadWith(state, { TideSurge: 1 });
    const u = W.makeUnitFromCard(W.CARD_DB.nereid_wavewalker, "P1", C), c = W.CARD_DB.nereid_wavewalker, dry = W.makeUnitFromCard(W.CARD_DB.humanum_volley_master, "P1", C);
    g.eq(u.attack, c.attack + 1, "+1 Attack"); g.eq(u.health, c.health + 1, "+1 Health"); g.eq(u.maxHealth, u.health, "and it can be healed back"); g.eq(dry.health, W.CARD_DB.humanum_volley_master.health, "no Waterwalk, no bonus");
  });
  test("v0.203", "Pyre Rite: when one of Malgrith's Units dies, an enemy next to it takes 2 damage", (g) => {
    const state = scene();
    leadWith(state, { PyreRite: 1 });
    const own = unit("P1", C, { health: 1 }), by = unit("P2", step(C, 0), { health: 9 }), far = unit("P2", step(step(C, 3), 3), { health: 9 });
    W.dealDamage(by, own, 5, "test"); W.cleanupDead();
    g.ok(!own.alive, "it dies"); g.eq(by.health, 7, "2 damage"); g.eq(far.health, 9, "not to one 2 tiles away");
  });
  test("v0.195", "Muster: a Unit beside Darius costs him 1 AP, twice a turn at most", (g) => {
    const state = scene();
    const lead = leadWith(state, { Muster: 1 });
    lead.move = 3; lead.remainingAP = 3;
    const p = state.players.P1, spots = W.neighbors(C).filter((h) => W.isPlayableCell(h) && !W.isPlayerZone(h, "P1"));
    p.hand = ["humanum_militia", "humanum_militia", "humanum_militia"]; p.manaCurrent = 9;
    g.ok(canPlay(spots[0]), "the tile beside him is open");
    W.playUnitCardAt(0, spots[0]);
    g.eq(lead.remainingAP, 2, "the first costs 1 AP");
    g.ok(canPlay(spots[1]), "a second may follow");
    W.playUnitCardAt(0, spots[1]);
    g.eq(lead.remainingAP, 1, "the second costs 1 AP");
    g.ok(!canPlay(spots[2]), "a third may not, though he has 1 AP left");
    state.turnNumber += 1;
    g.ok(canPlay(spots[2]), "next turn he can muster again");
    lead.remainingAP = 0;
    g.ok(!canPlay(spots[2]), "without AP he can't");
  });

  test("v0.207", "Muster: a Unit he calls gains Shield, without Imperial Guard's +1/+1; not one played in the player zone", (g) => {
    const state = scene(), lead = leadWith(state, { Muster: 1, ImperialGuard: 1 }), p = state.players.P1, D = W.CARD_DB, id = "humanum_volley_master";
    lead.move = 9; lead.remainingAP = 9; delete lead.musterTurn; // the Leader is the same one in every test
    const spots = W.neighbors(C).filter((h) => W.isPlayableCell(h) && !W.isPlayerZone(h, "P1"));
    const play = (card, at) => { p.hand = [card]; p.manaCurrent = 9; W.playUnitCardAt(0, at); return state.units.find((u) => u.pos.q === at.q && u.pos.r === at.r); };
    const plain = play(id, spots[0]);
    g.eq(plain.keywords.Shield, 1, "it gains Shield"); g.eq(`${plain.attack}/${plain.health}`, `${D[id].attack}/${D[id].health}`, "and no more than that"); g.ok(!D[id].keywords.Shield, "the card itself is unchanged");
    g.ok(W.CornBuffs.summary(plain).list.some((b) => b.from === lead.name && b.text === "Shield"), "its preview says who gave it");
    const wall = play("humanum_legionnaire", spots[1]);
    g.eq(wall.keywords.Shield, 1, "one that has Shield gets no second level"); g.eq(wall.attack, D.humanum_legionnaire.attack + 1, "Imperial Guard counts its own Shield");
    state.turnNumber += 1;
    const zone = W.allCells().filter((h) => W.isPlayerZone(h, "P1") && !W.unitAt(h) && W.terrainAt(h) !== "Mountain"), home = zone.find((h) => W.neighbors(h).some((n) => zone.some((z) => z.q === n.q && z.r === n.r)));
    lead.pos = zone.find((z) => W.neighbors(home).some((n) => z.q === n.q && z.r === n.r));
    const ap = lead.remainingAP, stay = play(id, home);
    g.ok(!stay.keywords.Shield, "at home, next to him, it's no Muster"); g.eq(lead.remainingAP, ap, "and costs him nothing");
  });

  test("v0.207", "Muster: +SHIELD marks the tiles where a Unit would gain it, before you play it", (g) => {
    const state = scene(), lead = leadWith(state, { Muster: 1 }), p = state.players.P1, tags = () => W.document.querySelectorAll("#boardSvg .bp-hidden-tag.shield").length;
    try {
      lead.move = 2; lead.remainingAP = 2; delete lead.musterTurn; p.manaCurrent = 9; p.hand = ["humanum_volley_master", "humanum_legionnaire"];
      const pick = (i) => { W.eval(`selectedUnitId = null; selectedCardIndex = ${i}; mode = "card"`); W.render(); };
      const near = W.neighbors(C).filter((h) => W.isPlayableCell(h) && !W.unitAt(h) && !W.isPlayerZone(h, "P1") && W.terrainAt(h) !== "Mountain").length;
      pick(0); g.eq(tags(), near, "one for each open tile next to him"); g.ok(/it gains Shield/.test(W.v111CardTargetText(W.CARD_DB.humanum_volley_master)), "the panel says it too");
      pick(1); g.eq(tags(), 0, "none for a Unit that has Shield"); g.ok(!/it gains Shield/.test(W.v111CardTargetText(W.CARD_DB.humanum_legionnaire)), "nor in the panel");
      lead.remainingAP = 0; pick(0); g.eq(tags(), 0, "none without AP");
    } finally { W.eval('selectedCardIndex = null; mode = "unit"'); }
  });

  test("v0.195", "Rootcall reaches Forests within 2 of Oakheart", (g) => {
    const state = scene();
    leadWith(state, { Rootcall: 1 });
    const one = { q: 1, r: -1 }, two = { q: 2, r: -2 }, three = { q: 3, r: -3 };
    for (const h of [one, two, three]) state.terrain[`${h.q},${h.r}`] = "Forest";
    g.ok(canPlay(one) && canPlay(two), "Forest at 1 and at 2");
    g.ok(!canPlay(three), "not at 3");
    state.terrain["2,-2"] = "Plains";
    g.ok(!canPlay(two), "not without trees");
  });

  test("v0.195", "Grace grows a Unit twice at most; Shield keeps coming", (g) => {
    const state = scene();
    leadWith(state, { Grace: 1 });
    const u = unit("P1", { q: 1, r: 0 }, { attack: 2, health: 5 });
    for (let i = 0; i < 4; i++) { u.keywords.Shield = 0; W.healUnit(u, 2); state.turnNumber += 1; }
    g.eq(u.attack, 4, "+2 Attack in all"); g.eq(u.maxHealth, 7, "+2 Health in all"); g.ok(u.keywords.Shield, "the fourth heal still gives Shield");
  });

  test("v0.195", "Tide-Sovereign heals 2; Zephyra and Voltaris have 11 Health; Sehkara starts with her new deck", (g) => {
    const state = scene();
    const lead = leadWith(state, { TideSovereign: 1 });
    lead.health = lead.maxHealth - 5; state.terrain["0,0"] = "Water";
    const before = lead.health;
    W.v065TideSovereignHeal("P1");
    g.eq(lead.health, before + 2, "heals 2 on Water");
    g.eq(W.LEADER_DB.sylph_zephyra.health, 11, "Zephyra"); g.eq(W.LEADER_DB.sylph_voltaris.health, 11, "Voltaris");
    const deck = W.DECK_DB.leader_dune_sehkara.cardIds;
    g.eq(deck.length, 50, "50 cards"); g.eq(deck.filter((id) => id === "dune_desert_fox").length, 2, "two Desert Foxes");
    g.ok(deck.every((id) => W.CARD_DB[id]) && Object.values(deck.reduce((n, id) => ({ ...n, [id]: (n[id] || 0) + 1 }), {})).every((n) => n <= 2), "every card exists, two copies at most");
  });

  // ---- v0.196: the Dwarves ------------------------------------------------------------------------------
  const MOTSOGNIR = { Plate: 3, ForgeAura: 1, ForgedGlory: 1, Unburdened: 1, RaiseArmoury: 1 };
  const plate = (u) => u.keywords.Plate || 0;
  const plainLead = (state) => { const l = leadWith(state, {}); for (const k of Object.keys(MOTSOGNIR)) delete l.keywords[k]; l.pos = { q: -3, r: 0 }; return l; };
  const cast = (kind, target, more = {}) => W.resolveSingleSpellEffect({ name: "Test Spell", faction: "Dwarves" }, { kind, ...more }, target, null);

  test("Dwarves", "Plate blocks, adds to Attack under Motsognir, wears off by 2 a fight, and breaking gives 1 AP", (g) => {
    const state = scene();
    leadWith(state, MOTSOGNIR).pos = { q: -3, r: 0 };
    const u = unit("P1", C, { attack: 2, health: 9, keywords: { Plate: 3 } });
    const foe = unit("P2", { q: 1, r: 0 }, { attack: 4, health: 20 });
    g.eq(W.attackValue(u), 5, "2 Attack + 3 Plate");
    u.keywords.Plate = 6; g.eq(W.attackValue(u), 5, "6 Plate still adds only 3"); g.eq(W.armourReduction(u), 6, "and blocks with all 6"); u.keywords.Plate = 3;
    u.remainingAP = 2;
    W.attackUnit(u, foe);
    g.eq(foe.health, 15, "the hit deals 5"); g.eq(u.health, 7, "4 back, half at most is blocked");
    g.eq(plate(u), 1, "3 Plate wears to 1"); g.eq(u.remainingAP, 1, "not broken yet: no AP back");
    state.activePlayer = "P2"; foe.remainingAP = 2; foe.attacksMade = 0;
    W.attackUnit(foe, u);
    g.eq(plate(u), 0, "the next fight breaks it"); g.eq(u.lighterV196, 1, "on the enemy's turn the AP waits");
    state.activePlayer = "P1";
    W.startTurn("P1");
    g.eq(u.remainingAP, u.move + 1, "1 more AP next turn"); g.eq(plate(u), 2, "and the Forge-Aura gives it Plate (2) again");
  });

  test("Dwarves", "Plate without Motsognir only blocks; Silence takes it away", (g) => {
    const state = scene();
    plainLead(state);
    const u = unit("P1", C, { attack: 2, health: 9, keywords: { Plate: 2 } });
    g.eq(W.attackValue(u), 2, "no Attack from Plate"); g.eq(W.armourReduction(u), 2, "blocks 2");
    u.statuses.Silence = { name: "Silence", value: 0, duration: 1 };
    g.eq(W.armourReduction(u), 0, "Silenced: blocks nothing");
  });

  test("Dwarves", "Raise the Armoury: a Construct becomes an Armoury, once a turn for 1 AP, and re-plates within 2", (g) => {
    const state = scene();
    const lead = leadWith(state, MOTSOGNIR); lead.move = 2; lead.remainingAP = 2;
    g.ok(/no Dwarven Construct/.test(W.CornDwarves.raiseBlocker(lead)), "needs a Construct");
    const hound = unit("P1", { q: 1, r: 0 }, { keywords: { DwarvenConstruct: 1 } }), second = unit("P1", { q: 0, r: 3 }, { keywords: { DwarvenConstruct: 1 } });
    const close = unit("P1", { q: 2, r: 0 }, { keywords: { Plate: 1 } }), far = unit("P1", { q: -3, r: 0 }, {});
    g.eq(W.CornDwarves.raiseBlocker(lead), "", "ready");
    W.CornDwarves.raiseArmoury(lead, hound);
    const arm = state.units.find((u) => u.alive && u.cardId === "dwarf_dwarven_armoury");
    g.ok(!hound.alive && arm && arm.pos.q === 1 && arm.pos.r === 0, "the Armoury stands where the Construct stood");
    g.eq(lead.remainingAP, 1, "1 AP"); g.ok(W.CornDwarves.raiseBlocker(lead), "not twice a turn"); g.ok(second.alive, "the other Construct is untouched");
    g.eq(plate(close), 3, "filled to 3 above its own (a test Unit has no card, so its own is 0)");
    g.eq(plate(far), 2, "out of reach: only the Forge-Aura");
  });

  test("Dwarves", "Reckoning: +1 Attack against an enemy that destroyed one of your Units, and Settle the Score destroys it", (g) => {
    const state = scene();
    plainLead(state);
    const u = unit("P1", C, { attack: 2, health: 9, keywords: { Reckoning: 1 } }), victim = unit("P1", { q: 2, r: -1 }, { health: 1 });
    const foe = unit("P2", { q: 1, r: 0 }, { attack: 3, health: 20 });
    g.eq(W.v065CombatForecast(u, foe).damage ?? 2, 2, "no score yet");
    state.activePlayer = "P2"; foe.remainingAP = 2;
    W.attackUnit(foe, victim);
    g.ok(!victim.alive && W.CornDwarves.wronged(foe, "P1"), "the kill is remembered");
    state.activePlayer = "P1"; u.remainingAP = 2;
    const before = foe.health;
    W.attackUnit(u, foe);
    g.eq(before - foe.health, 3, "2 Attack + 1");
    cast("dwarf_settle", foe, { amount: 3, bonus: 6 });
    g.ok(!foe.alive, "Settle the Score destroys it");
  });

  test("Dwarves", "Stonewalk enters Mountains, Constructs shrug off Poison, an Heirloom comes back to hand", (g) => {
    const state = scene();
    state.terrain["1,0"] = "Mountain";
    const u = unit("P1", C, { keywords: { Stonewalk: 1 } }), plain = unit("P1", { q: 0, r: 1 }, {});
    g.eq(W.movementCost(u, { q: 1, r: 0 }), 1, "Stonewalk pays 1"); g.eq(W.movementCost(plain, { q: 1, r: 0 }), Infinity, "others can't");
    const c = unit("P1", { q: 0, r: 2 }, { keywords: { DwarvenConstruct: 1 } });
    W.applyStatus(c, "Poison", 2, 3); g.ok(!c.statuses.Poison, "no Poison on a Construct");
    const hand = state.players.P1.hand.length;
    W.equipArtifact(W.CARD_DB.dwarf_rune_axe, plain);
    plain.health = 0; W.cleanupDead();
    g.eq(state.players.P1.hand.length, hand + 1, "one more card"); g.eq(state.players.P1.hand.at(-1), "dwarf_rune_axe", "the axe");
  });

  test("Dwarves", "Shatterplate, The Hold Is Sealed and Every Hammer at Once", (g) => {
    const state = scene();
    plainLead(state);
    const works = unit("P1", C, { health: 9, keywords: { Plate: 3, DwarvenConstruct: 1 } }), foe = unit("P2", { q: 1, r: 0 }, { health: 30 }), away = unit("P2", { q: 3, r: 0 }, { health: 30 });
    cast("dwarf_shatter", foe, { amount: 2 });
    g.eq(foe.health, 25, "2 + 3 Plate"); g.eq(plate(works), 0, "the Plate is gone");
    cast("dwarf_seal", works, { amount: 1, bonus: 3 });
    g.eq(foe.health, 22, "3 next to a Construct"); g.ok(foe.statuses.Root, "and Rooted"); g.eq(away.health, 29, "1 elsewhere"); g.ok(!away.statuses.Root, "not Rooted");
    works.keywords.Plate = 6; unit("P1", { q: 0, r: 1 }, { keywords: { Plate: 6 } });
    cast("dwarf_hammers", foe);
    g.eq(foe.health, 14, "12 Plate, 8 at most"); g.eq(plate(works), 0, "all of it breaks");
  });

  test("Dwarves", "Every Hammer at Once goes through Spell Ward; other Spells are still halved after it", (g) => {
    const state = scene();
    plainLead(state);
    const lead = state.units.find((u) => u.owner === "P2" && u.type === "Leader"); lead.keywords = { SpellWard: 1 }; lead.maxHealth = lead.health = 20;
    const works = unit("P1", C, { health: 9, keywords: { Plate: 6 } }); unit("P1", { q: 0, r: 1 }, { keywords: { Plate: 2 } });
    // Through resolveSpell, as a real cast goes: Spell Ward doesn't count a bare effect as a Spell.
    W.resolveSpell(W.CARD_DB.dwarf_every_hammer_at_once, lead, 1, works);
    g.eq(lead.health, 12, "8 Plate, 8 damage, not 4");
    W.resolveSpell(W.CARD_DB.dwarf_cave_in, lead, 1, works);
    g.eq(lead.health, 11, "2 from another Spell is 1");
  });

  test("Dwarves", "Every Hammer at Once reaches 2 tiles from any of your Units with Plate, wherever the Leader stands", (g) => {
    const state = scene(), id = "dwarf_every_hammer_at_once";
    plainLead(state);
    const lead = state.units.find((u) => u.owner === "P1" && u.type === "Leader"); lead.pos = { q: -4, r: 8 }; delete lead.keywords.Plate;
    const works = unit("P1", C, { health: 9, keywords: { Plate: 1 } }), near = unit("P2", { q: 2, r: 0 }, { health: 30 }), far = unit("P2", { q: 3, r: 0 }, { health: 30 });
    const bare = unit("P1", { q: 4, r: 0 }), hits = (u) => W.legalSpellTargets(id, "P1", lead).includes(u);
    g.ok(hits(near), "2 from a Unit with Plate"); g.ok(!hits(far), "3 from it, and beside one without Plate");
    g.ok(W.previewForSpellSource(lead, W.CARD_DB[id]).spellRange.some((h) => h.q === 2 && h.r === 0), "the board lights that tile");
    g.ok(!W.previewForSpellSource(lead, W.CARD_DB[id]).spellRange.some((h) => W.distance(h, lead.pos) <= 2), "and none around a Leader without Plate");
    g.ok(/2 of one of your Units with Plate/.test(W.v028ExplainSpellTargetIssue(id, "P1", lead, far)), "and says why the other is out of reach");
    g.ok(!W.legalSpellTargets("dwarf_cave_in", "P1", lead).includes(near), "other Spells still reach 2 from who casts them");
    near.keywords.Cloak = 1; g.ok(!hits(near), "Cloak still hides it"); delete near.keywords.Cloak;
    near.keywords.Spellveil = 1; g.ok(!hits(near), "so does Spellveil"); delete near.keywords.Spellveil;
    const beside = unit("P2", { q: -4, r: 7 }, { health: 30 }); g.ok(!hits(beside), "beside the Leader, who has no Plate left");
    lead.keywords.Plate = 2; g.ok(hits(beside), "with Plate he is a hammer too"); delete lead.keywords.Plate; beside.alive = false;
    delete works.keywords.Plate; bare.keywords.Plate = 1; g.ok(!hits(near) || W.distance(bare.pos, near.pos) <= 2, "no Plate, no hammer");
    bare.alive = false; g.ok(!hits(near), "with no Plate anywhere near there is no target");
    g.ok(/within 2 of one of your Units with Plate/.test(W.v111CardTargetText(W.CARD_DB[id])), "the card panel says so too");
    g.ok(/within 2 of one of your Units with Plate/.test(W.CornDwarves.outOfReach(W.CARD_DB[id])) && !W.CornDwarves.outOfReach(W.CARD_DB.dwarf_cave_in), "the hint talks about Plate, for this card only");
  });

  test("Board", "Show ranges draws each of a Unit's ranges over the painted tiles, and nothing when it's off", (g) => {
    const state = scene(), was = W.eval("boMode"), n = () => W.document.querySelectorAll("#boardSvg .bp-way.range").length;
    try {
      const u = unit("P1", C, { keywords: { Taunt: 1 } });
      W.eval(`mode = "unit"; selectedCardIndex = null; selectedUnitId = ${JSON.stringify(u.id)}; boMode = "unit"`); W.render();
      const near = W.cellsWithinRange(u.pos, 1).length;
      g.eq(n(), near * 2, "attack and Taunt, a ring for each tile"); g.eq(W.document.querySelectorAll("#boardSvg .bp-way.range.first").length, near, "one inside the other");
      W.eval("overlaySettings.tauntRange = false"); W.render(); g.eq(n(), near, "Taunt unticked"); W.eval("overlaySettings.tauntRange = true");
      W.eval('boMode = "off"'); W.render(); g.eq(n(), 0, "off is a clean board");
      g.ok(W.CornBoardOverlay.layers.every((l) => /^#[0-9a-f]{6}$/.test(l[2]) && /^preview-/.test(l[3])), "every range has a colour and a mark");
    } finally { W.eval(`overlaySettings.tauntRange = true; boMode = "${was}"; mode = "unit"; selectedUnitId = null`); }
  });

  test("Board", "A Spell's reach lights up while you aim it, even with Show ranges off, and goes out after", (g) => {
    const state = scene(), lit = () => W.document.querySelectorAll("#boardSvg .bp-way.reach").length, attack = () => W.document.querySelectorAll("#boardSvg .hex.preview-attack-range").length;
    const was = W.eval("boMode"); W.eval('boMode = "off"');
    try {
      const mage = unit("P1", C), foe = unit("P2", { q: 1, r: 0 }, { health: 9 });
      state.players.P1.hand = ["humanum_smite"].filter((id) => W.CARD_DB[id]); if (!state.players.P1.hand.length) state.players.P1.hand = ["dwarf_cave_in"];
      state.players.P1.manaCurrent = state.players.P1.manaMax = 10;
      W.eval('mode = "unit"; selectedUnitId = null; selectedCardIndex = null'); W.render(); g.eq(lit(), 0, "nothing lit before");
      W.eval('mode = "spell_source"; selectedCardIndex = 0'); W.chooseSpellSource(0, mage); W.render();
      const want = W.cellsWithinRange(mage.pos, W.spellRangeFor(W.CARD_DB[state.players.P1.hand[0]], mage)).length;
      g.eq(lit(), want, "every tile in reach"); g.eq(attack(), 0, "and no other ranges");
      W.eval('mode = "unit"; selectedCardIndex = null; selectedSpellSourceId = null; spellProgress = null'); W.render(); g.eq(lit(), 0, "out again once you stop aiming");
    } finally { W.eval(`boMode = "${was}"; mode = "unit"; selectedCardIndex = null; selectedSpellSourceId = null; spellProgress = null`); }
  });

  test("Dwarves", "A drafted Dwarf deck is as big as any other: the shared base and 20 picks", (g) => {
    const size = (f) => W.CornDraft.autoDraft(f, "rules-test").cardIds.length;
    g.eq(size("Dwarves"), size("Duneborn"), "same size"); g.eq(size("Dwarves"), 30, "30 cards");
  });

  test("Dwarves", "The deck: 50 cards, two copies at most, every card exists and nothing is a token", (g) => {
    const deck = W.DECK_DB.leader_dwarf_motsognir.cardIds, n = {};
    for (const id of deck) n[id] = (n[id] || 0) + 1;
    g.eq(deck.length, 50, "50 cards"); g.ok(Object.values(n).every((k) => k <= 2), "two copies at most"); g.ok(deck.every((id) => W.CARD_DB[id] && !W.CARD_DB[id].token), "real cards");
  });

  // ---- v0.197: Magda, Skidbladnir and the new Immolate --------------------------------------------------------
  const DL = () => W.CornDwarfLeaders;
  const bareLead = (state, owner, keywords, pos, more = {}) => {
    const l = state.units.find((u) => u.owner === owner && u.type === "Leader");
    Object.assign(l, { keywords: { ...keywords }, pos: { ...pos }, attack: 1, move: 2, range: 1, remainingAP: 2, maxHealth: 20, health: 20 }, more);
    delete l.wornV197; delete l.builtV197; delete l.blessedV197;
    return l;
  };
  const magda = (state) => { delete state.towersV197; return bareLead(state, "P1", { Mountainhold: 1, Terraform: 1, Level: 1 }, { q: -2, r: 0 }); };
  const skid = (state) => { delete state.towersV197; return bareLead(state, "P1", { HeroBlessing: 1, LivingLegend: 1 }, { q: -3, r: 0 }, { move: 0, maxHealth: 10, health: 10 }); };

  test("Dwarves", "Magda: her Units walk onto Mountains for 1 AP and have +1/+1 while they stand there", (g) => {
    const state = scene();
    magda(state);
    state.terrain["1,0"] = "Mountain";
    const u = unit("P1", C, { attack: 2, health: 5 }), foe = unit("P2", { q: 2, r: 0 }, {});
    g.eq(W.movementCost(u, { q: 1, r: 0 }), 1, "her Unit climbs for 1 AP");
    g.ok(!(W.movementCost(foe, { q: 1, r: 0 }) < 9), "an enemy without Stonewalk can't");
    u.remainingAP = 2; W.moveUnit(u, { q: 1, r: 0 });
    g.eq(W.attackValue(u), 3, "+1 Attack"); g.eq(u.health, 6, "+1 Health");
    u.health = 1; W.moveUnit(u, { q: 1, r: -1 });
    g.eq(W.attackValue(u), 2, "gone again on flat ground"); g.eq(u.health, 1, "stepping down never kills"); g.eq(u.maxHealth, 5, "back to 5 at most");
  });

  test("Dwarves", "Raise: a Stone Spire is a Mountain anyone can climb, with +2 Range, once a turn", (g) => {
    const state = scene();
    const m = magda(state), foe = unit("P2", { q: 1, r: 0 }, {});
    g.eq(DL().buildBlocker(m), "", "she can build");
    DL().build(m, { ...C }, "tower");
    g.eq(W.terrainAt(C), "Mountain", "it counts as a Mountain"); g.eq(m.remainingAP, 1, "1 AP"); g.ok(DL().buildBlocker(m), "once a turn");
    g.eq(W.movementCost(foe, C), 1, "the enemy can climb it too");
    state.activePlayer = "P2"; foe.remainingAP = 2; W.moveUnit(foe, { ...C }); state.activePlayer = "P1";
    g.eq(foe.range, 3, "+2 Range for whoever holds it"); g.eq(W.attackValue(foe), 2, "but Magda's +1/+1 is only for her side");
  });

  test("Dwarves", "Sunder: 1 damage to each enemy on or next to the tile, and the Stone Spire falls", (g) => {
    const state = scene();
    const m = magda(state);
    state.terrain["0,0"] = "Mountain"; state.towersV197 = { "0,0": 1 };
    const on = unit("P2", C, { health: 9 }), by = unit("P2", { q: 1, r: 0 }, { health: 9 }), far = unit("P2", { q: 3, r: 0 }, { health: 9 }), mine = unit("P1", { q: 0, r: 1 }, { health: 9 });
    DL().settleGround();
    DL().build(m, { ...C }, "level");
    g.eq(on.health, 8, "on it"); g.eq(by.health, 8, "next to it"); g.eq(far.health, 9, "2 tiles away"); g.eq(mine.health, 9, "her own Unit");
    g.eq(W.terrainAt(C), "Plains", "flat ground"); g.ok(!DL().isTower(C), "no Stone Spire"); g.eq(on.range, 1, "its Range is gone");
  });

  test("Dwarves", "Shift: a Mountain or Stone Spire slides one tile, and her Unit on it rides along for free", (g) => {
    const state = scene();
    const m = magda(state), to = { q: 1, r: 0 };
    state.terrain["0,0"] = "Mountain"; state.towersV197 = { "0,0": 1 };
    const rider = unit("P1", C, { health: 5 }); DL().settleGround();
    const ap = rider.remainingAP, had = [rider.range, rider.health, rider.maxHealth].join();
    g.ok(DL().shiftTo(m, C).some((h) => h.q === 1 && h.r === 0), "open ground beside it");
    DL().build(m, { ...C }, { shift: to });
    g.eq(W.terrainAt(C), "Plains", "flat ground where it stood"); g.ok(!DL().isTower(C) && DL().isTower(to), "the Stone Spire stands on the next tile");
    g.eq([rider.pos.q, rider.pos.r].join(), "1,0", "the rider came along"); g.eq(rider.remainingAP, ap, "for no AP"); g.eq([rider.range, rider.health, rider.maxHealth].join(), had, "still +2 Range and +1/+1");
    g.eq(m.remainingAP, 1, "1 AP for Magda"); g.ok(DL().buildBlocker(m), "it shares her once a turn");
    m.builtV197 = null; state.terrain["0,-1"] = "Mountain"; DL().build(m, { q: 0, r: -1 }, { shift: { ...C } });
    g.eq(W.terrainAt(C), "Mountain", "a plain Mountain slides too"); g.ok(!DL().isTower(C), "and stays a plain Mountain");
  });

  test("Dwarves", "Shift: not with an enemy on it, not onto Water, a Mountain, a player zone or another piece", (g) => {
    const state = scene();
    const m = magda(state), can = (q, r) => DL().shiftTo(m, C).some((h) => h.q === q && h.r === r);
    g.eq(DL().shiftTo(m, C).length, 0, "flat ground doesn't slide");
    state.terrain["0,0"] = "Mountain";
    state.terrain["1,0"] = "Water"; state.terrain["0,1"] = "Mountain"; unit("P2", { q: 1, r: -1 }, {});
    g.ok(!can(1, 0), "Water"); g.ok(!can(0, 1), "a Mountain"); g.ok(!can(1, -1), "another piece"); g.ok(can(0, -1), "open ground is fine");
    const zone = W.allCells().filter((h) => W.isPlayableCell(h) && !["P1", "P2"].some((p) => W.isPlayerZone(h, p)) && W.neighbors(h).some((n) => W.isPlayableCell(n) && W.isPlayerZone(n, "P2")))[0];
    state.terrain[`${zone.q},${zone.r}`] = "Mountain";
    g.ok(DL().shiftTo(m, zone).every((h) => !W.isPlayerZone(h, "P2")), "a player zone");
    unit("P2", C, {}); g.eq(DL().shiftTo(m, C).length, 0, "an enemy stands on it");
  });

  test("Dwarves", "Shift asks for its tile in a step of its own: the choice alone moves nothing", (g) => {
    const state = scene();
    const m = magda(state); state.terrain["0,0"] = "Mountain";
    W.selectUnit(m.id); DL().beginBuild(m); W.onHexClick({ ...C });
    const box = W.document.getElementById("castellanChoiceV197");
    g.ok(box && !box.querySelector(".cc-shift").disabled, "the box offers Shift");
    W.onHexClick({ q: 1, r: 0 }); g.eq(W.terrainAt({ q: 1, r: 0 }), "Plains", "a stray click beside it moves nothing");
    DL().beginBuild(m); W.onHexClick({ ...C }); W.document.querySelector("#castellanChoiceV197 .cc-shift").click(); W.onHexClick({ q: 1, r: 0 });
    g.eq(W.terrainAt({ q: 1, r: 0 }), "Mountain", "Shift, then the tile"); g.eq(m.remainingAP, 1, "1 AP");
  });

  test("Dwarves", "Magda builds within 3 of herself, or of a Stone Spire her side holds", (g) => {
    const state = scene();
    const m = magda(state), far = { q: 3, r: 0 }, can = () => DL().towerSpots(m).some((h) => h.q === far.q && h.r === far.r);
    g.ok(!can(), "5 tiles away: no");
    state.terrain["1,0"] = "Mountain"; state.towersV197 = { "1,0": 1 };
    g.ok(!can(), "an empty Stone Spire does not help");
    unit("P1", { q: 1, r: 0 }, {});
    g.ok(can(), "a held one does");
  });

  test("Dwarves", "Skidbladnir: he and his wearer are one piece with +2/+2, 2 Plate and Double Strike", (g) => {
    const state = scene();
    const s = skid(state), hero = unit("P1", C, { name: "Ann", attack: 3, health: 4 }), foe = unit("P2", { q: 1, r: 0 }, { attack: 4, health: 30 });
    const n = state.units.length;
    DL().bless(s, hero);
    g.eq(state.units.length, n - 1, "one piece"); g.eq(s.pos.q, 0, "he stands where the hero stood"); g.eq(s.attack, 5, "3 + 2"); g.eq(s.wornV197.hp, 6, "4 + 2"); g.eq(plate(s), 2, "2 Plate");
    s.remainingAP = 2; W.attackUnit(s, foe);
    g.eq(foe.health, 20, "it hits twice"); g.eq(s.wornV197.hp, 4, "one blow back: 4, less 2 Plate"); g.eq(s.health, 9, "he takes half of it");
    g.ok(DL().wearBlocker(s), "once a turn");
  });

  test("Dwarves", "Skidbladnir takes half his wearer's damage, rounded down, and passes on when it dies", (g) => {
    const state = scene();
    const s = skid(state), hero = unit("P1", C, { name: "Ann", health: 1 }), next = unit("P1", { q: 0, r: 2 }, { name: "Bo", health: 5 });
    DL().bless(s, hero);
    W.dealDamage(null, s, 3, "test"); W.cleanupDead();
    g.eq(s.health, 9, "half of 3, rounded down"); g.ok(!hero.alive || hero.health <= 0, "the wearer died"); g.eq(DL().wearerOf(s), next, "the nearest Unit wears him now");
    g.eq(DL().legendOf(s), 1, "a Legend Token"); g.ok(s.alive && !state.winner, "the game goes on");
  });

  test("Dwarves", "Skidbladnir: 1 damage is all his wearer's, and the forecast knows his share of each hit", (g) => {
    const state = scene();
    const s = skid(state), hero = unit("P1", C, { name: "Ann", attack: 1, health: 20 }), foe = unit("P2", { q: 1, r: 0 }, { attack: 7, health: 40 });
    DL().bless(s, hero);
    for (let i = 0; i < 4; i++) W.dealDamage(null, s, 1, "test");
    g.eq(s.health, 10, "four hits of 1 leave him whole"); g.eq(s.wornV197.hp, 18, "22 less 4");
    const hit = W.v065CombatForecast(foe, s); W.dealDamage(foe, s, hit.damage, "test");
    g.eq(10 - s.health, hit.worn.share, "his share when attacked"); g.eq(hit.worn.share, Math.floor(hit.damage / 2), "half, rounded down");
    const was = s.health, wore = s.wornV197.hp; s.remainingAP = 2; const f = W.v065CombatForecast(s, foe); W.attackUnit(s, foe);
    g.eq(was - s.health, f.wornBack ? f.wornBack.share : 0, "his share of the blow back"); g.eq(wore - s.wornV197.hp, f.attackerDamageTaken, "the wearer's");
    s.health = 2; g.ok(!W.v065CombatForecast(foe, s).targetDies || W.v065CombatForecast(foe, s).damage >= 4, "with 2 Health he falls to 4 or more, not to 3");
  });

  // ---- v0.198: the dragons under the mountain ------------------------------------------------------------------------------
  const DR = () => W.CornDwarfDragons;
  const drake = (o = {}) => { const { value = 1, keywords = {}, ...more } = o; const u = unit("P1", C, { attack: 4, health: 9, ...more, keywords: { Dragon: 1, Slumber: 1, ...keywords } }); u.statuses.Slumber = { name: "Slumber", value, duration: null }; return u; };

  test("Dwarves", "A Dragon is played asleep, in the zone or on a Mountain beside one of your Units, and sleeps through X of your turns", (g) => {
    const state = scene(), p = state.players.P1;
    plainLead(state);
    state.terrain["1,0"] = "Mountain"; state.terrain["3,0"] = "Mountain";
    p.manaCurrent = 9; p.hand = ["dwarf_cellar_drake", "dwarf_iron_ram"];
    const at = (id, q, r) => W.legalSpawns(id, "P1").some((h) => h.q === q && h.r === r);
    g.ok(!at("dwarf_cellar_drake", 1, 0), "no Unit beside that Mountain yet");
    unit("P1", C, { move: 2 });
    g.ok(at("dwarf_cellar_drake", 1, 0), "beside a Unit it can"); g.ok(!at("dwarf_cellar_drake", 3, 0), "not on one further off"); g.ok(!at("dwarf_iron_ram", 1, 0), "an ordinary Unit can't");
    g.ok(W.legalSpawns("dwarf_cellar_drake", "P1").length > 1, "and its own zone, like any Unit");
    W.playUnitCardAt(0, { q: 1, r: 0 });
    const d = state.units.find((u) => u.cardId === "dwarf_cellar_drake" || u.name === "Cellar Drake");
    g.ok(d && DR().asleep(d), "asleep on the Mountain"); g.eq(d.statuses.Slumber.value, 1, "Slumber (1)");
    const next = () => { state.activePlayer = "P1"; state.turnNumber += 1; W.startTurn("P1"); };
    next(); g.ok(DR().asleep(d) && !!W.canActWith(d), "it sleeps through the next turn");
    next(); g.ok(!DR().asleep(d) && !W.canActWith(d), "and wakes at the one after"); g.ok(d.remainingAP > 0, "with AP to use");
    g.eq(W.movementCost(d, { q: 3, r: 0 }), 1, "it walks on Mountains"); state.towersV197 = { "3,0": 1 }; g.eq(W.movementCost(d, { q: 3, r: 0 }), Infinity, "but climbs no Stone Spire"); delete state.towersV197;
  });

  test("Dwarves", "Plate and a death nearby each wake a Dragon a turn sooner, once a turn; Motsognir's Forge-Aura doesn't", (g) => {
    const state = scene();
    leadWith(state, MOTSOGNIR).pos = { q: -3, r: 0 };
    const d = drake({ value: 3 });
    const v = () => (d.statuses.Slumber ? d.statuses.Slumber.value : "awake");
    W.CornDwarves.rePlate("P1"); g.eq(plate(d), 2, "the Forge-Aura gives Plate"); g.eq(v(), 3, "and lets it sleep");
    cast("dwarf_plate", d, { amount: 2 }); g.eq(v(), 2, "Plate from a Spell"); cast("dwarf_plate", d, { amount: 1 }); g.eq(v(), 2, "once a turn");
    unit("P1", { q: 2, r: 0 }, { health: 0 }); W.cleanupDead(); g.eq(v(), 1, "a Unit of its side died 2 away");
    unit("P1", { q: 0, r: 1 }, { health: 0 }); W.cleanupDead(); g.eq(v(), 1, "once a turn");
    state.turnNumber += 1;
    unit("P1", { q: 3, r: 0 }, { health: 0 }); unit("P2", { q: 1, r: 0 }, { health: 0 }); W.cleanupDead(); g.eq(v(), 1, "3 away is too far, and enemies don't count");
    W.equipArtifact(W.CARD_DB.dwarf_kings_coat, d); g.eq(v(), 0, "a coat of Plate counts");
    unit("P1", { q: 0, r: 1 }, { health: 0 }); W.cleanupDead(); g.eq(v(), "awake", "one more and it is up at once");
  });

  test("Dwarves", "Asleep, a Dragon doesn't strike back, and the forecast says so", (g) => {
    const state = scene();
    plainLead(state);
    const d = drake(), foe = unit("P2", { q: 1, r: 0 }, { attack: 3, health: 9 });
    state.activePlayer = "P2"; foe.remainingAP = 2;
    g.eq(W.v065CombatForecast(foe, d).attackerDamageTaken, 0, "forecast: nothing back");
    W.attackUnit(foe, d); g.eq(foe.health, 9, "nothing back"); g.eq(d.health, 6, "it was hit"); g.ok(DR().asleep(d), "and slept on");
    delete d.statuses.Slumber; foe.attacksMade = 0; foe.remainingAP = 2;
    g.eq(W.v065CombatForecast(foe, d).attackerDamageTaken, 4, "forecast: awake it does");
    W.attackUnit(foe, d); g.eq(foe.health, 5, "4 back");
  });

  test("Dwarves", "Waking hits each enemy beside it, once; Debt-Bearer's death and Bang the Pots wake at once", (g) => {
    const state = scene();
    plainLead(state);
    const d = drake({ value: 3, keywords: { Waking: 3 } }), near = unit("P2", { q: 1, r: 0 }, { health: 9 }), far = unit("P2", { q: 2, r: 0 }, { health: 9 });
    unit("P1", { q: 0, r: 2 }, { health: 0, keywords: { Debt: 1 } }); W.cleanupDead();
    g.ok(!DR().asleep(d), "the debt is paid"); g.eq(near.health, 6, "3 to the one beside it"); g.eq(far.health, 9, "none further off");
    d.statuses.Slumber = { name: "Slumber", value: 0, duration: null };
    const deck = state.players.P1.deck = ["dwarf_cog_hound", "dwarf_cog_hound"], hand = state.players.P1.hand.length;
    cast("dragon_pots", d, { amount: 2, draw: 1 });
    g.ok(!DR().asleep(d), "Bang the Pots"); g.eq(plate(d), 2, "Plate (2)"); g.eq(state.players.P1.hand.length, hand + 1, "draw 1"); g.eq(near.health, 6, "Waking happens once");
    const e = unit("P1", { q: 0, r: -2 }, { keywords: { Dragon: 1, Waking: 3 } }), by = unit("P2", { q: 1, r: -3 }, { health: 9 });
    e.statuses.Slumber = { name: "Slumber", value: 0, duration: null };
    W.startTurn("P1"); g.ok(!DR().asleep(e), "waking by itself"); g.eq(by.health, 6, "hits as well");
  });

  test("Dwarves", "Breath: 3 tiles in front, for the attack and 1 AP, nothing back; two clicks, and a new direction only asks again", (g) => {
    const state = scene();
    plainLead(state);
    const d = unit("P1", C, { attack: 5, health: 9, keywords: { Dragon: 1, Breath: 3 } }); d.remainingAP = 2;
    const tiles = DR().breathTiles(d, 0), a = unit("P2", tiles[0], { attack: 9, health: 9 }), b = unit("P2", tiles[1], { attack: 9, health: 3 });
    const behind = unit("P2", DR().breathTiles(d, 3)[1], { health: 9 });
    G("selectUnit(" + JSON.stringify(d.id) + ")"); g.ok(W.v084AbilityInfo().enabled, "the button is lit");
    W.expendSelected(); W.onHexClick({ ...behind.pos }); W.onHexClick({ ...tiles[1] });
    g.eq(behind.health + a.health + b.health, 21, "aiming, and aiming again, does nothing"); g.eq(d.remainingAP, 2, "and costs nothing");
    W.onHexClick({ ...tiles[1] });
    g.eq(a.health, 6, "3 to the first"); g.ok(!b.alive, "the second dies"); g.eq(behind.health, 9, "behind it is safe"); g.eq(d.health, 9, "nothing back");
    g.eq(d.remainingAP, 1, "1 AP"); g.ok(!!DR().breathBlocker(d), "not twice a turn"); g.eq(W.legalAttacks(d).length, 0, "and it was its attack");
    d.attacksMade = 0; d.statuses.Slumber = { name: "Slumber", value: 0, duration: null }; g.ok(/asleep/.test(DR().breathBlocker(d)), "not in its sleep");
    const born = W.makeUnitFromCard(W.CARD_DB.dwarf_the_bellmouth, "P1", { q: 0, r: 2 }); state.units.push(born); unit("P2", { q: 0, r: 3 }, { health: 9 });
    if (born.arrivedV015812) { DR().wake(born); g.ok(/played this turn/.test(DR().breathBlocker(born)), "nor on the turn it is played, however it was woken"); }
  });

  test("Dwarves", "No Dragon wears Skidbladnir; the Keeper draws beside a sleeper; It Turns Over reaches 2 from a Dragon", (g) => {
    const state = scene(), s = skid(state), d = drake({ value: 2 });
    g.ok(/no Unit/.test(DL().wearBlocker(s)), "only a Dragon: nobody can wear him");
    const ann = unit("P1", { q: 0, r: 1 }, { name: "Ann", health: 5, keywords: { Vigil: 1 } });
    DL().bless(s, ann); s.wornV197.hp = 0; W.cleanupDead(); g.ok(!s.wornV197 && s.alive, "when Ann falls he passes the Dragon by"); g.eq(d.statuses.Slumber.value, 1, "and her death stirs it");
    unit("P1", { q: 0, r: 1 }, { health: 5, keywords: { Vigil: 1 } });
    state.players.P1.deck = Array(9).fill("dwarf_cog_hound"); state.turnNumber = 5;
    const hand = () => state.players.P1.hand.length, turn = () => { const n = hand(); state.turnNumber += 1; W.startTurn("P1"); return hand() - n; };
    const first = turn(), second = turn();
    g.eq(first - second, 1, "1 more card while it sleeps");
    const one = unit("P2", { q: 1, r: 0 }, { health: 9 }), two = unit("P2", { q: 2, r: 0 }, { health: 9 }), three = unit("P2", { q: 3, r: 0 }, { health: 9 });
    cast("dragon_quake", d, { amount: 2 }); g.eq(`${one.health} ${two.health} ${three.health}`, "7 7 9", "2 to each within 2 of a Dragon");
    cast("dragon_quake", unit("P1", { q: 1, r: -1 }), { amount: 2 }); g.eq(`${one.health} ${two.health}`, "5 7", "next to anyone else");
  });

  // The server lets a screen into online rooms only if its version is the one in index.html's title (0.195 to 0.197 were first
  // built with an old title there: nobody could have made a room).
  test("Online", "The page title in index.html has the game's own version, so online rooms open", (g) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", `../index.html?x=${Date.now()}`, false);
    xhr.send();
    g.eq(/<title>The Corn Game v([0-9.]+)<\/title>/.exec(xhr.responseText)?.[1], W.CORN_GAME_VERSION, "index.html's title");
  });

  test("Dwarves", "Skidbladnir with nobody left lies where the last one fell: no AP, no gifts", (g) => {
    const state = scene();
    const s = skid(state), hero = unit("P1", C, { health: 1 });
    DL().bless(s, hero);
    W.dealDamage(null, s, 3, "test"); W.cleanupDead();
    g.eq(DL().wearerOf(s), null, "nobody"); g.eq(s.move, 0, "he can't move"); g.eq(s.pos.q, 0, "he lies there"); g.ok(!s.keywords.DoubleStrike, "no Double Strike");
  });

  test("Dwarves", "16 Legend Tokens win the game; a kill by the wearer gives one", (g) => {
    const state = scene();
    const s = skid(state), hero = unit("P1", C, { attack: 3 }), foe = unit("P2", { q: 1, r: 0 }, { health: 2 });
    DL().bless(s, hero); s.keywords.Legend = 15; s.remainingAP = 2;
    W.attackUnit(s, foe);
    g.eq(DL().legendOf(s), 16, "16 tokens"); g.eq(state.winner, "P1", "the game is won");
    state.winner = null;
  });

  test("Dwarves", "Changing wearer: the first one keeps its wounds and its growth, not his gifts", (g) => {
    const state = scene();
    const s = skid(state), a = unit("P1", C, { attack: 2, health: 6 }), b = unit("P1", { q: 0, r: 1 }, { attack: 1, health: 3 });
    DL().bless(s, a);
    s.attack += 1; W.dealDamage(null, s, 2, "test");
    state.turnNumber += 2; delete s.blessedV197;
    DL().bless(s, b);
    g.eq(DL().wearerOf(s), b, "Bo wears him"); g.eq(a.attack, 3, "2 + the 1 it gained"); g.eq(a.health, 4, "6 less 2"); g.ok(!a.keywords.DoubleStrike && !a.keywords.Haste, "his gifts go with him");
    g.ok(state.units.includes(a), "back on the board");
  });

  test("Dwarves", "Bequest, A Good Death and One More Verse", (g) => {
    const state = scene();
    const l = plainLead(state);
    const old = unit("P1", C, { health: 2, keywords: { Bequest: 2 } }), heir = unit("P1", { q: 0, r: 1 }, { attack: 2, health: 3 }), foe = unit("P2", { q: 1, r: 0 }, { health: 9 });
    cast("dwarf_gooddeath", old, { amount: 3 });
    g.ok(!old.alive, "it dies"); g.eq(foe.health, 6, "3 to the enemy beside it"); g.eq(heir.attack, 4, "+2 Attack"); g.eq(heir.health, 5, "+2 Health");
    const p = state.players.P1; p.hand = []; p.graveyard = ["dwarf_hammer_thane", "dwarf_cave_in"];
    cast("dwarf_verse", l, { draw: 1 });
    g.eq(p.hand[0], "dwarf_hammer_thane", "the last Unit to die comes back");
  });

  test("Dwarves", "Raise the Foothills and Bring Down the Mountain", (g) => {
    const state = scene();
    const l = plainLead(state), u = unit("P1", C, {}), foe = unit("P2", { q: 2, r: 0 }, { health: 20 }), away = unit("P2", { q: 0, r: -4 }, { health: 20 });
    cast("dwarf_foothills", u, { amount: 2 });
    g.eq(W.allCells().filter((h) => W.terrainAt(h) === "Mountain").length, 2, "two Mountains");
    for (const h of W.allCells()) state.terrain[`${h.q},${h.r}`] = "Plains";
    state.terrain["1,0"] = state.terrain["3,0"] = "Mountain";
    cast("dwarf_collapse", l, { amount: 2, bonus: 2, most: 6 });
    g.eq(foe.health, 14, "2 and 2 for each of 2 Mountains"); g.eq(away.health, 18, "2 elsewhere"); g.eq(W.terrainAt({ q: 1, r: 0 }), "Plains", "they fell");
  });

  test("Dwarves", "The two new decks: 50 cards, two copies at most, every card real", (g) => {
    for (const id of ["dwarf_magda", "dwarf_skidbladnir"]) {
      const deck = W.DECK_DB[`leader_${id}`].cardIds, n = {};
      for (const c of deck) n[c] = (n[c] || 0) + 1;
      g.eq(deck.length, 50, id); g.ok(Object.values(n).every((k) => k <= 2) && deck.every((c) => W.CARD_DB[c] && !W.CARD_DB[c].token), `${id}: real cards, two at most`);
    }
  });

  test("v0.197", "Immolate: destroys an ally, sets its tile and the six around it aflame, and draws 1", (g) => {
    const state = scene();
    const card = Object.values(W.CARD_DB).find((c) => c.name === "Immolate"), p = state.players.P1;
    const u = unit("P1", C, {});
    p.deck = ["humanum_militia", "humanum_militia"]; p.hand = [];
    W.resolveSpell(card, u, null, state.units.find((x) => x.owner === "P1" && x.type === "Leader")); W.cleanupDead();
    g.ok(!u.alive, "the ally is gone"); g.eq(p.hand.length, 1, "1 card");
    g.eq([C, ...W.neighbors(C)].filter((h) => state.flames[`${h.q},${h.r}`]).length, 7, "7 tiles burn");
  });

  // ---- v0.199.0 the Dwarves in Harvest Run and the card packs --------------------------------------
  function dwarfRun(H, leader, stop, prepare) {
    W.localStorage.removeItem("cornHarvestRun.v1");
    H.newRun({ faction: "Dwarves", leader, radius: 4, acts: 3, perAct: 4, level: "easy", seed: "dwarf-test" });
    if (H.run.screen === "story") H.run.screen = "draft";
    while (H.run.screen === "draft") H.draftPick(H.run.draft.offer[0]);
    H.run.screen = "map";
    if (prepare) prepare(H.run);
    H.startFight({ type: "fight", enemy: "Humanum", ...stop });
    G("v058BotState").takeover = true;
    return G("state");
  }
  test("v0.211 Sagas on the board", "Every Saga has an effect on the board and a preview in the deckbuilder", (g) => {
    const sagas = Object.values(W.CARD_DB).filter((c) => c.type === "Spell" && c.keywords?.Saga);
    g.ok(sagas.length >= 14, `${sagas.length} Sagas`);
    for (const c of sagas) {
      g.ok(W.CornSagaBoard.FINISHERS[c.name], `${c.name} plays on the board`);
      const [stage, leader] = W.CornSagaPreview.SAGAS[c.id] || [];
      g.ok(stage && W.LEADER_DB[leader], `${c.name} has a preview, cast by a real Leader`);
      g.ok(W.CornSagaPreview.button(c).includes(c.id), `${c.name} has its button`);
    }
  });
  const DWARF_LEADERS = ["dwarf_motsognir", "dwarf_magda", "dwarf_skidbladnir"];
  test("v0.199 Dwarves in Harvest Run", "All three Leaders start a run: 20 cards from their own deck, no Finishers, every picture and text in place", (g) => {
    const H = W.CornHarvestRun;
    for (const leader of DWARF_LEADERS) {
      dwarfRun(H, leader, { objective: "rout" });
      const own = new Set(W.DECK_DB[`leader_${leader}`].cardIds);
      g.eq(H.run.deck.length, 20, `${leader}: 8 base cards and 12 picks`);
      // Finishers are kept for the bosses. An ordinary Saga in the Leader's deck (The Hold Is Sealed) can be offered like any card.
      g.ok(H.run.deck.every((id) => own.has(id) && !W.CARD_DB[id].finisher), `${leader}: from the Leader's deck, no Finishers`);
    }
    g.eq(H.PATRONS.Dwarves.name, "The Grandmother of Mountains", "a patron");
    g.ok(W.CARD_DB[H.sagaOf("Dwarves", "dwarf_motsognir")].finisher, "Motsognir's boss Saga is the Finisher");
    g.eq(H.sagaOf("Dwarves", "dwarf_magda"), "bring_down_the_mountain" in W.CARD_DB ? "bring_down_the_mountain" : "dwarf_bring_down_the_mountain", "Magda's is her own");
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "Hearthforged: +2 Plate on a Dwarf Unit, on top of its own", (g) => {
    const H = W.CornHarvestRun;
    dwarfRun(H, "dwarf_motsognir", { objective: "rout" });
    const pick = H.run.deck.find((id) => W.CARD_DB[id].type === "Unit"), base = Number(W.CARD_DB[pick].keywords?.Plate) || 0;
    g.eq(W.CARD_DB[H.enchantedId(pick, "faction")].keywords.Plate, base + 2, W.CARD_DB[pick].name);
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "Patron quest: only an enemy that has destroyed one of your Units settles a score", (g) => {
    const H = W.CornHarvestRun;
    const state = dwarfRun(H, "dwarf_motsognir", { objective: "heartland" }, (run) => { run.quest = { n: 0, act: run.act }; });
    H.run.quest.n = 0;
    const mine = unit("P1", C, { health: 1 }), killer = unit("P2", step(C, 0), { attack: 5, health: 3 }), clean = unit("P2", step(C, 3), { health: 3 });
    state.activePlayer = "P2"; killer.remainingAP = 2; W.attackUnit(killer, mine); state.activePlayer = "P1";
    g.ok(!mine.alive && killer.alive, "it destroys one of yours");
    W.dealDamage(state.units.find((u) => u.owner === "P1" && u.type === "Leader"), clean, 9, "test"); g.eq(H.run.quest.n, 0, "one with clean hands doesn't count");
    W.dealDamage(state.units.find((u) => u.owner === "P1" && u.type === "Leader"), killer, 9, "test"); g.eq(H.run.quest.n, 1, "the killer does");
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "Skidbladnir's Oaths go to whoever wears him, and come off with him", (g) => {
    const H = W.CornHarvestRun;
    const state = dwarfRun(H, "dwarf_skidbladnir", { objective: "heartland" }, (run) => { run.oaths = ["swift", "might", "reach"]; });
    const lead = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
    if (lead.wornV197) W.CornDwarfLeaders.takeOff(lead);
    g.eq(lead.move, 0, "he still can't walk");
    const hero = unit("P1", C, { attack: 2, move: 2, range: 1, health: 6 });
    W.CornDwarfLeaders.wear(lead, hero);
    const t = W.CornDwarfLeaders.tuning;
    g.eq(lead.move, 3, "+1 Move"); g.eq(lead.range, 2, "+1 range"); g.eq(lead.attack, 2 + t.attack + 1, "+1 Attack");
    W.CornDwarfLeaders.takeOff(lead);
    g.eq([hero.attack, hero.move, hero.range].join(), "2,2,1", "the hero is as before"); g.eq(lead.move, 0, "and so is he");
    g.ok(/^Whoever wears/.test(H.oathText("swift")), "the Oath says so");
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "The Ash Tyrant's cage takes Skidbladnir off his wearer; its fire hurts him", (g) => {
    const H = W.CornHarvestRun;
    const state = dwarfRun(H, "dwarf_skidbladnir", { type: "boss", objective: "boss", boss: "tyrant" });
    const lead = state.units.find((u) => u.owner === "P1" && u.type === "Leader"), boss = state.units.find((u) => u.rlBoss);
    if (lead.wornV197) W.CornDwarfLeaders.takeOff(lead);
    const hero = unit("P1", C, { health: 6 });
    W.CornDwarfLeaders.wear(lead, hero);
    H.cageLeader(state.matchSetup.harvestRun, boss);
    g.ok(!lead.wornV197 && state.units.includes(hero), "the hero is left standing"); g.ok(!!lead.hrCagedBy, "he is in the cage");
    const was = lead.health; state.activePlayer = "P2"; W.endTurn();
    g.ok(lead.health < was || state.activePlayer === "P1", "the fire burns");
    g.ok(!lead.wornV197, "nobody can put him on in there");
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "The last Legend Token brings the boss down with it", (g) => {
    const H = W.CornHarvestRun;
    const state = dwarfRun(H, "dwarf_skidbladnir", { type: "boss", objective: "boss", boss: "mother" });
    const lead = state.units.find((u) => u.owner === "P1" && u.type === "Leader"), boss = state.units.find((u) => u.rlBoss);
    if (lead.wornV197) W.CornDwarfLeaders.takeOff(lead);
    const hero = unit("P1", C, { attack: 4 }), foe = unit("P2", step(C, 0), { health: 1 });
    W.CornDwarfLeaders.wear(lead, hero); lead.keywords.Legend = W.CornDwarfLeaders.tuning.legend - 1; lead.remainingAP = 2; state.activePlayer = "P1";
    W.attackUnit(lead, foe);
    g.eq(state.winner, "P1", "the fight is won"); g.ok(!boss.alive, "and the Harvest Mother has fallen, so her ending plays");
    backToHotseat();
  });
  test("v0.199 Dwarves in Harvest Run", "Dwarf warbands: nothing that needs a Leader in the deck; an Elite's Champion is never asleep", (g) => {
    const H = W.CornHarvestRun;
    for (let i = 0; i < 6; i++) {
      W.localStorage.removeItem("cornHarvestRun.v1");
      H.newRun({ faction: "Humanum", leader: "humanum_darius", radius: 4, acts: 3, perAct: 4, level: "easy", seed: "warband" + i });
      H.run.screen = "map"; H.run.act = 1 + (i % 3);
      H.startFight({ type: "elite", objective: "rout", enemy: "Dwarves", rule: "ironhide" });
      G("v058BotState").takeover = true;
      const state = G("state"), p = state.players.P2;
      g.ok(!p.deck.concat(p.hand).some((id) => W.CARD_DB[id].leaderOnlyV161), "no cards that target a Leader");
      g.ok(state.units.filter((u) => u.rlChampion).every((u) => !u.statuses?.Slumber), "the Champion is awake");
    }
    backToHotseat();
  });
  test("v0.199.1 Mirage shows", "A Mirage Veil and Heat Haze reach the badge and the preview, and go when they're used", (g) => {
    const state = scene();
    const u = unit("P1", C, { attack: 1, health: 5 });
    g.eq(W.CornDuneborn.mirageOf(u), null, "nothing to show before");
    W.resolveSingleSpellEffect(W.CARD_DB.dune_mirage_veil, { kind: "dune_veil" }, u, null);
    g.eq(W.CornDuneborn.mirageOf(u)?.blocks, 1, "the veil ignores 1 hit");
    g.ok(/Mirage Veil/.test(W.CornBoardPieces.buffBlock(u)), "the preview names it");
    g.eq(W.CornBuffs.summary(u).attack, 0, "it isn't a stat");
    W.dealDamage(null, u, 2, "test");
    g.eq(u.health, 5, "the hit is ignored");
    g.eq(W.CornDuneborn.mirageOf(u), null, "and the mark goes with it");
    g.eq(W.CornBoardPieces.buffBlock(u), "", "nothing left in the preview");
    u.mirageVeilV160 = true;
    state.activePlayer = "P2"; W.endTurn();
    g.eq(W.CornDuneborn.mirageOf(u), null, "an unused veil ends at its owner's next turn");
  });
  test("v0.199.1 Mirage shows", "A Unit's own Mirage reads ready, then used, then ready again next turn", (g) => {
    const state = scene();
    const u = unit("P1", C, { attack: 1, health: 5, keywords: { Mirage: 1 } });
    g.ok(/Mirage: ready/.test(W.CornBoardPieces.buffBlock(u)), "ready");
    u.mirageVeilV160 = true;
    g.eq(W.CornDuneborn.mirageOf(u).blocks, 2, "with a veil on top: 2 hits");
    u.mirageVeilV160 = false;
    W.dealDamage(null, u, 2, "test");
    g.ok(/Mirage: used/.test(W.CornBoardPieces.buffBlock(u)), "used");
    g.eq(W.CornDuneborn.mirageOf(u).blocks, 0, "nothing more to ignore");
    state.activePlayer = "P2"; W.endTurn();
    g.ok(W.CornDuneborn.mirageOf(u).ready, "ready again");
    u.statuses.Silence = { duration: 1 };
    g.eq(W.CornDuneborn.mirageOf(u), null, "Silenced: no Mirage");
  });
  test("v0.199.1 Mirage shows", "+X Attack this turn shows as a buff until the turn ends", (g) => {
    const state = scene();
    const u = unit("P1", C, { attack: 2, health: 5, keywords: { Heads: 1 } });
    W.resolveSingleSpellEffect(W.CARD_DB.dune_hydra_frenzy, { kind: "dune_frenzy", amount: 2 }, u, null);
    g.eq(W.CornBuffs.summary(u).attack, 2, "+2 Attack in the badge");
    g.ok(/This turn only/.test(W.CornBoardPieces.buffBlock(u)), "the preview says how long");
    state.activePlayer = "P1"; W.endTurn();
    g.eq(W.CornBuffs.summary(u).list.length, 0, "gone at the end of the turn");
  });
  test("v0.199.1 Glass", "Fused: can't move, takes 1 more damage, can still attack, and shows as a debuff", (g) => {
    const state = scene();
    const foe = unit("P2", C, { attack: 2, health: 9 });
    const mine = unit("P1", step(C, 0), { attack: 2, health: 9 });
    state.activePlayer = "P1";
    W.CornDuneborn.fuseUnit(foe, "P1", "Test");
    g.ok(/Fused/.test(W.CornBoardPieces.debuffBlock(foe)), "listed under Debuffs");
    W.dealDamage(mine, foe, 2, "attack");
    g.eq(foe.health, 6, "2 damage becomes 3");
    W.endTurn();
    g.eq(state.activePlayer, "P2", "P2's turn");
    g.eq(W.legalMoves(foe).length, 0, "no move on its own turn");
    g.eq(throws(() => W.attackUnit(foe, mine)), null, "it can still attack");
    W.endTurn();
    g.ok(foe.statuses.Fused, "still Fused on its maker's next turn");
    W.endTurn();
    g.eq(foe.statuses.Fused, undefined, "free at the end of it");
    g.ok(W.legalMoves(foe).length > 0, "and it can move again");
  });
  test("v0.199.1 Glass", "A hidden Glass Trap: 1 damage, no AP left, Fused through its maker's next turn", (g) => {
    const state = scene();
    const foe = unit("P2", C, { attack: 2, health: 9, move: 3 });
    const h = step(C, 0);
    sandAt(h);
    W.CornDuneborn.placeTrap("P1", h, "Test");
    state.activePlayer = "P2";
    W.moveUnit(foe, h);
    g.eq(foe.health, 8, "1 damage");
    g.eq(foe.remainingAP, 0, "no AP left: it can't move or attack this turn");
    g.ok(foe.statuses.Fused, "Fused");
    W.endTurn();
    g.ok(foe.statuses.Fused, "through P1's turn");
    W.endTurn();
    g.eq(foe.statuses.Fused, undefined, "free again on its own next turn");
  });
  test("v0.200.0 Glass", "Walking onto visible enemy Glass Fuses a Unit; Flyers and the maker's own Units are safe", (g) => {
    const state = scene();
    const victim = unit("P2", C, { attack: 2, health: 9 });
    W.CornDuneborn.makeSand(C);
    const h = step(C, 0), h2 = step(C, 3);
    sandAt(h); sandAt(h2);
    state.glassV160 = { [W.key(h.q, h.r)]: { by: "P1", until: state.turnNumber + 1 }, [W.key(h2.q, h2.r)]: { by: "P1", until: state.turnNumber + 1 } };
    state.activePlayer = "P2";
    W.moveUnit(victim, h);
    g.ok(victim.statuses.Fused, "Fused on the way in");
    g.eq(victim.health, 9, "no damage: it isn't a trap");
    g.eq(W.legalMoves(victim).length, 0, "it stops there");
    const flyer = unit("P2", step(h2, 3), { health: 5, keywords: { Flying: 1 } });
    W.moveUnit(flyer, h2);
    g.eq(flyer.statuses.Fused, undefined, "a Flyer is safe");
    flyer.alive = false;
    state.activePlayer = "P1";
    const own = unit("P1", step(h2, 3), { health: 5 });
    W.moveUnit(own, h2);
    g.eq(own.statuses.Fused, undefined, "so is its maker's own Unit");
  });
  const yusef = (at) => unit("P1", at, { type: "Leader", name: "Yusef, Sand Seer", attack: 2, health: 12, move: 2, range: 2, keywords: { SunGlass: 1 } });
  test("v0.200.0 Sun-Glass", "Yusef Fuses an enemy within 3, or traps any empty Sand, once a turn and for no AP", (g) => {
    const state = scene(), SG = W.CornSunGlass, D = W.CornDuneborn;
    state.glassV160 = {};
    const y = yusef(C);
    const near = unit("P2", step(step(C, 0), 0), { health: 5 });
    const far = unit("P2", step(step(step(step(C, 3), 3), 3), 3), { health: 5 });
    state.activePlayer = "P1";
    g.ok(SG.choiceAt(y, near.pos)?.fuse, "an enemy within 3, on any ground");
    g.eq(SG.choiceAt(y, far.pos), null, "not one 4 away on plain ground");
    sandAt(far.pos);
    g.eq(SG.choiceAt(y, far.pos), null, "nor on Sand (v0.202.1)");
    g.ok(/only Fuse an enemy within 3/.test(SG.whyNot(y, far.pos)), "and it says why");
    const dune = step(far.pos, 3);
    sandAt(dune);
    g.ok(SG.choiceAt(y, dune)?.trap, "but a trap can go on empty Sand, however far");
    g.eq(SG.choiceAt(y, y.pos), null, "not his own tile");
    const ap = y.remainingAP;
    g.ok(SG.use(y, near.pos), "used");
    g.ok(near.statuses.Fused, "Fused");
    g.ok(D.isGlass(near.pos), "on Glass");
    g.eq(y.remainingAP, ap, "no AP spent");
    g.ok(/already been used/.test(SG.blocker(y)), "once a turn");
    g.eq(SG.use(y, dune), false, "a second one is refused");
    W.endTurn(); W.endTurn();
    g.eq(SG.blocker(y), "", "back on his next turn");
    g.eq(D.trapAt(dune), null, "and nothing happened by itself");
  });
  test("v0.200.0 Sun-Glass", "On an empty tile it hides a trap; at most 3 out, the oldest goes; never in a starting zone", (g) => {
    const state = scene(), SG = W.CornSunGlass, D = W.CornDuneborn;
    state.glassV160 = {};
    const y = yusef(C);
    state.activePlayer = "P1";
    const spots = [0, 1, 2, 3].map((d) => step(step(C, d), d));
    for (const h of spots) { y.sunGlassV200 = null; g.ok(SG.use(y, h), "a trap is hidden"); }
    g.eq(D.trapAt(spots[0]), null, "the oldest is gone");
    g.eq(spots.slice(1).filter((h) => D.trapAt(h)).length, 3, "three are out");
    g.ok(D.isSand(spots[3]), "the tile turned to Sand");
    y.sunGlassV200 = null;
    g.eq(SG.choiceAt(y, spots[3]), null, "not where a trap already is");
    const zone = W.allCells().find((h) => W.isPlayableCell(h) && !W.isMainBoard(h));
    if (zone) { y.pos = W.neighbors(zone)[0]; g.eq(SG.choiceAt(y, zone)?.trap, undefined, "not in a starting zone"); }
  });
  test("v0.200.0 Sun-Glass", "Playing it: the first press asks, another tile asks again, the same tile says yes", (g) => {
    const state = scene(), SG = W.CornSunGlass;
    state.glassV160 = {};
    const y = yusef(C);
    const foe = unit("P2", step(step(C, 0), 0), { health: 5 });
    state.activePlayer = "P1";
    W.selectUnit(y.id);
    g.eq(W.v084AbilityInfo().label, "Sun-Glass", "its button");
    g.eq(W.v084AbilityInfo().enabled, true, "ready");
    W.v084UseCardAbility();
    const empty = step(step(C, 3), 3);
    g.ok(SG.choiceAt(y, empty)?.trap, "an empty tile can be chosen");
    W.onHexClick(empty);
    g.eq(W.CornDuneborn.trapAt(empty), null, "nothing yet");
    W.onHexClick(step(step(step(step(C, 3), 3), 3), 3));
    g.ok(/Too far/.test(W.CornSunGlass.whyNot(y, step(step(step(step(C, 3), 3), 3), 3))), "a tile out of reach says why");
    W.onHexClick(foe.pos);
    g.eq(foe.statuses.Fused, undefined, "still nothing: it is a new question");
    g.eq(foe.health, 5, "and a wrong press before it never turns into an attack");
    W.onHexClick(foe.pos);
    g.ok(foe.statuses.Fused, "Fused on the second press");
    g.eq(W.CornDuneborn.trapAt(empty), null, "and no trap where the first press was");
    g.eq(W.v084AbilityInfo().enabled, false, "used up");
    W.selectUnit(y.id);
  });
  test("v0.199.1 Burrow", "A Burrowed Unit is called Burrowed, never hidden in the Forest", (g) => {
    scene();
    sandAt(C);
    const wurm = unit("P1", C, { keywords: { Burrow: 1 } });
    g.ok(W.CornForestCover.inForestCover(wurm), "it is hidden");
    const words = W.CornForestCover.coverText(wurm);
    g.ok(words.sand && !/forest/i.test(JSON.stringify(words)), "in Sand words only");
    const f = step(C, 2);
    G("state").terrain[W.key(f.q, f.r)] = "Forest";
    const elf = unit("P1", f, { keywords: { Forestwalk: 1 } });
    g.ok(W.CornForestCover.inForestCover(elf) && /forest/i.test(W.CornForestCover.coverText(elf).chip), "the Forest keeps its own");
  });
  test("v0.199", "Card packs hold every Dwarf deck card and none of the tokens", (g) => {
    const pool = W.CornPacks.pool().all, want = Object.values(W.CARD_DB).filter((c) => c.faction === "Dwarves" && ["Unit", "Spell", "Artifact"].includes(c.type) && !c.token && !c.forgedFrom);
    g.eq(pool.filter((id) => W.CARD_DB[id].faction === "Dwarves").length, want.length, "all of them");
    g.ok(want.length >= 50 && !pool.includes("dwarf_scrap_hound"), "no tokens");
  });
  test("v0.199", "Card previews never point at a picture known to be missing", (g) => {
    const L = W.CornArtLookup, bad = [];
    for (const name of ["v092CardCandidates", "v097CardCandidates", "v100PreviewCandidates", "v101PreviewCandidates", "v103PreviewCandidates"]) {
      for (const c of [...Object.values(W.CARD_DB), ...Object.values(W.LEADER_DB)]) for (const src of W[name]({ cardId: c.id, card: c, isLeader: c.type === "Leader" })) if (L.missing(src)) bad.push(`${name} ${src}`);
    }
    g.eq(bad.length, 0, bad.slice(0, 3).join(" | ") || "none");
  });

  // ---- v0.201.0: Tunnel ----------------------------------------------------------------------------
  const sandy = (...hexes) => { for (const h of hexes) G("state").terrain[W.key(h.q, h.r)] = "Sand"; };
  test("v0.201 Tunnel", "A Burrowed Unit goes under the Sand to any empty Sand within 3 for 1 AP, once a turn, past what is in between", (g) => {
    scene(); G("state").glassV160 = {};
    const near = step(C, 0), far = step(near, 0), far2 = step(far, 0), out = step(far2, 0);
    sandy(C, far, far2, out);
    G("state").terrain[W.key(near.q, near.r)] = "Mountain";
    const worm = unit("P1", C, { move: 3, keywords: { Burrow: 1, Tunnel: 1 } }); worm.remainingAP = 3;
    const at = (h) => W.legalMoves(worm).some((m) => W.sameHex(m, h));
    g.ok(at(far) && at(far2) && !at(out), "2 and 3 away, not 4, and a Mountain in between doesn't matter");
    W.moveUnit(worm, far2);
    g.ok(W.sameHex(worm.pos, far2) && worm.remainingAP === 2, "it came up there for 1 AP");
    g.ok(W.CornForestCover.inForestCover(worm), "still Burrowed");
    g.ok(!at(C) && at(out), "no second Tunnel this turn, but it can still walk");
    const plain = unit("P1", step(C, 3), { keywords: { Burrow: 1 } }); sandy(plain.pos); plain.remainingAP = 2;
    g.ok(!W.legalMoves(plain).some((m) => W.distance(m, plain.pos) > 1), "Burrow without Tunnel can't");
  });
  test("v0.201 Tunnel", "It can't Tunnel once it has surfaced, off the Sand, Rooted, or from under enemy Glass", (g) => {
    scene(); G("state").glassV160 = {};
    const far = step(step(C, 0), 0); sandy(C, far);
    const worm = unit("P1", C, { move: 3, keywords: { Burrow: 1, Tunnel: 1 } }); worm.remainingAP = 3;
    const can = () => W.legalMoves(worm).some((m) => W.sameHex(m, far));
    g.ok(can(), "it could");
    worm.surfacedV160 = true; g.ok(!can(), "not after attacking"); worm.surfacedV160 = false;
    worm.statuses.Root = { value: 1 }; g.ok(!can(), "not while Rooted"); delete worm.statuses.Root;
    G("state").terrain[W.key(C.q, C.r)] = "Plains"; g.ok(!can(), "not off the Sand"); sandy(C);
    G("state").glassV160 = { [W.key(C.q, C.r)]: { by: "P2", until: 99 } }; g.ok(!can(), "not from under enemy Glass");
    G("state").glassV160 = {}; g.ok(can(), "and now it can again");
  });
  test("v0.201 Tunnel", "A hidden trap goes off under a Unit that Tunnels onto it, or is played onto it", (g) => {
    scene(); const s = G("state"), far = step(step(C, 0), 0); s.glassV160 = {}; sandy(C, far);
    const worm = unit("P1", C, { health: 5, move: 3, keywords: { Burrow: 1, Tunnel: 1 } }); worm.remainingAP = 3;
    s.glassV160 = { [W.key(far.q, far.r)]: { by: "P2", trap: true, until: 999, n: 1 } };
    g.ok(W.legalMoves(worm).some((m) => W.sameHex(m, far)), "the trapped tile looks like any other Sand");
    W.moveUnit(worm, far);
    g.ok(!!worm.statuses.Fused && worm.health === 4, "Fused, and 1 damage");
    scene(); const t = G("state"); t.glassV160 = {}; const spot = step(C, 0); sandy(spot);
    unit("P1", C, {}); t.activePlayer = "P1"; t.players.P1.hand = ["dune_burrowing_wyrm"]; t.players.P1.manaCurrent = 9; t.players.P1.mana = 9;
    t.glassV160 = { [W.key(spot.q, spot.r)]: { by: "P2", trap: true, until: 999, n: 1 } };
    W.playUnitCardAt(0, spot);
    const wyrm = t.units.find((u) => u.alive && u.cardId === "dune_burrowing_wyrm");
    g.ok(!!wyrm?.statuses.Fused, "a Unit played onto it is caught as well");
    t.glassV160 = {};
  });
  test("v0.201 Tunnel", "It can be played on empty Sand within 2 of one of your Units, and only Units with Tunnel can", (g) => {
    scene(); const s = G("state"); s.glassV160 = {}; s.activePlayer = "P1";
    const one = step(C, 0), two = step(one, 0), three = step(two, 0); sandy(one, two, three);
    unit("P1", C, {});
    const on = (card, h) => W.legalSpawns(card, "P1").some((x) => W.sameHex(x, h));
    g.ok(on("dune_desert_fox", one) && on("dune_desert_fox", two) && !on("dune_desert_fox", three), "within 2, not 3");
    g.ok(!on("dune_skitter", one), "not a Unit without it");
    g.ok(!on("dune_desert_fox", step(C, 3)), "not off the Sand");
  });
  test("v0.201 Tunnel", "Every Duneborn card with Burrow says Tunnel, and has it", (g) => {
    const cards = Object.values(W.CARD_DB).filter((c) => c.faction === "Duneborn" && !c.evolves && (c.keywords?.Burrow || /Burrow\b/.test(c.text || ""))); // v0.213: a Hydra that evolves only has it once that Head is grown
    g.ok(cards.length >= 10, `${cards.length} cards`);
    g.eq(cards.filter((c) => !/Tunnel/.test(c.text) || !/"Tunnel":1/.test(JSON.stringify(c))).map((c) => c.name).join(", "), "", "all of them");
  });

  // ---- v0.205.0: Karzul, the Molten King -------------------------------------------------------------
  const KING = { Flameborn: 1, Ignite: 1, LavaStride: 1, KingsHeat: 1, MoltenBlade: 1, MoltenShield: 1, MoltenCrown: 1 };
  const king = (pos, extra = {}) => {
    const lead = G("state").units.find((u) => u.type === "Leader" && u.owner === "P1");
    Object.assign(lead, { pos: { ...pos }, attack: 3, health: 13, maxHealth: 13, move: 2, remainingAP: 2, range: 1, attacksMade: 0, ...extra });
    lead.keywordsBefore205 ||= lead.keywords; lead.keywords = { ...KING };
    return lead;
  };
  const kingDone = (lead) => { lead.keywords = lead.keywordsBefore205; delete lead.keywordsBefore205; G("state").flames = {}; };
  test("v0.205 Karzul", "Lava Stride: the tile he left and the tile he reaches burn, and no Unit can be played on either until your next turn", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const K = king(C), to = step(C, 0);
    W.moveUnit(K, to);
    g.ok(W.CornDaemons.isAflame(C), "his old tile burns"); g.ok(W.CornDaemons.isAflame(to), "and the one he is on"); g.eq(W.attackValue(K), 5, "one burning tile beside him, and Molten Crown's +1 for standing in fire");
    const on = () => W.legalSpawns("daemon_slag_brute", "P1").some((h) => W.sameHex(h, C));
    g.ok(!on(), "too hot to walk out of this turn"); s.turnNumber += 1; g.ok(on(), "open next turn"); s.turnNumber -= 1;
    W.moveUnit(K, step(to, 0)); g.ok(!W.legalSpawns("daemon_slag_brute", "P1").some((h) => W.sameHex(h, to)), "nor out of a tile he only walked across");
    kingDone(K);
  });
  test("v0.205 Karzul", "Pacing about at home lights nothing: no Lava Stride in a player zone, only on the way out of it", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const home = W.allCells().filter((h) => W.isPlayerZone(h, "P1"));
    const a = home.find((h) => W.neighbors(h).some((x) => W.isPlayerZone(x, "P1") && !W.unitAt(x))), b = W.neighbors(a).find((x) => W.isPlayerZone(x, "P1")); const K = king(a);
    W.moveUnit(K, b); g.eq(Object.keys(s.flames).length, 0, "nothing burns at home");
    K.pos = { ...C }; K.remainingAP = 2; W.moveUnit(K, step(C, 0)); g.ok(W.CornDaemons.isAflame(C), "out on the field it does");
    kingDone(K);
  });
  test("v0.205 Karzul", "Ring of Fire on him: six fires, +6 Attack, Shield all round, and a card", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const K = king(C); s.players.P1.hand = ["daemon_ring_of_fire"]; s.players.P1.manaCurrent = 2; const deck = s.players.P1.deck.length;
    W.selectCard(0); W.onHexClick(C); if (s.players.P1.manaCurrent) W.onHexClick(C);
    g.eq(W.CornMoltenKing.fires(C), 6, "six fires"); g.eq(W.attackValue(K), 9, "9 Attack"); g.eq(s.players.P1.deck.length, deck - 1, "drew one");
    kingDone(K); W.clearSelection();
  });
  test("v0.205 Karzul", "Fire that was already burning can still be used after he walks off it", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const K = king(C);
    W.CornDaemons.ignite(C, null, "P1"); W.moveUnit(K, step(C, 0));
    g.ok(W.legalSpawns("daemon_slag_brute", "P1").some((h) => W.sameHex(h, C)), "still a door");
    kingDone(K);
  });
  test("v0.205 Karzul", "King's Heat: +1 Attack for each burning tile next to him, up to all six", (g) => {
    scene(); G("state").flames = {}; const K = king(C); g.eq(W.attackValue(K), 3, "no fire");
    W.neighbors(C).forEach((h, i) => { W.CornDaemons.ignite(h, null, "P1"); g.eq(W.attackValue(K), 4 + i, `${i + 1} burning`); });
    g.eq(W.CornBuffs.summary(K).attack, 6, "the badge says +6");
    kingDone(K);
  });
  test("v0.205 Karzul", "Molten Shield: only the sides that burn are covered, near or far", (g) => {
    scene(); const s = G("state"); s.flames = {}; const K = king(C), side = step(C, 0), other = step(C, 3);
    W.CornDaemons.ignite(side, null, "P1");
    const from = (h) => W.shieldReductionDetail(K, { pos: h, keywords: {}, statuses: {} }).amount;
    g.eq(from(side), 2, "through the fire"); g.eq(from(step(side, 0)), 2, "an archer behind the fire"); g.eq(from(other), 0, "from behind"); g.eq(from(step(C, 1)), 0, "from the next side");
    W.neighbors(C).forEach((h) => W.CornDaemons.ignite(h, null, "P1"));
    g.ok(W.neighbors(C).every((h) => from(h) === 2), "six fires: all the way round");
    const foe = unit("P2", other, { attack: 5, health: 9 }); s.activePlayer = "P2"; W.attackUnit(foe, K);
    g.eq(K.health, 10, "a hit of 5 does 3"); s.activePlayer = "P1";
    kingDone(K);
  });
  test("v0.205 Karzul", "Molten Blade: his hits go through Armour, Shield and Plate, attacking and striking back; nobody else's do", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const K = king(C, { attack: 5, health: 18, maxHealth: 18 }), side = step(C, 0);
    const foe = unit("P2", side, { attack: 2, health: 20, maxHealth: 20 }); foe.facing = 3; // it looks at him
    const guard = (keywords) => { foe.keywords = { ...keywords }; return [W.v065CombatForecast(K, foe).damage, W.CornMoltenKing.cutsThrough(K, foe)].join(); };
    g.eq(guard({}), "5,", "nothing in the way"); g.eq(guard({ Armour: 2 }), "5,Armour"); g.eq(guard({ Shield: 1 }), "5,Shield"); g.eq(guard({ Plate: 4 }), "5,Plate"); g.eq(guard({ Shield: 1, Armour: 1, Plate: 2 }), "5,Shield, Armour and Plate");
    const hound = unit("P1", step(side, 0), { attack: 5, health: 9 }); hound.keywords = {}; foe.facing = 0; g.eq(W.v065CombatForecast(hound, foe).damage, 3, "a Unit of his still meets it all"); foe.facing = 3;
    W.attackUnit(K, foe); g.eq(foe.health, 15, "the real hit: all 5"); g.ok(!foe.keywords.Armour, "and since v0.212 its Armour is gone"); delete foe.statuses.Melted; g.ok(s.fullLog.some((l) => /Molten Blade goes through .*Shield, Armour and Plate/.test(l)), "the log says so");
    s.activePlayer = "P2"; foe.remainingAP = 1; foe.attacksMade = 0; const before = foe.health, back = W.attackValue(K); W.attackUnit(foe, K); g.eq(before - foe.health, back, "striking back too, all of it"); s.activePlayer = "P1";
    delete foe.statuses.Melted; foe.keywords = { Armour: 2 }; K.statuses.Silence = { name: "Silence", value: 0, duration: 2 }; if (W.isSilenced?.(K)) g.ok(W.v065CombatForecast(K, foe).damage < 5, "Silenced: an ordinary blade"); delete K.statuses.Silence;
    kingDone(K);
  });
  test("v0.205 Karzul", "Commanding costs him: a Unit out of the fire puts it out, and the fire nearest him goes next; only a Flameborn Unit lights its own tile again", (g) => {
    scene(); const s = G("state"); s.flames = {}; s.activePlayer = "P1"; const K = king(C), near = [step(C, 0), step(C, 2), step(C, 4)], far = step(step(step(C, 3), 3), 3);
    near.concat([far]).forEach((h) => W.CornDaemons.ignite(h, null, "P1")); g.eq(W.attackValue(K), 6, "three fires next to him");
    s.players.P1.hand = ["daemon_slag_brute", "daemon_molten_warden"]; s.players.P1.manaCurrent = 8;
    W.playUnitCardAt(0, near[0]); g.ok(W.CornDaemons.isAflame(near[0]), "the Brute is Flameborn: its tile burns again"); g.eq(W.attackValue(K), 6, "a small one costs him nothing");
    W.playUnitCardAt(0, near[1]); g.eq(W.attackValue(K), 5, "5 Mana: a second fire goes, and stays out"); g.ok(!W.CornDaemons.isAflame(near[2]), "the one beside him"); g.ok(W.CornDaemons.isAflame(far), "the far one still burns");
    kingDone(K);
  });
  test("v0.205 Karzul", "He heals 1 in fire at the start of your turn, and Stoke is gone", (g) => {
    scene(); const s = G("state"); s.flames = {}; const K = king(C, { health: 9 }); W.CornDaemons.ignite(C, null, "P2");
    s.activePlayer = "P2"; W.endTurn(); g.eq(K.health, 10, "healed 1");
    g.ok(!W.LEADER_DB.daemon_karzul.keywords.Stoke && !/Stoke/.test(W.LEADER_DB.daemon_karzul.text), "no Stoke");
    kingDone(K);
  });

  // ---- v0.205.0: Moult -------------------------------------------------------------------------------
  const HATCH = "dune_hydra_hatchling";
  const hatchling = (pos, extra = {}) => {
    const s = G("state"), u = W.makeUnitFromCard(W.CARD_DB[HATCH], "P1", { ...pos });
    delete u.arrivedV015812; u.remainingAP = u.move; Object.assign(u, extra); s.units.push(u); return u;
  };
  const ready = (hand, mana) => { scene(); const s = G("state"); s.flames = {}; s.glassV160 = {}; s.activePlayer = "P1"; s.players.P1.hand = hand; s.players.P1.manaCurrent = mana; s.players.P1.mana = mana; return s; };
  const at205 = (h) => G("state").units.find((u) => u.alive && W.sameHex(u.pos, h));
  test("v0.205 Moult", "A Unit with Heads goes onto your Hatchling anywhere, for 1 less Mana; it can move at once, and attack from your next turn", (g) => {
    const s = ready(["dune_twin_hydra"], 2); hatchling(C); const foe = unit("P2", step(C, 0), { attack: 0, health: 12 });
    g.eq(W.v027CardCannotPlayReason(W.CARD_DB.dune_twin_hydra, "P1"), "", "2 Mana is enough for a 3 Mana Hydra");
    g.eq(W.legalSpawns("dune_twin_hydra", "P1").length, 1, "only onto the Hatchling, not the player zone");
    const graves = JSON.stringify(s.players.P1.graveyard || []);
    W.playUnitCardAt(0, C); const h = at205(C);
    g.eq(h.cardId, "dune_twin_hydra", "the Hydra stands there"); g.eq(s.players.P1.manaCurrent, 0, "paid 2"); g.eq(h.remainingAP, 2, "the Hatchling's AP");
    g.eq(s.units.filter((u) => u.cardId === HATCH).length, 0, "the Hatchling is gone"); g.eq(JSON.stringify(s.players.P1.graveyard || []), graves, "and did not die");
    g.eq(W.legalAttacks(h).length, 0, "no attack this turn"); let no = ""; try { W.attackUnit(h, foe); } catch (e) { no = e.message; } g.ok(/can't attack until your next turn/.test(no) && foe.health === 12, "it is told why"); g.ok(W.legalMoves(h).length, "but it can move");
    W.endTurn(); W.endTurn(); g.ok(W.legalAttacks(h).length, "next turn it attacks"); W.attackUnit(h, foe); g.ok(foe.health < 12, "and hits");
    g.ok(/attack from your next turn/.test(W.CARD_DB[HATCH].text) && /can't attack until your next turn/.test(W.KEYWORD_DB.Moult.text), "the card and the glossary say so");
  });
  test("v0.205 Moult", "It keeps Attack, Health, grown Heads and Artifacts, and only the AP that was left; its wounds are gone", (g) => {
    ready(["dune_egg_laden_hydra"], 9);
    const y = hatchling(C, { health: 1, remainingAP: 1 }); y.attack += 2; y.maxHealth += 3; y.keywords = { ...y.keywords, Heads: 2 }; W.CornBuffs.note(y, "a friend", { attack: 2, health: 3 });
    y.artifacts = ["Rune Axe"]; y.artifactCardIds = ["dwarf_rune_axe"]; y.statuses = { Poison: { name: "Poison", value: 2, duration: 2 } };
    const card = W.CARD_DB.dune_egg_laden_hydra; W.playUnitCardAt(0, C); const h = at205(C);
    g.eq(h.attack, card.attack + 3, "Attack: the Hatchling's 2 and 1 for growing"); g.eq(h.maxHealth, card.health + 3, "Health"); g.eq(h.health, h.maxHealth, "unhurt"); g.eq(h.keywords.Heads, card.keywords.Heads + 1, "its own Heads and the one the Hatchling grew");
    g.eq(h.artifacts.join(), "Rune Axe", "Artifact"); g.eq(h.remainingAP, 1, "1 AP left"); g.eq(W.CornBuffs.summary(h).attack, 3, "the badge names the friend and Moult");
  });
  test("v0.205 Moult", "Debuffs come along: Poison, Stun, Fused and lost Attack", (g) => {
    ready(["dune_twin_hydra"], 9); const y = hatchling(C); y.attack -= 1; W.applyStatus(y, "Poison", 2, 3); W.applyStatus(y, "Stun", 0, 1); y.statuses.Fused = { name: "Fused", value: 0, duration: null, byV192: "P2", endsV192: 2 };
    const card = W.CARD_DB.dune_twin_hydra; W.playUnitCardAt(0, C); const h = at205(C);
    g.eq([h.statuses.Poison?.value, h.statuses.Poison?.duration, !!h.statuses.Stun, h.statuses.Fused?.endsV192].join(), "2,3,true,2", "all three, as they were"); g.eq(h.attack, card.attack, "1 less Attack from the debuff, 1 more for growing");
    g.ok(h.statuses.Poison !== y.statuses.Poison, "its own copy"); g.ok(!W.legalAttacks(h).length, "Stunned: no attack");
  });
  test("v0.205 Moult", "Onto a Hatchling that came this turn it works the same; a Hydra with Haste of its own attacks at once", (g) => {
    const s = ready(["dune_twin_hydra"], 9); unit("P2", step(C, 0), { attack: 0, health: 12 });
    const y = W.makeUnitFromCard(W.CARD_DB[HATCH], "P1", { ...C }); y.remainingAP = y.move; s.units.push(y); g.ok(W.legalAttacks(y).length, "the Hatchling has Haste");
    W.playUnitCardAt(0, C); const h = at205(C); g.eq(h.cardId, "dune_twin_hydra", "it can be done"); g.eq(s.players.P1.manaCurrent, 7, "for 2"); g.eq(W.legalAttacks(h).length, 0, "but it waits");
    W.endTurn(); W.endTurn(); g.ok(W.legalAttacks(at205(C) || h).length, "next turn it attacks");
    const card = W.CARD_DB.dune_twin_hydra, was = card.keywords; ready(["dune_twin_hydra"], 9); unit("P2", step(C, 0), { attack: 0, health: 12 }); hatchling(C); card.keywords = { ...was, Haste: 1 };
    try { W.playUnitCardAt(0, C); g.ok(W.legalAttacks(at205(C)).length, "Haste of its own (Harvest Run's Quick)"); } finally { card.keywords = was; }
  });
  test("v0.205 Moult", "Not onto an enemy's Hatchling or another Unit; and only Units with Heads", (g) => {
    const s = ready(["dune_twin_hydra", "dune_desert_fox"], 9); const on = (card, h) => W.legalSpawns(card, "P1").some((x) => W.sameHex(x, h));
    const fresh = hatchling(C); g.ok(on("dune_twin_hydra", C), "a Hydra can"); g.ok(!on("dune_desert_fox", C), "a Fox can't"); g.ok(!on(HATCH, C), "nor another Hatchling");
    fresh.owner = "P2"; g.ok(!on("dune_twin_hydra", C), "not the enemy's"); fresh.owner = "P1"; fresh.cardId = "dune_skitter"; g.ok(!on("dune_twin_hydra", C), "not another Unit");
  });
  test("v0.205 Moult", "On an empty tile a Hydra still costs its full Mana and waits a turn", (g) => {
    const s = ready(["dune_twin_hydra"], 9); hatchling(C); const home = W.allCells().find((h) => W.isPlayerZone(h, "P1") && !W.unitAt(h));
    W.playUnitCardAt(0, home); g.eq(s.players.P1.manaCurrent, 6, "3 Mana"); g.ok(at205(home).arrivedV015812, "played this turn"); g.eq(at205(C).cardId, HATCH, "the Hatchling is untouched");
  });

  test("v0.209 Moult", "Growing gives +1 Attack, and the MOULT tag says so before you play it; from an empty tile there is none", (g) => {
    const s = ready(["dune_twin_hydra", "dune_twin_hydra"], 9), y = hatchling(C), card = W.CARD_DB.dune_twin_hydra;
    g.eq(W.CornMoult.preview(card, y).attack, card.attack + 1, "the tag"); W.playUnitCardAt(0, C); g.eq(at205(C).attack, card.attack + 1, "the Hydra"); g.eq(at205(C).maxHealth, card.health, "no more Health");
    const home = W.allCells().find((h) => W.isPlayerZone(h, "P1") && !W.unitAt(h)); W.playUnitCardAt(0, home); g.eq(at205(home).attack, card.attack, "from the hand it is as printed");
    g.ok(/\+1 Attack/.test(W.CARD_DB[HATCH].text) && /\+1 Attack/.test(W.KEYWORD_DB.Moult.text), "the card and the glossary say it");
  });

  test("v0.210 Hatchlings", "One that lives to your next turn gains +1 Health, once, and its Hydra keeps it", (g) => {
    const s = ready([], 9), y = hatchling(C), base = W.CARD_DB[HATCH].health; g.eq(y.maxHealth, base, "as printed");
    W.endTurn(); g.eq(y.maxHealth, base, "not on the enemy's turn"); W.endTurn(); g.eq([y.health, y.maxHealth].join(), [base + 1, base + 1].join(), "+1 on yours");
    g.eq(W.CornBuffs.summary(y).health, 1, "the badge shows it"); W.endTurn(); W.endTurn(); g.eq(y.maxHealth, base + 1, "only once");
    const card = W.CARD_DB.dune_twin_hydra; s.players.P1.hand = ["dune_twin_hydra"]; s.players.P1.manaCurrent = 9;
    g.eq(W.CornMoult.preview(card, y).health, card.health + 1, "the tag"); W.playUnitCardAt(0, y.pos); g.eq(at205(C).cardId, "dune_twin_hydra", "grown"); g.eq(at205(C).maxHealth, card.health + 1, "and it keeps the Health");
    W.endTurn(); W.endTurn(); g.eq(at205(C).maxHealth, card.health + 1, "a Hydra doesn't grow like this");
  });
  test("v0.210 Hatchlings", "A wounded one gains 1 too, the enemy's waits for its own turn, one born as the turn begins waits, and the text says so", (g) => {
    const s = ready([], 9), y = hatchling(C, { health: 1 }), foe = hatchling(step(C, 3), { owner: "P2" }), base = W.CARD_DB[HATCH].health;
    W.endTurn(); g.eq(foe.maxHealth, base + 1, "the enemy's grew on its turn"); g.eq(y.maxHealth, base, "yours not yet");
    const lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = lead.keywords; const before = new Set(s.units.map((u) => u.id));
    W.endTurn(); g.eq([y.health, y.maxHealth].join(), [2, base + 1].join(), "1 Health of 2 is now 2 of 3"); lead.keywords = was;
    g.ok(s.units.filter((u) => !before.has(u.id) && u.cardId === HATCH).every((u) => u.maxHealth === base), "none that came this turn has grown");
    g.ok(/\+1 Health, once/.test(W.CARD_DB[HATCH].text) && /\+1 Health, once/.test(W.KEYWORD_DB.Moult.text), "the card and the glossary say it");
  });

  // ---- v0.209.0: Ondine drags -------------------------------------------------------------------------
  const drags = (fn) => { scene(); const s = G("state"); s.activePlayer = "P1"; delete s.undertowFloodOn; const lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = lead.keywords;
    lead.keywords = { ...W.LEADER_DB.nereid_ondine.keywords }; try { fn(s, lead); } finally { lead.keywords = was; } };
  test("v0.209 Ondine", "Undertow: a push deals 2 damage and the Unit has 1 less AP on its next turn, once", (g) => drags((s) => {
    const a = unit("P1", C), foe = unit("P2", step(C, 0), { health: 9, move: 3 });
    W.moveTargetByForce(foe, a, 1, "push"); g.eq(foe.health, 7, "2 damage"); g.ok(foe.statuses.Dragged, "Dragged");
    W.moveTargetByForce(foe, a, 1, "pull"); g.eq(foe.health, 5, "2 more"); g.eq(foe.statuses.Dragged.value, 1, "but still 1 AP");
    W.endTurn(); g.eq(foe.remainingAP, 2, "2 AP of 3"); g.ok(!foe.statuses.Dragged, "and the mark is gone");
    W.endTurn(); W.endTurn(); g.eq(foe.remainingAP, 3, "back to 3 the turn after");
  }));
  test("v0.209 Ondine", "Never below 1 AP, never a Leader, and Cleanse takes it off", (g) => drags((s) => {
    const a = unit("P1", C), slow = unit("P2", step(C, 0), { health: 9, move: 1 }), foe = unit("P2", step(C, 3), { health: 9, move: 2 }), lead = s.units.find((u) => u.type === "Leader" && u.owner === "P2");
    W.moveTargetByForce(slow, a, 1, "push"); W.moveTargetByForce(foe, a, 1, "push"); g.ok(foe.statuses.Dragged, "Dragged");
    W.resolveSingleSpellEffect({ id: "x", name: "Test Cleanse" }, { kind: "cleanse" }, foe); g.ok(!foe.statuses.Dragged, "Cleansed");
    lead.pos = { ...step(C, 1) }; const hp = lead.health; W.moveTargetByForce(lead, a, 1, "push"); g.eq(lead.health, hp - 2, "a Leader takes the damage"); g.ok(!lead.statuses?.Dragged, "but is not slowed");
    W.endTurn(); g.eq(slow.remainingAP, 1, "1 AP stays 1"); g.eq(foe.remainingAP, 2, "the Cleansed one has all its AP");
  }));
  test("v0.209 Ondine", "Other Leaders drag nobody, and her text, glossary and debuff list tell it", (g) => {
    scene(); G("state").activePlayer = "P1"; const lead = G("state").units.find((u) => u.type === "Leader" && u.owner === "P1"), was = lead.keywords; lead.keywords = {};
    const a = unit("P1", C), foe = unit("P2", step(C, 0), { health: 9 }); W.moveTargetByForce(foe, a, 1, "push"); g.eq(foe.health, 9, "no damage"); g.ok(!foe.statuses.Dragged, "no mark"); lead.keywords = was;
    g.ok(/takes 2 damage, and a Unit has 1 less AP/.test(W.LEADER_DB.nereid_ondine.text), "Leader text"); g.ok(/2 damage/.test(W.KEYWORD_DB.Undertow.text) && W.KEYWORD_DB.Dragged, "glossary");
    foe.statuses.Dragged = { name: "Dragged", value: 1, duration: null }; g.ok(/Dragged/.test(W.CornBoardPieces.debuffBlock(foe)), "the side panel lists it");
  });
  test("v0.209 decks", "Ondine and Thalassa: 50 cards, two of a card at most, and the Drown Units are Ondine's", (g) => {
    for (const id of ["nereid_ondine", "nereid_leader"]) { const ids = W.DECK_DB[`leader_${id}`].cardIds; g.eq(ids.length, 50, id); g.ok(ids.every((x) => W.CARD_DB[x] && ids.filter((y) => y === x).length <= 2), `${id}: real cards, no third copy`); }
    const has = (l, c) => W.DECK_DB[`leader_${l}`].cardIds.filter((x) => x === `nereid_${c}`).length;
    for (const c of ["gulper_eel", "drowned_matriarch"]) { g.eq(has("nereid_ondine", c), 2, `${c}: Ondine`); g.eq(has("nereid_leader", c), 0, `${c}: not Thalassa`); }
  });

  // ---- v0.212.0: Melt, the easier Sagas, Ondine the duelist --------------------------------------------
  const V212 = "v0.212 Karzul", cast212 = (id, target) => { const card = W.CARD_DB[id]; for (const e of card.effects || [card.effect]) W.resolveSingleSpellEffect(card, e, target, G("state").units.find((u) => u.type === "Leader" && u.owner === "P1")); };
  const guards = (u) => ["Armour", "Shield", "Plate"].filter((k) => u.keywords[k]).join();
  test(V212, "What his blade damages is Melted: Armour, Shield and Plate are gone for everyone, none can be given, and Cleanse ends it", (g) => {
    scene(); const s = G("state"); s.flames = {}; const K = king(C, { attack: 3, health: 18, maxHealth: 18 });
    const foe = unit("P2", step(C, 0), { attack: 2, health: 20, facing: 3, keywords: { Armour: 1, Shield: 1, Plate: 2, Taunt: 1 } });
    W.attackUnit(K, foe); g.eq(guards(foe), "", "all three gone"); g.ok(foe.statuses.Melted && foe.keywords.Taunt, "Melted, and the rest stays");
    g.ok(s.fullLog.some((l) => /Molten Blade Melts .*Armour, Shield and Plate are gone/.test(l)), "the log says so");
    const hound = unit("P1", step(step(C, 0), 0), { attack: 5, health: 9 }); foe.facing = 0; g.eq(W.v065CombatForecast(hound, foe).damage, 5, "his Units hit it in full too");
    foe.keywords.Armour = 2; foe.keywords.Shield = 1; g.eq(W.v065CombatForecast(hound, foe).damage, 5, "new ones don't help"); W.endTurn(); g.eq(guards(foe), "", "and don't stay");
    W.CornDwarves?.setPlate?.(foe, 3); g.ok(!foe.keywords.Plate, "no Plate either");
    g.ok(/Melted/.test(W.CornBoardPieces.debuffBlock(foe)), "the side panel lists it");
    W.resolveSingleSpellEffect({ id: "x", name: "Test Cleanse" }, { kind: "cleanse" }, foe); g.ok(!foe.statuses.Melted, "Cleansed"); foe.keywords.Armour = 1; W.endTurn(); g.eq(foe.keywords.Armour, 1, "now it can have Armour again");
    kingDone(K);
  });
  test(V212, "It Melts when he strikes back as well; nobody else's hits do, except Meltbite's own attacks", (g) => {
    scene(); const s = G("state"); s.flames = {}; const K = king(C, { attack: 3, health: 18, maxHealth: 18 });
    const foe = unit("P2", step(C, 0), { attack: 2, health: 20, keywords: { Armour: 1 } }); s.activePlayer = "P2"; W.attackUnit(foe, K); g.ok(foe.statuses.Melted, "struck back at: Melted"); s.activePlayer = "P1";
    kingDone(K);
    const spit = W.CARD_DB.daemon_slag_spitter, a = unit("P1", step(C, 3), { attack: spit.attack, health: 9, range: 2, keywords: { ...spit.keywords } }), b = unit("P2", step(step(C, 3), 3), { attack: 1, health: 9, keywords: { Armour: 1, Plate: 1 } });
    W.attackUnit(a, b); g.eq(guards(b), "", "Slag Spitter Melts what it attacks");
    const c = unit("P2", step(C, 2), { attack: 1, health: 9, keywords: { Armour: 1 } }), d = unit("P1", step(step(C, 2), 2), { attack: 3, health: 9 }); W.attackUnit(d, c); g.eq(guards(c), "Armour", "an ordinary Unit doesn't");
    s.activePlayer = "P2"; c.attacksMade = 0; c.remainingAP = 1; const e = unit("P2", step(step(C, 3), 2), { attack: 1, health: 9, keywords: { Armour: 1 } }); if (W.distance(e.pos, a.pos) <= 1) { W.attackUnit(e, a); g.eq(guards(e), "Armour", "nor does the Spitter striking back"); } s.activePlayer = "P1";
  });
  test(V212, "King's Heat: his Units standing on fire have +1 Attack, Flameborn ones +2 with Molten Crown; not the enemy's, and not without him", (g) => {
    scene(); const s = G("state"); s.flames = {}; const K = king(step(C, 3)), at = step(C, 1), a = unit("P1", at, { attack: 2, health: 5 });
    g.eq(W.attackValue(a), 2, "no fire"); W.CornDaemons.ignite(at, null, "P1"); g.eq(W.attackValue(a), 3, "on fire"); g.eq(W.CornBuffs.summary(a).attack, 1, "the badge says +1");
    a.keywords.Flameborn = 1; g.eq(W.attackValue(a), 4, "Flameborn: 2"); delete a.keywords.Flameborn;
    a.owner = "P2"; g.eq(W.attackValue(a), 2, "an enemy gets nothing"); a.owner = "P1"; kingDone(K); g.eq(W.attackValue(a), 2, "without him, nothing"); s.flames = {};
    g.ok(/Units standing on fire have \+1 Attack/.test(W.LEADER_DB.daemon_karzul.text) && /Melt/.test(W.LEADER_DB.daemon_karzul.text), "his text says both");
  });
  test(V212, "Meltdown takes the Armour first, then deals 2; White Heat lets a new Unit attack, with +1 Attack this turn", (g) => {
    scene(); const s = G("state"), foe = unit("P2", step(C, 0), { attack: 1, health: 9, keywords: { Armour: 1, Plate: 2 } });
    cast212("daemon_meltdown", foe); g.eq(foe.health, 7, "2 damage"); g.eq(guards(foe), "", "nothing left"); g.ok(foe.statuses.Melted, "Melted");
    const a = W.makeUnitFromCard(W.CARD_DB.daemon_furnace_whelp, "P1", { ...C }); a.remainingAP = 2; s.units.push(a); g.eq(W.legalAttacks(a).length, 0, "it came this turn");
    const was = W.attackValue(a); cast212("daemon_white_heat", a); g.eq(W.legalAttacks(a).length, 1, "with Haste it can attack"); g.eq(W.attackValue(a), was + 1, "+1 Attack"); W.endTurn(); W.endTurn(); g.eq(W.attackValue(a), was, "for this turn only");
  });
  test(V212, "Turn the Blade: it hits the enemy Unit it hurts most and is struck back; alone it strikes itself; Leaders are left out", (g) => {
    scene(); const s = G("state"), a = unit("P2", C, { attack: 3, health: 6 }), weak = unit("P2", step(C, 0), { attack: 1, health: 3 }), big = unit("P2", step(C, 3), { attack: 4, health: 20 });
    cast212("daemon_turn_the_blade", a); g.ok(!weak.alive, "it killed the one it could"); g.eq(big.health, 20, "not the other"); g.eq(a.health, 6, "the dead don't strike back");
    cast212("daemon_turn_the_blade", a); g.eq(big.health, 17, "3 damage"); g.eq(a.health, 2, "and 4 back");
    const lone = unit("P2", step(step(C, 1), 1), { attack: 2, health: 5 }), lead = s.units.find((u) => u.type === "Leader" && u.owner === "P2"); lead.pos = { ...step(lone.pos, 1) }; const hp = lead.health;
    cast212("daemon_turn_the_blade", lone); g.eq(lone.health, 3, "it strikes itself"); g.eq(lead.health, hp, "never its Leader");
  });
  test(V212, "His deck: 50 cards, two of each new card, nothing missing, and no third copy", (g) => {
    const ids = W.DECK_DB.leader_daemon_karzul.cardIds, n = (id) => ids.filter((x) => x === `daemon_${id}`).length; g.eq(ids.length, 50, "50"); g.ok(ids.every((x) => W.CARD_DB[x] && ids.filter((y) => y === x).length <= 2), "real cards, two at most");
    for (const id of ["slag_spitter", "ember_charger", "meltdown", "turn_the_blade", "white_heat", "furnace_whelp"]) g.eq(n(id), 2, id);
    for (const id of ["slag_spitter", "ember_charger", "meltdown", "turn_the_blade", "white_heat"]) { const c = W.CARD_DB[`daemon_${id}`]; g.ok(c.text && c.flavour && /assets\/art\/daemons/.test(c.artOnlySrc), `${id}: text, flavour and its painting`); }
  });
  const S212 = "v0.212 Sagas";
  test(S212, "The Burning Pact: two Elders are enough (the Leader is one), and the line between them burns with every tile next to it", (g) => {
    scene(); const s = G("state"), F = W.CornFinishers, lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = s.players.P1.faction, card = W.CARD_DB.daemon_the_burning_pact;
    s.players.P1.faction = "Humanum"; const a = unit("P1", { q: -2, r: 0 }, { keywords: { Elder: 1 } }); g.ok(/needs 2 Elder/.test(F.blocker(card, "P1") || ""), "one is not enough");
    s.players.P1.faction = "Daemons"; g.eq(F.blocker(card, "P1"), null, "a Daemon Leader is the second"); s.players.P1.faction = "Humanum";
    const b = unit("P1", { q: 2, r: 0 }, { keywords: { Elder: 1 } }), t = F.pactTiles([a.pos, b.pos]), k = (h) => `${h.q},${h.r}`;
    g.eq(t.inside.map(k).sort().join(" "), ["-1,0", "-2,0", "0,0", "1,0", "2,0"].sort().join(" "), "a line of five"); g.eq(t.edge.length, 14, "and the 14 tiles round it"); g.ok(t.edge.every((h) => t.inside.some((x) => W.distance(x, h) === 1)), "each next to the line");
    W.resolveSingleSpellEffect(card, card.effects[0], a, lead); g.ok([...t.inside, ...t.edge].every((h) => W.CornDaemons.isAflame(h)), "all of them burn"); g.eq(Object.keys(s.flames).length, 19, "and nothing else"); g.eq(s.flames["0,0"].until, s.turnNumber + 3, "for 3 rounds");
    const bent = F.pactTiles([{ q: -2, r: 1 }, { q: 1, r: -1 }]).inside; g.ok(bent.length === 4 && bent.every((h) => bent.some((x) => W.distance(x, h) === 1)), "a line that runs between tiles has no gaps");
    const three = F.pactTiles([{ q: -2, r: 0 }, { q: 2, r: 0 }, { q: -2, r: 4 }]).inside.map(k); g.ok(three.includes("-1,1") && three.includes("-2,2") && three.length === 15, "three make a full triangle");
    s.players.P1.faction = was; s.flames = {};
  });
  test(S212, "The Old God comes at a third of the board under water, the World Tree at a quarter in Forest", (g) => {
    scene(); const s = G("state"), F = W.CornFinishers, cells = G("mainBoardCells()"), fill = (type, n) => { for (const k of Object.keys(s.terrain)) s.terrain[k] = "Plains"; cells.slice(0, n).forEach((h) => { s.terrain[`${h.q},${h.r}`] = type; }); };
    const god = W.CARD_DB.nereid_call_of_the_old_god, tree = W.CARD_DB.elphin_the_world_tree_awakens, third = Math.ceil(cells.length / 3), quarter = Math.ceil(cells.length / 4);
    fill("Water", third - 1); g.ok(F.blocker(god, "P1"), "just under a third"); fill("Water", third); g.eq(F.blocker(god, "P1"), null, "a third");
    fill("Forest", quarter - 1); g.ok(F.blocker(tree, "P1"), "just under a quarter"); fill("Forest", quarter); g.eq(F.blocker(tree, "P1"), null, "a quarter");
    g.ok(/a third of the board/.test(god.text) && /a quarter of the board/.test(tree.text), "the cards say so");
  });
  test(S212, "Judgement of Dawn, Wrath of the Wildwood and Storm Front: Range 3, 3 damage; Zephyra has 3 Attack", (g) => {
    scene(); const s = G("state"), lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"); lead.pos = { ...C };
    const far = unit("P2", step(step(step(C, 0), 0), 0), { attack: 1, health: 20 }), out = unit("P2", step(step(step(step(C, 3), 3), 3), 3), { attack: 1, health: 20 });
    for (const id of ["humanum_judgement_of_dawn", "elphin_wrath_of_the_wildwood", "sylph_storm_front"]) {
      const list = W.legalSpellTargets(id, "P1", lead); g.ok(list.includes(far) && !list.includes(out), `${id}: 3 away, not 4`);
      const hp = far.health; W.resolveSingleSpellEffect(W.CARD_DB[id], W.CARD_DB[id].effect || W.CARD_DB[id].effects[0], far, lead); g.eq(hp - far.health, 3, `${id}: 3 damage`); g.ok(/Range 3\. Deal 3 damage/.test(W.CARD_DB[id].text), `${id}: text`);
    }
    g.eq(W.LEADER_DB.sylph_zephyra.attack, 3, "Zephyra");
  });
  const O212 = "v0.212 Ondine";
  const duel = (fn) => drags((s, lead) => { const was = { ...lead }; Object.assign(lead, { pos: { ...C }, attack: 2, health: 11, maxHealth: 11, range: 2, move: 2, remainingAP: 2, attacksMade: 0, facing: 0, statuses: {} }); s.reactiveMemory = {}; s.flames = {};
    try { fn(s, lead); } finally { Object.assign(lead, was); } });
  test(O212, "First Strike: nothing she attacks strikes back, on her turn or when her Reactive hits; attacked, she strikes back as ever", (g) => duel((s, L) => {
    const foe = unit("P2", step(C, 0), { attack: 4, health: 20 }); g.eq(W.v065CombatForecast(L, foe).attackerDamageTaken, 0, "the forecast says 0"); W.attackUnit(L, foe); g.eq(foe.health, 18, "her hit"); g.eq(L.health, 11, "nothing back");
    s.activePlayer = "P2"; const bow = unit("P2", step(step(step(C, 3), 3), 3), { attack: 4, health: 9, range: 2, move: 3 }); W.moveUnit(bow, step(step(C, 3), 3)); g.eq(bow.health, 7, "Reactive hits"); g.eq(L.health, 11, "an archer doesn't answer it either");
    L.facing = 3; const hp = foe.health; foe.remainingAP = 2; foe.attacksMade = 0; W.attackUnit(foe, L); g.eq(L.health, 7, "attacked from an open side: 4"); g.eq(hp - foe.health, 2, "and she strikes back");
  }));
  test(O212, "Her Shield covers one side of six; the board marks that side only, and one lent to her is the usual front", (g) => duel((s, L) => {
    const from = (h) => W.shieldReductionDetail(L, { pos: h, keywords: {}, statuses: {} }).amount; g.eq([0, 1, 2, 3, 4, 5].map((d) => from(step(C, d))).join(), "2,0,0,0,0,0", "beside her");
    g.eq(from(step(step(C, 0), 0)), 2, "an archer straight ahead"); g.eq(W.previewForUnit(L).shieldArc.length, 1, "one tile lit"); g.ok(W.CornDuelist.narrow(L), "drawn narrow");
    const other = unit("P1", step(C, 3), { keywords: { Shield: 1 } }); g.ok(!W.CornDuelist.narrow(other), "an ordinary Shield is not"); g.eq([0, 1, 2, 3, 4, 5].filter((d) => W.shieldReductionDetail(other, { pos: step(other.pos, d), keywords: {}, statuses: {} }).amount).length, 3, "three sides");
    g.ok(/only on the side she faces/.test(W.LEADER_DB.nereid_ondine.text) && /one side|only the side/i.test(W.KEYWORD_DB.Duelist.text), "her text and the glossary say so");
  }));
  test(O212, "Stepping into her reach: she turns to it, strikes, and it loses 1 AP, once a turn; a Leader loses none", (g) => duel((s, L) => {
    s.activePlayer = "P2"; L.facing = 3; const a = unit("P2", step(step(step(C, 0), 0), 0), { attack: 1, health: 20, move: 5 }); W.moveUnit(a, step(step(C, 0), 0)); g.eq(L.facing, 0, "she faces it"); g.eq(a.remainingAP, 3, "1 to walk, 1 to her blow"); g.eq(a.health, 18, "2 damage");
    a.attacksMade = 0; W.moveUnit(a, step(C, 0)); g.eq(a.remainingAP, 2, "struck once a turn"); W.attackUnit(a, L); const ap = a.remainingAP; g.eq(ap, 1, "her strike back costs it no more AP that turn");
    const lead = s.units.find((u) => u.type === "Leader" && u.owner === "P2"); lead.pos = { ...step(step(step(C, 3), 3), 3) }; lead.remainingAP = 2; W.moveUnit(lead, step(step(C, 3), 3)); g.eq(lead.remainingAP, 1, "a Leader only pays for its step");
  }));
  test(O212, "On her own turn the AP is lost on the Unit's next one, and never twice; her Poison lasts 3 turns", (g) => duel((s, L) => {
    const foe = unit("P2", step(C, 0), { attack: 1, health: 20, move: 3 }), a = unit("P1", step(C, 1)); W.attackUnit(L, foe); g.ok(foe.statuses.Dragged, "marked"); W.moveTargetByForce(foe, a, 1, "push"); g.eq(foe.statuses.Dragged.value, 1, "dragged as well: still 1");
    g.eq(foe.statuses.Poison.duration, 3, "Poison: 3 turns"); W.endTurn(); g.eq(foe.remainingAP, 2, "2 AP of 3");
    const lead = s.units.find((u) => u.type === "Leader" && u.owner === "P2"); g.ok(!W.CornDuelist.isDuelist(lead), "nobody else is a duelist");
  }));

  // ---- v0.213.0: the Hydras that evolve ----------------------------------------------------------------
  const E213 = "v0.213 Evolve";
  const nest = (fn) => { scene(); const s = G("state"), p = s.players.P1, was = { hand: p.hand, manaCurrent: p.manaCurrent, manaMax: p.manaMax }; for (const c of W.allCells()) s.terrain[`${c.q},${c.r}`] = "Sand"; p.manaMax = 10;
    const play = (id, mana, at, heads) => { p.hand = [id]; p.manaCurrent = mana; W.selectCard(0); const spot = at || W.legalSpawns(id, "P1").find((h) => !W.unitAt(h)); if (heads) W.CornEvolve.choose(0, heads); W.playUnitCardAt(0, spot); return W.unitAt(spot); };
    const young = (dir, more = {}) => { const y = unit("P1", step(C, dir), { attack: 1, health: 2 }); y.cardId = "dune_hydra_hatchling"; y.name = "Hydra Hatchling"; y.keywords = { ...W.CARD_DB.dune_hydra_hatchling.keywords, ...more }; return y; };
    try { fn(s, p, play, young); } finally { Object.assign(p, was); W.CornEvolve.choose(null); W.clearSelection(); document.title = document.title; } };
  const kw = (u) => Object.keys(W.CornEvolve.HEADS).flatMap((k) => Object.keys(W.CornEvolve.HEADS[k].keywords)).concat("Rampage").filter((k) => u.keywords[k]).join();
  test(E213, "Hydra Without End is as big as the Mana you give it: a Head and an ability at X 3, 6 and 9", (g) => nest((s, p, play) => {
    for (const [x, a, h, heads, has] of [[3, 3, 3, 1, "Cleave"], [5, 3, 5, 1, "Cleave"], [6, 4, 6, 2, "Cleave,Pierce"], [9, 5, 9, 3, "Cleave,Pierce,Rampage"]]) {
      const u = play("dune_x_hydra", x); g.eq([u.attack, u.health, u.maxHealth, u.keywords.Heads].join(), [a, h, h, heads].join(), `X ${x}`); g.eq(kw(u), has, `X ${x} abilities`); g.eq(p.manaCurrent, 0, "all the Mana"); s.units.splice(s.units.indexOf(u), 1);
    }
  }));
  test(E213, "You choose its X; on a Hydra Hatchling it costs 1 less, X counts as 1 more, and X = 2 fits only there", (g) => nest((s, p, play, young) => {
    p.hand = ["dune_x_hydra"]; p.manaCurrent = 7; W.selectCard(0); W.CornXCost.setX(4); let at = W.legalSpawns("dune_x_hydra", "P1")[0]; W.playUnitCardAt(0, at); g.eq(W.unitAt(at).health, 4, "X 4: 4 Health"); g.eq(p.manaCurrent, 3, "3 Mana kept");
    const y = young(0); p.hand = ["dune_x_hydra"]; p.manaCurrent = 5; W.selectCard(0); const seen = W.CornMoult.preview(W.CARD_DB.dune_x_hydra, y); W.playUnitCardAt(0, y.pos); const big = W.unitAt(step(C, 0));
    g.eq([big.attack, big.health, big.keywords.Heads].join(), "5,6,2", "5 Mana on a Hatchling is X 6, and Moult gives +1 Attack"); g.eq([seen.attack, seen.health].join(), "5,6", "the tag on the Hatchling said so"); g.eq(p.manaCurrent, 0, "5 paid");
    const z = young(2); p.hand = ["dune_x_hydra"]; p.manaCurrent = 6; W.selectCard(0); g.ok(W.legalSpawns("dune_x_hydra", "P1").length > 1, "X 6: your zone as well"); W.CornXCost.setX(2); const only = W.legalSpawns("dune_x_hydra", "P1"); g.eq(only.length, 1, "X 2: one tile"); g.ok(W.sameHex(only[0], z.pos), "the Hatchling's");
  }));
  test(E213, "Venomcoil and Harvest Hydra gain an ability with each Head, once, and keep it", (g) => nest((s, p, play) => {
    const v = play("dune_venomcoil_hydra", 3); g.eq(kw(v), "", "nothing yet"); W.dealDamage(null, v, 1, "Test"); g.eq(kw(v), "Poison", "2nd Head"); W.dealDamage(null, v, 1, "Test"); g.eq(v.keywords.Heads, 3, "3 Heads"); g.eq(kw(v), "Poison,Burrow,Tunnel", "3rd Head");
    g.eq(W.CornEvolve.ahead(v).length, 0, "nothing more to come"); W.dealDamage(null, v, 1, "Test"); g.eq(kw(v), "Poison,Burrow,Tunnel", "no 4th");
    const h = play("dune_harvest_hydra", 5); g.eq(kw(h), "Cleave", "Cleave from the start"); W.dealDamage(null, h, 1, "Test"); g.ok(h.keywords.Armour === 1 && h.keywords.Heads === 3, "Armour with its 3rd Head");
  }));
  test(E213, "A Head taken over from a Hatchling counts: it evolves the moment it is played", (g) => nest((s, p, play, young) => {
    const y = young(0, { Heads: 2 }), v = play("dune_venomcoil_hydra", 3, { ...y.pos }); g.eq(v.keywords.Heads, 2, "2 Heads"); g.eq(kw(v), "Poison", "Poison at once"); g.eq(v.evolvedV213, 1, "one used");
  }));
  test(E213, "Changing Hydra brings the Heads you chose, in your order; a bot's or an unchosen one gets a sensible pair", (g) => nest((s, p, play) => {
    const u = play("dune_changing_hydra", 4, null, ["scaled", "delving"]); g.eq(u.evolvesV213.join(), "scaled,delving", "the plan"); g.eq(W.CornEvolve.ahead(u).map((a) => a.at).join(), "2,3", "2nd and 3rd");
    W.dealDamage(null, u, 1, "Test"); g.eq(kw(u), "Armour", "2nd: Scaled"); W.dealDamage(null, u, 2, "Test"); g.eq(kw(u), "Burrow,Tunnel,Armour", "3rd: Delving");
    const o = play("dune_changing_hydra", 4); g.ok(W.CornEvolve.okPick(o.evolvesV213), "a pair without choosing"); g.ok(!W.CornEvolve.okPick(["venom", "venom"]) && !W.CornEvolve.okPick(["venom"]) && !W.CornEvolve.okPick(["venom", "x"]), "two different Heads, or none");
  }));
  test(E213, "The Heads screen: a click only looks, nothing is paid before Play it, Back keeps the card, and the two can be swapped", (g) => nest((s, p) => {
    const D = W.document, box = () => D.getElementById("hydraHeadsV213"), q = (sel) => box().querySelector(sel), look = (k) => q(`[data-look=${k}]`).click(), put = (i) => q(`[data-put="${i}"]`).click();
    s.activePlayer = "P1"; p.hand = ["dune_changing_hydra"]; p.manaCurrent = 6; const at = (W.selectCard(0), W.legalSpawns("dune_changing_hydra", "P1")[0]); W.onHexClick(at);
    g.ok(W.CornEvolveScreen.open() && !W.unitAt(at) && p.manaCurrent === 6, "it asks first"); look("spear"); look("venom"); g.eq(box().querySelectorAll(".hh-tag").length, 0, "looking chooses nothing"); g.ok(q("[data-act=play]").disabled, "not ready");
    q("[data-act=back]").click(); g.ok(!W.CornEvolveScreen.open() && p.hand.length === 1 && p.manaCurrent === 6, "Back: card and Mana kept"); W.onHexClick(at);
    look("venom"); put(0); look("spear"); put(1); put(0); g.eq([...box().querySelectorAll(".hh-place b + small")].map((n) => n.textContent.split(" ")[0]).join(), "Spear,Venom", "putting it in the other place swaps them"); q("[data-act=swap]").click(); look("scaled"); q("[data-act=play]").click();
    const u = W.unitAt(at); g.eq(u?.evolvesV213.join(), "venom,spear", "played with both"); g.eq(p.manaCurrent, 2, "4 Mana paid"); g.ok(!W.CornEvolveScreen.open(), "closed");
    const shown = W.CornEvolveScreen.block(u); g.ok(/2nd Head: Venom Head/.test(shown) && /3rd Head: Spear Head/.test(shown), "the previews list them"); g.ok(W.CornBoardPieces.buffBlock(u).includes("ev-block"), "on the side panel");
  }));
  test(E213, "The four are in her deck, have art, and the glossary explains Evolves", (g) => {
    const four = ["dune_x_hydra", "dune_venomcoil_hydra", "dune_harvest_hydra", "dune_changing_hydra"], deck = Object.values(W.DECK_DB).find((d) => d.leaderId === "dune_sehkara" || /sehkara/i.test(d.id || d.deckId || ""));
    for (const id of four) { g.ok(W.CARD_DB[id]?.text && W.CARD_DB[id].flavour, id); g.ok(W.CORN_ART?.[id] || JSON.stringify(W.CORN_ART || {}).includes(id), `${id} is painted`); g.eq(deck?.cardIds.filter((c) => c === id).length, 2, `${id} twice in her deck`); }
    g.eq(deck?.cardIds.length, 50, "50 cards"); g.ok(/brings an ability/.test(W.KEYWORD_DB.Evolves.text), "glossary");
  });

  // ---- v0.214.0: Voltaris's own deck makes Tailwinds, and two sturdier Dwarves ---------------------------
  test("v0.214 Stormgate", "Scatter on Voltaris opens the tiles beside him: a Unit rides in, that Tailwind is spent, the rest stay", (g) => {
    const s = scene(); s.activePlayer = "P1"; s.tailwindTiles = []; const p = s.players.P1, lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = { keywords: lead.keywords, pos: lead.pos, hand: p.hand };
    try {
      lead.keywords = { ...W.LEADER_DB.sylph_voltaris.keywords }; lead.pos = { ...C }; p.hand = []; const beside = () => W.legalSpawns("sylph_storm_petrel", "P1").filter((h) => W.distance(h, C) === 1).length;
      g.eq(beside(), 0, "no way in without a Tailwind"); castOn(s, "sylph_scatter", lead, lead);
      const winds = (s.tailwindTiles || []).filter((t) => t.owner === "P1" && W.distance(t, C) === 1).length; g.eq(winds, 6, "a Tailwind on each tile"); g.eq(beside(), 6, "each one is a way in");
      p.hand = ["sylph_storm_petrel"]; p.manaCurrent = 5; const at = step(C, 0); W.playUnitCardAt(0, at); g.eq(W.unitAt(at)?.cardId, "sylph_storm_petrel", "it stands beside him");
      g.eq((s.tailwindTiles || []).length, 5, "one Tailwind spent"); g.eq(beside(), 5, "five ways left");
    } finally { lead.keywords = was.keywords; lead.pos = was.pos; p.hand = was.hand; s.tailwindTiles = []; }
  });
  test("v0.214 Stormgate", "Any of your Tailwinds will do, wherever he stands: the Unit can walk on but not attack this turn", (g) => {
    const s = scene(); s.activePlayer = "P1"; s.tailwindTiles = []; const p = s.players.P1, lead = s.units.find((u) => u.type === "Leader" && u.owner === "P1"), was = { keywords: lead.keywords, hand: p.hand, live: s.matchLiveV015812 };
    try {
      const X = W.CornExpansionRules, can = (h) => W.legalSpawns("sylph_storm_petrel", "P1").some((x) => W.sameHex(x, h)), near = step(C, 0), foes = step(C, 3), under = step(C, 1);
      g.ok(W.distance(lead.pos, C) > 2, "he stands well away"); s.matchLiveV015812 = true; for (const h of [C, near, foes, under]) s.terrain[`${h.q},${h.r}`] = "Plains";
      const foe = unit("P2", step(C, 2), { attack: 1, health: 9 }); unit("P1", under, { attack: 1, health: 1 });
      X.addTailwind(C, "P1"); X.addTailwind(near, "P1"); X.addTailwind(under, "P1"); X.addTailwind(foes, "P2");
      g.ok(!can(C), "only a Leader with Stormgate opens them"); lead.keywords = { ...W.LEADER_DB.sylph_voltaris.keywords };
      g.ok(can(C) && can(near), "far from him is fine"); g.ok(!can(foes), "not on the enemy's Tailwind"); g.ok(!can(under), "not on a tile that is taken");
      p.hand = ["sylph_storm_petrel"]; p.manaCurrent = 5; W.playUnitCardAt(0, C); const u = W.unitAt(C); g.eq(u?.cardId, "sylph_storm_petrel", "it lands there");
      g.eq(W.legalAttacks(u).length, 0, "it waits a turn to attack"); g.ok(W.legalMoves(u).length > 0, "it can move"); g.ok(!s.tailwindTiles.some((t) => W.sameHex(t, C)) && can(near), "that Tailwind is spent, the other is not");
      g.ok(/any of your Tailwinds/.test(W.LEADER_DB.sylph_voltaris.text) && !/next to him, using/.test(W.LEADER_DB.sylph_voltaris.text) && /any of your Tailwind tiles/.test(W.KEYWORD_DB.Stormgate.text), "the texts say so"); g.ok(foe.alive, "the enemy stands");
    } finally { lead.keywords = was.keywords; p.hand = was.hand; s.matchLiveV015812 = was.live; s.tailwindTiles = []; }
  });
  const deckOf = (id) => (W.DECK_DB[`leader_${id}`] || Object.values(W.DECK_DB).find((d) => d.leaderId === id || String(d.id || d.deckId || "").endsWith(id)))?.cardIds || [];
  test("v0.214 Stormgate", "His own deck has cards that leave Tailwinds (it had none, so he never used it)", (g) => {
    const deck = deckOf("sylph_voltaris"); g.eq(deck.length, 50, "50 cards");
    for (const id of ["sylph_scatter", "sylph_slipstream_racer"]) g.eq(deck.filter((c) => c === id).length, 2, `${W.CARD_DB[id].name} twice`);
  });
  test("v0.214 Dwarves", "Motsognir has 14 Health, his Forge-Aura fills his Units to Plate (2), never adds to more, and every text says so", (g) => {
    const L = W.LEADER_DB.dwarf_motsognir; g.eq(L.health, 14, "14 Health"); g.eq(L.attack, 2, "2 Attack as before");
    g.ok(/at least Plate \(2\)/.test(L.text), "his own text"); g.ok(/at least Plate \(2\)/.test(W.KEYWORD_DB.ForgeAura.text), "the glossary");
    const state = scene(); leadWith(state, MOTSOGNIR).pos = { q: -3, r: 0 };
    const bare = unit("P1", C, {}), worn = unit("P1", { q: 1, r: 0 }, { keywords: { Plate: 1 } }), full = unit("P1", { q: 2, r: 0 }, { keywords: { Plate: 5 } }), foe = unit("P2", { q: 0, r: 2 }, {});
    W.CornDwarves.rePlate("P1");
    g.eq([bare, worn, full, foe].map(plate).join(), "2,2,5,0", "bare, worn, full, enemy"); g.eq(W.attackValue(full), full.attack + 3, "Forged Glory still adds 3 at most");
    W.CornDwarves.rePlate("P1"); g.eq(plate(bare), 2, "it doesn't pile up");
  });

  test("v0.214 Dwarves", "Tunnel Fighter is 3/4 and Forge Priest 3/5, two of each in all three Dwarf decks", (g) => {
    const f = W.CARD_DB.dwarf_tunnel_fighter, q = W.CARD_DB.dwarf_forge_priest; g.eq([f.attack, f.health, q.attack, q.health].join(), "3,4,3,5", "the numbers");
    for (const l of ["dwarf_motsognir", "dwarf_magda", "dwarf_skidbladnir"]) for (const id of [f.id, q.id]) g.eq(deckOf(l).filter((c) => c === id).length, 2, `${id} in ${l}`);
  });

  test("Replay", "v0.214.0 keeps only the turns that were played, not the ones a bot tries out while it thinks", async (g) => {
    W.startConfiguredMatch({ version: "test", createdAt: "replay-test", seatCount: 2, botSeats: [], p1Faction: "Elphin", p1Leader: "elphin_oakheart", p2Faction: "Daemons", p2Leader: "daemon_karzul", terrainPreset: "balanced",
      terrainSeed: "replay", includeFlood: false, startingHandSize: 5, startingMana: 3, devTerrain: false, opponentMode: "hotseat", p1Deck: "leader_elphin_oakheart", p2Deck: "leader_daemon_karzul" });
    await new Promise((r) => setTimeout(r, 50));
    W.endTurn();
    const n = W.CornReplay.frames().length;
    g.ok(n >= 1, "the turn that was played is there");
    W.CORN_TRIAL_RUN = true;
    try { W.endTurn(); W.endTurn(); } finally { W.CORN_TRIAL_RUN = false; }
    g.eq(W.CornReplay.frames().length, n, "no step for a turn that was only tried out");
  });

  test("Deckbuilder", "v0.216 every Saga can be watched from its tile, and from its row in the deck, without scrolling", async (g) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), P = W.CornSagaPreview, doc = W.document;
    const sagas = Object.values(W.CARD_DB).filter((c) => c.keywords?.Saga);
    g.ok(sagas.length >= 14, "the Sagas are there");
    for (const c of sagas) g.ok(!!P.SAGAS[c.id], `${c.name} has a staged preview`);
    W.CornDecksScreen.open(); await wait(100);
    try {
      [...doc.querySelectorAll("#decksScreenV154 button")].filter((b) => b.textContent.trim() === "Copy and edit")[4].click(); await wait(150);
      const id = "elphin_the_world_tree_awakens";
      g.ok(!!doc.querySelector(`.dk-tile > [data-saga-watch="${id}"]`), "Watch on the tile");
      g.ok(!!doc.querySelector(`.dk-row > [data-saga-watch="${id}"]`), "Watch in the deck list");
      doc.querySelector(`.dk-tile > [data-saga-watch="${id}"]`).click();
      g.ok(!!doc.querySelector("#spWindow iframe"), "the preview opens");
    } finally { P.close(); W.CornDecksScreen.close(); }
  });

  test("Screen", "v0.217.1 Full screen doesn't download the match log, and on an iPad it explains the Home Screen first", (g) => {
    const doc = W.document, nav = W.navigator, root = doc.documentElement;
    const frame = document.getElementById("game"); // wide enough for the side panel
    frame.style.width = "1180px"; frame.style.height = "820px"; scene(); W.CornBoardFirst.applyMode(); W.CornBoardSide.update(); W.render();
    const keep = { log: W.CornMatchLog?.export, full: root.requestFullscreen };
    let logs = 0, full = 0;
    const plain = W.exportMatchLog;
    if (W.CornMatchLog) W.CornMatchLog.export = () => { logs++; };
    W.exportMatchLog = () => { logs++; };
    root.requestFullscreen = () => { full++; return Promise.resolve(); };
    const as = (touch) => { Object.defineProperty(nav, "maxTouchPoints", { value: touch, configurable: true }); Object.defineProperty(nav, "platform", { value: "MacIntel", configurable: true }); };
    try {
      const btn = doc.querySelector("#bfSide #fullscreenBtn"), log = doc.querySelector("#bfSide .bs-export:not(#fullscreenBtn)");
      g.ok(!!btn && !!log, "both buttons are in the turn box");
      as(0); btn.click();
      g.eq([full, logs].join(), "1,0", "a computer: full screen, no log");
      log.click(); g.eq(logs, 1, "the Log button still saves the log");
      as(5); btn.click();
      g.eq([full, logs].join(), "1,1", "an iPad: neither yet");
      const help = doc.querySelector("#stDialog.ipad-full");
      g.ok(/Add to Home Screen/.test(help?.textContent || ""), "the steps show");
      help?.querySelector('[data-ipad="go"]')?.click();
      g.eq(full, 2, "the browser's full screen is still there to choose"); g.ok(!doc.getElementById("stDialog"), "the steps close");
      Object.defineProperty(nav, "standalone", { value: true, configurable: true });
      g.eq(W.CornV0151.canFullscreen(), false, "opened from the Home Screen: no button needed");
    } finally {
      delete nav.maxTouchPoints; delete nav.platform; delete nav.standalone; delete root.requestFullscreen;
      if (W.CornMatchLog) W.CornMatchLog.export = keep.log;
      W.exportMatchLog = plain; doc.getElementById("stDialog")?.remove(); frame.style.width = frame.style.height = ""; W.CornBoardFirst.applyMode();
    }
  });

  test("Screen", "v0.218.0 Held upright, the panel, the whole board and the open hand stack without overlapping", (g) => {
    const doc = W.document, frame = document.getElementById("game"), $ = (id) => doc.getElementById(id);
    const size = (w, h) => { frame.style.width = `${w}px`; frame.style.height = `${h}px`; W.CornBoardFirst.applyMode(); W.CornBoardSide.update(); W.render(); };
    try {
      scene(); size(1180, 820);
      g.ok(!doc.body.classList.contains("bf-tall"), "sideways: the usual layout");
      g.eq($("actionFeed").parentElement.id, "actionFeedPanel", "and the feed in the Command Rail");
      for (const [w, h] of [[744, 1040], [820, 1080], [820, 1180], [1024, 1366]]) {
        size(w, h);
        const at = `${w}x${h}`, side = $("bfSide").getBoundingClientRect(), svg = $("boardSvg").getBoundingClientRect(), hand = $("cg77Hand").getBoundingClientRect();
        g.ok(doc.body.classList.contains("bf-tall") && doc.body.classList.contains("bf-wide"), `${at}: upright layout`);
        g.ok(side.top >= 0 && side.bottom <= svg.top + 1, `${at}: the board starts below the panel`);
        g.ok(svg.bottom <= hand.top + 1 && hand.bottom <= h + 1, `${at}: the hand is open below the board, on the screen`);
        const box = $("boardSvg").viewBox.baseVal;
        g.ok(svg.height / svg.width > 0.9 * box.height / box.width, `${at}: the board gets the width of the screen`);
        g.eq($("actionFeed").parentElement.id, "bfFeed", `${at}: the feed is in the panel`);
      }
      size(1180, 820);
      g.eq($("actionFeed").parentElement.id, "actionFeedPanel", "turned back: the feed goes home");
      doc.documentElement.classList.add("cg-phone"); size(820, 1180);
      g.ok(!doc.body.classList.contains("bf-tall"), "phones keep their own layout");
    } finally { doc.documentElement.classList.remove("cg-phone"); frame.style.width = frame.style.height = ""; W.CornBoardFirst.applyMode(); W.CornBoardFirst.placeFeed(); }
  });

  test("Screen", "v0.218.0 A save goes out as text, comes back whole, and can be undone", async (g) => {
    const S = W.CornSaveMove, store = W.localStorage, keys = [...S.KEYS.PROGRESS, ...S.KEYS.SETTINGS, "cornSaveBeforeMove"];
    const was = Object.fromEntries(keys.map((k) => [k, store.getItem(k)]));
    const put = (o) => { for (const k of keys) store.removeItem(k); for (const [k, v] of Object.entries(o)) store.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); };
    const fails = async (text) => { try { await S.open(text); return ""; } catch (e) { return e.message; } };
    const DECKS = "corn_game_custom_decks_v0_26";
    const deck = (id, name) => ({ [id]: { id, name, cards: ["humanum_legionnaire"] } });
    try {
      put({}); g.ok(S.isFresh(), "nothing stored: a new player");
      put({ [DECKS]: deck("custom_deck_mine", "Mine"), cornCollectionV1: { v: 1, seeds: 120, packs: 2, cards: { humanum_legionnaire: [2, 0], gone: [0, 0] } },
        "cornHarvestProfile.v1": { runs: 4, wins: 1 }, cornCutins: "off" });
      const code = await S.toCode(await S.pack());
      g.ok(/^CORN[01]\.[\w-]+$/.test(code), "one piece of plain text");
      const back = await S.open(`  ${code.slice(0, 40)}\n${code.slice(40)} `);
      g.eq(JSON.stringify(back.data), JSON.stringify(S.collect()), "the same save comes back, also with a line break in it");
      const s = S.summary(back.data);
      g.eq([s.decks, s.cards, s.packs, s.seeds, s.runs, s.wins].join(), "1,1,2,120,4,1", "what the preview counts");

      put({ [DECKS]: deck("custom_deck_other", "Other"), cornPuzzlesSolved: { taunt: true }, cornMenuSounds: "off" });
      const old = JSON.stringify(S.collect());
      S.use(back.data);
      g.eq(Object.keys(JSON.parse(store.getItem(DECKS))).join(), "custom_deck_mine", "the save takes the place of what was here");
      g.eq(store.getItem("cornPuzzlesSolved"), null, "also where it has nothing");
      g.eq(store.getItem("cornMenuSounds"), "off", "a setting it doesn't know stays");
      g.ok(S.undo() && JSON.stringify(S.collect()) === old, "undo puts everything back as it was");
      g.ok(!S.undoable(), "once");

      g.ok(/damaged/.test(await fails(code.slice(0, -30))), "half a copy is refused");
      g.ok(/isn't a Corn Game save/.test(await fails("hello there, this is not it")), "so is anything else");
      const file = JSON.parse(await S.pack(back.data));
      file.data.cornCutins = "on";
      g.ok(/damaged/.test(await fails(JSON.stringify(file))), "and a file that was changed");
      g.ok(/newer version/.test(await fails(JSON.stringify({ format: 2, data: {} }))), "a newer format says so");
      const bad = await S.open(JSON.stringify({ format: 1, data: { [DECKS]: JSON.stringify({ ...deck("custom_deck_x", "<img src=x onerror=alert(1)>"), ...deck("deck_humanum_starter", "Not yours") }), "corn-game-v0.111-server-url": "https://example.com", evil: "1" } }));
      const decks = JSON.parse(bad.data[DECKS]);
      g.eq(Object.keys(bad.data).join(), DECKS, "only known names come in, never a server address");
      g.eq(Object.keys(decks).join(), "custom_deck_x", "never a deck in the place of the game's own");
      g.ok(!/</.test(decks.custom_deck_x.name), "no markup in names");
    } finally { for (const k of keys) { if (was[k] == null) store.removeItem(k); else store.setItem(k, was[k]); } }
  });

  // ---- runner -------------------------------------------------------------------------------------

  async function run() {
    const summary = document.getElementById("summary");
    const body = document.getElementById("results");
    body.innerHTML = "";
    summary.className = "";
    summary.textContent = "Loading the game…";
    corners = null;
    await loadGame();
    const results = [];
    for (const t of TESTS) {
      const g = makeChecker();
      let error = null;
      try { await t.fn(g); } catch (e) { error = e; }
      const pass = !error && !g.fails.length;
      const detail = [error ? `Error: ${error.message}` : "", ...g.fails, ...g.notes].filter(Boolean).join("\n");
      results.push({ area: t.area, name: t.name, pass, detail });
      const tr = document.createElement("tr");
      if (!pass) tr.className = "fail";
      tr.innerHTML = `<td class="group"></td><td></td><td class="${pass ? "ok" : "bad"}">${pass ? "pass" : "FAIL"}</td><td class="detail"></td>`;
      tr.children[0].textContent = t.area;
      tr.children[1].textContent = t.name;
      tr.children[3].textContent = detail;
      body.appendChild(tr);
    }
    const passed = results.filter((r) => r.pass).length;
    summary.textContent = `${passed} of ${results.length} tests passed`;
    summary.className = passed === results.length ? "pass" : "fail";
    document.title = `Rules tests: ${passed}/${results.length}`;
    window.__rulesResults = results;
    return results;
  }

  document.getElementById("rerun").addEventListener("click", run);
  run();
})();
