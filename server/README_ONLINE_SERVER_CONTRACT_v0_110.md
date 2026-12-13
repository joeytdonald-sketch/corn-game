# v0.110 Online Server Contract Draft

> **Historical contract:** the runnable v0.111 server supersedes this draft. See ../docs/online_multiplayer_mvp_v0_111.md.

This is documentation only. v0.111 should add the first runnable WebSocket room server.

## Message types

### Client to server

```json
{
  "type": "CREATE_ROOM",
  "clientId": "local-client-id"
}
```

```json
{
  "type": "JOIN_ROOM",
  "roomCode": "ABCD",
  "clientId": "local-client-id"
}
```

```json
{
  "type": "ACTION_REQUEST",
  "roomCode": "ABCD",
  "action": {
    "protocol": "corn-game-action-v0.110",
    "actionId": "P2-t004-000007",
    "type": "PLAY_CARD",
    "player": "P2",
    "turn": 4,
    "payload": {}
  }
}
```

```json
{
  "type": "STATE_UPDATE",
  "roomCode": "ABCD",
  "snapshot": {
    "protocol": "corn-game-snapshot-v0.110"
  }
}
```

### Server to client

```json
{
  "type": "ROOM_CREATED",
  "roomCode": "ABCD",
  "assignedPlayer": "P1"
}
```

```json
{
  "type": "ROOM_JOINED",
  "roomCode": "ABCD",
  "assignedPlayer": "P2"
}
```

```json
{
  "type": "PEER_JOINED",
  "roomCode": "ABCD",
  "player": "P2"
}
```

```json
{
  "type": "ACTION_RELAY",
  "roomCode": "ABCD",
  "action": {}
}
```

```json
{
  "type": "SNAPSHOT_RELAY",
  "roomCode": "ABCD",
  "snapshot": {}
}
```

## v0.111 minimum server responsibilities

- Create short room codes.
- Assign first client as P1 and second client as P2.
- Relay action requests and snapshots.
- Keep latest snapshot in memory.
- Reject third player unless spectator mode is explicitly enabled.
- Send disconnect status.

## v0.112 playable model

Host-authoritative:

- P1 host owns canonical state.
- P2 sends action requests.
- P1 applies valid actions and broadcasts a snapshot.
- P2 updates from the snapshot.
