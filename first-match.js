// The guided first match: a real match on a small prepared board that teaches by playing.
//
// Three short turns as Darius against Thalassa: move, take a Mana Well, play a Unit, attack, see a Shield work,
// cast a Spell, shoot from range, and win. The normal rules run throughout; the only differences are the set-up, that the
// other side follows a script (not the bot), and that an action the current step isn't about is refused with a reason.
// Looking at things is never refused: any card or Unit can be clicked for its text at any time.
// Opened from the title screen, the How to play box, or ?first-match.
(function () {
  "use strict";
  if (typeof state === "undefined" || typeof startConfiguredMatch !== "function" || !window.LEADER_DB) return;
  const DONE_KEY = "cornFirstMatchDone", ASKED_KEY = "cornFirstMatchHidden", HOWTO_KEY = "cornHowToSeen";
  const ID = "first-match"; // state.matchSetup.puzzle: kept out of match logs, packs, tips and bot learning, like a puzzle
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let was3d = false;
  let run = 0;          // which attempt is on: anything left over from an earlier one stops
  let step = -1, nudge = "", foePlaying = false, finished = false;
  const on = () => run > 0 && state?.firstMatch === run; // a reset or another match makes a new state without the mark

  // ---- the board ----------------------------------------------------------------------------
  const H = (q, r) => ({ q, r });
  const WELL = H(-4, 0);
  const SPOT = { recruit: H(-4, 2), wellStep: H(-4, 1), legion: H(-2, 6), legionUp: H(-2, 5), legionHit: H(-1, 4), darius: H(-3, 5), dariusUp: H(-2, 4), bow: H(-3, 6), bowUp: H(-3, 5), skimmer: H(0, 3) };
  const named = (name) => state.units.find((u) => u.alive && u.lesson === name);
  const mine = (cardId) => state.units.find((u) => u.alive && u.owner === "P1" && (u.lesson === cardId || u.cardId === cardId || u.name === CARD_DB[cardId]?.name));
  const leader = (seat) => state.units.find((u) => u.type === "Leader" && u.owner === seat);
  const darius = () => leader("P1"), foe = () => leader("P2");
  const legion = () => mine("humanum_legionnaire"), bow = () => mine("humanum_longbowman"), recruit = () => named("recruit");
  const at = (u, h) => !!u && sameHex(u.pos, h);
  function place(cardId, owner, pos, lesson) {
    const u = makeUnitFromCard(CARD_DB[cardId], owner, pos);
    u.lesson = lesson;
    state.units.push(u);
    return u;
  }
  function board() {
    state.units = state.units.filter((u) => u.type === "Leader");
    for (const k of Object.keys(state.terrain)) state.terrain[k] = Terrain.PLAINS;
    // Scenery, well away from the lesson.
    for (const [q, r, t] of [[3, -3, "MOUNTAIN"], [2, -3, "MOUNTAIN"], [4, 1, "FOREST"], [3, 2, "FOREST"], [4, -5, "FOREST"], [-2, -3, "FOREST"], [-1, -4, "FOREST"], [3, 0, "FOREST"]]) state.terrain[key(q, r)] = Terrain[t];
    Object.assign(state, { floodBaseTerrain: {}, flames: {}, buildings: [], winner: null, activePlayer: "P1", turnNumber: 1 });
    const set = (l, pos, health, facing) => Object.assign(l, { pos: { ...pos }, health, statuses: {}, remainingAP: l.move, attacksMade: 0, facing });
    set(darius(), SPOT.darius, darius().maxHealth || 12, 1);
    set(foe(), H(-1, 1), 8, 4);
    const r = place("humanum_shieldwall_recruit", "P1", SPOT.recruit, "recruit");
    delete r.arrivedV015812;
    r.remainingAP = r.move; r.facing = 3;
    const runner = place("nereid_floodtide_runner", "P2", H(0, 3), "runner");
    runner.facing = 4;
    Object.assign(state.players.P1, { hand: ["humanum_legionnaire"], deck: ["humanum_longbowman", "humanum_crossbow_volley", "humanum_oathkeeper", "humanum_paladin", "humanum_legionnaire", "humanum_longbowman"], discard: [], manaMax: 3, manaCurrent: 3, turnsTaken: 1, mulliganDone: true });
    Object.assign(state.players.P2, { hand: ["nereid_brine_skimmer"], deck: Array(8).fill("nereid_reef_runner"), discard: [], manaMax: 3, manaCurrent: 3, turnsTaken: 0, mulliganDone: true });
  }

  // ---- the lesson ---------------------------------------------------------------------------
  // say: what to do. why: the rule behind it. ring: what to point at. may: the one action this step allows.
  // done: true once the board shows it happened. next: a button instead, for steps that only explain.
  const card = (id) => ({ card: id }), hex = (h) => ({ hex: h }), END = { end: true };
  const picked = (u) => !!u && selectedUnitId === u.id;
  const holding = (id) => selectedCardIndex != null && state.players.P1.hand[selectedCardIndex] === id;
  // Point at the Unit until it is selected, then at where it should go.
  const lead = (u, h) => hex(picked(u) ? h : u?.pos || h);
  const VOLLEY = "humanum_crossbow_volley";
  const STEPS = [
    { title: "Your goal", say: "Bring the enemy Leader to 0 Health.", why: "That's Thalassa, circled on the board. You are Emperor Darius, with the crown on the left. If he falls, you lose.", ring: () => hex(foe().pos), next: "Got it" },
    { title: "Look before you leap", say: "Click Thalassa to read about her.", why: "Her details appear on the left. You can click any Unit or card, at any time, to see what it does.", ring: () => hex(foe().pos), done: () => v062InspectedEnemyId === foe().id },
    { title: "Move", say: () => picked(recruit()) ? "Now click the circled tile." : "Click your Shieldwall Recruit, at the top.", why: "Each tile costs 1 AP (action points). The Recruit has 2 AP every turn.",
      ring: () => lead(recruit(), SPOT.wellStep), may: { move: ["recruit", SPOT.wellStep] }, done: () => at(recruit(), SPOT.wellStep) },
    { title: "Take the Mana Well", say: () => picked(recruit()) ? "Step onto the glowing Mana Well." : "Click your Recruit again, then the glowing Mana Well.", why: "Start your turn with a Unit on a Well and you get 1 extra Mana, every turn.",
      ring: () => lead(recruit(), WELL), may: { move: ["recruit", WELL] }, done: () => at(recruit(), WELL) },
    { title: "Play a card", say: () => holding("humanum_legionnaire") ? "Click the circled tile to place him." : "Click the Legionnaire in your hand.", why: "He costs 2 of your 3 Mana. New Units go in your Player Zone, the marked tiles on your side.",
      ring: () => holding("humanum_legionnaire") ? hex(SPOT.legion) : card("humanum_legionnaire"), may: { play: ["humanum_legionnaire", SPOT.legion] }, done: () => at(legion(), SPOT.legion) },
    { title: "End your turn", say: "Press End Turn.", why: "Most Units can't act on the turn they arrive. Your Legionnaire will be ready next turn.", ring: () => END, may: { end: 1 }, done: () => state.turnNumber > 1 || foePlaying },
    { foe: foeTurnOne },
    { title: "Shields face forward", say: "Your Legionnaire was attacked, and his Shield took part of the hit.", why: "A Shield only blocks from the front. From the side or behind, it does nothing. He also hit back: a defender does, if it survives and can reach.", ring: () => hex(legion().pos), next: "Got it" },
    { title: "Attack", say: () => picked(legion()) ? "Now click the enemy Runner to attack." : "Click your Legionnaire.", why: "An attack costs 1 AP, once a turn. With a Unit selected, enemies it can reach show what would happen before you commit.",
      ring: () => lead(legion(), named("runner")?.pos || SPOT.legion), may: { attack: ["humanum_legionnaire", "runner"] }, done: () => !named("runner") },
    { title: "Use what's left", say: () => picked(legion()) ? "He still has 1 AP. Move him to the circled tile." : "Click your Legionnaire: he still has 1 AP.", why: "You can move and attack in the same turn, in either order.",
      ring: () => lead(legion(), SPOT.legionUp), may: { move: ["humanum_legionnaire", SPOT.legionUp] }, done: () => at(legion(), SPOT.legionUp) },
    { title: "Bring your Leader", say: () => picked(darius()) ? "Move him to the circled tile." : "Click Darius.", why: "Leaders fight too. He's strong, but the match ends if you lose him.",
      ring: () => lead(darius(), SPOT.dariusUp), may: { move: ["darius", SPOT.dariusUp] }, done: () => at(darius(), SPOT.dariusUp) },
    { title: "A new card", say: () => holding("humanum_longbowman") ? "Place her on the circled tile." : "You drew a Longbowman. Click the card.", why: "You draw a card every turn. She attacks from 2 tiles away.",
      ring: () => holding("humanum_longbowman") ? hex(SPOT.bow) : card("humanum_longbowman"), may: { play: ["humanum_longbowman", SPOT.bow] }, done: () => at(bow(), SPOT.bow) },
    { title: "End your turn", say: "Press End Turn.", why: "Thalassa is coming to you. Darius has a Shield, and he's facing her.", ring: () => END, may: { end: 1 }, done: () => state.turnNumber > 2 || foePlaying },
    { foe: foeTurnTwo },
    { title: "Cast a Spell", say: () => !holding(VOLLEY) ? "Click Crossbow Volley in your hand." : mode === "spell_target" ? "Now click the enemy Skimmer." : "Choose who casts it: click your Legionnaire.", why: "One of your Units or your Leader casts each Spell, and the target must be near them. Leaders are protected from enemy Spells.",
      ring: () => !holding(VOLLEY) ? card(VOLLEY) : hex(mode === "spell_target" ? SPOT.skimmer : legion().pos), may: { cast: [VOLLEY, "humanum_legionnaire", "skimmer"] }, done: () => !named("skimmer") },
    { title: "Shoot from range", say: () => picked(bow()) ? "Step to the circled tile." : "Click your Longbowman.", why: "From there, Thalassa is 2 tiles away: in the Longbowman's range, but out of Thalassa's.",
      ring: () => lead(bow(), SPOT.bowUp), may: { move: ["humanum_longbowman", SPOT.bowUp] }, done: () => at(bow(), SPOT.bowUp) },
    { title: "Shoot from range", say: () => picked(bow()) ? "Now click Thalassa to shoot." : "Click your Longbowman, then Thalassa.", why: "Thalassa can't reach that far, so there's no hitting back.",
      ring: () => lead(bow(), foe().pos), may: { attack: ["humanum_longbowman", "foe"] }, done: () => (bow()?.attacksMade || 0) > 0 },
    { title: "Close in", say: () => picked(legion()) ? "Move him next to Thalassa." : "Click your Legionnaire.", why: "Attack from more than one side and a Shield can't face you all.",
      ring: () => lead(legion(), SPOT.legionHit), may: { move: ["humanum_legionnaire", SPOT.legionHit] }, done: () => at(legion(), SPOT.legionHit) },
    { title: "Close in", say: () => picked(legion()) ? "Attack Thalassa." : "Click your Legionnaire, then Thalassa.", why: "Almost there.",
      ring: () => lead(legion(), foe().pos), may: { attack: ["humanum_legionnaire", "foe"] }, done: () => (legion()?.attacksMade || 0) > 0 },
    { title: "Finish it", say: () => picked(darius()) ? "Strike the final blow!" : "Click Darius, then Thalassa.", why: "Bring Thalassa to 0 Health and the match is yours.",
      ring: () => lead(darius(), foe()?.pos || SPOT.dariusUp), may: { attack: ["darius", "foe"] }, done: () => state.winner === "P1" }
  ];
  const COUNTED = STEPS.filter((s) => !s.foe).length;
  const isUnit = (u, who) => !!u && (who === "darius" ? u === darius() : who === "foe" ? u === foe() : u === named(who) || (u.owner === "P1" && u === mine(who)));

  // ---- the other side's two turns, by the normal rules ------------------------------------------
  async function foeTurn(work) {
    const me = run, alive = () => on() && run === me;
    const beat = async (ms = 900) => { await wait(ms); if (!alive()) throw new Error("stopped"); };
    try {
      await beat(1500);
      await work(beat);
      await beat(1100);
      realEndTurn();
      foePlaying = false;
      render();
    } catch (error) {
      if (alive()) { console.error("Guided match:", error); nudge = "Something went wrong here. Press Start again."; panel(); }
    }
  }
  const act = (fn) => { fn(); render(); };
  function foeTurnOne() {
    foeTurn(async (beat) => {
      const r = named("runner");
      for (const h of [H(0, 4), H(-1, 5)]) { act(() => moveUnit(r, h, directionToAdjacent(r.pos, h))); await beat(); }
      act(() => attackUnit(r, legion()));
      await beat(1300);
      act(() => moveUnit(foe(), H(-1, 2), directionToAdjacent(foe().pos, H(-1, 2))));
    });
  }
  function foeTurnTwo() {
    foeTurn(async (beat) => {
      act(() => moveUnit(foe(), H(-1, 3), directionToAdjacent(foe().pos, H(-1, 3))));
      await beat();
      act(() => {
        const p = state.players.P2;
        p.hand = p.hand.filter((c) => c !== "nereid_brine_skimmer");
        p.manaCurrent = Math.max(0, p.manaCurrent - 1);
        place("nereid_brine_skimmer", "P2", SPOT.skimmer, "skimmer").facing = 4;
        log("P2 plays Brine Skimmer.");
      });
      await beat(1200);
      act(() => attackUnit(foe(), darius()));
    });
  }

  // ---- only the step's own action goes through -----------------------------------------------------
  const yours = () => on() && !foePlaying && !window.CORN_TRIAL_RUN && state.activePlayer === "P1";
  const may = () => STEPS[step]?.may || {};
  function refuse() {
    const s = STEPS[step];
    nudge = s?.next ? `First press “${s.next}” below.` : "Not yet! Follow the circle. Looking is always fine.";
    try { window.CornSoundMotion?.play?.("buzz"); } catch {}
    panel();
    throw new Error(""); // the click handler shows the message of an error, and the panel has already said it
  }
  const guard = (name, allowed) => {
    const previous = window[name];
    if (typeof previous !== "function") return;
    window[name] = function () {
      if (yours() && !allowed.apply(null, arguments)) refuse();
      return previous.apply(this, arguments);
    };
  };
  const cardAt = (i) => state.players.P1.hand[i];
  guard("moveUnit", (u, h) => { const m = may().move; return !!m && isUnit(u, m[0]) && sameHex(h, m[1]); });
  guard("attackUnit", (a, t) => { const m = may().attack; return !!m && isUnit(a, m[0]) && isUnit(t, m[1]); });
  guard("playUnitCardAt", (i, h) => { const m = may().play; return !!m && cardAt(i) === m[0] && sameHex(h, m[1]); });
  guard("chooseSpellSource", (i, u) => { const m = may().cast; return !!m && cardAt(i) === m[0] && isUnit(u, m[1]); });
  guard("playSpellOnTarget", (i, u) => { const m = may().cast; return !!m && cardAt(i) === m[0] && isUnit(u, m[2]); });
  guard("playCardOnTarget", () => false);
  guard("playSpellOnTile", () => false);
  const realEndTurn = endTurn;
  endTurn = function () {
    if (!on()) return realEndTurn.apply(this, arguments);
    if (foePlaying || finished) return;
    if (!may().end) { try { refuse(); } catch (e) { setMessage(e.message); } return; }
    foePlaying = true;
    realEndTurn.apply(this, arguments);
    render();
  };

  // ---- following along --------------------------------------------------------------------------------
  function advance() {
    if (finished) return;
    if (state.winner === "P1") { finish(); return; }
    while (STEPS[step]) {
      const s = STEPS[step];
      if (s.foe ? foePlaying : !s.done?.()) break;
      go(step + 1);
    }
  }
  function go(n) {
    step = n; nudge = "";
    if (n === 1) v062InspectedEnemyId = null;
    STEPS[n]?.foe?.();
  }
  const previousRender = render;
  render = function () {
    const out = previousRender.apply(this, arguments);
    if (!run || window.CORN_TRIAL_RUN) return out;
    try {
      if (!on()) { leave(); return out; }
      $("vicScreen")?.remove();
      advance();
      panel();
      point();
    } catch (error) { console.warn("Guided match:", error); }
    return out;
  };

  // ---- the panel and the circle ----------------------------------------------------------------------
  const text = (v) => typeof v === "function" ? v() : v;
  let shown = "";
  function panel() {
    let el = $("fmPanel");
    if (!on() || finished) { el?.remove(); shown = ""; return; }
    if (!el) { el = document.createElement("div"); el.id = "fmPanel"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.appendChild(el); shown = ""; }
    const s = STEPS[step];
    if (!s) return;
    const n = STEPS.slice(0, step + 1).filter((x) => !x.foe).length;
    const html = `<div class="fm-top"><span>Guided match</span><span>${n} of ${COUNTED}</span></div><i class="fm-bar"><i style="width:${Math.round(100 * n / COUNTED)}%"></i></i>
      ${s.foe ? `<b>Thalassa's turn</b><p class="fm-say">Watch what Thalassa does.</p>` : `<b>${s.title}</b><p class="fm-say">${text(s.say)}</p><p class="fm-why">${s.why}</p>`}
      ${nudge ? `<p class="fm-nudge">${nudge}</p>` : ""}
      <div class="fm-row">${s.next ? `<button type="button" data-fm="next">${s.next}</button>` : ""}<button type="button" class="ghost" data-fm="again">Start again</button><button type="button" class="ghost" data-fm="quit">Leave</button></div>`;
    if (html !== shown) { shown = html; el.innerHTML = html; }
  }
  function targetBox() {
    const s = STEPS[step];
    if (!on() || finished || !s?.ring || document.querySelector("#msVs, #fmEnd, #msHowTo")) return null;
    const t = s.ring();
    const el = t.hex ? document.querySelector(`#boardSvg polygon.hex[data-q="${t.hex.q}"][data-r="${t.hex.r}"]`)
      : t.end ? ["boardEndTurnV072", "v062BigEndTurn", "endTurnBtn"].map($).find((b) => b && b.offsetParent)
      : [...document.querySelectorAll("#hand [data-hand-index], #hand [data-card-index]")].find((c) => state.players.P1.hand[Number(c.dataset.handIndex ?? c.dataset.cardIndex)] === t.card);
    const r = el?.getBoundingClientRect();
    return r && r.width ? { r, round: !!t.hex } : null;
  }
  // The panel sits on the right, above End Turn: the lesson happens on the left half of the board.
  function dock() {
    const el = $("fmPanel"), b = $("boardSvg")?.getBoundingClientRect(), e = $("boardEndTurnV072")?.getBoundingClientRect();
    if (!el || innerWidth <= 760 || !b?.width) return;
    const right = `${Math.round(Math.max(8, innerWidth - b.right + 8))}px`, bottom = `${Math.round(Math.max(8, innerHeight - (e?.height ? e.top : b.bottom) + 46))}px`;
    if (el.style.right !== right) el.style.right = right;
    if (el.style.bottom !== bottom) el.style.bottom = bottom;
  }
  function point() {
    dock();
    let el = $("fmRing");
    const t = targetBox();
    if (!t) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement("div"); el.id = "fmRing"; el.setAttribute("aria-hidden", "true"); el.innerHTML = "<i></i>"; document.body.appendChild(el); }
    el.hidden = false;
    el.className = t.round ? "round" : "";
    const pad = t.round ? 3 : 5, size = t.round ? Math.max(t.r.width, t.r.height) : 0;
    const w = (size || t.r.width) + pad * 2, h = (size || t.r.height) + pad * 2;
    const cx = t.r.left + t.r.width / 2, cy = t.r.top + t.r.height / 2;
    // A card half below the screen still gets a ring you can see.
    const top = Math.round(cy - h / 2), bottom = Math.min(innerHeight - 4, Math.round(cy + h / 2));
    el.style.cssText = `left:${Math.round(cx - w / 2)}px;top:${top}px;width:${Math.round(w)}px;height:${Math.max(30, bottom - top)}px`;
  }
  setInterval(() => { if (run) { if (on()) point(); else leave(); } }, 200); // cards rise and boards resize without a redraw
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-fm]");
    if (!b) return;
    const a = b.dataset.fm;
    if (a === "next" && STEPS[step]?.next) { go(step + 1); render(); }
    if (a === "start" || a === "again") start();
    if (a === "quit") { leave(); if (window.CornTitle?.show) window.CornTitle.show(); else showSetupScreen(true); }
    if (a === "hide") { store.set(ASKED_KEY, "1"); titleOffer(); }
    if (a === "bot") {
      leave();
      window.CornPlanner?.setSetting?.({ level: "easy" });
      window.CornTitle?.choose?.("bot");
    }
    if (a === "run") { leave(); window.CornTitle?.choose?.("run"); }
  });
  function leave() {
    run = 0; step = -1; foePlaying = false; finished = false; shown = "";
    for (const id of ["fmPanel", "fmRing", "fmEnd"]) $(id)?.remove();
    document.body.classList.remove("fm-on");
    if (was3d) { was3d = false; window.CornBoard3D?.setEnabled(true); }
    titleOffer();
  }

  function finish() {
    finished = true;
    store.set(DONE_KEY, "1"); store.set(HOWTO_KEY, "1");
    $("fmPanel")?.remove(); if ($("fmRing")) $("fmRing").hidden = true;
    const me = run;
    setTimeout(() => {
      if (run !== me || !on()) return;
      try { window.CornSoundMotion?.play?.("fanfare"); } catch {}
      const el = document.createElement("div");
      el.id = "fmEnd";
      el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "You won");
      el.innerHTML = `<div class="fm-card"><img src="assets/art/leaders/humanum_darius.webp" alt=""><div><h2>Victory!</h2><p>You know the basics now. Three things to explore next:</p>
        <ul><li><b>Terrain:</b> Forest, Water and Mountains change how Units move and fight. Hover a tile to read it.</li>
        <li><b>The Heartland:</b> the middle of the board gives your Leader extra Mana, but no cover.</li>
        <li><b>Your Leader:</b> all 15 play differently, each with a ready-made deck.</li></ul>
        <div class="fm-row"><button type="button" data-fm="bot">Play an easy bot</button><button type="button" class="ghost" data-fm="run">Harvest Run</button><button type="button" class="ghost" data-fm="again">Play it again</button><button type="button" class="ghost" data-fm="quit">Main menu</button></div></div></div>`;
      document.body.appendChild(el);
      el.querySelector("button").focus();
    }, 2200); // let the last blow land first
  }

  function start() {
    if (window.CornOnline?.session?.active) return;
    leave();
    $("msHowTo")?.remove();
    window.CornTitle?.hide?.();
    // The lesson points at the flat board; a player's 3D view comes back afterwards.
    if (window.CornBoard3D?.enabled) { was3d = true; window.CornBoard3D.setEnabled(false); store.set("cornBoard3d", "on"); }
    const box = $("setupBotOpponent"), was = box?.checked;
    if (box) box.checked = true;
    // Nothing to read before the first click: no How to play box in front of this match.
    const seen = store.get(HOWTO_KEY);
    store.set(HOWTO_KEY, "1");
    const cfg = {
      version: ID, createdAt: new Date().toISOString(), p1Faction: "Humanum", p1Leader: "humanum_darius", p2Faction: "Nereids", p2Leader: "nereid_leader",
      terrainPreset: "balanced", terrainSeed: ID, includeFlood: false, startingHandSize: 0, startingMana: 3, devTerrain: false,
      p1Deck: "leader_humanum_darius", p2Deck: "leader_nereid_leader", opponentMode: "bot", botControls: "P2", botSeats: ["P2"], seatCount: 2, puzzle: ID
    };
    try { startConfiguredMatch(cfg); } finally { if (box) box.checked = was; }
    v058BotState.paused = true; // the script plays the other side; the next match switches the bot back on
    if (v058BotState.timer) { clearTimeout(v058BotState.timer); v058BotState.timer = null; }
    board();
    try { clearSelection(); } catch {}
    run = state.firstMatch = Date.now(); step = -1; foePlaying = false; finished = false;
    document.body.classList.add("fm-on");
    go(0);
    setTimeout(() => { if (seen !== "1" && store.get(DONE_KEY) !== "1") try { localStorage.removeItem(HOWTO_KEY); } catch {} }, 4000);
    setMessage("Guided match: follow the circle.");
    render();
  }

  // ---- ways in -------------------------------------------------------------------------------------------
  // New players see an offer above the four modes; everyone has the link at the bottom of the title.
  const isNew = () => store.get(DONE_KEY) !== "1" && store.get(ASKED_KEY) !== "1" && store.get(HOWTO_KEY) !== "1";
  function titleOffer() {
    const modes = document.querySelector("#titleScreen .ts-modes"), foot = document.querySelector("#titleScreen .ts-foot");
    let el = $("fmOffer");
    if (!isNew()) el?.remove();
    else if (modes && !el) {
      el = document.createElement("div");
      el.id = "fmOffer";
      el.innerHTML = `<div><b>New here?</b><span>Learn by playing a short guided match.</span></div><button type="button" data-fm="start">Play the guided match</button><button type="button" class="ghost" data-fm="hide">I know how to play</button>`;
      modes.before(el);
    }
    if (foot && !foot.querySelector("[data-fm]")) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.fm = "start"; b.textContent = "Guided first match";
      foot.prepend(b);
    }
  }
  titleOffer();
  // The How to play box, from the title or before a first match, offers it too.
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.id !== "msHowTo" || window.CornOnline?.session?.active || state?.matchSetup?.harvestRun) continue;
      const title = $("titleScreen");
      if ((!title || title.hidden) && store.get(HOWTO_KEY) === "1") continue; // looked up in the middle of a match
      n.querySelector("[data-ht=ok]")?.insertAdjacentHTML("afterend", ` <button type="button" class="fm-alt" data-fm="start">Play the guided match</button>`);
    }
  }).observe(document.body, { childList: true });
  if (/[?&]first-match\b/.test(location.search)) setTimeout(start, 900);

  const style = document.createElement("style");
  style.textContent = `
    #fmPanel { position: fixed; right: 40px; bottom: 240px; z-index: 131; width: 300px; box-sizing: border-box; padding: 12px 14px; border-radius: 12px;
      color: #f3e7c9 !important; font: 14.5px/1.45 system-ui, sans-serif; background: rgb(22,16,8) !important; border: 1px solid #c99a3a; box-shadow: 0 10px 30px rgba(0,0,0,.65); }
    #fmPanel .fm-top { display: flex; justify-content: space-between; font: 700 11px system-ui, sans-serif; color: #cdbb90; }
    #fmPanel .fm-bar { display: block; height: 4px; margin: 6px 0 8px; border-radius: 2px; background: rgba(246,215,122,.18); overflow: hidden; }
    #fmPanel .fm-bar i { display: block; height: 100%; background: #f6d77a; transition: width .3s; }
    #fmPanel b { display: block; font: 700 19px Georgia, serif; color: #f6d77a; }
    #fmPanel p { margin: 5px 0; color: #f3e7c9 !important; }
    #fmPanel .fm-say { font-weight: 700; font-size: 15.5px; }
    #fmPanel .fm-why { color: #d8caa6 !important; }
    #fmPanel .fm-nudge { color: #ffc37a !important; font-weight: 600; }
    .fm-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 9px; }
    #fmPanel button, #fmEnd button, #fmOffer button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 8px; font: 700 13.5px system-ui, sans-serif; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
    #fmPanel button.ghost, #fmEnd button.ghost, #fmOffer button.ghost { background: none !important; color: #cdbb90 !important; border: 1px solid #8a6d33; }
    #fmPanel button:focus-visible, #fmEnd button:focus-visible, #fmOffer button:focus-visible { outline: 3px solid #fff3cf; outline-offset: 2px; }
    #fmRing { position: fixed; z-index: 130; pointer-events: none; box-sizing: border-box; border: 4px solid #fff3cf; border-radius: 14px; box-shadow: 0 0 0 2px #1b1308, 0 0 22px 6px rgba(255,214,110,.85); animation: fmPulse 1.1s ease-in-out infinite alternate; }
    #fmRing.round { border-radius: 50%; }
    #fmRing[hidden] { display: none; }
    #fmRing i { position: absolute; left: 50%; top: -34px; width: 0; height: 0; margin-left: -13px; border: 13px solid transparent; border-top: 18px solid #fff3cf; border-bottom: 0; filter: drop-shadow(0 0 3px #1b1308); }
    @keyframes fmPulse { from { transform: scale(1); } to { transform: scale(1.07); } }
    @media (prefers-reduced-motion: reduce) { #fmRing { animation: none; } }
    body.fm-on #mulliganBtn, body.fm-on #mulliganRailBtn, body.fm-on #msWarn, body.fm-on #msHint, body.fm-on #vicScreen { display: none !important; }
    #fmEnd { position: fixed; inset: 0; z-index: 9900; display: grid; place-items: center; padding: 14px; overflow: auto; background: rgba(8,6,3,.78); }
    #fmEnd .fm-card { display: grid; grid-template-columns: 230px 1fr; width: min(760px, 96vw); overflow: hidden; border-radius: 14px; color: #f3e7c9; font: 15px/1.5 system-ui, sans-serif; background: rgb(22,16,8); border: 1px solid #c99a3a; box-shadow: 0 14px 50px rgba(0,0,0,.7); }
    #fmEnd img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
    #fmEnd .fm-card > div { padding: 20px 24px; }
    #fmEnd h2 { margin: 0 0 6px; font: 700 34px Georgia, serif; color: #f6d77a; }
    #fmEnd ul { margin: 8px 0 14px; padding-left: 20px; } #fmEnd li { margin-bottom: 5px; } #fmEnd li b { color: #f6d77a; }
    #fmOffer { display: flex; align-items: center; justify-content: center; gap: 10px 14px; flex-wrap: wrap; padding: 12px 18px; border-radius: 12px; background: rgba(18,12,5,.88); border: 2px solid #f6d77a; box-shadow: 0 8px 26px rgba(0,0,0,.65); }
    #fmOffer b { display: block; font: 700 19px Georgia, serif; color: #f6d77a; } #fmOffer span { font-size: 14px; }
    html.corn-booting #fmOffer { opacity: .35; pointer-events: none; }
    #msHowTo .fm-alt { background: none !important; color: #f3e7c9 !important; border: 1px solid #c99a3a; margin-left: 8px; }
    @media (max-width: 760px) { #fmPanel { left: 8px; right: 8px !important; bottom: auto !important; top: 4px; width: auto; } #fmPanel .fm-why { display: none; } #fmEnd .fm-card { grid-template-columns: 1fr; } #fmEnd img { height: 130px; } }
  `;
  document.head.appendChild(style);
  window.CornFirstMatch = { start, leave, STEPS, get step() { return step; }, get active() { return on(); }, box: () => targetBox()?.r || null };
})();
