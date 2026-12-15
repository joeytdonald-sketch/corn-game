# Art brief v0.125: missing art

**117 of 185 cards and Leaders have no art.** 13 Leaders, 67 Units, 30 Spells and 7 Artifacts. Until art arrives, the game shows a styled placeholder in the card's faction colours (see `art-pass.js`).

## What to deliver

- **One PNG per card:** 1024 × 1536 px (2:3 portrait), painted illustration only.
  - No card frame, name, text or border: the game draws those.
  - The existing art in `assets/art/` has the card name painted into the image. The new art should not.
- **File name and folder:** the `file` column of `docs/art_requests_v0_125.csv`, for example `assets/art/daemons/daemon_hellhound.png`.
- **Leaders:** keep the face in the upper half, centred. The game crops Leaders to a circle on the board and in the health banners.
- **I'll do the rest:** thumbnails (256 × 384), the manifest entries and checking each card in the game.

## The prompt

Every prompt in the CSV is built from three parts. Generate a few cards from one faction first and check they match before doing the rest.

1. **Shared style**, the same for every card:
   > Painterly dark-fantasy oil illustration, realistic proportions, dramatic directional light, rich texture, muted earth tones with strong faction accent colours, single clear subject readable at thumbnail size, portrait 2:3 composition with the subject in the upper two-thirds, simple atmospheric background. No text, no lettering, no card frame, no border, no watermark, no logo.
2. **Faction look:**
   - Humanum: a Roman-inspired human kingdom. Steel and bronze armour, deep red cloth, gold trim, rectangular shields bearing a golden wheat-sheaf with wings, banners, dawn light.
   - Nereids: sea-folk of the deep. Blue-green skin tones, scale and coral armour, pearls, kelp, fins, teal and deep-blue palette, underwater or storm-sea light.
   - Elphin: wood elves and living forest. Leather, bark and leaf armour, longbows, mushrooms and moss, forest greens with silver moonlight.
   - Daemons: fire daemons from a burning pit. Charred obsidian skin, cracks of molten orange light, horns, embers and ash in the air, black-red-orange palette.
3. **Card type and subject.** The framing depends on the card type:
   - **Unit:** Character/creature portrait, three-quarter view, full upper body.
   - **Spell:** Spell effect scene, the magic itself is the subject; any figures small or silhouetted.
   - **Artifact:** Single item hero shot, the object alone on a forge bench or stand, no person holding it.
   - **Leader:** Heroic Leader portrait, head and shoulders to waist, face clearly visible and centred in the upper half (it is cropped to a circle in the game).

   The subject comes from the card's name, its keywords and its flavour line. For Leaders it is written by hand.

## Missing art by faction

### Humanum (31)

| Card | Type | Subject |
|---|---|---|
| Seraphine, High Priestess | Leader | Seraphine, High Priestess: a serene human high priestess in white and gold vestments, staff with a sun-disc, soft holy light. |
| Marshal Corwin | Leader | Marshal Corwin: a weathered human field marshal in a red cloak raising a hand to signal a volley, rows of archers behind him. |
| Queen Aldreth, Forgemother | Leader | Queen Aldreth, Forgemother: a crowned human queen in forge-leather over plate, hammer in hand at a glowing anvil, sparks flying. |
| Lionheart Champion | Unit | Lionheart Champion, carrying a large shield; a wide sweeping weapon swing. Mood: "Where the banner falls, she lifts it." |
| Shieldwall Recruit | Unit | Shieldwall Recruit, carrying a large shield. Mood: "Day one: hold the shield. Day two: hold the line." |
| Phalanx Sergeant | Unit | Phalanx Sergeant, carrying a large shield; a stubborn, immovable defensive stance; heavily armoured. Mood: "Nobody passes. Nobody." |
| Tower Warden | Unit | Tower Warden, a stubborn, immovable defensive stance; heavily armoured. Mood: "A wall that walks." |
| Temple Acolyte | Unit | Temple Acolyte, holy light gathering in one hand. Mood: "Still learning the words." |
| Sister of Mercy | Unit | Sister of Mercy, holy light gathering in one hand. Mood: "She mends the soldiers she walks beside." |
| Templar of the Dawn | Unit | Templar of the Dawn, carrying a large shield; holy light gathering in one hand. Mood: "Sword in one hand, prayer in the other." |
| Crossbowman | Unit | Crossbowman, a ranged weapon or casting pose, aiming into the distance. Mood: "Slow to load. Quick to end things." |
| Volley Master | Unit | Volley Master, a ranged weapon or casting pose, aiming into the distance. Mood: "He counts the volleys. The enemy counts the losses." |
| Siege Ballista | Unit | Siege Ballista, a ranged weapon or casting pose, aiming into the distance; a heavy bolt that punches through. Mood: "It goes through shields, and through what's behind them." |
| Squire of the Rose | Unit | Squire of the Rose, poised to strike first, fast and precise. Mood: "Eager to earn the spurs." |
| Knight Errant | Unit | Knight Errant, carrying a large shield. Mood: "Wherever the trouble is, she rides." |
| Field Engineer | Unit | Field Engineer, carrying engineering tools, stakes and rope. Mood: "Give her an hour and she'll give you a fort." |
| Siege Sapper | Unit | Siege Sapper, carrying engineering tools, stakes and rope. Mood: "Digs in under fire, and digs out the other side." |
| Grand Paladin | Unit | Grand Paladin, carrying a large shield; a wide sweeping weapon swing; poised to strike first, fast and precise. Mood: "The kingdom's last answer, and its best." |
| Judgement of Dawn | Spell | Judgement of Dawn. Mood: "At first light, every shadow is counted." |
| Call to Arms | Spell | Call to Arms. Mood: "The muster bell never rings once." |
| Steady the Line | Spell | Steady the Line. Mood: "Breathe. Brace. Again." |
| Prayer of Mending | Spell | Prayer of Mending. Mood: "Asked once, answered twice." |
| Purifying Light | Spell | Purifying Light. Mood: "A single candle, a clean wound." |
| Hail of Arrows | Spell | Hail of Arrows. Mood: "Look up. Too late." |
| Warhorse Barding | Artifact | Warhorse Barding. Mood: "The horse wears more steel than the rider." |
| Tower Shield | Artifact | Tower Shield. Mood: "Heavy. Worth it." |
| Smith's Hammer | Artifact | Smith's Hammer. Mood: "Every blade starts as a hammer blow." |
| Chainmail Hauberk | Artifact | Chainmail Hauberk. Mood: "Ten thousand rings, one promise." |
| Knight's Lance | Artifact | Knight's Lance. Mood: "The charge ends where the lance does." |
| Royal Plate | Artifact | Royal Plate. Mood: "Forged for a king. Worn by whoever holds the line." |
| Standard of the Dawn | Artifact | Standard of the Dawn. Mood: "Where it flies, no one stands alone." |

### Nereids (24)

| Card | Type | Subject |
|---|---|---|
| Ondine, Voice of the Deep | Leader | Ondine, Voice of the Deep: a Nereid sea-sorceress with flowing hair like currents, one hand pulling a whirling undertow of water. |
| Morwen, the Drowned Blade | Leader | Morwen, the Drowned Blade: a pale Nereid assassin with a curved poisoned blade, wet hair, cold storm light. |
| Ketos, Leviathan-Keeper | Leader | Ketos, Leviathan-Keeper: a broad Nereid warden with a trident, a huge leviathan's eye and coils rising from the water behind him. |
| Coral Warden | Unit | Coral Warden, standing in or rising from water; seawater healing its wounds. Mood: "Coral grows back. So does she." |
| Leviathan of the Deep | Unit | Leviathan of the Deep, standing in or rising from water; seawater healing its wounds. Mood: "The deep sends one answer." |
| Brine Skimmer | Unit | Brine Skimmer, standing in or rising from water; racing across flooded ground. Mood: "It barely touches the water." |
| Pearl Diver | Unit | Pearl Diver, standing in or rising from water. Mood: "Down where the light gives up." |
| Floodtide Runner | Unit | Floodtide Runner, standing in or rising from water; racing across flooded ground. Mood: "Wherever the water goes, she's already there." |
| Drowned Sentry | Unit | Drowned Sentry, standing in or rising from water; water pouring from its armour. Mood: "It guarded the harbour. It still does." |
| Tidebreaker | Unit | Tidebreaker, standing in or rising from water; racing across flooded ground. Mood: "The wave that comes after the wave." |
| Whirlpool Adept | Unit | Whirlpool Adept, a ranged weapon or casting pose, aiming into the distance; a coiled, ready-to-answer stance. Mood: "She stirs, and the sea turns." |
| Current Warden | Unit | Current Warden, a coiled, ready-to-answer stance; a stubborn, immovable defensive stance. Mood: "Come at her, and the tide comes back at you." |
| Eel Assassin | Unit | Eel Assassin, dripping green venom; half-hidden in shadow or mist. Mood: "A ripple, then a sting." |
| Venom Siren | Unit | Venom Siren, a ranged weapon or casting pose, aiming into the distance; dripping green venom. Mood: "Her song has a bite in it." |
| Abyssal Assassin | Unit | Abyssal Assassin, dripping green venom; half-hidden in shadow or mist. Mood: "No one has seen her face and lived to describe it." |
| Shellback Turtle | Unit | Shellback Turtle, a stubborn, immovable defensive stance; standing in or rising from water; seawater healing its wounds. Mood: "Older than the reef it sleeps on." |
| Kraken Spawn | Unit | Kraken Spawn, standing in or rising from water; seawater healing its wounds. Mood: "It's only a baby. That's the worrying part." |
| Ancient Kraken | Unit | Ancient Kraken, standing in or rising from water; seawater healing its wounds. Mood: "Sailors' stories were too small." |
| Tidal Renewal | Spell | Tidal Renewal. Mood: "The sea gives back what it takes." |
| Maelstrom | Spell | Maelstrom. Mood: "Everything the current touches, it keeps." |
| Undertow | Spell | Undertow. Mood: "Just one step closer." |
| Breaker Wave | Spell | Breaker Wave. Mood: "It hits, and then it carries." |
| Deep Sting | Spell | Deep Sting. Mood: "The jellyfish don't apologise either." |
| Abyssal Renewal | Spell | Abyssal Renewal. Mood: "The deep keeps its own alive." |

### Elphin (22)

| Card | Type | Subject |
|---|---|---|
| Nyx'a, Venomweaver | Leader | Nyx'a, Venomweaver: an elven poisoner weaving glowing green threads of venom between her fingers, spiders in the branches. |
| Oakheart the Elder | Leader | Oakheart the Elder: an ancient walking oak with a bearded bark face, moss and birds in its branches, enormous and calm. |
| Sylvae, Moonshadow | Leader | Sylvae, Moonshadow: an elven huntress crouched in moonlit leaves, hood up, twin blades, only her eyes clearly visible. |
| Heartwood Colossus | Unit | Heartwood Colossus, heavily armoured; moving through dense forest. Mood: "When the oldest tree walks, the forest walks with it." |
| Leafshot Novice | Unit | Leafshot Novice, a ranged weapon or casting pose, aiming into the distance. Mood: "Her first bow was a bent twig." |
| Hawkeye Sentinel | Unit | Hawkeye Sentinel, a ranged weapon or casting pose, aiming into the distance; moving through dense forest. Mood: "She saw you three valleys ago." |
| Starfall Archer | Unit | Starfall Archer, a ranged weapon or casting pose, aiming into the distance. Mood: "Her arrows fall like the night sky." |
| Nettle Sprite | Unit | Nettle Sprite, dripping green venom. Mood: "Tiny, bright and furious." |
| Blightfang Spider | Unit | Blightfang Spider, dripping green venom. Mood: "It waits. That's the whole plan." |
| Deathcap Lurker | Unit | Deathcap Lurker, dripping green venom; half-hidden in shadow or mist. Mood: "Don't pick the mushrooms. Don't step near them either." |
| Sapling Guard | Unit | Sapling Guard, a stubborn, immovable defensive stance; moving through dense forest. Mood: "Young wood bends. It doesn't break." |
| Mossback Treant | Unit | Mossback Treant, a stubborn, immovable defensive stance; heavily armoured. Mood: "It has been standing there for two hundred years." |
| Elder Ironbark | Unit | Elder Ironbark, a stubborn, immovable defensive stance; heavily armoured. Mood: "Axes break on it. Ages break on it." |
| Shadowleaf Scout | Unit | Shadowleaf Scout, moving through dense forest. Mood: "Gone before the branch stops swaying." |
| Glade Stalker | Unit | Glade Stalker, moving through dense forest; poised to strike first, fast and precise. Mood: "The first sound you hear is the last." |
| Nightblade Huntress | Unit | Nightblade Huntress, moving through dense forest; poised to strike first, fast and precise. Mood: "She hunts what hunts the forest." |
| Wrath of the Wildwood | Spell | Wrath of the Wildwood. Mood: "The forest rises all at once." |
| Moonlit Volley | Spell | Moonlit Volley. Mood: "Silver arrows, silver light." |
| Envenom | Spell | Envenom. Mood: "A scratch is all it takes." |
| Plague Bloom | Spell | Plague Bloom. Mood: "Beautiful, for a while." |
| Entangling Grove | Spell | Entangling Grove. Mood: "The ground holds on." |
| Canopy Strike | Spell | Canopy Strike. Mood: "From above, without warning." |

### Daemons (40)

| Card | Type | Subject |
|---|---|---|
| Azhkar, the Ember Tyrant | Leader | Azhkar, the Ember Tyrant: a towering horned daemon warlord seated on a throne of cooling brimstone, cloak of smoke, crown of embers. |
| Malgrith, the Pyre Priest | Leader | Malgrith, the Pyre Priest: a gaunt robed daemon priest holding a burning censer above a funeral pyre, ash-grey robes, eyes like coals. |
| Vex, Mother of Imps | Leader | Vex, Mother of Imps: a sly winged daemon matriarch surrounded by small cackling fire imps clinging to her shoulders and skirts. |
| Karzul, the Molten King | Leader | Karzul, the Molten King: a massive daemon king whose crown and shoulders are liquid magma, standing in a lava river. |
| Cinder Imp | Unit | Cinder Imp, glowing as if about to burst; smouldering with barely-held fire. Mood: "It laughs all the way down." |
| Ember Whelp | Unit | Ember Whelp, trailing flames that set the ground alight. Mood: "Small, hungry, and very flammable." |
| Ashborn Thrall | Unit | Ashborn Thrall, wreathed in fire and unharmed by it. Mood: "Forged in the pit, it remembers no other warmth." |
| Pyre Zealot | Unit | Pyre Zealot, glowing as if about to burst into a firestorm. Mood: "Her faith is the kindling." |
| Hellhound | Unit | Hellhound, trailing flames that set the ground alight. Mood: "Its trail smoulders for days." |
| Brimstone Brute | Unit | Brimstone Brute, a stubborn, immovable defensive stance; wreathed in fire and unharmed by it. Mood: "Stand in the fire with it. See who leaves." |
| Flame Warlock | Unit | Flame Warlock, a ranged weapon or casting pose, aiming into the distance; trailing flames that set the ground alight. Mood: "Every word a spark." |
| Infernal Martyr | Unit | Infernal Martyr, glowing as if about to burst; glowing as if about to burst into a firestorm. Mood: "Death is only the fuse." |
| Molten Warden | Unit | Molten Warden, heavily armoured; wreathed in fire and unharmed by it. Mood: "Its armour is still cooling." |
| Abyssal Pyrelord | Unit | Abyssal Pyrelord, wreathed in fire and unharmed by it; trailing flames that set the ground alight. Mood: "The pit opens, and it climbs out burning." |
| Ember Sprite | Unit | Ember Sprite, trailing flames that set the ground alight; wreathed in fire and unharmed by it. Mood: "A spark with ambitions." |
| Firebrand Cultist | Unit | Firebrand Cultist, trailing flames that set the ground alight. Mood: "He carries the torch so you don't have to." |
| Inferno Drake | Unit | Inferno Drake, trailing flames that set the ground alight; wreathed in fire and unharmed by it. Mood: "Its wings fan the fire it leaves behind." |
| Bloodbound Cultist | Unit | Bloodbound Cultist, glowing as if about to burst. Mood: "He signed in blood. The ink was his." |
| Soul Bomb | Unit | Soul Bomb, glowing as if about to burst. Mood: "Handle with no care at all." |
| Martyr of Ash | Unit | Martyr of Ash, glowing as if about to burst; glowing as if about to burst into a firestorm. Mood: "Her last breath is a firestorm." |
| Imp Trickster | Unit | Imp Trickster, half-hidden in shadow or mist. Mood: "Was it ever there? It was. Check your purse." |
| Lesser Fiend | Unit | Lesser Fiend. Mood: "There are always more of them." |
| Chittering Horror | Unit | Chittering Horror, trailing flames that set the ground alight. Mood: "You hear it long before you see it." |
| Imp Matron | Unit | Imp Matron, a stubborn, immovable defensive stance; glowing as if about to burst. Mood: "Lay a finger on her brood. Go on." |
| Slag Brute | Unit | Slag Brute, wreathed in fire and unharmed by it. Mood: "Dripping, steaming, smiling." |
| Magma Hulk | Unit | Magma Hulk, wreathed in fire and unharmed by it; a stubborn, immovable defensive stance. Mood: "Hitting it only makes it warmer." |
| Obsidian Golem | Unit | Obsidian Golem, wreathed in fire and unharmed by it; heavily armoured. Mood: "Cooled lava, with a grudge." |
| Pit Fiend | Unit | Pit Fiend, wreathed in fire and unharmed by it; trailing flames that set the ground alight; heavily armoured. Mood: "The pit's oldest resident, and its angriest." |
| Scorched Earth | Spell | Scorched Earth. Mood: "Nothing grows here now. Nothing needs to." |
| Immolate | Spell | Immolate. Mood: "A gift to the pyre is never wasted." |
| Hellfire Bolt | Spell | Hellfire Bolt. Mood: "It burns twice: once in the air, once on the ground." |
| Rain of Cinders | Spell | Rain of Cinders. Mood: "The sky itself joins the war." |
| Wildfire | Spell | Wildfire. Mood: "It spreads faster than the screams." |
| Dark Pact | Spell | Dark Pact. Mood: "The price is always a life. Usually someone else's." |
| Swarm of Embers | Spell | Swarm of Embers. Mood: "A thousand tiny fires, all hungry." |
| Lava Bath | Spell | Lava Bath. Mood: "Restorative, if you were born in it." |
| Searing Brand | Spell | Searing Brand. Mood: "A mark that never quite heals." |
| Brimstone Chains | Spell | Brimstone Chains. Mood: "Hot iron holds better than cold." |
| Blood Tithe | Spell | Blood Tithe. Mood: "Someone always pays. Today it's you." |
| Hellfire Lance | Spell | Hellfire Lance. Mood: "A spear of the pit's own fire." |

## Tiles and UI

- **Terrain tiles:** the art pass replaces the wood-plank tile images with textures drawn in code (see `art-pass.js`). Painted textures would still be better.
  - One per terrain: Plains (a golden corn field), Forest, Water, Flood (shallow water over grass), Mountain, and Aflame (for burning tiles).
  - Each should be a seamless 512 × 512 px top-down texture with no hex border, since the game draws the edge.
- **Card backs and the deck pile:** one 1024 × 1536 px card back with the Corn Game crest, a golden winged wheat-sheaf.
