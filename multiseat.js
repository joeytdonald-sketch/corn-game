// ---- v0.112 Multi-seat layer: 3- and 4-player free-for-all ----
//
// Loaded after game.js and before multiplayer-client.js. Like the earlier
// layers, it wraps the functions it changes. With two seats, every wrapper
// hands straight back to the original code, so two-player matches, saves and
// snapshots stay exactly as before.
//
// Board layout: seat zones are the P1 zone rotated around the board centre.
//   2 players: P1 0°, P2 180° (the original layout).
//   3 players: P1 0°, P2 120°, P3 240° (alternate board edges).
//   4 players: P1 0°, P2 60°, P3 180°, P4 240° (two opposite pairs).
//   6 players (v0.159): every board edge has a zone, P1–P6 in turn order around
//   the table, on a bigger board (radius 6 instead of 5).
// Elimination: a fallen Leader eliminates that seat (units leave the board,
// hand is discarded). The last Leader standing wins.

const MS_VERSION = "v0.112";
const MS_ALL_SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
const MS_EXTRA_SEATS = ["P3", "P4", "P5", "P6"];
// Rotation of the P1 zone, in 60° steps, for each seat at each table size.
const MS_ROTATIONS = {
  2: { P1: 0, P2: 3 },
  3: { P1: 0, P2: 2, P3: 4 },
  4: { P1: 0, P2: 1, P3: 3, P4: 4 },
  6: { P1: 0, P2: 1, P3: 2, P4: 3, P5: 4, P6: 5 }
};
// Board radius by table size. Six seats share a radius-6 board (127 tiles, about
// 21 per player, close to the 23 each of a 4-player radius-5 board).
const MS_BOARD_RADIUS = { 6: 6 };
// Mana Wells by table size, all outside the Heartland (v0.150.1) so holding
// them pulls players apart. 3 players: each well is 6 hexes from two leaders'
// start tiles and 12 from the third. 4 players: every seat has two wells at 5
// or 6 and two at 10 or 11, and each well is shared by exactly two seats.
const MS_WELLS = {
  3: [
    { id: "seam_well_p1_p2", name: "P1–P2 Seam Well", q: -4, r: 2 },
    { id: "seam_well_p2_p3", name: "P2–P3 Seam Well", q: 2, r: -4 },
    { id: "seam_well_p3_p1", name: "P3–P1 Seam Well", q: 2, r: 2 }
  ],
  4: [
    { id: "well_p1_p2", name: "P1–P2 Well", q: -3, r: 3 },
    { id: "well_p2_p3", name: "P2–P3 Well", q: -2, r: -2 },
    { id: "well_p3_p4", name: "P3–P4 Well", q: 3, r: -3 },
    { id: "well_p4_p1", name: "P4–P1 Well", q: 2, r: 2 }
  ],
  // 6 players: one well at each board corner, 4 hexes in from the centre and
  // shared by the two neighbouring seats (5 hexes from each of their Leaders' start tiles).
  6: [
    { id: "well_p1_p2", name: "P1–P2 Well", q: -4, r: 4 },
    { id: "well_p2_p3", name: "P2–P3 Well", q: -4, r: 0 },
    { id: "well_p3_p4", name: "P3–P4 Well", q: 0, r: -4 },
    { id: "well_p4_p5", name: "P4–P5 Well", q: 4, r: -4 },
    { id: "well_p5_p6", name: "P5–P6 Well", q: 4, r: 0 },
    { id: "well_p6_p1", name: "P6–P1 Well", q: 0, r: 4 }
  ]
};
const MS_DEFAULT_FACTIONS = { P3: "Elphin", P4: "Humanum", P5: "Sylphs", P6: "Humanum" };
const MS_SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
const MS_DAMAGE_LEDGER_LIMIT = 600;
// v0.168 co-op: the 4-seat board puts P1 and P2 side by side (0° and 60°), facing P3 and P4.
const MS_COOP_TEAMS = { P1: "A", P2: "A", P3: "B", P4: "B" };

// While a match is being built, the new state is not assigned yet, so the
// seat count comes from here instead of state.seatCount.
let msPendingSeatCount = null;
// v0.169 co-op Harvest Run: 3 seats on the 2-player board. P1 and P3 (the two players) share
// the bottom zone and face the same way; P2 (the enemy) keeps the top zone. Turns: P1 → P3 → P2.
let msPendingCoopLayout = null;
function msCoopLayout() {
  if (msPendingCoopLayout != null) return msPendingCoopLayout;
  return typeof state !== "undefined" && !!state?.coopLayout;
}
const MS_COOP_LAYOUT_TEAMS = { P1: "A", P3: "A", P2: "B" };

function msClampSeatCount(value) {
  const n = Number(value);
  return n === 3 || n === 4 || n === 6 ? n : 2;
}
function msSeatCount() {
  if (msPendingSeatCount) return msPendingSeatCount;
  return msClampSeatCount(typeof state === "undefined" ? 2 : state?.seatCount);
}
function msIsMulti() { return msSeatCount() > 2; }
function msSeats(n = msSeatCount()) { return MS_ALL_SEATS.slice(0, n); }
function msIsSeat(id) { return msSeats().includes(id); }
function msNormalizeBotSeats(botSeats, n) {
  return Array.isArray(botSeats) ? msSeats(n).slice(1).filter(seat => botSeats.includes(seat)) : [];
}
// The board grows for 6 players. game.js asks boardRadius() everywhere it needs the size.
const msBaseBoardRadius = boardRadius;
boardRadius = function() {
  return MS_BOARD_RADIUS[msSeatCount()] || msBaseBoardRadius();
};
function msRotateHex(h, steps) {
  let q = h.q, r = h.r;
  for (let i = 0; i < steps; i++) {
    const nq = -r;
    const nr = q + r;
    q = nq;
    r = nr;
  }
  return { q, r };
}

// ---- Zones, facing, board cells ----

const msOriginalP1ZoneCells = p1ZoneCells;
const msOriginalP2ZoneCells = p2ZoneCells;
const msZoneKeyCache = {};

function msZoneCells(owner, n = msSeatCount()) {
  if (n === 3 && msCoopLayout()) {
    if (owner === "P1" || owner === "P3") return msOriginalP1ZoneCells();
    if (owner === "P2") return msOriginalP2ZoneCells();
    return [];
  }
  if (n === 2) {
    if (owner === "P1") return msOriginalP1ZoneCells();
    if (owner === "P2") return msOriginalP2ZoneCells();
    return [];
  }
  const steps = MS_ROTATIONS[n]?.[owner];
  if (steps == null) return [];
  // On a bigger board the zone moves out with the edge (one row per extra ring).
  const grow = (MS_BOARD_RADIUS[n] || BOARD_RADIUS) - BOARD_RADIUS;
  return msOriginalP1ZoneCells().map(h => msRotateHex({ q: h.q, r: h.r + grow }, steps));
}
function msZoneKeys(owner, n = msSeatCount()) {
  const cacheKey = `${n}${n === 3 && msCoopLayout() ? "c" : ""}:${owner}`;
  if (!msZoneKeyCache[cacheKey]) msZoneKeyCache[cacheKey] = new Set(msZoneCells(owner, n).map(h => key(h.q, h.r)));
  return msZoneKeyCache[cacheKey];
}
function msZoneOwnerAt(h, n = msSeatCount()) {
  const k = key(h.q, h.r);
  return msSeats(n).find(seat => msZoneKeys(seat, n).has(k)) || null;
}
function msFacing(owner, n = msSeatCount()) {
  if (n === 3 && msCoopLayout()) return owner === "P2" ? 3 : 0;
  const steps = MS_ROTATIONS[n]?.[owner];
  // DIRECTIONS index i rotates to i - 1 for each 60° step of the zone rotation.
  return steps == null ? 0 : (6 - steps) % 6;
}

p1ZoneCells = function() { return msZoneCells("P1"); };
p2ZoneCells = function() { return msZoneCells("P2"); };
isPlayerZone = function(h, owner) {
  if (!h || !msIsSeat(owner)) return false;
  return msZoneKeys(owner).has(key(h.q, h.r));
};
isPlayableCell = function(h) {
  return isMainBoard(h) || !!msZoneOwnerAt(h);
};
allCells = function() {
  const map = new Map();
  for (const h of mainBoardCells()) map.set(key(h.q, h.r), h);
  for (const seat of msSeats()) {
    for (const h of msZoneCells(seat)) map.set(key(h.q, h.r), h);
  }
  return [...map.values()];
};
zoneEntryCells = function(owner) {
  const seen = new Map();
  for (const z of msZoneCells(owner)) {
    for (const h of DIRECTIONS.map(d => add(z, d))) {
      if (isMainBoard(h)) seen.set(key(h.q, h.r), h);
    }
  }
  return [...seen.values()];
};
v025TipCell = function(owner) {
  const zone = msZoneCells(owner);
  return zone[zone.length - 1];
};

const msPreviousMakeUnitFromCard = makeUnitFromCard;
makeUnitFromCard = function(card, owner, pos) {
  const unit = msPreviousMakeUnitFromCard.apply(this, arguments);
  if (unit && msIsMulti()) unit.facing = msFacing(owner);
  return unit;
};

// ---- Mana Wells ----

const msPreviousManaWells = v061ManaWells;
v061ManaWells = function() {
  const n = msSeatCount();
  if (n === 2 || msCoopLayout()) return msPreviousManaWells();
  return MS_WELLS[n].map(w => ({ ...w, pos: { q: w.q, r: w.r } }));
};
function msWellListText() {
  return v061ManaWells().map(w => `${w.name} (${w.q},${w.r})`).join(", ");
}

// ---- Turn order and elimination ----

function msIsEliminated(seat) { return !!state?.eliminated?.[seat]; }
function msAliveSeats() { return msSeats().filter(seat => !msIsEliminated(seat)); }
function msTurnOrder() {
  const order = Array.isArray(state?.seatOrder) ? state.seatOrder.filter(seat => msIsSeat(seat)) : [];
  return order.length === msSeatCount() ? order : msSeats();
}
function msNextSeat(from = state.activePlayer) {
  const order = msTurnOrder();
  const start = order.indexOf(from);
  for (let step = 1; step <= order.length; step++) {
    const seat = order[(start + step) % order.length];
    if (!msIsEliminated(seat)) return seat;
  }
  return from;
}

const msPreviousInactivePlayerId = inactivePlayerId;
inactivePlayerId = function() {
  if (!msIsMulti()) return msPreviousInactivePlayerId.apply(this, arguments);
  return msNextSeat();
};

// The base endTurn advances the round only when P1 is next. With P1
// eliminated that never happens, so the round number is corrected here.
const msPreviousEndTurn = endTurn;
endTurn = function() {
  if (!msIsMulti() || !state) return msPreviousEndTurn.apply(this, arguments);
  const order = msTurnOrder();
  const before = state.activePlayer;
  const roundBefore = state.turnNumber;
  const result = msPreviousEndTurn.apply(this, arguments);
  const after = state.activePlayer;
  if (!state.winner && after !== before) {
    const wrapped = order.indexOf(after) <= order.indexOf(before);
    const expected = roundBefore + (wrapped ? 1 : 0);
    if (state.turnNumber !== expected) {
      state.turnNumber = expected;
      render();
    }
  }
  return result;
};

function msRewriteRecentLog(pattern, replacer) {
  for (const list of [state?.log, state?.fullLog]) {
    if (!Array.isArray(list)) continue;
    for (let i = Math.max(0, list.length - 16); i < list.length; i++) {
      if (typeof list[i] === "string" && pattern.test(list[i])) list[i] = list[i].replace(pattern, replacer);
    }
  }
}

function msEliminate(seat, reason) {
  if (!state || !msIsSeat(seat) || msIsEliminated(seat)) return false;
  state.eliminated = state.eliminated || {};
  state.eliminated[seat] = { round: state.turnNumber, reason, place: msAliveSeats().length };
  const player = state.players[seat];
  for (const unit of state.units) {
    if (!unit.alive || unit.owner !== seat) continue;
    unit.alive = false;
    if (unit.cardId && player && unit.type !== "Leader") player.graveyard.push(unit.cardId);
  }
  if (player) {
    player.discard = [...(player.discard || []), ...(player.hand || [])];
    player.hand = [];
  }
  log(`${seat} is eliminated (${reason}). Their units leave the board and their hand is discarded.`);
  return true;
}

function msCheckLastStanding(fallen = []) {
  if (!state || state.winner) return;
  const alive = msAliveSeats();
  // v0.168 co-op: the match ends when every Leader still standing is on one team. The winner
  // is that team's first seat still standing (state.winningTeam names the team).
  if (state.teams && alive.length > 1 && alive.every(seat => !isFoe(seat, alive[0]))) {
    state.winner = alive[0];
    state.winningTeam = teamOf(alive[0]);
    const names = alive.map(seat => typeof seatLeaderName === "function" ? seatLeaderName(seat) : seat).join(" and ");
    log(`Team ${state.winningTeam} (${names}) wins!`);
    setMessage(`GAME WON — ${names} win together!`);
    return;
  }
  if (alive.length === 1) {
    state.winner = alive[0];
    if (state.teams) state.winningTeam = teamOf(alive[0]);
  } else if (alive.length === 0 && fallen.length) {
    // Simultaneous final knockout: the active player takes it if they were
    // part of it, otherwise the first seat to fall in this step.
    state.winner = fallen.includes(state.activePlayer) ? state.activePlayer : fallen[0];
    if (state.teams) state.winningTeam = teamOf(state.winner);
    log(`The last Leaders fell together; ${state.winner} takes the win.`);
  }
  if (state.winner) {
    log(`${state.winner} is the last Leader standing and wins!`);
    setMessage(`GAME WON — ${state.winner} wins!`);
  }
}

const msPreviousCleanupDead = cleanupDead;
cleanupDead = function() {
  if (!msIsMulti() || !state) return msPreviousCleanupDead.apply(this, arguments);
  const fallen = state.units
    .filter(u => u.alive && u.type === "Leader" && u.health <= 0)
    .map(u => u.owner);
  const winnerBefore = state.winner;
  const result = msPreviousCleanupDead.apply(this, arguments);
  if (!fallen.length) return result;
  // The base rule ends the match on the first Leader death; here it only
  // eliminates that seat.
  if (!winnerBefore) state.winner = null;
  msRewriteRecentLog(/^(P\d)'s Leader has fallen\. P\d wins!$/, "$1's Leader has fallen.");
  for (const seat of fallen) msEliminate(seat, "Leader fell");
  msCheckLastStanding(fallen);
  if (!state.winner) {
    const names = fallen.join(" and ");
    const activeOut = fallen.includes(state.activePlayer);
    setMessage(`${names} ${fallen.length === 1 ? "is" : "are"} eliminated.${activeOut ? " End the turn to continue." : ""}`);
  }
  return result;
};

function msConcede(event) {
  if (!msIsMulti() || !state) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (state.winner) return setMessage(`Game already over — ${state.winner} has won.`);
  const seat = state.activePlayer;
  if (!confirm(`${seat}: concede and leave the match? The other players keep playing.`)) return;
  log(`${seat} concedes.`);
  msEliminate(seat, "conceded");
  msCheckLastStanding([seat]);
  if (state.winner) {
    if (typeof v027ShowTurnBanner === "function") v027ShowTurnBanner(`${state.winner} wins`);
    render();
  } else {
    endTurn();
  }
}

function msGuardLocalBotInput(event) {
  if (!msIsMulti() || window.CornOnline?.session?.active || !v058IsBotTurn() || v058BotState.paused) return;
  const gameControl = event.target.closest?.("#boardSvg, #hand, #boardActionDockV084, #turnActionsRailV074 .play-toolbar button");
  if (!gameControl) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

// ---- Damage ledger (who hit whom), for playtest measurement ----

const msPreviousDealDamage = dealDamage;
dealDamage = function(source, target, amount, sourceText) {
  const result = msPreviousDealDamage.apply(this, arguments);
  if (result && target && msIsMulti()) {
    state.damageLedger = state.damageLedger || [];
    // [round, attacker seat or "-", target seat, 1 if Leader hit, amount]
    state.damageLedger.push([state.turnNumber, source?.owner || "-", target.owner, target.type === "Leader" ? 1 : 0, amount]);
    if (state.damageLedger.length > MS_DAMAGE_LEDGER_LIMIT) state.damageLedger.shift();
  }
  return result;
};
function msLeaderDamageMatrix() {
  const matrix = {};
  for (const [, from, to, leaderHit, amount] of state?.damageLedger || []) {
    if (!leaderHit) continue;
    matrix[to] = matrix[to] || {};
    matrix[to][from] = (matrix[to][from] || 0) + amount;
  }
  return matrix;
}

// ---- Threat preview: show danger from every opponent, not just one ----

const msPreviousThreatEnemyPlayer = v069ThreatEnemyPlayer;
v069ThreatEnemyPlayer = function() {
  if (!msIsMulti()) return msPreviousThreatEnemyPlayer.apply(this, arguments);
  return "all opponents";
};
const msPreviousEnemyUnits = v069EnemyUnits;
v069EnemyUnits = function() {
  if (!msIsMulti()) return msPreviousEnemyUnits.apply(this, arguments);
  const me = v069ThreatPerspectivePlayer();
  return state?.units ? state.units.filter(u => u.alive && u.owner !== me) : [];
};
const msPreviousEnemyHandSpells = v069EnemyHandSpells;
v069EnemyHandSpells = function() {
  if (!msIsMulti()) return msPreviousEnemyHandSpells.apply(this, arguments);
  const me = v069ThreatPerspectivePlayer();
  return msAliveSeats()
    .filter(seat => seat !== me)
    .flatMap(seat => state.players[seat]?.hand || [])
    .map(id => CARD_DB[id])
    .filter(card => card && card.type === "Spell");
};

// ---- Match setup ----

function msFallbackDeckId(faction) {
  if (faction === "Humanum") return "humanum_starter";
  if (faction === "Nereids") return "nereids_starter";
  return (typeof v026FactionDecks === "function" ? v026FactionDecks(faction)[0]?.id : null) || null;
}

function msPassable(h) {
  return isPlayableCell(h) && terrainAt(h) !== Terrain.MOUNTAIN;
}
function msSeatsConnected(a, b) {
  const goals = new Set(zoneEntryCells(b).filter(msPassable).map(h => key(h.q, h.r)));
  const queue = zoneEntryCells(a).filter(msPassable);
  const seen = new Set(queue.map(h => key(h.q, h.r)));
  while (queue.length) {
    const cur = queue.shift();
    if (goals.has(key(cur.q, cur.r))) return true;
    for (const next of DIRECTIONS.map(d => add(cur, d))) {
      const k = key(next.q, next.r);
      if (seen.has(k) || !msPassable(next)) continue;
      seen.add(k);
      queue.push(next);
    }
  }
  return false;
}
// The base terrain generator only guarantees a P1–P2 path. Make sure every
// pair of seats can reach each other by clearing Mountains toward the centre.
function msEnsureConnectivity() {
  const seats = msSeats();
  let carved = 0;
  for (let pass = 0; pass < 2; pass++) {
    let broken = false;
    for (let i = 0; i < seats.length; i++) {
      for (let j = i + 1; j < seats.length; j++) {
        if (msSeatsConnected(seats[i], seats[j])) continue;
        broken = true;
        for (const seat of [seats[i], seats[j]]) {
          const entries = zoneEntryCells(seat);
          const start = entries[Math.floor(entries.length / 2)];
          for (const h of axialLine(start, { q: 0, r: 0 })) {
            const k = key(h.q, h.r);
            if (state.terrain[k] === Terrain.MOUNTAIN) {
              delete state.terrain[k];
              carved++;
            }
          }
        }
      }
    }
    if (!broken) break;
  }
  if (carved) log(`Setup cleared ${carved} Mountain tile${carved === 1 ? "" : "s"} so every seat can reach every other seat.`);
}

function msSetUpExtraSeats(cfg, n) {
  state.seatCount = n;
  const coop = n === 3 && !!cfg.coopLayout;
  state.coopLayout = coop || undefined;
  state.teams = coop ? { ...MS_COOP_LAYOUT_TEAMS } : n === 4 && cfg.teams ? { ...MS_COOP_TEAMS } : null;
  state.seatOrder = coop ? ["P1", "P3", "P2"] : msSeats(n);
  state.eliminated = {};
  state.damageLedger = [];
  const p2Leader = state.units.find(u => u.owner === "P2" && u.type === "Leader");
  if (p2Leader) p2Leader.facing = msFacing("P2", n);
  const template = state.players.P2;
  for (const seat of MS_EXTRA_SEATS.slice(0, n - 2)) {
    const lower = seat.toLowerCase();
    const faction = cfg[`${lower}Faction`] || MS_DEFAULT_FACTIONS[seat];
    const leaderId = cfg[`${lower}Leader`] || v025LeaderOptionsForFaction(faction)[0]?.id;
    const deckId = cfg[`${lower}Deck`] || msFallbackDeckId(faction);
    const list = v026DeckForMatch(deckId, faction);
    const shuffled = v025Shuffle(list, `${cfg.terrainSeed}|${seat}|${faction}|${deckId}`);
    const opening = v025DrawOpeningHand(shuffled, cfg.startingHandSize);
    state.players[seat] = {
      ...clone(template),
      name: `${seat} — ${faction}`,
      faction,
      leaderId,
      deckId,
      manaMax: Math.max(0, (cfg.startingMana ?? 3) - 1),
      manaCurrent: 0,
      deck: opening.deck,
      hand: opening.hand,
      discard: [],
      graveyard: []
    };
    // Co-op: the partner's Leader starts beside P1's, on the nearest free tile of the shared zone.
    const tip = v025TipCell(seat);
    const start = coop
      ? msZoneCells(seat, n).filter(h => !state.units.some(u => u.alive && u.pos && u.pos.q === h.q && u.pos.r === h.r))
        .sort((a, b) => distance(a, tip) - distance(b, tip))[0] || tip
      : tip;
    const leader = v025LeaderUnit(leaderId, seat, start);
    leader.facing = msFacing(seat, n);
    state.units.push(leader);
    log(`${seat}: ${faction} (${LEADER_DB[leaderId]?.name || leaderId}) joins the match.`);
  }
  // v0.150.6: more players means more damage coming at each Leader, so Leaders get
  // a third more Health in 3-player and half again in 4-player.
  // v0.159: and double Health with six players.
  const toughness = coop ? 1 : { 3: 4 / 3, 4: 1.5, 6: 2 }[n] || 1;
  for (const leader of state.units.filter(u => u.type === "Leader" && !u.msToughened)) {
    leader.maxHealth = Math.round(leader.maxHealth * toughness);
    leader.health = leader.maxHealth;
    leader.msToughened = toughness;
  }
  if (toughness > 1) log(`Leaders have ${{ 3: "a third more", 4: "half again as much", 6: "double" }[n]} Health in a ${n}-player match.`);
  msEnsureConnectivity();
  v061EnsureManaWellTerrain();
  state.manaWells = v061ManaWellSummary();
  msRewriteRecentLog(/^Mana Wells fixed at .*$/, `Mana Wells fixed at ${msWellListText()}; setup terrain kept them passable.`);
  msRewriteRecentLog(/^Mana Wells active: .*$/, `Mana Wells active: ${msWellListText()}. Occupy at start of turn for +1 Mana each.`);
  if (coop) log(`Co-op: P1 and P3 fight together against P2. Turn order: ${state.seatOrder.join(" → ")}. A fallen Leader is out, but their partner fights on.`);
  else if (state.teams) log(`2 v 2: P1 and P2 (Team A) against P3 and P4 (Team B). Turn order: ${state.seatOrder.join(" → ")}. Teammates can't hurt each other. A fallen Leader is out, but their partner fights on; the last team standing wins.`);
  else log(`${n}-player free-for-all. Turn order: ${state.seatOrder.join(" → ")}. A fallen Leader eliminates that player; the last Leader standing wins.`);
  if (cfg.botSeats.length) {
    state.matchSetup.botProfile = "Playtest Bot Alpha";
    log(`Bot seats: ${cfg.botSeats.join(", ")}.`);
  }
}

const msPreviousStartConfiguredMatch = startConfiguredMatch;
startConfiguredMatch = function(config, options = {}) {
  const n = msClampSeatCount(config?.seatCount);
  if (n === 2) {
    // v0.159: build the new board at two seats even if the last match had more
    // (zones and the board size are read from the seat count while it is built).
    msPendingSeatCount = 2;
    try { return msPreviousStartConfiguredMatch.apply(this, arguments); } finally { msPendingSeatCount = null; }
  }
  const cfg = clone(config);
  cfg.seatCount = n;
  cfg.botSeats = msNormalizeBotSeats(cfg.botSeats, n);
  cfg.opponentMode = "local";
  cfg.botControls = null;
  cfg.botProfile = null;
  msPendingSeatCount = n;
  msPendingCoopLayout = n === 3 && !!cfg.coopLayout;
  for (const k of Object.keys(msZoneKeyCache)) delete msZoneKeyCache[k];
  let result;
  try {
    result = msPreviousStartConfiguredMatch.call(this, cfg, options);
    if (state) msSetUpExtraSeats(cfg, n);
  } finally {
    msPendingSeatCount = null;
    msPendingCoopLayout = null;
  }
  render();
  return result;
};

const msPreviousReadSetupConfig = readSetupConfig;
readSetupConfig = function() {
  const cfg = msPreviousReadSetupConfig.apply(this, arguments);
  const n = msClampSeatCount(document.getElementById("setupSeatCount")?.value);
  if (n > 2) {
    cfg.seatCount = n;
    const online = window.CornOnline?.session;
    const selectedBots = online?.active ? online.botSeats : msSeats(n).slice(1)
      .filter(seat => document.getElementById(`setup${seat}Controller`)?.value === "bot");
    cfg.botSeats = msNormalizeBotSeats(selectedBots, n);
    cfg.teams = n === 4 && document.getElementById("setupTeams")?.value === "2v2" ? { ...MS_COOP_TEAMS } : null;
    cfg.opponentMode = "local";
    cfg.botControls = null;
    cfg.botProfile = null;
    for (const seat of MS_EXTRA_SEATS.slice(0, n - 2)) {
      const lower = seat.toLowerCase();
      cfg[`${lower}Faction`] = document.getElementById(`setup${seat}Faction`)?.value || MS_DEFAULT_FACTIONS[seat];
      cfg[`${lower}Leader`] = document.getElementById(`setup${seat}Leader`)?.value || null;
      cfg[`${lower}Deck`] = document.getElementById(`setup${seat}Deck`)?.value || null;
    }
  }
  return cfg;
};

function msSetupSeatFieldsetHtml(seat) {
  const factions = ["Humanum", "Nereids", "Elphin"];
  const preferred = MS_DEFAULT_FACTIONS[seat];
  const ordered = [preferred, ...factions.filter(f => f !== preferred)];
  return `
    <legend>Player ${seat.slice(1)}</legend>
    <label>Faction
      <select id="setup${seat}Faction">${ordered.map(f => `<option value="${f}">${f}</option>`).join("")}</select>
    </label>
    <label>Leader
      <select id="setup${seat}Leader"></select>
    </label>
    <label>Deck
      <select id="setup${seat}Deck"></select>
    </label>
    <div id="setup${seat}DeckInfo" class="setup-deck-info kv">Deck info loading…</div>`;
}

function msRefreshSetupSeat(seat) {
  populateSetupLeaders(seat);
  if (typeof v026PopulateSetupDecks === "function") {
    const setupVisible = document.getElementById("setupScreen")?.classList.contains("hidden") === false;
    v026PopulateSetupDecks(seat);
    // The base deck refresh reopens the setup screen; keep it as it was.
    if (!setupVisible && typeof showSetupScreen === "function") showSetupScreen(false);
  }
  const deck = document.getElementById(`setup${seat}Deck`);
  const info = document.getElementById(`setup${seat}DeckInfo`);
  const faction = document.getElementById(`setup${seat}Faction`)?.value;
  if (deck && info && typeof v026DeckInfoText === "function") info.textContent = v026DeckInfoText(deck.value, faction);
}

function msInstallSetupController(seat, fieldset) {
  const label = document.createElement("label");
  label.className = "ms-setup-controller";
  label.innerHTML = `Controlled by
    <select id="setup${seat}Controller">
      <option value="human">Human</option>
      <option value="bot">Bot</option>
    </select>`;
  fieldset.querySelector("legend").after(label);
}

function msApplySetupSeatCount() {
  const select = document.getElementById("setupSeatCount");
  const n = msClampSeatCount(select?.value);
  for (const seat of MS_EXTRA_SEATS) {
    const fieldset = document.getElementById(`msSetup${seat}`);
    if (fieldset) fieldset.hidden = MS_ALL_SEATS.indexOf(seat) >= n;
  }
  const teamLabel = document.getElementById("msTeamsLabel");
  if (teamLabel) teamLabel.hidden = n !== 4;
  const coop = n === 4 && document.getElementById("setupTeams")?.value === "2v2";
  for (const seat of MS_ALL_SEATS) {
    const legend = (seat === "P1" ? document.getElementById("setupP1Faction") : seat === "P2" ? document.getElementById("setupP2Faction") : document.getElementById(`msSetup${seat}`))?.closest("fieldset")?.querySelector("legend");
    if (!legend) continue;
    legend.dataset.msBase = legend.dataset.msBase || legend.textContent;
    const team = coop && MS_ALL_SEATS.indexOf(seat) < 4 ? (MS_COOP_TEAMS[seat] === "A" ? " · Team A" : " · Team B") : "";
    legend.textContent = legend.dataset.msBase + team;
  }
  const onlineActive = !!window.CornOnline?.session?.active;
  for (const seat of MS_ALL_SEATS.slice(1)) {
    const control = document.getElementById(`setup${seat}Controller`);
    if (!control) continue;
    control.disabled = onlineActive || n === 2;
    control.closest("label").hidden = control.disabled;
  }
  const bot = document.getElementById("setupBotOpponent");
  const mode = document.getElementById("setupOpponentMode");
  if (bot) {
    if (n > 2) bot.checked = false;
    bot.disabled = n > 2 || onlineActive;
    bot.closest("label").hidden = bot.disabled;
  }
  if (mode && n > 2) mode.value = "local";
  const note = document.getElementById("msSeatNote");
  if (note) {
    note.textContent = coop
      ? "2 v 2: Players 1 & 2 play together against Players 3 & 4. Set any seat to Bot to play with or against the bot. Teammates can't hurt each other; the last team standing wins."
      : n > 2
      ? `${n}-player free-for-all: a fallen Leader eliminates that player; the last Leader standing wins.`
      : "";
  }
}

function msInstallSetupControls() {
  const p2Fieldset = document.getElementById("setupP2Faction")?.closest("fieldset");
  const rules = document.getElementById("setupHandSize")?.closest("fieldset");
  if (!p2Fieldset || !rules || document.getElementById("setupSeatCount")) return;
  const seatLabel = document.createElement("label");
  seatLabel.innerHTML = `Players
    <select id="setupSeatCount">
      <option value="2">2 players</option>
      <option value="3">3 players (free-for-all)</option>
      <option value="4">4 players (free-for-all)</option>
      <option value="6">6 players (free-for-all, bigger board)</option>
    </select>`;
  rules.insertBefore(seatLabel, rules.querySelector("label"));
  // v0.168 co-op: with four players, Players 1 & 2 can team up against Players 3 & 4.
  const teamLabel = document.createElement("label");
  teamLabel.id = "msTeamsLabel";
  teamLabel.innerHTML = `Teams
    <select id="setupTeams">
      <option value="ffa">Free-for-all</option>
      <option value="2v2">2 v 2: Players 1 &amp; 2 vs Players 3 &amp; 4</option>
    </select>`;
  seatLabel.after(teamLabel);
  const note = document.createElement("p");
  note.id = "msSeatNote";
  note.className = "ms-seat-note kv";
  rules.appendChild(note);

  msInstallSetupController("P2", p2Fieldset);
  let anchor = p2Fieldset;
  for (const seat of MS_EXTRA_SEATS) {
    const fieldset = document.createElement("fieldset");
    fieldset.id = `msSetup${seat}`;
    fieldset.className = `ms-setup-seat ms-setup-${seat.toLowerCase()}`;
    fieldset.hidden = true;
    fieldset.innerHTML = msSetupSeatFieldsetHtml(seat);
    msInstallSetupController(seat, fieldset);
    anchor.after(fieldset);
    anchor = fieldset;
    document.getElementById(`setup${seat}Faction`).addEventListener("change", () => msRefreshSetupSeat(seat));
    document.getElementById(`setup${seat}Deck`).addEventListener("change", () => {
      const info = document.getElementById(`setup${seat}DeckInfo`);
      const faction = document.getElementById(`setup${seat}Faction`)?.value;
      if (info && typeof v026DeckInfoText === "function") info.textContent = v026DeckInfoText(document.getElementById(`setup${seat}Deck`).value, faction);
    });
    msRefreshSetupSeat(seat);
  }
  document.getElementById("setupSeatCount").addEventListener("change", msApplySetupSeatCount);
  document.getElementById("setupTeams").addEventListener("change", msApplySetupSeatCount);
  msApplySetupSeatCount();
}

// Lets the online client fix the table size to the room's seat count.
function msLockSetupSeatCount(n) {
  const select = document.getElementById("setupSeatCount");
  if (!select) return;
  if (n) {
    select.value = String(msClampSeatCount(n));
    select.disabled = true;
  } else {
    select.disabled = false;
  }
  msApplySetupSeatCount();
}

// ---- Board decoration and seat status strip ----

function msDecorateBoard() {
  if (!msIsMulti()) return;
  const board = document.getElementById("boardSvg");
  if (!board) return;
  for (const poly of board.querySelectorAll("polygon.hex")) {
    if (poly.dataset.q == null) continue;
    const owner = msZoneOwnerAt({ q: Number(poly.dataset.q), r: Number(poly.dataset.r) });
    if (owner && owner !== "P1" && owner !== "P2") poly.classList.add(`zone-${owner.toLowerCase()}`);
  }
  const owners = new Map(state.units.map(u => [u.id, u.owner]));
  for (const token of board.querySelectorAll("g.unit-token")) {
    const owner = owners.get(token.dataset.v067UnitId);
    if (owner && owner !== "P1" && owner !== "P2") {
      token.classList.remove("p1", "p2");
      token.classList.add(owner.toLowerCase());
    }
  }
}

function msSeatStripHtml() {
  const matrix = msLeaderDamageMatrix();
  const botSeats = v058BotSeats();
  return msSeats().map(seat => {
    const player = state.players[seat] || {};
    const leader = state.units.find(u => u.owner === seat && u.type === "Leader");
    const out = msIsEliminated(seat);
    const wells = typeof v061ManaWellsControlledBy === "function" ? v061ManaWellsControlledBy(seat).length : 0;
    const taken = Object.entries(matrix[seat] || {}).map(([from, amount]) => `${from === "-" ? "effects" : from}: ${amount}`).join(", ");
    const classes = ["ms-seat", `ms-seat-${seat.toLowerCase()}`];
    if (seat === state.activePlayer && !state.winner) classes.push("ms-seat-active");
    if (out) classes.push("ms-seat-out");
    if (state.winner === seat || (state.winner && state.teams && !isFoe(seat, state.winner))) classes.push("ms-seat-winner");
    if (state.teams) classes.push(`ms-team-${teamOf(seat).toLowerCase()}`);
    const health = out ? "Out" : leader ? `${Math.max(0, leader.health)}/${leader.maxHealth}` : "—";
    const title = `${seat} — ${player.faction || ""}. Leader damage taken: ${taken || "none"}.`;
    return `<span class="${classes.join(" ")}" title="${escapeHtml(title)}">
      <strong>${seat}</strong>${state.teams ? ` <em class="ms-team-tag">Team ${teamOf(seat)}</em>` : ""} ${escapeHtml(player.faction || "")}${botSeats.includes(seat) ? " · Bot" : ""}
      · ♥ ${health} · Hand ${(player.hand || []).length} · Wells ${wells}${out ? ` · ${escapeHtml(state.eliminated[seat].reason)}` : ""}
    </span>`;
  }).join("");
}

function msRenderSeatStrip() {
  let strip = document.getElementById("msSeatStrip");
  if (!msIsMulti() || !state) {
    if (strip) strip.hidden = true;
    return;
  }
  if (!strip) {
    const host = document.querySelector('[aria-label="Board play area"]') || document.querySelector(".topbar");
    if (!host) return;
    strip = document.createElement("div");
    strip.id = "msSeatStrip";
    strip.className = "ms-seat-strip";
    strip.setAttribute("aria-label", "Players");
    host.appendChild(strip);
  }
  strip.hidden = false;
  const html = msSeatStripHtml();
  if (strip.dataset.html !== html) {
    strip.dataset.html = html;
    strip.innerHTML = html;
  }
}

// The board's view box is tuned for the two-player layout and crops the
// extra zones, so 3- and 4-player matches fit the view to the drawn board.
let msBoardFitted = false;
let msFitHandTop = null;
// The hand can be raised or dropped without a redraw: re-fit the 6-seat board when it moves.
setInterval(() => {
  try {
    if (typeof state === "undefined" || !state || msSeatCount() < 6) return;
    const top = document.getElementById("cg77Hand")?.getBoundingClientRect().top;
    if (top != null && Math.round(top) !== msFitHandTop) msFitBoardView();
  } catch {}
}, 300);
// v0.152.3: one width for the 3-4 player Leader portraits, shared with leader-banners.js.
function msBannerWidth(rect) {
  return Math.round(Math.max(110, Math.min(128, (rect?.width || 1200) * 0.1)));
}
window.msBannerWidth = msBannerWidth;
// Height kept clear above and below the board in the "band" layout (card + turn tag + air).
const MS_BAND_HEIGHT = 96;

function msFitBoardView() {
  const board = document.getElementById("boardSvg");
  if (!board || typeof board.getBBox !== "function") return;
  if (!msIsMulti()) {
    if (msBoardFitted && typeof v053ViewBoxFor === "function") board.setAttribute("viewBox", v053ViewBoxFor());
    msBoardFitted = false;
    return;
  }
  // v0.150.6: fit the view to the tiles themselves (not everything drawn), so the board
  // is as big as the space allows; the Leader banners sit in the empty corners.
  const ctm = board.getScreenCTM?.();
  const hexes = board.querySelectorAll("polygon.hex");
  if (!ctm || !hexes.length) return;
  const inv = ctm.inverse();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const hex of hexes) {
    const r = hex.getBoundingClientRect();
    for (const [x, y] of [[r.left, r.top], [r.right, r.bottom]]) {
      const p = new DOMPoint(x, y).matrixTransform(inv);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
  }
  if (!Number.isFinite(x0) || x1 - x0 < 10) return;
  // Only the part of the board not under the Command Rail (a fixed overlay on the right) counts.
  const svgRect = board.getBoundingClientRect();
  let right = svgRect.right;
  for (const id of ["cg77Rail", "bfRailToggle"]) {
    const el = document.getElementById(id);
    if (!el) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 120 && r.left > svgRect.left + 200 && r.left < right) right = r.left;
  }
  // v0.152.3: the Leader portraits never cover the board. Two layouts are tried and the one
  // that gives the bigger tiles wins, so it suits any screen:
  //   side  tall portrait cards in a column on each side of the board (wide screens)
  //   band  short cards in a strip above and below the board (narrower screens)
  const W = x1 - x0, H = y1 - y0;
  const availW = right - svgRect.left;
  // v0.159: the raised hand covers the bottom of the board, so with six seats (a zone on the
  // south edge) fit the board into the space above it. The fit re-runs when the hand moves.
  let usableH = svgRect.height;
  if (msSeatCount() >= 6) {
    const hand = document.getElementById("cg77Hand")?.getBoundingClientRect();
    if (hand && hand.height > 0 && hand.top > svgRect.top + 240 && hand.top < svgRect.bottom) usableH = hand.top - svgRect.top;
    msFitHandTop = hand ? Math.round(hand.top) : null;
  }
  const gutter = msBannerWidth(svgRect) + 22;
  const sideW = Math.max(200, availW - gutter * 2), sideH = Math.max(200, usableH - 8);
  const sideScale = Math.min(sideW / W, sideH / H);
  const bandH = MS_BAND_HEIGHT;
  const bandW = Math.max(200, availW - 8), bandFreeH = Math.max(200, usableH - bandH * 2);
  const bandScale = Math.min(bandW / W, bandFreeH / H);
  // Six Leader cards only fit down the sides.
  const band = msSeatCount() < 6 && bandScale > sideScale * 1.04;
  // v0.168.1: an upright phone shows no Leader banners (the seat strip above the board has
  // each Leader's Health), so the board gets the whole width.
  const bare = document.documentElement.classList.contains("pl-portrait");
  window.msBannerLayout = { mode: bare ? "none" : band ? "band" : "side", bandH };
  const scale = bare ? Math.min((availW - 10) / W, (usableH - 10) / H) : band ? bandScale : sideScale;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const freeCx = bare || band ? availW / 2 : gutter + sideW / 2, freeCy = usableH / 2;
  const next = [cx - freeCx / scale, cy - freeCy / scale, svgRect.width / scale, svgRect.height / scale].map(Math.round).join(" ");
  if (board.getAttribute("viewBox") !== next) board.setAttribute("viewBox", next);
  msBoardFitted = true;
}

// v0.150.6: in 3- and 4-player the sideways view turns 60° instead of 90°, so P2's zone sits
// top-centre with P1 and P3 along the bottom, and nothing is lost behind the HUD.
const MS_SIDEWAYS_ANGLE = { 3: 60, 4: 60, 6: 60 };
if (typeof v053ApplyBoardOrientation === "function") {
  const msPreviousApplyOrientation = v053ApplyBoardOrientation;
  v053ApplyBoardOrientation = function() {
    const result = msPreviousApplyOrientation.apply(this, arguments);
    try {
      const angle = MS_SIDEWAYS_ANGLE[msSeatCount()];
      const group = svg?.querySelector("#boardOrientationGroupV053");
      if (angle && group && v053BoardOrientation === "sideways") {
        group.setAttribute("transform", `rotate(${angle} 520 570)`);
        group.querySelectorAll("text[transform]").forEach(el => {
          el.setAttribute("transform", (el.getAttribute("transform") || "").replace(/rotate\(\s*-90 /, `rotate(${-angle} `));
        });
      }
    } catch (error) { console.warn("Multi-seat orientation failed", error); }
    return result;
  };
}

const msPreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = msPreviousRenderBoard.apply(this, arguments);
  try { msDecorateBoard(); } catch (error) { console.warn("Multi-seat board decoration failed", error); }
  try { msFitBoardView(); } catch (error) { console.warn("Multi-seat board fit failed", error); }
  return result;
};
const msPreviousRender = render;
render = function() {
  const result = msPreviousRender.apply(this, arguments);
  try { msRenderSeatStrip(); } catch (error) { console.warn("Multi-seat status strip failed", error); }
  try { msFitBoardView(); } catch (error) { console.warn("Multi-seat board fit failed", error); }
  return result;
};

function msInstallStyles() {
  if (document.getElementById("msStyles")) return;
  const style = document.createElement("style");
  style.id = "msStyles";
  style.textContent = `
    /* v0.186.13: the setup form's label style beat the hidden attribute, so "Teams" showed in 2-player setup */
    #msTeamsLabel[hidden], [id^="msSetupP"][hidden] { display: none !important; }
    .ms-team-tag { font-style: normal; font-size: .72em; padding: 0 .4em; border-radius: 6px; background: rgba(92,168,255,.22); }
    .ms-team-b .ms-team-tag { background: rgba(255,107,107,.22); }
    :root { ${MS_EXTRA_SEATS.map(seat => `--${seat.toLowerCase()}: ${MS_SEAT_COLORS[seat]};`).join(" ")} }
    ${MS_EXTRA_SEATS.map(seat => `.unit-token.${seat.toLowerCase()} .body { stroke: var(--${seat.toLowerCase()}); stroke-width: 3; }
    .hex.zone-${seat.toLowerCase()} { stroke: ${MS_SEAT_COLORS[seat]} !important; stroke-width: 4.5; stroke-dasharray: 8 4; }
    .ms-setup-${seat.toLowerCase()} legend { color: var(--${seat.toLowerCase()}); }`).join("\n    ")}
    .setup-grid { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .ms-setup-seat[hidden], .ms-setup-controller[hidden], .bot-checkbox-v059[hidden] { display: none; }
    .ms-seat-note { font-size: 12px; margin: 6px 0 0; }
    [aria-label="Board play area"] { position: relative; }
    .ms-seat-strip { position: absolute; left: 10px; top: 250px; z-index: 6; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; font-size: 11px; max-width: 260px; }
    .ms-seat-strip[hidden] { display: none; }
    .ms-seat { padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18); background: rgba(0,0,0,0.35); color: #f3ead2; }
    .ms-seat-p1 strong { color: ${MS_SEAT_COLORS.P1}; }
    .ms-seat-p2 strong { color: ${MS_SEAT_COLORS.P2}; }
    ${MS_ALL_SEATS.slice(2).map(seat => `.ms-seat-${seat.toLowerCase()} strong { color: ${MS_SEAT_COLORS[seat]}; }`).join("\n    ")}
    .ms-seat-active { border-color: #f2c76b; box-shadow: 0 0 0 1px #f2c76b inset; }
    .ms-seat-out { opacity: 0.5; text-decoration: line-through; }
    .ms-seat-winner { border-color: #7ee08a; }
    .v112-own-hand { margin-top: 8px; text-align: left; }
    .v112-own-hand ul { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; }
    .v112-own-hand li { padding: 3px 8px; border-radius: 6px; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.15); font-size: 12px; }
    .v112-own-hand li span { opacity: 0.7; margin-left: 6px; }
    .v112-seat-field select { margin-left: 4px; }
    .v112-skip-float { position: fixed; top: 140px; left: 42%; transform: translateX(-50%); z-index: 5000; padding: 8px 16px; border-radius: 999px; font-weight: 700; box-shadow: 0 4px 16px rgba(0,0,0,0.5); }
    .v112-skip-float[hidden] { display: none; }
  `;
  document.head.appendChild(style);
}

function msMetadata() {
  return {
    version: MS_VERSION,
    seatCount: msSeatCount(),
    seatOrder: msSeats(),
    eliminated: state?.eliminated || {},
    manaWells: v061ManaWells().map(w => ({ id: w.id, q: w.q, r: w.r })),
    leaderDamageMatrix: msLeaderDamageMatrix()
  };
}

(function msInit() {
  msInstallStyles();
  msInstallSetupControls();
  document.addEventListener("click", msGuardLocalBotInput, true);
  document.getElementById("concedeBtn")?.addEventListener("click", msConcede, true);
  window.CornMultiSeat = {
    version: MS_VERSION,
    seatCount: msSeatCount,
    seats: msSeats,
    zoneCells: msZoneCells,
    nextSeat: msNextSeat,
    isEliminated: msIsEliminated,
    lockSetupSeatCount: msLockSetupSeatCount,
    // v0.168: the online room's "Co-op vs bots" choice presets 2 v 2 on the host's setup.
    setTeams: (on) => { const t = document.getElementById("setupTeams"); if (t) { t.value = on ? "2v2" : "ffa"; msApplySetupSeatCount(); } },
    metadata: msMetadata
  };
})();
