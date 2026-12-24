// v0.119 — bot-vs-bot balance simulator.
//
// Plays whole matches with the built-in Playtest Bot on every seat, using the
// real game rules (the same functions a human's clicks go through), and
// reports win rates by faction, matchup, seat and terrain preset, game length,
// units destroyed, and per-card play and win rates.
//
// Wins: a Leader kill wins outright. The bots rarely press a Leader kill, so a
// game that reaches the turn limit is scored on points (less Leader damage
// taken, then a >10% stronger surviving board); otherwise it's a draw. Win
// rates use that points result; leaderKillRate says how many games ended by a kill.
//
// Open the game with ?sim in the URL for a control panel, or from the console:
//   await CornSim.run({ gamesPerMatchup: 40, presets: ["balanced"], maxTurns: 30 })
//   CornSim.results  // the last report; CornSim.download() saves it as JSON
//   trialsPerMs: 2  → the Planner thinks for a fixed number of trials (budgetMs × 2), not milliseconds
//
// While it runs, drawing is switched off (the board isn't redrawn) and the
// bot's step delay is bypassed, so a match takes well under a second. The
// page is restored when the run ends. Bots play worse than people: treat the
// numbers as a guide to compare before/after changes, not as the final word.
(function () {
  "use strict";

  const VERSION = "0.119.0";
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons"];
  const PRESETS = ["balanced", "watery", "forested", "rugged"];
  const STEP_LIMIT = 6000; // per match, a backstop against a bot that never ends its turn

  const runState = { running: false, stop: false, progress: null };

  function byId(id) {
    return document.getElementById(id);
  }

  function setField(id, value) {
    const el = byId(id);
    if (!el) throw new Error(`Simulator: setup field #${id} is missing.`);
    if (el.type === "checkbox") el.checked = !!value;
    else el.value = value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // v0.186.11: yield through a MessageChannel, not setTimeout: a page nobody is looking at gets its
  // chained timers throttled to about one a minute, which stalled long unattended runs.
  const tickChannel = new MessageChannel();
  const tickWaiters = [];
  tickChannel.port1.onmessage = () => { const r = tickWaiters.shift(); if (r) r(); };
  const tick = () => new Promise((resolve) => { tickWaiters.push(resolve); tickChannel.port2.postMessage(0); });

  // ---- page patching while a run is in progress ----------------------------

  let saved = null;

  function patchPage() {
    saved = {
      render, renderBoard, renderHand,
      botSeats: v058BotSeats,
      remove: removeCardFromHand,
      delay: V058_PLAYTEST_BOT.delayMs,
      confirm: window.confirm,
      alert: window.alert
    };
    const noop = function () {};
    render = noop;
    renderBoard = noop;
    renderHand = noop;
    // Every seat is a bot. Timers never fire during the run: the simulator steps the bot itself.
    v058BotSeats = () => Object.keys(state?.players || {}).filter((seat) => /^P[1-6]$/.test(seat));
    V058_PLAYTEST_BOT.delayMs = 1e9;
    window.confirm = () => true;
    window.alert = () => {};
    // Every route that takes a card out of the hand is a play (units, artifacts, spells).
    removeCardFromHand = function () {
      const cardId = saved.remove.apply(this, arguments);
      if (cardId && !window.CORN_TRIAL_RUN) current?.plays.push({ seat: state.activePlayer, cardId, turn: state.turnNumber });
      return cardId;
    };
  }

  function restorePage() {
    if (!saved) return;
    render = saved.render;
    renderBoard = saved.renderBoard;
    renderHand = saved.renderHand;
    v058BotSeats = saved.botSeats;
    removeCardFromHand = saved.remove;
    V058_PLAYTEST_BOT.delayMs = saved.delay;
    window.confirm = saved.confirm;
    window.alert = saved.alert;
    saved = null;
    if (v058BotState.timer) clearTimeout(v058BotState.timer);
    v058BotState.timer = null;
  }

  // ---- one match --------------------------------------------------------------

  let current = null;

  // leaders: optional { P1: leaderId, P2: leaderId }; otherwise each faction's default Leader.
  // decks: optional { P1: [cardIds], P2: [cardIds] } to play a custom (e.g. drafted) list.
  function startMatch(p1, p2, preset, seed, leaders = {}, decks = {}) {
    if (byId("setupSeatCount")) setField("setupSeatCount", "2");
    setField("setupP1Faction", p1);
    setField("setupP2Faction", p2);
    if (leaders.P1) setField("setupP1Leader", leaders.P1);
    if (leaders.P2) setField("setupP2Leader", leaders.P2);
    setField("setupTerrainPreset", preset);
    setField("setupTerrainSeed", seed);
    if (byId("setupP2Controller")) setField("setupP2Controller", "bot");
    for (const seat of ["P1", "P2"]) {
      if (!decks[seat]) continue;
      const id = `__sim_${seat}`;
      const faction = seat === "P1" ? p1 : p2;
      window.DECK_DB[id] = { id, name: `Simulator deck (${seat})`, faction, targetSize: decks[seat].length, cardIds: [...decks[seat]] };
      if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat);
      setField(`setup${seat}Deck`, id);
    }
    const config = readSetupConfig();
    config.opponentMode = "bot";
    startConfiguredMatch(config);
    if (!state?.players?.P1 || !state?.players?.P2) throw new Error("Simulator: the match did not start.");
    if (state.players.P1.faction !== p1 || state.players.P2.faction !== p2) {
      throw new Error(`Simulator: asked for ${p1} vs ${p2}, got ${state.players.P1.faction} vs ${state.players.P2.faction}.`);
    }
  }

  async function playMatch({ p1, p2, preset, seed, maxTurns, leaders: leaderChoice, decks }) {
    current = { plays: [] };
    const started = performance.now();
    startMatch(p1, p2, preset, seed, leaderChoice || {}, decks || {});
    let steps = 0;
    let errors = 0;
    let lastError = null;
    while (!state.winner && state.turnNumber <= maxTurns && steps < STEP_LIMIT) {
      if (v058BotState.timer) {
        clearTimeout(v058BotState.timer);
        v058BotState.timer = null;
      }
      try {
        v058RunBotStep();
      } catch (error) {
        errors += 1;
        lastError = String(error?.message || error);
        try { endTurn(); } catch {}
      }
      steps += 1;
      if (steps % 200 === 0) await tick();
    }
    const leaders = {};
    const leaderLost = {};
    const board = {};
    const destroyed = {};
    for (const seat of ["P1", "P2"]) {
      const leader = state.units.find((u) => u.owner === seat && u.type === "Leader");
      leaders[seat] = Math.max(0, leader?.alive ? leader.health : 0);
      leaderLost[seat] = Math.max(0, (leader?.maxHealth || 0) - leaders[seat]);
      const units = state.units.filter((u) => u.owner === seat && u.type !== "Leader");
      board[seat] = units.filter((u) => u.alive).reduce((sum, u) => sum + (Number(u.attack) || 0) + Math.max(0, Number(u.health) || 0), 0);
      destroyed[seat] = units.filter((u) => !u.alive).length; // this seat's units that died
    }
    const ending = state.winner ? "leader" : steps >= STEP_LIMIT ? "stalled" : "turn-limit";
    // The bots rarely press a Leader kill, so a capped game is scored on points:
    // less damage to your Leader wins; if equal, the stronger surviving board
    // (Attack + Health of Units) wins by more than 10%; otherwise it's a draw.
    let pointsWinner = state.winner || null;
    if (!pointsWinner) {
      if (leaderLost.P1 !== leaderLost.P2) pointsWinner = leaderLost.P1 < leaderLost.P2 ? "P1" : "P2";
      else if (Math.abs(board.P1 - board.P2) > 0.1 * Math.max(board.P1, board.P2, 1)) pointsWinner = board.P1 > board.P2 ? "P1" : "P2";
    }
    return {
      p1, p2, preset, seed,
      winner: state.winner || null,
      pointsWinner,
      ending,
      leaderLost, board, destroyed,
      turns: state.turnNumber,
      leaderHealth: leaders,
      steps,
      errors,
      lastError,
      warnings: (state.botWarnings || []).length,
      plays: current.plays,
      ms: Math.round(performance.now() - started)
    };
  }

  // ---- a run --------------------------------------------------------------------

  function schedule({ gamesPerMatchup, factions, presets, includeMirrors }) {
    const pairs = [];
    for (let i = 0; i < factions.length; i++) {
      for (let j = i; j < factions.length; j++) {
        if (i === j && !includeMirrors) continue;
        pairs.push([factions[i], factions[j]]);
      }
    }
    const games = [];
    for (const [a, b] of pairs) {
      for (let g = 0; g < gamesPerMatchup; g++) {
        // Alternate who sits in P1 (P1 moves first), and cycle the terrain presets.
        const [p1, p2] = g % 2 === 0 ? [a, b] : [b, a];
        const preset = presets[Math.floor(g / 2) % presets.length];
        games.push({ p1, p2, preset, seed: `sim-${a}-${b}-${g}` });
      }
    }
    return games;
  }

  async function run(options = {}) {
    if (runState.running) throw new Error("A simulation is already running.");
    const opts = {
      gamesPerMatchup: 40,
      factions: FACTIONS,
      presets: PRESETS,
      includeMirrors: true,
      maxTurns: 30,
      onProgress: null,
      ...options
    };
    // slice: [from, to] plays only part of the schedule (same seeds), so several
    // browsers can share one run.
    const games = opts.slice ? schedule(opts).slice(opts.slice[0], opts.slice[1]) : schedule(opts);
    const results = [];
    runState.running = true;
    runState.stop = false;
    const started = performance.now();
    patchPage();
    // trialsPerMs: a fixed thinking budget for the Planner bot (see planner-bot.js), so results
    // don't depend on how busy the computer is. Omit it to keep the real clock.
    const planner = window.CornPlanner;
    const savedRate = planner ? planner.trialsPerMs : undefined;
    if (planner && opts.trialsPerMs > 0) planner.trialsPerMs = opts.trialsPerMs;
    const trialsBefore = planner?.stats?.trials || 0, decisionsBefore = planner?.stats?.decisions || 0;
    try {
      for (let i = 0; i < games.length && !runState.stop; i++) {
        // setupGame(game, index) may return { leaders: {P1, P2}, decks: {P1, P2} } for this game.
        const extra = opts.setupGame ? (opts.setupGame(games[i], i) || {}) : {};
        if (!extra.leaders && opts.leaders) extra.leaders = { P1: opts.leaders[games[i].p1], P2: opts.leaders[games[i].p2] };
        // draft: true → both sides bot-draft a deck (and Leader) from the game's seed.
        // draft: ["Elphin"] → only those factions draft; the others play their starter deck.
        if (opts.draft && window.CornDraft && !extra.decks) {
          extra.leaders = extra.leaders || {};
          extra.decks = {};
          for (const [seat, faction] of [["P1", games[i].p1], ["P2", games[i].p2]]) {
            if (Array.isArray(opts.draft) && !opts.draft.includes(faction)) continue;
            const drafted = window.CornDraft.autoDraft(faction, `${games[i].seed}|${seat}`);
            extra.leaders[seat] = drafted.leader;
            extra.decks[seat] = drafted.cardIds;
          }
        }
        const game = await playMatch({ ...games[i], ...extra, maxTurns: opts.maxTurns });
        game.leaders = { P1: state.units.find((u) => u.owner === "P1" && u.type === "Leader")?.cardId, P2: state.units.find((u) => u.owner === "P2" && u.type === "Leader")?.cardId };
        results.push(game);
        runState.progress = { done: i + 1, total: games.length };
        if (opts.onProgress) opts.onProgress(runState.progress, game);
        await tick();
      }
    } finally {
      restorePage();
      if (planner) planner.trialsPerMs = savedRate;
      runState.running = false;
    }
    const report = summarise(results, opts, performance.now() - started);
    if (planner) report.planner = { trialsPerMs: opts.trialsPerMs || null, decisions: planner.stats.decisions - decisionsBefore, trials: planner.stats.trials - trialsBefore };
    CornSim.results = report;
    try { render(); } catch {}
    return report;
  }

  // ---- reporting ----------------------------------------------------------------

  function pct(n, d) {
    return d ? Math.round((1000 * n) / d) / 10 : null;
  }

  function summarise(games, opts, ms) {
    const factionOf = (g, seat) => (seat === "P1" ? g.p1 : g.p2);
    const decided = games.filter((g) => g.pointsWinner);
    const byFaction = {};
    for (const f of opts.factions) byFaction[f] = { games: 0, wins: 0, losses: 0, draws: 0, leaderKills: 0, unitsLost: 0, unitsKilled: 0 };
    const matchups = {};
    const byPreset = {};
    let p1Wins = 0;
    for (const g of games) {
      const key = [g.p1, g.p2].sort().join(" vs ");
      const m = (matchups[key] ||= { games: 0, draws: 0, wins: {}, turns: 0 });
      m.games += 1;
      m.turns += g.turns;
      if (!g.pointsWinner) m.draws += 1;
      else {
        const wf = factionOf(g, g.pointsWinner);
        m.wins[wf] = (m.wins[wf] || 0) + 1;
        if (g.pointsWinner === "P1") p1Wins += 1;
      }
      if (g.p1 === g.p2) continue; // mirrors say nothing about faction strength
      for (const seat of ["P1", "P2"]) {
        const f = factionOf(g, seat);
        const row = byFaction[f];
        row.games += 1;
        const p = ((byPreset[g.preset] ||= {})[f] ||= { games: 0, wins: 0 });
        p.games += 1;
        const other = seat === "P1" ? "P2" : "P1";
        row.unitsLost += g.destroyed[seat];
        row.unitsKilled += g.destroyed[other];
        if (g.winner === seat) row.leaderKills += 1;
        if (!g.pointsWinner) row.draws += 1;
        else if (g.pointsWinner === seat) { row.wins += 1; p.wins += 1; }
        else row.losses += 1;
      }
    }
    for (const row of Object.values(byFaction)) row.winRate = pct(row.wins, row.games);
    for (const m of Object.values(matchups)) {
      m.avgTurns = Math.round((10 * m.turns) / m.games) / 10;
      delete m.turns;
      m.winRates = Object.fromEntries(Object.entries(m.wins).map(([f, w]) => [f, pct(w, m.games)]));
    }
    for (const row of Object.values(byPreset)) for (const r of Object.values(row)) r.winRate = pct(r.wins, r.games);

    // Cards. By turn 30 nearly every card in a deck gets played, so "won when
    // played" says little. Instead, for each card compare the win rate of games
    // where its side played it by turn 10 against games where it didn't (same
    // faction only): a positive "impact" means getting it early helped.
    const EARLY = 10;
    const cards = {};
    const facCards = {};
    for (const g of games) {
      const early = { P1: new Set(), P2: new Set() };
      for (const play of g.plays) {
        if (!play.cardId) continue;
        const c = (cards[play.cardId] ||= { plays: 0, turnSum: 0, earlyGames: 0, earlyWins: 0, lateGames: 0, lateWins: 0 });
        c.plays += 1;
        c.turnSum += play.turn;
        const fac = window.CARD_DB?.[play.cardId]?.faction;
        if (fac) (facCards[fac] ||= new Set()).add(play.cardId);
        if (play.turn <= EARLY && early[play.seat]) early[play.seat].add(play.cardId);
      }
      if (!g.pointsWinner || g.p1 === g.p2) continue;
      for (const seat of ["P1", "P2"]) {
        const won = g.pointsWinner === seat;
        for (const id of facCards[factionOf(g, seat)] || []) {
          const c = cards[id];
          if (early[seat].has(id)) { c.earlyGames += 1; if (won) c.earlyWins += 1; }
          else { c.lateGames += 1; if (won) c.lateWins += 1; }
        }
      }
    }
    const cardRows = Object.entries(cards).map(([id, c]) => {
      const card = window.CARD_DB?.[id] || {};
      const early = pct(c.earlyWins, c.earlyGames);
      const late = pct(c.lateWins, c.lateGames);
      return {
        id, name: card.name || id, faction: card.faction || "?", type: card.type || "?", cost: card.cost ?? null,
        plays: c.plays, avgTurnPlayed: Math.round((10 * c.turnSum) / c.plays) / 10,
        playedEarlyGames: c.earlyGames, winRateIfPlayedEarly: early,
        notEarlyGames: c.lateGames, winRateIfNot: late,
        impact: early != null && late != null ? Math.round(10 * (early - late)) / 10 : null
      };
    }).sort((a, b) => a.faction.localeCompare(b.faction) || (b.impact ?? -999) - (a.impact ?? -999));

    const endings = games.reduce((acc, g) => ((acc[g.ending] = (acc[g.ending] || 0) + 1), acc), {});
    return {
      version: VERSION,
      createdAt: new Date().toISOString(),
      options: { gamesPerMatchup: opts.gamesPerMatchup, factions: opts.factions, presets: opts.presets, includeMirrors: opts.includeMirrors, maxTurns: opts.maxTurns },
      totals: {
        games: games.length, decided: decided.length, endings,
        leaderKillRate: pct(games.filter((g) => g.winner).length, games.length),
        p1WinRate: pct(p1Wins, decided.length),
        avgTurns: Math.round((10 * games.reduce((s, g) => s + g.turns, 0)) / Math.max(1, games.length)) / 10,
        botErrors: games.reduce((s, g) => s + g.errors, 0),
        seconds: Math.round(ms / 100) / 10
      },
      byFaction, matchups, byPreset, cards: cardRows,
      games: games.map(({ plays, ...rest }) => ({ ...rest, cardsPlayed: plays.length }))
    };
  }

  function download(report = CornSim.results) {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `corn_sim_${report.createdAt.slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---- optional control panel (?sim in the URL) -----------------------------

  function tableHtml(report) {
    const f = Object.entries(report.byFaction).map(([name, r]) => `<tr><td>${name}</td><td>${r.winRate ?? "—"}%</td><td>${r.wins}-${r.losses}-${r.draws}</td></tr>`).join("");
    const m = Object.entries(report.matchups).map(([k, r]) => `<tr><td>${k}</td><td>${Object.entries(r.winRates).map(([fa, w]) => `${fa} ${w}%`).join(" · ") || "—"}</td><td>${r.draws}</td><td>${r.avgTurns}</td></tr>`).join("");
    return `<p>${report.totals.games} games in ${report.totals.seconds}s · P1 wins ${report.totals.p1WinRate}% of decided games · avg ${report.totals.avgTurns} turns · bot errors ${report.totals.botErrors}</p>
      <table><tr><th>Faction</th><th>Win rate</th><th>W-L-D</th></tr>${f}</table>
      <table><tr><th>Matchup</th><th>Wins</th><th>Draws</th><th>Turns</th></tr>${m}</table>`;
  }

  function installPanel() {
    if (!/[?&]sim\b/.test(location.search) || byId("simPanel")) return;
    const panel = document.createElement("div");
    panel.id = "simPanel";
    panel.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:9999;width:420px;max-height:80vh;overflow:auto;padding:12px;border-radius:10px;background:#15110a;color:#efe3c2;border:1px solid #f0d18288;font:12px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px #000a";
    panel.innerHTML = `<b>Balance simulator</b>
      <div style="margin:8px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <label>Games per matchup <input id="simGames" type="number" value="20" min="2" step="2" style="width:56px"></label>
        <label>Max turns <input id="simTurns" type="number" value="30" min="5" style="width:48px"></label>
        <button id="simRun" type="button">Run</button><button id="simStop" type="button">Stop</button><button id="simSave" type="button">Download JSON</button>
      </div><div id="simOut">Plays every faction pair (and mirrors) on all four terrain presets.</div>
      <style>#simPanel table{width:100%;border-collapse:collapse;margin-top:6px}#simPanel td,#simPanel th{border-bottom:1px solid #fff2;padding:2px 4px;text-align:left}</style>`;
    document.body.appendChild(panel);
    const out = byId("simOut");
    byId("simRun").onclick = async () => {
      try {
        out.textContent = "Starting…";
        const report = await run({
          gamesPerMatchup: Number(byId("simGames").value) || 20,
          maxTurns: Number(byId("simTurns").value) || 30,
          onProgress: (p) => { out.textContent = `Played ${p.done} of ${p.total}…`; }
        });
        out.innerHTML = tableHtml(report);
      } catch (error) {
        out.textContent = `Error: ${error.message}`;
      }
    };
    byId("simStop").onclick = () => { runState.stop = true; };
    byId("simSave").onclick = () => download();
  }

  const CornSim = { version: VERSION, run, download, results: null, state: runState, FACTIONS, PRESETS };
  window.CornSim = CornSim;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installPanel);
  else installPanel();
})();
