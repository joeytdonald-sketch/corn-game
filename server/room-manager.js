import { createHash, randomInt } from "node:crypto";

import { redactSnapshot, resolveHiddenCards } from "./hidden-cards.js";

export const ACTION_PROTOCOL = "corn-game-action-v0.111";
export const SNAPSHOT_PROTOCOL = "corn-game-snapshot-v0.111";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_ACTION_HISTORY_LIMIT = 512;
const DEFAULT_ROOM_TTL_MS = 30 * 60 * 1000;
const DEFAULT_MAX_ROOMS = 1000;
const MAX_SNAPSHOT_BYTES = 512 * 1024;
const ALL_SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
const SEAT_COUNT_WORDS = { 2: "two", 3: "three", 4: "four", 6: "six" };
const DEFAULT_SKIP_GRACE_MS = 90 * 1000; // v0.145: was 20 s

export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
// v0.159: tables of 2, 3, 4 or 6 (there is no 5-player board).
const ALLOWED_SEAT_COUNTS = [2, 3, 4, 6];

export function normalizeSeatCount(seatCount) {
  if (seatCount == null) return MIN_SEATS;
  if (!Number.isInteger(seatCount) || !ALLOWED_SEAT_COUNTS.includes(seatCount)) {
    throw new ProtocolError("INVALID_SEAT_COUNT", `seatCount must be ${ALLOWED_SEAT_COUNTS.join(", ")}.`);
  }
  return seatCount;
}

export function seatIdsFor(seatCount) {
  return ALL_SEATS.slice(0, seatCount);
}

function normalizeBotSeats(botSeats, seatCount) {
  if (botSeats == null) return new Set();
  const allowedSeats = seatCount > MIN_SEATS ? seatIdsFor(seatCount).slice(1) : [];
  if (!Array.isArray(botSeats) || botSeats.length > allowedSeats.length
    || botSeats.some((seatId) => !allowedSeats.includes(seatId)) || new Set(botSeats).size !== botSeats.length) {
    throw new ProtocolError("INVALID_BOT_SEATS", "botSeats must list distinct non-host seats in a three-, four- or six-player room.");
  }
  return new Set(allowedSeats.filter((seatId) => botSeats.includes(seatId)));
}

function isSeatId(value) {
  return ALL_SEATS.includes(value);
}

export class ProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
  }
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertString(value, code, message, { min = 1, max = 128 } = {}) {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    throw new ProtocolError(code, message);
  }
  return value;
}

export function validateClientId(clientId) {
  assertString(clientId, "INVALID_CLIENT_ID", "clientId must be 3 to 80 characters.", { min: 3, max: 80 });
  if (!/^[A-Za-z0-9._:-]+$/.test(clientId)) {
    throw new ProtocolError("INVALID_CLIENT_ID", "clientId contains unsupported characters.");
  }
  return clientId;
}

export function normalizeRoomCode(roomCode) {
  assertString(roomCode, "INVALID_ROOM_CODE", "roomCode is required.", { min: 4, max: 12 });
  return roomCode.trim().toUpperCase();
}

export function validateSnapshot(snapshot) {
  if (!isPlainObject(snapshot) || snapshot.protocol !== SNAPSHOT_PROTOCOL) {
    throw new ProtocolError("INVALID_SNAPSHOT", `Snapshot protocol must be ${SNAPSHOT_PROTOCOL}.`);
  }
  if (!isPlainObject(snapshot.state)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot must contain a state object.");
  }

  const { state } = snapshot;
  if (!Number.isInteger(state.turnNumber) || state.turnNumber < 1) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.turnNumber must be a positive integer.");
  }
  if (!isSeatId(state.activePlayer)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.activePlayer must be P1 to P6.");
  }
  if (!isPlainObject(state.players) || !isPlainObject(state.players.P1) || !isPlainObject(state.players.P2)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.players must contain P1 and P2 objects.");
  }
  if (!isPlainObject(state.players[state.activePlayer])) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.activePlayer must have a players entry.");
  }
  if (!Array.isArray(state.units)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.units must be an array.");
  }
  if (!Array.isArray(state.buildings)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.buildings must be an array.");
  }
  if (!isPlainObject(state.terrain)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.terrain must be an object.");
  }
  if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > MAX_SNAPSHOT_BYTES) {
    throw new ProtocolError("SNAPSHOT_TOO_LARGE", "Snapshot exceeds the 512 KiB multiplayer limit.");
  }

  return snapshot;
}

export function validateActionEnvelope(action) {
  if (!isPlainObject(action) || action.protocol !== ACTION_PROTOCOL) {
    throw new ProtocolError("INVALID_ACTION", `Action protocol must be ${ACTION_PROTOCOL}.`);
  }
  assertString(action.actionId, "INVALID_ACTION", "action.actionId is required.");
  if (action.type !== "STATE_COMMIT") {
    throw new ProtocolError("INVALID_ACTION", "Only STATE_COMMIT actions are supported in v0.111.");
  }
  if (!isSeatId(action.player)) {
    throw new ProtocolError("INVALID_ACTION", "action.player must be P1 to P6.");
  }
  if (action.skipDisconnectedPlayer != null && !isSeatId(action.skipDisconnectedPlayer)) {
    throw new ProtocolError("INVALID_ACTION", "action.skipDisconnectedPlayer must name a seat.");
  }
  if (action.botPlayer != null && (!isSeatId(action.botPlayer) || action.skipDisconnectedPlayer != null)) {
    throw new ProtocolError("INVALID_ACTION", "action.botPlayer must name a seat and cannot be combined with a disconnected skip.");
  }
  if (!Number.isInteger(action.turnNumber) || action.turnNumber < 1) {
    throw new ProtocolError("INVALID_ACTION", "action.turnNumber must be a positive integer.");
  }
  if (!isPlainObject(action.payload)) {
    throw new ProtocolError("INVALID_ACTION", "action.payload must be an object.");
  }
  validateSnapshot(action.payload.snapshot);
  return action;
}

function actionFingerprint(action) {
  return createHash("sha256").update(JSON.stringify(action)).digest("hex");
}

export class RoomManager {
  constructor({
    actionHistoryLimit = DEFAULT_ACTION_HISTORY_LIMIT,
    roomTtlMs = DEFAULT_ROOM_TTL_MS,
    maxRooms = DEFAULT_MAX_ROOMS,
    now = () => Date.now(),
    codeGenerator = null,
    skipGraceMs = DEFAULT_SKIP_GRACE_MS
  } = {}) {
    this.rooms = new Map();
    this.closedRooms = new Map(); // v0.150.5: code -> closedAt; a closed room can't be restored
    this.actionHistoryLimit = actionHistoryLimit;
    this.roomTtlMs = roomTtlMs;
    this.maxRooms = maxRooms;
    this.now = now;
    this.skipGraceMs = skipGraceMs;
    this.codeGenerator = codeGenerator || (() => this.generateRoomCode());
  }

  generateRoomCode(length = 4) {
    let code = "";
    for (let index = 0; index < length; index += 1) {
      code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
    }
    return code;
  }

  createUniqueRoomCode() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = normalizeRoomCode(this.codeGenerator());
      if (!this.rooms.has(code)) return code;
    }
    throw new ProtocolError("ROOM_CODE_EXHAUSTED", "Could not allocate a unique room code.");
  }

  createRoom({ clientId, connection = null, seatCount = MIN_SEATS, botSeats = null }) {
    validateClientId(clientId);
    const normalizedSeatCount = normalizeSeatCount(seatCount);
    const normalizedBotSeats = normalizeBotSeats(botSeats, normalizedSeatCount);
    if (this.rooms.size >= this.maxRooms) {
      throw new ProtocolError("SERVER_CAPACITY", "The server has reached its active room limit.");
    }
    const roomCode = this.createUniqueRoomCode();
    const timestamp = this.now();
    const seats = {};
    for (const seatId of seatIdsFor(normalizedSeatCount)) seats[seatId] = null;
    seats.P1 = { clientId, connection, connected: true, disconnectedAt: null };
    const room = {
      code: roomCode,
      seatCount: normalizedSeatCount,
      botSeats: normalizedBotSeats,
      seats,
      revision: 0,
      snapshot: null,
      processedActions: new Map(),
      createdAt: timestamp,
      lastActivityAt: timestamp
    };
    this.rooms.set(roomCode, room);
    return this.membershipResult(room, "P1", false);
  }

  joinRoom({ roomCode, clientId, connection = null }) {
    validateClientId(clientId);
    const room = this.requireRoom(roomCode);
    const existingPlayer = this.playerForClient(room, clientId);

    if (existingPlayer) {
      const seat = room.seats[existingPlayer];
      const replacedConnection = seat.connection && seat.connection !== connection
        ? seat.connection
        : null;
      seat.connection = connection;
      seat.connected = true;
      seat.disconnectedAt = null;
      room.lastActivityAt = this.now();
      return {
        ...this.membershipResult(room, existingPlayer, true),
        replacedConnection
      };
    }

    const assignedPlayer = this.seatIds(room).find((seatId) => !room.seats[seatId] && !room.botSeats.has(seatId)) || null;
    if (!assignedPlayer) {
      throw new ProtocolError(
        "ROOM_FULL",
        `This room already has ${SEAT_COUNT_WORDS[room.seatCount] || room.seatCount} reserved player seats.`
      );
    }

    room.seats[assignedPlayer] = { clientId, connection, connected: true, disconnectedAt: null };
    room.lastActivityAt = this.now();
    return this.membershipResult(room, assignedPlayer, false);
  }

  // v0.149.4: rooms live in memory, so a server restart (every deploy) loses
  // them. A client that was mid-match rebuilds its room from its own copy.
  // Each client only sees its own hand and deck, so the first one back brings
  // the board and every later one fills in its own hidden cards; actions wait
  // until every human seat is back.
  restoreLobby({ code, clientId, connection, seat, seatCount, botSeats }) {
    let room = this.rooms.get(code);
    if (room) {
      if (this.playerForClient(room, clientId)) return this.joinRoom({ roomCode: code, clientId, connection });
      if (room.snapshot || room.revision > 0) throw new ProtocolError("ROOM_FULL", "This room is already running.");
    } else {
      if (this.rooms.size >= this.maxRooms) throw new ProtocolError("SERVER_CAPACITY", "The server has reached its active room limit.");
      const normalizedSeatCount = normalizeSeatCount(seatCount);
      const seats = {};
      for (const seatId of seatIdsFor(normalizedSeatCount)) seats[seatId] = null;
      const timestamp = this.now();
      room = {
        code, seatCount: normalizedSeatCount, botSeats: normalizeBotSeats(botSeats, normalizedSeatCount), seats,
        revision: 0, snapshot: null, processedActions: new Map(), createdAt: timestamp, lastActivityAt: timestamp
      };
      this.rooms.set(code, room);
    }
    if (!seatIdsFor(room.seatCount).includes(seat) || room.botSeats.has(seat)) throw new ProtocolError("INVALID_SEAT", "Invalid seat for this room.");
    if (room.seats[seat]) throw new ProtocolError("SEAT_TAKEN", "That seat was already taken.");
    room.seats[seat] = { clientId, connection, connected: true, disconnectedAt: null };
    room.lastActivityAt = this.now();
    return this.membershipResult(room, seat, true);
  }

  restoreRoom({ roomCode, clientId, connection = null, seat, seatCount, botSeats = null, revision, snapshot }) {
    validateClientId(clientId);
    const code = normalizeRoomCode(roomCode);
    if (!/^[A-Z0-9]{4}$/.test(code)) throw new ProtocolError("INVALID_ROOM_CODE", "Invalid room code.");
    if (this.closedRooms.has(code)) throw new ProtocolError("ROOM_CLOSED", "That room was closed. Start a new room.");
    // v0.149.9: a lobby (not started yet) lost to a restart comes back empty, and
    // each player who was in it gets their own seat back.
    if (!snapshot && revision === 0) return this.restoreLobby({ code, clientId, connection, seat, seatCount, botSeats });
    if (!snapshot || typeof snapshot !== "object" || !snapshot.state?.players || !Number.isInteger(revision) || revision < 1) {
      throw new ProtocolError("INVALID_SNAPSHOT", "A restore needs the match snapshot and its revision.");
    }
    const existing = this.rooms.get(code);
    if (existing && !existing.restoring) {
      if (this.playerForClient(existing, clientId)) return this.joinRoom({ roomCode: code, clientId, connection });
      throw new ProtocolError("ROOM_FULL", "This room is already running.");
    }
    if (!existing && this.rooms.size >= this.maxRooms) {
      throw new ProtocolError("SERVER_CAPACITY", "The server has reached its active room limit.");
    }
    const normalizedSeatCount = normalizeSeatCount(seatCount);
    if (!seatIdsFor(normalizedSeatCount).includes(seat) || !snapshot.state.players[seat]) {
      throw new ProtocolError("INVALID_SEAT", "Invalid seat for this room.");
    }
    const timestamp = this.now();
    let room = existing;
    if (!room) {
      const normalizedBotSeats = normalizeBotSeats(botSeats, normalizedSeatCount);
      const seats = {};
      for (const seatId of seatIdsFor(normalizedSeatCount)) seats[seatId] = null;
      room = {
        code,
        seatCount: normalizedSeatCount,
        botSeats: normalizedBotSeats,
        seats,
        revision,
        snapshot: structuredClone(snapshot),
        processedActions: new Map(),
        createdAt: timestamp,
        lastActivityAt: timestamp,
        restoring: new Set(seatIdsFor(normalizedSeatCount).filter((id) => !normalizedBotSeats.has(id)))
      };
      this.rooms.set(code, room);
    } else {
      if (room.seats[seat] && room.seats[seat].clientId !== clientId) {
        throw new ProtocolError("SEAT_TAKEN", "That seat was already restored by another player.");
      }
      if (revision > room.revision) {
        // A newer board: keep the hidden cards already restored by other seats.
        const next = structuredClone(snapshot);
        for (const seatId of seatIdsFor(room.seatCount)) {
          if (seatId === seat || room.restoring.has(seatId)) continue;
          for (const zone of ["hand", "deck"]) {
            const kept = room.snapshot.state.players[seatId]?.[zone];
            if (Array.isArray(kept) && next.state.players[seatId]) next.state.players[seatId][zone] = kept;
          }
        }
        room.snapshot = next;
        room.revision = revision;
      } else {
        // Same board: take only this seat's own hand and deck.
        const own = snapshot.state.players[seat];
        for (const zone of ["hand", "deck"]) {
          if (Array.isArray(own?.[zone])) room.snapshot.state.players[seat][zone] = structuredClone(own[zone]);
        }
        // Host's copy also holds the bots' hidden cards.
        if (seat === "P1") {
          for (const botSeat of room.botSeats) {
            for (const zone of ["hand", "deck"]) {
              const pile = snapshot.state.players[botSeat]?.[zone];
              if (Array.isArray(pile)) room.snapshot.state.players[botSeat][zone] = structuredClone(pile);
            }
          }
        }
      }
    }
    room.seats[seat] = { clientId, connection, connected: true, disconnectedAt: null };
    room.restoring.delete(seat);
    if (!room.restoring.size) delete room.restoring;
    room.lastActivityAt = timestamp;
    return { ...this.membershipResult(room, seat, true), restoring: room.restoring ? [...room.restoring] : [] };
  }

  membershipResult(room, assignedPlayer, reconnected) {
    return {
      roomCode: room.code,
      assignedPlayer,
      revision: room.revision,
      snapshot: this.snapshotView(room, assignedPlayer),
      reconnected,
      seatCount: room.seatCount,
      botSeats: [...room.botSeats],
      status: this.roomStatus(room)
    };
  }

  // The room's snapshot as one seat may see it: other players' hands and decks
  // are replaced by placeholder tokens.
  snapshotView(room, viewer) {
    return redactSnapshot(room.snapshot, { viewer, botSeats: room.botSeats });
  }

  snapshotFor(roomCode, viewer) {
    return this.snapshotView(this.requireRoom(roomCode), viewer);
  }

  seatIds(room) {
    return seatIdsFor(room.seatCount || MIN_SEATS);
  }

  occupiedSeats(room) {
    return this.seatIds(room).map((seatId) => room.seats[seatId]).filter(Boolean);
  }

  requireRoom(roomCode) {
    const normalized = normalizeRoomCode(roomCode);
    const room = this.rooms.get(normalized);
    if (!room) throw new ProtocolError("ROOM_NOT_FOUND", "Room not found.");
    return room;
  }

  playerForClient(room, clientId) {
    return this.seatIds(room).find((seatId) => room.seats[seatId]?.clientId === clientId) || null;
  }

  roomStatus(roomOrCode) {
    const room = typeof roomOrCode === "string" ? this.requireRoom(roomOrCode) : roomOrCode;
    const players = {};
    for (const seatId of this.seatIds(room)) {
      const humanSeat = room.seats[seatId];
      players[seatId] = room.botSeats.has(seatId)
        ? { occupied: true, connected: false, bot: true }
        : { occupied: Boolean(humanSeat), connected: Boolean(humanSeat?.connected), choice: humanSeat?.choice ?? null };
    }
    return {
      type: "ROOM_STATUS",
      roomCode: room.code,
      revision: room.revision,
      hasSnapshot: room.snapshot !== null,
      restoring: room.restoring ? [...room.restoring] : [],
      seatCount: room.seatCount,
      players
    };
  }

  // v0.145: a player's own Faction, Leader and deck, sent before the host starts.
  // The host's game applies it to that seat. Only short strings and a capped
  // list of card ids are kept.
  setSeatChoice({ roomCode, clientId, choice }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) throw new ProtocolError("NOT_IN_ROOM", "This client is not a player in that room.");
    const text = (value) => (typeof value === "string" ? value.slice(0, 80) : "");
    const raw = choice && typeof choice === "object" ? choice : {};
    const cardIds = Array.isArray(raw.cardIds)
      ? raw.cardIds.slice(0, 60).filter((id) => typeof id === "string" && id.length <= 80)
      : null;
    room.seats[player].choice = {
      faction: text(raw.faction),
      leader: text(raw.leader),
      deck: text(raw.deck),
      drafting: raw.drafting === true,
      cardIds: cardIds && cardIds.length ? cardIds : null,
      // v0.154: a player's own deck (the host checks it is legal before using it).
      custom: raw.custom && typeof raw.custom === "object" ? { name: text(raw.custom.name).slice(0, 40) } : null
    };
    room.lastActivityAt = this.now();
    return { roomCode: room.code, player };
  }

  connections(roomCode) {
    const room = this.requireRoom(roomCode);
    return this.occupiedSeats(room).map((seat) => seat.connection).filter(Boolean);
  }

  disconnect({ roomCode, clientId, connection = null }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) return null;
    const seat = room.seats[player];
    if (connection && seat.connection && seat.connection !== connection) return null;
    seat.connection = null;
    seat.connected = false;
    seat.disconnectedAt = this.now();
    room.lastActivityAt = this.now();
    return { roomCode: room.code, player, status: this.roomStatus(room) };
  }

  leaveRoom({ roomCode, clientId, connection = null }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) throw new ProtocolError("NOT_IN_ROOM", "Client is not a player in this room.");
    const seat = room.seats[player];
    if (connection && seat.connection && seat.connection !== connection) {
      throw new ProtocolError("NOT_IN_ROOM", "This connection does not own the room seat.");
    }
    room.seats[player] = null;
    room.lastActivityAt = this.now();
    if (this.occupiedSeats(room).length === 0) {
      this.rooms.delete(room.code);
      return { roomCode: room.code, player, deleted: true, status: null };
    }
    return { roomCode: room.code, player, deleted: false, status: this.roomStatus(room) };
  }

  // v0.158.12: when a match is over, the host brings everyone back to the room's lobby
  // (the same code, the same seats) for the next match, and may change how many seats
  // the room has and which are bots. Also used in the lobby to change the seats.
  resetLobby({ roomCode, clientId, seatCount = null, botSeats = null }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) throw new ProtocolError("NOT_IN_ROOM", "Client is not a player in this room.");
    if (player !== "P1") throw new ProtocolError("HOST_ONLY", "Only the host (P1) can bring the room back or change its seats.");
    if (room.restoring?.size) {
      throw new ProtocolError("ROOM_RESTORING", `The server restarted. Waiting for ${[...room.restoring].join(", ")} to reconnect.`);
    }
    if (room.snapshot && !room.snapshot.state?.winner) {
      throw new ProtocolError("MATCH_IN_PROGRESS", "The match isn't over yet. Finish it, or close the room.");
    }
    const count = seatCount == null ? room.seatCount : normalizeSeatCount(seatCount);
    const allowedBots = count > MIN_SEATS ? seatIdsFor(count).slice(1) : [];
    const wanted = botSeats == null ? [...room.botSeats].filter((seatId) => allowedBots.includes(seatId)) : botSeats;
    const bots = normalizeBotSeats(wanted.length ? wanted : null, count);
    for (const seatId of ALL_SEATS) {
      if (!room.seats[seatId]) continue;
      if (!seatIdsFor(count).includes(seatId)) {
        throw new ProtocolError("SEAT_OCCUPIED", `${seatId} is still in the room, so it can't go down to ${count} players. They need to leave first.`);
      }
      if (bots.has(seatId)) throw new ProtocolError("SEAT_OCCUPIED", `${seatId} is a player, so it can't be a bot.`);
    }
    const seats = {};
    for (const seatId of seatIdsFor(count)) seats[seatId] = room.seats[seatId] || null;
    room.seats = seats;
    room.seatCount = count;
    room.botSeats = bots;
    room.snapshot = null;
    room.revision += 1;
    room.lastActivityAt = this.now();
    return { roomCode: room.code, player };
  }

  // v0.150.5: any player in the room can end the game and close the room for everyone.
  closeRoom({ roomCode, clientId }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) throw new ProtocolError("NOT_IN_ROOM", "Client is not a player in this room.");
    const connections = this.connections(room.code);
    this.rooms.delete(room.code);
    this.closedRooms.set(room.code, this.now());
    for (const [code, at] of this.closedRooms) if (this.now() - at > this.roomTtlMs) this.closedRooms.delete(code);
    return { roomCode: room.code, player, connections };
  }

  isMember(roomCode, clientId) {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    return !!(room && this.playerForClient(room, clientId));
  }

  commitAction({ roomCode, clientId, baseRevision, action }) {
    const room = this.requireRoom(roomCode);
    const assignedPlayer = this.playerForClient(room, clientId);
    if (!assignedPlayer) {
      throw new ProtocolError("NOT_IN_ROOM", "Client is not a player in this room.");
    }

    if (room.restoring?.size) {
      throw new ProtocolError("ROOM_RESTORING", `The server restarted. Waiting for ${[...room.restoring].join(", ")} to reconnect before play continues.`);
    }
    validateActionEnvelope(action);
    if (action.player !== assignedPlayer) {
      throw new ProtocolError("PLAYER_MISMATCH", "action.player does not match the sender's assigned seat.");
    }
    if (action.turnNumber !== action.payload.snapshot.state.turnNumber) {
      throw new ProtocolError("TURN_MISMATCH", "action.turnNumber must match the submitted snapshot turn.");
    }

    const previous = room.processedActions.get(action.actionId);
    if (previous) {
      if (previous.clientId !== clientId || previous.fingerprint !== actionFingerprint(action)) {
        throw new ProtocolError("ACTION_ID_CONFLICT", "actionId was already used for a different action.");
      }
      return {
        duplicate: true,
        roomCode: room.code,
        revision: room.revision,
        acceptedRevision: previous.revision,
        actionId: action.actionId,
        snapshot: this.snapshotView(room, assignedPlayer)
      };
    }

    if (!Number.isInteger(baseRevision) || baseRevision < 0 || baseRevision !== room.revision) {
      throw new ProtocolError("REVISION_MISMATCH", `Expected baseRevision ${room.revision}.`);
    }

    if (!room.snapshot && assignedPlayer !== "P1") {
      throw new ProtocolError("INITIAL_STATE_REQUIRES_P1", "Only P1 may submit the initial canonical snapshot.");
    }
    const nextState = action.payload.snapshot.state;
    for (const seatId of ALL_SEATS) {
      const seatInRoom = this.seatIds(room).includes(seatId);
      if (seatInRoom && !isPlainObject(nextState.players[seatId])) {
        throw new ProtocolError("SEAT_COUNT_MISMATCH", `This ${room.seatCount}-player room needs a ${seatId} entry in the snapshot.`);
      }
      if (!seatInRoom && nextState.players[seatId] != null) {
        throw new ProtocolError("SEAT_COUNT_MISMATCH", `This ${room.seatCount}-player room has no ${seatId} seat.`);
      }
    }
    const currentState = room.snapshot?.state;
    if (action.botPlayer != null) {
      if (assignedPlayer !== "P1" || !room.botSeats.has(action.botPlayer)
        || currentState?.activePlayer !== action.botPlayer || currentState.winner) {
        throw new ProtocolError("BOT_TURN_NOT_ALLOWED", "Only the host can submit an action for the room's active bot seat.");
      }
    } else if (currentState && currentState.activePlayer !== assignedPlayer) {
      // v0.157: after a win in a best-of-3, the host may start the series' next game.
      const nextSeriesGame = !!currentState.winner && assignedPlayer === "P1" && !nextState.winner
        && isPlainObject(nextState.seriesV157) && isPlainObject(currentState.seriesV157)
        && nextState.seriesV157.id === currentState.seriesV157.id
        && Number(nextState.seriesV157.game) === Number(currentState.seriesV157.game) + 1;
      // v0.169: after a co-op Harvest Run fight ends, the host starts the run's next fight.
      const nextCoopFight = !!currentState.winner && assignedPlayer === "P1" && !nextState.winner
        && isPlainObject(nextState.harvestCoop) && isPlainObject(currentState.harvestCoop)
        && nextState.harvestCoop.id === currentState.harvestCoop.id
        && Number(nextState.harvestCoop.fight) === Number(currentState.harvestCoop.fight) + 1;
      if (!nextSeriesGame && !nextCoopFight) this.assertCanSkipDisconnectedPlayer(room, action, nextState);
    }

    const canonicalSnapshot = resolveHiddenCards(action.payload.snapshot, room.snapshot, {
      committer: assignedPlayer,
      botSeats: room.botSeats
    });
    delete canonicalSnapshot.sourceClientId;
    delete canonicalSnapshot.clientId;
    room.snapshot = canonicalSnapshot;
    room.revision += 1;
    room.lastActivityAt = this.now();
    room.processedActions.set(action.actionId, {
      clientId,
      player: assignedPlayer,
      revision: room.revision,
      fingerprint: actionFingerprint(action)
    });
    while (room.processedActions.size > this.actionHistoryLimit) {
      const oldestActionId = room.processedActions.keys().next().value;
      room.processedActions.delete(oldestActionId);
    }

    return {
      duplicate: false,
      roomCode: room.code,
      revision: room.revision,
      actionId: action.actionId,
      snapshot: this.snapshotView(room, assignedPlayer)
    };
  }

  assertCanSkipDisconnectedPlayer(room, action, nextState) {
    const activePlayer = room.snapshot.state.activePlayer;
    const notActive = new ProtocolError("NOT_ACTIVE_PLAYER", `It is ${activePlayer}'s turn.`);
    if (room.seatCount <= MIN_SEATS || action.skipDisconnectedPlayer !== activePlayer) throw notActive;
    if (room.botSeats.has(activePlayer)) {
      throw new ProtocolError("SKIP_NOT_ALLOWED", `${activePlayer} is a bot seat.`);
    }
    const activeSeat = room.seats[activePlayer];
    if (activeSeat?.connected) {
      throw new ProtocolError("SKIP_NOT_ALLOWED", `${activePlayer} is connected; only a disconnected player's turn can be skipped.`);
    }
    const disconnectedFor = activeSeat?.disconnectedAt == null ? Infinity : this.now() - activeSeat.disconnectedAt;
    if (disconnectedFor < this.skipGraceMs) {
      throw new ProtocolError(
        "SKIP_TOO_EARLY",
        `${activePlayer} disconnected ${Math.round(disconnectedFor / 1000)}s ago; wait ${Math.ceil(this.skipGraceMs / 1000)}s before skipping.`
      );
    }
    if (nextState.activePlayer === activePlayer) {
      throw new ProtocolError("SKIP_NOT_ALLOWED", "A skip must pass the turn to another player.");
    }
  }

  sweepStaleRooms(now = this.now()) {
    const removed = [];
    for (const [roomCode, room] of this.rooms) {
      const occupiedSeats = this.occupiedSeats(room);
      const allDisconnected = occupiedSeats.length === 0 || occupiedSeats.every((seat) => !seat.connected);
      if (allDisconnected && now - room.lastActivityAt >= this.roomTtlMs) {
        this.rooms.delete(roomCode);
        removed.push(roomCode);
      }
    }
    return removed;
  }
}
