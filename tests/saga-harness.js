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
    rootspread() {
      const state = scene(), T = { q: 0, r: 1 };
      cover("Forest", .08, T);
      const tree = unit("P1", T, { card: "elphin_the_world_tree" }); tree.rootRadius = 1;
      const foes = [{ q: 3, r: -2 }, { q: -3, r: 4 }, { q: 2, r: 2 }].map((p, i) => unit("P2", p, { name: `Foe ${i}`, health: 8 }));
      state.activePlayer = "P2";
      return () => startTurn("P1");
    },
    abyss() {
      const state = scene(), G = { q: -1, r: 1 }, F = { q: 3, r: -2 };
      cover("Water", .06, F);
      const god = unit("P1", G, { card: "nereid_the_old_god" }); god.statuses = {}; god.remainingAP = god.move; god.attacksMade = 0;
      const foe = unit("P2", F, { name: "Raider", health: 30 });
      state.activePlayer = "P1";
      return () => attackUnit(god, foe);
    },
    wake() {
      const state = scene(), G = { q: 0, r: 0 };
      cover("Water", .15, G);
      const god = unit("P1", G, { card: "nereid_the_old_god" }); god.statuses.Slumber = { name: "Slumber", value: 0 };
      state.activePlayer = "P2";
      return () => startTurn("P1");
    },
    tideflow() {
      const state = scene(), G = { q: 0, r: 0 };
      cover("Water", .05, { q: -4, r: 2 });
      unit("P1", G, { card: "nereid_deluge_priestess" });
      state.activePlayer = "P2";
      return () => startTurn("P1");
    },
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
    pactline() { // v0.212.0: the Leader and one Elder
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 1 };
      unit("P1", { q: 3, r: -1 }, { card: "daemon_elder_of_cinders" });
      [[0, 0], [-1, 1], [1, -1], [1, 1]].forEach(([q, r], i) => unit("P2", { q, r }, { name: `Raider ${i + 1}`, health: 9 }));
      return () => cast("daemon_the_burning_pact", L, L);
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
  // v0.211.0 the three Dwarf Sagas
  Object.assign(STAGES, {
    hammers() {
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 2 }; delete L.keywords.Plate;
      [["dwarf_gate_warden", -1, 1, 3], ["dwarf_hammer_thane", -2, 0, 2], ["dwarf_halls_guardian", -1, 2, 3], ["dwarf_oathkeeper", -3, 3, 1]].forEach(([card, q, r, n]) => { unit("P1", { q, r }, { card }).keywords.Plate = n; });
      const foe = unit("P2", { q: 1, r: 0 }, { name: "Siege Ogre", attack: 5, health: 14 }); unit("P2", { q: 3, r: -1 }, { name: "Raider", health: 5 });
      return () => cast("dwarf_every_hammer_at_once", L, foe);
    },
    hold() {
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 2 };
      unit("P1", { q: -1, r: 0 }, { card: "dwarf_steam_behemoth" }); unit("P1", { q: 1, r: 1 }, { card: "dwarf_iron_ram" });
      [[0, -1], [0, 1], [2, 0], [3, -2], [-1, 3]].forEach(([q, r], i) => unit("P2", { q, r }, { name: `Raider ${i + 1}`, health: 6 }));
      return () => cast("dwarf_the_hold_is_sealed", L, L);
    },
    collapse() {
      const s = scene(), L = lead("P1"); L.pos = { q: -3, r: 2 };
      for (const k of ["0,0", "2,-1", "1,1", "3,1"]) s.terrain[k] = "Mountain";
      [[1, 0], [-1, 1], [3, -2], [3, 0], [-2, -1]].forEach(([q, r], i) => unit("P2", { q, r }, { name: `Raider ${i + 1}`, health: 8 }));
      return () => cast("dwarf_bring_down_the_mountain", L, L);
    },
  });
  // v0.186.9 the big area spells
  const pack = () => [{ q: 2, r: -1 }, { q: 3, r: -1 }, { q: 2, r: 0 }, { q: 3, r: -2 }].map((p, i) => unit("P2", p, { name: `Foe ${i}`, health: 9 }));
  Object.assign(STAGES, {
    conflagration() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("daemon_conflagration", L, f[0]); },
    wildwood() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("elphin_wrath_of_the_wildwood", L, f[0]); },
    dawn() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("humanum_judgement_of_dawn", L, f[0]); },
    stormfront() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("sylph_storm_front", L, f[0]); },
    sandstorm() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 }; pack(); return () => { const p = S().players.P1; p.manaMax = 12; p.manaCurrent = 12; p.hand.push("dune_great_sandstorm"); const i = p.hand.length - 1; chooseSpellSource(i, L); playSpellOnTile(i, { q: 2, r: -1 }); }; }
  });
  // stage(kind, real): real = run on the real clock (close-up then board effect); builds the scene, renders it, then casts the Finisher under the fake clock
  window.__sagaStage = async (kind, real) => {
    __fake(false);
    document.getElementById("lbTurnCall")?.remove();
    const go = STAGES[kind]();
    // cast from that faction's own Leader (the match may have started with any Leader)
    const own = { abyss: "nereid_leader", rootspread: "elphin_oakheart", tideflow: "nereid_leader", wake: "nereid_leader", legion: "humanum_darius", tree: "elphin_oakheart", god: "nereid_leader", pact: "daemon_karzul", pactline: "daemon_karzul", wrath: "sylph_zephyra", desert: "dune_yusef", conflagration: "daemon_malgrith", wildwood: "elphin_oakheart", dawn: "humanum_darius", stormfront: "sylph_voltaris", sandstorm: "dune_yusef", hammers: "dwarf_motsognir", hold: "dwarf_motsognir", collapse: "dwarf_magda" }[kind];
    const L = lead("P1");
    const def = window.LEADER_DB?.[own];
    if (own && L && L.cardId !== own && def) { const n = v025LeaderUnit(own, "P1", L.pos); const { id, pos } = L; for (const k of Object.keys(L)) delete L[k]; Object.assign(L, n, { id, pos }); delete L.arrivedV015812; L.remainingAP = L.move; }
    if (own && def) { const P = S().players.P1; P.leaderId = own; P.faction = def.faction || P.faction; P.name = `P1 — ${P.faction}`; }
    render(); await new Promise((r) => setTimeout(r, 200)); render();
    if (real) { go(); render(); return { log: S().log.slice(-3) }; }
    __fake(true); go(); render(); __adv(32);
    return { log: S().log.slice(-3) };
  };
})();

// demo(): a small panel with one button per Finisher; each plays on the real clock (close-up, then the board effect)
window.__sagaDemo = () => {
  document.getElementById("sagaDemo")?.remove();
  const box = document.createElement("div"); box.id = "sagaDemo";
  box.style.cssText = "position:fixed;left:12px;top:50%;transform:translateY(-50%);z-index:200;display:flex;flex-direction:column;gap:6px;padding:10px;background:rgba(20,16,12,.92);border:1px solid #a8864a;border-radius:10px;font:600 13px Georgia,serif;color:#f0d28c";
  box.innerHTML = "<div style='margin-bottom:2px'>Play a Finisher</div>";
  for (const [kind, label] of [["rootspread", "World Tree: Rootspread (each turn)"], ["wake", "Old God wakes (after Slumber)"], ["abyss", "Old God attacks (Abyssal Reach)"], ["tideflow", "Deluge Priestess: Tideflow (each turn)"], ["legion", "Legion's March"], ["tree", "The World Tree Awakens"], ["god", "Call of the Old God"], ["pact", "The Burning Pact"], ["wrath", "Heaven's Wrath"], ["desert", "The Desert Reclaims"], ["conflagration", "Conflagration (new)"], ["wildwood", "Wrath of the Wildwood (new)"], ["dawn", "Judgement of Dawn (new)"], ["stormfront", "Storm Front (new)"], ["sandstorm", "Great Sandstorm (new)"], ["hammers", "Every Hammer at Once"], ["hold", "The Hold Is Sealed"], ["collapse", "Bring Down the Mountain"]]) {
    const b = document.createElement("button"); b.textContent = label;
    b.style.cssText = "text-align:left;padding:7px 10px;border-radius:7px;border:1px solid #6a5430;background:#2b2216;color:#f3e6c4;font:inherit;cursor:pointer";
    b.onclick = async () => { if (window.CornCutins?.busy?.() || window.CornSagaBoard?.busy?.()) return; document.getElementById("lbTurnCall")?.remove(); await __sagaStage(kind, true); document.getElementById("lbTurnCall")?.remove(); };
    box.appendChild(b);
  }
  document.body.appendChild(box);
};
