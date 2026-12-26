import assert from "node:assert/strict";
import test from "node:test";

import { isHiddenToken } from "../../server/hidden-cards.js";
import {
  ACTION_PROTOCOL,
  ProtocolError,
  RoomManager,
  SNAPSHOT_PROTOCOL
} from "../../server/room-manager.js";

const SEATS = ["P1", "P2", "P3", "P4"];

function cards(seatId, prefix, count) {
  return Array.from({ length: count }, (_, index) => `${seatId.toLowerCase()}_${prefix}_${index}`);
}

// A dealt match: every seat has 3 cards in hand and 5 in deck.
function dealtSnapshot({ seatCount = 2, activePlayer = "P1", turnNumber = 1 } = {}) {
  const players = {};
  for (const seatId of SEATS.slice(0, seatCount)) {
    players[seatId] = { hand: cards(seatId, "hand", 3), deck: cards(seatId, "deck", 5), discard: [], graveyard: [], manaCurrent: 1 };
  }
  return {
    protocol: SNAPSHOT_PROTOCOL,
    version: "v0.115",
    reason: "start",
    state: {
      turnNumber,
      activePlayer,
      players,
      terrain: {},
      units: [],
      buildings: [],
      log: ["Match setup."],
      fullLog: ["Match setup."],
      winner: null
    },
    interaction: { selectedUnitId: null, selectedCardIndex: 1, spellProgress: { cardId: "p1_hand_1" }, mode: "card", legalCache: { cells: ["0,0"] } }
  };
}

let actionCounter = 0;
function commit(manager, { code, clientId, player, snapshot, botPlayer, baseRevision }) {
  const action = {
    protocol: ACTION_PROTOCOL,
    actionId: `action-${++actionCounter}`,
    type: "STATE_COMMIT",
    player,
    turnNumber: snapshot.state.turnNumber,
    payload: { reason: snapshot.reason, snapshot }
  };
  if (botPlayer) action.botPlayer = botPlayer;
  return manager.commitAction({
    roomCode: code,
    clientId,
    baseRevision: baseRevision ?? manager.requireRoom(code).revision,
    action
  });
}

function room({ seatCount = 2, botSeats = null, code = "HIDE" } = {}) {
  const manager = new RoomManager({ codeGenerator: () => code });
  manager.createRoom({ clientId: "client-p1", seatCount, botSeats });
  for (let index = 2; index <= seatCount; index += 1) {
    if (botSeats?.includes(`P${index}`)) continue;
    manager.joinRoom({ roomCode: code, clientId: `client-p${index}` });
  }
  return manager;
}

function realState(manager, code = "HIDE") {
  return manager.requireRoom(code).snapshot.state;
}

function expectProtocolError(code, callback) {
  assert.throws(callback, (error) => {
    assert.ok(error instanceof ProtocolError);
    assert.equal(error.code, code);
    return true;
  });
}

test("each seat receives its own cards and only placeholders for other seats", () => {
  const manager = room();
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: dealtSnapshot() });

  const p1View = manager.snapshotFor("HIDE", "P1").state;
  const p2View = manager.snapshotFor("HIDE", "P2").state;
  const real = realState(manager);

  assert.deepEqual(p1View.players.P1.hand, real.players.P1.hand);
  assert.deepEqual(p1View.players.P2.hand, ["hidden:P2:hand:0", "hidden:P2:hand:1", "hidden:P2:hand:2"]);
  assert.equal(p1View.players.P2.deck.length, 5);
  assert.ok(p1View.players.P2.deck.every(isHiddenToken));

  assert.deepEqual(p2View.players.P2.hand, real.players.P2.hand);
  assert.deepEqual(p2View.players.P2.deck, real.players.P2.deck);
  assert.ok([...p2View.players.P1.hand, ...p2View.players.P1.deck].every(isHiddenToken));
  for (const id of [...real.players.P1.hand, ...real.players.P1.deck]) {
    assert.ok(!JSON.stringify(p2View).includes(id), `${id} leaked to P2`);
  }
});

test("the host's deal of other seats is reshuffled, so the host cannot know it", () => {
  const manager = room();
  const deal = dealtSnapshot();
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: deal });
  const real = realState(manager);

  // P1 keeps the cards it dealt itself.
  assert.deepEqual(real.players.P1.hand, deal.state.players.P1.hand);
  assert.deepEqual(real.players.P1.deck, deal.state.players.P1.deck);
  // P2 holds the same cards and counts, in a new random arrangement.
  const p2 = real.players.P2;
  assert.equal(p2.hand.length, 3);
  assert.equal(p2.deck.length, 5);
  assert.deepEqual([...p2.hand, ...p2.deck].sort(), [...deal.state.players.P2.hand, ...deal.state.players.P2.deck].sort());

  // Over many deals the arrangement varies (8! orders; identical 20 times is ~impossible).
  const arrangements = new Set();
  for (let run = 0; run < 20; run += 1) {
    const fresh = room({ code: `RUN${run}` });
    commit(fresh, { code: `RUN${run}`, clientId: "client-p1", player: "P1", snapshot: dealtSnapshot() });
    const seat = realState(fresh, `RUN${run}`).players.P2;
    arrangements.add([...seat.hand, ...seat.deck].join(","));
  }
  assert.ok(arrangements.size > 1);
});

test("a draw made on another player's turn resolves to the real top card", () => {
  const manager = room();
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: dealtSnapshot() });
  const topOfP2Deck = realState(manager).players.P2.deck[0];

  // P1 ends the turn in their browser: P2 draws the (hidden) top card.
  const next = manager.snapshotFor("HIDE", "P1");
  const p2 = next.state.players.P2;
  const drawn = p2.deck.shift();
  p2.hand.push(drawn);
  next.state.activePlayer = "P2";
  next.state.log.push(`P2 draws ${drawn}.`);
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: next });

  const real = realState(manager);
  assert.equal(real.players.P2.hand.length, 4);
  assert.equal(real.players.P2.hand[3], topOfP2Deck);
  assert.equal(real.players.P2.deck.length, 4);
  assert.ok(!JSON.stringify(real).includes("hidden:"), "no placeholder is stored");
  assert.equal(real.log.at(-1), "P2 draws a card.");

  // P2 now sees the drawn card; P1 still sees placeholders.
  assert.equal(manager.snapshotFor("HIDE", "P2").state.players.P2.hand[3], topOfP2Deck);
  assert.ok(manager.snapshotFor("HIDE", "P1").state.players.P2.hand.every(isHiddenToken));
});

test("other seats' draw lines and card choices are redacted from the log and interaction", () => {
  const manager = room();
  const deal = dealtSnapshot();
  deal.state.log.push("P1 draws Pinning Shot.", "P1 draws 2 from Scholar.", "P2 draws Reef Scout.");
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: deal });

  const p2View = manager.snapshotFor("HIDE", "P2");
  assert.deepEqual(p2View.state.log.slice(-3), ["P1 draws a card.", "P1 draws 2 from Scholar.", "P2 draws Reef Scout."]);
  assert.equal(p2View.interaction.selectedCardIndex, null);
  assert.equal(p2View.interaction.spellProgress, null);
  assert.equal(p2View.interaction.legalCache, null);
  assert.equal(p2View.interaction.mode, "unit");

  const p1View = manager.snapshotFor("HIDE", "P1");
  assert.equal(p1View.state.log.at(-3), "P1 draws Pinning Shot.");
  assert.equal(p1View.interaction.selectedCardIndex, 1);
});

test("forged or reused placeholders are rejected and nothing is stored", () => {
  const manager = room();
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: dealtSnapshot() });
  const revision = manager.requireRoom("HIDE").revision;

  const outOfRange = manager.snapshotFor("HIDE", "P1");
  outOfRange.state.players.P2.hand.push("hidden:P2:deck:99");
  expectProtocolError("INVALID_HIDDEN_CARD", () =>
    commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: outOfRange }));

  const duplicated = manager.snapshotFor("HIDE", "P1");
  duplicated.state.players.P2.hand.push("hidden:P2:hand:0");
  expectProtocolError("INVALID_HIDDEN_CARD", () =>
    commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: duplicated }));

  assert.equal(manager.requireRoom("HIDE").revision, revision);
});

test("the host sees bot seats' cards; other humans see placeholders", () => {
  const manager = room({ seatCount: 3, botSeats: ["P3"] });
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: dealtSnapshot({ seatCount: 3 }) });
  const real = realState(manager);

  assert.deepEqual(manager.snapshotFor("HIDE", "P1").state.players.P3.hand, real.players.P3.hand);
  assert.ok(manager.snapshotFor("HIDE", "P2").state.players.P3.hand.every(isHiddenToken));
  assert.ok(manager.snapshotFor("HIDE", "P1").state.players.P2.hand.every(isHiddenToken));

  // The host plays the bot's turn with the bot's real cards; they are kept.
  const hostView = manager.snapshotFor("HIDE", "P1");
  hostView.state.activePlayer = "P3";
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: hostView });
  const botTurn = manager.snapshotFor("HIDE", "P1");
  botTurn.state.players.P3.hand.pop();
  botTurn.state.activePlayer = "P1";
  commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: botTurn, botPlayer: "P3" });
  assert.deepEqual(realState(manager).players.P3.hand, real.players.P3.hand.slice(0, 2));
});

test("membership and duplicate replies carry the requesting seat's view", () => {
  const manager = room();
  const deal = dealtSnapshot();
  const first = commit(manager, { code: "HIDE", clientId: "client-p1", player: "P1", snapshot: deal });
  assert.ok(first.snapshot.state.players.P2.hand.every(isHiddenToken));

  const rejoined = manager.joinRoom({ roomCode: "HIDE", clientId: "client-p2" });
  assert.equal(rejoined.assignedPlayer, "P2");
  assert.ok(rejoined.snapshot.state.players.P1.hand.every(isHiddenToken));
  assert.deepEqual(rejoined.snapshot.state.players.P2.hand, realState(manager).players.P2.hand);
});

// v0.192 Duneborn Glass Traps
import { redactSnapshot, resolveHiddenTraps } from "../../server/hidden-cards.js";

function trapSnapshot() {
  const snap = dealtSnapshot({ activePlayer: "P2" });
  snap.state.terrain = { "1,1": "Sand", "2,2": "Sand", "3,3": "Sand" };
  snap.state.glassV160 = {
    "1,1": { trap: true, by: "P1", until: 1e9, placed: 1 },
    "2,2": { trap: true, by: "P1", until: 1e9, placed: 2 },
    "3,3": { until: 2, by: "P1" }
  };
  snap.state.units = [
    { id: 7, name: "Legionnaire", owner: "P2", alive: true, health: 3, maxHealth: 3, remainingAP: 2, pos: { q: 1, r: 1 }, keywords: {}, statuses: {} },
    { id: 8, name: "Zephyr Sprite", owner: "P2", alive: true, health: 1, maxHealth: 1, remainingAP: 2, pos: { q: 2, r: 2 }, keywords: { Flying: 1 }, statuses: {} }
  ];
  return snap;
}

test("Glass Traps are hidden from other players but not from their maker", () => {
  const snap = trapSnapshot();
  const guest = redactSnapshot(snap, { viewer: "P2", botSeats: new Set() });
  assert.deepEqual(Object.keys(guest.state.glassV160), ["3,3"]);
  const host = redactSnapshot(snap, { viewer: "P1", botSeats: new Set() });
  assert.equal(Object.keys(host.state.glassV160).length, 3);
});

test("the server sets off a hidden trap an enemy stepped on, and flyers pass over", () => {
  const previous = trapSnapshot();
  const submitted = redactSnapshot(previous, { viewer: "P2", botSeats: new Set() });
  submitted.state.stepsV192 = [{ id: 7, q: 1, r: 1 }, { id: 8, q: 2, r: 2 }];
  resolveHiddenTraps(submitted.state, previous.state, { committer: "P2", botSeats: new Set() });
  const [walker, flyer] = submitted.state.units;
  assert.equal(walker.health, 2);
  assert.equal(walker.remainingAP, 0);
  assert.equal(walker.statuses.Fused.byV192, "P1");
  assert.equal(submitted.state.glassV160["1,1"].trap, undefined);
  assert.equal(flyer.statuses.Fused, undefined);
  assert.equal(submitted.state.glassV160["2,2"].trap, true);
  assert.equal(submitted.state.stepsV192, undefined);
});

test("a Spell that hit a hidden trap's tile shatters it", () => {
  const previous = trapSnapshot();
  const submitted = redactSnapshot(previous, { viewer: "P2", botSeats: new Set() });
  submitted.state.spellHitsV192 = [{ q: 2, r: 2, by: "P2" }];
  resolveHiddenTraps(submitted.state, previous.state, { committer: "P2", botSeats: new Set() });
  assert.equal(submitted.state.glassV160["2,2"], undefined);
  assert.equal(submitted.state.glassV160["1,1"].trap, true);
});
