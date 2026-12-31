// v0.187.5 — Watch a Saga from the deckbuilder. The user (2026-12-24): "Should be able to preview saga
// cards from deckbuilder."
//
// A Saga card's preview gets a "Watch it on the board" button. It opens a small window running the game
// in a frame (index.html?sagaPreview=<card id>): a fresh two-player board is staged the way the Saga wants
// it (Forest for the World Tree, Sand for the Desert, a line of Legionaries, a pack of enemies...), and
// the faction's own Leader casts it, so you see the spell close-up and its board effect exactly as in a
// match. The frame is a separate page, so a preview never touches a match you have open. The staging is
// the same as tests/saga-harness.js (which stays as the test helper; tests/ isn't served on the site).
(function () {
  "use strict";

  // Saga card -> [staging, Leader who casts it]
  const SAGAS = {
    humanum_legions_march: ["legion", "humanum_darius"],
    humanum_judgement_of_dawn: ["dawn", "humanum_darius"],
    elphin_the_world_tree_awakens: ["tree", "elphin_oakheart"],
    elphin_wrath_of_the_wildwood: ["wildwood", "elphin_oakheart"],
    nereid_call_of_the_old_god: ["god", "nereid_leader"],
    daemon_the_burning_pact: ["pact", "daemon_karzul"],
    daemon_conflagration: ["conflagration", "daemon_malgrith"],
    sylph_heavens_wrath: ["wrath", "sylph_zephyra"],
    sylph_storm_front: ["stormfront", "sylph_voltaris"],
    dune_the_desert_reclaims: ["desert", "dune_yusef"],
    dune_great_sandstorm: ["sandstorm", "dune_yusef"],
    dwarf_every_hammer_at_once: ["hammers", "dwarf_motsognir"],
    dwarf_the_hold_is_sealed: ["hold", "dwarf_motsognir"],
    dwarf_bring_down_the_mountain: ["collapse", "dwarf_magda"]
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const param = new URLSearchParams(location.search).get("sagaPreview");

  // ---- in the deckbuilder: the button and the window -----------------------------------------------
  // v0.216: it used to sit under all of the card's rule notes, far below the visible part of the panel, so it
  // was never found. Now it is on the picture ("art"), on the card's tile in the list ("tile") and in the deck list ("row").
  function button(card, where = "art") {
    if (!card || !SAGAS[card.id] || param) return "";
    return `<button type="button" class="sp-watch sp-${where}" data-saga-watch="${esc(card.id)}" title="Watch it on the board" aria-label="Watch ${esc(card.name)} on the board">${where === "row" ? "▶" : where === "tile" ? "▶ Watch" : "▶ Watch it on the board"}</button>`;
  }
  function close() { document.getElementById("spWindow")?.remove(); }
  function open(id) {
    const card = window.CARD_DB?.[id];
    if (!card || !SAGAS[id]) return;
    close();
    const box = document.createElement("div");
    box.id = "spWindow";
    box.innerHTML = `<div class="sp-shade" data-sp-close></div>
      <div class="sp-frame" role="dialog" aria-label="${esc(card.name)}: preview">
        <div class="sp-bar"><b>${esc(card.name)}</b><span>Saga · a staged board, cast by its Leader</span>
          <button type="button" data-sp-replay>Replay</button><button type="button" data-sp-close aria-label="Close">Close</button></div>
        <div class="sp-screen"><iframe title="${esc(card.name)} preview" src="index.html?sagaPreview=${encodeURIComponent(id)}&v=${encodeURIComponent(window.CORN_GAME_VERSION || "")}"></iframe></div>
      </div>`;
    document.body.appendChild(box);
    fit();
    box.querySelector(".sp-frame [data-sp-close]").focus();
  }
  // v0.216: the game inside is always laid out as on a computer screen (1400 wide) and shrunk to fit the window.
  // At the window's own width it fell back to the narrow layout, with panels over a small board.
  function fit() {
    const screen = document.querySelector("#spWindow .sp-screen"), frame = screen?.firstElementChild;
    if (!frame || !screen.clientWidth) return;
    const k = Math.min(1, screen.clientWidth / 1400);
    frame.style.width = `${screen.clientWidth / k}px`; frame.style.height = `${screen.clientHeight / k}px`;
    frame.style.transform = `scale(${k})`;
  }
  addEventListener("resize", fit);
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-saga-watch], [data-sp-close], [data-sp-replay]");
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    if (t.dataset.sagaWatch) open(t.dataset.sagaWatch);
    else if (t.hasAttribute("data-sp-close")) close();
    else document.querySelector("#spWindow iframe")?.contentWindow?.location.reload();
  }, true);
  // Escape closes the preview window first (before the card box and the deckbuilder).
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.getElementById("spWindow")) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, true);

  const style = document.createElement("style");
  style.textContent = `
    .sp-watch { margin-top: 6px; padding: 6px 12px; min-height: 30px; border-radius: 8px; border: 1px solid #c9a24f; background: #3a2c10;
      color: #ffe7a8; font: 700 13px system-ui, sans-serif; cursor: pointer; align-self: flex-start; }
    .sp-watch:hover, .sp-watch:focus-visible { background: #4c3914; border-color: #f0d182; }
    .pv-art { position: relative; }
    #decksScreenV154 .sp-watch.sp-art, .sp-watch.sp-art { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 9; margin: 0; white-space: nowrap;
      background: rgba(40,29,9,.94); box-shadow: 0 3px 14px rgba(0,0,0,.6); }
    #decksScreenV154 .dk-tile > .sp-watch.sp-tile { position: absolute; right: 16px; top: 54px; z-index: 3; margin: 0; padding: 2px 10px; min-height: 26px; font-size: 12px; color: #ffe7a8; border-color: #c9a24f;
      background: rgba(40,29,9,.94); box-shadow: 0 2px 8px rgba(0,0,0,.6); }
    .dk-row:has(> .sp-row) { grid-template-columns: 24px 1fr 26px auto 26px 26px; }
    #decksScreenV154 .dk-row > .sp-watch.sp-row { margin: 0; padding: 0; width: 26px; min-height: 24px; font-size: 11px; color: #ffe7a8; border-color: #c9a24f; }
    #spWindow { position: fixed; inset: 0; z-index: 9800; /* above the deck screen (9400) and Harvest Run (9500) */ display: grid; place-items: center; }
    #spWindow .sp-shade { position: absolute; inset: 0; background: rgba(0,0,0,.75); }
    #spWindow .sp-frame { position: relative; width: min(96vw, 1100px); height: min(90vh, 720px); display: flex; flex-direction: column;
      border: 2px solid #a8864a; border-radius: 12px; overflow: hidden; background: #0c0906; box-shadow: 0 18px 60px rgba(0,0,0,.7); }
    #spWindow .sp-bar { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #1d160c; color: #f3e6c4;
      font: 13px system-ui, sans-serif; border-bottom: 1px solid #4d3f24; }
    #spWindow .sp-bar b { font: 700 16px Georgia, serif; color: #ffe7a8; }
    #spWindow .sp-bar span { flex: 1; opacity: .75; }
    #spWindow .sp-bar button { min-height: 30px; padding: 4px 12px; border-radius: 8px; border: 1px solid #6a5430; background: #2b2216;
      color: #f3e6c4; font: 600 13px system-ui, sans-serif; cursor: pointer; }
    #spWindow .sp-screen { flex: 1; min-height: 0; position: relative; overflow: hidden; }
    #spWindow iframe { position: absolute; left: 0; top: 0; transform-origin: 0 0; border: 0; background: #0c0906; }
    body.sp-stage #cg77Hand, body.sp-stage #cg77Rail, body.sp-stage #bfSide, body.sp-stage #boardActionDockV084,
    body.sp-stage #boardOverlayBar, body.sp-stage #actionFeed, body.sp-stage #fullscreenBtn, body.sp-stage #titleScreen,
    body.sp-stage #lbTurnCall, body.sp-stage #setupScreen, body.sp-stage #msHint, body.sp-stage .v074-command-rail,
    body.sp-stage #turnBanner, body.sp-stage #winHelperV072, body.sp-stage #boardActionDockV084, body.sp-stage #b3dRow,
    body.sp-stage #bfRailToggle, html body.sp-stage #v062UnitInfoHud { display: none !important; }
    html body.sp-stage #cg77Board #boardActionDockV084, html body.sp-stage #boardEndTurnV072 { display: none !important; visibility: hidden !important; }
    html body.sp-stage.bf-wide { --bf-side-w: 0px; --bf-hand-peek: 0px; }
    #spNote { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 700; padding: 8px 14px; border-radius: 10px;
      background: rgba(20,16,12,.92); border: 1px solid #a8864a; color: #f3e6c4; font: 600 13px system-ui, sans-serif; }
  `;
  document.head.appendChild(style);
  window.CornSagaPreview = { SAGAS, button, open, close };
  if (!param) return;

  // ---- inside the frame: stage the board and cast ----------------------------------------------------
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = () => state;
  const lead = (seat) => S().units.find((u) => u.type === "Leader" && u.owner === seat);
  let serial = 0;
  const LOOKS = { Humanum: ["humanum_militia", "humanum_halberd_guard", "humanum_legionnaire", "humanum_outrider", "humanum_pike_recruit"],
    Daemons: ["daemon_cinderhide_brute", "daemon_hellhound", "daemon_ashborn_thrall", "daemon_slag_brute", "daemon_carnage_imp"] };
  function scene() {
    const s = S(), cells = allCells();
    const far = cells.slice().sort((a, b) => distance(b, { q: 0, r: 0 }) - distance(a, { q: 0, r: 0 }));
    const a = far[0], b = far.find((c) => distance(a, c) >= 8) || far[1];
    s.units = s.units.filter((u) => u.type === "Leader" && (u.owner === "P1" || u.owner === "P2"));
    for (const l of s.units) { l.alive = true; l.health = l.maxHealth; l.statuses = {}; l.pos = { ...(l.owner === "P1" ? a : b) }; l.remainingAP = l.move; l.attacksMade = 0; }
    for (const k of Object.keys(s.terrain)) s.terrain[k] = "Plains";
    s.floodBaseTerrain = {}; s.flames = {}; s.buildings = []; s.winner = null; s.activePlayer = "P1"; s.turnNumber = 5;
    return s;
  }
  function unit(owner, pos, st = {}) {
    // v0.217: a stand-in looks like a real Unit of its side (its picture and name), with the numbers the scene needs and no rules of its own.
    const looks = owner === "P1" ? ["humanum_legionnaire"] : LOOKS[lead("P2").faction === "Daemons" || /^daemon/.test(lead("P2").cardId || lead("P2").leaderId || "") ? "Daemons" : "Humanum"];
    const look = st.big ? "humanum_cataphract" : looks[serial++ % looks.length], as = CARD_DB[look];
    const card = st.card ? CARD_DB[st.card] : { id: as ? look : `preview_${serial}`, name: as?.name || st.name || `Foe ${serial}`, attack: st.attack ?? 2, health: st.health ?? 5, move: 2, range: 1, keywords: {} };
    const u = makeUnitFromCard(card, owner, pos); delete u.arrivedV015812; S().units.push(u); return u;
  }
  function cast(cardId, source, target) {
    const p = S().players.P1; p.manaMax = 12; p.manaCurrent = 12; p.hand.push(cardId);
    const i = p.hand.length - 1; chooseSpellSource(i, source);
    if (target && window.eval("mode") === "spell_target") playSpellOnTarget(i, target);
  }
  function cover(terrain, share, near = { q: 0, r: 0 }) {
    const cells = allCells().slice().sort((a, b) => distance(a, near) - distance(b, near));
    for (const c of cells.slice(0, Math.ceil(cells.length * share) + 2)) S().terrain[`${c.q},${c.r}`] = terrain;
  }
  const D = () => window.eval("DIRECTIONS");
  const pack = () => [{ q: 2, r: -1 }, { q: 3, r: -1 }, { q: 2, r: 0 }, { q: 3, r: -2 }].map((p, i) => unit("P2", p, { name: `Raider ${i + 1}`, health: 9 }));
  const STAGES = {
    legion() {
      const s = scene(), C = { q: 0, r: 0 }, foe = lead("P2"); foe.pos = { q: 4, r: -8 };
      let best = 0; D().forEach((d, i) => { if (distance(add(C, d), foe.pos) < distance(add(C, D()[best]), foe.pos)) best = i; });
      const side = (k) => D()[(best + k) % 6];
      const row = [C, add(C, side(2)), add(C, side(4)), add(add(C, side(2)), side(2))].map((p, i) => unit("P1", p, { name: `Legionary ${i + 1}`, health: 9 }));
      lead("P1").pos = add(add(C, side(4)), side(4));
      unit("P2", add(add(C, D()[best]), D()[best]), { name: "Raider", health: 6 });
      s.legionDirV01589 = best;
      return () => cast("humanum_legions_march", lead("P1"), row[0]);
    },
    tree() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 }; cover("Forest", .32); return () => cast("elphin_the_world_tree_awakens", L, L); },
    god() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 }; cover("Water", .52); return () => cast("nereid_call_of_the_old_god", L, L); },
    pact() {
      // v0.212.0: two are enough, and the Leader is one of them: the line between them burns, and every tile next to it.
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 1 };
      unit("P1", { q: 3, r: -1 }, { card: "daemon_elder_of_cinders" });
      [[0, 0], [-1, 1], [1, -1], [1, 1]].forEach(([q, r], i) => unit("P2", { q, r }, { name: `Raider ${i + 1}`, health: 9 }));
      return () => cast("daemon_the_burning_pact", L, L);
    },
    wrath() {
      scene(); const L = lead("P1"); L.pos = { q: -1, r: 0 };
      const p1 = S().players.P1; p1.graveyard = p1.graveyard || [];
      const sp = Object.values(CARD_DB).find((c) => c.type === "Spell" && c.faction === "Sylphs" && !c.finisher && !c.keywords?.Saga)?.id;
      if (sp) for (let i = 0; i < 10; i++) p1.graveyard.push(sp);
      const foes = [{ q: 1, r: -1 }, { q: 2, r: -1 }, { q: 3, r: -2 }, { q: 2, r: 0 }].map((p, i) => unit("P2", p, { name: `Raider ${i + 1}`, health: 14 }));
      return () => cast("sylph_heavens_wrath", L, foes[0]);
    },
    desert() {
      scene(); const L = lead("P1"); L.pos = { q: -2, r: 2 }; cover("Sand", .34);
      [{ q: 1, r: -1 }, { q: 0, r: 1 }, { q: 2, r: 0 }].forEach((p, i) => unit("P2", p, { name: `Raider ${i + 1}`, health: 6 }));
      return () => cast("dune_the_desert_reclaims", L, L);
    },
    // v0.211.0 the Dwarves: Units in Plate round a big target; Constructs with enemies at their doors; Mountains among a pack.
    hammers() {
      scene(); const L = lead("P1"); L.pos = { q: -3, r: 2 }; delete L.keywords.Plate;
      [["dwarf_gate_warden", -1, 1, 3], ["dwarf_hammer_thane", -2, 0, 2], ["dwarf_halls_guardian", -1, 2, 3], ["dwarf_oathkeeper", -3, 3, 1]].forEach(([card, q, r, n]) => { unit("P1", { q, r }, { card }).keywords.Plate = n; });
      const foe = unit("P2", { q: 1, r: 0 }, { name: "Siege Ogre", big: true, attack: 5, health: 14 }); unit("P2", { q: 3, r: -1 }, { name: "Raider", health: 5 });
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
    conflagration() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("daemon_conflagration", L, f[0]); },
    wildwood() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("elphin_wrath_of_the_wildwood", L, f[0]); },
    dawn() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("humanum_judgement_of_dawn", L, f[0]); },
    stormfront() { scene(); const L = lead("P1"); L.pos = { q: 0, r: 0 }; const f = pack(); return () => cast("sylph_storm_front", L, f[0]); },
    sandstorm() {
      scene(); const L = lead("P1"); L.pos = { q: 0, r: 1 }; pack();
      return () => { const p = S().players.P1; p.manaMax = 12; p.manaCurrent = 12; p.hand.push("dune_great_sandstorm"); const i = p.hand.length - 1; chooseSpellSource(i, L); playSpellOnTile(i, { q: 2, r: -1 }); };
    }
  };
  function note(text) {
    let n = document.getElementById("spNote");
    if (!n) { n = document.createElement("div"); n.id = "spNote"; document.body.appendChild(n); }
    n.textContent = text;
  }
  function setField(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = value; el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  async function run() {
    const [kind, leaderId] = SAGAS[param] || [];
    if (!kind) { note("This card has no preview."); return; }
    document.body.classList.add("sp-stage");
    for (let i = 0; i < 80 && !(window.CornSagaBoard && typeof startConfiguredMatch === "function" && document.getElementById("setupP1Faction")); i++) await wait(100);
    try { window.CornTitle?.hide?.(); } catch {}
    const faction = window.LEADER_DB[leaderId].faction;
    setField("setupSeatCount", "2");
    setField("setupP1Faction", faction); setField("setupP1Leader", leaderId);
    setField("setupP2Faction", faction === "Humanum" ? "Daemons" : "Humanum");
    const cfg = readSetupConfig(); cfg.opponentMode = "local"; cfg.botControls = null;
    startConfiguredMatch(cfg);
    await wait(400);
    const go = STAGES[kind]();
    render(); await wait(500); render();
    // You asked to watch it: movement and the spell close-up play here even if they're off in your
    // Settings. Movement is switched on for this frame only; the close-up setting is read from storage
    // (shared with the game), so it is lent for the cast and put back straight after.
    if (window.CornSoundMotion?.settings) window.CornSoundMotion.settings.motion = true;
    const key = window.CornCutins?.SPELL_KEY, had = key ? localStorage.getItem(key) : null;
    if (key && had === "off") localStorage.removeItem(key);
    const putBack = () => { if (key && had === "off") localStorage.setItem(key, "off"); };
    addEventListener("pagehide", putBack);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) note("Your system asks for reduced motion, so the board effect is skipped.");
    try { go(); render(); } finally { setTimeout(putBack, 1500); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(run, 50));
  else setTimeout(run, 50);
})();
