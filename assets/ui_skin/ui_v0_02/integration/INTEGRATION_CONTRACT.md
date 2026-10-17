# Integration Contract — corn_game_ui_skin_v0_02

This is not a web-build patch. It is an art department package.

## Integration principle
The engineering/web side should import these assets as optional presentation resources.  
Do not paste these directly into gameplay logic.

## Load CSS
Load after the existing v0.47 stylesheet:

```html
<link rel="stylesheet" href="ui/css/corn_game_ui_skin_v0_02.css">
```

## Safe additive assets
```text
ui/background/
ui/board/
ui/faction_accents/
ui/icons/
ui/overlays/
ui/css/
```

## Reference-only assets
```text
ui/panels/
ui/buttons/
ui/frames/
```

These are included to document the art direction but should not overwrite the v0.47 frontskin.

## Selected-card preview rule
Selected-card panel should render full card preview images with contain behavior.

CSS principle:
```css
object-fit: contain;
background-size: contain;
```

Preferred leader paths:
```text
cards/leaders/humanum_darius.png
cards/leaders/nereid_leader.png
cards/leaders/elphin_faelan.png
```

## Runtime preservation
No changes to:
- card IDs
- rules text
- decks
- gameplay logic
- v0.46 rules/data
- v0.47 frontskin
- `art_manifest.json`
