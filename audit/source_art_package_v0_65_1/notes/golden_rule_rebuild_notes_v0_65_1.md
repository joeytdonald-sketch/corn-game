# Golden Rule Rebuild Notes — v0.65.1

This package rebuilds the v0.65 complete art bundle so the asset layers follow the golden rule.

## Layer meanings
- `assets/art/` contains art-only illustrations only.
- `assets/cards/` contains full finished card renders only.
- `assets/thumbnails/` contains thumbnail crops generated from `assets/art/` only.

## Runtime rule
The game should use `assets/art/` for embedded runtime card art, hand cards, previews, and board/unit tokens. It should use `assets/cards/` only for full-card view/export.

This is an art asset package only. It does not change card IDs, rules text, decks, leaders, balance, or gameplay logic.
