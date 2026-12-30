# Faction identities (v0.147.3)

The yardstick for every new card and every balance change. A card belongs in a faction when it uses that faction's mechanics and plays to its strengths; it should not paper over the faction's weaknesses. Keywords are listed in full in `docs/ability_matrix.md`.

Card design rules:
- A new card uses its faction's mechanics, never a generic effect any faction could print.
- A condition only adds to a fair baseline: a card with a condition is never worse than a plain card at the same cost.
- A card that makes you pay a price (self-damage, Sacrifice) costs less.
- A faction's weakness is covered only expensively, or by its Leader, never by cheap core cards.
- Keywords can overlap between factions when it makes sense for the card: an occasional, card-specific exception is fine. A keyword spread widely through another faction is not.
- Example of thinking in identity (from the designer): Daemon Sacrifice Units are strong for their cost, but to play one you destroy one of your Units and it enters on that Unit's tile.

## The factions

| Faction | Theme | How it plays | Strengths | Weaknesses | Its keywords | Doesn't get |
| --- | --- | --- | --- | --- | --- | --- |
| Humanum | Roman-inspired kingdom: legions, priests, archers, smiths | Holds a line and grinds forward. Shield walls facing the enemy, Taunt, healing, long-range archers and siege, Artifacts and buildings | Defence (Shield, Armour, Phalanx, Aura), healing (5 heal Spells, Slayer: Heal, Mend), card draw, Artifacts (11) | Slowest faction (Move 1.9); no terrain of its own; no evasion (no Cloak, no Flying); almost no damage Spells | Shield, Phalanx, Cleave, Pierce, Steady, Warcry, Aura, Slayer: Heal, Construct, Expend | Cloak, Poison, terrain making, push and pull |
| Nereids | Sea-folk of the deep: tide priests, assassins, leviathans | Turns the board to Water and Flood and controls where enemies stand. Pushes, pulls and Reactive guards; Poison, Cloak and Stun to pick off one target | Control and displacement (push, pull, Drag, Reactive); speed and healing on water (Waterwalk, Tidemend); the most Spells (23) | The lowest Health (3.8 a Unit); weak away from water; no Armour | Waterwalk, Floodwalk, Tidebound, Tidemend, Absorb, Wellspring, Drag, Reactive, Poison, Cloak | Armour, Flame, Flying |
| Elphin | Wood elves and the living forest: archers, venom, treants | Fights from cover. Forestwalk hides Units in Forest, archers whittle the enemy down from range, Poison wins long fights, treants and Roots hold the line | Ranged attacks (11 Ranged Units), Poison, hiding in Forest, Taunt walls of treants | Fragile in open ground; little burst damage; little healing outside the forest (Verdant only in Forest) | Forestwalk, Verdant, Overgrowth, Poison, Ranged, Cloak, Thorns, Seedfall, Sporeburst | Shield, Flame, Flying |
| Daemons | Fire daemons from a burning pit: imps, pyromancers, molten brutes | Sets the board alight and fights in the fire. Ignite and Kindle spread Flame, Flameborn Units heal in it; Sacrifice Units explode when they die; Imps swarm | Area damage and Flame denial; aggression (highest Attack per Mana, 0.92); value from dying Units (Last Wish) | Almost no Ranged Units (2); no cleanse; card draw only by paying (Sacrifice); its own Flame blocks its paths too | Flameborn, Ignite, Kindle, Last Wish, Packfury, Soulfeed, Broodborn | Cloak, Shield, much healing, Flying |
| Sylphs | Winged storm-folk of the mountain peaks | Owns the sky and the peaks. Flying Units cross Mountains; Gust blows enemies in a straight line into walls, Mountains and enemy Units, leaving Tailwinds behind; Static and Chain lightning reward casting Spells; Perch Units fight best on a Mountain | Mobility (Flying, Tailwind, the best Move at 2.2); displacement (Gust); Spell chains (Static, Chain) | Should be fragile: light bodies that fold when caught. Few Units (29); weak on flat ground with no Mountains | Flying, Gust, Static, Chain, Perch, Tailwind, Cragcall | Shield, Poison, Flame, much Armour |
| Duneborn (v0.160) | Desert-folk of an endless sea of dunes: hydras, sand wyrms, seers and sun-priests | Unmakes the board. Erode and Sand Spells turn tiles to Sand, which never burns, floods or regrows; Burrow hides Units under it, Tunnel (v0.201) brings them up out of it further on, Hydras (Heads) attack several times and grow heads when hurt, and Yusef's Sun-Glass burns enemies standing on it. Wins by burying the enemy (The Desert Reclaims at 30% Sand) | Board control that the other factions can't undo; multi-attack Hydras; bonus removal against anything on Sand; Parched shuts off enemy healing on Sand | Slow until the desert spreads (Sandbound: 1 less AP off Sand); weak on turn 1-3; few Ranged Units; Hydras must not be left wounded | Erode, Burrow, Heads, Sandbound, Mirage, Swarm, Glass | Flying, Shield, Poison, Flame, Water |
| Dwarves (v0.196–v0.198, three Leaders) | Mountain-folk smiths, builders and keepers of old scores | Hammers its Units back into shape. Plate adds to Attack under Motsognir, wears off by 2 a fight and is put back by Smiths, Refit and Armouries. Dwarven Constructs hold the line, then become Armouries. Wins by breaking all its Plate at once (Every Hammer at Once) | Hits hard and blocks while the Plate lasts; Constructs ignore Poison; Artifacts that come back; remembers who killed its Units; Dragons, the biggest bodies in the game, asleep for their first turns | Few fast Units and little reach; weak once the Plate is off and the Constructs are gone | Plate, Smith, Refit, Dwarven Construct, Reckoning, Stonewalk, Well Miner, Heirloom, Dragon, Breath, Waking | Flying, Haste, healing, Poison, Cloak |

## Card pool numbers

| Faction | Units / Spells / Artifacts | Unit cost | Attack | Health | Move | Ranged Units | Health per Mana | Attack per Mana |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Humanum | 36 / 17 / 11 | 3.3 | 2.7 | 4.0 | 1.9 | 8 | 1.33 | 0.88 |
| Nereids | 39 / 23 / 0 | 3.1 | 2.6 | 3.8 | 2.1 | 11 | 1.28 | 0.90 |
| Elphin | 35 / 21 / 0 | 3.5 | 2.7 | 4.1 | 2.1 | 11 | 1.28 | 0.84 |
| Daemons | 34 / 17 / 1 | 3.3 | 2.7 | 4.3 | 2.0 | 2 | 1.38 | 0.92 |
| Sylphs | 29 / 15 / 3 | 3.3 | 2.8 | 4.4 (was 5.0) | 2.2 | 4 | 1.36 (was 1.70) | 0.89 |

Averages over each faction's playable cards (Units for the stats).

## Audit: cards against their faction's identity

### 1. Sylphs were tough as well as mobile (fixed in v0.147.3)

Sylph Units carried 1.70 Health per Mana against 1.28 to 1.38 for every other faction, on top of Flying and the best Move: no weakness, and an 88% win rate in the v0.147 bot run. v0.147.3 cut 18 of the 29 Sylph Units by 1 Health (Gale Dancer by 2), to 1.36 Health per Mana. Attack is unchanged.

### 2. Keywords outside their home faction

Decision: overlaps stay where they make sense for the card. The table is kept as a record.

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
| Zephyr Mending (2 Mana: heal 3, +1 AP) | Sylphs | Was a cheap answer to the weakness | Done v0.147.3: targets only an allied Unit on a Mountain |
| Cloud Shrine (3 Mana: heal 3, gains Flying) | Sylphs | Partly | Keep while Sylph Health comes down; review after |

### 4. Card draw

Every faction draws in its own way. Humanum: plain draw (War Council, Holy Light, Call to Arms). Elphin: draw with healing and Cleanse (Lifebloom, Grove Cleanse, Moonlit Veil). Nereids: draw from Water (Tide Augury), and Assassin tricks (Mist Veil, Siren Song). Daemons: draw by paying (Dark Tidings, Dark Pact, Immolate). Sylphs: draw with Flying and Mountains (Read the Winds, Updraft, Raise the Crag). No change needed.

## Open questions

- Sacrifice for Daemons (see the example above): build it, with 3 or 4 new Units?

## Forward summoning (v0.150.2)

One Leader per faction can bring Units in away from the starting zone, in the faction's own way. Details are in the balance patch notes for v0.150.6.

| Faction | Who | Ability |
| --- | --- | --- |
| Humanum | Emperor Darius | Muster: play a Unit next to him for 1 of his AP, twice a turn at most; it gains Shield |
| Nereids | Ketos; Pearl Diver | Tidegate: play Units on Flood, draining it. Surfacing: Pearl Diver on Water or Flood within 2 of your Units |
| Elphin | Sylvae; Mistwalker | Moonpath: once a turn, a Unit steps from Forest to any empty Forest. Rootgate: Mistwalker on Forest within 2 of your Units |
| Daemons | Karzul; Hellgate and Sacrifice Units (v0.149) | Molten Crown: Units may be played on any empty Flame tile, putting Flame out, the fire nearest him first (v0.205: he fights with that fire, so he chooses between commanding and attacking). Hellgate: play on a tile ringed by Flame. Sacrifice: play onto one of your Units, destroying it |
| Duneborn | Tunnel (v0.201); Moult (v0.205) | Tunnel: play on Sand within 2 of one of your Units. Moult: play a Hydra onto a Hatchling, wherever it stands, for 1 less Mana (buffs and debuffs carry over) |
| Sylphs | Aeris; Second Wind | Skydrop: Flying Units next to Aeris. Second Wind: revive a Unit costing 4 or less |

## Finishers (v0.148)

One alternative win card per faction, each built from its identity and each with a setup the opponent can see and fight.

| Faction | Finisher | Setup | Payoff | Counterplay |
| --- | --- | --- | --- | --- |
| Daemons | The Burning Pact | 2 or more Elder Demons on the board, the Leader counted (3 before v0.212) | Everything on the line or inside the shape they make, and every tile next to it, burns for 3 rounds | Kill Elders before the shape is big |
| Nereids | Call of the Old God | A third of the board Water or Flood (half before v0.212) | The Old God, 20/20, hits anything on water | Drain the water; strike while it Slumbers |
| Elphin | The World Tree Awakens | A quarter of the board Forest (30% before v0.212) | The World Tree spreads Forest and Poisons all outside it | Burn or clear Forest; fight inside the woods |
| Humanum | Legion's March | 4 Shield, Taunt or Armour Units in a connected line (from v0.150.6) | The line marches 3 hexes and attacks | Break the line; block its path |
| Sylphs | Heaven's Wrath | 8 Spells in the graveyard | Chain lightning for that much damage | Rush the fragile Sylphs early |

## v0.194: every faction to 90 cards

Each faction got its own way to leave a mark as it moves, and two or three abilities that lean into what it already does.

| Faction | New cards | New abilities | What they are for |
| --- | --- | --- | --- |
| Humanum | 21 | Banner, Pike, Last Rites | Standing together, and punishing whoever walks up to the line |
| Nereids | 22 | Wake, Breaker, Drown | Bringing the sea along, and making it dangerous to stand in |
| Elphin | 28 | Trailbloom, Wildstrike, Festering, Saproot | A wood that spreads, bites from cover and finishes the Poisoned |
| Daemons | 27 | Cinderwake, Firefed, Blood Price, Rampage | Strength now for blood, fire underfoot, and chained kills |
| Sylphs | 37 | Slipstream, Dive, Thermal, Charged | Speed that turns into damage; still fragile bodies |
| Duneborn | 30 (8 + 22) | Nest, Entombed (and Sandswift, Charm, Furrow, Broodburst) | Scarabs, mirrors for Yusef, and the dead who get up once |
