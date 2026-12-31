# Ability Matrix (v0.142.0, Duneborn rows added in v0.160.0)

Built from the game's own data on 2026-12-16. Each rules text was checked against the code;
where the in-game tooltip is vague or wrong, the text here is the corrected one (Audit = Text fix).
Cards = Unit, Spell and Artifact cards that carry it (Leaders listed separately).

**48 Unit keywords, 24 Leader abilities, 6 statuses, 7 board effects, 25 spell effect types, 9 core rules.** 119 OK.

Faction identities (theme, how each plays, strengths, weaknesses, which keywords belong where) and a card audit against them: [faction_identities.md](faction_identities.md).

## Design notes from the audit

- DECIDED v0.140 - Cloak breaks when it attacks, until its next turn. Was: printed Cloak never wore off, so a Cloaked Unit can attack every turn and is never attacked back except by retaliation, Cleanse, Purge, Silence or Nullify. Options: break Cloak when it attacks (until your next turn), or use the old sheet's rule (lost when an enemy is next to it).
- Poison (14 cards, 2 Leaders): permanent until Cleansed or Purged, and only 4 Cleanse cards and 1 Purge card exist in the whole pool. Options: a duration (3 turns), or it weakens by 1 each tick.
- DECIDED v0.140 - First Strike keeps the stronger rule; tooltip fixed. Was: the code means a First Strike attacker never takes retaliation. Every attacker already deals damage first, so the tooltip describes nothing extra. Decide which you want: keep the stronger rule and fix the text, or make it only matter when both would die.
- DONE v0.141 - Spell range and Daemons: Pyre Zealot 2 -> 3 Mana, and the bot now avoids and steps out of enemy fire; Conduit added for Nereids and Elphin.
- Floodwalk vs Waterwalk: nearly the same thing. Merge, or give Floodwalk something of its own (for example +1 Move on Flood).
- New in v0.194: 21 rows (every faction to 90 cards).
- Unused names: Double Strike and Onslaught are still scored by the bot but no card has them. Remove from the bot or add cards.

## Unit keywords

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cleave | Attack | A melee attack also hits the enemies on the attacker's front-left and front-right for full damage. | Humanum | 2 |  | Lionheart Champion; Grand Paladin | 1 | OK |  |
| Drag | Attack | When it damages an enemy that isn't next to it, Pull that enemy 1 tile toward it. | Nereids | 2 |  | Undertow Siren; Maelstrom Caller | 1 | OK |  |
| First Strike | Attack | When it attacks, it never takes retaliation, even if the defender survives. | Humanum/Elphin/Nereids/Sylphs | 10 |  | Vanguard Squire; Squire of the Rose; Grand Paladin | 1 | OK | v0.140: tooltip corrected; rule kept as coded (your decision). |
| Gust | Attack | Gust (X): when it damages an enemy, Push that enemy X tiles away. An enemy with nowhere to go takes a Blow (1 damage) instead. | Sylphs | 8 |  | Zephyr Sprite; Windcaller Adept; Gale Dancer | 1,2 | OK |  |
| Ignite | Attack | When it deals combat damage, the damaged enemy's tile is set aflame. | Daemons | 10 | Karzul, the Molten King | Ember Whelp; Hellhound; Flame Warlock | 1 | OK |  |
| Packfury | Attack | +1 Attack for each other allied Unit next to it. | Daemons | 2 |  | Gibbering Imp; Hellion Packlord | 1 | OK |  |
| Perch | Attack | While on a Mountain: +1 Attack and Armour (1). | Sylphs | 6 | Nimbus, Keeper of the Eyrie | Cliffside Watcher; Cloud Sentinel; Crag Archer | 1 | OK |  |
| Pierce | Attack | Pierce (X): damage carries on in a straight line to X more hexes behind the target. | Humanum | 2 |  | Siege Ballista; Arbalest Squad | 1 | OK |  |
| Poison | Attack | Poison (X): an enemy it damages in combat (attacking or retaliating) is Poisoned: it takes X damage at the start of each of its owner's turns until Cleansed or Purged. A new Poison replaces the old one; it doesn't stack. | Nereids/Elphin | 14 | Morwen, the Drowned Blade; Nyx'a, Venomweaver | Daggerfin Stalker; Venomblade; Brineblade Rogue | 1,2 | OK | v0.140: tooltip corrected. |
| Ranged | Attack | Ranged (X): can attack enemies up to X hexes away; no line of sight needed. Spell range is not affected. | Humanum/Nereids/Elphin/Daemons/Sylphs | 34 | Seraphine, High Priestess; Marshal Corwin; Ondine, Voice of the Deep; Nyx'a, Venomweaver; Zephyra, the Gale Queen; Voltaris, Storm Herald | Longbowman; Tidecaller; Siren of Silence | 2,3 | OK | v0.143: no longer extends spell range. |
| Steady | Attack | +1 Attack when it attacks on your turn without having moved. | Humanum | 2 |  | Watchtower Archer; Arbalest Squad | 1 | OK |  |
| Tidebound | Attack | +1 Attack while on Water or Flood. | Nereids | 4 |  | Tidecaller; Reef Runner; Tidal Lancer | 1 | OK |  |
| Armour | Defence | Armour (X): every combat hit deals X less damage, from any side (minimum 1 damage from a Unit with Attack). | Humanum/Elphin/Daemons/Sylphs | 17 | Queen Aldreth, Forgemother | Royal Commander; Armoured Cataphract; Ancient Treant | 1,2 | OK |  |
| Cloak | Defence | Can't be attacked or targeted by enemy Spells. Attacking breaks Cloak until the start of its owner's next turn. Cleanse, Purge, Silence and Nullify also suppress it. Cloak from a Spell lasts the turns stated. | Nereids/Elphin/Daemons | 11 |  | Water Sprite; Eel Assassin; Abyssal Assassin | 1 | OK | v0.140: Cloak now breaks when it attacks (it used to last forever). |
| Phalanx | Defence | +1 Armour while next to an allied Unit with Shield or Taunt. | Humanum | 2 |  | Phalanx Veteran; Line Hoplite | 1 | OK |  |
| Shield | Defence | Shield (X): attacks coming from its 3 front hexes deal X less damage (minimum 1 damage from a Unit with Attack). Facing matters. | Humanum/Nereids | 15 | Emperor Darius | Legionnaire; Shield Bearer; Armoured Cataphract | 1 | OK | v0.140: tooltip corrected. |
| Thorns | Defence | Thorns (X): when it survives an attack, it deals X damage to the attacker. | Elphin/Daemons | 2 |  | Bramble Hulk; Cinderhide Brute | 1 | OK | v0.140: tooltip added. |
| Reactive | Control | Once per enemy Unit per enemy turn, it attacks an enemy that moves into its attack range. | Nereids/Sylphs | 5 |  | Reactive Sentinel; Whirlpool Adept; Current Warden | 1 | OK |  |
| Taunt | Control | Taunt (X): an enemy within X hexes of this Unit may only attack a Taunt Unit. | Humanum/Nereids/Elphin/Daemons/Sylphs | 28 | Oakheart the Elder | Shield Bearer; Tideguard Taunter; Briar Warden | 1 | OK | v0.140: tooltip corrected. |
| Floodwalk | Movement | On or entering Flood, Water and Flood moves cost 1 AP. | Nereids | 5 |  | Floodblade Duelist; Brine Skimmer; Floodtide Runner | 1 | OK | Overlaps heavily with Waterwalk; worth merging or differentiating. |
| Flying | Movement | Can cross and stand on Mountains. Water costs it 1 AP. | Sylphs | 21 | Zephyra, the Gale Queen; Aeris, Wing-Marshal; Nimbus, Keeper of the Eyrie | Zephyr Sprite; Gale Lancer; Hurricane Djinn | 1 | OK |  |
| Forestwalk | Movement | While on Forest it is hidden: only adjacent enemies can attack it or target it with Spells (Cleanse and Purge reach it from anywhere). Leaders don't get this. Silence or Nullify removes it. | Elphin | 17 | Faelan Thornpiercer; Sylvae, Moonshadow | Thorn Scout; Sylvan Archer; Briar Warden | 1 | OK | v0.143: adjacent enemies can also target it with Spells. |
| Waterwalk | Movement | Water and Flood cost 1 AP to enter instead of 2. | Nereids | 21 | Ketos, Leviathan-Keeper | Wavewalker; Water Wraith; Reef Scout | 1 | OK |  |
| Aura: Shield | Support | Aura (X): allied Units within X hexes gain Shield (1). | Humanum | 1 |  | Royal Commander | 1 | OK |  |
| Mend | Support | Mend (X): at the start of your turn, heal X to each of your Units next to it. | Humanum/Elphin | 3 |  | Dawn Cleric; Saint of the Last Vigil; Grove Healer | 1,2 | OK |  |
| Slayer: Heal | Support | Slayer (X): when it kills an enemy, it heals X. | Humanum | 5 |  | Paladin; Temple Acolyte; Sister of Mercy | 1,2 | OK |  |
| Soulfeed | Support | Whenever another allied Unit dies, it gains +1 Attack and +1 Health. | Daemons | 1 |  | Soulfeeder | 1 | OK |  |
| Tailwind | Support | At the start of your turn, your other Units next to it gain +1 AP. | Sylphs | 5 |  | Gale Dancer; Wind Runner; Windborne Herald | 1 | OK |  |
| Tidemend | Support | Tidemend (X): at the start of your turn, if it is on Water or Flood, heal X. | Nereids | 7 |  | Coral Warden; Leviathan of the Deep; Shellback Turtle | 1,2 | OK |  |
| Verdant | Support | Verdant (X): at the start of your turn, if it is in Forest, heal X. | Elphin | 4 |  | Canopy Runner; Briar Warden; Bramble Hulk | 2 | OK |  |
| Absorb | Terrain | Absorb (X): an action, usable while on Water or Flood: deal X damage to an enemy in range. Standing on Flood uses up the Flood. | Nereids | 1 |  | Water Wraith | 3 | OK |  |
| Flameborn | Terrain | Flame heals it 1 at the start of your turn instead of dealing 2 damage. | Daemons | 13 | Azhkar, the Ember Tyrant; Malgrith, the Pyre Priest; Vex, Mother of Imps; Karzul, the Molten King | Ashborn Thrall; Brimstone Brute; Molten Warden | 1 | OK |  |
| Construct | On play | Expend: build a permanent Building on its tile (the card says which). | Humanum | 3 |  | War Engineer; Field Engineer; Siege Sapper | 1 | OK | Always paired with Expend. |
| Cragcall | On play | When played, raise a Mountain on an empty tile next to it. | Sylphs | 2 |  | Crag Hermit; Thunderpeak Colossus | 1 | OK |  |
| Kindle | On play | When played, its tile is set aflame. | Daemons | 2 |  | Fire Dancer; Magma Titan | 1 | OK |  |
| Overgrowth | On play | When played, its tile becomes Forest. | Elphin | 2 |  | Seedcaller Druid; Heart of the World Tree | 1 | OK |  |
| Warcry | On play | When played, your Units next to it gain +X Attack. | Humanum | 2 |  | Iron Centurion; Knight-Commander | 1 | OK |  |
| Wellspring | On play | When played, its tile becomes Flood. | Nereids | 1 |  | Flood Priestess | 1 | OK |  |
| Expend | Action | An action that needs all its AP unspent, and uses all of it. | Humanum | 3 |  | War Engineer; Field Engineer; Siege Sapper | 1 | OK |  |
| Broodborn | Last Wish | When it dies, a Cinder Imp appears on its tile. | Daemons | 1 |  | Brood Warden | 1 | OK |  |
| Last Wish: Blast | Last Wish | Last Wish (X): when it dies, deal X damage to each enemy next to it. | Daemons | 8 |  | Cinder Imp; Infernal Martyr; Bloodbound Cultist | 1,2,3 | OK |  |
| Last Wish: Flood | Last Wish | When it dies, its tile becomes Flood. | Nereids | 2 |  | Water Sprite; Drowned Sentry | 1 | OK |  |
| Last Wish: Ignite | Last Wish | When it dies, its tile is set aflame. | Daemons | 2 |  | Cinder Imp; Pyre Cultist | 1 | OK |  |
| Last Wish: Inferno | Last Wish | When it dies, its tile and every tile next to it are set aflame. | Daemons | 3 |  | Pyre Zealot; Infernal Martyr; Martyr of Ash | 1 | OK |  |
| Seedfall | Last Wish | When it dies, its tile and each tile next to it become Forest. | Elphin | 1 |  | Ironroot Sentinel | 1 | OK |  |
| Sporeburst | Last Wish | Last Wish (X): when it dies, Poison (X) each enemy next to it. | Elphin | 1 |  | Sporemother | 2 | OK |  |
| Conduit | Spell | Conduit (X): Spells cast from this Unit reach X hexes further, on top of their normal or printed range. | Nereids/Elphin/Sylphs | 3 |  | Undertow Adept; Starbloom Mystic; Tempest Mage | 1 | OK | v0.141: new (the old sheet's Magical Conduit); v0.142: on Tempest Mage. |
| Static | Spell | Static (X): whenever you cast a Spell, deal X damage to the nearest enemy within 2 of it. | Sylphs | 7 |  | Static Wisp; Stormcrow; Storm Acolyte | 1,2 | OK |  |
| Erode | Terrain | At the end of your turn, one tile next to this Unit turns to Sand. It picks an enemy's tile first, then Water/Flood, Forest or a burning tile. Not zones. A Mountain cracks on the first Erode and turns to Sand on the second. | Duneborn | 8 |  | Dune Skitter; Salt Witch; Burrowing Wyrm | 1 | New | v0.160. The Duneborn engine: it slowly unmakes the board. |
| Burrow | Movement | On Sand it is hidden: only adjacent enemies can attack it or target it with Spells (Cleanse and Purge reach it anywhere). Its first attack from Sand surfaces it: +1 Attack on that strike, and it can be seen until its next turn. Not on Glass. | Duneborn | 3 |  | Sand Wurmling; Burrowing Wyrm; Scarab Amulet | 1 | New | v0.160. Forestwalk's desert twin, with an ambush bonus and a price (it surfaces). |
| Tunnel | Movement | It can be played on any empty Sand within 2 of one of your Units. Once each turn, while Burrowed, it can go under the Sand to any empty Sand within 3 for 1 AP, past anything in between. | Duneborn | 9 |  | Every Unit with Burrow; Scarab Amulet gives it | 1 | New | v0.201 |
| Heads | Attack | Heads (X): attacks up to X times a turn, and the extra attacks cost no AP (v0.193). Whenever it takes damage and survives, it grows a Head, up to 3. | Duneborn | 4 | Sehkara, Mother of Hydras | Hydra Hatchling; Twin-Headed Hydra; Three-Headed Hydra; Hydra Broodmother | 1-3 | New | v0.160. Hydras get worse to leave wounded: kill them in one go. |
| Sandbound | Drawback | Off Sand and outside your player zone, this Unit starts your turn with 1 less AP (never below 1). | Duneborn | 21 |  | Most Duneborn Units | 1 | New | v0.160. The faction's weakness: slow until the desert spreads. Dust Devil doesn't have it. |
| Mirage | Defence | The first damage it would take each turn is ignored. Mirage Veil gives a one-time version until your next turn. | Duneborn | 1 |  | Mirage Dancer; Mirage Veil | 1 | New | v0.160. The attack forecast accounts for it. |
| Swarm | Summon | When played, a Scarab (1/1, Sandbound) joins it on an empty tile next to it, or two if it is played on Sand. | Duneborn | 1 |  | Scarab Swarm | 1 | New | v0.160 |
| Moult | Summon | You can play a Unit with Heads onto it for 1 less Mana (at least 1). The Unit keeps everything on it: buffs, grown Heads, Artifacts, debuffs (Poison, Stun, Root, Fused, lost Attack) and the AP it has left. It enters at full Health and arrives like any Unit you play: it can move, but not attack until your next turn (v0.213; before, it attacked at once). Not a death. | Duneborn | 1 |  | Hydra Hatchling | 1 | New | v0.205 |
| Evolves | Attack | Each Head it grows past the ones on its card brings an ability, in the order shown on the Unit. A Head it takes over from a Hydra Hatchling counts. | Duneborn | 3 |  | Venomcoil Hydra (Poison (1), then Burrow and Tunnel); Harvest Hydra (Armour (1)); Changing Hydra (the player chooses two of Cleave, Pierce (1), Poison (1), Armour (1), Burrow and Tunnel) | 1 | New | v0.213; two of each in Sehkara's deck. Toned down from the trial of 30 Dec (71%) |
| Clutch | Summon | When played, a Hydra Hatchling hatches on an empty tile next to it. | Duneborn | 1 |  | Hydra Broodmother | 1 | New | v0.160 |
| Glassmaker | Terrain | When played, the Sand tile within 3 with the weakest enemy on it turns to Glass until your next turn. | Duneborn | 1 |  | Glasswright | 1 | New | v0.160 |
| Watered | Drawback removal | Ignores Sandbound. | Duneborn | 1 |  | Last Waterskin | 1 | New | v0.160 |
| Sand-Mend | Healing | At the start of your turn, if it stands on Sand, heal (1) the most wounded Duneborn ally next to it. | Duneborn | 1 |  | Scarab Priest | 1 | New | v0.161 |
| Reburrow | Stealth | When its attack destroys a Unit, it sinks back under the Sand at once (it can be hidden again). | Duneborn | 1 |  | Sandstalker | 1 | New | v0.161 |
| Hydra Hunter | Attack | +1 Attack while an allied Unit with Heads is next to it. | Duneborn | 1 |  | Hydra Hunter | 1 | New | v0.161 |
| Lance | Attack | Attacking from Sand, it ignores the target's Armour (its own Armour still counts on retaliation). | Duneborn | 1 |  | Dune Lancer | 1 | New | v0.161 |
| Sunstrike | Attack | Its attacks deal 1 more damage to enemies standing on Sand. | Duneborn | 1 |  | Sunpriest | 1 | New | v0.161 |
| Twin | Summon | When played, a Heat Shade (1/1, Mirage, Sandbound) appears on an empty tile next to it. | Duneborn | 1 |  | Mirage Twins | 1 | New | v0.161 |
| Windworn | Defence | On Sand, it takes 1 less damage from everything. | Duneborn | 1 |  | Wind-Carved Sentinel | 1 | New | v0.161 |
| Quicksand | Control | An enemy that starts its turn on Sand next to it is Rooted (1). | Duneborn | 1 |  | Quicksand Lurker | 1 | New | v0.161 |
| Glass Gaze | Terrain | When played, the Sand under each enemy next to it turns to Glass until your next turn. | Duneborn | 1 |  | Glass Golem | 1 | New | v0.161 |
| Deathsand | Terrain | When it dies, its tile and each tile next to it become Sand. | Duneborn | 1 |  | Tomb Keeper | 1 | New | v0.161 |
| Tyrant | Attack | Whenever it grows a Head, it deals 1 damage to each enemy next to it. | Duneborn | 1 |  | Hydra Tyrant | 1 | New | v0.161 |
| Upheaval | Terrain | When played, its tile and each tile next to it become Sand. | Duneborn | 1 |  | Elder Sand Wyrm | 1 | New | v0.161 |
| Sandswift | Movement | If it starts your turn on Sand, it has 1 more AP that turn. | Duneborn | 2 |  | Sidewinder; Stampeding Hydra; Fanged Bridle (Artifact) | 1 | New | v0.193. The other side of Sandbound |
| Banner | Support | Your Units next to it have +1 Attack (once, however many Banners are next to them). | Humanum | 3 |  | Banner Bearer; Longbow Captain; Captain's Colours | 1 | New | v0.194 |
| Pike | Control | Pike (X): an enemy that moves next to it takes X damage. | Humanum | 5 |  | Pike Recruit; Pike Sergeant; Halberd Guard | 1 | New | v0.194 |
| Last Rites | Support | Last Rites (X): when another of your Units dies within 2 of it, heal your Leader X. | Humanum | 1 |  | Gravewatch Chaplain | 1 | New | v0.194 |
| Breaker | Movement | While it stands on Water or Flood, an enemy its attack damages is Pushed 1 tile away. | Nereids | 3 |  | Breakwater Guard; Surf Breaker; Coral Trident | 1 | New | v0.194 |
| Wake | Terrain | When it moves, the tile it left becomes Flood (not Mountains or Sand). | Nereids | 4 |  | Foam Runner; Wake Dancer; Manta Glider | 1 | New | v0.194 |
| Drown | Terrain | Drown (X): at the end of your turn, each enemy next to it standing on Water or Flood takes X damage. | Nereids | 2 |  | Gulper Eel; Drowned Matriarch | 1,2 | New | v0.194 |
| Wildstrike | Terrain | +1 Attack while in Forest. | Elphin | 3 |  | Thicket Stalker; Owlfeather Hunter; Blackbough Panther | 1 | New | v0.194 |
| Trailbloom | Terrain | When it moves, the tile it left becomes Forest (not Water, Flood, Mountains or Sand). | Elphin | 3 |  | Mossfoot Sprite; Trailwarden; Greenway Stag | 1 | New | v0.194 |
| Festering | Combat | Its attacks deal 1 more damage to Poisoned enemies. | Elphin | 3 |  | Rotfang Viper; Plaguebow Ranger; Carrion Mantis | 1 | New | v0.194 |
| Saproot | Death | When it dies, a Sapling (1/2, Taunt) grows on its tile. | Elphin | 3 |  | Acorn Guard; Hollow Oak; Rootmother | 1 | New | v0.194 |
| Cinderwake | Flame | When it moves, the tile it left is set aflame. | Daemons | 3 |  | Soot Runner; Blazetrail Hound; Ember Collar | 1 | New | v0.194 |
| Blood Price | Daemons | Blood Price (X): when played, your Leader takes X damage. | Daemons | 3 |  | Oathburned Thug; Pactbound Ravager; Debt Collector | 1,2,3 | New | v0.194 |
| Rampage | Combat | When its attack destroys a Unit, it gains 1 AP and can attack again (once a turn). | Daemons | 4 |  | Carnage Imp; Gorehorn Berserker; Abattoir Lord | 1 | New | v0.194 |
| Firefed | Flame | +1 Attack while on Flame. | Daemons | 3 |  | Furnace Whelp; Kiln Guardian; Forge Tyrant | 1 | New | v0.194 |
| Slipstream | Movement | When it moves, it leaves a Tailwind on the tile it left: each of your Units can move onto it once a turn for 0 AP. | Sylphs | 5 |  | Breezeling; Slipstream Racer; Whirlwind Dervish | 1 | New | v0.194 |
| Dive | Combat | On your turn, +1 Attack while it is 2 or more hexes from where it began the turn. | Sylphs | 5 |  | Fledgling Diver; Kestrel Lancer; Peregrine Captain | 1 | New | v0.194 |
| Thermal | Movement | If it starts your turn on or next to a Mountain, it has 1 more AP that turn. | Sylphs | 5 |  | Ridge Glider; Rockhopper; High Pass Goatherd | 1 | New | v0.194 |
| Charged | Storm | Whenever you cast a Spell, +1 Attack until the end of the turn. | Sylphs | 4 |  | Spark Apprentice; Livewire Duelist; Thunder Drummer | 1 | New | v0.194 |
| Nest | Duneborn | At the start of your turn, if it stands on Sand and you have fewer than 2 Scarabs, a Scarab (1/1) crawls out next to it. | Duneborn | 2 |  | Scarab Nest; Scarab Queen | 1 | New | v0.194 |
| Entombed | Duneborn | The first time it dies on Sand, it rises there at the start of your next turn with half its Health (rounded up). | Duneborn | 4 |  | Linen-Wrapped Dead; Tomb Legionary; The Buried King | 1 | New | v0.194 |
| Retinue | Support | When played, the Units the card names join it on empty tiles next to it. | Daemons/Humanum | 3 |  | Recruiting Officer; Imp Wrangler; Brood Tyrant | 1 | New | v0.194 |
| Charm | Aura | At the start of your turn, each allied Unit with Heads next to it has 1 more AP that turn (once, however many Charmers). | Duneborn | 1 |  | Hydra Charmer | 1 | New | v0.193 |
| Furrow | Terrain | When it moves, the tile it left turns to Sand (not in a player zone). | Duneborn | 1 |  | Furrow Wyrm | 1 | New | v0.193 |
| Broodburst | Last Wish | When it dies, 2 Hydra Hatchlings hatch: one on its tile, one next to it. | Duneborn | 1 |  | Egg-Laden Hydra | 1 | New | v0.193 |
| Sun-Disc | Aura | Allied Units next to it standing on Sand have +1 Attack. | Duneborn | 1 |  | Sun-Disc Standard (Artifact) | 1 | New | v0.161 |
| Plate | Defence | Plate (X): each hit on it in combat does X less damage (like Armour, at most half a hit is blocked). After every fight, attacking or attacked, it loses 2 Plate; at 0 the Plate is broken. A Unit can hold 6 at most. | Dwarves | 9 | Motsognir, Forged Glory | Tunnel Scout; Gate Warden; Hammer Thane | 1, 2, 3 | New | v0.196 |
| Dwarven Construct | Type | Built, not born. Poison does nothing to it, and Motsognir can turn it into a Dwarven Armoury. | Dwarves | 6 |  | Cog-Hound; Iron Ram; Bolt Thrower | 1 | New | v0.196 |
| Smith | Support | Smith (X): at the start of your turn, the Unit next to it with the least Plate gains Plate (X). | Dwarves | 2 |  | Bellows Apprentice; Anvil Smith | 1, 2 | New | v0.196 |
| Refit | Support | Refit (X): when played, it and each of your Units within 2 gain Plate (X). | Dwarves | 1 |  | Forge Priest | 2 | New | v0.196 |
| Reckoning | Attack | +1 Attack against an enemy that has destroyed one of your Units. | Dwarves | 3 |  | Hold Reckoner; Oathsworn Widow; The Iron Ancestor | 1 | New | v0.196 |
| Stonewalk | Movement | It can walk onto Mountains, for 1 AP. | Dwarves | 2 |  | Tunnel Scout; Tunnel Fighter | 1 | New | v0.196 |
| Well Miner | Mana | If it stands on a Mana Well at the start of your turn, you gain 1 more Mana. | Dwarves | 1 |  | Well Miner | 1 | New | v0.196 |
| Heirloom | Artifact | When the Unit carrying it dies, the Artifact returns to your hand. | Dwarves | 2 |  | Grandmother's Axe; The Ninth King's Coat | 1 | New | v0.196 |
| Armoury | Aura | When it is raised and at the start of your turn, each of your Units within 2 is re-plated to 3 more than its own Plate. Two Armouries don't add up. | Dwarves | 0 |  | Dwarven Armoury | 3 | New | v0.196 |

## Leader abilities

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spellveil | Leader | Can't be targeted by enemy Spells; can still be attacked. Silence and Nullify get through. | Nereids | 0 | Thalassa, Tide-Sovereign |  | 1 | OK |  |
| Tide-Sovereign | Leader | At the start of your turn, if this Leader is on Water or Flood, heal 2. | Nereids | 0 | Thalassa, Tide-Sovereign |  | 1 | OK |  |
| Call the Tide | Leader | Expend: Flood a non-Mountain tile within range 2. | Nereids | 0 | Thalassa, Tide-Sovereign |  | 2 | OK |  |
| Brimstone Throne | Leader | At the start of your turn, set a tile within 2 of this Leader aflame, preferring one with an enemy on it. | Daemons | 0 | Azhkar, the Ember Tyrant |  | 1 | OK |  |
| Benediction | Leader | At the start of your turn, heal X to your two most damaged Units. | Humanum | 0 | Seraphine, High Priestess |  | 2 | OK |  |
| Volley Command | Leader | Your Ranged (2) Units that cost 3 or less enter play with Ranged (3). | Humanum | 0 | Marshal Corwin |  | 1 | OK |  |
| Forgemother | Leader | Your Artifacts cost X less (minimum 1) and draw you a card when played, and the first Artifact on each Unit also gives +1 Attack and +1 Health. Your Units' Expend abilities need 1 less AP. | Humanum | 0 | Queen Aldreth, Forgemother |  | 2 | OK |  |
| Undertow | Leader | An enemy your Spells or Units Push or Pull takes 2 damage, and a Unit has 1 less AP on its next turn (at least 1). | Nereids | 0 | Ondine, Voice of the Deep |  | 1 | OK | v0.209 |
| Duelist | Leader | A Unit her attacks damage loses 1 AP (at once on its own turn, once a turn; on its next turn if it is hers). Her Shield covers only the side she faces. Her Reactive turns her to face the Unit she strikes. Her Poison lasts 3 turns. She also has Reactive, First Strike, Poison (1) and Shield (1). | Nereids | 0 | Ondine, Voice of the Deep |  | 1 | New | v0.212 |
| Executioner | Leader | Your Units deal +1 combat damage to Stunned or Rooted enemies. | Nereids | 0 | Morwen, the Drowned Blade |  | 1 | OK |  |
| Deepcall | Leader | At the start of your turn, Flood a tile within 2 of this Leader; your Tidemend Units heal 1 more. | Nereids | 0 | Ketos, Leviathan-Keeper |  | 1 | OK |  |
| Venomweaver | Leader | Poison your side applies deals 1 more damage each turn. | Elphin | 0 | Nyx'a, Venomweaver |  | 1 | OK |  |
| Grovewarden | Leader | Your Units with Taunt, and your Units in Forest, gain Armour (1). Your Units with Taunt have +1 Attack. | Elphin | 0 | Oakheart the Elder |  | 1 | OK |  |
| Ambush | Leader | Your Units with Forestwalk enter play with +1 Health. On your turn, your Units with Forestwalk, and your Units in Forest, have +1 Attack. | Elphin | 0 | Sylvae, Moonshadow |  | 1 | OK |  |
| Pyre Rite | Leader | Whenever one of your Units dies, deal 2 damage to an enemy next to it and set its tile aflame. | Daemons | 0 | Malgrith, the Pyre Priest |  | 1 | OK | v0.203 (was 1 damage) |
| Broodmother | Leader | At the start of every third turn, a Cinder Imp appears next to this Leader, if you have none. | Daemons | 0 | Vex, Mother of Imps |  | 1 | OK |  |
| Imperial Guard | Leader | Your Units with Shield or Taunt enter play with +1 Attack and +1 Health. | Humanum | 0 | Emperor Darius |  | 1 | OK | v0.203 (was +1 Health) |
| Tide Surge | Leader | Your Units with Waterwalk or Floodwalk enter play with +1 Attack and +1 Health. | Nereids | 0 | Thalassa, Tide-Sovereign |  | 1 | OK | v0.203 (was +1 Attack) |
| Pyre Legion | Leader | Your Units with Ignite enter play with +1 Health. | Daemons | 0 | Azhkar, the Ember Tyrant |  | 1 | OK |  |
| Molten Crown | Leader | Your Units can be played on any empty Flame tile (not one Karzul lit by moving this turn). That puts out 1 Flame tile (1-3 Mana), 2 (4-6) or 3 (7+): the one it enters, then the fire nearest him. Your Flameborn Units light the tile they are played on, and have +1 Attack on Flame. | Daemons | 0 | Karzul, the Molten King |  | 1 | OK | v0.205 (the fire nearest him goes first) |
| Lava Stride | Leader | When he moves outside a player zone, the tile he left and the tile he reaches catch fire (not Water, Mountains or Sand). Units can't be played on that fire until your next turn. | Daemons | 0 | Karzul, the Molten King |  | 1 | New | v0.205, for Stoke |
| King's Heat | Leader | +1 Attack for each burning tile next to him (up to 6). Your Units standing on a burning tile have +1 Attack. | Daemons | 0 | Karzul, the Molten King |  | 1 | OK | v0.205; his Units since v0.212 |
| Molten Blade | Leader | Every hit he lands goes through Armour, Shield and Plate, when he attacks and when he strikes back, and Melts what it damages. | Daemons | 0 | Karzul, the Molten King |  | 1 | OK | v0.205; Melts since v0.212 |
| Melted | Status | It has lost its Armour, Shield and Plate, and can't gain any until it is Cleansed. | Daemons | 1 | Karzul, the Molten King | Meltdown | 1 | New | v0.212 |
| Meltbite | Flame | What its attacks damage is Melted. | Daemons | 1 |  | Slag Spitter | 1 | New | v0.212 |
| Molten Shield | Leader | Shield (1) toward each burning tile next to him, against attacks from that side at any range. | Daemons | 0 | Karzul, the Molten King |  | 1 | New | v0.205 |
| Galeforce | Leader | An enemy pushed by your Gust or gust Spells with nowhere to go takes 2 damage instead of 1. | Sylphs | 0 | Zephyra, the Gale Queen |  | 1 | OK |  |
| Conductor | Leader | Your Chain spells jump one extra time, and your Static Units deal 1 more damage. | Sylphs | 0 | Voltaris, Storm Herald |  | 1 | OK |  |
| Skyhost | Leader | Your Flying Units enter play with +1 Attack. | Sylphs | 0 | Aeris, Wing-Marshal |  | 1 | OK |  |
| Eyrie | Leader | At the start of your turn, if no Mountain is next to this Leader, raise one on an empty tile next to it. Then your Units on a Mountain heal 1. | Sylphs | 0 | Nimbus, Keeper of the Eyrie |  | 1 | OK |  |
| Treetop Watch | Leader | Your Units with Ranged enter play with +1 Health. | Elphin | 0 | Faelan Thornpiercer |  | 1 | OK | v0.141: new; Faelan had no Leader ability. |
| Brood | Leader | At the start of your turn, if Sehkara stands on Sand and you have fewer than 2 Hydra Hatchlings, one hatches on an empty tile next to her. | Duneborn | 0 | Sehkara, Mother of Hydras |  | 1 | New | v0.160. She wants Sand early: Desertify and Erode feed it. |
| Sun-Glass | Leader | Once each turn, for no AP: Fuse an enemy within 3 of Yusef, or hide a Glass Trap on an empty tile within 3 (it turns to Sand) or on any empty Sand (v0.202; any enemy on Sand in v0.200, automatic before). | Duneborn | 0 | Yusef, Sand Seer |  | 1 | New | v0.160 |
| Forge-Aura | Leader | Your Units enter play and start your turns with at least Plate (2). | Dwarves | 0 | Motsognir, Forged Glory |  | 1 | New | v0.196 |
| Forged Glory | Leader | Your Units add their Plate to their Attack, +3 at most (a Unit with 0 Attack stays at 0). Plate above 3 still blocks. | Dwarves | 0 | Motsognir, Forged Glory |  | 1 | New | v0.196 |
| Unburdened | Leader | When a Unit's Plate breaks, it gains 1 AP: at once on your turn, or at the start of your next turn. | Dwarves | 0 | Motsognir, Forged Glory |  | 1 | New | v0.196 |
| Raise the Armoury | Leader | Once a turn, for 1 AP: sacrifice one of your Dwarven Constructs. A Dwarven Armoury (0/6) rises on its tile. | Dwarves | 0 | Motsognir, Forged Glory |  | 1 | New | v0.196 |
| Bequest (X) | Death | When it dies, your Unit nearest to it gains +X Attack and +X Health. | Dwarves | 3 |  | Old Campaigner; Shield-Sister of the Long Table; Debt-Bearer | 1 | New | v0.197 |
| Slumber (X) | Status | Asleep for its first X turns: can't move or attack. Counts down at the start of its owner's turn. | Dwarves, Titans | 4 |  | Cellar Drake; The Bellmouth | 1, 2, 3 | OK | Shown on the board since v0.198 |
| Dragon | Type | May also be played on an empty Mountain next to your Unit; walks on Mountains, not on Watchtowers. Asleep it doesn't strike back; given Plate, or when another of your Units dies within 2, it wakes a turn sooner (each once a turn). Can't wear Skidbladnir. | Dwarves | 4 |  | Cellar Drake; The One We Dug Around | 1 | New | v0.198 |
| Breath (X) | Combat | 1 AP, instead of attacking: X damage to each enemy on the 3 tiles in front of it, no strike back. Not on the turn it was played. | Dwarves | 2 |  | The Bellmouth; The One We Dug Around | 3, 4 | New | v0.198 |
| Waking (X) | Trigger | When it wakes: X damage to each enemy next to it. | Dwarves | 1 |  | Sleeper Under the Ninth Stair | 3 | New | v0.198 |
| Vigil | Card draw | At the start of your turn, draw 1 if one of your Dragons sleeps next to it. | Dwarves | 1 |  | Keeper of the Long Sleep | 1 | New | v0.198 |
| Debt | Death | When it dies, your sleeping Dragons within 2 wake. | Dwarves | 1 |  | Debt-Bearer | 1 | New | v0.198 |
| Double Strike | Combat | Each attack hits twice. The enemy strikes back once, after the second hit. | Dwarves | 0 | Skidbladnir (his wearer) |  | 1 | New | v0.197 |
| Mountain Hold | Leader | Your Units (and she) can walk onto Mountains for 1 AP; your Units have +1/+1 while on one. | Dwarves | 0 | Magda |  | 1 | New | v0.197, v0.203 (was +2/+2) |
| Raise / Sunder (Terraform / Level before v0.216) | Leader | Once a turn, 1 AP, within 3 of her or of a Stone Spire her side holds: raise a Stone Spire (Mountain, anyone climbs for 1 AP, +2 Range; +3 before v0.203), or flatten a tile for 1 damage to each enemy on it or next to it (3 before v0.203). | Dwarves | 0 | Magda |  | 1 | New | v0.197 |
| Shift | Leader | Shares the once a turn, 1 AP and reach of Raise / Sunder: a Mountain or Stone Spire slides one tile onto open ground, with her own piece on it. | Dwarves | 0 | Magda |  | 1 | New | v0.217 |
| Hero's Blessing | Leader | Free, once a turn: a Unit wears him and they are one piece, with +2/+2, +2 Plate, Haste, Stonewalk, Double Strike, Cleave. He takes half its damage, rounded down. | Dwarves | 0 | Skidbladnir |  | 1 | New | v0.197 |
| Living Legend | Leader | A Legend Token when his wearer dies and for each enemy Unit it destroys; 17 win the game. | Dwarves | 0 | Skidbladnir |  | 1 | New | v0.197, v0.203 (was 15) |

## Statuses

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Stun | Status | Can't move, attack or use actions. Lasts the turns stated. |  | 6 |  | Siren Song; Drowning Grip; Maelstrom |  | OK | Applied by 6 Spells |
| Root | Status | Can't move; can still attack. Lasts the turns stated. |  | 6 |  | Pinning Shot; Binding Roots; Thicket Grasp |  | OK | Applied by 6 Spells |
| Silence | Status | Loses its keywords and abilities (including Cloak, Forestwalk and Spellveil) for the turns stated. |  | 1 |  | Null Edict |  | OK | Applied by 1 Spell |
| Nullify | Status | Silenced, and loses and can't receive buffs or other outside effects. |  | 1 |  | Void Current |  | OK | Applied by 1 Spell |
| Poison | Status | Takes X damage at the start of each of its owner's turns until Cleansed or Purged. |  | 5 |  | Thorn Volley; Deep Sting; Envenom |  | OK | Applied by 5 Spells |
| Cloak | Status | From a Spell: can't be attacked or targeted by enemy Spells for the turns stated. |  | 2 |  | Moonlit Veil; Mist Veil |  | OK | Applied by 2 Spells |

## Board effects

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Flood | Board | A tile turned to Flood counts as Water but has no movement penalty. Puts out Flame. |  |  |  |  |  | OK |  |
| Flame | Board | A tile aflame: at the start of your turn your Units on it take 2 damage (Flameborn heal 1 instead). Never hurts the side that lit it. Burns out after 2 rounds; Flood puts it out. |  |  |  |  |  | OK |  |
| Push | Board | Move the target X tiles away from the source; if blocked, a fixed clockwise fallback is used. |  |  |  |  |  | OK |  |
| Pull | Board | Move the target X tiles toward the source; if blocked, a fixed clockwise fallback is used. |  |  |  |  |  | OK |  |
| Blow | Board | An enemy Pushed with nowhere to go (Unit, Mountain or board edge) takes 1 damage instead. |  |  |  |  |  | OK |  |
| Chain | Board | Lightning that, after its target, jumps to the nearest other enemy within 2 of the last one hit. |  |  |  |  |  | OK |  |
| Purge | Board | Removes buffs, negative statuses and Cloak. |  |  |  |  |  | OK |  |
| Sand | Terrain | A destroyed tile: costs 1 AP to enter. It never burns, never floods, and never becomes Forest or a Mountain again (Spells, Kindle, Overgrowth, Cragcall and Wellspring all fail on it). Parched: a Unit on Sand can't be healed unless it is Duneborn. | Duneborn |  |  | Desertify; Shifting Dunes; Erode |  | New | v0.160. Only Duneborn make it, and nothing unmakes it. |
| Glass | Terrain | Sand fused by the sun until its maker's next turn. A Unit on Glass takes 1 damage at the start of its turn and can't Burrow. | Duneborn |  | Yusef, Sand Seer | Glasswright |  | New | v0.160 |
| Cracked Mountain | Terrain | A Mountain hit by Erode once (dashed gold outline). The next Erode turns it to Sand. | Duneborn |  |  |  |  | New | v0.160 |

## Spell effects

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| artifact | Spell | Artifact: attaches to a Unit and gives it stats or keywords. | Humanum/Daemons/Sylphs | 15 |  | Aegis; Excalibur; Rallying Standard |  | OK |  |
| damage | Spell | Deal X damage to the target. | Nereids/Elphin/Humanum/Daemons/Sylphs | 14 |  | Tidal Bolt; Forest Ambush; Sunlance Volley |  | OK |  |
| heal | Spell | Heal the target X. | Humanum/Elphin/Nereids/Daemons/Sylphs | 13 |  | Divine Blessing; Verdant Mending; Holy Light |  | OK |  |
| area | Spell | Affect every enemy (or ally) in an area. | Nereids/Humanum/Elphin/Daemons/Sylphs | 12 |  | Maelstrom; Judgement of Dawn; Wrath of the Wildwood |  | OK |  |
| status | Spell | Apply a status (Stun, Root, Silence, Nullify, Cloak, Poison). | Humanum/Nereids/Elphin | 9 |  | Null Edict; Siren Song; Void Current |  | OK |  |
| damage_status | Spell | Deal X damage and apply a status. | Humanum/Elphin/Nereids/Daemons/Sylphs | 8 |  | Pinning Shot; Thorn Volley; Drowning Grip |  | OK |  |
| ignite | Spell | Set tiles aflame. | Daemons | 6 |  | Scorched Earth; Hellfire Bolt; Wildfire |  | OK |  |
| damage_if | Spell | Deal X damage, more if a condition holds (on Water, Poisoned, and so on). | Nereids/Elphin/Daemons/Sylphs | 5 |  | Crushing Depths; Toxic Bloom; Strike from the Leaves |  | OK |  |
| cleanse | Spell | Remove negative statuses; suppresses Cloak on an enemy. | Elphin/Nereids/Humanum | 4 |  | Grove Cleanse; Tidal Renewal; Steady the Line |  | OK |  |
| draw | Spell | Draw cards. | Humanum/Daemons/Sylphs | 4 |  | Call to Arms; Immolate; Dark Pact |  | OK |  |
| push | Spell | Push the target. | Nereids | 3 |  | Echoing Wave; Crashing Surge; Breaker Wave |  | OK |  |
| pull | Spell | Pull the target. | Nereids | 3 |  | Riptide Lure; Undertow; Whirlpool |  | OK |  |
| sacrifice | Spell | Destroy one of your Units as a cost. | Daemons | 3 |  | Immolate; Dark Pact; Blood for Fire |  | OK |  |
| buff | Spell | Give +Attack/+Health or keywords. | Humanum/Nereids/Sylphs | 3 |  | Testudo; Call of the Deep; Cloud Shrine |  | OK |  |
| gain_ap | Spell | Give AP. | Humanum/Sylphs | 3 |  | Lance Charge; Updraft; Zephyr Mending |  | OK |  |
| gust | Spell | Push with Blow damage when blocked. | Sylphs | 3 |  | Gust of Wind; Downburst; Galeforce |  | OK |  |
| chain | Spell | Chain lightning. | Sylphs | 3 |  | Arc Bolt; Chain Lightning; Storm Front |  | OK |  |
| summon | Spell | Put Units into play. | Humanum/Daemons | 2 |  | Muster the Levy; Imp Swarm |  | OK |  |
| purge | Spell | Remove all statuses and buffs. | Nereids | 1 |  | Cleansing Tide |  | OK |  |
| flood | Spell | Turn a tile into Flood. | Nereids | 1 |  | Call the Flood |  | OK |  |
| heal_area | Spell | Heal allies in an area. | Humanum | 1 |  | Hymn of Renewal |  | OK |  |
| flood_tiles | Spell | Turn several tiles into Flood. | Nereids | 1 |  | Spring Tide |  | OK |  |
| forest | Spell | Turn tiles into Forest. | Elphin | 1 |  | Wildwood Surge |  | OK |  |
| gain_mana | Spell | Gain Mana. | Daemons | 1 |  | Blood for Fire |  | OK |  |
| crag | Spell | Raise a Mountain. | Sylphs | 1 |  | Raise the Crag |  | OK |  |
| dune_desert | Terrain | Target tile (and radius) becomes Sand. | Duneborn | 2 |  | Desertify; Shifting Dunes | 0-1 | New | v0.160 |
| dune_storm | Damage | Damage each enemy within the radius of a tile, then those tiles become Sand. | Duneborn | 2 |  | Sandstorm; Great Sandstorm | 1-3 | New | v0.160 |
| dune_swallow / dune_entomb | Removal | Bigger on Sand: Swallowing Sands 2 (4 and Root on Sand); Entomb 4 to a Unit (destroy on Sand). | Duneborn | 2 |  | Swallowing Sands; Entomb |  | New | v0.160 |
| dune_oasis / dune_scorch | Damage | Oasis Lost 3 (5 on Water/Flood, and the tile dries to Sand); Sun-Scorch 2 to a target and its neighbours, +1 to each on Sand. | Duneborn | 2 |  | Oasis Lost; Sun-Scorch |  | New | v0.160 |
| dune_read / dune_veil / dune_regrowth | Utility | Read the Dunes: draw 2, or 3 if the ally is on Sand. Mirage Veil: ignore the next damage, draw 1. Regrowth: heal 3 and +1 Head. | Duneborn | 3 |  | Read the Dunes; Mirage Veil; Regrowth |  | New | v0.160 |
| dune_reclaim | Finisher | Saga. Needs 30% of the board to be Sand. Every enemy Unit on Sand is destroyed; an enemy Leader on Sand takes 6. | Duneborn | 1 |  | The Desert Reclaims | 6 | New | v0.160 |

## Core rules

| Ability | Group | Rules (as the game plays it) | Factions | Cards | Leaders | Examples | X values | Audit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spell range | Rule | A Spell reaches 2 hexes from its source, or the range the card states; Conduit adds to either (v0.143). |  |  |  |  |  | OK | Was the caster's attack range + 1 (v0.139-0.142); changed after playtesting. |
| Spell source | Rule | Spells are cast from one of your Units or your Leader; range counts from that source. |  |  |  |  |  | OK | Old sheet's 'Source'. |
| Combat damage floor | Rule | An attack from a Unit with at least 1 Attack always deals at least 1 damage after Shield and Armour. |  |  |  |  |  | OK |  |
| Retaliation | Rule | The attacker always deals its damage first. A defender that survives hits back if the attacker is within the defender's own range and it isn't Stunned. A First Strike attacker never takes retaliation. |  |  |  |  |  | OK |  |
| Mana Wells | Rule | A Unit or Leader standing on a Mana Well gives +1 Mana at the start of your turn. Wells at (-4,0) and (4,0) from v0.143. |  |  |  |  |  | OK | Mana Miner would build on this. |
| X cards | Rule | You choose X, from the printed cost up to all your Mana; X is the Mana spent (v0.143, chosen since v0.180). |  |  |  |  |  | OK | War Council, Crushing Tide, Lifebloom. A Unit since v0.213: Hydra Without End (X Health; X 3: 3 Attack, Heads (1), Cleave; X 6: 4 Attack, Heads (2), Pierce (1); X 9: 5 Attack, Heads (3), Rampage; on a Hydra Hatchling X counts as 1 more). |
| Mulligan | Rule | Once, before spending Mana or ending your first turn: shuffle your hand into your deck and draw the same number (v0.143). |  |  |  |  |  | OK |  |
| Duration | Rule | 'For N turns' counts down once on each of the affected Unit's owner's turns. |  |  |  |  |  | OK |  |
| Leader immunity | Rule | Leaders don't get Forestwalk cover. |  |  |  |  |  | OK |  |
| Parched | Rule | A Unit standing on Sand can't be healed unless it is Duneborn. | Duneborn |  |  |  |  | New | v0.160 |

## The old Google Sheet matrix, mapped to the game

| Old sheet ability | In the game as | Status |
| --- | --- | --- |
| Airborne | Flying | In game |
| Aquaborne | Waterwalk / Floodwalk | In game |
| Arcane | Spells +1 damage | Not built |
| Aura | Aura: Shield, plus several Leader auras | Partly |
| Bloodsoaked | (no notes) | Not built |
| Cleanse | Cleanse spell effect | In game |
| Cleave/Arc | Cleave | In game |
| Cloak | Cloak | Differs: sheet said untargetable until within 1 hex; game's printed Cloak is permanent |
| Colossal | +X with no adjacent allies | Not built |
| Conjure | Summon effect, Broodborn | Partly |
| Convoke | Use all move points (for 1 Mana) | Not built |
| Countdown | Gain X after X turns | Not built |
| Deathtouch | Damage kills | Not built |
| Double Strike | Attack twice | Not built (bot code still mentions it) |
| Drain | Deal X, gain X | Not built (Slayer: Heal is close) |
| Duelist | Bonus when alone against one enemy | Not built |
| Enlightenment | Bonus at 6 Mana | Not built |
| Enraged | Bonus once damaged | Not built |
| Equipment | Artifacts | In game, different rule |
| Explosion | Last Wish: Blast | In game |
| Fear X | Units under X Attack can't attack it | Not built |
| First Strike | First Strike | In game |
| Flood | Flood | In game |
| Hybrid Fighter | Melee and ranged attack values | Not built |
| Indestructible | Health can't reach 0 | Not built |
| Invoke | Gain X | Not built |
| Last Wish | Last Wish family (7 keywords) | In game |
| Magical Conduit | Spells reach X further | In game as Conduit (v0.141) |
| Mana Miner | Extra Mana from a Well it stands on | Not built |
| Mana Conduit (Bishop Armand) | Leader spell range | Not built |
| MountainWalker | Flying (crosses Mountains) | In game |
| Onslaught | Several attacks if it has the AP | Not built (bot code still mentions it) |
| Pierce | Pierce | In game |
| Player Zone | Player zones | In game (rule) |
| Poison | Poison | Differs: sheet said can't heal; game deals damage each turn |
| Provoke/Sing | Taunt | In game |
| Range | Ranged | In game |
| Reach | (no notes) | Not built |
| Reactive | Reactive | In game |
| Regenerate | Tidemend, Verdant, Mend | Partly (heal X, not full) |
| Sacrifice | Sacrifice spell effect (Daemons) | In game |
| Scholar | Spells cost 1 less | Not built |
| Shield | Shield | Differs: sheet said immune to range; game reduces front-arc damage |
| Slay | Slayer: Heal | Partly (heal only) |
| Soul Harvester | Soulfeed, Pyre Rite | In game |
| Source | Spell source rule | In game (rule) |
| Spellshield | Spellveil | In game |
| Stasis | (no notes) | Not built |
| Stun | Stun | Differs: sheet said can't move; game also stops attacks |
| Submerge | Pass through a Unit on Water | Not built |
| Supported | Phalanx, Packfury | Partly |
| Transform | Unit becomes X | Not built |
| WaterWalker | Waterwalk | In game |
| Your Half | Half of the board nearest you | Not built |
