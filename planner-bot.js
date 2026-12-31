// v0.153 — Planner bot.
//
// The Classic Playtest Bot runs a fixed priority list (retreat, attack, play a
// card, move). The Planner instead tries its options against the real rules:
// for each step it lists every legal action (every move, attack, card play,
// spell source and target, and Unit ability), plays each one on a throw-away
// copy of the match with drawing, sound and messages switched off, scores the
// result, puts everything back, and then does the best one for real. New
// cards and keywords work for it with no bot code, because it uses the same
// functions as a player's clicks.
//
// It plays with full knowledge: the score reads the opponent's hand, and on
// Hard it plays out the opponent's reply, which draws the real next card of
// their deck.
//
// Difficulty: Easy (one action ahead, some randomness), Normal (plans two
// actions ahead), Hard (three ahead, then plays out the opponent's reply).
// Personality: Tactician (trades well), Rusher (goes for the Leader), Warden
// (holds the Heartland and Mana Wells, guards its Leader). "Classic" keeps the
// old bot. Chosen on the setup screen; saved in this browser.
//
// From the console: CornPlanner.setSetting({ level: "hard", personality: "rusher" })
// For bot-vs-bot tests: CornPlanner.seatOverride = { P1: { level: "classic" }, P2: { level: "hard" } }
(function () {
  "use strict";

  const STORE_KEY = "cornPlannerBotV153";
  const LEVELS = {
    classic: { label: "Classic" },
    easy: { label: "Easy", depth: 1, beam: 0, reply: false, noise: 8, budgetMs: 60 },
    // v0.158.21: budgets raised (160 → 400, 380 → 800). Late in a game a trial costs ~3 ms, so
    // 160 ms gave a hand of 17 cards about one trial each and three-click Spells were never tried.
    normal: { label: "Normal", depth: 2, beam: 5, reply: false, noise: 0, budgetMs: 400 },
    hard: { label: "Hard", depth: 3, beam: 5, reply: true, replyCandidates: 4, noise: 0, budgetMs: 800 },
    // v0.166: Brutal looks further (4 steps), keeps more lines open, checks more of your replies,
    // and thinks longer. Its Leader also starts with 2 more Health (see brutalEdge below).
    brutal: { label: "Brutal", depth: 4, beam: 7, reply: true, replyCandidates: 6, noise: 0, budgetMs: 1300, edge: true }
  };
  const PERSONALITIES = {
    tactician: { label: "Tactician", myLeader: 14, enemyLeader: 16, material: 1.0, threat: 4, lethalRisk: 320, pressure: 1.2, advance: 0.35, wells: 6, heart: 3, hand: 2, mana: 0.6, kill: 60, exposure: 0.6, trade: 0.5 },
    rusher: { label: "Rusher", myLeader: 11, enemyLeader: 26, material: 0.8, threat: 2.8, lethalRisk: 240, pressure: 2.6, advance: 0.9, wells: 3, heart: 1.5, hand: 1.6, mana: 0.4, kill: 90, exposure: 0.3, trade: 1.1 },
    warden: { label: "Warden", myLeader: 18, enemyLeader: 12, material: 1.1, threat: 5, lethalRisk: 420, pressure: 0.8, advance: 0.15, wells: 9, heart: 6, hand: 2.2, mana: 0.7, kill: 50, exposure: 0.8, trade: 0.3 }
  };
  // legalCache lists a click can come from. The others (attackRange, spellRange…) only draw rings.
  const CLICK_KEYS = ["moves", "attacks", "spawns", "cardTargets", "cardSources", "spellTileTargets", "absorbTargets"];
  const MAX_CLICKS = 4;
  const BAD_STATUS = /stun|root|poison|silence|burn|slow|weak|mark|freez|chill|blind|emerg|exhaust|aflame|bleed|curse|doom|fear|dragged/i;

  const api = window.CornPlanner = {
    LEVELS, PERSONALITIES,
    seatOverride: null,
    goals: false, // Harvest Run: play for the fight's own goal (goalScore). harvest-run.js turns it on for the enemy
    stats: { decisions: 0, trials: 0, ms: 0, lastMs: 0, lastTrials: 0, fallbacks: 0 },
    setting: loadSetting(),
    setSetting(next) {
      api.setting = { ...api.setting, ...next };
      try { localStorage.setItem(STORE_KEY, JSON.stringify(api.setting)); } catch {}
      syncSetupControls();
      return api.setting;
    },
    seatConfig,
    evaluate: (seat) => evaluate(seat, weightsFor(seatConfig(seat))),
    plan: (seat) => plan(seatConfig(seat || state.activePlayer)),
    label: brainLabel,
    // v0.193: a level can bring its own planner (strategist-bot.js adds "strategist"). It gets the
    // same helpers and returns the same { steps } or { end }, so the turn step below runs it as is.
    planners: {},
    internals: { sandbox, runStep, pending, clickTargets, attackOf, terrainScore, harvestScore, weightsFor, setUi, levelAdded: () => levelAdded() }
  };

  // v0.195: the Strategist is the standard opponent. Picking an opponent has always saved the level along with the style,
  // so a saved "normal" is nearly always the old standard, not a choice: it moves over once. After that, what you pick stays.
  const MOVED_KEY = "cornPlannerStandardV195";
  function loadSetting() {
    const standard = LEVELS.strategist ? "strategist" : "normal";
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (saved && LEVELS[saved.level] && PERSONALITIES[saved.personality]) {
        if (saved.level === "normal" && standard !== "normal" && !localStorage.getItem(MOVED_KEY)) { saved.level = standard; localStorage.setItem(STORE_KEY, JSON.stringify(saved)); }
        if (LEVELS.strategist) localStorage.setItem(MOVED_KEY, "1");
        return saved;
      }
      if (LEVELS.strategist) localStorage.setItem(MOVED_KEY, "1");
    } catch {}
    return { level: standard, personality: "tactician" };
  }
  // A level that registers after this file: the menu and the saved choice were read without it.
  const levelOptions = () => Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
  function levelAdded() {
    const menu = document.getElementById("setupBotLevelV153");
    if (menu) menu.innerHTML = levelOptions();
    api.setting = loadSetting();
    syncSetupControls();
  }
  function seatConfig(seat) {
    const o = api.seatOverride && api.seatOverride[seat];
    const cfg = { ...api.setting, ...(o || {}) };
    if (!LEVELS[cfg.level]) cfg.level = "normal";
    if (!PERSONALITIES[cfg.personality]) cfg.personality = "tactician";
    return cfg;
  }
  function weightsFor(cfg) { return PERSONALITIES[cfg.personality] || PERSONALITIES.tactician; }
  function brainLabel(cfg) {
    cfg = cfg || api.setting;
    if (cfg.level === "classic") return "Classic Playtest Bot";
    return `${cfg.level === "strategist" ? "" : "Planner "}${LEVELS[cfg.level].label} · ${PERSONALITIES[cfg.personality].label}`;
  }

  // ---- trial runs: copy the match, try something, put everything back ---------

  const noop = function () {};
  let silenced = null;
  let trialCount = 0;
  // v0.187.1: a fixed thinking budget for sims. With api.trialsPerMs set, the search's clock
  // counts trials instead of milliseconds (budgetMs × trialsPerMs trials a decision), so a bot
  // plays the same however busy the computer is. Unset (normal play): the real clock.
  const clock = () => (api.trialsPerMs > 0 ? trialCount / api.trialsPerMs : performance.now());

  function uiNow() {
    return { mode, selectedUnitId, selectedCardIndex, selectedSpellSourceId, spellProgress, legalCache };
  }
  function setUi(ui) {
    mode = ui.mode;
    selectedUnitId = ui.selectedUnitId;
    selectedCardIndex = ui.selectedCardIndex;
    selectedSpellSourceId = ui.selectedSpellSourceId;
    spellProgress = ui.spellProgress;
    legalCache = ui.legalCache;
  }
  function capture() { return structuredClone({ s: state, ui: uiNow() }); }
  function load(node) {
    const copy = structuredClone(node);
    state = copy.s;
    setUi(copy.ui);
  }

  // Runs fn with the real match put aside; whatever fn does to the copies is thrown away.
  function sandbox(fn) {
    const real = { s: state, ui: uiNow() };
    const outer = !silenced;
    if (outer) {
      silenced = {
        render, renderBoard, renderHand, setMessage, bootRender,
        schedule: v058MaybeScheduleBot, confirm: window.confirm, alert: window.alert, prompt: window.prompt
      };
      render = noop; renderBoard = noop; renderHand = noop; setMessage = noop; bootRender = noop;
      v058MaybeScheduleBot = noop;
      window.confirm = () => true; window.alert = noop; window.prompt = () => null;
      window.CORN_TRIAL_RUN = true;
    }
    try {
      return fn();
    } finally {
      state = real.s;
      setUi(real.ui);
      if (outer) {
        render = silenced.render; renderBoard = silenced.renderBoard; renderHand = silenced.renderHand;
        setMessage = silenced.setMessage; bootRender = silenced.bootRender;
        v058MaybeScheduleBot = silenced.schedule;
        window.confirm = silenced.confirm; window.alert = silenced.alert; window.prompt = silenced.prompt;
        window.CORN_TRIAL_RUN = false;
        silenced = null;
      }
    }
  }

  // ---- actions -----------------------------------------------------------------
  // An action is a list of steps, replayed from a saved position:
  //   { t: "unit", id } select a Unit · { t: "card", index } select a hand card
  //   { t: "ability" } press the selected Unit's ability button · { t: "click", q, r } click a tile

  function runStep(step) {
    if (step.t === "unit") return selectUnit(step.id);
    if (step.t === "card") return selectCard(step.index);
    if (step.t === "ability") return v084UseCardAbility();
    if (step.t === "click") return onHexClick({ q: step.q, r: step.r });
    if (step.t === "end") return endTurn();
    // v0.156: card options (Empower, Strain, Rally, ...) and Recycle.
    if (step.t === "opt") { if (!window.CornMechanics156?.toggle(step.id)) throw new Error("option refused"); return; }
    if (step.t === "recycle") { if (!window.CornMechanics156?.recycle(step.index)) throw new Error("recycle refused"); return; }
  }
  function pending() {
    return (mode && mode !== "unit") || selectedCardIndex != null || !!spellProgress;
  }
  function clickTargets() {
    const out = [];
    const seen = new Set();
    for (const key of CLICK_KEYS) {
      for (const item of legalCache?.[key] || []) {
        const pos = item && (item.pos || (Number.isFinite(item.q) ? item : null));
        if (!pos) continue;
        const k = pos.q + "," + pos.r;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ t: "click", q: pos.q, r: pos.r });
      }
    }
    return out;
  }
  function stateKey() { return JSON.stringify(state); }

  // Every finished action from `node`, each with the position it leaves. opts.onlyFights
  // skips plain moves (used for the opponent's reply, to keep it quick).
  function expand(node, opts = {}) {
    const results = [];
    const deadline = opts.deadline || Infinity;
    let rootDeadline = deadline;
    // Each starting choice gets a few trials however slow the device is (a three-click Spell
    // needs three), up to a hard cap of three times the budget.
    const MIN_ROOT_TRIALS = 6;
    const hardDeadline = deadline === Infinity ? Infinity : deadline + Math.max(0, deadline - clock()) * 2;
    let rootStart = 0;
    const outOfTime = () => {
      const now = clock();
      if (now > hardDeadline) return true;
      return now > rootDeadline && trialCount - rootStart >= MIN_ROOT_TRIALS;
    };
    const seenKeys = opts.seenKeys || new Set();
    const rootKey = sandbox(() => { load(node); return stateKey(); });
    const me = node.s.activePlayer;

    const explore = (steps, clicksLeft) => {
      if (outOfTime()) return;
      const outcome = sandbox(() => {
        load(node);
        trialCount += 1;
        try {
          for (const step of steps) runStep(step);
        } catch (e) {
          return null;
        }
        if (state.activePlayer !== me && !state.winner) return null; // the action ended the turn
        const key = stateKey();
        const changed = key !== rootKey;
        // A selection changes nothing yet: its clicks come next. A change with no choice left is an action.
        const more = !changed || pending() ? clickTargets() : [];
        return { changed, key, more, after: changed && (!pending() || !more.length) ? capture() : null };
      });
      if (!outcome) return;
      if (outcome.after) {
        if (seenKeys.has(outcome.key)) return;
        seenKeys.add(outcome.key);
        results.push({ steps, node: outcome.after });
        return;
      }
      if (clicksLeft <= 0) return;
      for (const click of outcome.more) {
        if (opts.onlyFights && steps.length === 1 && steps[0].t === "unit" && !isFightClick(node, steps[0].id, click)) continue;
        explore([...steps, click], clicksLeft - 1);
      }
    };

    // A half-finished choice (a spell's second target, say) continues where it is.
    const roots = [];
    const pendingRoot = sandbox(() => { load(node); return pending() ? clickTargets() : null; });
    if (pendingRoot && pendingRoot.length) {
      for (const click of pendingRoot) roots.push([click]);
    } else {
      const s = node.s;
      const units = s.units.filter((u) => u.alive && u.owner === me);
      for (const u of units) {
        roots.push([{ t: "unit", id: u.id }]);
        const canAbility = sandbox(() => {
          load(node);
          try { selectUnit(u.id); const info = v084AbilityInfo(); return !!info?.enabled; } catch { return false; }
        });
        if (canAbility) roots.push([{ t: "unit", id: u.id }, { t: "ability" }]);
      }
      const player = s.players[me];
      const seenCards = new Set();
      (player.hand || []).forEach((id, index) => {
        const card = CARD_DB[id];
        if (!card || seenCards.has(id)) return; // two copies of a card are the same choice
        seenCards.add(id);
        const opts = window.CornMechanics156?.optionsOf(card) || [];
        const strainable = opts.some((o) => o.id === "strain");
        const cost = window.CornMoult?.fits(card, me) ? 0 : (card.cost || 0) - (strainable ? 2 : 0);
        if (cost <= (player.manaCurrent || 0)) {
          roots.push([{ t: "card", index }]);
          for (const o of opts) if (o.id !== "strain" || (card.cost || 0) <= (player.manaCurrent || 0)) roots.push([{ t: "card", index }, { t: "opt", id: o.id }]);
        }
        if (card.recycleV156 && (player.manaCurrent || 0) >= card.recycleV156) roots.push([{ t: "recycle", index }]);
      });
    }
    // v0.158.21 (sims: from round 9 the bot ended turns with 8 Mana and five playable cards):
    // every Unit's moves were searched before any card, and a big board used the whole time
    // budget first. Cards and abilities now go first, and each starting choice gets a fair
    // share of the time that is left, so nothing is skipped just for coming last.
    const rank = (steps) => (steps[0].t === "unit" && steps.length === 1 ? 1 : 0);
    roots.sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < roots.length; i++) {
      const now = clock();
      if (now > hardDeadline) break;
      rootDeadline = deadline === Infinity ? Infinity : Math.min(deadline, now + Math.max(10, (deadline - now) / (roots.length - i)));
      rootStart = trialCount;
      explore(roots[i], MAX_CLICKS);
    }
    return results;
  }
  function isFightClick(node, unitId, click) {
    return node.s.units.some((u) => u.alive && isFoe(u.owner, node.s.activePlayer) && u.pos.q === click.q && u.pos.r === click.r);
  }

  // ---- scoring a position --------------------------------------------------------

  function dist(a, b) {
    return typeof distance === "function" ? distance(a, b)
      : (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  }
  function attackOf(u) {
    try { return typeof attackValue === "function" ? attackValue(u) : (u.attack || 0); } catch { return u.attack || 0; }
  }
  function unitWorth(u) {
    let v = attackOf(u) * 2.2 + (u.health || 0) * 1.4 + (u.move || 0) * 0.6 + Math.max(0, (u.range || 1) - 1) * 1.2 + 1.5;
    v += Object.keys(u.keywords || {}).length * 0.6;
    for (const status of Object.keys(u.statuses || {})) v += BAD_STATUS.test(status) ? -1.8 : 0.8;
    return v;
  }
  function spellBurn(player, ward) {
    // What the hand could throw at a Leader next turn (it can see the hand).
    const mana = Math.min((player.manaMax || 0), (player.manaCurrent || 0) + Math.max(1, player.turnsTaken || 1));
    const hits = [];
    for (const id of player.hand || []) {
      const card = CARD_DB[id];
      if (!card || card.type !== "Spell" || (card.cost || 0) > mana) continue;
      const m = /deal[s]?\s+(\d+)/i.exec(card.text || "");
      if (m) hits.push(ward ? Math.ceil(+m[1] / 2) : +m[1]);
    }
    hits.sort((a, b) => b - a);
    return (hits[0] || 0) + (hits[1] || 0) * 0.4;
  }
  function reachDamage(attackers, target) {
    let total = 0;
    for (const e of attackers) {
      if (e.statuses?.Stun) continue;
      const reach = (e.move || 0) + (e.range || 1);
      if (dist(e.pos, target.pos) <= reach) total += attackOf(e);
    }
    return total;
  }

  // Higher is better for `me`. Reads the real `state` (call it inside a sandbox for copies).
  function evaluate(me, w) {
    const s = state;
    if (s.winner) return !isFoe(s.winner, me) ? 1e6 : -1e6; // co-op: a teammate's win is ours
    const alive = s.units.filter((u) => u.alive);
    const mine = alive.filter((u) => u.owner === me);
    const foes = alive.filter((u) => isFoe(u.owner, me));
    const myLeader = mine.find((u) => u.type === "Leader");
    // v0.187.3 (live: Harvest Run Skirmish enemies never moved): a Skirmish warband has no War
    // Standard, so there was no Leader and every position scored as already lost. A seat that never
    // had a Leader plays on, without the Leader-safety terms; a seat whose Leader died has lost.
    if (!myLeader && s.units.some((u) => u.owner === me && u.type === "Leader")) return -1e6;
    const foeLeaders = foes.filter((u) => u.type === "Leader");
    const seats = Object.keys(s.players || {}).filter((p) => isFoe(p, me));
    let score = 0;

    if (myLeader) score += myLeader.health * w.myLeader;
    for (const l of foeLeaders) score -= l.health * w.enemyLeader / Math.max(1, foeLeaders.length);
    score += (seats.length - foeLeaders.length) * w.kill * 6; // Leaders already out (3–4 seats)

    for (const u of mine) if (u.type !== "Leader") score += unitWorth(u) * w.material;
    for (const u of foes) if (u.type !== "Leader") score -= unitWorth(u) * w.material;
    // v0.183 (Harvest Run sims: two armies stood side by side for 8+ turns): Health counts the
    // same on both sides, so an even trade scored exactly zero and the bot only attacked when it
    // could see a kill. Damage already dealt to enemy Units is worth a little extra, so pressing
    // an attack beats waiting; a bad trade still scores below zero.
    for (const u of foes) if (u.type !== "Leader") score += Math.max(0, (u.maxHealth || u.health || 0) - (u.health || 0)) * (w.trade ?? 0.5);

    // v0.165 (real games: the bot lost 2–3 Units for each kill): a Unit the enemy can kill
    // next turn is mostly lost already, unless it takes something with it. Count the best
    // attacker in reach in full and the others at half (they can't all reach the same hex).
    const hitters = foes.filter((u) => (u.attack || 0) > 0 && !u.statuses?.Stun);
    for (const u of mine) {
      if (u.type === "Leader") continue;
      const hits = hitters.filter((e) => dist(e.pos, u.pos) <= (e.move || 0) + (e.range || 1)).map(attackOf).sort((a, b) => b - a);
      if (!hits.length) continue;
      const blocked = Math.min(Math.floor((hits[0] || 0) / 2), (u.armour || u.keywords?.Armour || 0) + (u.shield || u.keywords?.Shield || 0));
      const incoming = hits[0] - blocked + hits.slice(1).reduce((t, h) => t + h * 0.5, 0);
      const worth = unitWorth(u) * w.material;
      // A warband with no Leader has nothing to fall back on: it fights instead of waiting out of reach.
      const exposure = (w.exposure ?? 0.6) * (myLeader ? 1 : 0.4);
      if (incoming >= (u.health || 1)) score -= worth * exposure;
      else score -= worth * exposure * 0.25 * (incoming / (u.health || 1));
    }

    // Danger to my Leader next turn: what can reach it, plus burn spells in their hands.
    if (myLeader) {
    let threat = reachDamage(foes.filter((u) => u.type !== "Leader" || (u.attack || 0) > 0), myLeader);
    const unitThreat = threat;
    for (const p of seats) if (s.players[p]) threat += spellBurn(s.players[p], true);
    score -= threat * w.threat;
    if (threat >= myLeader.health) score -= w.lethalRisk;
    else if (threat >= myLeader.health * 0.6) score -= w.lethalRisk * 0.35;
    // Bodyguards next to my Leader; enemies closing in on it.
    let guards = 0;
    for (const u of mine) if (u.type !== "Leader" && dist(u.pos, myLeader.pos) <= 1) guards += 1;
    // v0.163: guards only count when something can actually reach the Leader. With no threat,
    // the bonus kept fresh Units clinging to their Leader in the deploy zone for whole games.
    // (Spells in their hand don't count here: a bodyguard can't block a spell.)
    const danger = unitThreat > 0 || foes.some((u) => dist(u.pos, myLeader.pos) <= 5);
    if (danger) score += Math.min(3, guards) * w.threat * 0.7;
    for (const u of foes) if (dist(u.pos, myLeader.pos) <= 2) score -= w.threat;
    }

    // Pressure on the nearest enemy Leader, and closing the distance.
    // v0.158.21 (sims: both armies parked 5–12 hexes from the enemy Leader until round 30):
    // the longer the game runs, the more closing in and Leader damage are worth.
    const urgency = Math.max(myLeader ? 1 : 2.5, 1 + Math.min(3, Math.max(0, ((s.turnNumber || 1) - 6) * 0.3)));
    for (const l of foeLeaders) score -= l.health * w.enemyLeader * (urgency - 1) * 0.5 / Math.max(1, foeLeaders.length);
    if (foeLeaders.length) {
      const target = foeLeaders.slice().sort((a, b) => a.health - b.health || (myLeader ? dist(myLeader.pos, a.pos) - dist(myLeader.pos, b.pos) : 0))[0];
      const pressure = reachDamage(mine.filter((u) => u.type !== "Leader"), target);
      score += pressure * w.pressure * urgency;
      if (pressure >= target.health) score += w.kill * 0.5;
      // Credit for being close rather than a penalty for being far: a penalty made a fresh
      // Unit in the back row cost more than it was worth, so late in a game (with urgency)
      // the bot stopped deploying (sims: Darius ended games holding 20 cards).
      for (const u of mine) {
        if (u.type === "Leader") continue;
        score += Math.max(0, 14 - dist(u.pos, target.pos)) * w.advance * urgency;
      }
    }

    // Board control: Mana Wells and the Heartland.
    let wells = [];
    try { wells = typeof v061ManaWells === "function" ? v061ManaWells() : []; } catch {}
    // v0.163 (real games: the bot took 0–2 Mana from Wells, humans 24–28): a Well pays +1 Mana
    // every turn it is held, and they sit 6 hexes from the deploy zones, so a search 2–3 actions
    // deep never reached one. Holding is worth more, and walking a Unit toward an open Well counts.
    // Early Wells pay for longer, so they matter most before the armies meet.
    const wellWorth = w.wells * 3 * ((s.turnNumber || 1) <= 10 ? 1.3 : 0.8);
    for (const well of wells) {
      const u = alive.find((x) => x.pos.q === well.pos.q && x.pos.r === well.pos.r);
      // Holding must beat standing next to it (the walk-up credit below tops out near 1.1×).
      if (u) { score += (u.owner === me ? 1.6 : isFoe(u.owner, me) ? -1 : 0.8) * wellWorth; continue; }
      let near = 99;
      for (const m of mine) if (m.type !== "Leader") near = Math.min(near, dist(m.pos, well.pos));
      // Only the nearest Unit feels the pull, so one Unit goes per Well, not the army.
      if (near < 9) score += (1 - near / 9) * wellWorth * 1.2;
    }
    for (const u of alive) {
      if (dist(u.pos, { q: 0, r: 0 }) <= 2) score += (u.owner === me ? 1 : isFoe(u.owner, me) ? -1 / Math.max(1, seats.length) : 0) * w.heart;
    }

    score += terrainScore(s, me, mine, foes);

    const player = s.players[me];
    score += (player.hand || []).length * w.hand;
    // v0.163: only Mana that carries into next turn is worth keeping. Late in a game the
    // refill alone fills you up, so the bot was holding spells to "save" Mana it would lose.
    let keep = player.manaCurrent || 0;
    try { const f = typeof mpForecast === "function" ? mpForecast(me) : null; if (f) keep = f.kept; } catch {}
    score += keep * w.mana;
    score += harvestScore(s, me, mine, foes);
    return score;
  }

  // v0.188.1: the Harvest boss cards (harvest-cards.js). Corn, Blight and the boss Artifacts had no value,
  // so the bot held every one of them. Corn near your own Units is cover; Blight under an enemy is a sure hit;
  // a boss Artifact is worth most on the boss it was made for.
  const HARVEST_ART = { hr_rotting_granary: [5, 5], hr_bell_rope: [4, 4], hr_lantern_field: [5, 1], hr_crown_ash: [5, 1] };
  // Harvest Run goals. Without this neither bot knows what the fight is about: in Hold the Heartland, Seize, Hunt, Escort
  // and Breach it only fights the Units it sees. harvest-run.js sets it to "P2", the enemy (v0.195). true: everyone, false: nobody.
  // Counted from the player's side: holding the ground, the Quarry's wounds, the Caravan's road, the Shrine and the Nest.
  function goalScore(s, me) {
    const hr = s.matchSetup?.harvestRun;
    if (!hr || !api.goals || (api.goals !== true && !String(api.goals).includes(me))) return 0;
    const C = { q: 0, r: 0 }, alive = s.units.filter((u) => u.alive);
    const them = alive.filter((u) => u.owner === "P2" && u.type !== "Leader" && !u.rlTarget), us = alive.filter((u) => u.owner !== "P2" && !u.rlCaravan);
    const near = (list, h, n = 1) => { const d = list.map((u) => dist(u.pos, h)).sort((a, b) => a - b).slice(0, n); return d.length ? d.reduce((a, b) => a + b, 0) / d.length : 8; };
    let v = 0;
    if (hr.objective === "heartland") {
      v -= 45 / ((Number(hr.resolve) || 0) + 0.5);
      for (const u of them) { const d = dist(u.pos, C); v -= d <= 1 ? 9 : d === 2 ? 3 : d === 3 ? 1 : 0; }
      for (const u of us) { const d = dist(u.pos, C); v += d <= 1 ? 2.5 : d === 2 ? 1 : 0; }
    } else if (hr.objective === "seize") {
      const on = alive.find((u) => dist(u.pos, C) === 0);
      if (on) v += on.owner === "P2" ? -8 : 10 + 14 * (Number(hr.held) || 0);
      v += Math.min(6, near(them, C)) * 0.8 - Math.min(6, near(us, C)) * 1.2;
    } else if (hr.objective === "hunt") {
      const q = alive.find((u) => u.rlQuarry);
      if (q) v -= q.health * 2.2 + near(us, q.pos, 2) * 1.5;
    } else if (hr.objective === "escort") {
      const c = alive.find((u) => u.rlCaravan);
      if (c) {
        const tip = v025TipCell("P2"), left = dist(c.pos, tip);
        v += c.health * 2.2 - left * 1.6 - Math.min(2, them.filter((u) => dist(u.pos, c.pos) === 1 && dist(u.pos, tip) < left).length) * 3 + Math.min(4, near(them, c.pos)) * 0.7;
      }
    } else if (hr.objective === "breach") {
      const t = alive.filter((u) => u.rlTarget);
      for (const u of t) v -= 6 + u.health * 1.6;
      if (t.length) v -= Math.min(...t.map((u) => near(us, u.pos, 2)));
    }
    return me === "P2" ? -v : v;
  }

  function harvestScore(s, me, mine, foes) { return goalScore(s, me) + harvestCards(s, me, mine, foes); }
  function harvestCards(s, me, mine, foes) {
    // v0.188.3: the Ash Tyrant's Fire Cage holds a Leader: worth keeping for its owner, breaking for the other side.
    let cageV = 0;
    for (const u of mine) if (u.rlCage) cageV += 6 + u.health * 0.8;
    for (const u of foes) if (u.rlCage) cageV -= 6 + u.health * 0.8;
    if (!s.hrCorn && !s.hrBlight && !mine.some((u) => u.artifactCardIds?.length) && !foes.some((u) => u.hrChained)) return cageV;
    const key = (h) => h.q + "," + h.r;
    const near = (h, list, d) => list.some((u) => dist(u.pos, h) <= d);
    let v = 0;
    for (const k of Object.keys(s.hrCorn || {})) {
      const [q, r] = k.split(",").map(Number), h = { q, r };
      if (mine.some((u) => u.pos.q === q && u.pos.r === r)) v += 2;
      else if (near(h, mine, 1)) v += 1.2;
      if (near(h, foes, 1)) v += 0.6;
    }
    for (const u of foes) if (s.hrBlight?.[key(u.pos)] != null) v += 3;
    for (const u of mine) if (s.hrBlight?.[key(u.pos)] != null) v -= 3;
    // Each kind counts once: a second Bell Rope does nothing more. A Granary counts once per bearer.
    const seen = new Set();
    for (const u of mine) for (const id of u.artifactCardIds || []) {
      const a = HARVEST_ART[id], tag = id === "hr_rotting_granary" ? id + u.id : id;
      if (!a || seen.has(tag)) continue;
      seen.add(tag); v += u.rlBoss ? a[0] : a[1];
    }
    for (const u of foes) if (u.hrChained) v += 3;
    return v + cageV;
  }

  // v0.158.21 (playtest: the Nereid bot held Rising Tide, Call the Flood and The Sea
  // Remembers all game with 8 Mana spare): terrain had no value, so a Flood spell only
  // looked like lost Mana. Now the score counts the ground each side fights on:
  //   Nereids: Water and Flood under and around their Units (Waterwalk, Submerge, Absorb,
  //   Tide Surge and Thalassa's heal all want it).
  //   Flame: an enemy standing in (or next to) your fire is worth something, yours in theirs costs.
  //   Elphin: Units in or next to Forest (Forestwalk, Rootcall, Cloak).
  function terrainScore(s, me, mine, foes) {
    const t = s.terrain || {};
    const at = (q, r) => t[key(q, r)] || "Plains";
    const wet = (q, r) => { const x = at(q, r); return x === "Water" || x === "Flood"; };
    const faction = s.players?.[me]?.faction;
    const around = (u, radius, test) => {
      let n = 0;
      for (let dq = -radius; dq <= radius; dq++) {
        for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
          if ((dq || dr) && test(u.pos.q + dq, u.pos.r + dr)) n += 1;
        }
      }
      return n;
    };
    let score = 0;
    if (faction === "Nereids") {
      const near = new Set();
      for (const u of mine) {
        if (wet(u.pos.q, u.pos.r)) score += u.type === "Leader" ? 3 : 2;
        for (let dq = -2; dq <= 2; dq++) for (let dr = Math.max(-2, -dq - 2); dr <= Math.min(2, -dq + 2); dr++) {
          const q = u.pos.q + dq, r = u.pos.r + dr;
          if (wet(q, r)) near.add(q + "," + r);
        }
      }
      score += Math.min(14, near.size) * 0.7;
    }
    if (faction === "Elphin") {
      for (const u of mine) if (at(u.pos.q, u.pos.r) === "Forest" || around(u, 1, (q, r) => at(q, r) === "Forest")) score += 0.8;
    }
    // v0.160: Duneborn want Sand under their Units (Sandbound, Burrow) and under enemies (Parched, Sun-Scorch).
    if (faction === "Duneborn") {
      for (const u of mine) if (at(u.pos.q, u.pos.r) === "Sand") score += u.type === "Leader" ? 2.5 : 1.6;
      for (const f of foes) if (at(f.pos.q, f.pos.r) === "Sand") score += 0.8;
      let sand = 0;
      for (const k in t) if (t[k] === "Sand") sand += 1;
      score += Math.min(40, sand) * 0.25;
    }
    const flames = s.flames || {};
    if (Object.keys(flames).length) {
      const fireOf = (q, r) => flames[key(q, r)];
      for (const u of foes) {
        const f = fireOf(u.pos.q, u.pos.r);
        if (f && f.by === me) score += 2.4;
        else if (around(u, 1, (q, r) => fireOf(q, r)?.by === me)) score += 0.6;
      }
      for (const u of mine) {
        const f = fireOf(u.pos.q, u.pos.r);
        if (f && f.by && f.by !== me) score -= 2.4;
      }
    }
    return score;
  }

  // ---- planning ---------------------------------------------------------------------

  // The opponent's reply: end my turn on the copy, then let them take up to three
  // greedy actions (attacks, cards and abilities). Their draw is the real next card.
  function replyScore(node, me, w, deadline) {
    const after = sandbox(() => {
      load(node);
      try { runStep({ t: "end" }); } catch { return null; }
      if (state.winner || state.activePlayer === me) return { done: true, score: evaluate(me, w) };
      return { node: capture() };
    });
    if (!after) return null;
    if (after.done) return after.score;
    let cur = after.node;
    const foe = cur.s.activePlayer;
    const foeW = PERSONALITIES.tactician;
    for (let i = 0; i < 3 && clock() < deadline; i++) {
      const options = expand(cur, { onlyFights: true, deadline });
      if (!options.length) break;
      let best = null;
      let bestScore = sandbox(() => { load(cur); return evaluate(foe, foeW); });
      for (const o of options) {
        const sc = sandbox(() => { load(o.node); return evaluate(foe, foeW); });
        if (sc > bestScore) { bestScore = sc; best = o; }
      }
      if (!best) break;
      cur = best.node;
      if (cur.s.winner) break;
    }
    return sandbox(() => { load(cur); return evaluate(me, w); });
  }

  function plan(cfg) {
    const level = LEVELS[cfg.level];
    const w = weightsFor(cfg);
    const me = state.activePlayer;
    const started = performance.now();
    trialCount = 0;
    const deadline = clock() + level.budgetMs * (api.budgetScale || 1); // budgetScale: sims only (tests), 1 in play
    const root = capture();
    const score = (node) => sandbox(() => { load(node); return evaluate(me, w); }) + (level.noise ? Math.random() * level.noise : 0);

    const endNow = { first: null, node: root, score: score(root) };
    let frontier = [{ first: null, node: root }];
    const leaves = [];
    const seenKeys = new Set();
    for (let depth = 1; depth <= level.depth && frontier.length; depth++) {
      const next = [];
      for (const f of frontier) {
        if (clock() > deadline) break;
        for (const o of expand(f.node, { deadline, seenKeys })) {
          const leaf = { first: f.first || o.steps, node: o.node, score: score(o.node) };
          next.push(leaf);
          leaves.push(leaf);
          if (leaf.score >= 1e6) break; // a winning line: no need to look further
        }
      }
      if (leaves.some((l) => l.score >= 1e6)) break;
      next.sort((a, b) => b.score - a.score);
      frontier = next.slice(0, level.beam || 0);
    }

    // Best line for each first action.
    const byFirst = new Map();
    for (const leaf of leaves) {
      const k = JSON.stringify(leaf.first);
      if (!byFirst.has(k) || byFirst.get(k).score < leaf.score) byFirst.set(k, leaf);
    }
    let candidates = [...byFirst.values()].sort((a, b) => b.score - a.score);

    if (level.reply && candidates.length && candidates[0].score < 1e6) {
      const replyDeadline = Math.max(deadline, clock()) + level.budgetMs * 0.8 * (api.budgetScale || 1);
      const pool = [endNow, ...candidates.slice(0, level.replyCandidates)];
      for (const c of pool) {
        const r = replyScore(c.node, me, w, replyDeadline);
        if (r != null) c.replied = r;
      }
      for (const c of pool) if (c.replied != null) c.score = c.replied * 0.7 + c.score * 0.3;
      candidates = pool.filter((c) => c.first).sort((a, b) => b.score - a.score);
    }

    const best = candidates[0];
    const ms = performance.now() - started;
    api.stats.decisions += 1;
    api.stats.trials += trialCount;
    api.stats.ms += ms;
    api.stats.lastMs = Math.round(ms);
    api.stats.lastTrials = trialCount;
    api.lastCandidates = candidates.slice(0, 40).map((c) => ({ first: c.first, score: Math.round(c.score * 10) / 10 }));
    api.lastPlan = { seat: me, leaves: leaves.length, candidates: candidates.length, endScore: endNow.score, best: best ? best.score : null, trials: trialCount, ms: Math.round(ms), mana: state.players[me].manaCurrent, hand: (state.players[me].hand || []).length };
    if (!best || best.score <= endNow.score + 0.25) return { end: true, endScore: endNow.score, ms };
    return { steps: best.first, score: best.score, endScore: endNow.score, ms };
  }

  function describe(steps) {
    const first = steps[0];
    const last = steps[steps.length - 1];
    const at = (s) => (s && s.t === "click" ? ` (${s.q},${s.r})` : "");
    const unitAt = (s) => (s && s.t === "click" ? state.units.find((u) => u.alive && u.pos.q === s.q && u.pos.r === s.r) : null);
    if (first.t === "recycle") return `Recycles ${CARD_DB[state.players[state.activePlayer].hand[first.index]]?.name || "a card"}.`;
    if (first.t === "card") {
      const card = CARD_DB[state.players[state.activePlayer].hand[first.index]];
      const target = unitAt(last);
      const opt = steps.find((s) => s.t === "opt");
      const how = opt ? ` with ${(window.CornMechanics156?.optionsOf(card) || []).find((o) => o.id === opt.id)?.label.split(":")[0] || opt.id}` : "";
      return `${card?.type === "Spell" ? "casts" : "plays"} ${card?.name || "a card"}${how}${target ? ` on ${target.name}` : at(last)}.`;
    }
    if (first.t === "unit") {
      const u = state.units.find((x) => x.id === first.id);
      if (steps[1]?.t === "ability") return `${u?.name} uses its ability${at(last)}.`;
      const target = unitAt(last);
      if (target && target.owner !== u?.owner) return `${u?.name} attacks ${target.name}.`;
      return `moves ${u?.name}${at(last)}.`;
    }
    return "acts.";
  }

  // ---- the bot's turn step ----------------------------------------------------------

  // v0.214.0 (speed): choosing a Unit and clicking its target each drew the whole screen, and then the move did once more, all
  // before the browser could show any of it. The clicks now run without drawing (as they do while the bot tries moves out)
  // and the screen is drawn once, with everything the move changed.
  function drawOnce(fn) {
    const draw = render;
    render = () => {};
    try { fn(); } finally { render = draw; draw(); }
  }

  let fallbackTurn = null;
  let failures = 0;
  const classicStep = v058RunBotStep;

  v058RunBotStep = function () {
    if (!state || state.winner || typeof v058IsBotTurn !== "function" || !v058IsBotTurn() || v058BotState.paused) {
      return classicStep.apply(this, arguments);
    }
    const cfg = seatConfig(state.activePlayer);
    const turn = typeof v071TurnKey === "function" ? v071TurnKey() : `${state.turnNumber}:${state.activePlayer}`;
    if (cfg.level === "classic" || fallbackTurn === turn) return classicStep.apply(this, arguments);

    v058BotState.timer = null;
    v058BotState.busy = true;
    v058BotState.stepCount += 1;
    document.body.classList.add("bot-turn-v058");
    let handOff = false;
    try {
      if (typeof v071EnsureTurnMemory === "function") v071EnsureTurnMemory();
      if (v058BotState.stepCount > V058_PLAYTEST_BOT.maxStepsPerTurn) {
        v058BotLog("safety limit reached; ending turn.");
        endTurn();
        return;
      }
      const choice = (api.planners[cfg.level] || plan)(cfg);
      if (choice.end) {
        if (pending()) v058ResetSelectionIfNeeded();
        v058BotLog("has nothing better to do and ends turn.");
        endTurn();
        // Something (a prompt only Classic knows) kept the turn open: Classic finishes it.
        if (!state.winner && (typeof v071TurnKey === "function" ? v071TurnKey() : turn) === turn) { fallbackTurn = turn; handOff = true; }
        return;
      }
      const label = describe(choice.steps);
      const before = JSON.stringify(state);
      drawOnce(() => { for (const step of choice.steps) runStep(step); });
      if (JSON.stringify(state) === before) {
        failures += 1;
        if (failures >= 3) { failures = 0; fallbackTurn = turn; api.stats.fallbacks += 1; handOff = true; }
        if (pending()) v058ResetSelectionIfNeeded();
        return;
      }
      failures = 0;
      v058BotLog(label);
    } catch (e) {
      v058BotLog(`planner error: ${e.message}. Classic takes this turn.`);
      fallbackTurn = turn;
      api.stats.fallbacks += 1;
      handOff = true;
    } finally {
      v058BotState.busy = false;
      if (!handOff) v058MaybeScheduleBot("next step");
    }
    if (handOff) return classicStep.apply(this, arguments);
  };

  // ---- setup screen: difficulty and personality ---------------------------------------

  // v0.166 Brutal's edge: the bot's Leader starts with 2 more Health. Not in Harvest Run, which
  // sets its own enemies, and not in bot-vs-bot tests that pick levels per seat.
  if (typeof startConfiguredMatch === "function" && !startConfiguredMatch.__brutal) {
    const prevStart = startConfiguredMatch;
    startConfiguredMatch = function () {
      const result = prevStart.apply(this, arguments);
      try {
        if (api.setting.level === "brutal" && !arguments[0]?.harvestRun && !state.harvestRun && !state.matchSetup?.harvestRun && !state.matchSetup?.puzzle && !arguments[0]?.puzzle && !api.seatOverride) {
          const bots = String(state.matchSetup?.botControls || "").split(/[,\s]+/).filter(Boolean);
          for (const u of state.units || []) {
            if (u.type === "Leader" && bots.includes(u.owner) && !u.brutalEdge) { u.brutalEdge = true; u.health += 2; u.maxHealth = (u.maxHealth || u.health - 2) + 2; }
          }
          if (bots.length && typeof render === "function") render();
        }
      } catch (error) { console.warn("Brutal edge:", error); }
      return result;
    };
    startConfiguredMatch.__brutal = true;
  }

  function syncSetupControls() {
    const lv = document.getElementById("setupBotLevelV153");
    const pe = document.getElementById("setupBotPersonalityV153");
    if (lv) lv.value = api.setting.level;
    if (pe) { pe.value = api.setting.personality; pe.disabled = api.setting.level === "classic"; }
  }
  function installSetupControls() {
    if (document.getElementById("setupBotBrainV153")) return;
    const start = document.getElementById("setupStartBtn");
    if (!start || !start.parentNode) return;
    const row = document.createElement("div");
    row.id = "setupBotBrainV153";
    row.className = "setup-bot-brain-v153";
    row.innerHTML = `
      <label>Bot difficulty <select id="setupBotLevelV153">
        ${levelOptions()}
      </select></label>
      <label>Bot style <select id="setupBotPersonalityV153">
        ${Object.entries(PERSONALITIES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}
      </select></label>`;
    start.parentNode.insertBefore(row, start);
    row.querySelector("#setupBotLevelV153").addEventListener("change", (e) => api.setSetting({ level: e.target.value }));
    row.querySelector("#setupBotPersonalityV153").addEventListener("change", (e) => api.setSetting({ personality: e.target.value }));
    syncSetupControls();
  }
  const style = document.createElement("style");
  style.textContent = `.setup-bot-brain-v153{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:8px 0;font-size:13px}
    .setup-bot-brain-v153 select{margin-left:6px}`;
  document.head.appendChild(style);

  // Record the bot's brain in the match setup so match logs say which bot played.
  if (typeof startConfiguredMatch === "function") {
    const previousStart = startConfiguredMatch;
    startConfiguredMatch = function () {
      const result = previousStart.apply(this, arguments);
      try {
        if (state?.matchSetup) {
          const seats = typeof v058BotSeats === "function" ? v058BotSeats() : [];
          state.matchSetup.botBrain = seats.length
            ? Object.fromEntries(seats.map((seat) => [seat, brainLabel(seatConfig(seat))]))
            : null;
        }
      } catch {}
      return result;
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installSetupControls);
  else installSetupControls();
  setTimeout(installSetupControls, 0);

  // ---- v0.167 the bot's next move, shown on your turn ------------------------------------------
  // Like a tactics game's enemy intents: a red arrow from each bot Unit to the Unit of yours it
  // can reach next turn and would most like to hit, with the damage it would deal (☠ = it dies).
  // A read of the board, not the bot's full plan: Spells and cards still in its hand aren't shown.
  // Settings → "Show the bot's likely attacks" turns it off.
  const INTENT_KEY = "cornBotIntents";
  const NS = "http://www.w3.org/2000/svg";
  // v0.180.8: off by default (playtest); the "Arrows" button on the board's overlay bar or
  // Settings turns them on.
  const intentsOn = () => localStorage.getItem(INTENT_KEY) === "on";
  function toggleButton() {
    const bar = document.getElementById("boardOverlayBar");
    if (!bar) return;
    let b = bar.querySelector("#biToggle");
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.id = "biToggle";
      b.className = "bi-toggle";
      b.title = "Show the bot's likely attacks: red arrows from each bot Unit to the Unit of yours it would most like to hit next turn";
      b.addEventListener("click", (e) => {
        e.preventDefault();
        localStorage.setItem(INTENT_KEY, intentsOn() ? "off" : "on");
        try { render(); } catch {}
      });
      const anchor = bar.querySelector(".bo-layers-btn");
      bar.insertBefore(b, anchor ? anchor.nextSibling : null);
    }
    const bots = typeof v058BotSeats === "function" ? v058BotSeats() || [] : [];
    b.hidden = !bots.length;
    const on = intentsOn();
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
    b.textContent = on ? "Arrows ✓" : "Arrows";
  }
  function intents() {
    const bots = typeof v058BotSeats === "function" ? v058BotSeats() || [] : [];
    if (!bots.length || bots.includes(state.activePlayer) || state.winner || state.matchSetup?.puzzle) return [];
    const me = state.activePlayer;
    const mine = state.units.filter((u) => u.alive && u.owner === me && u.pos);
    const out = [];
    // Who can reach each of my Units: one threat read per Unit.
    const reachBy = new Map();
    for (const m of mine) {
      try { const d = v069ThreatDataForCell(m.pos); reachBy.set(m.id, new Set([...d.attack, ...d.moveAttack].map((x) => x.id))); } catch { reachBy.set(m.id, new Set()); }
    }
    for (const e of state.units) {
      if (!e.alive || !bots.includes(e.owner) || !e.pos || e.statuses?.Stun || !(Number(e.attack) > 0)) continue;
      let best = null;
      for (const m of mine) {
        if (!reachBy.get(m.id)?.has(e.id)) continue;
        let f = null;
        try { f = v065CombatForecast(e, m); } catch {}
        if (!f) continue;
        const score = (f.targetDies ? 100 : 0) + (m.type === "Leader" ? 40 : 0) + f.damage * 5 - (f.attackerDies ? 30 : 0);
        if (!best || score > best.score) best = { from: e, to: m, damage: f.damage, kills: f.targetDies, score };
      }
      if (best) out.push(best);
    }
    return out;
  }
  function drawIntents() {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    if (!group) return;
    group.querySelector("#botIntentsV167")?.remove();
    if (!intentsOn() || typeof axialToPixel !== "function" || window.CornSim?.running) return;
    const list = intents();
    if (!list.length) return;
    if (!board.querySelector("#biArrow")) {
      const defs = board.querySelector("defs") || board.insertBefore(document.createElementNS(NS, "defs"), board.firstChild);
      defs.insertAdjacentHTML("beforeend", `<marker id="biArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#ff5a45"/></marker>`);
    }
    const g = document.createElementNS(NS, "g");
    g.id = "botIntentsV167";
    g.setAttribute("pointer-events", "none");
    const sideways = typeof v053BoardOrientation !== "undefined" && v053BoardOrientation === "sideways";
    const totals = new Map();
    for (const it of list) {
      const a = axialToPixel(it.from.pos), b = axialToPixel(it.to.pos);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const sx = a.x + dx / len * 26, sy = a.y + dy / len * 26, ex = b.x - dx / len * 30, ey = b.y - dy / len * 30;
      const line = document.createElementNS(NS, "path");
      // A slight curve so two arrows into one Unit don't overlap.
      const mx = (sx + ex) / 2 - dy / len * 14, my = (sy + ey) / 2 + dx / len * 14;
      line.setAttribute("d", `M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}`);
      line.setAttribute("class", "bi-line");
      line.setAttribute("marker-end", "url(#biArrow)");
      g.appendChild(line);
      const t = totals.get(it.to.id) || { unit: it.to, damage: 0, kills: false };
      t.damage += it.damage;
      t.kills = t.kills || it.kills || t.damage >= (it.to.health || 1);
      totals.set(it.to.id, t);
    }
    for (const t of totals.values()) {
      const p = axialToPixel(t.unit.pos);
      const tag = document.createElementNS(NS, "g");
      tag.setAttribute("class", `bi-tag${t.kills ? " kills" : ""}`);
      if (sideways) tag.setAttribute("transform", `rotate(-90 ${p.x} ${p.y})`);
      tag.innerHTML = `<rect x="${p.x - 24}" y="${p.y - 46}" width="48" height="20" rx="10"/><text x="${p.x}" y="${p.y - 31}" text-anchor="middle">${t.kills ? "☠ " : ""}−${t.damage}</text>`;
      g.appendChild(tag);
    }
    group.appendChild(g);
  }
  if (typeof render === "function" && !render.__intents) {
    const prevRender = render;
    render = function () {
      const out = prevRender.apply(this, arguments);
      try { drawIntents(); toggleButton(); } catch (error) { console.warn("Bot intents:", error); }
      return out;
    };
    render.__intents = true;
  }
  const intentStyle = document.createElement("style");
  intentStyle.textContent = `
    #botIntentsV167 .bi-line { fill: none; stroke: #ff5a45; stroke-width: 4; stroke-dasharray: 10 6; opacity: .9; filter: drop-shadow(0 0 3px rgba(0,0,0,.8)); animation: biDash 1.2s linear infinite; }
    @keyframes biDash { to { stroke-dashoffset: -32; } }
    #boardOverlayBar .bi-toggle.on { color: #ffd2c8; border-color: #ff5a45; box-shadow: inset 0 0 0 1px rgba(255,90,69,.5); }
    #botIntentsV167 .bi-tag rect { fill: rgba(30,8,4,.92); stroke: #ff5a45; stroke-width: 2; }
    #botIntentsV167 .bi-tag text { fill: #ffd9d2; font: 800 14px system-ui, sans-serif; }
    #botIntentsV167 .bi-tag.kills rect { fill: #9b1d10; stroke: #ffb3a6; }
    #botIntentsV167 .bi-tag.kills text { fill: #fff; }
  `;
  document.head.appendChild(intentStyle);
  api.intents = intents;
  api.drawIntents = drawIntents;
})();
