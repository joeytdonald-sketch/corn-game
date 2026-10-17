# Corn Game Web Prototype v0.105 Runtime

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

## v0.110 Online Multiplayer Prep

This patch adds the offline prep layer for future barebones online multiplayer. It does not enable live online play yet.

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
