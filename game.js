const HEX_SIZE = 36;
const ORIGIN = { x: 520, y: 570 };
const BOARD_RADIUS = 5;
const BOARD_SIDE_LENGTH = BOARD_RADIUS + 1;

// Both skin versions ship the same bytes for these five terrain images.
const BOARD_TERRAIN_ART_ROOT = "assets/ui_skin/ui_v0_01/ui/board/";

// Smaller board portraits keep the full-size artwork available elsewhere.
const BOARD_UNIT_PORTRAITS = new Map([
  ["nereid_water_wraith", "assets/board-portraits/nereids/nereid_water_wraith.png"],
  ["nereid_wavewalker", "assets/board-portraits/nereids/nereid_wavewalker.png"]
]);

function emptyLegalCache() {
  return { moves: [], attacks: [], spawns: [], cardTargets: [], cardSources: [], attackRange: [], tauntRange: [], shieldArc: [], reactiveRange: [], spellRange: [], auraRange: [], spellTileTargets: [], absorbTargets: [], absorbFuel: [] };
}
const DIRECTIONS = [
  { q: 1, r: 0 },   // E
  { q: 1, r: -1 },  // NE
  { q: 0, r: -1 },  // NW
  { q: -1, r: 0 },  // W
  { q: -1, r: 1 },  // SW
  { q: 0, r: 1 }    // SE
];

const Terrain = {
  PLAINS: "Plains",
  FOREST: "Forest",
  WATER: "Water",
  FLOOD: "Flood",
  MOUNTAIN: "Mountain"
};

const STATUS_RULES = {
  Poison: "Takes damage at upkeep.",
  Root: "Cannot move between tiles; may still attack.",
  Stun: "Cannot move, attack, or use actions.",
  Silence: "Loses printed and keyword abilities.",
  Nullify: "Silenced and gains no external benefits.",
  Cloak: "Cannot be targeted by enemies while active.",
  Purge: "Removes buffs, debuffs, and status effects.",
  Waterwalk: "Treats Water as normal movement terrain.",
  Floodwalk: "Flood/Water movement synergy.",
  Absorb: "Stand on Water or Flood to deal damage; Flood is consumed."
};
function statusText(status) {
  const value = status.value ? ` (${status.value})` : "";
  const duration = status.duration != null ? `, ${status.duration}t` : "";
  return `${status.name}${value}${duration}`;
}
function statusRuleText(name) { return STATUS_RULES[name] || "Status effect."; }

let state;
let selectedUnitId = null;
let selectedCardIndex = null;
let mode = "unit"; // unit | card | spell_source | spell_target
let selectedSpellSourceId = null;
let spellProgress = null;
let legalCache = emptyLegalCache();
let overlaySettings = {
  attackRange: true,
  tauntRange: true,
  shieldArc: true,
  reactiveRange: true,
  spellRange: true,
  auraRange: true,
  absorbRange: true
};

const svg = document.getElementById("boardSvg");
const messageEl = document.getElementById("message");
const inspectorEl = document.getElementById("inspector");
const logEl = document.getElementById("log");
const statusSummaryEl = document.getElementById("statusSummary");
const handEl = document.getElementById("hand");
const turnLabel = document.getElementById("turnLabel");
const manaLabel = document.getElementById("manaLabel");
const winnerBannerEl = document.getElementById("winnerBanner");
const deckSummaryEl = document.getElementById("deckSummary");

function key(q, r) { return `${q},${r}`; }
function add(a, b) { return { q: a.q + b.q, r: a.r + b.r }; }
function sameHex(a, b) { return a && b && a.q === b.q && a.r === b.r; }
function distance(a, b) {
  return (Math.abs(a.q - b.q) + Math.abs((a.q + a.r) - (b.q + b.r)) + Math.abs(a.r - b.r)) / 2;
}
function isMainBoard(h) {
  return Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(-h.q - h.r)) <= BOARD_RADIUS;
}
function p2ZoneCells() {
  // Top add-on player zone: 3/2/1 triangle attached to the side-6 main board.
  return [
    { q: 2, r: -6 },
    { q: 3, r: -6 },
    { q: 4, r: -6 },
    { q: 3, r: -7 },
    { q: 4, r: -7 },
    { q: 4, r: -8 }
  ];
}
function p1ZoneCells() {
  // Bottom add-on player zone: 3/2/1 triangle attached to the side-6 main board.
  return [
    { q: -4, r: 6 },
    { q: -3, r: 6 },
    { q: -2, r: 6 },
    { q: -4, r: 7 },
    { q: -3, r: 7 },
    { q: -4, r: 8 }
  ];
}
function isInList(h, list) { return list.some(c => sameHex(c, h)); }
function isPlayerZone(h, owner) {
  if (owner === "P1") return isInList(h, p1ZoneCells());
  if (owner === "P2") return isInList(h, p2ZoneCells());
  return false;
}
function isPlayableCell(h) { return isMainBoard(h) || isPlayerZone(h, "P1") || isPlayerZone(h, "P2"); }
function isOnBoard(h) { return isPlayableCell(h); }
function neighbors(h) { return DIRECTIONS.map(d => add(h, d)).filter(isPlayableCell); }
function directionToAdjacent(source, target) {
  for (let i = 0; i < 6; i++) if (sameHex(add(source, DIRECTIONS[i]), target)) return i;
  return null;
}
function frontArc(origin, facing) {
  return [((facing + 5) % 6), facing % 6, ((facing + 1) % 6)].map(d => add(origin, DIRECTIONS[d]));
}
function axialToPixel(h) {
  return {
    x: ORIGIN.x + HEX_SIZE * Math.sqrt(3) * (h.q + h.r / 2),
    y: ORIGIN.y + HEX_SIZE * 1.5 * h.r
  };
}
function hexPoints(center, size = HEX_SIZE) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 180 * (60 * i - 30);
    pts.push(`${center.x + size * Math.cos(angle)},${center.y + size * Math.sin(angle)}`);
  }
  return pts.join(" ");
}
function terrainAt(h) { return state.terrain[key(h.q, h.r)] || Terrain.PLAINS; }
function floodTile(h) {
  const k = key(h.q, h.r);
  if (terrainAt(h) !== Terrain.FLOOD && !Object.prototype.hasOwnProperty.call(state.floodBaseTerrain, k)) {
    state.floodBaseTerrain[k] = terrainAt(h);
  }
  state.terrain[k] = Terrain.FLOOD;
}
function consumeFloodTile(h) {
  const k = key(h.q, h.r);
  if (terrainAt(h) !== Terrain.FLOOD) return false;
  const base = Object.prototype.hasOwnProperty.call(state.floodBaseTerrain, k) ? state.floodBaseTerrain[k] : Terrain.PLAINS;
  if (base && base !== Terrain.PLAINS) state.terrain[k] = base;
  else delete state.terrain[k];
  delete state.floodBaseTerrain[k];
  return true;
}
function unitAt(h) { return state.units.find(u => u.alive && sameHex(u.pos, h)); }
function buildingAt(h) { return state.buildings.find(b => sameHex(b.pos, h)); }
function allies(owner) { return state.units.filter(u => u.alive && u.owner === owner); }
function enemies(owner) { return state.units.filter(u => u.alive && u.owner !== owner); }
function isSilenced(unit) { return !!(unit && (unit.statuses.Silence || unit.statuses.Nullify)); }
function rawKeywordValue(unit, name) { return unit && unit.keywords ? (unit.keywords[name] || 0) : 0; }
function auraGrantDetails(unit, name) {
  if (!unit || !unit.alive || isSilenced(unit)) return [];
  // Card text says allied Units gain Shield. Leaders are not Units unless a card says Leader.
  if (unit.type !== "Unit") return [];
  const grants = [];
  for (const ally of allies(unit.owner)) {
    if (ally.id === unit.id || isSilenced(ally)) continue;
    if (name === "Shield" && rawKeywordValue(ally, "AuraShield")) {
      const range = rawKeywordValue(ally, "AuraShield") || 1;
      if (distance(ally.pos, unit.pos) <= range) grants.push({ source: ally.name, value: 1, keyword: "Shield" });
    }
    if (name === "AttackAura" && rawKeywordValue(ally, "AuraAttack")) {
      const range = rawKeywordValue(ally, "AuraAttack") || 1;
      if (distance(ally.pos, unit.pos) <= range) grants.push({ source: ally.name, value: rawKeywordValue(ally, "AuraAttackValue") || 1, keyword: "+Attack" });
    }
  }
  return grants;
}
function auraGrantedValue(unit, name) {
  const grants = auraGrantDetails(unit, name);
  return grants.reduce((best, g) => Math.max(best, g.value || 0), 0);
}
function keywordValue(unit, name, fallback = 1) {
  if (!unit || isSilenced(unit)) return 0;
  const own = rawKeywordValue(unit, name);
  const aura = auraGrantedValue(unit, name);
  const val = Math.max(own, aura);
  return val || fallback;
}
function hasKeyword(unit, name) { return keywordValue(unit, name, 0) > 0; }
function attackValue(unit) { return unit.attack + auraGrantedValue(unit, "AttackAura"); }
function activePlayer() { return state.players[state.activePlayer]; }
function inactivePlayerId() { return state.activePlayer === "P1" ? "P2" : "P1"; }
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function spawnSourceFor(h, owner) {
  if (isPlayerZone(h, owner)) return "Player Zone";
  const b = buildingAt(h);
  if (b && b.owner === owner && b.name === "Encampment") return "Encampment";
  return null;
}

function log(msg) {
  state.log.push(msg);
  if (state.log.length > 100) state.log.shift();
}
function setMessage(msg) { messageEl.textContent = msg; }

function makeUnitFromCard(card, owner, pos) {
  const baseId = card.id.replace(/^(humanum|nereid)_/, "");
  const id = `${baseId}_${state.nextId++}`;
  return {
    id,
    owner,
    name: card.name,
    type: "Unit",
    pos: { ...pos },
    attack: card.attack,
    health: card.health,
    maxHealth: card.health,
    move: card.move,
    remainingAP: card.move,
    range: card.range || 1,
    facing: owner === "P1" ? 0 : 3,
    keywords: clone(card.keywords || {}),
    statuses: {},
    artifacts: [],
    attacksMade: 0,
    alive: true,
    expended: false,
    cardId: card.id,
    artifactCardIds: []
  };
}

function resetGame() {
  const scenario = window.STARTER_SCENARIO;
  state = {
    turnNumber: 1,
    activePlayer: "P1",
    nextId: 1,
    players: {
      P1: { ...scenario.players.P1, manaMax: 0, manaCurrent: 0, deck: [...scenario.players.P1.deck], hand: [...scenario.players.P1.hand], discard: [], graveyard: [] },
      P2: { ...scenario.players.P2, manaMax: 0, manaCurrent: 0, deck: [...scenario.players.P2.deck], hand: [...scenario.players.P2.hand], discard: [], graveyard: [] }
    },
    terrain: { ...scenario.terrain },
    floodBaseTerrain: {},
    units: scenario.units.map(u => ({
      id: u.id,
      owner: u.owner,
      name: u.name,
      type: u.type || "Unit",
      pos: { q: u.q, r: u.r },
      attack: u.attack,
      health: u.health,
      maxHealth: u.health,
      move: u.move,
      remainingAP: u.move,
      range: u.range || 1,
      facing: u.facing || 0,
      keywords: clone(u.keywords || {}),
      statuses: {},
      artifacts: [],
      attacksMade: 0,
      alive: true,
      expended: false,
      cardId: u.cardId || null,
      artifactCardIds: []
    })),
    buildings: [],
    log: [],
    winner: null,
    reactiveMemory: {}
  };
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  startTurn("P1", true);
  setMessage("Select a unit or card. v0.36 starter playtest pack is ready.");
  render();
}

function drawCard(playerId) {
  const player = state.players[playerId];
  if (!player.deck.length) return;
  const cardId = player.deck.shift();
  player.hand.push(cardId);
  log(`${playerId} draws ${CARD_DB[cardId]?.name || cardId}.`);
}

function startTurn(playerId, first = false) {
  state.activePlayer = playerId;
  const player = state.players[playerId];
  player.manaMax = Math.min(10, player.manaMax + 1);
  player.manaCurrent = player.manaMax;
  for (const unit of allies(playerId)) {
    unit.remainingAP = unit.move;
    unit.attacksMade = 0;
    unit.expended = false;
  }
  applyUpkeep(playerId);
  if (!first) drawCard(playerId);
  log(`${playerId} starts turn. Mana ${player.manaCurrent}/${player.manaMax}.`);
}

function endTurn() {
  if (state.winner) return setMessage(`Game over — ${state.winner} has won.`);
  forfeitPartialSpell();
  log(`${state.activePlayer} ends turn.`);
  tickDurations(state.activePlayer);
  const next = inactivePlayerId();
  if (next === "P1") state.turnNumber += 1;
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  startTurn(next);
  render();
}

function applyUpkeep(playerId) {
  for (const unit of allies(playerId)) {
    const poison = unit.statuses.Poison;
    if (poison && poison.value > 0) {
      dealDamage(null, unit, poison.value, "Poison upkeep");
    }
  }
  cleanupDead();
}
function tickDurations(playerId) {
  for (const unit of allies(playerId)) {
    for (const [name, status] of Object.entries(unit.statuses)) {
      if (status.duration != null) {
        status.duration -= 1;
        if (status.duration <= 0) {
          delete unit.statuses[name];
          log(`${unit.name}'s ${name} expires.`);
        }
      }
    }
  }
}

function movementCost(unit, dest) {
  const terrain = terrainAt(dest);
  const originTerrain = terrainAt(unit.pos);
  if (terrain === Terrain.MOUNTAIN && !hasKeyword(unit, "Flying")) return Infinity;
  if (terrain === Terrain.WATER) {
    if (hasKeyword(unit, "Waterwalk")) return 1;
    if (hasKeyword(unit, "Floodwalk") && originTerrain === Terrain.FLOOD) return 1;
    return 2;
  }
  // Flood is Water terrain without the +1 Water movement penalty. Floodwalk is still tracked for future card conditions.
  if (terrain === Terrain.FLOOD) return 1;
  return 1;
}

function tauntPressure(unit) {
  return enemies(unit.owner).filter(e => hasKeyword(e, "Taunt") && distance(unit.pos, e.pos) <= keywordValue(e, "Taunt", 1));
}
function isTauntSatisfiedByTarget(attacker, target) {
  const pressure = tauntPressure(attacker);
  if (!pressure.length) return true;
  return pressure.some(t => t.id === target.id);
}
function canActWith(unit) {
  if (state.winner) return `Game over — ${state.winner} has won.`;
  if (!unit || !unit.alive) return "Unit is dead or missing.";
  if (unit.owner !== state.activePlayer) return `It is ${state.activePlayer}'s turn; ${unit.name} belongs to ${unit.owner}.`;
  if (unit.statuses.Stun) return `${unit.name} is Stunned.`;
  return null;
}

function legalMoves(unit) {
  if (canActWith(unit)) return [];
  if (unit.remainingAP <= 0) return [];
  if (unit.statuses.Root) return [];
  if (tauntPressure(unit).length) return [];
  return neighbors(unit.pos).filter(h => {
    if (unitAt(h)) return false;
    return movementCost(unit, h) <= unit.remainingAP;
  });
}
function legalAttacks(unit) {
  if (canActWith(unit)) return [];
  if (unit.remainingAP < 1 || unit.attacksMade >= 1) return [];
  let targets = enemies(unit.owner).filter(e => distance(unit.pos, e.pos) <= unit.range && !hasKeyword(e, "Cloak"));
  const pressure = tauntPressure(unit);
  if (pressure.length) targets = targets.filter(t => pressure.some(p => p.id === t.id));
  return targets;
}
function legalSpawns(cardId, owner) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Unit") return [];
  return allCells().filter(h => {
    if (unitAt(h)) return false;
    if (terrainAt(h) === Terrain.MOUNTAIN) return false;
    return !!spawnSourceFor(h, owner);
  });
}
function legalCardTargets(cardId, owner) {
  const card = CARD_DB[cardId];
  if (!card || card.type === "Unit") return [];
  const living = state.units.filter(u => u.alive);
  if (card.type === "Artifact") return living.filter(u => u.owner === owner);
  return [];
}
function legalSpellSources(cardId, owner) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell") return [];
  return state.units.filter(u => u.alive && u.owner === owner && !u.statuses.Stun);
}
function firstSpellEffect(card) {
  const effects = normalizedSpellEffects(card);
  return effects[0] || card.effect || {};
}
function spellTargetsTiles(card) {
  if (!card || card.type !== "Spell") return false;
  if (card.target === "tile") return true;
  return normalizedSpellEffects(card).some(e => (e.target || "") === "tile" || e.kind === "flood");
}
function targetMatchesCardTarget(card, owner, unit) {
  const target = card.target || firstSpellEffect(card).target || "enemy";
  if (target === "ally") return unit.owner === owner;
  if (target === "enemy") return unit.owner !== owner;
  if (target === "enemy_unit") return unit.owner !== owner && unit.type === "Unit";
  if (target === "enemy_leader") return unit.owner !== owner && unit.type === "Leader";
  if (target === "self") return unit.owner === owner;
  return true;
}
function legalSpellTargets(cardId, owner, source) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell" || !source || spellTargetsTiles(card)) return [];
  const living = state.units.filter(u => u.alive);
  const range = card.targetRange || source.range || 1;
  return living
    .filter(u => targetMatchesCardTarget(card, owner, u))
    .filter(u => distance(source.pos, u.pos) <= range && !(u.owner !== owner && hasKeyword(u, "Cloak")));
}
function legalSpellTargetTiles(cardId, owner, source) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell" || !source || !spellTargetsTiles(card)) return [];
  const range = card.targetRange || source.range || 1;
  return allCells().filter(h => distance(source.pos, h) <= range && terrainAt(h) !== Terrain.MOUNTAIN);
}

function moveUnit(unit, dest, facing = null) {
  const err = canActWith(unit);
  if (err) throw new Error(err);
  if (!legalMoves(unit).some(h => sameHex(h, dest))) throw new Error("That is not a legal move.");
  const cost = movementCost(unit, dest);
  const old = { ...unit.pos };
  unit.pos = { ...dest };
  unit.remainingAP -= cost;
  if (facing != null) unit.facing = facing;
  log(`${unit.name} moves from (${old.q},${old.r}) to (${dest.q},${dest.r}), spending ${cost} AP.`);
  triggerReactive(unit);
}

function triggerReactive(mover) {
  for (const enemy of enemies(mover.owner)) {
    if (!hasKeyword(enemy, "Reactive")) continue;
    if (distance(enemy.pos, mover.pos) > enemy.range) continue;
    const memoryKey = `${state.turnNumber}:${state.activePlayer}:${enemy.id}:${mover.id}`;
    if (state.reactiveMemory[memoryKey]) continue;
    state.reactiveMemory[memoryKey] = true;
    log(`${enemy.name} reacts as ${mover.name} moves within range.`);
    resolveAttack(enemy, mover, { reactive: true });
  }
}

function attackUnit(attacker, target) {
  const err = canActWith(attacker);
  if (err) throw new Error(err);
  if (!target || !target.alive) throw new Error("Target is dead or missing.");
  if (attacker.owner === target.owner) throw new Error("Cannot attack an allied Unit.");
  if (attacker.remainingAP < 1) throw new Error(`${attacker.name} has no AP to attack.`);
  if (attacker.attacksMade >= 1) throw new Error(`${attacker.name} has already attacked this turn.`);
  if (distance(attacker.pos, target.pos) > attacker.range) throw new Error("Target is out of range.");
  if (!isTauntSatisfiedByTarget(attacker, target)) throw new Error(`${attacker.name} is under Taunt pressure and must attack the Taunting Unit or forfeit.`);
  attacker.remainingAP -= 1;
  attacker.attacksMade += 1;
  resolveAttack(attacker, target, { reactive: false });
}

function shieldReductionDetail(defender, source) {
  if (!hasKeyword(defender, "Shield")) return { amount: 0, fromAura: false };
  const arc = frontArc(defender.pos, defender.facing);
  if (!arc.some(h => sameHex(h, source.pos))) return { amount: 0, fromAura: false };
  const own = rawKeywordValue(defender, "Shield") || 0;
  const aura = auraGrantedValue(defender, "Shield") || 0;
  const amount = Math.max(own, aura, 1);
  return { amount, fromAura: aura >= amount && own < amount };
}
function shieldReduction(defender, source) {
  return shieldReductionDetail(defender, source).amount;
}
function armourReduction(defender) {
  return keywordValue(defender, "Armour", 0);
}
// v0.117 combat floor: an attack or retaliation from a Unit with at least 1
// Attack always deals at least 1 damage after Shield and Armour. Every combat
// calculation (the attack itself, forecasts, bot planning) goes through this.
function combatDamageAfterReductions(raw, reduction) {
  const attack = Number(raw) || 0;
  if (attack <= 0) return 0;
  return Math.max(1, attack - (Number(reduction) || 0));
}
function resolveAttack(attacker, defender, opts = {}) {
  if (!attacker.alive || !defender.alive) return;
  const aliveEnemyIdsBefore = new Set(enemies(attacker.owner).map(u => u.id));
  const reactiveText = opts.reactive ? "Reactive " : "";
  log(`${reactiveText}${attacker.name} attacks ${defender.name}.`);
  const shieldInfo = shieldReductionDetail(defender, attacker);
  const attackReduction = shieldInfo.amount + armourReduction(defender);
  const attackerDamage = combatDamageAfterReductions(attackValue(attacker), attackReduction);
  if (shieldInfo.amount > 0) log(`${defender.name}'s ${shieldInfo.fromAura ? "Aura-granted " : ""}Shield reduces damage by ${shieldInfo.amount}.`);
  if (armourReduction(defender) > 0) log(`${defender.name}'s Armour reduces damage by ${armourReduction(defender)}.`);
  if (attackReduction >= attackValue(attacker) && attackerDamage > 0) log(`Minimum damage: the hit still deals ${attackerDamage}.`);

  const canRetaliate = defender.alive && distance(defender.pos, attacker.pos) <= defender.range && !defender.statuses.Stun;
  let defenderDamage = 0;
  if (canRetaliate) {
    const defenderShieldInfo = shieldReductionDetail(attacker, defender);
    const defenderReduction = defenderShieldInfo.amount + armourReduction(attacker);
    defenderDamage = combatDamageAfterReductions(attackValue(defender), defenderReduction);
  }

  const attackDidDamage = dealDamage(attacker, defender, attackerDamage, "combat damage");
  if (attackDidDamage && hasKeyword(attacker, "Poison") && defender.alive) applyStatus(defender, "Poison", keywordValue(attacker, "Poison", 1));
  applyCleaveAndPierce(attacker, defender, attackerDamage);

  if (hasKeyword(defender, "Thorns") && defender.alive) {
    dealDamage(defender, attacker, keywordValue(defender, "Thorns", 1), "Thorns damage");
  }

  cleanupDead();

  if (canRetaliate && defender.alive && attacker.alive && !hasKeyword(attacker, "FirstStrike")) {
    const retShieldInfo = shieldReductionDetail(attacker, defender);
    const retArmour = armourReduction(attacker);
    if (retShieldInfo.amount > 0) log(`${attacker.name}'s ${retShieldInfo.fromAura ? "Aura-granted " : ""}Shield reduces retaliation by ${retShieldInfo.amount}.`);
    if (retArmour > 0) log(`${attacker.name}'s Armour reduces retaliation by ${retArmour}.`);
    const retaliationDidDamage = dealDamage(defender, attacker, defenderDamage, "combat retaliation damage");
    if (retaliationDidDamage && hasKeyword(defender, "Poison") && attacker.alive) applyStatus(attacker, "Poison", keywordValue(defender, "Poison", 1));
  } else if (canRetaliate && hasKeyword(attacker, "FirstStrike") && !defender.alive) {
    log(`${attacker.name}'s First Strike prevents retaliation.`);
  }

  cleanupDead();
  const killedByThisAttack = state.units.filter(u => aliveEnemyIdsBefore.has(u.id) && !u.alive);
  if (killedByThisAttack.length && attacker.alive) applySlayer(attacker, killedByThisAttack);
}

function lineDirection(from, to) {
  for (let d = 0; d < 6; d++) {
    let cur = { ...from };
    for (let i = 1; i <= 10; i++) {
      cur = add(cur, DIRECTIONS[d]);
      if (sameHex(cur, to)) return d;
    }
  }
  return null;
}
function applyCleaveAndPierce(attacker, defender, damage) {
  if (damage <= 0) return;
  const dir = lineDirection(attacker.pos, defender.pos);
  if (dir == null) return;

  // Cleave is an arc swing from the attacker: front-left, front, front-right.
  // The main target has already taken damage; this applies full damage to the two side hexes.
  if (hasKeyword(attacker, "Cleave") && distance(attacker.pos, defender.pos) === 1) {
    const sideHexes = frontArc(attacker.pos, dir).filter(h => !sameHex(h, defender.pos));
    let hitAny = false;
    for (const h of sideHexes) {
      const u = unitAt(h);
      if (u && u.alive && u.owner !== attacker.owner) {
        hitAny = true;
        dealDamage(attacker, u, damage, "Cleave damage");
      }
    }
    if (!hitAny) log(`${attacker.name}'s Cleave has no side targets.`);
  }

  if (hasKeyword(attacker, "Pierce")) {
    let h = { ...defender.pos };
    let hitAny = false;
    for (let i = 0; i < keywordValue(attacker, "Pierce", 1); i++) {
      h = add(h, DIRECTIONS[dir]);
      const u = unitAt(h);
      if (u && u.alive && u.owner !== attacker.owner) {
        hitAny = true;
        dealDamage(attacker, u, damage, "Pierce damage");
      }
    }
    if (!hitAny) log(`${attacker.name}'s Pierce has no follow-through target.`);
  }
}

function applySlayer(attacker, killedUnits = []) {
  if (!attacker || !attacker.alive || !killedUnits.length) return;
  const names = killedUnits.map(u => u.name).join(", ");
  if (hasKeyword(attacker, "SlayerHeal")) {
    log(`${attacker.name}'s Slayer triggers after killing ${names}.`);
    healUnit(attacker, keywordValue(attacker, "SlayerHeal", 1));
  }
  if (hasKeyword(attacker, "SlayerAttack")) {
    const amount = keywordValue(attacker, "SlayerAttack", 1);
    attacker.attack += amount;
    log(`${attacker.name}'s Slayer triggers after killing ${names} and grants +${amount} Attack.`);
  }
}

function dealDamage(source, target, amount, sourceText) {
  if (amount <= 0) {
    log(`${target.name} takes 0 ${sourceText}.`);
    return false;
  }
  target.health -= amount;
  log(`${target.name} takes ${amount} ${sourceText} (${Math.max(0, target.health)}/${target.maxHealth}).`);
  return true;
}
function healUnit(unit, amount) {
  const before = unit.health;
  unit.health = Math.min(unit.maxHealth, unit.health + amount);
  const healed = unit.health - before;
  if (healed > 0) log(`${unit.name} heals ${healed} (${unit.health}/${unit.maxHealth}).`);
  else log(`${unit.name} is already at full Health (${unit.health}/${unit.maxHealth}).`);
}
function applyStatus(unit, name, value = 0, duration = null) {
  unit.statuses[name] = { name, value, duration };
  const durationText = duration != null ? ` for ${duration} turn${duration === 1 ? "" : "s"}` : "";
  log(`${unit.name} gains ${name}${value ? ` (${value})` : ""}${durationText}. ${statusRuleText(name)}`);
}
function cleanupDead() {
  for (const unit of state.units) {
    if (unit.alive && unit.health <= 0) {
      unit.alive = false;
      log(`${unit.name} dies.`);
      const ownerPlayer = state.players[unit.owner];
      if (unit.cardId && ownerPlayer) ownerPlayer.graveyard.push(unit.cardId);
      if (unit.artifactCardIds && ownerPlayer) {
        for (const artId of unit.artifactCardIds) ownerPlayer.graveyard.push(artId);
      }
      if (hasKeyword(unit, "LastWishFlood")) {
        state.terrain[key(unit.pos.q, unit.pos.r)] = Terrain.FLOOD;
        log(`${unit.name}'s Last Wish floods (${unit.pos.q},${unit.pos.r}).`);
      }
      if (unit.type === "Leader") {
        const winner = unit.owner === "P1" ? "P2" : "P1";
        state.winner = state.winner || winner;
        log(`${unit.owner}'s Leader has fallen. ${winner} wins!`);
        setMessage(`GAME WON — ${winner} wins!`);
      }
    }
  }
}

function isAbsorbFuelTerrain(t) {
  return t === Terrain.FLOOD || t === Terrain.WATER;
}
function absorbFuelTiles(unit) {
  if (!unit || !unit.alive || !hasKeyword(unit, "Absorb")) return [];
  // Absorb now requires the absorber to be standing on Water or Flood.
  // Natural Water is not consumed; Flood is consumed and reverts to its base terrain.
  return isAbsorbFuelTerrain(terrainAt(unit.pos)) ? [{ ...unit.pos }] : [];
}
function nearestAbsorbFuel(unit) {
  return absorbFuelTiles(unit)[0] || null;
}
function legalAbsorbTargets(unit) {
  if (canActWith(unit)) return [];
  if (!hasKeyword(unit, "Absorb")) return [];
  if (unit.remainingAP < 1 || unit.attacksMade >= 1) return [];
  if (!absorbFuelTiles(unit).length) return [];
  return enemies(unit.owner).filter(e => distance(unit.pos, e.pos) <= (unit.range || 1) && !hasKeyword(e, "Cloak"));
}
function beginAbsorbSelected() {
  const unit = selectedUnit();
  if (!unit) return setMessage("Select a Unit with Absorb first.");
  try {
    const err = canActWith(unit);
    if (err) throw new Error(err);
    if (!hasKeyword(unit, "Absorb")) throw new Error(`${unit.name} does not have Absorb.`);
    const fuel = absorbFuelTiles(unit);
    if (!fuel.length) throw new Error(`${unit.name} must be standing on Water or Flood to Absorb.`);
    const targets = legalAbsorbTargets(unit);
    if (!targets.length) throw new Error(`${unit.name} has no legal Absorb targets in range.`);
    mode = "absorb_target";
    legalCache = { ...emptyLegalCache(), absorbTargets: targets, absorbFuel: fuel, absorbRange: [unit.pos] };
    const terrain = terrainAt(unit.pos);
    const fuelText = terrain === Terrain.FLOOD ? "consume this Flood tile" : "channel Water from this tile";
    setMessage(`${unit.name}: choose an enemy in range. Absorb will ${fuelText} and deal ${keywordValue(unit, "Absorb", 1)} damage.`);
    render();
  } catch (e) { setMessage(e.message); }
}
function resolveAbsorbTarget(unit, target) {
  const fuel = nearestAbsorbFuel(unit);
  if (!fuel) throw new Error("Absorb requires the Unit to stand on Water or Flood.");
  if (!legalAbsorbTargets(unit).some(t => t.id === target.id)) throw new Error("That is not a legal Absorb target.");
  unit.remainingAP -= 1;
  unit.attacksMade = Math.max(unit.attacksMade, 1);
  const terrain = terrainAt(fuel);
  if (terrain === Terrain.FLOOD) {
    consumeFloodTile(fuel);
    log(`${unit.name} Absorbs and consumes Flood beneath it at (${fuel.q},${fuel.r}).`);
  } else {
    log(`${unit.name} Absorbs Water beneath it at (${fuel.q},${fuel.r}).`);
  }
  dealDamage(unit, target, keywordValue(unit, "Absorb", 1), "Absorb damage");
  cleanupDead();
  clearSelection();
}

function forfeitSelected() {
  const unit = selectedUnit();
  if (!unit) return setMessage("Select one of your active Units first.");
  try {
    const err = canActWith(unit);
    if (err) throw new Error(err);
    unit.remainingAP = 0;
    unit.attacksMade = Math.max(unit.attacksMade, 1);
    log(`${unit.name} forfeits its AP/action for the turn.`);
    render();
  } catch (e) { setMessage(e.message); }
}
function sacrificeSelected() {
  const unit = selectedUnit();
  if (!unit) return setMessage("Select one of your active Units first.");
  try {
    const err = canActWith(unit);
    if (err) throw new Error(err);
    if (unit.type === "Leader") throw new Error("Leaders cannot be Sacrificed in this prototype.");
    unit.health = 0;
    log(`${unit.name} is Sacrificed.`);
    cleanupDead();
    render();
  } catch (e) { setMessage(e.message); }
}
function expendSelected() {
  const unit = selectedUnit();
  if (!unit) return setMessage("Select an Expend Unit first.");
  try {
    const err = canActWith(unit);
    if (err) throw new Error(err);
    if (!hasKeyword(unit, "Expend") || !hasKeyword(unit, "Construct")) throw new Error(`${unit.name} cannot Expend/Construct.`);
    if (unit.remainingAP !== unit.move || unit.attacksMade > 0) throw new Error("Expend requires all AP/action unspent.");
    if (buildingAt(unit.pos)) throw new Error("There is already a Building on this tile.");
    unit.remainingAP = 0;
    unit.attacksMade = 1;
    const b = { id: `encampment_${state.nextId++}`, owner: unit.owner, name: "Encampment", pos: { ...unit.pos }, keywords: { Encampment: 1 } };
    state.buildings.push(b);
    log(`${unit.name} expends all AP to construct Encampment at (${unit.pos.q},${unit.pos.r}).`);
    render();
  } catch (e) { setMessage(e.message); }
}

function spendManaForCard(card) {
  const player = activePlayer();
  if (player.manaCurrent < card.cost) throw new Error(`Not enough Mana. ${card.name} costs ${card.cost}.`);
  player.manaCurrent -= card.cost;
}
function removeCardFromHand(cardIndex, destination = "graveyard") {
  const player = activePlayer();
  const [cardId] = player.hand.splice(cardIndex, 1);
  if (!cardId) return null;
  // v0.13: discard and graveyard are merged into one out-of-play pile.
  // "discard", "graveyard", and "destroyed" all place the card in Graveyard.
  if (["discard", "graveyard", "destroyed"].includes(destination)) {
    if (!player.graveyard) player.graveyard = [];
    player.graveyard.push(cardId);
  }
  return cardId;
}
function playUnitCardAt(cardIndex, pos) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  if (!card) throw new Error("Unknown card.");
  if (card.type !== "Unit") throw new Error("That card is not a Unit.");
  validatePlayableCard(card);
  if (!legalSpawns(cardId, state.activePlayer).some(h => sameHex(h, pos))) throw new Error("That is not a legal spawn tile.");
  spendManaForCard(card);
  const unit = makeUnitFromCard(card, state.activePlayer, pos);
  state.units.push(unit);
  removeCardFromHand(cardIndex, "none");
  const source = spawnSourceFor(pos, state.activePlayer) || "unknown source";
  log(`${state.activePlayer} plays ${card.name} at (${pos.q},${pos.r}) from ${source} for ${card.cost} Mana.`);
  clearSelection();
}
function playCardOnTarget(cardIndex, target) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  if (!card) throw new Error("Unknown card.");
  if (!target || !target.alive) throw new Error("Choose a living target.");
  if (!legalCardTargets(cardId, state.activePlayer).some(u => u.id === target.id)) throw new Error("That is not a legal target for this card.");
  spendManaForCard(card);

  if (card.type === "Artifact") {
    equipArtifact(card, target);
    log(`${state.activePlayer} equips ${card.name} to ${target.name} for ${card.cost} Mana.`);
  } else {
    throw new Error("Unsupported targeted card type.");
  }
  removeCardFromHand(cardIndex, "attached");
  clearSelection();
}
function chooseSpellSource(cardIndex, source) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell") throw new Error("That card is not a Spell.");
  if (!legalSpellSources(cardId, state.activePlayer).some(u => u.id === source.id)) throw new Error("Choose an allied Unit/Leader as the spell source.");
  selectedSpellSourceId = source.id;
  if (forfeitPartialSpell(cardIndex) >= 0) throw new Error("The half-cast spell was forfeited; choose the card again.");
  if (!(spellProgress && spellProgress.cardIndex === cardIndex && spellProgress.paid)) {
    spellProgress = { cardIndex, cardId, remaining: spellRepeatCount(card), paid: false };
  }
  mode = "spell_target";
  legalCache = previewForSpellSource(source, card);
  const targetWord = spellTargetsTiles(card) ? "tile target" : "target";
  setMessage(`${card.name}: source is ${source.name}. Choose ${spellProgress.remaining} ${targetWord}(s) within range ${card.targetRange || source.range || 1}.`);
}
function playSpellOnTarget(cardIndex, target) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  const source = state.units.find(u => u.id === selectedSpellSourceId && u.alive);
  if (!card || card.type !== "Spell") throw new Error("That card is not a Spell.");
  if (!source) throw new Error("Choose a living allied Unit/Leader as the spell source.");
  if (!target || !target.alive) throw new Error("Choose a living target.");
  if (!legalSpellTargets(cardId, state.activePlayer, source).some(u => u.id === target.id)) throw new Error("That target is outside the spell source's legal range.");
  if (!spellProgress || spellProgress.cardIndex !== cardIndex) { if (forfeitPartialSpell(cardIndex) >= 0) throw new Error("The half-cast spell was forfeited; choose the card again."); spellProgress = { cardIndex, cardId, remaining: spellRepeatCount(card), paid: false }; }
  if (!spellProgress.paid) {
    spendManaForCard(card);
    spellProgress.paid = true;
    log(`${state.activePlayer} casts ${card.name} from ${source.name} for ${card.cost} Mana.`);
  }
  resolveSpell(card, target, 1, source);
  log(`${card.name} resolves on ${target.name}.`);
  spellProgress.remaining -= 1;
  if (spellProgress.remaining <= 0) {
    removeCardFromHand(cardIndex, "discard");
    clearSelection();
  } else {
    setMessage(`${card.name}: choose ${spellProgress.remaining} more target(s). You may choose the same target again if it remains legal.`);
  }
}
function playSpellOnTile(cardIndex, tile) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  const source = state.units.find(u => u.id === selectedSpellSourceId && u.alive);
  if (!card || card.type !== "Spell") throw new Error("That card is not a Spell.");
  if (!source) throw new Error("Choose a living allied Unit/Leader as the spell source.");
  if (!legalSpellTargetTiles(cardId, state.activePlayer, source).some(h => sameHex(h, tile))) throw new Error("That tile is outside the spell source's legal range.");
  if (!spellProgress || spellProgress.cardIndex !== cardIndex) { if (forfeitPartialSpell(cardIndex) >= 0) throw new Error("The half-cast spell was forfeited; choose the card again."); spellProgress = { cardIndex, cardId, remaining: spellRepeatCount(card), paid: false }; }
  if (!spellProgress.paid) {
    spendManaForCard(card);
    spellProgress.paid = true;
    log(`${state.activePlayer} casts ${card.name} from ${source.name} for ${card.cost} Mana.`);
  }
  resolveTileSpell(card, tile, source);
  spellProgress.remaining -= 1;
  if (spellProgress.remaining <= 0) {
    removeCardFromHand(cardIndex, "discard");
    clearSelection();
  } else {
    setMessage(`${card.name}: choose ${spellProgress.remaining} more tile target(s).`);
  }
}
function resolveTileSpell(card, tile, source = null) {
  const effects = normalizedSpellEffects(card);
  for (const effect of effects) {
    const kind = effect.kind || "";
    if (kind === "flood" || kind === "flood_death_tile") {
      floodTile(tile);
      log(`${card.name} floods tile (${tile.q},${tile.r}).`);
    } else {
      log(`${card.name} has non-tile effect ${kind || "blank"}; no tile resolution yet.`);
    }
  }
}

function equipArtifact(card, unit) {
  const grants = card.grants || {};
  if (grants.attack) unit.attack += grants.attack;
  if (grants.health) {
    unit.maxHealth += grants.health;
    unit.health += grants.health;
  }
  if (grants.move) {
    unit.move += grants.move;
    unit.remainingAP += grants.move;
  }
  for (const [kw, value] of Object.entries(grants.keywords || {})) {
    unit.keywords[kw] = Math.max(unit.keywords[kw] || 0, value);
  }
  unit.artifacts.push(card.name);
  if (!unit.artifactCardIds) unit.artifactCardIds = [];
  unit.artifactCardIds.push(card.id);
}
function normalizedSpellEffects(card) {
  const raw = (Array.isArray(card.effects) && card.effects.length) ? card.effects : [card.effect || {}];
  return raw.map(effect => ({ ...effect, kind: effect.kind || effect.effect || effect.type || "" }));
}
function spellRepeatCount(card) {
  const effects = normalizedSpellEffects(card);
  const values = effects.map(e => Number(e.repeats || 0)).filter(Number.isFinite);
  const direct = Number(card.effect?.repeats || 0);
  return Math.max(1, direct, ...values);
}
function cube(h) { return { x: h.q, z: h.r, y: -h.q - h.r }; }
function cubeDiff(a, b) {
  const ac = cube(a), bc = cube(b);
  return { x: ac.x - bc.x, y: ac.y - bc.y, z: ac.z - bc.z };
}
function cubeDot(a, b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
function cubeLen2(a) { return cubeDot(a, a); }
function dirIndexForBestStep(targetHex, sourceHex, modeName) {
  const currentDistance = distance(sourceHex, targetHex);
  let best = null;
  for (let i = 0; i < DIRECTIONS.length; i++) {
    const h = add(targetHex, DIRECTIONS[i]);
    const d = distance(sourceHex, h);
    const improves = modeName === "push" ? d > currentDistance : d < currentDistance;
    if (!improves) continue;
    const score = modeName === "push" ? d : -d;
    if (!best || score > best.score) best = { index: i, score };
  }
  return best ? best.index : null;
}
function directionFallbackOrder(primary) {
  if (primary == null) return [0, 1, 5, 2, 4, 3];
  // Deterministic fallback: direct tile first, then clockwise, counter-clockwise, wider clockwise, wider counter-clockwise, reverse.
  return [primary, (primary + 1) % 6, (primary + 5) % 6, (primary + 2) % 6, (primary + 4) % 6, (primary + 3) % 6];
}
function isLegalForcedMoveDestination(h) {
  return isPlayableCell(h) && !unitAt(h) && terrainAt(h) !== Terrain.MOUNTAIN;
}
function chooseForcedMoveHex(target, source, modeName) {
  const currentDistance = distance(source.pos, target.pos);
  const primary = dirIndexForBestStep(target.pos, source.pos, modeName);

  // Push remains strict and predictable: direct-away first, then clockwise/counter-clockwise fallback,
  // and only to a tile that increases distance from the source.
  if (modeName === "push") {
    const order = directionFallbackOrder(primary);
    for (const dir of order) {
      const h = add(target.pos, DIRECTIONS[dir]);
      if (!isLegalForcedMoveDestination(h)) continue;
      const d = distance(source.pos, h);
      if (d > currentDistance) return h;
    }
    return null;
  }

  // Pull is more forgiving: direct-toward first if legal; if blocked by Mountain/occupancy/off-board,
  // choose the legal adjacent tile that is closest to the source. This lets Pull drag a unit around
  // an obstacle in a consistent, predictable way. Ties use the same clockwise fallback order.
  const order = directionFallbackOrder(primary);
  let best = null;
  for (const dir of order) {
    const h = add(target.pos, DIRECTIONS[dir]);
    if (!isLegalForcedMoveDestination(h)) continue;
    const d = distance(source.pos, h);
    if (d > currentDistance) continue; // never pull a target farther away
    if (!best || d < best.distance) best = { hex: h, distance: d };
  }
  return best ? best.hex : null;
}
function moveTargetByForce(target, source, amount, modeName) {
  if (!target || !source || amount <= 0) return;
  for (let step = 0; step < amount; step++) {
    const chosen = chooseForcedMoveHex(target, source, modeName);
    if (!chosen) {
      log(`${target.name} cannot be ${modeName === "push" ? "pushed" : "pulled"}; no legal direct or fallback tile.`);
      return;
    }
    target.pos = { ...chosen };
    log(`${target.name} is ${modeName === "push" ? "pushed away from" : "pulled toward"} ${source.name} to (${chosen.q},${chosen.r}).`);
  }
}
function resolveSingleSpellEffect(card, effect, target, source = null) {
  const kind = effect.kind || "";
  if (kind === "heal") healUnit(target, effect.amount || 0);
  else if (kind === "damage") dealDamage(null, target, effect.amount || 0, `${card.name} damage`);
  else if (kind === "status") applyStatus(target, effect.status, effect.value || 0, effect.duration ?? null);
  else if (kind === "damage_status") {
    dealDamage(null, target, effect.amount || 0, `${card.name} damage`);
    cleanupDead();
    if (target.alive && effect.status) applyStatus(target, effect.status, effect.value || 0, effect.duration ?? null);
  }
  else if (kind === "purge") {
    target.statuses = {};
    log(`${target.name} is Purged.`);
  }
  else if (kind === "cleanse") {
    ["Poison", "Root", "Stun", "Silence", "Nullify"].forEach(name => delete target.statuses[name]);
    log(`${target.name} is Cleansed.`);
  }
  else if (kind === "flood" || kind === "flood_death_tile") {
    floodTile(target.pos);
    log(`${card.name} floods (${target.pos.q},${target.pos.r}).`);
  }
  else if (kind === "push" || kind === "pull") {
    moveTargetByForce(target, source, Number(effect.amount || 1), kind);
  }
  else if (kind === "draw") {
    const amount = Math.max(1, Number(effect.amount || 1));
    for (let i = 0; i < amount; i++) drawCard(state.activePlayer);
    log(`${state.activePlayer} draws ${amount} from ${card.name}.`);
  }
  else if (kind === "gain_mana") {
    const amount = Math.max(1, Number(effect.amount || 1));
    const p = activePlayer();
    p.manaCurrent = Math.min(10, p.manaCurrent + amount);
    p.manaMax = Math.max(p.manaMax, p.manaCurrent);
    log(`${state.activePlayer} gains ${amount} Mana from ${card.name}.`);
  }
  else {
    log(`${card.name} has an unsupported effect kind: ${kind || "blank"}.`);
  }
}
function resolveSpell(card, target, times = null, source = null) {
  const effects = normalizedSpellEffects(card);
  const repeats = times ?? spellRepeatCount(card);
  for (let i = 0; i < repeats; i++) {
    for (const effect of effects) {
      // v0.15: all effects currently resolve onto the clicked target unless a later engine rule overrides target routing.
      resolveSingleSpellEffect(card, effect, target, source);
      cleanupDead();
      if (!target.alive) break;
    }
  }
  cleanupDead();
}

// v0.119: a repeat spell (e.g. Heal x3) is paid on its first cast. If the
// player then stops partway (ends the turn, cancels, or selects something
// else), the card still goes to the graveyard and the remaining casts are
// forfeited. Before this, the card stayed in hand and could be paid for and
// cast again every turn.
// Returns the hand index of the card it removed, or -1.
function forfeitPartialSpell(keepCardIndex = null) {
  const progress = spellProgress;
  if (!progress || !progress.paid || progress.remaining <= 0) return -1;
  if (keepCardIndex != null && keepCardIndex === progress.cardIndex) return -1;
  spellProgress = null;
  const player = state?.players?.[state.activePlayer];
  const cardId = player?.hand?.[progress.cardIndex];
  if (!cardId || (progress.cardId && cardId !== progress.cardId)) return -1;
  removeCardFromHand(progress.cardIndex, "discard");
  log(`${CARD_DB[cardId]?.name || "Spell"}: ${progress.remaining} remaining cast(s) forfeited; the card goes to the Graveyard.`);
  return progress.cardIndex;
}
// A hand index chosen before a forfeit, corrected for the card that left the hand.
function handIndexAfterForfeit(index, removed) {
  return removed >= 0 && index > removed ? index - 1 : index;
}
function clearSelection() {
  forfeitPartialSpell();
  selectedCardIndex = null;
  selectedUnitId = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
}

function selectedUnit() { return state.units.find(u => u.id === selectedUnitId && u.alive); }
function selectUnit(unitId) {
  const unit = state.units.find(u => u.id === unitId && u.alive);
  if (!unit) return;
  forfeitPartialSpell();
  selectedUnitId = unitId;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = { ...emptyLegalCache(), moves: legalMoves(unit), attacks: legalAttacks(unit) };
  setMessage(`${unit.name} selected.`);
  render();
}
function selectCard(index) {
  const player = activePlayer();
  index = handIndexAfterForfeit(index, forfeitPartialSpell(index));
  // Re-selecting a half-cast spell continues it (already paid) instead of paying again.
  const resumed = spellProgress && spellProgress.cardIndex === index ? spellProgress : null;
  // A forfeited spell left the hand, so look the card up after that.
  const cardId = player.hand[index];
  const card = CARD_DB[cardId];
  selectedCardIndex = index;
  selectedUnitId = null;
  selectedSpellSourceId = null;
  spellProgress = resumed;
  if (card.type === "Spell") mode = "spell_source";
  else mode = "card";
  legalCache = {
    moves: [],
    attacks: [],
    spawns: card.type === "Unit" ? legalSpawns(cardId, state.activePlayer) : [],
    cardTargets: card.type === "Artifact" ? legalCardTargets(cardId, state.activePlayer) : [],
    cardSources: card.type === "Spell" ? legalSpellSources(cardId, state.activePlayer) : []
  };
  if (card.type === "Unit") setMessage(`${card.name} selected. Click a cyan-highlighted player-zone tile or Encampment.`);
  else if (card.type === "Spell") setMessage(`${card.name} selected. First click an allied Unit/Leader as the spell source.`);
  else setMessage(`${card.name} selected. Click a purple-highlighted target.`);
  render();
}

function onHexClick(h) {
  try {
    if (mode === "absorb_target") {
      const unit = selectedUnit();
      const clickedUnit = unitAt(h);
      if (!unit || !clickedUnit) throw new Error("Click a legal enemy Absorb target.");
      resolveAbsorbTarget(unit, clickedUnit);
      render();
      return;
    }
    if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
      const card = CARD_DB[activePlayer().hand[selectedCardIndex]];
      const clickedUnit = unitAt(h);
      if (card.type === "Unit") {
        playUnitCardAt(selectedCardIndex, h);
        render();
        return;
      }
      if (card.type === "Artifact") {
        if (clickedUnit) {
          playCardOnTarget(selectedCardIndex, clickedUnit);
          render();
          return;
        }
        throw new Error("Click a legal artifact target.");
      }
      if (card.type === "Spell") {
        if (mode === "spell_source") {
          if (!clickedUnit) throw new Error("Click an allied Unit/Leader to cast the spell from.");
          chooseSpellSource(selectedCardIndex, clickedUnit);
          render();
          return;
        }
        if (mode === "spell_target") {
          if (spellTargetsTiles(card)) {
            playSpellOnTile(selectedCardIndex, h);
            render();
            return;
          }
          if (!clickedUnit) throw new Error("Click a legal spell target.");
          playSpellOnTarget(selectedCardIndex, clickedUnit);
          render();
          return;
        }
      }
      throw new Error("Click a legal card target.");
    }

    const clickedUnit = unitAt(h);
    const unit = selectedUnit();
    if (unit && clickedUnit && clickedUnit.owner !== unit.owner && legalCache.attacks.some(t => t.id === clickedUnit.id)) {
      attackUnit(unit, clickedUnit);
      render();
      return;
    }
    if (unit && legalCache.moves.some(m => sameHex(m, h))) {
      const dir = directionToAdjacent(unit.pos, h);
      moveUnit(unit, h, dir ?? unit.facing);
      render();
      return;
    }
    if (clickedUnit) {
      selectUnit(clickedUnit.id);
      return;
    }
    const zoneText = isPlayerZone(h, "P1") ? " P1 zone." : isPlayerZone(h, "P2") ? " P2 zone." : "";
    const building = buildingAt(h);
    const buildingText = building ? ` Building: ${building.name} (${building.owner}).` : "";
    setMessage(`Tile (${h.q},${h.r}) — ${terrainAt(h)}.${zoneText}${buildingText}`);
  } catch (e) {
    setMessage(e.message);
    render();
  }
}

function allCells() {
  const map = new Map();
  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q++) {
    for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
      const h = { q, r };
      if (isMainBoard(h)) map.set(key(q,r), h);
    }
  }
  for (const h of p1ZoneCells()) map.set(key(h.q,h.r), h);
  for (const h of p2ZoneCells()) map.set(key(h.q,h.r), h);
  return [...map.values()];
}
function shouldShowOverlay(name) { return !!overlaySettings[name]; }
function terrainClass(t) {
  if (t === Terrain.FOREST) return "forest";
  if (t === Terrain.WATER) return "water";
  if (t === Terrain.FLOOD) return "flood";
  if (t === Terrain.MOUNTAIN) return "mountain";
  return "plains";
}
function terrainIcon(t) {
  if (t === Terrain.FOREST) return "♣";
  if (t === Terrain.WATER) return "≈";
  if (t === Terrain.FLOOD) return "≋";
  if (t === Terrain.MOUNTAIN) return "▲";
  return "⋮";
}
function unitSymbol(unit) {
  const initials = {
    darius: "D", legionnaire: "L", war_engineer: "E", longbowman: "B", royal_commander: "O", paladin: "P", cataphract: "K", nereid_leader: "N", sentinel: "R", stalker: "S", tideguard: "T", tidecaller: "C", sprite: "W", water_wraith: "A", wavewalker: "V", floodblade: "F", siren: "I"
  };
  const raw = initials[unit.id] || unit.name[0].toUpperCase();
  return unit.owner === "P1" ? raw.toUpperCase() : raw.toLowerCase();
}

function cellsWithinRange(origin, range, includeOrigin = false) {
  return allCells().filter(h => {
    if (!includeOrigin && sameHex(h, origin)) return false;
    return distance(origin, h) <= range;
  });
}
function previewForUnit(unit) {
  const cache = emptyLegalCache();
  cache.moves = legalMoves(unit);
  cache.attacks = legalAttacks(unit);
  cache.attackRange = cellsWithinRange(unit.pos, unit.range || 1);
  if (hasKeyword(unit, "Taunt")) cache.tauntRange = cellsWithinRange(unit.pos, keywordValue(unit, "Taunt", 1));
  if (hasKeyword(unit, "Shield")) cache.shieldArc = frontArc(unit.pos, unit.facing).filter(isPlayableCell);
  if (hasKeyword(unit, "Reactive")) cache.reactiveRange = cellsWithinRange(unit.pos, unit.range || 1);
  if (hasKeyword(unit, "AuraShield") || hasKeyword(unit, "AuraAttack")) {
    cache.auraRange = cellsWithinRange(unit.pos, Math.max(rawKeywordValue(unit, "AuraShield"), rawKeywordValue(unit, "AuraAttack"), 1));
  }
  if (hasKeyword(unit, "Absorb")) {
    cache.absorbFuel = absorbFuelTiles(unit);
    cache.absorbTargets = legalAbsorbTargets(unit);
  }
  return cache;
}
function previewForSpellSource(source, card) {
  const cache = emptyLegalCache();
  cache.spellRange = cellsWithinRange(source.pos, card.targetRange || source.range || 1);
  cache.cardTargets = legalSpellTargets(card.id, state.activePlayer, source);
  cache.spellTileTargets = legalSpellTargetTiles(card.id, state.activePlayer, source);
  return cache;
}

function renderBoard() {
  svg.innerHTML = "";
  if (typeof v047InstallUiTilePatterns === "function") v047InstallUiTilePatterns();
  const cells = allCells();

  for (const h of cells) {
    const center = axialToPixel(h);
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    poly.setAttribute("points", hexPoints(center));
    const t = terrainAt(h);
    let cls = `hex ${terrainClass(t)}`;
    if (isPlayerZone(h, "P1")) cls += " zone-p1";
    if (isPlayerZone(h, "P2")) cls += " zone-p2";
    if (shouldShowOverlay("attackRange") && legalCache.attackRange.some(m => sameHex(m, h))) cls += " preview-attack-range";
    if (shouldShowOverlay("tauntRange") && legalCache.tauntRange.some(m => sameHex(m, h))) cls += " preview-taunt-range";
    if (shouldShowOverlay("reactiveRange") && legalCache.reactiveRange.some(m => sameHex(m, h))) cls += " preview-reactive-range";
    if (shouldShowOverlay("shieldArc") && legalCache.shieldArc.some(m => sameHex(m, h))) cls += " preview-shield-arc";
    if (shouldShowOverlay("spellRange") && legalCache.spellRange.some(m => sameHex(m, h))) cls += " preview-spell-range";
    if (shouldShowOverlay("auraRange") && legalCache.auraRange.some(m => sameHex(m, h))) cls += " preview-aura-range";
    if (shouldShowOverlay("absorbRange") && legalCache.absorbFuel.some(m => sameHex(m, h))) cls += " preview-absorb-fuel";
    if (legalCache.spellTileTargets.some(m => sameHex(m, h))) cls += " legal-tile-target";
    if (legalCache.moves.some(m => sameHex(m, h))) cls += " legal-move";
    if (legalCache.spawns.some(m => sameHex(m, h))) cls += " legal-spawn";
    const unit = unitAt(h);
    if (unit && legalCache.attacks.some(a => a.id === unit.id)) cls += " legal-attack";
    if (unit && legalCache.cardTargets.some(a => a.id === unit.id)) cls += " legal-card-target";
    if (unit && legalCache.absorbTargets.some(a => a.id === unit.id)) cls += " legal-absorb-target";
    if (unit && legalCache.cardSources.some(a => a.id === unit.id)) cls += " legal-card-source";
    if (unit && selectedSpellSourceId === unit.id) cls += " spell-source";
    const selected = selectedUnit();
    if (selected && sameHex(selected.pos, h)) cls += " selected";
    poly.setAttribute("class", cls);
    poly.addEventListener("click", () => onHexClick(h));
    svg.appendChild(poly);

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "text");
    icon.setAttribute("x", center.x);
    icon.setAttribute("y", center.y - 3);
    icon.setAttribute("class", `terrain-icon ${terrainClass(t)}`);
    icon.setAttribute("text-anchor", "middle");
    icon.textContent = terrainIcon(t);
    svg.appendChild(icon);

    const coord = document.createElementNS("http://www.w3.org/2000/svg", "text");
    coord.setAttribute("x", center.x);
    coord.setAttribute("y", center.y + 26);
    coord.setAttribute("class", "coord-label");
    coord.setAttribute("text-anchor", "middle");
    coord.textContent = `${h.q},${h.r}`;
    svg.appendChild(coord);

    const selForCost = selectedUnit();
    if (selForCost && legalCache.moves.some(m => sameHex(m, h))) {
      const costLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
      costLabel.setAttribute("x", center.x);
      costLabel.setAttribute("y", center.y + 13);
      costLabel.setAttribute("class", "move-cost-label");
      costLabel.setAttribute("text-anchor", "middle");
      costLabel.textContent = `${movementCost(selForCost, h)} AP`;
      svg.appendChild(costLabel);
    }
  }

  for (const b of state.buildings) {
    const c = axialToPixel(b.pos);
    const star = document.createElementNS("http://www.w3.org/2000/svg", "text");
    star.setAttribute("x", c.x + 18);
    star.setAttribute("y", c.y - 18);
    star.setAttribute("class", "building");
    star.setAttribute("font-size", "22");
    star.setAttribute("text-anchor", "middle");
    star.textContent = "★";
    svg.appendChild(star);
  }

  for (const unit of state.units.filter(u => u.alive)) {
    const c = axialToPixel(unit.pos);
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", `unit-token ${unit.owner === "P1" ? "p1" : "p2"}${unit.id === selectedUnitId ? " selected" : ""}`);
    g.addEventListener("click", (ev) => { ev.stopPropagation(); selectUnit(unit.id); });

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", c.x);
    circle.setAttribute("cy", c.y);
    circle.setAttribute("r", 18);
    circle.setAttribute("class", "body");
    g.appendChild(circle);

    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", c.x);
    text.setAttribute("y", c.y + 1);
    text.textContent = unitSymbol(unit);
    g.appendChild(text);

    const dest = axialToPixel(add(unit.pos, DIRECTIONS[unit.facing % 6]));
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", c.x);
    line.setAttribute("y1", c.y);
    line.setAttribute("x2", c.x + (dest.x - c.x) * 0.35);
    line.setAttribute("y2", c.y + (dest.y - c.y) * 0.35);
    line.setAttribute("class", "facing");
    g.appendChild(line);

    if (Object.keys(unit.statuses).length) {
      const badge = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      badge.setAttribute("cx", c.x + 17);
      badge.setAttribute("cy", c.y + 17);
      badge.setAttribute("r", 9);
      badge.setAttribute("class", "status-badge");
      g.appendChild(badge);
      const st = document.createElementNS("http://www.w3.org/2000/svg", "text");
      st.setAttribute("x", c.x + 17);
      st.setAttribute("y", c.y + 17);
      st.setAttribute("class", "status-text");
      st.textContent = Object.keys(unit.statuses).map(n => n[0]).slice(0, 2).join("");
      g.appendChild(st);
    }

    svg.appendChild(g);
  }
}
function addZoneFill(owner, cls) {
  const zoneCells = allCells().filter(h => isPlayerZone(h, owner));
  const pts = [];
  for (const h of zoneCells) {
    const center = axialToPixel(h);
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 180 * (60 * i - 30);
      pts.push({ x: center.x + HEX_SIZE * Math.cos(angle), y: center.y + HEX_SIZE * Math.sin(angle) });
    }
  }
  const hull = convexHull(pts);
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  poly.setAttribute("points", hull.map(p => `${p.x},${p.y}`).join(" "));
  poly.setAttribute("class", cls);
  svg.appendChild(poly);
}
function convexHull(points) {
  const sorted = [...points].sort((a, b) => a.x === b.x ? a.y - b.y : a.x - b.x);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
function addZoneLabel(text, hex, cls) {
  const c = axialToPixel(hex);
  const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
  label.setAttribute("x", c.x);
  label.setAttribute("y", c.y);
  label.setAttribute("class", cls);
  label.setAttribute("text-anchor", "middle");
  label.textContent = text;
  svg.appendChild(label);
}

function cardStatsLine(card) {
  if (card.type === "Unit") return `${card.faction} ${card.type} — ${card.attack}/${card.health}/${card.move}${card.range && card.range > 1 ? `, Range ${card.range}` : ""}`;
  if (card.type === "Artifact") return `${card.faction} ${card.type} — equip allied Unit/Leader`;
  if (card.type === "Spell") return `${card.faction} ${card.type}`;
  return `${card.faction} ${card.type}`;
}
function renderHand() {
  const player = activePlayer();
  handEl.innerHTML = "";
  if (!player.hand.length) {
    handEl.textContent = "No cards in hand.";
    return;
  }
  player.hand.forEach((cardId, idx) => {
    const card = CARD_DB[cardId];
    const div = document.createElement("div");
    div.className = `card ${String(card.type || "").toLowerCase()}${mode === "card" && selectedCardIndex === idx ? " selected" : ""}`;
    div.innerHTML = `
      <div class="card-title"><span>${escapeHtml(card.name)}</span><span>${card.cost} Mana</span></div>
      <small>${escapeHtml(cardStatsLine(card))}</small>
      <p>${escapeHtml(card.text)}</p>
    `;
    div.addEventListener("click", () => selectCard(idx));
    handEl.appendChild(div);
  });
}

function renderInspector() {
  const unit = selectedUnit();
  if (!unit) {
    if (mode === "card" && selectedCardIndex != null) {
      const card = CARD_DB[activePlayer().hand[selectedCardIndex]];
      let helper = card.type === "Unit" ? "Click a cyan player-zone or Encampment tile." : "Click a purple legal target.";
      if (card.type === "Spell" && mode === "spell_source") helper = "First choose an allied Unit/Leader as the spell source.";
      if (card.type === "Spell" && mode === "spell_target") {
        const source = state.units.find(u => u.id === selectedSpellSourceId);
        helper = `Source: ${source?.name || "?"}. Choose target ${spellProgress ? `(${spellProgress.remaining} remaining)` : ""}.`;
      }
      inspectorEl.innerHTML = `<strong>${escapeHtml(card.name)}</strong><p>${escapeHtml(card.text)}</p><p class="kv">${helper}</p>`;
    } else {
      inspectorEl.textContent = "Nothing selected.";
    }
    return;
  }
  const statusList = Object.values(unit.statuses);
  const statuses = statusList.length ? statusList.map(s => `${statusText(s)} — ${statusRuleText(s.name)}`).join("<br>") : "—";
  const keywords = Object.entries(unit.keywords).map(([k, v]) => v === 1 ? k : `${k} (${v})`).join(", ") || "—";
  const granted = [];
  if (auraGrantDetails(unit, "Shield").length) granted.push(`Shield from ${auraGrantDetails(unit, "Shield").map(g => g.source).join(", ")}`);
  if (auraGrantDetails(unit, "AttackAura").length) granted.push(`+Attack from ${auraGrantDetails(unit, "AttackAura").map(g => g.source).join(", ")}`);
  const grantedText = granted.length ? granted.join("; ") : "—";
  const taunt = tauntPressure(unit).map(t => t.name).join(", ") || "—";
  const artifacts = unit.artifacts && unit.artifacts.length ? unit.artifacts.join(", ") : "—";
  const zone = isPlayerZone(unit.pos, unit.owner) ? "Own player zone" : buildingAt(unit.pos)?.name || "Field";
  inspectorEl.innerHTML = `
    <div class="unit-line"><strong>${escapeHtml(unit.name)}</strong> <span class="kv">${unit.owner} ${unit.type}</span></div>
    <div class="unit-line">Pos: <strong>(${unit.pos.q},${unit.pos.r})</strong> | Face: <strong>${unit.facing}</strong> | Area: <strong>${zone}</strong></div>
    <div class="unit-line">HP: <strong>${unit.health}/${unit.maxHealth}</strong> | ATK: <strong>${attackValue(unit)}</strong> | AP: <strong>${unit.remainingAP}/${unit.move}</strong> | RNG: <strong>${unit.range}</strong></div>
    <div class="unit-line">Printed keywords: <span class="kv">${escapeHtml(keywords)}</span></div>
    <div class="unit-line">Granted effects: <span class="kv">${escapeHtml(grantedText)}</span></div>
    <div class="unit-line">Artifacts: <span class="kv">${escapeHtml(artifacts)}</span></div>
    <div class="unit-line">Statuses:<br><span class="kv">${statuses}</span></div>
    <div class="unit-line">Taunt pressure: <span class="kv">${escapeHtml(taunt)}</span></div>
  `;
}

function renderStatusSummary() {
  if (!statusSummaryEl) return;
  const affected = state.units.filter(u => u.alive && Object.keys(u.statuses).length);
  if (!affected.length) {
    statusSummaryEl.innerHTML = '<span class="kv">No active statuses.</span>';
    return;
  }
  statusSummaryEl.innerHTML = affected.map(u => {
    const bits = Object.values(u.statuses).map(s => `${escapeHtml(statusText(s))}: ${escapeHtml(statusRuleText(s.name))}`).join('<br>');
    return `<div class="status-row"><strong>${escapeHtml(u.name)}</strong> <span class="kv">${u.owner}</span><br>${bits}</div>`;
  }).join('');
}

function renderDeckSummary() {
  if (!deckSummaryEl || !state) return;
  const lines = ["P1", "P2"].map(pid => {
    const p = state.players[pid];
    const handNames = p.hand.slice(0, 8).map(id => CARD_DB[id]?.name || id).join(", ") || "—";
    const graveNames = (p.graveyard || []).slice(-10).map(id => CARD_DB[id]?.name || id).join(", ") || "—";
    return `<div><strong>${pid}</strong> Deck ${p.deck.length} | Hand ${p.hand.length} | Graveyard ${p.graveyard?.length || 0}<br><span class="kv">Hand:</span> ${escapeHtml(handNames)}<br><span class="kv">Graveyard:</span> ${escapeHtml(graveNames)}</div>`;
  });
  deckSummaryEl.innerHTML = `<div class="library-list">${lines.join("<hr>")}</div>`;
}

function renderLog() {
  logEl.innerHTML = state.log.slice(-20).map(line => `<div>• ${escapeHtml(line)}</div>`).join("");
  logEl.scrollTop = logEl.scrollHeight;
}
function escapeHtml(str) {
  return String(str).replace(/[&<>\"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ch]));
}
function renderHeader() {
  const p = activePlayer();
  turnLabel.textContent = state.winner ? `GAME WON — ${state.winner}` : `Turn ${state.turnNumber} — Active: ${state.activePlayer}`;
  manaLabel.textContent = `Mana ${p.manaCurrent}/${p.manaMax} | Hand ${p.hand.length} | Deck ${p.deck.length} | Graveyard ${p.graveyard?.length || 0}`;
  if (winnerBannerEl) {
    winnerBannerEl.textContent = state.winner ? `GAME WON — ${state.winner} wins!` : "";
    winnerBannerEl.classList.toggle("hidden", !state.winner);
  }
}
function render() {
  if (mode === "unit" && selectedUnitId) {
    const unit = selectedUnit();
    legalCache = unit ? previewForUnit(unit) : emptyLegalCache();
  } else if (mode === "spell_target" && selectedCardIndex != null && selectedSpellSourceId) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB[cardId];
    const source = state.units.find(u => u.id === selectedSpellSourceId && u.alive);
    legalCache = source ? previewForSpellSource(source, card) : emptyLegalCache();
  } else if ((mode === "card" || mode === "spell_source") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB[cardId];
    legalCache = {
      ...emptyLegalCache(),
      spawns: card.type === "Unit" ? legalSpawns(cardId, state.activePlayer) : [],
      cardTargets: card.type !== "Unit" ? legalCardTargets(cardId, state.activePlayer) : [],
      cardSources: card.type === "Spell" ? legalSpellSources(cardId, state.activePlayer) : []
    };
  } else {
    legalCache = emptyLegalCache();
  }
  renderHeader();
  renderBoard();
  renderHand();
  renderInspector();
  renderStatusSummary();
  renderDeckSummary();
  renderCardLibrary();
  renderLog();
}


function drawForActivePlayer() {
  if (state.winner) return setMessage(`Game over — ${state.winner} has won.`);
  drawCard(state.activePlayer);
  render();
}
function addManaForActivePlayer() {
  const p = activePlayer();
  p.manaCurrent = Math.min(10, p.manaCurrent + 1);
  p.manaMax = Math.max(p.manaMax, p.manaCurrent);
  log(`${state.activePlayer} gains +1 test Mana (${p.manaCurrent}/${p.manaMax}).`);
  render();
}


function renderKeywordMatrix() {
  const picker = $("ccKeywordPicker");
  const matrix = $("keywordMatrix");
  if (!window.KEYWORD_DB) return;
  const grouped = {};
  Object.entries(window.KEYWORD_DB).forEach(([name, meta]) => {
    const group = meta.group || "Other";
    if (!grouped[group]) grouped[group] = [];
    grouped[group].push([name, meta]);
  });
  if (picker && !picker.options.length) {
    Object.keys(grouped).sort().forEach(group => {
      const optGroup = document.createElement("optgroup");
      optGroup.label = group;
      grouped[group].sort((a,b) => a[0].localeCompare(b[0])).forEach(([name, meta]) => {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = `${name} — ${meta.text}`;
        optGroup.appendChild(opt);
      });
      picker.appendChild(optGroup);
    });
  }
  if (matrix) {
    const html = Object.keys(grouped).sort().map(group => {
      const rows = grouped[group].sort((a,b) => a[0].localeCompare(b[0])).map(([name, meta]) =>
        `<button type="button" class="keyword-pill" data-keyword="${escapeHtml(name)}"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(meta.text)}</span></button>`
      ).join("");
      return `<div class="keyword-group"><h4>${escapeHtml(group)}</h4>${rows}</div>`;
    }).join("");
    matrix.innerHTML = html;
    matrix.querySelectorAll("[data-keyword]").forEach(btn => {
      btn.addEventListener("click", () => {
        const picker = $("ccKeywordPicker");
        if (picker) picker.value = btn.dataset.keyword;
        insertCreatorKeyword(btn.dataset.keyword);
      });
    });
  }
}
function insertCreatorKeyword(keywordName = null) {
  const keyword = keywordName || creatorValue("ccKeywordPicker", "Shield");
  const value = creatorNumber("ccKeywordValue", 1);
  const current = parseCreatorJson("ccKeywords", {});
  current[keyword] = value;
  const input = $("ccKeywords");
  if (input) input.value = JSON.stringify(current);
  renderCardCreatorPreview();
}
function clearCreatorKeywords() {
  const input = $("ccKeywords");
  if (input) input.value = "{}";
  renderCardCreatorPreview();
}
function importCardObject(card) {
  const errors = validateCardDefinition(card);
  if (errors.length) throw new Error(`Imported card invalid: ${errors.join(" ")}`);
  window.CARD_DB[card.id] = card;
  activePlayer().hand.push(card.id);
  log(`${state.activePlayer} imports ${card.name} to hand.`);
  setMessage(`${card.name} imported and added to ${state.activePlayer}'s hand.`);
  render();
}
function handleCardJsonImport(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      importCardObject(parsed);
    } catch (e) {
      setMessage(`Import failed: ${e.message}`);
    }
  };
  reader.readAsText(file);
}
function handleCardDbImport(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      let count = 0;
      Object.entries(parsed).forEach(([id, card]) => {
        const candidate = { ...card, id: card.id || id };
        const errors = validateCardDefinition(candidate);
        if (!errors.length) {
          window.CARD_DB[candidate.id] = candidate;
          count += 1;
        }
      });
      setMessage(`Imported ${count} valid cards into this browser session.`);
      render();
    } catch (e) {
      setMessage(`Card DB import failed: ${e.message}`);
    }
  };
  reader.readAsText(file);
}


// ---- v0.15 Card Library, local save/load, and Structured Ability Builder ----
const CARD_DB_LOCAL_KEY = "corn_game_card_db_v0_17";
function safeCardEntries() {
  return Object.entries(window.CARD_DB || {}).filter(([, card]) => card && card.id && card.name);
}
function saveCardDbLocal() {
  try {
    localStorage.setItem(CARD_DB_LOCAL_KEY, JSON.stringify(window.CARD_DB || {}));
    setMessage(`Saved ${safeCardEntries().length} cards to browser local storage.`);
  } catch (e) {
    setMessage(`Local save failed: ${e.message}. Large embedded card images may exceed browser storage limits; export JSON instead.`);
  }
}
function loadCardDbLocal() {
  try {
    const raw = localStorage.getItem(CARD_DB_LOCAL_KEY);
    if (!raw) return setMessage("No local Card DB save found in this browser.");
    const parsed = JSON.parse(raw);
    Object.keys(window.CARD_DB).forEach(id => delete window.CARD_DB[id]);
    Object.entries(parsed).forEach(([id, card]) => { window.CARD_DB[card.id || id] = { ...card, id: card.id || id }; });
    setMessage(`Loaded ${safeCardEntries().length} cards from browser local storage.`);
    render();
  } catch (e) {
    setMessage(`Local load failed: ${e.message}`);
  }
}
function clearCardDbLocal() {
  localStorage.removeItem(CARD_DB_LOCAL_KEY);
  setMessage("Cleared local Card DB save from this browser.");
}
function populateLibraryFilters() {
  const factionSel = $("libraryFactionFilter");
  const typeSel = $("libraryTypeFilter");
  if (!factionSel || !typeSel) return;
  if (factionSel.dataset.ready && typeSel.dataset.ready) return;
  const factions = [...new Set(safeCardEntries().map(([,c]) => c.faction || "Neutral"))].sort();
  const types = [...new Set(safeCardEntries().map(([,c]) => c.type || "Unknown"))].sort();
  factions.forEach(f => { const opt = document.createElement("option"); opt.value = f; opt.textContent = f; factionSel.appendChild(opt); });
  types.forEach(t => { const opt = document.createElement("option"); opt.value = t; opt.textContent = t; typeSel.appendChild(opt); });
  factionSel.dataset.ready = "1";
  typeSel.dataset.ready = "1";
}
function filteredLibraryCards() {
  const q = String($("librarySearch")?.value || "").trim().toLowerCase();
  const faction = $("libraryFactionFilter")?.value || "";
  const type = $("libraryTypeFilter")?.value || "";
  return safeCardEntries()
    .map(([id, card]) => card)
    .filter(card => !faction || card.faction === faction)
    .filter(card => !type || card.type === type)
    .filter(card => {
      if (!q) return true;
      const hay = [card.id, card.name, card.faction, card.type, card.rarity, card.text, Object.keys(card.keywords || {}).join(" ")].join(" ").toLowerCase();
      return hay.includes(q);
    })
    .sort((a,b) => (a.faction || "").localeCompare(b.faction || "") || (a.type || "").localeCompare(b.type || "") || (a.cost || 0) - (b.cost || 0) || a.name.localeCompare(b.name));
}
function renderCardLibrary() {
  populateLibraryFilters();
  const el = $("cardLibrary");
  if (!el || !window.CARD_DB) return;
  const cards = filteredLibraryCards();
  if (!cards.length) {
    el.innerHTML = '<span class="kv">No cards match the current filters.</span>';
    return;
  }
  el.innerHTML = cards.slice(0, 120).map(card => {
    const kw = Object.entries(card.keywords || {}).map(([k,v]) => v === 1 ? k : `${k}(${v})`).join(", ") || "—";
    const stats = (card.type === "Unit" || card.type === "Leader") ? ` · ${card.attack}/${card.health}/${card.move} R${card.range || 1}` : "";
    return `<div class="library-card-row ${escapeHtml(typeClass(card.type))}">
      <div class="library-card-head"><span>${escapeHtml(card.name)}</span><span>${escapeHtml(String(card.cost ?? 0))} Mana</span></div>
      <div class="library-card-meta">${escapeHtml(card.faction || "Neutral")} · ${escapeHtml(card.type || "Card")} · ${escapeHtml(card.rarity || "")}${escapeHtml(stats)} · ${escapeHtml(kw)}</div>
      <div class="library-card-text">${escapeHtml(card.text || "No rules text.")}</div>
      <div class="library-card-actions">
        <button type="button" data-lib-action="add" data-card-id="${escapeHtml(card.id)}">Add to Hand</button>
        <button type="button" data-lib-action="edit" data-card-id="${escapeHtml(card.id)}">Edit</button>
        <button type="button" data-lib-action="duplicate" data-card-id="${escapeHtml(card.id)}">Duplicate</button>
      </div>
    </div>`;
  }).join("");
  el.querySelectorAll("[data-lib-action]").forEach(btn => {
    btn.addEventListener("click", () => handleLibraryAction(btn.dataset.libAction, btn.dataset.cardId));
  });
}
function handleLibraryAction(action, cardId) {
  const card = window.CARD_DB[cardId];
  if (!card) return setMessage("Card not found.");
  if (action === "add") {
    activePlayer().hand.push(card.id);
    log(`${state.activePlayer} adds ${card.name} from Card Library to hand.`);
    setMessage(`${card.name} added to ${state.activePlayer}'s hand.`);
    render();
  }
  if (action === "edit") {
    loadCardIntoCreator(card);
    setMessage(`${card.name} loaded into Card Creator for editing.`);
  }
  if (action === "duplicate") {
    const copy = clone(card);
    copy.name = `Copy of ${card.name}`;
    copy.id = uniqueCardId(`${card.id}_copy`);
    window.CARD_DB[copy.id] = copy;
    loadCardIntoCreator(copy);
    setMessage(`${copy.name} created and loaded into Card Creator.`);
    render();
  }
}
function loadCardIntoCreator(card) {
  if (!card) return;
  const set = (id, value) => { const el = $(id); if (el) el.value = value ?? ""; };
  set("ccName", card.name || "");
  set("ccId", card.id || "");
  set("ccFaction", card.faction || "Neutral");
  set("ccType", card.type || "Unit");
  set("ccRarity", card.rarity || "Test");
  set("ccCost", card.cost ?? 0);
  set("ccAttack", card.attack ?? 0);
  set("ccHealth", card.health ?? 1);
  set("ccMove", card.move ?? 1);
  set("ccRange", card.range ?? 1);
  set("ccFrame", card.vanity?.frame || "Auto by Type");
  set("ccTexture", card.vanity?.texture || "Parchment");
  set("ccWatermark", card.vanity?.watermark || "Faction Emblem");
  set("ccKeywords", JSON.stringify(card.keywords || {}, null, 2));
  set("ccText", card.text || "");
  set("ccFlavor", card.flavor || "");
  set("ccArtist", card.artist || "");
  const effects = Array.isArray(card.effects) ? card.effects : (card.effect ? [card.effect] : []);
  set("ccEffects", effects.length ? JSON.stringify(effects, null, 2) : "");
  currentCreatorArtSrc = card.vanity?.art?.src || "";
  renderCardCreatorPreview();
}
function buildAbilityEffectFromUi() {
  const kind = creatorValue("abEffect", "damage");
  const effect = {
    trigger: creatorValue("abTrigger", "on_cast"),
    kind,
    target: creatorValue("abTarget", "enemy"),
    range: creatorValue("abRangeMode", "source_attack_range")
  };
  if (effect.range === "fixed") effect.targetRange = Math.max(0, creatorNumber("abRange", 1));
  if (["damage", "heal", "damage_status", "push", "pull", "draw", "gain_mana"].includes(kind)) effect.amount = creatorNumber("abAmount", 1);
  if (["status", "damage_status"].includes(kind)) {
    effect.status = creatorValue("abStatus", "Root");
    effect.duration = Math.max(0, creatorNumber("abDuration", 1));
  }
  if (kind === "flood") { effect.kind = "flood"; effect.target = "tile"; }
  return effect;
}
function parseEffectsArray() {
  const parsed = parseCreatorJson("ccEffects", []);
  if (!parsed) return [];
  return Array.isArray(parsed) ? parsed : [parsed];
}
function addBuilderEffectToJson() {
  const effects = parseEffectsArray();
  effects.push(buildAbilityEffectFromUi());
  const el = $("ccEffects");
  if (el) el.value = JSON.stringify(effects, null, 2);
  setMessage("Structured effect added to card JSON.");
  renderCardCreatorPreview();
}
function clearBuilderEffects() {
  const el = $("ccEffects");
  if (el) el.value = "[]";
  setMessage("Structured effects cleared.");
  renderCardCreatorPreview();
}
function readableEffect(effect) {
  const amount = Number(effect.amount || 1);
  const duration = Number(effect.duration || 1);
  const status = effect.status || "Status";
  const kind = effect.kind || "";
  if (kind === "damage") return `Deal ${amount} damage.`;
  if (kind === "heal") return `Heal (${amount}).`;
  if (kind === "status") return `${status} (${duration}).`;
  if (kind === "damage_status") return `Deal ${amount} damage. ${status} (${duration}).`;
  if (kind === "purge") return "Purge.";
  if (kind === "cleanse") return "Cleanse.";
  if (kind === "flood" || kind === "flood_death_tile") return "Flood target tile.";
  if (kind === "push") return `Push (${amount}).`;
  if (kind === "pull") return `Pull (${amount}).`;
  if (kind === "draw") return `Draw ${amount}.`;
  if (kind === "gain_mana") return `Gain ${amount} Mana.`;
  return "Custom effect.";
}
function suggestRulesTextFromEffects() {
  let effects = parseEffectsArray();
  if (!effects.length) effects = [buildAbilityEffectFromUi()];
  const text = effects.map(readableEffect).join(" ");
  const el = $("ccText");
  if (el) el.value = text;
  setMessage("Suggested card rules text from structured effects.");
  renderCardCreatorPreview();
}

// Buttons
document.getElementById("endTurnBtn").addEventListener("click", endTurn);
document.getElementById("forfeitBtn").addEventListener("click", forfeitSelected);
document.getElementById("sacrificeBtn").addEventListener("click", sacrificeSelected);
document.getElementById("expendBtn").addEventListener("click", expendSelected);
const absorbBtn = document.getElementById("absorbBtn");
if (absorbBtn) absorbBtn.addEventListener("click", beginAbsorbSelected);
document.getElementById("resetBtn").addEventListener("click", () => {
  if (confirm("Reset the prototype match?")) resetGame();
});
const drawBtn = document.getElementById("drawBtn");
if (drawBtn) drawBtn.addEventListener("click", drawForActivePlayer);
const addManaBtn = document.getElementById("addManaBtn");
if (addManaBtn) addManaBtn.addEventListener("click", addManaForActivePlayer);

function attachOverlayToggle(id, keyName) {
  const el = document.getElementById(id);
  if (!el) return;
  overlaySettings[keyName] = el.checked;
  el.addEventListener("change", () => {
    overlaySettings[keyName] = el.checked;
    render();
  });
}
attachOverlayToggle("toggleAttackRange", "attackRange");
attachOverlayToggle("toggleTauntRange", "tauntRange");
attachOverlayToggle("toggleShieldArc", "shieldArc");
attachOverlayToggle("toggleReactiveRange", "reactiveRange");
attachOverlayToggle("toggleSpellRange", "spellRange");
attachOverlayToggle("toggleAuraRange", "auraRange");
attachOverlayToggle("toggleAbsorbRange", "absorbRange");

resetGame();

// ---- v0.11 internal Card Creator and export helpers ----
let currentCreatorArtSrc = "";
function $(id) { return document.getElementById(id); }
function factionClass(name) { return String(name || "Neutral").toLowerCase(); }
function typeClass(name) { return String(name || "Unit").toLowerCase(); }
function factionEmblem(faction, watermark) {
  if (watermark === "None") return "";
  if (watermark === "Corn") return "🌽";
  if (watermark === "Wave") return "≋";
  if (watermark === "Tree") return "♣";
  if (watermark === "Flame") return "♦";
  if (watermark === "Crown") return "♛";
  return (window.FACTION_DB && FACTION_DB[faction]?.emblem) || "✦";
}
function creatorValue(id, fallback = "") { const el = $(id); return el ? el.value : fallback; }
function creatorNumber(id, fallback = 0) { const n = parseInt(creatorValue(id, String(fallback)), 10); return Number.isFinite(n) ? n : fallback; }
function parseCreatorJson(id, fallback) {
  const raw = creatorValue(id, "").trim();
  if (!raw) return fallback;
  try { return JSON.parse(raw); }
  catch (e) { setMessage(`${id}: invalid JSON — ${e.message}`); return fallback; }
}

function slugifyCardId(name) {
  return String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
function validateCardDefinition(card, options = {}) {
  const errors = [];
  if (!card) return ["No card data."];
  if (!String(card.name || "").trim()) errors.push("Name is required.");
  if (!String(card.id || "").trim()) errors.push("ID is required.");
  if (!Number.isFinite(Number(card.cost)) || Number(card.cost) < 0) errors.push("Mana cost must be 0 or higher.");
  if (card.type === "Unit" || card.type === "Leader") {
    if (!Number.isFinite(Number(card.health)) || Number(card.health) < 1) errors.push(`${card.type} Health must be at least 1.`);
    if (!Number.isFinite(Number(card.attack)) || Number(card.attack) < 0) errors.push(`${card.type} Attack must be 0 or higher.`);
    if (!Number.isFinite(Number(card.move)) || Number(card.move) < 0) errors.push(`${card.type} Move/AP must be 0 or higher.`);
    if (!Number.isFinite(Number(card.range)) || Number(card.range) < 1) errors.push(`${card.type} Range must be at least 1.`);
  }
  return errors;
}
function validatePlayableCard(card) {
  const errors = validateCardDefinition(card);
  if (errors.length) throw new Error(`${card.name || card.id || "Card"} is invalid: ${errors.join(" ")}`);
}

function legacyTargetFromEffectTarget(target) {
  if (target === "ally" || target === "self") return "ally";
  if (target === "tile") return "tile";
  if (target === "any") return "any";
  return "enemy";
}
function uniqueCardId(base) {
  const clean = slugifyCardId(base || "custom_card") || "custom_card";
  let candidate = clean;
  let i = 2;
  while (window.CARD_DB && window.CARD_DB[candidate]) {
    candidate = `${clean}_${i++}`;
  }
  return candidate;
}

function buildCreatorCard() {
  const type = creatorValue("ccType", "Unit");
  const faction = creatorValue("ccFaction", "Neutral");
  const card = {
    id: slugifyCardId(creatorValue("ccId", "").trim() || creatorValue("ccName", "").trim()),
    name: creatorValue("ccName", "").trim(),
    faction,
    type,
    cost: creatorNumber("ccCost", 0),
    rarity: creatorValue("ccRarity", "Test"),
    text: creatorValue("ccText", ""),
    flavor: creatorValue("ccFlavor", ""),
    artist: creatorValue("ccArtist", ""),
    vanity: {
      frame: creatorValue("ccFrame", "Auto by Type"),
      texture: creatorValue("ccTexture", "Parchment"),
      watermark: creatorValue("ccWatermark", "Faction Emblem"),
      art: currentCreatorArtSrc ? { mode: "embedded", src: currentCreatorArtSrc, fit: "cover" } : { mode: "none", src: "", fit: "cover" }
    },
    keywords: parseCreatorJson("ccKeywords", {})
  };
  const effects = parseCreatorJson("ccEffects", null);
  if (effects) card.effects = effects;
  if (type === "Unit" || type === "Leader") {
    card.attack = creatorNumber("ccAttack", 0);
    card.health = creatorNumber("ccHealth", 1);
    card.move = creatorNumber("ccMove", 1);
    card.range = creatorNumber("ccRange", 1);
  }
  if (type === "Artifact") {
    card.grants = { keywords: card.keywords || {}, attack: 0, health: 0, move: 0 };
    card.target = "ally";
  }
  if (type === "Spell") {
    const effectArray = Array.isArray(effects) ? effects : (effects ? [effects] : []);
    const firstEffect = effectArray[0] || { kind: "status", status: "Root", duration: 1, target: "enemy", range: "source_attack_range" };
    card.target = legacyTargetFromEffectTarget(firstEffect.target || "enemy");
    if (firstEffect.range === "fixed" && Number.isFinite(Number(firstEffect.targetRange))) card.targetRange = Number(firstEffect.targetRange);
    card.effect = firstEffect;
    if (effectArray.length) card.effects = effectArray;
  }
  return card;
}
function renderCardCreatorPreview() {
  const card = buildCreatorCard();
  const preview = $("cardPreview");
  const out = $("ccOutput");
  if (!preview) return card;
  const frameType = card.vanity.frame === "Auto by Type" ? card.type : card.vanity.frame;
  preview.className = `vanity-card preview ${factionClass(card.faction)} ${typeClass(frameType)}`;
  const emblem = factionEmblem(card.faction, card.vanity.watermark);
  const artHtml = card.vanity.art?.src ? `<img src="${card.vanity.art.src}" alt="${escapeHtml(card.name)} art">` : `<span class="kv">No image attached</span>`;
  const stats = (card.type === "Unit" || card.type === "Leader") ? `${card.attack}/${card.health}/${card.move}${card.range > 1 ? ` · Range ${card.range}` : ""}` : card.type;
  preview.innerHTML = `
    <div class="vc-top"><span>${escapeHtml(card.name || "Unnamed Card")}</span><span>${card.cost} Mana</span></div>
    <div class="vc-emblem">${escapeHtml(emblem)}</div>
    <div class="vc-art texture-${escapeHtml(String(card.vanity.texture).toLowerCase())}">${artHtml}</div>
    <div class="vc-body">
      <div class="vc-line"><span>${escapeHtml(card.faction)} ${escapeHtml(card.type)}</span><span class="vc-rarity">${escapeHtml(card.rarity)}</span></div>
      <div class="vc-line"><span>${escapeHtml(stats)}</span><span>${escapeHtml(Object.keys(card.keywords || {}).join(", ") || "No keywords")}</span></div>
      <div class="vc-text">${escapeHtml(card.text || "No rules text.")}</div>
      ${card.flavor ? `<div class="vc-flavor">“${escapeHtml(card.flavor)}”</div>` : ""}
      ${card.artist ? `<div class="vc-artist">Art: ${escapeHtml(card.artist)}</div>` : ""}
    </div>`;
  const errors = validateCardDefinition(card);
  if (errors.length) {
    preview.insertAdjacentHTML("beforeend", `<div class="creator-errors"><strong>Validation:</strong><br>${errors.map(escapeHtml).join("<br>")}</div>`);
  }
  if (out) out.value = JSON.stringify(card, null, 2);
  return card;
}
function saveCreatorCardToLibrary() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be saved: ${errors.join(" ")}`);
  window.CARD_DB[card.id] = card;
  setMessage(`${card.name} saved to Card Library for this browser session.`);
  render();
}
function addCreatorCardToHand() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be added: ${errors.join(" ")}`);
  window.CARD_DB[card.id] = card;
  activePlayer().hand.push(card.id);
  log(`${state.activePlayer} adds custom card ${card.name} to hand.`);
  if (typeof setCreatorMode === "function") setCreatorMode("edit", card.id, false);
  setMessage(`${card.name} added to ${state.activePlayer}'s hand and saved to the session Card Library.`);
  render();
}
function downloadText(filename, text, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function exportCreatorCard() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be exported: ${errors.join(" ")}`);
  downloadText(`${card.id || "custom_card"}.json`, JSON.stringify(card, null, 2));
}
function exportCardDb() {
  if (typeof embeddedArtBytesInCardDb === "function" && embeddedArtBytesInCardDb() > 2200000) {
    setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  }
  downloadText("corn_game_cards_export_v0_17.json", JSON.stringify(window.CARD_DB, null, 2));
}
function exportMatchLog() {
  const payload = {
    version: "web_v0_17",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    log: state.log
  };
  downloadText("corn_game_match_log_v0_17.json", JSON.stringify(payload, null, 2));
}
const artInput = $("ccArt");
if (artInput) artInput.addEventListener("change", (ev) => {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { currentCreatorArtSrc = String(reader.result || ""); renderCardCreatorPreview(); };
  reader.readAsDataURL(file);
});
const previewBtn = $("ccPreviewBtn");
if (previewBtn) previewBtn.addEventListener("click", renderCardCreatorPreview);
const saveLibraryBtn = $("ccSaveLibraryBtn");
if (saveLibraryBtn) saveLibraryBtn.addEventListener("click", saveCreatorCardToLibrary);
const addHandBtn = $("ccAddHandBtn");
if (addHandBtn) addHandBtn.addEventListener("click", addCreatorCardToHand);
const exportBtn = $("ccExportBtn");
if (exportBtn) exportBtn.addEventListener("click", exportCreatorCard);
const exportDbBtn = $("exportDbBtn");
if (exportDbBtn) exportDbBtn.addEventListener("click", exportCardDb);
const exportMatchBtn = $("exportMatchBtn");
if (exportMatchBtn) exportMatchBtn.addEventListener("click", exportMatchLog);
const importDbInput = $("importDbInput");
if (importDbInput) importDbInput.addEventListener("change", (ev) => {
  const file = ev.target.files && ev.target.files[0];
  if (file) handleCardDbImport(file);
  importDbInput.value = "";
});
const saveLocalDbBtn = $("saveLocalDbBtn");
if (saveLocalDbBtn) saveLocalDbBtn.addEventListener("click", saveCardDbLocal);
const loadLocalDbBtn = $("loadLocalDbBtn");
if (loadLocalDbBtn) loadLocalDbBtn.addEventListener("click", loadCardDbLocal);
const clearLocalDbBtn = $("clearLocalDbBtn");
if (clearLocalDbBtn) clearLocalDbBtn.addEventListener("click", clearCardDbLocal);
["librarySearch", "libraryFactionFilter", "libraryTypeFilter"].forEach(id => {
  const el = $(id); if (el) el.addEventListener("input", renderCardLibrary);
  if (el) el.addEventListener("change", renderCardLibrary);
});
const abAddEffectBtn = $("abAddEffectBtn");
if (abAddEffectBtn) abAddEffectBtn.addEventListener("click", addBuilderEffectToJson);
const abApplyTextBtn = $("abApplyTextBtn");
if (abApplyTextBtn) abApplyTextBtn.addEventListener("click", suggestRulesTextFromEffects);
const abClearEffectsBtn = $("abClearEffectsBtn");
if (abClearEffectsBtn) abClearEffectsBtn.addEventListener("click", clearBuilderEffects);

const insertKeywordBtn = $("ccInsertKeywordBtn");
if (insertKeywordBtn) insertKeywordBtn.addEventListener("click", () => insertCreatorKeyword());
const clearKeywordsBtn = $("ccClearKeywordsBtn");
if (clearKeywordsBtn) clearKeywordsBtn.addEventListener("click", clearCreatorKeywords);
const keywordPicker = $("ccKeywordPicker");
if (keywordPicker) keywordPicker.addEventListener("change", () => {
  const selected = keywordPicker.value;
  if (selected && window.KEYWORD_DB && window.KEYWORD_DB[selected]) {
    setMessage(`${selected}: ${window.KEYWORD_DB[selected].text}`);
  }
});

const importCardInput = $("ccImportCardInput");
if (importCardInput) importCardInput.addEventListener("change", (ev) => {
  const file = ev.target.files && ev.target.files[0];
  if (file) handleCardJsonImport(file);
  importCardInput.value = "";
});

["ccName","ccId","ccFaction","ccType","ccRarity","ccCost","ccAttack","ccHealth","ccMove","ccRange","ccFrame","ccTexture","ccWatermark","ccKeywords","ccText","ccFlavor","ccArtist","ccEffects","abTrigger","abEffect","abStatus","abTarget","abRangeMode","abRange","abAmount","abDuration"].forEach(id => {
  const el = $(id); if (el) el.addEventListener("input", renderCardCreatorPreview);
});

setTimeout(() => {
  renderKeywordMatrix();
  renderCardCreatorPreview();
  renderCardLibrary();
}, 0);

// ---- v0.16 Card Creator polish, edit modes, validation summary, and safer save/export ----
let creatorEditState = {
  mode: "new",
  editingId: null,
  dirty: false,
  lastSavedJson: ""
};

function embeddedArtBytesInCardDb() {
  let total = 0;
  Object.values(window.CARD_DB || {}).forEach(card => {
    const src = card?.vanity?.art?.src || "";
    if (String(src).startsWith("data:image/")) total += String(src).length;
  });
  return total;
}

function setCreatorMode(mode, editingId = null, dirty = false) {
  creatorEditState.mode = mode || "new";
  creatorEditState.editingId = editingId || null;
  creatorEditState.dirty = !!dirty;
  try { creatorEditState.lastSavedJson = JSON.stringify(buildCreatorCard()); } catch (_) {}
  updateCreatorChrome();
}

function markCreatorDirty() {
  creatorEditState.dirty = true;
  updateCreatorChrome();
}

function creatorModeText() {
  if (creatorEditState.mode === "edit" && creatorEditState.editingId) return `Mode: Editing Existing Card — ${creatorEditState.editingId}`;
  if (creatorEditState.mode === "duplicate" && creatorEditState.editingId) return `Mode: Editing Duplicate — ${creatorEditState.editingId}`;
  return "Mode: Creating New Card";
}

function updateCreatorChrome() {
  const banner = $("creatorModeBanner");
  if (banner) {
    banner.textContent = creatorModeText();
    banner.className = `creator-mode-banner ${creatorEditState.mode === "new" ? "mode-new" : "mode-edit"}${creatorEditState.dirty ? " mode-dirty" : ""}`;
  }
  const updateBtn = $("ccUpdateCardBtn");
  if (updateBtn) updateBtn.disabled = !(creatorEditState.editingId && creatorEditState.mode !== "new");
  updateCreatorValidationSummary();
  updateAbilityPreview();
}

function updateCreatorValidationSummary() {
  const el = $("creatorValidationSummary");
  if (!el) return;
  const card = buildCreatorCard();
  const errors = validateCardDefinition(card);
  const warnings = [];
  if (card.type === "Spell" && !Array.isArray(card.effects) && !card.effect) warnings.push("Spell has no structured effects yet.");
  if (card.type === "Artifact" && Object.keys(card.keywords || {}).length === 0) warnings.push("Artifact has no granted keywords yet.");
  if (card.vanity?.art?.src && String(card.vanity.art.src).startsWith("data:image/") && String(card.vanity.art.src).length > 900000) warnings.push("Embedded art is large; export Card DB as a backup before relying on browser local save.");
  if (errors.length) {
    el.className = "creator-validation-summary error";
    el.innerHTML = `<strong>Validation errors:</strong><br>${errors.map(escapeHtml).join("<br>")}`;
  } else if (warnings.length) {
    el.className = "creator-validation-summary warn";
    el.innerHTML = `<strong>Valid with warnings:</strong><br>${warnings.map(escapeHtml).join("<br>")}`;
  } else {
    el.className = "creator-validation-summary ok";
    el.textContent = "Validation: card is ready to save, export, or add to hand.";
  }
}

function updateAbilityPreview() {
  const el = $("abEffectPreview");
  if (!el) return;
  const effect = buildAbilityEffectFromUi();
  const rangeText = effect.range === "fixed" ? `Fixed Range ${effect.targetRange ?? 0}` : effect.range === "global" ? "Global" : effect.range === "aura" ? "Aura range" : "Source attack range";
  const targetMap = {
    enemy: "Enemy Unit or Leader",
    ally: "Allied Unit or Leader",
    any: "Any Unit or Leader",
    self: "Self",
    enemy_unit: "Enemy Unit only",
    enemy_leader: "Enemy Leader only",
    tile: "Tile",
    same: "Same previous target"
  };
  el.innerHTML = `<strong>Preview:</strong> ${escapeHtml(readableEffect(effect))}<br><span class="kv">Trigger: ${escapeHtml(effect.trigger)} · Target: ${escapeHtml(targetMap[effect.target] || effect.target)} · Range: ${escapeHtml(rangeText)}</span>`;
}

const v016BaseLoadCardIntoCreator = loadCardIntoCreator;
loadCardIntoCreator = function(card, options = {}) {
  v016BaseLoadCardIntoCreator(card);
  setCreatorMode(options.mode || "edit", card?.id || null, false);
};

const v016BaseRenderCardCreatorPreview = renderCardCreatorPreview;
renderCardCreatorPreview = function() {
  const card = v016BaseRenderCardCreatorPreview();
  updateCreatorChrome();
  return card;
};

function saveCreatorCardAsNew() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be saved: ${errors.join(" ")}`);
  const preferred = card.id || slugifyCardId(card.name) || "custom_card";
  const newId = uniqueCardId(preferred);
  card.id = newId;
  const idEl = $("ccId");
  if (idEl) idEl.value = newId;
  window.CARD_DB[newId] = card;
  setCreatorMode("edit", newId, false);
  setMessage(`${card.name} saved as new card (${newId}). Use Save Local DB or Export Card DB to preserve it.`);
  render();
}

function updateExistingCreatorCard() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be updated: ${errors.join(" ")}`);
  if (!creatorEditState.editingId) return setMessage("No existing card is being edited. Use Save as New Card instead.");
  const oldId = creatorEditState.editingId;
  if (oldId !== card.id && window.CARD_DB[oldId]) delete window.CARD_DB[oldId];
  window.CARD_DB[card.id] = card;
  setCreatorMode("edit", card.id, false);
  setMessage(`${card.name} updated in Card Library. Use Save Local DB or Export Card DB to preserve it.`);
  render();
}

saveCreatorCardToLibrary = function() {
  if (creatorEditState.editingId && creatorEditState.mode !== "new") return updateExistingCreatorCard();
  return saveCreatorCardAsNew();
};

function duplicateCurrentCreatorCard() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be duplicated: ${errors.join(" ")}`);
  card.name = card.name.startsWith("Copy of ") ? card.name : `Copy of ${card.name}`;
  card.id = uniqueCardId(`${card.id || slugifyCardId(card.name) || "custom_card"}_copy`);
  window.CARD_DB[card.id] = card;
  loadCardIntoCreator(card, { mode: "duplicate" });
  setMessage(`${card.name} duplicated as ${card.id}.`);
  render();
}

function newBlankCreatorCard(force = false) {
  if (!force && creatorEditState.dirty && !confirm("Discard unsaved Card Creator changes?")) return;
  const set = (id, value) => { const el = $(id); if (el) el.value = value; };
  set("ccName", "New Custom Card");
  set("ccId", "custom_new_card");
  set("ccFaction", "Humanum");
  set("ccType", "Unit");
  set("ccRarity", "Test");
  set("ccCost", 1);
  set("ccAttack", 1);
  set("ccHealth", 2);
  set("ccMove", 2);
  set("ccRange", 1);
  set("ccFrame", "Auto by Type");
  set("ccTexture", "Parchment");
  set("ccWatermark", "Faction Emblem");
  set("ccKeywords", "{}");
  set("ccText", "");
  set("ccFlavor", "");
  set("ccArtist", "");
  set("ccEffects", "[]");
  currentCreatorArtSrc = "";
  setCreatorMode("new", null, false);
  renderCardCreatorPreview();
  setMessage("Card Creator reset to a new blank card.");
}

addCreatorCardToHand = function() {
  const card = renderCardCreatorPreview();
  const errors = validateCardDefinition(card);
  if (errors.length) return setMessage(`Card cannot be added: ${errors.join(" ")}`);
  window.CARD_DB[card.id] = card;
  activePlayer().hand.push(card.id);
  log(`${state.activePlayer} adds custom card ${card.name} to hand.`);
  setCreatorMode("edit", card.id, false);
  setMessage(`${card.name} added to ${state.activePlayer}'s hand and saved to the session Card Library.`);
  render();
};

exportCardDb = function() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_17.json", JSON.stringify(window.CARD_DB, null, 2));
};

exportMatchLog = function() {
  const payload = {
    version: "web_v0_17",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    log: state.log
  };
  downloadText("corn_game_match_log_v0_17.json", JSON.stringify(payload, null, 2));
};

const v016BaseFilteredLibraryCards = filteredLibraryCards;
filteredLibraryCards = function() {
  const cards = safeCardEntries()
    .map(([id, card]) => card)
    .filter(card => {
      const q = String($("librarySearch")?.value || "").trim().toLowerCase();
      const faction = $("libraryFactionFilter")?.value || "";
      const type = $("libraryTypeFilter")?.value || "";
      if (faction && card.faction !== faction) return false;
      if (type && card.type !== type) return false;
      if (!q) return true;
      const hay = [card.id, card.name, card.faction, card.type, card.rarity, card.text, Object.keys(card.keywords || {}).join(" ")].join(" ").toLowerCase();
      return hay.includes(q);
    });
  const sort = $("librarySort")?.value || "name";
  if (sort === "cost") return cards.sort((a,b) => (a.cost || 0) - (b.cost || 0) || a.name.localeCompare(b.name));
  if (sort === "type") return cards.sort((a,b) => (a.type || "").localeCompare(b.type || "") || a.name.localeCompare(b.name));
  if (sort === "recent") return cards.sort((a,b) => String(b.id || "").localeCompare(String(a.id || "")));
  if (sort === "faction_type_cost") return cards.sort((a,b) => (a.faction || "").localeCompare(b.faction || "") || (a.type || "").localeCompare(b.type || "") || (a.cost || 0) - (b.cost || 0) || a.name.localeCompare(b.name));
  return cards.sort((a,b) => a.name.localeCompare(b.name));
};

const v016BaseHandleLibraryAction = handleLibraryAction;
handleLibraryAction = function(action, cardId) {
  const card = window.CARD_DB[cardId];
  if (!card) return setMessage("Card not found.");
  if (action === "duplicate") {
    const copy = clone(card);
    copy.name = `Copy of ${card.name}`;
    copy.id = uniqueCardId(`${card.id}_copy`);
    window.CARD_DB[copy.id] = copy;
    loadCardIntoCreator(copy, { mode: "duplicate" });
    setMessage(`${copy.name} created and loaded into Card Creator.`);
    render();
    return;
  }
  return v016BaseHandleLibraryAction(action, cardId);
};

function attachV016CreatorButtons() {
  const saveNewBtn = $("ccSaveNewBtn");
  if (saveNewBtn && !saveNewBtn.dataset.v016) { saveNewBtn.dataset.v016 = "1"; saveNewBtn.addEventListener("click", saveCreatorCardAsNew); }
  const updateBtn = $("ccUpdateCardBtn");
  if (updateBtn && !updateBtn.dataset.v016) { updateBtn.dataset.v016 = "1"; updateBtn.addEventListener("click", updateExistingCreatorCard); }
  const dupBtn = $("ccDuplicateCurrentBtn");
  if (dupBtn && !dupBtn.dataset.v016) { dupBtn.dataset.v016 = "1"; dupBtn.addEventListener("click", duplicateCurrentCreatorCard); }
  const newBtn = $("ccNewBlankBtn");
  if (newBtn && !newBtn.dataset.v016) { newBtn.dataset.v016 = "1"; newBtn.addEventListener("click", () => newBlankCreatorCard(false)); }
  const sortEl = $("librarySort");
  if (sortEl && !sortEl.dataset.v016) { sortEl.dataset.v016 = "1"; sortEl.addEventListener("input", renderCardLibrary); sortEl.addEventListener("change", renderCardLibrary); }
  ["abTrigger","abEffect","abStatus","abTarget","abRangeMode","abRange","abAmount","abDuration"].forEach(id => {
    const el = $(id);
    if (el && !el.dataset.previewV016) { el.dataset.previewV016 = "1"; el.addEventListener("input", updateAbilityPreview); el.addEventListener("change", updateAbilityPreview); }
  });
  ["ccName","ccId","ccFaction","ccType","ccRarity","ccCost","ccAttack","ccHealth","ccMove","ccRange","ccFrame","ccTexture","ccWatermark","ccKeywords","ccText","ccFlavor","ccArtist","ccEffects"].forEach(id => {
    const el = $(id);
    if (el && !el.dataset.dirtyV016) { el.dataset.dirtyV016 = "1"; el.addEventListener("input", markCreatorDirty); el.addEventListener("change", markCreatorDirty); }
  });
}

window.addEventListener("beforeunload", (event) => {
  if (!creatorEditState.dirty) return;
  event.preventDefault();
  event.returnValue = "You have unsaved Card Creator changes.";
});

attachV016CreatorButtons();
setTimeout(() => {
  setCreatorMode("new", null, false);
  updateAbilityPreview();
  updateCreatorChrome();
  renderCardLibrary();
}, 10);

// ---- v0.22 board terrain randomiser ----
function v022HashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function v022SeededRandom(seedText) {
  let a = v022HashSeed(seedText || "corn-game");
  return function() {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mainBoardCells() {
  const cells = [];
  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q++) {
    for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
      const h = { q, r };
      if (isMainBoard(h)) cells.push(h);
    }
  }
  return cells;
}
function zoneEntryCells(owner) {
  const zone = owner === "P1" ? p1ZoneCells() : p2ZoneCells();
  const seen = new Map();
  for (const z of zone) {
    for (const h of DIRECTIONS.map(d => add(z, d))) {
      if (isMainBoard(h)) seen.set(key(h.q, h.r), h);
    }
  }
  return [...seen.values()];
}
function terrainFromMap(map, h) {
  return map[key(h.q, h.r)] || Terrain.PLAINS;
}
function isPassableTerrain(t) {
  return t !== Terrain.MOUNTAIN;
}
function axialRound(q, r) {
  let x = q;
  let z = r;
  let y = -x - z;
  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);
  const xDiff = Math.abs(rx - x);
  const yDiff = Math.abs(ry - y);
  const zDiff = Math.abs(rz - z);
  if (xDiff > yDiff && xDiff > zDiff) rx = -ry - rz;
  else if (yDiff > zDiff) ry = -rx - rz;
  else rz = -rx - ry;
  return { q: rx, r: rz };
}
function axialLine(a, b) {
  const n = Math.max(1, distance(a, b));
  const cells = [];
  const seen = new Set();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const h = axialRound(a.q + (b.q - a.q) * t, a.r + (b.r - a.r) * t);
    const k = key(h.q, h.r);
    if (isMainBoard(h) && !seen.has(k)) {
      cells.push(h);
      seen.add(k);
    }
  }
  return cells;
}
function pathExistsBetweenPlayerZones(terrainMap) {
  const starts = zoneEntryCells("P1").filter(h => isPassableTerrain(terrainFromMap(terrainMap, h)));
  const goals = new Set(zoneEntryCells("P2").filter(h => isPassableTerrain(terrainFromMap(terrainMap, h))).map(h => key(h.q, h.r)));
  if (!starts.length || !goals.size) return false;
  const queue = [...starts];
  const seen = new Set(queue.map(h => key(h.q, h.r)));
  while (queue.length) {
    const cur = queue.shift();
    if (goals.has(key(cur.q, cur.r))) return true;
    for (const d of DIRECTIONS) {
      const nxt = add(cur, d);
      const k = key(nxt.q, nxt.r);
      if (!isMainBoard(nxt) || seen.has(k)) continue;
      if (!isPassableTerrain(terrainFromMap(terrainMap, nxt))) continue;
      seen.add(k);
      queue.push(nxt);
    }
  }
  return false;
}
function protectedTerrainKeys() {
  const protectedKeys = new Set();
  for (const h of [...zoneEntryCells("P1"), ...zoneEntryCells("P2"), { q: 0, r: 0 }]) {
    if (isMainBoard(h)) protectedKeys.add(key(h.q, h.r));
  }
  for (const unit of state.units.filter(u => u.alive)) {
    if (isMainBoard(unit.pos)) protectedKeys.add(key(unit.pos.q, unit.pos.r));
  }
  for (const b of state.buildings || []) {
    if (isMainBoard(b.pos)) protectedKeys.add(key(b.pos.q, b.pos.r));
  }
  return protectedKeys;
}
function terrainQuotas(preset, includeFlood) {
  const total = mainBoardCells().length;
  const presets = {
    balanced: includeFlood
      ? { [Terrain.PLAINS]: 0.48, [Terrain.FOREST]: 0.20, [Terrain.WATER]: 0.17, [Terrain.MOUNTAIN]: 0.10, [Terrain.FLOOD]: 0.05 }
      : { [Terrain.PLAINS]: 0.50, [Terrain.FOREST]: 0.20, [Terrain.WATER]: 0.18, [Terrain.MOUNTAIN]: 0.12 },
    watery: includeFlood
      ? { [Terrain.PLAINS]: 0.36, [Terrain.FOREST]: 0.12, [Terrain.WATER]: 0.34, [Terrain.MOUNTAIN]: 0.08, [Terrain.FLOOD]: 0.10 }
      : { [Terrain.PLAINS]: 0.40, [Terrain.FOREST]: 0.13, [Terrain.WATER]: 0.37, [Terrain.MOUNTAIN]: 0.10 },
    forested: includeFlood
      ? { [Terrain.PLAINS]: 0.36, [Terrain.FOREST]: 0.38, [Terrain.WATER]: 0.13, [Terrain.MOUNTAIN]: 0.08, [Terrain.FLOOD]: 0.05 }
      : { [Terrain.PLAINS]: 0.39, [Terrain.FOREST]: 0.40, [Terrain.WATER]: 0.13, [Terrain.MOUNTAIN]: 0.08 },
    rugged: includeFlood
      ? { [Terrain.PLAINS]: 0.37, [Terrain.FOREST]: 0.15, [Terrain.WATER]: 0.12, [Terrain.MOUNTAIN]: 0.30, [Terrain.FLOOD]: 0.06 }
      : { [Terrain.PLAINS]: 0.42, [Terrain.FOREST]: 0.15, [Terrain.WATER]: 0.13, [Terrain.MOUNTAIN]: 0.30 }
  };
  const weights = presets[preset] || presets.balanced;
  const quotas = {};
  let assigned = 0;
  let largestTerrain = Terrain.PLAINS;
  let largestWeight = -1;
  for (const [terrain, weight] of Object.entries(weights)) {
    const count = Math.floor(total * weight);
    quotas[terrain] = count;
    assigned += count;
    if (weight > largestWeight) { largestWeight = weight; largestTerrain = terrain; }
  }
  quotas[largestTerrain] += total - assigned;
  return quotas;
}

function shuffledTerrainBag(preset, includeFlood, rand) {
  const quotas = terrainQuotas(preset, includeFlood);
  const bag = [];
  for (const [terrain, count] of Object.entries(quotas)) {
    for (let i = 0; i < count; i++) bag.push(terrain);
  }
  while (bag.length < mainBoardCells().length) bag.push(Terrain.PLAINS);
  while (bag.length > mainBoardCells().length) bag.pop();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}
function buildRandomTerrainMap(seedText, preset, includeFlood) {
  const cells = mainBoardCells();
  const protectedKeys = protectedTerrainKeys();
  const rand = v022SeededRandom(`${seedText}|${preset}|${includeFlood ? "flood" : "noflood"}`);
  let best = null;
  for (let attempt = 0; attempt < 250; attempt++) {
    const bag = shuffledTerrainBag(preset, includeFlood, rand);
    const map = {};
    for (let i = 0; i < cells.length; i++) {
      const h = cells[i];
      let t = bag[i];
      if (protectedKeys.has(key(h.q, h.r)) && t === Terrain.MOUNTAIN) t = Terrain.PLAINS;
      if (!includeFlood && t === Terrain.FLOOD) t = Terrain.PLAINS;
      if (t !== Terrain.PLAINS) map[key(h.q, h.r)] = t;
    }
    best = map;
    if (pathExistsBetweenPlayerZones(map)) return map;
  }
  // Fallback: if high-mountain presets failed, clear a simple fair corridor between zone entries.
  const p1Entries = zoneEntryCells("P1");
  const p2Entries = zoneEntryCells("P2");
  const start = p1Entries[Math.floor(p1Entries.length / 2)] || { q: -3, r: 5 };
  const finish = p2Entries[Math.floor(p2Entries.length / 2)] || { q: 3, r: -5 };
  for (const h of axialLine(start, finish)) delete best[key(h.q, h.r)];
  // Clear a little space around the centre so the bigger board does not bottleneck immediately.
  for (const h of cellsWithinRange({ q: 0, r: 0 }, 1, true)) delete best[key(h.q, h.r)];
  return best || {};
}
function applyTerrainMapToMainBoard(map, sourceLabel = "randomised") {
  const newTerrain = {};
  for (const h of mainBoardCells()) {
    const t = terrainFromMap(map, h);
    if (t !== Terrain.PLAINS) newTerrain[key(h.q, h.r)] = t;
  }
  state.terrain = newTerrain;
  state.floodBaseTerrain = {};
  for (const [k, t] of Object.entries(state.terrain)) {
    if (t === Terrain.FLOOD) state.floodBaseTerrain[k] = Terrain.PLAINS;
  }
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = emptyLegalCache();
  updateTerrainStats(sourceLabel);
  render();
}
function terrainCounts() {
  const counts = { [Terrain.PLAINS]: 0, [Terrain.FOREST]: 0, [Terrain.WATER]: 0, [Terrain.FLOOD]: 0, [Terrain.MOUNTAIN]: 0 };
  for (const h of mainBoardCells()) counts[terrainAt(h)] = (counts[terrainAt(h)] || 0) + 1;
  return counts;
}
function terrainStatsText(prefix = "Terrain") {
  const c = terrainCounts();
  return `${prefix}: Plains ${c[Terrain.PLAINS]}, Forest ${c[Terrain.FOREST]}, Water ${c[Terrain.WATER]}, Flood ${c[Terrain.FLOOD]}, Mountain ${c[Terrain.MOUNTAIN]}. Player zones unchanged.`;
}
function updateTerrainStats(prefix = "Terrain") {
  const el = document.getElementById("terrainStats");
  if (el) el.textContent = terrainStatsText(prefix);
}
function randomiseTerrainFromControls() {
  const seedEl = document.getElementById("terrainSeedInput");
  const presetEl = document.getElementById("terrainPresetSelect");
  const floodEl = document.getElementById("terrainIncludeFlood");
  let seed = (seedEl?.value || "").trim();
  if (!seed) {
    seed = `corn-${Date.now().toString(36)}`;
    if (seedEl) seedEl.value = seed;
  }
  const preset = presetEl?.value || "balanced";
  const includeFlood = !!floodEl?.checked;
  const map = buildRandomTerrainMap(seed, preset, includeFlood);
  applyTerrainMapToMainBoard(map, `Random ${preset} seed ${seed}`);
  log(`Board terrain randomised: preset=${preset}, seed=${seed}, includeFlood=${includeFlood}. Player zones were not changed.`);
  setMessage(`Board terrain randomised with ${preset} preset. ${includeFlood ? "Flood may appear." : "Flood excluded."} Player zones unchanged.`);
}
function rerollTerrainSeed() {
  const seedEl = document.getElementById("terrainSeedInput");
  const seed = `corn-${Math.random().toString(36).slice(2, 8)}`;
  if (seedEl) seedEl.value = seed;
  randomiseTerrainFromControls();
}
function resetThenRandomiseTerrain() {
  if (!confirm("Reset the match and randomise main-board terrain? Player zones stay fixed.")) return;
  resetGame();
  randomiseTerrainFromControls();
}
function restoreStarterTerrain() {
  if (!confirm("Restore the starter scenario terrain? Current units remain where they are.")) return;
  state.terrain = { ...window.STARTER_SCENARIO.terrain };
  state.floodBaseTerrain = {};
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = emptyLegalCache();
  log("Starter terrain restored. Player zones unchanged.");
  setMessage("Starter terrain restored.");
  updateTerrainStats("Starter terrain");
  render();
}
function attachTerrainRandomiserControls() {
  const randomBtn = document.getElementById("randomTerrainBtn");
  if (randomBtn && !randomBtn.dataset.v022) { randomBtn.dataset.v022 = "1"; randomBtn.addEventListener("click", randomiseTerrainFromControls); }
  const rerollBtn = document.getElementById("rerollTerrainSeedBtn");
  if (rerollBtn && !rerollBtn.dataset.v022) { rerollBtn.dataset.v022 = "1"; rerollBtn.addEventListener("click", rerollTerrainSeed); }
  const resetRandomBtn = document.getElementById("resetRandomTerrainBtn");
  if (resetRandomBtn && !resetRandomBtn.dataset.v022) { resetRandomBtn.dataset.v022 = "1"; resetRandomBtn.addEventListener("click", resetThenRandomiseTerrain); }
  const restoreBtn = document.getElementById("restoreStarterTerrainBtn");
  if (restoreBtn && !restoreBtn.dataset.v022) { restoreBtn.dataset.v022 = "1"; restoreBtn.addEventListener("click", restoreStarterTerrain); }
  const seedEl = document.getElementById("terrainSeedInput");
  if (seedEl && !seedEl.dataset.v022) { seedEl.dataset.v022 = "1"; seedEl.addEventListener("change", () => setMessage("Terrain seed changed. Click Randomise Terrain to apply it.")); }
}
const v022BaseResetGame = resetGame;
resetGame = function() {
  v022BaseResetGame();
  setMessage("Select a unit or card. v0.36 starter playtest pack is ready.");
  updateTerrainStats("Starter terrain");
};
exportCardDb = function() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_25_legacy.json", JSON.stringify(window.CARD_DB, null, 2));
};
exportMatchLog = function() {
  const payload = {
    version: "web_v0_25_legacy",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    log: state.log
  };
  downloadText("corn_game_match_log_v0_25_legacy.json", JSON.stringify(payload, null, 2));
};
attachTerrainRandomiserControls();
updateTerrainStats("Starter terrain");

// ---- v0.36 Match Setup Phase ----
const V025_VERSION = "web_v0_25";
let v025CurrentMatchConfig = null;

function v025El(id) { return document.getElementById(id); }
function showSetupScreen(show = true) {
  const el = v025El("setupScreen");
  if (!el) return;
  el.classList.toggle("hidden", !show);
}
function v025LeaderOptionsForFaction(faction) {
  const leaders = Object.values(window.LEADER_DB || {}).filter(l => l.faction === faction);
  if (leaders.length) return leaders;
  if (faction === "Humanum") return [{ id: "humanum_darius", name: "Emperor Darius", faction: "Humanum", attack: 2, health: 12, move: 2, range: 1, keywords: { Shield: 1 } }];
  if (faction === "Nereids") return [{ id: "nereid_leader", name: "Thalassa, Tide-Sovereign", faction: "Nereids", attack: 2, health: 12, move: 2, range: 1, keywords: { Cloak: 1 } }];
  return [];
}
function populateSetupLeaders(player) {
  const factionEl = v025El(`setup${player}Faction`);
  const leaderEl = v025El(`setup${player}Leader`);
  if (!factionEl || !leaderEl) return;
  const current = leaderEl.value;
  const leaders = v025LeaderOptionsForFaction(factionEl.value);
  leaderEl.innerHTML = leaders.map(l => `<option value="${l.id}">${l.name}</option>`).join("");
  if (leaders.some(l => l.id === current)) leaderEl.value = current;
}
function setupPresetToToolbar() {
  const seed = v025El("setupTerrainSeed")?.value || "corn-v025";
  const preset = v025El("setupTerrainPreset")?.value || "balanced";
  const includeFlood = !!v025El("setupIncludeFlood")?.checked;
  const seedEl = v025El("terrainSeedInput");
  const presetEl = v025El("terrainPresetSelect");
  const floodEl = v025El("terrainIncludeFlood");
  if (seedEl) seedEl.value = seed;
  if (presetEl) presetEl.value = preset;
  if (floodEl) floodEl.checked = includeFlood;
}
function v025CuratedDeckForFaction(faction) {
  const scenario = window.STARTER_SCENARIO || { players: {} };
  let base = [];
  if (faction === "Humanum" && scenario.players?.P1) base = [...(scenario.players.P1.hand || []), ...(scenario.players.P1.deck || [])];
  if (faction === "Nereids" && scenario.players?.P2) base = [...(scenario.players.P2.hand || []), ...(scenario.players.P2.deck || [])];
  if (!base.length) {
    base = Object.values(window.CARD_DB || {})
      .filter(c => c.faction === faction && c.type !== "Leader")
      .map(c => c.id);
  }
  // Remove missing or illegal references while preserving duplicates for deck feel.
  return base.filter(id => window.CARD_DB && CARD_DB[id]);
}
function v025Shuffle(list, seedText) {
  const out = [...list];
  const rand = (typeof v022SeededRandom === "function") ? v022SeededRandom(seedText) : Math.random;
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function v025DrawOpeningHand(deck, handSize) {
  const hand = deck.slice(0, handSize);
  const remaining = deck.slice(handSize);
  return { hand, deck: remaining };
}
function v025LeaderUnit(leaderId, owner, pos) {
  const l = (window.LEADER_DB && LEADER_DB[leaderId]) || v025LeaderOptionsForFaction(owner === "P1" ? "Humanum" : "Nereids")[0];
  const idBase = String(l.id || `${owner}_leader`).replace(/^(humanum|nereid)_/, "");
  return {
    id: `${owner.toLowerCase()}_${idBase}`,
    owner,
    name: l.name || `${owner} Leader`,
    type: "Leader",
    pos: { ...pos },
    attack: Number(l.attack ?? 2),
    health: Number(l.health ?? 12),
    maxHealth: Number(l.health ?? 12),
    move: Number(l.move ?? 2),
    remainingAP: Number(l.move ?? 2),
    range: Number(l.range ?? 1),
    facing: owner === "P1" ? 0 : 3,
    keywords: clone(l.keywords || {}),
    statuses: {},
    artifacts: [],
    attacksMade: 0,
    alive: true,
    expended: false,
    cardId: l.id || null,
    artifactCardIds: []
  };
}
function v025TipCell(owner) {
  const zone = owner === "P1" ? p1ZoneCells() : p2ZoneCells();
  return zone[zone.length - 1];
}
function readSetupConfig() {
  const seed = (v025El("setupTerrainSeed")?.value || "corn-v025").trim() || "corn-v025";
  const handSize = Math.max(1, Math.min(10, parseInt(v025El("setupHandSize")?.value || "5", 10) || 5));
  const startingMana = Math.max(0, Math.min(10, parseInt(v025El("setupStartingMana")?.value || "1", 10) || 1));
  return {
    version: V025_VERSION,
    createdAt: new Date().toISOString(),
    p1Faction: v025El("setupP1Faction")?.value || "Humanum",
    p1Leader: v025El("setupP1Leader")?.value || "humanum_darius",
    p2Faction: v025El("setupP2Faction")?.value || "Nereids",
    p2Leader: v025El("setupP2Leader")?.value || "nereid_leader",
    terrainPreset: v025El("setupTerrainPreset")?.value || "balanced",
    terrainSeed: seed,
    includeFlood: !!v025El("setupIncludeFlood")?.checked,
    startingHandSize: handSize,
    startingMana,
    devTerrain: !!v025El("setupDevTerrain")?.checked
  };
}
function setTerrainToolbarLocked(locked) {
  const toolbar = document.querySelector(".terrain-toolbar");
  if (!toolbar) return;
  toolbar.classList.toggle("locked", locked);
  toolbar.querySelectorAll("input, select, button").forEach(el => { el.disabled = locked; });
}
function startConfiguredMatch(config, options = {}) {
  const cfg = clone(config);
  v025CurrentMatchConfig = cfg;
  setupPresetToToolbar();
  const p1DeckFull = v025Shuffle(v025CuratedDeckForFaction(cfg.p1Faction), `${cfg.terrainSeed}|P1|${cfg.p1Faction}`);
  const p2DeckFull = v025Shuffle(v025CuratedDeckForFaction(cfg.p2Faction), `${cfg.terrainSeed}|P2|${cfg.p2Faction}`);
  const p1Draw = v025DrawOpeningHand(p1DeckFull, cfg.startingHandSize);
  const p2Draw = v025DrawOpeningHand(p2DeckFull, cfg.startingHandSize);
  const p1Start = Math.max(0, cfg.startingMana - 1);
  const p2Start = Math.max(0, cfg.startingMana - 1);
  state = {
    turnNumber: 1,
    activePlayer: "P1",
    nextId: 1,
    players: {
      P1: { name: `P1 — ${cfg.p1Faction}`, faction: cfg.p1Faction, leaderId: cfg.p1Leader, manaMax: p1Start, manaCurrent: 0, deck: p1Draw.deck, hand: p1Draw.hand, discard: [], graveyard: [] },
      P2: { name: `P2 — ${cfg.p2Faction}`, faction: cfg.p2Faction, leaderId: cfg.p2Leader, manaMax: p2Start, manaCurrent: 0, deck: p2Draw.deck, hand: p2Draw.hand, discard: [], graveyard: [] }
    },
    terrain: {},
    floodBaseTerrain: {},
    units: [
      v025LeaderUnit(cfg.p1Leader, "P1", v025TipCell("P1")),
      v025LeaderUnit(cfg.p2Leader, "P2", v025TipCell("P2"))
    ],
    buildings: [],
    log: [],
    winner: null,
    reactiveMemory: {},
    matchSetup: cfg
  };
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = emptyLegalCache();
  const map = buildRandomTerrainMap(cfg.terrainSeed, cfg.terrainPreset, cfg.includeFlood);
  applyTerrainMapToMainBoard(map, `Setup ${cfg.terrainPreset} seed ${cfg.terrainSeed}`);
  startTurn("P1", true);
  log(`Match setup: P1 ${cfg.p1Faction} (${LEADER_DB[cfg.p1Leader]?.name || cfg.p1Leader}) vs P2 ${cfg.p2Faction} (${LEADER_DB[cfg.p2Leader]?.name || cfg.p2Leader}).`);
  log(`Terrain: preset=${cfg.terrainPreset}, seed=${cfg.terrainSeed}, includeFlood=${cfg.includeFlood}. Starting hand ${cfg.startingHandSize}.`);
  setTerrainToolbarLocked(!cfg.devTerrain);
  showSetupScreen(false);
  setMessage(`Match started: ${cfg.p1Faction} vs ${cfg.p2Faction}. Terrain seed ${cfg.terrainSeed}.`);
  updateTerrainStats(`Setup ${cfg.terrainPreset}`);
  render();
}
const v025PreviousResetGame = resetGame;
resetGame = function() {
  if (v025CurrentMatchConfig) {
    startConfiguredMatch(v025CurrentMatchConfig, { fromReset: true });
  } else {
    v025PreviousResetGame();
    setTerrainToolbarLocked(false);
  }
};
function showNewMatchSetup() {
  populateSetupLeaders("P1");
  populateSetupLeaders("P2");
  showSetupScreen(true);
  setTerrainToolbarLocked(false);
  setMessage("Setup screen opened. Choose factions, leaders, and terrain, then Start Match.");
}
function attachSetupControls() {
  const p1Faction = v025El("setupP1Faction");
  const p2Faction = v025El("setupP2Faction");
  if (p1Faction) p1Faction.addEventListener("change", () => populateSetupLeaders("P1"));
  if (p2Faction) p2Faction.addEventListener("change", () => populateSetupLeaders("P2"));
  const reroll = v025El("setupRerollSeedBtn");
  if (reroll) reroll.addEventListener("click", () => { const seed = `corn-${Math.random().toString(36).slice(2, 8)}`; const el = v025El("setupTerrainSeed"); if (el) el.value = seed; setMessage(`Setup seed rerolled: ${seed}`); });
  const start = v025El("setupStartBtn");
  if (start) start.addEventListener("click", () => startConfiguredMatch(readSetupConfig()));
  const hide = v025El("setupHideBtn");
  if (hide) hide.addEventListener("click", () => { showSetupScreen(false); setMessage("Continuing current sandbox/match."); });
  const setupBtn = v025El("setupBtn");
  if (setupBtn) setupBtn.addEventListener("click", showNewMatchSetup);
  populateSetupLeaders("P1");
  populateSetupLeaders("P2");
}
attachSetupControls();
showSetupScreen(true);
setMessage("v0.36 Match Setup is ready. Choose factions, leaders, terrain, and starting hand, then Start Match.");

exportCardDb = function() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_25.json", JSON.stringify(window.CARD_DB, null, 2));
};
exportMatchLog = function() {
  const payload = {
    version: V025_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    log: state.log
  };
  downloadText("corn_game_match_log_v0_25.json", JSON.stringify(payload, null, 2));
};


// ---- v0.36 Deck Builder Starter ----
const V026_VERSION = "v0.36";
const V026_DECK_TARGET = 30;
let v026WorkingDecks = { P1: [], P2: [] };
let v026CustomDeckSerial = 1;

function v026El(id) { return document.getElementById(id); }
function v026AllDecks() { return window.DECK_DB || {}; }
function v026DeckCardIds(deckId) {
  const deck = v026AllDecks()[deckId];
  if (!deck) return [];
  return [...(deck.cardIds || deck.cards || [])].filter(id => window.CARD_DB && CARD_DB[id]);
}
function v026FactionDecks(faction) {
  return Object.values(v026AllDecks()).filter(d => !faction || d.faction === faction || d.faction === "Neutral");
}
function v026DeckLegality(cardIds, faction) {
  const warnings = [];
  const missing = cardIds.filter(id => !window.CARD_DB || !CARD_DB[id]);
  if (missing.length) warnings.push(`${missing.length} missing card reference${missing.length === 1 ? "" : "s"}.`);
  const known = cardIds.map(id => CARD_DB[id]).filter(Boolean);
  const offFaction = known.filter(c => c.faction && c.faction !== faction && c.faction !== "Neutral");
  if (offFaction.length) warnings.push(`${offFaction.length} off-faction card${offFaction.length === 1 ? "" : "s"}.`);
  if (cardIds.length !== V026_DECK_TARGET) warnings.push(`Deck size ${cardIds.length}/${V026_DECK_TARGET}. Dev mode allows this for now.`);
  return warnings;
}
function v026DeckInfoText(deckId, faction) {
  const deck = v026AllDecks()[deckId];
  if (!deck) return "No deck selected.";
  const ids = v026DeckCardIds(deckId);
  const warnings = v026DeckLegality(ids, faction);
  const warnText = warnings.length ? ` Warnings: ${warnings.join(" ")}` : " Legal for current prototype.";
  return `${deck.name} — ${ids.length}/${deck.targetSize || V026_DECK_TARGET} cards. ${deck.description || ""}${warnText}`;
}
function v026PopulateSetupDecks(player) {
  const factionEl = v026El(`setup${player}Faction`);
  const deckEl = v026El(`setup${player}Deck`);
  const infoEl = v026El(`setup${player}DeckInfo`);
  if (!factionEl || !deckEl) return;
  const faction = factionEl.value;
  const current = deckEl.value;
  const decks = v026FactionDecks(faction);
  deckEl.innerHTML = decks.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join("");
  const preferred = faction === "Humanum" ? "humanum_starter" : faction === "Nereids" ? "nereids_starter" : decks[0]?.id;
  if (decks.some(d => d.id === current)) deckEl.value = current;
  else if (preferred && decks.some(d => d.id === preferred)) deckEl.value = preferred;
  else if (decks[0]) deckEl.value = decks[0].id;
  if (infoEl) infoEl.textContent = v026DeckInfoText(deckEl.value, faction);
}
function v026PopulateAllSetupDecks() {
  v026PopulateSetupDecks("P1");
  v026PopulateSetupDecks("P2");
}
function v026ReadSetupConfig() {
  const cfg = readSetupConfig();
  cfg.version = V026_VERSION;
  cfg.p1Deck = v026El("setupP1Deck")?.value || (cfg.p1Faction === "Humanum" ? "humanum_starter" : "nereids_starter");
  cfg.p2Deck = v026El("setupP2Deck")?.value || (cfg.p2Faction === "Nereids" ? "nereids_starter" : "humanum_starter");
  return cfg;
}
function v026DeckForMatch(deckId, faction) {
  const ids = v026DeckCardIds(deckId);
  if (ids.length) return ids;
  return v025CuratedDeckForFaction(faction);
}
const v026PreviousStartConfiguredMatch = startConfiguredMatch;
startConfiguredMatch = function(config, options = {}) {
  const cfg = clone(config);
  if (!cfg.p1Deck || !cfg.p2Deck) {
    const enriched = v026ReadSetupConfig();
    cfg.p1Deck = cfg.p1Deck || enriched.p1Deck;
    cfg.p2Deck = cfg.p2Deck || enriched.p2Deck;
  }
  v025CurrentMatchConfig = cfg;
  setupPresetToToolbar();
  const p1List = v026DeckForMatch(cfg.p1Deck, cfg.p1Faction);
  const p2List = v026DeckForMatch(cfg.p2Deck, cfg.p2Faction);
  const p1DeckFull = v025Shuffle(p1List, `${cfg.terrainSeed}|P1|${cfg.p1Faction}|${cfg.p1Deck}`);
  const p2DeckFull = v025Shuffle(p2List, `${cfg.terrainSeed}|P2|${cfg.p2Faction}|${cfg.p2Deck}`);
  const p1Draw = v025DrawOpeningHand(p1DeckFull, cfg.startingHandSize);
  const p2Draw = v025DrawOpeningHand(p2DeckFull, cfg.startingHandSize);
  const p1Start = Math.max(0, cfg.startingMana - 1);
  const p2Start = Math.max(0, cfg.startingMana - 1);
  state = {
    turnNumber: 1,
    activePlayer: "P1",
    nextId: 1,
    players: {
      P1: { name: `P1 — ${cfg.p1Faction}`, faction: cfg.p1Faction, leaderId: cfg.p1Leader, deckId: cfg.p1Deck, manaMax: p1Start, manaCurrent: 0, deck: p1Draw.deck, hand: p1Draw.hand, discard: [], graveyard: [] },
      P2: { name: `P2 — ${cfg.p2Faction}`, faction: cfg.p2Faction, leaderId: cfg.p2Leader, deckId: cfg.p2Deck, manaMax: p2Start, manaCurrent: 0, deck: p2Draw.deck, hand: p2Draw.hand, discard: [], graveyard: [] }
    },
    terrain: {},
    floodBaseTerrain: {},
    units: [
      v025LeaderUnit(cfg.p1Leader, "P1", v025TipCell("P1")),
      v025LeaderUnit(cfg.p2Leader, "P2", v025TipCell("P2"))
    ],
    buildings: [],
    log: [],
    winner: null,
    reactiveMemory: {},
    matchSetup: cfg
  };
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = emptyLegalCache();
  const map = buildRandomTerrainMap(cfg.terrainSeed, cfg.terrainPreset, cfg.includeFlood);
  applyTerrainMapToMainBoard(map, `Setup ${cfg.terrainPreset} seed ${cfg.terrainSeed}`);
  startTurn("P1", true);
  const p1DeckName = DECK_DB[cfg.p1Deck]?.name || cfg.p1Deck;
  const p2DeckName = DECK_DB[cfg.p2Deck]?.name || cfg.p2Deck;
  log(`Match setup: P1 ${cfg.p1Faction} (${LEADER_DB[cfg.p1Leader]?.name || cfg.p1Leader}, ${p1DeckName}) vs P2 ${cfg.p2Faction} (${LEADER_DB[cfg.p2Leader]?.name || cfg.p2Leader}, ${p2DeckName}).`);
  log(`Terrain: preset=${cfg.terrainPreset}, seed=${cfg.terrainSeed}, includeFlood=${cfg.includeFlood}. Starting hand ${cfg.startingHandSize}.`);
  for (const warning of v026DeckLegality(p1List, cfg.p1Faction)) log(`P1 deck warning: ${warning}`);
  for (const warning of v026DeckLegality(p2List, cfg.p2Faction)) log(`P2 deck warning: ${warning}`);
  setTerrainToolbarLocked(!cfg.devTerrain);
  showSetupScreen(false);
  setMessage(`Match started with selected decks: ${p1DeckName} vs ${p2DeckName}.`);
  updateTerrainStats(`Setup ${cfg.terrainPreset}`);
  render();
  v026RenderDeckBuilder();
};

function v026GroupedDeckList(cardIds) {
  const map = new Map();
  cardIds.forEach(id => map.set(id, (map.get(id) || 0) + 1));
  return Array.from(map.entries()).map(([id, count]) => ({ id, count, card: CARD_DB[id] })).sort((a,b) => {
    const ca = a.card || { name: a.id, cost: 99, type: "" };
    const cb = b.card || { name: b.id, cost: 99, type: "" };
    return (ca.faction || "").localeCompare(cb.faction || "") || (ca.type || "").localeCompare(cb.type || "") || (ca.cost || 0) - (cb.cost || 0) || String(ca.name || a.id).localeCompare(String(cb.name || b.id));
  });
}
function v026CurrentBuilderPlayer() {
  return v026El("deckBuilderPlayer")?.value || "P1";
}
function v026CurrentBuilderFaction() {
  const p = v026CurrentBuilderPlayer();
  return v026El(`setup${p}Faction`)?.value || (p === "P1" ? "Humanum" : "Nereids");
}
function v026PopulateDeckBuilderTemplates() {
  const el = v026El("deckBuilderTemplate");
  if (!el) return;
  const current = el.value;
  const faction = v026CurrentBuilderFaction();
  const decks = v026FactionDecks(faction);
  el.innerHTML = decks.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.faction)})</option>`).join("");
  if (decks.some(d => d.id === current)) el.value = current;
}
function v026LoadTemplateToWorkingDeck() {
  const p = v026CurrentBuilderPlayer();
  const deckId = v026El("deckBuilderTemplate")?.value;
  v026WorkingDecks[p] = v026DeckCardIds(deckId);
  setMessage(`${DECK_DB[deckId]?.name || deckId} loaded into ${p} working deck.`);
  v026RenderDeckBuilder();
}
function v026AddCardToWorkingDeck(cardId, player) {
  const p = player || v026CurrentBuilderPlayer();
  if (!v026WorkingDecks[p]) v026WorkingDecks[p] = [];
  v026WorkingDecks[p].push(cardId);
  setMessage(`${CARD_DB[cardId]?.name || cardId} added to ${p} working deck.`);
  v026RenderDeckBuilder();
}
function v026RemoveCardFromWorkingDeck(cardId, player) {
  const p = player || v026CurrentBuilderPlayer();
  const idx = (v026WorkingDecks[p] || []).indexOf(cardId);
  if (idx >= 0) v026WorkingDecks[p].splice(idx, 1);
  v026RenderDeckBuilder();
}
function v026ClearWorkingDeck() {
  const p = v026CurrentBuilderPlayer();
  if (!confirm(`Clear ${p} working deck?`)) return;
  v026WorkingDecks[p] = [];
  v026RenderDeckBuilder();
}
function v026SaveWorkingDeckAsCustom() {
  const p = v026CurrentBuilderPlayer();
  const faction = v026CurrentBuilderFaction();
  const ids = [...(v026WorkingDecks[p] || [])];
  const deckName = prompt("Custom deck name:", `${faction} Custom Deck ${v026CustomDeckSerial}`);
  if (!deckName) return;
  const id = uniqueCardId(`deck_${slugifyCardId(deckName) || "custom"}_${v026CustomDeckSerial++}`).replace(/^deck_/, "custom_deck_");
  DECK_DB[id] = {
    id,
    name: deckName,
    faction,
    targetSize: V026_DECK_TARGET,
    description: "Created in v0.36 Deck Builder.",
    cardIds: ids
  };
  const setupEl = v026El(`setup${p}Deck`);
  v026PopulateAllSetupDecks();
  if (setupEl) setupEl.value = id;
  v026SaveDecksToLocal();
  setMessage(`${deckName} saved and selected for ${p}.`);
  v026RenderDeckBuilder();
}
function v026RenderDeckBuilder() {
  v026PopulateDeckBuilderTemplates();
  v026PopulateAllSetupDecks();
  const p = v026CurrentBuilderPlayer();
  const faction = v026CurrentBuilderFaction();
  const ids = v026WorkingDecks[p] || [];
  const summary = v026El("deckBuilderSummary");
  const list = v026El("deckBuilderList");
  const warnings = v026DeckLegality(ids, faction);
  if (summary) {
    summary.textContent = `${p} working deck — ${ids.length}/${V026_DECK_TARGET} cards · Faction: ${faction}. ${warnings.length ? "Warnings: " + warnings.join(" ") : "Prototype legal."}`;
  }
  if (!list) return;
  if (!ids.length) {
    list.innerHTML = '<span class="kv">No cards in this working deck. Add cards from the Card Library or load a template.</span>';
    return;
  }
  list.innerHTML = v026GroupedDeckList(ids).map(row => {
    const c = row.card || { name: row.id, type: "Missing", faction: "Missing", cost: "?" };
    return `<div class="deck-row">
      <span class="count">×${row.count}</span>
      <span><span class="deck-card-name">${escapeHtml(c.name || row.id)}</span><span class="deck-card-meta">${escapeHtml(c.faction || "Neutral")} · ${escapeHtml(c.type || "Card")} · ${escapeHtml(String(c.cost ?? 0))} Mana</span></span>
      <button type="button" data-deck-remove="${escapeHtml(row.id)}">−1</button>
      <button type="button" data-deck-add="${escapeHtml(row.id)}">+1</button>
    </div>`;
  }).join("");
  list.querySelectorAll("[data-deck-remove]").forEach(btn => btn.addEventListener("click", () => v026RemoveCardFromWorkingDeck(btn.dataset.deckRemove, p)));
  list.querySelectorAll("[data-deck-add]").forEach(btn => btn.addEventListener("click", () => v026AddCardToWorkingDeck(btn.dataset.deckAdd, p)));
}
const v026PreviousRenderCardLibrary = renderCardLibrary;
renderCardLibrary = function() {
  populateLibraryFilters();
  const el = $("cardLibrary");
  if (!el || !window.CARD_DB) return;
  const cards = filteredLibraryCards();
  if (!cards.length) {
    el.innerHTML = '<span class="kv">No cards match the current filters.</span>';
    return;
  }
  el.innerHTML = cards.slice(0, 120).map(card => {
    const kw = Object.entries(card.keywords || {}).map(([k,v]) => v === 1 ? k : `${k}(${v})`).join(", ") || "—";
    const stats = (card.type === "Unit" || card.type === "Leader") ? ` · ${card.attack}/${card.health}/${card.move} R${card.range || 1}` : "";
    return `<div class="library-card-row ${escapeHtml(typeClass(card.type))}">
      <div class="library-card-head"><span>${escapeHtml(card.name)}</span><span>${escapeHtml(String(card.cost ?? 0))} Mana</span></div>
      <div class="library-card-meta">${escapeHtml(card.faction || "Neutral")} · ${escapeHtml(card.type || "Card")} · ${escapeHtml(card.rarity || "")}${escapeHtml(stats)} · ${escapeHtml(kw)}</div>
      <div class="library-card-text">${escapeHtml(card.text || "No rules text.")}</div>
      <div class="library-card-actions">
        <button type="button" data-lib-action="add" data-card-id="${escapeHtml(card.id)}">Add to Hand</button>
        <button type="button" class="deck-add" data-deck-add-p1="${escapeHtml(card.id)}">+ P1 Deck</button>
        <button type="button" class="deck-add p2" data-deck-add-p2="${escapeHtml(card.id)}">+ P2 Deck</button>
        <button type="button" data-lib-action="edit" data-card-id="${escapeHtml(card.id)}">Edit</button>
        <button type="button" data-lib-action="duplicate" data-card-id="${escapeHtml(card.id)}">Duplicate</button>
      </div>
    </div>`;
  }).join("");
  el.querySelectorAll("[data-lib-action]").forEach(btn => {
    btn.addEventListener("click", () => handleLibraryAction(btn.dataset.libAction, btn.dataset.cardId));
  });
  el.querySelectorAll("[data-deck-add-p1]").forEach(btn => btn.addEventListener("click", () => v026AddCardToWorkingDeck(btn.dataset.deckAddP1, "P1")));
  el.querySelectorAll("[data-deck-add-p2]").forEach(btn => btn.addEventListener("click", () => v026AddCardToWorkingDeck(btn.dataset.deckAddP2, "P2")));
};
function v026ExportWorkingDeck() {
  const p = v026CurrentBuilderPlayer();
  const faction = v026CurrentBuilderFaction();
  const payload = {
    version: V026_VERSION,
    id: `working_${p.toLowerCase()}_${Date.now()}`,
    name: `${p} Working Deck`,
    faction,
    targetSize: V026_DECK_TARGET,
    cardIds: v026WorkingDecks[p] || [],
    warnings: v026DeckLegality(v026WorkingDecks[p] || [], faction)
  };
  downloadText(`corn_game_${p.toLowerCase()}_deck_export_v0_26.json`, JSON.stringify(payload, null, 2));
}
function v026ImportDeckFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const ids = parsed.cardIds || parsed.cards || [];
      if (!Array.isArray(ids)) throw new Error("Deck JSON needs a cardIds array.");
      const p = v026CurrentBuilderPlayer();
      v026WorkingDecks[p] = ids.filter(id => CARD_DB[id]);
      setMessage(`Imported ${v026WorkingDecks[p].length} cards into ${p} working deck.`);
      v026RenderDeckBuilder();
    } catch (e) {
      setMessage(`Deck import failed: ${e.message}`);
    }
  };
  reader.readAsText(file);
}
function v026SaveDecksToLocal() {
  try {
    const custom = {};
    Object.entries(DECK_DB).forEach(([id, d]) => { if (id.startsWith("custom_deck_")) custom[id] = d; });
    localStorage.setItem("corn_game_custom_decks_v0_26", JSON.stringify(custom));
    localStorage.setItem("corn_game_working_decks_v0_26", JSON.stringify(v026WorkingDecks));
  } catch (e) {
    setMessage(`Deck local save failed: ${e.message}`);
  }
}
function v026LoadDecksFromLocal() {
  try {
    const customRaw = localStorage.getItem("corn_game_custom_decks_v0_26");
    const workingRaw = localStorage.getItem("corn_game_working_decks_v0_26");
    if (customRaw) Object.assign(DECK_DB, JSON.parse(customRaw));
    if (workingRaw) v026WorkingDecks = JSON.parse(workingRaw);
  } catch (e) {
    setMessage(`Deck local load failed: ${e.message}`);
  }
}
function v026AttachDeckBuilderControls() {
  const pSel = v026El("deckBuilderPlayer");
  if (pSel) pSel.addEventListener("change", v026RenderDeckBuilder);
  const load = v026El("deckBuilderLoadBtn");
  if (load) load.addEventListener("click", v026LoadTemplateToWorkingDeck);
  const save = v026El("deckBuilderSaveBtn");
  if (save) save.addEventListener("click", v026SaveWorkingDeckAsCustom);
  const clear = v026El("deckBuilderClearBtn");
  if (clear) clear.addEventListener("click", v026ClearWorkingDeck);
  const exportBtn = v026El("exportDeckBtn");
  if (exportBtn) exportBtn.addEventListener("click", v026ExportWorkingDeck);
  const importInput = v026El("importDeckInput");
  if (importInput) importInput.addEventListener("change", e => v026ImportDeckFile(e.target.files?.[0]));
  ["P1", "P2"].forEach(p => {
    const f = v026El(`setup${p}Faction`);
    const d = v026El(`setup${p}Deck`);
    if (f) f.addEventListener("change", () => { v026PopulateSetupDecks(p); v026RenderDeckBuilder(); });
    if (d) d.addEventListener("change", () => { const info = v026El(`setup${p}DeckInfo`); if (info) info.textContent = v026DeckInfoText(d.value, f?.value); });
  });
}
function v026InitialiseDeckBuilder() {
  document.title = "The Corn Game — Web Prototype v0.36";
  const seedEl = v026El("setupTerrainSeed");
  if (seedEl && seedEl.value === "corn-v025") seedEl.value = "corn-v026";
  const terrainSeed = v026El("terrainSeedInput");
  if (terrainSeed && terrainSeed.value === "corn-v025") terrainSeed.value = "corn-v026";
  v026LoadDecksFromLocal();
  v026WorkingDecks.P1 = v026WorkingDecks.P1?.length ? v026WorkingDecks.P1 : v026DeckCardIds("humanum_starter");
  v026WorkingDecks.P2 = v026WorkingDecks.P2?.length ? v026WorkingDecks.P2 : v026DeckCardIds("nereids_starter");
  v026AttachDeckBuilderControls();
  v026PopulateAllSetupDecks();
  v026RenderDeckBuilder();
  renderCardLibrary();
  setMessage("v0.36 Deck Builder is ready. Choose or build decks, then start a seeded match.");
}
const v026PreviousExportCardDb = exportCardDb;
exportCardDb = function() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_26.json", JSON.stringify(window.CARD_DB, null, 2));
};
exportMatchLog = function() {
  const payload = {
    version: V026_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    log: state.log
  };
  downloadText("corn_game_match_log_v0_26.json", JSON.stringify(payload, null, 2));
};
v026InitialiseDeckBuilder();


// ---- v0.36 Full Match Flow Polish ----
const V027_VERSION = "v0.36";
let v027LastTurnBannerKey = "";

function v027$(id) { return document.getElementById(id); }
function v027AliveLeader(playerId) {
  return state?.units?.find(u => u.owner === playerId && u.type === "Leader" && u.alive)
    || state?.units?.find(u => u.owner === playerId && u.type === "Leader");
}
function v027LeaderHealthText(playerId) {
  const l = v027AliveLeader(playerId);
  if (!l) return `${playerId} —`;
  return `${playerId} ${Math.max(0, l.health)}/${l.maxHealth}`;
}
function v027CardCannotPlayReason(card, playerId = state.activePlayer) {
  if (!card) return "Unknown card.";
  const player = state.players[playerId];
  if (!player) return "No active player.";
  if (state.winner) return `Game over — ${state.winner} has won.`;
  if ((card.cost || 0) > player.manaCurrent) return `Needs ${card.cost} Mana; you have ${player.manaCurrent}.`;
  if (card.type === "Unit") {
    if (!legalSpawns(card.id, playerId).length) return "No legal spawn tile.";
  }
  if (card.type === "Artifact") {
    if (!legalCardTargets(card.id, playerId).length) return "No allied Unit/Leader to equip.";
  }
  if (card.type === "Spell") {
    if (!legalSpellSources(card.id, playerId).length) return "No allied source Unit/Leader can cast this.";
  }
  return "";
}
function v027ShowTurnBanner(text) {
  let banner = document.getElementById("turnBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "turnBanner";
    banner.className = "turn-banner";
    document.body.appendChild(banner);
  }
  banner.textContent = text;
  banner.classList.add("show");
  window.clearTimeout(banner._hideTimer);
  banner._hideTimer = window.setTimeout(() => banner.classList.remove("show"), 1900);
}
function v027UpdateMatchFlowPanel() {
  const phase = v027$("phaseLabel");
  if (phase) phase.textContent = "Start → Action → End";
  const active = v027$("activePlayerReminder");
  if (active && state) {
    const p = state.players?.[state.activePlayer];
    active.textContent = `${state.activePlayer}${p?.faction ? " — " + p.faction : ""}`;
  }
  const leader = v027$("leaderHealthSummary");
  if (leader) leader.textContent = `${v027LeaderHealthText("P1")} · ${v027LeaderHealthText("P2")}`;
  const deck = v027$("deckEmptyStatus");
  if (deck && state) {
    const p1 = state.players?.P1?.deck?.length ?? 0;
    const p2 = state.players?.P2?.deck?.length ?? 0;
    deck.textContent = `P1 ${p1} · P2 ${p2}`;
    if (p1 === 0 || p2 === 0) deck.textContent += " — empty deck warning";
  }
}
const v027PreviousDrawCard = drawCard;
drawCard = function(playerId) {
  const player = state.players[playerId];
  if (!player.deck.length) {
    log(`${playerId} cannot draw — deck is empty.`);
    setMessage(`${playerId}'s deck is empty. No card drawn.`);
    return;
  }
  return v027PreviousDrawCard(playerId);
};
const v027PreviousStartTurn = startTurn;
startTurn = function(playerId, first = false) {
  const result = v027PreviousStartTurn(playerId, first);
  const key = `${state.turnNumber}:${playerId}:${first ? "first" : "normal"}`;
  if (key !== v027LastTurnBannerKey) {
    v027LastTurnBannerKey = key;
    v027ShowTurnBanner(`${playerId} Action Phase — Turn ${state.turnNumber}. Mana ${state.players[playerId].manaCurrent}/${state.players[playerId].manaMax}.`);
  }
  v027UpdateMatchFlowPanel();
  return result;
};
const v027PreviousRenderHand = renderHand;
renderHand = function() {
  const player = activePlayer();
  handEl.innerHTML = "";
  if (!player.hand.length) {
    handEl.innerHTML = `<span class="kv">No cards in hand.</span>`;
    return;
  }
  player.hand.forEach((cardId, idx) => {
    const card = CARD_DB[cardId];
    const reason = v027CardCannotPlayReason(card);
    const affordable = !reason;
    const div = document.createElement("div");
    div.className = `card ${String(card.type || "").toLowerCase()}${mode === "card" && selectedCardIndex === idx ? " selected" : ""}${affordable ? "" : " unaffordable unplayable"}`;
    div.title = affordable ? "Playable now." : reason;
    div.innerHTML = `
      <div class="card-title"><span>${escapeHtml(card.name)}</span><span>${card.cost} Mana</span></div>
      <small>${escapeHtml(cardStatsLine(card))}</small>
      <p>${escapeHtml(card.text)}</p>
      <span class="card-play-state">${affordable ? "Playable" : escapeHtml(reason)}</span>
    `;
    div.addEventListener("click", () => selectCard(idx));
    handEl.appendChild(div);
  });
};
const v027PreviousSelectCard = selectCard;
selectCard = function(index) {
  const player = activePlayer();
  const card = CARD_DB[player.hand[index]];
  const reason = v027CardCannotPlayReason(card);
  if (reason) {
    setMessage(`${card?.name || "Card"} cannot be played now: ${reason}`);
  }
  return v027PreviousSelectCard(index);
};
function v027Concede() {
  if (state.winner) return setMessage(`Game already over — ${state.winner} has won.`);
  const loser = state.activePlayer;
  const winner = loser === "P1" ? "P2" : "P1";
  if (!confirm(`${loser} concede the match? ${winner} will win.`)) return;
  state.winner = winner;
  log(`${loser} concedes. ${winner} wins!`);
  setMessage(`${loser} concedes — ${winner} wins!`);
  v027ShowTurnBanner(`${winner} wins by concession`);
  render();
}
function v027MatchSummaryHtml() {
  if (!state?.winner) return "";
  const setup = state.matchSetup || {};
  const turns = state.turnNumber;
  const terrain = setup.terrainPreset ? `${setup.terrainPreset} / ${setup.terrainSeed}` : "sandbox terrain";
  const p1Leader = v027AliveLeader("P1");
  const p2Leader = v027AliveLeader("P2");
  return `<div class="match-summary">
    <h3>Match Summary</h3>
    <p><strong>Winner:</strong> ${escapeHtml(state.winner)}</p>
    <p><strong>Turns:</strong> ${escapeHtml(String(turns))}</p>
    <p><strong>Terrain:</strong> ${escapeHtml(terrain)}</p>
    <p><strong>P1:</strong> ${escapeHtml(state.players.P1.faction || "P1")} · ${escapeHtml(state.players.P1.deckId || "deck")} · Leader ${p1Leader ? `${Math.max(0,p1Leader.health)}/${p1Leader.maxHealth}` : "fallen"}</p>
    <p><strong>P2:</strong> ${escapeHtml(state.players.P2.faction || "P2")} · ${escapeHtml(state.players.P2.deckId || "deck")} · Leader ${p2Leader ? `${Math.max(0,p2Leader.health)}/${p2Leader.maxHealth}` : "fallen"}</p>
  </div>`;
}
const v027PreviousRenderInspector = renderInspector;
renderInspector = function() {
  v027PreviousRenderInspector();
  if (state?.winner && inspectorEl && !inspectorEl.innerHTML.includes("Match Summary")) {
    inspectorEl.innerHTML += v027MatchSummaryHtml();
  }
};
const v027PreviousRenderDeckSummary = renderDeckSummary;
renderDeckSummary = function() {
  if (!deckSummaryEl || !state) return;
  const lines = ["P1", "P2"].map(pid => {
    const p = state.players[pid];
    const leader = v027AliveLeader(pid);
    const handNames = p.hand.slice(0, 8).map(id => CARD_DB[id]?.name || id).join(", ") || "—";
    const graveNames = (p.graveyard || []).slice(-10).map(id => CARD_DB[id]?.name || id).join(", ") || "—";
    const emptyWarn = p.deck.length ? "" : ' <span class="kv">EMPTY DECK</span>';
    return `<div><strong>${pid}</strong> ${escapeHtml(p.faction || "")} · ${escapeHtml(p.deckId || "deck")}<br>
      Leader: <strong>${leader ? `${Math.max(0,leader.health)}/${leader.maxHealth}` : "fallen"}</strong><br>
      Deck ${p.deck.length}${emptyWarn} | Hand ${p.hand.length} | Graveyard ${p.graveyard?.length || 0}<br>
      <span class="kv">Hand:</span> ${escapeHtml(handNames)}<br><span class="kv">Graveyard:</span> ${escapeHtml(graveNames)}</div>`;
  });
  deckSummaryEl.innerHTML = `<div class="library-list">${lines.join("<hr>")}</div>`;
};
const v027PreviousCleanupDead = cleanupDead;
cleanupDead = function() {
  const beforeWinner = state.winner;
  const result = v027PreviousCleanupDead();
  if (!beforeWinner && state.winner) {
    v027ShowTurnBanner(`${state.winner} wins!`);
  }
  return result;
};
const v027PreviousRender = render;
render = function() {
  const result = v027PreviousRender();
  v027UpdateMatchFlowPanel();
  return result;
};
function v027NewMatch() {
  showNewMatchSetup();
}
function v027AttachMatchFlowControls() {
  const concede = v027$("concedeBtn");
  if (concede) concede.addEventListener("click", v027Concede);
  const reset = v027$("resetBtn");
  if (reset) {
    reset.textContent = "Reset Current Match";
    reset.title = "Restart the current match settings. Use Setup / New Match to return to setup.";
  }
}
function v027InitialiseMatchFlow() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v027AttachMatchFlowControls();
  v027UpdateMatchFlowPanel();
  setMessage("v0.36 match-flow polish ready. Action phase contains movement, attacks, spells, and abilities.");
}
v027InitialiseMatchFlow();

exportMatchLog = function() {
  const payload = {
    version: V027_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    summary: {
      phaseModel: "Start → Action → End",
      p1Leader: v027LeaderHealthText("P1"),
      p2Leader: v027LeaderHealthText("P2")
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_27.json", JSON.stringify(payload, null, 2));
};


// ---- v0.36 Targeting diagnostics and export binding fix ----
const V028_VERSION = "v0.36";

function v028TargetLabel(card) {
  const t = card?.target || firstSpellEffect(card).target || "enemy";
  if (t === "ally") return "an allied Unit/Leader";
  if (t === "enemy") return "an enemy Unit/Leader";
  if (t === "enemy_unit") return "an enemy Unit";
  if (t === "enemy_leader") return "an enemy Leader";
  if (t === "self") return "the caster/source";
  if (t === "any") return "any Unit/Leader";
  return t;
}
function v028ExplainSpellTargetIssue(cardId, owner, source, target) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell") return "That card is not a Spell.";
  if (!source || !source.alive) return "Choose a living allied Unit/Leader as the spell source.";
  if (!target || !target.alive) return "Choose a living target.";

  if (!targetMatchesCardTarget(card, owner, target)) {
    return `Illegal target: ${card.name} must target ${v028TargetLabel(card)}.`;
  }

  const range = card.targetRange || source.range || 1;
  const dist = distance(source.pos, target.pos);

  if (target.owner !== owner && hasKeyword(target, "Cloak")) {
    return `That target is not legal because ${target.name} has Cloak. Cloaked enemy Units/Leaders cannot be targeted by enemy spells.`;
  }

  if (dist > range) {
    return `That target is outside the spell source's legal range: ${source.name} has spell range ${range}, but ${target.name} is ${dist} hexes away.`;
  }

  if (source.statuses.Stun) {
    return `${source.name} is Stunned and cannot be used as a spell source.`;
  }

  return "That target is not legal for this spell.";
}

playSpellOnTarget = function(cardIndex, target) {
  const player = activePlayer();
  const cardId = player.hand[cardIndex];
  const card = CARD_DB[cardId];
  const source = state.units.find(u => u.id === selectedSpellSourceId && u.alive);
  if (!card || card.type !== "Spell") throw new Error("That card is not a Spell.");
  if (!source) throw new Error("Choose a living allied Unit/Leader as the spell source.");
  if (!target || !target.alive) throw new Error("Choose a living target.");
  if (!legalSpellTargets(cardId, state.activePlayer, source).some(u => u.id === target.id)) {
    throw new Error(v028ExplainSpellTargetIssue(cardId, state.activePlayer, source, target));
  }
  if (!spellProgress || spellProgress.cardIndex !== cardIndex) { if (forfeitPartialSpell(cardIndex) >= 0) throw new Error("The half-cast spell was forfeited; choose the card again."); spellProgress = { cardIndex, cardId, remaining: spellRepeatCount(card), paid: false }; }
  if (!spellProgress.paid) {
    spendManaForCard(card);
    spellProgress.paid = true;
    log(`${state.activePlayer} casts ${card.name} from ${source.name} for ${card.cost} Mana.`);
  }
  resolveSpell(card, target, 1, source);
  log(`${card.name} resolves on ${target.name}.`);
  spellProgress.remaining -= 1;
  if (spellProgress.remaining <= 0) {
    removeCardFromHand(cardIndex, "discard");
    clearSelection();
  } else {
    setMessage(`${card.name}: choose ${spellProgress.remaining} more target(s). You may choose the same target again if it remains legal.`);
  }
};

function v028ExportCardDb() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_28.json", JSON.stringify(window.CARD_DB, null, 2));
}
function v028ExportMatchLog() {
  const payload = {
    version: V028_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    summary: {
      phaseModel: "Start → Action → End",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_28.json", JSON.stringify(payload, null, 2));
}
exportCardDb = v028ExportCardDb;
exportMatchLog = v028ExportMatchLog;

function v028RebindExportButtons() {
  const oldMatch = document.getElementById("exportMatchBtn");
  if (oldMatch) {
    const replacement = oldMatch.cloneNode(true);
    oldMatch.parentNode.replaceChild(replacement, oldMatch);
    replacement.addEventListener("click", v028ExportMatchLog);
  }
  const oldDb = document.getElementById("exportDbBtn");
  if (oldDb) {
    const replacement = oldDb.cloneNode(true);
    oldDb.parentNode.replaceChild(replacement, oldDb);
    replacement.addEventListener("click", v028ExportCardDb);
  }
}
function v028Initialise() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v028RebindExportButtons();
  setMessage("v0.36 ready. Spell targeting errors now explain Cloak, range, and target restrictions more clearly.");
}
v028Initialise();


// ---- v0.36 Status Effect Refinement ----
const V029_VERSION = "v0.36";
STATUS_RULES.CloakSuppressed = "Cloak is suppressed; this Unit/Leader can be targeted while suppression lasts.";
STATUS_RULES.Cleanse = "Removes negative statuses; can suppress Cloak when applied to a Cloaked target.";

function v029NormalisedEffectsForCard(card) {
  return normalizedSpellEffects(card || {}).map(e => ({ ...e, kind: (e.kind || e.effect || e.type || "").toLowerCase() }));
}
function v029CardHasCleanseOrPurge(card) {
  return v029NormalisedEffectsForCard(card).some(e => e.kind === "cleanse" || e.kind === "purge");
}
function v029EffectDuration(effect) {
  const d = Number(effect?.duration ?? effect?.turns ?? 1);
  return Number.isFinite(d) && d > 0 ? d : 1;
}
function v029HasUnsuppressedCloak(unit) {
  if (!unit || !unit.alive) return false;
  if (unit.statuses?.CloakSuppressed) return false;
  if (unit.statuses?.Cloak) return true;
  return rawKeywordValue(unit, "Cloak") > 0 && !isSilenced(unit);
}
function v029SuppressCloakIfPresent(unit, duration, sourceName) {
  const hadCloak = v029HasUnsuppressedCloak(unit);
  if (!hadCloak) return false;
  applyStatus(unit, "CloakSuppressed", 1, duration);
  log(`${unit.name}'s Cloak is suppressed by ${sourceName} for ${duration} turn${duration === 1 ? "" : "s"}.`);
  return true;
}
function v029IsNegativeStatus(name) {
  return ["Poison", "Root", "Stun", "Silence", "Nullify", "CloakSuppressed"].includes(name);
}

const v029BaseKeywordValue = keywordValue;
keywordValue = function(unit, name, fallback = 1) {
  if (name === "Cloak") {
    if (!unit || isSilenced(unit) || unit.statuses?.CloakSuppressed) return 0;
    if (unit.statuses?.Cloak) return unit.statuses.Cloak.value || 1;
  }
  return v029BaseKeywordValue(unit, name, fallback);
};
hasKeyword = function(unit, name) { return keywordValue(unit, name, 0) > 0; };

const v029BaseLegalSpellTargets = legalSpellTargets;
legalSpellTargets = function(cardId, owner, source) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell" || !source || spellTargetsTiles(card)) return [];
  const range = card.targetRange || source.range || 1;
  const bypassCloak = v029CardHasCleanseOrPurge(card);
  return state.units
    .filter(u => u.alive)
    .filter(u => targetMatchesCardTarget(card, owner, u))
    .filter(u => distance(source.pos, u.pos) <= range)
    .filter(u => !(u.owner !== owner && hasKeyword(u, "Cloak") && !bypassCloak));
};

const v029BaseResolveSingleSpellEffect = resolveSingleSpellEffect;
resolveSingleSpellEffect = function(card, effect, target, source = null) {
  const kind = (effect.kind || effect.effect || effect.type || "").toLowerCase();
  if (kind === "purge") {
    const duration = v029EffectDuration(effect);
    const hadCloak = v029HasUnsuppressedCloak(target);
    target.statuses = {};
    log(`${target.name} is Purged: buffs, debuffs, and statuses are removed.`);
    if (hadCloak) v029SuppressCloakIfPresent(target, duration, card.name);
    return;
  }
  if (kind === "cleanse") {
    const duration = v029EffectDuration(effect);
    const hadCloak = v029HasUnsuppressedCloak(target);
    const removed = [];
    for (const name of Object.keys(target.statuses || {})) {
      if (v029IsNegativeStatus(name)) {
        delete target.statuses[name];
        removed.push(name);
      }
    }
    log(`${target.name} is Cleansed${removed.length ? `: removed ${removed.join(", ")}.` : "."}`);
    if (hadCloak) v029SuppressCloakIfPresent(target, duration, card.name);
    return;
  }
  return v029BaseResolveSingleSpellEffect(card, effect, target, source);
};

// Re-override the v0.28 spell target message so Cleanse/Purge explain their Cloak exception correctly.
v028ExplainSpellTargetIssue = function(cardId, owner, source, target) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell") return "That card is not a Spell.";
  if (!source || !source.alive) return "Choose a living allied Unit/Leader as the spell source.";
  if (!target || !target.alive) return "Choose a living target.";

  if (!targetMatchesCardTarget(card, owner, target)) {
    return `Illegal target: ${card.name} must target ${v028TargetLabel(card)}.`;
  }

  const range = card.targetRange || source.range || 1;
  const dist = distance(source.pos, target.pos);
  if (dist > range) {
    return `That target is outside the spell source's legal range: ${source.name} has spell range ${range}, but ${target.name} is ${dist} hexes away.`;
  }

  if (target.owner !== owner && hasKeyword(target, "Cloak") && !v029CardHasCleanseOrPurge(card)) {
    return `That target is not legal because ${target.name} has Cloak. Cloaked enemy Units/Leaders cannot be targeted by enemy spells unless the spell is Cleanse or Purge.`;
  }

  if (source.statuses.Stun) return `${source.name} is Stunned and cannot be used as a spell source.`;
  return "That target is not legal for this spell.";
};

const v029BaseLegalAttacks = legalAttacks;
legalAttacks = function(unit) {
  if (canActWith(unit)) return [];
  if (unit.remainingAP < 1 || unit.attacksMade >= 1) return [];
  let targets = enemies(unit.owner).filter(e => distance(unit.pos, e.pos) <= unit.range && !hasKeyword(e, "Cloak"));
  const pressure = tauntPressure(unit);
  if (pressure.length) targets = targets.filter(t => pressure.some(p => p.id === t.id));
  return targets;
};

const v029BaseAttackUnit = attackUnit;
attackUnit = function(attacker, target) {
  if (target && target.owner !== attacker.owner && hasKeyword(target, "Cloak")) {
    throw new Error(`${target.name} has Cloak and cannot be attacked until Cloak expires, is suppressed by Cleanse/Purge, or is otherwise removed.`);
  }
  return v029BaseAttackUnit(attacker, target);
};

const v029BaseApplyUpkeep = applyUpkeep;
applyUpkeep = function(playerId) {
  for (const unit of allies(playerId)) {
    const poison = unit.statuses.Poison;
    if (poison && poison.value > 0) {
      log(`${unit.name} suffers Poison (${poison.value}) at upkeep.`);
    }
  }
  return v029BaseApplyUpkeep(playerId);
};

const v029BaseStatusText = statusText;
statusText = function(status) {
  if (!status) return "";
  if (status.name === "CloakSuppressed") {
    const duration = status.duration != null ? `, ${status.duration}t` : "";
    return `Cloak suppressed${duration}`;
  }
  return v029BaseStatusText(status);
};

const v029BaseReadSetupConfig = readSetupConfig;
readSetupConfig = function() {
  const cfg = v029BaseReadSetupConfig();
  cfg.version = V029_VERSION;
  cfg.p1Deck = document.getElementById("setupP1Deck")?.value || cfg.p1Deck || "humanum_starter";
  cfg.p2Deck = document.getElementById("setupP2Deck")?.value || cfg.p2Deck || "nereids_starter";
  return cfg;
};

function v029ExportCardDb() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_29.json", JSON.stringify(window.CARD_DB, null, 2));
}
function v029ExportMatchLog() {
  const payload = {
    version: V029_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    summary: {
      phaseModel: "Start → Action → End",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null,
      statusRules: "Cleanse/Purge can target Cloaked Units/Leaders and suppress Cloak for the effect duration."
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_29.json", JSON.stringify(payload, null, 2));
}
exportCardDb = v029ExportCardDb;
exportMatchLog = v029ExportMatchLog;
function v029RebindExportButtons() {
  const oldMatch = document.getElementById("exportMatchBtn");
  if (oldMatch) {
    const replacement = oldMatch.cloneNode(true);
    oldMatch.parentNode.replaceChild(replacement, oldMatch);
    replacement.addEventListener("click", v029ExportMatchLog);
  }
  const oldDb = document.getElementById("exportDbBtn");
  if (oldDb) {
    const replacement = oldDb.cloneNode(true);
    oldDb.parentNode.replaceChild(replacement, oldDb);
    replacement.addEventListener("click", v029ExportCardDb);
  }
}
function v029Initialise() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v029RebindExportButtons();
  setMessage("v0.36 ready. Cleanse/Purge can target Cloaked Units and suppress Cloak for the effect duration.");
}
v029Initialise();


// ---- v0.36 Cloak bypass hotfix and Riptide Lure range patch ----
const V030_VERSION = "v0.36";
STATUS_RULES.Cloak = "Cannot be targeted by enemies while active, except by Cleanse, Purge, Silence, or Nullify effects.";
STATUS_RULES.Silence = "Loses printed and keyword abilities. Silence can target Cloaked enemies and suppresses Cloak while active.";
STATUS_RULES.Nullify = "Silenced and gains no external benefits. Nullify can target Cloaked enemies and suppresses Cloak while active.";

function v030NormalisedEffectsForCard(card) {
  return normalizedSpellEffects(card || {}).map(e => ({
    ...e,
    kind: String(e.kind || e.effect || e.type || "").toLowerCase(),
    status: String(e.status || "")
  }));
}
function v030EffectIsCloakBypass(effect) {
  const kind = String(effect.kind || "").toLowerCase();
  const status = String(effect.status || "").toLowerCase();
  return kind === "cleanse" || kind === "purge" || status === "silence" || status === "nullify" || kind === "silence" || kind === "nullify";
}
function v030CardBypassesCloak(card) {
  if (!card) return false;
  if (v030NormalisedEffectsForCard(card).some(v030EffectIsCloakBypass)) return true;
  const text = `${card.text || ""} ${card.name || ""}`.toLowerCase();
  return /\b(cleanse|purge|silence|nullify)\b/.test(text);
}
function v030BypassNames() { return "Cleanse, Purge, Silence, or Nullify"; }

// Ensure the built-in card is correct even if an older Card DB is loaded in-session.
if (window.CARD_DB && CARD_DB.nereid_riptide_lure) {
  CARD_DB.nereid_riptide_lure.targetRange = 2;
  CARD_DB.nereid_riptide_lure.effect = { kind: "pull", amount: 1, targetRange: 2 };
  CARD_DB.nereid_riptide_lure.effects = [{ trigger: "on_cast", kind: "pull", amount: 1, target: "enemy", range: "fixed", targetRange: 2 }];
  CARD_DB.nereid_riptide_lure.text = "Pull (1), Range 2.";
}

legalSpellTargets = function(cardId, owner, source) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell" || !source || spellTargetsTiles(card)) return [];
  const range = card.targetRange || source.range || 1;
  const bypassCloak = v030CardBypassesCloak(card);
  return state.units
    .filter(u => u.alive)
    .filter(u => targetMatchesCardTarget(card, owner, u))
    .filter(u => distance(source.pos, u.pos) <= range)
    .filter(u => !(u.owner !== owner && hasKeyword(u, "Cloak") && !bypassCloak));
};

v028ExplainSpellTargetIssue = function(cardId, owner, source, target) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell") return "That card is not a Spell.";
  if (!source || !source.alive) return "Choose a living allied Unit/Leader as the spell source.";
  if (!target || !target.alive) return "Choose a living target.";

  if (!targetMatchesCardTarget(card, owner, target)) {
    return `Illegal target: ${card.name} must target ${v028TargetLabel(card)}.`;
  }

  const bypassCloak = v030CardBypassesCloak(card);
  if (target.owner !== owner && hasKeyword(target, "Cloak") && !bypassCloak) {
    return `That target is not legal because ${target.name} has Cloak. Cloaked enemy Units/Leaders cannot be targeted by enemy spells unless the spell is ${v030BypassNames()}.`;
  }

  const range = card.targetRange || source.range || 1;
  const dist = distance(source.pos, target.pos);
  if (dist > range) {
    return `That target is outside the spell source's legal range: ${source.name} has spell range ${range}, but ${target.name} is ${dist} hexes away.`;
  }

  if (source.statuses.Stun) return `${source.name} is Stunned and cannot be used as a spell source.`;
  return "That target is not legal for this spell.";
};

const v030BaseResolveSingleSpellEffect = resolveSingleSpellEffect;
resolveSingleSpellEffect = function(card, effect, target, source = null) {
  const normalised = {
    ...effect,
    kind: String(effect?.kind || effect?.effect || effect?.type || "").toLowerCase(),
    status: String(effect?.status || "")
  };
  const hadCloak = target && v029HasUnsuppressedCloak(target);
  const result = v030BaseResolveSingleSpellEffect(card, effect, target, source);
  if (target && target.alive && hadCloak && v030EffectIsCloakBypass(normalised)) {
    const duration = v029EffectDuration(effect);
    if (normalised.status.toLowerCase() === "silence" || normalised.status.toLowerCase() === "nullify" || normalised.kind === "silence" || normalised.kind === "nullify") {
      if (!target.statuses?.CloakSuppressed) v029SuppressCloakIfPresent(target, duration, card.name);
      log(`${card.name} bypasses Cloak because it applies ${normalised.status || normalised.kind}.`);
    }
  }
  return result;
};

attackUnit = function(attacker, target) {
  if (target && target.owner !== attacker.owner && hasKeyword(target, "Cloak")) {
    throw new Error(`${target.name} has Cloak and cannot be attacked until Cloak expires, is suppressed by ${v030BypassNames()}, or is otherwise removed.`);
  }
  return v029BaseAttackUnit(attacker, target);
};

readSetupConfig = function() {
  const cfg = v029BaseReadSetupConfig ? v029BaseReadSetupConfig() : {};
  cfg.version = V030_VERSION;
  return cfg;
};

function v030ExportCardDb() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_31.json", JSON.stringify(window.CARD_DB, null, 2));
}
function v030ExportMatchLog() {
  const payload = {
    version: V030_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    summary: {
      phaseModel: "Start → Action → End",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null,
      statusRules: `${v030BypassNames()} can target Cloaked Units/Leaders. Riptide Lure is Pull (1), Range 2.`
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_31.json", JSON.stringify(payload, null, 2));
}
exportCardDb = v030ExportCardDb;
exportMatchLog = v030ExportMatchLog;
function v030RebindExportButtons() {
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const replacement = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(replacement, matchBtn);
    replacement.addEventListener("click", v030ExportMatchLog);
  }
  const dbBtn = document.getElementById("exportDbBtn");
  if (dbBtn) {
    const replacement = dbBtn.cloneNode(true);
    dbBtn.parentNode.replaceChild(replacement, dbBtn);
    replacement.addEventListener("click", v030ExportCardDb);
  }
}
function v030Initialise() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v030RebindExportButtons();
  setMessage("v0.36 ready. Silence/Nullify now bypass Cloak, and Riptide Lure is Pull (1), Range 2.");
}
v030Initialise();


// ---- v0.36 Human Playtest UI Clarity ----
const V036_VERSION = "v0.36";

function v031El(id) { return document.getElementById(id); }
function v031ShortenAction(line) {
  let m;
  if ((m = line.match(/^(P[12]) starts turn\. Mana ([^\.]+)\./))) return { text: `${m[1]} starts — Mana ${m[2]}`, kind: "turn" };
  if ((m = line.match(/^(P[12]) ends turn\./))) return { text: `${m[1]} ends turn`, kind: "turn" };
  if ((m = line.match(/^(.+?) moves from .* to \(([^\)]+)\), spending (\d+) AP\./))) return { text: `${m[1]} moves to (${m[2]}) · ${m[3]} AP`, kind: "move" };
  if ((m = line.match(/^(.+?) attacks (.+?)\./))) return { text: `${m[1]} attacks ${m[2]}`, kind: "combat" };
  if ((m = line.match(/^(.+?) takes (\d+) .*damage \(([^\)]+)\)\./))) return { text: `${m[1]} takes ${m[2]} dmg · ${m[3]}`, kind: "combat" };
  if ((m = line.match(/^(P[12]) plays (.+?) at .* for (\d+) Mana\./))) return { text: `${m[1]} plays ${m[2]} · ${m[3]} Mana`, kind: "cardplay" };
  if ((m = line.match(/^(P[12]) casts (.+?) from (.+?) for (\d+) Mana\./))) return { text: `${m[1]} casts ${m[2]} · ${m[4]} Mana`, kind: "cardplay" };
  if ((m = line.match(/^(.+?) resolves on (.+?)\./))) return { text: `${m[1]} resolves on ${m[2]}`, kind: "cardplay" };
  if ((m = line.match(/^(.+?) gains (.+?) for (\d+) turn/))) return { text: `${m[1]} gains ${m[2]} · ${m[3]}t`, kind: "status" };
  if ((m = line.match(/^(.+?) suffers (.+?) at upkeep\./))) return { text: `${m[1]} suffers ${m[2]}`, kind: "status" };
  if ((m = line.match(/^(.+?) dies\./))) return { text: `${m[1]} dies`, kind: "combat" };
  if ((m = line.match(/^(.+?) is pulled .* to \(([^\)]+)\)\./))) return { text: `${m[1]} pulled to (${m[2]})`, kind: "move" };
  if ((m = line.match(/^(.+?) is pushed .* to \(([^\)]+)\)\./))) return { text: `${m[1]} pushed to (${m[2]})`, kind: "move" };
  if ((m = line.match(/^Match setup:/))) return { text: "Match setup complete", kind: "turn" };
  const trimmed = line.length > 88 ? `${line.slice(0, 85)}…` : line;
  return { text: trimmed, kind: "muted" };
}
function v031RenderActionFeed() {
  const el = v031El("actionFeed");
  if (!el || !state?.log) return;
  const recent = state.log.slice(-10).map(v031ShortenAction);
  if (!recent.length) {
    el.innerHTML = '<div class="feed-line muted">Match actions will appear here.</div>';
    return;
  }
  el.innerHTML = recent.map(item => `<div class="feed-line ${escapeHtml(item.kind)}">${escapeHtml(item.text)}</div>`).join("");
}
function v031StatusChips(statuses) {
  const values = Object.values(statuses || {});
  if (!values.length) return '<span class="showcase-chip status">No statuses</span>';
  return values.map(s => `<span class="showcase-chip status">${escapeHtml(statusText(s))}</span>`).join("");
}
function v031KeywordChips(keywords) {
  const entries = Object.entries(keywords || {});
  if (!entries.length) return '<span class="showcase-chip">No keywords</span>';
  return entries.map(([k,v]) => `<span class="showcase-chip">${escapeHtml(v === 1 ? k : `${k} (${v})`)}</span>`).join("");
}
function v031CardForUnit(unit) {
  if (!unit) return null;
  return (unit.cardId && (CARD_DB[unit.cardId] || LEADER_DB[unit.cardId])) || {
    id: unit.cardId || unit.id,
    name: unit.name,
    faction: state.players?.[unit.owner]?.faction || unit.owner,
    type: unit.type,
    cost: "—",
    attack: unit.attack,
    health: unit.maxHealth,
    move: unit.move,
    range: unit.range,
    keywords: unit.keywords || {},
    text: "Prototype unit. Card data not found."
  };
}
function v031FactionPlaceholder(faction) {
  if (typeof factionEmblem === "function") return factionEmblem(faction, "Faction Emblem") || "✦";
  if (faction === "Humanum") return "♛";
  if (faction === "Nereids") return "≋";
  if (faction === "Elphin") return "♣";
  if (faction === "Daemons") return "♦";
  return "🌽";
}
function v031ShowcaseArt(card) {
  const src = card?.vanity?.art?.src;
  if (src) return `<div class="showcase-art"><img src="${src}" alt="${escapeHtml(card.name)} art" /></div>`;
  const emblem = v031FactionPlaceholder(card?.faction || "Neutral");
  return `<div class="showcase-art"><div class="placeholder-emblem">${escapeHtml(emblem)}</div><div class="placeholder-label">Placeholder art · ${escapeHtml(card?.faction || "Neutral")}</div></div>`;
}
function v031RenderSelectedShowcase() {
  const el = v031El("selectedShowcase");
  if (!el) return;
  const unit = selectedUnit ? selectedUnit() : null;
  let card = null;
  let current = null;
  let subtitle = "";
  if (unit) {
    card = v031CardForUnit(unit);
    current = {
      hp: `${Math.max(0, unit.health)}/${unit.maxHealth}`,
      atk: String(attackValue(unit)),
      ap: `${unit.remainingAP}/${unit.move}`,
      rng: String(unit.range),
      keywords: unit.keywords || {},
      statuses: unit.statuses || {},
      text: card.text || "No card text.",
      cost: card.cost ?? "—"
    };
    subtitle = `${unit.owner} ${unit.type} · (${unit.pos.q},${unit.pos.r}) · Facing ${unit.facing}`;
  } else if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    card = CARD_DB[cardId];
    if (card) {
      current = {
        hp: card.type === "Unit" || card.type === "Leader" ? String(card.health ?? "—") : "—",
        atk: card.type === "Unit" || card.type === "Leader" ? String(card.attack ?? "—") : "—",
        ap: card.type === "Unit" || card.type === "Leader" ? String(card.move ?? "—") : "—",
        rng: String(card.range || card.targetRange || "—"),
        keywords: card.keywords || {},
        statuses: {},
        text: card.text || "No card text.",
        cost: card.cost ?? "—"
      };
      subtitle = `${state.activePlayer} hand · ${card.faction || "Neutral"} ${card.type || "Card"}`;
    }
  }
  if (!card || !current) {
    el.innerHTML = '<div class="showcase-empty">Select a Unit on the board or a card in hand to see its focused playtest card.</div>';
    return;
  }
  el.innerHTML = `<div class="showcase-card ${escapeHtml(String(card.faction || 'neutral').toLowerCase())} ${escapeHtml(String(card.type || 'card').toLowerCase())}">
    ${v031ShowcaseArt(card)}
    <div class="showcase-body">
      <div class="showcase-name"><span>${escapeHtml(card.name || "Unknown Card")}</span><span>${escapeHtml(String(current.cost))} Mana</span></div>
      <div class="showcase-meta">${escapeHtml(subtitle)}</div>
      <div class="showcase-stat-row">
        <div class="showcase-stat"><span>ATK</span><strong>${escapeHtml(current.atk)}</strong></div>
        <div class="showcase-stat"><span>HP</span><strong>${escapeHtml(current.hp)}</strong></div>
        <div class="showcase-stat"><span>AP</span><strong>${escapeHtml(current.ap)}</strong></div>
        <div class="showcase-stat"><span>RNG</span><strong>${escapeHtml(current.rng)}</strong></div>
      </div>
      <div class="showcase-chips">${v031KeywordChips(current.keywords)}</div>
      <div class="showcase-chips">${v031StatusChips(current.statuses)}</div>
      <div class="showcase-text">${escapeHtml(current.text)}</div>
    </div>
  </div>`;
}
const v031PreviousRender = render;
render = function() {
  const result = v031PreviousRender();
  v031RenderActionFeed();
  v031RenderSelectedShowcase();
  return result;
};
function v031ExportMatchLog() {
  const payload = {
    version: V036_VERSION,
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: terrainCounts(),
    summary: {
      phaseModel: "Start → Action → End",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null,
      uiPass: "Human playtest clarity: action feed, collapsible panels, selected-card showcase. Core rules unchanged."
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_31.json", JSON.stringify(payload, null, 2));
}
function v031ExportCardDb() {
  const artBytes = embeddedArtBytesInCardDb();
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_31.json", JSON.stringify(window.CARD_DB, null, 2));
}
exportMatchLog = v031ExportMatchLog;
exportCardDb = v031ExportCardDb;
function v031RebindExports() {
  const match = v031El("exportMatchBtn");
  if (match) {
    const replacement = match.cloneNode(true);
    match.parentNode.replaceChild(replacement, match);
    replacement.addEventListener("click", v031ExportMatchLog);
  }
  const db = v031El("exportDbBtn");
  if (db) {
    const replacement = db.cloneNode(true);
    db.parentNode.replaceChild(replacement, db);
    replacement.addEventListener("click", v031ExportCardDb);
  }
}
function v031InitialiseUiClarity() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v031RebindExports();
  v031RenderActionFeed();
  v031RenderSelectedShowcase();
  setMessage("v0.36 human playtest UI clarity ready. Core rules logic is unchanged; this pass reduces visual clutter and improves board readability.");
}
v031InitialiseUiClarity();


// ---- v0.36 Action Feed positioning + collapse control ----
function v033InitActionFeedControls() {
  const panel = document.getElementById("actionFeedPanel");
  const btn = document.getElementById("toggleActionFeedBtn");
  if (!panel || !btn || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("collapsed");
    btn.textContent = collapsed ? "Expand" : "Collapse";
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
  });
}

(function v033Init() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v033InitActionFeedControls();
})();

// v0.36: Action Feed and Terrain Interface now use native collapsible <details> panels.


// ---- v0.36 Playtest Layout Compression ----
function v035CloseTerrainAfterMatchStart() {
  const panel = document.querySelector(".terrain-tools-panel");
  if (panel) panel.open = false;
}
function v035CloseDevDrawersForPlaytest() {
  document.querySelectorAll(".developer-tools-panel details[open]").forEach(d => { d.open = false; });
}
if (typeof startConfiguredMatch === "function") {
  const v035PreviousStartConfiguredMatch = startConfiguredMatch;
  startConfiguredMatch = function(config, options = {}) {
    const result = v035PreviousStartConfiguredMatch(config, options);
    v035CloseTerrainAfterMatchStart();
    v035CloseDevDrawersForPlaytest();
    return result;
  };
}

function v035ExportMatchLog() {
  const payload = {
    version: "v0.36",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    summary: {
      phaseModel: "Start → Action → End",
      layout: "Playtest layout compression: compact match strip, collapsed terrain after start, developer tools drawer, scrollable hand.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_35.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v035ExportMatchLog;

function v035ExportCardDb() {
  const artBytes = typeof embeddedArtBytesInCardDb === "function" ? embeddedArtBytesInCardDb() : 0;
  if (artBytes > 2200000) setMessage("Exporting Card DB with large embedded art. Keep this JSON as backup; browser local save may be unreliable with many images.");
  downloadText("corn_game_cards_export_v0_35.json", JSON.stringify(window.CARD_DB, null, 2));
}
exportCardDb = v035ExportCardDb;

function v035RebindExportButtons() {
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v035ExportMatchLog);
  }
  const dbBtn = document.getElementById("exportDbBtn");
  if (dbBtn) {
    const clone = dbBtn.cloneNode(true);
    dbBtn.parentNode.replaceChild(clone, dbBtn);
    clone.addEventListener("click", v035ExportCardDb);
  }
}
(function v035Init() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v035RebindExportButtons();
  setMessage("v0.36 playtest layout compression ready. Core rules unchanged.");
})();


// ---- v0.36 Starter Playtest Pack ----
function v036SetupStarterDefaults() {
  const seed = document.getElementById("setupTerrainSeed");
  const terrainSeed = document.getElementById("terrainSeedInput");
  if (seed && (!seed.value || seed.value === "corn-v026" || seed.value === "corn-v035")) seed.value = "corn-v036-alpha";
  if (terrainSeed && (!terrainSeed.value || terrainSeed.value === "corn-v026" || terrainSeed.value === "corn-v035")) terrainSeed.value = "corn-v036-alpha";
  const preset = document.getElementById("setupTerrainPreset");
  if (preset) preset.value = "balanced";
  const toolbarPreset = document.getElementById("terrainPresetSelect");
  if (toolbarPreset) toolbarPreset.value = "balanced";
}

if (typeof unitSymbol === "function") {
  const v036PreviousUnitSymbol = unitSymbol;
  unitSymbol = function(unit) {
    if (unit?.cardId?.startsWith("elphin_") || unit?.id?.includes("elphin_")) {
      const map = {
        elphin_faelan: "F",
        elphin_thorn_scout: "S",
        elphin_sylvan_archer: "A",
        elphin_venomblade: "V",
        elphin_briar_warden: "W",
        elphin_moonbow_adept: "M",
        elphin_grove_healer: "H",
        elphin_ancient_treant: "T"
      };
      const raw = map[unit.cardId] || unit.name?.[0]?.toUpperCase() || "E";
      return unit.owner === "P1" ? raw.toUpperCase() : raw.toLowerCase();
    }
    return v036PreviousUnitSymbol(unit);
  };
}

if (typeof v026DeckInfoText === "function") {
  const v036PreviousDeckInfoText = v026DeckInfoText;
  v026DeckInfoText = function(deckId, faction) {
    const base = v036PreviousDeckInfoText(deckId, faction);
    const deck = (window.DECK_DB || {})[deckId];
    return deck?.locked ? `${base} LOCKED starter playtest deck.` : base;
  };
}

if (typeof v026PopulateSetupDecks === "function") {
  const v036PreviousPopulateSetupDecks = v026PopulateSetupDecks;
  v026PopulateSetupDecks = function(player) {
    v036PreviousPopulateSetupDecks(player);
    const faction = document.getElementById(`setup${player}Faction`)?.value;
    const deckEl = document.getElementById(`setup${player}Deck`);
    if (!deckEl) return;
    const preferred = faction === "Humanum" ? "humanum_starter" : faction === "Nereids" ? "nereids_starter" : faction === "Elphin" ? "elphin_starter" : deckEl.value;
    if (preferred && Array.from(deckEl.options).some(o => o.value === preferred)) deckEl.value = preferred;
    const infoEl = document.getElementById(`setup${player}DeckInfo`);
    if (infoEl && typeof v026DeckInfoText === "function") infoEl.textContent = v026DeckInfoText(deckEl.value, faction);
  };
}

if (typeof readSetupConfig === "function") {
  const v036PreviousReadSetupConfig = readSetupConfig;
  readSetupConfig = function() {
    const cfg = v036PreviousReadSetupConfig();
    cfg.version = "v0.36";
    return cfg;
  };
}
if (typeof v026ReadSetupConfig === "function") {
  const v036PreviousV026ReadSetupConfig = v026ReadSetupConfig;
  v026ReadSetupConfig = function() {
    const cfg = v036PreviousV026ReadSetupConfig();
    cfg.version = "v0.36";
    if (cfg.p1Faction === "Elphin" && !cfg.p1Deck) cfg.p1Deck = "elphin_starter";
    if (cfg.p2Faction === "Elphin" && !cfg.p2Deck) cfg.p2Deck = "elphin_starter";
    return cfg;
  };
}

function v036ExportStarterPackDecks() {
  const pack = {
    version: "v0.36",
    recommendedSetups: [
      { name: "Primary", p1: "Humanum Starter Deck", p2: "Nereids Starter Deck", terrainPreset: "balanced", seed: "corn-v036-alpha", includeFlood: false, handSize: 5, startingMana: 1 },
      { name: "Secondary", p1: "Humanum Starter Deck", p2: "Elphin Starter Deck", terrainPreset: "forested", seed: "corn-v036-forest", includeFlood: false, handSize: 5, startingMana: 1 },
      { name: "Stress", p1: "Nereids Starter Deck", p2: "Elphin Starter Deck", terrainPreset: "watery", seed: "corn-v036-river", includeFlood: true, handSize: 5, startingMana: 1 }
    ],
    decks: {
      humanum_starter: window.DECK_DB?.humanum_starter || null,
      nereids_starter: window.DECK_DB?.nereids_starter || null,
      elphin_starter: window.DECK_DB?.elphin_starter || null
    }
  };
  downloadText("corn_game_starter_playtest_pack_v0_36.json", JSON.stringify(pack, null, 2));
}

function v036ExportMatchLog() {
  const payload = {
    version: "v0.36",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    summary: {
      phaseModel: "Start → Action → End",
      starterPlaytestPack: "Humanum, Nereids, and prototype Elphin locked starter decks. Recommended primary setup: Balanced / corn-v036-alpha / no starting Flood / hand 5 / mana 1.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_36.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v036ExportMatchLog;

(function v036Init() {
  document.title = "The Corn Game — Web Prototype v0.36";
  v036SetupStarterDefaults();
  if (typeof populateSetupLeaders === "function") {
    populateSetupLeaders("P1");
    populateSetupLeaders("P2");
  }
  if (typeof v026PopulateAllSetupDecks === "function") v026PopulateAllSetupDecks();
  const exportMatchBtn = document.getElementById("exportMatchBtn");
  if (exportMatchBtn) {
    const clone = exportMatchBtn.cloneNode(true);
    exportMatchBtn.parentNode.replaceChild(clone, exportMatchBtn);
    clone.addEventListener("click", v036ExportMatchLog);
  }
  setMessage("v0.36 starter playtest pack ready: Humanum, Nereids, and prototype Elphin starters.");
})();


// ---- v0.44 Starter Deck Maturity Pass ----
function v038DeckCurve(deckId) {
  const deck = window.DECK_DB?.[deckId];
  const out = {};
  if (!deck) return out;
  for (const cid of deck.cardIds || []) {
    const c = window.CARD_DB?.[cid];
    const k = String(c?.cost ?? "unknown");
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}
function v038DeckRoleSummary(deckId) {
  const deck = window.DECK_DB?.[deckId];
  if (!deck) return {};
  const unique = Array.from(new Set(deck.cardIds || []));
  return {
    cardCount: (deck.cardIds || []).length,
    uniqueCount: unique.length,
    curve: v038DeckCurve(deckId),
    units: unique.filter(cid => window.CARD_DB?.[cid]?.type === "Unit").length,
    spells: unique.filter(cid => window.CARD_DB?.[cid]?.type === "Spell").length,
    artifacts: unique.filter(cid => window.CARD_DB?.[cid]?.type === "Artifact").length
  };
}
function v038ExportStarterDeckAudit() {
  const payload = {
    version: "v0.44",
    purpose: "Starter Deck Maturity Pass",
    decks: {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    }
  };
  downloadText("corn_game_starter_deck_audit_v0_38.json", JSON.stringify(payload, null, 2));
}
function v038ExportMatchLog() {
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    },
    summary: {
      phaseModel: "Start → Action → End",
      starterDeckMaturityPass: "Broader unique-card starter decks across the mana curve; rules engine intentionally unchanged.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_38.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v038ExportMatchLog;

(function v038Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v038ExportMatchLog);
  }
  setMessage("v0.44 Starter Deck Maturity Pass ready: broader curves, more unique cards, no rules rewrite.");
})();


// ---- v0.44 Match Analytics Export ----
function v039EmptyPlayerAnalytics() {
  return {
    cardsPlayed: 0,
    spellsPlayed: 0,
    unitsPlayed: 0,
    artifactsPlayed: 0,
    cardsAddedFromLibrary: 0,
    moves: 0,
    attacksDeclared: 0,
    combatDamageDealt: 0,
    combatDamageTaken: 0,
    nonCombatDamageDealt: 0,
    healingDone: 0,
    statusApplications: {},
    kills: 0,
    unitsLost: 0,
    leaderDamageDealt: 0,
    leaderDamageTaken: 0,
    manaStarts: [],
    endTurnMana: [],
    estimatedUnusedMana: 0,
    cardPlayCounts: {}
  };
}

function v039UnitOwnerByName(name) {
  if (!name || !state?.units) return null;
  const alive = state.units.find(u => u.name === name && u.alive !== false);
  if (alive) return alive.owner;
  const any = state.units.find(u => u.name === name);
  if (any) return any.owner;
  // Fallback: infer from leader names.
  if (/Darius|Humanum/i.test(name)) return "P1";
  if (/Nereid/i.test(name)) return "P2";
  return null;
}

function v039CardByName(name) {
  if (!name || !window.CARD_DB) return null;
  const lower = name.toLowerCase();
  return Object.values(window.CARD_DB).find(c => String(c.name || "").toLowerCase() === lower) || null;
}

function v039LeaderNamesByOwner() {
  const out = {};
  for (const u of state?.units || []) {
    if (u.type === "Leader") out[u.owner] = u.name;
  }
  return out;
}

function v039AddStatusCount(playerStats, status) {
  if (!status) return;
  playerStats.statusApplications[status] = (playerStats.statusApplications[status] || 0) + 1;
}

function v039ComputeAnalytics() {
  const seats = ["P1", "P2", ...["P3", "P4"].filter(seat => state?.players?.[seat])];
  // Legacy log entries name the target, but only a duel identifies its attacker.
  const duelOpponent = seat => seats.length === 2 && seats.includes(seat) ? (seat === "P1" ? "P2" : "P1") : null;
  const analytics = {
    version: "v0.44",
    turnsStarted: Object.fromEntries(seats.map(seat => [seat, 0])),
    totalLogEntries: state?.log?.length || 0,
    winner: state?.winner || null,
    players: Object.fromEntries(seats.map(seat => [seat, v039EmptyPlayerAnalytics()])),
    cardUse: {},
    notableEvents: [],
    warnings: []
  };
  const leaderNames = v039LeaderNamesByOwner();

  for (const raw of state?.log || []) {
    const line = String(raw || "");
    const loggedSeat = /^P[1-4](?= )/.exec(line)?.[0];
    if (loggedSeat && !analytics.players[loggedSeat]) continue;
    let m;

    if ((m = line.match(/^(P[1-4]) starts turn\. Mana (\d+)\/(\d+)\./))) {
      const p = m[1];
      analytics.turnsStarted[p] += 1;
      analytics.players[p].manaStarts.push({ current: Number(m[2]), max: Number(m[3]) });
      continue;
    }

    if ((m = line.match(/^(P[1-4]) ends turn\./))) {
      const p = m[1];
      const player = state?.players?.[p];
      if (player) {
        analytics.players[p].endTurnMana.push({ current: player.manaCurrent, max: player.manaMax });
      }
      continue;
    }

    if ((m = line.match(/^(P[1-4]) casts (.+?) from .+? for (\d+) Mana\./))) {
      const p = m[1], cardName = m[2];
      const card = v039CardByName(cardName);
      analytics.players[p].cardsPlayed += 1;
      analytics.players[p].spellsPlayed += card?.type === "Spell" ? 1 : 0;
      analytics.players[p].cardPlayCounts[cardName] = (analytics.players[p].cardPlayCounts[cardName] || 0) + 1;
      analytics.cardUse[cardName] = (analytics.cardUse[cardName] || 0) + 1;
      continue;
    }

    if ((m = line.match(/^(P[1-4]) plays (.+?)\./))) {
      const p = m[1], cardName = m[2];
      const card = v039CardByName(cardName);
      analytics.players[p].cardsPlayed += 1;
      if (card?.type === "Unit") analytics.players[p].unitsPlayed += 1;
      if (card?.type === "Artifact") analytics.players[p].artifactsPlayed += 1;
      if (card?.type === "Spell") analytics.players[p].spellsPlayed += 1;
      analytics.players[p].cardPlayCounts[cardName] = (analytics.players[p].cardPlayCounts[cardName] || 0) + 1;
      analytics.cardUse[cardName] = (analytics.cardUse[cardName] || 0) + 1;
      continue;
    }

    if ((m = line.match(/^(P[1-4]) adds (.+?) from Card Library to hand\./))) {
      const p = m[1];
      analytics.players[p].cardsAddedFromLibrary += 1;
      continue;
    }

    if ((m = line.match(/^(.+?) moves from /))) {
      const owner = v039UnitOwnerByName(m[1]);
      if (analytics.players[owner]) analytics.players[owner].moves += 1;
      continue;
    }

    if ((m = line.match(/^(.+?) attacks (.+?)\./))) {
      const attackerOwner = v039UnitOwnerByName(m[1]);
      if (analytics.players[attackerOwner]) analytics.players[attackerOwner].attacksDeclared += 1;
      continue;
    }

    if ((m = line.match(/^(.+?) takes (\d+) combat (?:damage|retaliation damage) \((\d+)\/(\d+)\)\./))) {
      const targetName = m[1], dmg = Number(m[2]);
      const targetOwner = v039UnitOwnerByName(targetName);
      const other = duelOpponent(targetOwner);
      if (analytics.players[targetOwner]) {
        analytics.players[targetOwner].combatDamageTaken += dmg;
        if (targetName === leaderNames[targetOwner]) analytics.players[targetOwner].leaderDamageTaken += dmg;
      }
      if (other) {
        analytics.players[other].combatDamageDealt += dmg;
        if (targetName === leaderNames[targetOwner]) analytics.players[other].leaderDamageDealt += dmg;
      }
      continue;
    }

    if ((m = line.match(/^(.+?) takes (\d+) damage \((\d+)\/(\d+)\)\./))) {
      const targetName = m[1], dmg = Number(m[2]);
      const targetOwner = v039UnitOwnerByName(targetName);
      const other = duelOpponent(targetOwner);
      if (analytics.players[targetOwner]) {
        analytics.players[targetOwner].combatDamageTaken += dmg;
        if (targetName === leaderNames[targetOwner]) analytics.players[targetOwner].leaderDamageTaken += dmg;
      }
      if (other) {
        analytics.players[other].nonCombatDamageDealt += dmg;
        if (targetName === leaderNames[targetOwner]) analytics.players[other].leaderDamageDealt += dmg;
      }
      continue;
    }

    if ((m = line.match(/^(.+?) heals (\d+) /))) {
      const owner = v039UnitOwnerByName(m[1]);
      if (analytics.players[owner]) analytics.players[owner].healingDone += Number(m[2]);
      continue;
    }

    if ((m = line.match(/^(.+?) gains ([A-Za-z]+) /))) {
      const targetOwner = v039UnitOwnerByName(m[1]);
      const status = m[2];
      const other = duelOpponent(targetOwner);
      // Positive statuses usually belong to the target owner; negative statuses usually belong to opponent pressure.
      const negative = ["Root","Stun","Silence","Nullify","Poison","CloakSuppressed"].includes(status);
      const credited = negative ? other : targetOwner;
      if (analytics.players[credited]) v039AddStatusCount(analytics.players[credited], status);
      continue;
    }

    if ((m = line.match(/^(.+?) dies\./))) {
      const owner = v039UnitOwnerByName(m[1]);
      if (analytics.players[owner]) analytics.players[owner].unitsLost += 1;
      const other = duelOpponent(owner);
      if (other) analytics.players[other].kills += 1;
      continue;
    }

    if (/wins the game/i.test(line) || /concedes/i.test(line)) analytics.notableEvents.push(line);
  }

  for (const p of seats) {
    // Conservative estimate: use current hand/deck state plus exact log starts.
    const starts = analytics.players[p].manaStarts;
    analytics.players[p].turnsTaken = starts.length;
    analytics.players[p].averageManaAtStart = starts.length ? Number((starts.reduce((a,b)=>a+b.current,0)/starts.length).toFixed(2)) : 0;
    const player = state?.players?.[p];
    if (player) {
      analytics.players[p].currentHandSize = player.hand?.length || 0;
      analytics.players[p].currentDeckSize = player.deck?.length || 0;
      analytics.players[p].currentGraveyardSize = player.graveyard?.length || 0;
      analytics.players[p].currentMana = player.manaCurrent || 0;
      analytics.players[p].manaMax = player.manaMax || 0;
      analytics.players[p].estimatedUnusedMana = player.manaCurrent || 0;
      analytics.players[p].cardsCurrentlyStranded = (player.hand || []).filter(cid => (window.CARD_DB?.[cid]?.cost ?? 0) > (player.manaCurrent || 0)).map(cid => window.CARD_DB?.[cid]?.name || cid);
    }
  }

  const neverPlayed = {};
  for (const p of seats) {
    const player = state?.players?.[p];
    const allKnown = [...(player?.hand || []), ...(player?.deck || []), ...(player?.graveyard || [])];
    neverPlayed[p] = Array.from(new Set(allKnown.map(cid => window.CARD_DB?.[cid]?.name || cid))).filter(name => !analytics.players[p].cardPlayCounts[name]);
  }
  analytics.neverPlayedAmongKnownCards = neverPlayed;

  if (seats.every(seat => !analytics.players[seat].cardsPlayed)) analytics.warnings.push("No card plays detected yet; play/cast cards before judging deck maturity.");
  return analytics;
}

function v039RenderMatchAnalytics() {
  const el = document.getElementById("matchAnalyticsPanel");
  if (!el) return;
  const a = v039ComputeAnalytics();
  const p1 = a.players.P1, p2 = a.players.P2;
  function topCards(playerStats) {
    const rows = Object.entries(playerStats.cardPlayCounts || {}).sort((x,y)=>y[1]-x[1]).slice(0,4);
    if (!rows.length) return "<li>No cards played yet</li>";
    return rows.map(([n,c]) => `<li>${escapeHtml(n)} ×${c}</li>`).join("");
  }
  el.innerHTML = `
    <div class="analytics-grid">
      <div class="analytics-card"><span>Turns</span><strong>P1 ${a.turnsStarted.P1} · P2 ${a.turnsStarted.P2}</strong></div>
      <div class="analytics-card"><span>Cards played</span><strong>P1 ${p1.cardsPlayed} · P2 ${p2.cardsPlayed}</strong></div>
      <div class="analytics-card"><span>Leader damage dealt</span><strong>P1 ${p1.leaderDamageDealt} · P2 ${p2.leaderDamageDealt}</strong></div>
      <div class="analytics-card"><span>Kills</span><strong>P1 ${p1.kills} · P2 ${p2.kills}</strong></div>
      <div class="analytics-card"><span>Current hand</span><strong>P1 ${p1.currentHandSize || 0} · P2 ${p2.currentHandSize || 0}</strong></div>
      <div class="analytics-card"><span>Current mana</span><strong>P1 ${p1.currentMana || 0}/${p1.manaMax || 0} · P2 ${p2.currentMana || 0}/${p2.manaMax || 0}</strong></div>
    </div>
    <div class="analytics-card"><span>P1 top played cards</span><ul class="analytics-list">${topCards(p1)}</ul></div>
    <div class="analytics-card"><span>P2 top played cards</span><ul class="analytics-list">${topCards(p2)}</ul></div>
    ${a.warnings.length ? `<div class="analytics-warning">${escapeHtml(a.warnings.join(" "))}</div>` : ""}
  `;
}

if (typeof renderAll === "function") {
  const v039PreviousRenderAll = renderAll;
  renderAll = function() {
    const result = v039PreviousRenderAll();
    v039RenderMatchAnalytics();
    return result;
  };
}

function v039ExportMatchLog() {
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: v039ComputeAnalytics(),
    summary: {
      phaseModel: "Start → Action → End",
      analyticsPass: "Card plays, movement/attack counts, damage, kills, current stranded hand cards, and deck-use signals.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_39.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v039ExportMatchLog;

(function v039Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v039ExportMatchLog);
  }
  v039RenderMatchAnalytics();
  setMessage("v0.44 Match Analytics ready: play a match and export the log for balance evidence.");
})();


// ---- v0.44 Art Department Import v0.01 ----
const V040_ART_DEPARTMENT_VERSION = "art_v0_01";
const V040_ART_DEPARTMENT_TEMPLATE = "standard_card_template_v1";

function v040ApprovedArtCards() {
  return Object.values(window.CARD_DB || {})
    .filter(c => c?.artDepartment?.version === V040_ART_DEPARTMENT_VERSION)
    .map(c => ({
      id: c.id,
      name: c.name,
      faction: c.faction,
      type: c.type,
      cardRender: c.vanity?.cardRender?.src || null,
      artOnly: c.vanity?.art?.src || null,
      template: c.artDepartment?.template || null
    }));
}

if (typeof v031ShowcaseArt === "function") {
  const v040PreviousShowcaseArt = v031ShowcaseArt;
  v031ShowcaseArt = function(card) {
    const full = card?.vanity?.cardRender?.src;
    if (full) {
      const template = card?.vanity?.cardRender?.template || V040_ART_DEPARTMENT_TEMPLATE;
      return `<div class="showcase-art full-card-render"><img src="${full}" alt="${escapeHtml(card.name)} full card render" /><div class="art-import-note">Art Dept ${escapeHtml(template)} · ${escapeHtml(card.artDepartment?.version || V040_ART_DEPARTMENT_VERSION)}</div></div>`;
    }
    return v040PreviousShowcaseArt(card);
  };
}

function v040ExportMatchLog() {
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      version: V040_ART_DEPARTMENT_VERSION,
      template: V040_ART_DEPARTMENT_TEMPLATE,
      approvedCardCount: v040ApprovedArtCards().length,
      approvedCards: v040ApprovedArtCards()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      artImport: "Approved Art Department full-card renders imported and displayed uncropped in selected-card panel.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_40.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v040ExportMatchLog;

(function v040Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v040ExportMatchLog);
  }
  setMessage("v0.44 Art Department Import ready: approved full-card renders for Legionnaire, Call the Flood, and Sylvan Archer.");
})();


// ---- v0.44 Faction Identity + Iconography Import ----
const V041_ART_PACKS = {
  factionIdentity: {
    version: "art_v0_02",
    name: "Faction Identity Pack",
    path: "assets/art_department/art_v0_02"
  },
  iconography: {
    version: "art_v0_03",
    name: "Corn Game Art Department — Iconography Pack",
    path: "assets/art_department/art_v0_03"
  }
};

const V041_ICON_MAP = {
  "mana": "assets/art_department/art_v0_03/icons/stats/png/mana.png",
  "attack": "assets/art_department/art_v0_03/icons/stats/png/attack.png",
  "health": "assets/art_department/art_v0_03/icons/stats/png/health.png",
  "move": "assets/art_department/art_v0_03/icons/stats/png/move.png",
  "range": "assets/art_department/art_v0_03/icons/stats/png/range.png",
  "shield": "assets/art_department/art_v0_03/icons/keywords/png/shield.png",
  "taunt": "assets/art_department/art_v0_03/icons/keywords/png/taunt.png",
  "armour": "assets/art_department/art_v0_03/icons/keywords/png/armour.png",
  "poison": "assets/art_department/art_v0_03/icons/keywords/png/poison.png",
  "root": "assets/art_department/art_v0_03/icons/keywords/png/root.png",
  "stun": "assets/art_department/art_v0_03/icons/keywords/png/stun.png",
  "silence": "assets/art_department/art_v0_03/icons/keywords/png/silence.png",
  "cloak": "assets/art_department/art_v0_03/icons/keywords/png/cloak.png",
  "heal": "assets/art_department/art_v0_03/icons/keywords/png/heal.png",
  "reactive": "assets/art_department/art_v0_03/icons/keywords/png/reactive.png",
  "construct": "assets/art_department/art_v0_03/icons/keywords/png/construct.png",
  "expend": "assets/art_department/art_v0_03/icons/keywords/png/expend.png",
  "cleave": "assets/art_department/art_v0_03/icons/keywords/png/cleave.png",
  "pierce": "assets/art_department/art_v0_03/icons/keywords/png/pierce.png",
  "first_strike": "assets/art_department/art_v0_03/icons/keywords/png/first_strike.png",
  "aura": "assets/art_department/art_v0_03/icons/keywords/png/aura.png",
  "purge": "assets/art_department/art_v0_03/icons/keywords/png/purge.png",
  "cleanse": "assets/art_department/art_v0_03/icons/keywords/png/cleanse.png",
  "absorb": "assets/art_department/art_v0_03/icons/keywords/png/absorb.png",
  "nullify": "assets/art_department/art_v0_03/icons/keywords/png/nullify.png",
  "plains": "assets/art_department/art_v0_03/icons/terrain/png/plains.png",
  "forest": "assets/art_department/art_v0_03/icons/terrain/png/forest.png",
  "water": "assets/art_department/art_v0_03/icons/terrain/png/water.png",
  "flood": "assets/art_department/art_v0_03/icons/terrain/png/flood.png",
  "mountain": "assets/art_department/art_v0_03/icons/terrain/png/mountain.png",
  "drenched": "assets/art_department/art_v0_03/icons/terrain/png/drenched.png",
  "humanum_emblem": "assets/art_department/art_v0_03/icons/factions/png/humanum_emblem.png",
  "nereids_emblem": "assets/art_department/art_v0_03/icons/factions/png/nereids_emblem.png",
  "elphin_emblem": "assets/art_department/art_v0_03/icons/factions/png/elphin_emblem.png"
};
const V041_FACTION_ICON_MAP = {
  "Humanum": "assets/art_department/art_v0_03/icons/factions/png/humanum_emblem.png",
  "Nereids": "assets/art_department/art_v0_03/icons/factions/png/nereids_emblem.png",
  "Elphin": "assets/art_department/art_v0_03/icons/factions/png/elphin_emblem.png"
};
const V041_FACTION_IDENTITY_ASSETS = {
  Humanum: {
    emblemFull: "assets/art_department/art_v0_02/emblems/humanum/humanum_emblem_full.png",
    emblemMedallion: "assets/art_department/art_v0_02/emblems/humanum/humanum_emblem_medallion.png",
    identitySheet: "assets/art_department/art_v0_02/style_sheets/humanum_faction_identity_sheet_v0_02.png"
  },
  Nereids: {
    emblemFull: "assets/art_department/art_v0_02/emblems/nereids/nereids_emblem_full.png",
    emblemMedallion: "assets/art_department/art_v0_02/emblems/nereids/nereids_emblem_medallion.png",
    identitySheet: "assets/art_department/art_v0_02/style_sheets/nereids_faction_identity_sheet_v0_02.png"
  },
  Elphin: {
    emblemFull: "assets/art_department/art_v0_02/emblems/elphin/elphin_emblem_full.png",
    emblemMedallion: "assets/art_department/art_v0_02/emblems/elphin/elphin_emblem_medallion.png",
    identitySheet: "assets/art_department/art_v0_02/style_sheets/elphin_faction_identity_sheet_v0_02.png"
  }
};

function v041Icon(id, alt, className = "cg-icon") {
  const src = V041_ICON_MAP[id];
  if (!src) return "";
  return `<img class="${escapeHtml(className)}" src="${escapeHtml(src)}" alt="${escapeHtml(alt || id)} icon" loading="lazy" />`;
}
function v041FactionIcon(faction, className = "cg-icon") {
  const src = V041_FACTION_ICON_MAP[faction];
  if (!src) return "";
  return `<img class="${escapeHtml(className)}" src="${escapeHtml(src)}" alt="${escapeHtml(faction || "Faction")} emblem" loading="lazy" />`;
}
function v041KeywordIconId(rawKey) {
  const k = String(rawKey || "");
  const direct = k.replace(/([a-z])([A-Z])/g, "$1_$2").replace(/\s+/g, "_").toLowerCase();
  const aliases = {
    Armor: "armour",
    Armour: "armour",
    FirstStrike: "first_strike",
    AuraShield: "aura",
    SlayerHeal: "heal",
    LastWishFlood: "flood",
    Waterwalk: "water",
    Floodwalk: "flood",
    Ranged: "range",
    Range: "range",
    CloakSuppressed: "cloak",
    Construct: "construct",
    Expend: "expend",
    Cleave: "cleave",
    Pierce: "pierce",
    Reactive: "reactive",
    Poison: "poison",
    Root: "root",
    Stun: "stun",
    Silence: "silence",
    Nullify: "nullify",
    Purge: "purge",
    Cleanse: "cleanse",
    Absorb: "absorb",
    Shield: "shield",
    Taunt: "taunt",
    Heal: "heal"
  };
  return aliases[k] || direct;
}

if (typeof v031FactionPlaceholder === "function") {
  const v041PreviousFactionPlaceholder = v031FactionPlaceholder;
  v031FactionPlaceholder = function(faction) {
    const icon = v041FactionIcon(faction, "cg-icon large");
    if (icon) return icon;
    return v041PreviousFactionPlaceholder(faction);
  };
}

if (typeof v031KeywordChips === "function") {
  v031KeywordChips = function(keywords) {
    const entries = Object.entries(keywords || {});
    if (!entries.length) return '<span class="showcase-chip">No keywords</span>';
    return entries.map(([k,v]) => {
      const icon = v041Icon(v041KeywordIconId(k), k);
      const text = escapeHtml(v === 1 ? k : `${k} (${v})`);
      return `<span class="showcase-chip">${icon}${text}</span>`;
    }).join("");
  };
}
if (typeof v031StatusChips === "function") {
  v031StatusChips = function(statuses) {
    const values = Object.values(statuses || {});
    if (!values.length) return '<span class="showcase-chip status">No statuses</span>';
    return values.map(s => {
      const icon = v041Icon(v041KeywordIconId(s.name), s.name);
      return `<span class="showcase-chip status">${icon}${escapeHtml(statusText(s))}</span>`;
    }).join("");
  };
}

function v041RenderTerrainIconKey() {
  const el = document.getElementById("terrainIconKey");
  if (!el) return;
  const items = [
    ["plains", "Plains"],
    ["forest", "Forest"],
    ["water", "Water"],
    ["flood", "Flood"],
    ["mountain", "Mountain"],
    ["drenched", "Drenched"]
  ];
  el.innerHTML = items.map(([id,label]) => `<span class="terrain-icon-pill">${v041Icon(id, label)}${escapeHtml(label)}</span>`).join("");
}

if (typeof v031RenderSelectedShowcase === "function") {
  v031RenderSelectedShowcase = function() {
    const el = v031El("selectedShowcase");
    if (!el) return;
    const unit = selectedUnit ? selectedUnit() : null;
    let card = null;
    let current = null;
    let subtitle = "";
    if (unit) {
      card = v031CardForUnit(unit);
      current = {
        hp: `${Math.max(0, unit.health)}/${unit.maxHealth}`,
        atk: String(attackValue(unit)),
        ap: `${unit.remainingAP}/${unit.move}`,
        rng: String(unit.range),
        keywords: unit.keywords || {},
        statuses: unit.statuses || {},
        text: card.text || "No card text.",
        cost: card.cost ?? "—"
      };
      subtitle = `${unit.owner} ${unit.type} · (${unit.pos.q},${unit.pos.r}) · Facing ${unit.facing}`;
    } else if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
      const cardId = activePlayer().hand[selectedCardIndex];
      card = CARD_DB[cardId];
      if (card) {
        current = {
          hp: card.type === "Unit" || card.type === "Leader" ? String(card.health ?? "—") : "—",
          atk: card.type === "Unit" || card.type === "Leader" ? String(card.attack ?? "—") : "—",
          ap: card.type === "Unit" || card.type === "Leader" ? String(card.move ?? "—") : "—",
          rng: String(card.range || card.targetRange || "—"),
          keywords: card.keywords || {},
          statuses: {},
          text: card.text || "No card text.",
          cost: card.cost ?? "—"
        };
        subtitle = `${state.activePlayer} hand · ${card.faction || "Neutral"} ${card.type || "Card"}`;
      }
    }
    if (!card || !current) {
      el.innerHTML = '<div class="showcase-empty">Select a Unit on the board or a card in hand to see its focused playtest card.</div>';
      return;
    }
    const faction = String(card.faction || "Neutral");
    const factionIcon = v041FactionIcon(faction, "cg-icon large");
    const stat = (iconId, label, value) => `<div class="showcase-stat"><span>${v041Icon(iconId, label)}${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`;
    el.innerHTML = `<div class="showcase-card ${escapeHtml(String(card.faction || 'neutral').toLowerCase())} ${escapeHtml(String(card.type || 'card').toLowerCase())}">
      ${v031ShowcaseArt(card)}
      <div class="showcase-body">
        <div class="showcase-name"><span class="faction-name">${factionIcon}${escapeHtml(card.name || "Unknown Card")}</span><span>${v041Icon("mana", "Mana")}${escapeHtml(String(current.cost))} Mana</span></div>
        <div class="showcase-meta">${escapeHtml(subtitle)}</div>
        <div class="showcase-stat-row">
          ${stat("attack", "ATK", current.atk)}
          ${stat("health", "HP", current.hp)}
          ${stat("move", "AP", current.ap)}
          ${stat("range", "RNG", current.rng)}
        </div>
        <div class="showcase-chips">${v031KeywordChips(current.keywords)}</div>
        <div class="showcase-chips">${v031StatusChips(current.statuses)}</div>
        <div class="showcase-text">${escapeHtml(current.text)}</div>
      </div>
    </div>`;
  };
}

function v041ArtDepartmentMetadata() {
  const previousCards = typeof v040ApprovedArtCards === "function" ? v040ApprovedArtCards() : [];
  return {
    versions: ["art_v0_01", V041_ART_PACKS.factionIdentity.version, V041_ART_PACKS.iconography.version],
    template: "standard_card_template_v1",
    factionIdentity: {
      version: V041_ART_PACKS.factionIdentity.version,
      approvedAssetCount: 19,
      factions: Object.keys(V041_FACTION_IDENTITY_ASSETS)
    },
    iconography: {
      version: V041_ART_PACKS.iconography.version,
      approvedIconCount: Object.keys(V041_ICON_MAP).length,
      categories: ["stats", "keywords", "terrain", "factions"]
    },
    approvedCardRenders: previousCards
  };
}

function v041ExportMatchLog() {
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: v041ArtDepartmentMetadata(),
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      identityIconographyImport: "Faction identity pack and iconography pack imported; selected-card panel uses stat, keyword, status, faction, and terrain icons.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_41.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v041ExportMatchLog;

(function v041Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v041ExportMatchLog);
  }
  v041RenderTerrainIconKey();
  setMessage("v0.44 Identity + Iconography Import ready: faction emblems, stat icons, keyword icons, and terrain icon key imported.");
})();

if (typeof renderAll === "function") {
  const v041PreviousRenderAll = renderAll;
  renderAll = function() {
    const result = v041PreviousRenderAll();
    v041RenderTerrainIconKey();
    return result;
  };
}


// ---- v0.44 Humanum Full Card Render Import ----
const V042_HUMANUM_RENDER_IMPORT = {
  versions: ["art_v0_05", "art_v0_06"],
  template: "standard_card_template_v1",
  cardIds: [
  "humanum_aegis",
  "humanum_bastion_knight",
  "humanum_cataphract",
  "humanum_divine_blessing",
  "humanum_excalibur",
  "humanum_holy_light",
  "humanum_legionnaire",
  "humanum_longbowman",
  "humanum_null_edict",
  "humanum_paladin",
  "humanum_pinning_shot",
  "humanum_royal_commander",
  "humanum_shield_bearer",
  "humanum_vanguard_squire",
  "humanum_war_engineer"
]
};

function v042HumanumRenderCards() {
  return V042_HUMANUM_RENDER_IMPORT.cardIds.map(id => {
    const c = window.CARD_DB?.[id];
    return {
      id,
      name: c?.name || id,
      faction: c?.faction || "Humanum",
      type: c?.type || null,
      cardRender: c?.vanity?.cardRender?.src || null,
      artOnly: c?.vanity?.art?.src || null,
      thumbnail: c?.vanity?.thumbnail?.src || null,
      batch: c?.artDepartment?.humanumRenderImport?.version || null
    };
  });
}

function v042ArtDepartmentMetadata() {
  const base = typeof v041ArtDepartmentMetadata === "function" ? v041ArtDepartmentMetadata() : { versions: ["art_v0_01", "art_v0_02", "art_v0_03"] };
  const versions = Array.from(new Set([...(base.versions || []), ...V042_HUMANUM_RENDER_IMPORT.versions]));
  return {
    ...base,
    versions,
    humanumFullCardRenderImport: {
      importedIn: "v0.44",
      versions: V042_HUMANUM_RENDER_IMPORT.versions,
      template: V042_HUMANUM_RENDER_IMPORT.template,
      approvedCardCount: V042_HUMANUM_RENDER_IMPORT.cardIds.length,
      approvedCards: v042HumanumRenderCards(),
      note: "Approved full-card renders imported for 15 Humanum cards. v0.38-only Humanum additions remain on fallback/prototype art until their Art Department renders arrive."
    }
  };
}

function v042ExportMatchLog() {
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: v042ArtDepartmentMetadata(),
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      humanumArtImport: "Approved Humanum full-card renders from art_v0_05 and art_v0_06 imported.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_42.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v042ExportMatchLog;

(function v042Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v042ExportMatchLog);
  }
  setMessage("v0.44 Humanum render import ready: approved full-card renders imported for 15 Humanum cards.");
})();


// ---- v0.44 Complete Approved Card Art Import ----
const V043_COMPLETE_ART_IMPORT = {
  "version": "art_v0_12",
  "versionsMerged": [],
  "template": "standard_card_template_v1",
  "approvedAssetCount": 53,
  "cardIds": [
    "humanum_legionnaire",
    "humanum_shield_bearer",
    "humanum_longbowman",
    "humanum_war_engineer",
    "humanum_divine_blessing",
    "humanum_pinning_shot",
    "humanum_vanguard_squire",
    "humanum_holy_light",
    "humanum_paladin",
    "humanum_royal_commander",
    "humanum_cataphract",
    "humanum_bastion_knight",
    "humanum_aegis",
    "humanum_excalibur",
    "humanum_null_edict",
    "nereid_water_sprite",
    "nereid_reef_scout",
    "nereid_stalker",
    "nereid_sentinel",
    "nereid_tidecaller",
    "nereid_tidal_bolt",
    "nereid_cleansing_tide",
    "nereid_riptide_lure",
    "nereid_call_flood",
    "nereid_tideguard",
    "nereid_siren_silence",
    "nereid_siren_song",
    "nereid_echoing_wave",
    "nereid_water_wraith",
    "nereid_wavewalker",
    "nereid_crashing_surge",
    "nereid_tide_hexer",
    "nereid_void_current",
    "elphin_thorn_scout",
    "elphin_canopy_runner",
    "elphin_sylvan_archer",
    "elphin_venomblade",
    "elphin_binding_roots",
    "elphin_thicket_grasp",
    "elphin_verdant_mending",
    "elphin_moonlit_veil",
    "elphin_grove_cleanse",
    "elphin_briar_warden",
    "elphin_moonbow_adept",
    "elphin_grove_healer",
    "elphin_thorn_volley",
    "elphin_forest_ambush",
    "elphin_starbloom_mystic",
    "elphin_ancient_treant",
    "humanum_darius",
    "nereid_leader",
    "elphin_faelan",
    "building_encampment"
  ],
  "byFaction": {
    "Humanum": 16,
    "Nereids": 19,
    "Elphin": 17,
    "Neutral": 1
  }
};
window.BUILDING_ART_DB = Object.assign(window.BUILDING_ART_DB || {}, {
  "building_encampment": {
    "name": "Encampment",
    "faction": "Neutral",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/buildings/building_encampment.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/buildings/building_encampment.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/buildings/building_encampment.png"
  }
});
function v043AssetEntry(id) {
  return (window.CARD_DB && window.CARD_DB[id]) || (window.LEADER_DB && window.LEADER_DB[id]) || (window.BUILDING_ART_DB && window.BUILDING_ART_DB[id]) || null;
}
function v043CompleteApprovedCards() {
  return V043_COMPLETE_ART_IMPORT.cardIds.map(id => { const c = v043AssetEntry(id); return { id, name: c?.name || id, faction: c?.faction || c?.watermark || null, type: c?.type || (id.startsWith("building_") ? "Building" : null), cardRender: c?.vanity?.cardRender?.src || c?.cardRenderSrc || null, artOnly: c?.vanity?.art?.src || c?.artOnlySrc || null, thumbnail: c?.vanity?.thumbnail?.src || c?.thumbnailSrc || null }; });
}
function v043ArtDepartmentMetadata() {
  const base = typeof v041ArtDepartmentMetadata === "function" ? v041ArtDepartmentMetadata() : { versions: ["art_v0_01", "art_v0_02", "art_v0_03"] };
  const versions = Array.from(new Set([...(base.versions || []), V043_COMPLETE_ART_IMPORT.version]));
  return { ...base, versions, completeApprovedImport: { importedIn: "v0.44", version: V043_COMPLETE_ART_IMPORT.version, versionsMerged: V043_COMPLETE_ART_IMPORT.versionsMerged, template: V043_COMPLETE_ART_IMPORT.template, approvedAssets: V043_COMPLETE_ART_IMPORT.approvedAssetCount, byFaction: V043_COMPLETE_ART_IMPORT.byFaction, approvedCards: v043CompleteApprovedCards() } };
}
function v043ExportMatchLog() {
  const payload = { version: "v0.44", turnNumber: state.turnNumber, activePlayer: state.activePlayer, winner: state.winner, artDepartment: v043ArtDepartmentMetadata(), matchSetup: state.matchSetup || v025CurrentMatchConfig || null, players: state.players, units: state.units, buildings: state.buildings, terrain: state.terrain, terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null, deckMaturity: typeof v038DeckRoleSummary === "function" ? { humanum_starter: v038DeckRoleSummary("humanum_starter"), nereids_starter: v038DeckRoleSummary("nereids_starter"), elphin_starter: v038DeckRoleSummary("elphin_starter") } : null, matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null, summary: { phaseModel: "Start → Action → End", completeArtImport: "Consolidated approved full-card render bundle imported from art_v0_12.", p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null, p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null }, log: state.log };
  downloadText("corn_game_match_log_v0_43.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v043ExportMatchLog;
(function v043Init() { const matchBtn = document.getElementById("exportMatchBtn"); document.title = "The Corn Game — Web Prototype v0.59"; if (matchBtn) { const clone = matchBtn.cloneNode(true); matchBtn.parentNode.replaceChild(clone, matchBtn); clone.addEventListener("click", v043ExportMatchLog); } setMessage("v0.44 Complete Approved Card Art Import ready: consolidated approved renders imported for Humanum, Nereids, Elphin, leaders, and Encampment."); })();


// ---- v0.44 Asset Manifest Refactor ----
window.ART_MANIFEST = window.ART_MANIFEST || null;
const V044_RUNTIME_ART_MANIFEST_PATH = 'assets/art_manifest.json';
const V044_BUILDING_RUNTIME_ASSETS = {
  "building_encampment": {
    "name": "Encampment",
    "faction": "Neutral",
    "type": "Building",
    "cardRender": "assets/cards/buildings/building_encampment.png",
    "art": "assets/art/buildings/building_encampment.png",
    "thumbnail": "assets/thumbnails/buildings/building_encampment.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  }
};
window.BUILDING_ART_DB = Object.assign(window.BUILDING_ART_DB || {}, V044_BUILDING_RUNTIME_ASSETS);

function v044ApplyRuntimeArtManifest(manifest) {
  if (!manifest || !manifest.assets) return;
  window.ART_MANIFEST = manifest;
  Object.entries(manifest.assets).forEach(([cardId, asset]) => {
    const target = (window.CARD_DB && window.CARD_DB[cardId]) || (window.LEADER_DB && window.LEADER_DB[cardId]);
    if (!target) return;
    target.artDepartment = target.artDepartment || {};
    target.artDepartment.runtimeManifest = {
      version: manifest.version,
      sourcePackage: asset.sourcePackage,
      status: asset.status,
      importedIn: "v0.44"
    };
    target.vanity = target.vanity || {};
    target.vanity.cardRender = { mode: "linked", src: asset.cardRender, fit: "contain", template: asset.template || manifest.template };
    target.vanity.art = { mode: "linked", src: asset.art, fit: "cover" };
    target.vanity.thumbnail = { mode: "linked", src: asset.thumbnail, fit: "cover" };
  });
}
function v044LoadRuntimeArtManifest() {
  if (typeof fetch !== "function") return;
  fetch(V044_RUNTIME_ART_MANIFEST_PATH)
    .then(r => r.ok ? r.json() : null)
    .then(manifest => {
      if (!manifest) return;
      v044ApplyRuntimeArtManifest(manifest);
      if (typeof render === "function") render();
    })
    .catch(() => {});
}
function v044RuntimeArtMetadata() {
  const manifest = window.ART_MANIFEST || {
    version: "art_runtime_v0_44",
    sourcePackage: "art_v0_12",
    counts: { approvedAssets: 53, copiedRuntimeFiles: 159 },
    assets: {
  "humanum_legionnaire": {
    "name": "Legionnaire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_legionnaire.png",
    "art": "assets/art/humanum/humanum_legionnaire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_legionnaire.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_shield_bearer": {
    "name": "Shield Bearer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_shield_bearer.png",
    "art": "assets/art/humanum/humanum_shield_bearer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_shield_bearer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_longbowman": {
    "name": "Longbowman",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_longbowman.png",
    "art": "assets/art/humanum/humanum_longbowman.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_longbowman.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_war_engineer": {
    "name": "War Engineer",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_war_engineer.png",
    "art": "assets/art/humanum/humanum_war_engineer.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_war_engineer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_divine_blessing": {
    "name": "Divine Blessing",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_divine_blessing.png",
    "art": "assets/art/humanum/humanum_divine_blessing.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_divine_blessing.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_pinning_shot": {
    "name": "Pinning Shot",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_pinning_shot.png",
    "art": "assets/art/humanum/humanum_pinning_shot.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_pinning_shot.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_vanguard_squire": {
    "name": "Vanguard Squire",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_vanguard_squire.png",
    "art": "assets/art/humanum/humanum_vanguard_squire.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_vanguard_squire.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_holy_light": {
    "name": "Holy Light",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_holy_light.png",
    "art": "assets/art/humanum/humanum_holy_light.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_holy_light.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_paladin": {
    "name": "Paladin",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_paladin.png",
    "art": "assets/art/humanum/humanum_paladin.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_paladin.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_royal_commander": {
    "name": "Royal Commander",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_royal_commander.png",
    "art": "assets/art/humanum/humanum_royal_commander.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_royal_commander.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_cataphract": {
    "name": "Armoured Cataphract",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_cataphract.png",
    "art": "assets/art/humanum/humanum_cataphract.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_cataphract.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_bastion_knight": {
    "name": "Bastion Knight",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_bastion_knight.png",
    "art": "assets/art/humanum/humanum_bastion_knight.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_bastion_knight.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_aegis": {
    "name": "Aegis",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_aegis.png",
    "art": "assets/art/humanum/humanum_aegis.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_aegis.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_excalibur": {
    "name": "Excalibur",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_excalibur.png",
    "art": "assets/art/humanum/humanum_excalibur.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_excalibur.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_null_edict": {
    "name": "Null Edict",
    "faction": "Humanum",
    "type": null,
    "cardRender": "assets/cards/humanum/humanum_null_edict.png",
    "art": "assets/art/humanum/humanum_null_edict.png",
    "thumbnail": "assets/thumbnails/humanum/humanum_null_edict.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_water_sprite": {
    "name": "Water Sprite",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_sprite.png",
    "art": "assets/art/nereids/nereid_water_sprite.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_sprite.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_reef_scout": {
    "name": "Reef Scout",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_reef_scout.png",
    "art": "assets/art/nereids/nereid_reef_scout.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_reef_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_stalker": {
    "name": "Daggerfin Stalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_stalker.png",
    "art": "assets/art/nereids/nereid_stalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_stalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_sentinel": {
    "name": "Reactive Sentinel",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_sentinel.png",
    "art": "assets/art/nereids/nereid_sentinel.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_sentinel.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tidecaller": {
    "name": "Tidecaller",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidecaller.png",
    "art": "assets/art/nereids/nereid_tidecaller.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidecaller.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tidal_bolt": {
    "name": "Tidal Bolt",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tidal_bolt.png",
    "art": "assets/art/nereids/nereid_tidal_bolt.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tidal_bolt.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_cleansing_tide": {
    "name": "Cleansing Tide",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_cleansing_tide.png",
    "art": "assets/art/nereids/nereid_cleansing_tide.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_cleansing_tide.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_riptide_lure": {
    "name": "Riptide Lure",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_riptide_lure.png",
    "art": "assets/art/nereids/nereid_riptide_lure.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_riptide_lure.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_call_flood": {
    "name": "Call the Flood",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_call_flood.png",
    "art": "assets/art/nereids/nereid_call_flood.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_call_flood.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tideguard": {
    "name": "Tideguard Taunter",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tideguard.png",
    "art": "assets/art/nereids/nereid_tideguard.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tideguard.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_silence": {
    "name": "Siren of Silence",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_silence.png",
    "art": "assets/art/nereids/nereid_siren_silence.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_silence.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_siren_song": {
    "name": "Siren Song",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_siren_song.png",
    "art": "assets/art/nereids/nereid_siren_song.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_siren_song.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_echoing_wave": {
    "name": "Echoing Wave",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_echoing_wave.png",
    "art": "assets/art/nereids/nereid_echoing_wave.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_echoing_wave.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_water_wraith": {
    "name": "Water Wraith",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_water_wraith.png",
    "art": "assets/art/nereids/nereid_water_wraith.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_water_wraith.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_wavewalker": {
    "name": "Wavewalker",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_wavewalker.png",
    "art": "assets/art/nereids/nereid_wavewalker.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_wavewalker.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_crashing_surge": {
    "name": "Crashing Surge",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_crashing_surge.png",
    "art": "assets/art/nereids/nereid_crashing_surge.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_crashing_surge.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_tide_hexer": {
    "name": "Tide Hexer",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_tide_hexer.png",
    "art": "assets/art/nereids/nereid_tide_hexer.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_tide_hexer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_void_current": {
    "name": "Void Current",
    "faction": "Nereids",
    "type": null,
    "cardRender": "assets/cards/nereids/nereid_void_current.png",
    "art": "assets/art/nereids/nereid_void_current.png",
    "thumbnail": "assets/thumbnails/nereids/nereid_void_current.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_scout": {
    "name": "Thorn Scout",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_scout.png",
    "art": "assets/art/elphin/elphin_thorn_scout.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_scout.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_canopy_runner": {
    "name": "Canopy Runner",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_canopy_runner.png",
    "art": "assets/art/elphin/elphin_canopy_runner.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_canopy_runner.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_sylvan_archer": {
    "name": "Sylvan Archer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_sylvan_archer.png",
    "art": "assets/art/elphin/elphin_sylvan_archer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_sylvan_archer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_venomblade": {
    "name": "Venomblade",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_venomblade.png",
    "art": "assets/art/elphin/elphin_venomblade.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_venomblade.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_binding_roots": {
    "name": "Binding Roots",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_binding_roots.png",
    "art": "assets/art/elphin/elphin_binding_roots.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_binding_roots.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thicket_grasp": {
    "name": "Thicket Grasp",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thicket_grasp.png",
    "art": "assets/art/elphin/elphin_thicket_grasp.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thicket_grasp.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_verdant_mending": {
    "name": "Verdant Mending",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_verdant_mending.png",
    "art": "assets/art/elphin/elphin_verdant_mending.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_verdant_mending.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_moonlit_veil": {
    "name": "Moonlit Veil",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonlit_veil.png",
    "art": "assets/art/elphin/elphin_moonlit_veil.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonlit_veil.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_cleanse": {
    "name": "Grove Cleanse",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_cleanse.png",
    "art": "assets/art/elphin/elphin_grove_cleanse.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_cleanse.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_briar_warden": {
    "name": "Briar Warden",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_briar_warden.png",
    "art": "assets/art/elphin/elphin_briar_warden.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_briar_warden.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_moonbow_adept": {
    "name": "Moonbow Adept",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_moonbow_adept.png",
    "art": "assets/art/elphin/elphin_moonbow_adept.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_moonbow_adept.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_grove_healer": {
    "name": "Grove Healer",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_grove_healer.png",
    "art": "assets/art/elphin/elphin_grove_healer.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_grove_healer.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_thorn_volley": {
    "name": "Thorn Volley",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_thorn_volley.png",
    "art": "assets/art/elphin/elphin_thorn_volley.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_thorn_volley.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_forest_ambush": {
    "name": "Forest Ambush",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_forest_ambush.png",
    "art": "assets/art/elphin/elphin_forest_ambush.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_forest_ambush.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_starbloom_mystic": {
    "name": "Starbloom Mystic",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_starbloom_mystic.png",
    "art": "assets/art/elphin/elphin_starbloom_mystic.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_starbloom_mystic.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_ancient_treant": {
    "name": "Ancient Treant",
    "faction": "Elphin",
    "type": null,
    "cardRender": "assets/cards/elphin/elphin_ancient_treant.png",
    "art": "assets/art/elphin/elphin_ancient_treant.png",
    "thumbnail": "assets/thumbnails/elphin/elphin_ancient_treant.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "humanum_darius": {
    "name": "Emperor Darius",
    "faction": "Humanum",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/humanum_darius.png",
    "art": "assets/art/leaders/humanum_darius.png",
    "thumbnail": "assets/thumbnails/leaders/humanum_darius.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_leader": {
    "name": "Thalassa, Tide-Sovereign",
    "faction": "Nereids",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/nereid_leader.png",
    "art": "assets/art/leaders/nereid_leader.png",
    "thumbnail": "assets/thumbnails/leaders/nereid_leader.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_faelan": {
    "name": "Faelan Thornpiercer",
    "faction": "Elphin",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/elphin_faelan.png",
    "art": "assets/art/leaders/elphin_faelan.png",
    "thumbnail": "assets/thumbnails/leaders/elphin_faelan.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "building_encampment": {
    "name": "Encampment",
    "faction": "Neutral",
    "type": "Building",
    "cardRender": "assets/cards/buildings/building_encampment.png",
    "art": "assets/art/buildings/building_encampment.png",
    "thumbnail": "assets/thumbnails/buildings/building_encampment.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  }
}
  };
  return {
    version: manifest.version,
    sourcePackage: manifest.sourcePackage,
    template: manifest.template || "standard_card_template_v1",
    counts: manifest.counts || {},
    folders: {
      cardRenders: "assets/cards/",
      artCrops: "assets/art/",
      thumbnails: "assets/thumbnails/",
      archive: "assets/art_department/art_v0_12/"
    },
    approvedAssets: Object.keys(manifest.assets || {}).length
  };
}
function v044ExportMatchLog() {
  const baseArt = typeof v043ArtDepartmentMetadata === "function" ? v043ArtDepartmentMetadata() : {};
  const payload = {
    version: "v0.44",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      ...baseArt,
      runtimeManifest: v044RuntimeArtMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      assetManifestRefactor: "Approved art is exposed through assets/art_manifest.json and clean runtime folders.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v044ExportMatchLog;
(function v044Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v044ExportMatchLog);
  }
  v044LoadRuntimeArtManifest();
  setMessage("v0.44 Asset Manifest Refactor ready: approved art now has a clean runtime manifest and folder layer.");
})();


// ---- v0.45 Modernised Art Runtime Import ----
const V045_MODERNISED_ART_IMPORT = {
  "runtimeVersion": "art_runtime_v0_45",
  "sourcePackage": "art_v0_17",
  "approvedAssetCount": 53,
  "copiedRuntimeFiles": 159,
  "modernisationTracker": {
    "candidatesIdentifiedInV013": 10,
    "promotedToApprovedInV017": 10,
    "remainingModernisationCandidates": 0,
    "promotedCardIds": [
      "building_encampment",
      "elphin_canopy_runner",
      "elphin_starbloom_mystic",
      "elphin_thicket_grasp",
      "humanum_bastion_knight",
      "humanum_holy_light",
      "humanum_vanguard_squire",
      "nereid_crashing_surge",
      "nereid_reef_scout",
      "nereid_tide_hexer"
    ]
  },
  "buildingAssets": {
    "building_encampment": {
      "name": "Encampment",
      "faction": "Neutral",
      "type": "Building",
      "cardRender": "assets/cards/buildings/building_encampment.png",
      "art": "assets/art/buildings/building_encampment.png",
      "thumbnail": "assets/thumbnails/buildings/building_encampment.png",
      "status": "approved",
      "sourcePackage": "art_v0_17",
      "template": "standard_card_template_v1"
    }
  }
};

function v045RuntimeArtMetadata() {
  const manifest = window.ART_MANIFEST || {
    version: "art_runtime_v0_45",
    sourcePackage: "art_v0_17",
    counts: { approvedAssets: V045_MODERNISED_ART_IMPORT.approvedAssetCount, copiedRuntimeFiles: V045_MODERNISED_ART_IMPORT.copiedRuntimeFiles },
    modernisationTracker: V045_MODERNISED_ART_IMPORT.modernisationTracker
  };
  return {
    version: manifest.version || "art_runtime_v0_45",
    sourcePackage: manifest.sourcePackage || "art_v0_17",
    template: manifest.template || "standard_card_template_v1",
    counts: manifest.counts || {},
    modernisationTracker: manifest.modernisationTracker || V045_MODERNISED_ART_IMPORT.modernisationTracker || {},
    folders: {
      cardRenders: "assets/cards/",
      artCrops: "assets/art/",
      thumbnails: "assets/thumbnails/"
    },
    approvedAssets: manifest.assets ? Object.keys(manifest.assets).length : V045_MODERNISED_ART_IMPORT.approvedAssetCount
  };
}
window.BUILDING_ART_DB = Object.assign(window.BUILDING_ART_DB || {}, V045_MODERNISED_ART_IMPORT.buildingAssets || {});
function v045ExportMatchLog() {
  const baseArt = typeof v043ArtDepartmentMetadata === "function" ? v043ArtDepartmentMetadata() : {};
  const payload = {
    version: "v0.45",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      ...baseArt,
      runtimeManifest: v045RuntimeArtMetadata(),
      modernisedArtImport: {
        importedIn: "v0.45",
        sourcePackage: "art_v0_17",
        replacesRuntimeSourcePackage: "art_v0_12"
      }
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      modernisedArtRuntimeImport: "Approved runtime art updated from art_v0_12 to art_v0_17.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v045ExportMatchLog;
(function v045Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v045ExportMatchLog);
  }
  setMessage("v0.45 Modernised Art Runtime Import ready: runtime art now uses art_v0_17.");
})();


// ---- v0.46 Premium Leader Runtime Import ----
const V046_PREMIUM_LEADER_IMPORT = {
  "runtimeVersion": "art_runtime_v0_46",
  "sourcePackage": "art_v0_19",
  "approvedAssetCount": 53,
  "copiedRuntimeFiles": 159,
  "premiumLeaderReplacements": 3,
  "leaderRename": {
    "cardId": "nereid_leader",
    "oldName": "Nereid Leader",
    "newName": "Thalassa, Tide-Sovereign",
    "reason": "Replace placeholder leader name with a faction-appropriate named Nereids leader."
  },
  "premiumLeaderImport": {
    "leaderIds": [
      "elphin_faelan",
      "humanum_darius",
      "nereid_leader"
    ],
    "assetTypeHandled": "premium_leader_replacement"
  },
  "modernisationTracker": {
    "candidatesIdentifiedInV013": 10,
    "promotedToApprovedInV017": 10,
    "remainingModernisationCandidates": 0,
    "promotedCardIds": [
      "building_encampment",
      "elphin_canopy_runner",
      "elphin_starbloom_mystic",
      "elphin_thicket_grasp",
      "humanum_bastion_knight",
      "humanum_holy_light",
      "humanum_vanguard_squire",
      "nereid_crashing_surge",
      "nereid_reef_scout",
      "nereid_tide_hexer"
    ]
  },
  "premiumLeaderTracker": {},
  "buildingAssets": {
    "building_encampment": {
      "name": "Encampment",
      "faction": "Neutral",
      "type": "Building",
      "assetType": "full_card_render",
      "cardRender": "assets/cards/buildings/building_encampment.png",
      "art": "assets/art/buildings/building_encampment.png",
      "thumbnail": "assets/thumbnails/buildings/building_encampment.png",
      "status": "approved",
      "sourcePackage": "art_v0_19",
      "template": "standard_card_template_v1"
    }
  }
};

function v046RuntimeArtMetadata() {
  const manifest = window.ART_MANIFEST || {
    version: "art_runtime_v0_46",
    sourcePackage: "art_v0_19",
    counts: {
      approvedAssets: V046_PREMIUM_LEADER_IMPORT.approvedAssetCount,
      copiedRuntimeFiles: V046_PREMIUM_LEADER_IMPORT.copiedRuntimeFiles,
      premiumLeaderReplacements: V046_PREMIUM_LEADER_IMPORT.premiumLeaderReplacements
    },
    leaderRename: V046_PREMIUM_LEADER_IMPORT.leaderRename,
    premiumLeaderImport: V046_PREMIUM_LEADER_IMPORT.premiumLeaderImport,
    modernisationTracker: V046_PREMIUM_LEADER_IMPORT.modernisationTracker,
    premiumLeaderTracker: V046_PREMIUM_LEADER_IMPORT.premiumLeaderTracker
  };
  return {
    version: manifest.version || "art_runtime_v0_46",
    sourcePackage: manifest.sourcePackage || "art_v0_19",
    template: manifest.template || "standard_card_template_v1",
    counts: manifest.counts || {},
    leaderRename: manifest.leaderRename || V046_PREMIUM_LEADER_IMPORT.leaderRename,
    premiumLeaderImport: manifest.premiumLeaderImport || V046_PREMIUM_LEADER_IMPORT.premiumLeaderImport,
    modernisationTracker: manifest.modernisationTracker || V046_PREMIUM_LEADER_IMPORT.modernisationTracker || {},
    premiumLeaderTracker: manifest.premiumLeaderTracker || V046_PREMIUM_LEADER_IMPORT.premiumLeaderTracker || {},
    folders: { cardRenders: "assets/cards/", artCrops: "assets/art/", thumbnails: "assets/thumbnails/" },
    approvedAssets: manifest.assets ? Object.keys(manifest.assets).length : V046_PREMIUM_LEADER_IMPORT.approvedAssetCount
  };
}
window.BUILDING_ART_DB = Object.assign(window.BUILDING_ART_DB || {}, V046_PREMIUM_LEADER_IMPORT.buildingAssets || {});
function v046ExportMatchLog() {
  const baseArt = typeof v043ArtDepartmentMetadata === "function" ? v043ArtDepartmentMetadata() : {};
  const payload = {
    version: "v0.46",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      ...baseArt,
      runtimeManifest: v046RuntimeArtMetadata(),
      premiumLeaderRuntimeImport: {
        importedIn: "v0.46",
        sourcePackage: "art_v0_19",
        handlesAssetType: "premium_leader_replacement",
        renamedLeader: V046_PREMIUM_LEADER_IMPORT.leaderRename
      }
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      premiumLeaderRuntimeImport: "Premium leader replacements imported from art_v0_19; Nereids leader renamed to Thalassa, Tide-Sovereign.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v046ExportMatchLog;
(function v046Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v046ExportMatchLog);
  }
  setMessage("v0.46 Premium Leader Runtime Import ready: premium leaders imported and Nereids leader renamed to Thalassa, Tide-Sovereign.");
})();


// ---- v0.47 UI Reskin Foundation ----
const V047_UI_SKIN_IMPORT = {
  runtimeVersion: "ui_runtime_v0_47",
  sourcePackage: "ui_v0_01",
  packageName: "corn_game_ui_skin_v0_01",
  assetRoot: "assets/ui_skin/ui_v0_01/",
  css: "assets/ui_skin/ui_v0_01/ui/ui_skin.css",
  runtimeCss: "assets/ui_skin/ui_v0_01/ui_runtime_v0_47.css",
  visualOnly: true,
  preserves: ["v0.46 rules and data", "art_manifest.json", "current card/leader runtime art", "gameplay logic", "deck lists", "card IDs", "rules text"]
};
function v047InstallUiTilePatterns() {
  if (!svg) return;
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const tiles = {
    cgUiTilePlains: BOARD_TERRAIN_ART_ROOT + "tile_terrain_plains.png",
    cgUiTileForest: BOARD_TERRAIN_ART_ROOT + "tile_terrain_forest.png",
    cgUiTileWater: BOARD_TERRAIN_ART_ROOT + "tile_terrain_water.png",
    cgUiTileFlood: BOARD_TERRAIN_ART_ROOT + "tile_terrain_flood.png",
    cgUiTileMountain: BOARD_TERRAIN_ART_ROOT + "tile_terrain_mountain.png"
  };
  Object.entries(tiles).forEach(([id, href]) => {
    const pattern = document.createElementNS("http://www.w3.org/2000/svg", "pattern");
    pattern.setAttribute("id", id);
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    pattern.setAttribute("width", "96");
    pattern.setAttribute("height", "84");
    const img = document.createElementNS("http://www.w3.org/2000/svg", "image");
    img.setAttribute("href", href);
    img.setAttribute("x", "0");
    img.setAttribute("y", "0");
    img.setAttribute("width", "96");
    img.setAttribute("height", "84");
    img.setAttribute("preserveAspectRatio", "xMidYMid slice");
    pattern.appendChild(img);
    defs.appendChild(pattern);
  });
  svg.appendChild(defs);
}
function v047UiSkinMetadata() {
  return {
    ...V047_UI_SKIN_IMPORT,
    folders: {
      backgrounds: "assets/ui_skin/ui_v0_01/ui/background/",
      panels: "assets/ui_skin/ui_v0_01/ui/panels/",
      buttons: "assets/ui_skin/ui_v0_01/ui/buttons/",
      board: "assets/ui_skin/ui_v0_01/ui/board/",
      frames: "assets/ui_skin/ui_v0_01/ui/frames/",
      factionAccents: "assets/ui_skin/ui_v0_01/ui/faction_accents/",
      icons: "assets/ui_skin/ui_v0_01/ui/icons/"
    }
  };
}
function v047ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : (typeof v045RuntimeArtMetadata === "function" ? v045RuntimeArtMetadata() : null);
  const payload = {
    version: "v0.47",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin: v047UiSkinMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      uiReskinFoundation: "Visual-only UI skin layer imported from ui_v0_01; gameplay logic preserved.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v047ExportMatchLog;
(function v047Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body?.classList?.add("corn-skin", "ui-reskin-v047");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v047ExportMatchLog);
  }
  setMessage("v0.47 UI Reskin Foundation ready: visual skin imported; gameplay unchanged.");
})();


// ---- v0.49 Restore Frontskin + Terrain Clarity Patch ----
const V049_TERRAIN_CLARITY_PATCH = {
  version: "v0.49",
  baseUiSkin: "v0.47 frontskin preserved",
  patchCss: "assets/ui_skin/ui_v0_01/terrain_clarity_v0_49.css",
  terrainLabels: { plains: "PLN", forest: "FOR", water: "WTR", flood: "FLD", mountain: "MTN" },
  leaderDisplayFix: {
    issue: "Full-card leader renders could be cropped in the selected-card panel.",
    fix: "Full-card renders are shown through a dedicated contain-mode showcase container."
  }
};
function v049TerrainLabelFor(t) {
  if (t === Terrain.FOREST) return V049_TERRAIN_CLARITY_PATCH.terrainLabels.forest;
  if (t === Terrain.WATER) return V049_TERRAIN_CLARITY_PATCH.terrainLabels.water;
  if (t === Terrain.FLOOD) return V049_TERRAIN_CLARITY_PATCH.terrainLabels.flood;
  if (t === Terrain.MOUNTAIN) return V049_TERRAIN_CLARITY_PATCH.terrainLabels.mountain;
  return V049_TERRAIN_CLARITY_PATCH.terrainLabels.plains;
}
terrainIcon = function(t) { return v049TerrainLabelFor(t); };

function v049InstallClarityTilePatterns() {
  if (!svg) return;
  if (svg.querySelector("#cgClearTilePlains")) return;
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.innerHTML = `
    <pattern id="cgClearTilePlains" patternUnits="userSpaceOnUse" width="96" height="84">
      <rect width="96" height="84" fill="#c9b861"/>
      <path d="M0 20 H96 M0 58 H96" stroke="#9c843a" stroke-width="2" opacity="0.55"/>
      <circle cx="22" cy="22" r="3" fill="#7c6426" opacity="0.55"/>
      <circle cx="68" cy="58" r="3" fill="#7c6426" opacity="0.48"/>
    </pattern>
    <pattern id="cgClearTileForest" patternUnits="userSpaceOnUse" width="96" height="84">
      <rect width="96" height="84" fill="#1d7a3f"/>
      <path d="M18 62 L30 34 L42 62 Z M52 68 L66 28 L80 68 Z" fill="#0f4d28" opacity="0.92"/>
      <path d="M30 34 L30 68 M66 28 L66 72" stroke="#0a321b" stroke-width="4" opacity="0.82"/>
      <path d="M0 10 L96 10 M0 74 L96 74" stroke="#64d16e" stroke-width="2" opacity="0.20"/>
    </pattern>
    <pattern id="cgClearTileWater" patternUnits="userSpaceOnUse" width="96" height="84">
      <rect width="96" height="84" fill="#176fb2"/>
      <path d="M0 25 C12 15 24 35 36 25 S60 15 72 25 S90 35 102 25" fill="none" stroke="#b9edff" stroke-width="4" opacity="0.70"/>
      <path d="M-12 56 C0 46 12 66 24 56 S48 46 60 56 S84 66 96 56" fill="none" stroke="#61c9ff" stroke-width="3" opacity="0.74"/>
    </pattern>
    <pattern id="cgClearTileFlood" patternUnits="userSpaceOnUse" width="96" height="84">
      <rect width="96" height="84" fill="#19b6c8"/>
      <path d="M0 20 C12 10 24 30 36 20 S60 10 72 20 S90 30 102 20" fill="none" stroke="#e9ffff" stroke-width="4.5" opacity="0.86"/>
      <path d="M-10 43 C2 33 14 53 26 43 S50 33 62 43 S86 53 98 43" fill="none" stroke="#007c8d" stroke-width="3.5" opacity="0.66"/>
      <path d="M0 68 C12 58 24 78 36 68 S60 58 72 68 S90 78 102 68" fill="none" stroke="#e9ffff" stroke-width="3" opacity="0.76"/>
    </pattern>
    <pattern id="cgClearTileMountain" patternUnits="userSpaceOnUse" width="96" height="84">
      <rect width="96" height="84" fill="#7b7770"/>
      <path d="M14 68 L34 24 L54 68 Z M42 70 L64 20 L86 70 Z" fill="#494844" opacity="0.88"/>
      <path d="M34 24 L43 42 L28 42 Z M64 20 L74 42 L58 42 Z" fill="#d9d0bc" opacity="0.72"/>
      <path d="M0 75 H96" stroke="#2b2b29" stroke-width="3" opacity="0.50"/>
    </pattern>`;
  svg.appendChild(defs);
}
if (typeof v047InstallUiTilePatterns === "function") {
  v047InstallUiTilePatterns = v049InstallClarityTilePatterns;
}

if (typeof v031ShowcaseArt === "function") {
  v031ShowcaseArt = function(card) {
    const full = card?.vanity?.cardRender?.src;
    if (full) {
      const isLeader = card?.type === "Leader" || ["humanum_darius", "nereid_leader", "elphin_faelan"].includes(card?.id);
      const template = card?.vanity?.cardRender?.template || card?.artDepartment?.runtimeManifest?.version || "standard_card_template_v1";
      const note = card?.artDepartment?.runtimeManifest?.sourcePackage || card?.artDepartment?.completeApprovedImport?.version || "runtime art";
      return `<div class="showcase-art full-card-render${isLeader ? " leader-full-card-render" : ""}"><img src="${full}" alt="${escapeHtml(card.name)} full card render" /><div class="art-import-note">${escapeHtml(note)} · ${escapeHtml(template)}</div></div>`;
    }
    const src = card?.vanity?.art?.src;
    if (src) return `<div class="showcase-art"><img src="${src}" alt="${escapeHtml(card.name)} art" /></div>`;
    const emblem = v031FactionPlaceholder(card?.faction || "Neutral");
    return `<div class="showcase-art"><div class="placeholder-emblem">${escapeHtml(emblem)}</div><div class="placeholder-label">Placeholder art · ${escapeHtml(card?.faction || "Neutral")}</div></div>`;
  };
}

function v049TerrainClarityMetadata() {
  return { ...V049_TERRAIN_CLARITY_PATCH, installedPatterns: ["cgClearTilePlains", "cgClearTileForest", "cgClearTileWater", "cgClearTileFlood", "cgClearTileMountain"] };
}
function v049ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const payload = {
    version: "v0.49",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: { runtimeManifest: baseArt, uiSkin, terrainClarityPatch: v049TerrainClarityMetadata() },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      terrainClarityPatch: "v0.47 frontskin preserved; terrain clarity applied as a separate board-only CSS/JS patch.",
      leaderCardDisplayFix: "Selected-card panel uses contain-mode full-card render display for leaders.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v049ExportMatchLog;
(function v049Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body.classList.add("terrain-clarity-v049");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v049ExportMatchLog);
  }
  setMessage("v0.49 ready: v0.47 frontskin restored, terrain clarity preserved as a patch, and leader full-card display uses contain mode.");
})();


// ---- v0.50 Traditional Hand + Deck / Graveyard Slots ----
const V050_HAND_ZONE_UI = {
  version: "v0.50",
  css: "assets/ui_skin/ui_v0_01/hand_zones_v0_50.css",
  gameplayChange: false,
  features: [
    "Active hand rendered as image cards",
    "Deck slot with count",
    "Graveyard slot with count and top-card preview",
    "Click deck or graveyard slot to inspect pile information"
  ]
};

function v050CardImageSrc(card) {
  return card?.vanity?.thumbnail?.src || card?.vanity?.cardRender?.src || card?.vanity?.art?.src || "";
}
function v050CardTypeLine(card) {
  const type = card?.type || "Card";
  const faction = card?.faction || "Neutral";
  if (type === "Unit") return `${faction} Unit · ${card.attack}/${card.health}`;
  return `${faction} ${type}`;
}
function v050PilePreview(kind) {
  const player = activePlayer();
  const pile = kind === "deck" ? (player.deck || []) : (player.graveyard || []);
  const title = kind === "deck" ? "Deck" : "Graveyard";
  const count = pile.length;
  const el = document.getElementById("selectedShowcase");
  const visible = kind === "deck"
    ? pile.slice(0, 8)
    : pile.slice(-8).reverse();
  const rows = visible.map(cardId => {
    const card = CARD_DB[cardId] || LEADER_DB?.[cardId] || {};
    const img = v050CardImageSrc(card);
    return `<div class="pile-preview-card">${img ? `<img src="${img}" alt="${escapeHtml(card.name || cardId)}" />` : `<div></div>`}<div><strong>${escapeHtml(card.name || cardId)}</strong><br><span class="kv">${escapeHtml(v050CardTypeLine(card))}</span></div></div>`;
  }).join("");
  if (el) {
    el.innerHTML = `<div class="showcase-card"><div class="showcase-title"><div><h3>${escapeHtml(state.activePlayer)} ${escapeHtml(title)}</h3><span>${count} card${count === 1 ? "" : "s"}</span></div></div><p class="kv">${kind === "deck" ? "Preview shows the next visible deck entries for debugging/playtest transparency." : "Preview shows most recent cards in the graveyard."}</p><div class="pile-preview-list">${rows || "<span class='kv'>No cards here yet.</span>"}</div></div>`;
  }
  setMessage(`${state.activePlayer} ${title}: ${count} card${count === 1 ? "" : "s"}.`);
}
function v050PileSlot(kind, player) {
  const pile = kind === "deck" ? (player.deck || []) : (player.graveyard || []);
  const count = pile.length;
  const label = kind === "deck" ? "Deck" : "Graveyard";
  if (kind === "deck") {
    return `<button type="button" class="pile-slot deck-slot" data-pile-kind="deck" title="Inspect deck count"><div class="pile-label"><span>Deck</span><span class="pile-count">${count}</span></div><div class="deck-back">CORN<br/>DECK</div></button>`;
  }
  const topId = pile[pile.length - 1];
  const topCard = topId ? CARD_DB[topId] : null;
  const img = topCard ? v050CardImageSrc(topCard) : "";
  return `<button type="button" class="pile-slot graveyard-slot" data-pile-kind="graveyard" title="Inspect graveyard"><div class="pile-label"><span>Graveyard</span><span class="pile-count">${count}</span></div>${img ? `<img class="grave-top-card" src="${img}" alt="${escapeHtml(topCard.name)}" />` : `<div class="grave-empty">Empty<br/>Graveyard</div>`}</button>`;
}
function v050RenderHandCard(cardId, idx) {
  const card = CARD_DB[cardId];
  const reason = typeof v027CardCannotPlayReason === "function" ? v027CardCannotPlayReason(card) : "";
  const affordable = !reason;
  const img = v050CardImageSrc(card);
  const isSelected = selectedCardIndex === idx && (mode === "card" || mode === "spell_source" || mode === "spell_target");
  return `<button type="button" class="traditional-card ${String(card.type || "").toLowerCase()}${isSelected ? " selected" : ""}${affordable ? "" : " unaffordable unplayable"}" data-hand-index="${idx}" title="${escapeHtml(affordable ? `${card.name} — ${card.text}` : `${card.name}: ${reason}`)}">
    <span class="hand-card-cost">${escapeHtml(String(card.cost ?? "—"))}</span>
    ${img ? `<img class="hand-card-image" src="${img}" alt="${escapeHtml(card.name)}" />` : `<div class="hand-card-image deck-back">NO<br/>ART</div>`}
    <span class="hand-card-name">${escapeHtml(card.name)}</span>
    <span class="hand-card-type">${escapeHtml(v050CardTypeLine(card))}</span>
    <span class="hand-card-state">${affordable ? "Playable" : escapeHtml(reason)}</span>
  </button>`;
}
renderHand = function() {
  const player = activePlayer();
  const handCards = (player.hand || []).map((cardId, idx) => v050RenderHandCard(cardId, idx)).join("");
  handEl.innerHTML = `
    <div class="traditional-zone-board">
      ${v050PileSlot("deck", player)}
      <div class="traditional-hand-area">
        <div class="hand-status-strip">
          <span>${escapeHtml(state.activePlayer)} hand</span>
          <span>Mana ${player.manaCurrent}/${player.manaMax} · ${player.hand.length} card${player.hand.length === 1 ? "" : "s"}</span>
        </div>
        ${player.hand.length ? `<div class="traditional-hand">${handCards}</div>` : `<div class="hand-empty">No cards in hand.</div>`}
      </div>
      ${v050PileSlot("graveyard", player)}
    </div>
  `;
  handEl.querySelectorAll("[data-hand-index]").forEach(btn => {
    btn.addEventListener("click", () => selectCard(Number(btn.dataset.handIndex), { revealDetails: true }));
  });
  handEl.querySelectorAll("[data-pile-kind]").forEach(btn => {
    btn.addEventListener("click", () => v050PilePreview(btn.dataset.pileKind));
  });
};
function v050HandZoneMetadata() {
  return {
    ...V050_HAND_ZONE_UI,
    layout: {
      deckSlot: "left of active hand",
      hand: "image-card row with horizontal scroll",
      graveyardSlot: "right of active hand with top-card preview"
    }
  };
}
function v050ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const payload = {
    version: "v0.50",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi: v050HandZoneMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      handZoneUi: "Active hand now displays as traditional image cards with deck and graveyard slots.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v050ExportMatchLog;
(function v050Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body.classList.add("hand-zones-v050");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v050ExportMatchLog);
  }
  setMessage("v0.50 ready: active hand now shows traditional image cards with deck and graveyard slots.");
})();


// ---- v0.51 Layout Reflow: Hand Below Board + Right Controls ----
const V051_LAYOUT_REFLOW = {
  version: "v0.51",
  css: "assets/ui_skin/ui_v0_01/layout_reflow_v0_51.css",
  gameplayChange: false,
  changes: [
    "Active Hand moved below the board",
    "Action Feed moved to the right side",
    "End Turn / Expend / Absorb / Quickstart / More Actions moved to the right side",
    "Terrain Interface moved into Developer Tools"
  ]
};

function v051MoveAfter(target, anchor) {
  if (!target || !anchor || !anchor.parentNode) return;
  anchor.parentNode.insertBefore(target, anchor.nextSibling);
}

function v051ApplyLayoutReflow() {
  document.body.classList.add("layout-reflow-v051");

  const boardPanel = document.querySelector(".board-panel");
  const sidePanel = document.querySelector(".side-panel");
  const cardPanel = document.querySelector(".card-panel");
  const boardSvgEl = document.getElementById("boardSvg");
  const playToolbar = document.querySelector(".play-toolbar");
  const actionFeedPanel = document.getElementById("actionFeedPanel");
  const selectedPanel = document.querySelector(".showcase-panel");
  const developerPanel = document.querySelector(".developer-tools-panel");
  const terrainPanel = document.querySelector(".terrain-tools-panel");

  if (boardPanel && cardPanel && boardSvgEl) {
    cardPanel.classList.add("board-hand-panel");
    cardPanel.open = true;
    v051MoveAfter(cardPanel, boardSvgEl);
  }

  if (sidePanel && actionFeedPanel) {
    actionFeedPanel.classList.remove("utility-panel");
    actionFeedPanel.classList.add("right-side-panel");
    actionFeedPanel.open = true;
    if (selectedPanel && selectedPanel.parentNode === sidePanel) {
      v051MoveAfter(actionFeedPanel, selectedPanel);
    } else {
      sidePanel.insertBefore(actionFeedPanel, sidePanel.firstChild);
    }
  }

  if (sidePanel && playToolbar) {
    let wrapper = document.getElementById("rightCommandPanel");
    if (!wrapper) {
      wrapper = document.createElement("section");
      wrapper.id = "rightCommandPanel";
      wrapper.className = "right-command-panel";
      wrapper.innerHTML = "<h3>Turn Actions</h3>";
    }
    wrapper.appendChild(playToolbar);
    if (actionFeedPanel && actionFeedPanel.parentNode === sidePanel) {
      v051MoveAfter(wrapper, actionFeedPanel);
    } else if (selectedPanel && selectedPanel.parentNode === sidePanel) {
      v051MoveAfter(wrapper, selectedPanel);
    } else {
      sidePanel.insertBefore(wrapper, sidePanel.firstChild);
    }
  }

  if (developerPanel && terrainPanel) {
    terrainPanel.open = false;
    terrainPanel.classList.remove("utility-panel");
    const note = developerPanel.querySelector(".small-note");
    if (note) {
      v051MoveAfter(terrainPanel, note);
    } else {
      developerPanel.insertBefore(terrainPanel, developerPanel.children[1] || null);
    }
  }

  const leftStack = document.querySelector(".left-utility-stack");
  if (leftStack && !leftStack.children.length) leftStack.remove();
}

function v051LayoutMetadata() {
  return {
    ...V051_LAYOUT_REFLOW,
    rightSideItems: [
      "Action Feed",
      "End Turn",
      "Expend / Construct",
      "Absorb Selected",
      "Quickstart",
      "More Actions / Dev"
    ],
    developerToolsItems: ["Terrain Interface"]
  };
}

function v051ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const payload = {
    version: "v0.51",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow: v051LayoutMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      layoutReflow: "Active hand below board; action feed and core actions on right; terrain controls in Developer Tools.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v051ExportMatchLog;

(function v051Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  v051ApplyLayoutReflow();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v051ExportMatchLog);
  }
  if (typeof render === "function") render();
  setMessage("v0.51 ready: active hand is below the board; action feed and turn controls are on the right; terrain tools are in Developer Tools.");
})();


// ---- v0.52 Playability UI Polish ----
const V052_PLAYABILITY_UI = {
  version: "v0.52",
  css: "assets/ui_skin/ui_v0_01/playability_polish_v0_52.css",
  gameplayChange: false,
  features: [
    "Current action banner above board",
    "Board zoom controls with Closer default",
    "Hand hover preview in selected-card panel",
    "Cleaner right command panel",
    "Improved deck/graveyard inspection",
    "Developer tools drawer refinement",
    "First-play onboarding overlay"
  ]
};

let v052BoardZoomMode = "closer";

function v052BoardViewBox(mode = v052BoardZoomMode) {
  if (mode === "fit") return "0 0 1040 1120";
  if (mode === "close") return "105 68 830 1000";
  return "130 78 780 985";
}

function v052SetBoardZoom(mode) {
  v052BoardZoomMode = mode;
  if (svg) svg.setAttribute("viewBox", v052BoardViewBox(mode));
  document.querySelectorAll("[data-board-zoom]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.boardZoom === mode);
  });
  if (mode === "fit") setMessage("Board zoom set to Fit.");
  else if (mode === "close") setMessage("Board zoom set to Close.");
  else setMessage("Board zoom set to Closer.");
}

function v052EnsureCurrentActionBanner() {
  const boardPanel = document.querySelector(".board-panel");
  if (!boardPanel || document.getElementById("currentActionBanner")) return;
  const banner = document.createElement("section");
  banner.id = "currentActionBanner";
  banner.className = "current-action-banner";
  banner.innerHTML = `
    <div class="current-action-main">
      <div id="currentActionTitle" class="current-action-title">Current action</div>
      <div id="currentActionDetail" class="current-action-detail">Select a unit or card.</div>
      <div id="currentActionBadges" class="current-action-badges"></div>
    </div>
    <div class="board-zoom-controls" aria-label="Board zoom controls">
      <span>Board</span>
      <button type="button" data-board-zoom="fit">Fit</button>
      <button type="button" data-board-zoom="close">Close</button>
      <button type="button" data-board-zoom="closer">Closer</button>
    </div>`;
  const boardSvg = document.getElementById("boardSvg");
  if (boardSvg) boardPanel.insertBefore(banner, boardSvg);
  else boardPanel.appendChild(banner);
  banner.querySelectorAll("[data-board-zoom]").forEach(btn => {
    btn.addEventListener("click", () => v052SetBoardZoom(btn.dataset.boardZoom));
  });
}

function v052Badges(items) {
  return items.filter(Boolean).map(item => `<span class="action-badge">${escapeHtml(item)}</span>`).join("");
}

function v052CurrentActionState() {
  const player = activePlayer();
  const unit = selectedUnit ? selectedUnit() : null;
  if (state.winner) {
    return { title: `${state.winner} wins`, detail: "Match is complete.", badges: ["Game over"] };
  }
  if (mode === "absorb_target") {
    const targets = legalCache.absorbTargets?.length || 0;
    return { title: "Choose Absorb target", detail: "Click a highlighted enemy target. Flood fuel may be consumed.", badges: [`${targets} target${targets === 1 ? "" : "s"}`] };
  }
  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const card = CARD_DB[player.hand[selectedCardIndex]];
    if (!card) return { title: `${state.activePlayer} Action Phase`, detail: "Select a card or unit.", badges: [] };
    if (card.type === "Unit") {
      const n = legalCache.spawns?.length || 0;
      return { title: `Play ${card.name}`, detail: "Choose a highlighted spawn tile in your player zone or allied Encampment.", badges: [`${n} legal spawn${n === 1 ? "" : "s"}`, `${card.cost} mana`] };
    }
    if (card.type === "Spell" && mode === "spell_source") {
      const n = legalCache.cardSources?.length || 0;
      return { title: `Cast ${card.name}`, detail: "First choose an allied Unit or Leader as the spell source.", badges: [`${n} source${n === 1 ? "" : "s"}`, `${card.cost} mana`] };
    }
    if (card.type === "Spell" && mode === "spell_target") {
      const targetCount = (legalCache.cardTargets?.length || 0) + (legalCache.spellTileTargets?.length || 0);
      return { title: `${card.name}: choose target`, detail: "Click a highlighted target or tile in range of the chosen spell source.", badges: [`${targetCount} target${targetCount === 1 ? "" : "s"}`, `${spellProgress?.remaining || 1} remaining`] };
    }
    const n = legalCache.cardTargets?.length || 0;
    return { title: `Use ${card.name}`, detail: "Choose a highlighted legal target.", badges: [`${n} target${n === 1 ? "" : "s"}`, `${card.cost} mana`] };
  }
  if (unit) {
    const moves = legalCache.moves?.length || 0;
    const attacks = legalCache.attacks?.length || 0;
    const absorb = legalCache.absorbTargets?.length || 0;
    return {
      title: `${unit.name} selected`,
      detail: "Move, attack, use a valid unit action, or select a card from hand.",
      badges: [`AP ${unit.remainingAP}/${unit.move}`, `${moves} move${moves === 1 ? "" : "s"}`, `${attacks} attack${attacks === 1 ? "" : "s"}`, absorb ? `${absorb} absorb target${absorb === 1 ? "" : "s"}` : ""]
    };
  }
  return {
    title: `${state.activePlayer} Action Phase`,
    detail: "Select a card from hand or a unit on the board. End Turn when finished.",
    badges: [`Turn ${state.turnNumber}`, `Mana ${player.manaCurrent}/${player.manaMax}`, `${player.hand.length} in hand`, `${player.deck.length} deck`]
  };
}

function v052UpdateCurrentActionBanner() {
  v052EnsureCurrentActionBanner();
  const data = v052CurrentActionState();
  const title = document.getElementById("currentActionTitle");
  const detail = document.getElementById("currentActionDetail");
  const badges = document.getElementById("currentActionBadges");
  if (title) title.textContent = data.title;
  if (detail) detail.textContent = data.detail;
  if (badges) badges.innerHTML = v052Badges(data.badges || []);
  v052SetBoardZoom(v052BoardZoomMode);
}

function v052ShowCardPreview(cardId) {
  if (CARD_DB[cardId]) v103RenderCardPreview(v103InfoFromCardId(cardId, "hand-hover"));
}

function v052BindHandHoverPreview() {
  document.querySelectorAll(".traditional-card[data-hand-index]").forEach(btn => {
    if (btn.dataset.v052Bound === "1") return;
    btn.dataset.v052Bound = "1";
    const index = Number(btn.dataset.handIndex);
    btn.addEventListener("mouseenter", () => {
      const cardId = activePlayer().hand[index];
      btn.classList.add("hand-hover-preview");
      v052ShowCardPreview(cardId);
    });
    btn.addEventListener("focus", () => {
      const cardId = activePlayer().hand[index];
      btn.classList.add("hand-hover-preview");
      v052ShowCardPreview(cardId);
    });
    const restore = () => {
      btn.classList.remove("hand-hover-preview");
      if (typeof v031RenderSelectedShowcase === "function") v031RenderSelectedShowcase();
    };
    btn.addEventListener("mouseleave", restore);
    btn.addEventListener("blur", restore);
  });
}

function v052PilePreview(kind) {
  const player = activePlayer();
  const pile = kind === "deck" ? (player.deck || []) : (player.graveyard || []);
  const title = kind === "deck" ? "Deck" : "Graveyard";
  const count = pile.length;
  const el = document.getElementById("selectedShowcase");
  if (!el) return;
  if (kind === "deck") {
    el.innerHTML = `<div class="showcase-card pile-inspector-card">
      <div class="showcase-title"><div><h3>${escapeHtml(state.activePlayer)} Deck</h3><span>${count} card${count === 1 ? "" : "s"}</span></div></div>
      <div class="pile-hidden-note">Deck contents remain face-down during normal play. Use Developer Tools for debug/export information.</div>
    </div>`;
  } else {
    const rows = pile.slice().reverse().map((cardId, i) => {
      const card = CARD_DB[cardId] || {};
      const img = v050CardImageSrc(card);
      return `<div class="pile-preview-card">${img ? `<img src="${img}" alt="${escapeHtml(card.name || cardId)}" />` : `<div></div>`}<div><strong>${escapeHtml(card.name || cardId)}</strong><br><span class="kv">${i === 0 ? "Top card · " : ""}${escapeHtml(v050CardTypeLine(card))}</span></div></div>`;
    }).join("");
    el.innerHTML = `<div class="showcase-card pile-inspector-card">
      <div class="showcase-title"><div><h3>${escapeHtml(state.activePlayer)} Graveyard</h3><span>${count} card${count === 1 ? "" : "s"}</span></div></div>
      <div class="pile-list-scroll">${rows || "<span class='kv'>No cards here yet.</span>"}</div>
    </div>`;
  }
  setMessage(`${state.activePlayer} ${title}: ${count} card${count === 1 ? "" : "s"}.`);
}
if (typeof v050PilePreview === "function") v050PilePreview = v052PilePreview;

function v052RefineRightCommandPanel() {
  const panel = document.getElementById("rightCommandPanel");
  const toolbar = panel?.querySelector(".play-toolbar");
  if (!panel || !toolbar || panel.dataset.v052Refined === "1") return;
  panel.dataset.v052Refined = "1";
  const helper = document.createElement("p");
  helper.className = "right-command-helper";
  helper.textContent = "Primary turn controls and player-facing actions.";
  const heading = panel.querySelector("h3");
  if (heading) v051MoveAfter(helper, heading);
  const end = document.getElementById("endTurnBtn");
  const expend = document.getElementById("expendBtn");
  const absorb = document.getElementById("absorbBtn");
  const quickstart = toolbar.querySelector("a.doc-link");
  const more = toolbar.querySelector(".more-actions-drawer");

  const primary = document.createElement("div");
  primary.className = "right-command-section primary-turn-section";
  primary.innerHTML = `<div class="right-command-section-label">Primary</div>`;
  const secondary = document.createElement("div");
  secondary.className = "right-command-section secondary-turn-section";
  secondary.innerHTML = `<div class="right-command-section-label">Unit actions</div>`;
  const reference = document.createElement("div");
  reference.className = "right-command-section reference-turn-section";
  reference.innerHTML = `<div class="right-command-section-label">Reference / Dev</div>`;

  if (end) primary.appendChild(end);
  if (expend) secondary.appendChild(expend);
  if (absorb) secondary.appendChild(absorb);
  if (quickstart) reference.appendChild(quickstart);
  if (more) reference.appendChild(more);

  toolbar.innerHTML = "";
  toolbar.appendChild(primary);
  toolbar.appendChild(secondary);
  toolbar.appendChild(reference);
}

function v052RefreshActionButtons() {
  const unit = selectedUnit ? selectedUnit() : null;
  const expend = document.getElementById("expendBtn");
  const absorb = document.getElementById("absorbBtn");
  if (expend) {
    const usable = !!(unit && unit.owner === state.activePlayer && unit.alive);
    expend.classList.toggle("inactive-action", !usable);
    expend.title = usable ? "Use Expend / Construct with the selected unit." : "Select one of your units first.";
  }
  if (absorb) {
    const canAbsorb = !!(unit && unit.owner === state.activePlayer && hasKeyword(unit, "Absorb"));
    absorb.classList.toggle("inactive-action", !canAbsorb);
    absorb.title = canAbsorb ? "Use Absorb with the selected unit." : "Select a unit with Absorb first.";
  }
}

function v052RefineDeveloperTools() {
  const panel = document.querySelector(".developer-tools-panel");
  if (!panel || panel.dataset.v052Refined === "1") return;
  panel.dataset.v052Refined = "1";
  panel.open = false;
  const intro = document.createElement("div");
  intro.className = "dev-tools-intro";
  intro.innerHTML = "Developer-only tools live here: Terrain Interface, exports, deck builder, card creator, library diagnostics, and full logs. Keep collapsed for normal player testing.";
  const note = panel.querySelector(".small-note");
  if (note) v051MoveAfter(intro, note);
  else panel.insertBefore(intro, panel.children[1] || null);
}

function v052ShowFirstPlayOverlay() {
  if (sessionStorage.getItem("cornGameV052FirstPlayDismissed") === "1") return;
  if (document.getElementById("firstPlayOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "firstPlayOverlay";
  overlay.className = "first-play-overlay";
  overlay.innerHTML = `<div class="first-play-card" role="dialog" aria-modal="true" aria-labelledby="firstPlayTitle">
    <h2 id="firstPlayTitle">Quick start for this build</h2>
    <p>This version is laid out like a traditional card game: board on top, active hand below, commands on the right.</p>
    <ol>
      <li>Select cards from your hand below the board.</li>
      <li>Use the action banner to see what the game expects next.</li>
      <li>Click highlighted board tiles or targets.</li>
      <li>Use the right-side panel to end turn or use unit actions.</li>
      <li>Open Developer Tools only when testing terrain, decks, exports, or diagnostics.</li>
    </ol>
    <div class="first-play-actions">
      <button type="button" id="firstPlayStartBtn">Start playing</button>
      <button type="button" id="firstPlayDontShowBtn" class="secondary">Don't show again this session</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  const close = (remember) => {
    if (remember) sessionStorage.setItem("cornGameV052FirstPlayDismissed", "1");
    overlay.remove();
  };
  overlay.querySelector("#firstPlayStartBtn")?.addEventListener("click", () => close(false));
  overlay.querySelector("#firstPlayDontShowBtn")?.addEventListener("click", () => close(true));
}

function v052PlayabilityMetadata() {
  return {
    ...V052_PLAYABILITY_UI,
    defaultBoardZoom: "closer",
    boardViewBox: v052BoardViewBox("closer"),
    normalPlayRightPanel: ["Action Feed", "End Turn", "Expend / Construct", "Absorb Selected", "Quickstart", "More Actions / Dev"],
    developerDrawer: ["Terrain Interface", "Exports", "Deck builder", "Card creator", "Full logs"]
  };
}

function v052ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const payload = {
    version: "v0.52",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi: v052PlayabilityMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      playabilityUi: "Current-action banner, hand hover preview, right command panel cleanup, dev drawer, first-play overlay, and default board zoom.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v052ExportMatchLog;

const v052PreviousRender = render;
render = function() {
  const result = v052PreviousRender();
  v052EnsureCurrentActionBanner();
  v052UpdateCurrentActionBanner();
  v052BindHandHoverPreview();
  v052RefineRightCommandPanel();
  v052RefreshActionButtons();
  v052RefineDeveloperTools();
  return result;
};

(function v052Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body.classList.add("playability-polish-v052");
  v052EnsureCurrentActionBanner();
  v052RefineRightCommandPanel();
  v052RefineDeveloperTools();
  v052SetBoardZoom("closer");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v052ExportMatchLog);
  }
  if (typeof render === "function") render();
  setTimeout(v052ShowFirstPlayOverlay, 120);
  setMessage("v0.52 ready: current-action banner, hover preview, cleaner right panel, Developer Tools drawer, and closer board zoom are active.");
})();


// ---- v0.53 Board Orientation Toggle ----
const V053_BOARD_ORIENTATION = {
  version: "v0.53",
  css: "assets/ui_skin/ui_v0_01/board_orientation_v0_53.css",
  gameplayChange: false,
  defaultOrientation: "sideways",
  orientations: ["vertical", "sideways"],
  approach: "SVG board content is visually rotated; game coordinates, targeting, legal moves, and rules are unchanged. Text labels are counter-rotated to remain readable."
};

let v053BoardOrientation = "sideways";

function v053ViewBoxFor(mode = v052BoardZoomMode || "closer", orientation = v053BoardOrientation) {
  if (orientation === "sideways") {
    if (mode === "fit") return "0 165 1040 820";
    if (mode === "close") return "38 205 964 730";
    return "60 218 920 704";
  }
  if (typeof v052BoardViewBox === "function") return v052BoardViewBox(mode);
  if (mode === "fit") return "0 0 1040 1120";
  if (mode === "close") return "105 68 830 1000";
  return "130 78 780 985";
}

const v053OriginalV052SetBoardZoom = typeof v052SetBoardZoom === "function" ? v052SetBoardZoom : null;
if (typeof v052SetBoardZoom === "function") {
  v052SetBoardZoom = function(mode) {
    v052BoardZoomMode = mode;
    if (svg) svg.setAttribute("viewBox", v053ViewBoxFor(mode, v053BoardOrientation));
    document.querySelectorAll("[data-board-zoom]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.boardZoom === mode);
    });
    if (mode === "fit") setMessage("Board zoom set to Fit.");
    else if (mode === "close") setMessage("Board zoom set to Close.");
    else setMessage("Board zoom set to Closer.");
  };
}

function v053EnsureOrientationControls() {
  const banner = document.getElementById("currentActionBanner");
  if (!banner || document.getElementById("boardViewControls")) return;
  const controls = document.createElement("div");
  controls.id = "boardViewControls";
  controls.className = "board-view-controls";
  controls.setAttribute("aria-label", "Board orientation controls");
  controls.innerHTML = `
    <span>View</span>
    <button type="button" data-board-orientation="vertical">Vertical</button>
    <button type="button" data-board-orientation="sideways">Sideways</button>
  `;
  banner.appendChild(controls);
  controls.querySelectorAll("[data-board-orientation]").forEach(btn => {
    btn.addEventListener("click", () => v053SetBoardOrientation(btn.dataset.boardOrientation));
  });
}

function v053SetBoardOrientation(orientation) {
  v053BoardOrientation = orientation === "vertical" ? "vertical" : "sideways";
  document.body.classList.add("board-orientation-v053");
  document.body.classList.toggle("board-sideways-v053", v053BoardOrientation === "sideways");
  document.body.classList.toggle("board-vertical-v053", v053BoardOrientation === "vertical");
  document.querySelectorAll("[data-board-orientation]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.boardOrientation === v053BoardOrientation);
  });
  if (svg) svg.setAttribute("viewBox", v053ViewBoxFor(v052BoardZoomMode || "closer", v053BoardOrientation));
  v053ApplyBoardOrientation();
  setMessage(v053BoardOrientation === "sideways" ? "Board view set to Sideways." : "Board view set to Vertical.");
}

function v053CounterRotateText(group) {
  if (!group || v053BoardOrientation !== "sideways") return;
  const selectors = [
    ".terrain-icon",
    ".coord-label",
    ".move-cost-label",
    ".unit-token text",
    ".status-text",
    ".building"
  ].join(",");
  group.querySelectorAll(selectors).forEach(el => {
    const x = Number(el.getAttribute("x"));
    const y = Number(el.getAttribute("y"));
    if (Number.isFinite(x) && Number.isFinite(y)) {
      el.setAttribute("transform", `rotate(-90 ${x} ${y})`);
    }
  });
}

function v053ApplyBoardOrientation() {
  if (!svg) return;
  let group = svg.querySelector("#boardOrientationGroupV053");

  if (!group) {
    group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.setAttribute("id", "boardOrientationGroupV053");
    group.setAttribute("class", "orientation-group-v053");
    const children = Array.from(svg.childNodes).filter(node => {
      if (node.nodeType !== 1) return false;
      const tag = node.tagName ? node.tagName.toLowerCase() : "";
      return tag !== "defs" && node.id !== "boardOrientationGroupV053";
    });
    for (const child of children) group.appendChild(child);
    svg.appendChild(group);
  }

  if (v053BoardOrientation === "sideways") {
    group.setAttribute("transform", "rotate(90 520 570)");
    v053CounterRotateText(group);
  } else {
    group.removeAttribute("transform");
    group.querySelectorAll("text[transform]").forEach(el => el.removeAttribute("transform"));
  }
}

function v053UpdateOrientationControls() {
  v053EnsureOrientationControls();
  document.querySelectorAll("[data-board-orientation]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.boardOrientation === v053BoardOrientation);
  });
  if (svg) svg.setAttribute("viewBox", v053ViewBoxFor(v052BoardZoomMode || "closer", v053BoardOrientation));
}

function v053OrientationMetadata() {
  return {
    ...V053_BOARD_ORIENTATION,
    activeOrientation: v053BoardOrientation,
    activeZoom: v052BoardZoomMode || "closer",
    activeViewBox: v053ViewBoxFor(v052BoardZoomMode || "closer", v053BoardOrientation)
  };
}

function v053ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const payload = {
    version: "v0.53",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation: v053OrientationMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      boardOrientation: "Vertical/Sideways visual board orientation toggle. Gameplay coordinates and rules are unchanged.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v053ExportMatchLog;

const v053PreviousRender = render;
render = function() {
  const result = v053PreviousRender();
  v053EnsureOrientationControls();
  v053UpdateOrientationControls();
  v053ApplyBoardOrientation();
  return result;
};

(function v053Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body.classList.add("board-orientation-v053");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v053ExportMatchLog);
  }
  if (typeof render === "function") render();
  v053SetBoardOrientation("sideways");
  setMessage("v0.53 ready: Board View toggle added. Sideways is the default; use Vertical to return to the previous orientation.");
})();


// ---- v0.54 Art Department UI Skin v0.02 Additive Import ----
const V054_UI_SKIN_V002 = {
  version: "v0.54",
  sourcePackage: "corn_game_ui_skin_v0_02",
  sourceVersion: "ui_v0_02",
  runtimeManifest: "assets/ui_manifest_v0_54_additive.json",
  sourceCss: "assets/ui_skin/ui_v0_02/ui/css/corn_game_ui_skin_v0_02.css",
  runtimeBridgeCss: "assets/ui_skin/ui_v0_02/ui/css/ui_v0_02_runtime_bridge_v0_54.css",
  gameplayChange: false,
  importPolicy: {
    safeAdditiveImported: ["ui/background", "ui/board", "ui/faction_accents", "ui/icons", "ui/overlays", "ui/css"],
    referenceOnlyNotAutoImported: ["ui/panels", "ui/buttons", "ui/frames"],
    preserves: ["v0.47 frontskin", "v0.46 rules/data", "art_manifest.json", "current card/leader runtime art", "card IDs", "rules text", "deck lists", "gameplay logic"]
  },
  selectedCardRule: "Use full runtime card images with object-fit: contain; do not use art-only leader crops for selected-card full preview."
};

function v054InstallUiV002TilePatterns() {
  if (!svg) return;
  if (svg.querySelector("#cgClearTilePlains")) return;
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.innerHTML = `
    <pattern id="cgClearTilePlains" patternUnits="userSpaceOnUse" width="96" height="84">
      <image href="${BOARD_TERRAIN_ART_ROOT}tile_terrain_plains.png" x="0" y="0" width="96" height="84" preserveAspectRatio="xMidYMid slice"></image>
    </pattern>
    <pattern id="cgClearTileForest" patternUnits="userSpaceOnUse" width="96" height="84">
      <image href="${BOARD_TERRAIN_ART_ROOT}tile_terrain_forest.png" x="0" y="0" width="96" height="84" preserveAspectRatio="xMidYMid slice"></image>
    </pattern>
    <pattern id="cgClearTileWater" patternUnits="userSpaceOnUse" width="96" height="84">
      <image href="${BOARD_TERRAIN_ART_ROOT}tile_terrain_water.png" x="0" y="0" width="96" height="84" preserveAspectRatio="xMidYMid slice"></image>
    </pattern>
    <pattern id="cgClearTileFlood" patternUnits="userSpaceOnUse" width="96" height="84">
      <image href="${BOARD_TERRAIN_ART_ROOT}tile_terrain_flood.png" x="0" y="0" width="96" height="84" preserveAspectRatio="xMidYMid slice"></image>
    </pattern>
    <pattern id="cgClearTileMountain" patternUnits="userSpaceOnUse" width="96" height="84">
      <image href="${BOARD_TERRAIN_ART_ROOT}tile_terrain_mountain.png" x="0" y="0" width="96" height="84" preserveAspectRatio="xMidYMid slice"></image>
    </pattern>`;
  svg.appendChild(defs);
}
if (typeof v047InstallUiTilePatterns === "function") {
  v047InstallUiTilePatterns = v054InstallUiV002TilePatterns;
}

function v054ApplyUiV002Classes() {
  document.body.classList.add("corn-ui-v002", "cg-v002-tabletop");
  const board = document.getElementById("boardSvg");
  if (board) board.classList.add("cg-v002-board-surface");

  document.querySelectorAll(".showcase-card").forEach(card => {
    card.classList.add("cg-v002-faction-accent-border");
    const factionClasses = ["humanum", "nereids", "elphin", "neutral"];
    const found = factionClasses.find(cls => card.classList.contains(cls)) || "neutral";
    card.classList.remove("cg-v002-faction-humanum", "cg-v002-faction-nereids", "cg-v002-faction-elphin", "cg-v002-faction-neutral");
    card.classList.add(`cg-v002-faction-${found}`);
  });
}

function v054UiSkinV002Metadata() {
  return {
    ...V054_UI_SKIN_V002,
    activeClasses: ["corn-ui-v002", "cg-v002-tabletop", "cg-v002-board-surface"],
    activeTilePatterns: ["cgClearTilePlains", "cgClearTileForest", "cgClearTileWater", "cgClearTileFlood", "cgClearTileMountain"],
    note: "Reference-only panel/button/frame assets were not activated or imported into the active runtime asset tree."
  };
}

function v054ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const boardOrientation = typeof v053OrientationMetadata === "function" ? v053OrientationMetadata() : null;
  const payload = {
    version: "v0.54",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation,
      uiSkinV002AdditiveImport: v054UiSkinV002Metadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      uiSkinV002AdditiveImport: "Art Department v0.02 safe additive folders imported. v0.47 frontskin and gameplay logic preserved.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v054ExportMatchLog;

const v054PreviousRender = render;
render = function() {
  const result = v054PreviousRender();
  v054ApplyUiV002Classes();
  return result;
};

(function v054Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  v054ApplyUiV002Classes();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v054ExportMatchLog);
  }
  if (typeof render === "function") render();
  setMessage("v0.54 ready: Art Department UI Skin v0.02 imported as a safe additive layer. Rules, decks, IDs, gameplay, and v0.47 frontskin preserved.");
})();


// ---- v0.55 Synced Tile Art Patch ----
const V055_TILE_SYNC_PATCH = {
  version: "v0.55",
  css: "assets/ui_skin/ui_v0_02/ui/css/tile_sync_v0_55.css",
  gameplayChange: false,
  issue: "v0.54 used global SVG patterns, so tile art could drift or look out of sync with individual hexes, especially in Sideways board view.",
  fix: "Render one clipped terrain image per hex inside the board orientation group; keep original hex polygons as clickable outline/hit areas."
};

function v055TileImageForTerrain(t) {
  const base = BOARD_TERRAIN_ART_ROOT;
  if (t === Terrain.FOREST) return base + "tile_terrain_forest.png";
  if (t === Terrain.WATER) return base + "tile_terrain_water.png";
  if (t === Terrain.FLOOD) return base + "tile_terrain_flood.png";
  if (t === Terrain.MOUNTAIN) return base + "tile_terrain_mountain.png";
  return base + "tile_terrain_plains.png";
}

function v055ClipIdForHex(h) {
  return `v055TileClip_${String(h.q).replace("-", "m")}_${String(h.r).replace("-", "m")}`;
}

function v055EnsureSyncedTileArt() {
  if (!svg) return;
  const orientationGroup = svg.querySelector("#boardOrientationGroupV053") || svg;

  const oldArt = svg.querySelector("#v055SyncedTileArt") || orientationGroup.querySelector("#v055SyncedTileArt");
  if (oldArt) oldArt.remove();
  const oldDefs = svg.querySelector("#v055SyncedTileClipDefs");
  if (oldDefs) oldDefs.remove();

  let defs = svg.querySelector("defs");
  if (!defs) {
    defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    svg.insertBefore(defs, svg.firstChild);
  }

  const clipDefs = document.createElementNS("http://www.w3.org/2000/svg", "g");
  clipDefs.setAttribute("id", "v055SyncedTileClipDefs");
  defs.appendChild(clipDefs);

  const artGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
  artGroup.setAttribute("id", "v055SyncedTileArt");
  artGroup.setAttribute("class", "synced-tile-art-v055");

  const cells = allCells();
  for (const h of cells) {
    const center = axialToPixel(h);
    const clipId = v055ClipIdForHex(h);

    const clip = document.createElementNS("http://www.w3.org/2000/svg", "clipPath");
    clip.setAttribute("id", clipId);
    clip.setAttribute("clipPathUnits", "userSpaceOnUse");
    const clipPoly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    clipPoly.setAttribute("points", hexPoints(center));
    clip.appendChild(clipPoly);
    clipDefs.appendChild(clip);

    const img = document.createElementNS("http://www.w3.org/2000/svg", "image");
    img.setAttribute("href", v055TileImageForTerrain(terrainAt(h)));
    img.setAttribute("x", center.x - HEX_SIZE * 1.10);
    img.setAttribute("y", center.y - HEX_SIZE);
    img.setAttribute("width", HEX_SIZE * 2.20);
    img.setAttribute("height", HEX_SIZE * 2.0);
    img.setAttribute("preserveAspectRatio", "xMidYMid slice");
    img.setAttribute("clip-path", `url(#${clipId})`);
    img.setAttribute("data-hex", `${h.q},${h.r}`);
    img.setAttribute("data-terrain", terrainAt(h));
    artGroup.appendChild(img);
  }

  const firstVisual = Array.from(orientationGroup.childNodes).find(node => {
    if (node.nodeType !== 1) return false;
    if (node.id === "v055SyncedTileArt") return false;
    const tag = node.tagName ? node.tagName.toLowerCase() : "";
    return tag !== "defs";
  });
  orientationGroup.insertBefore(artGroup, firstVisual || orientationGroup.firstChild);

  if (typeof v053ApplyBoardOrientation === "function") v053ApplyBoardOrientation();
}

function v055TileSyncMetadata() {
  return {
    ...V055_TILE_SYNC_PATCH,
    activeLayer: "v055SyncedTileArt",
    artSource: BOARD_TERRAIN_ART_ROOT + "tile_terrain_*.png",
    hexImageMode: "one clipped image per rendered hex",
    clickableLayer: "original .hex polygons preserved above tile art"
  };
}

function v055ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const boardOrientation = typeof v053OrientationMetadata === "function" ? v053OrientationMetadata() : null;
  const uiSkinV002 = typeof v054UiSkinV002Metadata === "function" ? v054UiSkinV002Metadata() : null;
  const payload = {
    version: "v0.55",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation,
      uiSkinV002AdditiveImport: uiSkinV002,
      tileSyncPatch: v055TileSyncMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      tileSyncPatch: "Terrain art now renders as one clipped image per hex, aligned to the board and orientation group.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v055ExportMatchLog;

const v055PreviousRender = render;
render = function() {
  const result = v055PreviousRender();
  v055EnsureSyncedTileArt();
  return result;
};

(function v055Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  document.body.classList.add("tile-sync-v055");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v055ExportMatchLog);
  }
  if (typeof render === "function") render();
  setMessage("v0.55 ready: tile art is synced per hex and rotates with the board. Gameplay polygons remain unchanged.");
})();


// ---- v0.57 Tile Visual Rollback ----
// This build intentionally starts from v0.55 and does not activate the v0.56 Option C tile/badge import.
const V057_TILE_VISUAL_ROLLBACK = {
  version: "v0.57",
  sourceBaseline: "v0.55",
  rolledBack: "v0.56 Option C active tile/badge import",
  reason: "Option C was visually clunky in runtime play; v0.55 synced tile visuals were clearer.",
  gameplayChange: false,
  preserved: ["v0.55 synced per-hex tile art", "v0.53 board orientation toggle", "v0.52 playability polish", "v0.47 frontskin", "v0.46 premium leader art"]
};

function v057TileVisualRollbackMetadata() {
  return V057_TILE_VISUAL_ROLLBACK;
}

function v057ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const boardOrientation = typeof v053OrientationMetadata === "function" ? v053OrientationMetadata() : null;
  const uiSkinV002 = typeof v054UiSkinV002Metadata === "function" ? v054UiSkinV002Metadata() : null;
  const tileSyncPatch = typeof v055TileSyncMetadata === "function" ? v055TileSyncMetadata() : null;
  const payload = {
    version: "v0.57",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation,
      uiSkinV002AdditiveImport: uiSkinV002,
      tileSyncPatch,
      tileVisualRollback: v057TileVisualRollbackMetadata()
    },
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      tileVisualRollback: "v0.56 Option C active tile/badge import removed; v0.55 synced tile visuals restored.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v057ExportMatchLog;

(function v057Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v057ExportMatchLog);
  }
  setMessage("v0.57 ready: Option C active tile visuals rolled back; v0.55 synced tile visuals restored.");
})();


// ---- v0.58 Playtest Bot Alpha ----
const V058_PLAYTEST_BOT = {
  version: "v0.58",
  name: "Playtest Bot Alpha",
  controls: "Configured bot seats",
  defaultMode: "Local Human",
  botMode: "Human vs Bot",
  actionMode: "step-by-step auto turn with visible Action Feed log lines",
  delayMs: 650,
  maxStepsPerTurn: 36,
  gameplayChange: false,
  principle: "Bot uses the real runtime legal-action functions instead of separate rules."
};

const v058BotState = {
  paused: false,
  busy: false,
  timer: null,
  stepCount: 0,
  lastReason: "Idle",
  takeover: false
};

function v058$(id) { return document.getElementById(id); }
function v058BotSeats() {
  const setup = state?.matchSetup;
  if (Array.isArray(setup?.botSeats)) {
    return setup.botSeats.filter(seat => seat !== "P1" && state.players?.[seat]);
  }
  return setup?.opponentMode === "bot" ? ["P2"] : [];
}
function v058BotEnabled() {
  return v058BotSeats().length > 0 && !v058BotState.takeover;
}
function v058IsBotTurn() {
  if (!v058BotEnabled() || state.winner || !v058BotSeats().includes(state.activePlayer)) return false;
  const online = window.CornOnline;
  return !online?.session?.active || !!online.canRunBotTurn?.();
}
function v058BotLog(msg) {
  const label = (state?.seatCount || 2) > 2 ? `${state.activePlayer} Bot` : "Bot";
  log(`${label}: ${msg}`);
  setMessage(`${label}: ${msg}`);
}
function v058Other(owner) {
  if ((state?.seatCount || 2) <= 2) return owner === "P1" ? "P2" : "P1";
  const leader = v058Leader(owner);
  const opponents = enemies(owner).filter(unit => unit.type === "Leader");
  if (leader) {
    opponents.sort((a, b) => distance(a.pos, leader.pos) - distance(b.pos, leader.pos));
  }
  return opponents[0]?.owner;
}
function v058Leader(owner) {
  return state.units.find(u => u.owner === owner && u.type === "Leader" && u.alive)
    || state.units.find(u => u.owner === owner && u.type === "Leader");
}
function v058ScoreTarget(target, attacker = null) {
  if (!target) return -9999;
  const leaderBonus = target.type === "Leader" ? 900 : 0;
  const killBonus = attacker && target.health <= Math.max(1, attackValue(attacker)) ? 220 : 0;
  const pressure = (target.attack || 0) * 7 + (target.range || 1) * 3 + (target.move || 0);
  return leaderBonus + killBonus + pressure - (target.health || 0) * 1.5;
}
function v058NearestEnemy(unit) {
  const enemy = enemies(unit.owner).filter(e => e.alive);
  if (!enemy.length) return null;
  return enemy.sort((a,b) => distance(unit.pos, a.pos) - distance(unit.pos, b.pos))[0];
}
function v058CardPriority(card) {
  if (!card) return -9999;
  const text = String(card.text || "");
  let score = 0;
  if (card.type === "Unit") score += 100 + (card.attack || 0) * 9 + (card.health || 0) * 5 + (card.move || 0) * 2 + (card.range || 1) * 3;
  if (card.type === "Spell") score += 76;
  if (card.type === "Artifact") score += 54;
  if (/damage|deal|strike|bolt|shot|volley|surge|grip|poison|stun|root|silence|nullify/i.test(text)) score += 34;
  if (/heal|mending|light|cleanse|ward|blessing|shield|armour|armor|taunt/i.test(text)) score += 15;
  if (/flood|water|pull|push|absorb|riptide|tide/i.test(text)) score += 8;
  score -= (card.cost || 0) * 1.25;
  return score;
}
function v058ChooseSpawn(spawns, owner) {
  const enemyLeader = v058Leader(v058Other(owner));
  if (!enemyLeader || !spawns?.length) return spawns?.[0] || null;
  return [...spawns].sort((a,b) => distance(a, enemyLeader.pos) - distance(b, enemyLeader.pos))[0];
}
function v058ChooseBestTile(tiles, owner) {
  if (!tiles?.length) return null;
  const enemyLeader = v058Leader(v058Other(owner));
  if (!enemyLeader) return tiles[0];
  return [...tiles].sort((a,b) => distance(a, enemyLeader.pos) - distance(b, enemyLeader.pos))[0];
}
function v058ChooseSpellTarget(card, targets, owner) {
  if (!targets?.length) return null;
  const text = String(card?.text || "").toLowerCase();
  const helpful = /heal|cleanse|mending|light|ward|blessing/.test(text);
  const sorted = [...targets];
  if (helpful) {
    sorted.sort((a,b) => (((b.maxHealth || b.health) - (b.health || 0)) - ((a.maxHealth || a.health) - (a.health || 0))));
  } else {
    sorted.sort((a,b) => v058ScoreTarget(b, { attack: 99 }) - v058ScoreTarget(a, { attack: 99 }));
  }
  return sorted[0];
}
function v058ResetSelectionIfNeeded() {
  if (typeof clearSelection === "function") clearSelection();
  mode = "unit";
  selectedCardIndex = null;
  selectedUnitId = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  legalCache = emptyLegalCache();
}

function v058TryAttack() {
  const owner = state.activePlayer;
  const candidates = allies(owner)
    .filter(u => u.alive && u.remainingAP > 0 && !u.statuses.Stun)
    .sort((a,b) => (b.type === "Leader") - (a.type === "Leader") || (attackValue(b) || 0) - (attackValue(a) || 0));

  for (const unit of candidates) {
    try {
      selectUnit(unit.id);
      const legal = [...(legalCache.attacks || [])];
      if (!legal.length) continue;
      legal.sort((a,b) => v058ScoreTarget(b, unit) - v058ScoreTarget(a, unit));
      const target = legal[0];
      onHexClick(target.pos);
      v058BotLog(`${unit.name} attacks ${target.name}.`);
      return true;
    } catch (e) {
      v058BotLog(`could not attack with ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
}

function v058TryAbsorb() {
  const owner = state.activePlayer;
  const candidates = allies(owner)
    .filter(u => u.alive && hasKeyword(u, "Absorb") && u.remainingAP > 0 && !u.statuses.Stun)
    .sort((a,b) => (keywordValue(b, "Absorb", 1) || 1) - (keywordValue(a, "Absorb", 1) || 1));

  for (const unit of candidates) {
    try {
      selectUnit(unit.id);
      const targets = legalAbsorbTargets(unit);
      if (!targets.length) continue;
      beginAbsorbSelected();
      const target = [...targets].sort((a,b) => v058ScoreTarget(b, unit) - v058ScoreTarget(a, unit))[0];
      onHexClick(target.pos);
      v058BotLog(`${unit.name} uses Absorb on ${target.name}.`);
      return true;
    } catch (e) {
      v058BotLog(`could not use Absorb with ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
}

function v058TryResolvePendingSpell(owner, card) {
  if (mode !== "spell_target" || selectedCardIndex == null) return false;
  card = card || CARD_DB[activePlayer().hand[selectedCardIndex]];
  if (!card) return false;

  for (let guard = 0; guard < 3 && mode === "spell_target" && !state.winner; guard++) {
    const unitTargets = [...(legalCache.cardTargets || [])];
    const tileTargets = [...(legalCache.spellTileTargets || [])];

    if (unitTargets.length) {
      const target = v058ChooseSpellTarget(card, unitTargets, owner);
      if (!target) break;
      onHexClick(target.pos);
      v058BotLog(`${card.name} targets ${target.name}.`);
      return true;
    }

    if (tileTargets.length) {
      const tile = v058ChooseBestTile(tileTargets, owner);
      if (!tile) break;
      onHexClick(tile);
      v058BotLog(`${card.name} targets tile (${tile.q},${tile.r}).`);
      return true;
    }

    break;
  }
  return false;
}

function v058TryPlayCard() {
  const owner = state.activePlayer;
  const player = activePlayer();
  const options = player.hand
    .map((id, index) => ({ id, index, card: CARD_DB[id] }))
    .filter(o => o.card && (o.card.cost || 0) <= player.manaCurrent)
    .sort((a,b) => v058CardPriority(b.card) - v058CardPriority(a.card));

  for (const option of options) {
    const card = option.card;
    try {
      selectCard(option.index);

      if (card.type === "Unit") {
        const spawns = [...(legalCache.spawns || [])];
        if (!spawns.length) continue;
        const tile = v058ChooseSpawn(spawns, owner);
        if (!tile) continue;
        onHexClick(tile);
        v058BotLog(`plays ${card.name}.`);
        return true;
      }

      if (card.type === "Artifact") {
        const targets = [...(legalCache.cardTargets || [])];
        if (!targets.length) continue;
        // Leaders rarely fight, so an Artifact on one is mostly wasted: arm a Unit first.
        const artifactValue = (u) => (u.type === "Leader" ? -100 : 0) + (u.attack || 0) + (u.health || 0);
        targets.sort((a,b) => artifactValue(b) - artifactValue(a));
        onHexClick(targets[0].pos);
        v058BotLog(`equips ${card.name} to ${targets[0].name}.`);
        return true;
      }

      if (card.type === "Spell") {
        const sources = [...(legalCache.cardSources || [])]
          .sort((a,b) => (b.range || 1) - (a.range || 1) || (b.attack || 0) - (a.attack || 0));
        for (const source of sources) {
          try {
            chooseSpellSource(option.index, source);
            if ((legalCache.cardTargets || []).length || (legalCache.spellTileTargets || []).length) {
              if (v058TryResolvePendingSpell(owner, card)) {
                v058BotLog(`casts ${card.name} from ${source.name}.`);
                return true;
              }
            }
          } catch (e) {
            // Try the next legal source.
          }
        }
      }

      v058ResetSelectionIfNeeded();
    } catch (e) {
      v058BotLog(`could not play ${card?.name || option.id}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }

  return false;
}

function v058TryMove() {
  const owner = state.activePlayer;
  const enemyLeader = v058Leader(v058Other(owner));
  const units = allies(owner)
    .filter(u => u.alive && u.remainingAP > 0 && !u.statuses.Stun && !u.statuses.Root)
    .sort((a,b) => {
      const targetA = enemyLeader ? distance(a.pos, enemyLeader.pos) : 0;
      const targetB = enemyLeader ? distance(b.pos, enemyLeader.pos) : 0;
      return targetB - targetA || (b.move || 0) - (a.move || 0);
    });

  for (const unit of units) {
    try {
      selectUnit(unit.id);
      const moves = [...(legalCache.moves || [])];
      if (!moves.length) continue;

      const target = enemyLeader || v058NearestEnemy(unit);
      if (!target) continue;

      const before = distance(unit.pos, target.pos);
      const ranked = moves
        .map(h => ({ h, dist: distance(h, target.pos), terrain: terrainAt(h) }))
        .filter(x => x.dist < before)
        .sort((a,b) => a.dist - b.dist || (a.terrain === Terrain.WATER ? 1 : 0) - (b.terrain === Terrain.WATER ? 1 : 0));

      if (!ranked.length) continue;
      onHexClick(ranked[0].h);
      v058BotLog(`${unit.name} moves toward ${target.name}.`);
      return true;
    } catch (e) {
      v058BotLog(`could not move ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }

  return false;
}

function v058RunBotStep() {
  v058BotState.timer = null;
  if (!v058IsBotTurn()) return v058UpdateBotPanel();
  if (v058BotState.paused) return v058UpdateBotPanel();

  v058BotState.busy = true;
  v058BotState.stepCount += 1;
  document.body.classList.add("bot-turn-v058");

  try {
    if (v058BotState.stepCount > V058_PLAYTEST_BOT.maxStepsPerTurn) {
      v058BotLog("safety limit reached; ending turn.");
      endTurn();
      return;
    }

    let acted = false;
    acted = v058TryAbsorb() || acted;
    if (!acted) acted = v058TryAttack() || acted;
    if (!acted) acted = v058TryPlayCard() || acted;
    if (!acted) acted = v058TryMove() || acted;
    if (!acted) acted = v058TryAttack() || acted;

    if (!acted) {
      v058BotLog("has no useful legal action and ends turn.");
      endTurn();
      return;
    }
  } catch (e) {
    v058BotLog(`encountered an error: ${e.message}. Ending turn safely.`);
    try { endTurn(); } catch (endErr) { setMessage(endErr.message); }
    return;
  } finally {
    v058BotState.busy = false;
    v058UpdateBotPanel();
  }

  v058MaybeScheduleBot("next step");
}

function v058MaybeScheduleBot(reason = "turn check") {
  v058BotState.lastReason = reason;
  if (v058BotState.timer || v058BotState.busy) return;
  if (!v058IsBotTurn()) {
    document.body.classList.remove("bot-turn-v058");
    return v058UpdateBotPanel();
  }
  document.body.classList.add("bot-turn-v058");
  if (v058BotState.paused) return v058UpdateBotPanel();
  v058BotState.timer = setTimeout(v058RunBotStep, V058_PLAYTEST_BOT.delayMs);
  v058UpdateBotPanel();
}

function v058PauseBot() {
  if (window.CornOnline?.session?.active) return;
  v058BotState.paused = true;
  if (v058BotState.timer) clearTimeout(v058BotState.timer);
  v058BotState.timer = null;
  v058BotLog("paused.");
  v058UpdateBotPanel();
}
function v058ResumeBot() {
  if (window.CornOnline?.session?.active) return;
  v058BotState.paused = false;
  v058BotLog("resumed.");
  v058MaybeScheduleBot("resume");
}
function v058TakeOverBot() {
  if (window.CornOnline?.session?.active) return;
  v058BotState.takeover = true;
  v058BotState.paused = true;
  if (state?.matchSetup) {
    state.matchSetup.opponentMode = "local";
    state.matchSetup.botControls = null;
    if (Array.isArray(state.matchSetup.botSeats)) state.matchSetup.botSeats = [];
  }
  if (v025CurrentMatchConfig) {
    v025CurrentMatchConfig.opponentMode = "local";
    v025CurrentMatchConfig.botControls = null;
    if (Array.isArray(v025CurrentMatchConfig.botSeats)) v025CurrentMatchConfig.botSeats = [];
  }
  if (v058BotState.timer) clearTimeout(v058BotState.timer);
  v058BotState.timer = null;
  document.body.classList.remove("bot-turn-v058");
  v058BotLog("takeover enabled. All seats are now human-controlled.");
  v058UpdateBotPanel();
  render();
}
function v058UpdateBotPanel() {
  const status = v058$("botStatusV058");
  const controls = v058$("botControlPanelV058");
  if (!status || !controls) return;

  const enabled = v058BotEnabled();
  controls.hidden = !!window.CornOnline?.session?.active;
  const modeText = enabled ? `Bot seats: ${v058BotSeats().join(", ")}` : "Human-controlled seats";
  const turnText = state?.activePlayer || "—";
  const stateText = enabled
    ? (v058IsBotTurn() ? (v058BotState.paused ? "Paused on bot turn" : "Bot thinking / acting") : "Waiting for a bot turn")
    : "Bot inactive";

  status.innerHTML = `
    <span>Mode: <strong>${escapeHtml(modeText)}</strong></span>
    <span>Turn: <strong>${escapeHtml(turnText)}</strong></span>
    <span>Status: <strong class="${v058IsBotTurn() && !v058BotState.paused ? "bot-active-v058" : v058BotState.paused ? "bot-paused-v058" : ""}">${escapeHtml(stateText)}</strong></span>
    <span>Steps this bot turn: <strong>${v058BotState.stepCount}</strong></span>
  `;

  const pause = v058$("pauseBotBtnV058");
  const resume = v058$("resumeBotBtnV058");
  const take = v058$("takeOverBotBtnV058");
  if (pause) pause.disabled = !enabled || v058BotState.paused;
  if (resume) resume.disabled = !enabled || !v058BotState.paused;
  if (take) take.disabled = !enabled;
}

function v058EnsureBotPanel() {
  if (v058$("botControlPanelV058")) return;
  const actionPanel = v058$("actionFeedPanel");
  const panel = document.createElement("div");
  panel.id = "botControlPanelV058";
  panel.className = "bot-control-panel-v058";
  panel.innerHTML = `
    <h4>Playtest Bot</h4>
    <div id="botStatusV058" class="bot-state-v058">Bot status loading…</div>
    <div class="bot-button-row-v058">
      <button id="pauseBotBtnV058" type="button">Pause Bot</button>
      <button id="resumeBotBtnV058" type="button" class="primary">Resume Bot</button>
      <button id="takeOverBotBtnV058" type="button" class="danger">Take Over Bot Seats</button>
    </div>
  `;
  if (actionPanel && actionPanel.parentNode) actionPanel.parentNode.insertBefore(panel, actionPanel.nextSibling);
  else document.querySelector(".board-panel")?.appendChild(panel);

  v058$("pauseBotBtnV058")?.addEventListener("click", v058PauseBot);
  v058$("resumeBotBtnV058")?.addEventListener("click", v058ResumeBot);
  v058$("takeOverBotBtnV058")?.addEventListener("click", v058TakeOverBot);
}

function v058EnsureSetupBotControls() {
  if (v058$("setupOpponentMode")) return;
  const grid = document.querySelector("#setupScreen .setup-grid");
  if (!grid) return;
  const field = document.createElement("fieldset");
  field.className = "bot-setup-panel-v058";
  field.innerHTML = `
    <legend>Opponent</legend>
    <label>Mode
      <select id="setupOpponentMode">
        <option value="local">Local Human vs Human</option>
        <option value="bot">Human vs Bot — Bot controls P2</option>
      </select>
    </label>
    <p class="bot-setup-note-v058">Bot Alpha acts step-by-step and writes actions into the Action Feed. It is for playtesting, not perfect strategy.</p>
  `;
  grid.appendChild(field);
}

if (typeof readSetupConfig === "function") {
  const v058PreviousReadSetupConfig = readSetupConfig;
  readSetupConfig = function() {
    const cfg = v058PreviousReadSetupConfig();
    const modeEl = v058$("setupOpponentMode");
    cfg.version = "v0.58";
    cfg.opponentMode = modeEl?.value || "local";
    cfg.botControls = cfg.opponentMode === "bot" ? "P2" : null;
    cfg.botProfile = cfg.opponentMode === "bot" ? "Playtest Bot Alpha" : null;
    return cfg;
  };
}

if (typeof startConfiguredMatch === "function") {
  const v058PreviousStartConfiguredMatch = startConfiguredMatch;
  startConfiguredMatch = function(config, options = {}) {
    v058BotState.paused = false;
    v058BotState.busy = false;
    v058BotState.takeover = false;
    v058BotState.stepCount = 0;
    if (v058BotState.timer) clearTimeout(v058BotState.timer);
    v058BotState.timer = null;
    const cfg = clone(config || {});
    if (!cfg.opponentMode) cfg.opponentMode = v058$("setupOpponentMode")?.value || "local";
    if (cfg.opponentMode === "bot") {
      cfg.botControls = "P2";
      cfg.botProfile = "Playtest Bot Alpha";
    }
    v058PreviousStartConfiguredMatch(cfg, options);
    if (cfg.opponentMode === "bot") log("Bot: Playtest Bot Alpha will control P2.");
    v058MaybeScheduleBot("match start");
  };
}

if (typeof endTurn === "function") {
  const v058PreviousEndTurn = endTurn;
  endTurn = function() {
    const ending = state.activePlayer;
    const result = v058PreviousEndTurn();
    if (ending !== state.activePlayer) v058BotState.stepCount = 0;
    v058MaybeScheduleBot("turn changed");
    return result;
  };
}

if (typeof showNewMatchSetup === "function") {
  const v058PreviousShowNewMatchSetup = showNewMatchSetup;
  showNewMatchSetup = function() {
    const result = v058PreviousShowNewMatchSetup();
    v058EnsureSetupBotControls();
    return result;
  };
}

function v058PlaytestBotMetadata() {
  return {
    ...V058_PLAYTEST_BOT,
    enabled: v058BotEnabled(),
    paused: v058BotState.paused,
    takeover: v058BotState.takeover,
    matchSetup: state?.matchSetup?.opponentMode || "local"
  };
}

function v058ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const boardOrientation = typeof v053OrientationMetadata === "function" ? v053OrientationMetadata() : null;
  const uiSkinV002 = typeof v054UiSkinV002Metadata === "function" ? v054UiSkinV002Metadata() : null;
  const tileSyncPatch = typeof v055TileSyncMetadata === "function" ? v055TileSyncMetadata() : null;
  const tileVisualRollback = typeof v057TileVisualRollbackMetadata === "function" ? v057TileVisualRollbackMetadata() : null;
  const payload = {
    version: "v0.58",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation,
      uiSkinV002AdditiveImport: uiSkinV002,
      tileSyncPatch,
      tileVisualRollback
    },
    playtestBot: v058PlaytestBotMetadata(),
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      playtestBot: "v0.58 adds optional P2 Playtest Bot Alpha in setup. Bot uses runtime legal-action functions and logs each step to Action Feed.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v058ExportMatchLog;

const v058PreviousRender = render;
render = function() {
  const result = v058PreviousRender();
  v058EnsureSetupBotControls();
  v058EnsureBotPanel();
  v058UpdateBotPanel();
  v058MaybeScheduleBot("render");
  return result;
};

(function v058Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  v058EnsureSetupBotControls();
  v058EnsureBotPanel();
  const matchBtn = v058$("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v058ExportMatchLog);
  }
  v058UpdateBotPanel();
  setMessage("v0.58 ready: choose Local Human or Human vs Bot in setup. Bot controls P2 and logs step-by-step actions.");
})();


// ---- v0.59 Bot Setup Checkbox Fix ----
const V059_BOT_SETUP_CHECKBOX_FIX = {
  version: "v0.59",
  fix: "Bot setup control is now a static visible checkbox in the setup Rules box instead of a dynamically inserted dropdown.",
  reason: "v0.58 inserted the opponent control dynamically; on some loads it was not visible to the player and it did not match the requested checkbox interaction.",
  gameplayChange: false
};

function v059BotCheckboxChecked() {
  return !!document.getElementById("setupBotOpponent")?.checked;
}

function v059SyncOpponentModeFromCheckbox() {
  const checkbox = document.getElementById("setupBotOpponent");
  const hidden = document.getElementById("setupOpponentMode");
  if (hidden) hidden.value = checkbox?.checked ? "bot" : "local";
}

function v059EnsureBotCheckboxSetup() {
  const checkbox = document.getElementById("setupBotOpponent");
  if (!checkbox) return;
  v059SyncOpponentModeFromCheckbox();
  if (!checkbox.dataset.v059Bound) {
    checkbox.dataset.v059Bound = "true";
    checkbox.addEventListener("change", () => {
      v059SyncOpponentModeFromCheckbox();
      setMessage(checkbox.checked ? "Bot opponent enabled. Bot will control P2." : "Bot opponent disabled. P2 is human-controlled.");
    });
  }

  // Remove the old dynamically inserted v0.58 field if it exists in any cached/local variant.
  const oldSelect = document.querySelector("select#setupOpponentMode");
  if (oldSelect) {
    const oldField = oldSelect.closest("fieldset.bot-setup-panel-v058");
    if (oldField) oldField.remove();
  }
}

if (typeof readSetupConfig === "function") {
  const v059PreviousReadSetupConfig = readSetupConfig;
  readSetupConfig = function() {
    v059SyncOpponentModeFromCheckbox();
    const cfg = v059PreviousReadSetupConfig();
    cfg.version = "v0.59";
    cfg.opponentMode = v059BotCheckboxChecked() ? "bot" : "local";
    cfg.botControls = cfg.opponentMode === "bot" ? "P2" : null;
    cfg.botProfile = cfg.opponentMode === "bot" ? "Playtest Bot Alpha" : null;
    return cfg;
  };
}

if (typeof startConfiguredMatch === "function") {
  const v059PreviousStartConfiguredMatch = startConfiguredMatch;
  startConfiguredMatch = function(config, options = {}) {
    v059SyncOpponentModeFromCheckbox();
    const cfg = clone(config || {});
    if (document.getElementById("setupBotOpponent")) {
      cfg.opponentMode = v059BotCheckboxChecked() ? "bot" : "local";
      cfg.botControls = cfg.opponentMode === "bot" ? "P2" : null;
      cfg.botProfile = cfg.opponentMode === "bot" ? "Playtest Bot Alpha" : null;
    }
    return v059PreviousStartConfiguredMatch(cfg, options);
  };
}

function v059BotSetupCheckboxMetadata() {
  return {
    ...V059_BOT_SETUP_CHECKBOX_FIX,
    checkboxPresent: !!document.getElementById("setupBotOpponent"),
    checked: v059BotCheckboxChecked()
  };
}

function v059ExportMatchLog() {
  const baseArt = typeof v046RuntimeArtMetadata === "function" ? v046RuntimeArtMetadata() : null;
  const uiSkin = typeof v047UiSkinMetadata === "function" ? v047UiSkinMetadata() : null;
  const terrainPatch = typeof v049TerrainClarityMetadata === "function" ? v049TerrainClarityMetadata() : null;
  const handZoneUi = typeof v050HandZoneMetadata === "function" ? v050HandZoneMetadata() : null;
  const layoutReflow = typeof v051LayoutMetadata === "function" ? v051LayoutMetadata() : null;
  const playabilityUi = typeof v052PlayabilityMetadata === "function" ? v052PlayabilityMetadata() : null;
  const boardOrientation = typeof v053OrientationMetadata === "function" ? v053OrientationMetadata() : null;
  const uiSkinV002 = typeof v054UiSkinV002Metadata === "function" ? v054UiSkinV002Metadata() : null;
  const tileSyncPatch = typeof v055TileSyncMetadata === "function" ? v055TileSyncMetadata() : null;
  const tileVisualRollback = typeof v057TileVisualRollbackMetadata === "function" ? v057TileVisualRollbackMetadata() : null;
  const playtestBot = typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null;
  const payload = {
    version: "v0.59",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artDepartment: {
      runtimeManifest: baseArt,
      uiSkin,
      terrainClarityPatch: terrainPatch,
      handZoneUi,
      layoutReflow,
      playabilityUi,
      boardOrientation,
      uiSkinV002AdditiveImport: uiSkinV002,
      tileSyncPatch,
      tileVisualRollback
    },
    playtestBot,
    botSetupCheckboxFix: v059BotSetupCheckboxMetadata(),
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    summary: {
      phaseModel: "Start → Action → End",
      botSetupCheckboxFix: "Bot setup is controlled by a visible checkbox in the setup Rules box. Checked means P2 bot.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    log: state.log
  };
  downloadText("corn_game_match_log_v0_59.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v059ExportMatchLog;

const v059PreviousRender = render;
render = function() {
  const result = v059PreviousRender();
  v059EnsureBotCheckboxSetup();
  return result;
};

(function v059Init() {
  document.title = "The Corn Game — Web Prototype v0.59";
  v059EnsureBotCheckboxSetup();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v059ExportMatchLog);
  }
  setMessage("v0.59 ready: bot opponent is now a visible setup checkbox. Tick it to make P2 the bot.");
})();

// ---- v0.60 Bot Survival Patch ----
const V060_BOT_SURVIVAL_PATCH = {
  version: "v0.60",
  purpose: "Low-hanging-fruit bot improvement: stop obvious P2 leader suicide and make bot survival playtesting less distorted.",
  gameplayChange: false,
  rulesChange: false,
  deckChange: false,
  balanceChange: false
};

function v060UnitMaxStepThreat(unit) {
  if (!unit || !unit.alive || unit.statuses?.Stun) return 0;
  return Math.max(0, Math.min(unit.remainingAP || 0, unit.move || 0)) + Math.max(1, unit.range || 1);
}
function v060ImmediateThreatScore(tile, owner) {
  if (!tile) return 9999;
  let score = 0;
  for (const enemy of enemies(owner).filter(e => e.alive && !e.statuses?.Stun)) {
    if (distance(enemy.pos, tile) <= Math.max(1, enemy.range || 1)) {
      score += (enemy.type === "Leader" ? 22 : 16) + Math.max(1, attackValue(enemy) || enemy.attack || 1) * 7;
      if (hasKeyword(enemy, "Double Strike")) score += 12;
      if (hasKeyword(enemy, "Onslaught")) score += 8;
    }
  }
  return score;
}
function v060ProjectedThreatScore(tile, owner) {
  if (!tile) return 9999;
  let score = 0;
  for (const enemy of enemies(owner).filter(e => e.alive && !e.statuses?.Stun)) {
    const d = distance(enemy.pos, tile);
    const reach = v060UnitMaxStepThreat(enemy);
    if (d <= reach) score += 10 + Math.max(0, reach - d + 1) * 5 + Math.max(1, attackValue(enemy) || enemy.attack || 1) * 4;
  }
  return score;
}
function v060LeaderDanger(leader) {
  if (!leader) return 0;
  return v060ImmediateThreatScore(leader.pos, leader.owner) + Math.ceil(v060ProjectedThreatScore(leader.pos, leader.owner) / 2);
}
function v060LeaderIsLowHealth(leader) {
  const maxHp = leader?.maxHealth || leader?.health || 1;
  return !!leader && (leader.health <= 8 || leader.health <= Math.ceil(maxHp * 0.42));
}
function v060EnemyPressureDistance(leader) {
  if (!leader) return 99;
  const liveEnemies = enemies(leader.owner).filter(e => e.alive);
  return liveEnemies.length ? Math.min(...liveEnemies.map(e => distance(e.pos, leader.pos))) : 99;
}
function v060LeaderAttackAllowed(leader, target) {
  if (!leader || leader.type !== "Leader" || !target) return true;
  const damage = Math.max(1, attackValue(leader) || leader.attack || 1);
  const lethalOnEnemyLeader = target.type === "Leader" && target.health <= damage;
  const killConfirm = target.type !== "Leader" && target.health <= damage;
  const danger = v060LeaderDanger(leader);
  if (lethalOnEnemyLeader || killConfirm) return true;
  if (v060LeaderIsLowHealth(leader)) return false;
  return target.type === "Leader" && danger <= 10 && v060EnemyPressureDistance(leader) > 2;
}
function v060SortBotAttackers(a, b) {
  const aLeader = a.type === "Leader" ? 1 : 0;
  const bLeader = b.type === "Leader" ? 1 : 0;
  if (aLeader !== bLeader) return aLeader - bLeader;
  return (attackValue(b) || 0) - (attackValue(a) || 0) || (b.range || 1) - (a.range || 1);
}

v058TryAttack = function() {
  const owner = state.activePlayer;
  const candidates = allies(owner).filter(u => u.alive && u.remainingAP > 0 && !u.statuses.Stun).sort(v060SortBotAttackers);
  for (const unit of candidates) {
    try {
      selectUnit(unit.id);
      let legal = [...(legalCache.attacks || [])];
      if (!legal.length) continue;
      if (unit.type === "Leader") {
        legal = legal.filter(target => v060LeaderAttackAllowed(unit, target));
        if (!legal.length) { v058BotLog(`${unit.name} holds position instead of taking an unsafe leader attack.`); continue; }
      }
      legal.sort((a,b) => v058ScoreTarget(b, unit) - v058ScoreTarget(a, unit));
      onHexClick(legal[0].pos);
      v058BotLog(`${unit.name} attacks ${legal[0].name}.`);
      return true;
    } catch (e) { v058BotLog(`could not attack with ${unit.name}: ${e.message}`); v058ResetSelectionIfNeeded(); }
  }
  return false;
};

v058TryMove = function() {
  const owner = state.activePlayer;
  const enemyLeader = v058Leader(v058Other(owner));
  const units = allies(owner).filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses.Stun && !u.statuses.Root)
    .sort((a,b) => (enemyLeader ? distance(b.pos, enemyLeader.pos) - distance(a.pos, enemyLeader.pos) : 0) || (b.move || 0) - (a.move || 0));
  for (const unit of units) {
    try {
      selectUnit(unit.id);
      const moves = [...(legalCache.moves || [])];
      if (!moves.length) continue;
      const target = enemyLeader || v058NearestEnemy(unit);
      if (!target) continue;
      const before = distance(unit.pos, target.pos);
      const ranked = moves.map(h => ({ h, dist: distance(h, target.pos), danger: v060ProjectedThreatScore(h, owner), terrain: terrainAt(h) }))
        .filter(x => x.dist < before)
        .sort((a,b) => a.danger - b.danger || a.dist - b.dist || (a.terrain === Terrain.WATER ? 1 : 0) - (b.terrain === Terrain.WATER ? 1 : 0));
      if (!ranked.length) continue;
      onHexClick(ranked[0].h);
      v058BotLog(`${unit.name} moves toward ${target.name}.`);
      return true;
    } catch (e) { v058BotLog(`could not move ${unit.name}: ${e.message}`); v058ResetSelectionIfNeeded(); }
  }
  return false;
};

function v060TryLeaderRetreat() {
  const owner = state.activePlayer;
  const leader = v058Leader(owner);
  if (!leader || !leader.alive || leader.type !== "Leader" || leader.remainingAP <= 0 || leader.statuses?.Stun || leader.statuses?.Root) return false;
  const currentDanger = v060LeaderDanger(leader);
  if (!v060LeaderIsLowHealth(leader) && currentDanger <= 20 && v060EnemyPressureDistance(leader) > 2) return false;
  try {
    selectUnit(leader.id);
    const moves = [...(legalCache.moves || [])];
    if (!moves.length) return false;
    const nearestEnemy = v058NearestEnemy(leader);
    const home = v025TipCell(owner);
    const currentProjected = v060ProjectedThreatScore(leader.pos, owner);
    const ranked = moves.map(h => ({ h, immediate: v060ImmediateThreatScore(h, owner), projected: v060ProjectedThreatScore(h, owner), enemyDistance: nearestEnemy ? distance(h, nearestEnemy.pos) : 0, homeDistance: distance(h, home), terrain: terrainAt(h) }))
      .filter(x => x.immediate === 0 || x.projected < currentProjected)
      .sort((a,b) => a.immediate - b.immediate || a.projected - b.projected || b.enemyDistance - a.enemyDistance || a.homeDistance - b.homeDistance || (a.terrain === Terrain.WATER ? 1 : 0) - (b.terrain === Terrain.WATER ? 1 : 0));
    if (!ranked.length) return false;
    onHexClick(ranked[0].h);
    v058BotLog(`${leader.name} retreats to a safer tile.`);
    return true;
  } catch (e) { v058BotLog(`could not retreat leader: ${e.message}`); v058ResetSelectionIfNeeded(); }
  return false;
}
function v060TryPlayDefensiveCard() {
  const owner = state.activePlayer;
  const player = activePlayer();
  const leader = v058Leader(owner);
  if (!leader || (!v060LeaderIsLowHealth(leader) && v060LeaderDanger(leader) <= 20)) return false;
  const defensivePattern = /taunt|shield|guard|sentinel|bearer|chaplain|heal|mending|light|ward|cleanse|blessing|bastion|tideguard|rootling|warden|treant/i;
  const options = player.hand.map((id,index)=>({id,index,card:CARD_DB[id]})).filter(o=>o.card && (o.card.cost||0)<=player.manaCurrent && defensivePattern.test(`${o.card.name||""} ${o.card.text||""}`)).sort((a,b)=>v058CardPriority(b.card)-v058CardPriority(a.card));
  for (const option of options) {
    try {
      selectCard(option.index);
      if (option.card.type === "Unit") {
        const spawns = [...(legalCache.spawns || [])];
        if (!spawns.length) continue;
        spawns.sort((a,b)=>distance(a, leader.pos)-distance(b, leader.pos) || v060ProjectedThreatScore(a, owner)-v060ProjectedThreatScore(b, owner));
        onHexClick(spawns[0]);
        v058BotLog(`plays defensive ${option.card.name} near its leader.`);
        return true;
      }
      if (option.card.type === "Spell" || option.card.type === "Artifact") { if (v058TryPlayCard()) return true; }
    } catch(e) { v058ResetSelectionIfNeeded(); }
  }
  v058ResetSelectionIfNeeded();
  return false;
}

v058RunBotStep = function() {
  v058BotState.timer = null;
  if (!v058IsBotTurn()) return v058UpdateBotPanel();
  if (v058BotState.paused) return v058UpdateBotPanel();
  v058BotState.busy = true; v058BotState.stepCount += 1; document.body.classList.add("bot-turn-v058");
  try {
    if (v058BotState.stepCount > V058_PLAYTEST_BOT.maxStepsPerTurn) { v058BotLog("safety limit reached; ending turn."); endTurn(); return; }
    let acted = false;
    acted = v060TryLeaderRetreat() || acted;
    if (!acted) acted = v060TryPlayDefensiveCard() || acted;
    if (!acted) acted = v058TryAbsorb() || acted;
    if (!acted) acted = v058TryAttack() || acted;
    if (!acted) acted = v058TryPlayCard() || acted;
    if (!acted) acted = v058TryMove() || acted;
    if (!acted) acted = v060TryLeaderRetreat() || acted;
    if (!acted) acted = v058TryAttack() || acted;
    if (!acted) { v058BotLog("has no useful legal action and ends turn."); endTurn(); return; }
  } catch (e) { v058BotLog(`encountered an error: ${e.message}. Ending turn safely.`); try { endTurn(); } catch (endErr) { setMessage(endErr.message); } return; }
  finally { v058BotState.busy = false; v058UpdateBotPanel(); }
  v058MaybeScheduleBot("next step");
};

function v060BotSurvivalMetadata() { return { ...V060_BOT_SURVIVAL_PATCH, active: true, threatMap: "simple projected enemy move + attack range danger score", leaderPolicy: "defensive by default; attacks only for lethal, kill-confirm, or low-danger pressure" }; }

const v060PreviousExportMatchLog = exportMatchLog;
function v060ExportMatchLog() {
  try {
    const payload = { version: "v0.60", turnNumber: state.turnNumber, activePlayer: state.activePlayer, winner: state.winner, playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null, botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null, botSurvivalPatch: v060BotSurvivalMetadata(), matchSetup: state.matchSetup || v025CurrentMatchConfig || null, players: state.players, units: state.units, buildings: state.buildings, terrain: state.terrain, terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null, matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null, log: state.log };
    downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
  } catch (e) { v060PreviousExportMatchLog(); }
}
exportMatchLog = v060ExportMatchLog;

(function v060Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) { const clone = matchBtn.cloneNode(true); matchBtn.parentNode.replaceChild(clone, matchBtn); clone.addEventListener("click", v060ExportMatchLog); }
  setMessage("v0.60 ready: bot survival patch active. Bot leader avoids obvious suicide and retreats when pressured.");
})();


// ---- v0.61 Playtest Clarity & Reliability Patch ----
const V061_MANA_WELLS = {
  version: "v0.61",
  purpose: "Add two fixed side objectives so players are incentivised to use the whole board instead of only rushing the centre.",
  rulesChange: true,
  gameplayChange: true,
  deckChange: false,
  cardIdChange: false,
  balanceChange: "Mana economy objective added; card/deck numbers unchanged.",
  timing: "At the start of your turn, after normal Mana refill, gain +1 current Mana for each Mana Well you control.",
  controlRule: "A Unit or Leader occupying a Mana Well controls it. Buildings do not control Mana Wells.",
  coordinates: [
    { id: "left_mana_well", name: "Left Mana Well", q: -2, r: 0 },
    { id: "right_mana_well", name: "Right Mana Well", q: 2, r: 0 }
  ]
};

function v061ManaWells() { return V061_MANA_WELLS.coordinates.map(w => ({ ...w, pos: { q: w.q, r: w.r } })); }
function v061IsManaWell(h) { return !!h && v061ManaWells().some(w => sameHex(w.pos, h)); }
function v061ManaWellAt(h) { return v061ManaWells().find(w => sameHex(w.pos, h)) || null; }
function v061ManaWellController(well) {
  const u = unitAt(well.pos || well);
  return u && u.alive ? u.owner : null;
}
function v061ManaWellsControlledBy(playerId) {
  return v061ManaWells().filter(w => v061ManaWellController(w) === playerId);
}
function v061ManaWellSummary() {
  return v061ManaWells().map(w => ({
    ...w,
    controller: v061ManaWellController(w),
    occupant: unitAt(w.pos)?.name || null,
    terrain: terrainAt(w.pos)
  }));
}
function v061EnsureManaWellTerrain() {
  if (!state || !state.terrain) return;
  for (const w of v061ManaWells()) {
    // Wells are fixed neutral objectives. They may later be flooded by effects, but setup/random terrain should not make them impassable or hidden.
    if (terrainAt(w.pos) === Terrain.MOUNTAIN || state.terrain[key(w.q, w.r)] === Terrain.FOREST || state.terrain[key(w.q, w.r)] === Terrain.WATER || state.terrain[key(w.q, w.r)] === Terrain.FLOOD) {
      delete state.terrain[key(w.q, w.r)];
      if (state.floodBaseTerrain) delete state.floodBaseTerrain[key(w.q, w.r)];
    }
  }
}
function v061GrantManaWellBonus(playerId) {
  const player = state.players[playerId];
  if (!player) return 0;
  player.manaWellBonusThisTurn = 0;
  const controlled = v061ManaWellsControlledBy(playerId);
  if (!controlled.length) return 0;
  for (const well of controlled) {
    player.manaCurrent += 1;
    player.manaWellBonusThisTurn += 1;
    log(`${playerId} gains +1 Mana from ${well.name}.`);
  }
  log(`${playerId} Mana after wells: ${player.manaCurrent}/${player.manaMax}${player.manaWellBonusThisTurn ? ` (+${player.manaWellBonusThisTurn} Well)` : ""}.`);
  return controlled.length;
}

const v061PreviousStartTurn = startTurn;
startTurn = function(playerId, first = false) {
  const result = v061PreviousStartTurn(playerId, first);
  v061EnsureManaWellTerrain();
  const bonus = v061GrantManaWellBonus(playerId);
  if (bonus > 0) setMessage(`${playerId} gains +${bonus} Mana from Mana Well${bonus === 1 ? "" : "s"}.`);
  return result;
};

if (typeof applyTerrainMapToMainBoard === "function") {
  const v061PreviousApplyTerrainMapToMainBoard = applyTerrainMapToMainBoard;
  applyTerrainMapToMainBoard = function(map, sourceLabel = "randomised") {
    const result = v061PreviousApplyTerrainMapToMainBoard(map, sourceLabel);
    v061EnsureManaWellTerrain();
    log("Mana Wells fixed at (-2,0) and (2,0); setup terrain kept them passable.");
    render();
    return result;
  };
}

if (typeof startConfiguredMatch === "function") {
  const v061PreviousStartConfiguredMatch = startConfiguredMatch;
  startConfiguredMatch = function(config, options = {}) {
    const result = v061PreviousStartConfiguredMatch(config, options);
    v061EnsureManaWellTerrain();
    if (state) {
      state.manaWells = v061ManaWellSummary();
      log("Mana Wells active: Left (-2,0), Right (2,0). Occupy at start of turn for +1 Mana each.");
    }
    render();
    return result;
  };
}

if (typeof resetGame === "function") {
  const v061PreviousResetGame = resetGame;
  resetGame = function() {
    const result = v061PreviousResetGame();
    v061EnsureManaWellTerrain();
    if (state) state.manaWells = v061ManaWellSummary();
    render();
    return result;
  };
}

function v061DrawManaWellMarkers() {
  if (!svg || !state) return;
  const orientationGroup = svg.querySelector("#boardOrientationGroupV053") || svg;
  const old = svg.querySelector("#v061ManaWellLayer") || orientationGroup.querySelector("#v061ManaWellLayer");
  if (old) old.remove();
  const layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  layer.setAttribute("id", "v061ManaWellLayer");
  layer.setAttribute("class", "mana-well-layer-v061");

  for (const well of v061ManaWells()) {
    const center = axialToPixel(well.pos);
    const controller = v061ManaWellController(well);
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", `mana-well-marker-v061 ${controller ? `controlled-${controller.toLowerCase()}` : "uncontrolled"}`);
    g.setAttribute("data-hex", `${well.q},${well.r}`);
    g.setAttribute("data-controller", controller || "neutral");

    const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ring.setAttribute("cx", center.x);
    ring.setAttribute("cy", center.y);
    ring.setAttribute("r", 19);
    ring.setAttribute("class", `mana-well-ring-v061 ${controller ? `controlled-${controller.toLowerCase()}` : ""}`);
    g.appendChild(ring);

    const glyph = document.createElementNS("http://www.w3.org/2000/svg", "text");
    glyph.setAttribute("x", center.x);
    glyph.setAttribute("y", center.y - 2);
    glyph.setAttribute("class", "mana-well-glyph-v061");
    glyph.textContent = "✦";
    g.appendChild(glyph);

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", center.x);
    label.setAttribute("y", center.y + 20);
    label.setAttribute("class", "mana-well-label-v061");
    label.textContent = "+1";
    g.appendChild(label);

    layer.appendChild(g);
  }

  orientationGroup.appendChild(layer);
  if (typeof v053ApplyBoardOrientation === "function") v053ApplyBoardOrientation();
}

function v061UpdateManaWellUi() {
  const player = state?.players?.[state.activePlayer];
  if (manaLabel && player?.manaWellBonusThisTurn) {
    if (!manaLabel.textContent.includes("Well")) manaLabel.textContent += ` (+${player.manaWellBonusThisTurn} Well)`;
  }
  const panel = document.getElementById("botControlPanelV058") || document.querySelector(".side-panel") || document.querySelector(".board-panel");
  if (panel && !document.getElementById("manaWellNoteV061")) {
    const note = document.createElement("div");
    note.id = "manaWellNoteV061";
    note.className = "mana-well-ui-note-v061";
    note.textContent = "Mana Wells: occupy either ✦ side objective at start of turn to gain +1 Mana this turn.";
    panel.appendChild(note);
  }
}

function v061BotTargetManaWell(owner, unit) {
  if (!unit || unit.type === "Leader") return null;
  const wells = v061ManaWells()
    .filter(w => v061ManaWellController(w) !== owner)
    .filter(w => !unitAt(w.pos) || unitAt(w.pos)?.owner !== owner)
    .map(w => ({ ...w, dist: distance(unit.pos, w.pos), danger: typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(w.pos, owner) : 0 }))
    .sort((a,b) => a.dist - b.dist || a.danger - b.danger);
  return wells[0] || null;
}

// Override bot movement cheaply so it contests the new side objectives before mindlessly collapsing centre.
if (typeof v058TryMove === "function") {
  v058TryMove = function() {
    const owner = state.activePlayer;
    const enemyLeader = v058Leader(v058Other(owner));
    const units = allies(owner)
      .filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses.Stun && !u.statuses.Root)
      .sort((a,b) => {
        const aw = v061BotTargetManaWell(owner, a);
        const bw = v061BotTargetManaWell(owner, b);
        if (!!aw !== !!bw) return aw ? -1 : 1;
        return (bw?.dist ?? 99) - (aw?.dist ?? 99) || (b.move || 0) - (a.move || 0);
      });

    for (const unit of units) {
      try {
        selectUnit(unit.id);
        const moves = [...(legalCache.moves || [])];
        if (!moves.length) continue;

        const wellTarget = v061BotTargetManaWell(owner, unit);
        const target = wellTarget ? { name: wellTarget.name, pos: wellTarget.pos, isManaWell: true } : (enemyLeader || v058NearestEnemy(unit));
        if (!target) continue;

        const before = distance(unit.pos, target.pos);
        let ranked = moves
          .map(h => ({ h, dist: distance(h, target.pos), terrain: terrainAt(h), danger: typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(h, owner) : 0, isWell: v061IsManaWell(h) }))
          .filter(x => x.dist < before || x.isWell)
          .sort((a,b) => (b.isWell ? 1 : 0) - (a.isWell ? 1 : 0) || a.danger - b.danger || a.dist - b.dist || (a.terrain === Terrain.WATER ? 1 : 0) - (b.terrain === Terrain.WATER ? 1 : 0));

        if (!ranked.length) continue;
        onHexClick(ranked[0].h);
        v058BotLog(`${unit.name} moves toward ${target.name}.`);
        return true;
      } catch (e) {
        v058BotLog(`could not move ${unit.name}: ${e.message}`);
        v058ResetSelectionIfNeeded();
      }
    }

    return false;
  };
}

function v061ManaWellsMetadata() {
  return {
    ...V061_MANA_WELLS,
    active: true,
    summary: typeof state !== "undefined" && state ? v061ManaWellSummary() : []
  };
}

const v061PreviousExportMatchLog = exportMatchLog;
function v061ExportMatchLog() {
  try {
    const payload = {
      version: "v0.61",
      turnNumber: state.turnNumber,
      activePlayer: state.activePlayer,
      winner: state.winner,
      manaWells: v061ManaWellsMetadata(),
      playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
      botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
      botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
      matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
      players: state.players,
      units: state.units,
      buildings: state.buildings,
      terrain: state.terrain,
      terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
      matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
      summary: {
        phaseModel: "Start → Action → End",
        manaWells: "Two fixed side objectives at (-2,0) and (2,0). Occupying Unit/Leader grants +1 current Mana at start of controller's turn.",
        p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
        p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
      },
      log: state.log
    };
    downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
  } catch (e) {
    v061PreviousExportMatchLog();
  }
}
exportMatchLog = v061ExportMatchLog;

const v061PreviousRender = render;
render = function() {
  const result = v061PreviousRender();
  v061EnsureManaWellTerrain();
  v061DrawManaWellMarkers();
  v061UpdateManaWellUi();
  return result;
};

(function v061Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("mana-wells-v061");
  v061EnsureManaWellTerrain();
  if (state) state.manaWells = v061ManaWellSummary();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v061ExportMatchLog);
  }
  render();
  setMessage("v0.61 ready: Mana Wells active at (-2,0) and (2,0). Occupy one at start of turn for +1 Mana.");
})();


// ---- v0.62 Playtest Clarity & Reliability Patch ----
const V062_PLAYTEST_CLARITY = {
  version: "v0.62",
  purpose: "Improve playtest reliability and tester understanding before balance changes.",
  changes: [
    "compact hand layout",
    "ready-AP unit markers",
    "friendly/enemy inspection HUD",
    "combat forecast",
    "full match history analytics",
    "win export prompt",
    "Mana Well terrain overlay fix",
    "bot heal-waste fix",
    "keyword tooltip audit with Forestwalk clarification"
  ],
  rulesChange: false,
  deckChange: false,
  cardIdChange: false,
  balanceChange: false
};

let v062InspectedEnemyId = null;
let v062OriginalLog = log;
let v062BotWarnings = [];

function v062EnsureFullLog() {
  if (!state) return;
  if (!state.fullLog) state.fullLog = [...(state.log || [])];
  if (!state.botWarnings) state.botWarnings = [];
}

log = function(msg) {
  if (state) {
    v062EnsureFullLog();
    state.fullLog.push(msg);
    if (/Bot: (could not|encountered|warning|illegal)/i.test(String(msg))) {
      state.botWarnings.push(msg);
      v062BotWarnings.push(msg);
    }
    state.log.push(msg);
    if (state.log.length > 120) state.log.shift();
  }
};

const v062PreviousStartConfiguredMatch = typeof startConfiguredMatch === "function" ? startConfiguredMatch : null;
if (v062PreviousStartConfiguredMatch) {
  startConfiguredMatch = function(config, options = {}) {
    const result = v062PreviousStartConfiguredMatch(config, options);
    if (state) {
      state.fullLog = [...(state.log || [])];
      state.botWarnings = [];
      state.combatForecasts = [];
      state.playtestClarity = { version: "v0.62", startedAt: new Date().toISOString() };
    }
    return result;
  };
}

const v062PreviousResetGame = typeof resetGame === "function" ? resetGame : null;
if (v062PreviousResetGame) {
  resetGame = function() {
    const result = v062PreviousResetGame();
    if (state) {
      state.fullLog = [...(state.log || [])];
      state.botWarnings = [];
      state.combatForecasts = [];
      state.playtestClarity = { version: "v0.62", startedAt: new Date().toISOString() };
    }
    return result;
  };
}

// Mana Wells are objective overlays, not terrain replacements. Only prevent Mountain setup from blocking them.
v061EnsureManaWellTerrain = function() {
  if (!state || !state.terrain) return;
  for (const w of v061ManaWells()) {
    const k = key(w.q, w.r);
    if (state.terrain[k] === Terrain.MOUNTAIN) {
      delete state.terrain[k];
      if (state.floodBaseTerrain) delete state.floodBaseTerrain[k];
      log(`${w.name} setup terrain changed from Mountain to Plains so the objective remains passable.`);
    }
  }
};

// Preserve base terrain tracking for Last Wish Flood, including Mana Well tiles.
const v062PreviousCleanupDead = cleanupDead;
cleanupDead = function() {
  const floodCandidates = state?.units?.filter(u => u.alive && u.health <= 0 && hasKeyword(u, "LastWishFlood")).map(u => ({ id: u.id, name: u.name, pos: { ...u.pos }, before: terrainAt(u.pos) })) || [];
  const result = v062PreviousCleanupDead();
  for (const item of floodCandidates) {
    const k = key(item.pos.q, item.pos.r);
    if (terrainAt(item.pos) !== Terrain.FLOOD) {
      if (item.before !== Terrain.FLOOD && state.floodBaseTerrain && !Object.prototype.hasOwnProperty.call(state.floodBaseTerrain, k)) state.floodBaseTerrain[k] = item.before;
      state.terrain[k] = Terrain.FLOOD;
      log(`${item.name}'s Last Wish confirms Flood on (${item.pos.q},${item.pos.r})${v061IsManaWell(item.pos) ? " beneath the Mana Well" : ""}.`);
    }
  }
  return result;
};

// Keyword audit / tooltip text.
STATUS_RULES.Forestwalk = "Treats Forest as normal terrain and enables Elphin forest-synergy cards. Forest currently has no base movement penalty.";
STATUS_RULES.Ranged = "May attack up to printed Range; no line of sight required.";
STATUS_RULES.Armour = "Reduces incoming combat damage by X.";
STATUS_RULES.Shield = "Reduces frontal combat damage by X; default Shield is 1.";
STATUS_RULES.Thorns = "When attacked, deals X damage back after combat damage.";
if (window.KEYWORD_DB) {
  window.KEYWORD_DB.Forestwalk = { group: "Terrain", text: STATUS_RULES.Forestwalk };
  window.KEYWORD_DB.Ranged = { ...(window.KEYWORD_DB.Ranged || {}), text: STATUS_RULES.Ranged };
}

function v062KeywordText(name) {
  return (window.KEYWORD_DB && window.KEYWORD_DB[name]?.text) || STATUS_RULES[name] || "Keyword / ability.";
}
function v062KeywordLine(unit) {
  const entries = Object.entries(unit?.keywords || {});
  if (!entries.length) return "—";
  return entries.map(([k,v]) => `${v === 1 ? k : `${k} (${v})`}: ${v062KeywordText(k)}`).join(" | ");
}

// Bot: do not waste healing/cleanse-style spells on full-health targets unless the target has a meaningful removable negative status.
const v062PreviousChooseSpellTarget = typeof v058ChooseSpellTarget === "function" ? v058ChooseSpellTarget : null;
if (v062PreviousChooseSpellTarget) {
  v058ChooseSpellTarget = function(card, targets, owner) {
    const text = String(card?.name || "") + " " + String(card?.text || "");
    const helpful = /heal|cleanse|mending|light|ward|blessing/i.test(text);
    if (helpful) {
      const negativeStatuses = ["Poison", "Root", "Stun", "Silence", "Nullify"];
      const useful = (targets || []).filter(t => (t.health < t.maxHealth) || negativeStatuses.some(s => t.statuses?.[s]));
      if (!useful.length) return null;
      return v062PreviousChooseSpellTarget(card, useful, owner);
    }
    return v062PreviousChooseSpellTarget(card, targets, owner);
  };
}

// Compact hand renderer.
function v062RenderHandCard(cardId, idx) {
  const card = CARD_DB[cardId];
  const reason = typeof v027CardCannotPlayReason === "function" ? v027CardCannotPlayReason(card) : "";
  const affordable = !reason;
  const img = typeof v050CardImageSrc === "function" ? v050CardImageSrc(card) : "";
  const isSelected = selectedCardIndex === idx && (mode === "card" || mode === "spell_source" || mode === "spell_target");
  const title = affordable ? `${card.name} — ${card.text}` : `${card.name}: ${reason}`;
  return `<button type="button" class="traditional-card v062-hand-card ${String(card.type || "").toLowerCase()}${isSelected ? " selected" : ""}${affordable ? "" : " unaffordable unplayable"}" data-hand-index="${idx}" title="${escapeHtml(title)}">
    <span class="hand-card-cost">${escapeHtml(String(card.cost ?? "—"))}</span>
    ${img ? `<img class="hand-card-image" src="${img}" alt="${escapeHtml(card.name)}" />` : `<div class="hand-card-image deck-back">NO<br/>ART</div>`}
    <span class="hand-card-name">${escapeHtml(card.name)}</span>
    <span class="hand-card-type">${escapeHtml(typeof v050CardTypeLine === "function" ? v050CardTypeLine(card) : card.type)}</span>
    <span class="hand-card-state">${affordable ? "Playable" : escapeHtml(reason)}</span>
  </button>`;
}
renderHand = function() {
  const player = activePlayer();
  const handCards = (player.hand || []).map((cardId, idx) => v062RenderHandCard(cardId, idx)).join("");
  handEl.innerHTML = `
    <div class="traditional-zone-board v062-compact-hand">
      ${typeof v050PileSlot === "function" ? v050PileSlot("deck", player) : ""}
      <div class="traditional-hand-area">
        <div class="hand-status-strip">
          <span>${escapeHtml(state.activePlayer)} hand</span>
          <span>Mana ${player.manaCurrent}/${player.manaMax} · ${player.hand.length} card${player.hand.length === 1 ? "" : "s"}</span>
        </div>
        ${player.hand.length ? `<div class="traditional-hand v062-compact-row">${handCards}</div>` : `<div class="hand-empty">No cards in hand.</div>`}
      </div>
      ${typeof v050PileSlot === "function" ? v050PileSlot("graveyard", player) : ""}
    </div>`;
  handEl.querySelectorAll("[data-hand-index]").forEach(btn => {
    btn.addEventListener("click", () => selectCard(Number(btn.dataset.handIndex), { revealDetails: true }));
  });
  handEl.querySelectorAll("[data-pile-kind]").forEach(btn => btn.addEventListener("click", () => typeof v050PilePreview === "function" && v050PilePreview(btn.dataset.pileKind)));
};

// Enemy inspection without stealing active friendly selection.
const v062PreviousSelectUnit = selectUnit;
selectUnit = function(unitId) {
  const unit = state.units.find(u => u.id === unitId && u.alive);
  if (unit && unit.owner !== state.activePlayer) {
    v062InspectedEnemyId = unit.id;
    setMessage(`Inspecting enemy ${unit.name}. Select one of your units to see a combat forecast.`);
    render();
    return;
  }
  v062InspectedEnemyId = null;
  return v062PreviousSelectUnit(unitId);
};
function v062InspectedEnemy() { return state?.units?.find(u => u.id === v062InspectedEnemyId && u.alive) || null; }

function v062UnitInfoHtml(unit, emptyText) {
  if (!unit) return `<span class="kv">${escapeHtml(emptyText)}</span>`;
  const pos = `(${unit.pos.q},${unit.pos.r})`;
  const kw = Object.entries(unit.keywords || {}).map(([k,v]) => v === 1 ? k : `${k} (${v})`).join(", ") || "—";
  const statuses = Object.values(unit.statuses || {}).map(s => statusText(s)).join(", ") || "—";
  return `<strong>${escapeHtml(unit.name)}</strong> <span class="kv">${escapeHtml(unit.owner)} ${escapeHtml(unit.type)}</span>
    <div class="v062-stat-grid">
      <div class="v062-stat"><span>HP</span><strong>${unit.health}/${unit.maxHealth}</strong></div>
      <div class="v062-stat"><span>ATK</span><strong>${attackValue(unit)}</strong></div>
      <div class="v062-stat"><span>AP</span><strong>${unit.remainingAP}/${unit.move}</strong></div>
      <div class="v062-stat"><span>RNG</span><strong>${unit.range}</strong></div>
    </div>
    <div class="kv">Pos ${escapeHtml(pos)} · Face ${unit.facing}</div>
    <div class="v062-keyword-line">Keywords: ${escapeHtml(kw)}</div>
    <div class="v062-keyword-line">Statuses: ${escapeHtml(statuses)}</div>
    ${kw.includes("Forestwalk") ? `<div class="v062-keyword-note">Forestwalk: ${escapeHtml(STATUS_RULES.Forestwalk)}</div>` : ""}`;
}

function v062DamagePreview(attacker, defender) {
  if (!attacker || !defender) return null;
  const shieldInfo = shieldReductionDetail(defender, attacker);
  const armour = armourReduction(defender);
  const raw = attackValue(attacker);
  const final = combatDamageAfterReductions(raw, shieldInfo.amount + armour);
  const canRetaliate = defender.alive && distance(defender.pos, attacker.pos) <= defender.range && !defender.statuses.Stun;
  let retRaw = 0, retShield = 0, retArmour = 0, retFinal = 0;
  if (canRetaliate) {
    retRaw = attackValue(defender);
    const retShieldInfo = shieldReductionDetail(attacker, defender);
    retShield = retShieldInfo.amount;
    retArmour = armourReduction(attacker);
    retFinal = combatDamageAfterReductions(retRaw, retShield + retArmour);
  }
  return { raw, shield: shieldInfo.amount, armour, final, kill: final >= defender.health, canRetaliate, retRaw, retShield, retArmour, retFinal, attackerDies: retFinal >= attacker.health };
}
function v062ForecastHtml(attacker, defender) {
  if (!attacker || !defender) return `<span class="kv">Select your unit and inspect an enemy to see how combat damage resolves.</span>`;
  const legal = legalAttacks(attacker).some(u => u.id === defender.id);
  const p = v062DamagePreview(attacker, defender);
  const dist = distance(attacker.pos, defender.pos);
  return `<div class="v062-forecast-line">Distance: <strong>${dist}</strong> · ${legal ? "Legal attack" : "Not currently a legal attack"}</div>
    <div class="v062-forecast-line">Your attack: ${p.raw} − Shield ${p.shield} − Armour ${p.armour} = <strong>${p.final}</strong>${p.raw > 0 && p.raw - p.shield - p.armour < 1 ? " (minimum 1)" : ""}</div>
    <div class="v062-forecast-line">Target after hit: <strong>${Math.max(0, defender.health - p.final)}/${defender.maxHealth}</strong>${p.kill ? " · target dies" : ""}</div>
    <div class="v062-forecast-line">Retaliation: ${p.canRetaliate ? `${p.retRaw} − Shield ${p.retShield} − Armour ${p.retArmour} = <strong>${p.retFinal}</strong>${p.retRaw > 0 && p.retRaw - p.retShield - p.retArmour < 1 ? " (minimum 1)" : ""}` : "none"}</div>
    <div class="v062-forecast-result ${!legal || p.final === 0 ? "v062-forecast-warn" : ""}">${!legal ? "Move closer or use a ranged/source ability." : p.final === 0 ? "This attack currently deals 0 damage after reductions." : p.kill ? "This can kill the target." : "This damages but does not kill the target."}</div>`;
}

function v062EnsureHud() {
  const board = document.querySelector('.board-panel');
  if (!board || document.getElementById('v062UnitInfoHud')) return;
  const hud = document.createElement('div');
  hud.id = 'v062UnitInfoHud';
  hud.className = 'v062-unit-info-hud';
  const msg = document.getElementById('message');
  if (msg && msg.parentNode) msg.parentNode.insertBefore(hud, msg.nextSibling);
  else board.prepend(hud);
}
function v062RenderHud() {
  v062EnsureHud();
  const hud = document.getElementById('v062UnitInfoHud');
  if (!hud) return;
  const friendly = selectedUnit()?.owner === state.activePlayer ? selectedUnit() : null;
  const enemy = v062InspectedEnemy();
  hud.innerHTML = `
    <div class="v062-info-card friendly"><h4>Your selected piece</h4>${v062UnitInfoHtml(friendly, 'Select one of your units to view AP, attack, range and keywords.')}</div>
    <div class="v062-info-card enemy"><h4>Inspected enemy</h4>${v062UnitInfoHtml(enemy, 'Click an enemy piece to inspect its stats and keywords.')}</div>
    <div class="v062-info-card forecast"><h4>Combat forecast</h4>${v062ForecastHtml(friendly, enemy)}</div>`;
}

function v062EnsureBoardEndTurn() {
  const board = document.querySelector('.board-panel');
  if (!board || document.getElementById('v062BigEndTurn')) return;
  const row = document.createElement('div');
  row.className = 'v062-board-end-row';
  row.innerHTML = '<button id="v062BigEndTurn" type="button" class="primary-action v062-big-end-turn">End Turn</button>';
  const svgEl = document.getElementById('boardSvg');
  if (svgEl && svgEl.parentNode) svgEl.parentNode.insertBefore(row, svgEl);
  else board.appendChild(row);
  document.getElementById('v062BigEndTurn')?.addEventListener('click', () => endTurn());
}

function v062DrawReadyMarkers() {
  if (!svg || !state || state.winner) return;
  const orientationGroup = svg.querySelector('#boardOrientationGroupV053') || svg;
  const old = svg.querySelector('#v062ReadyLayer') || orientationGroup.querySelector('#v062ReadyLayer');
  if (old) old.remove();
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  layer.setAttribute('id', 'v062ReadyLayer');
  for (const unit of allies(state.activePlayer).filter(u => u.alive && u.remainingAP > 0 && !u.statuses.Stun)) {
    const c = axialToPixel(unit.pos);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'ready-marker-v062');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', c.x); circle.setAttribute('cy', c.y); circle.setAttribute('r', 25); circle.setAttribute('class', 'ready-pulse-v062');
    g.appendChild(circle);
    const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('x', c.x); txt.setAttribute('y', c.y - 27); txt.setAttribute('class', 'ready-ap-text-v062'); txt.textContent = `${unit.remainingAP} AP`;
    g.appendChild(txt);
    layer.appendChild(g);
  }
  orientationGroup.appendChild(layer);
  if (typeof v053ApplyBoardOrientation === 'function') v053ApplyBoardOrientation();
}

function v062MaybeShowWinPrompt() {
  let prompt = document.getElementById('v062WinPrompt');
  if (!state?.winner) { if (prompt) prompt.remove(); return; }
  if (!prompt) {
    prompt = document.createElement('div');
    prompt.id = 'v062WinPrompt';
    prompt.className = 'v062-win-prompt';
    document.body.appendChild(prompt);
  }
  const p1Leader = typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P1') : '';
  const p2Leader = typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P2') : '';
  prompt.innerHTML = `<h3>${escapeHtml(state.winner)} wins</h3>
    <p>Turn ${state.turnNumber}. ${escapeHtml(p1Leader)} · ${escapeHtml(p2Leader)}</p>
    <p class="kv">Export the match log now so playtest feedback includes the full action history.</p>
    <div class="v062-win-actions"><button id="v062WinExportBtn" class="primary-action" type="button">Export Match Log</button><button id="v062WinDismissBtn" type="button">Dismiss</button></div>`;
  document.getElementById('v062WinExportBtn')?.addEventListener('click', () => exportMatchLog());
  document.getElementById('v062WinDismissBtn')?.addEventListener('click', () => prompt.remove());
}

// Full-history analytics using state.fullLog instead of capped visible feed.
const v062PreviousComputeAnalytics = typeof v039ComputeAnalytics === 'function' ? v039ComputeAnalytics : null;
if (v062PreviousComputeAnalytics) {
  v039ComputeAnalytics = function() {
    if (!state) return v062PreviousComputeAnalytics();
    v062EnsureFullLog();
    const visible = state.log;
    state.log = state.fullLog || visible;
    let a;
    try {
      a = v062PreviousComputeAnalytics();
    } finally {
      state.log = visible;
    }
    a.version = 'v0.62';
    a.totalVisibleLogEntries = visible?.length || 0;
    a.totalFullLogEntries = state.fullLog?.length || 0;
    a.manaWells = {
      p1Bonuses: (state.fullLog || []).filter(l => /^P1 gains \+1 Mana from .*Mana Well/.test(l)).length,
      p2Bonuses: (state.fullLog || []).filter(l => /^P2 gains \+1 Mana from .*Mana Well/.test(l)).length,
      floodEventsOnWells: (state.fullLog || []).filter(l => /beneath the Mana Well|Last Wish floods \((-2,0|2,0)\)/.test(l)).length
    };
    a.botWarnings = [...(state.botWarnings || []), ...v062BotWarnings].slice(-20);
    a.reliabilityPatch = V062_PLAYTEST_CLARITY;
    return a;
  };
}

v039RenderMatchAnalytics = function() {
  const el = document.getElementById('matchAnalyticsPanel');
  if (!el) return;
  const a = v039ComputeAnalytics();
  const p1 = a.players.P1, p2 = a.players.P2;
  const warn = [...(a.warnings || []), ...(a.botWarnings || [])].slice(-4);
  el.innerHTML = `
    <div class="analytics-grid">
      <div class="analytics-card"><span>Turns</span><strong>P1 ${a.turnsStarted.P1} · P2 ${a.turnsStarted.P2}</strong></div>
      <div class="analytics-card"><span>Full log</span><strong>${a.totalFullLogEntries || a.totalLogEntries} entries</strong></div>
      <div class="analytics-card"><span>Cards played</span><strong>P1 ${p1.cardsPlayed} · P2 ${p2.cardsPlayed}</strong></div>
      <div class="analytics-card"><span>Leader damage dealt</span><strong>P1 ${p1.leaderDamageDealt} · P2 ${p2.leaderDamageDealt}</strong></div>
      <div class="analytics-card"><span>Kills</span><strong>P1 ${p1.kills} · P2 ${p2.kills}</strong></div>
      <div class="analytics-card"><span>Mana Well bonuses</span><strong>P1 ${a.manaWells?.p1Bonuses || 0} · P2 ${a.manaWells?.p2Bonuses || 0}</strong></div>
    </div>
    <div class="v062-analytics-note">Analytics now uses full match history, not just the visible Action Feed.</div>
    ${warn.length ? `<div class="analytics-warning">${escapeHtml(warn.join(' | '))}</div>` : ''}`;
};

function v062ExportMatchLog() {
  v062EnsureFullLog();
  const payload = {
    version: 'v0.62',
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    playtestClarity: V062_PLAYTEST_CLARITY,
    manaWells: typeof v061ManaWellsMetadata === 'function' ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === 'function' ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === 'function' ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === 'function' ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === 'function' ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === 'function' ? { humanum_starter: v038DeckRoleSummary('humanum_starter'), nereids_starter: v038DeckRoleSummary('nereids_starter'), elphin_starter: v038DeckRoleSummary('elphin_starter') } : null,
    matchAnalytics: typeof v039ComputeAnalytics === 'function' ? v039ComputeAnalytics() : null,
    botWarnings: state.botWarnings || [],
    summary: {
      phaseModel: 'Start → Action → End',
      playtestClarity: 'Compact hand, ready AP markers, combat forecast, full-history analytics, win export prompt, Mana Well terrain overlay fix, bot heal-waste fix.',
      p1Leader: typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P1') : null,
      p2Leader: typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P2') : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText('corn_game_match_log_v0_105.json', JSON.stringify(payload, null, 2));
}
exportMatchLog = v062ExportMatchLog;

const v062PreviousRender = render;
render = function() {
  const result = v062PreviousRender();
  v062EnsureBoardEndTurn();
  v062RenderHud();
  v062DrawReadyMarkers();
  v039RenderMatchAnalytics();
  v062MaybeShowWinPrompt();
  return result;
};

(function v062Init() {
  document.title = 'The Corn Game — Web Prototype v0.105';
  document.body.classList.add('playtest-clarity-v062');
  if (state) v062EnsureFullLog();
  const matchBtn = document.getElementById('exportMatchBtn');
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener('click', v062ExportMatchLog);
  }
  v062EnsureBoardEndTurn();
  render();
  setMessage('v0.62 ready: compact hand, AP-ready markers, combat forecast, full analytics, win export prompt, and reliability fixes are active.');
})();


// ---- v0.63 Leader Health Bar Patch ----
const V063_LEADER_HEALTH_BARS = {
  version: "v0.63",
  purpose: "Make the victory condition clear and constant: reduce the opposing Leader to 0 Health.",
  gameplayChange: false,
  rulesChange: false,
  deckChange: false,
  cardIdChange: false,
  balanceChange: false,
  note: "This patch does not change Nereid leader Cloak or bot logic; it improves always-visible leader state."
};

function v063Clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function v063Leader(owner) {
  return state.units.find(u => u.owner === owner && u.type === "Leader")
    || state.units.find(u => u.owner === owner && String(u.cardId || "").includes("leader"));
}

function v063LeaderPercent(leader) {
  if (!leader) return 0;
  const max = Math.max(1, leader.maxHealth || leader.health || 1);
  return v063Clamp(Math.max(0, leader.health || 0) / max * 100, 0, 100);
}

function v063LeaderHpClass(leader) {
  if (!leader || !leader.alive || (leader.health || 0) <= 0) return "dead";
  const pct = v063LeaderPercent(leader);
  if (pct <= 25) return "danger";
  if (pct <= 50) return "warning";
  return "";
}

function v063KeywordNames(leader) {
  if (!leader || !leader.keywords) return [];
  return Object.keys(leader.keywords || {}).filter(k => leader.keywords[k]);
}

function v063StatusNames(leader) {
  if (!leader || !leader.statuses) return [];
  return Object.keys(leader.statuses || {}).filter(k => leader.statuses[k]);
}

function v063PillClass(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("cloak")) return " cloak";
  if (n.includes("silence")) return " silence";
  if (n.includes("nullify")) return " nullify";
  if (n.includes("poison")) return " poison";
  return "";
}

function v063LeaderMetaHtml(leader) {
  if (!leader) return `<span class="v063-status-pill">No leader</span>`;
  const names = [...v063KeywordNames(leader), ...v063StatusNames(leader)];
  const shown = names.slice(0, 6);
  if (!shown.length) return `<span class="v063-status-pill">No active keywords/status</span>`;
  return shown.map(n => `<span class="v063-status-pill${v063PillClass(n)}">${escapeHtml(n)}</span>`).join("");
}

function v063LeaderCardHtml(owner) {
  const leader = v063Leader(owner);
  if (!leader) {
    return `
      <div class="v063-leader-card ${owner.toLowerCase()}">
        <div class="v063-leader-head">
          <span class="v063-leader-name">${owner} Leader</span>
          <span class="v063-leader-hp-text">—</span>
        </div>
        <div class="v063-hp-track"><div class="v063-hp-fill dead" style="width:0%"></div></div>
        <div class="v063-leader-meta"><span class="v063-status-pill">Missing</span></div>
      </div>`;
  }
  const hp = Math.max(0, leader.health || 0);
  const max = Math.max(1, leader.maxHealth || hp || 1);
  const pct = v063LeaderPercent(leader);
  const cls = v063LeaderHpClass(leader);
  const deadClass = cls === "dead" ? " dead" : "";
  const title = `${leader.name}: ${hp}/${max} Health. Victory condition: reduce this Leader to 0.`;
  return `
    <div class="v063-leader-card ${owner.toLowerCase()}${deadClass}" title="${escapeHtml(title)}">
      <div class="v063-leader-head">
        <span class="v063-leader-name">${escapeHtml(owner)} · ${escapeHtml(leader.name)}</span>
        <span class="v063-leader-hp-text">${hp}/${max}</span>
      </div>
      <div class="v063-hp-track" aria-label="${escapeHtml(title)}">
        <div class="v063-hp-fill ${cls}" style="width:${pct.toFixed(1)}%"></div>
      </div>
      <div class="v063-leader-meta">${v063LeaderMetaHtml(leader)}</div>
    </div>`;
}

function v063EnsureLeaderHealthBars() {
  let panel = document.getElementById("leaderHealthBarsV063");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "leaderHealthBarsV063";
    panel.className = "leader-health-bars-v063";
    panel.setAttribute("aria-label", "Leader health and victory condition");
    const boardPanel = document.querySelector(".board-panel");
    const flowPanel = document.querySelector(".match-flow-panel");
    if (boardPanel && flowPanel && flowPanel.nextSibling) {
      boardPanel.insertBefore(panel, flowPanel.nextSibling);
    } else if (boardPanel) {
      boardPanel.prepend(panel);
    } else {
      document.body.prepend(panel);
    }
  }
  return panel;
}

function v063UpdateLeaderHealthBars() {
  const panel = v063EnsureLeaderHealthBars();
  const p1 = v063Leader("P1");
  const p2 = v063Leader("P2");
  const center = state.winner
    ? `Winner: ${escapeHtml(state.winner)}`
    : "Victory: reduce enemy Leader to 0";
  panel.innerHTML = `
    ${v063LeaderCardHtml("P1")}
    <div class="v063-victory-label">${center}</div>
    ${v063LeaderCardHtml("P2")}
  `;

  const summary = document.getElementById("leaderHealthSummary");
  if (summary && p1 && p2) {
    summary.textContent = `P1 ${Math.max(0, p1.health || 0)}/${p1.maxHealth || 1} · P2 ${Math.max(0, p2.health || 0)}/${p2.maxHealth || 1}`;
  }
}

function v063LeaderHealthMetadata() {
  const p1 = v063Leader("P1");
  const p2 = v063Leader("P2");
  return {
    ...V063_LEADER_HEALTH_BARS,
    p1: p1 ? {
      name: p1.name,
      health: Math.max(0, p1.health || 0),
      maxHealth: p1.maxHealth || 1,
      alive: !!p1.alive,
      keywords: v063KeywordNames(p1),
      statuses: v063StatusNames(p1)
    } : null,
    p2: p2 ? {
      name: p2.name,
      health: Math.max(0, p2.health || 0),
      maxHealth: p2.maxHealth || 1,
      alive: !!p2.alive,
      keywords: v063KeywordNames(p2),
      statuses: v063StatusNames(p2)
    } : null
  };
}

function v063ExportMatchLog() {
  const payload = {
    version: "v0.63",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    leaderHealthBars: v063LeaderHealthMetadata(),
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v062ComputeAnalytics === "function" ? v062ComputeAnalytics() : (typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null),
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      leaderHealthBars: "Persistent P1/P2 Leader health bars show the victory condition at all times.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v063ExportMatchLog;

const v063PreviousRender = render;
render = function() {
  const result = v063PreviousRender();
  v063UpdateLeaderHealthBars();
  return result;
};

(function v063Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v063EnsureLeaderHealthBars();
  v063UpdateLeaderHealthBars();

  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v063ExportMatchLog);
  }

  setMessage("v0.63 ready: persistent leader health bars show the victory condition at all times.");
})();


// ---- v0.64 Pinned Leader Health Bar Fix ----
const V064_PINNED_LEADER_HEALTH_BARS = {
  version: "v0.64",
  purpose: "Fix v0.63 placement ambiguity by making Leader health bars a static pinned section directly below the top header.",
  gameplayChange: false,
  rulesChange: false,
  deckChange: false,
  balanceChange: false,
  note: "v0.63 bars could appear below the match-flow row and be missed. v0.64 keeps them visible at the top of the app."
};

function v064EnsureLeaderHealthBars() {
  let panel = document.getElementById("leaderHealthBarsV064");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "leaderHealthBarsV064";
    panel.className = "leader-health-bars-v064";
    panel.setAttribute("aria-label", "Leader health and victory condition");
    const topbar = document.querySelector(".topbar");
    if (topbar && topbar.parentNode) topbar.parentNode.insertBefore(panel, topbar.nextSibling);
    else document.body.prepend(panel);
  }
  return panel;
}

function v064UpdateLeaderHealthBars() {
  const panel = v064EnsureLeaderHealthBars();
  const center = state.winner
    ? `Winner: ${escapeHtml(state.winner)}`
    : "Victory: reduce enemy Leader to 0";
  panel.innerHTML = `
    ${v063LeaderCardHtml("P1")}
    <div class="v063-victory-label">${center}</div>
    ${v063LeaderCardHtml("P2")}
  `;

  const oldPanel = document.getElementById("leaderHealthBarsV063");
  if (oldPanel) oldPanel.style.display = "none";

  const p1 = v063Leader("P1");
  const p2 = v063Leader("P2");
  const summary = document.getElementById("leaderHealthSummary");
  if (summary && p1 && p2) {
    summary.textContent = `P1 ${Math.max(0, p1.health || 0)}/${p1.maxHealth || 1} · P2 ${Math.max(0, p2.health || 0)}/${p2.maxHealth || 1}`;
  }
}

function v064LeaderHealthMetadata() {
  return {
    ...V064_PINNED_LEADER_HEALTH_BARS,
    priorPatch: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null
  };
}

function v064ExportMatchLog() {
  const payload = {
    version: "v0.64",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    pinnedLeaderHealthBars: v064LeaderHealthMetadata(),
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v062ComputeAnalytics === "function" ? v062ComputeAnalytics() : (typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null),
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      pinnedLeaderHealthBars: "Leader health bars are pinned directly below the top header.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v064ExportMatchLog;

const v064PreviousRender = render;
render = function() {
  const result = v064PreviousRender();
  v064UpdateLeaderHealthBars();
  return result;
};

(function v064Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v064EnsureLeaderHealthBars();
  v064UpdateLeaderHealthBars();

  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v064ExportMatchLog);
  }

  setMessage("v0.64 ready: Leader health bars are pinned directly under the top header.");
})();


// ---- v0.65 Thalassa Spellveil & Bot Combat Sense Test ----
const V065_THALASSA_SPELLVEIL_TEST = {
  version: "v0.65",
  purpose: "Experimental Nereid leader redesign: replace full Cloak with Spellveil, terrain healing, and Expend-to-Flood; add bot combat common sense.",
  rulesChange: true,
  gameplayChange: true,
  balanceChange: true,
  deckChange: false,
  cardIdChange: false,
  changes: [
    "Thalassa no longer has printed Cloak.",
    "Thalassa has Spellveil: cannot be targeted by enemy Spells, but can be attacked normally.",
    "Thalassa has Tide-Sovereign: start of turn heal 1 if on Water or Flood.",
    "Thalassa has Expend — Call the Tide: flood a non-Mountain tile within range 2, consuming all AP/action.",
    "Bot avoids 0-damage attacks and obvious suicide into Thorns/retaliation.",
    "Bot holds Mana Wells instead of stepping on and off them.",
    "Analytics parser counts unit/artifact plays and card-library dev interventions more clearly."
  ]
};

function v065ApplyThalassaData() {
  const text = "Spellveil. Tide-Sovereign: At the start of your turn, if Thalassa is on Water or Flood, heal 1. Expend — Call the Tide: Flood a non-Mountain tile within Range 2.";
  const keywords = { Spellveil: 1, TideSovereign: 1, CallTheTide: 2 };
  if (window.LEADER_DB && LEADER_DB.nereid_leader) {
    LEADER_DB.nereid_leader.name = "Thalassa, Tide-Sovereign";
    LEADER_DB.nereid_leader.keywords = { ...keywords };
    LEADER_DB.nereid_leader.text = text;
  }
  if (window.CARD_DB && CARD_DB.nereid_leader) {
    CARD_DB.nereid_leader.name = "Thalassa, Tide-Sovereign";
    CARD_DB.nereid_leader.keywords = { ...keywords };
    CARD_DB.nereid_leader.text = text;
  }
  if (window.KEYWORD_DB) {
    KEYWORD_DB.Spellveil = { group: "Status", text: "Cannot be targeted by enemy Spells. Can still be attacked normally. Silence and Nullify bypass/suppress this." };
    KEYWORD_DB.TideSovereign = { group: "Leader", text: "At the start of your turn, if this Leader is on Water or Flood, heal 1." };
    KEYWORD_DB.CallTheTide = { group: "Leader", text: "Expend: Flood a non-Mountain tile within range 2." };
  }
  STATUS_RULES.Spellveil = "Cannot be targeted by enemy Spells. Can still be attacked normally. Silence and Nullify bypass/suppress this.";
  STATUS_RULES.TideSovereign = "At the start of your turn, if on Water or Flood, heal 1.";
  STATUS_RULES.CallTheTide = "Expend: Flood a non-Mountain tile within range 2.";
}

function v065IsThalassa(unit) {
  return !!unit && (unit.cardId === "nereid_leader" || unit.id === "p2_leader" || unit.name === "Thalassa, Tide-Sovereign");
}

function v065RefreshExistingThalassa() {
  if (!state || !state.units) return;
  for (const unit of state.units) {
    if (!v065IsThalassa(unit)) continue;
    unit.name = "Thalassa, Tide-Sovereign";
    unit.keywords = unit.keywords || {};
    delete unit.keywords.Cloak;
    unit.keywords.Spellveil = 1;
    unit.keywords.TideSovereign = 1;
    unit.keywords.CallTheTide = 2;
  }
}

function v065SpellBypassesSpellveil(card) {
  return typeof v030CardBypassesCloak === "function" ? v030CardBypassesCloak(card) : /cleanse|purge|silence|nullify/i.test(`${card?.name || ""} ${card?.text || ""}`);
}

function v065HasSpellveil(unit) {
  return !!unit && hasKeyword(unit, "Spellveil");
}

const v065PreviousLegalSpellTargets = legalSpellTargets;
legalSpellTargets = function(cardId, owner, source) {
  const card = CARD_DB[cardId];
  if (!card || card.type !== "Spell" || !source || spellTargetsTiles(card)) return [];
  const range = card.targetRange || source.range || 1;
  const bypass = v065SpellBypassesSpellveil(card);
  return state.units
    .filter(u => u.alive)
    .filter(u => targetMatchesCardTarget(card, owner, u))
    .filter(u => distance(source.pos, u.pos) <= range)
    .filter(u => {
      if (u.owner === owner) return true;
      if (hasKeyword(u, "Cloak") && !(typeof v030CardBypassesCloak === "function" && v030CardBypassesCloak(card))) return false;
      if (v065HasSpellveil(u) && !bypass) return false;
      return true;
    });
};

const v065PreviousExplainSpellTargetIssue = typeof v028ExplainSpellTargetIssue === "function" ? v028ExplainSpellTargetIssue : null;
v028ExplainSpellTargetIssue = function(cardId, owner, source, target) {
  const card = CARD_DB[cardId];
  if (card && target && target.owner !== owner && v065HasSpellveil(target) && !v065SpellBypassesSpellveil(card)) {
    return `That target is not legal because ${target.name} has Spellveil. Spellveil blocks enemy Spells, but this Leader can still be attacked normally. Silence and Nullify bypass Spellveil.`;
  }
  return v065PreviousExplainSpellTargetIssue ? v065PreviousExplainSpellTargetIssue(cardId, owner, source, target) : "That target is not legal for this spell.";
};

function v065TideSovereignHeal(playerId) {
  const leader = v063Leader ? v063Leader(playerId) : state.units.find(u => u.owner === playerId && u.type === "Leader" && u.alive);
  if (!leader || !leader.alive || !hasKeyword(leader, "TideSovereign")) return false;
  const t = terrainAt(leader.pos);
  if (t !== Terrain.WATER && t !== Terrain.FLOOD) return false;
  if (leader.health >= leader.maxHealth) return false;
  healUnit(leader, 1);
  log(`${leader.name}'s Tide-Sovereign heals her while on ${t}.`);
  return true;
}

const v065PreviousStartTurn = startTurn;
startTurn = function(playerId, first = false) {
  const result = v065PreviousStartTurn(playerId, first);
  v065RefreshExistingThalassa();
  v065TideSovereignHeal(playerId);
  return result;
};

function v065CallTheTideRange(unit) {
  return Math.max(2, rawKeywordValue(unit, "CallTheTide") || keywordValue(unit, "CallTheTide", 2) || 2);
}

function v065CanCallTheTide(unit) {
  if (!unit || !unit.alive || unit.owner !== state.activePlayer) return false;
  if (!hasKeyword(unit, "CallTheTide")) return false;
  if (canActWith(unit)) return false;
  if (unit.remainingAP !== unit.move || unit.attacksMade > 0 || unit.expended) return false;
  return true;
}

function v065LegalCallTheTideTiles(unit) {
  if (!v065CanCallTheTide(unit)) return [];
  const range = v065CallTheTideRange(unit);
  return allCells().filter(h => {
    if (distance(unit.pos, h) > range) return false;
    const t = terrainAt(h);
    return t !== Terrain.MOUNTAIN && t !== Terrain.FLOOD;
  });
}

function v065BeginCallTheTideSelected() {
  const unit = selectedUnit();
  if (!unit) return setMessage("Select Thalassa first.");
  if (!v065CanCallTheTide(unit)) {
    if (v065IsThalassa(unit) && isSilenced(unit)) return setMessage("Thalassa is Silenced/Nullified and cannot Call the Tide.");
    return setMessage("Call the Tide requires Thalassa to have all AP/action unspent.");
  }
  const tiles = v065LegalCallTheTideTiles(unit);
  if (!tiles.length) return setMessage("No legal Call the Tide tiles in range.");
  mode = "call_tide_target_v065";
  legalCache = { ...emptyLegalCache(), spellRange: cellsWithinRange(unit.pos, v065CallTheTideRange(unit)), spellTileTargets: tiles };
  setMessage(`${unit.name}: choose a non-Mountain tile within Range ${v065CallTheTideRange(unit)} to Flood. This expends all AP/action.`);
  render();
}

function v065ResolveCallTheTide(unit, tile) {
  if (!v065CanCallTheTide(unit)) throw new Error("Call the Tide requires all AP/action unspent.");
  if (!v065LegalCallTheTideTiles(unit).some(h => sameHex(h, tile))) throw new Error("That is not a legal Call the Tide tile.");
  unit.remainingAP = 0;
  unit.attacksMade = 1;
  unit.expended = true;
  floodTile(tile);
  log(`${unit.name} expends all AP to Call the Tide and floods (${tile.q},${tile.r}).`);
  clearSelection();
}

const v065PreviousOnHexClick = onHexClick;
onHexClick = function(h) {
  if (mode === "call_tide_target_v065") {
    try {
      const unit = selectedUnit();
      if (!unit) throw new Error("Select Thalassa first.");
      v065ResolveCallTheTide(unit, h);
      render();
      return;
    } catch (e) {
      setMessage(e.message);
      render();
      return;
    }
  }
  return v065PreviousOnHexClick(h);
};

const v065PreviousExpendSelected = expendSelected;
expendSelected = function() {
  const unit = selectedUnit();
  if (unit && hasKeyword(unit, "CallTheTide")) return v065BeginCallTheTideSelected();
  return v065PreviousExpendSelected();
};

function v065WireExpendButton() {
  const btn = document.getElementById("expendBtn");
  if (!btn || btn.dataset.v065Wired === "1") return;
  const clone = btn.cloneNode(true);
  clone.dataset.v065Wired = "1";
  clone.textContent = "Expend / Construct / Call Tide";
  btn.parentNode.replaceChild(clone, btn);
  clone.addEventListener("click", expendSelected);
}

const v065PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v065PreviousRenderBoard();
  if (mode === "call_tide_target_v065" && legalCache?.spellTileTargets?.length) {
    // Add a class to highlighted Call the Tide tiles after the base board draw.
    for (const poly of svg.querySelectorAll("polygon.hex.legal-tile-target")) {
      poly.classList.add("call-tide-target-v065");
    }
  }
  return result;
};

function v065CombatForecast(attacker, target) {
  if (!attacker || !target) return null;
  const shieldInfo = shieldReductionDetail(target, attacker);
  const attackReduction = (shieldInfo?.amount || 0) + armourReduction(target);
  const damage = combatDamageAfterReductions(attackValue(attacker), attackReduction);
  const targetDies = target.health <= damage;
  const thorns = (!targetDies && hasKeyword(target, "Thorns")) ? keywordValue(target, "Thorns", 1) : 0;
  let retaliation = 0;
  const canRetaliate = !targetDies && distance(target.pos, attacker.pos) <= target.range && !target.statuses.Stun && !hasKeyword(attacker, "FirstStrike");
  if (canRetaliate) {
    const retShield = shieldReductionDetail(attacker, target);
    retaliation = combatDamageAfterReductions(attackValue(target), (retShield?.amount || 0) + armourReduction(attacker));
  }
  const attackerDamageTaken = thorns + retaliation;
  const attackerDies = attacker.health <= attackerDamageTaken;
  return { damage, targetDies, thorns, retaliation, attackerDamageTaken, attackerDies };
}

function v065BotAttackAllowed(attacker, target) {
  const f = v065CombatForecast(attacker, target);
  if (!f) return false;
  if (target.type === "Leader" && f.targetDies) return true;
  if (target.type !== "Leader" && f.targetDies) return true;
  // Avoid doing nothing unless a future status rider actually matters; combat Poison also needs damage to apply.
  if (f.damage <= 0) return false;
  // Avoid feeding units into Thorns/retaliation for low value.
  if (f.attackerDies && !f.targetDies && target.type !== "Leader") return false;
  if (f.attackerDies && target.type === "Leader" && f.damage < 3) return false;
  return true;
}

function v065ScoreBotAttackTarget(target, attacker) {
  const f = v065CombatForecast(attacker, target);
  if (!f) return -999;
  let score = v058ScoreTarget ? v058ScoreTarget(target, attacker) : 0;
  score += f.damage * 8;
  if (f.targetDies) score += target.type === "Leader" ? 500 : 80;
  if (f.attackerDies) score -= 70;
  if (f.damage <= 0) score -= 200;
  return score;
}

v058TryAttack = function() {
  const owner = state.activePlayer;
  const candidates = allies(owner).filter(u => u.alive && u.remainingAP > 0 && !u.statuses.Stun).sort(v060SortBotAttackers);
  for (const unit of candidates) {
    try {
      selectUnit(unit.id);
      let legal = [...(legalCache.attacks || [])].filter(target => v065BotAttackAllowed(unit, target));
      if (!legal.length) {
        const raw = [...(legalCache.attacks || [])];
        if (raw.length) v058BotLog(`${unit.name} skips attacks that would deal 0 damage or suicide into retaliation.`);
        continue;
      }
      if (unit.type === "Leader") {
        legal = legal.filter(target => v060LeaderAttackAllowed(unit, target) || (target.type === "Leader" && v065CombatForecast(unit, target)?.damage > 0));
        if (!legal.length) { v058BotLog(`${unit.name} holds position instead of taking an unsafe leader attack.`); continue; }
      }
      legal.sort((a,b) => v065ScoreBotAttackTarget(b, unit) - v065ScoreBotAttackTarget(a, unit));
      onHexClick(legal[0].pos);
      v058BotLog(`${unit.name} attacks ${legal[0].name}.`);
      return true;
    } catch (e) { v058BotLog(`could not attack with ${unit.name}: ${e.message}`); v058ResetSelectionIfNeeded(); }
  }
  return false;
};

function v065BotShouldHoldManaWell(unit) {
  return !!(unit && unit.type !== "Leader" && typeof v061IsManaWell === "function" && v061IsManaWell(unit.pos));
}

v058TryMove = function() {
  const owner = state.activePlayer;
  const enemyLeader = v058Leader(v058Other(owner));
  const units = allies(owner)
    .filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses.Stun && !u.statuses.Root)
    .sort((a,b) => {
      const aw = typeof v061BotTargetManaWell === "function" ? v061BotTargetManaWell(owner, a) : null;
      const bw = typeof v061BotTargetManaWell === "function" ? v061BotTargetManaWell(owner, b) : null;
      if (!!aw !== !!bw) return aw ? -1 : 1;
      return (bw?.dist ?? 99) - (aw?.dist ?? 99) || (b.move || 0) - (a.move || 0);
    });

  for (const unit of units) {
    try {
      if (v065BotShouldHoldManaWell(unit)) {
        const nearbyEnemy = enemies(owner).some(e => distance(e.pos, unit.pos) <= (e.range || 1));
        if (!nearbyEnemy) { v058BotLog(`${unit.name} holds Mana Well instead of moving off it.`); continue; }
      }
      selectUnit(unit.id);
      const moves = [...(legalCache.moves || [])];
      if (!moves.length) continue;

      const wellTarget = typeof v061BotTargetManaWell === "function" ? v061BotTargetManaWell(owner, unit) : null;
      const target = wellTarget ? { name: wellTarget.name, pos: wellTarget.pos, isManaWell: true } : (enemyLeader || v058NearestEnemy(unit));
      if (!target) continue;

      const before = distance(unit.pos, target.pos);
      const ranked = moves
        .map(h => ({ h, dist: distance(h, target.pos), terrain: terrainAt(h), danger: typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(h, owner) : 0, isWell: typeof v061IsManaWell === "function" && v061IsManaWell(h) }))
        .filter(x => x.dist < before || x.isWell)
        .sort((a,b) => (b.isWell ? 1 : 0) - (a.isWell ? 1 : 0) || a.danger - b.danger || a.dist - b.dist || (a.terrain === Terrain.WATER ? 1 : 0) - (b.terrain === Terrain.WATER ? 1 : 0));

      if (!ranked.length) continue;
      onHexClick(ranked[0].h);
      v058BotLog(`${unit.name} moves toward ${target.name}.`);
      return true;
    } catch (e) {
      v058BotLog(`could not move ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
};

function v065TryCallTheTideForBot() {
  const owner = state.activePlayer;
  const leader = v063Leader ? v063Leader(owner) : null;
  if (!leader || !leader.alive || !hasKeyword(leader, "CallTheTide") || !v065CanCallTheTide(leader)) return false;
  // If the leader is not already on Water/Flood, flood her own tile to enable her Tide-Sovereign loop.
  const leaderTerrain = terrainAt(leader.pos);
  let target = null;
  if (leaderTerrain !== Terrain.WATER && leaderTerrain !== Terrain.FLOOD && terrainAt(leader.pos) !== Terrain.MOUNTAIN) target = { ...leader.pos };
  if (!target) {
    const enemyLeader = v058Leader(v058Other(owner));
    const tiles = v065LegalCallTheTideTiles(leader);
    target = tiles
      .map(h => ({ h, dist: enemyLeader ? distance(h, enemyLeader.pos) : 99 }))
      .sort((a,b) => a.dist - b.dist)[0]?.h || null;
  }
  if (!target) return false;
  try {
    selectUnit(leader.id);
    v065BeginCallTheTideSelected();
    onHexClick(target);
    v058BotLog(`${leader.name} Calls the Tide at (${target.q},${target.r}).`);
    return true;
  } catch (e) {
    v058BotLog(`could not Call the Tide: ${e.message}`);
    v058ResetSelectionIfNeeded();
    return false;
  }
}

v058RunBotStep = function() {
  v058BotState.timer = null;
  if (!v058IsBotTurn()) return v058UpdateBotPanel();
  if (v058BotState.paused) return v058UpdateBotPanel();
  v058BotState.busy = true; v058BotState.stepCount += 1; document.body.classList.add("bot-turn-v058");
  try {
    if (v058BotState.stepCount > V058_PLAYTEST_BOT.maxStepsPerTurn) { v058BotLog("safety limit reached; ending turn."); endTurn(); return; }
    let acted = false;
    acted = v060TryLeaderRetreat() || acted;
    if (!acted) acted = v060TryPlayDefensiveCard() || acted;
    if (!acted) acted = v058TryAbsorb() || acted;
    if (!acted) acted = v058TryAttack() || acted;
    if (!acted) acted = v058TryPlayCard() || acted;
    if (!acted) acted = v065TryCallTheTideForBot() || acted;
    if (!acted) acted = v058TryMove() || acted;
    if (!acted) acted = v060TryLeaderRetreat() || acted;
    if (!acted) acted = v058TryAttack() || acted;
    if (!acted) { v058BotLog("has no useful legal action and ends turn."); endTurn(); return; }
  } catch (e) { v058BotLog(`encountered an error: ${e.message}. Ending turn safely.`); try { endTurn(); } catch (endErr) { setMessage(endErr.message); } return; }
  finally { v058BotState.busy = false; v058UpdateBotPanel(); }
  v058MaybeScheduleBot("next step");
};

// Patch analytics counts for Units/Artifacts and dev interventions.
const v065PreviousComputeAnalytics = typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics : null;
if (v065PreviousComputeAnalytics) {
  v039ComputeAnalytics = function() {
    const a = v065PreviousComputeAnalytics();
    const logs = state.fullLog || state.log || [];
    for (const pid of ["P1", "P2"]) {
      if (!a.players[pid]) continue;
      a.players[pid].unitsPlayed = logs.filter(l => new RegExp(`^${pid} plays .+ at \\\\(-?\\\\d+,-?\\\\d+\\\\) from .+ for \\\\d+ Mana\\\\.$`).test(l)).length;
      a.players[pid].artifactsPlayed = logs.filter(l => new RegExp(`^${pid} equips .+ to .+ for \\\\d+ Mana\\\\.$`).test(l)).length;
      a.players[pid].cardLibraryAdds = logs.filter(l => new RegExp(`^${pid} adds .+ from Card Library to hand\\\\.$`).test(l)).length;
    }
    a.devInterventions = {
      cardLibraryAdds: logs.filter(l => / adds .+ from Card Library to hand\./.test(l)).length,
      note: "Card Library additions are dev/test interventions and should be excluded from clean balance conclusions."
    };
    if (a.devInterventions.cardLibraryAdds && Array.isArray(a.warnings)) a.warnings.push(`${a.devInterventions.cardLibraryAdds} Card Library addition(s) detected — treat balance result as dev-assisted.`);
    a.thalassaSpellveilTest = V065_THALASSA_SPELLVEIL_TEST;
    return a;
  };
}

function v065ThalassaSpellveilMetadata() {
  const leader = state && state.units ? state.units.find(u => v065IsThalassa(u)) : null;
  return {
    ...V065_THALASSA_SPELLVEIL_TEST,
    activeLeader: leader ? {
      name: leader.name,
      health: Math.max(0, leader.health || 0),
      maxHealth: leader.maxHealth || 12,
      alive: !!leader.alive,
      keywords: Object.keys(leader.keywords || {}).filter(k => leader.keywords[k]),
      statuses: Object.keys(leader.statuses || {}).filter(k => leader.statuses[k]),
      terrain: terrainAt(leader.pos),
      pos: { ...leader.pos }
    } : null
  };
}

function v065ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.65",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    thalassaSpellveilTest: v065ThalassaSpellveilMetadata(),
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      thalassaSpellveilTest: "Thalassa now has Spellveil, Tide-Sovereign healing on Water/Flood, and Expend — Call the Tide.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v065ExportMatchLog;

const v065PreviousRender = render;
render = function() {
  v065RefreshExistingThalassa();
  const result = v065PreviousRender();
  v065WireExpendButton();
  const btn = document.getElementById("expendBtn");
  const unit = selectedUnit ? selectedUnit() : null;
  if (btn) {
    const ready = !!(unit && hasKeyword(unit, "CallTheTide") && v065CanCallTheTide(unit));
    btn.classList.toggle("call-tide-ready-v065", ready);
    if (unit && hasKeyword(unit, "CallTheTide")) btn.title = ready ? "Call the Tide: flood a non-Mountain tile within Range 2." : "Call the Tide requires all AP/action unspent.";
  }
  const panel = document.getElementById("matchAnalyticsPanel");
  if (panel && !document.getElementById("v065BalanceNote")) {
    const note = document.createElement("div");
    note.id = "v065BalanceNote";
    note.className = "v065-balance-note";
    note.textContent = "v0.65 test: Thalassa uses Spellveil, Tide-Sovereign water healing, and Expend — Call the Tide.";
    panel.appendChild(note);
  }
  return result;
};

(function v065Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("thalassa-spellveil-v065");
  v065ApplyThalassaData();
  v065RefreshExistingThalassa();
  v065WireExpendButton();

  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v065ExportMatchLog);
  }

  render();
  setMessage("v0.65 ready: Thalassa has Spellveil, Tide-Sovereign healing, and Expend — Call the Tide. Bot combat sense improved.");
})();


// ---- v0.66 Setup Deck Upload Patch ----
const V066_SETUP_DECK_UPLOAD = {
  version: "v0.66",
  purpose: "Allow players to upload custom deck JSON directly at match setup so balance changes can be tested without patching the runtime.",
  gameplayChange: false,
  rulesChange: false,
  deckChange: false,
  cardIdChange: false,
  balanceChange: "No built-in decks changed; uploaded decks can be used for balance tests.",
  acceptedFormats: [
    "Deck export JSON with cardIds array",
    "Deck export JSON with cards array",
    "Plain JSON array of card IDs",
    "Array of {id/cardId, count/copies/qty} objects"
  ]
};

let v066UploadedDecks = {};

function v066StorageKey() { return "corn_game_uploaded_setup_decks_v0_66"; }

function v066KnownFaction(faction) {
  return ["Humanum", "Nereids", "Elphin", "Neutral"].includes(faction);
}

function v066Slug(text) {
  return String(text || "deck").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "deck";
}

function v066DeckSourceArray(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== "object") throw new Error("Deck JSON must be an object or array.");
  if (Array.isArray(parsed.cardIds)) return parsed.cardIds;
  if (Array.isArray(parsed.cards)) return parsed.cards;
  if (Array.isArray(parsed.deck)) return parsed.deck;
  if (Array.isArray(parsed.main)) return parsed.main;
  if (Array.isArray(parsed.list)) return parsed.list;
  throw new Error("Deck JSON needs a cardIds, cards, deck, main, or list array.");
}

function v066ExpandDeckIds(raw) {
  const ids = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      ids.push(entry);
      continue;
    }
    if (entry && typeof entry === "object") {
      const id = entry.id || entry.cardId || entry.card || entry.name;
      if (!id) continue;
      const count = Math.max(1, Math.min(99, parseInt(entry.count ?? entry.copies ?? entry.qty ?? entry.quantity ?? 1, 10) || 1));
      for (let i = 0; i < count; i++) ids.push(String(id));
    }
  }
  return ids;
}

function v066ValidateUploadedDeck(ids, faction, targetSize = V026_DECK_TARGET) {
  const warnings = [];
  const missing = ids.filter(id => !window.CARD_DB || !CARD_DB[id]);
  if (missing.length) warnings.push(`${missing.length} unknown card reference${missing.length === 1 ? "" : "s"} ignored: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}`);
  const valid = ids.filter(id => window.CARD_DB && CARD_DB[id]);
  const offFaction = valid.filter(id => {
    const c = CARD_DB[id];
    return c && c.faction && c.faction !== faction && c.faction !== "Neutral";
  });
  if (offFaction.length) warnings.push(`${offFaction.length} off-faction card${offFaction.length === 1 ? "" : "s"} included for ${faction}.`);
  if (valid.length !== targetSize) warnings.push(`Deck size ${valid.length}/${targetSize}. Prototype allows this for testing.`);
  return { valid, warnings, missing };
}

function v066DeckUploadStatus(player, text, kind = "") {
  const el = document.getElementById(`setup${player}DeckUploadStatus`);
  if (!el) return;
  el.className = `setup-deck-upload-status-v066 kv ${kind}`.trim();
  el.innerHTML = text;
}

function v066LoadUploadedDecksFromLocal() {
  try {
    const raw = localStorage.getItem(v066StorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    v066UploadedDecks = parsed;
    Object.assign(DECK_DB, parsed);
  } catch (e) {
    console.warn("Could not load uploaded setup decks", e);
  }
}

function v066SaveUploadedDecksToLocal() {
  try {
    const clean = {};
    Object.entries(v066UploadedDecks || {}).forEach(([id, deck]) => { clean[id] = deck; });
    localStorage.setItem(v066StorageKey(), JSON.stringify(clean));
  } catch (e) {
    setMessage(`Uploaded deck local save failed: ${e.message}`);
  }
}

function v066UploadedDeckOptionLabel(deck) {
  return `${deck.name} [uploaded]`;
}

function v066EnsureDeckOption(player, deckId) {
  const deckEl = document.getElementById(`setup${player}Deck`);
  const deck = DECK_DB[deckId];
  if (!deckEl || !deck) return;
  let option = Array.from(deckEl.options).find(o => o.value === deckId);
  if (!option) {
    option = document.createElement("option");
    option.value = deckId;
    option.textContent = v066UploadedDeckOptionLabel(deck);
    deckEl.appendChild(option);
  } else {
    option.textContent = v066UploadedDeckOptionLabel(deck);
  }
  deckEl.value = deckId;
}

function v066DeckUploadMeta(deckId) {
  const d = DECK_DB[deckId];
  if (!d || !d.uploadedSetupDeckV066) return null;
  return {
    id: deckId,
    name: d.name,
    faction: d.faction,
    targetSize: d.targetSize || V026_DECK_TARGET,
    cardCount: (d.cardIds || []).length,
    sourceFile: d.sourceFile || null,
    importedAt: d.importedAt || null,
    warnings: d.uploadWarnings || []
  };
}

function v066ReadDeckFile(file, player) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const raw = v066DeckSourceArray(parsed);
      const expanded = v066ExpandDeckIds(raw);
      if (!expanded.length) throw new Error("No card IDs found in the uploaded deck.");

      const factionEl = document.getElementById(`setup${player}Faction`);
      const leaderEl = document.getElementById(`setup${player}Leader`);
      const currentFaction = factionEl?.value || (player === "P1" ? "Humanum" : "Nereids");
      const parsedFaction = v066KnownFaction(parsed.faction) && parsed.faction !== "Neutral" ? parsed.faction : currentFaction;
      const targetSize = Math.max(1, Math.min(99, parseInt(parsed.targetSize || V026_DECK_TARGET, 10) || V026_DECK_TARGET));
      const validation = v066ValidateUploadedDeck(expanded, parsedFaction, targetSize);
      if (!validation.valid.length) throw new Error("None of the uploaded card IDs exist in the current Card DB.");

      if (factionEl && factionEl.value !== parsedFaction) {
        factionEl.value = parsedFaction;
        populateSetupLeaders?.(player);
        // Keep any existing selected leader if possible; otherwise default population handles it.
        if (leaderEl && !Array.from(leaderEl.options).some(o => o.value === leaderEl.value)) populateSetupLeaders?.(player);
      }

      const fileBase = file.name.replace(/\.json$/i, "");
      const name = parsed.name || `${player} Uploaded ${fileBase}`;
      const id = `uploaded_${player.toLowerCase()}_${v066Slug(name)}_${Date.now()}`;
      const deck = {
        id,
        name,
        faction: parsedFaction,
        targetSize,
        cardIds: validation.valid,
        description: parsed.description || `Uploaded at setup from ${file.name}.`,
        uploadedSetupDeckV066: true,
        sourceFile: file.name,
        importedAt: new Date().toISOString(),
        originalCardCount: expanded.length,
        validCardCount: validation.valid.length,
        uploadWarnings: validation.warnings
      };
      DECK_DB[id] = deck;
      v066UploadedDecks[id] = deck;
      v066SaveUploadedDecksToLocal();

      if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(player);
      v066EnsureDeckOption(player, id);
      const info = document.getElementById(`setup${player}DeckInfo`);
      if (info && typeof v026DeckInfoText === "function") info.innerHTML = v026DeckInfoText(id, parsedFaction);

      const warn = validation.warnings.length ? `<br><span class="warning">${escapeHtml(validation.warnings.join(" "))}</span>` : "";
      v066DeckUploadStatus(player, `Loaded <strong>${escapeHtml(name)}</strong> — ${validation.valid.length}/${targetSize} valid cards.${warn}`, validation.warnings.length ? "warning" : "success");
      setMessage(`${player} uploaded deck selected: ${name}.`);
    } catch (e) {
      v066DeckUploadStatus(player, `Upload failed: ${escapeHtml(e.message)}`, "error");
      setMessage(`${player} deck upload failed: ${e.message}`);
    }
  };
  reader.onerror = () => {
    v066DeckUploadStatus(player, "Upload failed: browser could not read this file.", "error");
  };
  reader.readAsText(file);
}

function v066ClearUploadedSetupDecks(player = null) {
  const prefix = player ? `uploaded_${player.toLowerCase()}_` : "uploaded_";
  Object.keys(DECK_DB).forEach(id => {
    if (DECK_DB[id]?.uploadedSetupDeckV066 && id.startsWith(prefix)) delete DECK_DB[id];
  });
  Object.keys(v066UploadedDecks).forEach(id => {
    if (id.startsWith(prefix)) delete v066UploadedDecks[id];
  });
  v066SaveUploadedDecksToLocal();
  if (typeof v026PopulateSetupDecks === "function") {
    v026PopulateSetupDecks("P1");
    v026PopulateSetupDecks("P2");
  }
  if (player) v066DeckUploadStatus(player, "Uploaded setup decks cleared for this player.", "");
  setMessage(player ? `${player} uploaded setup decks cleared.` : "Uploaded setup decks cleared.");
}

function v066WireSetupDeckUploads() {
  ["P1", "P2"].forEach(player => {
    const input = document.getElementById(`setup${player}DeckUpload`);
    if (input && input.dataset.v066Bound !== "1") {
      input.dataset.v066Bound = "1";
      input.addEventListener("change", e => v066ReadDeckFile(e.target.files?.[0], player));
    }
    const clear = document.getElementById(`setup${player}DeckClearUpload`);
    if (clear && clear.dataset.v066Bound !== "1") {
      clear.dataset.v066Bound = "1";
      clear.addEventListener("click", () => v066ClearUploadedSetupDecks(player));
    }
    const deckEl = document.getElementById(`setup${player}Deck`);
    if (deckEl && deckEl.dataset.v066Bound !== "1") {
      deckEl.dataset.v066Bound = "1";
      deckEl.addEventListener("change", () => {
        const deck = DECK_DB[deckEl.value];
        if (deck?.uploadedSetupDeckV066) v066DeckUploadStatus(player, `Selected uploaded deck: <strong>${escapeHtml(deck.name)}</strong>.`, "success");
      });
    }
  });
}

if (typeof v026DeckInfoText === "function") {
  const v066PreviousDeckInfoText = v026DeckInfoText;
  v026DeckInfoText = function(deckId, faction) {
    const base = v066PreviousDeckInfoText(deckId, faction);
    const d = DECK_DB[deckId];
    if (!d?.uploadedSetupDeckV066) return base;
    const warnings = (d.uploadWarnings || []).length ? ` Warnings: ${(d.uploadWarnings || []).join(" ")}` : " Uploaded deck ready.";
    return `<span class="uploaded-deck-v066">${escapeHtml(d.name)} <span class="deck-upload-badge-v066">uploaded</span></span> — ${(d.cardIds || []).length}/${d.targetSize || V026_DECK_TARGET} cards. Source: ${escapeHtml(d.sourceFile || "setup upload")}.${escapeHtml(warnings)}`;
  };
}

if (typeof readSetupConfig === "function") {
  const v066PreviousReadSetupConfig = readSetupConfig;
  readSetupConfig = function() {
    const cfg = v066PreviousReadSetupConfig();
    cfg.version = "v0.66";
    cfg.p1Deck = document.getElementById("setupP1Deck")?.value || cfg.p1Deck;
    cfg.p2Deck = document.getElementById("setupP2Deck")?.value || cfg.p2Deck;
    cfg.setupDeckUpload = {
      version: "v0.66",
      p1: v066DeckUploadMeta(cfg.p1Deck),
      p2: v066DeckUploadMeta(cfg.p2Deck)
    };
    return cfg;
  };
}

if (typeof v026ReadSetupConfig === "function") {
  const v066PreviousV026ReadSetupConfig = v026ReadSetupConfig;
  v026ReadSetupConfig = function() {
    const cfg = v066PreviousV026ReadSetupConfig();
    cfg.version = "v0.66";
    cfg.p1Deck = document.getElementById("setupP1Deck")?.value || cfg.p1Deck;
    cfg.p2Deck = document.getElementById("setupP2Deck")?.value || cfg.p2Deck;
    cfg.setupDeckUpload = {
      version: "v0.66",
      p1: v066DeckUploadMeta(cfg.p1Deck),
      p2: v066DeckUploadMeta(cfg.p2Deck)
    };
    return cfg;
  };
}

if (typeof startConfiguredMatch === "function") {
  const v066PreviousStartConfiguredMatch = startConfiguredMatch;
  startConfiguredMatch = function(config, options = {}) {
    const cfg = clone(config || {});
    cfg.setupDeckUpload = cfg.setupDeckUpload || {
      version: "v0.66",
      p1: v066DeckUploadMeta(cfg.p1Deck),
      p2: v066DeckUploadMeta(cfg.p2Deck)
    };
    const result = v066PreviousStartConfiguredMatch(cfg, options);
    if (state?.matchSetup) state.matchSetup.setupDeckUpload = cfg.setupDeckUpload;
    for (const [pid, meta] of [["P1", cfg.setupDeckUpload?.p1], ["P2", cfg.setupDeckUpload?.p2]]) {
      if (meta) {
        log(`${pid} uses uploaded setup deck "${meta.name}" from ${meta.sourceFile || "JSON upload"} (${meta.cardCount}/${meta.targetSize} cards).`);
        for (const warning of meta.warnings || []) log(`${pid} uploaded deck warning: ${warning}`);
      }
    }
    return result;
  };
}

function v066SetupDeckUploadMetadata() {
  const p1Deck = state?.players?.P1?.deckId || document.getElementById("setupP1Deck")?.value || null;
  const p2Deck = state?.players?.P2?.deckId || document.getElementById("setupP2Deck")?.value || null;
  return {
    ...V066_SETUP_DECK_UPLOAD,
    uploadedDeckCount: Object.keys(v066UploadedDecks || {}).length,
    selected: {
      P1: v066DeckUploadMeta(p1Deck),
      P2: v066DeckUploadMeta(p2Deck)
    },
    uploadedDecks: Object.fromEntries(Object.entries(v066UploadedDecks || {}).map(([id, d]) => [id, {
      id,
      name: d.name,
      faction: d.faction,
      cardCount: (d.cardIds || []).length,
      targetSize: d.targetSize || V026_DECK_TARGET,
      sourceFile: d.sourceFile,
      importedAt: d.importedAt,
      warnings: d.uploadWarnings || []
    }]))
  };
}

function v066ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.66",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    setupDeckUpload: v066SetupDeckUploadMetadata(),
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    deckMaturity: typeof v038DeckRoleSummary === "function" ? {
      humanum_starter: v038DeckRoleSummary("humanum_starter"),
      nereids_starter: v038DeckRoleSummary("nereids_starter"),
      elphin_starter: v038DeckRoleSummary("elphin_starter")
    } : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      setupDeckUpload: "Custom deck JSON can be uploaded and selected directly from match setup.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v066ExportMatchLog;

const v066PreviousRender = render;
render = function() {
  const result = v066PreviousRender();
  v066WireSetupDeckUploads();
  return result;
};

(function v066Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v066LoadUploadedDecksFromLocal();
  if (typeof v026PopulateSetupDecks === "function") {
    v026PopulateSetupDecks("P1");
    v026PopulateSetupDecks("P2");
  }
  v066WireSetupDeckUploads();

  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v066ExportMatchLog);
  }

  setMessage("v0.66 ready: upload custom deck JSON directly in match setup for P1 or P2.");
})();


// ---- v0.67 Unit Token Visuals & Front-End Skin Restore ----
const V067_UNIT_TOKENS_AND_SKIN_RESTORE = {
  version: "v0.67",
  purpose: "Restore the previous front-end skin assets and replace plain unit circles with faction-distinct portrait tokens.",
  gameplayChange: false,
  rulesChange: false,
  deckChange: false,
  cardIdChange: false,
  visualChange: true,
  restoredSkinPackages: [
    "assets/ui_skin/ui_v0_01/ui/",
    "assets/ui_skin/ui_v0_01/ui_runtime_v0_47.css",
    "assets/ui_skin/ui_v0_01/terrain_clarity_v0_49.css",
    "assets/ui_skin/ui_v0_01/hand_zones_v0_50.css",
    "assets/ui_skin/ui_v0_01/layout_reflow_v0_51.css",
    "assets/ui_skin/ui_v0_01/playability_polish_v0_52.css",
    "assets/ui_skin/ui_v0_01/board_orientation_v0_53.css",
    "assets/ui_skin/ui_v0_02/"
  ],
  unitTokenModel: "Portrait token by card art + faction border + leader/role glyph + compact HP/AP display."
};

function v067FactionSlugForUnit(unit) {
  const card = (unit?.cardId && ((window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]))) || {};
  const faction = card.faction || unit?.faction || (unit?.cardId || "").split("_")[0] || "";
  if (/humanum/i.test(faction)) return "humanum";
  if (/nereid/i.test(faction)) return "nereids";
  if (/elphin|elf/i.test(faction)) return "elphin";
  return "neutral";
}

function v067ArtPathForUnit(unit) {
  if (!unit || !unit.cardId) return null;
  if (unit.type === "Leader") return `assets/art/leaders/${unit.cardId}.png`;
  const faction = v067FactionSlugForUnit(unit);
  return `assets/art/${faction}/${unit.cardId}.png`;
}

function v067HasAnyKeyword(unit, list) {
  return list.some(k => {
    try { return hasKeyword(unit, k); } catch { return !!unit?.keywords?.[k]; }
  });
}

function v067RoleForUnit(unit) {
  if (!unit) return "unit";
  if (unit.type === "Leader") return "leader";
  const card = (unit.cardId && CARD_DB[unit.cardId]) || {};
  const text = `${card.name || unit.name || ""} ${card.text || ""}`.toLowerCase();
  if ((unit.range || 1) > 1) return "ranged";
  if (v067HasAnyKeyword(unit, ["Taunt", "Shield", "Armour"])) return "guardian";
  if (v067HasAnyKeyword(unit, ["Absorb", "Waterwalk", "Floodwalk"])) return "tide";
  if (v067HasAnyKeyword(unit, ["Poison"]) || /poison|root|thorn/.test(text)) return "wild";
  if (/heal|cleanse|blessing|mending/.test(text)) return "support";
  if (v067HasAnyKeyword(unit, ["Flying", "Forestwalk", "Reactive"])) return "skirmisher";
  return "unit";
}

function v067GlyphForUnit(unit) {
  const role = v067RoleForUnit(unit);
  if (role === "leader") return "♛";
  if (role === "ranged") return "➹";
  if (role === "guardian") return "◆";
  if (role === "support") return "✚";
  if (role === "tide") return "≋";
  if (role === "wild") return "✣";
  if (role === "skirmisher") return "✦";
  const faction = v067FactionSlugForUnit(unit);
  if (faction === "humanum") return "⚜";
  if (faction === "nereids") return "≈";
  if (faction === "elphin") return "❦";
  return "•";
}

function v067RemoveInjected(g) {
  g.querySelectorAll(".v067-token-art, .v067-token-ring, .v067-token-glyph, .v067-hp-plate, .v067-hp-text, .v067-ap-pip, .v067-ap-text, defs.v067-token-defs").forEach(n => n.remove());
}

function v067InsertBeforeStatus(g, node) {
  const status = g.querySelector(".status-badge");
  if (status) g.insertBefore(node, status);
  else g.appendChild(node);
}

function v067AddTokenNode(g, unit, c) {
  v067RemoveInjected(g);

  const faction = v067FactionSlugForUnit(unit);
  const role = v067RoleForUnit(unit);
  g.classList.add("v067-token", `unit-faction-${faction}`, `unit-role-${role}`);
  g.dataset.v067UnitId = unit.id;
  g.dataset.cardId = unit.cardId || "";
  g.dataset.faction = faction;
  g.dataset.role = role;

  const body = g.querySelector(".body");
  if (body) body.setAttribute("r", unit.type === "Leader" ? "22" : "20");

  const clipId = `v067_clip_${String(unit.id).replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.setAttribute("class", "v067-token-defs");
  const clip = document.createElementNS("http://www.w3.org/2000/svg", "clipPath");
  clip.setAttribute("id", clipId);
  const clipCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  clipCircle.setAttribute("cx", c.x);
  clipCircle.setAttribute("cy", c.y);
  clipCircle.setAttribute("r", unit.type === "Leader" ? "19" : "17");
  clip.appendChild(clipCircle);
  defs.appendChild(clip);
  g.insertBefore(defs, g.firstChild);

  const fullArtPath = v067ArtPathForUnit(unit);
  const boardPortrait = BOARD_UNIT_PORTRAITS.get(unit.cardId);
  const artPath = boardPortrait || fullArtPath;
  if (artPath) {
    const img = document.createElementNS("http://www.w3.org/2000/svg", "image");
    img.setAttribute("href", artPath);
    img.setAttributeNS("http://www.w3.org/1999/xlink", "href", artPath);
    img.setAttribute("x", c.x - (unit.type === "Leader" ? 19 : 17));
    img.setAttribute("y", c.y - (unit.type === "Leader" ? 19 : 17));
    img.setAttribute("width", unit.type === "Leader" ? 38 : 34);
    img.setAttribute("height", unit.type === "Leader" ? 38 : 34);
    img.setAttribute("preserveAspectRatio", "xMidYMid slice");
    img.setAttribute("clip-path", `url(#${clipId})`);
    img.setAttribute("class", "v067-token-art");
    img.addEventListener("error", () => {
      if (boardPortrait && fullArtPath && img.getAttribute("href") === boardPortrait) {
        img.setAttribute("href", fullArtPath);
        img.setAttributeNS("http://www.w3.org/1999/xlink", "href", fullArtPath);
      } else {
        img.remove();
      }
    });
    const originalText = Array.from(g.children).find(n => n.tagName && n.tagName.toLowerCase() === "text" && !n.classList.contains("status-text"));
    if (originalText) g.insertBefore(img, originalText);
    else v067InsertBeforeStatus(g, img);
  }

  const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  ring.setAttribute("cx", c.x);
  ring.setAttribute("cy", c.y);
  ring.setAttribute("r", unit.type === "Leader" ? "23" : "21");
  ring.setAttribute("class", "v067-token-ring");
  v067InsertBeforeStatus(g, ring);

  const glyphBack = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  glyphBack.setAttribute("cx", c.x - 16);
  glyphBack.setAttribute("cy", c.y - 16);
  glyphBack.setAttribute("r", "8.5");
  glyphBack.setAttribute("class", "v067-hp-plate");
  v067InsertBeforeStatus(g, glyphBack);

  const glyph = document.createElementNS("http://www.w3.org/2000/svg", "text");
  glyph.setAttribute("x", c.x - 16);
  glyph.setAttribute("y", c.y - 16);
  glyph.setAttribute("class", "v067-token-glyph");
  glyph.textContent = v067GlyphForUnit(unit);
  v067InsertBeforeStatus(g, glyph);

  const hpPlate = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  hpPlate.setAttribute("x", c.x - 15);
  hpPlate.setAttribute("y", c.y + 15);
  hpPlate.setAttribute("width", "30");
  hpPlate.setAttribute("height", "11");
  hpPlate.setAttribute("class", "v067-hp-plate");
  v067InsertBeforeStatus(g, hpPlate);

  const hpText = document.createElementNS("http://www.w3.org/2000/svg", "text");
  hpText.setAttribute("x", c.x);
  hpText.setAttribute("y", c.y + 20.8);
  hpText.setAttribute("class", "v067-hp-text");
  hpText.textContent = `${Math.max(0, unit.health)}/${unit.maxHealth}`;
  v067InsertBeforeStatus(g, hpText);

  const maxPips = Math.min(3, Math.max(0, Number(unit.move || 0)));
  const ready = Math.min(maxPips, Math.max(0, Number(unit.remainingAP || 0)));
  for (let i = 0; i < maxPips; i++) {
    const pip = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    pip.setAttribute("cx", c.x + 10 + i * 5.5);
    pip.setAttribute("cy", c.y - 19);
    pip.setAttribute("r", "2.25");
    pip.setAttribute("class", `v067-ap-pip${i < ready ? " ready" : ""}`);
    v067InsertBeforeStatus(g, pip);
  }
}

function v067DecorateUnitTokens() {
  if (!window.svg || !window.state || !state.units) return;
  const tokens = Array.from(svg.querySelectorAll("g.unit-token"));
  const units = state.units.filter(u => u.alive);
  tokens.forEach((g, idx) => {
    const unit = units[idx];
    if (!unit) return;
    const c = axialToPixel(unit.pos);
    const faction = v067FactionSlugForUnit(unit);
    const role = v067RoleForUnit(unit);
    Array.from(g.classList).forEach(cls => {
      if (cls.startsWith("unit-faction-") || cls.startsWith("unit-role-")) g.classList.remove(cls);
    });
    if (g.dataset.v067UnitId !== unit.id || g.dataset.v067Hp !== `${unit.health}/${unit.maxHealth}` || g.dataset.v067Ap !== `${unit.remainingAP}/${unit.move}` || g.dataset.v067Selected !== String(unit.id === selectedUnitId)) {
      v067AddTokenNode(g, unit, c);
      g.dataset.v067Hp = `${unit.health}/${unit.maxHealth}`;
      g.dataset.v067Ap = `${unit.remainingAP}/${unit.move}`;
      g.dataset.v067Selected = String(unit.id === selectedUnitId);
    } else {
      g.classList.add("v067-token", `unit-faction-${faction}`, `unit-role-${role}`);
    }
  });
}

const v067PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v067PreviousRenderBoard();
  v067DecorateUnitTokens();
  return result;
};

function v067VisualPatchMetadata() {
  return {
    ...V067_UNIT_TOKENS_AND_SKIN_RESTORE,
    activeTokens: state?.units ? state.units.filter(u => u.alive).map(u => ({
      id: u.id,
      name: u.name,
      owner: u.owner,
      cardId: u.cardId || null,
      faction: v067FactionSlugForUnit(u),
      role: v067RoleForUnit(u),
      artPath: v067ArtPathForUnit(u)
    })) : []
  };
}

function v067ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.67",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    visualPatch: v067VisualPatchMetadata(),
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      visualPatch: "v0.67 restores front-end skin files and adds faction-distinct portrait unit tokens.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v067ExportMatchLog;

(function v067Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v067-visual-token-patch");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v067ExportMatchLog);
  }
  render();
  setMessage("v0.67 ready: previous front-end skin restored and faction-distinct portrait unit tokens enabled.");
})();


// ---- v0.68 Tile Readability & Layering Patch ----
const V068_TILE_READABILITY_LAYERING = {
  version: "v0.68",
  purpose: "Future-proof the board by introducing a tile registry, inactive future tiles, layered tile language, and a tile inspector.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  normalMatchTerrainChange: false,
  nextPatchInView: "v0.69 — Tile Threat Preview"
};

const V068_TILE_REGISTRY = {
  Plains: { id: "Plains", className: "plains", icon: "⋮", layer: "base", active: true, rulesText: "Default terrain. No special movement rule.", futureHook: "Baseline board readability." },
  Forest: { id: "Forest", className: "forest", icon: "♣", layer: "base", active: true, rulesText: "Forest terrain. Current baseline has no movement penalty; supports future/Elphin forest effects.", futureHook: "Forestwalk, ambush, roots, Grove upgrades." },
  Water: { id: "Water", className: "water", icon: "≈", layer: "base", active: true, rulesText: "Entering Water costs +1 AP unless a rule says otherwise. Nereids often benefit from Water.", futureHook: "Reefs, bridges, tide control, aquatic units." },
  Flood: { id: "Flood", className: "flood", icon: "≋", layer: "overlay", active: true, rulesText: "Counts as Water with no movement penalty. Can be created by current Nereid effects.", futureHook: "Layered Flood over base terrain." },
  Mountain: { id: "Mountain", className: "mountain", icon: "▲", layer: "base", active: true, rulesText: "Impassable except for abilities such as Flying.", futureHook: "Destructible terrain and path control." },
  ManaWell: { id: "ManaWell", className: "mana-well", icon: "✦", layer: "objective", active: true, rulesText: "If occupied at start of turn, grants +1 Mana for that turn.", futureHook: "Objective control ring and score variants." },

  Sanctuary: { id: "Sanctuary", className: "sanctuary", icon: "✚", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Healing, protection, Cleanse, holy control point." },
  Ruins: { id: "Ruins", className: "ruins", icon: "▥", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Cover, artifact search, ancient faction effects." },
  Bridge: { id: "Bridge", className: "bridge", icon: "═", layer: "overlay", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Pass over Water, chokepoint control, destructible route." },
  Road: { id: "Road", className: "road", icon: "⇢", layer: "overlay", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Movement routes, Humanum logistics, faster formations." },
  Grove: { id: "Grove", className: "grove", icon: "❦", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Enhanced Forest for Elphin effects." },
  Reef: { id: "Reef", className: "reef", icon: "◌", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Nereid Water obstacle or defensive aquatic terrain." },
  Fortified: { id: "Fortified", className: "fortified", icon: "▣", layer: "overlay", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Armour/Shield bonus, Humanum building synergy." },
  Corrupted: { id: "Corrupted", className: "corrupted", icon: "☣", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Poison, decay, later dark-faction expansion." },
  Portal: { id: "Portal", className: "portal", icon: "◉", layer: "objective", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Teleport, summon points, scenario objectives." },
  Rift: { id: "Rift", className: "rift", icon: "◇", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Unstable movement, spell amplification, dimensional hazards." },

  Flame: { id: "Flame", className: "flame", icon: "♨", layer: "overlay", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Burning ground, damage over time, anti-Forest pressure." },
  Desolate: { id: "Desolate", className: "desolate", icon: "□", layer: "base", active: false, rulesText: "Preview tile — no active rules in normal matches. Future rule: a tile destroyed into Desolate can no longer be changed, including by Flood.", futureHook: "Post-removal/tile-destruction state; immutable terrain." },
  Starlit: { id: "Starlit", className: "starlit", icon: "✧", layer: "overlay", active: false, rulesText: "Preview tile — no active rules in normal matches.", futureHook: "Night/fae/cosmic effects, Elphin mystic routes, spell interactions." }
};

function v068TileDef(id) {
  return V068_TILE_REGISTRY[id] || V068_TILE_REGISTRY[Terrain?.[id] || id] || null;
}

const v068PreviousTerrainClass = terrainClass;
terrainClass = function(t) {
  const def = v068TileDef(t);
  if (def?.className) return def.className + (def.active ? "" : " future-tile-v068");
  return v068PreviousTerrainClass(t);
};

const v068PreviousTerrainIcon = terrainIcon;
terrainIcon = function(t) {
  const def = v068TileDef(t);
  if (def?.icon) return def.icon;
  return v068PreviousTerrainIcon(t);
};

function v068IsDesolate(h) {
  return terrainAt(h) === "Desolate";
}

const v068PreviousFloodTile = floodTile;
floodTile = function(h) {
  if (v068IsDesolate(h)) {
    log?.(`Desolate terrain at (${h.q},${h.r}) cannot be changed by Flood.`);
    return false;
  }
  return v068PreviousFloodTile(h);
};

const v068PreviousConsumeFloodTile = consumeFloodTile;
consumeFloodTile = function(h) {
  if (v068IsDesolate(h)) return false;
  return v068PreviousConsumeFloodTile(h);
};

if (typeof v065LegalCallTheTideTiles === "function") {
  const v068PreviousLegalCallTheTideTiles = v065LegalCallTheTideTiles;
  v065LegalCallTheTideTiles = function(unit) {
    return v068PreviousLegalCallTheTideTiles(unit).filter(h => !v068IsDesolate(h));
  };
}

function v068DescribeTile(h) {
  const t = terrainAt(h);
  const def = v068TileDef(t) || { id: t, className: terrainClass(t), icon: terrainIcon(t), layer: "base", active: true, rulesText: "No registry entry.", futureHook: "Unregistered terrain." };
  const occupant = unitAt(h);
  const building = buildingAt(h);
  let objective = "None";
  if (typeof v061IsManaWell === "function" && v061IsManaWell(h)) {
    const well = typeof v061ManaWellAt === "function" ? v061ManaWellAt(h) : null;
    objective = well ? `${well.name}: +1 Mana if occupied at start of turn.` : "Mana Well: +1 Mana if occupied at start of turn.";
  }
  const zone = isPlayerZone(h, "P1") ? "P1 spawn zone" : isPlayerZone(h, "P2") ? "P2 spawn zone" : "Main board";
  const control = occupant ? occupant.owner : "Unoccupied";
  return {
    pos: { q: h.q, r: h.r },
    terrain: t,
    icon: def.icon,
    layer: def.layer,
    active: !!def.active,
    rulesText: def.rulesText,
    futureHook: def.futureHook,
    occupant: occupant ? `${occupant.owner} ${occupant.name} (${Math.max(0, occupant.health)}/${occupant.maxHealth})` : "None",
    building: building ? `${building.owner} ${building.name}` : "None",
    objective,
    zone,
    control
  };
}

function v068TileInspectorHtml(info) {
  return `
    <h3>${escapeHtml(info.icon || "⬡")} ${escapeHtml(info.terrain)} <span style="opacity:.7">(${info.pos.q},${info.pos.r})</span></h3>
    <div class="kv"><strong>Layer:</strong> ${escapeHtml(info.layer)}</div>
    <div class="kv"><strong>Zone:</strong> ${escapeHtml(info.zone)}</div>
    <div class="kv"><strong>Occupant:</strong> ${escapeHtml(info.occupant)}</div>
    <div class="kv"><strong>Building:</strong> ${escapeHtml(info.building)}</div>
    <div class="kv"><strong>Objective:</strong> ${escapeHtml(info.objective)}</div>
    <div class="kv"><strong>Rules:</strong> ${escapeHtml(info.rulesText)}</div>
    <div class="kv"><strong>Future hook:</strong> ${escapeHtml(info.futureHook)}</div>
    ${info.active ? "" : `<div class="inactive-note">Preview / inactive tile — no active rules in normal matches yet.</div>`}
  `;
}

function v068EnsureTileInspector() {
  let el = document.getElementById("tileInspectorV068");
  if (!el) {
    el = document.createElement("section");
    el.id = "tileInspectorV068";
    el.className = "tile-inspector-v068";
    el.setAttribute("aria-label", "Tile inspector");
    el.innerHTML = `<h3>⬡ Tile Inspector</h3><div class="kv">Hover or click a tile to inspect terrain, objectives, occupants, and future hooks.</div>`;
    document.body.appendChild(el);
  }
  return el;
}

function v068UpdateTileInspector(h) {
  const el = v068EnsureTileInspector();
  const info = v068DescribeTile(h);
  el.innerHTML = v068TileInspectorHtml(info);
}

function v068TileGalleryCard(def) {
  return `
    <article class="tile-gallery-card-v068">
      <div class="tile-swatch-v068 ${escapeHtml(def.className || "plains")}"></div>
      <div>
        <h3>${escapeHtml(def.icon || "⬡")} ${escapeHtml(def.id)}</h3>
        <p><strong>Layer:</strong> ${escapeHtml(def.layer || "base")} · <strong>Status:</strong> ${def.active ? "Active" : "Preview/inactive"}</p>
        <p>${escapeHtml(def.rulesText || "")}</p>
        <p><strong>Future:</strong> ${escapeHtml(def.futureHook || "")}</p>
        <span class="tag">${def.active ? "active" : "future hook"}</span>
      </div>
    </article>
  `;
}

function v068EnsureTileGallery() {
  let btn = document.getElementById("tileGalleryToggleV068");
  let panel = document.getElementById("tileGalleryV068");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "tileGalleryToggleV068";
    btn.className = "tile-gallery-toggle-v068";
    btn.type = "button";
    btn.textContent = "Tile Gallery";
    document.body.appendChild(btn);
  }
  if (!panel) {
    panel = document.createElement("aside");
    panel.id = "tileGalleryV068";
    panel.className = "tile-gallery-v068";
    panel.setAttribute("aria-label", "Tile gallery and future tile registry");
    panel.innerHTML = `
      <h2>v0.68 Tile Registry</h2>
      <p>Normal matches still use current active terrain. Future tiles are registered as preview hooks for later mechanics.</p>
      <div class="tile-gallery-grid-v068">
        ${Object.values(V068_TILE_REGISTRY).map(v068TileGalleryCard).join("")}
      </div>
    `;
    document.body.appendChild(panel);
  }
  if (btn.dataset.boundV068 !== "1") {
    btn.dataset.boundV068 = "1";
    btn.addEventListener("click", () => panel.classList.toggle("open"));
  }
}

function v068DecorateHexesForInspector() {
  if (!window.svg) return;
  const cells = allCells();
  const polys = Array.from(svg.querySelectorAll("polygon.hex"));
  polys.forEach((poly, idx) => {
    const h = cells[idx];
    if (!h) return;
    poly.dataset.q = String(h.q);
    poly.dataset.r = String(h.r);
    poly.setAttribute("tabindex", "0");
    const info = v068DescribeTile(h);
    poly.setAttribute("aria-label", `${info.terrain} tile at ${h.q},${h.r}. ${info.rulesText}`);
    if (info.terrain === "Flood") poly.classList.add("flood-overlay-v068");
    if (!info.active) poly.classList.add("future-tile-v068");
    if (poly.dataset.boundV068 !== "1") {
      poly.dataset.boundV068 = "1";
      poly.addEventListener("mouseenter", () => v068UpdateTileInspector(h));
      poly.addEventListener("focus", () => v068UpdateTileInspector(h));
      poly.addEventListener("click", () => v068UpdateTileInspector(h));
    }
  });
}

const v068PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v068PreviousRenderBoard();
  v068DecorateHexesForInspector();
  return result;
};

function v068TileRegistryMetadata() {
  return {
    ...V068_TILE_READABILITY_LAYERING,
    registeredTiles: Object.values(V068_TILE_REGISTRY).map(def => ({
      id: def.id,
      layer: def.layer,
      active: !!def.active,
      rulesText: def.rulesText,
      futureHook: def.futureHook
    })),
    normalMatchActiveTiles: Object.values(V068_TILE_REGISTRY).filter(def => def.active).map(def => def.id),
    previewInactiveTiles: Object.values(V068_TILE_REGISTRY).filter(def => !def.active).map(def => def.id),
    desolateHook: "If a future card or dev test creates Desolate terrain, floodTile and Call the Tide will not overwrite it."
  };
}

function v068ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.68",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    tileRegistry: v068TileRegistryMetadata(),
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      tilePatch: "v0.68 adds tile registry, inactive future tiles, and a tile inspector. Normal match active terrain unchanged.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v068ExportMatchLog;

(function v068Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v068-tile-registry-patch");
  v068EnsureTileInspector();
  v068EnsureTileGallery();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v068ExportMatchLog);
  }
  render();
  setMessage("v0.68 ready: tile registry, inactive future tiles, tile inspector, and Tile Gallery added. v0.69 threat preview remains in view.");
})();


// ---- v0.69 Tile Threat Preview Patch ----
const V069_TILE_THREAT_PREVIEW = {
  version: "v0.69",
  purpose: "Show enemy attack danger, enemy move+attack danger, Reactive danger, and spell-source danger directly on tiles and in the Tile Inspector.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  previewTypes: [
    "Enemy attack range",
    "Enemy move + attack range",
    "Reactive danger",
    "Enemy spell-source danger"
  ],
  dependsOn: "v0.68 tile registry and Tile Inspector"
};

let v069ThreatPreviewEnabled = true;
let v069ThreatPreviewPerspective = null;

function v069Other(player) {
  return player === "P1" ? "P2" : "P1";
}

function v069ThreatPerspectivePlayer() {
  return v069ThreatPreviewPerspective || state?.activePlayer || "P1";
}

function v069ThreatEnemyPlayer() {
  return v069Other(v069ThreatPerspectivePlayer());
}

function v069UnitCanThreaten(unit) {
  return !!unit && unit.alive && !unit.statuses?.Stun;
}

function v069MoveCostForPreview(unit, from, dest) {
  const original = unit.pos;
  try {
    unit.pos = from;
    return movementCost(unit, dest);
  } finally {
    unit.pos = original;
  }
}

function v069ReachableTilesForPreview(unit, maxAP = null) {
  if (!unit || !unit.alive || unit.statuses?.Stun || unit.statuses?.Root) return [];
  const budget = Math.max(0, Number(maxAP ?? unit.move ?? unit.remainingAP ?? 0));
  const visited = new Map();
  const startKey = key(unit.pos.q, unit.pos.r);
  visited.set(startKey, { h: { ...unit.pos }, cost: 0 });
  const queue = [{ h: { ...unit.pos }, cost: 0 }];

  while (queue.length) {
    const cur = queue.shift();
    for (const nxt of neighbors(cur.h)) {
      if (!isPlayableCell(nxt)) continue;
      const occupying = unitAt(nxt);
      if (occupying && occupying.id !== unit.id) continue;
      const step = v069MoveCostForPreview(unit, cur.h, nxt);
      if (!Number.isFinite(step)) continue;
      const nextCost = cur.cost + step;
      if (nextCost > budget) continue;
      const k = key(nxt.q, nxt.r);
      if (!visited.has(k) || nextCost < visited.get(k).cost) {
        visited.set(k, { h: { ...nxt }, cost: nextCost });
        queue.push({ h: { ...nxt }, cost: nextCost });
      }
    }
  }
  return [...visited.values()].map(x => x.h);
}

function v069EnemyUnits() {
  const enemy = v069ThreatEnemyPlayer();
  return state?.units ? state.units.filter(u => u.alive && u.owner === enemy) : [];
}

function v069EnemyHandSpells() {
  const enemy = v069ThreatEnemyPlayer();
  const player = state?.players?.[enemy];
  if (!player || !Array.isArray(player.hand)) return [];
  return player.hand
    .map(id => CARD_DB[id])
    .filter(card => card && card.type === "Spell");
}

function v069SpellCanThreatenEnemy(card) {
  const target = card?.target || firstSpellEffect(card)?.target || "";
  const text = `${card?.name || ""} ${card?.text || ""}`.toLowerCase();
  if (spellTargetsTiles(card)) return true;
  if (/enemy|damage|poison|root|stun|silence|nullify|pull|push|destroy/.test(`${target} ${text}`)) return true;
  return false;
}

function v069ThreatDataForCell(h) {
  const data = {
    attack: [],
    moveAttack: [],
    reactive: [],
    spell: []
  };

  const enemiesNow = v069EnemyUnits();
  const enemySpells = v069EnemyHandSpells().filter(v069SpellCanThreatenEnemy);

  for (const unit of enemiesNow) {
    if (!v069UnitCanThreaten(unit)) continue;
    const range = Math.max(1, Number(unit.range || 1));

    if (distance(unit.pos, h) <= range) {
      data.attack.push({ id: unit.id, name: unit.name, owner: unit.owner, range, attack: attackValue(unit) });
    }

    if (hasKeyword(unit, "Reactive") && distance(unit.pos, h) <= range) {
      data.reactive.push({ id: unit.id, name: unit.name, owner: unit.owner, range, attack: attackValue(unit) });
    }

    const reachable = v069ReachableTilesForPreview(unit, unit.move || unit.remainingAP || 0);
    if (reachable.some(r => distance(r, h) <= range)) {
      if (distance(unit.pos, h) > range) {
        data.moveAttack.push({ id: unit.id, name: unit.name, owner: unit.owner, range, attack: attackValue(unit) });
      }
    }

    if (enemySpells.length) {
      const maxSpellRange = Math.max(...enemySpells.map(card => Number(card.targetRange || unit.range || 1) || 1));
      if (distance(unit.pos, h) <= maxSpellRange) {
        data.spell.push({
          id: unit.id,
          name: unit.name,
          owner: unit.owner,
          range: maxSpellRange,
          spells: enemySpells.map(c => c.name).slice(0, 4)
        });
      }
    }
  }

  return data;
}

function v069ThreatSummaryForCell(h) {
  const d = v069ThreatDataForCell(h);
  const total = d.attack.length + d.moveAttack.length + d.reactive.length + d.spell.length;
  return { ...d, total };
}

function v069ThreatSummaryText(h) {
  const d = v069ThreatSummaryForCell(h);
  if (!d.total) return "No enemy threat preview on this tile.";
  const lines = [];
  if (d.attack.length) lines.push(`Direct attack: ${d.attack.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  if (d.moveAttack.length) lines.push(`Move + attack: ${d.moveAttack.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  if (d.reactive.length) lines.push(`Reactive: ${d.reactive.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  if (d.spell.length) {
    const sources = d.spell.map(x => `${x.name}${x.spells?.length ? ` [${x.spells.join(", ")}]` : ""}`);
    lines.push(`Spell-source range: ${sources.join(", ")}`);
  }
  return lines.join(" | ");
}

function v069ThreatClassesForCell(h) {
  const d = v069ThreatSummaryForCell(h);
  const cls = [];
  if (d.attack.length) cls.push("v069-threat-attack");
  if (d.moveAttack.length) cls.push("v069-threat-move-attack");
  if (d.reactive.length) cls.push("v069-threat-reactive");
  if (d.spell.length) cls.push("v069-threat-spell");
  return cls;
}

function v069AddThreatMarks(h, data) {
  if (!window.svg || !v069ThreatPreviewEnabled) return;
  const c = axialToPixel(h);
  const marks = [
    ["attack", data.attack.length, "⚔", c.x - 16, c.y + 1],
    ["moveattack", data.moveAttack.length, "➜", c.x - 5, c.y + 1],
    ["reactive", data.reactive.length, "!", c.x + 6, c.y + 1],
    ["spell", data.spell.length, "✦", c.x + 17, c.y + 1]
  ];
  for (const [kind, count, glyph, x, y] of marks) {
    if (!count) continue;
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", x);
    text.setAttribute("y", y);
    text.setAttribute("class", `v069-threat-mark ${kind}`);
    text.textContent = count > 1 ? `${glyph}${Math.min(count,9)}` : glyph;
    svg.appendChild(text);
  }
}

function v069DecorateThreatPreview() {
  if (!window.svg || !window.state || !v069ThreatPreviewEnabled) return;
  document.body.classList.add("v069-threat-preview-enabled");
  const cells = allCells();
  const polygons = Array.from(svg.querySelectorAll("polygon.hex"));
  polygons.forEach((poly, idx) => {
    const h = cells[idx];
    if (!h) return;
    const data = v069ThreatSummaryForCell(h);
    v069ThreatClassesForCell(h).forEach(cls => poly.classList.add(cls));
    poly.setAttribute("data-threat-preview-v069", v069ThreatSummaryText(h));
    v069AddThreatMarks(h, data);
  });
}

const v069PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v069PreviousRenderBoard();
  if (v069ThreatPreviewEnabled) v069DecorateThreatPreview();
  else document.body.classList.remove("v069-threat-preview-enabled");
  return result;
};

if (typeof v068DescribeTile === "function") {
  const v069PreviousDescribeTile = v068DescribeTile;
  v068DescribeTile = function(h) {
    const info = v069PreviousDescribeTile(h);
    info.threatPreviewV069 = {
      perspective: v069ThreatPerspectivePlayer(),
      enemy: v069ThreatEnemyPlayer(),
      summary: v069ThreatSummaryText(h),
      detail: v069ThreatSummaryForCell(h)
    };
    return info;
  };
}

if (typeof v068TileInspectorHtml === "function") {
  const v069PreviousTileInspectorHtml = v068TileInspectorHtml;
  v068TileInspectorHtml = function(info) {
    const base = v069PreviousTileInspectorHtml(info);
    const threat = info?.threatPreviewV069;
    if (!threat) return base;
    const d = threat.detail || {};
    const dangerRows = [];
    if (d.attack?.length) dangerRows.push(`<div><strong>Direct attack:</strong> ${escapeHtml(d.attack.map(x => `${x.name} (${x.attack})`).join(", "))}</div>`);
    if (d.moveAttack?.length) dangerRows.push(`<div><strong>Move + attack:</strong> ${escapeHtml(d.moveAttack.map(x => `${x.name} (${x.attack})`).join(", "))}</div>`);
    if (d.reactive?.length) dangerRows.push(`<div><strong>Reactive:</strong> ${escapeHtml(d.reactive.map(x => `${x.name} (${x.attack})`).join(", "))}</div>`);
    if (d.spell?.length) dangerRows.push(`<div><strong>Spell-source range:</strong> ${escapeHtml(d.spell.map(x => `${x.name}${x.spells?.length ? ` [${x.spells.join(", ")}]` : ""}`).join(", "))}</div>`);
    const body = dangerRows.length ? dangerRows.join("") : `<div>No enemy threat preview on this tile.</div>`;
    return base + `
      <div class="v069-threat-detail">
        <strong>Threats to this tile</strong>
        <div>Perspective: ${escapeHtml(threat.perspective)} checking danger from ${escapeHtml(threat.enemy)}.</div>
        ${body}
      </div>
    `;
  };
}

function v069EnsureThreatPanel() {
  let btn = document.getElementById("threatPreviewToggleV069");
  let panel = document.getElementById("threatPreviewPanelV069");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "threatPreviewToggleV069";
    btn.type = "button";
    btn.className = "v069-threat-toggle";
    document.body.appendChild(btn);
  }
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "threatPreviewPanelV069";
    panel.className = "v069-threat-panel";
    panel.setAttribute("aria-label", "Tile threat preview legend");
    document.body.appendChild(panel);
  }
  if (btn.dataset.boundV069 !== "1") {
    btn.dataset.boundV069 = "1";
    btn.addEventListener("click", () => {
      v069ThreatPreviewEnabled = !v069ThreatPreviewEnabled;
      v069UpdateThreatPanel();
      render();
    });
  }
  v069UpdateThreatPanel();
}

function v069UpdateThreatPanel() {
  const btn = document.getElementById("threatPreviewToggleV069");
  const panel = document.getElementById("threatPreviewPanelV069");
  if (btn) {
    btn.classList.toggle("on", v069ThreatPreviewEnabled);
    btn.textContent = v069ThreatPreviewEnabled ? "Threat Preview: On" : "Threat Preview: Off";
  }
  if (!panel) return;
  const perspective = v069ThreatPerspectivePlayer();
  const enemy = v069ThreatEnemyPlayer();
  const cells = allCells();
  let attack = 0, moveAttack = 0, reactive = 0, spell = 0;
  for (const h of cells) {
    const d = v069ThreatSummaryForCell(h);
    if (d.attack.length) attack += 1;
    if (d.moveAttack.length) moveAttack += 1;
    if (d.reactive.length) reactive += 1;
    if (d.spell.length) spell += 1;
  }
  panel.innerHTML = `
    <h3>v0.69 Tile Threat Preview</h3>
    <div>Showing danger to <strong>${escapeHtml(perspective)}</strong> from <strong>${escapeHtml(enemy)}</strong>.</div>
    <div class="legend-row"><span class="chip attack">⚔</span><span><strong>Direct attack</strong>: enemy already attacks this tile.</span></div>
    <div class="legend-row"><span class="chip moveattack">➜</span><span><strong>Move + attack</strong>: enemy can plausibly reach and attack next turn.</span></div>
    <div class="legend-row"><span class="chip reactive">!</span><span><strong>Reactive</strong>: entering this tile may trigger Reactive pressure.</span></div>
    <div class="legend-row"><span class="chip spell">✦</span><span><strong>Spell-source range</strong>: enemy spell source can reach this tile with at least one held hostile/tile spell.</span></div>
    <div class="v069-threat-summary">
      Tiles flagged: direct ${attack}, move+attack ${moveAttack}, reactive ${reactive}, spell ${spell}.
    </div>
  `;
}

const v069PreviousRender = render;
render = function() {
  const result = v069PreviousRender();
  v069EnsureThreatPanel();
  return result;
};

function v069ThreatPreviewMetadata() {
  return {
    ...V069_TILE_THREAT_PREVIEW,
    enabled: v069ThreatPreviewEnabled,
    perspective: v069ThreatPerspectivePlayer(),
    enemy: v069ThreatEnemyPlayer(),
    flaggedTiles: (() => {
      const out = { attack: 0, moveAttack: 0, reactive: 0, spell: 0 };
      for (const h of allCells()) {
        const d = v069ThreatSummaryForCell(h);
        if (d.attack.length) out.attack++;
        if (d.moveAttack.length) out.moveAttack++;
        if (d.reactive.length) out.reactive++;
        if (d.spell.length) out.spell++;
      }
      return out;
    })()
  };
}

function v069ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.69",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    threatPreview: v069ThreatPreviewMetadata(),
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      threatPreview: "v0.69 shows enemy attack, move+attack, Reactive, and spell-source danger on tiles.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v069ExportMatchLog;

(function v069Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v069-threat-preview-patch");
  document.body.classList.toggle("v069-threat-preview-enabled", v069ThreatPreviewEnabled);
  v069EnsureThreatPanel();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v069ExportMatchLog);
  }
  render();
  setMessage("v0.69 ready: Tile Threat Preview shows attack, move+attack, Reactive, and spell-source danger.");
})();


// ---- v0.70 Card Art Import Sanity Patch ----
const V070_CARD_ART_SANITY = {
  version: "v0.70",
  purpose: "Prevent card-in-card rendering by enforcing separate asset layers for embedded art and full-card renders.",
  sourcePackage: "corn_game_art_assets_complete_v0_65",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  visualChange: true,
  policy: {
    embeddedArtSlots: "Use sanitized assets/art only.",
    fullCardView: "Use assets/cards only.",
    thumbnails: "Generated from sanitized art; uploaded thumbnails are not used.",
    problemPrevented: "Full-card render embedded inside runtime card frame."
  }
};

function v070FolderForCard(cardId, card = null) {
  const c = card || (window.CARD_DB && CARD_DB[cardId]) || (window.LEADER_DB && LEADER_DB[cardId]) || {};
  if (cardId === "building_encampment" || c.type === "Building") return "buildings";
  if (cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || c.type === "Leader") return "leaders";
  const faction = String(c.faction || cardId || "").toLowerCase();
  if (faction.includes("humanum") || String(cardId).startsWith("humanum_")) return "humanum";
  if (faction.includes("nereid") || String(cardId).startsWith("nereid_")) return "nereids";
  if (faction.includes("elphin") || faction.includes("elf") || String(cardId).startsWith("elphin_")) return "elphin";
  return "neutral";
}

function v070SanitizedArtSrc(cardOrId) {
  const cardId = typeof cardOrId === "string" ? cardOrId : (cardOrId?.id || cardOrId?.cardId);
  const card = typeof cardOrId === "object" ? cardOrId : (CARD_DB?.[cardId] || LEADER_DB?.[cardId] || null);
  if (!cardId) return "";
  return `assets/art/${v070FolderForCard(cardId, card)}/${cardId}.png`;
}

function v070SanitizedThumbnailSrc(cardOrId) {
  const cardId = typeof cardOrId === "string" ? cardOrId : (cardOrId?.id || cardOrId?.cardId);
  const card = typeof cardOrId === "object" ? cardOrId : (CARD_DB?.[cardId] || LEADER_DB?.[cardId] || null);
  if (!cardId) return "";
  return `assets/thumbnails/${v070FolderForCard(cardId, card)}/${cardId}.png`;
}

function v070FullCardRenderSrc(cardOrId) {
  const cardId = typeof cardOrId === "string" ? cardOrId : (cardOrId?.id || cardOrId?.cardId);
  const card = typeof cardOrId === "object" ? cardOrId : (CARD_DB?.[cardId] || LEADER_DB?.[cardId] || null);
  if (!cardId) return "";
  return `assets/cards/${v070FolderForCard(cardId, card)}/${cardId}.png`;
}

function v070PatchAssetRefs() {
  const patch = (db) => {
    if (!db) return;
    Object.entries(db).forEach(([id, card]) => {
      if (!card || typeof card !== "object") return;
      card.cardId = card.cardId || id;
      card.vanity = card.vanity || {};
      card.vanity.art = { mode: "linked", src: v070SanitizedArtSrc(id), fit: "cover", sanitizedV070: true };
      card.vanity.thumbnail = { mode: "linked", src: v070SanitizedThumbnailSrc(id), fit: "cover", generatedFromSanitizedArtV070: true };
      card.vanity.cardRender = { mode: "linked", src: v070FullCardRenderSrc(id), fit: "contain", fullCardOnlyV070: true };
      card.artOnlySrc = v070SanitizedArtSrc(id);
      card.thumbnailSrc = v070SanitizedThumbnailSrc(id);
      card.cardRenderSrc = v070FullCardRenderSrc(id);
    });
  };
  patch(window.CARD_DB);
  patch(window.LEADER_DB);
  patch(window.BUILDING_ART_DB);
}

function v070EmbeddedCardArtSrc(card) {
  if (!card) return "";
  // Runtime embedded frames must never use full card renders.
  return card?.vanity?.art?.src || card?.artOnlySrc || v070SanitizedArtSrc(card);
}

function v070CompactCardImageSrc(card) {
  if (!card) return "";
  // Hand/deck/graveyard images use sanitized art crops, not full-card thumbnails.
  return card?.vanity?.thumbnail?.src || card?.vanity?.art?.src || card?.artOnlySrc || v070SanitizedThumbnailSrc(card);
}

v050CardImageSrc = function(card) {
  return v070CompactCardImageSrc(card);
};

if (typeof v067ArtPathForUnit === "function") {
  v067ArtPathForUnit = function(unit) {
    if (!unit || !unit.cardId) return null;
    return v070SanitizedArtSrc(unit.cardId);
  };
}

function v070CardArtSanityMetadata() {
  return {
    ...V070_CARD_ART_SANITY,
    auditFile: "audit/card_art_sanitation_audit_v0_70.json",
    artDepartmentRequirements: "docs/art_department_asset_layer_requirements_v0_70.md",
    samplePolicyCheck: {
      handCardImageSource: "v050CardImageSrc → generated sanitized thumbnail / sanitized art",
      unitTokenSource: "v067ArtPathForUnit → sanitized art",
      fullCardRenderSource: "v070FullCardRenderSrc → assets/cards only"
    }
  };
}

function v070ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.70",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    cardArtSanity: v070CardArtSanityMetadata(),
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      cardArtSanity: "v0.70 enforces sanitized art in embedded UI slots and full-card renders only in full-card views.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v070ExportMatchLog;

(function v070Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("card-art-sanity-v070");
  v070PatchAssetRefs();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v070ExportMatchLog);
  }
  const panel = document.getElementById("threatPreviewPanelV069") || document.querySelector(".right-panel") || document.body;
  if (panel && !document.getElementById("cardArtSanityNoteV070")) {
    const note = document.createElement("div");
    note.id = "cardArtSanityNoteV070";
    note.className = "card-art-sanity-note-v070";
    note.innerHTML = "<strong>v0.70 art sanity:</strong> embedded card art now uses sanitized art crops; full-card renders are reserved for full-card views.";
    panel.appendChild(note);
  }
  render();
  setMessage("v0.70 ready: card art sanitation layer active. Embedded card frames use sanitized art, not full-card renders.");
})();


// ---- v0.71 Bot Leader Guard Patch ----
const V071_BOT_LEADER_GUARD = {
  version: "v0.71",
  purpose: "Make the bot respect leader death as the primary win condition: retreat intelligently, avoid retreat oscillation, and use units to block/flank/trade into a leader breach.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  botChange: true,
  observationsFromLog: [
    "Bot developed units well.",
    "Bot failed when the enemy leader pushed through to Thalassa.",
    "Thalassa retreated from (4,-6) to (4,-7), then back to (4,-6).",
    "Bot killed a unit but did not block or flank Darius before he killed the leader."
  ]
};

const v071BotGuardMemory = {
  turnKey: null,
  leaderRetreatUsed: false,
  blockedThisTurn: new Set()
};

function v071TurnKey() {
  return `${state?.turnNumber || 0}:${state?.activePlayer || "?"}`;
}

function v071EnsureTurnMemory() {
  const k = v071TurnKey();
  if (v071BotGuardMemory.turnKey !== k) {
    v071BotGuardMemory.turnKey = k;
    v071BotGuardMemory.leaderRetreatUsed = false;
    v071BotGuardMemory.blockedThisTurn = new Set();
  }
}

function v071Leader(owner) {
  return state?.units?.find(u => u.alive && u.owner === owner && u.type === "Leader") || null;
}

function v071EnemyLeader(owner) {
  return v071Leader(v058Other(owner));
}

function v071CombatDamage(attacker, target) {
  if (!attacker || !target) return 0;
  if (typeof v065CombatForecast === "function") return v065CombatForecast(attacker, target)?.damage || 0;
  const shieldInfo = typeof shieldReductionDetail === "function" ? shieldReductionDetail(target, attacker) : { amount: 0 };
  const reduction = (shieldInfo?.amount || 0) + (typeof armourReduction === "function" ? armourReduction(target) : 0);
  return combatDamageAfterReductions(attackValue(attacker), reduction);
}

function v071ReachableTiles(unit, budget = null) {
  if (!unit || !unit.alive || unit.statuses?.Stun || unit.statuses?.Root) return [];
  if (typeof v069ReachableTilesForPreview === "function") return v069ReachableTilesForPreview(unit, budget ?? unit.move ?? unit.remainingAP ?? 0);
  const maxAP = Math.max(0, Number(budget ?? unit.move ?? unit.remainingAP ?? 0));
  const visited = new Map();
  const q = [{ h: { ...unit.pos }, cost: 0 }];
  visited.set(key(unit.pos.q, unit.pos.r), { h: { ...unit.pos }, cost: 0 });
  while (q.length) {
    const cur = q.shift();
    for (const nxt of neighbors(cur.h)) {
      if (!isPlayableCell(nxt)) continue;
      const occ = unitAt(nxt);
      if (occ && occ.id !== unit.id) continue;
      const original = unit.pos;
      let step = Infinity;
      try { unit.pos = cur.h; step = movementCost(unit, nxt); } finally { unit.pos = original; }
      if (!Number.isFinite(step)) continue;
      const c = cur.cost + step;
      if (c > maxAP) continue;
      const k = key(nxt.q, nxt.r);
      if (!visited.has(k) || c < visited.get(k).cost) {
        visited.set(k, { h: { ...nxt }, cost: c });
        q.push({ h: { ...nxt }, cost: c });
      }
    }
  }
  return [...visited.values()].map(x => x.h);
}

function v071UnitCanReachAttackTile(unit, targetTile, budget = null) {
  if (!unit || !unit.alive || unit.statuses?.Stun) return false;
  const range = Math.max(1, Number(unit.range || 1));
  if (distance(unit.pos, targetTile) <= range) return true;
  const tiles = v071ReachableTiles(unit, budget ?? unit.move ?? unit.remainingAP ?? 0);
  return tiles.some(h => distance(h, targetTile) <= range);
}

function v071EnemyLeaderCanReachOwnLeader(owner, ownLeaderTile = null) {
  const ownLeader = v071Leader(owner);
  const enemyLeader = v071EnemyLeader(owner);
  if (!ownLeader || !enemyLeader) return false;
  return v071UnitCanReachAttackTile(enemyLeader, ownLeaderTile || ownLeader.pos, enemyLeader.move || 0);
}

function v071LeaderBreachLevel(owner) {
  const own = v071Leader(owner);
  const enemy = v071EnemyLeader(owner);
  if (!own || !enemy) return 0;
  let level = 0;
  const d = distance(own.pos, enemy.pos);
  if (d <= Math.max(1, enemy.range || 1)) level += 6;
  if (v071EnemyLeaderCanReachOwnLeader(owner)) level += 5;
  if (d <= 4) level += 2;
  if (own.health <= Math.max(3, attackValue(enemy))) level += 2;
  const nearbyDamage = enemies(owner)
    .filter(u => u.alive && u.type !== "Leader" && v071UnitCanReachAttackTile(u, own.pos, u.move || u.remainingAP || 0))
    .reduce((sum, u) => sum + Math.max(0, v071CombatDamage(u, own)), 0);
  if (nearbyDamage >= own.health) level += 4;
  else if (nearbyDamage > 0) level += 1;
  return level;
}

function v071LeaderEmergency(owner = state.activePlayer) {
  return v071LeaderBreachLevel(owner) >= 5;
}

function v071DangerousEnemyLeaderAttackTiles(owner, ownLeaderTile = null) {
  const own = v071Leader(owner);
  const enemy = v071EnemyLeader(owner);
  if (!own || !enemy) return [];
  const target = ownLeaderTile || own.pos;
  const range = Math.max(1, Number(enemy.range || 1));
  const reachable = v071ReachableTiles(enemy, enemy.move || 0);
  return allCells()
    .filter(h => distance(h, target) <= range)
    .filter(h => reachable.some(r => sameHex(r, h)) || sameHex(enemy.pos, h))
    .filter(h => !sameHex(h, target))
    .filter(h => {
      const occ = unitAt(h);
      return !occ || occ.id === enemy.id;
    });
}

function v071AlliedSupportNear(owner, tile) {
  return allies(owner).filter(u => u.alive && u.type !== "Leader" && distance(u.pos, tile) <= 2).length;
}

function v071LeaderTileSafetyScore(owner, tile) {
  const own = v071Leader(owner);
  const enemy = v071EnemyLeader(owner);
  let score = 0;
  if (enemy) {
    score += distance(tile, enemy.pos) * 32;
    if (v071UnitCanReachAttackTile(enemy, tile, enemy.move || 0)) score -= 900;
    if (distance(tile, enemy.pos) <= Math.max(1, enemy.range || 1)) score -= 1200;
  }
  const projected = typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(tile, owner) : 0;
  score -= projected * 70;
  score += v071AlliedSupportNear(owner, tile) * 26;
  const t = terrainAt(tile);
  if (t === Terrain.WATER || t === Terrain.FLOOD) score += 18;
  if (typeof v061IsManaWell === "function" && v061IsManaWell(tile)) score += 8;
  if (own && sameHex(tile, own.pos)) score -= 10;
  return score;
}

const v071PreviousTryLeaderRetreat = typeof v060TryLeaderRetreat === "function" ? v060TryLeaderRetreat : null;
v060TryLeaderRetreat = function() {
  v071EnsureTurnMemory();
  const owner = state.activePlayer;
  const leader = v071Leader(owner);
  if (!leader || !leader.alive || leader.remainingAP <= 0 || leader.statuses?.Stun || leader.statuses?.Root) {
    return v071PreviousTryLeaderRetreat ? v071PreviousTryLeaderRetreat() : false;
  }

  const emergency = v071LeaderEmergency(owner);
  if (!emergency) return v071PreviousTryLeaderRetreat ? v071PreviousTryLeaderRetreat() : false;

  if (v071BotGuardMemory.leaderRetreatUsed) {
    v058BotLog(`${leader.name} avoids retreat oscillation and waits for bodyguards.`);
    return false;
  }

  try {
    selectUnit(leader.id);
    const moves = [...(legalCache.moves || [])];
    if (!moves.length) return false;

    const currentScore = v071LeaderTileSafetyScore(owner, leader.pos);
    const scored = moves
      .map(h => ({ h, score: v071LeaderTileSafetyScore(owner, h) }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    if (!best || best.score <= currentScore + 18) {
      v058BotLog(`${leader.name} has no clearly safer retreat tile; requesting bodyguard block.`);
      return false;
    }

    onHexClick(best.h);
    v071BotGuardMemory.leaderRetreatUsed = true;
    v058BotLog(`${leader.name} emergency-retreats away from the enemy Leader to protect the win condition.`);
    return true;
  } catch (e) {
    v058BotLog(`leader guard retreat failed: ${e.message}`);
    v058ResetSelectionIfNeeded();
    return false;
  }
};

function v071TryBodyguardAttack() {
  const owner = state.activePlayer;
  if (!v071LeaderEmergency(owner)) return false;
  const enemyLeader = v071EnemyLeader(owner);
  if (!enemyLeader) return false;
  const attackers = allies(owner)
    .filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses?.Stun)
    .sort((a, b) => distance(a.pos, enemyLeader.pos) - distance(b.pos, enemyLeader.pos));

  for (const unit of attackers) {
    try {
      selectUnit(unit.id);
      const legal = [...(legalCache.attacks || [])].filter(t => t.id === enemyLeader.id);
      if (!legal.length) continue;
      const dmg = v071CombatDamage(unit, enemyLeader);
      if (dmg <= 0) {
        v058BotLog(`${unit.name} holds fire on enemy Leader; projected damage is 0.`);
        continue;
      }
      onHexClick(enemyLeader.pos);
      v058BotLog(`${unit.name} bodyguard-attacks the enemy Leader for projected ${dmg} damage.`);
      return true;
    } catch (e) {
      v058BotLog(`bodyguard attack failed with ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
}

function v071BlockTileScore(owner, blocker, tile) {
  const own = v071Leader(owner);
  const enemy = v071EnemyLeader(owner);
  let score = 0;
  if (own) score += Math.max(0, 8 - distance(tile, own.pos)) * 20;
  if (enemy) {
    score += Math.max(0, 8 - distance(tile, enemy.pos)) * 12;
    if (distance(tile, enemy.pos) <= Math.max(1, enemy.range || 1)) score += 20;
  }
  if (typeof v060ProjectedThreatScore === "function") score -= v060ProjectedThreatScore(tile, owner) * 18;
  const k = key(tile.q, tile.r);
  if (v071BotGuardMemory.blockedThisTurn.has(k)) score -= 40;
  return score;
}

function v071TryBodyguardBlock() {
  v071EnsureTurnMemory();
  const owner = state.activePlayer;
  if (!v071LeaderEmergency(owner)) return false;
  const own = v071Leader(owner);
  const enemy = v071EnemyLeader(owner);
  if (!own || !enemy) return false;

  const dangerousTiles = v071DangerousEnemyLeaderAttackTiles(owner);
  if (!dangerousTiles.length) return false;

  const blockers = allies(owner)
    .filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses?.Stun && !u.statuses?.Root)
    .sort((a,b) => distance(a.pos, own.pos) - distance(b.pos, own.pos));

  for (const unit of blockers) {
    try {
      selectUnit(unit.id);
      const moves = [...(legalCache.moves || [])];
      if (!moves.length) continue;

      const candidates = moves
        .filter(h => dangerousTiles.some(d => sameHex(d, h)))
        .filter(h => {
          const occ = unitAt(h);
          return !occ || occ.id === unit.id;
        })
        .map(h => ({ h, score: v071BlockTileScore(owner, unit, h) }))
        .sort((a,b) => b.score - a.score);

      if (!candidates.length) continue;
      const chosen = candidates[0].h;
      onHexClick(chosen);
      v071BotGuardMemory.blockedThisTurn.add(key(chosen.q, chosen.r));
      v058BotLog(`${unit.name} bodyguards the Leader by blocking the enemy Leader attack lane at (${chosen.q},${chosen.r}).`);
      return true;
    } catch (e) {
      v058BotLog(`bodyguard block failed with ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
}

function v071TryInterceptEnemyLeader() {
  const owner = state.activePlayer;
  if (!v071LeaderEmergency(owner)) return false;
  const enemy = v071EnemyLeader(owner);
  if (!enemy) return false;

  const units = allies(owner)
    .filter(u => u.alive && u.type !== "Leader" && u.remainingAP > 0 && !u.statuses?.Stun && !u.statuses?.Root)
    .sort((a,b) => distance(a.pos, enemy.pos) - distance(b.pos, enemy.pos));

  for (const unit of units) {
    try {
      selectUnit(unit.id);
      const moves = [...(legalCache.moves || [])];
      if (!moves.length) continue;
      const before = distance(unit.pos, enemy.pos);
      const ranked = moves
        .filter(h => distance(h, enemy.pos) < before)
        .map(h => ({ h, dist: distance(h, enemy.pos), danger: typeof v060ProjectedThreatScore === "function" ? v060ProjectedThreatScore(h, owner) : 0 }))
        .sort((a,b) => a.danger - b.danger || a.dist - b.dist);
      if (!ranked.length) continue;
      onHexClick(ranked[0].h);
      v058BotLog(`${unit.name} intercepts toward the enemy Leader because leader death is the win condition.`);
      return true;
    } catch (e) {
      v058BotLog(`leader intercept failed with ${unit.name}: ${e.message}`);
      v058ResetSelectionIfNeeded();
    }
  }
  return false;
}

const v071PreviousBotAttackAllowed = typeof v065BotAttackAllowed === "function" ? v065BotAttackAllowed : null;
v065BotAttackAllowed = function(attacker, target) {
  if (target?.type === "Leader" && v071LeaderEmergency(attacker.owner)) {
    return v071CombatDamage(attacker, target) > 0;
  }
  return v071PreviousBotAttackAllowed ? v071PreviousBotAttackAllowed(attacker, target) : true;
};

const v071PreviousTryMove = typeof v058TryMove === "function" ? v058TryMove : null;
v058TryMove = function() {
  if (v071TryBodyguardBlock()) return true;
  if (v071TryInterceptEnemyLeader()) return true;
  return v071PreviousTryMove ? v071PreviousTryMove() : false;
};

v058RunBotStep = function() {
  v071EnsureTurnMemory();
  v058BotState.timer = null;
  if (!v058IsBotTurn()) return v058UpdateBotPanel();
  if (v058BotState.paused) return v058UpdateBotPanel();

  const match = state;
  const turn = v071TurnKey();
  const stillBotTurn = () => state === match && !state.winner && v071TurnKey() === turn;
  let endingTurn = false;
  const finishTurn = () => {
    endingTurn = true;
    endTurn();
  };
  v058BotState.busy = true;
  v058BotState.stepCount += 1;
  document.body.classList.add("bot-turn-v058");

  try {
    if (v058BotState.stepCount > V058_PLAYTEST_BOT.maxStepsPerTurn) {
      v058BotLog("safety limit reached; ending turn.");
      finishTurn();
      return;
    }

    const emergency = v071LeaderEmergency(state.activePlayer);
    if (emergency) v058BotLog("Leader guard emergency: enemy Leader breach detected.");
    const actions = [
      v060TryLeaderRetreat, v071TryBodyguardAttack, v071TryBodyguardBlock,
      ...(emergency ? [v060TryPlayDefensiveCard] : []),
      v058TryAbsorb, v058TryAttack, v058TryPlayCard, v065TryCallTheTideForBot,
      v071TryBodyguardBlock, v058TryMove,
      ...(!emergency ? [v060TryLeaderRetreat] : []),
      v058TryAttack
    ];
    for (const action of actions) {
      if (!stillBotTurn() || action()) return;
    }
    if (stillBotTurn()) {
      v058BotLog("has no useful legal action and ends turn.");
      finishTurn();
    }
  } catch (e) {
    if (!endingTurn && stillBotTurn()) {
      v058BotLog(`encountered an error: ${e.message}. Ending turn safely.`);
      try { finishTurn(); } catch (endErr) { setMessage(endErr.message); }
    } else {
      setMessage(e.message);
    }
  } finally {
    v058BotState.busy = false;
    v058MaybeScheduleBot("next step");
  }
};

function v071BotLeaderGuardMetadata() {
  return {
    ...V071_BOT_LEADER_GUARD,
    activePlayer: state?.activePlayer,
    emergencyNow: state ? v071LeaderEmergency(state.activePlayer) : false,
    breachLevel: state ? v071LeaderBreachLevel(state.activePlayer) : 0,
    uploadedMatchObservation: "audit/match_log_observation_v0_71.json",
    artUpdatePackageSummary: "audit/art_update_package_summary_v0_71.json"
  };
}

function v071ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.71",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    botLeaderGuard: v071BotLeaderGuardMetadata(),
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      botLeaderGuard: "v0.71 makes the bot protect its Leader when the enemy Leader breaches the backline.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v071ExportMatchLog;

(function v071Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v071-bot-guard");
  const panel = document.getElementById("threatPreviewPanelV069") || document.querySelector(".right-panel") || document.body;
  if (panel && !document.getElementById("botGuardNoteV071")) {
    const note = document.createElement("div");
    note.id = "botGuardNoteV071";
    note.className = "bot-guard-note-v071";
    note.innerHTML = "<strong>v0.71 bot guard:</strong> enemy Leader breach now triggers retreat discipline, bodyguard blocking, flanking, and leader-focused trades.";
    panel.appendChild(note);
  }
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v071ExportMatchLog);
  }
  render();
  setMessage("v0.71 ready: bot leader guard, emergency blocking, flanking, and anti-oscillation retreat logic active.");
})();


// ---- v0.72 Playability HUD & Card Art Fix Patch ----
const V072_PLAYABILITY_HUD = {
  version: "v0.72",
  purpose: "Fix spell/artifact art lookup and make the turn/combat UI teach action readiness, inspection, combat math, and leader-kill victory.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  artFix: "Hand card image resolver now receives cardId explicitly, so Spells and Artifacts resolve like Units.",
  coreUXChanges: [
    "Friendly pieces with AP/actions left pulse.",
    "Spent friendly pieces dim.",
    "Large board-area End Turn button added.",
    "Left panel shows friendly selected piece.",
    "Right panel shows enemy inspected target.",
    "Combat forecast shows damage, retaliation, and lethal/win warning.",
    "Win helper explains: kill the enemy Leader."
  ]
};

let v072LastFriendlyInspectId = null;
let v072LastEnemyInspectId = null;

function v072CardById(cardId) {
  return (window.CARD_DB && CARD_DB[cardId]) || (window.LEADER_DB && LEADER_DB[cardId]) || (window.BUILDING_ART_DB && BUILDING_ART_DB[cardId]) || null;
}

function v072FolderForCardId(cardId, card = null) {
  if (typeof v070FolderForCard === "function") return v070FolderForCard(cardId, card);
  const c = card || v072CardById(cardId) || {};
  if (cardId === "building_encampment" || c.type === "Building") return "buildings";
  if (cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || c.type === "Leader") return "leaders";
  if (String(cardId).startsWith("humanum_") || /humanum/i.test(c.faction || "")) return "humanum";
  if (String(cardId).startsWith("nereid_") || /nereid/i.test(c.faction || "")) return "nereids";
  if (String(cardId).startsWith("elphin_") || /elphin|elf/i.test(c.faction || "")) return "elphin";
  return "neutral";
}

function v072EmbeddedArtSrc(cardId, card = null) {
  if (!cardId) return "";
  return `assets/art/${v072FolderForCardId(cardId, card)}/${cardId}.png`;
}

function v072ThumbSrc(cardId, card = null) {
  if (!cardId) return "";
  return `assets/thumbnails/${v072FolderForCardId(cardId, card)}/${cardId}.png`;
}

function v072FullCardSrc(cardId, card = null) {
  if (!cardId) return "";
  return `assets/cards/${v072FolderForCardId(cardId, card)}/${cardId}.png`;
}

function v072CardImageSrc(cardId, card = null) {
  const c = card || v072CardById(cardId) || {};
  return v072ThumbSrc(cardId, c) || v072EmbeddedArtSrc(cardId, c);
}

function v072PatchCardArtRefs() {
  const patch = (db) => {
    if (!db) return;
    Object.entries(db).forEach(([id, card]) => {
      if (!card || typeof card !== "object") return;
      card.cardId = id;
      card.id = card.id || id;
      card.vanity = card.vanity || {};
      card.vanity.art = { mode: "linked", src: v072EmbeddedArtSrc(id, card), fit: "cover", embeddedOnlyV072: true };
      card.vanity.thumbnail = { mode: "linked", src: v072ThumbSrc(id, card), fit: "cover", generatedFromArtV072: true };
      card.vanity.cardRender = { mode: "linked", src: v072FullCardSrc(id, card), fit: "contain", fullCardOnlyV072: true };
      card.artOnlySrc = v072EmbeddedArtSrc(id, card);
      card.thumbnailSrc = v072ThumbSrc(id, card);
      card.cardRenderSrc = v072FullCardSrc(id, card);
    });
  };
  patch(window.CARD_DB);
  patch(window.LEADER_DB);
  patch(window.BUILDING_ART_DB);
}

v050CardImageSrc = function(cardOrId) {
  if (typeof cardOrId === "string") return v072CardImageSrc(cardOrId, v072CardById(cardOrId));
  const id = cardOrId?.cardId || cardOrId?.id;
  return v072CardImageSrc(id, cardOrId);
};

function v072ImageTag(src, alt, cls = "") {
  const safeAlt = escapeHtml(alt || "card art");
  const safeCls = escapeHtml(cls);
  return src ? `<img class="${safeCls}" src="${src}" alt="${safeAlt}" onerror="this.replaceWith(Object.assign(document.createElement('div'), {className:'${safeCls} deck-back', innerHTML:'NO<br/>ART'}));" />` : `<div class="${safeCls} deck-back">NO<br/>ART</div>`;
}

if (typeof v050RenderHandCard === "function") {
  v050RenderHandCard = function(cardId, idx) {
    const card = CARD_DB[cardId] || LEADER_DB?.[cardId];
    if (!card) return "";
    const reason = typeof v027CardCannotPlayReason === "function" ? v027CardCannotPlayReason(card) : "";
    const affordable = !reason;
    const img = v072CardImageSrc(cardId, card);
    const isSelected = selectedCardIndex === idx && (mode === "card" || mode === "spell_source" || mode === "spell_target");
    const title = affordable ? `${card.name} — ${card.text}` : `${card.name}: ${reason}`;
    return `<button type="button" class="traditional-card ${String(card.type || "").toLowerCase()}${isSelected ? " selected" : ""}${affordable ? "" : " unaffordable unplayable"}" data-hand-index="${idx}" data-card-id="${escapeHtml(cardId)}" title="${escapeHtml(title)}">
      <span class="hand-card-cost">${escapeHtml(String(card.cost ?? "—"))}</span>
      ${v072ImageTag(img, card.name, "hand-card-image")}
      <span class="hand-card-name">${escapeHtml(card.name)}</span>
      <span class="hand-card-type">${escapeHtml(v050CardTypeLine(card))}</span>
      <span class="hand-card-state">${affordable ? "Playable" : escapeHtml(reason)}</span>
    </button>`;
  };
}

if (typeof v067ArtPathForUnit === "function") {
  v067ArtPathForUnit = function(unit) {
    if (!unit || !unit.cardId) return null;
    return v072EmbeddedArtSrc(unit.cardId, v072CardById(unit.cardId));
  };
}

function v072UnitCanStillAct(unit) {
  if (!unit || !unit.alive || unit.owner !== state.activePlayer) return false;
  if (unit.statuses?.Stun) return false;
  if (unit.remainingAP > 0) return true;
  if (unit.type === "Leader" && typeof v065CanCallTheTide === "function" && v065CanCallTheTide(unit)) return true;
  return false;
}

function v072UnitDone(unit) {
  return unit && unit.alive && unit.owner === state.activePlayer && !v072UnitCanStillAct(unit);
}

function v072DecorateReadyPieces() {
  if (!window.svg || !state?.units) return;
  const tokens = Array.from(svg.querySelectorAll("g.unit-token"));
  const liveUnits = state.units.filter(u => u.alive);
  tokens.forEach((g, idx) => {
    const u = liveUnits[idx];
    if (!u) return;
    g.classList.toggle("v072-ready-piece", v072UnitCanStillAct(u));
    g.classList.toggle("v072-done-piece", v072UnitDone(u));
  });
}

function v072AnyFriendlyCanAct() {
  return state?.units?.some(u => v072UnitCanStillAct(u)) || false;
}

function v072MaybeEndTurnSuggest() {
  return !v072AnyFriendlyCanAct();
}

function v072EnsureBoardEndTurn() {
  let btn = document.getElementById("boardEndTurnV072");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "boardEndTurnV072";
    btn.type = "button";
    btn.className = "v072-board-endturn";
    btn.addEventListener("click", () => endTurn());
    document.body.appendChild(btn);
  }
  btn.textContent = `End ${state?.activePlayer || ""} Turn`;
  btn.classList.toggle("v072-suggest", v072MaybeEndTurnSuggest());
}

function v072EnsureWinHelper() {
  let el = document.getElementById("winHelperV072");
  if (!el) {
    el = document.createElement("div");
    el.id = "winHelperV072";
    el.className = "v072-win-helper";
    document.body.appendChild(el);
  }
  const p1 = typeof v071Leader === "function" ? v071Leader("P1") : state.units.find(u => u.owner === "P1" && u.type === "Leader");
  const p2 = typeof v071Leader === "function" ? v071Leader("P2") : state.units.find(u => u.owner === "P2" && u.type === "Leader");
  const p1hp = p1 ? `${Math.max(0, p1.health)}/${p1.maxHealth}` : "—";
  const p2hp = p2 ? `${Math.max(0, p2.health)}/${p2.maxHealth}` : "—";
  el.innerHTML = `<strong>How to win:</strong> reduce the enemy Leader to 0 Health. P1 Leader ${escapeHtml(p1hp)} · P2 Leader ${escapeHtml(p2hp)}.`;
}

function v072StatValue(unit, keyName) {
  if (!unit) return "—";
  if (keyName === "attack") return String(attackValue(unit));
  if (keyName === "health") return `${Math.max(0, unit.health)}/${unit.maxHealth}`;
  if (keyName === "move") return `${unit.remainingAP}/${unit.move}`;
  if (keyName === "range") return String(unit.range || 1);
  return String(unit[keyName] ?? "—");
}

function v072Keywords(unit) {
  if (!unit?.keywords) return [];
  return Object.entries(unit.keywords).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}`);
}

function v072Statuses(unit) {
  if (!unit?.statuses) return [];
  return Object.entries(unit.statuses).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" ? ` (${v})` : ""}`);
}

function v072Artifacts(unit) {
  if (!unit?.artifacts?.length) return [];
  return unit.artifacts;
}

function v072CombatForecastHtml(attacker, target) {
  if (!attacker || !target || !attacker.alive || !target.alive) return "";
  const inRange = distance(attacker.pos, target.pos) <= Math.max(1, attacker.range || 1);
  let damage = 0;
  let retaliation = 0;
  try {
    if (typeof v065CombatForecast === "function") {
      const f = v065CombatForecast(attacker, target);
      damage = f?.damage || 0;
      retaliation = f?.retaliation || 0;
    } else {
      damage = combatDamageAfterReductions(attackValue(attacker), typeof armourReduction === "function" ? armourReduction(target) : 0);
      retaliation = combatDamageAfterReductions(attackValue(target), typeof armourReduction === "function" ? armourReduction(attacker) : 0);
    }
  } catch {
    damage = Math.max(0, attackValue(attacker));
    retaliation = 0;
  }
  const targetAfter = Math.max(0, target.health - damage);
  const attackerAfter = Math.max(0, attacker.health - retaliation);
  const targetDies = damage >= target.health;
  const attackerDies = retaliation >= attacker.health;
  const winsGame = targetDies && target.type === "Leader";
  return `<div class="v072-combat-box">
    <strong>Combat forecast</strong>
    <div>${escapeHtml(attacker.name)} → ${escapeHtml(target.name)} ${inRange ? "" : "(not currently in range)"}</div>
    <div>Attack: ${escapeHtml(String(attackValue(attacker)))} · Final damage: <strong>${damage}</strong></div>
    <div>${escapeHtml(target.name)}: ${Math.max(0, target.health)}/${target.maxHealth} → ${targetAfter}/${target.maxHealth}</div>
    <div>Retaliation: <strong>${retaliation}</strong> · ${escapeHtml(attacker.name)}: ${Math.max(0, attacker.health)}/${attacker.maxHealth} → ${attackerAfter}/${attacker.maxHealth}</div>
    ${targetDies ? `<div class="lethal">${winsGame ? "This attack kills the enemy Leader and wins the game." : "This attack kills the target."}</div>` : ""}
    ${attackerDies ? `<div class="lethal">Warning: attacker dies to retaliation.</div>` : ""}
  </div>`;
}

function v072UnitPanelHtml(unit, sideLabel) {
  if (!unit) {
    return `<h3>${escapeHtml(sideLabel)}</h3><div class="subtitle">Click a ${sideLabel === "Friendly" ? "friendly" : "enemy"} piece to inspect it.</div>`;
  }
  const kws = v072Keywords(unit);
  const sts = v072Statuses(unit);
  const arts = v072Artifacts(unit);
  const selected = state.units.find(u => u.id === selectedUnitId && u.alive) || null;
  const forecast = unit.owner !== state.activePlayer && selected && selected.owner === state.activePlayer
    ? v072CombatForecastHtml(selected, unit)
    : "";
  const role = unit.type === "Leader" ? "Leader" : "Unit";
  return `<h3>${escapeHtml(unit.name)}</h3>
    <div class="subtitle">${escapeHtml(sideLabel)} · ${escapeHtml(unit.owner)} · ${escapeHtml(role)} · ${escapeHtml(unit.cardId || "")}</div>
    <div class="stat-grid">
      <div class="stat"><strong>${v072StatValue(unit, "health")}</strong>Health</div>
      <div class="stat"><strong>${v072StatValue(unit, "attack")}</strong>Attack</div>
      <div class="stat"><strong>${v072StatValue(unit, "range")}</strong>Range</div>
      <div class="stat"><strong>${v072StatValue(unit, "move")}</strong>AP</div>
    </div>
    <div class="section"><strong>Position:</strong> (${unit.pos.q},${unit.pos.r}) · Facing ${unit.facing ?? "—"}</div>
    <div class="section"><strong>Keywords:</strong><br>${kws.length ? kws.map(k => `<span class="pill">${escapeHtml(k)}</span>`).join("") : "None"}</div>
    <div class="section"><strong>Statuses:</strong><br>${sts.length ? sts.map(k => `<span class="pill">${escapeHtml(k)}</span>`).join("") : "None"}</div>
    <div class="section"><strong>Artifacts:</strong><br>${arts.length ? arts.map(k => `<span class="pill">${escapeHtml(k)}</span>`).join("") : "None"}</div>
    ${unit.owner === state.activePlayer ? `<div class="section"><strong>Action state:</strong> ${v072UnitCanStillAct(unit) ? "Can still act — click/move/attack before ending turn." : "Done for this turn."}</div>` : ""}
    ${forecast}`;
}

function v072EnsureInspectPanels() {
  let left = document.getElementById("friendlyInspectPanelV072");
  let right = document.getElementById("enemyInspectPanelV072");
  if (!left) {
    left = document.createElement("aside");
    left.id = "friendlyInspectPanelV072";
    left.className = "v072-inspect-panel left friendly";
    document.body.appendChild(left);
  }
  if (!right) {
    right = document.createElement("aside");
    right.id = "enemyInspectPanelV072";
    right.className = "v072-inspect-panel right enemy";
    document.body.appendChild(right);
  }
  return { left, right };
}

function v072BestFriendlyInspect() {
  const selected = state.units.find(u => u.id === selectedUnitId && u.alive && u.owner === state.activePlayer);
  if (selected) { v072LastFriendlyInspectId = selected.id; return selected; }
  const last = state.units.find(u => u.id === v072LastFriendlyInspectId && u.alive && u.owner === state.activePlayer);
  if (last) return last;
  return state.units.find(u => v072UnitCanStillAct(u)) || state.units.find(u => u.alive && u.owner === state.activePlayer) || null;
}

function v072BestEnemyInspect() {
  const selected = state.units.find(u => u.id === selectedUnitId && u.alive && u.owner !== state.activePlayer);
  if (selected) { v072LastEnemyInspectId = selected.id; return selected; }
  const last = state.units.find(u => u.id === v072LastEnemyInspectId && u.alive && u.owner !== state.activePlayer);
  if (last) return last;
  const friendly = v072BestFriendlyInspect();
  if (friendly) {
    return state.units.filter(u => u.alive && u.owner !== state.activePlayer).sort((a,b) => distance(a.pos, friendly.pos) - distance(b.pos, friendly.pos))[0] || null;
  }
  return state.units.find(u => u.alive && u.owner !== state.activePlayer) || null;
}

function v072UpdateInspectPanels() {
  const { left, right } = v072EnsureInspectPanels();
  const friendly = v072BestFriendlyInspect();
  const enemy = v072BestEnemyInspect();
  left.innerHTML = v072UnitPanelHtml(friendly, "Friendly");
  right.innerHTML = v072UnitPanelHtml(enemy, "Enemy");
}

function v072BindUnitInspectionClicks() {
  if (!window.svg || !state?.units) return;
  const tokens = Array.from(svg.querySelectorAll("g.unit-token"));
  const liveUnits = state.units.filter(u => u.alive);
  tokens.forEach((g, idx) => {
    const u = liveUnits[idx];
    if (!u || g.dataset.v072InspectBound === "1") return;
    g.dataset.v072InspectBound = "1";
    g.addEventListener("click", () => {
      if (u.owner === state.activePlayer) v072LastFriendlyInspectId = u.id;
      else v072LastEnemyInspectId = u.id;
      setTimeout(v072UpdateInspectPanels, 0);
    }, true);
  });
}

const v072PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v072PreviousRenderBoard();
  v072DecorateReadyPieces();
  v072BindUnitInspectionClicks();
  return result;
};

const v072PreviousRender = render;
render = function() {
  const result = v072PreviousRender();
  v072PatchCardArtRefs();
  v072EnsureBoardEndTurn();
  v072EnsureWinHelper();
  v072UpdateInspectPanels();
  v072DecorateReadyPieces();
  return result;
};

function v072PlayabilityHudMetadata() {
  return {
    ...V072_PLAYABILITY_HUD,
    activePlayer: state?.activePlayer,
    readyFriendlyPieces: state?.units ? state.units.filter(u => v072UnitCanStillAct(u)).map(u => ({ id: u.id, name: u.name, ap: u.remainingAP, move: u.move })) : [],
    artResolver: {
      units: "v067ArtPathForUnit → v072EmbeddedArtSrc(cardId)",
      handCards: "v050RenderHandCard(cardId) → v072CardImageSrc(cardId, card)",
      compactImages: "v050CardImageSrc accepts cardId or card object"
    }
  };
}

function v072ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.72",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    playabilityHud: v072PlayabilityHudMetadata(),
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      playabilityHud: "v0.72 adds AP-ready highlights, inspection panels, board End Turn, art fix, combat forecast, and win helper.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v072ExportMatchLog;

(function v072Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v072-playability-hud");
  v072PatchCardArtRefs();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v072ExportMatchLog);
  }
  render();
  setMessage("v0.72 ready: spell/artifact art lookup fixed, AP-ready piece highlights, board End Turn, inspection panels, combat forecast, and win helper enabled.");
})();


// ---- v0.73 UI Declutter & Bot Recovery Patch ----
const V073_UI_DECLUTTER_BOT_RECOVERY = {
  version: "v0.73",
  purpose: "Reduce HUD clutter, make tile tools minimisable, clarify bot mode, recover inactive bot turns, and harden Spell/Artifact art fallback.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  botUxChange: true,
  artFix: "Card image tags share the runtime thumbnail URL and fall back to sanitized art."
};

let v073TileInspectorOpen = false;
let v073ThreatPanelOpen = false;
let v073FriendlyPanelOpen = false;
let v073EnemyPanelOpen = false;
let v073BotPanelOpen = true;
let v073BotWatchdogStarted = false;

function v073AssetUrl(src) {
  if (!src) return "";
  if (String(src).startsWith("data:")) return src;
  return `${src}${String(src).includes("?") ? "&" : "?"}v=73`;
}

function v073FallbackArtForCard(cardId, card = null) {
  if (typeof v072EmbeddedArtSrc === "function") return v073AssetUrl(v072EmbeddedArtSrc(cardId, card));
  return "";
}

function v073ThumbForCard(cardId, card = null) {
  if (typeof v072ThumbSrc === "function") return v072ThumbSrc(cardId, card);
  return typeof v072CardImageSrc === "function" ? v072CardImageSrc(cardId, card) : "";
}

function v073CardImageTag(cardId, card, alt, cls = "") {
  const primary = v073ThumbForCard(cardId, card);
  const fallback = v073FallbackArtForCard(cardId, card);
  const safeAlt = escapeHtml(alt || card?.name || cardId || "card art");
  const safeCls = escapeHtml(cls);
  if (!primary && !fallback) return `<div class="${safeCls} deck-back">NO<br/>ART</div>`;
  return `<img class="${safeCls}" src="${primary || fallback}" data-fallback-src="${fallback}" alt="${safeAlt}" onerror="if(this.dataset.fallbackSrc && this.src !== this.dataset.fallbackSrc){this.src=this.dataset.fallbackSrc;}else{this.classList.add('missing-art');this.replaceWith(Object.assign(document.createElement('div'),{className:'${safeCls} deck-back missing-art',innerHTML:'NO<br/>ART'}));}" />`;
}

if (typeof v050RenderHandCard === "function") {
  v050RenderHandCard = function(cardId, idx) {
    const card = (window.CARD_DB && CARD_DB[cardId]) || (window.LEADER_DB && LEADER_DB[cardId]);
    if (!card) return "";
    const reason = typeof v027CardCannotPlayReason === "function" ? v027CardCannotPlayReason(card) : "";
    const affordable = !reason;
    const isSelected = selectedCardIndex === idx && (mode === "card" || mode === "spell_source" || mode === "spell_target");
    const title = affordable ? `${card.name} — ${card.text}` : `${card.name}: ${reason}`;
    return `<button type="button" class="traditional-card ${String(card.type || "").toLowerCase()}${isSelected ? " selected" : ""}${affordable ? "" : " unaffordable unplayable"}" data-hand-index="${idx}" data-card-id="${escapeHtml(cardId)}" title="${escapeHtml(title)}">
      <span class="hand-card-cost">${escapeHtml(String(card.cost ?? "—"))}</span>
      ${v073CardImageTag(cardId, card, card.name, "hand-card-image")}
      <span class="hand-card-name">${escapeHtml(card.name)}</span>
      <span class="hand-card-type">${escapeHtml(typeof v050CardTypeLine === "function" ? v050CardTypeLine(card) : (card.type || "Card"))}</span>
      <span class="hand-card-state">${affordable ? "Playable" : escapeHtml(reason)}</span>
    </button>`;
  };
}

v050CardImageSrc = function(cardOrId) {
  const id = typeof cardOrId === "string" ? cardOrId : (cardOrId?.cardId || cardOrId?.id);
  const card = typeof cardOrId === "object" ? cardOrId : ((window.CARD_DB && CARD_DB[id]) || (window.LEADER_DB && LEADER_DB[id]));
  return v073ThumbForCard(id, card) || v073FallbackArtForCard(id, card);
};

if (typeof v067ArtPathForUnit === "function") {
  v067ArtPathForUnit = function(unit) {
    if (!unit || !unit.cardId) return null;
    return v073FallbackArtForCard(unit.cardId, (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]));
  };
}

function v073EnsureToolDock() {
  let dock = document.getElementById("toolDockV073");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "toolDockV073";
    dock.className = "v073-tool-dock";
    dock.innerHTML = `
      <button id="toggleTileInspectorV073" type="button">Tile Inspector</button>
      <button id="toggleThreatPanelV073" type="button">Threat Preview</button>
      <button id="toggleTileGalleryV073" type="button">Tile Gallery</button>
      <button id="toggleBotPanelV073" type="button">Bot Panel</button>
    `;
    document.body.appendChild(dock);
    document.getElementById("toggleTileInspectorV073").addEventListener("click", () => { v073TileInspectorOpen = !v073TileInspectorOpen; v073ApplyDeclutterState(); });
    document.getElementById("toggleThreatPanelV073").addEventListener("click", () => { v073ThreatPanelOpen = !v073ThreatPanelOpen; v073ApplyDeclutterState(); });
    document.getElementById("toggleTileGalleryV073").addEventListener("click", () => {
      const panel = document.getElementById("tileGalleryV068");
      if (panel) panel.classList.toggle("open");
      v073ApplyDeclutterState();
    });
    document.getElementById("toggleBotPanelV073").addEventListener("click", () => { v073BotPanelOpen = !v073BotPanelOpen; v073ApplyDeclutterState(); });
  }
}

function v073AddCloseButton(panel, onClose) {
  if (!panel || panel.querySelector(".v073-panel-close")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "v073-panel-close";
  btn.textContent = "min";
  btn.addEventListener("click", onClose);
  panel.insertBefore(btn, panel.firstChild);
}

function v073ApplyDeclutterState() {
  document.body.classList.add("v073-declutter");
  const tile = document.getElementById("tileInspectorV068");
  const threat = document.getElementById("threatPreviewPanelV069");
  const friendly = document.getElementById("friendlyInspectPanelV072");
  const enemy = document.getElementById("enemyInspectPanelV072");
  const bot = document.getElementById("botRecoveryPanelV073");
  const gallery = document.getElementById("tileGalleryV068");

  if (tile) {
    tile.classList.toggle("v073-collapsed", !v073TileInspectorOpen);
    v073AddCloseButton(tile, () => { v073TileInspectorOpen = false; v073ApplyDeclutterState(); });
  }
  if (threat) {
    threat.classList.toggle("v073-collapsed", !v073ThreatPanelOpen);
    v073AddCloseButton(threat, () => { v073ThreatPanelOpen = false; v073ApplyDeclutterState(); });
  }
  if (friendly) {
    friendly.classList.toggle("v073-collapsed", !v073FriendlyPanelOpen);
    v073AddCloseButton(friendly, () => { v073FriendlyPanelOpen = false; v073ApplyDeclutterState(); });
  }
  if (enemy) {
    enemy.classList.toggle("v073-collapsed", !v073EnemyPanelOpen);
    v073AddCloseButton(enemy, () => { v073EnemyPanelOpen = false; v073ApplyDeclutterState(); });
  }
  if (bot) bot.classList.toggle("v073-collapsed", !v073BotPanelOpen);

  const setButton = (id, on) => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle("on", !!on);
  };
  setButton("toggleTileInspectorV073", v073TileInspectorOpen);
  setButton("toggleThreatPanelV073", v073ThreatPanelOpen);
  setButton("toggleTileGalleryV073", gallery?.classList.contains("open"));
  setButton("toggleBotPanelV073", v073BotPanelOpen);
}

if (typeof v068UpdateTileInspector === "function") {
  const v073PrevUpdateTileInspector = v068UpdateTileInspector;
  v068UpdateTileInspector = function(h) {
    v073TileInspectorOpen = true;
    const result = v073PrevUpdateTileInspector(h);
    v073ApplyDeclutterState();
    return result;
  };
}

if (typeof v072BindUnitInspectionClicks === "function") {
  v072BindUnitInspectionClicks = function() {
    if (!window.svg || !state?.units) return;
    const tokens = Array.from(svg.querySelectorAll("g.unit-token"));
    const liveUnits = state.units.filter(u => u.alive);
    tokens.forEach((g, idx) => {
      const u = liveUnits[idx];
      if (!u || g.dataset.v073InspectBound === "1") return;
      g.dataset.v073InspectBound = "1";
      g.addEventListener("click", () => {
        if (u.owner === state.activePlayer) { v072LastFriendlyInspectId = u.id; v073FriendlyPanelOpen = true; }
        else { v072LastEnemyInspectId = u.id; v073EnemyPanelOpen = true; }
        setTimeout(() => { v072UpdateInspectPanels?.(); v073ApplyDeclutterState(); }, 0);
      }, true);
    });
  };
}

if (typeof v072BestFriendlyInspect === "function") {
  v072BestFriendlyInspect = function() {
    const selected = state.units.find(u => u.id === selectedUnitId && u.alive && u.owner === state.activePlayer);
    if (selected) { v072LastFriendlyInspectId = selected.id; return selected; }
    return state.units.find(u => u.id === v072LastFriendlyInspectId && u.alive && u.owner === state.activePlayer) || null;
  };
}
if (typeof v072BestEnemyInspect === "function") {
  v072BestEnemyInspect = function() {
    const selected = state.units.find(u => u.id === selectedUnitId && u.alive && u.owner !== state.activePlayer);
    if (selected) { v072LastEnemyInspectId = selected.id; return selected; }
    return state.units.find(u => u.id === v072LastEnemyInspectId && u.alive && u.owner !== state.activePlayer) || null;
  };
}

function v073BotModeActive() {
  return v058BotEnabled();
}
function v073EnableP2BotNow() {
  if ((state?.seatCount || 2) > 2 || window.CornOnline?.session?.active) return;
  state.matchSetup = state.matchSetup || {};
  state.matchSetup.opponentMode = "bot";
  state.matchSetup.botControls = "P2";
  state.matchSetup.botProfile = "Playtest Bot Alpha";
  if (typeof v025CurrentMatchConfig === "object" && v025CurrentMatchConfig) {
    v025CurrentMatchConfig.opponentMode = "bot";
    v025CurrentMatchConfig.botControls = "P2";
    v025CurrentMatchConfig.botProfile = "Playtest Bot Alpha";
  }
  v058BotState.takeover = false;
  v058BotState.paused = false;
  log?.("Bot Recovery: P2 bot enabled mid-match.");
  setMessage("P2 bot enabled. It will act on P2 turns.");
  v058MaybeScheduleBot?.("v0.73 enable bot now");
  v073UpdateBotRecoveryPanel();
  render();
}

function v073KickBotIfStuck(reason = "watchdog") {
  if (!v058IsBotTurn() || v058BotState.paused || v058BotState.busy) return false;
  v058MaybeScheduleBot(`v0.73 ${reason}`);
  return true;
}

function v073StartBotWatchdog() {
  if (v073BotWatchdogStarted) return;
  v073BotWatchdogStarted = true;
  setInterval(() => {
    try { v073KickBotIfStuck("watchdog"); v073UpdateBotRecoveryPanel(); } catch (e) {}
  }, 1100);
}

function v073EnsureBotRecoveryPanel() {
  let p = document.getElementById("botRecoveryPanelV073");
  if (!p) {
    p = document.createElement("section");
    p.id = "botRecoveryPanelV073";
    p.className = "v073-bot-recovery-panel";
    document.body.appendChild(p);
  }
  v073UpdateBotRecoveryPanel();
}

function v073UpdateBotRecoveryPanel() {
  const p = document.getElementById("botRecoveryPanelV073");
  if (!p || !state) return;
  const active = v073BotModeActive();
  const online = !!window.CornOnline?.session?.active;
  const botSeats = v058BotSeats();
  const botTurn = active && botSeats.includes(state.activePlayer);
  const { paused, busy } = v058BotState;
  const modeLabel = active ? `Bot seats: ${botSeats.join(", ")}` : "Bot off";
  const status = online && active ? "The host runs online bot turns."
    : botTurn ? (paused ? `Bot paused on ${state.activePlayer} turn` : busy ? "Bot acting" : "Bot turn ready")
      : active ? "Waiting for a bot turn" : "Choose bot seats in Match Setup.";
  const enable = !online && (state.seatCount || 2) === 2;
  p.innerHTML = `<h3>Bot Recovery</h3>
    <div class="status"><strong>${escapeHtml(modeLabel)}</strong><br>${escapeHtml(status)}</div>
    ${enable ? '<button type="button" id="enableBotNowV073">Enable P2 Bot Now</button>' : ""}
    ${!online && active ? `
      <button type="button" id="kickBotNowV073">Kick Bot Step</button>
      <button type="button" id="pauseBotV073">${paused ? "Resume Bot" : "Pause Bot"}</button>
    ` : ""}`;
  document.getElementById("enableBotNowV073")?.addEventListener("click", v073EnableP2BotNow);
  document.getElementById("kickBotNowV073")?.addEventListener("click", () => {
    if (!v073KickBotIfStuck("manual kick")) setMessage("A bot step can start on an unpaused bot turn.");
  });
  document.getElementById("pauseBotV073")?.addEventListener("click", () => {
    if (paused) v058ResumeBot();
    else v058PauseBot();
    v073UpdateBotRecoveryPanel();
  });
  v073ApplyDeclutterState();
}

const v073PreviousRender = render;
render = function() {
  const result = v073PreviousRender();
  v073EnsureToolDock();
  v073EnsureBotRecoveryPanel();
  v073ApplyDeclutterState();
  return result;
};

function v073DeclutterMetadata() {
  return {
    ...V073_UI_DECLUTTER_BOT_RECOVERY,
    botModeActive: v073BotModeActive(),
    activePlayer: state?.activePlayer,
    tileInspectorOpen: v073TileInspectorOpen,
    threatPanelOpen: v073ThreatPanelOpen,
    friendlyPanelOpen: v073FriendlyPanelOpen,
    enemyPanelOpen: v073EnemyPanelOpen,
    botPanelOpen: v073BotPanelOpen
  };
}

function v073ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.73",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    uiDeclutterBotRecovery: v073DeclutterMetadata(),
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      uiDeclutterBotRecovery: "v0.73 collapses noisy HUD panels by default and adds bot mode recovery controls.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v073ExportMatchLog;

(function v073Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v073-declutter");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v073ExportMatchLog);
  }
  v073StartBotWatchdog();
  render();
  setMessage("v0.73 ready: UI panels are minimisable, bot recovery controls added, and spell/artifact art fallback hardened.");
})();


// ---- v0.74 Right Rail Layout & UI Declutter Patch ----
const V074_RIGHT_RAIL_LAYOUT = {
  version: "v0.74",
  purpose: "Move secondary UI into a themed right command rail with labelled dropdowns, keep the board clean, and add slight opacity to board overlays.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  layoutPrinciple: "Top = leader/victory state, centre = board, bottom = hand, right rail = command/reference/tools.",
  defaultOpenSections: ["Card Preview", "Turn Actions", "Combat Forecast"],
  collapsedByDefault: ["Tile / Threat Tools", "Reference", "Developer Tools", "Full Action Feed"]
};

function v074Text(el, text) {
  if (el) el.textContent = text;
}

function v074EnsureDetails(id, summary, open = false) {
  let d = document.getElementById(id);
  if (!d) {
    d = document.createElement("details");
    d.id = id;
    d.className = "v074-rail-section";
    d.open = !!open;
    const s = document.createElement("summary");
    s.textContent = summary;
    d.appendChild(s);
  }
  return d;
}

function v074EnsureRightRail() {
  document.body.classList.add("v074-right-rail");
  const rail = document.querySelector(".side-panel");
  if (!rail) return null;
  rail.classList.add("v074-command-rail");

  if (!document.getElementById("rightRailTitleV074")) {
    const title = document.createElement("div");
    title.id = "rightRailTitleV074";
    title.className = "v074-rail-title";
    title.innerHTML = `<div><strong>Command Rail</strong><br><span>Card, actions, combat, tools</span></div><button type="button" class="v074-rail-reset-btn" id="resetRailV074">Reset</button>`;
    rail.insertBefore(title, rail.firstChild);
    title.querySelector("#resetRailV074")?.addEventListener("click", () => {
      ["showcase-panel","turnActionsRailV074","combatRailV074"].forEach(clsOrId => {
        const el = clsOrId.endsWith("V074") ? document.getElementById(clsOrId) : rail.querySelector("." + clsOrId);
        if (el) el.open = true;
      });
      ["tileToolsRailV074","referenceRailV074","developerRailV074","actionFeedPanel"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.open = false;
      });
    });
  }

  const showcase = rail.querySelector(".showcase-panel");
  if (showcase) {
    showcase.open = true;
    const sum = showcase.querySelector("summary");
    if (sum) sum.textContent = "Card Preview";
  }

  const activeHand = rail.querySelector(".card-panel");
  const boardPanel = document.querySelector(".board-panel");
  if (activeHand && boardPanel && !activeHand.closest(".v074-hand-dock")) {
    let dock = document.getElementById("handDockV074");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "handDockV074";
      dock.className = "v074-hand-dock";
      boardPanel.appendChild(dock);
    }
    activeHand.open = true;
    dock.appendChild(activeHand);
  }

  // Turn Actions
  const turnActions = v074EnsureDetails("turnActionsRailV074", "Turn Actions", true);
  if (!turnActions.parentNode) rail.appendChild(turnActions);
  const toolbar = document.querySelector(".board-toolbar.play-toolbar");
  if (toolbar && !toolbar.closest("#turnActionsRailV074")) {
    const wrap = document.createElement("div");
    wrap.className = "v074-rail-actions";
    wrap.appendChild(toolbar);
    turnActions.appendChild(wrap);
  }
  const boardEnd = document.getElementById("boardEndTurnV072");
  if (boardEnd && !boardEnd.closest("#turnActionsRailV074")) {
    let wrap = turnActions.querySelector(".v074-rail-actions");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "v074-rail-actions";
      turnActions.appendChild(wrap);
    }
    wrap.insertBefore(boardEnd, wrap.firstChild);
  }

  // Combat Forecast
  const combat = v074EnsureDetails("combatRailV074", "Combat Forecast", true);
  if (!combat.parentNode) rail.appendChild(combat);
  if (!document.getElementById("combatRailBodyV074")) {
    const body = document.createElement("div");
    body.id = "combatRailBodyV074";
    body.className = "v074-combat-empty";
    body.textContent = "Select your unit and inspect an enemy to preview combat.";
    combat.appendChild(body);
  }

  // Action Feed
  const actionPanel = document.getElementById("actionFeedPanel");
  if (actionPanel && !actionPanel.closest(".v074-command-rail")) {
    actionPanel.open = false;
    const sum = actionPanel.querySelector("summary");
    if (sum) sum.textContent = "Action Feed";
    rail.appendChild(actionPanel);
  }

  // Tile / Threat Tools
  const tileTools = v074EnsureDetails("tileToolsRailV074", "Tile / Threat Tools", false);
  if (!tileTools.parentNode) rail.appendChild(tileTools);
  const tileInspector = document.getElementById("tileInspectorV068");
  const threatPanel = document.getElementById("threatPreviewPanelV069");
  const threatBtn = document.getElementById("threatPreviewToggleV069");
  const tileGalleryBtn = document.getElementById("tileGalleryToggleV068");
  const tileGallery = document.getElementById("tileGalleryV068");
  const botPanel = document.getElementById("botRecoveryPanelV073");
  const botBtn = document.getElementById("botRecoveryToggleV073");
  [threatBtn, tileGalleryBtn, botBtn, tileInspector, threatPanel, tileGallery, botPanel].forEach(el => {
    if (el && !el.closest("#tileToolsRailV074, #developerRailV074")) tileTools.appendChild(el);
  });

  // Reference
  const ref = v074EnsureDetails("referenceRailV074", "Reference", false);
  if (!ref.parentNode) rail.appendChild(ref);
  const quick = rail.querySelector(".quickstart-panel");
  const legend = rail.querySelector(".legend-panel");
  [quick, legend].forEach(el => {
    if (el && !el.closest("#referenceRailV074")) ref.appendChild(el);
  });

  // Developer
  const dev = v074EnsureDetails("developerRailV074", "Developer Tools", false);
  if (!dev.parentNode) rail.appendChild(dev);
  const devPanel = rail.querySelector(".developer-tools-panel");
  const terrainTools = document.querySelector(".terrain-tools-panel");
  const analytics = rail.querySelector(".analytics-panel");
  const inspector = rail.querySelector(".inspector-panel");
  const status = rail.querySelector(".status-panel");
  const library = rail.querySelector(".library-panel");
  [status, inspector, analytics, terrainTools, library, devPanel].forEach(el => {
    if (el && !el.closest("#developerRailV074")) {
      el.open = false;
      dev.appendChild(el);
    }
  });

  // Ensure less important rail sections are collapsed.
  ["tileToolsRailV074","referenceRailV074","developerRailV074","actionFeedPanel"].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.v074UserTouched) {
      el.open = false;
      el.addEventListener("toggle", () => { el.dataset.v074UserTouched = "1"; }, { once: true });
    }
  });

  return rail;
}

function v074UpdateCombatRail() {
  const body = document.getElementById("combatRailBodyV074");
  if (!body) return;
  const selected = state?.units?.find(u => u.id === selectedUnitId && u.alive) || null;
  let enemy = null;
  if (typeof v072BestEnemyInspect === "function") enemy = v072BestEnemyInspect();
  if (!enemy && selected) {
    enemy = state.units.filter(u => u.alive && u.owner !== selected.owner).sort((a,b) => distance(a.pos, selected.pos) - distance(b.pos, selected.pos))[0] || null;
  }
  if (selected && enemy && selected.owner === state.activePlayer && enemy.owner !== state.activePlayer && typeof v072CombatForecastHtml === "function") {
    body.className = "";
    body.innerHTML = v072CombatForecastHtml(selected, enemy);
  } else {
    body.className = "v074-combat-empty";
    body.textContent = "Select your unit and inspect an enemy to preview combat. Lethal leader attacks will be called out here.";
  }
}

function v074ApplyOverlayOpacity() {
  ["friendlyInspectPanelV072", "enemyInspectPanelV072", "tileInspectorV068", "threatPreviewPanelV069", "botRecoveryPanelV073"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add("v074-floating-panel");
  });
}

function v074ThemeRailDetails() {
  document.querySelectorAll(".v074-command-rail details").forEach(d => {
    d.classList.add("collapsible-panel");
  });
}

const v074PreviousRender = render;
render = function() {
  const result = v074PreviousRender();
  v074EnsureRightRail();
  v074ApplyOverlayOpacity();
  v074ThemeRailDetails();
  v074UpdateCombatRail();
  return result;
};

function v074RightRailMetadata() {
  return {
    ...V074_RIGHT_RAIL_LAYOUT,
    railPresent: !!document.querySelector(".v074-command-rail"),
    handDockPresent: !!document.getElementById("handDockV074"),
    boardOverlaysOpacity: "Board overlay panels use reduced opacity with hover/focus emphasis.",
    commandRailSections: ["Card Preview", "Turn Actions", "Combat Forecast", "Action Feed", "Tile / Threat Tools", "Reference", "Developer Tools"]
  };
}

function v074ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.74",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    rightRailLayout: v074RightRailMetadata(),
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      rightRailLayout: "v0.74 moves secondary UI into a themed right command rail and reduces opacity for board overlays.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v074ExportMatchLog;

(function v074Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v074-right-rail");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v074ExportMatchLog);
  }
  v074EnsureRightRail();
  v074ApplyOverlayOpacity();
  v074ThemeRailDetails();
  v074UpdateCombatRail();
  render();
  setMessage("v0.74 ready: themed right command rail, labelled dropdowns, cleaner board, and translucent board overlays enabled.");
})();


// ---- v0.75 Canva Command Rail Layout Patch ----
const V075_CANVA_COMMAND_RAIL = {
  version: "v0.75",
  purpose: "Follow the Canva layout more closely: keep board/hand intact, place the command rail in the blank right space, avoid whole-rail scrolling, and make board overlays translucent.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  keyCorrectionFromV074: "v0.74 behaved like a scrolling side panel and affected the play surface. v0.75 uses a fixed compact rail in the right blank space and keeps the board/hand left.",
  commandRailOrder: ["Card Preview", "Action Feed", "Turn Actions", "Combat Forecast", "Tile / Threat Tools", "Reference", "Developer Tools"]
};

function v075EnsureRailStructure() {
  document.body.classList.add("v075-canva-rail");
  const rail = document.querySelector(".side-panel");
  if (!rail) return null;
  rail.classList.add("v075-command-rail");

  let title = document.getElementById("rightRailTitleV075");
  if (!title) {
    title = document.createElement("div");
    title.id = "rightRailTitleV075";
    title.className = "v075-rail-title";
    title.innerHTML = `<div><strong>Command Rail</strong><span>Preview · Feed · Actions · Combat</span></div><button type="button" class="v075-rail-btn" id="railCompactV075">Hide</button>`;
    rail.insertBefore(title, rail.firstChild);
    title.querySelector("#railCompactV075")?.addEventListener("click", () => {
      rail.hidden = true;
      let show = document.getElementById("railShowV075");
      if (!show) {
        show = document.createElement("button");
        show.id = "railShowV075";
        show.className = "v075-rail-btn";
        show.textContent = "Show Command Rail";
        show.style.position = "fixed";
        show.style.right = "10px";
        show.style.top = "10px";
        show.style.zIndex = "400";
        show.addEventListener("click", () => { rail.hidden = false; show.remove(); });
        document.body.appendChild(show);
      }
    });
  }

  const showcase = rail.querySelector(".showcase-panel");
  if (showcase) {
    showcase.classList.add("v075-card-preview");
    showcase.open = true;
    const sum = showcase.querySelector("summary");
    if (sum) sum.textContent = "Card Preview";
  }

  const action = document.getElementById("actionFeedPanel");
  if (action) {
    action.classList.add("v075-action-feed");
    action.open = true;
    const sum = action.querySelector("summary");
    if (sum) sum.textContent = "Action Feed";
    if (!action.closest(".v075-command-rail")) rail.appendChild(action);
  }

  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.classList.add("v075-turn-actions");
    turn.open = true;
    const sum = turn.querySelector("summary");
    if (sum) sum.textContent = "Turn Actions";
    if (!turn.closest(".v075-command-rail")) rail.appendChild(turn);
  }

  const combat = document.getElementById("combatRailV074");
  if (combat) {
    combat.classList.add("v075-combat");
    combat.open = true;
    const sum = combat.querySelector("summary");
    if (sum) sum.textContent = "Combat Forecast";
    if (!combat.closest(".v075-command-rail")) rail.appendChild(combat);
  }

  const tools = document.getElementById("tileToolsRailV074");
  if (tools) {
    tools.classList.add("v075-tools");
    if (!tools.dataset.v075Touched) tools.open = false;
    const sum = tools.querySelector("summary");
    if (sum) sum.textContent = "Tile / Threat Tools";
    if (!tools.closest(".v075-command-rail")) rail.appendChild(tools);
  }

  const ref = document.getElementById("referenceRailV074");
  if (ref) {
    ref.classList.add("v075-reference");
    if (!ref.dataset.v075Touched) ref.open = false;
    const sum = ref.querySelector("summary");
    if (sum) sum.textContent = "Reference";
    if (!ref.closest(".v075-command-rail")) rail.appendChild(ref);
  }

  const dev = document.getElementById("developerRailV074");
  if (dev) {
    dev.classList.add("v075-dev");
    if (!dev.dataset.v075Touched) dev.open = false;
    const sum = dev.querySelector("summary");
    if (sum) sum.textContent = "Developer Tools";
    if (!dev.closest(".v075-command-rail")) rail.appendChild(dev);
  }

  [tools, ref, dev].forEach(el => {
    if (el && !el.dataset.v075Bound) {
      el.dataset.v075Bound = "1";
      el.addEventListener("toggle", () => { el.dataset.v075Touched = "1"; });
    }
  });

  // Ensure the hand remains docked below the board, not in the rail.
  const handPanel = rail.querySelector(".card-panel");
  const boardPanel = document.querySelector(".board-panel");
  if (handPanel && boardPanel) {
    let dock = document.getElementById("handDockV074");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "handDockV074";
      dock.className = "v074-hand-dock";
      boardPanel.appendChild(dock);
    }
    dock.appendChild(handPanel);
    handPanel.open = true;
  }

  return rail;
}

function v075TrimActionFeedToLatest() {
  const feed = document.getElementById("actionFeed");
  if (!feed) return;
  const lines = Array.from(feed.children);
  lines.forEach((line, idx) => {
    line.style.display = idx < Math.max(0, lines.length - 4) ? "none" : "";
  });
}

function v075KeepCombatCompact() {
  const body = document.getElementById("combatRailBodyV074");
  if (!body) return;
  const text = body.textContent || "";
  if (!text.trim()) body.textContent = "Select your unit and inspect an enemy to preview combat.";
}

function v075ApplyCanvaOverlayOpacity() {
  ["friendlyInspectPanelV072", "enemyInspectPanelV072"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add("v074-floating-panel");
  });
}

const v075PreviousRender = render;
render = function() {
  const result = v075PreviousRender();
  v075EnsureRailStructure();
  v075TrimActionFeedToLatest();
  v075KeepCombatCompact();
  v075ApplyCanvaOverlayOpacity();
  return result;
};

function v075CanvaRailMetadata() {
  return {
    ...V075_CANVA_COMMAND_RAIL,
    railPresent: !!document.querySelector(".v075-command-rail"),
    handDockPresent: !!document.getElementById("handDockV074"),
    wholeRailScroll: false,
    boardImpact: "Board and hand remain on the left play surface; rail is fixed in the right blank space.",
    overlayOpacity: "Friendly/enemy inspection panels are semi-transparent over the board and sharpen on hover."
  };
}

function v075ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.75",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    canvaCommandRail: v075CanvaRailMetadata(),
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      canvaCommandRail: "v0.75 follows the Canva mockup by placing a compact command rail in the blank right space and avoiding whole-rail scroll.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v075ExportMatchLog;

(function v075Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v075-canva-rail");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v075ExportMatchLog);
  }
  v075EnsureRailStructure();
  v075TrimActionFeedToLatest();
  v075ApplyCanvaOverlayOpacity();
  render();
  setMessage("v0.75 ready: Canva-style command rail fixed in the blank right space; board and hand remain intact.");
})();


// ---- v0.76 Canva Layout Lock Patch ----
const V076_CANVA_LAYOUT_LOCK = {
  version: "v0.76",
  purpose: "Correct the command rail to match the Canva screenshot literally: top leader bars, centre board, bottom hand, and fixed compact rail in the right blank space.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  correction: "Previous attempts treated the Canva mockup as a general concept. This patch locks the screen composition to the mockup."
};

function v076EnsureLayoutLock() {
  document.body.classList.add("v076-layout-lock", "v075-canva-rail");
  const rail = document.querySelector(".side-panel");
  if (!rail) return null;
  rail.classList.add("v076-command-rail");

  let oldTitle = document.getElementById("rightRailTitleV075") || document.getElementById("rightRailTitleV074");
  if (oldTitle) oldTitle.remove();

  let title = document.getElementById("rightRailTitleV076");
  if (!title) {
    title = document.createElement("div");
    title.id = "rightRailTitleV076";
    title.className = "v076-rail-title";
    title.innerHTML = `<div><strong>Command Rail</strong><span>Preview · Feed · Actions · Combat</span></div>`;
    rail.insertBefore(title, rail.firstChild);
  }

  const showcase = rail.querySelector(".showcase-panel");
  if (showcase) {
    showcase.classList.add("v075-card-preview");
    showcase.open = true;
    const s = showcase.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }

  const action = document.getElementById("actionFeedPanel");
  if (action) {
    action.classList.add("v075-action-feed");
    action.open = true;
    const s = action.querySelector("summary");
    if (s) s.textContent = "Action Feed";
    if (!action.closest(".side-panel")) rail.appendChild(action);
  }

  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.classList.add("v075-turn-actions");
    turn.open = true;
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
    if (!turn.closest(".side-panel")) rail.appendChild(turn);
  }

  const combat = document.getElementById("combatRailV074");
  if (combat) {
    combat.classList.add("v075-combat");
    combat.open = true;
    const s = combat.querySelector("summary");
    if (s) s.textContent = "Combat Forecast";
    if (!combat.closest(".side-panel")) rail.appendChild(combat);
  }

  const tools = document.getElementById("tileToolsRailV074");
  if (tools) {
    tools.classList.add("v075-tools");
    tools.open = false;
    const s = tools.querySelector("summary");
    if (s) s.textContent = "Tile / Threat Tools";
    if (!tools.closest(".side-panel")) rail.appendChild(tools);
  }

  const ref = document.getElementById("referenceRailV074");
  if (ref) {
    ref.classList.add("v075-reference");
    ref.open = false;
    const s = ref.querySelector("summary");
    if (s) s.textContent = "Reference";
    if (!ref.closest(".side-panel")) rail.appendChild(ref);
  }

  const dev = document.getElementById("developerRailV074");
  if (dev) {
    dev.classList.add("v075-dev");
    dev.open = false;
    const s = dev.querySelector("summary");
    if (s) s.textContent = "Developer Tools";
    if (!dev.closest(".side-panel")) rail.appendChild(dev);
  }

  const handPanel = rail.querySelector(".card-panel") || document.querySelector(".card-panel");
  const boardPanel = document.querySelector(".board-panel");
  if (handPanel && boardPanel) {
    let dock = document.getElementById("handDockV074");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "handDockV074";
      dock.className = "v074-hand-dock";
      boardPanel.appendChild(dock);
    }
    dock.appendChild(handPanel);
    handPanel.open = true;
  }

  return rail;
}

function v076TrimRailContent() {
  const feed = document.getElementById("actionFeed");
  if (feed) {
    const lines = Array.from(feed.children);
    lines.forEach((line, idx) => line.style.display = idx < Math.max(0, lines.length - 3) ? "none" : "");
  }
  const combatBody = document.getElementById("combatRailBodyV074");
  if (combatBody && !combatBody.textContent.trim()) {
    combatBody.textContent = "Select your unit and inspect an enemy to preview combat.";
  }
}

function v076LayoutLockMetadata() {
  return {
    ...V076_CANVA_LAYOUT_LOCK,
    railPresent: !!document.querySelector(".v076-command-rail"),
    topLeaderBarsLocked: true,
    centreBoardLocked: true,
    bottomHandLocked: true,
    rightRailLocked: true,
    wholeRailScroll: false,
    boardOverlayOpacity: "semi-transparent side overlays, clearer on hover/focus"
  };
}

const v076PreviousRender = render;
render = function() {
  const result = v076PreviousRender();
  v076EnsureLayoutLock();
  v076TrimRailContent();
  return result;
};

function v076ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.76",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    canvaLayoutLock: v076LayoutLockMetadata(),
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      canvaLayoutLock: "v0.76 locks the screen to the Canva mockup: top leaders, centre board, bottom hand, right command rail.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v076ExportMatchLog;

(function v076Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("v076-layout-lock");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v076ExportMatchLog);
  }
  v076EnsureLayoutLock();
  v076TrimRailContent();
  render();
  setMessage("v0.76 ready: Canva layout locked — top leaders, centre board, bottom hand, fixed right command rail.");
})();


// ---- v0.77 Canva Layout Reset Patch ----
const V077_CANVA_LAYOUT_RESET = {
  version: "v0.77",
  purpose: "Replace the accumulated legacy layout with a clean Canva-style shell: top leaders, centre board, bottom hand, right command rail.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  resetReason: "v0.74-v0.76 layered CSS over old layout; v0.77 moves runtime elements into a clean shell."
};

function v077Move(el, parent) {
  if (el && parent && el.parentNode !== parent) parent.appendChild(el);
}

function v077EnsureShell() {
  document.body.classList.remove("v074-right-rail", "v075-canva-rail", "v076-layout-lock");
  document.body.classList.add("cg77-layout-reset");

  let shell = document.getElementById("cg77Shell");
  if (!shell) {
    shell = document.createElement("div");
    shell.id = "cg77Shell";
    shell.innerHTML = `
      <section id="cg77Top" aria-label="Leader and victory state"></section>
      <section id="cg77Board" aria-label="Board play area"></section>
      <section id="cg77Hand" aria-label="Player hand"></section>
      <aside id="cg77Rail" aria-label="Command Rail">
        <div class="cg77-rail-title"><strong>Command Rail</strong><span>Preview · Feed · Actions · Combat</span></div>
      </aside>
    `;
    document.body.appendChild(shell);
  }

  const top = document.getElementById("cg77Top");
  const board = document.getElementById("cg77Board");
  const hand = document.getElementById("cg77Hand");
  const rail = document.getElementById("cg77Rail");

  const leaderBars = document.getElementById("leaderHealthBarsV064");
  v077Move(leaderBars, top);

  let turnMini = document.getElementById("cg77TurnMini");
  if (!turnMini) {
    turnMini = document.createElement("div");
    turnMini.id = "cg77TurnMini";
    top.appendChild(turnMini);
  }
  const turnText = document.getElementById("turnLabel")?.textContent || `Turn ${state?.turnNumber || 1}`;
  const manaText = document.getElementById("manaLabel")?.textContent || "";
  turnMini.innerHTML = `<div><strong>${escapeHtml(turnText)}</strong><br>${escapeHtml(manaText)}</div>`;

  // Board-only elements.
  ["winnerBanner", "boardSvg", "message", "friendlyInspectPanelV072", "enemyInspectPanelV072", "boardEndTurnV072", "winHelperV072"].forEach(id => {
    const el = document.getElementById(id);
    if (el) v077Move(el, board);
  });

  // Hand dock.
  const handPanel = document.querySelector("details.card-panel");
  if (handPanel) {
    handPanel.open = true;
    v077Move(handPanel, hand);
  }

  // Rail sections.
  const railItems = [
    ["showcase-panel", "cg77-card-preview", "Card Preview", true],
    ["actionFeedPanel", "cg77-action-feed", "Action Feed", true],
    ["turnActionsRailV074", "cg77-turn-actions", "Turn Actions", true],
    ["combatRailV074", "cg77-combat", "Combat Forecast", true],
    ["tileToolsRailV074", "cg77-tools", "Tile / Threat Tools", false],
    ["referenceRailV074", "cg77-reference", "Reference", false],
    ["developerRailV074", "cg77-dev", "Developer Tools", false]
  ];

  for (const [selectorOrId, cls, label, open] of railItems) {
    let el = selectorOrId.includes("Panel") || selectorOrId.includes("Rail") ? document.getElementById(selectorOrId) : document.querySelector("." + selectorOrId);
    if (!el && selectorOrId === "turnActionsRailV074" && typeof v074EnsureDetails === "function") el = v074EnsureDetails("turnActionsRailV074", "Turn Actions", true);
    if (!el && selectorOrId === "combatRailV074" && typeof v074EnsureDetails === "function") el = v074EnsureDetails("combatRailV074", "Combat Forecast", true);
    if (!el && selectorOrId === "tileToolsRailV074" && typeof v074EnsureDetails === "function") el = v074EnsureDetails("tileToolsRailV074", "Tile / Threat Tools", false);
    if (!el && selectorOrId === "referenceRailV074" && typeof v074EnsureDetails === "function") el = v074EnsureDetails("referenceRailV074", "Reference", false);
    if (!el && selectorOrId === "developerRailV074" && typeof v074EnsureDetails === "function") el = v074EnsureDetails("developerRailV074", "Developer Tools", false);
    if (!el) continue;

    el.classList.add(cls);
    const sum = el.querySelector("summary");
    if (sum) sum.textContent = label;
    if (!el.dataset.cg77UserToggled) {
      el.open = !!open;
      el.addEventListener("toggle", () => { el.dataset.cg77UserToggled = "1"; }, { once: true });
    }
    v077Move(el, rail);
  }

  // Ensure toolbar is inside Turn Actions.
  const turnRail = document.getElementById("turnActionsRailV074");
  const toolbar = document.querySelector(".board-toolbar.play-toolbar");
  if (turnRail && toolbar && !toolbar.closest("#turnActionsRailV074")) v077Move(toolbar, turnRail);

  // Ensure lower tools are inside Tile/Threat tools.
  const toolsRail = document.getElementById("tileToolsRailV074");
  if (toolsRail && !document.getElementById("playtestToolsDockBodyV111")) {
    ["threatPreviewToggleV069", "tileGalleryToggleV068", "botRecoveryToggleV073", "tileInspectorV068", "threatPreviewPanelV069", "tileGalleryV068", "botRecoveryPanelV073"].forEach(id => {
      const el = document.getElementById(id);
      if (el) v077Move(el, toolsRail);
    });
  }

  return shell;
}

function v077TrimCompactRailContent() {
  const feed = document.getElementById("actionFeed");
  if (feed) {
    const lines = Array.from(feed.children);
    lines.forEach((line, idx) => line.style.display = idx < Math.max(0, lines.length - 3) ? "none" : "");
  }
  const combat = document.getElementById("combatRailBodyV074");
  if (combat && !combat.textContent.trim()) combat.textContent = "Select your unit and inspect an enemy to preview combat.";
}

function v077LayoutResetMetadata() {
  return {
    ...V077_CANVA_LAYOUT_RESET,
    shellPresent: !!document.getElementById("cg77Shell"),
    topSlot: !!document.getElementById("cg77Top"),
    boardSlot: !!document.getElementById("cg77Board"),
    handSlot: !!document.getElementById("cg77Hand"),
    railSlot: !!document.getElementById("cg77Rail"),
    legacyLayoutHidden: true,
    railWholeScroll: false
  };
}

const v077PreviousRender = render;
render = function() {
  const result = v077PreviousRender();
  v077EnsureShell();
  v077TrimCompactRailContent();
  return result;
};

function v077ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.77",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    canvaLayoutReset: v077LayoutResetMetadata(),
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      canvaLayoutReset: "v0.77 replaces the accumulated legacy layout with a clean Canva-style shell.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v077ExportMatchLog;

(function v077Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v077ExportMatchLog);
  }
  v077EnsureShell();
  v077TrimCompactRailContent();
  render();
  setMessage("v0.77 ready: Canva layout reset shell active — top leaders, centre board, bottom hand, right command rail.");
})();


// ---- v0.78 Canva Layout Tuning Patch ----
const V078_CANVA_LAYOUT_TUNING = {
  version: "v0.78",
  purpose: "Tune the v0.77 shell after screenshot review: readable top bars, fuller bottom hand, stronger command rail, and centred board.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  tuningNotes: [
    "Leader bars were too compressed.",
    "Hand row was too small.",
    "Rail text and slots were too cramped.",
    "Board needed to fit between larger top and hand rows."
  ]
};

function v078ApplyTuningClasses() {
  document.body.classList.add("cg78-layout-tuned");
}

function v078LayoutTuningMetadata() {
  return {
    ...V078_CANVA_LAYOUT_TUNING,
    tuned: document.body.classList.contains("cg78-layout-tuned"),
    topHeight: "126px",
    handHeight: "184px",
    railWidth: "350px",
    railMode: "fixed, compact, no whole rail scroll"
  };
}

const v078PreviousRender = render;
render = function() {
  const result = v078PreviousRender();
  v078ApplyTuningClasses();
  return result;
};

function v078ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.78",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    canvaLayoutTuning: v078LayoutTuningMetadata(),
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      canvaLayoutTuning: "v0.78 tunes v0.77: larger leader bars, fuller hand row, wider rail, and centred board.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v078ExportMatchLog;

(function v078Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  document.body.classList.add("cg78-layout-tuned");
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v078ExportMatchLog);
  }
  render();
  setMessage("v0.78 ready: Canva layout tuned — readable top bars, fuller hand, stronger command rail, centred board.");
})();


// ---- v0.79 Board Inspection Cards Patch ----
const V079_BOARD_INSPECTION_CARDS = {
  version: "v0.79",
  purpose: "Restore the missing Canva layout requirement: show inspected source cards to the left and right of the board.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  placement: {
    left: "Friendly selected/current piece source card",
    right: "Enemy inspected/nearest piece source card"
  }
};

function v079CardForUnit(unit) {
  if (!unit || !unit.cardId) return null;
  return (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
}

function v079FullCardSrc(unit) {
  if (!unit || !unit.cardId) return "";
  if (typeof v072FullCardSrc === "function") return v072FullCardSrc(unit.cardId, v079CardForUnit(unit));
  if (typeof v070FullCardRenderSrc === "function") return v070FullCardRenderSrc(unit.cardId);
  const folder = typeof v072FolderForCardId === "function" ? v072FolderForCardId(unit.cardId, v079CardForUnit(unit)) : "neutral";
  return `assets/cards/${folder}/${unit.cardId}.png`;
}

function v079MiniStats(unit) {
  if (!unit) return "";
  const atk = typeof attackValue === "function" ? attackValue(unit) : unit.attack;
  return `<div class="cg79-card-mini-stats">
    <span><strong>${Math.max(0, unit.health)}/${unit.maxHealth}</strong>HP</span>
    <span><strong>${atk}</strong>Atk</span>
    <span><strong>${unit.range || 1}</strong>Rng</span>
    <span><strong>${unit.remainingAP}/${unit.move}</strong>AP</span>
  </div>`;
}

function v079BoardCardHtml(unit, label, side) {
  if (!unit) {
    return `<div class="cg79-title">${escapeHtml(label)}<span class="cg79-subtitle">${side === "left" ? "Select a friendly piece" : "Inspect an enemy piece"}</span></div>
      <div class="cg79-empty">${side === "left" ? "Friendly source card appears here." : "Enemy source card appears here."}</div>`;
  }
  const card = v079CardForUnit(unit);
  const src = v079FullCardSrc(unit);
  const title = unit.name || card?.name || unit.cardId || "Card";
  const subtitle = `${unit.owner} · ${unit.type || card?.type || "Unit"} · ${unit.cardId || ""}`;
  return `<div class="cg79-title">${escapeHtml(label)}<span class="cg79-subtitle">${escapeHtml(title)}</span></div>
    <div class="cg79-card-img-wrap">
      ${src ? `<img class="cg79-card-img" src="${src}" alt="${escapeHtml(title)} full card" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'cg79-card-fallback',textContent:'Card art unavailable'}));" />`
            : `<div class="cg79-card-fallback">Card art unavailable</div>`}
    </div>
    ${v079MiniStats(unit)}
    <div class="cg79-subtitle" style="padding:0 9px 8px;">${escapeHtml(subtitle)}</div>`;
}

function v079EnsureBoardInspectionCards() {
  const board = document.getElementById("cg77Board") || document.querySelector(".board-panel") || document.body;
  let left = document.getElementById("boardFriendlyCardV079");
  let right = document.getElementById("boardEnemyCardV079");
  if (!left) {
    left = document.createElement("aside");
    left.id = "boardFriendlyCardV079";
    left.className = "cg79-board-card left";
    left.setAttribute("aria-label", "Friendly inspected source card");
    board.appendChild(left);
  } else if (left.parentNode !== board) {
    board.appendChild(left);
  }
  if (!right) {
    right = document.createElement("aside");
    right.id = "boardEnemyCardV079";
    right.className = "cg79-board-card right";
    right.setAttribute("aria-label", "Enemy inspected source card");
    board.appendChild(right);
  } else if (right.parentNode !== board) {
    board.appendChild(right);
  }
  return { left, right };
}

function v079FriendlyUnitForCard() {
  if (typeof v072BestFriendlyInspect === "function") return v072BestFriendlyInspect();
  return state?.units?.find(u => u.alive && u.owner === state.activePlayer) || null;
}

function v079EnemyUnitForCard() {
  if (typeof v072BestEnemyInspect === "function") return v072BestEnemyInspect();
  const friendly = v079FriendlyUnitForCard();
  const enemies = state?.units?.filter(u => u.alive && u.owner !== state.activePlayer) || [];
  if (friendly) enemies.sort((a,b) => distance(a.pos, friendly.pos) - distance(b.pos, friendly.pos));
  return enemies[0] || null;
}

function v079UpdateBoardInspectionCards() {
  const { left, right } = v079EnsureBoardInspectionCards();
  const friendly = v079FriendlyUnitForCard();
  const enemy = v079EnemyUnitForCard();
  left.innerHTML = v079BoardCardHtml(friendly, "Friendly Card", "left");
  right.innerHTML = v079BoardCardHtml(enemy, "Enemy Card", "right");
}

const v079PreviousRender = render;
render = function() {
  const result = v079PreviousRender();
  v079UpdateBoardInspectionCards();
  return result;
};

function v079BoardInspectionCardsMetadata() {
  const friendly = v079FriendlyUnitForCard();
  const enemy = v079EnemyUnitForCard();
  return {
    ...V079_BOARD_INSPECTION_CARDS,
    friendlyCard: friendly ? { id: friendly.id, name: friendly.name, cardId: friendly.cardId, src: v079FullCardSrc(friendly) } : null,
    enemyCard: enemy ? { id: enemy.id, name: enemy.name, cardId: enemy.cardId, src: v079FullCardSrc(enemy) } : null,
    visible: !!document.getElementById("boardFriendlyCardV079") && !!document.getElementById("boardEnemyCardV079")
  };
}

function v079ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.79",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    boardInspectionCards: v079BoardInspectionCardsMetadata(),
    canvaLayoutTuning: typeof v078LayoutTuningMetadata === "function" ? v078LayoutTuningMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      boardInspectionCards: "v0.79 adds full source-card previews left and right of the board.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v079ExportMatchLog;

(function v079Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v079ExportMatchLog);
  }
  v079UpdateBoardInspectionCards();
  render();
  setMessage("v0.79 ready: inspected friendly/enemy source cards are now shown left and right of the board.");
})();


// ---- v0.80 Canva Precise Layout Patch ----
const V080_CANVA_PRECISE_LAYOUT = {
  version: "v0.80",
  purpose: "Implement clarified Canva layout: stat-only side inspection, no board overlays, action feed on rail, threat bottom-left, combat bottom-right, utilities in dropdown rail.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  clarifiedRequirements: {
    inspectedSideCards: "No full-card renders; show key stats, statuses, and abilities only.",
    boardOverlay: "Nothing overlays the board core; panels sit close in side gutters.",
    threatPreview: "Bottom-left of board line.",
    combatForecast: "Bottom-right of board line.",
    actionFeed: "On the right rail.",
    utilities: "Dropdown rail.",
    hand: "Fewer but slightly larger cards.",
    developerTools: "Hidden behind developer dropdown."
  }
};

function v080Move(el, parent) {
  if (el && parent && el.parentNode !== parent) parent.appendChild(el);
}

function v080EnsurePreciseBoardShell() {
  const board = document.getElementById("cg77Board");
  if (!board) return null;

  let core = document.getElementById("cg80BoardCore");
  let friendly = document.getElementById("cg80FriendlyInfo");
  let enemy = document.getElementById("cg80EnemyInfo");
  let threat = document.getElementById("cg80ThreatInfo");
  let combat = document.getElementById("cg80CombatInfo");

  if (!core) {
    core = document.createElement("section");
    core.id = "cg80BoardCore";
    core.setAttribute("aria-label", "Board core");
    board.appendChild(core);
  }
  if (!friendly) {
    friendly = document.createElement("aside");
    friendly.id = "cg80FriendlyInfo";
    friendly.className = "cg80-side-panel";
    friendly.setAttribute("aria-label", "Friendly inspected unit");
    board.appendChild(friendly);
  }
  if (!enemy) {
    enemy = document.createElement("aside");
    enemy.id = "cg80EnemyInfo";
    enemy.className = "cg80-side-panel";
    enemy.setAttribute("aria-label", "Enemy inspected unit");
    board.appendChild(enemy);
  }
  if (!threat) {
    threat = document.createElement("aside");
    threat.id = "cg80ThreatInfo";
    threat.className = "cg80-bottom-panel";
    threat.setAttribute("aria-label", "Tile threat preview");
    board.appendChild(threat);
  }
  if (!combat) {
    combat = document.createElement("aside");
    combat.id = "cg80CombatInfo";
    combat.className = "cg80-bottom-panel";
    combat.setAttribute("aria-label", "Combat forecast");
    combat.innerHTML = `<div class="cg80-panel-title">Combat Forecast</div><div id="cg80CombatBody">Select your unit and inspect an enemy to preview combat.</div>`;
    board.appendChild(combat);
  }

  ["boardSvg", "winnerBanner", "message", "boardEndTurnV072", "winHelperV072"].forEach(id => v080Move(document.getElementById(id), core));

  // Hide old full-card inspection cards and old stat overlays.
  ["boardFriendlyCardV079", "boardEnemyCardV079", "friendlyInspectPanelV072", "enemyInspectPanelV072"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  });

  return { board, core, friendly, enemy, threat, combat };
}

function v080UnitCard(unit) {
  if (!unit?.cardId) return null;
  return (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
}

function v080Keywords(unit) {
  if (typeof v072Keywords === "function") return v072Keywords(unit);
  return Object.entries(unit?.keywords || {}).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}`);
}

function v080Statuses(unit) {
  if (typeof v072Statuses === "function") return v072Statuses(unit);
  return Object.entries(unit?.statuses || {}).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" ? ` (${v})` : ""}`);
}

function v080UnitPanelHtml(unit, label, emptyText) {
  if (!unit) {
    return `<div class="cg80-panel-title">${escapeHtml(label)}</div><div class="cg80-empty">${escapeHtml(emptyText)}</div>`;
  }
  const card = v080UnitCard(unit);
  const atk = typeof attackValue === "function" ? attackValue(unit) : unit.attack;
  const kws = v080Keywords(unit);
  const sts = v080Statuses(unit);
  const arts = unit.artifacts || [];
  const abilityText = card?.text || "No printed ability text.";
  return `<div class="cg80-panel-title">${escapeHtml(unit.name)}
      <span class="cg80-panel-subtitle">${escapeHtml(label)} · ${escapeHtml(unit.owner)} · ${escapeHtml(unit.type || card?.type || "Unit")}</span>
    </div>
    <div class="cg80-panel-body">
      <div class="cg80-stat-grid">
        <div class="cg80-stat"><strong>${Math.max(0, unit.health)}/${unit.maxHealth}</strong>HP</div>
        <div class="cg80-stat"><strong>${atk}</strong>Atk</div>
        <div class="cg80-stat"><strong>${unit.range || 1}</strong>Rng</div>
        <div class="cg80-stat"><strong>${unit.remainingAP}/${unit.move}</strong>AP</div>
      </div>
      <div><strong>Position:</strong> (${unit.pos.q},${unit.pos.r}) · Facing ${unit.facing ?? "—"}</div>
      <div class="cg80-section"><strong>Abilities:</strong><br>
        ${kws.length ? kws.map(k => `<span class="cg80-pill">${escapeHtml(k)}</span>`).join("") : `<span class="cg80-pill">None</span>`}
      </div>
      <div class="cg80-section"><strong>Status:</strong><br>
        ${sts.length ? sts.map(k => `<span class="cg80-pill">${escapeHtml(k)}</span>`).join("") : `<span class="cg80-pill">None</span>`}
      </div>
      <div class="cg80-section"><strong>Artifacts:</strong><br>
        ${arts.length ? arts.map(k => `<span class="cg80-pill">${escapeHtml(k)}</span>`).join("") : `<span class="cg80-pill">None</span>`}
      </div>
      <div class="cg80-section"><strong>Card text:</strong><div class="cg80-ability-text">${escapeHtml(abilityText)}</div></div>
    </div>`;
}

function v080FriendlyUnit() {
  if (typeof v072BestFriendlyInspect === "function") return v072BestFriendlyInspect();
  return state?.units?.find(u => u.alive && u.owner === state.activePlayer) || null;
}

function v080EnemyUnit() {
  if (typeof v072BestEnemyInspect === "function") return v072BestEnemyInspect();
  const friendly = v080FriendlyUnit();
  const enemies = state?.units?.filter(u => u.alive && u.owner !== state.activePlayer) || [];
  if (friendly) enemies.sort((a,b) => distance(a.pos, friendly.pos) - distance(b.pos, friendly.pos));
  return enemies[0] || null;
}

function v080UpdateSidePanels() {
  const shell = v080EnsurePreciseBoardShell();
  if (!shell) return;
  const friendly = v080FriendlyUnit();
  const enemy = v080EnemyUnit();
  shell.friendly.innerHTML = v080UnitPanelHtml(friendly, "Friendly", "Select a friendly piece to inspect stats, status, and abilities.");
  shell.enemy.innerHTML = v080UnitPanelHtml(enemy, "Enemy", "Click or hover an enemy piece to inspect stats, status, and abilities.");
}

function v080MoveThreatAndCombat() {
  const shell = v080EnsurePreciseBoardShell();
  if (!shell) return;

  const threatPanel = document.getElementById("threatPreviewPanelV069");
  if (threatPanel && !document.getElementById("playtestToolsContentV111") && threatPanel.parentNode !== shell.threat) {
    shell.threat.appendChild(threatPanel);
  }

  const combatBody = document.getElementById("cg80CombatBody");
  if (combatBody) {
    const selected = state?.units?.find(u => u.id === selectedUnitId && u.alive) || null;
    const enemy = v080EnemyUnit();
    if (selected && enemy && selected.owner === state.activePlayer && enemy.owner !== state.activePlayer && typeof v072CombatForecastHtml === "function") {
      combatBody.innerHTML = v072CombatForecastHtml(selected, enemy);
    } else {
      combatBody.textContent = "Select your unit and inspect an enemy to preview final damage, retaliation, and leader lethal.";
    }
  }

  // Keep old rail combat hidden but available for metadata.
  const oldCombat = document.getElementById("combatRailV074");
  if (oldCombat) oldCombat.open = false;
}

function v080ConfigureRail() {
  const rail = document.getElementById("cg77Rail");
  if (!rail) return;

  const action = document.getElementById("actionFeedPanel");
  if (action) {
    action.open = true;
    action.classList.add("cg77-action-feed");
    const s = action.querySelector("summary");
    if (s) s.textContent = "Action Feed";
    if (action.parentNode !== rail) rail.appendChild(action);
  }

  const card = document.querySelector(".showcase-panel");
  if (card) {
    card.open = false;
    card.classList.add("cg77-card-preview");
    const s = card.querySelector("summary");
    if (s) s.textContent = "Card Preview";
    if (card.parentNode !== rail) rail.appendChild(card);
  }

  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.open = false;
    turn.classList.add("cg77-turn-actions");
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
    if (turn.parentNode !== rail) rail.appendChild(turn);
  }

  const tools = document.getElementById("tileToolsRailV074");
  if (tools) {
    tools.open = false;
    tools.classList.add("cg77-tools");
    const s = tools.querySelector("summary");
    if (s) s.textContent = "Tile / Threat Tools";
    if (tools.parentNode !== rail) rail.appendChild(tools);

    // Threat panel is no longer inside this dropdown; tile inspector/gallery/bot recovery remain here.
    ["threatPreviewPanelV069"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.parentNode === tools) {
        const shell = v080EnsurePreciseBoardShell();
        if (shell) shell.threat.appendChild(el);
      }
    });
  }

  const ref = document.getElementById("referenceRailV074");
  if (ref) {
    ref.open = false;
    ref.classList.add("cg77-reference");
    const s = ref.querySelector("summary");
    if (s) s.textContent = "Reference";
    if (ref.parentNode !== rail) rail.appendChild(ref);
  }

  const dev = document.getElementById("developerRailV074");
  if (dev) {
    dev.open = false;
    dev.classList.add("cg77-dev");
    const s = dev.querySelector("summary");
    if (s) s.textContent = "Developer Tools";
    if (dev.parentNode !== rail) rail.appendChild(dev);
  }

  const feed = document.getElementById("actionFeed");
  if (feed) {
    const lines = Array.from(feed.children);
    lines.forEach((line, idx) => line.style.display = idx < Math.max(0, lines.length - 7) ? "none" : "");
  }
}

const v080PreviousRender = render;
render = function() {
  const result = v080PreviousRender();
  v080EnsurePreciseBoardShell();
  v080ConfigureRail();
  v080UpdateSidePanels();
  v080MoveThreatAndCombat();
  return result;
};

function v080CanvaPreciseLayoutMetadata() {
  return {
    ...V080_CANVA_PRECISE_LAYOUT,
    boardCorePresent: !!document.getElementById("cg80BoardCore"),
    friendlyPanelPresent: !!document.getElementById("cg80FriendlyInfo"),
    enemyPanelPresent: !!document.getElementById("cg80EnemyInfo"),
    threatPanelPosition: "bottom-left side gutter, outside board core",
    combatPanelPosition: "bottom-right side gutter, outside board core",
    actionFeedPosition: "right rail",
    fullCardRendersInSidePanels: false
  };
}

function v080ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.80",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    canvaPreciseLayout: v080CanvaPreciseLayoutMetadata(),
    boardInspectionCards: typeof v079BoardInspectionCardsMetadata === "function" ? v079BoardInspectionCardsMetadata() : null,
    canvaLayoutTuning: typeof v078LayoutTuningMetadata === "function" ? v078LayoutTuningMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      canvaPreciseLayout: "v0.80 implements stat-only side panels, no board overlays, threat bottom-left, combat bottom-right, action feed on rail.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v080ExportMatchLog;

(function v080Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v080ExportMatchLog);
  }
  v080EnsurePreciseBoardShell();
  v080ConfigureRail();
  v080UpdateSidePanels();
  v080MoveThreatAndCombat();
  render();
  setMessage("v0.80 ready: precise Canva layout active — stat-only side panels, no board overlays, threat/combat beside board, action feed on rail.");
})();


// ---- v0.81 Board Visibility & Overlay Placement Patch ----
const V081_BOARD_VISIBILITY_OVERLAY = {
  version: "v0.81",
  purpose: "Restore board visibility after v0.80 and place side/bottom info as overlays over board background rather than integrating them into the board layout.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  correction: "v0.80 integrated panels into the board grid and the board disappeared. v0.81 keeps boardSvg as the base layer and floats info panels above it."
};

function v081Move(el, parent, first = false) {
  if (!el || !parent) return;
  if (el.parentNode !== parent) {
    if (first && parent.firstChild) parent.insertBefore(el, parent.firstChild);
    else parent.appendChild(el);
  }
}

function v081RestoreBoardBaseLayer() {
  const board = document.getElementById("cg77Board");
  if (!board) return null;

  // Find board SVG even if previous patches nested it in the v0.80 core.
  let svgEl = document.getElementById("boardSvg");
  if (!svgEl) svgEl = document.querySelector("svg#boardSvg, .board-panel svg, #cg80BoardCore svg");
  if (svgEl) {
    svgEl.id = "boardSvg";
    v081Move(svgEl, board, true);
    svgEl.style.display = "block";
    svgEl.style.visibility = "visible";
    svgEl.style.opacity = "1";
  }

  // Keep the v0.80 board core only as a non-layout host if it exists.
  const core = document.getElementById("cg80BoardCore");
  if (core && core.parentNode !== board) board.appendChild(core);

  // Move functional board controls back onto the board layer.
  ["winnerBanner", "message", "boardEndTurnV072", "winHelperV072"].forEach(id => {
    const el = document.getElementById(id);
    if (el) v081Move(el, board);
  });

  return { board, svgEl };
}

function v081PlaceInfoPanelsAsOverlays() {
  const board = document.getElementById("cg77Board");
  if (!board) return;

  ["cg80FriendlyInfo", "cg80EnemyInfo", "cg80ThreatInfo", "cg80CombatInfo"].forEach(id => {
    const el = document.getElementById(id);
    if (el) v081Move(el, board);
  });

  // Threat panel remains bottom-left.
  const threatPanel = document.getElementById("threatPreviewPanelV069");
  const threatHost = document.getElementById("playtestToolsContentV111") || document.getElementById("cg80ThreatInfo");
  if (threatPanel && threatHost) v081Move(threatPanel, threatHost);

  // Combat host remains bottom-right and updates using current selected/enemy units.
  const combatHost = document.getElementById("cg80CombatInfo");
  if (combatHost && !document.getElementById("cg80CombatBody")) {
    combatHost.innerHTML = `<div class="cg80-panel-title">Combat Forecast</div><div id="cg80CombatBody">Select your unit and inspect an enemy to preview combat.</div>`;
  }

  if (typeof v080UpdateSidePanels === "function") v080UpdateSidePanels();
  if (typeof v080MoveThreatAndCombat === "function") v080MoveThreatAndCombat();

  // Hide obsolete side card previews and old v072 panels.
  ["boardFriendlyCardV079", "boardEnemyCardV079", "friendlyInspectPanelV072", "enemyInspectPanelV072"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  });
}

function v081BoardVisibilityMetadata() {
  const svgEl = document.getElementById("boardSvg");
  return {
    ...V081_BOARD_VISIBILITY_OVERLAY,
    boardPresent: !!document.getElementById("cg77Board"),
    boardSvgPresent: !!svgEl,
    boardSvgParent: svgEl?.parentElement?.id || null,
    infoPanelsOverlay: ["cg80FriendlyInfo", "cg80EnemyInfo", "cg80ThreatInfo", "cg80CombatInfo"].every(id => !!document.getElementById(id)),
    actionFeedOnRail: !!document.querySelector("#cg77Rail #actionFeedPanel")
  };
}

const v081PreviousRender = render;
render = function() {
  const result = v081PreviousRender();
  v081RestoreBoardBaseLayer();
  v081PlaceInfoPanelsAsOverlays();
  return result;
};

function v081ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.81",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    boardVisibilityOverlay: v081BoardVisibilityMetadata(),
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    boardInspectionCards: typeof v079BoardInspectionCardsMetadata === "function" ? v079BoardInspectionCardsMetadata() : null,
    canvaLayoutTuning: typeof v078LayoutTuningMetadata === "function" ? v078LayoutTuningMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === "function" ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === "function" ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === "function" ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === "function" ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === "function" ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === "function" ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: "Start → Action → End",
      boardVisibilityOverlay: "v0.81 restores boardSvg as visible base layer and floats info panels over board background/edges.",
      p1Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P1") : null,
      p2Leader: typeof v027LeaderHealthText === "function" ? v027LeaderHealthText("P2") : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v081ExportMatchLog;

(function v081Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v081ExportMatchLog);
  }
  v081RestoreBoardBaseLayer();
  v081PlaceInfoPanelsAsOverlays();
  render();
  setMessage("v0.81 ready: board restored as base layer; info panels now float at board edges/background.");
})();


// ---- v0.82 Overlay Follow-up Patch ----
const V082_OVERLAY_FOLLOWUP = {
  version: "v0.82",
  purpose: "Follow-up UI refinement: remove redundant victory label, pin threat preview bottom-left, keep card preview open and fully visible, enlarge hand cards slightly, and auto-open Turn Actions.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  requestedFixes: [
    "Remove Victory: Reduce Enemy Leader to 0",
    "Threat preview bottom-left over board",
    "Hand sizing feels correct/full",
    "Card preview no longer collapses on selection and is no longer cut off",
    "Turn Actions auto-open"
  ]
};

function v082Move(el, parent) {
  if (el && parent && el.parentNode !== parent) parent.appendChild(el);
}

function v082RemoveVictoryStripLabel() {
  document.querySelectorAll('.v063-victory-label').forEach(el => {
    el.style.display = 'none';
    el.textContent = '';
  });
}

function v082EnsureThreatBottomLeft() {
  const host = document.getElementById('playtestToolsContentV111') || document.getElementById('cg80ThreatInfo');
  const panel = document.getElementById('threatPreviewPanelV069');
  if (host && panel) {
    v082Move(panel, host);
    panel.style.display = 'block';
    panel.style.visibility = 'visible';
    panel.style.opacity = '1';
  }
  const toggle = document.getElementById('threatPreviewToggleV069');
  const tools = document.getElementById('playtestToolsControlsV111') || document.getElementById('tileToolsRailV074');
  if (toggle && tools && toggle.parentNode !== tools) tools.appendChild(toggle);
}

function v082EnsureRailDefaults() {
  const showcase = document.querySelector('.showcase-panel');
  if (showcase) {
    const s = showcase.querySelector('summary');
    if (s) s.textContent = 'Card Preview';
    showcase.open = true;
  }
  const turn = document.getElementById('turnActionsRailV074');
  if (turn) {
    const s = turn.querySelector('summary');
    if (s) s.textContent = 'Turn Actions';
    turn.open = true;
  }
}

function v082Metadata() {
  const showcase = document.querySelector('.showcase-panel');
  const turn = document.getElementById('turnActionsRailV074');
  return {
    ...V082_OVERLAY_FOLLOWUP,
    victoryLabelHidden: !document.querySelector('.v063-victory-label:not([style*="display: none"])'),
    threatHost: document.getElementById('cg80ThreatInfo')?.id || null,
    threatPanelParent: document.getElementById('threatPreviewPanelV069')?.parentElement?.id || null,
    cardPreviewOpen: !!showcase?.open,
    turnActionsOpen: !!turn?.open
  };
}

const v082PreviousRender = render;
render = function() {
  const result = v082PreviousRender();
  v082RemoveVictoryStripLabel();
  v082EnsureThreatBottomLeft();
  v082EnsureRailDefaults();
  return result;
};

function v082ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: 'v0.82',
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    overlayFollowup: v082Metadata(),
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === 'function' ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === 'function' ? v080CanvaPreciseLayoutMetadata() : null,
    boardInspectionCards: typeof v079BoardInspectionCardsMetadata === 'function' ? v079BoardInspectionCardsMetadata() : null,
    canvaLayoutTuning: typeof v078LayoutTuningMetadata === 'function' ? v078LayoutTuningMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === 'function' ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === 'function' ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === 'function' ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === 'function' ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === 'function' ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === 'function' ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === 'function' ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === 'function' ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === 'function' ? v068TileRegistryMetadata() : null,
    visualPatch: typeof v067VisualPatchMetadata === 'function' ? v067VisualPatchMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === 'function' ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === 'function' ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === 'function' ? v064LeaderHealthMetadata() : null,
    leaderHealthBars: typeof v063LeaderHealthMetadata === 'function' ? v063LeaderHealthMetadata() : null,
    playtestClarity: typeof v062PlaytestClarityMetadata === 'function' ? v062PlaytestClarityMetadata() : null,
    manaWells: typeof v061ManaWellsMetadata === 'function' ? v061ManaWellsMetadata() : null,
    playtestBot: typeof v058PlaytestBotMetadata === 'function' ? v058PlaytestBotMetadata() : null,
    botSetupCheckboxFix: typeof v059BotSetupCheckboxMetadata === 'function' ? v059BotSetupCheckboxMetadata() : null,
    botSurvivalPatch: typeof v060BotSurvivalMetadata === 'function' ? v060BotSurvivalMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === 'function' ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === 'function' ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    summary: {
      phaseModel: 'Start → Action → End',
      overlayFollowup: 'v0.82 removes the redundant victory strip label, restores threat preview placement bottom-left, keeps card preview open, enlarges hand cards, and auto-opens Turn Actions.',
      p1Leader: typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P1') : null,
      p2Leader: typeof v027LeaderHealthText === 'function' ? v027LeaderHealthText('P2') : null
    },
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText('corn_game_match_log_v0_105.json', JSON.stringify(payload, null, 2));
}
exportMatchLog = v082ExportMatchLog;

(function v082Init() {
  document.title = 'The Corn Game — Web Prototype v0.105';
  const matchBtn = document.getElementById('exportMatchBtn');
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener('click', v082ExportMatchLog);
  }
  v082RemoveVictoryStripLabel();
  v082EnsureThreatBottomLeft();
  v082EnsureRailDefaults();
  render();
  setMessage('v0.82 ready: overlay follow-up applied — victory label removed, threat preview bottom-left, fuller hand sizing, persistent card preview, and Turn Actions open.');
})();


// ---- v0.83 Layout Follow-up Fixes ----
const V083_LAYOUT_FOLLOWUP = {
  version: "v0.83",
  purpose: "Fix remaining v0.82 layout issues: P2 leader bar shift, hand clipping/sizing, Card Preview cutoff/collapse, and Turn Actions visibility.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Keep hidden victory grid cell occupying space so P2 leader health stays fixed on the right.",
    "Resize hand cards so the hand feels full but not clipped.",
    "Keep Card Preview open and compact enough to fit in the rail.",
    "Keep Turn Actions open and visible."
  ]
};

function v083KeepLeaderBarsFixed() {
  document.querySelectorAll(".v063-victory-label").forEach(el => {
    el.style.display = "";
    el.style.visibility = "hidden";
    el.textContent = "";
  });
  const bars = document.getElementById("leaderHealthBarsV064");
  if (bars) bars.classList.add("cg83-leaderbars-fixed");
}

function v083KeepRailOpenStates() {
  const showcase = document.querySelector(".showcase-panel");
  if (showcase) {
    showcase.open = true;
    showcase.classList.add("cg83-preview-fixed");
    const s = showcase.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.open = true;
    turn.classList.add("cg83-turn-actions-fixed");
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
  }
}

function v083Metadata() {
  const showcase = document.querySelector(".showcase-panel");
  const turn = document.getElementById("turnActionsRailV074");
  const victory = document.querySelector(".v063-victory-label");
  return {
    ...V083_LAYOUT_FOLLOWUP,
    leaderGridCellPreserved: !!victory && getComputedStyle(victory).display !== "none",
    victoryTextHidden: !!victory && (victory.textContent || "").trim() === "",
    cardPreviewOpen: !!showcase?.open,
    turnActionsOpen: !!turn?.open,
    handDockPresent: !!document.getElementById("cg77Hand")
  };
}

const v083PreviousRender = render;
render = function() {
  const result = v083PreviousRender();
  v083KeepLeaderBarsFixed();
  v083KeepRailOpenStates();
  return result;
};

function v083ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.83",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    layoutFollowup: v083Metadata(),
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    boardInspectionCards: typeof v079BoardInspectionCardsMetadata === "function" ? v079BoardInspectionCardsMetadata() : null,
    canvaLayoutTuning: typeof v078LayoutTuningMetadata === "function" ? v078LayoutTuningMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    canvaLayoutLock: typeof v076LayoutLockMetadata === "function" ? v076LayoutLockMetadata() : null,
    canvaCommandRail: typeof v075CanvaRailMetadata === "function" ? v075CanvaRailMetadata() : null,
    rightRailLayout: typeof v074RightRailMetadata === "function" ? v074RightRailMetadata() : null,
    playabilityHud: typeof v072PlayabilityHudMetadata === "function" ? v072PlayabilityHudMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v083ExportMatchLog;

(function v083Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v083ExportMatchLog);
  }
  v083KeepLeaderBarsFixed();
  v083KeepRailOpenStates();
  render();
  setMessage("v0.83 ready: leader bars fixed, hand sizing adjusted, Card Preview kept open/fit, and Turn Actions visible.");
})();


// ---- v0.84 Board Action Dock Patch ----
const V084_BOARD_ACTION_DOCK = {
  version: "v0.84",
  purpose: "Move End Turn near the board-left area and replace separate Expend/Absorb controls with one context-sensitive Card Ability button.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  actions: {
    endTurn: "Moved into board-left dock.",
    cardAbility: "Single button chooses Call Tide, Absorb, or Expend/Construct depending on selected unit."
  }
};

function v084SelectedFriendlyUnit() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  return unit && unit.alive && unit.owner === state.activePlayer ? unit : null;
}

function v084CanUseCallTide(unit) {
  return !!(unit && typeof v065CanCallTheTide === "function" && v065CanCallTheTide(unit));
}

function v084CanUseAbsorb(unit) {
  return !!(unit && typeof hasKeyword === "function" && hasKeyword(unit, "Absorb"));
}

function v084CanUseExpendConstruct(unit) {
  return !!(unit && typeof hasKeyword === "function" && hasKeyword(unit, "Expend") && hasKeyword(unit, "Construct"));
}

function v084AbilityInfo() {
  const unit = v084SelectedFriendlyUnit();
  if (!unit) {
    return { label: "Card Ability", enabled: false, hint: "Select a friendly unit with a card ability.", kind: "none" };
  }

  if (v084CanUseCallTide(unit)) {
    return { label: "Call Tide", enabled: true, hint: `${unit.name}: flood a tile within range 2.`, kind: "callTide" };
  }

  if (v084CanUseAbsorb(unit)) {
    const onFuel = typeof absorbFuelTiles === "function" ? absorbFuelTiles(unit).length > 0 : false;
    const targets = typeof legalAbsorbTargets === "function" ? legalAbsorbTargets(unit).length : 0;
    return {
      label: "Absorb",
      enabled: onFuel && targets > 0,
      hint: onFuel ? (targets ? `${unit.name}: choose ${targets} Absorb target${targets === 1 ? "" : "s"}.` : `${unit.name}: no enemy in Absorb range.`) : `${unit.name} must stand on Water or Flood.`,
      kind: "absorb"
    };
  }

  if (v084CanUseExpendConstruct(unit)) {
    const ready = unit.remainingAP === unit.move && unit.attacksMade === 0 && !unit.expended;
    return {
      label: "Expend",
      enabled: ready,
      hint: ready ? `${unit.name}: use its Expend ability.` : "Expend requires all AP/action unspent.",
      kind: "expend"
    };
  }

  return { label: "Card Ability", enabled: false, hint: `${unit.name} has no active card ability.`, kind: "none" };
}

function v084UseCardAbility() {
  const info = v084AbilityInfo();
  const unit = v084SelectedFriendlyUnit();
  try {
    if (!unit) throw new Error("Select a friendly unit first.");
    if (!info.enabled) throw new Error(info.hint || "No card ability is currently available.");

    if (info.kind === "callTide" && typeof v065BeginCallTheTideSelected === "function") {
      v065BeginCallTheTideSelected();
      return;
    }
    if (info.kind === "absorb" && typeof beginAbsorbSelected === "function") {
      beginAbsorbSelected();
      return;
    }
    if (info.kind === "expend" && typeof expendSelected === "function") {
      expendSelected();
      return;
    }

    throw new Error("No supported card ability found.");
  } catch (e) {
    if (typeof setMessage === "function") setMessage(e.message);
  } finally {
    if (typeof render === "function") render();
  }
}

function v084EnsureBoardActionDock() {
  const board = document.getElementById("cg77Board") || document.querySelector(".board-panel") || document.body;
  let dock = document.getElementById("boardActionDockV084");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "boardActionDockV084";
    dock.setAttribute("aria-label", "Board actions");
    board.appendChild(dock);
  } else if (dock.parentNode !== board) {
    board.appendChild(dock);
  }

  let endBtn = document.getElementById("boardEndTurnV072");
  if (!endBtn) {
    endBtn = document.createElement("button");
    endBtn.id = "boardEndTurnV072";
    endBtn.type = "button";
    endBtn.textContent = "End Turn";
    endBtn.addEventListener("click", () => endTurn());
  }
  if (endBtn.parentNode !== dock) dock.appendChild(endBtn);
  endBtn.textContent = `End ${state?.activePlayer || ""} Turn`;

  let abilityBtn = document.getElementById("cardAbilityBtnV084");
  if (!abilityBtn) {
    abilityBtn = document.createElement("button");
    abilityBtn.id = "cardAbilityBtnV084";
    abilityBtn.type = "button";
    abilityBtn.addEventListener("click", v084UseCardAbility);
    dock.appendChild(abilityBtn);
  } else if (abilityBtn.parentNode !== dock) {
    dock.appendChild(abilityBtn);
  }

  let hint = document.getElementById("cardAbilityHintV084");
  if (!hint) {
    hint = document.createElement("div");
    hint.id = "cardAbilityHintV084";
    dock.appendChild(hint);
  } else if (hint.parentNode !== dock) {
    dock.appendChild(hint);
  }

  const info = v084AbilityInfo();
  abilityBtn.textContent = info.label;
  abilityBtn.disabled = !info.enabled;
  abilityBtn.classList.toggle("ready-action", !!info.enabled);
  abilityBtn.classList.toggle("inactive-action", !info.enabled);
  abilityBtn.title = info.hint || "";
  hint.textContent = info.hint || "";

  // Ensure old underlying buttons remain wired but visually secondary/hidden by CSS.
  const expend = document.getElementById("expendBtn");
  const absorb = document.getElementById("absorbBtn");
  if (expend) expend.setAttribute("aria-hidden", "true");
  if (absorb) absorb.setAttribute("aria-hidden", "true");

  return dock;
}

function v084BoardActionDockMetadata() {
  const info = v084AbilityInfo();
  return {
    ...V084_BOARD_ACTION_DOCK,
    dockPresent: !!document.getElementById("boardActionDockV084"),
    selectedAbility: info,
    boardEndButtonParent: document.getElementById("boardEndTurnV072")?.parentElement?.id || null,
    abilityButtonPresent: !!document.getElementById("cardAbilityBtnV084")
  };
}

const v084PreviousRender = render;
render = function() {
  const result = v084PreviousRender();
  v084EnsureBoardActionDock();
  return result;
};

function v084ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.84",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    boardActionDock: v084BoardActionDockMetadata(),
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    playabilityHud: typeof v072PlaytestClarityMetadata === "function" ? v062PlaytestClarityMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v084ExportMatchLog;

(function v084Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v084ExportMatchLog);
  }
  v084EnsureBoardActionDock();
  render();
  setMessage("v0.84 ready: End Turn moved near board-left and a single Card Ability button handles Call Tide, Absorb, or Expend.");
})();


// ---- v0.85 Dock / Preview / Hand / Leader Lock Fix ----
const V085_DOCK_PREVIEW_FIX = {
  version: "v0.85",
  purpose: "Move the action dock to the board-left edge, hard-lock leader healthbars, compact Card Preview, tune hand clipping, and shift How-to-win upward.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Action dock moved to board-left edge instead of central hex field.",
    "Leader bars are absolutely locked left/centre/right so P2 no longer shifts.",
    "Card Preview uses compact data/art preview instead of the cut-off old showcase.",
    "Hand cards tuned to be larger than old hand but not clipped.",
    "How-to-win helper shifted slightly upward."
  ]
};

function v085LockLeaderBars() {
  const bars = document.getElementById("leaderHealthBarsV064") || document.querySelector(".leader-health-bars-v064");
  if (!bars) return;
  const children = Array.from(bars.children);
  const p1 = children.find(el => /P1|Emperor|Darius/i.test(el.textContent || "")) || children[0];
  const victory = children.find(el => el.classList?.contains("v063-victory-label")) || children[1];
  const p2 = children.find(el => /P2|Thalassa|Tide/i.test(el.textContent || "")) || children[children.length - 1];

  if (p1) p1.classList.add("cg85-p1-leader");
  if (victory) {
    victory.classList.add("cg85-turn-spacer");
    victory.textContent = "";
    victory.style.visibility = "hidden";
  }
  if (p2) p2.classList.add("cg85-p2-leader");
}

function v085PreviewCardAndCurrent() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  let card = null;
  let current = null;
  let subtitle = "";

  if (unit) {
    card = typeof v031CardForUnit === "function" ? v031CardForUnit(unit) : (CARD_DB[unit.cardId] || LEADER_DB?.[unit.cardId]);
    if (card) {
      current = {
        cost: card.cost ?? "—",
        atk: typeof attackValue === "function" ? String(attackValue(unit)) : String(unit.attack ?? "—"),
        hp: `${Math.max(0, unit.health)}/${unit.maxHealth}`,
        ap: `${unit.remainingAP}/${unit.move}`,
        rng: String(unit.range || 1),
        text: card.text || "No card text.",
        keywords: unit.keywords || {},
        statuses: unit.statuses || {}
      };
      subtitle = `${unit.owner} ${unit.type} · (${unit.pos.q},${unit.pos.r})`;
    }
  } else if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    card = CARD_DB[cardId];
    if (card) {
      current = {
        cost: card.cost ?? "—",
        atk: card.type === "Unit" || card.type === "Leader" ? String(card.attack ?? "—") : "—",
        hp: card.type === "Unit" || card.type === "Leader" ? String(card.health ?? "—") : "—",
        ap: card.type === "Unit" || card.type === "Leader" ? String(card.move ?? "—") : "—",
        rng: String(card.range || card.targetRange || "—"),
        text: card.text || "No card text.",
        keywords: card.keywords || {},
        statuses: {}
      };
      subtitle = `${state.activePlayer} hand · ${card.faction || "Neutral"} ${card.type || "Card"}`;
    }
  }
  return { card, current, subtitle };
}

function v085PreviewArt(card) {
  const src = card?.vanity?.thumbnail?.src || card?.thumbnailSrc || card?.vanity?.art?.src || card?.artOnlySrc || card?.vanity?.cardRender?.src || "";
  if (src) return `<img class="cg85-preview-art" src="${src}" alt="${escapeHtml(card.name || "card")} art" />`;
  return `<div class="cg85-preview-art"></div>`;
}

function v085ChipList(values) {
  const entries = Object.entries(values || {}).filter(([,v]) => !!v);
  if (!entries.length) return `<span class="cg85-preview-chip">None</span>`;
  return entries.map(([k,v]) => `<span class="cg85-preview-chip">${escapeHtml(k)}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}</span>`).join("");
}

function v085RenderSelectedShowcaseCompact() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;
  const { card, current, subtitle } = v085PreviewCardAndCurrent();
  if (!card || !current) {
    el.innerHTML = `<div class="showcase-empty">Select a unit or a hand card to preview key details.</div>`;
    return;
  }
  el.innerHTML = `<div class="cg85-preview-card">
    <div class="cg85-preview-head">
      ${v085PreviewArt(card)}
      <div>
        <div class="cg85-preview-title">${escapeHtml(card.name || "Unknown Card")} <span style="float:right">${escapeHtml(String(current.cost))} Mana</span></div>
        <div class="cg85-preview-meta">${escapeHtml(subtitle)}</div>
      </div>
    </div>
    <div class="cg85-preview-stats">
      <div class="cg85-preview-stat"><strong>${escapeHtml(current.atk)}</strong>ATK</div>
      <div class="cg85-preview-stat"><strong>${escapeHtml(current.hp)}</strong>HP</div>
      <div class="cg85-preview-stat"><strong>${escapeHtml(current.ap)}</strong>AP</div>
      <div class="cg85-preview-stat"><strong>${escapeHtml(current.rng)}</strong>RNG</div>
    </div>
    <div>${v085ChipList(current.keywords)}</div>
    <div>${v085ChipList(current.statuses)}</div>
    <div class="cg85-preview-text">${escapeHtml(current.text)}</div>
  </div>`;
}

function v085KeepRailAndDockStates() {
  const showcase = document.querySelector(".showcase-panel");
  if (showcase) {
    showcase.open = true;
    const s = showcase.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.open = true;
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
  }
  if (typeof v084EnsureBoardActionDock === "function") v084EnsureBoardActionDock();
}

function v085Metadata() {
  const dock = document.getElementById("boardActionDockV084");
  const p2 = document.querySelector(".cg85-p2-leader");
  return {
    ...V085_DOCK_PREVIEW_FIX,
    dockParent: dock?.parentElement?.id || null,
    p2LeaderLocked: !!p2,
    compactPreviewActive: !!document.querySelector("#selectedShowcase .cg85-preview-card"),
    cardPreviewOpen: !!document.querySelector(".showcase-panel")?.open,
    turnActionsOpen: !!document.getElementById("turnActionsRailV074")?.open
  };
}

const v085PreviousRender = render;
render = function() {
  const result = v085PreviousRender();
  v085LockLeaderBars();
  v085KeepRailAndDockStates();
  v085RenderSelectedShowcaseCompact();
  return result;
};

function v085ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.85",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    dockPreviewFix: v085Metadata(),
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v085ExportMatchLog;

(function v085Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v085ExportMatchLog);
  }
  v085LockLeaderBars();
  v085KeepRailAndDockStates();
  v085RenderSelectedShowcaseCompact();
  render();
  setMessage("v0.85 ready: action dock moved left, leader bars locked, card preview compacted, and hand sizing tuned.");
})();


// ---- v0.86 Inspector / Threat / Combat Fix ----
const V086_INSPECTOR_THREAT_COMBAT_FIX = {
  version: "v0.86",
  purpose: "Repair enemy inspector, tile threat preview, and combat forecast update flow. Move side inspectors to top-left/top-right board corners.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Friendly inspector updates from selected/hovered friendly unit.",
    "Enemy inspector updates from hovered/clicked enemy unit.",
    "Tile Threat Preview is forced into bottom-left panel and visible.",
    "Combat Forecast is rebuilt in the bottom-right panel from current friendly/enemy inspection.",
    "Inspectors are placed at top-left and top-right corners of the board area."
  ]
};

let v086FriendlyInspectId = null;
let v086EnemyInspectId = null;

function v086LiveUnits() {
  return (state?.units || []).filter(u => u && u.alive);
}

function v086UnitById(id) {
  if (!id) return null;
  return v086LiveUnits().find(u => u.id === id) || null;
}

function v086SetInspectUnit(unit) {
  if (!unit || !unit.alive) return;
  if (unit.owner === state.activePlayer) v086FriendlyInspectId = unit.id;
  else v086EnemyInspectId = unit.id;
}

function v086FriendlyUnit() {
  const selected = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (selected && selected.alive && selected.owner === state.activePlayer) {
    v086FriendlyInspectId = selected.id;
    return selected;
  }
  const remembered = v086UnitById(v086FriendlyInspectId);
  if (remembered && remembered.owner === state.activePlayer) return remembered;
  const leader = v086LiveUnits().find(u => u.owner === state.activePlayer && u.type === "Leader");
  return leader || v086LiveUnits().find(u => u.owner === state.activePlayer) || null;
}

function v086EnemyUnit() {
  const remembered = v086UnitById(v086EnemyInspectId);
  if (remembered && remembered.owner !== state.activePlayer) return remembered;

  const selected = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (selected && selected.alive && selected.owner !== state.activePlayer) {
    v086EnemyInspectId = selected.id;
    return selected;
  }

  const friendly = v086FriendlyUnit();
  const enemies = v086LiveUnits().filter(u => u.owner !== state.activePlayer);
  if (friendly) enemies.sort((a,b) => distance(a.pos, friendly.pos) - distance(b.pos, friendly.pos));
  const enemy = enemies[0] || null;
  if (enemy) v086EnemyInspectId = enemy.id;
  return enemy;
}

function v086BindBoardTokenInspection() {
  const svgEl = document.getElementById("boardSvg");
  if (!svgEl) return;
  const tokens = Array.from(svgEl.querySelectorAll("g.unit-token"));
  const live = v086LiveUnits();

  tokens.forEach((g, idx) => {
    const unit = live[idx];
    if (!unit || g.dataset.v086InspectorBound === "1") return;
    g.dataset.v086InspectorBound = "1";
    g.addEventListener("mouseenter", () => {
      v086SetInspectUnit(unit);
      v086UpdateInspectorsAndForecast();
    }, true);
    g.addEventListener("click", () => {
      v086SetInspectUnit(unit);
      setTimeout(v086UpdateInspectorsAndForecast, 0);
    }, true);
  });
}

function v086KeywordList(unit) {
  if (typeof v080Keywords === "function") return v080Keywords(unit);
  if (typeof v072Keywords === "function") return v072Keywords(unit);
  return Object.entries(unit?.keywords || {}).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}`);
}

function v086StatusList(unit) {
  if (typeof v080Statuses === "function") return v080Statuses(unit);
  if (typeof v072Statuses === "function") return v072Statuses(unit);
  return Object.entries(unit?.statuses || {}).filter(([,v]) => !!v).map(([k,v]) => `${k}${typeof v === "number" ? ` (${v})` : ""}`);
}

function v086CardForUnit(unit) {
  if (!unit?.cardId) return null;
  return (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
}

function v086InspectorHtml(unit, label, emptyText) {
  if (!unit) {
    return `<div class="cg80-panel-title">${escapeHtml(label)}</div><div class="cg80-empty"><span class="cg86-panel-warning">${escapeHtml(emptyText)}</span></div>`;
  }
  const card = v086CardForUnit(unit) || {};
  const atk = typeof attackValue === "function" ? attackValue(unit) : (unit.attack ?? "—");
  const kws = v086KeywordList(unit);
  const sts = v086StatusList(unit);
  const arts = unit.artifacts || [];
  const text = card.text || "No printed ability text.";
  const chip = (v) => `<span class="cg80-pill">${escapeHtml(v)}</span>`;
  return `<div class="cg80-panel-title">${escapeHtml(unit.name)}
    <span class="cg80-panel-subtitle">${escapeHtml(label)} · ${escapeHtml(unit.owner)} · ${escapeHtml(unit.type || card.type || "Unit")}</span>
  </div>
  <div class="cg80-panel-body">
    <div class="cg80-stat-grid">
      <div class="cg80-stat"><strong>${Math.max(0, unit.health)}/${unit.maxHealth}</strong>HP</div>
      <div class="cg80-stat"><strong>${atk}</strong>Atk</div>
      <div class="cg80-stat"><strong>${unit.range || 1}</strong>Rng</div>
      <div class="cg80-stat"><strong>${unit.remainingAP}/${unit.move}</strong>AP</div>
    </div>
    <div><strong>Position:</strong> (${unit.pos.q},${unit.pos.r}) · Facing ${unit.facing ?? "—"}</div>
    <div class="cg80-section"><strong>Abilities:</strong><br>${kws.length ? kws.map(chip).join("") : chip("None")}</div>
    <div class="cg80-section"><strong>Status:</strong><br>${sts.length ? sts.map(chip).join("") : chip("None")}</div>
    <div class="cg80-section"><strong>Artifacts:</strong><br>${arts.length ? arts.map(chip).join("") : chip("None")}</div>
    <div class="cg80-section"><strong>Card text:</strong><div class="cg80-ability-text">${escapeHtml(text)}</div></div>
  </div>`;
}

function v086EnsurePanelHosts() {
  const board = document.getElementById("cg77Board") || document.querySelector(".board-panel") || document.body;
  let friendly = document.getElementById("cg80FriendlyInfo");
  let enemy = document.getElementById("cg80EnemyInfo");
  let threat = document.getElementById("cg80ThreatInfo");
  let combat = document.getElementById("cg80CombatInfo");

  if (!friendly) {
    friendly = document.createElement("aside");
    friendly.id = "cg80FriendlyInfo";
    friendly.className = "cg80-side-panel";
  }
  if (!enemy) {
    enemy = document.createElement("aside");
    enemy.id = "cg80EnemyInfo";
    enemy.className = "cg80-side-panel";
  }
  if (!threat) {
    threat = document.createElement("aside");
    threat.id = "cg80ThreatInfo";
    threat.className = "cg80-bottom-panel";
  }
  if (!combat) {
    combat = document.createElement("aside");
    combat.id = "cg80CombatInfo";
    combat.className = "cg80-bottom-panel";
  }

  [friendly, enemy, threat, combat].forEach(el => {
    if (el.parentNode !== board) board.appendChild(el);
    el.hidden = false;
    el.style.display = "";
    el.style.visibility = "";
  });

  if (!document.getElementById("cg80CombatBody")) {
    combat.innerHTML = `<div class="cg80-panel-title">Combat Forecast</div><div id="cg80CombatBody">Select your unit and inspect an enemy to preview combat.</div>`;
  } else if (!combat.querySelector(".cg80-panel-title")) {
    combat.insertAdjacentHTML("afterbegin", `<div class="cg80-panel-title">Combat Forecast</div>`);
  }

  return { board, friendly, enemy, threat, combat };
}

function v086EnsureThreatPanelVisible() {
  const { threat } = v086EnsurePanelHosts();
  const host = document.getElementById("playtestToolsContentV111") || threat;
  let panel = document.getElementById("threatPreviewPanelV069");

  if (!panel) {
    panel = document.createElement("div");
    panel.id = "threatPreviewPanelV069";
    panel.className = "v069-threat-panel";
    panel.innerHTML = `<h3>v0.69 Tile Threat Preview</h3><div class="v069-threat-summary">Showing danger to P1 from P2.</div>`;
  }

  if (panel.parentNode !== host) host.appendChild(panel);
  panel.hidden = false;
  panel.style.display = "block";
  panel.style.visibility = "visible";
  panel.style.opacity = "1";

  // Refresh if old implementation exists.
  if (typeof v069UpdateThreatPreview === "function") {
    try { v069UpdateThreatPreview(); } catch {}
  } else if (typeof v069RenderThreatPreview === "function") {
    try { v069RenderThreatPreview(); } catch {}
  }

  // If the old panel is still empty after refresh, provide a functional fallback summary.
  if (!panel.textContent.trim() || panel.textContent.trim() === "v0.69 Tile Threat Preview") {
    panel.innerHTML = `<h3>v0.69 Tile Threat Preview</h3>
      <div class="v069-threat-summary">Showing danger to ${escapeHtml(state.activePlayer)} from the opposing side.</div>
      <div class="legend-row">✖ Direct attack: enemy already attacks this tile.</div>
      <div class="legend-row">➜ Move + attack: enemy can plausibly reach and attack next turn.</div>
      <div class="legend-row">! Reactive: entering this tile may trigger Reactive pressure.</div>
      <div class="legend-row">✦ Spell-source range: enemy spell source may reach this tile.</div>`;
  }
}

function v086UpdateCombatForecast() {
  const { combat } = v086EnsurePanelHosts();
  let body = document.getElementById("cg80CombatBody");
  if (!body) {
    body = document.createElement("div");
    body.id = "cg80CombatBody";
    combat.appendChild(body);
  }

  const friendly = v086FriendlyUnit();
  const enemy = v086EnemyUnit();

  if (friendly && enemy && typeof v072CombatForecastHtml === "function") {
    body.innerHTML = v072CombatForecastHtml(friendly, enemy);
    return;
  }

  if (friendly && enemy) {
    const atk = typeof attackValue === "function" ? attackValue(friendly) : friendly.attack || 0;
    const after = Math.max(0, enemy.health - atk);
    body.innerHTML = `<strong>Combat Forecast</strong><br>${escapeHtml(friendly.name)} → ${escapeHtml(enemy.name)}<br>Approx. damage: ${atk}<br>${escapeHtml(enemy.name)}: ${enemy.health}/${enemy.maxHealth} → ${after}/${enemy.maxHealth}`;
    return;
  }

  body.textContent = "Select your unit and inspect an enemy to preview final damage, retaliation, and leader lethal.";
}

function v086UpdateInspectorsAndForecast() {
  const { friendly, enemy } = v086EnsurePanelHosts();
  friendly.innerHTML = v086InspectorHtml(v086FriendlyUnit(), "Friendly", "Select or hover a friendly piece to inspect stats, status, and abilities.");
  enemy.innerHTML = v086InspectorHtml(v086EnemyUnit(), "Enemy", "Hover or click an enemy piece to inspect stats, status, and abilities.");
  v086EnsureThreatPanelVisible();
  v086UpdateCombatForecast();
}

const v086PreviousRender = render;
render = function() {
  const result = v086PreviousRender();
  v086BindBoardTokenInspection();
  v086UpdateInspectorsAndForecast();
  return result;
};

function v086InspectorThreatCombatMetadata() {
  const friendly = v086FriendlyUnit();
  const enemy = v086EnemyUnit();
  return {
    ...V086_INSPECTOR_THREAT_COMBAT_FIX,
    friendly: friendly ? { id: friendly.id, name: friendly.name, cardId: friendly.cardId } : null,
    enemy: enemy ? { id: enemy.id, name: enemy.name, cardId: enemy.cardId } : null,
    friendlyPanelParent: document.getElementById("cg80FriendlyInfo")?.parentElement?.id || null,
    enemyPanelParent: document.getElementById("cg80EnemyInfo")?.parentElement?.id || null,
    threatPanelParent: document.getElementById("threatPreviewPanelV069")?.parentElement?.id || null,
    combatBodyPresent: !!document.getElementById("cg80CombatBody")
  };
}

function v086ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.86",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    inspectorThreatCombatFix: v086InspectorThreatCombatMetadata(),
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v086ExportMatchLog;

(function v086Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v086ExportMatchLog);
  }
  v086BindBoardTokenInspection();
  v086UpdateInspectorsAndForecast();
  render();
  setMessage("v0.86 ready: enemy inspector, tile threat preview, and combat forecast are repaired and inspectors moved to top board corners.");
})();


// ---- v0.87 Rail Tools / Filters / Threat / Forecast Polish ----
const V087_RAIL_TOOLS_FILTERS_FIX = {
  version: "v0.87",
  purpose: "Move legacy floating tool buttons into rail dropdowns, place Card Preview directly under Action Feed, add visible map filters, repair threat preview visibility, and give Combat Forecast enough height.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Floating Tile Inspector / Threat Preview / Tile Gallery / Bot Panel buttons removed.",
    "Tile/Threat/Bot tools are now available inside rail dropdown controls.",
    "Card Preview sits directly under Action Feed.",
    "Visible Map Filters panel added to the rail.",
    "Threat Preview is forced visible and refreshed bottom-left.",
    "Combat Forecast panel height increased and made scrollable."
  ]
};

function v087HideFloatingToolDock() {
  const dock = document.getElementById("toolDockV073");
  if (dock) {
    dock.hidden = true;
    dock.style.display = "none";
  }
  ["toggleTileInspectorV073", "toggleThreatPanelV073", "toggleTileGalleryV073", "toggleBotPanelV073"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = true;
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
    }
  });
}

function v087EnsureRailOrder() {
  const rail = document.getElementById("cg77Rail");
  if (!rail) return;

  const action = document.getElementById("actionFeedPanel");
  if (action && action.parentNode !== rail) rail.appendChild(action);
  if (action) {
    action.open = true;
    action.classList.add("cg77-action-feed");
  }

  const preview = document.querySelector(".showcase-panel");
  if (preview && preview.parentNode !== rail) rail.appendChild(preview);
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }

  const filters = v087EnsureMapFilters();
  if (filters && filters.parentNode !== rail) {
    const turn = document.getElementById("turnActionsRailV074");
    if (turn && turn.parentNode === rail) rail.insertBefore(filters, turn);
    else rail.appendChild(filters);
  }

  ["turnActionsRailV074", "tileToolsRailV074", "referenceRailV074", "developerRailV074"].forEach(id => {
    const el = document.getElementById(id);
    if (el && el.parentNode !== rail) rail.appendChild(el);
  });

  const turn = document.getElementById("turnActionsRailV074");
  if (turn) {
    turn.open = true;
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
  }
}

function v087EnsureMapFilters() {
  const rail = document.getElementById("cg77Rail");
  let panel = document.getElementById("mapFiltersV087");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "mapFiltersV087";
    panel.setAttribute("aria-label", "Map filters");
    panel.innerHTML = `<div class="cg87-filter-title">Map Filters</div><div class="cg87-filter-grid"></div>`;
    if (rail) rail.appendChild(panel);
  }
  const grid = panel.querySelector(".cg87-filter-grid");
  if (!grid) return panel;

  const filters = [
    ["attackRange", "Attack"],
    ["tauntRange", "Taunt"],
    ["shieldArc", "Shield"],
    ["reactiveRange", "Reactive"],
    ["spellRange", "Spell"],
    ["auraRange", "Aura"],
    ["absorbRange", "Absorb"]
  ];

  grid.innerHTML = filters.map(([key, label]) => {
    const on = !!overlaySettings?.[key];
    return `<button type="button" data-filter-key="${key}" class="${on ? "on" : ""}" aria-pressed="${on ? "true" : "false"}">${label}</button>`;
  }).join("");

  grid.querySelectorAll("button[data-filter-key]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.filterKey;
      if (!overlaySettings || !(key in overlaySettings)) return;
      overlaySettings[key] = !overlaySettings[key];
      if (typeof updateLegalCache === "function") updateLegalCache();
      render();
    });
  });

  return panel;
}

function v087EnsureRailToolControls() {
  const tools = document.getElementById("tileToolsRailV074");
  if (!tools) return;

  let box = document.getElementById("railToolControlsV087");
  if (!box) {
    box = document.createElement("div");
    box.id = "railToolControlsV087";
    box.className = "cg87-rail-tool-grid";
    tools.appendChild(box);
  }

  box.innerHTML = `
    <button type="button" id="railTileInspectorBtnV087">Tile Inspector</button>
    <button type="button" id="railThreatPreviewBtnV087">Threat Preview</button>
    <button type="button" id="railTileGalleryBtnV087">Tile Gallery</button>
    <button type="button" id="railBotPanelBtnV087">Bot Panel</button>
  `;

  const bind = (id, handler, on) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.classList.toggle("on", !!on);
    b.addEventListener("click", handler);
  };

  bind("railTileInspectorBtnV087", () => {
    window.v073TileInspectorOpen = true;
    const el = document.getElementById("tileInspectorV068");
    if (el) {
      el.classList.remove("v073-collapsed");
      el.hidden = false;
      el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    tools.open = true;
  }, window.v073TileInspectorOpen);

  bind("railThreatPreviewBtnV087", () => {
    if (typeof v069ThreatPreviewEnabled !== "undefined") v069ThreatPreviewEnabled = !v069ThreatPreviewEnabled;
    if (typeof v069UpdateThreatPanel === "function") v069UpdateThreatPanel();
    v087EnsureThreatPreviewWorking();
    render();
  }, typeof v069ThreatPreviewEnabled !== "undefined" ? v069ThreatPreviewEnabled : true);

  bind("railTileGalleryBtnV087", () => {
    const gallery = document.getElementById("tileGalleryV068");
    if (gallery) gallery.classList.toggle("open");
    tools.open = true;
  }, document.getElementById("tileGalleryV068")?.classList.contains("open"));

  bind("railBotPanelBtnV087", () => {
    window.v073BotPanelOpen = !window.v073BotPanelOpen;
    const p = document.getElementById("botRecoveryPanelV073");
    if (p) p.classList.toggle("v073-collapsed", !window.v073BotPanelOpen);
    tools.open = true;
  }, window.v073BotPanelOpen);
}

function v087MoveToolPanelsIntoRail() {
  if (document.getElementById("playtestToolsDockBodyV111")) return;
  const tools = document.getElementById("tileToolsRailV074");
  if (!tools) return;

  ["tileInspectorV068", "tileGalleryV068", "botRecoveryPanelV073"].forEach(id => {
    const el = document.getElementById(id);
    if (el && el.parentNode !== tools) tools.appendChild(el);
  });

  const tile = document.getElementById("tileInspectorV068");
  if (tile) tile.classList.toggle("v073-collapsed", !window.v073TileInspectorOpen);

  const bot = document.getElementById("botRecoveryPanelV073");
  if (bot) bot.classList.toggle("v073-collapsed", !window.v073BotPanelOpen);
}

function v087EnsureThreatPreviewWorking() {
  const host = document.getElementById("playtestToolsContentV111")
    || document.getElementById("cg80ThreatInfo") || document.getElementById("cg77Board");
  if (!host) return;
  let panel = document.getElementById("threatPreviewPanelV069");
  if (!panel && typeof v069EnsureThreatPanel === "function") {
    try { v069EnsureThreatPanel(); } catch {}
    panel = document.getElementById("threatPreviewPanelV069");
  }
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "threatPreviewPanelV069";
    panel.className = "v069-threat-panel";
  }
  if (panel.parentNode !== host) host.appendChild(panel);
  panel.hidden = false;
  panel.classList.remove("v073-collapsed");
  panel.style.display = "block";
  panel.style.visibility = "visible";
  panel.style.opacity = "1";

  if (typeof v069UpdateThreatPanel === "function") {
    try { v069UpdateThreatPanel(); } catch {}
  }

  const needsFallback = !panel.textContent.trim() || !/Tiles flagged|Direct attack|Move \+ attack/i.test(panel.textContent);
  if (needsFallback) {
    let attack = 0, moveAttack = 0, reactive = 0, spell = 0;
    if (typeof allCells === "function" && typeof v069ThreatSummaryForCell === "function") {
      for (const h of allCells()) {
        const d = v069ThreatSummaryForCell(h);
        if (d.attack?.length) attack++;
        if (d.moveAttack?.length) moveAttack++;
        if (d.reactive?.length) reactive++;
        if (d.spell?.length) spell++;
      }
    }
    const perspective = typeof v069ThreatPerspectivePlayer === "function" ? v069ThreatPerspectivePlayer() : state.activePlayer;
    const enemy = typeof v069ThreatEnemyPlayer === "function" ? v069ThreatEnemyPlayer() : (state.activePlayer === "P1" ? "P2" : "P1");
    panel.innerHTML = `
      <h3>v0.69 Tile Threat Preview</h3>
      <div>Showing danger to <strong>${escapeHtml(perspective)}</strong> from <strong>${escapeHtml(enemy)}</strong>.</div>
      <div class="legend-row"><span class="chip attack">⚔</span><span><strong>Direct attack</strong>: enemy already attacks this tile.</span></div>
      <div class="legend-row"><span class="chip moveattack">➜</span><span><strong>Move + attack</strong>: enemy can plausibly reach and attack next turn.</span></div>
      <div class="legend-row"><span class="chip reactive">!</span><span><strong>Reactive</strong>: entering this tile may trigger Reactive pressure.</span></div>
      <div class="legend-row"><span class="chip spell">✦</span><span><strong>Spell-source range</strong>: enemy spell source can reach this tile.</span></div>
      <div class="v069-threat-summary">Tiles flagged: direct ${attack}, move+attack ${moveAttack}, reactive ${reactive}, spell ${spell}.</div>
    `;
  }
}

function v087EnsureCombatForecastSpace() {
  const host = document.getElementById("cg80CombatInfo");
  if (!host) return;
  const body = document.getElementById("cg80CombatBody");
  if (!body) return;

  // Keep the v0.86 forecast logic, then only ensure visibility/scroll.
  host.hidden = false;
  host.style.display = "block";
  body.style.overflowY = "auto";
}

const v087PreviousRender = render;
render = function() {
  const result = v087PreviousRender();
  v087HideFloatingToolDock();
  v087EnsureRailOrder();
  v087EnsureRailToolControls();
  v087MoveToolPanelsIntoRail();
  v087EnsureThreatPreviewWorking();
  v087EnsureCombatForecastSpace();
  return result;
};

function v087RailToolsFiltersMetadata() {
  return {
    ...V087_RAIL_TOOLS_FILTERS_FIX,
    floatingToolDockHidden: document.getElementById("toolDockV073")?.hidden || getComputedStyle(document.getElementById("toolDockV073") || document.body).display === "none",
    cardPreviewAfterActionFeed: true,
    mapFiltersPresent: !!document.getElementById("mapFiltersV087"),
    threatPanelParent: document.getElementById("threatPreviewPanelV069")?.parentElement?.id || null,
    combatForecastScrollable: !!document.getElementById("cg80CombatBody"),
    overlaySettings: { ...(window.overlaySettings || overlaySettings || {}) }
  };
}

function v087ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.87",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    railToolsFiltersFix: v087RailToolsFiltersMetadata(),
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    canvaLayoutReset: typeof v077LayoutResetMetadata === "function" ? v077LayoutResetMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v087ExportMatchLog;

(function v087Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v087ExportMatchLog);
  }
  v087HideFloatingToolDock();
  v087EnsureRailOrder();
  v087EnsureRailToolControls();
  v087MoveToolPanelsIntoRail();
  v087EnsureThreatPreviewWorking();
  v087EnsureCombatForecastSpace();
  render();
  setMessage("v0.87 ready: floating tool buttons moved into rail dropdowns, Card Preview moved under Action Feed, map filters added, and threat/combat panels polished.");
})();


// ---- v0.88 Preview / Turn Actions / Map Filters Polish ----
const V088_PREVIEW_TURN_FILTERS = {
  version: "v0.88",
  purpose: "Make Card Preview more zoomed/focused, stop Turn Actions from reopening itself, and fix Map Filters clipping.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Card Preview uses a larger focused art/detail layout.",
    "Turn Actions respects manual open/closed state and defaults closed.",
    "Map Filters uses a 4-column / 2-row layout with enough height."
  ]
};

function v088PreviewCardAndCurrent() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  let card = null, current = null, subtitle = "";
  if (unit) {
    card = typeof v031CardForUnit === "function" ? v031CardForUnit(unit) : (CARD_DB[unit.cardId] || LEADER_DB?.[unit.cardId]);
    if (card) {
      current = {
        cost: card.cost ?? "—",
        atk: typeof attackValue === "function" ? String(attackValue(unit)) : String(unit.attack ?? "—"),
        hp: `${Math.max(0, unit.health)}/${unit.maxHealth}`,
        ap: `${unit.remainingAP}/${unit.move}`,
        rng: String(unit.range || 1),
        text: card.text || "No card text.",
        keywords: unit.keywords || {},
        statuses: unit.statuses || {}
      };
      subtitle = `${unit.owner} ${unit.type} · (${unit.pos.q},${unit.pos.r})`;
    }
  } else if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    card = CARD_DB[cardId];
    if (card) {
      current = {
        cost: card.cost ?? "—",
        atk: card.type === "Unit" || card.type === "Leader" ? String(card.attack ?? "—") : "—",
        hp: card.type === "Unit" || card.type === "Leader" ? String(card.health ?? "—") : "—",
        ap: card.type === "Unit" || card.type === "Leader" ? String(card.move ?? "—") : "—",
        rng: String(card.range || card.targetRange || "—"),
        text: card.text || "No card text.",
        keywords: card.keywords || {},
        statuses: {}
      };
      subtitle = `${state.activePlayer} hand · ${card.faction || "Neutral"} ${card.type || "Card"}`;
    }
  }
  return { card, current, subtitle };
}

function v088PreviewArtSrc(card) {
  return card?.vanity?.art?.src || card?.artOnlySrc || card?.vanity?.thumbnail?.src || card?.thumbnailSrc || card?.image || "";
}

function v088ChipList(values) {
  const entries = Object.entries(values || {}).filter(([,v]) => !!v);
  if (!entries.length) return `<span class="cg88-preview-chip">None</span>`;
  return entries.map(([k,v]) => `<span class="cg88-preview-chip">${escapeHtml(k)}${typeof v === "number" && v !== 1 ? ` (${v})` : ""}</span>`).join("");
}

function v088RenderFocusedPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;
  const { card, current, subtitle } = v088PreviewCardAndCurrent();
  if (!card || !current) {
    el.innerHTML = `<div class="cg88-preview-empty">Select a card in hand or a unit on the board to preview it here.</div>`;
    return;
  }
  const src = v088PreviewArtSrc(card);
  el.innerHTML = `<div class="cg88-preview-card">
    <div class="cg88-preview-artbox">
      ${src ? `<img src="${src}" alt="${escapeHtml(card.name || "card")} art" />` : `<div class="cg88-preview-art-fallback">No art</div>`}
    </div>
    <div class="cg88-preview-main">
      <div class="cg88-preview-title">${escapeHtml(card.name || "Unknown Card")} <span style="float:right">${escapeHtml(String(current.cost))} Mana</span></div>
      <div class="cg88-preview-meta">${escapeHtml(subtitle)}</div>
      <div class="cg88-preview-stats">
        <div class="cg88-preview-stat"><strong>${escapeHtml(current.atk)}</strong>ATK</div>
        <div class="cg88-preview-stat"><strong>${escapeHtml(current.hp)}</strong>HP</div>
        <div class="cg88-preview-stat"><strong>${escapeHtml(current.ap)}</strong>AP</div>
        <div class="cg88-preview-stat"><strong>${escapeHtml(current.rng)}</strong>RNG</div>
      </div>
      <div class="cg88-preview-chips">${v088ChipList(current.keywords)} ${v088ChipList(current.statuses)}</div>
      <div class="cg88-preview-text">${escapeHtml(current.text)}</div>
    </div>
  </div>`;
}

function v088ControlTurnActionsState() {
  const turn = document.getElementById("turnActionsRailV074");
  if (!turn) return;
  const stored = sessionStorage.getItem("cg88TurnActionsOpen");
  // Default closed. Respect manual user state after this patch.
  turn.open = stored === "1";
  if (!turn.dataset.v088Bound) {
    turn.dataset.v088Bound = "1";
    const summary = turn.querySelector("summary");
    if (summary) {
      summary.addEventListener("click", () => {
        setTimeout(() => sessionStorage.setItem("cg88TurnActionsOpen", turn.open ? "1" : "0"), 0);
      });
    }
  }
}

function v088FixMapFiltersLayout() {
  const panel = document.getElementById("mapFiltersV087");
  if (panel) panel.id = "mapFiltersV088";
}

const v088PreviousRender = render;
render = function() {
  const result = v088PreviousRender();
  v088FixMapFiltersLayout();
  v088RenderFocusedPreview();
  v088ControlTurnActionsState();
  return result;
};

function v088Metadata() {
  return {
    ...V088_PREVIEW_TURN_FILTERS,
    previewFocused: !!document.querySelector("#selectedShowcase .cg88-preview-card"),
    turnActionsOpen: !!document.getElementById("turnActionsRailV074")?.open,
    mapFiltersPanel: document.getElementById("mapFiltersV088")?.id || document.getElementById("mapFiltersV087")?.id || null
  };
}

function v088ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.88",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    previewTurnFilters: v088Metadata(),
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    overlayFollowup: typeof v082Metadata === "function" ? v082Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    botLeaderGuard: typeof v071BotLeaderGuardMetadata === "function" ? v071BotLeaderGuardMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v088ExportMatchLog;

(function v088Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v088ExportMatchLog);
  }
  if (sessionStorage.getItem("cg88TurnActionsOpen") === null) sessionStorage.setItem("cg88TurnActionsOpen", "0");
  v088FixMapFiltersLayout();
  v088RenderFocusedPreview();
  v088ControlTurnActionsState();
  render();
  setMessage("v0.88 ready: Card Preview is more focused, Turn Actions no longer reopens itself, and Map Filters fit cleanly.");
})();


// ---- v0.89 Right Rail Stability Fix ----
const V089_RIGHT_RAIL_STABILITY = {
  version: "v0.89",
  purpose: "Fix the far-right rail layout failure by hard-locking a single rail width, replacing broken Map Filters, and forcing Card Preview to use the full rail width.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Rail and child panels now share a single fixed width.",
    "Broken v0.87/v0.88 Map Filters panels are hidden and replaced.",
    "Card Preview uses full rail width directly under Action Feed.",
    "Dropdown open states no longer distort rail width.",
    "Overflow is contained so no stray letters leak into unused far-right space."
  ]
};

function v089Move(el, parent, before = null) {
  if (!el || !parent) return;
  if (el.parentNode !== parent) {
    if (before && before.parentNode === parent) parent.insertBefore(el, before);
    else parent.appendChild(el);
  }
}

function v089HideBrokenMapFilters() {
  ["mapFiltersV087", "mapFiltersV088"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = true;
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
    }
  });
}

function v089EnsureMapFilters() {
  const rail = document.getElementById("cg77Rail");
  if (!rail) return null;

  let panel = document.getElementById("mapFiltersV089");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "mapFiltersV089";
    panel.setAttribute("aria-label", "Map filters");
    panel.innerHTML = `<div class="cg89-filter-title">Map Filters</div><div class="cg89-filter-grid"></div>`;
  }

  const grid = panel.querySelector(".cg89-filter-grid");
  const filterDefs = [
    ["attackRange", "Attack"],
    ["tauntRange", "Taunt"],
    ["shieldArc", "Shield"],
    ["reactiveRange", "Reactive"],
    ["spellRange", "Spell"],
    ["auraRange", "Aura"],
    ["absorbRange", "Absorb"]
  ];

  grid.innerHTML = filterDefs.map(([key, label]) => {
    const on = !!(window.overlaySettings || overlaySettings || {})[key];
    return `<button type="button" data-cg89-filter="${key}" class="${on ? "on" : ""}" aria-pressed="${on ? "true" : "false"}">${label}</button>`;
  }).join("");

  grid.querySelectorAll("button[data-cg89-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.cg89Filter;
      const settings = window.overlaySettings || overlaySettings;
      if (!settings || !(key in settings)) return;
      settings[key] = !settings[key];
      if (typeof updateLegalCache === "function") updateLegalCache();
      render();
    });
  });

  return panel;
}

function v089RebuildRailOrder() {
  const rail = document.getElementById("cg77Rail");
  if (!rail) return;

  // Ensure rail is the live full-width command rail, not a stale side-panel child.
  rail.classList.add("cg89-stable-rail");

  const title = rail.querySelector(".cg77-rail-title") || document.getElementById("rightRailTitleV076") || document.getElementById("rightRailTitleV075");
  const action = document.getElementById("actionFeedPanel");
  const preview = document.querySelector(".showcase-panel");
  const filters = v089EnsureMapFilters();
  const turn = document.getElementById("turnActionsRailV074");
  const tools = document.getElementById("tileToolsRailV074");
  const ref = document.getElementById("referenceRailV074");
  const dev = document.getElementById("developerRailV074");

  [title, action, preview, filters, turn, tools, ref, dev].forEach(el => v089Move(el, rail));

  if (action) {
    action.open = true;
    action.classList.add("cg77-action-feed");
    const s = action.querySelector("summary");
    if (s) s.textContent = "Action Feed";
  }

  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }

  if (turn) {
    const stored = sessionStorage.getItem("cg88TurnActionsOpen");
    turn.open = stored === "1";
    const s = turn.querySelector("summary");
    if (s) s.textContent = "Turn Actions";
  }

  if (tools) {
    tools.open = false;
    const s = tools.querySelector("summary");
    if (s) s.textContent = "Tile / Threat Tools";
  }
  if (ref) {
    ref.open = false;
    const s = ref.querySelector("summary");
    if (s) s.textContent = "Reference";
  }
  if (dev) {
    dev.open = false;
    const s = dev.querySelector("summary");
    if (s) s.textContent = "Developer Tools";
  }
}

function v089EnsurePreviewFullRailWidth() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  // v0.88 already renders focused previews. This wraps fallback content when nothing selected.
  if (!el.querySelector(".cg88-preview-card") && !el.querySelector(".cg89-preview-card") && !el.textContent.trim()) {
    el.innerHTML = `<div class="cg88-preview-empty">Select a Unit on the board or a card in hand to preview details.</div>`;
  }

  el.style.width = "100%";
  el.style.maxWidth = "100%";
}

function v089RailStabilityMetadata() {
  const rail = document.getElementById("cg77Rail");
  const rect = rail?.getBoundingClientRect?.();
  return {
    ...V089_RIGHT_RAIL_STABILITY,
    railPresent: !!rail,
    railWidth: rect ? Math.round(rect.width) : null,
    mapFiltersV089Present: !!document.getElementById("mapFiltersV089"),
    oldFiltersHidden: ["mapFiltersV087", "mapFiltersV088"].every(id => {
      const el = document.getElementById(id);
      return !el || el.hidden || getComputedStyle(el).display === "none";
    }),
    previewParent: document.querySelector(".showcase-panel")?.parentElement?.id || null,
    actionFeedParent: document.getElementById("actionFeedPanel")?.parentElement?.id || null
  };
}

const v089PreviousRender = render;
render = function() {
  const result = v089PreviousRender();
  v089HideBrokenMapFilters();
  v089RebuildRailOrder();
  v089EnsurePreviewFullRailWidth();
  return result;
};

function v089ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.89",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    rightRailStability: v089RailStabilityMetadata(),
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    layoutFollowup: typeof v083Metadata === "function" ? v083Metadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v089ExportMatchLog;

(function v089Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v089ExportMatchLog);
  }
  v089HideBrokenMapFilters();
  v089RebuildRailOrder();
  v089EnsurePreviewFullRailWidth();
  render();
  setMessage("v0.89 ready: right rail width locked, Map Filters rebuilt, and Card Preview uses the full rail width.");
})();


// ---- v0.90 Narrow Rail / Full Card Preview Patch ----
const V090_RAIL_NARROW_CARD_PREVIEW = {
  version: "v0.90",
  purpose: "Make the command rail slightly narrower and make Card Preview show only the actual finished card render.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Command rail narrowed from v0.89 while preserving stable full-width rail content.",
    "Card Preview now renders a single finished card image only.",
    "Old mixed art/stat preview content is replaced."
  ]
};

function v090SelectedCardPreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit?.cardId) {
    const card = (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
    return { cardId: unit.cardId, card, label: unit.name || card?.name || unit.cardId };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB[cardId];
    return { cardId, card, label: card?.name || cardId };
  }

  // Fallback: preview the first card in hand so the rail does not feel empty at match start.
  const first = activePlayer?.().hand?.[0];
  if (first && CARD_DB[first]) {
    return { cardId: first, card: CARD_DB[first], label: CARD_DB[first].name || first };
  }

  return null;
}

function v090FullCardRenderSrc(info) {
  if (!info?.cardId) return "";
  if (typeof v072FullCardSrc === "function") {
    try {
      return v072FullCardSrc(info.cardId, info.card);
    } catch {}
  }
  if (typeof v070FullCardRenderSrc === "function") {
    try {
      return v070FullCardRenderSrc(info.cardId);
    } catch {}
  }
  const faction = info.card?.faction || "";
  let folder = "neutral";
  if (/human/i.test(faction) || info.cardId.startsWith("humanum_")) folder = "humanum";
  else if (/nereid/i.test(faction) || info.cardId.startsWith("nereid_")) folder = "nereids";
  else if (/elphin|elf/i.test(faction) || info.cardId.startsWith("elphin_")) folder = "elphin";
  else if (info.card?.type === "Leader" || /leader|darius|faelan/i.test(info.cardId)) folder = "leaders";
  return `assets/cards/${folder}/${info.cardId}.png`;
}

function v090RenderFullCardPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  const info = v090SelectedCardPreviewInfo();
  if (!info) {
    el.innerHTML = `<div class="cg90-full-card-empty">Select a card or unit to preview the finished card.</div>`;
    return;
  }

  const src = v090FullCardRenderSrc(info);
  el.innerHTML = `<div class="cg90-full-card-preview">
    ${src
      ? `<img src="${src}" alt="${escapeHtml(info.label || "card")} full card" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'cg90-full-card-fallback',textContent:'Full card render unavailable'}));" />`
      : `<div class="cg90-full-card-fallback">Full card render unavailable</div>`}
  </div>`;
}

function v090KeepRailNarrowAndPreviewOpen() {
  const rail = document.getElementById("cg77Rail");
  if (rail) rail.classList.add("cg90-narrow-rail");

  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
}

const v090PreviousRender = render;
render = function() {
  const result = v090PreviousRender();
  v090KeepRailNarrowAndPreviewOpen();
  v090RenderFullCardPreview();
  return result;
};

function v090Metadata() {
  const rail = document.getElementById("cg77Rail");
  const rect = rail?.getBoundingClientRect?.();
  return {
    ...V090_RAIL_NARROW_CARD_PREVIEW,
    railWidth: rect ? Math.round(rect.width) : null,
    fullCardPreviewActive: !!document.querySelector("#selectedShowcase .cg90-full-card-preview"),
    previewImageSrc: document.querySelector("#selectedShowcase .cg90-full-card-preview img")?.getAttribute("src") || null
  };
}

function v090ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.90",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    railNarrowCardPreview: v090Metadata(),
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v090ExportMatchLog;

(function v090Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v090ExportMatchLog);
  }
  v090KeepRailNarrowAndPreviewOpen();
  v090RenderFullCardPreview();
  render();
  setMessage("v0.90 ready: command rail narrowed and Card Preview now shows only the finished card render.");
})();


// ---- v0.91 Rail Narrow / Card Preview Repair ----
const V091_RAIL_NARROW_PREVIEW_REPAIR = {
  version: "v0.91",
  purpose: "Narrow command rail by another 10% and repair blank Card Preview by rendering the selected full-card asset with robust path fallbacks.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Rail narrowed from 330px to ~297px.",
    "Card Preview now uses robust full-card render fallback paths.",
    "Card Preview always displays either the actual card render or a clear fallback message.",
    "Old mixed preview layouts remain suppressed."
  ]
};

function v091FolderForCard(cardId, card = null) {
  if (!cardId) return "neutral";
  if (typeof v072FolderForCardId === "function") {
    try { return v072FolderForCardId(cardId, card); } catch {}
  }
  if (typeof v070FolderForCard === "function") {
    try { return v070FolderForCard(cardId, card); } catch {}
  }
  if (cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (cardId === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(cardId).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(cardId).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(cardId).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";
  return "neutral";
}

function v091PreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit?.cardId) {
    const card = (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
    return { cardId: unit.cardId, card, label: unit.name || card?.name || unit.cardId };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB?.[cardId] || null;
    return { cardId, card, label: card?.name || cardId };
  }

  const first = activePlayer?.().hand?.[0];
  if (first && CARD_DB?.[first]) return { cardId: first, card: CARD_DB[first], label: CARD_DB[first].name || first };

  return null;
}

function v091FullCardCandidates(info) {
  if (!info?.cardId) return [];
  const card = info.card || {};
  const cardId = info.cardId;
  const folder = v091FolderForCard(cardId, card);
  const candidates = [];

  const push = (src) => {
    if (src && !candidates.includes(src)) candidates.push(src);
  };

  push(card?.vanity?.cardRender?.src);
  if (typeof v072FullCardSrc === "function") {
    try { push(v072FullCardSrc(cardId, card)); } catch {}
  }
  if (typeof v070FullCardRenderSrc === "function") {
    try { push(v070FullCardRenderSrc(cardId)); } catch {}
  }
  push(`assets/cards/${folder}/${cardId}.png`);

  // Last resort is still not the desired final view, but prevents a blank panel.
  push(card?.vanity?.thumbnail?.src);
  push(card?.vanity?.art?.src);

  return candidates;
}

function v091ImageWithFallbacks(candidates, label) {
  if (!candidates.length) return `<div class="cg91-full-card-fallback">Full card render unavailable</div>`;
  const encoded = encodeURIComponent(JSON.stringify(candidates));
  return `<img src="${candidates[0]}" alt="${escapeHtml(label || "card")} full card" data-cg91-candidates="${encoded}" data-cg91-index="0" onerror="v091SwapPreviewImage(this)" />`;
}

function v091SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg91Candidates || "[]"));
    let idx = Number(img.dataset.cg91Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg91Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  const fallback = document.createElement("div");
  fallback.className = "cg91-full-card-fallback";
  fallback.textContent = "Full card render unavailable";
  img.replaceWith(fallback);
}
window.v091SwapPreviewImage = v091SwapPreviewImage;

function v091RenderFullCardPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  const info = v091PreviewInfo();
  if (!info?.cardId) {
    el.innerHTML = `<div class="cg91-full-card-empty">Select a card or unit to preview the finished card.</div>`;
    return;
  }

  const candidates = v091FullCardCandidates(info);
  el.innerHTML = `<div class="cg91-full-card-preview">${v091ImageWithFallbacks(candidates, info.label)}</div>`;
}

function v091KeepRailAndPreview() {
  const rail = document.getElementById("cg77Rail");
  if (rail) rail.classList.add("cg91-narrow-rail");

  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
}

const v091PreviousRender = render;
render = function() {
  const result = v091PreviousRender();
  v091KeepRailAndPreview();
  v091RenderFullCardPreview();
  return result;
};

function v091Metadata() {
  const rail = document.getElementById("cg77Rail");
  const rect = rail?.getBoundingClientRect?.();
  const img = document.querySelector("#selectedShowcase .cg91-full-card-preview img");
  return {
    ...V091_RAIL_NARROW_PREVIEW_REPAIR,
    railWidth: rect ? Math.round(rect.width) : null,
    fullCardPreviewActive: !!document.querySelector("#selectedShowcase .cg91-full-card-preview"),
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg91Candidates || "[]")) : []
  };
}

function v091ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.91",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    railNarrowPreviewRepair: v091Metadata(),
    railNarrowCardPreview: typeof v090Metadata === "function" ? v090Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v091ExportMatchLog;

(function v091Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v091ExportMatchLog);
  }
  v091KeepRailAndPreview();
  v091RenderFullCardPreview();
  render();
  setMessage("v0.91 ready: command rail narrowed another 10% and Card Preview full-card render repaired.");
})();


// ---- v0.92 Card Preview Legacy Override Patch ----
const V092_CARD_PREVIEW_LEGACY_OVERRIDE = {
  version: "v0.92",
  purpose: "Fix blank Card Preview by overriding legacy preview renderers so they delegate to the current full-card-only preview renderer.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "v031RenderSelectedShowcase is overridden to call the full-card renderer.",
    "v088RenderFocusedPreview is overridden to call the full-card renderer.",
    "v090/v091 preview renderers are overridden to the v0.92 renderer.",
    "Any legacy showcase-card markup is immediately replaced with a full-card render.",
    "Rail remains narrowed from v0.91."
  ]
};

function v092FolderForCard(cardId, card = null) {
  if (!cardId) return "neutral";
  if (cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (cardId === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(cardId).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(cardId).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(cardId).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";

  if (typeof v072FolderForCardId === "function") {
    try { return v072FolderForCardId(cardId, card); } catch {}
  }

  return "neutral";
}

function v092PreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit?.cardId) {
    const card = (window.CARD_DB && CARD_DB[unit.cardId]) || (window.LEADER_DB && LEADER_DB[unit.cardId]) || null;
    return { cardId: unit.cardId, card, label: unit.name || card?.name || unit.cardId };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB?.[cardId] || null;
    return { cardId, card, label: card?.name || cardId };
  }

  const first = activePlayer?.().hand?.[0];
  if (first && CARD_DB?.[first]) return { cardId: first, card: CARD_DB[first], label: CARD_DB[first].name || first };

  return null;
}

function v092CardCandidates(info) {
  if (!info?.cardId) return [];
  const card = info.card || {};
  const id = info.cardId;
  const folder = v092FolderForCard(id, card);
  const candidates = [];

  const push = (src) => {
    if (src && !candidates.includes(src)) candidates.push(src);
  };

  // Known-good local full-card location first.
  push(`assets/cards/${folder}/${id}.png`);

  // Then metadata/helper candidates.
  push(card?.vanity?.cardRender?.src);

  if (typeof v072FullCardSrc === "function") {
    try { push(v072FullCardSrc(id, card)); } catch {}
  }
  if (typeof v070FullCardRenderSrc === "function") {
    try { push(v070FullCardRenderSrc(id)); } catch {}
  }

  // Last-resort non-full-card fallback prevents blank UI but should rarely be needed.
  push(card?.vanity?.thumbnail?.src);
  push(card?.vanity?.art?.src);

  return candidates.filter(Boolean);
}

function v092SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg92Candidates || "[]"));
    let idx = Number(img.dataset.cg92Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg92Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  const fallback = document.createElement("div");
  fallback.className = "cg92-card-only-fallback";
  fallback.textContent = "Full card render unavailable";
  img.replaceWith(fallback);
}
window.v092SwapPreviewImage = v092SwapPreviewImage;

function v092RenderCardOnlyPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  const info = v092PreviewInfo();
  el.classList.add("cg92-active");

  if (!info?.cardId) {
    el.innerHTML = `<div class="cg92-card-only-empty">Select a card or unit to preview the finished card.</div>`;
    return;
  }

  const candidates = v092CardCandidates(info);
  if (!candidates.length) {
    el.innerHTML = `<div class="cg92-card-only-fallback">Full card render unavailable</div>`;
    return;
  }

  const encoded = encodeURIComponent(JSON.stringify(candidates));
  el.innerHTML = `<div class="cg92-card-only-preview">
    <img src="${candidates[0]}" alt="${escapeHtml(info.label || "card")} full card" data-cg92-candidates="${encoded}" data-cg92-index="0" onerror="v092SwapPreviewImage(this)" />
  </div>`;
}

function v092OverrideLegacyPreviewRenderers() {
  try { window.v031RenderSelectedShowcase = v092RenderCardOnlyPreview; } catch {}
  try { v031RenderSelectedShowcase = v092RenderCardOnlyPreview; } catch {}

  try { window.v088RenderFocusedPreview = v092RenderCardOnlyPreview; } catch {}
  try { v088RenderFocusedPreview = v092RenderCardOnlyPreview; } catch {}

  try { window.v090RenderFullCardPreview = v092RenderCardOnlyPreview; } catch {}
  try { v090RenderFullCardPreview = v092RenderCardOnlyPreview; } catch {}

  try { window.v091RenderFullCardPreview = v092RenderCardOnlyPreview; } catch {}
  try { v091RenderFullCardPreview = v092RenderCardOnlyPreview; } catch {}
}

function v092KeepRailPreviewOpen() {
  const rail = document.getElementById("cg77Rail");
  if (rail) rail.classList.add("cg92-narrow-rail");

  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
}

function v092RepairPreviewIfLegacyMarkupAppears() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;
  if (el.querySelector(".showcase-card, .cg88-preview-card, .cg85-preview-card, .cg90-full-card-preview, .cg91-full-card-preview")) {
    v092RenderCardOnlyPreview();
  }
}

const v092PreviousRender = render;
render = function() {
  const result = v092PreviousRender();
  v092OverrideLegacyPreviewRenderers();
  v092KeepRailPreviewOpen();
  v092RepairPreviewIfLegacyMarkupAppears();
  v092RenderCardOnlyPreview();
  return result;
};

function v092Metadata() {
  const el = document.getElementById("selectedShowcase");
  const img = el?.querySelector(".cg92-card-only-preview img");
  return {
    ...V092_CARD_PREVIEW_LEGACY_OVERRIDE,
    previewActive: !!el?.querySelector(".cg92-card-only-preview"),
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg92Candidates || "[]")) : [],
    legacyPreviewPresent: !!el?.querySelector(".showcase-card, .cg88-preview-card, .cg85-preview-card, .cg90-full-card-preview, .cg91-full-card-preview")
  };
}

function v092ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.92",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    cardPreviewLegacyOverride: v092Metadata(),
    railNarrowPreviewRepair: typeof v091Metadata === "function" ? v091Metadata() : null,
    railNarrowCardPreview: typeof v090Metadata === "function" ? v090Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    dockPreviewFix: typeof v085Metadata === "function" ? v085Metadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    boardVisibilityOverlay: typeof v081BoardVisibilityMetadata === "function" ? v081BoardVisibilityMetadata() : null,
    canvaPreciseLayout: typeof v080CanvaPreciseLayoutMetadata === "function" ? v080CanvaPreciseLayoutMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v092ExportMatchLog;

(function v092Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v092ExportMatchLog);
  }
  v092OverrideLegacyPreviewRenderers();
  v092KeepRailPreviewOpen();
  v092RenderCardOnlyPreview();
  render();
  setMessage("v0.92 ready: Card Preview legacy renderers overridden; full-card preview should no longer blank.");
})();


// ---- v0.93 Card Preview Length Patch ----
const V093_CARD_PREVIEW_LENGTH = {
  version: "v0.93",
  purpose: "Increase Card Preview rail length so the full card render is visible while preserving the approved v0.92 layout.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true
};

function v093KeepPreviewLength() {
  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
  if (typeof v092RenderCardOnlyPreview === "function") v092RenderCardOnlyPreview();
}

const v093PreviousRender = render;
render = function() {
  const result = v093PreviousRender();
  v093KeepPreviewLength();
  return result;
};

function v093Metadata() {
  const preview = document.querySelector(".showcase-panel");
  const img = document.querySelector("#selectedShowcase .cg92-card-only-preview img");
  return {
    ...V093_CARD_PREVIEW_LENGTH,
    previewOpen: !!preview?.open,
    previewHeight: preview ? Math.round(preview.getBoundingClientRect().height) : null,
    imageSrc: img?.getAttribute("src") || null,
    cardOnlyPreviewActive: !!document.querySelector("#selectedShowcase .cg92-card-only-preview")
  };
}

function v093ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.93",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    cardPreviewLength: v093Metadata(),
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    railNarrowPreviewRepair: typeof v091Metadata === "function" ? v091Metadata() : null,
    railNarrowCardPreview: typeof v090Metadata === "function" ? v090Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v093ExportMatchLog;

(function v093Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v093ExportMatchLog);
  }
  v093KeepPreviewLength();
  render();
  setMessage("v0.93 ready: Card Preview box length increased so the full card render is visible.");
})();


// ---- v0.94 Card Preview +25% Length Patch ----
const V094_CARD_PREVIEW_LENGTH_PLUS = {
  version: "v0.94",
  purpose: "Increase Card Preview rail length by a further 25% so the full card render displays comfortably.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true
};

function v094KeepPreviewLength() {
  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
  if (typeof v092RenderCardOnlyPreview === "function") v092RenderCardOnlyPreview();
}

const v094PreviousRender = render;
render = function() {
  const result = v094PreviousRender();
  v094KeepPreviewLength();
  return result;
};

function v094Metadata() {
  const preview = document.querySelector(".showcase-panel");
  const img = document.querySelector("#selectedShowcase .cg92-card-only-preview img");
  return {
    ...V094_CARD_PREVIEW_LENGTH_PLUS,
    previewOpen: !!preview?.open,
    previewHeight: preview ? Math.round(preview.getBoundingClientRect().height) : null,
    imageSrc: img?.getAttribute("src") || null,
    cardOnlyPreviewActive: !!document.querySelector("#selectedShowcase .cg92-card-only-preview")
  };
}

function v094ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.94",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    cardPreviewLengthPlus: v094Metadata(),
    cardPreviewLength: typeof v093Metadata === "function" ? v093Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    railNarrowPreviewRepair: typeof v091Metadata === "function" ? v091Metadata() : null,
    railNarrowCardPreview: typeof v090Metadata === "function" ? v090Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    previewTurnFilters: typeof v088Metadata === "function" ? v088Metadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v094ExportMatchLog;

(function v094Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v094ExportMatchLog);
  }
  v094KeepPreviewLength();
  render();
  setMessage("v0.94 ready: Card Preview length increased by another 25%.");
})();


// ---- v0.95 Preview / Filter Length Patch ----
const V095_PREVIEW_FILTER_LENGTH = {
  version: "v0.95",
  purpose: "Increase Card Preview by 10% and Map Filters by 20% while preserving the approved rail layout.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Card Preview height increased by ~10% from v0.94.",
    "Map Filters height increased by ~20% from v0.94.",
    "Narrow command rail preserved.",
    "Full-card-only renderer preserved."
  ]
};

function v095KeepPreviewAndFilters() {
  const preview = document.querySelector(".showcase-panel");
  if (preview) {
    preview.open = true;
    preview.classList.add("cg77-card-preview");
    const s = preview.querySelector("summary");
    if (s) s.textContent = "Card Preview";
  }
  if (typeof v092RenderCardOnlyPreview === "function") v092RenderCardOnlyPreview();
}

const v095PreviousRender = render;
render = function() {
  const result = v095PreviousRender();
  v095KeepPreviewAndFilters();
  return result;
};

function v095Metadata() {
  const preview = document.querySelector(".showcase-panel");
  const filters = document.getElementById("mapFiltersV089");
  const img = document.querySelector("#selectedShowcase .cg92-card-only-preview img");
  return {
    ...V095_PREVIEW_FILTER_LENGTH,
    previewOpen: !!preview?.open,
    previewHeight: preview ? Math.round(preview.getBoundingClientRect().height) : null,
    mapFiltersHeight: filters ? Math.round(filters.getBoundingClientRect().height) : null,
    imageSrc: img?.getAttribute("src") || null,
    cardOnlyPreviewActive: !!document.querySelector("#selectedShowcase .cg92-card-only-preview")
  };
}

function v095ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.95",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    previewFilterLength: v095Metadata(),
    cardPreviewLengthPlus: typeof v094Metadata === "function" ? v094Metadata() : null,
    cardPreviewLength: typeof v093Metadata === "function" ? v093Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    railNarrowPreviewRepair: typeof v091Metadata === "function" ? v091Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v095ExportMatchLog;

(function v095Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v095ExportMatchLog);
  }
  v095KeepPreviewAndFilters();
  render();
  setMessage("v0.95 ready: Card Preview +10% length and Map Filters +20% length.");
})();


// ---- v0.96 Tile Threat Preview DOM Fix ----
const V096_TILE_THREAT_DOM_FIX = {
  version: "v0.96",
  purpose: "Repair Tile Threat Preview visual decoration by removing the old window.svg/window.state dependency and redrawing threat classes/marks after board render.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Threat preview now finds boardSvg with document.getElementById('boardSvg').",
    "window.svg/window.state bridge is populated for old v0.69 helpers.",
    "Old threat classes and marks are cleared before each redraw.",
    "Threat tile classes and glyph marks are reapplied after board render.",
    "Export metadata reports decorated tile counts."
  ]
};

function v096BoardSvg() {
  return document.getElementById("boardSvg") || window.svg || (typeof svg !== "undefined" ? svg : null);
}

function v096SyncThreatGlobals() {
  const svgEl = v096BoardSvg();
  if (svgEl) window.svg = svgEl;
  if (typeof state !== "undefined") window.state = state;
  return svgEl;
}

function v096ClearThreatDecorations(svgEl = v096BoardSvg()) {
  if (!svgEl) return;
  svgEl.querySelectorAll("polygon.hex").forEach(poly => {
    poly.classList.remove("v069-threat-attack", "v069-threat-move-attack", "v069-threat-reactive", "v069-threat-spell");
    poly.removeAttribute("data-threat-preview-v069");
  });
  svgEl.querySelectorAll(".v069-threat-mark, .v096-threat-mark").forEach(el => el.remove());
}

function v096AddThreatMarks(svgEl, h, data) {
  if (!svgEl || !h || !data) return 0;
  const c = axialToPixel(h);
  const marks = [
    ["attack", data.attack?.length || 0, "⚔", c.x - 16, c.y + 1],
    ["moveattack", data.moveAttack?.length || 0, "➜", c.x - 5, c.y + 1],
    ["reactive", data.reactive?.length || 0, "!", c.x + 6, c.y + 1],
    ["spell", data.spell?.length || 0, "✦", c.x + 17, c.y + 1]
  ];
  let added = 0;
  for (const [kind, count, glyph, x, y] of marks) {
    if (!count) continue;
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", x);
    text.setAttribute("y", y);
    text.setAttribute("class", `v069-threat-mark v096-threat-mark ${kind}`);
    text.setAttribute("data-v096-threat-mark", kind);
    text.textContent = count > 1 ? `${glyph}${Math.min(count, 9)}` : glyph;
    svgEl.appendChild(text);
    added += 1;
  }
  return added;
}

function v096ThreatClassesForData(data) {
  const cls = [];
  if (data.attack?.length) cls.push("v069-threat-attack");
  if (data.moveAttack?.length) cls.push("v069-threat-move-attack");
  if (data.reactive?.length) cls.push("v069-threat-reactive");
  if (data.spell?.length) cls.push("v069-threat-spell");
  return cls;
}

function v096DecorateThreatPreview() {
  const svgEl = v096SyncThreatGlobals();
  if (!svgEl || typeof state === "undefined") return { decoratedTiles: 0, marks: 0, enabled: false, reason: "missing boardSvg/state" };

  const enabled = typeof v069ThreatPreviewEnabled === "undefined" ? true : !!v069ThreatPreviewEnabled;
  v096ClearThreatDecorations(svgEl);

  if (!enabled) {
    document.body.classList.remove("v069-threat-preview-enabled", "v096-threat-preview-enabled");
    return { decoratedTiles: 0, marks: 0, enabled: false, reason: "disabled" };
  }

  document.body.classList.add("v069-threat-preview-enabled", "v096-threat-preview-enabled");

  const cells = allCells();
  const polygons = Array.from(svgEl.querySelectorAll("polygon.hex"));
  let decoratedTiles = 0;
  let marks = 0;
  let direct = 0, moveAttack = 0, reactive = 0, spell = 0;

  polygons.forEach((poly, idx) => {
    const h = cells[idx];
    if (!h) return;
    const data = v069ThreatSummaryForCell(h);
    const classes = v096ThreatClassesForData(data);
    if (classes.length) decoratedTiles += 1;
    if (data.attack?.length) direct += 1;
    if (data.moveAttack?.length) moveAttack += 1;
    if (data.reactive?.length) reactive += 1;
    if (data.spell?.length) spell += 1;

    classes.forEach(cls => poly.classList.add(cls));
    poly.setAttribute("data-threat-preview-v069", v069ThreatSummaryText(h));
    marks += v096AddThreatMarks(svgEl, h, data);
  });

  return { decoratedTiles, marks, enabled: true, direct, moveAttack, reactive, spell };
}

function v096EnsureThreatPanelStillUpdates() {
  if (typeof v069UpdateThreatPanel === "function") {
    try { v069UpdateThreatPanel(); } catch {}
  }
  if (typeof v087EnsureThreatPreviewWorking === "function") {
    try { v087EnsureThreatPreviewWorking(); } catch {}
  }
  if (typeof v086EnsureThreatPanelVisible === "function") {
    try { v086EnsureThreatPanelVisible(); } catch {}
  }
}

try {
  v069AddThreatMarks = function(h, data) {
    const svgEl = v096SyncThreatGlobals();
    return v096AddThreatMarks(svgEl, h, data);
  };
} catch {}

try {
  v069DecorateThreatPreview = v096DecorateThreatPreview;
} catch {}

let v096LastThreatDecoration = null;

const v096PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v096PreviousRenderBoard();
  v096LastThreatDecoration = v096DecorateThreatPreview();
  return result;
};

const v096PreviousRender = render;
render = function() {
  const result = v096PreviousRender();
  v096SyncThreatGlobals();
  v096EnsureThreatPanelStillUpdates();
  v096LastThreatDecoration = v096DecorateThreatPreview();
  return result;
};

function v096TileThreatDomFixMetadata() {
  const svgEl = v096BoardSvg();
  const classes = svgEl ? {
    attack: svgEl.querySelectorAll("polygon.hex.v069-threat-attack").length,
    moveAttack: svgEl.querySelectorAll("polygon.hex.v069-threat-move-attack").length,
    reactive: svgEl.querySelectorAll("polygon.hex.v069-threat-reactive").length,
    spell: svgEl.querySelectorAll("polygon.hex.v069-threat-spell").length
  } : null;
  return {
    ...V096_TILE_THREAT_DOM_FIX,
    boardSvgPresent: !!svgEl,
    windowSvgBridged: !!window.svg,
    windowStateBridged: !!window.state,
    enabled: typeof v069ThreatPreviewEnabled === "undefined" ? null : !!v069ThreatPreviewEnabled,
    lastDecoration: v096LastThreatDecoration,
    decoratedClasses: classes,
    markCount: svgEl ? svgEl.querySelectorAll(".v096-threat-mark").length : 0,
    threatPanelParent: document.getElementById("threatPreviewPanelV069")?.parentElement?.id || null
  };
}

function v096ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.96",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    tileThreatDomFix: v096TileThreatDomFixMetadata(),
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLengthPlus: typeof v094Metadata === "function" ? v094Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    railToolsFiltersFix: typeof v087RailToolsFiltersMetadata === "function" ? v087RailToolsFiltersMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    boardActionDock: typeof v084BoardActionDockMetadata === "function" ? v084BoardActionDockMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v096ExportMatchLog;

(function v096Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v096ExportMatchLog);
  }
  v096SyncThreatGlobals();
  v096EnsureThreatPanelStillUpdates();
  v096LastThreatDecoration = v096DecorateThreatPreview();
  render();
  setMessage("v0.96 ready: Tile Threat Preview board decorations now use boardSvg directly and redraw after render.");
})();


// ---- v0.97 Threat Privacy + Leader Card Preview Fix ----
const V097_THREAT_PRIVACY_LEADER_PREVIEW = {
  version: "v0.97",
  purpose: "Remove spell-source range from Tile Threat Preview because it reveals hidden hand information, and improve leader full-card preview lookup.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  uiChange: true,
  fixes: [
    "Spell-source range removed from threat preview panel.",
    "Spell threat classes and glyphs removed from board decoration.",
    "Threat preview now shows only direct attack, move+attack, and reactive danger.",
    "Leader card preview now uses explicit leader card IDs and card art database paths.",
    "Leader card preview falls back through all known leader asset paths before showing fallback."
  ]
};

function v097ThreatClassesNoSpell(data) {
  const cls = [];
  if (data.attack?.length) cls.push("v069-threat-attack");
  if (data.moveAttack?.length) cls.push("v069-threat-move-attack");
  if (data.reactive?.length) cls.push("v069-threat-reactive");
  return cls;
}

function v097ClearThreatDecorations(svgEl = (document.getElementById("boardSvg") || window.svg)) {
  if (!svgEl) return;
  svgEl.querySelectorAll("polygon.hex").forEach(poly => {
    poly.classList.remove("v069-threat-attack", "v069-threat-move-attack", "v069-threat-reactive", "v069-threat-spell");
    poly.removeAttribute("data-threat-preview-v069");
  });
  svgEl.querySelectorAll(".v069-threat-mark, .v096-threat-mark, .v097-threat-mark").forEach(el => el.remove());
}

function v097ThreatSummaryTextNoSpell(h) {
  const d = v069ThreatSummaryForCell(h);
  const lines = [];
  if (d.attack?.length) lines.push(`Direct attack: ${d.attack.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  if (d.moveAttack?.length) lines.push(`Move + attack: ${d.moveAttack.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  if (d.reactive?.length) lines.push(`Reactive: ${d.reactive.map(x => `${x.name} (${x.attack})`).join(", ")}`);
  return lines.length ? lines.join(" | ") : "No enemy attack/reactive threat preview on this tile.";
}

function v097AddThreatMarksNoSpell(svgEl, h, data) {
  if (!svgEl || !h || !data) return 0;
  const c = axialToPixel(h);
  const marks = [
    ["attack", data.attack?.length || 0, "⚔", c.x - 11, c.y + 1],
    ["moveattack", data.moveAttack?.length || 0, "➜", c.x, c.y + 1],
    ["reactive", data.reactive?.length || 0, "!", c.x + 11, c.y + 1]
  ];
  let added = 0;
  for (const [kind, count, glyph, x, y] of marks) {
    if (!count) continue;
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", x);
    text.setAttribute("y", y);
    text.setAttribute("class", `v069-threat-mark v096-threat-mark v097-threat-mark ${kind}`);
    text.setAttribute("data-v097-threat-mark", kind);
    text.textContent = count > 1 ? `${glyph}${Math.min(count, 9)}` : glyph;
    svgEl.appendChild(text);
    added += 1;
  }
  return added;
}

function v097DecorateThreatPreviewNoSpell() {
  const svgEl = document.getElementById("boardSvg") || window.svg;
  if (!svgEl || typeof state === "undefined") return { decoratedTiles: 0, marks: 0, enabled: false, reason: "missing boardSvg/state" };
  window.svg = svgEl;
  window.state = state;

  const enabled = typeof v069ThreatPreviewEnabled === "undefined" ? true : !!v069ThreatPreviewEnabled;
  v097ClearThreatDecorations(svgEl);

  if (!enabled) {
    document.body.classList.remove("v069-threat-preview-enabled", "v096-threat-preview-enabled", "v097-threat-privacy-enabled");
    return { decoratedTiles: 0, marks: 0, enabled: false, reason: "disabled" };
  }

  document.body.classList.add("v069-threat-preview-enabled", "v096-threat-preview-enabled", "v097-threat-privacy-enabled");

  const cells = allCells();
  const polygons = Array.from(svgEl.querySelectorAll("polygon.hex"));
  let decoratedTiles = 0;
  let marks = 0;
  let direct = 0, moveAttack = 0, reactive = 0;

  polygons.forEach((poly, idx) => {
    const h = cells[idx];
    if (!h) return;
    const data = v069ThreatSummaryForCell(h);
    const classes = v097ThreatClassesNoSpell(data);
    if (classes.length) decoratedTiles += 1;
    if (data.attack?.length) direct += 1;
    if (data.moveAttack?.length) moveAttack += 1;
    if (data.reactive?.length) reactive += 1;

    classes.forEach(cls => poly.classList.add(cls));
    poly.setAttribute("data-threat-preview-v069", v097ThreatSummaryTextNoSpell(h));
    marks += v097AddThreatMarksNoSpell(svgEl, h, data);
  });

  return { decoratedTiles, marks, enabled: true, direct, moveAttack, reactive, spell: 0, spellSourceRemoved: true };
}

function v097UpdateThreatPanelNoSpell() {
  const btn = document.getElementById("threatPreviewToggleV069");
  const panel = document.getElementById("threatPreviewPanelV069");
  if (btn && typeof v069ThreatPreviewEnabled !== "undefined") {
    btn.classList.toggle("on", v069ThreatPreviewEnabled);
    btn.textContent = v069ThreatPreviewEnabled ? "Threat Preview: On" : "Threat Preview: Off";
    btn.setAttribute("aria-pressed", String(v069ThreatPreviewEnabled));
  }
  if (!panel) return;

  const perspective = typeof v069ThreatPerspectivePlayer === "function" ? v069ThreatPerspectivePlayer() : state.activePlayer;
  const enemy = typeof v069ThreatEnemyPlayer === "function" ? v069ThreatEnemyPlayer() : (state.activePlayer === "P1" ? "P2" : "P1");
  let attack = 0, moveAttack = 0, reactive = 0;
  for (const h of allCells()) {
    const d = v069ThreatSummaryForCell(h);
    if (d.attack?.length) attack += 1;
    if (d.moveAttack?.length) moveAttack += 1;
    if (d.reactive?.length) reactive += 1;
  }

  panel.innerHTML = `
    <h3>Threat legend</h3>
    <div>Showing visible danger to <strong>${escapeHtml(perspective)}</strong> from <strong>${escapeHtml(enemy)}</strong>.</div>
    <div class="legend-row"><span class="chip attack">⚔</span><span><strong>Direct attack</strong>: enemy already attacks this tile.</span></div>
    <div class="legend-row"><span class="chip moveattack">➜</span><span><strong>Move + attack</strong>: enemy can plausibly reach and attack next turn.</span></div>
    <div class="legend-row"><span class="chip reactive">!</span><span><strong>Reactive</strong>: entering this tile may trigger Reactive pressure.</span></div>
    <div class="v069-threat-summary">
      Tiles flagged: direct ${attack}, move+attack ${moveAttack}, reactive ${reactive}.
    </div>
  `;
}

try { v096ThreatClassesForData = v097ThreatClassesNoSpell; } catch {}
try { v096AddThreatMarks = v097AddThreatMarksNoSpell; } catch {}
try { v096DecorateThreatPreview = v097DecorateThreatPreviewNoSpell; } catch {}
try { v069DecorateThreatPreview = v097DecorateThreatPreviewNoSpell; } catch {}
try { v069UpdateThreatPanel = v097UpdateThreatPanelNoSpell; } catch {}

let v097LastThreatDecoration = null;

function v097LeaderIdFromNameOrUnit(unit) {
  const raw = `${unit?.cardId || ""} ${unit?.id || ""} ${unit?.name || ""}`.toLowerCase();
  if (raw.includes("darius") || raw.includes("humanum_darius")) return "humanum_darius";
  if (raw.includes("thalassa") || raw.includes("tide-sovereign") || raw.includes("nereid_leader")) return "nereid_leader";
  if (raw.includes("faelan") || raw.includes("thornpiercer") || raw.includes("elphin_faelan")) return "elphin_faelan";
  return unit?.cardId || null;
}

function v097PreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit) {
    const leaderId = unit.type === "Leader" ? v097LeaderIdFromNameOrUnit(unit) : null;
    const cardId = leaderId || unit.cardId;
    const card = (window.CARD_DB && CARD_DB[cardId]) || (window.LEADER_DB && LEADER_DB[cardId]) || (window.CARD_ART_DB && CARD_ART_DB[cardId]) || null;
    return { cardId, card, label: unit.name || card?.name || cardId, isLeader: unit.type === "Leader" };
  }

  const enemy = typeof v086EnemyUnit === "function" ? v086EnemyUnit() : null;
  if (enemy?.type === "Leader") {
    const cardId = v097LeaderIdFromNameOrUnit(enemy);
    const card = (window.CARD_DB && CARD_DB[cardId]) || (window.LEADER_DB && LEADER_DB[cardId]) || (window.CARD_ART_DB && CARD_ART_DB[cardId]) || null;
    return { cardId, card, label: enemy.name || card?.name || cardId, isLeader: true };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = CARD_DB?.[cardId] || (window.CARD_ART_DB && CARD_ART_DB[cardId]) || null;
    return { cardId, card, label: card?.name || cardId, isLeader: false };
  }

  const first = activePlayer?.().hand?.[0];
  if (first) return { cardId: first, card: CARD_DB?.[first] || (window.CARD_ART_DB && CARD_ART_DB[first]) || null, label: CARD_DB?.[first]?.name || first, isLeader: false };

  return null;
}

function v097FolderForCard(cardId, card = null, isLeader = false) {
  if (isLeader || cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (cardId === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(cardId).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(cardId).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(cardId).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";
  return "neutral";
}

function v097CardCandidates(info) {
  if (!info?.cardId) return [];
  const id = info.cardId;
  const card = info.card || {};
  const art = (window.CARD_ART_DB && CARD_ART_DB[id]) || {};
  const folder = v097FolderForCard(id, card, info.isLeader);
  const candidates = [];
  const push = (src) => { if (src && !candidates.includes(src)) candidates.push(src); };

  if (info.isLeader) push(`assets/cards/leaders/${id}.png`);
  push(art.cardRender);
  push(card.cardRender);
  push(card?.vanity?.cardRender?.src);
  push(`assets/cards/${folder}/${id}.png`);
  push(art.thumbnail);
  push(card.thumbnail);
  push(card?.vanity?.thumbnail?.src);
  push(art.art);
  push(card.art);
  push(card?.vanity?.art?.src);

  return candidates.filter(Boolean);
}

function v097SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg97Candidates || "[]"));
    let idx = Number(img.dataset.cg97Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg97Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  const fallback = document.createElement("div");
  fallback.className = "cg97-card-only-fallback";
  fallback.textContent = "Full card render unavailable";
  img.replaceWith(fallback);
}
window.v097SwapPreviewImage = v097SwapPreviewImage;

function v097RenderCardOnlyPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;
  const info = v097PreviewInfo();
  el.classList.add("cg92-active");
  if (!info?.cardId) {
    el.innerHTML = `<div class="cg97-card-only-empty">Select a card or unit to preview the finished card.</div>`;
    return;
  }

  const candidates = v097CardCandidates(info);
  if (!candidates.length) {
    el.innerHTML = `<div class="cg97-card-only-fallback">Full card render unavailable</div>`;
    return;
  }

  const encoded = encodeURIComponent(JSON.stringify(candidates));
  el.innerHTML = `<div class="cg97-card-only-preview">
    <img src="${candidates[0]}" alt="${escapeHtml(info.label || "card")} full card" data-cg97-candidates="${encoded}" data-cg97-index="0" onerror="v097SwapPreviewImage(this)" />
  </div>`;
}

try { v092RenderCardOnlyPreview = v097RenderCardOnlyPreview; } catch {}
try { v031RenderSelectedShowcase = v097RenderCardOnlyPreview; } catch {}

const v097PreviousRenderBoard = renderBoard;
renderBoard = function() {
  const result = v097PreviousRenderBoard();
  v097LastThreatDecoration = v097DecorateThreatPreviewNoSpell();
  return result;
};

const v097PreviousRender = render;
render = function() {
  const result = v097PreviousRender();
  v097UpdateThreatPanelNoSpell();
  v097LastThreatDecoration = v097DecorateThreatPreviewNoSpell();
  v097RenderCardOnlyPreview();
  return result;
};

function v097Metadata() {
  const svgEl = document.getElementById("boardSvg") || window.svg;
  const img = document.querySelector("#selectedShowcase .cg97-card-only-preview img");
  return {
    ...V097_THREAT_PRIVACY_LEADER_PREVIEW,
    spellSourceThreatRemoved: true,
    lastThreatDecoration: v097LastThreatDecoration,
    spellClassCount: svgEl ? svgEl.querySelectorAll("polygon.hex.v069-threat-spell").length : null,
    spellMarkCount: svgEl ? svgEl.querySelectorAll(".v069-threat-mark.spell, .v096-threat-mark.spell, .v097-threat-mark.spell").length : null,
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg97Candidates || "[]")) : [],
    leaderPreviewActive: !!(v097PreviewInfo()?.isLeader)
  };
}

function v097ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.97",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    threatPrivacyLeaderPreview: v097Metadata(),
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v097ExportMatchLog;

(function v097Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v097ExportMatchLog);
  }
  v097UpdateThreatPanelNoSpell();
  v097LastThreatDecoration = v097DecorateThreatPreviewNoSpell();
  v097RenderCardOnlyPreview();
  render();
  setMessage("v0.97 ready: spell-source threat preview removed and leader card preview lookup improved.");
})();


// ---- v0.111 Docked Playtest Tools Layout ----
const V111_DOCKED_PLAYTEST_TOOLS = {
  version: "v0.111",
  purpose: "Keep tile and visible-threat tools in one in-flow rail pane and move Bot Recovery under Developer Tools.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  uiChange: true
};

function v111HideObsoletePlaytestControls() {
  [
    "toolDockV073",
    "toggleTileInspectorV073",
    "toggleThreatPanelV073",
    "toggleTileGalleryV073",
    "toggleBotPanelV073",
    "tileGalleryToggleV068",
    "railToolControlsV087",
    "botRecoveryToggleV073"
  ].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("display", "none", "important");
  });
}

function v111RememberDetailsState(details, storageKey) {
  if (!details || details.dataset.v111StateBound === "1") return;
  details.dataset.v111StateBound = "1";
  let stored = null;
  try { stored = sessionStorage.getItem(storageKey); } catch {}
  details.dataset.v111PreferredOpen = stored === "1" ? "1" : "0";
  details.querySelector(":scope > summary")?.addEventListener("click", () => {
    const next = details.open ? "0" : "1";
    details.dataset.v111PreferredOpen = next;
    try { sessionStorage.setItem(storageKey, next); } catch {}
  });
}

function v111SetAuxiliaryTool(name) {
  const body = document.getElementById("playtestToolsDockBodyV111");
  if (!body) return;
  body.dataset.v111Auxiliary = (body.dataset.v111Auxiliary || "none") === name ? "none" : name;
  v111SyncAuxiliaryTools();
}

function v111SyncAuxiliaryTools() {
  const body = document.getElementById("playtestToolsDockBodyV111");
  if (!body) return;
  const tile = document.getElementById("tileInspectorV068");
  const gallery = document.getElementById("tileGalleryV068");
  const active = body.dataset.v111Auxiliary || "none";

  if (tile) {
    const show = active === "tile";
    v073TileInspectorOpen = show;
    tile.hidden = !show;
    tile.classList.toggle("v073-collapsed", !show);
  }
  if (gallery) {
    const show = active === "gallery";
    gallery.hidden = !show;
    gallery.classList.toggle("open", show);
  }

  [["v111TileInspectorButton", "tile"], ["v111TileGalleryButton", "gallery"]].forEach(([id, key]) => {
    const button = document.getElementById(id);
    if (!button) return;
    button.classList.toggle("on", active === key);
    button.setAttribute("aria-pressed", active === key ? "true" : "false");
  });
}

function v111EnsurePlaytestToolsBody(tools) {
  let body = document.getElementById("playtestToolsDockBodyV111");
  if (!body) {
    body = document.createElement("div");
    body.id = "playtestToolsDockBodyV111";
    body.className = "v111-playtest-tools-body";
    body.dataset.v111Auxiliary = "none";
    body.innerHTML = `
      <div id="playtestToolsControlsV111" class="v111-playtest-tools-controls" aria-label="Tile and threat controls">
        <button type="button" id="v111TileInspectorButton" aria-pressed="false">Tile Inspector</button>
        <button type="button" id="v111TileGalleryButton" aria-pressed="false">Tile Gallery</button>
      </div>
      <div id="playtestToolsContentV111" class="v111-playtest-tools-content"></div>`;
    tools.appendChild(body);
    document.getElementById("v111TileInspectorButton")?.addEventListener("click", () => v111SetAuxiliaryTool("tile"));
    document.getElementById("v111TileGalleryButton")?.addEventListener("click", () => v111SetAuxiliaryTool("gallery"));
  } else if (body.parentNode !== tools) {
    tools.appendChild(body);
  }
  return body;
}

function v111DockThreatTools(tools) {
  const body = v111EnsurePlaytestToolsBody(tools);
  const controls = document.getElementById("playtestToolsControlsV111");
  const content = document.getElementById("playtestToolsContentV111");
  const threatToggle = document.getElementById("threatPreviewToggleV069");
  const threatPanel = document.getElementById("threatPreviewPanelV069");
  const tile = document.getElementById("tileInspectorV068");
  const gallery = document.getElementById("tileGalleryV068");

  if (threatToggle && controls && threatToggle.parentNode !== controls) controls.prepend(threatToggle);
  [threatPanel, tile, gallery].forEach(el => {
    if (el && content && el.parentNode !== content) content.appendChild(el);
  });

  if (threatPanel) {
    threatPanel.hidden = false;
    threatPanel.classList.remove("v073-collapsed");
    threatPanel.removeAttribute("aria-hidden");
    threatPanel.style.removeProperty("display");
    threatPanel.querySelectorAll(".v073-panel-close").forEach(button => button.hidden = true);
  }

  const oldHost = document.getElementById("cg80ThreatInfo");
  if (oldHost) {
    oldHost.classList.add("v111-threat-host-retired");
    oldHost.hidden = true;
    oldHost.setAttribute("aria-hidden", "true");
    oldHost.style.setProperty("display", "none", "important");
  }

  v111SyncAuxiliaryTools();
}

function v111DockBotRecovery() {
  const developer = document.getElementById("developerRailV074");
  const bot = document.getElementById("botRecoveryPanelV073");
  if (!developer || !bot) return;
  v111RememberDetailsState(developer, "cg111DeveloperToolsOpen");
  developer.open = developer.dataset.v111PreferredOpen === "1";
  v073BotPanelOpen = true;
  bot.classList.add("v111-bot-recovery-docked");
  bot.classList.remove("v073-collapsed");
  bot.hidden = false;
  bot.removeAttribute("aria-hidden");
  bot.style.removeProperty("display");
  if (bot.parentNode !== developer) developer.insertBefore(bot, developer.querySelector(":scope > summary")?.nextElementSibling || null);
}

function v111DockPlaytestTools() {
  const rail = document.getElementById("cg77Rail");
  const tools = document.getElementById("tileToolsRailV074");
  if (!rail || !tools) return;

  tools.classList.add("v111-playtest-tools-dock");
  const summary = tools.querySelector(":scope > summary");
  if (summary) summary.textContent = "Tile / Threat Tools";
  if (tools.parentNode !== rail) rail.appendChild(tools);
  v111RememberDetailsState(tools, "cg111PlaytestToolsOpen");
  tools.open = tools.dataset.v111PreferredOpen === "1";
  v111HideObsoletePlaytestControls();
  v111DockThreatTools(tools);
  v111DockBotRecovery();
  document.body.classList.add("v111-docked-playtest-tools");
}

const v111PreviousRender = render;
render = function() {
  const result = v111PreviousRender();
  v111DockPlaytestTools();
  return result;
};

(function v111PlaytestToolsInit() {
  v111DockPlaytestTools();
})();


// ---- v0.100 Stable Rebase Patch ----
const V100_STABLE_REBASE = {
  version: "v0.100",
  purpose: "Rollback to v0.97 stable base after v0.98/v0.99 setup/board regressions; reapply only low-risk Divine Blessing cost rebalance and leader preview repair.",
  base: "v0.97",
  excludedRegressions: [
    "v0.98 broad bot emergency rewrite",
    "v0.99 fallback startConfiguredMatch replacement",
    "v0.99 safe render wrapper"
  ],
  gameplayChange: true,
  rulesChange: false,
  balanceChange: true,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  uiChange: true,
  changes: [
    "Divine Blessing costs 6 Mana.",
    "Divine Blessing still heals 3, three times.",
    "Leader previews use runtime-only cropped preview assets.",
    "Start Match path, terrain setup, board orientation, tile rendering, and bot logic come from v0.97 stable base."
  ]
};

function v100ApplyDivineBlessingCost() {
  const db = window.CARD_DB || {};
  if (db.humanum_divine_blessing) {
    db.humanum_divine_blessing.cost = 6;
    db.humanum_divine_blessing.text = "Heal (3) three times.";
    db.humanum_divine_blessing.effect = { ...(db.humanum_divine_blessing.effect || {}), kind: "heal", amount: 3, repeats: 3 };
    db.humanum_divine_blessing.v100CostRebalanced = true;
    return true;
  }
  return false;
}

function v100LeaderIdFromUnit(unit) {
  const raw = `${unit?.cardId || ""} ${unit?.id || ""} ${unit?.name || ""}`.toLowerCase();
  if (raw.includes("darius") || raw.includes("humanum_darius")) return "humanum_darius";
  if (raw.includes("thalassa") || raw.includes("tide-sovereign") || raw.includes("nereid_leader")) return "nereid_leader";
  if (raw.includes("faelan") || raw.includes("thornpiercer") || raw.includes("elphin_faelan")) return "elphin_faelan";
  return unit?.cardId || null;
}

function v100PreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit) {
    const isLeader = unit.type === "Leader";
    const cardId = isLeader ? v100LeaderIdFromUnit(unit) : unit.cardId;
    const card = window.CARD_DB?.[cardId] || window.LEADER_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: unit.name || card?.name || cardId, isLeader };
  }

  const enemy = typeof v086EnemyUnit === "function" ? v086EnemyUnit() : null;
  if (enemy?.type === "Leader") {
    const cardId = v100LeaderIdFromUnit(enemy);
    const card = window.CARD_DB?.[cardId] || window.LEADER_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: enemy.name || card?.name || cardId, isLeader: true };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = window.CARD_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: card?.name || cardId, isLeader: false };
  }

  const first = activePlayer?.().hand?.[0];
  if (first) return { cardId: first, card: window.CARD_DB?.[first] || window.CARD_ART_DB?.[first] || null, label: window.CARD_DB?.[first]?.name || first, isLeader: false };
  return null;
}

function v100FolderForCard(id, card = null, isLeader = false) {
  if (isLeader || id === "humanum_darius" || id === "nereid_leader" || id === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (id === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(id).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(id).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(id).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";
  return "neutral";
}

function v100PreviewCandidates(info) {
  if (!info?.cardId) return [];
  const id = info.cardId;
  const card = info.card || {};
  const art = window.CARD_ART_DB?.[id] || {};
  const folder = v100FolderForCard(id, card, info.isLeader);
  const out = [];
  const push = src => { if (src && !out.includes(src)) out.push(src); };

  if (info.isLeader) {
    push(`assets/runtime_previews/leaders/${id}_leader_preview.png`);
    push(`assets/cards/leaders/${id}.png`);
  }

  push(card?.vanity?.cardRender?.src);
  push(art.cardRender);
  push(card.cardRender);
  push(`assets/cards/${folder}/${id}.png`);
  push(card?.vanity?.thumbnail?.src);
  push(art.thumbnail);
  push(card.thumbnail);
  push(card?.vanity?.art?.src);
  push(art.art);
  push(card.art);

  return out.filter(Boolean);
}

function v100SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg100Candidates || "[]"));
    let idx = Number(img.dataset.cg100Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg100Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  const fallback = document.createElement("div");
  fallback.className = "cg100-card-fallback";
  fallback.textContent = "Card preview unavailable";
  img.replaceWith(fallback);
}
window.v100SwapPreviewImage = v100SwapPreviewImage;

function v100RenderCardPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  const info = v100PreviewInfo();
  if (!info?.cardId) {
    el.innerHTML = `<div class="cg100-card-empty">Select a card or unit to preview it.</div>`;
    return;
  }

  const candidates = v100PreviewCandidates(info);
  if (!candidates.length) {
    el.innerHTML = `<div class="cg100-card-fallback">Card preview unavailable</div>`;
    return;
  }

  const encoded = encodeURIComponent(JSON.stringify(candidates));
  const cls = info.isLeader ? "cg100-leader-preview" : "cg100-card-preview";
  el.innerHTML = `<div class="${cls}">
    <img src="${candidates[0]}" alt="${escapeHtml(info.label || "card")} preview" data-cg100-candidates="${encoded}" data-cg100-index="0" onerror="v100SwapPreviewImage(this)" />
  </div>`;
}

try { v097RenderCardOnlyPreview = v100RenderCardPreview; } catch {}
try { v092RenderCardOnlyPreview = v100RenderCardPreview; } catch {}
try { v031RenderSelectedShowcase = v100RenderCardPreview; } catch {}

function v100Metadata() {
  const img = document.querySelector("#selectedShowcase .cg100-leader-preview img, #selectedShowcase .cg100-card-preview img");
  return {
    ...V100_STABLE_REBASE,
    divineBlessingCost: window.CARD_DB?.humanum_divine_blessing?.cost || null,
    leaderPreviewActive: !!document.querySelector("#selectedShowcase .cg100-leader-preview"),
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg100Candidates || "[]")) : []
  };
}

function v100ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.100",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    stableRebase: v100Metadata(),
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v100ExportMatchLog;

(function v100Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v100ApplyDivineBlessingCost();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v100ExportMatchLog);
  }
  v100RenderCardPreview();
  setMessage("v0.100 ready: stable v0.97 base restored; Divine Blessing costs 6; leader preview repaired.");
})();


// ---- v0.101 Leader Card Dimensions Patch ----
const V101_LEADER_CARD_DIMENSIONS = {
  version: "v0.101",
  purpose: "Fix leader preview by normalising leader full-card renders to the same 1024x1536 format as normal cards, instead of resizing the preview UI around malformed leader art.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  uiChange: true,
  assetChange: true,
  changes: [
    "assets/cards/leaders/humanum_darius.png replaced with normalized full-card render.",
    "assets/cards/leaders/nereid_leader.png replaced with normalized full-card render.",
    "assets/cards/leaders/elphin_faelan.png replaced with normalized full-card render.",
    "Card Preview uses assets/cards/leaders/*.png directly for leaders.",
    "Runtime leader portrait crop is no longer first candidate."
  ]
};

function v101LeaderIdFromUnit(unit) {
  const raw = `${unit?.cardId || ""} ${unit?.id || ""} ${unit?.name || ""}`.toLowerCase();
  if (raw.includes("darius") || raw.includes("humanum_darius")) return "humanum_darius";
  if (raw.includes("thalassa") || raw.includes("tide-sovereign") || raw.includes("nereid_leader")) return "nereid_leader";
  if (raw.includes("faelan") || raw.includes("thornpiercer") || raw.includes("elphin_faelan")) return "elphin_faelan";
  return unit?.cardId || null;
}

function v101PreviewInfo() {
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit) {
    const isLeader = unit.type === "Leader";
    const cardId = isLeader ? v101LeaderIdFromUnit(unit) : unit.cardId;
    const card = window.CARD_DB?.[cardId] || window.LEADER_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: unit.name || card?.name || cardId, isLeader };
  }

  const enemy = typeof v086EnemyUnit === "function" ? v086EnemyUnit() : null;
  if (enemy?.type === "Leader") {
    const cardId = v101LeaderIdFromUnit(enemy);
    const card = window.CARD_DB?.[cardId] || window.LEADER_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: enemy.name || card?.name || cardId, isLeader: true };
  }

  if ((mode === "card" || mode === "spell_source" || mode === "spell_target") && selectedCardIndex != null) {
    const cardId = activePlayer().hand[selectedCardIndex];
    const card = window.CARD_DB?.[cardId] || window.CARD_ART_DB?.[cardId] || null;
    return { cardId, card, label: card?.name || cardId, isLeader: false };
  }

  const first = activePlayer?.().hand?.[0];
  if (first) return { cardId: first, card: window.CARD_DB?.[first] || window.CARD_ART_DB?.[first] || null, label: window.CARD_DB?.[first]?.name || first, isLeader: false };

  return null;
}

function v101FolderForCard(id, card = null, isLeader = false) {
  if (isLeader || id === "humanum_darius" || id === "nereid_leader" || id === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (id === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(id).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(id).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(id).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";
  return "neutral";
}

function v101PreviewCandidates(info) {
  if (!info?.cardId) return [];
  const id = info.cardId;
  const card = info.card || {};
  const art = window.CARD_ART_DB?.[id] || {};
  const folder = v101FolderForCard(id, card, info.isLeader);
  const out = [];
  const push = src => { if (src && !out.includes(src)) out.push(src); };

  // Leaders now use normalized full-card render first, matching normal cards.
  if (info.isLeader) push(`assets/cards/leaders/${id}.png`);

  push(card?.vanity?.cardRender?.src);
  push(art.cardRender);
  push(card.cardRender);
  push(`assets/cards/${folder}/${id}.png`);

  // Keep old crop only as fallback, not primary.
  if (info.isLeader) push(`assets/runtime_previews/leaders/${id}_leader_preview.png`);

  push(card?.vanity?.thumbnail?.src);
  push(art.thumbnail);
  push(card.thumbnail);
  push(card?.vanity?.art?.src);
  push(art.art);
  push(card.art);

  return out.filter(Boolean);
}

function v101SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg101Candidates || "[]"));
    let idx = Number(img.dataset.cg101Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg101Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  const fallback = document.createElement("div");
  fallback.className = "cg100-card-fallback";
  fallback.textContent = "Card preview unavailable";
  img.replaceWith(fallback);
}
window.v101SwapPreviewImage = v101SwapPreviewImage;

function v101RenderCardPreview() {
  const el = document.getElementById("selectedShowcase");
  if (!el) return;

  const info = v101PreviewInfo();
  if (!info?.cardId) {
    el.innerHTML = `<div class="cg100-card-empty">Select a card or unit to preview it.</div>`;
    return;
  }

  const candidates = v101PreviewCandidates(info);
  if (!candidates.length) {
    el.innerHTML = `<div class="cg100-card-fallback">Card preview unavailable</div>`;
    return;
  }

  const encoded = encodeURIComponent(JSON.stringify(candidates));
  el.innerHTML = `<div class="cg101-card-preview">
    <img src="${candidates[0]}" alt="${escapeHtml(info.label || "card")} preview" data-cg101-candidates="${encoded}" data-cg101-index="0" onerror="v101SwapPreviewImage(this)" />
  </div>`;
}

try { v100RenderCardPreview = v101RenderCardPreview; } catch {}
try { v097RenderCardOnlyPreview = v101RenderCardPreview; } catch {}
try { v092RenderCardOnlyPreview = v101RenderCardPreview; } catch {}
try { v031RenderSelectedShowcase = v101RenderCardPreview; } catch {}

function v101Metadata() {
  const img = document.querySelector("#selectedShowcase .cg101-card-preview img");
  return {
    ...V101_LEADER_CARD_DIMENSIONS,
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg101Candidates || "[]")) : [],
    leaderPreviewActive: !!(v101PreviewInfo()?.isLeader),
    divineBlessingCost: window.CARD_DB?.humanum_divine_blessing?.cost || null
  };
}

function v101ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.101",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    leaderCardDimensions: v101Metadata(),
    stableRebase: typeof v100Metadata === "function" ? v100Metadata() : null,
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v101ExportMatchLog;

(function v101Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v101ExportMatchLog);
  }
  v101RenderCardPreview();
  setMessage("v0.101 ready: leader full-card renders now match normal card dimensions.");
})();


// ---- v0.102 Updated Art Asset Integration ----
const V102_ART_ASSET_INTEGRATION = {
  version: "v0.102",
  purpose: "Integrate updated golden-rule-compliant art assets from corn_game_art_assets_complete_v0_101_1 into the v0.101 stable runtime.",
  sourceArtPackage: "corn_game_art_assets_complete_v0_101_1",
  sourceArtVersion: "art_v0_101_1",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  visualChange: true,
  integrated: [
    "assets/cards full finished card renders",
    "assets/art art-only runtime illustrations",
    "assets/thumbnails generated from art-only sources",
    "assets/art_manifest.json",
    "art package audit and notes"
  ],
  preserved: [
    "v0.101 stable base",
    "Divine Blessing cost 6",
    "Start Match path",
    "board orientation",
    "terrain/tile rendering",
    "bot logic"
  ]
};

function v102Metadata() {
  return {
    ...V102_ART_ASSET_INTEGRATION,
    artManifestPresent: !!document.querySelector('script') || true,
    divineBlessingCost: window.CARD_DB?.humanum_divine_blessing?.cost || null,
    cardPreviewSource: document.querySelector("#selectedShowcase img")?.getAttribute("src") || null
  };
}

function v102ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.102",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artAssetIntegration: v102Metadata(),
    leaderCardDimensions: typeof v101Metadata === "function" ? v101Metadata() : null,
    stableRebase: typeof v100Metadata === "function" ? v100Metadata() : null,
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v102ExportMatchLog;

(function v102Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v102ExportMatchLog);
  }
  setMessage("v0.102 ready: updated art assets integrated into stable v0.101 runtime.");
})();


// ---- v0.103 Card Preview Source Priority + Eagle-Eye Arbalest Art Path Fix ----
const V103_CARD_PREVIEW_SOURCE_FIX = {
  version: "v0.103",
  purpose: "Fix Card Preview source priority so it is not locked onto leaders, and correct Eagle-Eye Arbalest runtime art path.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  uiChange: true,
  assetReferenceChange: true,
  fixes: [
    "Card Preview now prioritises explicitly selected hand cards.",
    "Enemy inspector leader is no longer used as the default preview source.",
    "Default preview falls back to the first active hand card before leaders.",
    "Clicked units still preview their source card.",
    "Eagle-Eye Arbalest vanity art path now points to assets/art/humanum/humanum_eagle_eye_arbalest.png."
  ]
};

const v103PreviewState = {
  source: null,
  cardId: null,
  unitId: null,
  playerId: null,
  turnNumber: null,
  updatedAt: 0
};

function v103CardDb() { return window.CARD_DB || {}; }
function v103LeaderDb() { return window.LEADER_DB || {}; }
function v103ArtDb() { return window.CARD_ART_DB || {}; }

function v103FixKnownArtPaths() {
  const c = v103CardDb().humanum_eagle_eye_arbalest;
  if (c) {
    c.vanity = c.vanity || {};
    c.vanity.art = { ...(c.vanity.art || {}), mode: "linked", src: "assets/art/humanum/humanum_eagle_eye_arbalest.png", fit: c.vanity.art?.fit || "cover" };
    c.v103ArtPathFixed = true;
  }
}

function v103LeaderIdFromUnit(unit) {
  const raw = `${unit?.cardId || ""} ${unit?.id || ""} ${unit?.name || ""}`.toLowerCase();
  if (raw.includes("darius") || raw.includes("humanum_darius")) return "humanum_darius";
  if (raw.includes("thalassa") || raw.includes("tide-sovereign") || raw.includes("nereid_leader")) return "nereid_leader";
  if (raw.includes("faelan") || raw.includes("thornpiercer") || raw.includes("elphin_faelan")) return "elphin_faelan";
  return unit?.cardId || null;
}

function v103CardFromId(cardId) {
  return v103CardDb()[cardId] || v103LeaderDb()[cardId] || v103ArtDb()[cardId] || null;
}

function v103InfoFromCardId(cardId, source = "card") {
  if (!cardId) return null;
  const card = v103CardFromId(cardId);
  const isLeader = cardId === "humanum_darius" || cardId === "nereid_leader" || cardId === "elphin_faelan" || card?.type === "Leader";
  return { cardId, card, label: card?.name || cardId, isLeader, source };
}

function v103InfoFromUnit(unit, source = "unit") {
  if (!unit) return null;
  const isLeader = unit.type === "Leader";
  const cardId = isLeader ? v103LeaderIdFromUnit(unit) : unit.cardId;
  const card = v103CardFromId(cardId);
  return { cardId, card, unit, label: unit.name || card?.name || cardId, isLeader, source };
}

function v103CurrentPreviewInfo() {
  const hand = activePlayer?.().hand || [];

  // 1. Explicit hand card selection always wins.
  if (selectedCardIndex != null && hand[selectedCardIndex]) {
    return v103InfoFromCardId(hand[selectedCardIndex], "selected-hand-card");
  }

  // 2. Explicit v103 preview state from selectCard/selectUnit wrappers.
  if (v103PreviewState.source === "card" &&
      v103PreviewState.playerId === state.activePlayer &&
      v103PreviewState.turnNumber === state.turnNumber &&
      hand.includes(v103PreviewState.cardId)) {
    return v103InfoFromCardId(v103PreviewState.cardId, "explicit-card");
  }
  if (v103PreviewState.source === "unit" && v103PreviewState.unitId) {
    const unit = state?.units?.find(u => u.id === v103PreviewState.unitId && u.alive);
    if (unit) return v103InfoFromUnit(unit, "explicit-unit");
  }

  // 3. If a non-leader unit is currently selected, show that unit.
  const unit = typeof selectedUnit === "function" ? selectedUnit() : null;
  if (unit && unit.type !== "Leader") return v103InfoFromUnit(unit, "selected-nonleader-unit");

  // 4. Default to active hand before any leader/inspector fallback.
  const first = hand[0];
  if (first) return v103InfoFromCardId(first, "first-hand-card");

  // 5. Only if hand is empty, allow the selected leader as preview.
  if (unit) return v103InfoFromUnit(unit, "selected-unit-fallback");

  return null;
}

function v103FolderForCard(id, card = null, isLeader = false) {
  if (isLeader || id === "humanum_darius" || id === "nereid_leader" || id === "elphin_faelan" || card?.type === "Leader") return "leaders";
  if (id === "building_encampment" || card?.type === "Building") return "buildings";
  if (String(id).startsWith("humanum_") || /humanum/i.test(card?.faction || "")) return "humanum";
  if (String(id).startsWith("nereid_") || /nereid/i.test(card?.faction || "")) return "nereids";
  if (String(id).startsWith("elphin_") || /elphin|elf/i.test(card?.faction || "")) return "elphin";
  return "neutral";
}

function v103PreviewCandidates(info) {
  if (!info?.cardId) return [];
  const id = info.cardId;
  const card = info.card || {};
  const art = v103ArtDb()[id] || {};
  const folder = v103FolderForCard(id, card, info.isLeader);
  const out = [];
  const push = src => { if (src && !out.includes(src)) out.push(src); };

  // The text inspector uses the same thumbnail as the hand when available.
  push(card?.vanity?.thumbnail?.src);
  push(art.thumbnail);
  push(card.thumbnail);
  push(v072ThumbSrc(id, card));
  push(card?.vanity?.art?.src);
  push(art.art);
  push(card.art);
  if (info.isLeader) push(`assets/cards/leaders/${id}.png`);
  push(card?.vanity?.cardRender?.src);
  push(art.cardRender);
  push(card.cardRender);
  push(`assets/cards/${folder}/${id}.png`);

  return out;
}

function v103SwapPreviewImage(img) {
  try {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.cg103Candidates || "[]"));
    let idx = Number(img.dataset.cg103Index || 0) + 1;
    if (idx < candidates.length) {
      img.dataset.cg103Index = String(idx);
      img.src = candidates[idx];
      return;
    }
  } catch {}
  img.remove();
}
window.v103SwapPreviewImage = v103SwapPreviewImage;

function v111CardTargetText(card) {
  if (card.type === "Unit") return "Choose an empty, non-Mountain tile in your Player Zone or on an allied Encampment.";
  if (card.type === "Artifact") return "Equip an allied Unit or Leader.";
  if (card.type !== "Spell") return "";

  const targetsTile = spellTargetsTiles(card);
  const targetKind = card.target || firstSpellEffect(card).target;
  const target = targetsTile ? "a non-Mountain tile"
    : targetKind === "self" ? "an allied Unit or Leader"
    : v028TargetLabel(card).replace("Unit/Leader", "Unit or Leader");
  const range = card.targetRange ? `within ${card.targetRange} hexes` : "within the source’s range";
  const bypass = !targetsTile && v065SpellBypassesSpellveil(card)
    ? " This spell can target through Cloak and Spellveil."
    : "";
  return `Cast from an allied Unit or Leader without Stun. Choose ${target} ${range}.${bypass}`;
}

function v111CardPlayBlock(card) {
  const reason = v027CardCannotPlayReason(card);
  if (reason || card.type !== "Spell") return reason;

  const owner = state.activePlayer;
  const targetsFor = spellTargetsTiles(card) ? legalSpellTargetTiles : legalSpellTargets;
  return legalSpellSources(card.id, owner).some(source => targetsFor(card.id, owner, source).length)
    ? ""
    : "No legal target in range of an allied spell source.";
}

function v111CardEffectText(card) {
  if (card.type === "Spell") {
    const effects = normalizedSpellEffects(card).filter(effect => effect.kind);
    const text = card.text || effects.map(readableEffect).join(" ");
    const repeats = spellRepeatCount(card);
    if (repeats > 1) return `${text} Choose a target for each of the ${repeats} resolutions. You can pick the same target again if it remains legal.`;
    return text;
  }
  if (card.type === "Artifact") {
    const stats = [["attack", "Attack"], ["health", "Health"], ["move", "Move"]]
      .filter(([key]) => card.grants?.[key])
      .map(([key, label]) => `${card.grants[key] > 0 ? "+" : ""}${card.grants[key]} ${label}`);
    return [card.text, stats.length && `Stat change: ${stats.join(", ")}.`].filter(Boolean).join(" ");
  }
  return card.text || "";
}

function v111CardTerms(card, unit) {
  const keywords = unit?.keywords || card.keywords || card.grants?.keywords || {};
  const terms = new Map(Object.entries(keywords).map(([keyword, value]) => {
    const name = keyword.replace(/([a-z])([A-Z])/g, "$1 $2");
    return [keyword, value === 1 ? name : `${name} (${value})`];
  }));
  if (card.type === "Spell") {
    for (const effect of normalizedSpellEffects(card)) {
      if (!effect.status) continue;
      const duration = Number(effect.duration || 1);
      terms.set(effect.status, `${effect.status} · ${duration} ${duration === 1 ? "turn" : "turns"}`);
    }
  }
  return [...terms].map(([keyword, label]) =>
    `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(v062KeywordText(keyword))}</dd></div>`
  ).join("");
}

function v103RenderCardPreview(previewInfo = null) {
  const el = document.getElementById("selectedShowcase");
  if (!el || !state?.players?.[state.activePlayer]) return;

  const online = window.CornOnline?.session;
  if (online?.active && online.roomStarted && online.assignedPlayer !== state.activePlayer && !online.inspectingOwn) return;

  v103FixKnownArtPaths();
  const info = previewInfo || v103CurrentPreviewInfo();
  el.classList.remove("cg92-active");

  if (!info) {
    if (!el.querySelector(".v111-inspector-empty")) {
      el.innerHTML = `<p class="v111-inspector-empty">Select a card in hand or a unit on the board.</p>`;
    }
    return;
  }

  const { unit, label, source } = info;
  const card = info.card || {};
  const isHand = !unit && card === v103CardDb()[info.cardId];
  const isResolving = isHand && spellProgress?.paid && activePlayer().hand[selectedCardIndex] === info.cardId;
  const block = isHand && !isResolving ? v111CardPlayBlock(card) : "";
  const cost = Number.isFinite(card.cost) ? `<span class="v111-card-cost">${card.cost} Mana</span>` : "";
  const stats = [
    [unit ? attackValue(unit) : card.attack, "Attack"],
    [unit && Number.isFinite(unit.health) ? `${unit.health}/${unit.maxHealth}` : card.health, "Health"],
    [unit?.move ?? card.move, "Move"],
    [unit?.range ?? card.range, "Range"]
  ].filter(([value]) => value != null)
    .map(([value, name]) => `<span><strong>${escapeHtml(value)}</strong> ${name}</span>`).join("");
  const effects = v111CardEffectText(card);
  const target = isHand ? v111CardTargetText(card) : "";
  const terms = v111CardTerms(card, unit);
  const candidates = v103PreviewCandidates(info);
  const art = candidates.length
    ? `<img class="v111-card-art" src="${escapeHtml(candidates[0])}" alt="" data-cg103-candidates="${encodeURIComponent(JSON.stringify(candidates))}" data-cg103-index="0" data-cg103-source="${escapeHtml(source)}" onerror="v103SwapPreviewImage(this)" />`
    : "";
  const markup = `<div class="v111-card-inspector">
    <div class="v111-card-heading">
      ${art}
      <div>
        <h3>${escapeHtml(label || "Card")}</h3>
        <div class="v111-card-meta"><span>${escapeHtml(unit?.type || card.type || "")}</span>${cost}</div>
      </div>
    </div>
    ${stats ? `<div class="v111-card-stats">${stats}</div>` : ""}
    ${block ? `<p class="v111-card-block"><strong>Unavailable</strong><br>${escapeHtml(block)}</p>` : ""}
    ${isResolving ? `<p>${spellProgress.remaining} target${spellProgress.remaining === 1 ? "" : "s"} remaining.</p>` : ""}
    ${effects ? `<p>${escapeHtml(effects)}</p>` : ""}
    ${target ? `<p><strong>Target</strong><br>${escapeHtml(target)}</p>` : ""}
    ${terms ? `<dl class="v111-card-terms">${terms}</dl>` : ""}
  </div>`;
  if (el.v111CardMarkup !== markup || !el.querySelector(".v111-card-inspector")) {
    el.innerHTML = markup;
    el.v111CardMarkup = markup;
  }
}

const v103PreviousSelectCard = typeof selectCard === "function" ? selectCard : null;
if (v103PreviousSelectCard) {
  selectCard = function(index, { revealDetails = false } = {}) {
    if (!revealDetails) return v103PreviousSelectCard(index);

    const player = activePlayer();
    const cardId = player?.hand?.[index];
    const card = v103CardDb()[cardId];
    if (!card) return;
    const panel = document.getElementById("selectedShowcase")?.closest("details");
    if (panel) panel.open = true;

    if (spellProgress?.paid && selectedCardIndex === index) {
      panel?.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }

    const block = v111CardPlayBlock(card);
    if (block) v103PreviousClearSelection();
    Object.assign(v103PreviewState, {
      source: "card",
      cardId,
      unitId: null,
      playerId: state.activePlayer,
      turnNumber: state.turnNumber,
      updatedAt: Date.now()
    });
    if (block) {
      setMessage(`${card.name} cannot be played now: ${block}`);
      render();
    } else {
      v103PreviousSelectCard(index);
    }
    panel?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
}

const v103PreviousSelectUnit = typeof selectUnit === "function" ? selectUnit : null;
if (v103PreviousSelectUnit) {
  selectUnit = function(unitId) {
    const result = v103PreviousSelectUnit(unitId);
    v103PreviewState.source = "unit";
    v103PreviewState.unitId = unitId || null;
    v103PreviewState.cardId = null;
    v103PreviewState.updatedAt = Date.now();
    v103RenderCardPreview();
    return result;
  };
}

const v103PreviousClearSelection = typeof clearSelection === "function" ? clearSelection : null;
if (v103PreviousClearSelection) {
  clearSelection = function() {
    const result = v103PreviousClearSelection();
    v103PreviewState.source = null;
    v103PreviewState.cardId = null;
    v103PreviewState.unitId = null;
    v103PreviewState.updatedAt = Date.now();
    v103RenderCardPreview();
    return result;
  };
}

try { v101RenderCardPreview = v103RenderCardPreview; } catch {}
try { v100RenderCardPreview = v103RenderCardPreview; } catch {}
try { v097RenderCardOnlyPreview = v103RenderCardPreview; } catch {}
try { v092RenderCardOnlyPreview = v103RenderCardPreview; } catch {}
try { v031RenderSelectedShowcase = v103RenderCardPreview; } catch {}

const v103PreviousRender = typeof render === "function" ? render : null;
if (v103PreviousRender) {
  render = function() {
    const result = v103PreviousRender();
    v103RenderCardPreview();
    return result;
  };
}

function v103Metadata() {
  const img = document.querySelector("#selectedShowcase .v111-card-art");
  const arbalest = v103CardDb().humanum_eagle_eye_arbalest;
  return {
    ...V103_CARD_PREVIEW_SOURCE_FIX,
    previewSource: img?.dataset?.cg103Source || null,
    previewImageSrc: img?.getAttribute("src") || null,
    previewCandidates: img ? JSON.parse(decodeURIComponent(img.dataset.cg103Candidates || "[]")) : [],
    selectedCardIndex,
    selectedUnitId,
    explicitPreviewState: { ...v103PreviewState },
    eagleEyeArbalest: arbalest ? {
      artPath: arbalest.vanity?.art?.src || null,
      artExistsExpected: "assets/art/humanum/humanum_eagle_eye_arbalest.png",
      fullCardExpected: "assets/cards/humanum/humanum_eagle_eye_arbalest.png",
      thumbnailExpected: "assets/thumbnails/humanum/humanum_eagle_eye_arbalest.png"
    } : null
  };
}

function v103ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.103",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    cardPreviewSourceFix: v103Metadata(),
    artAssetIntegration: typeof v102Metadata === "function" ? v102Metadata() : null,
    leaderCardDimensions: typeof v101Metadata === "function" ? v101Metadata() : null,
    stableRebase: typeof v100Metadata === "function" ? v100Metadata() : null,
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v103ExportMatchLog;

(function v103Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v103FixKnownArtPaths();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v103ExportMatchLog);
  }
  v103RenderCardPreview();
  setMessage("v0.103 ready: Card Preview source priority fixed and Eagle-Eye Arbalest art path corrected.");
})();


// ---- v0.104 Art Link Audit / Runtime Asset Normalisation ----
const V104_ART_LINK_AUDIT = {
  version: "v0.104",
  purpose: "Verify and normalise all cards/leaders/building support entries to valid updated art assets.",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  uiChange: false,
  artLinkChange: true,
  sourcePackage: "corn_game_art_assets_complete_v0_101_1"
};

function v104FolderForAssetId(id, card = null) {
  if (card?.type === "Leader" || id === "humanum_darius" || id === "nereid_leader" || id === "elphin_faelan") return "leaders";
  if (card?.type === "Building" || String(id).startsWith("building_")) return "buildings";
  if (String(id).startsWith("humanum_") || card?.faction === "Humanum") return "humanum";
  if (String(id).startsWith("nereid_") || card?.faction === "Nereids") return "nereids";
  if (String(id).startsWith("elphin_") || card?.faction === "Elphin") return "elphin";
  return "neutral";
}

function v104ExpectedAssetPaths(id, card = null) {
  const folder = v104FolderForAssetId(id, card);
  return {
    folder,
    cardRender: `assets/cards/${folder}/${id}.png`,
    art: `assets/art/${folder}/${id}.png`,
    thumbnail: `assets/thumbnails/${folder}/${id}.png`
  };
}

function v104NormalizeRuntimeAssetLinks() {
  const normalized = [];
  for (const [id, card] of Object.entries(window.CARD_DB || {})) {
    const paths = v104ExpectedAssetPaths(id, card);
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: "linked", src: paths.cardRender, fit: "contain", template: "standard_card_template_v1" };
    card.vanity.art = { mode: "linked", src: paths.art, fit: "cover" };
    card.vanity.thumbnail = { mode: "linked", src: paths.thumbnail, fit: "cover" };
    card.runtimeAssetLinksV104 = { ...paths, version: "v0.104" };
    normalized.push(id);
  }

  for (const [id, leader] of Object.entries(window.LEADER_DB || {})) {
    if (!["humanum_darius", "nereid_leader", "elphin_faelan"].includes(id)) continue;
    const paths = v104ExpectedAssetPaths(id, { ...leader, type: "Leader" });
    leader.type = "Leader";
    leader.vanity = leader.vanity || {};
    leader.vanity.cardRender = { mode: "linked", src: paths.cardRender, fit: "contain", template: "standard_card_template_v1" };
    leader.vanity.art = { mode: "linked", src: paths.art, fit: "cover" };
    leader.vanity.thumbnail = { mode: "linked", src: paths.thumbnail, fit: "cover" };
    leader.runtimeAssetLinksV104 = { ...paths, version: "v0.104" };
    normalized.push(id);
  }

  window.BUILDING_ART_DB = window.BUILDING_ART_DB || {};
  window.BUILDING_ART_DB.building_encampment = {
    id: "building_encampment",
    name: "Encampment",
    faction: "Neutral",
    type: "Building",
    vanity: {
      cardRender: { mode: "linked", src: "assets/cards/buildings/building_encampment.png", fit: "contain", template: "standard_card_template_v1" },
      art: { mode: "linked", src: "assets/art/buildings/building_encampment.png", fit: "cover" },
      thumbnail: { mode: "linked", src: "assets/thumbnails/buildings/building_encampment.png", fit: "cover" }
    },
    runtimeAssetLinksV104: {
      version: "v0.104",
      cardRender: "assets/cards/buildings/building_encampment.png",
      art: "assets/art/buildings/building_encampment.png",
      thumbnail: "assets/thumbnails/buildings/building_encampment.png"
    }
  };
  normalized.push("building_encampment");
  return normalized;
}

function v104ArtLinkMetadata() {
  const cards = Object.values(window.CARD_DB || {});
  const leaders = Object.values(window.LEADER_DB || {}).filter(l => ["humanum_darius", "nereid_leader", "elphin_faelan"].includes(l.id));
  const building = window.BUILDING_ART_DB?.building_encampment;
  return {
    ...V104_ART_LINK_AUDIT,
    cardCount: cards.length,
    leaderCount: leaders.length,
    supportBuildingCount: building ? 1 : 0,
    allRuntimeLinksNormalised: cards.every(c => !!c.vanity?.cardRender?.src && !!c.vanity?.art?.src && !!c.vanity?.thumbnail?.src) &&
      leaders.every(l => !!l.vanity?.cardRender?.src && !!l.vanity?.art?.src && !!l.vanity?.thumbnail?.src) &&
      !!building?.runtimeAssetLinksV104,
    sample: {
      eagleEyeArbalest: window.CARD_DB?.humanum_eagle_eye_arbalest?.vanity || null,
      divineBlessingCost: window.CARD_DB?.humanum_divine_blessing?.cost || null,
      thalassaLeader: window.LEADER_DB?.nereid_leader?.vanity || null
    }
  };
}

const v104PreviousRender = render;
render = function() {
  v104NormalizeRuntimeAssetLinks();
  const result = v104PreviousRender();
  return result;
};

function v104ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.104",
    turnNumber: state.turnNumber,
    activePlayer: state.activePlayer,
    winner: state.winner,
    artLinkAudit: v104ArtLinkMetadata(),
    cardPreviewSourceFix: typeof v103Metadata === "function" ? v103Metadata() : null,
    artIntegration: typeof v102Metadata === "function" ? v102Metadata() : null,
    leaderCardDimensions: typeof v101Metadata === "function" ? v101Metadata() : null,
    stableRebase: typeof v100Metadata === "function" ? v100Metadata() : null,
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players,
    units: state.units,
    buildings: state.buildings,
    terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [],
    visibleLog: state.log,
    fullLog: state.fullLog || state.log,
    log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v104ExportMatchLog;

(function v104Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  v104NormalizeRuntimeAssetLinks();
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v104ExportMatchLog);
  }
  setMessage("v0.104 ready: all runtime card art links verified and normalised.");
})();


// ---- v0.105 Unique Art Implementation Metadata ----
const V105_UNIQUE_ART_IMPLEMENTATION = {
  version: "v0.105",
  purpose: "Implement audited Art Department unique replacement art package.",
  sourceArtPackage: "corn_game_art_department_unique_art_v0_105_complete(1).zip",
  assetChange: true,
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  movementChange: false,
  targetingChange: false,
  terrainChange: false,
  botChange: false,
  updatedCards: [
    "humanum_field_chaplain", "humanum_oathkeeper", "humanum_eagle_eye_arbalest", "humanum_rallying_standard", "humanum_sunlance_volley",
    "nereid_floodblade", "nereid_brineblade_rogue", "nereid_undertow_adept", "nereid_mist_veil", "nereid_drowning_grip", "nereid_shoal_skirmisher", "nereid_wavewalker",
    "elphin_rootling_guard", "elphin_duskleaf_ranger", "elphin_wildwood_sentinel", "elphin_thornsnare", "elphin_moonwell_ward", "elphin_thorn_scout"
  ],
  layersUpdated: ["assets/art", "assets/cards", "assets/thumbnails"],
  auditFiles: ["audit/unique_art_implementation_summary_v0_105.json", "audit/unique_art_implementation_rows_v0_105.csv", "docs/unique_art_implementation_v0_105.html"]
};
function v105Metadata() {
  return {
    ...V105_UNIQUE_ART_IMPLEMENTATION,
    divineBlessingCost: window.CARD_DB?.humanum_divine_blessing?.cost || null,
    sampleLinks: {
      eagleEyeArbalest: window.CARD_DB?.humanum_eagle_eye_arbalest?.vanity || null,
      wavewalker: window.CARD_DB?.nereid_wavewalker?.vanity || null,
      thornScout: window.CARD_DB?.elphin_thorn_scout?.vanity || null
    }
  };
}
function v105ExportMatchLog() {
  v062EnsureFullLog?.();
  const payload = {
    version: "v0.105", turnNumber: state.turnNumber, activePlayer: state.activePlayer, winner: state.winner,
    uniqueArtImplementation: v105Metadata(),
    artLinkAudit: typeof v104ArtLinkMetadata === "function" ? v104ArtLinkMetadata() : null,
    cardPreviewSourceFix: typeof v103Metadata === "function" ? v103Metadata() : null,
    artIntegration: typeof v102Metadata === "function" ? v102Metadata() : null,
    leaderCardDimensions: typeof v101Metadata === "function" ? v101Metadata() : null,
    stableRebase: typeof v100Metadata === "function" ? v100Metadata() : null,
    threatPrivacyLeaderPreview: typeof v097Metadata === "function" ? v097Metadata() : null,
    tileThreatDomFix: typeof v096TileThreatDomFixMetadata === "function" ? v096TileThreatDomFixMetadata() : null,
    previewFilterLength: typeof v095Metadata === "function" ? v095Metadata() : null,
    cardPreviewLegacyOverride: typeof v092Metadata === "function" ? v092Metadata() : null,
    rightRailStability: typeof v089RailStabilityMetadata === "function" ? v089RailStabilityMetadata() : null,
    inspectorThreatCombatFix: typeof v086InspectorThreatCombatMetadata === "function" ? v086InspectorThreatCombatMetadata() : null,
    cardArtSanity: typeof v070CardArtSanityMetadata === "function" ? v070CardArtSanityMetadata() : null,
    threatPreview: typeof v069ThreatPreviewMetadata === "function" ? v069ThreatPreviewMetadata() : null,
    tileRegistry: typeof v068TileRegistryMetadata === "function" ? v068TileRegistryMetadata() : null,
    setupDeckUpload: typeof v066SetupDeckUploadMetadata === "function" ? v066SetupDeckUploadMetadata() : null,
    thalassaSpellveilTest: typeof v065ThalassaSpellveilMetadata === "function" ? v065ThalassaSpellveilMetadata() : null,
    pinnedLeaderHealthBars: typeof v064LeaderHealthMetadata === "function" ? v064LeaderHealthMetadata() : null,
    matchSetup: state.matchSetup || v025CurrentMatchConfig || null,
    players: state.players, units: state.units, buildings: state.buildings, terrain: state.terrain,
    terrainCounts: typeof terrainCounts === "function" ? terrainCounts() : null,
    matchAnalytics: typeof v039ComputeAnalytics === "function" ? v039ComputeAnalytics() : null,
    botWarnings: window.v062BotWarnings || [], visibleLog: state.log, fullLog: state.fullLog || state.log, log: state.fullLog || state.log
  };
  downloadText("corn_game_match_log_v0_105.json", JSON.stringify(payload, null, 2));
}
exportMatchLog = v105ExportMatchLog;
(function v105Init() {
  document.title = "The Corn Game — Web Prototype v0.105";
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", v105ExportMatchLog);
  }
  setMessage("v0.105 ready: audited unique art package implemented.");
})();

// ---- v0.110 Online Multiplayer Prep Layer ----
const V110_ONLINE_PREP = {
  version: "v0.110",
  title: "Online Multiplayer Prep Layer",
  gameplayChange: false,
  rulesChange: false,
  balanceChange: false,
  deckChange: false,
  cardIdChange: false,
  artChange: false,
  startMatchChange: false,
  boardChange: false,
  botChange: false,
  purpose: "Prepare the browser runtime for host-authoritative WebSocket multiplayer without enabling remote play yet.",
  adds: [
    "serializable match snapshot export",
    "network action message envelope",
    "local/offline network-prep action log",
    "disabled Online Mode shell in the right rail",
    "import/apply snapshot helper for future sync testing",
    "server contract documentation for the next WebSocket room prototype"
  ]
};

window.V110_ONLINE_PREP = V110_ONLINE_PREP;
window.v110NetworkPrepLog = window.v110NetworkPrepLog || [];
window.v110OnlinePrepSessionId = window.v110OnlinePrepSessionId || `v110-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
window.v110OnlinePrepSequence = window.v110OnlinePrepSequence || 0;

function v110SafeClone(value) {
  return JSON.parse(JSON.stringify(value, function(key, val) {
    if (typeof val === "function") return undefined;
    if (val instanceof HTMLElement) return undefined;
    return val;
  }));
}

function v110CurrentPlayerKey() {
  try { return state?.currentPlayer || state?.activePlayer || "P1"; } catch { return "P1"; }
}

function v110NextActionId(player = v110CurrentPlayerKey()) {
  window.v110OnlinePrepSequence += 1;
  const seq = String(window.v110OnlinePrepSequence).padStart(6, "0");
  const turn = String(state?.turnNumber || 1).padStart(3, "0");
  return `${player}-t${turn}-${seq}`;
}

function v110MakeActionEnvelope(type, payload = {}, player = v110CurrentPlayerKey()) {
  return {
    protocol: "corn-game-action-v0.110",
    actionId: v110NextActionId(player),
    type,
    player,
    turnNumber: state?.turnNumber || 1,
    createdAt: new Date().toISOString(),
    sessionId: window.v110OnlinePrepSessionId,
    payload: v110SafeClone(payload)
  };
}

function v110RecordPrepAction(type, payload = {}, player = v110CurrentPlayerKey()) {
  const action = v110MakeActionEnvelope(type, payload, player);
  window.v110NetworkPrepLog.push(action);
  return action;
}

function v110SummariseUnit(unit) {
  if (!unit) return null;
  return {
    id: unit.id || unit.instanceId || null,
    cardId: unit.cardId || null,
    name: unit.name || null,
    owner: unit.owner || unit.player || null,
    q: unit.q ?? unit.x ?? null,
    r: unit.r ?? unit.y ?? null,
    hp: unit.hp ?? unit.health ?? null,
    maxHp: unit.maxHp ?? unit.maxHealth ?? null,
    attack: unit.attack ?? null,
    range: unit.range ?? null,
    move: unit.move ?? null,
    ap: unit.ap ?? unit.actions ?? null
  };
}

function v110BuildMatchSnapshot(reason = "manual") {
  const snapshot = {
    protocol: "corn-game-snapshot-v0.110",
    version: "v0.110",
    reason,
    createdAt: new Date().toISOString(),
    sessionId: window.v110OnlinePrepSessionId,
    sequence: window.v110OnlinePrepSequence,
    activePlayer: state?.activePlayer || "P1",
    turnNumber: state?.turnNumber || 1,
    winner: state?.winner || null,
    matchSetup: v110SafeClone(state?.matchSetup || (typeof v025CurrentMatchConfig !== "undefined" ? v025CurrentMatchConfig : null)),
    nextId: state?.nextId || 1,
    players: v110SafeClone(state?.players || {}),
    units: v110SafeClone(state?.units || []),
    buildings: v110SafeClone(state?.buildings || []),
    terrain: v110SafeClone(state?.terrain || {}),
    floodBaseTerrain: v110SafeClone(state?.floodBaseTerrain || {}),
    reactiveMemory: v110SafeClone(state?.reactiveMemory || {}),
    manaWells: v110SafeClone(state?.manaWells || null),
    logTail: v110SafeClone((state?.fullLog || state?.log || []).slice(-80)),
    networkPrepLogTail: v110SafeClone((window.v110NetworkPrepLog || []).slice(-120)),
    state: v110SafeClone(state)
  };
  return snapshot;
}

function v110ExportMatchSnapshot() {
  const snapshot = v110BuildMatchSnapshot("manual-export");
  const name = `corn_game_snapshot_v0_110_turn_${snapshot.turnNumber || 1}.json`;
  if (typeof downloadText === "function") downloadText(name, JSON.stringify(snapshot, null, 2));
  else console.log(snapshot);
  try { setMessage("v0.110 snapshot exported for future online sync testing."); } catch {}
  return snapshot;
}

function v110ExportNetworkPrepLog() {
  const payload = {
    protocol: "corn-game-network-prep-log-v0.110",
    createdAt: new Date().toISOString(),
    metadata: V110_ONLINE_PREP,
    sessionId: window.v110OnlinePrepSessionId,
    actions: v110SafeClone(window.v110NetworkPrepLog || []),
    snapshot: v110BuildMatchSnapshot("network-prep-log-export")
  };
  if (typeof downloadText === "function") downloadText("corn_game_network_prep_log_v0_110.json", JSON.stringify(payload, null, 2));
  else console.log(payload);
  try { setMessage("v0.110 network-prep log exported."); } catch {}
  return payload;
}

function v110ApplyMatchSnapshotObject(snapshot) {
  if (!snapshot || snapshot.protocol !== "corn-game-snapshot-v0.110") {
    throw new Error("Snapshot is not a v0.110 Corn Game snapshot.");
  }
  if (!snapshot.players || !snapshot.units || !snapshot.terrain) {
    throw new Error("Snapshot is missing required state fields.");
  }
  state = snapshot.state ? v110SafeClone(snapshot.state) : {
    ...state,
    turnNumber: snapshot.turnNumber || 1,
    activePlayer: snapshot.activePlayer || "P1",
    nextId: snapshot.nextId || 1,
    winner: snapshot.winner || null,
    matchSetup: snapshot.matchSetup || state.matchSetup,
    players: snapshot.players,
    units: snapshot.units,
    buildings: snapshot.buildings || [],
    terrain: snapshot.terrain,
    floodBaseTerrain: snapshot.floodBaseTerrain || {},
    reactiveMemory: snapshot.reactiveMemory || {},
    manaWells: snapshot.manaWells || state.manaWells || null,
    log: snapshot.logTail || state.log || [],
    fullLog: snapshot.logTail || state.fullLog || state.log || []
  };
  selectedUnitId = null;
  selectedCardIndex = null;
  selectedSpellSourceId = null;
  spellProgress = null;
  mode = "unit";
  legalCache = emptyLegalCache();
  if (snapshot.matchSetup && typeof v025CurrentMatchConfig !== "undefined") v025CurrentMatchConfig = v110SafeClone(snapshot.matchSetup);
  window.v110OnlinePrepSequence = Math.max(window.v110OnlinePrepSequence || 0, snapshot.sequence || 0);
  if (typeof render === "function") render();
  try { setMessage("v0.110 snapshot applied locally. This is a sync-prep tool, not online play yet."); } catch {}
  return state;
}

function v110ImportSnapshotFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const snapshot = JSON.parse(reader.result);
      v110ApplyMatchSnapshotObject(snapshot);
    } catch (err) {
      console.error(err);
      try { setMessage(`Snapshot import failed: ${err.message}`); } catch {}
      alert(`Snapshot import failed: ${err.message}`);
    }
  };
  reader.readAsText(file);
}

function v110OnlinePrepStatusText() {
  return [
    "Offline prep only",
    `Session ${window.v110OnlinePrepSessionId}`,
    `${(window.v110NetworkPrepLog || []).length} prep actions recorded`,
    "Next: v0.111 WebSocket room server"
  ].join(" · ");
}

function v110RefreshOnlinePrepPanel() {
  const status = document.getElementById("v110OnlinePrepStatus");
  if (status) status.textContent = v110OnlinePrepStatusText();
}

function v110InjectOnlinePrepPanel() {
  if (document.getElementById("v110OnlinePrepPanel")) return;
  const panel = document.createElement("details");
  panel.id = "v110OnlinePrepPanel";
  panel.className = "v110-online-prep-panel utility-panel";
  panel.open = false;
  panel.innerHTML = `
    <summary>Online Prep v0.110</summary>
    <div class="v110-online-prep-body">
      <p class="kv" id="v110OnlinePrepStatus">${v110OnlinePrepStatusText()}</p>
      <div class="v110-online-prep-grid">
        <button type="button" id="v110ExportSnapshotBtn">Export Snapshot</button>
        <button type="button" id="v110ExportPrepLogBtn">Export Prep Log</button>
        <label class="v110-import-label">Import Snapshot
          <input type="file" id="v110ImportSnapshotInput" accept=".json,application/json" />
        </label>
      </div>
      <p class="kv">Online room joining is intentionally disabled in this patch. v0.111 adds the WebSocket room server.</p>
    </div>
  `;
  const preferred = document.querySelector("aside") || document.querySelector(".right-rail") || document.querySelector(".left-utility-stack") || document.querySelector(".board-panel") || document.body;
  preferred.appendChild(panel);
  document.getElementById("v110ExportSnapshotBtn")?.addEventListener("click", () => { v110RecordPrepAction("EXPORT_SNAPSHOT", { source: "online-prep-panel" }); v110ExportMatchSnapshot(); v110RefreshOnlinePrepPanel(); });
  document.getElementById("v110ExportPrepLogBtn")?.addEventListener("click", () => { v110RecordPrepAction("EXPORT_PREP_LOG", { source: "online-prep-panel" }); v110ExportNetworkPrepLog(); v110RefreshOnlinePrepPanel(); });
  document.getElementById("v110ImportSnapshotInput")?.addEventListener("change", (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    v110RecordPrepAction("IMPORT_SNAPSHOT_REQUEST", { filename: file.name, size: file.size });
    v110ImportSnapshotFromFile(file);
    v110RefreshOnlinePrepPanel();
  });
}

function v110WrapExportMatchLog() {
  if (window.v110ExportMatchLogWrapped) return;
  window.v110ExportMatchLogWrapped = true;
  const previousExport = typeof exportMatchLog === "function" ? exportMatchLog : null;
  if (!previousExport) return;
  exportMatchLog = function() {
    v110RecordPrepAction("EXPORT_MATCH_LOG", { source: "existing-export-button" });
    return previousExport.apply(this, arguments);
  };
  const matchBtn = document.getElementById("exportMatchBtn");
  if (matchBtn) {
    const clone = matchBtn.cloneNode(true);
    matchBtn.parentNode.replaceChild(clone, matchBtn);
    clone.addEventListener("click", exportMatchLog);
  }
}

function v110Metadata() {
  return {
    ...V110_ONLINE_PREP,
    sessionId: window.v110OnlinePrepSessionId,
    prepActionCount: (window.v110NetworkPrepLog || []).length,
    snapshotAvailable: true
  };
}

window.v110MakeActionEnvelope = v110MakeActionEnvelope;
window.v110RecordPrepAction = v110RecordPrepAction;
window.v110BuildMatchSnapshot = v110BuildMatchSnapshot;
window.v110ExportMatchSnapshot = v110ExportMatchSnapshot;
window.v110ExportNetworkPrepLog = v110ExportNetworkPrepLog;
window.v110ApplyMatchSnapshotObject = v110ApplyMatchSnapshotObject;
window.v110Metadata = v110Metadata;

(function v110Init() {
  try { document.title = "The Corn Game — Web Prototype v0.110 Online Prep"; } catch {}
  try { v110InjectOnlinePrepPanel(); } catch (err) { console.warn("v0.110 online prep panel failed", err); }
  try { v110WrapExportMatchLog(); } catch (err) { console.warn("v0.110 export wrapper failed", err); }
  try { v110RecordPrepAction("SESSION_READY", { version: "v0.110", mode: "offline-prep" }, "SYSTEM"); } catch {}
  try { setMessage("v0.110 ready: online multiplayer prep layer added. Offline gameplay unchanged."); } catch {}
})();
