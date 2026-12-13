# The Corn Game — Online Multiplayer MVP v0.111

The browser prototype now supports private two-player rooms alongside the existing local hotseat and playtest-bot modes.

## Run the multiplayer build

Requirements: Node.js 20 or newer.

~~~bash
npm install
npm start
~~~

Open http://127.0.0.1:5173/. Player 1 selects **Create Private Room** and shares the invite or four-character code. Player 2 opens the same hosted game, enters the code, and selects **Join Room**. Once both seats are connected, Player 1 configures and starts the match.

For another device on the same network:

~~~bash
HOST=0.0.0.0 PORT=5173 npm start
~~~

Use the host machine's reachable address in both browsers. Internet use is intended for private playtests: run this Node server behind HTTPS so the browser uses secure wss:// WebSockets. If the page and WebSocket use different trusted origins, provide them through the ALLOWED_ORIGINS environment variable.

The Render Blueprint in `render.yaml` runs the game and WebSocket endpoint on one free web service. Connect a private Git repository and select the branch containing the Blueprint. Use a single instance because rooms live in process memory. A restart, redeploy, or idle shutdown clears active rooms, so deploy between playtests.

## Validate

~~~bash
npm run check
npm test
~~~

The automated suite covers two-seat room creation, third-player rejection, canonical revisions, turn ownership, stale actions, duplicate action IDs, WebSocket state broadcast, and reconnect. See docs/online_multiplayer_mvp_v0_111.md for the protocol and deployment notes, and docs/validation_multiplayer_v0_111.md for the executed browser test record.

## MVP trust model

The server owns room membership, turn admission, canonical revisions, action deduplication, and the latest snapshot. The active player's existing browser rules resolve each action before submitting the resulting snapshot. This is intentionally a playtest-speed MVP, not a cheat-proof server-side rules engine. Full rule execution should move into a DOM-free shared engine in the next architecture milestone.

---

## v0.105 art baseline

Unique Art Implementation Patch.

## New in v0.105

Implemented the audited Art Department unique art package:

`corn_game_art_department_unique_art_v0_105_complete(1).zip`

## Updated assets

18 cards received replacement unique art across all three asset layers:

- `assets/art/` — art-only illustrations
- `assets/cards/` — full finished card renders
- `assets/thumbnails/` — thumbnails generated from art-only images

## Updated cards

Humanum:
- Field Chaplain
- Oathkeeper
- Eagle-Eye Arbalest
- Rallying Standard
- Sunlance Volley

Nereids:
- Floodblade Duelist
- Brineblade Rogue
- Undertow Adept
- Mist Veil
- Drowning Grip
- Shoal Skirmisher
- Wavewalker

Elphin:
- Rootling Guard
- Duskleaf Ranger
- Wildwood Sentinel
- Thornsnare
- Moonwell Ward
- Thorn Scout

## Preserved

- v0.104 art link normalisation preserved
- v0.103 card preview source fix preserved
- v0.102 updated art integration preserved
- v0.101 stable base preserved
- Divine Blessing remains 6 Mana
- Start Match path preserved
- Board orientation preserved
- Terrain/tile rendering preserved
- Bot logic preserved
- No rules changes
- No deck changes
- No card ID changes
- No movement changes
- No targeting changes
- No terrain changes

## Audit files

- `audit/unique_art_implementation_summary_v0_105.json`
- `audit/unique_art_implementation_rows_v0_105.csv`
- `docs/unique_art_implementation_v0_105.html`
- `audit/art_department_unique_art_v0_105_package/`

## Run locally

```bash
cd "/Users/joeydonald/Desktop/Corn Game"
/usr/bin/unzip "$HOME/Downloads/corn_game_web_v0_105_runtime.zip"
cd corn_game_web_v0_105_runtime
/usr/bin/python3 -m http.server 5173
```

Open http://localhost:5173 and hard-refresh with Command + Shift + R.

## Historical: v0.110 Online Multiplayer Prep

v0.110 added the offline preparation layer. The live room flow in v0.111 supersedes its disabled Online Prep panel while retaining compatible export/import diagnostics.

Added:
- snapshot export/import helpers
- network action envelope helpers
- Online Prep panel
- server contract notes

Preserved:
- no gameplay changes
- no art changes
- no deck changes
- no bot changes
- no Start Match changes
