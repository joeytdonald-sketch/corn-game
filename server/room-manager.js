import { createHash, randomInt } from "node:crypto";

export const ACTION_PROTOCOL = "corn-game-action-v0.111";
export const SNAPSHOT_PROTOCOL = "corn-game-snapshot-v0.111";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_ACTION_HISTORY_LIMIT = 512;
const DEFAULT_ROOM_TTL_MS = 30 * 60 * 1000;
const DEFAULT_MAX_ROOMS = 1000;
const MAX_SNAPSHOT_BYTES = 512 * 1024;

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

function copy(value) {
  return value == null ? value : structuredClone(value);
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
  if (state.activePlayer !== "P1" && state.activePlayer !== "P2") {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.activePlayer must be P1 or P2.");
  }
  if (!isPlainObject(state.players) || !isPlainObject(state.players.P1) || !isPlainObject(state.players.P2)) {
    throw new ProtocolError("INVALID_SNAPSHOT", "Snapshot state.players must contain P1 and P2 objects.");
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
  if (action.player !== "P1" && action.player !== "P2") {
    throw new ProtocolError("INVALID_ACTION", "action.player must be P1 or P2.");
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
    codeGenerator = null
  } = {}) {
    this.rooms = new Map();
    this.actionHistoryLimit = actionHistoryLimit;
    this.roomTtlMs = roomTtlMs;
    this.maxRooms = maxRooms;
    this.now = now;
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

  createRoom({ clientId, connection = null }) {
    validateClientId(clientId);
    if (this.rooms.size >= this.maxRooms) {
      throw new ProtocolError("SERVER_CAPACITY", "The server has reached its active room limit.");
    }
    const roomCode = this.createUniqueRoomCode();
    const timestamp = this.now();
    const room = {
      code: roomCode,
      seats: {
        P1: { clientId, connection, connected: true },
        P2: null
      },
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
      room.lastActivityAt = this.now();
      return {
        ...this.membershipResult(room, existingPlayer, true),
        replacedConnection
      };
    }

    const assignedPlayer = !room.seats.P1 ? "P1" : !room.seats.P2 ? "P2" : null;
    if (!assignedPlayer) {
      throw new ProtocolError("ROOM_FULL", "This room already has two reserved player seats.");
    }

    room.seats[assignedPlayer] = { clientId, connection, connected: true };
    room.lastActivityAt = this.now();
    return this.membershipResult(room, assignedPlayer, false);
  }

  membershipResult(room, assignedPlayer, reconnected) {
    return {
      roomCode: room.code,
      assignedPlayer,
      revision: room.revision,
      snapshot: copy(room.snapshot),
      reconnected,
      status: this.roomStatus(room)
    };
  }

  requireRoom(roomCode) {
    const normalized = normalizeRoomCode(roomCode);
    const room = this.rooms.get(normalized);
    if (!room) throw new ProtocolError("ROOM_NOT_FOUND", "Room not found.");
    return room;
  }

  playerForClient(room, clientId) {
    if (room.seats.P1?.clientId === clientId) return "P1";
    if (room.seats.P2?.clientId === clientId) return "P2";
    return null;
  }

  roomStatus(roomOrCode) {
    const room = typeof roomOrCode === "string" ? this.requireRoom(roomOrCode) : roomOrCode;
    return {
      type: "ROOM_STATUS",
      roomCode: room.code,
      revision: room.revision,
      hasSnapshot: room.snapshot !== null,
      players: {
        P1: { occupied: Boolean(room.seats.P1), connected: Boolean(room.seats.P1?.connected) },
        P2: { occupied: Boolean(room.seats.P2), connected: Boolean(room.seats.P2?.connected) }
      }
    };
  }

  connections(roomCode) {
    const room = this.requireRoom(roomCode);
    return [room.seats.P1?.connection, room.seats.P2?.connection].filter(Boolean);
  }

  disconnect({ roomCode, clientId, connection = null }) {
    const room = this.requireRoom(roomCode);
    const player = this.playerForClient(room, clientId);
    if (!player) return null;
    const seat = room.seats[player];
    if (connection && seat.connection && seat.connection !== connection) return null;
    seat.connection = null;
    seat.connected = false;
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
    if (!room.seats.P1 && !room.seats.P2) {
      this.rooms.delete(room.code);
      return { roomCode: room.code, player, deleted: true, status: null };
    }
    return { roomCode: room.code, player, deleted: false, status: this.roomStatus(room) };
  }

  commitAction({ roomCode, clientId, baseRevision, action }) {
    const room = this.requireRoom(roomCode);
    const assignedPlayer = this.playerForClient(room, clientId);
    if (!assignedPlayer) {
      throw new ProtocolError("NOT_IN_ROOM", "Client is not a player in this room.");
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
        snapshot: copy(room.snapshot)
      };
    }

    if (!Number.isInteger(baseRevision) || baseRevision < 0 || baseRevision !== room.revision) {
      throw new ProtocolError("REVISION_MISMATCH", `Expected baseRevision ${room.revision}.`);
    }

    if (!room.snapshot && assignedPlayer !== "P1") {
      throw new ProtocolError("INITIAL_STATE_REQUIRES_P1", "Only P1 may submit the initial canonical snapshot.");
    }
    if (room.snapshot && room.snapshot.state.activePlayer !== assignedPlayer) {
      throw new ProtocolError("NOT_ACTIVE_PLAYER", `It is ${room.snapshot.state.activePlayer}'s turn.`);
    }

    const canonicalSnapshot = copy(action.payload.snapshot);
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
      snapshot: copy(room.snapshot)
    };
  }

  sweepStaleRooms(now = this.now()) {
    const removed = [];
    for (const [roomCode, room] of this.rooms) {
      const occupiedSeats = [room.seats.P1, room.seats.P2].filter(Boolean);
      const allDisconnected = occupiedSeats.length === 0 || occupiedSeats.every((seat) => !seat.connected);
      if (allDisconnected && now - room.lastActivityAt >= this.roomTtlMs) {
        this.rooms.delete(roomCode);
        removed.push(roomCode);
      }
    }
    return removed;
  }
}
