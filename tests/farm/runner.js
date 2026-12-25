// Paired balance tests (v0.189.7). Each game is played twice with the same seed: the change off, then on.
// Test rules live only here; the game is unchanged.
//   ?test=nereid  Ondine Health 11 -> 12; Tidegate: a Unit played on Flood enters with +1 Health;
//                 Thalassa: Tide-Sovereign heals 2 instead of 1; Call the Tide reaches 3 instead of 2.
//   ?test=guard   Darius's Imperial Guard nerf: Shield Units without Taunt no longer get the +1 Health.
(async function () {
  const q = new URLSearchParams(location.search);
  const test = q.get("test"), from = Number(q.get("from")), to = Number(q.get("to")), id = q.get("id");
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
    const OPP = ALL.filter((l) => !subject.some((s) => fac(s) === fac(l)));
    const PRE = ["balanced", "watery", "forested", "rugged"];
    const reps = subject.length === 1 ? 4 : 2;
    const list = []; let k = 0;
    for (const d of subject) for (const o of OPP) for (const seat of ["P1", "P2"]) for (let r = 0; r < reps; r++) {
      const preset = PRE[(k++) % 4];
      list.push(seat === "P1" ? { p1: d, p2: o, side: "P1", preset } : { p1: o, p2: d, side: "P2", preset });
    }
    const out = [];
    for (let i = from; i < Math.min(to, list.length); i++) {
      const g = list[i];
      for (const on of [false, true]) {
        ON = on; applied = 0;
        const seed = `${test}-${i}`;
        const r = await window.CornSim.run({ factions: [fac(g.p1), fac(g.p2)], presets: [g.preset], gamesPerMatchup: 1, maxTurns: 30,
          setupGame: () => ({ seed, leaders: { P1: g.p1, P2: g.p2 }, decks: { P1: DECK_DB["leader_" + g.p1].cardIds, P2: DECK_DB["leader_" + g.p2].cardIds } }) });
        const x = r.games[0];
        out.push({ i, on: on ? 1 : 0, ...g, seed, winner: x.winner, pw: x.pointsWinner, ending: x.ending, turns: x.turns, lost: x.leaderLost, errors: x.errors, lastError: x.lastError, ms: x.ms, applied });
        await post(`progress_${id}`, { done: out.length, of: 2 * (Math.min(to, list.length) - from), at: Date.now() });
        await post(`result_${id}`, { test, from, to, games: out, version: window.CORN_GAME_VERSION });
      }
    }
    await post(`done_${id}`, { ok: true });
  } catch (e) { await post(`error_${id}`, { message: String(e && e.stack || e) }); }
})();
