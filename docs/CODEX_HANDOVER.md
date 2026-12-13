# The Corn Game — Codex Handover

> **Status update — v0.111 (13 December 2026):** This document describes the pre-multiplayer baseline and is retained as historical planning context. The private two-player WebSocket MVP, automated room tests, reconnect flow, and corrected canonical snapshot schema are now implemented. See docs/online_multiplayer_mvp_v0_111.md and docs/validation_baseline.md. The MVP is server-canonical but browser-resolved; extracting a shared DOM-free rules engine remains the next step toward fully server-executed rules.

## Project

The Corn Game is a browser-based tactical hex-board card game. The current build is an offline prototype with local hotseat play and a playtest bot.

Repository: `/Users/joeydonald/Desktop/Corn Game/corn_game_web_v0_108_runtime`

## Baseline

- Git repository initialized on `main`.
- Runtime baseline commit: `0d622bc` (`baseline: capture current Corn Game runtime`).
- The baseline includes source, data, documentation, audits, artwork, and both `assets/` and `public/` trees.
- `.gitignore` excludes dependencies, build output, local tooling files, logs, temporary files, and ZIP packages.
- `docs/validation_baseline.md` contains the current manual smoke-test checklist.

## Run locally

From the repository directory:

```bash
/usr/bin/python3 -m http.server 5173
```

Open `http://localhost:5173/`. Keep the server terminal open; stop it with `Ctrl+C`.

## Architecture

- Entry point: `index.html`.
- Main runtime: `game.js`, a large browser-global monolith containing state, rules, rendering, UI handlers, bot behavior, exports, and compatibility layers.
- Data files: `data/cards.js`, `data/decks.js`, `data/leaders.js`, `data/factions.js`, and `data/keywords.js`.
- Styling/assets: `styles.css`, versioned CSS under `assets/`, and artwork under `assets/`, with a second `public/` asset tree whose source relationship is not yet confirmed.
- Multiplayer preparation exists only as client-side snapshot/action-envelope helpers and documentation. There is no runnable multiplayer server.
- There is no automated test suite, CI workflow, test runner, or populated package manifest.

## Goals

1. Reduce initial browser load by auditing duplicate and unused assets, then use lazy loading and CSS/code splitting where safe.
2. Extract a deterministic, serializable rules/state engine without changing gameplay.
3. Add a minimal two-player, server-authoritative WebSocket mode using room codes, action requests, state snapshots, and reconnect support.

## Constraints

- Preserve existing rules, cards, decks, balance, artwork, and player-facing behavior unless explicitly approved.
- Keep the current build as the reference implementation during migration.
- Do not remove assets until their usage and replacement path are verified.
- Make small Git commits and run the manual smoke checklist after each runtime-affecting change.
- Do not add accounts, matchmaking, ranking, spectators, or anti-cheat systems to the first multiplayer milestone.

## Recommended first milestone

Perform an asset/load audit only. Record which files are loaded by the current page, identify confirmed duplicates, and measure initial load size/time. Do not remove or rename files yet. Deliver an audit report and a proposed cleanup list, then re-run `docs/validation_baseline.md` before any extraction work.

## Suggested rebuild sequence

1. Freeze and validate the current baseline.
2. Audit asset loading and reduce initial payload safely.
3. Extract pure state/rules modules behind the existing UI.
4. Add deterministic action/state tests.
5. Define and version the multiplayer protocol.
6. Build a small two-player room server.
7. Connect a multiplayer client and run private playtests.
