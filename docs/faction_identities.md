# Faction identities (v0.147.2)

The yardstick for every new card and every balance change. A card belongs in a faction when it uses that faction's mechanics and plays to its strengths; it should not paper over the faction's weaknesses. Keywords are listed in full in `docs/ability_matrix.md`.

Card design rules:
- A new card uses its faction's mechanics, never a generic effect any faction could print.
- A condition only adds to a fair baseline: a card with a condition is never worse than a plain card at the same cost.
- A card that makes you pay a price (self-damage, Sacrifice) costs less.
- A faction's weakness is covered only expensively, or by its Leader, never by cheap core cards.

## The five factions

| Faction | Theme | How it plays | Strengths | Weaknesses | Its keywords | Doesn't get |
| --- | --- | --- | --- | --- | --- | --- |
| Humanum | Roman-inspired kingdom: legions, priests, archers, smiths | Holds a line and grinds forward. Shield walls facing the enemy, Taunt, healing, long-range archers and siege, Artifacts and buildings | Defence (Shield, Armour, Phalanx, Aura), healing (5 heal Spells, Slayer: Heal, Mend), card draw, Artifacts (11) | Slowest faction (Move 1.9); no terrain of its own; no evasion (no Cloak, no Flying); almost no damage Spells | Shield, Phalanx, Cleave, Pierce, Steady, Warcry, Aura, Slayer: Heal, Construct, Expend | Cloak, Poison, terrain making, push and pull |
| Nereids | Sea-folk of the deep: tide priests, assassins, leviathans | Turns the board to Water and Flood and controls where enemies stand. Pushes, pulls and Reactive guards; Poison, Cloak and Stun to pick off one target | Control and displacement (push, pull, Drag, Reactive); speed and healing on water (Waterwalk, Tidemend); the most Spells (23) | The lowest Health (3.8 a Unit); weak away from water; no Armour | Waterwalk, Floodwalk, Tidebound, Tidemend, Absorb, Wellspring, Drag, Reactive, Poison, Cloak | Armour, Flame, Flying |
| Elphin | Wood elves and the living forest: archers, venom, treants | Fights from cover. Forestwalk hides Units in Forest, archers whittle the enemy down from range, Poison wins long fights, treants and Roots hold the line | Ranged attacks (11 Ranged Units), Poison, hiding in Forest, Taunt walls of treants | Fragile in open ground; little burst damage; little healing outside the forest (Verdant only in Forest) | Forestwalk, Verdant, Overgrowth, Poison, Ranged, Cloak, Thorns, Seedfall, Sporeburst | Shield, Flame, Flying |
| Daemons | Fire daemons from a burning pit: imps, pyromancers, molten brutes | Sets the board alight and fights in the fire. Ignite and Kindle spread Flame, Flameborn Units heal in it; Sacrifice Units explode when they die; Imps swarm | Area damage and Flame denial; aggression (highest Attack per Mana, 0.92); value from dying Units (Last Wish) | Almost no Ranged Units (2); no cleanse; card draw only by paying (Sacrifice); its own Flame blocks its paths too | Flameborn, Ignite, Kindle, Last Wish, Packfury, Soulfeed, Broodborn | Cloak, Shield, much healing, Flying |
| Sylphs | Winged storm-folk of the mountain peaks | Owns the sky and the peaks. Flying Units cross Mountains; Gust shoves enemies; Static and Chain lightning reward casting Spells; Perch Units fight best on a Mountain | Mobility (Flying, Tailwind, the best Move at 2.2); displacement (Gust); Spell chains (Static, Chain) | Should be fragile: light bodies that fold when caught. Few Units (29); weak on flat ground with no Mountains | Flying, Gust, Static, Chain, Perch, Tailwind, Cragcall | Shield, Poison, Flame, much Armour |

## Card pool numbers

| Faction | Units / Spells / Artifacts | Unit cost | Attack | Health | Move | Ranged Units | Health per Mana | Attack per Mana |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Humanum | 36 / 17 / 11 | 3.3 | 2.7 | 4.0 | 1.9 | 8 | 1.33 | 0.88 |
| Nereids | 39 / 23 / 0 | 3.1 | 2.6 | 3.8 | 2.1 | 11 | 1.28 | 0.90 |
| Elphin | 35 / 21 / 0 | 3.5 | 2.7 | 4.1 | 2.1 | 11 | 1.28 | 0.84 |
| Daemons | 34 / 17 / 1 | 3.3 | 2.7 | 4.3 | 2.0 | 2 | 1.38 | 0.92 |
| Sylphs | 29 / 15 / 3 | 3.3 | 2.8 | 5.0 | 2.2 | 4 | **1.70** | 0.89 |

Averages over each faction's playable cards (Units for the stats).

## Audit: cards against their faction's identity

### 1. Sylphs are tough as well as mobile (biggest problem)

Sylph Units carry 1.70 Health per Mana; every other faction sits between 1.28 and 1.38. With Flying and the best Move on top, Sylphs have no weakness, which fits their 88% win rate in the v0.147 bot run. Examples: Zephyr Sprite, Static Wisp and Cliffside Watcher are 1-Mana 1/3s with Flying; elsewhere 1-Mana Units are 1/2 or 2/1, and the only 1/3s are dedicated defenders (Shield Bearer, Rootling Guard); Spark Sentry is a 3-Mana 2/6; Peak Warden is a 4-Mana 4/7 with Flying, Taunt and Armour.

Proposed: cut most Sylph Units by 1 Health (by 2 on the toughest), to about 1.35 Health per Mana. Leave Attack alone. Re-check in bots, then with players.

### 2. Keywords outside their home faction

| Card | Faction | Keyword | Fits? | Proposal |
| --- | --- | --- | --- | --- |
| Peak Warden (4 Mana 4/7) | Sylphs | Armour, plus Flying and Taunt | No: a flying wall | Remove Armour (Perch already gives Armour on a Mountain) |
| Thunderpeak Colossus (5 Mana 5/8) | Sylphs | Armour | Partly: a mountain giant | Keep Armour only while on a Mountain (make it Perch) |
| Cyclone Elemental (5 Mana 3/7) | Sylphs | Reactive | Partly: a whirlwind | Keep, but cut Health |
| Windcaller Adept, Tempest Mage, Crag Archer, Eyrie Sniper | Sylphs | Ranged | Yes for storm casters and peak archers | Keep; the Sylph Ranged Units should stay few |
| Thunderhawk, Swooping Harrier | Sylphs | First Strike | Yes: diving raptors | Keep |
| Imp Trickster (1 Mana 2/1) | Daemons | Cloak | Weak: Cloak belongs to the sea and forest | Swap Cloak for a Last Wish or Packfury |
| Flame Warlock, Pyroclast Shaman | Daemons | Ranged 2 | Yes: fire casters, and the faction's only reach | Keep; don't add more |
| Molten Warden, Obsidian Golem, Pit Fiend, Magma Titan | Daemons | Armour | Yes: molten and stone bodies | Keep, all 5 Mana or more |
| Cinderhide Brute | Daemons | Thorns | Yes: burning hide | Keep |
| Tideguard Taunter | Nereids | Shield | Weak: Shield is Humanum's | Swap Shield for Tidemend or Reactive |
| Ink Shade (2 Mana 3/1) | Nereids | First Strike | Yes: an assassin | Keep |

### 3. Healing outside the healing factions

| Card | Faction | Fits? | Proposal |
| --- | --- | --- | --- |
| Lava Bath (2 Mana: heal 3, set the tile aflame) | Daemons | Yes: it heals Flameborn Units by burning | Keep |
| Zephyr Mending (2 Mana: heal 3, +1 AP) | Sylphs | No: covers a weakness cheaply | Cut to heal 2, or make it heal only a Unit on a Mountain |
| Cloud Shrine (3 Mana: heal 3, gains Flying) | Sylphs | Partly | Keep while Sylph Health comes down; review after |

### 4. Card draw

Every faction draws in its own way. Humanum: plain draw (War Council, Holy Light, Call to Arms). Elphin: draw with healing and Cleanse (Lifebloom, Grove Cleanse, Moonlit Veil). Nereids: draw from Water (Tide Augury), and Assassin tricks (Mist Veil, Siren Song). Daemons: draw by paying (Dark Tidings, Dark Pact, Immolate). Sylphs: draw with Flying and Mountains (Read the Winds, Updraft, Raise the Crag). No change needed.

## Open questions

- Should Sylphs drop Health as proposed, or keep their Health and lose Flying on some Units?
- Should the three keyword swaps (Imp Trickster, Tideguard Taunter, Peak Warden) go in now, or wait for player feedback?
