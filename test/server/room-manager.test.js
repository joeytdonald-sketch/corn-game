import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTION_PROTOCOL,
  normalizeRoomCode,
  ProtocolError,
  RoomManager,
  SNAPSHOT_PROTOCOL
} from "../../server/room-manager.js";

function snapshot({ activePlayer = "P1", turnNumber = 1, marker = "initial" } = {}) {
  return {
    protocol: SNAPSHOT_PROTOCOL,
    version: "v0.111",
    reason: marker,
    state: {
      turnNumber,
      activePlayer,
      nextId: 1,
      players: {
        P1: { hand: [], deck: [], manaCurrent: 1 },
        P2: { hand: [], deck: [], manaCurrent: 1 }
      },
      terrain: {},
      floodBaseTerrain: {},
      units: [],
      buildings: [],
      log: [marker],
      winner: null,
      reactiveMemory: {}
    },
    interaction: null
  };
}

function action({ id, player = "P1", nextSnapshot = snapshot() }) {
  return {
    protocol: ACTION_PROTOCOL,
    actionId: id,
    type: "STATE_COMMIT",
    player,
    turnNumber: nextSnapshot.state.turnNumber,
    payload: {
      reason: nextSnapshot.reason,
      snapshot: nextSnapshot
    }
  };
}

function expectProtocolError(code, callback) {
  assert.throws(callback, (error) => {
    assert.ok(error instanceof ProtocolError);
    assert.equal(error.code, code);
    return true;
  });
}

test("creates two-seat rooms, rejects a third player, and reclaims a seat", () => {
  const manager = new RoomManager({ codeGenerator: () => "CORN" });
  const p1Connection = { id: "p1-old" };
  const p1NewConnection = { id: "p1-new" };
  const p2Connection = { id: "p2" };

  const created = manager.createRoom({ clientId: "client-p1", connection: p1Connection });
  assert.equal(created.roomCode, "CORN");
  assert.equal(created.assignedPlayer, "P1");

  const joined = manager.joinRoom({
    roomCode: "corn",
    clientId: "client-p2",
    connection: p2Connection
  });
  assert.equal(joined.assignedPlayer, "P2");
  assert.equal(joined.reconnected, false);

  expectProtocolError("ROOM_FULL", () => {
    manager.joinRoom({ roomCode: "CORN", clientId: "client-p3", connection: {} });
  });

  const reconnected = manager.joinRoom({
    roomCode: "CORN",
    clientId: "client-p1",
    connection: p1NewConnection
  });
  assert.equal(reconnected.assignedPlayer, "P1");
  assert.equal(reconnected.reconnected, true);
  assert.equal(reconnected.replacedConnection, p1Connection);
  assert.deepEqual(manager.connections("CORN"), [p1NewConnection, p2Connection]);
});

test("normalizes room codes containing the server's non-ambiguous digits", () => {
  assert.equal(normalizeRoomCode("kd27"), "KD27");
});

test("enforces the configured active-room capacity", () => {
  let nextCode = "CAP1";
  const manager = new RoomManager({ maxRooms: 1, codeGenerator: () => nextCode });
  manager.createRoom({ clientId: "client-p1" });
  nextCode = "CAP2";
  expectProtocolError("SERVER_CAPACITY", () => {
    manager.createRoom({ clientId: "client-p2" });
  });
});

test("enforces initial host state, turns, revisions, and action idempotency", () => {
  const manager = new RoomManager({ codeGenerator: () => "MAZE" });
  manager.createRoom({ clientId: "client-p1" });
  manager.joinRoom({ roomCode: "MAZE", clientId: "client-p2" });

  const p2Initial = action({
    id: "p2-initial",
    player: "P2",
    nextSnapshot: snapshot({ activePlayer: "P1" })
  });
  expectProtocolError("INITIAL_STATE_REQUIRES_P1", () => {
    manager.commitAction({
      roomCode: "MAZE",
      clientId: "client-p2",
      baseRevision: 0,
      action: p2Initial
    });
  });

  const initial = action({
    id: "p1-initial",
    player: "P1",
    nextSnapshot: snapshot({ activePlayer: "P1", marker: "match-start" })
  });
  initial.payload.snapshot.sourceClientId = "browser-p1-secret";
  const first = manager.commitAction({
    roomCode: "MAZE",
    clientId: "client-p1",
    baseRevision: 0,
    action: initial
  });
  assert.equal(first.revision, 1);
  assert.equal(first.duplicate, false);
  assert.equal(first.snapshot.sourceClientId, undefined);

  const duplicate = manager.commitAction({
    roomCode: "MAZE",
    clientId: "client-p1",
    baseRevision: 0,
    action: initial
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.revision, 1);

  const conflicting = action({
    id: "p1-initial",
    player: "P1",
    nextSnapshot: snapshot({ activePlayer: "P2", marker: "different" })
  });
  expectProtocolError("ACTION_ID_CONFLICT", () => {
    manager.commitAction({
      roomCode: "MAZE",
      clientId: "client-p1",
      baseRevision: 1,
      action: conflicting
    });
  });

  expectProtocolError("NOT_ACTIVE_PLAYER", () => {
    manager.commitAction({
      roomCode: "MAZE",
      clientId: "client-p2",
      baseRevision: 1,
      action: action({
        id: "p2-too-soon",
        player: "P2",
        nextSnapshot: snapshot({ activePlayer: "P2" })
      })
    });
  });

  const endTurn = action({
    id: "p1-end-turn",
    player: "P1",
    nextSnapshot: snapshot({ activePlayer: "P2", marker: "p1-ended" })
  });
  assert.equal(manager.commitAction({
    roomCode: "MAZE",
    clientId: "client-p1",
    baseRevision: 1,
    action: endTurn
  }).revision, 2);

  expectProtocolError("REVISION_MISMATCH", () => {
    manager.commitAction({
      roomCode: "MAZE",
      clientId: "client-p2",
      baseRevision: 1,
      action: action({
        id: "p2-stale",
        player: "P2",
        nextSnapshot: snapshot({ activePlayer: "P2" })
      })
    });
  });

  expectProtocolError("PLAYER_MISMATCH", () => {
    manager.commitAction({
      roomCode: "MAZE",
      clientId: "client-p2",
      baseRevision: 2,
      action: action({
        id: "p2-pretends-p1",
        player: "P1",
        nextSnapshot: snapshot({ activePlayer: "P2" })
      })
    });
  });

  const p2Move = action({
    id: "p2-move",
    player: "P2",
    nextSnapshot: snapshot({ activePlayer: "P2", marker: "p2-moved" })
  });
  assert.equal(manager.commitAction({
    roomCode: "MAZE",
    clientId: "client-p2",
    baseRevision: 2,
    action: p2Move
  }).revision, 3);

  const oldDuplicate = manager.commitAction({
    roomCode: "MAZE",
    clientId: "client-p1",
    baseRevision: 0,
    action: initial
  });
  assert.equal(oldDuplicate.duplicate, true);
  assert.equal(oldDuplicate.revision, 3);
  assert.equal(oldDuplicate.acceptedRevision, 1);
  assert.equal(oldDuplicate.snapshot.reason, "p2-moved");
});

test("rejects malformed, mismatched, and oversized snapshots", () => {
  const manager = new RoomManager({ codeGenerator: () => "SAFE" });
  manager.createRoom({ clientId: "client-p1" });

  const badProtocol = action({
    id: "bad-protocol",
    player: "P1",
    nextSnapshot: snapshot()
  });
  badProtocol.payload.snapshot.protocol = "wrong";
  expectProtocolError("INVALID_SNAPSHOT", () => {
    manager.commitAction({
      roomCode: "SAFE",
      clientId: "client-p1",
      baseRevision: 0,
      action: badProtocol
    });
  });

  const missingPlayers = action({
    id: "missing-players",
    player: "P1",
    nextSnapshot: snapshot()
  });
  delete missingPlayers.payload.snapshot.state.players.P2;
  expectProtocolError("INVALID_SNAPSHOT", () => {
    manager.commitAction({
      roomCode: "SAFE",
      clientId: "client-p1",
      baseRevision: 0,
      action: missingPlayers
    });
  });

  const turnMismatch = action({
    id: "turn-mismatch",
    player: "P1",
    nextSnapshot: snapshot({ turnNumber: 2 })
  });
  turnMismatch.turnNumber = 1;
  expectProtocolError("TURN_MISMATCH", () => {
    manager.commitAction({
      roomCode: "SAFE",
      clientId: "client-p1",
      baseRevision: 0,
      action: turnMismatch
    });
  });

  const tooLarge = snapshot();
  tooLarge.state.players.P1.note = "x".repeat(513 * 1024);
  expectProtocolError("SNAPSHOT_TOO_LARGE", () => {
    manager.commitAction({
      roomCode: "SAFE",
      clientId: "client-p1",
      baseRevision: 0,
      action: action({ id: "too-large", player: "P1", nextSnapshot: tooLarge })
    });
  });
});

test("expires only rooms whose occupied seats are all disconnected", () => {
  let now = 1000;
  const manager = new RoomManager({
    codeGenerator: () => "TIME",
    roomTtlMs: 500,
    now: () => now
  });
  const connection = {};
  manager.createRoom({ clientId: "client-p1", connection });

  now = 2000;
  assert.deepEqual(manager.sweepStaleRooms(), []);
  manager.disconnect({ roomCode: "TIME", clientId: "client-p1", connection });

  now = 2400;
  assert.deepEqual(manager.sweepStaleRooms(), []);
  now = 2600;
  assert.deepEqual(manager.sweepStaleRooms(), ["TIME"]);
});

// v0.149.4: a server restart loses rooms; the players' copies rebuild them.
test("restoreRoom merges each seat's hidden cards and holds play until all seats are back", () => {
  const manager = new RoomManager();
  const tokens = (seat, zone, n) => Array.from({ length: n }, (_, i) => `hidden:${seat}:${zone}:${i}`);
  const snap = (p1, p2) => ({ protocol: "x", state: { turnNumber: 9, activePlayer: "P2", players: { P1: p1, P2: p2 }, units: [], buildings: [], terrain: {} } });
  const first = manager.restoreRoom({ roomCode: "ABCD", clientId: "client-p1-aaaaaaaa", seat: "P1", seatCount: 2, revision: 40,
    snapshot: snap({ hand: ["a"], deck: ["b", "c"] }, { hand: tokens("P2", "hand", 2), deck: tokens("P2", "deck", 1) }) });
  assert.deepEqual(first.restoring, ["P2"]);
  assert.throws(() => manager.commitAction({ roomCode: "ABCD", clientId: "client-p1-aaaaaaaa", baseRevision: 40, action: {} }), /reconnect/);
  const second = manager.restoreRoom({ roomCode: "ABCD", clientId: "client-p2-bbbbbbbb", seat: "P2", seatCount: 2, revision: 40,
    snapshot: snap({ hand: tokens("P1", "hand", 1), deck: tokens("P1", "deck", 2) }, { hand: ["x", "y"], deck: ["z"] }) });
  assert.deepEqual(second.restoring, []);
  const players = manager.rooms.get("ABCD").snapshot.state.players;
  assert.deepEqual(players.P1, { hand: ["a"], deck: ["b", "c"] });
  assert.deepEqual(players.P2, { hand: ["x", "y"], deck: ["z"] });
  assert.throws(() => manager.restoreRoom({ roomCode: "ABCD", clientId: "client-zz-cccccccc", seat: "P2", seatCount: 2, revision: 40,
    snapshot: snap({ hand: [], deck: [] }, { hand: [], deck: [] }) }), /already running/);
});
