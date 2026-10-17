# Art Department Asset Layer Requirements — v0.70

## Required rule

Do not put a complete card render into any art-only or thumbnail slot.

## Folder meanings

### assets/art/
Art-only illustrations.

Must not include:
- card frame
- cost gem
- nameplate
- stats box
- rules text box
- full card border
- faction frame
- complete card template

### assets/cards/
Full finished card renders.

May include:
- border
- frame
- name
- cost
- stats
- rules text
- finished card layout

### assets/thumbnails/
Thumbnail crops generated from art-only illustrations.

Must not be mini full-card renders.

## Runtime rule

The game will use:
- assets/art/ for embedded runtime card art, hand cards, previews, and board/unit tokens
- assets/cards/ only for full-card view/export
- generated thumbnails only if they are based on art-only crops

## Why

If a full-card render appears inside a runtime card frame, the UI shows a card inside a card.
