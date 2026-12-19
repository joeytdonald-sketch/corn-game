# Prompt: port The Corn Game to Unity

Paste everything below the line into Codex, with this repository checked out (branch `codex/multiplayer-mvp`).

---

You are porting **The Corn Game**, my original hex-board card game, from its working web version (this repository) to **Unity 6 (6000.x LTS), C#, URP, 2D**. The web version is the source of truth for every rule. Do not redesign rules; when the web code and a doc disagree, the code wins. Ask me before changing any rule.

## What the game is

- 2 to 4 players, each with one Leader on a hex board (axial coordinates q, r; 103 playable cells, radius 8). A player is out when their Leader falls; the last Leader standing wins.
- 5 factions: Humanum, Nereids, Elphin, Daemons, Sylphs. 20 Leaders (4 per faction), 299 cards (183 Units, 101 Spells, 15 Artifacts), 27 prebuilt decks plus a draft mode (pick a Leader, then 20 cards).
- Terrain: Plains, Forest, Water, Flood, Mountain, plus effect layers on tiles: Flame, Tailwind, Mana Wells, the Heartland, buildings.
- Units have Attack, Health, Move (AP), Range, facing, keywords (about 100) and statuses (Poison, Stun, Root, Silence, Cloak and others; 83 rule entries).
- Mana: start at 3; the maximum grows by 1 a turn up to 8; you refill everything on turn 1, then 1, 2, 3 and so on; unspent Mana carries over up to the maximum. Mana Wells (+1 each) and the Heartland add more, up to 11 a turn.
- 3- and 4-player: seat zones are the P1 zone rotated around the centre; Leaders get 4/3 Health (3-player) or 1.5x (4-player); fixed Mana Well positions per table size.
- Online play: a Node WebSocket server with rooms, 4-letter codes, hidden hands and decks, reconnects, version checks and room closing.

## Where the rules live in this repo

Read these before writing code. Each file wraps earlier globals (`const previous = fn; fn = function () { ... }`); the load order in `index.html` is the order in which rules stack, so a later file overrides an earlier one.

- `index.html`: script load order (the authoritative list of rule modules).
- `game.js`: core state, turns, movement, combat, spells, statuses, Mana, terrain, rendering.
- `data/keywords.js`, `data/leaders.js`, `data/decks.js`, `card-pool.js`, `new-cards.js`, `expansion-cards.js`, `daemons.js`, `sylphs.js`, `leaders.js`, `leader-decks.js`, `finishers.js`: card, Leader and deck data plus their rules.
- `expansion-rules.js` (wind, Tailwind, Armour), `hellfire.js`, `spawn-paths.js` (forward summoning), `leader-presence.js` (Heartland), `multiseat.js` (3-4 players), `forest-cover.js`, `tile-language.js` (tile rules text).
- `server/index.js`, `server/room-manager.js`, `server/hidden-cards.js`: the online protocol.
- `tests/rules.html` + `tests/rules-tests.js`: 51 rule tests. Port every one of them.
- `CHANGELOG.md` and `docs/`: history and design notes. `docs/faction_identities.md` explains each faction's identity.

## How to build it

1. **Export the data first.** Write a script (Node with a small DOM shim, or headless Chrome) that loads the web game's scripts in `index.html` order and dumps `CARD_DB`, `LEADER_DB`, `DECK_DB`, `KEYWORD_DB` and `STATUS_RULES`, after every module has patched them, to JSON under `Assets/StreamingAssets/data/`. Never retype card data by hand. Re-run the export whenever the web version changes.
2. **Rules engine as plain C#** (`Corn.Rules` assembly, no `UnityEngine` references): immutable or clonable `GameState`, `Hex` (axial), a `RulesEngine` that takes `Command`s (PlayCard, Move, Attack, CastSpell, EndTurn, Mulligan, Concede) and returns events plus the new state. Deterministic: a seeded RNG stored in the state, the same terrain generator and seeds as the web version (`terrainSeed`). Keyword and spell effects are data-driven handlers looked up by keyword or effect `kind`, mirroring the JS.
3. **Tests:** NUnit EditMode tests in `Corn.Rules.Tests`: port all 51 web rule tests, then add golden tests that replay exported web match logs (`corn_game_match_log_*.json`) and check the same outcomes.
4. **Presentation** (`Corn.Game` assembly): hex board with the art in `assets/` (cards, board portraits, thumbnails, UI skin; WebP, convert to PNG or use a WebP importer). Tile effects (Flame, Tailwind, Wells) as overlays; Unit tokens with Attack/Health badges, AP pips, facing wedge, status icons, a crown on Leaders. Hand, card preview, tile panel, Command Rail, action log, Leader banners, push/pull preview, threat preview, turn banner with a sound. Board views for 2, 3 and 4 players that keep every seat's zone clear of the UI.
5. **Modes, in this order:** local hotseat (2-4 players) → the existing bot (two-player only; port its logic as is) → online. For online, either keep the existing Node server and protocol (WebSocket JSON, see `server/`), or move to Unity Netcode only if I approve it. The server stays authoritative and keeps other players' hands and decks hidden.
6. **Match logs:** export the same JSON format (`format: corn-game-match-log`, `formatVersion: 3`) so my analysis tools keep working.

## Milestones (stop and show me after each)

1. Data export + rules engine + all 51 tests passing, no graphics.
2. Playable 2-player hotseat with placeholder art.
3. Full art, effects and sound; 3- and 4-player.
4. Bot.
5. Online against the existing server.
6. Builds for Windows, macOS and WebGL.

## Rules for you

- The web version stays the reference: when you find a rule you can't port exactly, write it down in `UNITY_PORT_NOTES.md` and ask.
- No new cards, keywords or balance changes.
- Never commit secrets. Keep commits small, one milestone step each, with the tests passing.
