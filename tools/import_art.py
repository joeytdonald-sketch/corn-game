#!/usr/bin/env python3
"""Bring saved Midjourney downloads into the game.

  python3 tools/import_art.py [download folder]

Default folder: ~/Desktop/Corn Game/Current Art. For every row of
docs/midjourney/jobs.csv it looks for the download whose name ends in
<job>_<index>.png, copies it to the card's "Save as" path from
docs/art_prompts_v0_125.md or _v0_131.md at 1024x1536, then rebuilds art-manifest.js.
Leader portraits still need tools/crop_leader_portrait.py.
"""
import csv
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JOBS = ROOT / "docs" / "midjourney" / "jobs.csv"
PROMPTS = [ROOT / "docs" / "art_prompts_v0_125.md", ROOT / "docs" / "art_prompts_v0_131.md"]
DEFAULT_DIR = Path.home() / "Desktop" / "Corn Game" / "Current Art"

def main():
    folder = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else DEFAULT_DIR
    save_as = {Path(p).stem: p for doc in PROMPTS for p in re.findall(r"Save as `([^`]+\.png)`", doc.read_text())}
    downloads = list(folder.glob("*.png"))
    imported, missing = [], []
    for row in csv.DictReader(JOBS.open()):
        card, job, index = row["card_id"], row["midjourney_job"], row["image_index"]
        match = [f for f in downloads if f.name.endswith(f"{job}_{index}.png")]
        if not match:
            missing.append(card)
            continue
        dest = ROOT / save_as[card]
        src = max(match, key=lambda f: f.stat().st_mtime)
        if dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["sips", "-z", "1536", "1024", str(src), "--out", str(dest)],
                       check=True, capture_output=True)
        imported.append(card)
    subprocess.run([sys.executable, str(ROOT / "tools" / "build_art_manifest.py")], check=True)
    print("imported:", ", ".join(imported) or "nothing new")
    if missing:
        print("not downloaded yet:", ", ".join(missing))

if __name__ == "__main__":
    main()
