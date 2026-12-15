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
NEREID_LINE = "Nereids: sea-folk of the deep. Blue-green skin tones, scale and coral armour, pearls, kelp, fins, teal and deep-blue palette, underwater or storm-sea light."
NEREID_SPELL_LINE = "Nereid sea magic: deep teal and blue water, white foam, pearlescent light, underwater or storm-sea light."
# Faction lines that describe the people paint those people into every
# spell; spells keep only the faction's palette and light.
SPELL_LINES = [
    (DAEMON_LINE, DAEMON_SPELL_LINE, ", creature, monster, demon, horns"),
    (NEREID_LINE, NEREID_SPELL_LINE, ", mermaid, fish tail"),
]

NEREID_BEAST_LINE = "Nereid sea beast: teal and deep-blue palette, barnacles and kelp, storm-sea or underwater light."
# Beast cards: the people in the faction line turn the animal into an armoured
# humanoid, so they get the palette only and an animal framing.
BEASTS = {"Ancient Kraken", "Kraken Spawn", "Shellback Turtle"}
BEAST_FRAME = "Character/creature portrait, three-quarter view, full upper body."

ENTRY = re.compile(
    r"### (\d+)\. (.+?)\n(.*?)```text\n(.+?)\n```", re.S)

def main():
    entries = ENTRY.findall(SRC.read_text())
    plain, named = [], []
    for number, name, meta, prompt in entries:
        extra = ", full body, legs" if "Close-up bust portrait" in prompt else ""
        # For Daemon spells the creature wording in the faction line paints a
        # horned daemon into every scene; keep only the palette.
        extra_no = ""
        if "Spell effect scene" in prompt:
            for line, spell_line, no in SPELL_LINES:
                if line in prompt:
                    prompt = prompt.replace(line, spell_line)
                    extra_no = no
        if name.split(" (")[0] in BEASTS:
            prompt = prompt.replace(NEREID_LINE, NEREID_BEAST_LINE).replace(
                BEAST_FRAME, "Wild sea animal, whole body in frame.")
            extra_no += ", humanoid, person, armour, weapon"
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
