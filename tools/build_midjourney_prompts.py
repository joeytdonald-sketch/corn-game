#!/usr/bin/env python3
"""Rebuild docs/midjourney/*.txt from the art prompt docs.

  python3 tools/build_midjourney_prompts.py            # docs/art_prompts_v0_125.md
  python3 tools/build_midjourney_prompts.py v0_131     # docs/art_prompts_v0_131.md
                                                       #  -> docs/midjourney/*_v0_131.txt

Midjourney ignores "2:3" and "no text" written in a sentence, so each prompt
gets --ar 2:3 and a --no list instead. Run: python3 tools/build_midjourney_prompts.py
"""
import re
import sys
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
ELPHIN_LINE = "Elphin: wood elves and living forest. Leather, bark and leaf armour, longbows, mushrooms and moss, forest greens with silver moonlight."
ELPHIN_SPELL_LINE = "Elphin forest magic: deep forest greens, moss, leaves and silver moonlight."
DUNE_LINE = "Duneborn: desert-folk of an endless sea of dunes. Sun-bronzed skin, layered sand-coloured robes and veils, bronze and gold jewellery, scarab motifs, turquoise and lapis accents, blinding noon sun or deep orange dusk, blowing sand."
DUNE_SPELL_LINE = "Duneborn desert magic: blinding noon sun, gold and ochre sand, blowing dust, turquoise glints."
DUNE_BEAST_LINE = "Duneborn desert creature: sand-gold and ochre scales or shell, bronze and turquoise glints, blowing sand, blinding noon sun."
# Faction lines that describe the people paint those people into every
# spell; spells keep only the faction's palette and light.
SPELL_LINES = [
    (DAEMON_LINE, DAEMON_SPELL_LINE, ", creature, monster, demon, horns"),
    (NEREID_LINE, NEREID_SPELL_LINE, ", mermaid, fish tail"),
    (ELPHIN_LINE, ELPHIN_SPELL_LINE, ""),
    (DUNE_LINE, DUNE_SPELL_LINE, ", person in foreground"),
]

NEREID_BEAST_LINE = "Nereid sea beast: teal and deep-blue palette, barnacles and kelp, storm-sea or underwater light."
ELPHIN_BEAST_LINE = "Elphin forest creature: deep forest greens, moss and bark, mushrooms, silver moonlight."
BEAST_LINES = [(NEREID_LINE, NEREID_BEAST_LINE), (ELPHIN_LINE, ELPHIN_BEAST_LINE), (DUNE_LINE, DUNE_BEAST_LINE)]
# Beast cards: the people in the faction line turn the animal into an armoured
# humanoid, so they get the palette only and an animal framing.
BEASTS = {"Sidewinder", "Furrow Wyrm", "Egg-Laden Hydra", "Spitting Hydra", "Stampeding Hydra", "Ancient Kraken", "Kraken Spawn", "Shellback Turtle",
          "Blightfang Spider", "Deathcap Lurker", "Elder Ironbark",
          "Heartwood Colossus", "Mossback Treant",
          "Hydra Hatchling", "Dune Skitter", "Scarab Swarm", "Scarab", "Sand Wurmling", "Twin-Headed Hydra",
          "Three-Headed Hydra", "Burrowing Wyrm", "Hydra Broodmother", "Dust Devil",
          "Sandstalker", "Sand Hydra", "Wind-Carved Sentinel", "Quicksand Lurker", "Glass Golem",
          "Hydra Tyrant", "Elder Sand Wyrm"}
BEAST_FRAME = "Character/creature portrait, three-quarter view, full upper body."
SPELL_FIGURES = "any figures small or silhouetted."
# Cards whose first pictures missed the subject: the shared framing or light
# fought the description, so these swap it out. (old, new) pairs, extra --no.
RETAKES = {
    "Knight Errant": ([(BEAST_FRAME, "Rider and warhorse, the whole horse in frame.")], ""),
    "Siege Ballista": ([(BEAST_FRAME, "Siege engine on a battlefield, the whole machine in frame, crew small beside it.")], ", crossbow"),
    "Ember Sprite": ([(DAEMON_LINE, DAEMON_SPELL_LINE),
                      (BEAST_FRAME, "Tiny creature, small in a large dark cave, whole body in frame.")],
                     ", horns, humanoid, person, demon, arms, legs"),
    "Hawkeye Sentinel": ([], ""),
    "Ketos, Leviathan-Keeper": ([("Heroic Leader scene, the leader large in frame, face clearly visible, well lit and turned towards the viewer, not hidden by a helmet, hood, smoke or shadow.",
                                  "Close-up bust portrait: head and shoulders fill the frame, face large and sharply lit, eyes one third of the way down from the top, looking at the viewer, no helmet, the whole head inside the frame with a little headroom.")],
                                ", full body, legs, helmet"),
    "Aeris, Wing-Marshal": ([("Heroic Leader scene, the leader large in frame, face clearly visible, well lit and turned towards the viewer, not hidden by a helmet, hood, smoke or shadow.",
                              "Close-up bust portrait: head and shoulders fill the frame, face large and sharply lit, eyes one third of the way down from the top, looking at the viewer, no helmet, the whole head inside the frame with a little headroom."),
                             (", a winged host flying in formation behind her", ", wingtips framing her face, small winged figures far behind")],
                            ", full body, legs, helmet"),
    "Static Wisp": ([("Wild creature, whole body in frame.", "Tiny glowing orb no bigger than a fist, alone in a large stormy sky, whole thing in frame.")],
                    ", humanoid, person, monster, beast, dragon, legs, arms, face"),
    "Tidal Renewal": ([("underwater or storm-sea light.", "bright clear morning sunlight, high-key and luminous.")], ", night, storm"),
    "Canopy Strike": ([(ELPHIN_SPELL_LINE, "Elphin forest: bright sunlit canopy, golden shafts of light through vivid green leaves."),
                       (SPELL_FIGURES, "the archers clearly visible and well lit.")], ", night"),
    "Wrath of the Wildwood": ([(ELPHIN_SPELL_LINE, "Elphin forest magic: golden evening light, vivid greens, glowing green runes in the bark."),
                               (SPELL_FIGURES, "the fleeing soldiers small but clearly visible in the foreground.")], ", night"),
}

ENTRY = re.compile(
    r"### (\d+)\. (.+?)\n(.*?)```text\n(.+?)\n```", re.S)

def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else ""
    src = ROOT / "docs" / f"art_prompts_{tag}.md" if tag else SRC
    suffix = f"_{tag}" if tag else ""
    entries = ENTRY.findall(src.read_text())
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
            for line, beast_line in BEAST_LINES:
                prompt = prompt.replace(line, beast_line)
            kind = "sea animal" if NEREID_BEAST_LINE in prompt else "creature"
            prompt = prompt.replace(BEAST_FRAME, f"Wild {kind}, whole body in frame.")
            extra_no += ", humanoid, person, armour, weapon"
        swaps, retake_no = RETAKES.get(name.split(" (")[0], ([], ""))
        for old, new in swaps:
            prompt = prompt.replace(old, new)
        extra_no += retake_no
        # The v0.131 doc repeats the card name after "Subject:".
        prompt = re.sub(r"Subject: ([^:]+): \1: ", r"Subject: \1: ", prompt)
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
    (OUT / f"midjourney_prompts{suffix}.txt").write_text("\n".join(plain) + "\n")
    (OUT / f"midjourney_prompts_with_names{suffix}.txt").write_text(
        ("\n" + "-" * 40 + "\n\n").join(named))
    print(f"{len(entries)} prompts written to {OUT.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
