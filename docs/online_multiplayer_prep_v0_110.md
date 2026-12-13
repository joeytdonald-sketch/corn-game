# v0.110 — Online Multiplayer Prep Layer

> **Historical:** v0.111 supersedes this disabled preparation layer with live private rooms. See online_multiplayer_mvp_v0_111.md.

This patch prepares The Corn Game for barebones online multiplayer without changing gameplay.

## What v0.110 adds

- A serializable match snapshot format.
- A network action envelope format.
- A local network-prep action log.
- A disabled Online Prep panel for export/import sync testing.
- Client-side helpers that future WebSocket code can call.
- Server contract notes for the next patch.

## What v0.110 does not add yet

- No live WebSocket connection.
- No online room creation.
- No remote player input.
- No matchmaking.
- No accounts.
- No server-side rules engine.

## Preserved

- No rules changes.
- No deck changes.
- No card ID changes.
- No art changes.
- No Start Match changes.
- No board/orientation changes.
- No terrain/tile rendering changes.
- No bot logic changes.
- Divine Blessing remains 6 Mana.

## Future online model

The next practical implementation should be host-authoritative WebSocket multiplayer:

1. P1 creates a room.
2. P2 joins by code.
3. P1 is the canonical state host.
4. P2 sends action requests.
5. P1 applies actions and broadcasts state snapshots.
6. Server relays messages and stores latest snapshot for reconnect.

This is intentionally not cheat-proof; it is optimized for playtesting speed.
