// v0.167 — Puzzles: four one-turn challenges, each teaching a rule that sets this game apart
// (Shield facing, Taunt, Flood, Mana Wells). Each is a real match with a board set up by hand;
// the other side never moves. Solve it on this turn, or press End Turn to see why it failed.
// Opened from the title screen ("Puzzles") or Settings.
(function () {
  "use strict";
  if (typeof state === "undefined" || typeof startConfiguredMatch !== "function") return;
  const KEY = "cornPuzzlesSolved";
  const solved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const C = { q: 0, r: 0 };
  const at = (h, dir, n = 1) => { let p = { ...h }; for (let i = 0; i < n; i++) p = add(p, DIRECTIONS[dir]); return p; };

  // Place a Unit from a real card, with optional stat changes. It stands ready to act.
  function place(cardId, owner, pos, over = {}) {
    const card = { ...CARD_DB[cardId], ...over, keywords: { ...(CARD_DB[cardId]?.keywords || {}), ...(over.keywords || {}) } };
    const u = makeUnitFromCard(card, owner, pos);
    delete u.arrivedV015812;
    if (over.facing != null) u.facing = over.facing;
    state.units.push(u);
    return u;
  }
  const leader = (seat) => state.units.find((u) => u.type === "Leader" && u.owner === seat);
  function setLeader(seat, pos, health, facing) {
    const l = leader(seat);
    l.pos = { ...pos };
    l.health = health;
    l.statuses = {};
    l.remainingAP = l.move;
    l.attacksMade = 0;
    if (facing != null) l.facing = facing;
    return l;
  }
  const facingTo = (from, to) => directionToAdjacent(from, to);

  const PUZZLES = [
    {
      id: "shield", title: "Around the Shield", teaches: "Shield facing",
      p1: ["Humanum", "humanum_seraphine"], p2: ["Humanum", "humanum_darius"],
      goal: "Defeat Emperor Darius this turn.",
      brief: "Darius has 3 Health left and a Shield raised towards your Legionnaire. A Shield blocks 2 from the three hexes in front of it, and nothing from the side or behind.",
      hint: "Hitting him from the front deals only 2. Walk round to his side first.",
      setup() {
        const darius = setLeader("P2", C, 3);
        const front = at(C, 3);
        darius.facing = facingTo(C, front);
        place("humanum_legionnaire", "P1", front, { attack: 3, health: 6, move: 3 });
        setLeader("P1", at(C, 3, 5), 11);
      },
      check: () => state.winner === "P1"
    },
    {
      id: "taunt", title: "Through the Guard", teaches: "Taunt",
      p1: ["Humanum", "humanum_darius"], p2: ["Daemons", "daemon_malgrith"],
      goal: "Defeat Malgrith this turn.",
      brief: "Malgrith has 3 Health. His Briar Warden has Taunt: any of your Units next to it can only attack the Warden.",
      hint: "Your Longbowman stands out of the Warden's reach, so it can shoot anything. Use it to clear the way for the Legionnaire.",
      setup() {
        setLeader("P2", C, 3);
        const warden = at(C, 0);
        place("elphin_briar_warden", "P2", warden, { attack: 2, health: 2, keywords: { Forestwalk: 0, Verdant: 0 } });
        // Next to both Malgrith and the Warden.
        place("humanum_legionnaire", "P1", at(C, 1), { attack: 3, health: 6, move: 1 });
        place("humanum_longbowman", "P1", at(warden, 4, 2), { attack: 2, health: 3, move: 1, range: 2 });
        setLeader("P1", at(C, 3, 5), 12);
      },
      check: () => state.winner === "P1"
    },
    {
      id: "flood", title: "Call the Flood", teaches: "Water and Flood",
      p1: ["Nereids", "nereid_leader"], p2: ["Daemons", "daemon_karzul"],
      goal: "Defeat Karzul this turn.",
      brief: "Karzul has 3 Health, across a Water tile. Water costs 2 AP to enter, and attacking costs 1, so your Raider can't do both. Flood counts as Water but costs only 1 AP.",
      hint: "Select Call the Flood, cast it from your Raider onto the Water tile, then go through.",
      setup() {
        const water = at(C, 3);
        const raider = at(water, 3);
        setLeader("P2", C, 3);
        // Mountains all round, so the Water tile is the only way in.
        for (const d of [0, 1, 2, 4, 5]) { const h = at(C, d); if (isPlayableCell(h)) state.terrain[key(h.q, h.r)] = Terrain.MOUNTAIN; }
        for (const d of [1, 2, 4, 5]) { const h = at(water, d); if (isPlayableCell(h) && distance(h, raider) > 0) state.terrain[key(h.q, h.r)] = Terrain.MOUNTAIN; }
        state.terrain[key(water.q, water.r)] = Terrain.WATER;
        place("nereid_tidecaller", "P1", raider, { name: "Reef Raider", attack: 3, health: 5, move: 2, range: 1, keywords: { Waterwalk: 0, Floodwalk: 0 } });
        setLeader("P1", at(raider, 3, 3), 12);
        const p1 = state.players.P1;
        p1.hand = ["nereid_call_flood"];
        p1.manaCurrent = 2;
        p1.manaMax = 2;
      },
      check: () => state.winner === "P1"
    },
    {
      id: "wells", title: "Both Wells", teaches: "Mana Wells",
      p1: ["Elphin", "elphin_nyxa"], p2: ["Sylphs", "sylph_zephyra"],
      goal: "End your turn with a Unit on each Mana Well.",
      brief: "A Unit or Leader standing on a Mana Well gives you +1 Mana at the start of every turn. Each of your scouts can reach only one of the two Wells.",
      hint: "Send each scout to the Well it can reach, then press End Turn.",
      setup() {
        const wells = v061ManaWells().map((w) => w.pos);
        setLeader("P2", { q: 0, r: -5 }, 12);
        setLeader("P1", { q: 0, r: 5 }, 12);
        const left = wells[0], right = wells[1];
        // Two hexes from its own Well, far from the other one.
        place("elphin_thorn_scout", "P1", { q: left.q, r: left.r + 2 }, { name: "Grove Scout", attack: 1, health: 3, move: 2 });
        place("elphin_thorn_scout", "P1", { q: right.q, r: right.r - 2 }, { name: "River Scout", attack: 1, health: 3, move: 2 });
      },
      checkOnEnd: () => v061ManaWells().every((w) => state.units.some((u) => u.alive && u.owner === "P1" && sameHex(u.pos, w.pos)))
    }
  ];

  let active = null;
  function start(id) {
    const pz = PUZZLES.find((p) => p.id === id);
    if (!pz) return;
    document.getElementById("pzMenu")?.remove();
    window.CornTitle?.hide?.();
    const box = document.getElementById("setupBotOpponent");
    const was = box ? box.checked : null;
    if (box) box.checked = true;
    const cfg = {
      version: "puzzle", createdAt: new Date().toISOString(),
      p1Faction: pz.p1[0], p1Leader: pz.p1[1], p2Faction: pz.p2[0], p2Leader: pz.p2[1],
      terrainPreset: "balanced", terrainSeed: `puzzle-${pz.id}`, includeFlood: false,
      startingHandSize: 0, startingMana: 3, devTerrain: false,
      p1Deck: `leader_${pz.p1[1]}`, p2Deck: `leader_${pz.p2[1]}`,
      opponentMode: "bot", botControls: "P2", botSeats: ["P2"], seatCount: 2, puzzle: pz.id
    };
    try { startConfiguredMatch(cfg); } finally { if (box && was !== null) box.checked = was; }
    // The board, by hand.
    state.units = state.units.filter((u) => u.type === "Leader" && (u.owner === "P1" || u.owner === "P2"));
    for (const k of Object.keys(state.terrain)) state.terrain[k] = Terrain.PLAINS;
    state.floodBaseTerrain = {};
    state.flames = {};
    state.buildings = [];
    state.winner = null;
    state.activePlayer = "P1";
    state.turnNumber = 5;
    for (const seat of ["P1", "P2"]) {
      const p = state.players[seat];
      p.hand = [];
      p.manaMax = 0;
      p.manaCurrent = 0;
    }
    pz.setup();
    for (const u of state.units) if (u.owner === "P1") { u.remainingAP = u.move; u.attacksMade = 0; }
    active = pz;
    try { selectedUnitId = null; selectedCardIndex = null; } catch {}
    for (const id of ["msVs", "msHowTo", "msHint", "cgRotatePrompt"]) document.getElementById(id)?.remove();
    setTimeout(() => { document.getElementById("msVs")?.remove(); document.getElementById("msHowTo")?.remove(); }, 50);
    try { setMessage(`Puzzle: ${pz.goal}`); } catch {}
    render();
    panel();
  }
  function panel(result) {
    let el = document.getElementById("pzPanel");
    if (!active) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "pzPanel"; document.body.appendChild(el); }
    const pz = active;
    el.className = result || "";
    el.innerHTML = `<div class="pz-tag">Puzzle · ${esc(pz.teaches)}</div><b>${esc(pz.title)}</b><p class="pz-goal">${esc(pz.goal)}</p>
      ${result === "won" ? `<p class="pz-res">Solved! ${PUZZLES.every((p) => solved()[p.id]) ? "That's every puzzle." : ""}</p>` : result === "lost" ? `<p class="pz-res">Not this time. ${esc(pz.hint)}</p>` : `<p>${esc(pz.brief)}</p><details><summary>Hint</summary><p>${esc(pz.hint)}</p></details>`}
      <div class="pz-row"><button type="button" data-pz="retry">${result ? "Try again" : "Restart"}</button>${result === "won" ? nextBtn(pz) : ""}<button type="button" class="ghost" data-pz="menu">All puzzles</button><button type="button" class="ghost" data-pz="quit">Main menu</button></div>`;
  }
  function nextBtn(pz) {
    const i = PUZZLES.indexOf(pz);
    return PUZZLES[i + 1] ? `<button type="button" data-pz="go" data-id="${PUZZLES[i + 1].id}">Next: ${esc(PUZZLES[i + 1].title)}</button>` : "";
  }
  function win() {
    const s = solved(); s[active.id] = 1; localStorage.setItem(KEY, JSON.stringify(s));
    panel("won");
    try { window.CornSoundMotion?.play?.("fanfare"); } catch {}
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pz]");
    if (!b) return;
    const a = b.dataset.pz;
    if (a === "retry") start(active.id);
    if (a === "go") start(b.dataset.id);
    if (a === "menu") menu();
    if (a === "quit") { active = null; panel(); if (window.CornTitle?.show) window.CornTitle.show(); else showSetupScreen(true); }
  });
  // Ending the turn finishes the attempt: the other side never plays.
  if (typeof endTurn === "function" && !endTurn.__puzzle) {
    const prev = endTurn;
    endTurn = function () {
      if (active && state.matchSetup?.puzzle === active.id) {
        if (state.winner) return;
        if (active.checkOnEnd?.()) win(); else panel("lost");
        return;
      }
      return prev.apply(this, arguments);
    };
    endTurn.__puzzle = true;
  }
  if (typeof render === "function" && !render.__puzzle) {
    const prev = render;
    render = function () {
      const out = prev.apply(this, arguments);
      try {
        if (active && state.matchSetup?.puzzle !== active.id) { active = null; panel(); }
        else if (active?.check && active.check() && !document.querySelector("#pzPanel.won")) win();
        if (active) document.getElementById("vicScreen")?.remove();
      } catch (error) { console.warn("Puzzle:", error); }
      return out;
    };
    render.__puzzle = true;
  }
  function menu() {
    document.getElementById("pzMenu")?.remove();
    const s = solved();
    const el = document.createElement("div");
    el.id = "pzMenu";
    el.innerHTML = `<div class="pz-card"><h2>Puzzles</h2><p>Four one-turn challenges, each about a rule that makes this game different. The other side never moves: solve it this turn.</p>
      <div class="pz-list">${PUZZLES.map((p, i) => `<button type="button" data-pz="go" data-id="${p.id}"><span>${i + 1}</span><b>${esc(p.title)}</b><small>${esc(p.teaches)}${s[p.id] ? " · ✓ solved" : ""}</small></button>`).join("")}</div>
      <div class="pz-row"><button type="button" class="ghost" data-pz-close="1">Close</button></div></div>`;
    el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-pz-close]")) el.remove(); });
    document.body.appendChild(el);
  }
  // A "Puzzles" link on the title screen, next to How to play.
  function addLink() {
    const foot = document.querySelector("#titleScreen .ts-foot");
    if (!foot || foot.querySelector("[data-pz-open]")) return;
    const b = document.createElement("button");
    b.type = "button"; b.dataset.pzOpen = "1"; b.textContent = "Puzzles";
    b.addEventListener("click", menu);
    foot.insertBefore(b, foot.children[1] || null);
  }
  addLink();
  setTimeout(addLink, 1500);
  if (/[?&]puzzles\b/.test(location.search)) setTimeout(menu, 900);

  const style = document.createElement("style");
  style.textContent = `
    #pzPanel { position: fixed; left: 14px; top: 120px; z-index: 131; width: min(330px, calc(100vw - 28px)); box-sizing: border-box; padding: 12px 14px; border-radius: 12px;
      color: #f3e7c9 !important; font: 13.5px/1.45 system-ui, sans-serif; background: rgb(22,16,8) !important; border: 1px solid #c99a3a; box-shadow: 0 10px 30px rgba(0,0,0,.6); }
    #pzPanel.won { border-color: #8fdc7a; box-shadow: 0 0 24px rgba(143,220,122,.35); } #pzPanel.lost { border-color: #e0664f; }
    #pzPanel .pz-tag { font: 700 10.5px system-ui; letter-spacing: .08em; text-transform: uppercase; color: #cdbb90; }
    #pzPanel b { display: block; font: 700 18px Georgia, serif; color: #f6d77a; margin: 2px 0; }
    #pzPanel p { margin: 6px 0; color: #f3e7c9 !important; } #pzPanel .pz-goal { font-weight: 700; }
    #pzPanel.won .pz-res { color: #a8f09a !important; font-weight: 700; } #pzPanel.lost .pz-res { color: #ffb3a6 !important; }
    #pzPanel summary { cursor: pointer; color: #f6d77a; }
    #pzPanel .pz-row, #pzMenu .pz-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
    #pzPanel button, #pzMenu button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 8px; font-weight: 700; font-size: 13px; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
    #pzPanel button.ghost, #pzMenu button.ghost { background: none !important; color: #cdbb90 !important; border: 1px solid #8a6d33; }
    @media (max-width: 620px) { #pzPanel { top: 4px; left: 50%; transform: translateX(-50%); padding: 8px 12px; } #pzPanel > p:not(.pz-goal):not(.pz-res) { display: none; } #pzPanel b { font-size: 15px; } }
    #pzMenu { position: fixed; inset: 0; z-index: 9960; display: grid; place-items: center; padding: 14px; background: rgba(8,6,3,.8); }
    #pzMenu .pz-card { width: min(520px, 96vw); padding: 18px 20px; border-radius: 14px; color: #f3e7c9; font: 14px/1.45 system-ui, sans-serif; background: rgb(22,16,8); border: 1px solid #c99a3a; }
    #pzMenu h2 { margin: 0 0 6px; font: 700 24px Georgia, serif; color: #f6d77a; }
    #pzMenu .pz-list { display: grid; gap: 8px; margin-top: 10px; }
    #pzMenu .pz-list button { display: grid; grid-template-columns: 34px 1fr; grid-template-rows: auto auto; column-gap: 10px; padding: 10px 12px; background: rgba(60,44,16,.6) !important; color: #f3e7c9 !important; border: 1px solid rgba(214,172,84,.5); }
    #pzMenu .pz-list span { grid-row: span 2; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: #f6d77a; color: #1b1308; font-weight: 800; }
    #pzMenu .pz-list small { opacity: .7; font-weight: 500; }
  `;
  document.head.appendChild(style);
  window.CornPuzzles = { PUZZLES, start, menu, get active() { return active; } };
})();
