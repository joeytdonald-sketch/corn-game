# Corn Game UI Skin v0.01

## Purpose
This package is a **visual-only front-end reskin asset pack** for The Corn Game.

## Scope
- visual-only CSS/layout update
- preserve v0.46 rules and data
- preserve current card and leader runtime art
- preserve `art_manifest.json`
- no balance changes
- no deck changes
- no card ID changes
- no rules text changes
- no gameplay logic changes

## Package intent
This pack is meant to be **kept separate from gameplay code** and imported as a skin layer.

## Key deliverables
1. UI style sheet / mockup
2. Board tile visual style
3. Panel / card-frame visual style
4. Buttons, hover states, selected states, disabled states
5. Faction UI accents
6. Background / tabletop texture
7. New icons and UI ornaments
8. Clear filenames and manifest

## Visual direction
- dark fantasy tabletop
- warm gold trim
- deep green-black surfaces
- faction accent colors:
  - Humanum: gold / amber
  - Nereids: teal / sea-blue
  - Elphin: leaf-green

## Recommended integration
Map current runtime containers into these presentation regions:
- top HUD -> `panel_top_hud.png`
- left sidebar -> `panel_left_main.png`
- right sidebar -> `panel_right_main.png`
- bottom hand tray -> `panel_bottom_hand_tray.png`
- selected card -> `frame_selected_card.png`
- inspector / action feed -> `frame_inspector_panel.png`, `frame_action_feed.png`
- board container -> `board_background_main.png`
- board tile states -> `tile_overlay_*.png`

## Light / dark contrast guidance
The default skin is dark. A lightened background texture is included for readability testing:
- `ui/background/page_tabletop_texture_dark.png`
- `ui/background/page_tabletop_texture_light.png`

Recommended text colors:
- primary text: `#F2E7C3`
- secondary text: `#B0A17A`
- premium highlight: `#F0D182`

## Button states included
For each button family:
- normal
- hover
- selected
- disabled

Families:
- primary
- secondary
- end_turn

## Tile state overlays included
- hover
- selected
- legal_move
- legal_attack
- spell_target
- disabled
- player_zone_p1
- player_zone_p2

## Asset handling rule
This package is intentionally **visual only**. Do not paste assets directly into gameplay logic. Import them as presentation resources.

## Runtime preservation checklist
- preserve card IDs
- preserve rules text
- preserve deck lists
- preserve gameplay logic
- preserve runtime leader/card art selection
- preserve `art_manifest.json`

## Notes
The included mockups are presentation references only. They do not imply any gameplay or data changes.
