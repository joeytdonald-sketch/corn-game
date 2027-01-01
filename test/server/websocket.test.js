import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { WebSocket } from "ws";

import { createServer } from "../../server/index.js";
import { ACTION_PROTOCOL, SNAPSHOT_PROTOCOL } from "../../server/room-manager.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The server turns away a screen on another version when it creates or joins a room, so the test
// clients say they are on the version index.html names (as a real screen does).
const GAME_VERSION = readFileSync(path.join(ROOT_DIR, "index.html"), "utf8").match(/<title>The Corn Game v([0-9.]+)/)?.[1];

function makeSnapshot({ activePlayer = "P1", turnNumber = 1, marker = "initial", seatCount = 2 } = {}) {
  const players = {};
  for (let seat = 1; seat <= seatCount; seat += 1) {
    players[`P${seat}`] = { hand: [], deck: [], manaCurrent: 1 };
  }
  return {
    protocol: SNAPSHOT_PROTOCOL,
    version: "v0.111",
    reason: marker,
    state: {
      turnNumber,
      activePlayer,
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

function makeAction({ id, player, nextSnapshot }) {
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

async function openClient(url) {
  const socket = new WebSocket(url);
  const messages = [];
  const waiters = [];

  socket.on("message", (data) => {
    const message = JSON.parse(data.toString("utf8"));
    const waiterIndex = waiters.findIndex((waiter) => waiter.predicate(message));
    if (waiterIndex >= 0) {
      const [waiter] = waiters.splice(waiterIndex, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else {
      messages.push(message);
    }
  });

  await new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });

  return {
    socket,
    send(message) {
      socket.send(JSON.stringify({ version: GAME_VERSION, ...message }));
    },
    next(typeOrPredicate, timeoutMs = 2000) {
      const predicate = typeof typeOrPredicate === "function"
        ? typeOrPredicate
        : (message) => message.type === typeOrPredicate;
      const messageIndex = messages.findIndex(predicate);
      if (messageIndex >= 0) {
        const [message] = messages.splice(messageIndex, 1);
        return Promise.resolve(message);
      }
      return new Promise((resolve, reject) => {
        const waiter = {
          predicate,
          resolve,
          timer: setTimeout(() => {
            const index = waiters.indexOf(waiter);
            if (index >= 0) waiters.splice(index, 1);
            reject(new Error("Timed out waiting for WebSocket message"));
          }, timeoutMs)
        };
        waiters.push(waiter);
      });
    },
    close() {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        socket.close();
      }
    }
  };
}

function rejectedUpgradeStatus(url, origin) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { origin });
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error("Timed out waiting for rejected WebSocket upgrade"));
    }, 2000);
    socket.on("error", () => {
      // A transport error may follow the HTTP rejection; unexpected-response is authoritative.
    });
    socket.once("unexpected-response", (_request, response) => {
      clearTimeout(timer);
      const status = response.statusCode;
      response.resume();
      resolve(status);
    });
    socket.once("open", () => {
      clearTimeout(timer);
      socket.close();
      reject(new Error("Cross-origin WebSocket unexpectedly connected"));
    });
  });
}

test("WebSocket rooms create, synchronize, reject invalid turns, and reconnect", async (t) => {
  const app = createServer({
    rootDir: ROOT_DIR,
    host: "127.0.0.1",
    port: 0,
    cleanupIntervalMs: 60_000,
    roomManagerOptions: { codeGenerator: () => "CORN" }
  });
  const address = await app.listen();
  const baseUrl = "http://127.0.0.1:" + address.port;
  const wsUrl = "ws://127.0.0.1:" + address.port + "/ws";
  const clients = [];

  t.after(async () => {
    clients.forEach((client) => client.close());
    await app.close();
  });

  const health = await fetch(baseUrl + "/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: "corn-game", version: "v0.111" });
  assert.equal((await fetch(baseUrl + "/index.html")).status, 200);
  // v0.213.1: code is kept for good only under its own hash. Under any other tag (an old server asked for
  // a new file while a deploy switches over) it is checked every time, so a CDN can't hold on to it.
  const page = await (await fetch(baseUrl + "/index.html")).text(), keeps = async (address) => (await fetch(baseUrl + address)).headers.get("cache-control");
  const draft = page.match(/draft\.js\?v=[\w-]{10}/)?.[0];
  assert.ok(draft, "the page names draft.js by its hash");
  assert.match(await keeps("/" + draft), /immutable/);
  // v0.214.0: scripts go out without comments, and the hash is that of what is sent.
  const sent = Buffer.from(await (await fetch(baseUrl + "/" + draft)).arrayBuffer());
  assert.equal(createHash("sha1").update(sent).digest("base64url").slice(0, 10), draft.slice(-10));
  assert.ok(sent.length < statSync(path.join(ROOT_DIR, "draft.js")).size, "smaller than the file");
  assert.equal((await fetch(baseUrl + "/" + draft, { method: "HEAD" })).headers.get("content-length"), String(sent.length));
  assert.equal((await fetch(baseUrl + "/vendor/three.module.min.js?v=r170")).headers.get("content-length"), String(statSync(path.join(ROOT_DIR, "vendor/three.module.min.js")).size), "libraries go out as they are");
  assert.equal(await keeps("/draft.js?v=" + "x".repeat(10)), "no-cache");
  assert.equal(await keeps("/draft.js"), "no-cache");
  assert.match(await keeps("/vendor/three.module.min.js?v=r170"), /immutable/);
  assert.equal((await fetch(baseUrl + "/multiplayer-client.js")).status, 200);
  assert.equal((await fetch(baseUrl + "/.git")).status, 404);
  assert.equal((await fetch(baseUrl + "/server/index.js")).status, 404);
  assert.equal((await fetch(baseUrl + "/package.json")).status, 404);
  // v0.214.0: of the docs folder only the pages index.html links to are served; every other note is private.
  const linked = new Set([...readFileSync(path.join(ROOT_DIR, "index.html"), "utf8").matchAll(/href="(docs\/[^"#?]+)/g)].map((m) => m[1]));
  assert.ok(linked.has("docs/quickstart.html"));
  const notes = readdirSync(path.join(ROOT_DIR, "docs"), { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.relative(ROOT_DIR, path.join(f.parentPath, f.name)).split(path.sep).join("/"));
  assert.ok(notes.length > linked.size, "there are private notes to keep in");
  for (const note of notes) {
    assert.equal((await fetch(baseUrl + "/" + encodeURI(note), { method: "HEAD" })).status, linked.has(note) ? 200 : 404, note);
  }
  const secret = "balance_report_2026-12-28.md";
  assert.ok(notes.includes("docs/" + secret));
  const rawStatus = (address) => new Promise((resolve, reject) => { // the address exactly as written (fetch tidies it first)
    http.get({ host: "127.0.0.1", port: new URL(baseUrl).port, path: address }, (response) => { response.resume(); resolve(response.statusCode); }).on("error", reject);
  });
  for (const address of [`/docs/${secret}?x=1`, `/Docs/${secret}`, `/docs/${secret.toUpperCase()}`, `/docs//${secret}`, `/docs/%62${secret.slice(1)}`,
    `/docs%2F${secret}`, `/assets/..%2Fdocs%2F${secret}`, `/data/%2e%2e/docs/${secret}`, "/docs", "/docs/", "/docs/midjourney/"]) {
    assert.equal(await rawStatus(address), 404, address);
  }
  // v0.218.0: every name the game stores under is either moved with a save or left behind on purpose (save-move.js).
  const sorted = readFileSync(path.join(ROOT_DIR, "save-move.js"), "utf8");
  const stored = new Set();
  for (const file of readdirSync(ROOT_DIR).filter((name) => name.endsWith(".js") && name !== "save-move.js")) {
    for (const line of readFileSync(path.join(ROOT_DIR, file), "utf8").split("\n")) {
      if (!/(local|session)Storage|\b\w*(KEY|STORE|PROFILE)\b\s*=|StorageKey/.test(line)) continue;
      for (const [, name] of line.matchAll(/"(corn[A-Z][\w.]*|corn_game_\w+|corn-game-[\w.-]+)"/g)) stored.add(name);
    }
  }
  assert.ok(stored.size > 35, `found the stored names (${stored.size})`);
  assert.deepEqual([...stored].filter((name) => !sorted.includes(`"${name}"`)), [], "say in save-move.js whether these move");
  // v0.217.1: the Home Screen icon opens the title, whatever address it was added from (an invite, say).
  const homeScreen = await (await fetch(baseUrl + /rel="manifest" href="([^"]+)"/.exec(page)[1])).json();
  assert.equal(homeScreen.start_url, "/");
  for (const icon of [homeScreen.icons[0].src, /rel="apple-touch-icon" href="([^"]+)"/.exec(page)[1]]) {
    assert.equal((await fetch(baseUrl + icon)).headers.get("content-type"), "image/png", icon);
  }
  const artHead = (file) => fetch(baseUrl + "/" + file, { method: "HEAD" });
  const regularArt = "assets/art/elphin/elphin_grove_healer.png";
  const retainedArt = "assets/art/humanum/humanum_eagle_eye_arbalest.png";
  const [regular, regularLegacy, leader, leaderLegacy, eagleEye, eagleEyeLegacy] = await Promise.all([
    artHead(regularArt),
    artHead("public/" + regularArt),
    artHead("assets/art/leaders/elphin_faelan.png"),
    artHead("public/assets/art/elphin/elphin_faelan.png"),
    artHead(retainedArt),
    artHead("public/" + retainedArt)
  ]);
  for (const art of [regular, regularLegacy, leader, leaderLegacy, eagleEye, eagleEyeLegacy]) {
    assert.equal(art.status, 200);
    assert.equal(art.headers.get("content-type"), "image/png");
  }
  assert.equal(regularLegacy.headers.get("content-length"), regular.headers.get("content-length"));
  assert.equal(leaderLegacy.headers.get("content-length"), leader.headers.get("content-length"));
  assert.notEqual(eagleEyeLegacy.headers.get("content-length"), eagleEye.headers.get("content-length"));
  assert.equal((await artHead("public/assets/art/elphin/missing.png")).status, 404);
  assert.equal(await rejectedUpgradeStatus(wsUrl, "https://evil.example"), 403);

  const p1 = await openClient(wsUrl);
  clients.push(p1);
  p1.send({ type: "CREATE_ROOM", clientId: "browser-p1" });
  const created = await p1.next("ROOM_CREATED");
  assert.equal(created.roomCode, "CORN");
  assert.equal(created.assignedPlayer, "P1");
  assert.equal(created.revision, 0);

  const p2 = await openClient(wsUrl);
  clients.push(p2);
  p2.send({ type: "JOIN_ROOM", roomCode: "CORN", clientId: "browser-p2" });
  const joined = await p2.next("ROOM_JOINED");
  assert.equal(joined.assignedPlayer, "P2");
  assert.equal(joined.peerConnected, true);
  assert.equal((await p1.next("PEER_JOINED")).player, "P2");

  const p3 = await openClient(wsUrl);
  clients.push(p3);
  p3.send({ type: "JOIN_ROOM", roomCode: "CORN", clientId: "browser-p3" });
  const roomFull = await p3.next("ERROR");
  assert.equal(roomFull.code, "ROOM_FULL");

  const initialSnapshot = makeSnapshot({ activePlayer: "P1", marker: "match-start" });
  initialSnapshot.sourceClientId = "browser-p1-secret";
  p1.send({
    type: "ACTION_REQUEST",
    roomCode: "CORN",
    baseRevision: 0,
    action: makeAction({ id: "p1-start", player: "P1", nextSnapshot: initialSnapshot })
  });
  const p1Initial = await p1.next("STATE_UPDATE");
  const p2Initial = await p2.next("STATE_UPDATE");
  assert.equal(p1Initial.revision, 1);
  assert.equal(p2Initial.snapshot.sourceClientId, undefined);
  assert.equal(p2Initial.snapshot.state.activePlayer, initialSnapshot.state.activePlayer);

  p2.send({
    type: "ACTION_REQUEST",
    roomCode: "CORN",
    baseRevision: 1,
    action: makeAction({
      id: "p2-wrong-turn",
      player: "P2",
      nextSnapshot: makeSnapshot({ activePlayer: "P2", marker: "wrong-turn" })
    })
  });
  assert.equal((await p2.next("ERROR")).code, "NOT_ACTIVE_PLAYER");

  const p2Turn = makeSnapshot({ activePlayer: "P2", marker: "p1-ended-turn" });
  p1.send({
    type: "ACTION_REQUEST",
    roomCode: "CORN",
    baseRevision: 1,
    action: makeAction({ id: "p1-end-turn", player: "P1", nextSnapshot: p2Turn })
  });
  assert.equal((await p1.next("STATE_UPDATE")).revision, 2);
  assert.equal((await p2.next("STATE_UPDATE")).snapshot.state.activePlayer, "P2");

  const p2Move = makeSnapshot({ activePlayer: "P2", marker: "p2-move" });
  p2.send({
    type: "ACTION_REQUEST",
    roomCode: "CORN",
    baseRevision: 2,
    action: makeAction({ id: "p2-move", player: "P2", nextSnapshot: p2Move })
  });
  assert.equal((await p1.next("STATE_UPDATE")).revision, 3);
  assert.equal((await p2.next("STATE_UPDATE")).revision, 3);

  p2.close();
  assert.equal((await p1.next("PEER_DISCONNECTED")).player, "P2");

  const p2Reconnect = await openClient(wsUrl);
  clients.push(p2Reconnect);
  p2Reconnect.send({ type: "JOIN_ROOM", roomCode: "CORN", clientId: "browser-p2" });
  const resumed = await p2Reconnect.next("ROOM_JOINED");
  assert.equal(resumed.assignedPlayer, "P2");
  assert.equal(resumed.reconnected, true);
  assert.equal(resumed.revision, 3);
  assert.deepEqual(resumed.snapshot, p2Move);

  p2Reconnect.send({
    type: "ACTION_REQUEST",
    roomCode: "CORN",
    baseRevision: 2,
    action: makeAction({
      id: "p2-stale",
      player: "P2",
      nextSnapshot: makeSnapshot({ activePlayer: "P2", marker: "stale" })
    })
  });
  assert.equal((await p2Reconnect.next("ERROR")).code, "REVISION_MISMATCH");
});

test("WebSocket rooms advertise bot seats and broadcast host bot actions", async (t) => {
  const app = createServer({
    rootDir: ROOT_DIR,
    host: "127.0.0.1",
    port: 0,
    roomManagerOptions: { codeGenerator: () => "BOTS" }
  });
  const clients = [];
  t.after(async () => {
    clients.forEach((client) => client.close());
    await app.close();
  });
  const address = await app.listen();
  const url = `ws://127.0.0.1:${address.port}/ws`;
  const host = await openClient(url);
  clients.push(host);
  host.send({ type: "CREATE_ROOM", clientId: "browser-p1", seatCount: 3, botSeats: ["P2"] });
  const room = await host.next("ROOM_CREATED");
  assert.deepEqual(room.botSeats, ["P2"]);
  assert.deepEqual((await host.next("ROOM_STATUS")).players.P2, { occupied: true, connected: false, bot: true });

  const guest = await openClient(url);
  clients.push(guest);
  guest.send({ type: "JOIN_ROOM", roomCode: room.roomCode, clientId: "browser-p3" });
  const joined = await guest.next("ROOM_JOINED");
  assert.equal(joined.assignedPlayer, "P3");
  assert.deepEqual(joined.botSeats, ["P2"]);

  const commit = async (revision, id, activePlayer, botPlayer) => {
    const nextSnapshot = makeSnapshot({ seatCount: 3, activePlayer });
    const action = makeAction({ id, player: "P1", nextSnapshot });
    if (botPlayer) action.botPlayer = botPlayer;
    host.send({ type: "ACTION_REQUEST", roomCode: room.roomCode, baseRevision: revision, action });
    const [hostUpdate, guestUpdate] = await Promise.all([host.next("STATE_UPDATE"), guest.next("STATE_UPDATE")]);
    assert.equal(hostUpdate.revision, revision + 1);
    assert.deepEqual(hostUpdate, guestUpdate);
    assert.equal(guestUpdate.snapshot.state.activePlayer, activePlayer);
  };

  await commit(0, "start", "P1");
  await commit(1, "host-ends", "P2");
  await commit(2, "bot-ends", "P3", "P2");
});
