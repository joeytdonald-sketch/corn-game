import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTION_PROTOCOL,
  ProtocolError,
  RoomManager,
  SNAPSHOT_PROTOCOL
} from "../../server/room-manager.js";

const SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];

function snapshot({ seatCount = 3, activePlayer = "P1", turnNumber = 1, marker = "initial" } = {}) {
  const players = {};
  for (const seatId of SEATS.slice(0, seatCount)) players[seatId] = { hand: [], deck: [], manaCurrent: 1 };
  return {
    protocol: SNAPSHOT_PROTOCOL,
    version: "v0.112",
    reason: marker,
    state: {
      turnNumber,
      activePlayer,
      seatCount,
      nextId: 1,
      players,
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

function action({ id, player = "P1", nextSnapshot = snapshot(), skipDisconnectedPlayer, botPlayer }) {
  const envelope = {
    protocol: ACTION_PROTOCOL,
    actionId: id,
    type: "STATE_COMMIT",
    player,
    turnNumber: nextSnapshot.state.turnNumber,
    payload: { reason: nextSnapshot.reason, snapshot: nextSnapshot }
  };
  if (skipDisconnectedPlayer) envelope.skipDisconnectedPlayer = skipDisconnectedPlayer;
  if (botPlayer) envelope.botPlayer = botPlayer;
  return envelope;
}

function expectProtocolError(code, callback) {
  assert.throws(callback, (error) => {
    assert.ok(error instanceof ProtocolError);
    assert.equal(error.code, code);
    return true;
  });
}

function filledRoom({ seatCount, code = "TRIO", now = () => 0, skipGraceMs } = {}) {
  const manager = new RoomManager({ codeGenerator: () => code, now, skipGraceMs });
  const created = manager.createRoom({ clientId: "client-p1", seatCount });
  assert.equal(created.seatCount, seatCount);
  for (let index = 2; index <= seatCount; index += 1) {
    const joined = manager.joinRoom({ roomCode: code, clientId: `client-p${index}` });
    assert.equal(joined.assignedPlayer, `P${index}`);
  }
  return manager;
}

test("defaults to two seats and rejects unsupported seat counts", () => {
  const manager = new RoomManager({ codeGenerator: () => "DUOS" });
  assert.equal(manager.createRoom({ clientId: "client-p1" }).seatCount, 2);
  assert.deepEqual(Object.keys(manager.roomStatus("DUOS").players), ["P1", "P2"]);
  for (const seatCount of [1, 5, 2.5, "3"]) {
    expectProtocolError("INVALID_SEAT_COUNT", () => manager.createRoom({ clientId: "client-x", seatCount }));
  }
});

test("three- and four-seat rooms fill in order, reject extra players, and report every seat", () => {
  for (const seatCount of [3, 4]) {
    const manager = filledRoom({ seatCount, code: `ROOM${seatCount}` });
    expectProtocolError("ROOM_FULL", () => manager.joinRoom({ roomCode: `ROOM${seatCount}`, clientId: "client-extra" }));
    const status = manager.roomStatus(`ROOM${seatCount}`);
    assert.equal(status.seatCount, seatCount);
    assert.deepEqual(Object.keys(status.players), SEATS.slice(0, seatCount));
    assert.ok(Object.values(status.players).every((seat) => seat.occupied && seat.connected));
    assert.equal(manager.connections(`ROOM${seatCount}`).length, 0);
  }
});

test("any seat reconnects, and a room is deleted only when every seat has left", () => {
  const manager = filledRoom({ seatCount: 4, code: "QUAD" });
  manager.disconnect({ roomCode: "QUAD", clientId: "client-p3" });
  assert.equal(manager.roomStatus("QUAD").players.P3.connected, false);
  const rejoined = manager.joinRoom({ roomCode: "QUAD", clientId: "client-p3" });
  assert.equal(rejoined.assignedPlayer, "P3");
  assert.equal(rejoined.reconnected, true);
  for (const index of [1, 2, 3]) {
    assert.equal(manager.leaveRoom({ roomCode: "QUAD", clientId: `client-p${index}` }).deleted, false);
  }
  assert.equal(manager.leaveRoom({ roomCode: "QUAD", clientId: "client-p4" }).deleted, true);
});

test("turns rotate through three seats and snapshots must match the room's seat count", () => {
  const manager = filledRoom({ seatCount: 3 });
  let revision = 0;
  const commit = (clientId, player, nextSnapshot, id) => {
    const result = manager.commitAction({
      roomCode: "TRIO",
      clientId,
      baseRevision: revision,
      action: action({ id, player, nextSnapshot })
    });
    revision = result.revision;
    return result;
  };

  expectProtocolError("SEAT_COUNT_MISMATCH", () => commit("client-p1", "P1", snapshot({ seatCount: 2 }), "two-seat-start"));
  expectProtocolError("SEAT_COUNT_MISMATCH", () => commit("client-p1", "P1", snapshot({ seatCount: 4 }), "four-seat-start"));

  commit("client-p1", "P1", snapshot({ activePlayer: "P1" }), "start");
  commit("client-p1", "P1", snapshot({ activePlayer: "P2" }), "p1-ends");
  expectProtocolError("NOT_ACTIVE_PLAYER", () => commit("client-p3", "P3", snapshot({ activePlayer: "P1" }), "p3-early"));
  commit("client-p2", "P2", snapshot({ activePlayer: "P3" }), "p2-ends");
  const p3 = commit("client-p3", "P3", snapshot({ activePlayer: "P1", turnNumber: 2 }), "p3-ends");
  assert.equal(p3.snapshot.state.activePlayer, "P1");
  assert.equal(p3.revision, 4);
});

test("a disconnected player's turn can be skipped only after the grace period", () => {
  let clock = 1_000;
  const manager = filledRoom({ seatCount: 3, now: () => clock, skipGraceMs: 20_000 });
  let revision = 0;
  const commit = (clientId, player, nextSnapshot, id, skipDisconnectedPlayer) => {
    const result = manager.commitAction({
      roomCode: "TRIO",
      clientId,
      baseRevision: revision,
      action: action({ id, player, nextSnapshot, skipDisconnectedPlayer })
    });
    revision = result.revision;
    return result;
  };

  commit("client-p1", "P1", snapshot({ activePlayer: "P1" }), "start");
  commit("client-p1", "P1", snapshot({ activePlayer: "P2" }), "p1-ends");

  // P2 is still connected: nobody may skip them.
  expectProtocolError("SKIP_NOT_ALLOWED", () =>
    commit("client-p3", "P3", snapshot({ activePlayer: "P3" }), "skip-connected", "P2"));

  manager.disconnect({ roomCode: "TRIO", clientId: "client-p2" });
  clock += 5_000;
  expectProtocolError("SKIP_TOO_EARLY", () =>
    commit("client-p3", "P3", snapshot({ activePlayer: "P3" }), "skip-early", "P2"));

  clock += 20_000;
  // Without the skip flag, and naming the wrong seat, it is still not P3's turn.
  expectProtocolError("NOT_ACTIVE_PLAYER", () =>
    commit("client-p3", "P3", snapshot({ activePlayer: "P3" }), "no-flag"));
  expectProtocolError("NOT_ACTIVE_PLAYER", () =>
    commit("client-p3", "P3", snapshot({ activePlayer: "P3" }), "wrong-seat", "P1"));
  // A skip has to actually move the turn on.
  expectProtocolError("SKIP_NOT_ALLOWED", () =>
    commit("client-p3", "P3", snapshot({ activePlayer: "P2" }), "skip-stays", "P2"));

  const skipped = commit("client-p3", "P3", snapshot({ activePlayer: "P3" }), "skip-ok", "P2");
  assert.equal(skipped.snapshot.state.activePlayer, "P3");

  // After reconnecting, the seat's disconnect timer resets.
  manager.joinRoom({ roomCode: "TRIO", clientId: "client-p2" });
  commit("client-p3", "P3", snapshot({ activePlayer: "P1", turnNumber: 2 }), "p3-ends");
  commit("client-p1", "P1", snapshot({ activePlayer: "P2", turnNumber: 2 }), "p1-ends-2");
  expectProtocolError("SKIP_NOT_ALLOWED", () =>
    commit("client-p1", "P1", snapshot({ activePlayer: "P3", turnNumber: 2 }), "skip-reconnected", "P2"));
});

test("two-seat rooms never allow skipping", () => {
  let clock = 0;
  const manager = new RoomManager({ codeGenerator: () => "PAIR", now: () => clock, skipGraceMs: 10 });
  manager.createRoom({ clientId: "client-p1" });
  manager.joinRoom({ roomCode: "PAIR", clientId: "client-p2" });
  const twoSeat = (activePlayer, id, skip) => action({
    id,
    player: "P1",
    nextSnapshot: snapshot({ seatCount: 2, activePlayer }),
    skipDisconnectedPlayer: skip
  });
  manager.commitAction({ roomCode: "PAIR", clientId: "client-p1", baseRevision: 0, action: twoSeat("P2", "start") });
  manager.disconnect({ roomCode: "PAIR", clientId: "client-p2" });
  clock += 1_000;
  expectProtocolError("NOT_ACTIVE_PLAYER", () => manager.commitAction({
    roomCode: "PAIR",
    clientId: "client-p1",
    baseRevision: 1,
    action: twoSeat("P1", "skip", "P2")
  }));
});

test("bot seats are reserved without keeping a room open after the humans leave", () => {
  const hostSocket = {};
  const guestSocket = {};
  const manager = new RoomManager({ codeGenerator: () => "BOTS" });

  for (const [seatCount, botSeats] of [[2, ["P2"]], [3, ["P1"]], [3, ["P4"]], [4, ["P2", "P2"]], [3, "P3"]]) {
    expectProtocolError("INVALID_BOT_SEATS", () => manager.createRoom({ clientId: "client-p1", seatCount, botSeats }));
  }

  const room = manager.createRoom({ clientId: "client-p1", connection: hostSocket, seatCount: 4, botSeats: ["P4", "P2"] });
  assert.deepEqual(room.botSeats, ["P2", "P4"]);
  assert.deepEqual(room.status.players.P2, { occupied: true, connected: false, bot: true });
  assert.equal(room.status.players.P3.occupied, false);

  const guest = manager.joinRoom({ roomCode: "BOTS", clientId: "client-guest", connection: guestSocket });
  assert.equal(guest.assignedPlayer, "P3");
  assert.deepEqual(guest.botSeats, ["P2", "P4"]);
  assert.ok(Object.values(guest.status.players).every((seat) => seat.connected || seat.bot));
  assert.deepEqual(manager.connections("BOTS"), [hostSocket, guestSocket]);
  expectProtocolError("ROOM_FULL", () => manager.joinRoom({ roomCode: "BOTS", clientId: "client-extra" }));
  assert.equal(manager.leaveRoom({ roomCode: "BOTS", clientId: "client-p1" }).deleted, false);
  assert.equal(manager.leaveRoom({ roomCode: "BOTS", clientId: "client-guest" }).deleted, true);

  const solo = manager.createRoom({ clientId: "client-solo", seatCount: 4, botSeats: ["P2", "P3", "P4"] });
  assert.ok(Object.values(solo.status.players).every((seat) => seat.connected || seat.bot));
  manager.disconnect({ roomCode: "BOTS", clientId: "client-solo" });
  assert.deepEqual(manager.sweepStaleRooms(manager.now() + manager.roomTtlMs), ["BOTS"]);
});

test("only the room host may commit actions for the active bot seat", () => {
  const manager = new RoomManager({ codeGenerator: () => "BOTS" });
  manager.createRoom({ clientId: "client-p1", seatCount: 4, botSeats: ["P3", "P4"] });
  manager.joinRoom({ roomCode: "BOTS", clientId: "client-p2" });
  let revision = 0;
  const commit = (player, activePlayer, id, options = {}) => {
    const result = manager.commitAction({
      roomCode: "BOTS",
      clientId: `client-${player.toLowerCase()}`,
      baseRevision: revision,
      action: action({ id, player, nextSnapshot: snapshot({ seatCount: 4, activePlayer }), ...options })
    });
    revision = result.revision;
    return result;
  };

  expectProtocolError("BOT_TURN_NOT_ALLOWED", () => commit("P1", "P1", "initial-bot", { botPlayer: "P3" }));
  commit("P1", "P1", "start");
  expectProtocolError("BOT_TURN_NOT_ALLOWED", () => commit("P1", "P2", "early-bot", { botPlayer: "P3" }));
  commit("P1", "P2", "p1-ends");
  expectProtocolError("BOT_TURN_NOT_ALLOWED", () => commit("P1", "P3", "host-acts-for-human", { botPlayer: "P2" }));
  commit("P2", "P3", "p2-ends");

  expectProtocolError("BOT_TURN_NOT_ALLOWED", () => commit("P2", "P4", "guest-acts-for-bot", { botPlayer: "P3" }));
  expectProtocolError("BOT_TURN_NOT_ALLOWED", () => commit("P1", "P1", "wrong-bot", { botPlayer: "P4" }));
  expectProtocolError("NOT_ACTIVE_PLAYER", () => commit("P1", "P4", "unmarked-bot"));
  expectProtocolError("SKIP_NOT_ALLOWED", () => commit("P2", "P4", "skip-bot", { skipDisconnectedPlayer: "P3" }));
  expectProtocolError("INVALID_ACTION", () => commit("P1", "P4", "bot-skip", { botPlayer: "P3", skipDisconnectedPlayer: "P3" }));

  assert.equal(commit("P1", "P3", "p3-move", { botPlayer: "P3" }).revision, 4);
  assert.equal(commit("P1", "P4", "p3-ends", { botPlayer: "P3" }).snapshot.state.activePlayer, "P4");
  const backToHost = commit("P1", "P1", "p4-ends", { botPlayer: "P4" });
  assert.equal(backToHost.snapshot.state.activePlayer, "P1");
  assert.equal(backToHost.revision, 6);
});

test("six-player rooms seat P1 to P6; five or seven seats are refused", () => {
  const manager = new RoomManager({ codeGenerator: () => "HEXA" });
  for (const seatCount of [1, 5, 7]) {
    expectProtocolError("INVALID_SEAT_COUNT", () => manager.createRoom({ clientId: "client-p1", seatCount }));
  }
  const room = manager.createRoom({ clientId: "client-p1", seatCount: 6, botSeats: ["P5", "P6"] });
  assert.deepEqual(room.botSeats, ["P5", "P6"]);
  assert.deepEqual(Object.keys(room.status.players), ["P1", "P2", "P3", "P4", "P5", "P6"]);
  const assigned = ["client-p2", "client-p3", "client-p4"].map((clientId) => manager.joinRoom({ roomCode: "HEXA", clientId }).assignedPlayer);
  assert.deepEqual(assigned, ["P2", "P3", "P4"]);
  expectProtocolError("ROOM_FULL", () => manager.joinRoom({ roomCode: "HEXA", clientId: "client-extra" }));
});
