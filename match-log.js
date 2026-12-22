// v0.126 — Match log export, rebuilt. v0.128: whole-match log and unit IDs.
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

  const VERSION = "0.128.0";
  const SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
  const HAZARDS = /^(Flame|Poison|Burn|Ignite)$/i;
  const NEGATIVE_STATUSES = ["Root", "Stun", "Silence", "Nullify", "Poison", "Burn", "Slow", "Ignite", "CloakSuppressed"];

  const seats = () => SEATS.filter((seat) => state?.players?.[seat]);

  // ---- unit IDs beside the log (v0.128) ---------------------------------------
  // state.logRefs maps an index in state.fullLog to the units that line is
  // about: { unit, target, by }. Analytics use these IDs instead of matching
  // names, which could not tell apart two units with the same name.
  const context = [];

  function fullLog() {
    if (!state) return [];
    if (!Array.isArray(state.fullLog)) state.fullLog = [...(state.log || [])];
    return state.fullLog;
  }

  function refsFor(length) {
    let refs = state.logRefs;
    // A new match starts a new log: drop references from the old one.
    if (!refs || typeof refs !== "object" || Object.keys(refs).some((i) => +i >= length)) {
      refs = state.logRefs = {};
      state.logRefsDead = [];
    }
    return refs;
  }

  function within(ref, fn, self, args) {
    context.push(ref);
    try { return fn.apply(self, args); } finally { context.pop(); }
  }

  // Runs the original with `ref` as the context for every line it logs.
  function withRef(previous, makeRef) {
    if (typeof previous !== "function" || previous.__mlRefs) return previous;
    const wrapped = function () {
      let ref = null;
      try { ref = makeRef.apply(null, arguments); } catch { ref = null; }
      return ref ? within(ref, previous, this, arguments) : previous.apply(this, arguments);
    };
    wrapped.__mlRefs = true;
    return wrapped;
  }

  function recordLine(msg) {
    if (!state) return;
    const lines = fullLog();
    const index = lines.length - 1;
    if (index < 0 || lines[index] !== msg) return;
    const refs = refsFor(lines.length);
    let ref = context[context.length - 1] || null;
    const died = /^(.+?) dies\.$/.exec(String(msg));
    if (died) {
      // cleanupDead marks the unit dead just before it logs this line.
      const seen = new Set(state.logRefsDead || []);
      const unit = (state.units || []).find((u) => u.name === died[1] && !u.alive && !seen.has(u.id));
      if (unit) {
        ref = { unit: unit.id };
        (state.logRefsDead = state.logRefsDead || []).push(unit.id);
      }
    }
    if (ref) refs[index] = ref;
  }

  function installRefs() {
    resolveAttack = withRef(resolveAttack, (attacker, defender) => (attacker && defender ? { unit: attacker.id, target: defender.id } : null));
    dealDamage = withRef(dealDamage, (source, target) => (target ? { unit: target.id, by: source?.id || null } : null));
    healUnit = withRef(healUnit, (unit) => (unit ? { unit: unit.id } : null));
    moveUnit = withRef(moveUnit, (unit) => (unit ? { unit: unit.id } : null));
    applyStatus = withRef(applyStatus, (unit) => (unit ? { unit: unit.id } : null));
    if (!log.__mlRefs) {
      const previousLog = log;
      log = function (msg) {
        const result = previousLog.apply(this, arguments);
        try { recordLine(msg); } catch { /* references are best effort */ }
        return result;
      };
      log.__mlRefs = true;
    }
  }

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

  function computeAnalytics(lines = state ? fullLog() : [], refs = state?.logRefs || {}) {
    const order = seats();
    const { owners, leaders } = nameIndex();
    const byId = new Map((state?.units || []).map((u) => [u.id, u]));
    const ownerById = (id) => byId.get(id)?.owner || null;
    const isLeaderId = (id) => byId.get(id)?.type === "Leader";
    let usedRefs = 0;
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

    for (let i = 0; i < lines.length; i++) {
      const line = String(lines[i] || "");
      const ref = refs && refs[i] && byId.has(refs[i].unit) ? refs[i] : null;
      if (ref) usedRefs += 1;
      let m;

      if ((m = /^(P[1-6]) starts turn\. Mana (\d+)\/(\d+)\./.exec(line))) {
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
      if ((m = /^(P[1-6]) gains \+(\d+) Mana from /.exec(line))) {
        if (players[m[1]]) players[m[1]].manaFromWells += +m[2];
        if (turn?.seat === m[1]) turn.manaFromWells += +m[2];
        continue;
      }
      if ((m = /^(P[1-6]) Mana after wells: (\d+)\//.exec(line))) {
        if (turn?.seat === m[1]) turn.manaAvailable = +m[2];
        continue;
      }
      if ((m = /^(P[1-6]) ends turn\./.exec(line))) {
        if (turn?.seat === m[1]) {
          turn.manaUnused = Math.max(0, turn.manaAvailable - turn.manaSpent);
          if (players[m[1]]) players[m[1]].manaUnused += turn.manaUnused;
        }
        continue;
      }
      if ((m = /^(P[1-6]) plays (.+?) at \(-?\d+,-?\d+\) from .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Unit", +m[3]); continue; }
      if ((m = /^(P[1-6]) casts (.+?) from .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Spell", +m[3]); continue; }
      if ((m = /^(P[1-6]) equips (.+?) to .+? for (\d+) Mana\./.exec(line))) { recordCard(m[1], m[2], "Artifact", +m[3]); continue; }

      if ((m = /^(.+?) moves from \((-?\d+),(-?\d+)\) to \((-?\d+),(-?\d+)\), spending (\d+) AP\./.exec(line))) {
        const stats = players[active];
        if (!stats) continue;
        stats.moves += 1;
        stats.apSpentMoving += +m[6];
        if (turn) turn.moves += 1;
        const from = `${m[2]},${m[3]}`;
        const to = `${m[4]},${m[5]}`;
        // Stepping straight back to the tile it just left (often only to turn).
        const key = ref?.unit || m[1];
        const prev = lastMoves[key];
        if (prev && prev.from === to && prev.to === from) stats.movesUndone += 1;
        lastMoves[key] = { from, to };
        continue;
      }
      if ((m = /^(.+?) attacks (.+?)\.$/.exec(line))) {
        if (players[active]) players[active].attacksDeclared += 1;
        if (turn) turn.attacks += 1;
        lastDefender = ref?.target && byId.has(ref.target)
          ? { name: m[2], owner: ownerById(ref.target) }
          : { name: m[2], owner: ownerOf(m[2], { exclude: active }) };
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
        if (ref) {
          // Exact units from the recorded IDs.
          targetOwner = ownerById(ref.unit);
          if (ref.by && byId.has(ref.by)) dealer = ownerById(ref.by);
        }
        const hitLeader = ref ? isLeaderId(ref.unit) : target === leaders[targetOwner];
        const victim = players[targetOwner];
        if (victim) {
          if (bucket === "combat") victim.combatDamageTaken += amount;
          else if (bucket === "hazard") victim.hazardDamageTaken += amount;
          else victim.spellAndAbilityDamageTaken += amount;
          if (hitLeader) victim.leaderDamageTaken += amount;
        }
        if (dealer && dealer !== targetOwner && players[dealer]) {
          if (bucket === "combat") players[dealer].combatDamageDealt += amount;
          else players[dealer].spellAndAbilityDamageDealt += amount;
          if (hitLeader) players[dealer].leaderDamageDealt += amount;
          lastHitBy[ref?.unit || target] = dealer;
        }
        continue;
      }
      if ((m = /^(.+?) heals (\d+)/.exec(line))) {
        const owner = ref ? ownerById(ref.unit) : ownerOf(m[1], { prefer: active });
        if (players[owner]) players[owner].healingDone += +m[2];
        continue;
      }
      if ((m = /^(.+?) gains ([A-Z][A-Za-z]+)\b/.exec(line))) {
        const status = m[2];
        const owner = ref ? ownerById(ref.unit) : ownerOf(m[1], { exclude: active });
        if (NEGATIVE_STATUSES.includes(status) && owner && owner !== active && players[active]) {
          const inflicted = players[active].statusesInflicted;
          inflicted[status] = (inflicted[status] || 0) + 1;
        }
        continue;
      }
      if ((m = /^(.+?) dies\./.exec(line))) {
        const owner = ref ? ownerById(ref.unit) : ownerOf(m[1], { exclude: active });
        const key = ref?.unit || m[1];
        const killer = lastHitBy[key] || lastHitBy[m[1]] || null;
        if (players[owner]) players[owner].unitsLost += 1;
        if (killer && killer !== owner && players[killer]) players[killer].kills += 1;
        delete lastHitBy[key];
        delete lastHitBy[m[1]];
        if (ref ? isLeaderId(ref.unit) : m[1] === leaders[owner]) lastHitBy[`leader:${owner}`] = killer;
        continue;
      }
      if ((m = /^(P[1-6]) is eliminated/.exec(line))) {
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
      version: "3",
      logLines: lines.length,
      linesWithUnitIds: usedRefs,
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
        "Lines with recorded unit IDs (linesWithUnitIds) are credited exactly; older lines fall back to matching unit names, which can mix up two units with the same name."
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
      formatVersion: 3,
      gameVersion: window.CORN_GAME_VERSION || VERSION,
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
      // The whole match: state.log is only the last 120 lines shown in the feed.
      log: clone(fullLog()),
      logUnitIds: clone(state.logRefs || {})
    };
  }

  function exportLog() {
    if (!state) return;
    // v0.167: through window.CornMatchLog, so replay.js can add the turn-by-turn board.
    const payload = (window.CornMatchLog?.buildPayload || buildPayload)();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    const name = `corn_game_match_log_v${window.CORN_GAME_VERSION || VERSION}_${payload.seats.length}p_${stamp}.json`;
    downloadText(name, JSON.stringify(payload, null, 2));
    try { setMessage(`Match log exported (${name}).`); } catch (error) { /* message bar optional */ }
  }

  installRefs();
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
