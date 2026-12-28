// Harvest Run auto-play (v0.183): loaded into the game by tests/harvest.html. Plays one whole run
// with the Planner bot on both sides and simple choices on every screen (first reward, a rest when
// hurt, a fight when healthy), and reports each fight. It checks the run's flow (no screen that
// gets stuck, no errors), not balance: the bots play worse than people. Local only: it replaces
// the saved Harvest Run in this browser.
window.CornHarvestSim = async function (opts) {
  const HR = window.CornHarvestRun;
  const log = []; const fights = []; const errors = [];
  const note = (t) => log.push(t);
  // wait(0) yields through a MessageChannel: an unwatched page throttles chained timers to ~1 a minute.
  const ch = new MessageChannel(), waiters = [];
  ch.port1.onmessage = () => { const r = waiters.shift(); if (r) r(); };
  const wait = (ms) => new Promise((r) => { if (ms > 0) setTimeout(r, ms); else { waiters.push(r); ch.port2.postMessage(0); } });
  const ov = () => document.getElementById("hrOverlay") || document.querySelector(".hr-overlay, #harvestRunOverlay");
  const click = (sel) => { const b = [...document.querySelectorAll(sel)].find((x) => !x.disabled && x.offsetParent !== null) || document.querySelector(sel); if (b) { b.click(); return true; } return false; };
  // A human would just hit the enemy next to them; the planner sometimes won't trade (sim only).
  const press = () => {
    let n = 0;
    for (const u of state.units.filter((x) => x.alive && x.owner === "P1").sort((x, y) => (x.type === "Leader") - (y.type === "Leader"))) {
      if (u.remainingAP < 1 || u.attacksMade >= 1 || canActWith(u)) continue;
      const foes = state.units.filter((t) => t.alive && t.owner === "P2" && distance(u.pos, t.pos) <= u.range && isTauntSatisfiedByTarget(u, t)).sort((x, y) => x.health - y.health);
      const t = foes[0]; if (!t) continue;
      if (u.type === "Leader" && u.health <= t.attack + 2) continue;
      try { attackUnit(u, t); n++; } catch {}
      if (state.winner) break;
    }
    try { render(); } catch {}
    return n;
  };
  const keep = Object.fromEntries(["cornBoard3d", "cornCutins", "cornSpellCutins"].map((k) => [k, localStorage.getItem(k)]));
  localStorage.setItem("cornBoard3d", "off");
  localStorage.setItem("cornCutins", "off");
  localStorage.setItem("cornSpellCutins", "off");
  try { CornBoard3D?.setEnabled?.(false); } catch {}
  window.confirm = () => true; window.alert = () => {};
  const savedSeats = v058BotSeats;
  const savedDelay = V058_PLAYTEST_BOT.delayMs;
  // The Strategist (v0.195) thinks in slices and lets the page draw in between; this loop needs its turns in one go.
  const T = window.CornStrategist?.tuning, savedSlice = T?.slice;
  if (T) T.slice = 0;
  document.getElementById("titleScreen")?.remove();
  HR.open();
  HR.newRun({ faction: opts.faction, leader: opts.leader, seed: opts.seed });
  // opts.flow (v0.186.11): a flow check, not a game. The bots can't play objectives, so every run used
  // to end in act 1. In flow mode the player starts with 99 Health and wins any fight the bots lose or
  // stall, so the run reaches the later acts, the shop, events, the boss and the ending.
  if (opts.flow && HR.run) { HR.run.maxHp = 99; HR.run.hp = 99; note("flow mode: 99 Health, the player wins every fight"); }
  let guard = 0;
  while (guard++ < 600) {
    const run = HR.run;
    if (!run) { note("run is gone"); break; }
    const s = run.screen;
    if (s === "over" || s === "won") { note(`END ${s}`); break; }
    try {
      if (s === "story") { if (!click("[data-hr-story]")) { note("story: no button"); break; } }
      else if (s === "draft") HR.draftPick(run.draft.offer[Math.floor(Math.random() * run.draft.offer.length)]);
      else if (s === "patron") { const k = run.patron.offer[0]; note(`patron blessing: ${k}`); click(`[data-hr-bless="${k}"]`); await wait(0); click(`[data-hr-bless-take]`); }
      else if (s === "map") {
        const opts2 = HR.reachable(); const rows = run.map[run.act - 1];
        const typed = opts2.map((p) => ({ ...p, t: rows[p.row][p.col].type }));
        const pref = typed.find((p) => p.t === (run.hp < run.maxHp * 0.5 ? "camp" : "fight")) || typed[Math.floor(Math.random() * typed.length)];
        HR.enterStop(pref.row, pref.col);
      }
      else if (s === "reward") {
        const ids = [...document.querySelectorAll("[data-hr-reward]")].map((b) => b.dataset.hrReward).filter(Boolean);
        note(`reward: took ${ids[0] || "nothing"}`); HR.claimReward(ids[0] || null);
      }
      else if (s === "camp") { click(run.hp < run.maxHp * 0.7 ? '[data-hr-camp="rest"]' : '[data-hr-camp="enchant"]'); note(`camp: ${run.hp < run.maxHp * 0.7 ? "rest" : "enchant"}`); }
      else if (s === "event") {
        const btns = [...document.querySelectorAll("[data-hr-event]")].filter((b) => !b.disabled);
        note(`event ${run.event.id}: option ${btns[0]?.dataset.hrEvent} (${(btns[0]?.textContent || "").trim().slice(0, 50)})`);
        if (btns[0]) btns[0].click(); else click('[data-hr-go="map"]');
      }
      else if (s === "road") { // an encounter on the road (v0.189.3): the first choice that is open, then on
        const b = [...document.querySelectorAll("[data-hr-road]")].find((x) => !x.disabled);
        note(`road: ${(b?.textContent || "onward").trim().slice(0, 50)}`);
        if (b && !run.road?.result) b.click(); else click('[data-hr-go="map"]');
      }
      else if (s === "pick") { if (!click("[data-hr-pick]")) click('[data-hr-go="map"]'); }
      else if (s === "enchant") {
        if (!run.enchanting?.chosen) { if (!click("[data-hr-ench]")) click('[data-hr-go="map"]'); }
        else if (!click("[data-hr-enchant-card]")) click('[data-hr-go="map"]');
      }
      else if (s === "oath") { const k = run.oathOffer?.[0]; note(`oath: ${k}`); click(`[data-hr-oath="${k}"]`); await wait(0); click("[data-hr-oath-take]"); }
      else if (s === "shop") { note(`shop: left with ${run.kernels} kernels`); click('[data-hr-go="map"]'); }
      else if (s === "fight") {
        const hr = HR.fightCfg();
        if (!hr) { await wait(50); continue; }
        const f = { act: hr.act, kind: hr.kind, objective: hr.objective, enemy: hr.enemy, region: hr.region, hpStart: run.hp, turns: 0, steps: 0, errors: 0 };
        const t0 = performance.now();
        CornPlanner.seatOverride = { ...(CornPlanner.seatOverride || {}), P1: { level: "normal", personality: ["rout", "boss", "hunt"].includes(hr.objective) ? "rusher" : "warden" } };
        v058BotSeats = () => ["P1", "P2"];
        let quiet = 0, lastSig = "", lastTurn = state.turnNumber;
        if (opts.flow) {
          let wv = state.winner || null;
          Object.defineProperty(state, "winner", { configurable: true, enumerable: true, get: () => wv, set: (v) => { if (v && v !== "P1") { f.flowWon = true; f.flowWhy = `${v} on turn ${state.turnNumber}: ${(state.log || []).slice(-4).join(" / ")} @ ${String(new Error().stack).split("\n").slice(2, 6).map((x) => x.trim().replace(/https?:\/\/[^/]+\//, "")).join(" | ")}`; (window.__flowWhy = window.__flowWhy || []).push(`${opts.leader} act ${hr.act} ${hr.kind}/${hr.objective}: ${f.flowWhy}`); } wv = v && v !== "P1" ? "P1" : v; } });
        }
        V058_PLAYTEST_BOT.delayMs = 1e9;
        while (!state.winner && f.steps < 4000 && state.turnNumber <= 40) {
          if (v058BotState.timer) { clearTimeout(v058BotState.timer); v058BotState.timer = null; }
          // The Harvest Mother holds her Units while her Mask is announced (saga-board.js holdBot): wait
          // for it instead of spending steps (in an unwatched page it barely animates; give up after 20 s).
          if (window.CornSagaBoard?.busy?.()) { const tw = performance.now(); while (window.CornSagaBoard.busy() && performance.now() - tw < 20000) await wait(50); if (window.CornSagaBoard.busy()) { try { window.CornSagaBoard.skip?.(); } catch {} } }
          const before = state.activePlayer;
          try { v058RunBotStep(); } catch (e) { f.errors++; errors.push(`${hr.kind} ${hr.objective}: ${e.message}`); try { endTurn(); } catch {} }
          f.steps++;
          if (state.turnNumber !== lastTurn) { lastTurn = state.turnNumber; const sig = state.units.filter((u) => u.alive).map((u) => u.id + ":" + u.health).join(","); quiet = sig === lastSig ? quiet + 1 : 0; lastSig = sig; if (quiet >= 8) break;
            if (quiet >= 2 && state.activePlayer === "P1") f.pressed = (f.pressed || 0) + press(); }
          if (state.activePlayer !== before || f.steps % 15 === 0) { try { render(); } catch (e) { errors.push("render: " + e.message); } await wait(0); }
        }
        if (opts.flow && !state.winner) { f.flowWon = true; state.winner = "P1"; }
        v058BotSeats = savedSeats; V058_PLAYTEST_BOT.delayMs = savedDelay;
        if (v058BotState.timer) { clearTimeout(v058BotState.timer); v058BotState.timer = null; }
        try { render(); } catch {}
        f.turns = state.turnNumber; f.winner = state.winner || "none";
        const me = state.units.find((u) => u.owner === "P1" && u.type === "Leader");
        f.hpEnd = me?.alive ? me.health : 0;
        f.ms = Math.round(performance.now() - t0);
        fights.push(f);
        if (!state.winner) { note(`fight stalled at turn ${state.turnNumber}: ` + state.units.filter((u) => u.alive && u.owner === "P2").map((u) => u.cardId).join(" ")); break; }
        // The game's own 1.6 s finish (its timer may run late in an unwatched page: allow up to 90 s).
        for (const t1 = performance.now(); HR.run?.screen === "fight" && performance.now() - t1 < 90000;) await wait(0);
      }
      else { note(`unknown screen ${s}`); break; }
    } catch (e) { errors.push(`${s}: ${e.message}`); note(`error on ${s}: ${e.message}`); break; }
    await wait(0);
  }
  const run = HR.run;
  for (const [k, v] of Object.entries(keep)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  if (window.CornPlanner) CornPlanner.seatOverride = null;
  if (T) T.slice = savedSlice;
  return { screen: run?.screen, act: run?.act, acts: run?.acts, hp: run?.hp, maxHp: run?.maxHp, kernels: run?.kernels, deck: run?.deck?.length, oaths: run?.oaths, history: run?.history, fights, log, errors };
};
