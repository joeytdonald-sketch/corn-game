// Paired balance tests (v0.189.7). Each game is played twice with the same seed: the change off, then on.
// Test rules live only here; the game is unchanged.
//   ?test=nereid  Ondine Health 11 -> 12; Tidegate: a Unit played on Flood enters with +1 Health;
//                 Thalassa: Tide-Sovereign heals 2 instead of 1; Call the Tide reaches 3 instead of 2.
//   ?test=guard   Darius's Imperial Guard nerf: Shield Units without Taunt no longer get the +1 Health.
//   ?test=base    v0.191: no change, every Leader against every other faction's Leaders, up to 50 rounds,
//                 so most games end in a Leader kill. &every=N&k=K plays games K, K+N, K+2N... (mixed
//                 matchups on every worker). Timing of each stage is posted with the results.
(async function () {
  const q = new URLSearchParams(location.search);
  const test = q.get("test"), from = Number(q.get("from")), to = Number(q.get("to")), id = q.get("id");
  const every = Number(q.get("every") || 1), k0 = Number(q.get("k") || 0);
  // cap: round limit (base default 40, as the user chose on 25 Dec); tpm: fixed thinking budget in
  // Planner trials per ms, so the bots play the same however many workers share the Mac.
  const cap = Number(q.get("cap") || 0), tpm = Number(q.get("tpm") || 0);
  const post = async (name, data) => { for (let k = 0; k < 5; k++) { try { await fetch(`/${test}_${name}`, { method: "POST", body: JSON.stringify(data) }); return; } catch { await new Promise((r) => setTimeout(r, 3000)); } } };
  try {
    for (let i = 0; i < 240 && !(window.CornSim && window.CornPlanner); i++) await new Promise((r) => setTimeout(r, 500));
    document.getElementById("firstPlayOverlay")?.remove();
    window.CornPlanner.seatOverride = { P1: { level: "normal", personality: "tactician" }, P2: { level: "normal", personality: "tactician" } };
    let ON = false, applied = 0;
    let subject = [];
    if (test === "nereid") {
      subject = ["nereid_leader", "nereid_ondine"];
      const prevStart = startConfiguredMatch;
      startConfiguredMatch = function () {
        const r = prevStart.apply(this, arguments);
        if (ON) for (const u of state.units) if (u.cardId === "nereid_ondine" && u.type === "Leader") { u.maxHealth += 1; u.health += 1; }
        return r;
      };
      const prevPlay = playUnitCardAt;
      playUnitCardAt = function (cardIndex, pos) {
        const owner = state.activePlayer;
        const wasFlood = ON && pos && terrainAt(pos) === Terrain.FLOOD && state.units.some((u) => u.alive && u.owner === owner && u.type === "Leader" && hasKeyword(u, "Tidegate"));
        const before = state.units.length;
        const r = prevPlay.apply(this, arguments);
        if (wasFlood && state.units.length > before) { const u = state.units[state.units.length - 1]; if (u && u.owner === owner && u.type !== "Leader") { u.maxHealth += 1; u.health += 1; if (!window.CORN_TRIAL_RUN) applied++; } }
        return r;
      };
      const prevHeal = v065TideSovereignHeal;
      v065TideSovereignHeal = function (playerId) {
        if (!ON) return prevHeal.apply(this, arguments);
        const leader = state.units.find((u) => u.owner === playerId && u.type === "Leader" && u.alive);
        if (!leader || !hasKeyword(leader, "TideSovereign")) return false;
        const t = terrainAt(leader.pos);
        if ((t !== Terrain.WATER && t !== Terrain.FLOOD) || leader.health >= leader.maxHealth) return false;
        healUnit(leader, 2); log(`${leader.name}'s Tide-Sovereign heals her while on ${t}.`); return true;
      };
      const prevRange = v065CallTheTideRange;
      v065CallTheTideRange = function () { return ON ? 3 : prevRange.apply(this, arguments); };
    } else if (test === "base" || test === "dune") {
      subject = null;
    } else if (test === "guard") {
      subject = ["humanum_darius"];
      const prevMake = makeUnitFromCard;
      makeUnitFromCard = function (card, owner) {
        const u = prevMake.apply(this, arguments);
        if (ON && u && u.type !== "Leader" && hasKeyword(u, "Shield") && !hasKeyword(u, "Taunt") &&
            state.units.some((x) => x.alive && x.owner === owner && x.type === "Leader" && hasKeyword(x, "ImperialGuard"))) {
          u.health -= 1; u.maxHealth -= 1; if (!window.CORN_TRIAL_RUN) applied++;
        }
        return u;
      };
    } else throw new Error("unknown test " + test);
    const ALL = ["daemon_karzul","daemon_malgrith","elphin_nyxa","elphin_oakheart","humanum_darius","humanum_seraphine","nereid_leader","nereid_ondine","sylph_voltaris","sylph_zephyra","dune_sehkara","dune_yusef"];
    const fac = (l) => LEADER_DB[l].faction;
    const PRE = ["balanced", "watery", "forested", "rugged"];
    const list = []; let k = 0;
    if (test === "dune") {
      // v0.192 Duneborn test: each Duneborn Leader against each other faction's Leader, 2 games going
      // first and 2 going second, on the default map (Balanced): 2 x 10 x 4 = 80.
      for (const d of ["dune_sehkara", "dune_yusef"]) for (const o of ALL.filter((l) => !l.startsWith("dune_"))) for (let r = 0; r < 4; r++) {
        list.push(r < 2 ? { p1: d, p2: o, side: "P1", preset: "balanced" } : { p1: o, p2: d, side: "P2", preset: "balanced" });
      }
    } else if (subject === null) {
      // Every pair of Leaders from different factions, both seat orders, on all 4 maps: 60 x 2 x 4 = 480.
      for (let rep = 0; rep < 4; rep++) for (let a = 0; a < ALL.length; a++) for (let b = 0; b < ALL.length; b++) {
        if (a === b || fac(ALL[a]) === fac(ALL[b])) continue;
        list.push({ p1: ALL[a], p2: ALL[b], side: "P1", preset: PRE[(a + b + rep) % 4] });
      }
    } else {
      const OPP = ALL.filter((l) => !subject.some((s) => fac(s) === fac(l)));
      const reps = subject.length === 1 ? 4 : 2;
      for (const d of subject) for (const o of OPP) for (const seat of ["P1", "P2"]) for (let r = 0; r < reps; r++) {
        const preset = PRE[(k++) % 4];
        list.push(seat === "P1" ? { p1: d, p2: o, side: "P1", preset } : { p1: o, p2: d, side: "P2", preset });
      }
    }
    const out = [];
    const base = subject === null;
    const idx = [];
    for (let i = from; i < Math.min(to, list.length); i++) if (!base || (i - from) % every === k0) idx.push(i);
    if (base && q.get("mix")) { // play the list in a fixed shuffled order, so every Leader gets games early
      let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let j = idx.length - 1; j > 0; j--) { const r = Math.floor(rnd() * (j + 1)); [idx[j], idx[r]] = [idx[r], idx[j]]; }
      const have = new Set(String(q.get("have") || "").split(",").filter(Boolean).map(Number)); // games already saved
      for (let j = idx.length - 1; j >= 0; j--) if (have.has(idx[j])) idx.splice(j, 1);
    }
    // avoid: factions that already have enough games; their games are left out (any other pair still plays)
    const avoid = new Set(String(q.get("avoid") || "").split(",").filter(Boolean));
    if (avoid.size) for (let j = idx.length - 1; j >= 0; j--) if (avoid.has(list[idx[j]].p1.split("_")[0]) || avoid.has(list[idx[j]].p2.split("_")[0])) idx.splice(j, 1);
    // pick: the watchdog's own list of games, in order (it fills the emptiest faction pairings first)
    if (base && q.get("pick")) { idx.length = 0; for (const n of String(q.get("pick")).split(",").filter(Boolean)) idx.push(Number(n)); }
    if (test === "dune" && q.get("have")) { const have = new Set(String(q.get("have")).split(",").filter(Boolean).map(Number)); for (let j = idx.length - 1; j >= 0; j--) if (have.has(idx[j])) idx.splice(j, 1); }
    const skip = (q.get("mix") || test === "dune") ? 0 : Number(q.get("skip") || 0); // a restarted worker carries on after the games it already played
    if (skip) idx.splice(0, skip);
    const quit = Number(q.get("quit") || 0); // play this many games, post done, and stop (the watchdog restarts it)
    if (quit) idx.splice(quit);
    let tLast = performance.now();
    setInterval(() => { const st = window.CornPlanner?.stats || {}; post(`live_${id}`, { at: Date.now(), trials: st.trials || 0, ms: st.ms || 0, decisions: st.decisions || 0 }); }, 20000);
    for (const i of idx) {
      // A stop flag from the watchdog: finish cleanly between games, never in the middle of one.
      try { const f = await fetch(`/tests/farm/out/stop_${id}.flag?x=${Date.now()}`, { cache: "no-store" }); if (f.ok) break; } catch {}
      const g = list[i];
      for (const on of base ? [false] : [false, true]) {
        ON = on; applied = 0;
        const seed = `${test}-${i}`;
        const tStart = performance.now(), gap = Math.round(tStart - tLast);
        const st0 = { ...(window.CornPlanner?.stats || {}) };
        const r = await window.CornSim.run({ factions: [fac(g.p1), fac(g.p2)], presets: [g.preset], gamesPerMatchup: 1, maxTurns: cap || (base ? 40 : 30), trialsPerMs: tpm || undefined,
          setupGame: () => ({ seed, leaders: { P1: g.p1, P2: g.p2 }, decks: { P1: DECK_DB["leader_" + g.p1].cardIds, P2: DECK_DB["leader_" + g.p2].cardIds } }) });
        const x = r.games[0];
        const tRun = Math.round(performance.now() - tStart);
        const st1 = window.CornPlanner?.stats || {};
        const trials = (st1.trials || 0) - (st0.trials || 0), decisions = (st1.decisions || 0) - (st0.decisions || 0), thinkMs = Math.round((st1.ms || 0) - (st0.ms || 0));
        // v0.192: how often the new Duneborn rules fired in this game
        const lines = (state?.fullLog || state?.log || []).map(String);
        const fx = { traps: lines.filter((l) => /a Glass Trap is hidden/.test(l)).length, sprung: lines.filter((l) => /steps on a hidden Glass Trap/.test(l)).length,
          fused: lines.filter((l) => /is Fused in Glass/.test(l)).length, husbands: lines.filter((l) => /A Hundred Husbands: she feeds/.test(l)).length, shattered: lines.filter((l) => /shatters a hidden Glass Trap/.test(l)).length };
        out.push({ i, on: on ? 1 : 0, ...g, seed, winner: x.winner, pw: x.pointsWinner, ending: x.ending, turns: x.turns, lost: x.leaderLost, errors: x.errors, lastError: x.lastError, ms: x.ms, applied, gap, tRun, trials, decisions, thinkMs, fx });
        const tPost = performance.now();
        await post(`progress_${id}`, { done: out.length, of: (base ? 1 : 2) * idx.length, at: Date.now() });
        await post(`result_${id}`, { test, from, to, games: out, version: window.CORN_GAME_VERSION });
        out[out.length - 1].tPost = Math.round(performance.now() - tPost);
        tLast = performance.now();
      }
    }
    await post(`done_${id}`, { ok: true });
  } catch (e) { await post(`error_${id}`, { message: String(e && e.stack || e) }); }
})();
