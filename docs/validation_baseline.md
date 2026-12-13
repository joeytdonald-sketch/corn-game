# Corn Game Baseline Validation

## Current automation status

v0.111 adds a Node 20 package manifest, syntax checks, room-manager unit tests, and an end-to-end WebSocket integration test. Run:

~~~bash
npm run check
npm test
~~~

The suite covers room creation/joining, seat limits, reconnect, revision conflicts, turn ownership, duplicate actions, state broadcast, health checks, and stale-room cleanup. Gameplay rules and rendering still require browser smoke testing.

Latest executed record: [Multiplayer MVP validation — 2026-12-13](validation_multiplayer_v0_111.md).

## Local launch

For the offline reference build:

```bash
/usr/bin/python3 -m http.server 5173
```

Open `http://localhost:5173` in a browser and hard-refresh after changing files.

For the online multiplayer MVP:

~~~bash
npm install
npm start
~~~

Open http://127.0.0.1:5173/.

## Minimum manual smoke test

- [ ] The page loads without a blank screen or missing core layout.
- [ ] Match Setup populates factions, leaders, and starter decks.
- [ ] Start Match renders the hex board, terrain, leaders, hands, mana, and turn state.
- [ ] The primary scenario works: Humanum vs Nereids, Balanced, seed `corn-v036-alpha`, hand size 5, starting mana 1, no starting Flood.
- [ ] A unit can be selected and moved to a legal hex; an illegal destination is rejected.
- [ ] A legal attack or card action resolves and updates health, mana, board state, and the action feed.
- [ ] End Turn advances the active player and updates turn/mana state.
- [ ] Bot mode can start and take actions without freezing the page.
- [ ] Reset/Concede/Forfeit controls respond without console-breaking errors.
- [ ] Snapshot and match-log export produce downloadable JSON files; snapshot import restores a prior state.
- [ ] At least one alternate terrain preset renders, and the primary match can be restarted cleanly.

## Two-browser multiplayer smoke test

- [ ] Player 1 creates a room and receives a four-character room code.
- [ ] Player 2 joins the code; a third client is rejected.
- [ ] Player 1 can configure and start only after Player 2 connects.
- [ ] Both clients converge on revision 1 with the same terrain, leaders, decks, hands, mana, turn, and action feed.
- [ ] Only the active seat can use gameplay controls; the waiting seat's forced/out-of-turn input does not change the revision.
- [ ] The waiting seat sees an opponent-hand cover instead of the active player's hand.
- [ ] A legal move or card action increments the room revision and appears identically on both clients.
- [ ] End Turn transfers control and hand visibility to the other seat on both clients.
- [ ] Refreshing either client reclaims the same seat and latest canonical revision.
- [ ] Disconnect status appears on the peer, and reconnect restores the room without restarting the match.
- [ ] Browser consoles remain free of errors on both clients.

## Baseline policy

Run this checklist before and after changes to gameplay, state handling, rendering, data, or multiplayer preparation. Record browser and operating-system details with any failure. Do not treat a passing smoke test as proof of balance or rules correctness.
