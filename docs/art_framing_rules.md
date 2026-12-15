# Art framing rules

Every card image is painted at **1024 × 1536 (2:3)**, but the game rarely shows
all of it. These rules come from the crops in the game's own code, so the
important part of each picture survives wherever it is shown.

## Where the art is shown

| Place | Code | Shape shown | Part of the 2:3 image you see |
|---|---|---|---|
| Full card preview (click a card) | `game.js` (`selectedCardRule`) | whole image (`contain`) | 100% |
| Hand card | `visual-pass.js` `.hand-card-image` | about 5:4 wide, ~105 × 84 px | middle band, ~23%–77% of the height |
| Draft pick | `draft.js` `.dr-art` | 230 × 150 px | middle band, ~28%–72% of the height |
| Side panel | `board-side-panel.js` `.bs-art` | 4:3 | middle band, ~25%–75% of the height |
| Collection / showcase | `styles.css` `.vc-art`, `.showcase-art` | wide, 155–190 px tall | middle band |
| Leader health banner | `leader-banners.js` `.lb-portrait` | 70 px circle (54 px on small screens) | its own square portrait file (below) |

All the wide crops are centred, so **the safe zone for units, spells and
buildings is the middle band, roughly 28%–72% of the height, full width.**
Anything in the top or bottom quarter is only seen in the full preview.

## Rule 1: units, spells and buildings

- Centre the subject. The head and the key action (blade, spell, shield) sit
  in the **middle of the frame**, not near the top.
- Keep the top and bottom quarters as quiet atmosphere: sky, smoke, water,
  ground. Nothing there should matter.
- One clear subject that still reads at ~100 px wide.

Prompt wording (already in every prompt):
> portrait 2:3 composition with the subject centred, head and key action in
> the middle of the frame, top and bottom quarters kept as quiet atmospheric
> background.

## Rule 2: Leaders

Leaders get two images from **one** painting:

1. **Full art**, `assets/art/leaders/<id>.png`: a proper heroic scene
   (throne, army, forge) shown whole when the card is clicked.
2. **Portrait**, `assets/art/leaders/portraits/<id>.png`: a 256 × 256 face
   crop cut from the full art, shown in the health banner.

So the full art may be a wide scene, but the **face must be clearly visible,
well lit and turned towards the viewer**: not covered by a helmet, hood,
smoke or shadow, and not turned away. A face about 20%–30% of the image
width crops cleanly.

Prompt wording (already in every Leader prompt):
> Heroic Leader scene, the leader large in frame, face clearly visible, well
> lit and turned towards the viewer, not hidden by a helmet, hood, smoke or
> shadow.

### Making the portrait

```bash
python3 tools/crop_leader_portrait.py <id> <faceX%> <faceY%> <size%>
```

- `faceX%`, `faceY%`: the centre of the face, as % of the image width and height.
- `size%`: the side of the square, as % of the image width. 22–30 works for
  most faces; include the crown or horns.

Example: `python3 tools/crop_leader_portrait.py humanum_darius 49 14 30`.
It writes the 256 × 256 portrait and adds the id to
`assets/art/leaders/portraits/index.json`. The banner only uses portraits
listed there and falls back to the card thumbnail for the rest.

## Midjourney

Midjourney ignores "2:3" and "no text" written in a sentence. After editing
`docs/art_prompts_v0_125.md`, rebuild the paste-ready files:

```bash
python3 tools/build_midjourney_prompts.py
```

This writes `docs/midjourney/midjourney_prompts.txt` (one prompt per line)
and `docs/midjourney/midjourney_prompts_with_names.txt` (with each card's
save path and, for Leaders, its portrait path). Each prompt ends with
`--ar 2:3 --no text, lettering, frame, border, watermark, logo`.
