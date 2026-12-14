# Corn Game v0.111 Multiplayer MVP Validation

Executed 2026-12-13 on macOS with Node.js 20.12.2, npm 10.5.0, and two isolated in-app Chromium tabs against `http://127.0.0.1:5173`.

## Automated checks

| Check | Result |
| --- | --- |
| `npm run check` | Pass: game, client, server, and test files parse successfully |
| `npm test` | Pass: 7/7 tests |
| `git diff --check` | Pass |

The test suite exercised two-seat room creation, third-seat rejection, room codes containing digits, room capacity, reconnect seat reclamation, canonical revisions, wrong-turn and stale-revision rejection, duplicate action idempotency, malformed and oversized snapshot rejection, stale-room cleanup, static-file allowlisting, origin rejection, credential stripping, and the health endpoint.

## Local gameplay smoke

- Pass: setup loaded factions, leaders, decks, terrain, and rules controls without console errors.
- Pass: the Forested preset produced 38 Forest tiles, two leaders, and the expected starting hand and turn UI.
- Pass: a legal Vanguard Squire play consumed 1 Mana, added the unit to the board, and updated the action feed.
- Pass: local terrain tools remained locked after match start when developer terrain mode was off.
- Pass: bot mode completed a P2 turn, moved Water Sprite toward a Mana Well, ended its turn, and returned control to P1 without freezing or logging a console error.

## Two-browser multiplayer smoke

- Pass: P1 created a four-character private room; P2 joined; Start remained unavailable until the peer connected.
- Pass: the host started the canonical match and both tabs converged at revision 1.
- Pass: P1 End Turn produced revision 2 and transferred control to P2; P2 End Turn produced revision 3 and returned control to P1 on turn 2.
- Pass: a legal P1 leader move produced revision 4 with matching board state and action-feed output on both tabs.
- Pass: forced out-of-turn guest input did not change the canonical revision.
- Pass: reloading P2 reclaimed the same seat and latest revision without restarting the match.
- Pass: reconnect removed the quick-start overlay even when it had previously been dismissed with the non-persistent **Start playing** action.
- Pass: the waiting player's hand was replaced by a count-only cover, the opponent card preview contained no image, and deck diagnostics exposed counts only.
- Pass: opponent draw names were redacted in both directions. The waiting tab saw `P2 draws a card.` or `P1 draws a card.` while the player drawing the card retained their own exact draw message.
- Pass: both browser consoles remained free of errors throughout the final turn-handoff and reconnect test.

## Explicitly deferred

- Snapshot export/import controls and handlers are present and syntax-checked, but a full browser download-and-reupload round trip was not completed in this pass.
- Full-match victory, extended soak testing, balance, and adversarial cheating tests are outside this MVP smoke test.

## Startup asset follow-up (2026-12-14)

- Browser asset inventory on local startup showed 91 distinct resource URLs plus the HTML document, down from 107 in the hosted baseline. The repeat terrain, board background, and thumbnail URLs are absent. All 52 linked stylesheets resolve.
- Water Wraith and Wavewalker render with the new 256 × 384 board portraits. Their originals and card artwork are preserved. The two board portraits total 400,040 bytes, down from 5,498,273 bytes.
- The Forested bot match and two-client local multiplayer (create, join, start, pass, reconnect) worked without console errors.
- Removing the 68 byte-identical copies reclaimed 192,510,069 bytes from the checkout. All 69 legacy PNG paths returned the expected content type and size on the Node server. The differing legacy Eagle-Eye Arbalest file remains at its old path.

## Trust boundary

This MVP is server-canonical for rooms, seats, turn admission, revisions, deduplication, and snapshots. Gameplay resolution still runs in the active player's browser and each peer receives the full canonical state, so UI privacy is suitable for a trusted private playtest rather than an adversarial public game. The next hardening milestone is a DOM-free shared rules engine executed by the server with per-seat state projection.
