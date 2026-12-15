#!/usr/bin/env python3
"""Rebuild docs/midjourney/*.txt from docs/art_prompts_v0_125.md.

Midjourney ignores "2:3" and "no text" written in a sentence, so each prompt
gets --ar 2:3 and a --no list instead. Run: python3 tools/build_midjourney_prompts.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "art_prompts_v0_125.md"
OUT = ROOT / "docs" / "midjourney"
NEGATIVE = "No text, no lettering, no card frame, no border, no watermark, no logo. "
NO = "--no text, lettering, frame, border, watermark, logo"
DAEMON_LINE = "Daemons: fire daemons from a burning pit. Charred obsidian skin, cracks of molten orange light, horns, embers and ash in the air, black-red-orange palette."
DAEMON_SPELL_LINE = "Daemon fire magic: molten orange light, embers and ash in the air, black-red-orange palette."

ENTRY = re.compile(
    r"### (\d+)\. (.+?)\n(.*?)```text\n(.+?)\n```", re.S)

def main():
    entries = ENTRY.findall(SRC.read_text())
    plain, named = [], []
    for number, name, meta, prompt in entries:
        extra = ", full body, legs" if "Close-up bust portrait" in prompt else ""
        # For Daemon spells the creature wording in the faction line paints a
        # horned daemon into every scene; keep only the palette.
        if "Spell effect scene" in prompt and DAEMON_LINE in prompt:
            prompt = prompt.replace(DAEMON_LINE, DAEMON_SPELL_LINE)
            extra_no = ", creature, monster, demon, horns"
        else:
            extra_no = ""
        # Quoted mood lines make Midjourney paint words onto the picture.
        prompt = re.sub(r' Mood: "[^"]*"', '', prompt)
        prompt = f"{prompt.replace(NEGATIVE, '').strip()} --ar 2:3 {NO}{extra}{extra_no}"
        save = re.search(r"Save as `([^`]+)`", meta).group(1)
        crop = re.search(r"Crop portrait to `([^`]+)`", meta)
        head = f"#{number} {name}\nSave as: {save}\n"
        if crop:
            head += f"Portrait crop: {crop.group(1)}\n"
        plain.append(prompt)
        named.append(f"{head}\n{prompt}\n")
    OUT.mkdir(exist_ok=True)
    (OUT / "midjourney_prompts.txt").write_text("\n".join(plain) + "\n")
    (OUT / "midjourney_prompts_with_names.txt").write_text(
        ("\n" + "-" * 40 + "\n\n").join(named))
    print(f"{len(entries)} prompts written to {OUT.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
