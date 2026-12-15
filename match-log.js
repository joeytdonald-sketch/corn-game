// v0.126 — Match log export, rebuilt.
//
// The old export had been wrapped by every patch since v0.17: the file was
// mostly stale patch notes, and its analytics were wrong for anything but a
// two-player duel (units played and combat damage dealt read 0, end-of-turn
// Mana repeated the final value for every turn). This replaces it with one
// compact file whose analytics are read from the action log turn by turn:
// whoever's turn it is acts, retaliation is credited to the defender, Flame
// and Poison ticks count as hazards, and each death goes to whoever last hit
// that unit.
(function () {
  "use strict";

  const VERSION = "0.126.0";
  const SEATS = ["P1", "P2", "P3", "P4"];
  const HAZARDS = /^(Flame|Poison|Burn|Ignite)$/i;
  const NEGATIVE_STATUSES = ["Root", "Stun", "Silence", "Nullify", "Poison", "Burn", "Slow", "Ignite", "CloakSuppressed"];

  const seats = () => SEATS.filter((seat) => state?.players?.[seat]);

  function cardByName(name) {
    const lower = String(name || "").toLowerCase();
    const pools = [window.CARD_DB || {}, window.LEADER_DB || {}];
    for (const pool of pools) {
      const hit = Object.values(pool).find((card) => String(card?.name || "").toLowerCase() === lower);
      if (hit) return hit;
    }
    return null;
  }

  function nameIndex() {
    const owners = new Map();
    const leaders = {};
    for (const unit of state?.units || []) {
      if (!owners.has(unit.name)) owners.set(unit.name, new Set());
      owners.get(unit.name).add(unit.owner);
      if (unit.type === "Leader") leaders[unit.owner] = unit.name;
    }
    return { owners, leaders };
  }

  function blankPlayer(seat) {
    const player = state.players[seat] || {};
    return {
      faction: player.faction || null,
      leader: LEADER_DB?.[player.leaderId]?.name || player.leaderId || null,
      deck: player.deckId || null,
      turnsTaken: 0,
      cardsPlayed: 0,
      unitsPlayed: 0,
      spellsPlayed: 0,
      artifactsPlayed: 0,
      manaSpent: 0,
      manaFromWells: 0,
      manaUnused: 0,
      moves: 0,
      apSpentMoving: 0,
      movesUndone: 0,
      attacksDeclared: 0,
      combatDamageDealt: 0,
      combatDamageTaken: 0,
      spellAndAbilityDamageDealt: 0,
      spellAndAbilityDamageTaken: 0,
      hazardDamageTaken: 0,
      leaderDamageDealt: 0,
      leaderDamageTaken: 0,
      healingDone: 0,
      kills: 0,
      unitsLost: 0,
      statusesInflicted: {},
      eliminatedInRound: null,
      eliminatedBy: null,
      cardPlayCounts: {}
    };
  }

  function computeAnalytics(lines = state?.log || []) {
    const order = seats();
    const { owners, leaders } = nameIndex();
    const players = Object.fromEntries(order.map((seat) => [seat, blankPlayer(seat)]));
    const turns = [];
    const cardUse = {};
    const eliminations = [];
    const lastHitBy = {};
    let active = null;
    let turn = null;
    let round = 0;
    let lastIndex = -1;
    let lastDefender = null;
    let lastMoves = {};

    const ownerOf = (name, { prefer = null, exclude = null } = {}) => {
      const set = owners.get(name);
      if (!set || !set.size) return null;
      if (set.size === 1) return [...set][0];
      if (prefer && set.has(prefer)) return prefer;
      return [...set].find((seat) => seat !== exclude) || null;
    };

    const recordCard = (seat, name, kind, cost) => {
      const stats = players[seat];
      if (!stats) return;
      const type = cardByName(name)?.type || kind;
      stats.cardsPlayed += 1;
      if (type === "Unit") stats.unitsPlayed += 1;
      else if (type === "Spell") stats.spellsPlayed += 1;
      else if (type === "Artifact") stats.artifactsPlayed += 1;
      stats.manaSpent += cost;
      stats.cardPlayCounts[name] = (stats.cardPlayCounts[name] || 0) + 1;
      cardUse[name] = (cardUse[name] || 0) + 1;
      if (turn && turn.seat === seat) {
        turn.manaSpent += cost;
        turn.cardsPlayed.push(name);
      }
    };

    for (const raw of lines) {
      const line = String(raw || "");
      let m;

      if ((m = /^(P[1-4]) starts turn\. Mana (\d+)\/(\d+)\./.exec(line))) {
        const seat = m[1];
        const index = order.indexOf(seat);
        if (round === 0 || index <= lastIndex) round += 1;
        lastIndex = index;
        active = seat;
        lastMoves = {};
        turn = { round, seat, manaStart: +m[2], manaMax: +m[3], manaFromWells: 0, manaAvailable: +m[2], manaSpent: 0, manaUnused: null, cardsPlayed: [], moves: 0, attacks: 0 };
        turns.push(turn);
        if (players[seat]) players[seat].turnsTaken += 1;
        continue;
      }
      if ((m = /^(P[1-4]) gains \+(\d+) Mana from /.exec(line))) {
        if (players[m[1]]) players[m[1]].manaFromWells += +m[2];
        if (turn?.seat === m[1]) turn.manaFromWells += +m[2];
        continue;
      }
      if ((m = /^(P[1-4]) Mana after wells: (\d+)\//.exec(line))) {
        if (turn?.seat === m[1]) turn.manaAvailable = +m[2];
        continue;
      }
      if ((m = /^(P[1-4]) ends turn\./.exec(line))) {
        if (turn?.seat === m[1]) {
          turn.manaUnused = Math.max(0, turn.manaAvailable - turn.manaSpent);
          if (players[m[1]]) players[m[1]].manaUnused += turn.manaUnused;
        }
        continue;
      }
      if ((m = /^(P[1-4]) plays (.+?) at \(-?\d+,-?\d+\) from .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Unit", +m[3]); continue; }
      if ((m = /^(P[1-4]) casts (.+?) from .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Spell", +m[3]); continue; }
      if ((m = /^(P[1-4]) equips (.+?) to .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Artifact", +m[3]); continue; }

      if ((m = /^(.+?) moves from \((-?\d+),(-?\d+)\) to \((-?\d+),(-?\d+)\), spending (\d+) AP\./.exec(line))) {
        const stats = players[active];
        if (!stats) continue;
        stats.moves += 1;
        stats.apSpentMoving += +m[6];
        if (turn) turn.moves += 1;
        const from = `${m[2]},${m[3]}`;
        const to = `${m[4]},${m[5]}`;
        // Stepping straight back to the tile it just left (often only to turn).
        const prev = lastMoves[m[1]];
        if (prev && prev.from === to && prev.to === from) stats.movesUndone += 1;
        lastMoves[m[1]] = { from, to };
        continue;
      }
      if ((m = /^(.+?) attacks (.+?)\.$/.exec(line))) {
        if (players[active]) players[active].attacksDeclared += 1;
        if (turn) turn.attacks += 1;
        lastDefender = { name: m[2], owner: ownerOf(m[2], { exclude: active }) };
        continue;
      }
      if ((m = /^(.+?) takes (\d+) (.+?) damage \((-?\d+)\/(\d+)\)\./.exec(line))) {
        const target = m[1];
        const amount = +m[2];
        const kind = m[3];
        let dealer;
        let targetOwner;
        let bucket;
        if (kind === "combat retaliation") {
          targetOwner = ownerOf(target, { prefer: active });
          dealer = lastDefender?.owner || null;
          bucket = "combat";
        } else if (kind === "combat") {
          targetOwner = ownerOf(target, { exclude: active });
          dealer = active;
          bucket = "combat";
        } else if (HAZARDS.test(kind)) {
          targetOwner = ownerOf(target, { prefer: active });
          dealer = null;
          bucket = "hazard";
        } else {
          targetOwner = ownerOf(target, { exclude: active });
          dealer = active;
          bucket = "ability";
        }
        const victim = players[targetOwner];
        if (victim) {
          if (bucket === "combat") victim.combatDamageTaken += amount;
          else if (bucket === "hazard") victim.hazardDamageTaken += amount;
          else victim.spellAndAbilityDamageTaken += amount;
          if (target === leaders[targetOwner]) victim.leaderDamageTaken += amount;
        }
        if (dealer && dealer !== targetOwner && players[dealer]) {
          if (bucket === "combat") players[dealer].combatDamageDealt += amount;
          else players[dealer].spellAndAbilityDamageDealt += amount;
          if (target === leaders[targetOwner]) players[dealer].leaderDamageDealt += amount;
          lastHitBy[target] = dealer;
        }
        continue;
      }
      if ((m = /^(.+?) heals (\d+)/.exec(line))) {
        const owner = ownerOf(m[1], { prefer: active });
        if (players[owner]) players[owner].healingDone += +m[2];
        continue;
      }
      if ((m = /^(.+?) gains ([A-Z][A-Za-z]+)\b/.exec(line))) {
        const status = m[2];
        const owner = ownerOf(m[1], { exclude: active });
        if (NEGATIVE_STATUSES.includes(status) && owner && owner !== active && players[active]) {
          const inflicted = players[active].statusesInflicted;
          inflicted[status] = (inflicted[status] || 0) + 1;
        }
        continue;
      }
      if ((m = /^(.+?) dies\./.exec(line))) {
        const owner = ownerOf(m[1], { exclude: active });
        const killer = lastHitBy[m[1]] || null;
        if (players[owner]) players[owner].unitsLost += 1;
        if (killer && killer !== owner && players[killer]) players[killer].kills += 1;
        delete lastHitBy[m[1]];
        if (m[1] === leaders[owner]) lastHitBy[`leader:${owner}`] = killer;
        continue;
      }
      if ((m = /^(P[1-4]) is eliminated/.exec(line))) {
        const seat = m[1];
        const by = lastHitBy[`leader:${seat}`] || null;
        eliminations.push({ seat, leader: leaders[seat] || null, round, by });
        if (players[seat]) {
          players[seat].eliminatedInRound = round;
          players[seat].eliminatedBy = by;
        }
      }
    }

    // A turn still in progress at export time.
    if (turn && turn.manaUnused == null) turn.manaUnused = Math.max(0, turn.manaAvailable - turn.manaSpent);

    return {
      version: "2",
      rounds: round,
      winner: state?.winner || null,
      eliminations,
      players,
      turns,
      cardUse,
      notes: [
        "Each line of the log is credited to the player whose turn it is; combat retaliation goes to the defender.",
        "hazardDamageTaken is Flame and Poison ticks, which name no attacker.",
        "movesUndone counts steps straight back to the tile a unit just left, often made only to change facing.",
        "Units are matched to players by name, so in mirror matches a unit both players own can be credited to the wrong side."
      ]
    };
  }

  function terrainCounts() {
    const counts = {};
    try {
      for (const h of allCells()) {
        const t = terrainAt(h);
        counts[t] = (counts[t] || 0) + 1;
      }
    } catch (error) { /* board not ready */ }
    return counts;
  }

  function buildPayload() {
    const online = window.CornOnline?.session;
    const isOnline = !!(online?.active && online.roomStarted);
    const clone = (value) => JSON.parse(JSON.stringify(value ?? null));
    return {
      format: "corn-game-match-log",
      formatVersion: 2,
      gameVersion: VERSION,
      exportedAt: new Date().toISOString(),
      online: isOnline,
      exportedBySeat: isOnline ? online.assignedPlayer : null,
      hiddenInfo: isOnline ? "Other players' decks and hands are hidden placeholders, as this player saw them." : null,
      seats: seats().map((seat) => ({
        seat,
        faction: state.players[seat].faction,
        leader: LEADER_DB?.[state.players[seat].leaderId]?.name || state.players[seat].leaderId,
        deck: state.players[seat].deckId || null,
        bot: typeof v058BotSeats === "function" ? v058BotSeats().includes(seat) : null
      })),
      result: { winner: state.winner || null, turnNumber: state.turnNumber, activePlayer: state.activePlayer },
      matchAnalytics: computeAnalytics(),
      matchSetup: clone(state.matchSetup),
      players: clone(state.players),
      units: clone(state.units),
      buildings: clone(state.buildings),
      terrain: clone(state.terrain),
      terrainCounts: terrainCounts(),
      log: clone(state.log)
    };
  }

  function exportLog() {
    if (!state) return;
    const payload = buildPayload();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    const name = `corn_game_match_log_v${VERSION}_${payload.seats.length}p_${stamp}.json`;
    downloadText(name, JSON.stringify(payload, null, 2));
    try { setMessage(`Match log exported (${name}).`); } catch (error) { /* message bar optional */ }
  }

  exportMatchLog = exportLog;
  // Earlier patches bound the button to their own copy of the function.
  const button = document.getElementById("exportMatchBtn");
  if (button) {
    const fresh = button.cloneNode(true);
    button.replaceWith(fresh);
    fresh.addEventListener("click", exportLog);
  }
  window.CornMatchLog = { version: VERSION, computeAnalytics, buildPayload, export: exportLog };
})();
