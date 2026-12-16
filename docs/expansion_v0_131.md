# v0.131 expansion: 60 new cards and the Sylphs

## Why the Sylphs

Every faction so far owns a piece of the board:

| Faction | Terrain it owns | Main tools |
| --- | --- | --- |
| Humanum | none: it brings its own (Encampments) | Shield, Taunt, Armour, healing, Artifacts |
| Nereids | Water and Flood | Waterwalk, Flood, Push/Pull, Poison, Cloak |
| Elphin | Forest | Forestwalk, cover, Ranged, Poison, Root |
| Daemons | Flame | Ignite, Flameborn, Last Wish, sacrifice |

Two things were unused: **Mountains** (only "impassable") and **Flying**
(a keyword with almost no cards). The Sylphs, winged storm-folk of the
peaks, are built on exactly those, plus two ideas no faction had:

- **Forced movement as damage (Gust).** Nereids push and pull to *place*
  enemies. Sylphs push to *hurt*: an enemy shoved into a Unit, a Mountain or
  the board edge takes a blow. Pushing into fire, water or away from cover
  uses the other factions' terrain against them.
- **Spells that fire twice (Static).** Static Units zap the nearest enemy
  whenever you cast a Spell, so a Storm deck plays many cheap spells.
- **Making terrain that only they can use (Peaks).** Cragcall and Raise the
  Crag create Mountains: walls for everyone else, perches for Sylphs.

Their weakness: low Health on the fliers, few Taunt bodies outside Peaks,
and no healing beyond two spells.

## The Sylphs (45 cards, 4 Leaders)

| Archetype | Leader | Power | Plan |
| --- | --- | --- | --- |
| Gale | Zephyra, the Gale Queen | Galeforce: blows deal 2, not 1 | Gust Units and wind spells throw enemies into walls |
| Storm | Voltaris, Storm Herald | Conductor: Chains jump once more; Static deals 1 more | Cheap spells, each one setting off Static |
| Wings | Aeris, Wing-Marshal | Skyhost: Flying Units enter play with +1 Attack | Fast fliers and Tailwind that hit anywhere |
| Peaks | Nimbus, Keeper of the Eyrie | Eyrie: keeps a Mountain next to Nimbus; Units on Mountains heal 1 | Raise Mountains, fight from them with Perch |

Starter deck: Zephyra with Gale and Wings Units, a little Storm (30 cards).
Draft core: 10 cheap cards, as for the other factions.

## New rules (expansion-rules.js)

| Keyword | Faction | Rule |
| --- | --- | --- |
| Phalanx | Humanum | +1 Armour while next to an allied Unit with Shield or Taunt |
| Warcry (X) | Humanum | When played, your Units next to it gain +X Attack |
| Mend (X) | Humanum | Start of your turn: heal X to your Units next to it |
| Steady | Humanum | +1 Attack when it attacks on your turn without having moved |
| Tidebound | Nereids | +1 Attack on Water or Flood |
| Wellspring | Nereids | When played, Flood its tile |
| Drag | Nereids | Attacks that damage a non-adjacent enemy Pull it 1 tile closer |
| Overgrowth | Elphin | When played, its tile becomes Forest |
| Seedfall | Elphin | Last Wish: its tile and the tiles next to it become Forest |
| Verdant (X) | Elphin | Start of your turn: heal X if it is in Forest |
| Sporeburst (X) | Elphin | Last Wish: Poison (X) each enemy next to it |
| Kindle | Daemons | When played, set its tile aflame |
| Broodborn | Daemons | Last Wish: a Cinder Imp appears on its tile |
| Packfury | Daemons | +1 Attack per other allied Unit next to it |
| Soulfeed | Daemons | +1/+1 whenever another allied Unit dies |
| Flying | Sylphs | (existing) crosses and stands on Mountains; now Water costs it 1 AP |
| Gust (X) | Sylphs | Attacks that damage an enemy Push it X tiles; a blow if it can't move |
| Perch | Sylphs | On a Mountain: +1 Attack and Armour (1) |
| Tailwind | Sylphs | Start of your turn: your other Units next to it gain +1 AP |
| Static (X) | Sylphs | When you cast a Spell, deal X to the nearest enemy within 2 |
| Cragcall | Sylphs | When played, raise a Mountain on an empty tile next to it |

New Spell effects: summon, buff, gain AP, area heal, conditional damage
(on water / near a Mountain / on flame / near Forest / Poisoned), gust (push
with blows), chain lightning, and tile spells that grow Forest, Flood an area
or raise a Mountain. Mountains can't be raised on Water, Mana Wells,
Buildings or player zones, so no one can be walled out of their spawn.

One engine fix found by the rules tests: Thorns no longer hits back from a
Unit the attack has just killed (no card had Thorns before; the forecast
already assumed this).

## The 15 new cards per faction

Each set adds 3–5 cards to each of the faction's four archetypes:

- **Humanum.** Formation gets Phalanx bodies, Testudo and Militia tokens.
  Faith gets Mend healers and an area heal. Archery gets Steady shooters and
  Rain of Steel. Forge gets Warcry knights, Lance Charge and a Masterwork Blade.
- **Nereids.** Tide gets Tidebound runners, Wellspring and Spring Tide.
  Currents gets Drag Units that reel enemies into Reactive range, plus
  Whirlpool. Assassins get Ink Shade and Paralytic Sting. Leviathans get the
  Brine Serpent, the Reef Colossus and Call of the Deep.
- **Elphin.** Grove can finally make Forest (Seedcaller, Wildwood Surge,
  Seedfall, the World Tree). Venom gets Sporeburst and Toxic Bloom, which pays
  off Poison. Archery gets long-range shots. Ambush gets Strike from the
  Leaves, which hits hard next to Forest.
- **Daemons.** Flame gets Kindle and Eruption, which pays off burning tiles.
  Sacrifice gets Soulfeeder and Blood for Fire. Swarm gets Imp Swarm,
  Broodborn and Packfury. Molten gets Cinderhide (Thorns) and the Magma Titan.

The starter decks don't change; the new cards are in draft and custom decks.

## Art

Every new card and Leader shows a drawn placeholder in its faction's style
until its painting is saved. `docs/art_prompts_v0_131.md` has one prompt per
card (111) with its **Save as** path (`tools/build_art_prompts_v0_131.py`
writes it). After saving paintings, run `python3 tools/build_art_manifest.py`.

## Tests and balance

`tests/rules.html` now has 44 tests, including the new keywords: Gust and
blows, Drag, Perch, Phalanx, Steady, Tidebound, Packfury, Tailwind, Mend,
Verdant, Static, Chain, Soulfeed, Broodborn, Sporeburst, Seedfall, Flying,
Raise the Crag, and the summon, buff and AP spells.

Balance: the first Sylph build won 15% (starter) and 8% (draft) in bot games.
After +1 Health on most Units and Leaders and fixes to the weakest Peaks and
Storm cards: 42.5% starter, 37.5% draft. The other factions with their new
cards stayed in their usual range. Next pass: Gale (Zephyra) and Peaks.
