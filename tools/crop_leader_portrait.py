#!/usr/bin/env python3
"""Cut a square Leader portrait for the health banner from the full card art.

  python3 tools/crop_leader_portrait.py <cardId> <centerX%> <centerY%> <size%>

centerX/centerY: where the face is, as % of the image width/height.
size: the square's side as % of the image width (e.g. 30 = 30% of 1024px).
Reads assets/art/leaders/<cardId>.png, writes a 256x256
assets/art/leaders/portraits/<cardId>.png and lists it in
assets/art/leaders/portraits/index.json, which the banner reads.
Uses macOS's built-in `sips`.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEADERS = ROOT / "assets" / "art" / "leaders"
OUT = LEADERS / "portraits"
SIZE = 256

def dims(path):
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                         check=True, capture_output=True, text=True).stdout
    vals = [int(line.split(":")[1]) for line in out.splitlines() if "pixel" in line]
    return vals[0], vals[1]

def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    card_id = sys.argv[1]
    cx, cy, size = (float(v) for v in sys.argv[2:])
    src = LEADERS / f"{card_id}.png"
    if not src.exists():
        sys.exit(f"Missing {src.relative_to(ROOT)}")
    w, h = dims(src)
    side = max(16, min(w, h, round(w * size / 100)))
    x = min(max(round(w * cx / 100 - side / 2), 0), w - side)
    y = min(max(round(h * cy / 100 - side / 2), 0), h - side)
    # sips treats an offset of exactly 0,0 as "centre the crop", so nudge it.
    x, y = max(x, 1) if x == 0 and y == 0 else x, max(y, 1) if x == 0 and y == 0 else y
    OUT.mkdir(exist_ok=True)
    dest = OUT / f"{card_id}.png"
    subprocess.run(["sips", "-c", str(side), str(side), "--cropOffset", str(y), str(x),
                    str(src), "--out", str(dest)], check=True, capture_output=True)
    subprocess.run(["sips", "-z", str(SIZE), str(SIZE), str(dest)], check=True, capture_output=True)
    index = OUT / "index.json"
    ids = set(json.loads(index.read_text())) if index.exists() else set()
    ids.add(card_id)
    index.write_text(json.dumps(sorted(ids), indent=2) + "\n")
    print(f"{dest.relative_to(ROOT)}: {side}px square at x={x}, y={y} of {w}x{h}")

if __name__ == "__main__":
    main()
