# Corn Game UI Skin v0.02 — Art Department Handoff

## Status
Approved direction: create an art package only. Do not modify the live web build directly.

## Scope
This is a visual-only, additive UI skin package.

## Preserve
- v0.47 frontskin
- v0.46 rules and data
- current `art_manifest.json`
- current card/leader runtime art
- card IDs
- rules text
- deck lists
- gameplay logic

## Do not change
- no card ID changes
- no rules text changes
- no deck changes
- no gameplay logic changes
- no direct edits to the web build

## What changed from v0.01
v0.01 was too broad and included replacement panels/buttons/frames.  
v0.02 corrects that by making the working import set additive only.

The panel/button/frame art is included only as reference material and is marked:

`reference_only_do_not_auto_import`

## Recommended import set
Safe to import as additive art resources:
- `ui/background/`
- `ui/board/`
- `ui/faction_accents/`
- `ui/icons/`
- `ui/overlays/`
- `ui/css/corn_game_ui_skin_v0_02.css`

Reference only:
- `ui/panels/`
- `ui/buttons/`
- `ui/frames/`

## Selected-card crop issue
The selected-card panel must use full runtime card images and `object-fit: contain`.

For premium leaders, use full card preview paths:
- `cards/leaders/humanum_darius.png`
- `cards/leaders/nereid_leader.png`
- `cards/leaders/elphin_faelan.png`

Do not use art-only crops for the selected-card full preview:
- `art/leaders/*_art.png`

## Button and tile states
This package includes:
- tile hover
- tile selected
- legal move
- legal attack
- spell target
- disabled
- P1/P2 zone overlays
- additive button hover/selected/disabled overlays

The existing v0.47 button skin should remain unless a future package explicitly approves replacing it.
