// v0.198: the dragons under the mountain. Eight cards for the Dwarves (docs/dwarves_dragons_first8.md): four Dragons, two Dwarves who
// tend them and two Spells. The user's idea: Dwarves and Dragons as one faction.
//
//   Dragon       keywords.Dragon. Can also be played on an empty Mountain next to one of its side's Units, and walks on Mountains (not on
//                Watchtowers). Asleep it doesn't strike back (sleepsThroughV198 in game.js) and wakes a turn sooner when it is given Plate
//                and when another of its side's Units dies within 2 of it, each once a turn. It can't wear Skidbladnir.
//   Slumber (X)  the Titans' status (finishers.js): statuses.Slumber.value counts down at the start of its owner's turns, and it wakes at
//                the one that finds 0. "A turn sooner" takes 1 off; below 0 it wakes at once.
//   Waking       u.wokeV198 marks that it has happened.
//   Breath (X)   1 AP instead of attacking: X damage to each enemy on the 3 tiles in front. Two clicks: a direction, then the same tile again.
//
// Loads after dwarf-leaders.js, so that its rules sit outside all the others'.
(function () {
  "use strict";

  const D = window.CornDwarves, L = window.CornDwarfLeaders, addCard = window.CornExpansionCards?.addCard, db = window.CARD_DB;
  if (!D || !L || !addCard || !db) return;
  const F = "Dwarves";
  const tuning = { stir: 2, debt: 2 }; // how near a death has to be

  // ---- cards ---------------------------------------------------------------------------------------------------------------
  const U = (id, name, cost, attack, health, keywords, text, flavour) => ({
    id: `dwarf_${id}`, name, faction: F, archetype: "deep", type: "Unit", cost, attack, health, move: 2, range: 1, keywords, text, flavour
  });
  const S = (id, name, cost, effect, text, flavour) => ({
    id: `dwarf_${id}`, name, faction: F, archetype: "deep", type: "Spell", cost, target: "ally", effect, text, flavour
  });
  const CARDS = [
    U("cellar_drake", "Cellar Drake", 3, 4, 4, { Dragon: 1, Slumber: 1 }, "Dragon. Slumber (1): it sleeps through your next turn. It wakes a turn sooner when it gains Plate, or when another of your Units dies within 2 of it.", "It was curled round the winter barrels. We drank standing up."),
    U("the_bellmouth", "The Bellmouth", 5, 5, 7, { Dragon: 1, Slumber: 2, Breath: 3 }, "Dragon. Slumber (2). Breath (3): instead of attacking, deal 3 damage to each enemy on the 3 tiles in front of it (1 AP).", "The echo came back with teeth in it."),
    U("ninth_stair_sleeper", "Sleeper Under the Ninth Stair", 6, 6, 8, { Dragon: 1, Slumber: 2, Waking: 3 }, "Dragon. Slumber (2). Waking: each enemy next to it takes 3 damage.", "Mind the eighth stair. Do not discuss the ninth."),
    U("the_one_we_dug_around", "The One We Dug Around", 7, 7, 10, { Dragon: 1, Slumber: 3, Breath: 4 }, "Dragon. Slumber (3). Breath (4): instead of attacking, deal 4 damage to each enemy on the 3 tiles in front of it (1 AP).", "There is a blank on the map. The blank is breathing."),
    U("debt_bearer", "Debt-Bearer", 1, 1, 2, { Bequest: 1, Debt: 1 }, "Bequest (1). When it dies, your sleeping Dragons within 2 wake.", "Somebody signed for it. Somebody always signs."),
    U("long_sleep_keeper", "Keeper of the Long Sleep", 3, 2, 5, { Taunt: 1, Vigil: 1 }, "Taunt. At the start of your turn, draw 1 if one of your Dragons sleeps next to it.", "Forty years of quiet, and then you lot with the hammers."),
    S("bang_the_pots", "Bang the Pots", 2, { kind: "dragon_pots", amount: 2, draw: 1 }, "Target allied Unit gains Plate (2). If it is a sleeping Dragon, it wakes. Draw 1.", "There is a proper bell for this. Nobody could find it."),
    S("turns_over", "It Turns Over in Its Sleep", 3, { kind: "dragon_quake", amount: 2 }, "Each enemy next to target allied Unit takes 2 damage. If it is a Dragon, asleep or awake, each enemy within 2 instead.", "Nine dead, two walls down, and it never opened an eye.")
  ];
  for (const card of CARDS) addCard(card, "dwarves-v0.198");

  const KEYWORDS = {
    Dragon: ["Dwarves", "It can also be played on an empty Mountain next to one of your Units, and it walks on Mountains. Asleep, it doesn't strike back, and it wakes a turn sooner when it gains Plate and when another of your Units dies within 2 of it (each once a turn). It can't wear Skidbladnir or climb a Watchtower."],
    Breath: ["Dwarves", "Breath (X): for 1 AP, instead of attacking, choose a direction. Each enemy on the 3 tiles in front of it takes X damage and doesn't strike back."],
    Waking: ["Dwarves", "Waking (X): when it wakes, each enemy next to it takes X damage. This happens once."],
    Vigil: ["Dwarves", "At the start of your turn, draw 1 if one of your Dragons sleeps next to it."],
    Debt: ["Dwarves", "When it dies, your sleeping Dragons within 2 of it wake at once."]
  };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- Motsognir's deck: ten cards make room for the dragons -------------------------------------------------------------------
  const deck = window.DECK_DB?.leader_dwarf_motsognir?.cardIds;
  if (deck) {
    for (const id of "tunnel_fighter tunnel_fighter long_ledger cave_in reckoner master_builder halls_guardian bolt_thrower oathkeeper steam_behemoth".split(" ")) {
      const i = deck.indexOf(`dwarf_${id}`);
      if (i >= 0) deck.splice(i, 1);
    }
    deck.push(..."cellar_drake cellar_drake the_bellmouth the_bellmouth ninth_stair_sleeper the_one_we_dug_around long_sleep_keeper debt_bearer bang_the_pots turns_over".split(" ").map((id) => `dwarf_${id}`));
  }

  // ---- helpers ------------------------------------------------------------------------------------------------------------------
  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const guard = (what, fn) => { try { return fn(); } catch (error) { console.warn(`Dragons ${what}:`, error); return undefined; } };
  const kw = (u, name) => (u?.keywords?.[name] && hasKeyword(u, name) ? Number(keywordValue(u, name, 1)) || 1 : 0);
  const mineOf = (owner) => state.units.filter((u) => u.alive && u.owner === owner);
  const foesOf = (owner) => state.units.filter((u) => u.alive && u.health > 0 && isFoe(u.owner, owner));
  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  const called = (u) => u.name.split(",")[0];
  const isDragon = (u) => !!u?.keywords?.Dragon; // what it is: Silence doesn't change that
  const asleep = (u) => isDragon(u) && !!u.statuses?.Slumber;

  // ---- falling asleep and waking ---------------------------------------------------------------------------------------------------
  const previousMakeUnit = makeUnitFromCard;
  makeUnitFromCard = function (card) {
    const unit = previousMakeUnit.apply(this, arguments);
    if (unit && card?.keywords?.Dragon && card.keywords.Slumber) (unit.statuses ||= {}).Slumber = { name: "Slumber", value: card.keywords.Slumber, duration: null };
    return unit;
  };
  function strike(source, foes, amount, text) {
    const standing = foes.filter((f) => f.type !== "Leader");
    for (const f of foes) if (f.alive) dealDamage(source, f, amount, text);
    cleanupDead();
    if (source) for (const f of standing) if (!f.alive) D.remember?.(source, f);
  }
  function onWake(u) {
    if (u.wokeV198 || !u.alive) return;
    u.wokeV198 = 1;
    const n = kw(u, "Waking"), near = n ? foesOf(u.owner).filter((f) => distance(f.pos, u.pos) === 1) : [];
    if (near.length) strike(u, near, n, "Waking damage");
  }
  function wake(u) {
    if (!asleep(u) || !u.alive) return;
    delete u.statuses.Slumber;
    log(`${u.name} wakes from its Slumber.`);
    onWake(u);
  }
  // kind: "plate" or "death", each once a turn.
  function sooner(u, kind, why) {
    if (!asleep(u) || !u.alive || u.stirredV198?.[kind] === turnNow()) return;
    (u.stirredV198 ||= {})[kind] = turnNow();
    const sleep = u.statuses.Slumber;
    sleep.value = (Number(sleep.value) || 0) - 1;
    if (sleep.value < 0) return wake(u);
    log(`${u.name} stirs: ${why}. It will wake a turn sooner.`);
  }
  const plated = (list) => guard("plate", () => { for (const u of list) sooner(u, "plate", "it was given Plate"); }); // called by dwarves.js and dwarf-leaders.js
  const previousEquip = equipArtifact;
  equipArtifact = function (card, unit) {
    const result = previousEquip.apply(this, arguments);
    if (card?.grants?.keywords?.Plate) plated([unit]);
    return result;
  };

  const previousCleanupDead = cleanupDead;
  cleanupDead = function () {
    if (!live() || !state.units.some(asleep)) return previousCleanupDead.apply(this, arguments);
    const gone = new Set(state.units.filter((u) => !u.alive));
    const result = previousCleanupDead.apply(this, arguments);
    guard("deaths", () => {
      const dead = state.units.filter((u) => !u.alive && !gone.has(u) && u.type === "Unit" && u.pos);
      for (const u of dead) {
        const near = mineOf(u.owner).filter((d) => asleep(d) && distance(d.pos, u.pos) <= tuning.stir);
        for (const d of near) if (kw(u, "Debt")) { log(`${u.name}'s debt is paid.`); wake(d); } else sooner(d, "death", `${u.name} died beside it`);
      }
    });
    return result;
  };

  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const sleepers = live() ? mineOf(playerId).filter(asleep) : [];
    const result = previousStartTurn.apply(this, arguments);
    guard("start of turn", () => {
      if (!live() || state.winner) return;
      for (const u of sleepers) if (u.alive && !asleep(u)) onWake(u);
      const beds = mineOf(playerId).filter(asleep);
      if (beds.length) for (const u of mineOf(playerId)) {
        if (!kw(u, "Vigil") || !beds.some((d) => distance(d.pos, u.pos) === 1)) continue;
        log(`${u.name} keeps the watch: draw 1.`);
        drawCard(playerId);
      }
    });
    return result;
  };

  // ---- Mountains: a bed, and a road ------------------------------------------------------------------------------------------------
  const beds = (owner) => {
    const mine = mineOf(owner).filter((u) => u.type === "Unit" || u.wornV197);
    return allCells().filter((h) => isPlayableCell(h) && terrainAt(h) === Terrain.MOUNTAIN && !L.isTower(h) && !unitAt(h) && mine.some((u) => distance(u.pos, h) === 1));
  };
  const previousLegalSpawns = legalSpawns;
  legalSpawns = function (cardId, owner) {
    const tiles = previousLegalSpawns.apply(this, arguments);
    if (!db[cardId]?.keywords?.Dragon || !live() || !Array.isArray(tiles)) return tiles;
    return tiles.concat(beds(owner).filter((h) => !tiles.some((t) => sameHex(t, h))));
  };
  let bed = null; // the Mountain a Dragon is being played on
  const previousSource = spawnSourceFor;
  spawnSourceFor = function (h) {
    return previousSource.apply(this, arguments) || (bed && sameHex(bed, h) ? "a Mountain" : null);
  };
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function (cardIndex, pos) {
    const card = db[state.players[state.activePlayer]?.hand?.[cardIndex]];
    if (!card?.keywords?.Dragon || terrainAt(pos) !== Terrain.MOUNTAIN) return previousPlayUnit.apply(this, arguments);
    bed = { ...pos };
    try { return previousPlayUnit.apply(this, arguments); } finally { bed = null; }
  };
  const previousMovementCost = movementCost;
  movementCost = function (unit, dest) {
    if (isDragon(unit) && dest && terrainAt(dest) === Terrain.MOUNTAIN) return L.isTower(dest) ? Infinity : 1;
    return previousMovementCost.apply(this, arguments);
  };

  // ---- Breath --------------------------------------------------------------------------------------------------------------------------
  const AIM_MODE = "breath_v198", SURE_MODE = "breath_sure_v198";
  const centre = (u, d) => add(u.pos, DIRECTIONS[d]);
  const breathTiles = (u, d) => frontArc(u.pos, d).filter(isPlayableCell);
  const breathHits = (u, d) => { const tiles = breathTiles(u, d); return foesOf(u.owner).filter((f) => tiles.some((h) => sameHex(h, f.pos))); };
  const breathWays = (u) => [0, 1, 2, 3, 4, 5].filter((d) => isPlayableCell(centre(u, d)) && breathHits(u, d).length);
  function breathBlocker(unit) {
    if (!unit?.alive || unit.owner !== state.activePlayer || !unit.keywords?.Breath) return "no";
    if (isSilenced(unit)) return `${unit.name} is Silenced and can't use its Breath.`;
    if (asleep(unit)) { const n = Number(unit.statuses.Slumber.value) || 0; return `${unit.name} is asleep. It ${n < 1 ? "wakes at the start of your next turn" : `sleeps through your next ${n === 1 ? "turn" : `${n} turns`}`}.`; }
    const cannot = canActWith(unit);
    if (cannot) return cannot;
    if (window.CornPlaytestV015812?.arriving(unit)) return `${unit.name} was played this turn: it can use its Breath from your next turn.`;
    if ((unit.attacksMade || 0) >= 1) return `${unit.name} has already attacked this turn.`;
    if ((unit.remainingAP || 0) < 1) return "Breath needs 1 AP.";
    if (!breathWays(unit).length) return "Breath reaches the tiles next to it, and no enemy stands there.";
    return "";
  }
  function breathe(unit, d) {
    const hit = breathHits(unit, d), n = kw(unit, "Breath");
    unit.remainingAP -= 1;
    unit.attacksMade = (unit.attacksMade || 0) + 1;
    unit.facing = d;
    log(`${unit.name} breathes on ${hit.map(called).join(", ")}.`);
    state.breathV198 = { n: (state.breathV198?.n || 0) + 1, tiles: breathTiles(unit, d) };
    strike(unit, hit, n, "Breath damage");
  }
  let aimCache = null, aimed = null; // aimed: the direction being asked about
  const light = (tiles) => { aimCache = { ...emptyLegalCache(), spellRange: tiles, spellTileTargets: tiles }; legalCache = aimCache; };
  function beginAim(unit) {
    const blocker = breathBlocker(unit);
    if (blocker) { setMessage(blocker); return render(); }
    mode = AIM_MODE;
    aimed = null;
    light(breathWays(unit).map((d) => centre(unit, d)));
    setMessage(`${unit.name}: choose a direction. You see what it hits before anything happens.`);
    render();
  }
  function beginSure(unit, d) {
    mode = SURE_MODE;
    aimed = d;
    light(people() ? breathTiles(unit, d) : [centre(unit, d)]); // people see all 3 tiles lit, in the 3D view too; a bot is only offered the yes
    setMessage(`${unit.name}: Breath on ${breathHits(unit, d).map(called).join(", ")}? Click the same tile again to go ahead.`);
    render();
  }
  const stop = () => { mode = "unit"; aimCache = null; aimed = null; };
  const previousOnHexClick = onHexClick;
  onHexClick = function (h) {
    if (mode !== AIM_MODE && mode !== SURE_MODE) return previousOnHexClick.apply(this, arguments);
    const unit = selectedUnit(), was = aimed, able = !!unit && !breathBlocker(unit);
    const d = able ? breathWays(unit).find((x) => sameHex(centre(unit, x), h)) : undefined;
    if (d !== undefined && d !== was) return beginSure(unit, d); // another direction is another question, never a yes
    stop();
    if (d === undefined) setMessage("No Breath used.");
    else breathe(unit, d);
    render();
  };
  const previousExpendSelected = expendSelected;
  expendSelected = function () {
    const unit = selectedUnit();
    if (unit?.keywords?.Breath) return beginAim(unit);
    return previousExpendSelected.apply(this, arguments);
  };
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      if (!unit?.keywords?.Breath) return previousAbilityInfo.apply(this, arguments);
      const blocker = breathBlocker(unit);
      return { label: `Breath (${kw(unit, "Breath") || unit.keywords.Breath})`, enabled: !blocker, hint: blocker || `${unit.name}: ${kw(unit, "Breath")} damage to each enemy on the 3 tiles in front of it, instead of attacking (1 AP).`, kind: "expend" };
    };
  }

  // The tiles it would hit, the question beside them, and the blast itself (on both screens of an online match).
  let blastSeen = null;
  function hexPoints(h) {
    const c = axialToPixel(h), real = document.querySelector(`#boardSvg polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`);
    return { c, points: real?.getAttribute("points") || "" };
  }
  function overlay(cls, tiles) {
    const svg = document.getElementById("boardSvg");
    if (!svg) return null;
    const NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "g");
    g.setAttribute("class", cls);
    g.setAttribute("pointer-events", "none");
    for (const h of tiles) {
      const { points } = hexPoints(h);
      if (!points) continue;
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("points", points);
      g.appendChild(p);
    }
    svg.appendChild(g);
    return g;
  }
  const people = () => !window.CORN_TRIAL_RUN && !(typeof v058IsBotTurn === "function" && v058IsBotTurn());
  function drawAim() {
    if (window.CORN_TRIAL_RUN) return;
    document.querySelectorAll("#boardSvg .dragon-aim, #boardSvg .dragon-bed").forEach((n) => n.remove());
    // A Dragon picked in the hand: light the Mountains it can lie down on (the zone's own outline doesn't cover them).
    const picked = mode === "card" && people() ? CARD_DB[state?.players?.[state.activePlayer]?.hand?.[selectedCardIndex]] : null;
    if (picked && isDragon(picked)) overlay("dragon-bed", (legalCache?.spawns || []).filter((h) => terrainAt(h) === "Mountain"));
    if (mode === AIM_MODE && people()) overlay("dragon-aim dragon-choice", legalCache?.spellTileTargets || []); // the directions there are, clear in 2D too
    document.body.classList.toggle("dragon-asking", mode === SURE_MODE); // the hover box about a Unit would cover the question
    const blast = state?.breathV198;
    if (blastSeen === null || !blast) blastSeen = blast?.n || 0;
    else if (blast.n !== blastSeen) {
      blastSeen = blast.n;
      const g = overlay("dragon-blast", blast.tiles);
      if (g) setTimeout(() => g.remove(), 900);
    }
    const unit = mode === SURE_MODE && aimed != null && people() ? selectedUnit() : null;
    let box = document.getElementById("breathChoiceV198");
    if (!unit) { box?.remove(); return; }
    const way = aimed, tiles = breathTiles(unit, way), hit = breathHits(unit, way), n = kw(unit, "Breath");
    overlay("dragon-aim", tiles);
    if (!box) {
      box = document.createElement("div");
      box.id = "breathChoiceV198";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", "Breath");
      document.body.appendChild(box);
    }
    const button = (cls, title, text, act) => {
      const b = document.createElement("button"), head = document.createElement("strong");
      b.type = "button";
      b.className = cls;
      head.textContent = title;
      b.append(head);
      if (text) { const line = document.createElement("span"); line.textContent = text; b.append(line); }
      b.addEventListener("click", act);
      return b;
    };
    const who = hit.map((f) => `${called(f)}${!f.wornV197 && f.health <= n ? " (dies)" : ""}`).join(", ");
    box.replaceChildren(
      button("br-go", "Use Breath", `${n} damage to ${who}.`, () => onHexClick(centre(unit, way))),
      button("br-back", "Another direction", "", () => beginAim(unit))
    );
    const rects = tiles.map((h) => document.querySelector(`#boardSvg polygon.hex[data-q="${h.q}"][data-r="${h.r}"]`)?.getBoundingClientRect()).filter(Boolean);
    if (!rects.length) return;
    const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right)), low = Math.max(...rects.map((r) => r.bottom)), high = Math.min(...rects.map((r) => r.top));
    const w = box.offsetWidth, tall = box.offsetHeight, y = low + 10 + tall < window.innerHeight ? low + 10 : Math.max(8, high - tall - 10);
    box.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, (left + right) / 2 - w / 2)))}px`;
    box.style.top = `${Math.round(y)}px`;
  }
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    if ((mode === AIM_MODE || mode === SURE_MODE) && aimCache) legalCache = aimCache;
    const result = previousRenderBoard.apply(this, arguments);
    guard("aim", drawAim);
    return result;
  };

  // ---- Spells ------------------------------------------------------------------------------------------------------------------------------
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    const kind = effect?.kind || "";
    if (!kind.startsWith("dragon_")) return previousResolve.apply(this, arguments);
    if (!target) return undefined;
    const owner = state.activePlayer;
    if (kind === "dragon_pots") {
      const sleeping = asleep(target);
      if (sleeping) (target.stirredV198 ||= {}).plate = turnNow(); // it wakes outright, not a turn sooner
      D.addPlate([target], effect.amount, card.name);
      if (sleeping) wake(target);
      for (let i = 0; i < (effect.draw || 0); i++) drawCard(owner);
    } else if (kind === "dragon_quake") {
      const near = foesOf(owner).filter((f) => distance(f.pos, target.pos) <= (isDragon(target) ? 2 : 1));
      log(`${card.name}: the ground shakes around ${called(target)}${near.length ? "" : ", but no enemy is close enough"}.`);
      strike(null, near, effect.amount, `${card.name} damage`);
    }
    cleanupDead();
    return undefined;
  };

  const style = document.createElement("style");
  style.textContent = `
    #boardSvg .dragon-choice polygon { fill: rgba(255, 138, 48, .22); }
    body.dragon-asking #bhUnitCard { display: none !important; }
    #boardSvg .dragon-bed polygon { fill: rgba(74, 163, 255, .30); stroke: #a9d3ff; stroke-width: 3.5; }
    #boardSvg .dragon-aim polygon { fill: rgba(255, 138, 48, .42); stroke: #ffd08a; stroke-width: 2.5; }
    #boardSvg .dragon-blast polygon { fill: #ffb45a; stroke: #fff1cf; stroke-width: 3; animation: dragonBlast .85s ease-out forwards; }
    @keyframes dragonBlast { 0% { opacity: 0; } 18% { opacity: .95; } 100% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { #boardSvg .dragon-blast polygon { animation-duration: .01s; } }
    #breathChoiceV198 { position: fixed; left: 8px; top: 8px; z-index: 9000; display: flex; gap: 8px; padding: 10px; max-width: min(94vw, 520px);
      background: rgba(24, 18, 14, .96); border: 1px solid #d8925c; border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
    #breathChoiceV198 button { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; justify-content: center; text-align: left; min-height: 44px; padding: 8px 12px;
      background: #3a2a20; color: #f6e9d8; border: 1px solid #7d5a40; border-radius: 8px; cursor: pointer; font: inherit; }
    #breathChoiceV198 .br-go { background: #7a3a16; border-color: #ffbf8c; }
    #breathChoiceV198 button strong { font-size: 15px; }
    #breathChoiceV198 button span { font-size: 12.5px; line-height: 1.35; }
    #breathChoiceV198 button:hover, #breathChoiceV198 button:focus-visible { background: #53392a; border-color: #ffbf8c; }
    #breathChoiceV198 .br-go:hover, #breathChoiceV198 .br-go:focus-visible { background: #96491d; }
    @media (max-width: 640px) { #breathChoiceV198 { flex-direction: column; width: 88vw; } }`;
  document.head.appendChild(style);

  window.CornDwarfDragons = {
    version: "0.217.1", ids: CARDS.map((c) => c.id), tuning, keywords: Object.keys(KEYWORDS),
    isDragon, asleep, wake, sooner, plated, beds, breathWays, breathHits, breathTiles, breathBlocker, breathe
  };
})();
