#!/usr/bin/env python3
"""Write docs/art_prompts_v0_131.md: one art prompt per v0.131 card and Leader.

Reads the cards from expansion-cards.js and sylphs.js, and uses the same
style, framing and faction lines as docs/art_prompts_v0_125.md (spells get the
faction's palette only, beasts get a creature framing). Each entry says where
to save the image. Run: python3 tools/build_art_prompts_v0_131.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "art_prompts_v0_131.md"

STYLE = ("Painterly dark-fantasy oil illustration, realistic proportions, dramatic directional light, rich texture, "
         "muted earth tones with strong faction accent colours, single clear subject readable at thumbnail size, "
         "portrait 2:3 composition with the subject centred, head and key action in the middle of the frame, "
         "top and bottom quarters kept as quiet atmospheric background. No text, no lettering, no card frame, "
         "no border, no watermark, no logo.")
PEOPLE = {
    "Humanum": "Humanum: a Roman-inspired human kingdom. Steel and bronze armour, deep red cloth, gold trim, rectangular shields bearing a golden wheat-sheaf with wings, banners, dawn light.",
    "Nereids": "Nereids: sea-folk of the deep. Blue-green skin tones, scale and coral armour, pearls, kelp, fins, teal and deep-blue palette, underwater or storm-sea light.",
    "Elphin": "Elphin: wood elves and living forest. Leather, bark and leaf armour, longbows, mushrooms and moss, forest greens with silver moonlight.",
    "Daemons": "Daemons: fire daemons from a burning pit. Charred obsidian skin, cracks of molten orange light, horns, embers and ash in the air, black-red-orange palette.",
    "Sylphs": "Sylphs: winged storm-folk of the high mountain peaks. Pale skin with a faint silver sheen, feathered wings, light armour of silver and storm-blue cloth, violet and gold accents, wind-blown hair, storm light with lightning in the clouds.",
}
MAGIC = {
    "Humanum": "Humanum holy and martial power: dawn gold light, red banners, polished steel.",
    "Nereids": "Nereid sea magic: deep teal and blue water, white foam, pearlescent light, underwater or storm-sea light.",
    "Elphin": "Elphin forest magic: deep forest greens, moss, leaves and silver moonlight.",
    "Daemons": "Daemon fire magic: molten orange light, embers and ash in the air, black-red-orange palette.",
    "Sylphs": "Sylph storm magic: storm-blue and violet sky, white streaks of wind, crackling gold-white lightning, mountain peaks above the clouds.",
}
BEAST = {
    "Nereids": "Nereid sea beast: teal and deep-blue palette, barnacles and kelp, storm-sea or underwater light.",
    "Elphin": "Elphin forest creature: deep forest greens, moss and bark, mushrooms, silver moonlight.",
    "Daemons": "Daemon pit creature: charred obsidian hide, cracks of molten orange light, embers and ash, black-red-orange palette.",
    "Sylphs": "Sylph storm creature: storm-blue and violet palette, crackling lightning, mountain peaks above the clouds.",
}
FRAME = {
    "Unit": "Character/creature portrait, three-quarter view, full upper body.",
    "Spell": "Spell effect scene, the magic itself is the subject; any figures small or silhouetted.",
    "Artifact": "Single item hero shot, the object alone on a forge bench or stand, no person holding it.",
    "Leader": "Heroic Leader scene, the leader large in frame, face clearly visible, well lit and turned towards the viewer, not hidden by a helmet, hood, smoke or shadow.",
}
FOLDER = {"Humanum": "humanum", "Nereids": "nereids", "Elphin": "elphin", "Daemons": "daemons", "Sylphs": "sylphs"}

# What to paint. Beasts (marked with *) get the creature framing and no people line.
SUBJECTS = {
    # Humanum
    "humanum_militia": "a young farmer in a padded red tunic holding a spear and a small round shield, nervous but standing firm",
    "humanum_phalanx_veteran": "a grizzled veteran spearman in battered bronze, shield locked against his neighbours' shields in a long line",
    "humanum_line_hoplite": "a hoplite behind a tall rectangular shield, spear levelled over its rim, more shields overlapping on both sides",
    "humanum_testudo": "a tortoise formation of rectangular red shields locked overhead and on all sides, arrows glancing off it, seen from slightly above",
    "humanum_iron_centurion": "a centurion in heavy iron armour with a transverse red crest, shouting a command with his sword raised, soldiers behind him",
    "humanum_muster_the_levy": "villagers taking spears from a cart in a dawn-lit square while a herald reads the call to arms from a scroll",
    "humanum_dawn_cleric": "a young cleric in white and gold laying a glowing hand on a wounded soldier's shoulder at first light",
    "humanum_hymn_of_renewal": "a company of soldiers singing together in a ring, golden light rising from them and closing their wounds",
    "humanum_saint_of_the_vigil": "an aged saint in white robes and silver mail holding a lantern and a sword, kneeling beside the wounded at night",
    "humanum_watchtower_archer": "an archer at the top of a stone watchtower, feet planted, bow drawn to the cheek, aiming down at a valley",
    "humanum_arbalest_squad": "three crossbowmen kneeling in a row behind a wooden pavise, heavy arbalests levelled",
    "humanum_rain_of_steel": "a sky dark with thousands of arrows arcing down onto a distant battlefield, red banners in the foreground",
    "humanum_knight_commander": "a knight-commander on foot in gilded plate with a red cloak, sword raised, rallying knights around him",
    "humanum_lance_charge": "a line of armoured knights at full gallop, lances lowered, dust and dawn light behind them",
    "humanum_destrier_lancer": "a lancer on a huge armoured warhorse charging straight at the viewer, lance tip gleaming, rider and the whole horse in frame",
    "humanum_masterwork_blade": "a gleaming broad longsword with a folded-steel pattern on the blade and a gold and red hilt",
    # Nereids
    "nereid_reef_runner": "a lithe young Nereid sprinting through foaming shallows over a coral reef, spear in hand",
    "nereid_flood_priestess": "a Nereid priestess with a coral staff, seawater rising from the ground around her feet in a spiral",
    "nereid_spring_tide": "a huge glowing spring tide rolling over a coastal field under a full moon, the sea climbing the land",
    "nereid_tidal_lancer": "a Nereid lancer riding the crest of a breaking wave, trident lance levelled",
    "nereid_whirlpool": "a vast whirlpool seen from above, a small boat being dragged into the spiralling centre",
    "nereid_undertow_siren": "a Nereid siren singing on a wet rock, glowing threads of song like fishing lines reaching out over the water",
    "nereid_maelstrom_caller": "a tall Nereid sorcerer raising both hands as a maelstrom spins around him, debris and foam flying",
    "nereid_crushing_depths": "a soldier in armour sinking into the black depths, crushed by a colossal column of dark water pressing down",
    "nereid_ink_shade": "a slender Nereid assassin emerging from a cloud of black ink, curved blade flashing",
    "nereid_paralytic_sting": "a translucent glowing jellyfish wrapping long stinging tendrils around a frozen, rigid hand",
    "nereid_wreck_siren": "a Nereid siren on the rocks beside a broken shipwreck, holding a bone bow with a venom-green arrow",
    "nereid_moray_ambusher": "*a huge spotted moray eel lunging out of a dark crack in the reef, jaws wide, green venom dripping",
    "nereid_brine_serpent": "*a long sea serpent with jade scales coiling through the waves, head raised above the water",
    "nereid_reef_colossus": "*a colossal sea turtle with an entire coral reef grown over its shell, wading through the surf",
    "nereid_call_of_the_deep": "a glowing column of bioluminescent light rising from the abyss and wrapping around a small Nereid warrior, who grows stronger",
    # Elphin
    "elphin_seedcaller_druid": "an elven druid kneeling to press a glowing seed into the soil, saplings sprouting around her in a ring",
    "elphin_wildwood_surge": "trees bursting up through a stone road in a wave, roots cracking the paving, leaves exploding outward",
    "elphin_ironroot_sentinel": "*a tall treant with bark like dark iron and glowing amber seed pods hanging from its branches",
    "elphin_bramble_hulk": "*a hulking mass of living thorny brambles shaped like a giant, red berries and long thorns",
    "elphin_heart_of_the_world_tree": "*an immense ancient tree-being with a glowing green heart in its trunk, a whole forest on its shoulders",
    "elphin_canopy_sniper": "an elven sniper hidden high in the forest canopy, only her eyes and an arrowhead visible between the leaves",
    "elphin_moonshot": "a single silver arrow streaking across the face of a huge full moon above a dark forest",
    "elphin_twinned_arrows": "two arrows loosed from one bowstring, splitting apart in flight through a moonlit forest",
    "elphin_sporemother": "*a giant mushroom creature with a wide glowing cap releasing clouds of green spores",
    "elphin_widow_queen": "*an enormous black spider queen with a silver crown-like crest on a vast web between ancient trees",
    "elphin_toxic_bloom": "a huge poisonous flower opening in the moonlight, purple and green petals, a cloud of toxic pollen",
    "elphin_mistwalker": "a cloaked elf scout half dissolved into forest mist, footprints ending in the moss",
    "elphin_shadow_lynx": "*a dark lynx with glowing green eyes leaping from shadowy undergrowth, claws out",
    "elphin_strike_from_the_leaves": "elven warriors springing from a wall of leaves at the forest edge onto startled soldiers on a road",
    "elphin_huntmaster": "an old elven huntmaster in a cloak of leaves and antlers, longbow in hand, two wolves at his side",
    # Daemons
    "daemon_fire_dancer": "a lithe daemon dancer spinning in a ring of fire, burning footprints glowing behind her",
    "daemon_pyroclast_shaman": "a hunched daemon shaman hurling a flaming boulder, a volcano erupting behind him",
    "daemon_eruption": "the ground splitting open beneath a burning field, a pillar of lava blasting upward",
    "daemon_conflagration": "a whole battlefield engulfed in a towering firestorm, tiny silhouettes fleeing",
    "daemon_pyre_cultist": "a robed cultist standing calmly on a pyre with a torch, flames licking at his robes, smiling",
    "daemon_blood_for_fire": "a stone altar where a stream of glowing blood turns into fire as it falls into a brazier",
    "daemon_doom_harbinger": "a skeletal horned daemon herald in black iron, its chest a cage of fire about to burst",
    "daemon_soulfeeder": "a bloated daemon with a gaping maw in its belly, wisps of souls being drawn into it",
    "daemon_imp_swarm": "*a swarm of small cackling fire imps pouring out of a cracked burning pit",
    "daemon_brood_warden": "*a hulking daemon with a translucent belly full of glowing curled imps",
    "daemon_gibbering_imp": "*a small wiry imp with too many teeth, chattering wildly, fire on its fingertips",
    "daemon_hellion_packlord": "*a scarred hellhound-like daemon packlord with a pack of smaller hellions at its heels",
    "daemon_cinderhide_brute": "a squat daemon brute with spiked, glowing, cinder-crusted skin, fists like anvils",
    "daemon_molten_carapace": "a breastplate of cooling black lava with molten orange cracks, resting on an obsidian stand",
    "daemon_magma_titan": "a colossal daemon titan of flowing magma striding through a melting landscape",
    # Sylphs: Leaders
    "sylph_zephyra": "Zephyra, the Gale Queen: a regal Sylph queen with great white wings, silver circlet, robes and hair streaming in a gale, one hand raised and the wind obeying",
    "sylph_voltaris": "Voltaris, Storm Herald: a tall Sylph herald with dark storm-grey wings and a staff crackling with lightning, eyes glowing gold",
    "sylph_aeris": "Aeris, Wing-Marshal: a Sylph marshal in silver wing-crested armour, wings spread wide, a winged host flying in formation behind her",
    "sylph_nimbus": "Nimbus, Keeper of the Eyrie: an old bearded Sylph sage with grey wings and a stone staff, standing on a mountain peak above the clouds",
    # Sylphs: Gale
    "sylph_zephyr_sprite": "*a tiny mischievous wind sprite made of swirling air and leaves, with small feathered wings",
    "sylph_windcaller_adept": "a young Sylph mage pointing forward, a visible blast of wind bending the grass and clouds",
    "sylph_gale_dancer": "a Sylph dancer spinning on a cliff edge, ribbons of wind spiralling around her",
    "sylph_gale_lancer": "a winged Sylph lancer diving from the clouds with a long silver lance, wind trailing behind",
    "sylph_cyclone_elemental": "*a towering cyclone with a glowing face in its eye, debris whirling around it",
    "sylph_hurricane_djinn": "*a huge muscular storm djinn whose lower body is a hurricane, arms raised, lightning in the clouds",
    "sylph_gust_of_wind": "a soldier being blown off his feet by a sudden visible gust of wind on a mountain pass",
    "sylph_downburst": "a column of wind slamming down from a storm cloud, flattening the ground in a ring",
    "sylph_galeforce": "a wall of howling wind sweeping a whole squad of soldiers backwards across a field",
    "sylph_whirlwind_blades": "two curved silver blades suspended in a small whirlwind on a stone pedestal, feathers spinning around them",
    # Sylphs: Storm
    "sylph_static_wisp": "*a small floating ball of crackling blue-white static with tiny wings of light",
    "sylph_stormcrow": "*a black crow with feathers crackling with lightning, perched on a rock in a storm",
    "sylph_storm_acolyte": "a young Sylph acolyte with hair standing on end, sparks dancing between her fingers",
    "sylph_spark_sentry": "a Sylph guard in silver armour with a crackling halberd, standing firm in a narrow mountain pass",
    "sylph_tempest_mage": "a Sylph storm mage with tattered violet robes, lightning arcing from her raised staff to the clouds",
    "sylph_thunderbird_matriarch": "*a giant thunderbird with gold and storm-blue plumage, lightning crackling along its wings",
    "sylph_storm_titan": "*a colossal giant made of storm clouds and lightning, rising over mountain peaks",
    "sylph_arc_bolt": "a bolt of lightning striking one soldier and arcing on to a second beside him",
    "sylph_thunderclap": "a shockwave of sound rippling out from a thunderclap overhead, soldiers covering their ears and falling",
    "sylph_chain_lightning": "a jagged chain of lightning leaping between three armoured figures in a dark field",
    "sylph_eye_of_the_storm": "the calm eye of a massive storm seen from inside, walls of cloud and lightning all around",
    "sylph_storm_front": "a vast black storm front rolling over a valley, dozens of lightning strikes hitting the ground at once",
    "sylph_thunder_aegis": "a round silver shield with a gold lightning-bolt emblem, crackling with electricity, on a stone stand",
    # Sylphs: Wings
    "sylph_skyborn_scout": "a young winged Sylph scout gliding fast above the clouds, one hand shading her eyes",
    "sylph_kite_rider": "a Sylph rider hanging from a great silk kite, soaring between mountain peaks",
    "sylph_wind_runner": "a Sylph runner sprinting along a ridge line, wind streaming behind her, wings folded",
    "sylph_thunderhawk": "*a sleek hawk with storm-blue feathers diving at speed, trailing a thin line of lightning",
    "sylph_windborne_herald": "a winged Sylph herald blowing a long silver horn, banners streaming in the wind",
    "sylph_skyguard_captain": "a Sylph captain in silver armour with spread wings and a spear, leading a winged formation",
    "sylph_swooping_harrier": "*a huge harrier bird with silver talons swooping down on its prey, wings spread wide",
    "sylph_great_roc": "*an enormous roc with storm-grey feathers, wings so wide they shadow a whole valley",
    "sylph_updraft": "a winged figure lifted high on a spiralling column of rising air above the clouds",
    "sylph_stormfeather_cloak": "a cloak woven from storm-grey and violet feathers, crackling faintly, draped over a stand",
    # Sylphs: Peaks
    "sylph_cliffside_watcher": "a Sylph lookout perched on a narrow rock spire, wings folded, watching the valley far below",
    "sylph_cloud_sentinel": "a heavily armoured Sylph sentinel on a mountain ledge, large shield and spear, clouds below",
    "sylph_crag_archer": "a Sylph archer kneeling on a crag, bow drawn, aiming down across a misty valley",
    "sylph_crag_hermit": "an old Sylph hermit singing to the stone, a crag rising out of the earth at his feet",
    "sylph_peak_warden": "a massive armoured Sylph warden on a mountaintop, wings like stone, holding a great hammer",
    "sylph_eyrie_sniper": "a Sylph sniper lying flat on a mountain summit, longbow drawn, three valleys spread out below",
    "sylph_thunderpeak_colossus": "*a colossal stone giant shaped like a mountain peak, lightning crackling across its craggy shoulders",
    "sylph_raise_the_crag": "a jagged mountain peak bursting up out of a flat field, rocks and dust flying",
    "sylph_avalanche": "a huge avalanche of snow and rock thundering down a mountainside onto a narrow road",
    "sylph_cloud_shrine": "a small white shrine on a cloud-wrapped summit, a figure kneeling as feathered wings form on their back",
    # Sylphs: core
    "sylph_windwall_guardian": "a Sylph guardian holding up both arms, a shimmering wall of wind in front of him deflecting arrows",
    "sylph_zephyr_mending": "a soft glowing breeze wrapping around a wounded winged Sylph, the wound closing",
    "sylph_windshear": "a razor-thin blade of visible wind slicing through the air, cutting a banner pole in two",
}

CARD = re.compile(r'\b([USA])\((?:[HNED], )?"([a-z]+)", "([a-z_]+)", "([^"]+)"(.*?)flavour: "([^"]+)"', re.S)
LEADER = re.compile(r'\bL\("([a-z_]+)", "([a-z]+)", "([^"]+)"', re.S)
KINDS = {"U": "Unit", "S": "Spell", "A": "Artifact"}


def faction_of(card_id):
    return {"humanum": "Humanum", "nereid": "Nereids", "elphin": "Elphin", "daemon": "Daemons", "sylph": "Sylphs"}[card_id.split("_")[0]]


def prompt(card_id, name, kind, flavour):
    faction = faction_of(card_id)
    subject = SUBJECTS[card_id]
    beast = subject.startswith("*")
    subject = subject.lstrip("*")
    if kind == "Spell":
        line, frame = MAGIC[faction], FRAME["Spell"]
    elif beast:
        line, frame = BEAST[faction], "Wild creature, whole body in frame."
    else:
        line, frame = PEOPLE[faction], FRAME[kind]
    text = f"{STYLE} {line} {frame} Subject: {name}: {subject}."
    if flavour:
        text += f' Mood: "{flavour}"'
    return text


def main():
    cards = []
    for path in ["expansion-cards.js", "sylphs.js"]:
        src = (ROOT / path).read_text()
        for kind, _arch, card_id, name, _mid, flavour in CARD.findall(src):
            cards.append((card_id, name, KINDS[kind], flavour))
        for card_id, _arch, name in LEADER.findall(src):
            cards.append((card_id, name, "Leader", ""))
    missing = [c[0] for c in cards if c[0] not in SUBJECTS]
    if missing:
        raise SystemExit(f"No subject for: {', '.join(missing)}")
    leaders = [c for c in cards if c[2] == "Leader"]
    rest = [c for c in cards if c[2] != "Leader"]
    order = ["Sylphs", "Humanum", "Nereids", "Elphin", "Daemons"]
    rest.sort(key=lambda c: (order.index(faction_of(c[0])),))
    out = [
        "# Art prompts, ready to paste (v0.131)",
        "",
        f"One prompt per new card: {len(cards)} in all ({len(leaders)} Sylph Leaders, then the Sylphs, then 15 new cards for each of the other factions). "
        "Same style and rules as `docs/art_prompts_v0_125.md`: read `docs/art_framing_rules.md` first, set portrait 2:3 (1024 × 1536), "
        "and save each image at its **Save as** path. Then run `python3 tools/build_art_manifest.py` so the game picks it up "
        "(it also makes the thumbnail). Until then each card shows a drawn placeholder.",
        "",
        "The Sylphs need one new folder: `assets/art/sylphs/`.",
        "",
    ]
    n = 0
    section = None
    for card_id, name, kind, flavour in leaders + rest:
        faction = faction_of(card_id)
        heading = "Sylph Leaders" if kind == "Leader" else faction
        if heading != section:
            count = sum(1 for c in (leaders if kind == "Leader" else rest) if kind == "Leader" or faction_of(c[0]) == faction)
            out += [f"## {heading} ({count})", ""]
            section = heading
        n += 1
        folder = "leaders" if kind == "Leader" else FOLDER[faction]
        out += [f"### {n}. {name} ({faction} {kind})", "", f"- [ ] Save as `assets/art/{folder}/{card_id}.png`"]
        if kind == "Leader":
            out.append(f"- [ ] Crop portrait to `assets/art/leaders/portraits/{card_id}.png` (see `docs/art_framing_rules.md`)")
        out += ["", "```text", prompt(card_id, name, kind, flavour), "```", ""]
    OUT.write_text("\n".join(out))
    print(f"Wrote {OUT.relative_to(ROOT)}: {n} prompts")


if __name__ == "__main__":
    main()
