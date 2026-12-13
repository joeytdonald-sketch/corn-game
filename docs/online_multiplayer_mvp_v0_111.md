# v0.111 — Online Multiplayer MVP

## Outcome

v0.111 makes the existing Corn Game prototype playable in a private two-player browser room. It preserves local hotseat play, the playtest bot, cards, decks, balance, art, board generation, and the layered v0.110 runtime.

Player 1 creates a room, Player 2 joins with a four-character code, Player 1 configures the deterministic match, and both clients synchronize every accepted state change through a revisioned WebSocket room.

## Run

~~~bash
npm install
npm start
~~~

Open http://127.0.0.1:5173/.

The default server binds to 127.0.0.1:5173. To test from another device on the same network:

~~~bash
HOST=0.0.0.0 PORT=5173 npm start
~~~

This build is intended for private playtests. For an internet-facing playtest, place the Node server behind an HTTPS reverse proxy. The browser automatically chooses wss:// when the page is served over HTTPS. The HTTP and WebSocket endpoints must reach the same server unless players enter a custom WebSocket URL.

WebSocket upgrades accept the page's same origin by default. To allow additional trusted page origins, set ALLOWED_ORIGINS to a comma-separated list. The server also limits message rate, caps active rooms at 1,000 per process, caps snapshots at 512 KiB, sends transport heartbeats, and exposes only the runtime asset allowlist. These are playtest safeguards, not a substitute for production authentication, distributed rate limiting, or durable storage.

## MVP architecture

- server/index.js serves the static game, exposes /health, and accepts WebSocket connections at /ws.
- server/room-manager.js owns two-seat rooms, canonical revisions, the latest snapshot, action-ID deduplication, reconnect seats, and stale-room cleanup.
- multiplayer-client.js adds the room UI, reconnect session, input ownership, opponent-hand cover, snapshot hydration, and state-change synchronization.
- game.js retains the existing browser rules and rendering. Its v0.110 snapshot helpers now use the real turnNumber and activePlayer fields and preserve rule-relevant state.

The server accepts an action only when:

1. the socket owns a room seat;
2. action.player matches that seat;
3. baseRevision matches the canonical room revision;
4. the sender owned the active turn in the previous canonical snapshot;
5. the snapshot and action use the v0.111 protocols; and
6. the action ID is new, or is an exact idempotent retry.

After acceptance, the server increments the revision, stores the snapshot, and broadcasts it to both seats.

## Protocol

Client messages:

- CREATE_ROOM
- JOIN_ROOM
- ACTION_REQUEST
- LEAVE_ROOM
- PING

Server messages:

- ROOM_CREATED
- ROOM_JOINED
- ROOM_STATUS
- PEER_JOINED
- PEER_DISCONNECTED
- STATE_UPDATE
- ACTION_ACCEPTED
- ERROR
- PONG

Action envelopes use corn-game-action-v0.111. Canonical snapshots use corn-game-snapshot-v0.111.

## Reconnect and lifecycle

- A tab keeps its opaque client ID and room details in sessionStorage.
- Refreshing the tab rejoins with the same client ID and reclaims the reserved P1 or P2 seat.
- A newer connection with the same client ID replaces the older transport.
- The latest canonical snapshot is replayed on join/reconnect.
- Rooms are held in memory. A room with all occupied seats disconnected expires after 30 minutes.
- Restarting the Node process clears all rooms.
- Client reconnect IDs are tab-local credentials. They are never included in canonical snapshots or action IDs sent to the peer.

## Trust and privacy boundary

This milestone is server-coordinated and server-canonical, but browser-resolved: the active player's existing game rules calculate the next state. The server validates seat, turn, protocol, revision, and idempotency, but it does not independently replay every card rule.

The UI covers the opponent's active hand and locks out-of-turn controls. Full snapshots still contain both players' state in browser memory, so this is not an anti-cheat or secrecy boundary. That matches the MVP constraint to omit accounts, rankings, spectators, and anti-cheat.

A truly rules-authoritative server requires the next major milestone: extract a deterministic DOM-free rules engine and action dispatcher shared by browser and Node, then send player-projected snapshots that omit hidden opponent cards.

## Automated validation

~~~bash
npm run check
npm test
~~~

The Node tests cover:

- two-seat allocation and third-player rejection;
- reconnect and connection replacement;
- P1-only initial state;
- active-seat enforcement;
- canonical revision and stale-action rejection;
- duplicate action idempotency and conflict rejection;
- snapshot validation and broadcast;
- HTTP health response;
- disconnect notification and latest-snapshot replay; and
- stale-room cleanup.

Use the two-browser checklist in docs/validation_baseline.md for the gameplay/UI boundary.
