# Corn Game Baseline Validation

## Current automation status

This project currently has no automated test scripts, test runner configuration, CI workflow, or package manifest. `package-lock.json` contains no dependency packages. Existing validation is browser-based playtesting documented in `README.md`, `docs/quickstart.html`, and the starter playtest pack documents.

## Local launch

From the project directory:

```bash
/usr/bin/python3 -m http.server 5173
```

Open `http://localhost:5173` in a browser and hard-refresh after changing files.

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

## Baseline policy

Run this checklist before and after changes to gameplay, state handling, rendering, data, or multiplayer preparation. Record browser and operating-system details with any failure. Do not treat a passing smoke test as proof of balance or rules correctness.
