#!/usr/bin/env python3
"""Make a .webp next to every .png under assets/ (v0.148.4).

The server sends the .webp in place of the .png to browsers that accept WebP,
so no game code needs to change. Card paintings (assets/art) are resized to
480 px wide (v0.152.6, was 640: the largest on-screen art is ~235 px, so 480
is sharp on 2x screens); everything else keeps its size. Only missing or older
.webp files are rebuilt; --force rebuilds every art .webp.
Needs Pillow: tools/.venv/bin/python tools/make_webp.py [--force]
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
QUALITY = 82
ART_WIDTH = 480

def main():
    force = "--force" in sys.argv
    made = skipped = 0
    before = after = 0
    for png in sorted((ROOT / "assets").rglob("*.png")):
        webp = png.with_suffix(".webp")
        before += png.stat().st_size
        is_art = "art" in png.relative_to(ROOT / "assets").parts[:1]
        if webp.exists() and webp.stat().st_mtime >= png.stat().st_mtime and not (force and is_art):
            skipped += 1
            after += webp.stat().st_size
            continue
        with Image.open(png) as im:
            im.load()
            if is_art and im.width > ART_WIDTH:
                im = im.resize((ART_WIDTH, round(im.height * ART_WIDTH / im.width)), Image.LANCZOS)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
            im.save(webp, "WEBP", quality=QUALITY, method=6)
        made += 1
        after += webp.stat().st_size
    print(f"{made} made, {skipped} up to date; PNG {before/1e6:.0f} MB -> WebP {after/1e6:.0f} MB")

if __name__ == "__main__":
    sys.exit(main())
