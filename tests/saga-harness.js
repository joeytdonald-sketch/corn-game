// Local test helper for saga-board.js (not loaded by the game): stages each Finisher on a real board
// and steps the effect frame by frame. In the page console: await import("/tests/saga-harness.js"),
// then __sagaStage("legion") etc., __adv(ms) to step, __fake(false) when done.
(function () {
  const rpn = performance.now.bind(performance), rraf = window.requestAnimationFrame.bind(window);
  const clk = (window.__clk = { now: rpn(), q: [] });
  window.__fake = (on) => {
    if (on) { clk.now = rpn(); performance.now = () => clk.now; window.requestAnimationFrame = (f) => { clk.q.push(f); return 0; }; }
    else { performance.now = rpn; window.requestAnimationFrame = rraf; }
  };
  window.__adv = (ms) => { const end = clk.now + ms; while (clk.now < end) { clk.now += 16; clk.q.splice(0).forEach((f) => { try { f(clk.now); } catch (e) { console.warn(e); } }); } };
  const S = () => window.eval("state");
  function scene() {
    const state = S(), cells = allCells();
    const far = cells.slice().sort((a, b) => distance(b, { q: 0, r: 0 }) - distance(a, { q: 0, r: 0 }));
    const a = far[0], b = far.find((c) => distance(a, c) >= 8) || far[1];
    state.units = state.units.filter((u) => u.type === "Leader" && (u.owner === "P1" || u.owner === "P2"));
    for (const l of state.units) { l.alive = true; l.health = l.maxHealth; l.statuses = {}; l.pos = { ...(l.owner === "P1" ? a : b) }; l.remainingAP = l.move; l.attacksMade = 0; }
    for (const k of Object.keys(state.terrain)) state.terrain[k] = "Plains";
    state.floodBaseTerrain = {}; state.flames = {}; state.buildings = []; state.winner = null; state.activePlayer = "P1"; state.turnNumber = 5;
    return state;
  }
  let serial = 0;
  function unit(owner, pos, st = {}) {
    const card = st.card ? CARD_DB[st.card] : { id: `test_${st.name || "u"}_${++serial}`, name: st.name || `Test ${serial}`, attack: st.attack ?? 2, health: st.health ?? 5, move: 2, range: 1, keywords: st.keywords || {} };
    const u = makeUnitFromCard(card, owner, pos); delete u.arrivedV015812; S().units.push(u); return u;
  }
  function cast(cardId, source, target) {
    const p = S().players.P1; p.manaMax = 12; p.manaCurrent = 12; p.hand.push(cardId);
    const i = p.hand.length - 1; chooseSpellSource(i, source);
    if (target && window.eval("mode") === "spell_target") playSpellOnTarget(i, target);
  }
  const lead = (seat) => S().units.find((u) => u.type === "Leader" && u.owner === seat);
  const D = () => window.eval("DIRECTIONS");
  // fill a share of the board with a terrain, nearest the given tile first
  function cover(terrain, share, near = { q: 0, r: 0 }) {
    const cells = allCells().slice().sort((a, b) => distance(a, near) - distance(b, near));
    const n = Math.ceil(cells.length * share) + 2;
    for (const c of cells.slice(0, n)) S().terrain[`${c.q},${c.r}`] = terrain;
  }
  const STAGES = {
    legion() {
      const state = scene(), C = { q: 0, r: 0 }, foe = lead("P2"); foe.pos = { q: 4, r: -8 };
      let best = 0; D().forEach((d, i) => { if (distance(add(C, d), foe.pos) < distance(add(C, D()[best]), foe.pos)) best = i; });
      const side = (k) => D()[(best + k) % 6];
      const row = [C, add(C, side(2)), add(C, side(4)), add(add(C, side(2)), side(2))].map((p, i) => unit("P1", p, { name: `Legionary ${i}`, health: 9 }));
      lead("P1").pos = add(add(C, side(4)), side(4));
      unit("P2", add(add(C, D()[best]), D()[best]), { name: "Raider", health: 6 });
      state.legionDirV01589 = best;
      return () => cast("humanum_legions_march", lead("P1"), row[0]);
    },
    tree() {
      scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 };
      cover("Forest", .32, { q: 0, r: 0 });
      return () => cast("elphin_the_world_tree_awakens", L, L);
    },
    god() {
      scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 };
      cover("Water", .52, { q: 0, r: 0 });
      return () => cast("nereid_call_of_the_old_god", L, L);
    },
    pact() {
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 0 };
      const e = [{ q: -2, r: -1 }, { q: 2, r: -2 }, { q: 1, r: 2 }].map((p) => unit("P1", p, { card: "daemon_elder_of_cinders" }));
      unit("P2", { q: 0, r: 0 }, { name: "Trapped", health: 9 });
      return () => cast("daemon_the_burning_pact", L, e[0]);
    },
    wrath() {
      scene(); const L = lead("P1"); L.pos = { q: -1, r: 0 };
      const p1 = S().players.P1; p1.graveyard = p1.graveyard || []; const sp = Object.values(CARD_DB).find((c) => c.type === "Spell" && c.faction === "Sylphs" && !c.finisher).id; for (let i = 0; i < 10; i++) p1.graveyard.push(sp);
      const foes = [{ q: 1, r: -1 }, { q: 2, r: -1 }, { q: 3, r: -2 }, { q: 2, r: 0 }].map((p, i) => unit("P2", p, { name: `Foe ${i}`, health: 14 }));
      return () => cast("sylph_heavens_wrath", L, foes[0]);
    },
    desert() {
      scene(); const L = lead("P1"); L.pos = { q: -2, r: 2 };
      cover("Sand", .34, { q: 0, r: 0 });
      [{ q: 1, r: -1 }, { q: 0, r: 1 }, { q: 2, r: 0 }].forEach((p, i) => unit("P2", p, { name: `Raider ${i}`, health: 6 }));
      return () => cast("dune_the_desert_reclaims", L, L);
    }
  };
  // stage(kind, real): real = run on the real clock (close-up then board effect); builds the scene, renders it, then casts the Finisher under the fake clock
  window.__sagaStage = async (kind, real) => {
    __fake(false);
    document.getElementById("lbTurnCall")?.remove();
    const go = STAGES[kind]();
    render(); await new Promise((r) => setTimeout(r, 200)); render();
    if (real) { go(); render(); return { log: S().log.slice(-3) }; }
    __fake(true); go(); render(); __adv(32);
    return { log: S().log.slice(-3) };
  };
})();
