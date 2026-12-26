// Watches how a bot plays, not only whether it wins: counts habits that would look wrong to a player.
// install(g) once per game page; in the page, HABITS = {} starts a new count and HABITS holds it per seat.
"use strict";
function install(g, killTries = 700) {
  g.ctx.KILL_TRIES = killTries;
  g.run(`window.HABITS = null; {
    const fresh = () => ({ turns: 0, killOn: 0, killMissed: 0, leftOpen: 0, unplayed: 0, stuckHand: 0, mana: 0, canAct: 0, idle: 0, idleFar: 0, closer: 0, away: 0, dither: 0, ap: 0, apLeft: 0, attacks: 0, onLeader: 0, badTrade: 0, fed: 0, lost: 0, wells: 0, aheadTurns: 0, aheadAt: 0, firstHit: 0, hand: 0, leaderFar: 0 });
    let now = null; const back = {}; // seat → where its Units stood two turns ago
    const foeOf = (s) => (s === "P1" ? "P2" : "P1"), key = (u) => u.pos.q + "," + u.pos.r;
    const army = (s) => state.units.filter((u) => u.alive && u.owner === s && u.type !== "Leader").reduce((n, u) => n + u.attack * 2.2 + Math.max(0, u.health) * 1.4 + 2, 0);
    window.watchTurn = () => { // call before each bot step
      if (!HABITS || state.winner) return;
      const s = state.activePlayer, id = state.turnNumber + s;
      if (now && now.id === id) return;
      const h = (HABITS[s] ||= fresh()), f = foeOf(s), L = T.leader(f), mine = T.leader(s);
      if (!L || !mine) return;
      // What the other side did to me since my last turn.
      if (back[s]?.after) for (const [uid, acted] of back[s].after) { const u = state.units.find((x) => x.id === uid); if (!u || !u.alive) { h.lost++; if (!acted) h.fed++; } }
      const kill = !!CornStrategist.findKill(s, KILL_TRIES);
      if (kill) { h.killOn++; (HABITS[f] ||= fresh()).leftOpen++; }
      const units = new Map(state.units.filter((u) => u.alive && u.owner === s && u.type !== "Leader").map((u) => [u.id, { at: key(u), d: distance(u.pos, L.pos), ap: u.remainingAP, free: !(u.statuses.Stun || u.statuses.Root || u.statuses.Fused) && u.remainingAP > 0 }]));
      let wells = 0; try { wells = v061ManaWells().filter((w) => state.units.some((u) => u.alive && u.owner === s && u.pos.q === w.pos.q && u.pos.r === w.pos.r)).length; } catch {}
      const a = army(s), b = army(f);
      if (a >= 1.5 * b + 6) { if (!h.aheadAt) h.aheadAt = state.turnNumber; h.aheadTurns++; } else h.aheadAt = 0;
      h.turns++; h.wells += wells; h.hand += state.players[s].hand.length; h.leaderFar += distance(mine.pos, L.pos);
      now = { id, s, kill, units, hp: L.health, log: state.fullLog?.length || 0 };
    };
    const hits = attackUnit;
    attackUnit = function (attacker, target) {
      const real = HABITS && !window.CORN_TRIAL_RUN && attacker && target;
      const r = hits.apply(this, arguments);
      if (real && HABITS[attacker.owner] && state.activePlayer === attacker.owner) { const h = HABITS[attacker.owner]; h.attacks++; if (target.type === "Leader") { h.onLeader++; if (!h.firstHit) h.firstHit = state.turnNumber; } if (!attacker.alive && target.alive && target.type !== "Leader") h.badTrade++; }
      return r;
    };
    const ends = endTurn;
    endTurn = function () {
      if (HABITS && now && !window.CORN_TRIAL_RUN && !state.winner && now.s === state.activePlayer) {
        const s = now.s, h = HABITS[s], p = state.players[s], L = T.leader(foeOf(s));
        if (now.kill) h.killMissed++;
        h.mana += p.manaCurrent;
        if (p.hand.some((id) => CARD_DB[id].type === "Unit" && CARD_DB[id].cost <= p.manaCurrent && legalSpawns(id, s).length)) h.unplayed++;
        h.stuckHand += p.hand.filter((id) => CARD_DB[id].cost <= p.manaCurrent).length;
        const after = new Map(), was = back[s]?.before || new Map(), here = new Map();
        for (const u of state.units) {
          if (!u.alive || u.owner !== s || u.type === "Leader") continue;
          after.set(u.id, !!u.attacksMade); here.set(u.id, now.units.get(u.id)?.at);
          const b = now.units.get(u.id);
          if (!b || !b.free) continue;
          h.canAct++; h.ap += b.ap; h.apLeft += Math.max(0, u.remainingAP);
          const d = distance(u.pos, L.pos), moved = key(u) !== b.at;
          if (!moved && !u.attacksMade) { h.idle++; if (b.d > 4) h.idleFar++; }
          else if (moved && !u.attacksMade && was.get(u.id) === key(u)) h.dither++; // back where it was a turn ago
          if (d < b.d) h.closer++; else if (d > b.d && !u.attacksMade) h.away++;
        }
        back[s] = { after, before: here };
      }
      return ends.apply(this, arguments);
    };
    window.watchStart = () => { HABITS = {}; now = null; for (const k in back) delete back[k]; };
  }`);
}
// One line per bot from many games' counts.
function report(name, list) {
  const t = {}, games = list.length;
  for (const h of list) for (const k in h) t[k] = (t[k] || 0) + h[k];
  const pc = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "-"), per = (a, b, d = 1) => (b ? (a / b).toFixed(d) : "-");
  return `${name} (${games} games, ${t.turns} turns)
  finishing: kill available on ${t.killOn} turns, missed ${t.killMissed}; ${per(t.aheadTurns, games)} turns a game with 1.5x the army; first hit on the Leader in round ${per(list.reduce((n, h) => n + (h.firstHit || 0), 0), list.filter((h) => h.firstHit).length, 0)}; ${pc(t.onLeader, t.attacks)} of attacks on the Leader
  Units: ${pc(t.idle, t.canAct)} idle (${pc(t.idleFar, t.canAct)} far from the Leader), ${pc(t.closer, t.canAct)} closer, ${pc(t.away, t.canAct)} further away, ${pc(t.dither, t.canAct)} back where they came from; ${pc(t.apLeft, t.ap)} of AP unused; ${per(t.attacks, t.turns)} attacks a turn
  cards: ${pc(t.unplayed, t.turns)} of turns end with a playable Unit in hand; ${per(t.stuckHand, t.turns)} playable cards and ${per(t.mana, t.turns)} Mana left a turn; ${per(t.wells, t.turns)} Wells held
  care: own Leader left open to a kill on ${pc(t.leftOpen, t.turns)} of turns (${t.leftOpen}); ${pc(t.badTrade, t.attacks)} of attacks lose the attacker for no kill; ${pc(t.fed, t.lost)} of ${t.lost} Units lost had not attacked the turn before`;
}
module.exports = { install, report };
